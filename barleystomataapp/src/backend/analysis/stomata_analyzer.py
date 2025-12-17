import numpy as np
import cv2
import logging
import sys
import os
from typing import List, Dict, Any, Optional
from skimage.measure import regionprops, label
from skimage.morphology import remove_small_objects
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from cellpose import models

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from analysis.calibration import calculate_pixel_area_from_settings, calculate_density

logger = logging.getLogger(__name__)

@dataclass
class CalibrationSettings:
    magnification: float
    pixel_size: float
    unit: str = 'um'
    timestamp: datetime = datetime.now()

@dataclass
class AdaptiveThresholds:
    min_area: float
    max_area: float
    min_circularity: float
    max_circularity: float
    min_confidence: float
    max_confidence: float

class StomataAnalyzer:
    """Class to handle post-processing of Cellpose masks for stomata analysis.
    
    Note:
        - The main backend pipeline does NOT use the process_image method.
        - Instead, segmentation (e.g., Cellpose, UNet, Mask R-CNN) is run externally.
        - The backend then calls process_detections() to analyze the segmentation masks.
        - process_image is a convenience method for running Cellpose + post-processing in one step, but is not used in the main workflow.
    """

    def __init__(self, settings: dict):
        self.settings = settings
        # Use attribute access for calibration
        calibration_settings = settings.get('calibration', {})
        magnification = calibration_settings.get('magnification', 40)
        pixel_size = calibration_settings.get('pixel_size', calibration_settings.get('pixelSize', 0.1))
        self.calibration = CalibrationSettings(
            magnification=magnification,
            pixel_size=pixel_size
        )
        self.pixel_area_m2 = calculate_pixel_area_from_settings(self.calibration)
        self.pixel_area_um2 = self.pixel_area_m2 * 1e12  # Convert m^2 to um^2
        logger.info(f"Initialized StomataAnalyzer with pixel area: {self.pixel_area_um2:.4f} um^2/px")

        # Adaptive filtering settings
        self.use_adaptive_filtering = settings.get('filtering', {}).get('use_adaptive', True)
        self.k_area_std_dev = settings.get('filtering', {}).get('k_area_std_dev', 2.0)
        self.k_circularity_std_dev = settings.get('filtering', {}).get('k_circularity_std_dev', 1.5)
        self.k_confidence_std_dev = settings.get('filtering', {}).get('k_confidence_std_dev', 1.0)

        # Cellpose model selection based on model_id from settings
        model_id = settings.get('model_id', 'cellpose_cyto')
        if model_id == 'cellpose_cyto':
            model_type = 'cyto'
        elif model_id == 'cellpose_nuclei':
            model_type = 'nuclei'
        else:
            model_type = 'cyto'  # fallback or custom
        logger.info(f"Using Cellpose model_type: {model_type} (from model_id: {model_id})")
        self.model = models.Cellpose(gpu=True, model_type=model_type)

    def calculate_circularity(self, perimeter: float, area: float) -> float:
        """Calculates circularity (4*pi*Area / Perimeter^2)."""
        if perimeter == 0:
            return 0.0
        return (4 * np.pi * area) / (perimeter ** 2)

    def calculate_adaptive_thresholds(self, detections: List[Dict[str, Any]]) -> AdaptiveThresholds:
        """Calculate adaptive thresholds based on detection statistics."""
        if not detections or len(detections) < 2:
            return AdaptiveThresholds(
                min_area=self.settings['filtering']['min_area'],
                max_area=self.settings['filtering']['max_area'],
                min_circularity=self.settings['filtering']['min_circularity'],
                max_circularity=1.0,
                min_confidence=self.settings['filtering'].get('min_confidence', 0.0),
                max_confidence=1.0
            )

        areas = np.array([d['area_px'] for d in detections])
        circularities = np.array([d['circularity'] for d in detections])
        confidences = np.array([d.get('confidence', 1.0) for d in detections])

        median_area = np.median(areas)
        std_dev_area = np.std(areas)
        median_circularity = np.median(circularities)
        std_dev_circularity = np.std(circularities)
        median_confidence = np.median(confidences)
        std_dev_confidence = np.std(confidences)

        return AdaptiveThresholds(
            min_area=max(self.settings['filtering']['min_area'], 
                        median_area - self.k_area_std_dev * std_dev_area),
            max_area=min(self.settings['filtering']['max_area'], 
                        median_area + self.k_area_std_dev * std_dev_area),
            min_circularity=max(self.settings['filtering']['min_circularity'], 
                              median_circularity - self.k_circularity_std_dev * std_dev_circularity),
            max_circularity=min(1.0, median_circularity + self.k_circularity_std_dev * std_dev_circularity),
            min_confidence=max(self.settings['filtering'].get('min_confidence', 0.0), 
                             median_confidence - self.k_confidence_std_dev * std_dev_confidence),
            max_confidence=min(1.0, median_confidence + self.k_confidence_std_dev * std_dev_confidence)
        )

    def process_detections(self, image: np.ndarray, masks: np.ndarray) -> Dict[str, Any]:
        """Processes Cellpose masks to filter and analyze stomata detections."""
        
        # Get image dimensions for density calculation
        img_height, img_width = image.shape[:2]
        total_image_area_px = img_height * img_width
        total_image_area_mm2 = total_image_area_px * self.pixel_area_um2 / 1e6

        # Get properties for all detected regions
        labeled_masks = label(masks)
        props = regionprops(labeled_masks)
        
        initial_detections = []
        for prop in props:
            area_px = prop.area
            perimeter = prop.perimeter
            circularity = self.calculate_circularity(perimeter, area_px)
            min_row, min_col, max_row, max_col = prop.bbox
            
            if area_px <= 0 or perimeter <= 0:
                continue
                
            initial_detections.append({
                'id': prop.label,
                'area_px': area_px,
                'perimeter': perimeter,
                'circularity': circularity,
                'bbox': (min_col, min_row, max_col, max_row),
                'centroid': (prop.centroid[1], prop.centroid[0]),
                'confidence': 1.0  # skimage regionprops does not have confidence
            })

        if not initial_detections:
            logger.warning("No initial objects found after regionprops.")
            return {
                "detections": [], 
                "density": { 
                    'count': 0, 
                    'density_per_mm2': 0, 
                    'average_area': 0, 
                    'std_area': 0, 
                    'image_area_mm2': total_image_area_mm2
                },
                "calibration": {
                    'magnification': self.calibration.magnification,
                    'pixel_size': self.calibration.pixel_size,
                    'unit': self.calibration.unit,
                    'timestamp': self.calibration.timestamp.isoformat()
                }
            }

        # Instead, use all initial detections (no filtering)
        filtered_detections = initial_detections
        logger.info(f"No filtering applied: using all {len(filtered_detections)} initial detections as stomata.")
        
        # Calculate final metrics
        count = len(filtered_detections)
        density_per_mm2 = calculate_density(count, total_image_area_mm2)
        
        average_area_px = 0
        std_area_px = 0
        if count > 0:
            final_areas_px = np.array([d['area_px'] for d in filtered_detections])
            average_area_px = np.mean(final_areas_px)
            if count > 1:
                std_area_px = np.std(final_areas_px)

        density_metrics = {
            "count": count,
            "density_per_mm2": density_per_mm2,
            "average_area": average_area_px,
            "std_area": std_area_px,
            "image_area_mm2": total_image_area_mm2
        }
        
        return {
            "detections": filtered_detections,
            "density": density_metrics,
            "calibration": {
                'magnification': self.calibration.magnification,
                'pixel_size': self.calibration.pixel_size,
                'unit': self.calibration.unit,
                'timestamp': self.calibration.timestamp.isoformat()
            },
            "adaptive_thresholds": {
                'min_area': 0.0,
                'max_area': 0.0,
                'min_circularity': 0.0,
                'max_circularity': 0.0,
                'min_confidence': 0.0,
                'max_confidence': 0.0
            }
        }

    def process_image(self, img: np.ndarray, estimated_diameter: float) -> Dict[str, Any]:
        """
        Convenience method: Runs Cellpose segmentation and post-processing in one step.
        
        Not used in the main backend pipeline. The backend runs segmentation externally and only calls process_detections().
        """

        print("Running Cellpose segmentation...")
        masks, flows, styles, diams = self.model.eval(
            img, 
            diameter=estimated_diameter,  # can be user-specified or auto
            channels=[0,0],               # grayscale or RGB
            flow_threshold=0.4,           # can be tuned
            cellprob_threshold=0.0        # can be tuned
        )

        return self.process_detections(img, masks) 