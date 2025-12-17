# Note: This script uses TensorFlow/Keras for a standard U-Net.
# Adjustments are needed to implement a U-Net with a ResNet50 backbone using PyTorch,
# consistent with the segmentation.py placeholders.

import os
import logging
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader, random_split
import torchvision.transforms as transforms
from PIL import Image
import cv2 # For resizing, potentially other ops if needed
from tqdm import tqdm
import argparse
from pathlib import Path

# Assuming the refactored unet_model is one level up in models directory
# Adjust the relative import based on your final project structure
try:
    # If running script directly from training/
    from ..models.unet_model import UNetWithResNet50
except ImportError:
    # If running from backend/ or project root potentially
    print("Attempting import assuming script run from backend/ or project root")
    from backend.models.unet_model import UNetWithResNet50

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# --- Dataset Class ---
class StomataDataset(Dataset):
    def __init__(self, image_dir, mask_dir, transform=None, target_size=(256, 256)):
        self.image_dir = Path(image_dir)
        self.mask_dir = Path(mask_dir)
        self.transform = transform
        self.target_size = target_size
        self.image_files = sorted([f for f in os.listdir(image_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])
        self.mask_files = sorted([f for f in os.listdir(mask_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])

        # Basic check: Ensure corresponding masks exist (can be refined)
        self.ids = [Path(f).stem for f in self.image_files]
        mask_stems = set(Path(f).stem for f in self.mask_files)
        self.ids = [img_id for img_id in self.ids if img_id in mask_stems]
        self.image_files = [f"{img_id}{Path(self.image_files[0]).suffix}" for img_id in self.ids] # Rebuild list with correct extension

        if not self.ids:
            raise RuntimeError(f"No matching image/mask pairs found in {image_dir} and {mask_dir}")

        logger.info(f"Found {len(self.ids)} matching image/mask pairs.")

    def __len__(self):
        return len(self.ids)

    def __getitem__(self, idx):
        img_name = self.image_files[idx]
        img_path = self.image_dir / img_name
        mask_path = self.mask_dir / img_name # Assumes mask has same name and extension

        try:
            # Load image (convert to RGB for ResNet compatibility)
            image = Image.open(img_path).convert("RGB")
            # Load mask (ensure it's grayscale)
            mask = Image.open(mask_path).convert("L")

            # Resize using PIL (or cv2 if preferred)
            image = image.resize(self.target_size, Image.Resampling.LANCZOS)
            mask = mask.resize(self.target_size, Image.Resampling.NEAREST) # Use NEAREST for masks

            if self.transform:
                image = self.transform(image)

            # Convert mask to tensor and normalize (0 or 1)
            mask = torch.from_numpy(np.array(mask)).float().unsqueeze(0)
            mask = mask / 255.0  # Normalize to 0-1 range
            mask[mask > 0.5] = 1.0 # Binarize strictly
            mask[mask <= 0.5] = 0.0

            return image, mask

        except FileNotFoundError:
            logger.error(f"File not found: {img_path} or {mask_path}")
            # Return None or raise error, depending on desired handling
            return None, None
        except Exception as e:
            logger.error(f"Error loading item {idx} ({img_name}): {e}")
            return None, None

# --- Dice Coefficient Metric ---
def dice_coeff(pred, target, smooth=1e-6):
    pred = torch.sigmoid(pred) # Apply sigmoid to get probabilities
    pred = (pred > 0.5).float() # Binarize predictions
    intersection = (pred * target).sum()
    union = pred.sum() + target.sum()
    dice = (2. * intersection + smooth) / (union + smooth)
    return dice

# --- Training Function ---
def train_model(
    model,
    device,
    train_loader,
    val_loader,
    optimizer,
    criterion,
    epochs=25,
    model_save_path='unet_resnet50_trained.pth'
):
    best_val_dice = 0.0
    model.to(device)

    for epoch in range(epochs):
        logger.info(f"--- Epoch {epoch+1}/{epochs} ---")

        # --- Training Phase ---
        model.train()
        train_loss = 0.0
        train_dice = 0.0
        train_pbar = tqdm(train_loader, desc=f"Epoch {epoch+1} Training", unit="batch")

        for images, masks in train_pbar:
            images, masks = images.to(device), masks.to(device)

            optimizer.zero_grad()
            outputs = model(images)
            loss = criterion(outputs, masks)
            loss.backward()
            optimizer.step()

            train_loss += loss.item()
            dice = dice_coeff(outputs, masks)
            train_dice += dice.item()
            train_pbar.set_postfix(loss=loss.item(), dice=dice.item())

        avg_train_loss = train_loss / len(train_loader)
        avg_train_dice = train_dice / len(train_loader)
        logger.info(f"Epoch {epoch+1} Training - Avg Loss: {avg_train_loss:.4f}, Avg Dice: {avg_train_dice:.4f}")

        # --- Validation Phase ---
        model.eval()
        val_loss = 0.0
        val_dice = 0.0
        val_pbar = tqdm(val_loader, desc=f"Epoch {epoch+1} Validation", unit="batch")

        with torch.no_grad():
            for images, masks in val_pbar:
                images, masks = images.to(device), masks.to(device)
                outputs = model(images)
                loss = criterion(outputs, masks)
                val_loss += loss.item()
                dice = dice_coeff(outputs, masks)
                val_dice += dice.item()
                val_pbar.set_postfix(loss=loss.item(), dice=dice.item())

        avg_val_loss = val_loss / len(val_loader)
        avg_val_dice = val_dice / len(val_loader)
        logger.info(f"Epoch {epoch+1} Validation - Avg Loss: {avg_val_loss:.4f}, Avg Dice: {avg_val_dice:.4f}")

        # --- Save Best Model ---
        if avg_val_dice > best_val_dice:
            best_val_dice = avg_val_dice
            torch.save(model.state_dict(), model_save_path)
            logger.info(f"Saved new best model to {model_save_path} (Validation Dice: {best_val_dice:.4f})")

    logger.info("Training complete!")
    return model # Return the trained model

# --- Main Execution Block ---
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train UNet with ResNet50 backbone")
    parser.add_argument('--data_dir', type=str, default='data', help='Directory containing train/images and train/masks subdirectories')
    parser.add_argument('--models_output_dir', type=str, default='models_output', help='Directory to save trained models')
    parser.add_argument('--epochs', type=int, default=25, help='Number of training epochs')
    parser.add_argument('--batch_size', type=int, default=8, help='Training batch size')
    parser.add_argument('--lr', type=float, default=1e-4, help='Learning rate')
    parser.add_argument('--val_split', type=float, default=0.2, help='Fraction of data for validation (e.g., 0.2 for 20%)')
    parser.add_argument('--img_size', type=int, default=256, help='Image size (height and width)')
    parser.add_argument('--seed', type=int, default=42, help='Random seed for reproducibility')
    args = parser.parse_args()

    # Set random seed
    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed(args.seed)

    # Define paths
    train_img_dir = Path(args.data_dir) / 'train' / 'images'
    train_mask_dir = Path(args.data_dir) / 'train' / 'masks'
    models_output_dir = Path(args.models_output_dir)
    model_save_path = models_output_dir / 'unet_resnet50_trained.pth'

    # Ensure output directory exists
    models_output_dir.mkdir(parents=True, exist_ok=True)
    # Ensure data directories exist (optional, based on setup)
    train_img_dir.mkdir(parents=True, exist_ok=True)
    train_mask_dir.mkdir(parents=True, exist_ok=True)


    # Device
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    logger.info(f"Using device: {device}")

    # Transformations
    # Note: ResNet expects 3 channels, normalized like ImageNet
    data_transform = transforms.Compose([
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]) # ImageNet stats
    ])

    # Dataset and Splitting
    try:
        full_dataset = StomataDataset(
            image_dir=str(train_img_dir),
            mask_dir=str(train_mask_dir),
            transform=data_transform,
            target_size=(args.img_size, args.img_size)
        )

        val_size = int(args.val_split * len(full_dataset))
        train_size = len(full_dataset) - val_size
        train_dataset, val_dataset = random_split(full_dataset, [train_size, val_size])

        logger.info(f"Dataset split: {train_size} training, {val_size} validation.")

        # DataLoaders
        train_loader = DataLoader(train_dataset, batch_size=args.batch_size, shuffle=True, num_workers=4, pin_memory=True)
        val_loader = DataLoader(val_dataset, batch_size=args.batch_size, shuffle=False, num_workers=4, pin_memory=True)

        # Model (Ensure n_classes=1 for binary segmentation)
        # UNetWithResNet50 expects 3-channel input due to ResNet
        model = UNetWithResNet50(n_classes=1, input_channels=3)

        # Loss and Optimizer
        # BCEWithLogitsLoss is numerically stable for binary segmentation
        criterion = nn.BCEWithLogitsLoss()
        optimizer = torch.optim.Adam(model.parameters(), lr=args.lr)

        # --- Start Training ---
        logger.info("Starting model training...")
        train_model(
            model=model,
            device=device,
            train_loader=train_loader,
            val_loader=val_loader,
            optimizer=optimizer,
            criterion=criterion,
            epochs=args.epochs,
            model_save_path=str(model_save_path)
        )

    except RuntimeError as e:
        logger.error(f"Runtime Error during dataset/training setup: {e}")
        logger.error("Please ensure data directories are correctly populated and paths are valid.")
    except Exception as e:
        logger.exception(f"An unexpected error occurred: {e}") 