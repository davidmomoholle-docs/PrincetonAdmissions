import numpy as np
import logging
from typing import Dict, Any, Optional
from cellpose import models
import torch
import torchvision
from torchvision.models.detection import MaskRCNN
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
from torchvision.models.detection.mask_rcnn import MaskRCNNPredictor
import sys
import os
from pathlib import Path

# Import config settings
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import config

logger = logging.getLogger(__name__)

# --- Model Cache --- 
# Cache for loaded segmentation models { cache_key: model_object }
model_cache: Dict[str, Any] = {}

# --- Model Loading --- 
def get_segmentation_model(model_id: str) -> Any:
    """Loads or retrieves a segmentation model from cache based on ID."""
    global model_cache
    
    # Use configured settings for device and model directory
    use_gpu = config.USE_GPU
    model_dir = config.MODEL_DIR
    cache_key = f"{model_id}_{'gpu' if use_gpu else 'cpu'}"

    if cache_key in model_cache:
        logger.debug(f"Using cached segmentation model: {cache_key}")
        return model_cache[cache_key]

    logger.info(f"Loading segmentation model: {model_id} onto {'GPU' if use_gpu else 'CPU'}...")
    model = None
    model_type = 'unknown' # Track model type for run_segmentation
    device = torch.device("cuda" if use_gpu else "cpu")

    try:
        # --- Cellpose Models --- 
        if model_id.startswith('cellpose_'):
            model_type = 'cellpose'
            cellpose_type = model_id.replace('cellpose_', '') # e.g., 'cyto', 'cyto2', 'nuclei'
            
            if cellpose_type in ['cyto', 'cyto2', 'nuclei']: 
                logger.info(f"Loading standard Cellpose model: {cellpose_type}")
                model = models.Cellpose(gpu=use_gpu, model_type=cellpose_type)
            else:
                # Assume it's a custom Cellpose model filename (without _cyto_0 etc.)
                custom_model_path_found = None
                # Look for model files within the configured MODEL_DIR
                possible_paths = [
                    model_dir / cellpose_type, 
                    model_dir / f"{cellpose_type}_cyto_0", # Common naming
                    model_dir / f"{cellpose_type}.pth" # Allow direct .pth
                ]
                for path in possible_paths:
                    if path.is_file():
                        custom_model_path_found = path
                        break
                
                if custom_model_path_found:
                    logger.info(f"Loading custom Cellpose model from: {custom_model_path_found}")
                    model = models.CellposeModel(gpu=use_gpu, pretrained_model=str(custom_model_path_found))
                else:
                    logger.error(f"Custom Cellpose model file not found for id: {cellpose_type} in {model_dir}")
                    raise ValueError(f"Custom Cellpose model '{cellpose_type}' not found.")
        
        # --- U-Net (ResNet50 Backbone) Models --- 
        elif model_id.startswith('unet_resnet50_'):
            model_type = 'unet_resnet50'
            unet_model_name = model_id.replace('unet_resnet50_', '') # e.g., 'v1'
            model_path = model_dir / f"unet_resnet50_{unet_model_name}.pth"
            
            # Check if model file exists
            if not model_path.is_file():
                 raise ValueError(f"U-Net+ResNet50 model file not found: {model_path}")
            
            logger.info(f"Loading U-Net+ResNet50 model: {model_path}")
            
            # Import UNetModel from our models directory
            from models.unet_model import UNetModel
            
            # Create UNet model instance
            model = UNetModel(model_id)
            
            # Load the model weights
            model.load_model()
            
            # Log successful loading
            logger.info(f"Successfully loaded UNet model: {model_id}")
        
        # --- Mask R-CNN Models --- 
        elif model_id.startswith('maskrcnn_'):
            model_type = 'maskrcnn'
            maskrcnn_model_name = model_id.replace('maskrcnn_', '') # e.g., 'v1'
            # Custom logic: if model_id is 'maskrcnn_v1', use 'maskrcnn.pth'
            if model_id == 'maskrcnn_v1':
                model_path = model_dir / 'maskrcnn.pth'
            else:
                model_path = model_dir / f"{maskrcnn_model_name}.pth"
            # Check if model file exists
            if not model_path.is_file():
                 raise ValueError(f"Mask R-CNN model file not found: {model_path}")
            logger.info(f"Loading Mask R-CNN model: {model_path}")
            from models.maskrcnn_model import MaskRCNNModel
            model = MaskRCNNModel(model_id)
            model.load_model()
            logger.info(f"Successfully loaded Mask R-CNN model: {model_id}")
        else:
            logger.error(f"Unknown model ID prefix: {model_id}. Expected 'cellpose_', 'unet_resnet50_', or 'maskrcnn_'.")
            raise ValueError(f"Unknown model type for ID: {model_id}")

        if model is not None:
            logger.info(f"Successfully loaded model: {model_id}")
            # Store the actual model object and its type string
            model_cache[cache_key] = {"model": model, "type": model_type}
            return model_cache[cache_key]
        else:
             logger.error(f"Model loading resulted in None for {model_id}, type {model_type}. Check implementation.")
             raise RuntimeError(f"Failed to load model {model_id} (returned None). Check logs.")

    except Exception as e:
        logger.exception(f"Failed during model loading for {model_id}. Type: {model_type}")
        raise RuntimeError(f"Failed to load model '{model_id}': {e}") from e

# --- Model Inference --- 
def run_segmentation(model_info: Dict[str, Any], image: np.ndarray, settings: dict) -> Optional[np.ndarray]:
    """Runs segmentation using the appropriate method for the model type."""
    
    model_object = model_info.get("model")
    model_type = model_info.get("type")
    
    if model_object is None or model_type == 'unknown':
        logger.error("Invalid model info passed to run_segmentation.")
        return None
        
    logger.info(f"Running segmentation with model type: {model_type}")
    device = torch.device("cuda" if config.USE_GPU else "cpu")
    masks = None
    try:
        if model_type == 'cellpose':
            diameter_setting = settings.get('cellpose', {}).get('diameter')
            # Use configured flow threshold
            flow_thresh = config.CELLPOSE_FLOW_THRESHOLD
            
            # Cellpose specific inference
            masks, flows, styles, diams = model_object.eval(
                image,
                diameter=diameter_setting, 
                channels=[0, 0], 
                flow_threshold=flow_thresh, 
                do_3D=False
            )
            
        elif model_type == 'unet_resnet50':
            # Use UNetModel analyze method which handles preprocessing and postprocessing
            result = model_object.analyze(image)
            
            # Extract masks from result
            masks = result.get('masks', None)
            
            if masks is None:
                logger.warning("UNet model did not return any masks")
                masks = np.zeros(image.shape[:2], dtype=np.uint16)
            
        elif model_type == 'maskrcnn':
            # Use MaskRCNNModel analyze method which handles preprocessing and postprocessing
            result = model_object.analyze(image)
            
            # Extract masks from result
            masks = result.get('masks', None)
            
            if masks is None:
                logger.warning("Mask R-CNN model did not return any masks")
                masks = np.zeros(image.shape[:2], dtype=np.uint16)
        else:
            logger.error(f"Unsupported model type encountered in run_segmentation: {model_type}")
            return None
            
        # Ensure masks is uint16 or similar integer type expected by downstream
        if masks is not None:
            masks = masks.astype(np.uint16)
            logger.info(f"Segmentation completed. Found {np.max(masks)} objects.")
        else: 
            logger.warning("Segmentation run returned None.")
            
        return masks

    except Exception as e:
        logger.exception(f"Error during segmentation run for model type {model_type}")
        # Optionally return None or raise a specific exception
        return None # Indicates failure 