import cv2
import numpy as np
import base64
from typing import Optional, Tuple, Union
from pathlib import Path
import logging
import io
from PIL import Image

logger = logging.getLogger(__name__)

def base64_to_image(base64_string: str) -> Optional[np.ndarray]:
    """Convert base64 string to numpy array.
    
    Args:
        base64_string: Base64 encoded image data
        
    Returns:
        Image as numpy array or None if conversion fails
    """
    try:
        # Remove data URL prefix if present
        if ',' in base64_string:
            base64_string = base64_string.split(',')[1]
            
        # Decode base64
        image_data = base64.b64decode(base64_string)
        
        # Convert to numpy array
        image = Image.open(io.BytesIO(image_data))
        return np.array(image)
        
    except Exception as e:
        print(f"Error converting base64 to image: {str(e)}")
        return None

def image_to_base64(image: np.ndarray) -> str:
    """Convert numpy array to base64 string.
    
    Args:
        image: Image as numpy array
        
    Returns:
        Base64 encoded image data
    """
    try:
        # Convert to PIL Image
        pil_image = Image.fromarray(image)
        
        # Convert to bytes
        buffer = io.BytesIO()
        pil_image.save(buffer, format="PNG")
        
        # Encode to base64
        return base64.b64encode(buffer.getvalue()).decode('utf-8')
        
    except Exception as e:
        print(f"Error converting image to base64: {str(e)}")
        return ""

def enhance_contrast(image: np.ndarray) -> np.ndarray:
    """Enhance image contrast using CLAHE.
    
    Args:
        image: Input image
        
    Returns:
        Contrast enhanced image
    """
    try:
        # Create CLAHE object
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8,8))
        
        # Apply CLAHE
        return clahe.apply(image)
        
    except Exception as e:
        print(f"Error enhancing contrast: {str(e)}")
        return image

def calculate_focus_score(image: np.ndarray) -> float:
    """Calculate image focus score using Laplacian variance.
    
    Args:
        image: Input image
        
    Returns:
        Focus score between 0 and 1
    """
    try:
        # Calculate Laplacian
        laplacian = cv2.Laplacian(image, cv2.CV_64F)
        
        # Calculate variance
        variance = np.var(laplacian)
        
        # Normalize to 0-1 range
        return min(1.0, variance / 1000.0)
        
    except Exception as e:
        print(f"Error calculating focus score: {str(e)}")
        return 0.0

def calculate_contrast_score(image: np.ndarray) -> float:
    """Calculate image contrast score using histogram analysis.
    
    Args:
        image: Input image
        
    Returns:
        Contrast score between 0 and 1
    """
    try:
        # Calculate histogram
        hist = cv2.calcHist([image], [0], None, [256], [0,256])
        
        # Normalize histogram
        hist = hist.flatten() / hist.sum()
        
        # Calculate entropy
        entropy = -np.sum(hist * np.log2(hist + 1e-10))
        
        # Normalize to 0-1 range
        return min(1.0, entropy / 8.0)
        
    except Exception as e:
        print(f"Error calculating contrast score: {str(e)}")
        return 0.0

def resize_image(image: np.ndarray, max_size: int = 1024) -> Tuple[np.ndarray, float]:
    """Resize image while maintaining aspect ratio.
    
    Args:
        image: Input image
        max_size: Maximum dimension size
        
    Returns:
        Tuple of (resized image, scale factor)
    """
    try:
        # Get current dimensions
        height, width = image.shape[:2]
        
        # Calculate scale factor
        scale = min(max_size / width, max_size / height)
        
        if scale < 1:
            # Calculate new dimensions
            new_width = int(width * scale)
            new_height = int(height * scale)
            
            # Resize image
            resized = cv2.resize(image, (new_width, new_height), 
                               interpolation=cv2.INTER_AREA)
            return resized, scale
        else:
            return image, 1.0
            
    except Exception as e:
        print(f"Error resizing image: {str(e)}")
        return image, 1.0

def save_image(image: Union[np.ndarray, str], output_path: Union[str, Path], 
               create_dir: bool = True) -> bool:
    """Save image data to a file.
    
    Args:
        image: Image data as numpy array or base64 string
        output_path: Path where to save the image
        create_dir: Whether to create parent directories if they don't exist
        
    Returns:
        bool: True if save was successful, False otherwise
    """
    try:
        # Convert output_path to Path object
        output_path = Path(output_path)
        
        # Create directory if needed
        if create_dir:
            output_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Handle base64 string input
        if isinstance(image, str):
            image = base64_to_image(image)
            if image is None:
                return False
        
        # Save image
        success = cv2.imwrite(str(output_path), image)
        if success:
            logger.info(f"Image saved to {output_path}")
        else:
            logger.error(f"Failed to save image to {output_path}")
        return success
        
    except Exception as e:
        logger.error(f"Error saving image: {str(e)}")
        return False 