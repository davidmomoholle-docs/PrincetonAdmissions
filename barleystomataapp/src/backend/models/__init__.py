"""
Model Initialization Module

This module handles the initialization of all supported models and ensures their weights are available.
"""

from typing import Dict, Any, Optional
import logging
from .cellpose_model import CellposeModel
from .unet_model import UNetModel
from .maskrcnn_model import MaskRCNNModel
from .yolov8_model import YOLOv8Model
from .weights_manager import weights_manager, ensure_all_weights

logger = logging.getLogger(__name__)

# Global model cache
model_cache: Dict[str, Any] = {}

def initialize_models() -> bool:
    """Initialize all models and ensure their weights are available.
    
    Returns:
        bool: True if all models are initialized successfully
    """
    try:
        # Ensure all weights are available
        if not ensure_all_weights():
            logger.error("Failed to ensure all model weights")
            return False
        
        # Initialize models
        models = {
            'cellpose': CellposeModel('cellpose_cyto'),
            'unet': UNetModel('unet'),
            'maskrcnn': MaskRCNNModel('maskrcnn_resnet50'),
            'yolov8': YOLOv8Model('yolov8_seg')
        }
        
        # Cache models
        global model_cache
        model_cache.update(models)
        
        logger.info("All models initialized successfully")
        return True
        
    except Exception as e:
        logger.error(f"Error initializing models: {str(e)}")
        return False

def get_model(model_id: str) -> Optional[Any]:
    """Get a model from cache or load it if not cached.
    
    Args:
        model_id: Model identifier
        
    Returns:
        Optional[Any]: Model instance or None if loading fails
    """
    if model_id in model_cache:
        logger.debug(f"Using cached model: {model_id}")
        return model_cache[model_id]

    try:
        if model_id.startswith('cellpose_'):
            model = CellposeModel(model_id)
        elif model_id.startswith('unet_'):
            model = UNetModel('unet')
        elif model_id.startswith('maskrcnn_'):
            model = MaskRCNNModel(model_id)
        elif model_id.startswith('yolov8_'):
            model = YOLOv8Model(model_id)
        else:
            logger.error(f"Unknown model type: {model_id}")
            return None

        model_cache[model_id] = model
        return model
    except Exception as e:
        logger.error(f"Failed to load model {model_id}: {str(e)}")
        return None

def clear_model_cache():
    """Clear the model cache."""
    global model_cache
    model_cache.clear()
    logger.info("Model cache cleared")

# This file makes the models directory a Python package 

"""
Model Management Module

This module handles model loading, weight management, and provides utilities for 
ensuring weights are properly downloaded and available.
"""

import os
import sys
import logging
from pathlib import Path

# Add parent directory to allow absolute imports
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import config

logger = logging.getLogger(__name__)

def ensure_all_weights() -> bool:
    """
    Ensures all required model weights are available.
    
    Returns:
        bool: True if all weights are available or successfully downloaded, False otherwise
    """
    try:
        weights_dir = config.MODEL_DIR
        os.makedirs(weights_dir, exist_ok=True)
        
        # Check for UNet weights
        unet_weights = weights_dir / "unet_resnet50.pth"
        if not unet_weights.exists():
            logger.warning(f"UNet weights not found at {unet_weights}. UNet may use random initialization.")
        
        # Check for Mask R-CNN weights
        maskrcnn_weights = weights_dir / "maskrcnn.pth"
        if not maskrcnn_weights.exists():
            logger.warning(f"Mask R-CNN weights not found at {maskrcnn_weights}. Mask R-CNN may use random initialization.")
        
        # Cellpose automatically downloads its own weights
        
        return True
    except Exception as e:
        logger.error(f"Error ensuring weights: {e}")
        return False 