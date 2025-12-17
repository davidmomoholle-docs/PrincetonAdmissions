import logging
import time
from pathlib import Path
from typing import Dict, Any, Optional, List, Tuple
import numpy as np
import cv2
from dataclasses import dataclass
from datetime import datetime

from ..models import get_model
from ..utils.image_utils import (
    base64_to_image, image_to_base64, enhance_contrast,
    calculate_focus_score, calculate_contrast_score
)

logger = logging.getLogger(__name__)

@dataclass
class PreprocessingStep:
    name: str
    description: str
    image: np.ndarray
    timestamp: datetime

class ImageQualityChecker:
    """Class to handle image quality assessment."""
    
    def __init__(self, min_focus_score: float = 0.6, min_contrast_score: float = 0.5):
        self.min_focus_score = min_focus_score
        self.min_contrast_score = min_contrast_score
    
    def check_quality(self, image: np.ndarray) -> Dict[str, Any]:
        focus_score = calculate_focus_score(image)
        contrast_score = calculate_contrast_score(image)
        
        is_acceptable = (
            focus_score >= self.min_focus_score and 
            contrast_score >= self.min_contrast_score
        )
        
        return {
            'focus_score': focus_score,
            'contrast_score': contrast_score,
            'is_acceptable': is_acceptable,
            'warnings': [] if is_acceptable else [
                'Low focus score' if focus_score < self.min_focus_score else None,
                'Low contrast score' if contrast_score < self.min_contrast_score else None
            ]
        }

def run_stomata_analysis(
    image: np.ndarray,
    model_id: str,
    settings: Dict[str, Any]
) -> Dict[str, Any]:
    """Run stomata analysis on a single image with enhanced preprocessing and logging.
    
    Preprocessing Pipeline:
    1. Initial Denoising (Non-local means)
       - Purpose: Remove noise while preserving edges
       - Parameters:
         * h: Filter strength (default: 10)
         * template_size: Size of template patch (default: 7)
         * search_size: Size of search window (default: 21)
       - Output: Denoised grayscale image
    
    2. Contrast Enhancement (CLAHE)
       - Purpose: Improve local contrast
       - Parameters:
         * clip_limit: Contrast limit (default: 2.0)
         * grid_size: Size of grid for local contrast (default: 8)
       - Output: Contrast-enhanced image
    
    3. Local Contrast Enhancement
       - Purpose: Enhance local details
       - Parameters:
         * kernel_size: Size of Gaussian kernel (default: 25)
         * alpha: Enhancement factor (default: 1.5)
         * beta: Subtraction factor (default: -0.5)
       - Output: Locally enhanced image
    
    4. Quality Assessment
       - Purpose: Evaluate image quality
       - Metrics:
         * Focus score: Measure of image sharpness
         * Contrast score: Measure of image contrast
       - Output: Quality metrics and warnings
    
    Args:
        image: Input image as numpy array
        model_id: Model identifier
        settings: Analysis settings
        
    Returns:
        Dictionary containing analysis results
    """
    # Initialize preprocessing steps tracking
    preprocessing_steps: List[PreprocessingStep] = []
    debug_dir = Path("data/debug")
    debug_dir.mkdir(parents=True, exist_ok=True)
    timestamp = time.strftime("%Y%m%d-%H%M%S")
    
    try:
        # Initialize quality checker
        quality_checker = ImageQualityChecker(
            min_focus_score=settings.get('quality', {}).get('min_focus_score', 0.6),
            min_contrast_score=settings.get('quality', {}).get('min_contrast_score', 0.5)
        )
        
        # Get model
        model = get_model(model_id)
        if model is None:
            raise ValueError(f"Failed to load model: {model_id}")
        
        # Convert to grayscale if needed
        if len(image.shape) == 3:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        else:
            gray = image.copy()
        
        preprocessing_steps.append(PreprocessingStep(
            name="Original",
            description="Input image converted to grayscale",
            image=gray,
            timestamp=datetime.now()
        ))
        
        # 1. Initial denoising with adaptive parameters
        h = settings.get('denoising', {}).get('h', 10)
        template_size = settings.get('denoising', {}).get('template_size', 7)
        search_size = settings.get('denoising', {}).get('search_size', 21)
        
        denoised = cv2.fastNlMeansDenoising(
            gray, 
            None, 
            h=h, 
            templateWindowSize=template_size, 
            searchWindowSize=search_size
        )
        
        preprocessing_steps.append(PreprocessingStep(
            name="Denoised",
            description=f"Non-local means denoising (h={h}, template={template_size}, search={search_size})",
            image=denoised,
            timestamp=datetime.now()
        ))
        
        # 2. Enhance contrast with adaptive parameters
        contrast_clip_limit = settings.get('contrast', {}).get('clip_limit', 2.0)
        contrast_grid_size = settings.get('contrast', {}).get('grid_size', 8)
        contrast_enhanced = enhance_contrast(
            denoised,
            clip_limit=contrast_clip_limit,
            grid_size=contrast_grid_size
        )
        
        preprocessing_steps.append(PreprocessingStep(
            name="Contrast Enhanced",
            description=f"CLAHE contrast enhancement (clip_limit={contrast_clip_limit}, grid_size={contrast_grid_size})",
            image=contrast_enhanced,
            timestamp=datetime.now()
        ))
        
        # 3. Local contrast enhancement with adaptive parameters
        kernel_size = settings.get('local_contrast', {}).get('kernel_size', 25)
        local_mean = cv2.GaussianBlur(contrast_enhanced, (kernel_size, kernel_size), 0)
        local_contrast = cv2.addWeighted(
            contrast_enhanced, 
            settings.get('local_contrast', {}).get('alpha', 1.5),
            local_mean, 
            settings.get('local_contrast', {}).get('beta', -0.5),
            0
        )
        
        preprocessing_steps.append(PreprocessingStep(
            name="Local Contrast",
            description=f"Local contrast enhancement (kernel_size={kernel_size})",
            image=local_contrast,
            timestamp=datetime.now()
        ))
        
        # Save preprocessing steps
        for step in preprocessing_steps:
            step_path = debug_dir / f"{step.name.lower()}_{timestamp}.png"
            cv2.imwrite(str(step_path), step.image)
        
        # Check image quality
        quality_results = quality_checker.check_quality(local_contrast)
        if not quality_results['is_acceptable']:
            logger.warning(f"Image quality check failed: {quality_results['warnings']}")
        
        # Run model analysis
        result = model.analyze(local_contrast)
        
        # Add quality scores and preprocessing steps
        result['quality_scores'] = quality_results
        result['preprocessing_steps'] = [
            {
                'name': step.name,
                'description': step.description,
                'image': image_to_base64(step.image),
                'timestamp': step.timestamp.isoformat()
            }
            for step in preprocessing_steps
        ]
        
        # Add mask files
        result['mask_files'] = {
            'binary': str(debug_dir / f"binary_mask_{timestamp}.png"),
            'colored': str(debug_dir / f"colored_mask_{timestamp}.png"),
            'overlay': str(debug_dir / f"overlay_{timestamp}.png")
        }
        
        return result
        
    except Exception as e:
        logger.error(f"Analysis failed: {str(e)}", exc_info=True)
        return {
            'error': str(e),
            'detections': [],
            'density': {
                'count': 0,
                'density_per_mm2': 0,
                'average_area': 0,
                'std_area': 0,
                'image_area_mm2': 0
            },
            'visualizations': {
                'mask_overlay': '',
                'boxes_overlay': ''
            },
            'quality_scores': {
                'focus': 0,
                'contrast': 0,
                'is_acceptable': False,
                'warnings': ['Analysis failed']
            },
            'mask_files': {},
            'preprocessing_steps': [
                {
                    'name': step.name,
                    'description': step.description,
                    'image': image_to_base64(step.image),
                    'timestamp': step.timestamp.isoformat()
                }
                for step in preprocessing_steps
            ] if preprocessing_steps else []
        }

def process_tiles(
    tiles: List[Dict[str, Any]],
    settings: Dict[str, Any],
    model_id: str
) -> List[Dict[str, Any]]:
    """Process multiple image tiles in parallel.
    
    Args:
        tiles: List of tile dictionaries containing image data and coordinates
        settings: Analysis settings
        model_id: Model identifier
        
    Returns:
        List of analysis results for each tile
    """
    tile_results = []
    for i, tile in enumerate(tiles):
        logger.info(f"Processing tile {i+1} of {len(tiles)} (R{tile['coords']['y']} C{tile['coords']['x']})")
        try:
            # Convert base64 to image
            image = base64_to_image(tile['imageDataUrl'])
            if image is None:
                raise ValueError("Failed to decode image")
                
            # Run analysis
            result = run_stomata_analysis(image, model_id, settings)
            
            # Add coordinates
            result['coords'] = tile['coords']
            result['queue_position'] = i
            
            tile_results.append(result)
            
        except Exception as e:
            logger.error(f"Error processing tile: {str(e)}")
            tile_results.append({
                'error': str(e),
                'coords': tile['coords'],
                'queue_position': i
            })
            
    return tile_results

def analyze_single_image(
    image_data_url: str,
    settings: Optional[Dict[str, Any]] = None,
    model_id: str = "cellpose_cyto",
    coords: Optional[Dict[str, int]] = None,
    queue_position: Optional[int] = None
) -> Dict[str, Any]:
    """Analyze a single image with the given settings.
    
    Args:
        image_data_url: Base64 encoded image data
        settings: Analysis settings
        model_id: Model identifier
        coords: Tile coordinates
        queue_position: Position in processing queue
        
    Returns:
        Dictionary containing analysis results
    """
    try:
        # Convert base64 to image
        image = base64_to_image(image_data_url)
        if image is None:
            raise ValueError("Failed to decode image")
            
        # Run analysis
        result = run_stomata_analysis(image, model_id, settings or {})
        
        # Add coordinates if provided
        if coords:
            result['coords'] = coords
            
        # Add queue position if provided
        if queue_position is not None:
            result['queue_position'] = queue_position
            
        return result
        
    except Exception as e:
        logger.error(f"Error in analyze_single_image: {str(e)}")
        raise 