import cv2
import numpy as np
from cellpose import models
import logging
import os
import torch
from pathlib import Path
from typing import Any, Optional # For model cache typing
import sys
from skimage.color import label2rgb

# Add the parent directory to sys.path to allow importing config
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import config

# Import other necessary components from your project
from analysis.image_processing import enhance_dark_areas, calculate_quality_scores
from analysis.calibration import calculate_area_mm2
from analysis.output_utils import encode_image_to_base64
from analysis.stomata_analyzer import StomataAnalyzer
import analysis.segmentation as segmentation
from analysis.inpainting import InpaintingProcessor
from analysis.segmentation import run_segmentation
from models.cellpose_model import CellposeModel
from models.unet_model import UNetModel
from models.maskrcnn_model import MaskRCNNModel

logger = logging.getLogger(__name__)

# --- Configuration is now handled in config.py ---
# Remove local environment variable loading for USE_GPU, MODEL_DIR, FLOW_THRESHOLD
# These values (config.USE_GPU, config.MODEL_DIR, config.CELLPOSE_FLOW_THRESHOLD) are used below

# --- Model Cache (Moved to segmentation.py) ---
# model_cache: Dict[str, Any] = {} 

# --- Model Loading Function (Moved to segmentation.py) ---
# def get_cellpose_model(...):
#    ...

# --- Main Analysis Function ---
def analyze_image_data(img_cv2: np.ndarray, settings: dict, model_id: str, mask: Optional[np.ndarray] = None) -> dict:
    """Main function to coordinate the analysis pipeline using different modules.
    Args:
        img_cv2: Input image as numpy array
        settings: Analysis settings
        model_id: Model identifier
        mask: Optional mask as numpy array (for comparison or filtering)
    Returns:
        Dictionary containing analysis results
    """
    
    step = "Get Segmentation Model"
    try:
        logger.debug(f"Attempting to load/cache model: {model_id}")
        # Use the segmentation module to get the model
        segmentation_model = segmentation.get_segmentation_model(model_id)
        logger.info(f"Using model '{model_id}' (type: {segmentation_model.get('type')}) for analysis.")
    except Exception as e:
        logger.exception(f"Model loading failed for ID '{model_id}'.")
        return {"error": f"Model Error: {e}"} 
    
    if segmentation_model is None: 
         logger.error(f"Model '{model_id}' could not be loaded or resolved to None.")
         return {"error": f"Model '{model_id}' could not be loaded."}

    logger.info(f"Starting analysis pipeline for model '{model_id}'")

    try:
        step = "Preprocessing (Dark Area Enhancement)"
        logger.debug(f"Step: {step}")
        processed_img = img_cv2.copy()
        if settings.get('darkAreaEnhancement', {}).get('enabled', False):
            logger.info("Applying dark area enhancement.")
            # Assuming enhance_dark_areas is defined in image_processing.py
            processed_img = enhance_dark_areas(
                processed_img,
                threshold_percent=settings['darkAreaEnhancement']['threshold'],
                strength=settings['darkAreaEnhancement']['strength']
            )

        step = "Quality Score Calculation"
        logger.debug(f"Step: {step}")
        # Assuming calculate_quality_scores is defined in image_processing.py
        quality_scores = calculate_quality_scores(processed_img)
        logger.info(f"Image Quality Scores: {quality_scores}")

        step = "Run Segmentation"
        logger.debug(f"Step: {step}")
        # Use the segmentation module to run inference
        masks = segmentation.run_segmentation(segmentation_model, processed_img, settings)
        
        found_count = np.max(masks) if masks is not None else 0
        logger.info(f"Segmentation model found {found_count} potential objects.")
        if masks is None or found_count == 0:
            logger.warning(f"Segmentation ({model_id}) did not detect any objects.")
            return {
                "detections": [],
                "density": {"count": 0, "density_per_mm2": 0, "average_area": 0, "std_area": 0, "image_area_mm2": 0}, 
                "visualizations": {},
                "quality_scores": quality_scores,
                "error": "Segmentation model did not detect any objects."
            }

        step = "Stomata Filtering & Analysis"
        logger.debug(f"Step: {step}")
        analyzer = StomataAnalyzer(settings) 
        analysis_results = analyzer.process_detections(processed_img, masks)
        detections = analysis_results.get('detections', [])
        density_metrics = analysis_results.get('density', {})
        logger.info(f"Stomata analysis yielded {len(detections)} final detections.")

        step = "Visualization Generation"
        logger.debug(f"Step: {step}")
        img_with_boxes = img_cv2.copy()
        
        for det in detections:
            if det.get('bbox'):
                # Handle different bbox formats
                if len(det['bbox']) == 4:
                    if isinstance(det['bbox'][0], int) or det['bbox'][0] < det['bbox'][2]:
                        # Format is [x1, y1, x2, y2]
                        x1, y1, x2, y2 = map(int, det['bbox'])
                    else:
                        # Format is [x, y, w, h]
                        x, y, w, h = map(int, det['bbox'])
                        x1, y1, x2, y2 = x, y, x + w, y + h
                    cv2.rectangle(img_with_boxes, (x1, y1), (x2, y2), (0, 255, 0), 2)
                    
                    # Add ID and confidence if available
                    label = f"ID:{det['id']}"
                    if 'confidence' in det:
                        label += f" {det['confidence']:.2f}"
                    cv2.putText(img_with_boxes, label, (x1, y1 - 10), 
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 1)
        
        # Assuming encode_image_to_base64 is defined in output_utils.py
        boxes_overlay_base64 = encode_image_to_base64(img_with_boxes)

        # --- Generate color-coded mask overlay ---
        # Use label2rgb to color each segmented region
        mask_overlay_rgb = label2rgb(masks, image=img_cv2, bg_label=0, alpha=0.4, kind='overlay')
        # Convert float [0,1] to uint8 [0,255]
        mask_overlay_rgb_uint8 = (mask_overlay_rgb * 255).astype(np.uint8)
        mask_overlay_base64 = encode_image_to_base64(mask_overlay_rgb_uint8)

        step = "Formatting Output"
        logger.debug(f"Step: {step}")
        output = {
            "detections": detections,
            "density": density_metrics,
            "visualizations": {
                "boxes_overlay": boxes_overlay_base64,
                "mask_overlay": mask_overlay_base64,
            },
            "quality_scores": quality_scores,
            "model_info": {
                "id": model_id,
                "type": segmentation_model.get('type')
            }
        }
        
        logger.info(f"Analysis pipeline completed successfully for model '{model_id}'.")
        return output

    except Exception as e:
        logger.exception(f"Error during analysis pipeline step: {step}")
        return {
            "error": f"Analysis failed at step '{step}': {e}"
        }

# Add any other necessary helper functions or classes below
# e.g., initialize_inpainting_model, StomataAnalyzer, etc. 

# Remove the following lines from the bottom of the file:
# if mask is not None:
#     logger.info(f"Mask provided for analysis. Shape: {mask.shape}") 