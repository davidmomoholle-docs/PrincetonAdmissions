"""
Download Model Weights

This script downloads the Mask R-CNN COCO weights.
"""

import os
import sys
import requests
from pathlib import Path
import logging
from tqdm import tqdm
import shutil

# Set up logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Define Mask R-CNN weights information
MASKRCNN_INFO = {
    'filename': 'mask_rcnn_R_50_FPN_3x.pkl',
    'url': 'https://dl.fbaipublicfiles.com/detectron2/COCO-InstanceSegmentation/mask_rcnn_R_50_FPN_3x/137849600/model_final_f10217.pkl',
    'description': 'Mask R-CNN COCO pretrained weights'
}

def download_file(url: str, destination: Path) -> bool:
    """Download a file with progress bar."""
    try:
        # Create parent directories if they don't exist
        destination.parent.mkdir(parents=True, exist_ok=True)
        
        # Create a temporary file
        temp_file = destination.with_suffix('.tmp')
        
        # Download with progress bar
        logger.info(f"Downloading from {url}")
        response = requests.get(url, stream=True)
        response.raise_for_status()  # Raise an exception for bad status codes
        
        total_size = int(response.headers.get('content-length', 0))
        
        with open(temp_file, 'wb') as f, tqdm(
            desc=f"Downloading {destination.name}",
            total=total_size,
            unit='iB',
            unit_scale=True,
            unit_divisor=1024
        ) as pbar:
            for data in response.iter_content(chunk_size=8192):
                size = f.write(data)
                pbar.update(size)
        
        # Move temporary file to destination
        shutil.move(temp_file, destination)
        logger.info(f"Successfully downloaded {destination.name}")
        return True
        
    except requests.exceptions.RequestException as e:
        logger.error(f"Error downloading {url}: {str(e)}")
        if temp_file.exists():
            temp_file.unlink()
        return False
    except Exception as e:
        logger.error(f"Unexpected error downloading {url}: {str(e)}")
        if temp_file.exists():
            temp_file.unlink()
        return False

def download_maskrcnn_weights():
    """Download Mask R-CNN COCO weights."""
    # Set up weights directory
    weights_dir = Path('models/weights')
    destination = weights_dir / MASKRCNN_INFO['filename']
    
    # Check if weights already exist
    if destination.exists():
        logger.info(f"Mask R-CNN weights already exist at {destination}")
        return True
    
    # Download weights
    logger.info(f"Downloading Mask R-CNN weights ({MASKRCNN_INFO['description']})")
    return download_file(MASKRCNN_INFO['url'], destination)

if __name__ == "__main__":
    try:
        if not download_maskrcnn_weights():
            logger.error("Failed to download Mask R-CNN weights")
            sys.exit(1)
        logger.info("Successfully downloaded Mask R-CNN weights")
    except Exception as e:
        logger.error(f"Unexpected error: {str(e)}")
        sys.exit(1) 