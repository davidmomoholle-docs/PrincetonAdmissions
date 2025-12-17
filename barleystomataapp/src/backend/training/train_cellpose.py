import os
import logging
import argparse
import json
from pathlib import Path
from cellpose import models, io
import numpy as np

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

def ensure_directories(data_dir):
    """Ensure all required directories exist."""
    dirs = [
        Path(data_dir) / 'train' / 'images',
        Path(data_dir) / 'train' / 'masks',
        Path(data_dir) / 'val' / 'images',
        Path(data_dir) / 'val' / 'masks'
    ]
    for d in dirs:
        d.mkdir(parents=True, exist_ok=True)
        logger.info(f"Ensured directory exists: {d}")

def main():
    parser = argparse.ArgumentParser(description="Train or select Cellpose model for stomata detection")
    parser.add_argument('--data_dir', type=str, default='data', help='Directory containing train/images and train/masks')
    parser.add_argument('--model_type', type=str, default='cyto', help='Cellpose model type: cyto, nuclei, cyto2, or custom')
    parser.add_argument('--pretrained', action='store_true', help='Use pretrained Cellpose model (skip training)')
    parser.add_argument('--epochs', type=int, default=25)
    parser.add_argument('--learning_rate', type=float, default=0.2)
    parser.add_argument('--batch_size', type=int, default=8)
    parser.add_argument('--model_save_path', type=str, default='cellpose_custom.pth')
    parser.add_argument('--metrics_path', type=str, default='last_cellpose_metrics.json')
    args = parser.parse_args()

    try:
        # Ensure directories exist
        ensure_directories(args.data_dir)

        if args.pretrained:
            logger.info(f"Using pretrained Cellpose model: {args.model_type}")
            # Save info about the model used
            metrics = {
                'model_type': args.model_type,
                'pretrained': True,
                'epochs': 0,
                'train_loss': None,
                'val_loss': None
            }
            with open(args.metrics_path, 'w') as f:
                json.dump(metrics, f)
            logger.info("Pretrained model selection complete.")
            return

        # Custom training
        train_img_dir = Path(args.data_dir) / 'train' / 'images'
        train_mask_dir = Path(args.data_dir) / 'train' / 'masks'
        val_img_dir = Path(args.data_dir) / 'val' / 'images'
        val_mask_dir = Path(args.data_dir) / 'val' / 'masks'

        # Gather training and validation file lists
        train_imgs = sorted([str(train_img_dir / f) for f in os.listdir(train_img_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])
        train_masks = sorted([str(train_mask_dir / f) for f in os.listdir(train_mask_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])
        val_imgs = sorted([str(val_img_dir / f) for f in os.listdir(val_img_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])
        val_masks = sorted([str(val_mask_dir / f) for f in os.listdir(val_mask_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])

        if not train_imgs or not train_masks:
            raise ValueError(f"No training images or masks found in {train_img_dir} or {train_mask_dir}")

        logger.info(f"Found {len(train_imgs)} training images and {len(train_masks)} masks.")
        logger.info(f"Found {len(val_imgs)} validation images and {len(val_masks)} masks.")

        # Load images and masks
        try:
            X_train = io.load_images(train_img_dir, imgs=train_imgs)
            Y_train = io.load_masks(train_mask_dir, masks=train_masks)
            X_val = io.load_images(val_img_dir, imgs=val_imgs) if val_imgs else None
            Y_val = io.load_masks(val_mask_dir, masks=val_masks) if val_masks else None
        except Exception as e:
            raise ValueError(f"Error loading images/masks: {str(e)}")

        # Create Cellpose model
        try:
            model = models.CellposeModel(gpu=models.use_gpu(), model_type=args.model_type)
        except Exception as e:
            raise ValueError(f"Error creating Cellpose model: {str(e)}")

        # Train model
        logger.info("Starting Cellpose training...")
        try:
            history = model.train(
                X_train,
                Y_train,
                test_data=(X_val, Y_val) if X_val is not None and Y_val is not None else None,
                channels=[0,0],
                save_path=args.model_save_path,
                n_epochs=args.epochs,
                learning_rate=args.learning_rate,
                batch_size=args.batch_size
            )
            logger.info("Cellpose training complete.")
        except Exception as e:
            raise ValueError(f"Error during training: {str(e)}")

        # Save metrics
        metrics = {
            'model_type': args.model_type,
            'pretrained': False,
            'epochs': args.epochs,
            'train_loss': history['loss'] if 'loss' in history else None,
            'val_loss': history['val_loss'] if 'val_loss' in history else None
        }
        with open(args.metrics_path, 'w') as f:
            json.dump(metrics, f)
        logger.info(f"Saved metrics to {args.metrics_path}")

    except Exception as e:
        logger.error(f"Training failed: {str(e)}")
        # Save error metrics
        error_metrics = {
            'model_type': args.model_type,
            'pretrained': args.pretrained,
            'error': str(e),
            'success': False
        }
        with open(args.metrics_path, 'w') as f:
            json.dump(error_metrics, f)
        raise

if __name__ == "__main__":
    main() 