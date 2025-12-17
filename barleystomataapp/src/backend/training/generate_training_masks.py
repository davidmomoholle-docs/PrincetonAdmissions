import os
import cv2
import numpy as np
from cellpose import models
from tqdm import tqdm
import logging

# Assumes Cellpose is installed
# Note: This generates INITIAL masks using Cellpose.
# These masks likely REQUIRE MANUAL CORRECTION before use in training 
# a high-quality U-Net or Mask R-CNN model.

logger = logging.getLogger(__name__)

def generate_masks(original_dir='data/original', 
                   output_dir='data/train', 
                   target_size=(256, 256),
                   cellpose_model_type='cyto', 
                   cellpose_diameter=30,
                   use_gpu=False):
    """Generates initial segmentation masks using Cellpose for training data preparation."""
    
    # Create output directories
    images_output_dir = os.path.join(output_dir, 'images')
    masks_output_dir = os.path.join(output_dir, 'masks')
    os.makedirs(images_output_dir, exist_ok=True)
    os.makedirs(masks_output_dir, exist_ok=True)
    
    # Check if original directory exists
    if not os.path.isdir(original_dir):
        logger.error(f"Original images directory not found: {original_dir}")
        return

    # Initialize Cellpose model
    logger.info(f"Initializing Cellpose model (type: {cellpose_model_type}, gpu: {use_gpu})...")
    try:
        model = models.Cellpose(gpu=use_gpu, model_type=cellpose_model_type)
    except Exception as e:
        logger.error(f"Failed to initialize Cellpose model: {e}")
        return
    
    logger.info(f"Processing images from: {original_dir}")
    image_files = [f for f in os.listdir(original_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg'))]
    
    if not image_files:
        logger.warning(f"No images found in {original_dir}")
        return
        
    for img_file in tqdm(image_files, desc="Generating Masks"):
        try:
            # Load image
            img_path = os.path.join(original_dir, img_file)
            img = cv2.imread(img_path)
            if img is None:
                logger.warning(f"Could not read image {img_file}, skipping.")
                continue
            
            # Resize image
            img_resized = cv2.resize(img, target_size)
            
            # Save resized image (converting back to BGR for saving)
            save_path_img = os.path.join(images_output_dir, img_file)
            cv2.imwrite(save_path_img, img_resized)
            
            # Convert resized image to RGB for Cellpose if needed
            img_rgb = cv2.cvtColor(img_resized, cv2.COLOR_BGR2RGB)
            
            # Generate mask using Cellpose
            # Using grayscale for channels=[0,0]
            masks, flows, styles = model.eval(
                img_rgb, # Cellpose often prefers RGB
                diameter=cellpose_diameter, 
                channels=[0,0] # Use grayscale for evaluation
            )
            
            # Convert instance masks to a single binary mask
            # Adjust this logic if you need instance masks for Mask R-CNN training
            binary_mask = (masks > 0).astype(np.uint8) * 255
            
            # Save mask
            save_path_mask = os.path.join(masks_output_dir, img_file) # Save with same name
            cv2.imwrite(save_path_mask, binary_mask)
            
        except Exception as e:
            logger.error(f"Error processing {img_file}: {e}")

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    logger.info("Starting training mask generation script...")
    
    # --- Configuration --- 
    # TODO: Consider using argparse or a config file for these
    original_data_dir = 'data/original' # Directory with raw images
    training_data_dir = 'data/train'    # Where resized images and generated masks will be saved
    img_size = (256, 256)             # Target size for training images/masks
    cp_model = 'cyto'                   # Cellpose model to use for initial masks
    cp_diameter = 30                  # Estimated diameter for Cellpose
    gpu_enabled = False                # Set to True if you have GPU + CUDA for Cellpose
    # ---------------------

    generate_masks(
        original_dir=original_data_dir,
        output_dir=training_data_dir,
        target_size=img_size,
        cellpose_model_type=cp_model,
        cellpose_diameter=cp_diameter,
        use_gpu=gpu_enabled
    )
    logger.info("Mask generation process complete! IMPORTANT: Review and manually correct masks in data/train/masks before training.") 