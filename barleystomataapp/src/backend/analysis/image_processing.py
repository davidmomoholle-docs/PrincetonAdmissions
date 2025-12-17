import cv2
import numpy as np
import logging

logger = logging.getLogger(__name__)

def enhance_dark_areas(image: np.ndarray, threshold_percent: int = 40, strength: float = 0.8) -> np.ndarray:
    """Enhance dark areas in the image."""
    try:
        # Convert to LAB color space
        lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
        l_channel = lab[:,:,0]
        
        # Calculate absolute threshold
        absolute_threshold = int((threshold_percent / 100) * 255)
        
        # Create mask for dark regions
        dark_mask = l_channel < absolute_threshold
        
        # Enhance dark regions
        l_channel[dark_mask] = np.clip(
            l_channel[dark_mask] * (1 + strength * 2.0),
            0,
            255
        ).astype(np.uint8)
        
        # Convert back to BGR
        lab[:,:,0] = l_channel
        enhanced = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
        
        return enhanced
    except Exception as e:
        logger.error(f"Error in enhance_dark_areas: {str(e)}")
        return image

def calculate_quality_scores(image: np.ndarray) -> dict:
    """Calculate image quality scores (focus and contrast)."""
    try:
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        
        # Calculate focus score using Laplacian variance
        laplacian = cv2.Laplacian(gray, cv2.CV_64F)
        focus_score = float(np.var(laplacian))
        
        # Calculate contrast score using standard deviation
        contrast_score = float(np.std(gray))
        
        # Normalize scores to 0-1 range
        focus_score = min(1.0, focus_score / 1000.0)  # Adjust divisor based on your images
        contrast_score = min(1.0, contrast_score / 128.0)  # Adjust divisor based on your images
        
        return {
            "focus": focus_score,
            "contrast": contrast_score
        }
    except Exception as e:
        logger.error(f"Error in calculate_quality_scores: {str(e)}")
        return {
            "focus": 0.0,
            "contrast": 0.0
        } 