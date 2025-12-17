import os
import logging
from pathlib import Path
from typing import Optional, Dict, Any
import numpy as np
import cv2
import torch
import torch.nn as nn
import torch.nn.functional as F

logger = logging.getLogger(__name__)

def load_model(model_path: str, device: str = 'cuda') -> Optional[nn.Module]:
    """Load a PyTorch model from file.
    
    Args:
        model_path: Path to the model file
        device: Device to load the model on ('cuda' or 'cpu')
        
    Returns:
        Loaded model or None if loading fails
    """
    try:
        # Check if model file exists
        if not os.path.exists(model_path):
            logger.error(f"Model file not found: {model_path}")
            return None
            
        # Load model
        model = torch.load(model_path, map_location=device)
        model.eval()
        
        return model
        
    except Exception as e:
        logger.error(f"Error loading model: {str(e)}")
        return None

def preprocess_image(image: np.ndarray, 
                    target_size: tuple = (256, 256),
                    normalize: bool = True) -> torch.Tensor:
    """Preprocess image for model input.
    
    Args:
        image: Input image as numpy array
        target_size: Target size for resizing
        normalize: Whether to normalize pixel values
        
    Returns:
        Preprocessed image as torch tensor
    """
    try:
        # Convert to float32
        image = image.astype(np.float32)
        
        # Normalize to 0-1 range
        if normalize:
            image = image / 255.0
            
        # Resize if needed
        if image.shape[:2] != target_size:
            image = cv2.resize(image, target_size, 
                             interpolation=cv2.INTER_AREA)
            
        # Add batch and channel dimensions
        if len(image.shape) == 2:
            image = np.expand_dims(image, axis=0)
        image = np.expand_dims(image, axis=0)
        
        # Convert to torch tensor
        tensor = torch.from_numpy(image)
        
        return tensor
        
    except Exception as e:
        logger.error(f"Error preprocessing image: {str(e)}")
        return torch.zeros((1, 1, *target_size))

def postprocess_output(output: torch.Tensor,
                      threshold: float = 0.5) -> np.ndarray:
    """Postprocess model output to binary mask.
    
    Args:
        output: Model output tensor
        threshold: Threshold for binary conversion
        
    Returns:
        Binary mask as numpy array
    """
    try:
        # Convert to numpy
        output = output.detach().cpu().numpy()
        
        # Apply sigmoid if needed
        if output.max() > 1.0:
            output = 1 / (1 + np.exp(-output))
            
        # Threshold
        mask = (output > threshold).astype(np.uint8)
        
        return mask[0, 0]  # Remove batch and channel dimensions
        
    except Exception as e:
        logger.error(f"Error postprocessing output: {str(e)}")
        return np.zeros_like(output[0, 0].cpu().numpy())

def run_inference(model: nn.Module,
                 image: np.ndarray,
                 device: str = 'cuda',
                 target_size: tuple = (256, 256),
                 threshold: float = 0.5) -> Optional[np.ndarray]:
    """Run model inference on an image.
    
    Args:
        model: PyTorch model
        image: Input image
        device: Device to run inference on
        target_size: Target size for preprocessing
        threshold: Threshold for binary conversion
        
    Returns:
        Binary mask or None if inference fails
    """
    try:
        # Preprocess image
        tensor = preprocess_image(image, target_size)
        tensor = tensor.to(device)
        
        # Run inference
        with torch.no_grad():
            output = model(tensor)
            
        # Postprocess output
        mask = postprocess_output(output, threshold)
        
        return mask
        
    except Exception as e:
        logger.error(f"Error running inference: {str(e)}")
        return None

def get_model_info(model_path: str) -> Dict[str, Any]:
    """Get information about a model.
    
    Args:
        model_path: Path to the model file
        
    Returns:
        Dictionary containing model information
    """
    try:
        # Load model
        model = load_model(model_path, device='cpu')
        if model is None:
            return {}
            
        # Get model info
        info = {
            'path': model_path,
            'name': os.path.basename(model_path),
            'parameters': sum(p.numel() for p in model.parameters()),
            'trainable_parameters': sum(p.numel() for p in model.parameters() 
                                     if p.requires_grad),
            'device': next(model.parameters()).device.type
        }
        
        return info
        
    except Exception as e:
        logger.error(f"Error getting model info: {str(e)}")
        return {} 