import torch
from diffusers import StableDiffusionInpaintPipeline
from PIL import Image
import numpy as np
import cv2
import io
import base64
import logging
from typing import Optional, Dict, Any
import traceback
from utils.image_utils import image_to_base64, base64_to_image

# Note: This uses Stable Diffusion, which is likely overkill and slow
# for simple dark area enhancement. Consider using simpler methods
# from image_processing.py unless true artifact removal is needed.

# Additionally, this class initializes the model globally on import,
# which might be memory-intensive. Consider lazy loading or placing
# initialization within a function if not always needed.

logger = logging.getLogger(__name__)

class InpaintingProcessor:
    def __init__(self):
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.pipeline = None
        try:
            logger.info("Initializing Stable Diffusion Inpainting pipeline...")
            # Consider using a less resource-intensive model if possible
            self.pipeline = StableDiffusionInpaintPipeline.from_pretrained(
                "stabilityai/stable-diffusion-2-inpainting",
                torch_dtype=torch.float32 if self.device == "cpu" else torch.float16
            )
            self.pipeline = self.pipeline.to(self.device)
            logger.info(f"Stable Diffusion Inpainting pipeline loaded on {self.device}.")
        except Exception as e:
            logger.error(f"Failed to load Stable Diffusion Inpainting model: {e}", exc_info=True)
            # Allow graceful failure if the model isn't essential or dependencies are missing
            self.pipeline = None
        
    def detect_dark_regions(self, image: np.ndarray, threshold: int = 30) -> np.ndarray:
        """Detect dark regions in the image using luminance thresholding."""
        # Convert to grayscale if needed
        if len(image.shape) == 3:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) # Assuming BGR input from OpenCV
        else:
            gray = image
            
        # Create mask for dark regions
        mask = (gray < threshold).astype(np.uint8) * 255
        # Apply morphological operations to clean up the mask
        kernel = np.ones((5,5), np.uint8)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        return mask
    
    # This method uses Stable Diffusion - likely very slow!
    def apply_sd_inpainting(self, image: Image.Image, mask: Image.Image, prompt: str = "microscopic image background", strength: float = 0.8) -> Optional[Image.Image]:
        """Applies Stable Diffusion inpainting."""
        if not self.pipeline:
            logger.error("Stable Diffusion pipeline not available for inpainting.")
            return None
        try:
            logger.info("Applying Stable Diffusion inpainting...")
            # Resize for SD if necessary (often needs 512x512)
            # original_size = image.size
            # image = image.resize((512, 512))
            # mask = mask.resize((512, 512))
            
            inpainted_image = self.pipeline(
                prompt=prompt,
                image=image,
                mask_image=mask,
                strength=strength,
                guidance_scale=7.5 # Default, can be adjusted
            ).images[0]
            
            # Resize back if needed
            # inpainted_image = inpainted_image.resize(original_size)
            logger.info("Stable Diffusion inpainting completed.")
            return inpainted_image
        except Exception as e:
            logger.error(f"Error during Stable Diffusion inpainting: {e}", exc_info=True)
            return None

    # This method uses OpenCV inpainting - much faster
    def apply_cv2_inpainting(self, image_cv: np.ndarray, mask_cv: np.ndarray, method='telea') -> Optional[np.ndarray]:
        """Applies OpenCV inpainting (INPAINT_TELEA or INPAINT_NS)."""
        try:
            logger.info(f"Applying OpenCV inpainting (method: {method})...")
            if method == 'ns':
                result = cv2.inpaint(image_cv, mask_cv, 3, cv2.INPAINT_NS)
            else: # Default to Telea
                result = cv2.inpaint(image_cv, mask_cv, 3, cv2.INPAINT_TELEA)
            logger.info("OpenCV inpainting completed.")
            return result
        except Exception as e:
            logger.error(f"Error during OpenCV inpainting: {e}", exc_info=True)
            return None

    # Example usage function (combines detection and CV2 inpainting)
    def process_image_cv2(self, image_data_url: str, threshold: int = 30, method='telea') -> Optional[str]:
        """Detects dark areas and applies OpenCV inpainting.
        Returns base64 encoded image URL or None.
        """
        try:
            logger.info("Starting OpenCV inpainting process")
            # Decode base64
            try:
                prefix, encoded = image_data_url.split(',', 1)
                image_bytes = base64.b64decode(encoded)
                nparr = np.frombuffer(image_bytes, np.uint8)
                img_cv = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                if img_cv is None: raise ValueError("Failed to decode image")
            except Exception as e:
                logger.error(f"Failed to decode base64 image: {e}")
                return None

            # Detect dark regions
            mask_cv = self.detect_dark_regions(img_cv, threshold=threshold)
            if np.sum(mask_cv) == 0:
                logger.info("No dark regions detected, returning original image.")
                return image_data_url # No need to inpaint

            # Apply CV2 inpainting
            inpainted_img = self.apply_cv2_inpainting(img_cv, mask_cv, method=method)
            if inpainted_img is None:
                return None

            # Encode result back to base64
            try:
                _, buffer = cv2.imencode('.png', inpainted_img)
                img_base64 = base64.b64encode(buffer).decode('utf-8')
                return f"{prefix},{img_base64}"
            except Exception as e:
                logger.error(f"Failed to encode result to base64: {e}")
                return None

        except Exception as e:
            logger.error(f"Unexpected error in process_image_cv2: {e}\n{traceback.format_exc()}")
            return None 

def create_mask_for_dark_areas(image: np.ndarray, threshold_percent: int = 30) -> np.ndarray:
    """Create a binary mask for dark areas in the image."""
    if len(image.shape) == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    else:
        gray = image
    
    absolute_threshold = int((threshold_percent / 100) * 255)
    _, mask = cv2.threshold(gray, absolute_threshold, 255, cv2.THRESH_BINARY_INV)

    kernel = np.ones((5,5), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    return mask

def apply_traditional_inpainting(image: np.ndarray, dark_settings: Dict[str, Any]) -> Optional[np.ndarray]:
    """Apply traditional dark area enhancement."""
    try:
        is_grayscale = len(image.shape) == 2 or (len(image.shape) == 3 and image.shape[2] == 1)
        
        if is_grayscale:
            enhanced = image.copy()
            dark_threshold_percent = dark_settings.get('threshold', 40)
            absolute_threshold = int((dark_threshold_percent / 100) * 255)
            dark_mask = enhanced < absolute_threshold
            
            strength = dark_settings.get('strength', 0.8)
            enhanced[dark_mask] = np.clip(
                enhanced[dark_mask] * (1 + strength * 2.0),
                0,
                255
            ).astype(np.uint8)
            
            enhanced[dark_mask] = np.clip(
                (enhanced[dark_mask] - absolute_threshold) * (1 + strength),
                0,
                255
            ).astype(np.uint8)
        else:
            lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
            l_channel = lab[:,:,0]
            
            dark_threshold_percent = dark_settings.get('threshold', 40)
            absolute_threshold = int((dark_threshold_percent / 100) * 255)
            dark_mask = l_channel < absolute_threshold
            
            strength = dark_settings.get('strength', 0.8)
            l_channel[dark_mask] = np.clip(
                l_channel[dark_mask] * (1 + strength * 2.0),
                0,
                255
            ).astype(np.uint8)
            
            l_channel[dark_mask] = np.clip(
                (l_channel[dark_mask] - absolute_threshold) * (1 + strength),
                0,
                255
            ).astype(np.uint8)
            
            lab[:,:,0] = l_channel
            enhanced = cv2.cvtColor(lab, cv2.COLOR_LAB2BGR)
        
        return enhanced
    except Exception as e:
        print(f"ERROR: Traditional dark area enhancement failed: {str(e)}")
        return None

def process_image_inpainting(image_data_url: str, dark_settings: Dict[str, Any]) -> Optional[str]:
    """Process image with inpainting and return base64 result."""
    try:
        from ..utils.image_utils import base64_to_image
        
        # Decode base64
        image = base64_to_image(image_data_url)
        if image is None:
            return None

        # Apply inpainting
        enhanced = apply_traditional_inpainting(image, dark_settings)
        if enhanced is None:
            return None

        # Convert back to base64
        return image_to_base64(enhanced)

    except Exception as e:
        print(f"Error in process_image_inpainting: {str(e)}")
        return None 