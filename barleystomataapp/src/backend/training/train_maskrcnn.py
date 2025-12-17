import os
import logging
import numpy as np
import torch
from torch.utils.data import Dataset, DataLoader
from PIL import Image
import cv2
from tqdm import tqdm
import argparse
from pathlib import Path
import json

from backend.models.maskrcnn_model import MaskRCNNModel

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

class StomataMaskRCNNDataset(Dataset):
    def __init__(self, image_dir, mask_dir, target_size=(256, 256)):
        self.image_dir = Path(image_dir)
        self.mask_dir = Path(mask_dir)
        self.target_size = target_size
        self.image_files = sorted([f for f in os.listdir(image_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])
        self.mask_files = sorted([f for f in os.listdir(mask_dir) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.tif', '.tiff'))])
        self.ids = [Path(f).stem for f in self.image_files]
        mask_stems = set(Path(f).stem for f in self.mask_files)
        self.ids = [img_id for img_id in self.ids if img_id in mask_stems]
        self.image_files = [f"{img_id}{Path(self.image_files[0]).suffix}" for img_id in self.ids]
        if not self.ids:
            raise RuntimeError(f"No matching image/mask pairs found in {image_dir} and {mask_dir}")
        logger.info(f"Found {len(self.ids)} matching image/mask pairs.")

    def __len__(self):
        return len(self.ids)

    def __getitem__(self, idx):
        img_name = self.image_files[idx]
        img_path = self.image_dir / img_name
        mask_path = self.mask_dir / img_name
        image = Image.open(img_path).convert("RGB")
        mask = Image.open(mask_path).convert("L")
        image = image.resize(self.target_size, Image.Resampling.LANCZOS)
        mask = mask.resize(self.target_size, Image.Resampling.NEAREST)
        image = np.array(image)
        mask = np.array(mask)
        mask = (mask > 127).astype(np.uint8)
        # For Mask R-CNN, masks should be [N, H, W] with N objects. Here, assume one object per image.
        masks = np.expand_dims(mask, axis=0)
        boxes = self._get_bboxes_from_mask(mask)
        target = {
            'boxes': torch.as_tensor(boxes, dtype=torch.float32),
            'labels': torch.ones((len(boxes),), dtype=torch.int64),
            'masks': torch.as_tensor(masks, dtype=torch.uint8),
            'image_id': torch.tensor([idx]),
            'area': torch.as_tensor([(box[2]-box[0])*(box[3]-box[1]) for box in boxes], dtype=torch.float32),
            'iscrowd': torch.zeros((len(boxes),), dtype=torch.int64)
        }
        image = torch.as_tensor(image.transpose((2,0,1)), dtype=torch.float32) / 255.0
        return image, target

    def _get_bboxes_from_mask(self, mask):
        # Find bounding box for each connected component
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        boxes = []
        for cnt in contours:
            x, y, w, h = cv2.boundingRect(cnt)
            boxes.append([x, y, x+w, y+h])
        if not boxes:
            boxes = [[0,0,1,1]]
        return boxes

def collate_fn(batch):
    return tuple(zip(*batch))

def train_one_epoch(model, optimizer, data_loader, device, epoch):
    model.train()
    epoch_loss = 0.0
    for images, targets in tqdm(data_loader, desc=f"Train Epoch {epoch}"):
        images = list(img.to(device) for img in images)
        targets = [{k: v.to(device) for k, v in t.items()} for t in targets]
        loss_dict = model.model(images, targets)
        losses = sum(loss for loss in loss_dict.values())
        optimizer.zero_grad()
        losses.backward()
        optimizer.step()
        epoch_loss += losses.item()
    return epoch_loss / len(data_loader)

def evaluate(model, data_loader, device):
    model.model.eval()
    total_loss = 0.0
    with torch.no_grad():
        for images, targets in tqdm(data_loader, desc="Validation"):
            images = list(img.to(device) for img in images)
            targets = [{k: v.to(device) for k, v in t.items()} for t in targets]
            loss_dict = model.model(images, targets)
            losses = sum(loss for loss in loss_dict.values())
            total_loss += losses.item()
    return total_loss / len(data_loader)

def main():
    parser = argparse.ArgumentParser(description="Train Mask R-CNN for stomata detection")
    parser.add_argument('--data_dir', type=str, default='data', help='Directory containing train/val/test subdirs')
    parser.add_argument('--epochs', type=int, default=25)
    parser.add_argument('--batch_size', type=int, default=8)
    parser.add_argument('--lr', type=float, default=1e-4)
    parser.add_argument('--img_size', type=int, default=256)
    parser.add_argument('--seed', type=int, default=42)
    parser.add_argument('--model_save_path', type=str, default='maskrcnn_best.pth')
    parser.add_argument('--metrics_path', type=str, default='last_metrics.json')
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed(args.seed)

    train_img_dir = Path(args.data_dir) / 'train' / 'images'
    train_mask_dir = Path(args.data_dir) / 'train' / 'masks'
    val_img_dir = Path(args.data_dir) / 'val' / 'images'
    val_mask_dir = Path(args.data_dir) / 'val' / 'masks'

    train_dataset = StomataMaskRCNNDataset(train_img_dir, train_mask_dir, target_size=(args.img_size, args.img_size))
    val_dataset = StomataMaskRCNNDataset(val_img_dir, val_mask_dir, target_size=(args.img_size, args.img_size))

    train_loader = DataLoader(train_dataset, batch_size=args.batch_size, shuffle=True, collate_fn=collate_fn)
    val_loader = DataLoader(val_dataset, batch_size=args.batch_size, shuffle=False, collate_fn=collate_fn)

    model = MaskRCNNModel('maskrcnn_v1')
    model.load_model()
    model.model.train()
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    model.model.to(device)
    optimizer = torch.optim.Adam(model.model.parameters(), lr=args.lr)

    best_val_loss = float('inf')
    for epoch in range(args.epochs):
        train_loss = train_one_epoch(model, optimizer, train_loader, device, epoch+1)
        val_loss = evaluate(model, val_loader, device)
        logger.info(f"Epoch {epoch+1}: Train Loss={train_loss:.4f}, Val Loss={val_loss:.4f}")
        if val_loss < best_val_loss:
            best_val_loss = val_loss
            torch.save(model.model.state_dict(), args.model_save_path)
            logger.info(f"Saved best model to {args.model_save_path}")
        # Save metrics after each epoch
        metrics = {
            'epoch': epoch+1,
            'train_loss': train_loss,
            'val_loss': val_loss,
            'best_val_loss': best_val_loss
        }
        with open(args.metrics_path, 'w') as f:
            json.dump(metrics, f)
    logger.info("Training complete.")

if __name__ == "__main__":
    main() 