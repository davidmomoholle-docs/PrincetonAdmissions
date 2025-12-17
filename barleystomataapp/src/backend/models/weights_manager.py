"""
Model Weights Manager

This module handles the downloading and management of model weights for all supported models.
It ensures that all required weights are available before model initialization.

Supported Models:
1. Cellpose: Uses built-in pretrained models
2. UNet: Requires custom weights file
3. Mask R-CNN: Uses COCO pretrained weights
4. YOLOv8: Uses built-in pretrained model
"""

import os
import torch
import requests
from pathlib import Path
import logging
from tqdm import tqdm
import gdown
import shutil

logger = logging.getLogger(__name__)

class WeightsManager:
    """Manages model weights downloading and verification."""
    
    def __init__(self):
        """Initialize weights manager."""
        self.weights_dir = Path('models/weights')
        self.weights_dir.mkdir(parents=True, exist_ok=True)
        
        # Define weights information
        self.weights_info = {
            'maskrcnn': {
                'filename': 'mask_rcnn_R_50_FPN_3x.pth',
                'url': 'https://dl.fbaipublicfiles.com/detectron2/COCO-InstanceSegmentation/mask_rcnn_R_50_FPN_3x/137849600/model_final_f10217.pkl',
                'size': 200 * 1024 * 1024
            }
        }
    
    def download_file(self, url: str, destination: Path, expected_size: int) -> bool:
        """Download a file with progress bar.
        
        Args:
            url: URL to download from
            destination: Path to save the file
            expected_size: Expected file size in bytes
            
        Returns:
            bool: True if download successful
        """
        try:
            # Create a temporary file
            temp_file = destination.with_suffix('.tmp')
            
            # Download with progress bar
            response = requests.get(url, stream=True)
            total_size = int(response.headers.get('content-length', 0))
            
            with open(temp_file, 'wb') as f, tqdm(
                desc=f"Downloading {destination.name}",
                total=total_size,
                unit='iB',
                unit_scale=True
            ) as pbar:
                for data in response.iter_content(chunk_size=1024):
                    size = f.write(data)
                    pbar.update(size)
            
            # Verify file size
            if temp_file.stat().st_size != expected_size:
                logger.warning(f"Downloaded file size doesn't match expected size for {destination.name}")
                return False
            
            # Move temporary file to destination
            shutil.move(temp_file, destination)
            return True
            
        except Exception as e:
            logger.error(f"Error downloading {url}: {str(e)}")
            if temp_file.exists():
                temp_file.unlink()
            return False
    
    def download_weights(self, model_name: str) -> bool:
        """Download weights for a specific model.
        
        Args:
            model_name: Name of the model
            
        Returns:
            bool: True if download successful
        """
        if model_name not in self.weights_info:
            logger.error(f"Unknown model: {model_name}")
            return False
        
        info = self.weights_info[model_name]
        destination = self.weights_dir / info['filename']
        
        # Check if weights already exist
        if destination.exists():
            if destination.stat().st_size == info['size']:
                logger.info(f"Weights for {model_name} already exist")
                return True
            else:
                logger.warning(f"Existing weights for {model_name} are incomplete, downloading again")
                destination.unlink()
        
        # Download weights
        logger.info(f"Downloading weights for {model_name}")
        return self.download_file(info['url'], destination, info['size'])
    
    def verify_weights(self, model_name: str) -> bool:
        """Verify if weights exist and are valid.
        
        Args:
            model_name: Name of the model
            
        Returns:
            bool: True if weights are valid
        """
        if model_name not in self.weights_info:
            logger.error(f"Unknown model: {model_name}")
            return False
        
        info = self.weights_info[model_name]
        weights_path = self.weights_dir / info['filename']
        
        # Check if weights exist and have correct size
        if not weights_path.exists():
            logger.warning(f"Weights for {model_name} not found")
            return False
        
        if weights_path.stat().st_size != info['size']:
            logger.warning(f"Weights for {model_name} are incomplete")
            return False
        
        return True
    
    def ensure_weights(self, model_name: str) -> bool:
        """Ensure weights are available for a model.
        
        Args:
            model_name: Name of the model
            
        Returns:
            bool: True if weights are available
        """
        if self.verify_weights(model_name):
            return True
        
        return self.download_weights(model_name)
    
    def get_weights_path(self, model_name: str) -> Path:
        """Get the path to model weights.
        
        Args:
            model_name: Name of the model
            
        Returns:
            Path: Path to weights file
        """
        if model_name not in self.weights_info:
            raise ValueError(f"Unknown model: {model_name}")
        
        return self.weights_dir / self.weights_info[model_name]['filename']

# Create global weights manager instance
weights_manager = WeightsManager()

def ensure_all_weights():
    """Ensure all model weights are available."""
    for model_name in weights_manager.weights_info:
        if not weights_manager.ensure_weights(model_name):
            logger.error(f"Failed to ensure weights for {model_name}")
            return False
    return True 