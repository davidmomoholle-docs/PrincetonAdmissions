"""
UNet Model Implementation for Stomata Detection

This module implements a UNet model with ResNet50 backbone for detecting and segmenting stomata in microscope images.
The UNet architecture is particularly effective for precise segmentation of stomata due to its ability to capture both local and global features.

Model Weights:
- Default weights path: 'models/weights/unet_resnet50.pth'
- Custom weights can be specified in model_id
- If weights not found, model will use random initialization

End-to-End Process:
1. Model Initialization:
   - Creates UNet architecture with ResNet50 backbone
   - Sets default parameters (input size, threshold)
   - Configures device (CPU/GPU)
   - Loads model weights if available

2. Image Preprocessing:
   - Resizes image to model input size
   - Normalizes pixel values
   - Converts to tensor format
   - Handles input validation

3. Model Prediction:
   - Runs UNet inference
   - Returns logits/probabilities
   - Handles batch processing if needed

4. Post-processing:
   - Applies sigmoid activation
   - Thresholds predictions
   - Finds connected components
   - Calculates confidence scores

5. Parameter Management:
   - Allows dynamic adjustment of threshold
   - Supports input size modification
   - Maintains model state

Usage:
    model = UNetModel('unet_resnet50')  # Uses default weights
    # or
    model = UNetModel('path/to/custom/weights.pth')  # Uses custom weights
    results = model.predict(image)
    processed_results = model.postprocess(results)
"""

import numpy as np
import torch
import torch.nn as nn
import torchvision
import os
from pathlib import Path
from typing import Dict, Any, Optional, Tuple
import cv2 # Import cv2 needed for preprocess
import logging
import sys
import torch.nn.functional as F

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import config
from models.base_model import BaseModel

logger = logging.getLogger(__name__)

class DoubleConv(nn.Module):
    """(convolution => [BN] => ReLU) * 2"""

    def __init__(self, in_channels, out_channels, mid_channels=None):
        super().__init__()
        if not mid_channels:
            mid_channels = out_channels
        self.double_conv = nn.Sequential(
            nn.Conv2d(in_channels, mid_channels, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(mid_channels),
            nn.ReLU(inplace=True),
            nn.Conv2d(mid_channels, out_channels, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_channels),
            nn.ReLU(inplace=True)
        )

    def forward(self, x):
        return self.double_conv(x)


class Down(nn.Module):
    """Downscaling with maxpool then double conv"""

    def __init__(self, in_channels, out_channels):
        super().__init__()
        self.maxpool_conv = nn.Sequential(
            nn.MaxPool2d(2),
            DoubleConv(in_channels, out_channels)
        )

    def forward(self, x):
        return self.maxpool_conv(x)


class Up(nn.Module):
    """Upscaling then double conv"""

    def __init__(self, in_channels, out_channels, bilinear=True):
        super().__init__()

        # if bilinear, use the normal convolutions to reduce the number of channels
        if bilinear:
            self.up = nn.Upsample(scale_factor=2, mode='bilinear', align_corners=True)
            self.conv = DoubleConv(in_channels, out_channels, in_channels // 2)
        else:
            self.up = nn.ConvTranspose2d(in_channels , in_channels // 2, kernel_size=2, stride=2)
            self.conv = DoubleConv(in_channels, out_channels)


    def forward(self, x1, x2):
        x1 = self.up(x1)
        # input is CHW
        diffY = x2.size()[2] - x1.size()[2]
        diffX = x2.size()[3] - x1.size()[3]

        x1 = nn.functional.pad(x1, [diffX // 2, diffX - diffX // 2,
                                    diffY // 2, diffY - diffY // 2])
        # if you have padding issues, see
        # https://github.com/HaiyongJiang/U-Net-Pytorch-Unstructured-Buggy/commit/0e854509c2cea854e247a9c615f175f76fbb2e3a
        # https://github.com/xiaopeng-liao/Pytorch-UNet/commit/8ebac70e633bac59fc22bb5195e513d5832fb3bd
        x = torch.cat([x2, x1], dim=1)
        return self.conv(x)


class OutConv(nn.Module):
    def __init__(self, in_channels, out_channels):
        super(OutConv, self).__init__()
        self.conv = nn.Conv2d(in_channels, out_channels, kernel_size=1)

    def forward(self, x):
        return self.conv(x)

def center_crop_to_match(source, target):
    """
    Center-crop the source tensor to match the spatial size of the target tensor.
    Both tensors are [B, C, H, W].
    """
    src_h, src_w = source.shape[2], source.shape[3]
    tgt_h, tgt_w = target.shape[2], target.shape[3]
    crop_h = (src_h - tgt_h) // 2
    crop_w = (src_w - tgt_w) // 2
    return source[:, :, crop_h:crop_h + tgt_h, crop_w:crop_w + tgt_w]

# --- New UNetWithResNet50 using torchvision ---
class UNetWithResNet50(nn.Module):
    """UNet model with ResNet50 encoder for stomata segmentation."""
    
    def __init__(self, num_classes=1):
        super(UNetWithResNet50, self).__init__()
        
        # Load pretrained ResNet50 as the encoder
        resnet = torchvision.models.resnet50(weights=torchvision.models.ResNet50_Weights.DEFAULT)
        
        # Use the first few layers of ResNet as encoder
        self.encoder1 = nn.Sequential(
            resnet.conv1,
            resnet.bn1,
            resnet.relu,
            resnet.maxpool
        )  # 64 channels
        self.encoder2 = resnet.layer1  # 256 channels
        self.encoder3 = resnet.layer2  # 512 channels
        self.encoder4 = resnet.layer3  # 1024 channels
        self.encoder5 = resnet.layer4  # 2048 channels
        
        # Decoder layers - upsampling and convolutions
        self.decoder1 = nn.ConvTranspose2d(2048, 1024, kernel_size=2, stride=2)
        self.decoder2 = nn.ConvTranspose2d(2048, 512, kernel_size=2, stride=2)
        self.decoder3 = nn.ConvTranspose2d(1024, 256, kernel_size=2, stride=2)
        self.decoder4 = nn.ConvTranspose2d(512, 64, kernel_size=2, stride=2)
        self.decoder5 = nn.ConvTranspose2d(128, 32, kernel_size=2, stride=2)
        
        # Final convolutional layer to reduce to num_classes
        self.final_conv = nn.Conv2d(32, num_classes, kernel_size=1)
        
        # Activation function
        self.sigmoid = nn.Sigmoid()
        
        # 1x1 conv to adjust enc1 channels if needed
        self.enc1_adjust = nn.Conv2d(32, 64, kernel_size=1)  # 32->64 if needed
    
    def forward(self, x):
        # Encoder
        enc1 = self.encoder1(x)  # [B, 64, H/4, W/4] (or possibly 32 channels)
        enc2 = self.encoder2(enc1)  # [B, 256, H/4, W/4]
        enc3 = self.encoder3(enc2)  # [B, 512, H/8, W/8]
        enc4 = self.encoder4(enc3)  # [B, 1024, H/16, W/16]
        enc5 = self.encoder5(enc4)  # [B, 2048, H/32, W/32]
        
        # Decoder with skip connections
        dec1 = self.decoder1(enc5)  # [B, 1024, H/16, W/16]
        if dec1.shape[2:] != enc4.shape[2:]:
            enc4 = center_crop_to_match(enc4, dec1)
        dec1 = torch.cat([dec1, enc4], dim=1)  # [B, 2048, H/16, W/16]
        
        dec2 = self.decoder2(dec1)  # [B, 512, H/8, W/8]
        if dec2.shape[2:] != enc3.shape[2:]:
            enc3 = center_crop_to_match(enc3, dec2)
        dec2 = torch.cat([dec2, enc3], dim=1)  # [B, 1024, H/8, W/8]
        
        dec3 = self.decoder3(dec2)  # [B, 256, H/4, W/4]
        if dec3.shape[2:] != enc2.shape[2:]:
            enc2 = center_crop_to_match(enc2, dec3)
        dec3 = torch.cat([dec3, enc2], dim=1)  # [B, 512, H/4, W/4]
        
        dec4 = self.decoder4(dec3)  # [B, 64, H/2, W/2]
        if dec4.shape[2:] != enc1.shape[2:]:
            enc1 = center_crop_to_match(enc1, dec4)
        # Adjust enc1 channels if needed
        if enc1.shape[1] != 64:
            enc1 = self.enc1_adjust(enc1)
        dec4 = torch.cat([dec4, enc1], dim=1)  # [B, 128, H/2, W/2]
        
        dec5 = self.decoder5(dec4)  # [B, 32, H, W]
        
        # Final layer
        out = self.final_conv(dec5)  # [B, num_classes, H, W]
        out = self.sigmoid(out)  # Apply sigmoid to get probability map
        
        return out


class UNetModel(BaseModel):
    """Implementation of UNet model for stomata detection."""
    
    def __init__(self, model_id: str):
        """Initialize UNet model.
        
        Args:
            model_id: Model identifier (e.g., 'unet_resnet50')
            
        Note:
            Default parameters are optimized for stomata detection:
            - threshold: Minimum confidence for segmentation
            - min_component_size: Minimum size for connected components
            - input_size: Default input size for the model
        """
        super().__init__(model_id)
        self.num_classes = 1  # Binary segmentation
        self.threshold = 0.5  # Threshold for binary mask
        self.min_component_size = 100  # Min size for connected components
        self.input_size = (256, 256)  # Default input size
        self.model = None
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    
    def load_model(self) -> None:
        """Load UNet model with ResNet50 backbone."""
        try:
            logger.info(f"Loading UNet model: {self.model_id}")
            
            # Create model architecture
            self.model = UNetWithResNet50(num_classes=self.num_classes)
            
            # Get model file path
            if self.model_id == 'unet':
                # Use default model path for simple 'unet' ID
                model_path = config.MODEL_DIR / "unet_resnet50.pth"
            elif self.model_id.startswith('unet_resnet50_'):
                # Extract version from model_id (e.g., 'unet_resnet50_v1' -> 'v1')
                version = self.model_id.replace('unet_resnet50_', '')
                model_path = config.MODEL_DIR / f"unet_resnet50_{version}.pth"
            else:
                # For any other model_id, use it directly
                model_path = config.MODEL_DIR / f"{self.model_id}.pth"
            
            if not model_path.exists():
                logger.warning(f"No model weights found at {model_path}, initializing with random weights")
                logger.warning("Model will need to be trained before it produces useful results")
            else:
                # Load state dict
                state_dict = torch.load(model_path, map_location=self.device)
                self.model.load_state_dict(state_dict)
                logger.info(f"Loaded UNet weights from {model_path}")
            
            # Move model to device and set to evaluation mode
            self.model.to(self.device)
            self.model.eval()
            
            logger.info(f"UNet model loaded successfully on {self.device}")
        
        except Exception as e:
            logger.exception(f"Failed to load UNet model: {e}")
            raise RuntimeError(f"Failed to load UNet model: {e}")
    
    def preprocess(self, image: np.ndarray) -> torch.Tensor:
        """Preprocess image for UNet model.
        
        Args:
            image: Input image as numpy array
            
        Returns:
            Preprocessed image as torch tensor
            
        Note:
            Preprocessing steps:
            1. Resize to model input size
            2. Convert to RGB if needed
            3. Normalize pixel values
            4. Convert to tensor format
        """
        try:
            # Resize image
            image_resized = cv2.resize(image, self.input_size)
            
            # Convert to RGB if needed
            if len(image_resized.shape) == 2:
                image_rgb = cv2.cvtColor(image_resized, cv2.COLOR_GRAY2RGB)
            elif len(image_resized.shape) == 3 and image_resized.shape[2] == 3:
                image_rgb = cv2.cvtColor(image_resized, cv2.COLOR_BGR2RGB)
            else:
                raise ValueError(f"Unsupported image shape: {image_resized.shape}")
            
            # Normalize to [0, 1]
            image_normalized = image_rgb.astype(np.float32) / 255.0
            
            # Convert to tensor and add batch dimension
            tensor = torch.from_numpy(image_normalized).permute(2, 0, 1).unsqueeze(0)
            
            # Move to device
            tensor = tensor.to(self.device)
            
            return tensor
            
        except Exception as e:
            logger.exception(f"Error during UNet preprocessing: {e}")
            raise RuntimeError(f"UNet preprocessing failed: {e}")
    
    def predict(self, image: torch.Tensor) -> Dict[str, Any]:
        """Run the UNet model prediction."""
        try:
            with torch.no_grad():
                # Get model prediction
                output = self.model(image)
                
                # Convert to numpy
                mask_prob = output.squeeze().cpu().numpy()
                
                return {'mask_prob': mask_prob, 'original_shape': image.shape[2:]}
        
        except Exception as e:
            logger.exception(f"Error during UNet prediction: {e}")
            raise RuntimeError(f"UNet prediction failed: {e}")
    
    def postprocess(self, prediction: Dict[str, Any]) -> Dict[str, Any]:
        """Process the UNet output into final results."""
        try:
            mask_prob = prediction['mask_prob']
            original_h, original_w = prediction.get('original_shape', mask_prob.shape)
            
            # Apply threshold to get binary mask
            binary_mask = (mask_prob > self.threshold).astype(np.uint8)
            
            # Crop back to original size
            binary_mask = binary_mask[:original_h, :original_w]
            
            # Find connected components
            num_labels, labels = cv2.connectedComponents(binary_mask)
            
            # Filter small components
            for i in range(1, num_labels):
                if np.sum(labels == i) < self.min_component_size:
                    binary_mask[labels == i] = 0
            
            # Re-label connected components
            num_labels, instance_mask = cv2.connectedComponents(binary_mask)
            
            # Ensure mask is uint16 for consistency with other models
            instance_mask = instance_mask.astype(np.uint16)
            
            # Process results
            results = {
                'masks': instance_mask,
                'num_detections': num_labels - 1,  # Exclude background
                'confidence': np.mean(mask_prob[binary_mask > 0]) if np.any(binary_mask) else 0.0
            }
            
            return results
        
        except Exception as e:
            logger.exception(f"Error during UNet postprocessing: {e}")
            raise RuntimeError(f"UNet postprocessing failed: {e}")
    
    def set_parameters(self, threshold: Optional[float] = None,
                      input_size: Optional[tuple] = None,
                      min_component_size: Optional[int] = None) -> None:
        """Update model parameters.
        
        Args:
            threshold: New threshold for binary mask
            input_size: New input size (height, width)
            min_component_size: New minimum component size
        """
        if threshold is not None:
            self.threshold = threshold
        if input_size is not None:
            self.input_size = input_size
        if min_component_size is not None:
            self.min_component_size = min_component_size 