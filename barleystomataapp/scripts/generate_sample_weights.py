"""
Script to generate sample model weight files for testing.

This creates dummy .pth files that allow the application to load the models
for demonstration purposes. These are not functional trained models.
"""

import os
import sys
import torch
import torch.nn as nn
import torchvision
from torchvision.models.detection import maskrcnn_resnet50_fpn
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
from torchvision.models.detection.mask_rcnn import MaskRCNNPredictor
from pathlib import Path

# Add the project root to Python path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from src.backend import config

# UNet with ResNet50 backbone architecture (simplified version)
class UNetWithResNet50(nn.Module):
    def __init__(self, num_classes=1):
        super(UNetWithResNet50, self).__init__()
        
        # Load pretrained ResNet50 as the encoder
        resnet = torchvision.models.resnet50(weights=None)
        
        # Use the first few layers of ResNet as encoder
        self.encoder1 = nn.Sequential(
            resnet.conv1,
            resnet.bn1,
            resnet.relu,
            resnet.maxpool
        )
        self.encoder2 = resnet.layer1
        self.encoder3 = resnet.layer2
        self.encoder4 = resnet.layer3
        self.encoder5 = resnet.layer4
        
        # Decoder layers
        self.decoder1 = nn.ConvTranspose2d(2048, 1024, kernel_size=2, stride=2)
        self.decoder2 = nn.ConvTranspose2d(2048, 512, kernel_size=2, stride=2)
        self.decoder3 = nn.ConvTranspose2d(1024, 256, kernel_size=2, stride=2)
        self.decoder4 = nn.ConvTranspose2d(512, 64, kernel_size=2, stride=2)
        self.decoder5 = nn.ConvTranspose2d(128, 32, kernel_size=2, stride=2)
        
        # Final layers
        self.final_conv = nn.Conv2d(32, num_classes, kernel_size=1)
        self.sigmoid = nn.Sigmoid()
    
    def forward(self, x):
        # Forward method not needed for weight generation
        pass

def create_unet_weights():
    """Create sample UNet weights file."""
    print("Creating UNet with ResNet50 backbone weights...")
    
    # Create UNet model
    model = UNetWithResNet50(num_classes=1)
    
    # Get model weights directory from config
    weights_dir = config.MODEL_DIR
    os.makedirs(weights_dir, exist_ok=True)
    
    # Save model weights
    weight_path = weights_dir / "unet_resnet50_v1.pth"
    torch.save(model.state_dict(), weight_path)
    print(f"UNet weights saved to: {weight_path}")
    
    # Also save a generic version
    generic_path = weights_dir / "unet_resnet50.pth"
    torch.save(model.state_dict(), generic_path)
    print(f"Generic UNet weights saved to: {generic_path}")

def create_maskrcnn_weights():
    """Create sample Mask R-CNN weights file."""
    print("Creating Mask R-CNN weights...")
    
    # Create Mask R-CNN model
    model = maskrcnn_resnet50_fpn(weights=None, weights_backbone=None)
    
    # Modify for stomata detection (2 classes: background + stomata)
    in_features = model.roi_heads.box_predictor.cls_score.in_features
    model.roi_heads.box_predictor = FastRCNNPredictor(in_features, 2)
    
    in_features_mask = model.roi_heads.mask_predictor.conv5_mask.in_channels
    hidden_layer = 256
    model.roi_heads.mask_predictor = MaskRCNNPredictor(in_features_mask, hidden_layer, 2)
    
    # Get model weights directory from config
    weights_dir = config.MODEL_DIR
    os.makedirs(weights_dir, exist_ok=True)
    
    # Save model weights
    weight_path = weights_dir / "maskrcnn_v1.pth"
    torch.save(model.state_dict(), weight_path)
    print(f"Mask R-CNN weights saved to: {weight_path}")
    
    # Also save a generic version
    generic_path = weights_dir / "maskrcnn.pth"
    torch.save(model.state_dict(), generic_path)
    print(f"Generic Mask R-CNN weights saved to: {generic_path}")

def main():
    """Main function to generate all weight files."""
    print(f"Generating sample model weights in: {config.MODEL_DIR}")
    os.makedirs(config.MODEL_DIR, exist_ok=True)
    
    create_unet_weights()
    create_maskrcnn_weights()
    
    print("Sample weight files created successfully.")
    print("Note: These are not trained models, only placeholders for testing.")
    print("      Replace with actual trained models for production use.")

if __name__ == "__main__":
    main() 