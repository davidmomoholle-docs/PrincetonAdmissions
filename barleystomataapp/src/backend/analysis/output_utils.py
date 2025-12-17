import cv2
import base64
import io
import logging
import numpy as np

logger = logging.getLogger(__name__)

def encode_image_to_base64(image: np.ndarray) -> str:
    """Encode an image to base64 string."""
    try:
        # Convert image to bytes
        _, buffer = cv2.imencode('.png', image)
        # Convert bytes to base64
        img_str = base64.b64encode(buffer).decode('utf-8')
        return img_str
    except Exception as e:
        logger.error(f"Error in encode_image_to_base64: {str(e)}")
        return "" 