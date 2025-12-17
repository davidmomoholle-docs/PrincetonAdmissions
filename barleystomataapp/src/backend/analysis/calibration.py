import numpy as np
import logging

logger = logging.getLogger(__name__)

def calculate_area_mm2(pixel_area: float, magnification: float, pixel_size: float) -> float:
    """Calculate area in mm² from pixel area using calibration parameters."""
    try:
        # Convert pixel area to mm²
        # Area = (pixel_area * pixel_size²) / (magnification²)
        area_mm2 = (pixel_area * (pixel_size ** 2)) / (magnification ** 2)
        return float(area_mm2)
    except Exception as e:
        logger.error(f"Error in calculate_area_mm2: {str(e)}")
        return 0.0

def calculate_pixel_area_from_settings(settings) -> float:
    """Calculate pixel area from settings."""
    try:
        # Support both dict and object
        if isinstance(settings, dict):
            diameter = settings.get('stomataSize', {}).get('diameter', 30)
        else:
            # Assume object with stomataSize attribute or diameter attribute
            if hasattr(settings, 'stomataSize') and hasattr(settings.stomataSize, 'diameter'):
                diameter = settings.stomataSize.diameter
            elif hasattr(settings, 'diameter'):
                diameter = settings.diameter
            else:
                diameter = 30
        # Calculate area in pixels (assuming circular stomata)
        area = np.pi * (diameter / 2) ** 2
        return float(area)
    except Exception as e:
        logger.error(f"Error in calculate_pixel_area_from_settings: {str(e)}")
        return 0.0

def calculate_density(count: int, image_area_mm2: float) -> float:
    """Calculate stomata density per mm²."""
    try:
        if image_area_mm2 <= 0:
            return 0.0
        return float(count) / image_area_mm2
    except Exception as e:
        logger.error(f"Error in calculate_density: {str(e)}")
        return 0.0 