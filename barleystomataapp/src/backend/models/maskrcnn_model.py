"""
Mask R-CNN Model Implementation for Stomata Detection

This module implements the Mask R-CNN model for detecting and segmenting stomata in microscope images.
Mask R-CNN is particularly effective for stomata detection due to its ability to handle varying scales and shapes.

End-to-End Process:
1. Model Initialization:
   - Loads pretrained Mask R-CNN model
   - Configures model parameters (score threshold)
   - Sets up Detectron2 configuration
   - Configures device (CPU/GPU)

2. Image Preprocessing:
   - Detectron2 handles internal preprocessing
   - Input validation and type checking
   - Device transfer if needed

3. Model Prediction:
   - Runs Mask R-CNN inference
   - Returns instance masks and scores
   - Handles batch processing if needed

4. Post-processing:
   - Filters predictions by confidence
   - Combines instance masks
   - Calculates average confidence
   - Formats results for stomata analysis

5. Parameter Management:
   - Allows dynamic adjustment of score threshold
   - Supports model configuration changes
   - Maintains model state

Usage:
    model = MaskRCNNModel('maskrcnn_resnet50')
    results = model.predict(image)
    processed_results = model.postprocess(results)
"""

import torch
import torchvision
from torchvision.models.detection import maskrcnn_resnet50_fpn
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
from torchvision.models.detection.mask_rcnn import MaskRCNNPredictor
import numpy as np
import cv2
import logging
import sys
import os
from typing import Dict, Any, Optional, List, Tuple
from pathlib import Path

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import config
from models.base_model import BaseModel
from preprocessing.image_preprocessing import preprocess_for_maskrcnn, apply_statistical_filter

logger = logging.getLogger(__name__)

class MaskRCNNModel(BaseModel):
    """Implementation of Mask R-CNN model for stomata detection."""
    
    def __init__(self, model_id: str):
        """Initialize Mask R-CNN model.
        
        Args:
            model_id: Model identifier (e.g., 'maskrcnn_resnet50')
        """
        super().__init__(model_id)
        self.num_classes = 2  # Background + Stomata
        self.score_threshold = 0.7  # Default threshold for detection confidence
        self.mask_threshold = 0.5  # Default threshold for mask prediction
        self.min_area = 100  # Default minimum area
        self.max_area = 10000  # Default maximum area
        self.min_confidence = 0.5  # Default minimum confidence
    
    def load_model(self) -> None:
        """Load Mask R-CNN model with ResNet50 backbone."""
        try:
            logger.info(f"Loading Mask R-CNN model: {self.model_id}")
            
            # Create model architecture
            self.model = maskrcnn_resnet50_fpn(
                weights=None,  # No pretrained weights for detector
                weights_backbone=torchvision.models.ResNet50_Weights.DEFAULT,  # Use pretrained backbone
                progress=True,
                num_classes=91  # Default COCO classes
            )
            
            # Modify the model for our specific task (2 classes: background, stomata)
            in_features = self.model.roi_heads.box_predictor.cls_score.in_features
            self.model.roi_heads.box_predictor = FastRCNNPredictor(in_features, self.num_classes)
            
            # Modify mask predictor
            in_features_mask = self.model.roi_heads.mask_predictor.conv5_mask.in_channels
            hidden_layer = 256
            self.model.roi_heads.mask_predictor = MaskRCNNPredictor(
                in_features_mask, 
                hidden_layer, 
                self.num_classes
            )
            
            # Get model file path
            if self.model_id == 'maskrcnn':
                model_path = config.MODEL_DIR / "maskrcnn.pth"
            elif self.model_id.startswith('maskrcnn_'):
                version = self.model_id.replace('maskrcnn_', '')
                model_path = config.MODEL_DIR / f"maskrcnn_{version}.pth"
            else:
                model_path = config.MODEL_DIR / f"{self.model_id}.pth"
            
            if not model_path.exists():
                logger.warning(f"No model weights found at {model_path}, initializing with random weights")
                logger.warning("Model will need to be trained before it produces useful results")
            else:
                state_dict = torch.load(model_path, map_location=self.device)
                self.model.load_state_dict(state_dict)
                logger.info(f"Loaded Mask R-CNN weights from {model_path}")
            
            self.model.to(self.device)
            self.model.eval()
            
            logger.info(f"Mask R-CNN model loaded successfully on {self.device}")
        
        except Exception as e:
            logger.exception(f"Failed to load Mask R-CNN model: {e}")
            raise RuntimeError(f"Failed to load Mask R-CNN model: {e}")
    
    def preprocess(self, image: np.ndarray) -> torch.Tensor:
        """Preprocess the image for Mask R-CNN model."""
        try:
            # Apply preprocessing pipeline from paper
            preprocessed = preprocess_for_maskrcnn(image)
            
            # Convert to float32 and normalize
            image_float = preprocessed.astype(np.float32) / 255.0
            
            # Convert to tensor and add batch dimension
            tensor = torch.from_numpy(image_float).permute(2, 0, 1).unsqueeze(0)
            
            # Move to device
            tensor = tensor.to(self.device)
            
            return tensor
        
        except Exception as e:
            logger.exception(f"Error during Mask R-CNN preprocessing: {e}")
            raise RuntimeError(f"Mask R-CNN preprocessing failed: {e}")
    
    def predict(self, image: torch.Tensor) -> Dict[str, Any]:
        """Run the Mask R-CNN model prediction."""
        try:
            with torch.no_grad():
                predictions = self.model(image)
                return {'predictions': predictions[0]}
        
        except Exception as e:
            logger.exception(f"Error during Mask R-CNN prediction: {e}")
            raise RuntimeError(f"Mask R-CNN prediction failed: {e}")
    
    def postprocess(self, prediction: Dict[str, Any]) -> Dict[str, Any]:
        """Process the Mask R-CNN output into final results."""
        try:
            prediction_result = prediction['predictions']
            
            # Extract components
            boxes = prediction_result['boxes'].cpu().numpy()
            scores = prediction_result['scores'].cpu().numpy()
            masks = prediction_result['masks'].cpu().numpy()
            labels = prediction_result['labels'].cpu().numpy()
            
            # Filter by score threshold
            valid_indices = np.where(scores >= self.score_threshold)[0]
            
            if len(valid_indices) == 0:
                return {
                    'masks': np.zeros((masks.shape[2], masks.shape[3]), dtype=np.uint16),
                    'num_detections': 0,
                    'detections': [],
                    'confidence': 0.0
                }
            
            # Filter predictions
            boxes = boxes[valid_indices]
            scores = scores[valid_indices]
            masks = masks[valid_indices]
            labels = labels[valid_indices]
            
            # Convert masks to binary using threshold
            binary_masks = (masks > self.mask_threshold).astype(np.uint8)
            
            # Apply statistical filter
            filtered_masks, filtered_scores = apply_statistical_filter(
                binary_masks,
                scores,
                min_area=self.min_area,
                max_area=self.max_area,
                min_confidence=self.min_confidence
            )

            # Ensure filtered_masks is always 3D (N, H, W) and not empty
            filtered_masks = np.array(filtered_masks)
            print("DEBUG: filtered_masks.shape before for-loop:", filtered_masks.shape)
            if filtered_masks.size == 0:
                return {
                    'masks': np.zeros((masks.shape[2], masks.shape[3]), dtype=np.uint16),
                    'num_detections': 0,
                    'detections': [],
                    'confidence': 0.0
                }
            if filtered_masks.ndim == 2:
                # Only one mask, make it 3D
                filtered_masks = filtered_masks[np.newaxis, ...]
            print("DEBUG: filtered_masks.shape after possible expand:", filtered_masks.shape)
            height, width = filtered_masks.shape[1], filtered_masks.shape[2]
            instance_mask = np.zeros((height, width), dtype=np.uint16)
            for i, mask in enumerate(filtered_masks):
                print(f"DEBUG: mask {i} shape:", mask.shape)
                instance_mask[mask > 0] = i + 1
            
            # Calculate average confidence
            avg_confidence = float(np.mean(filtered_scores))
            
            # Format detections
            detections = []
            for i in range(len(filtered_masks)):
                detections.append({
                    'box': boxes[i].tolist(),
                    'score': float(filtered_scores[i]),
                    'mask': filtered_masks[i].tolist()
                })
            
            return {
                'masks': instance_mask,
                'num_detections': len(detections),
                'detections': detections,
                'confidence': avg_confidence
            }
            
        except Exception as e:
            logger.exception(f"Error during Mask R-CNN postprocessing: {e}")
            raise RuntimeError(f"Mask R-CNN postprocessing failed: {e}")
    
    def set_parameters(self, score_threshold: Optional[float] = None,
                      mask_threshold: Optional[float] = None,
                      min_area: Optional[int] = None,
                      max_area: Optional[int] = None,
                      min_confidence: Optional[float] = None) -> None:
        """Update model parameters."""
        if score_threshold is not None:
            self.score_threshold = score_threshold
        if mask_threshold is not None:
            self.mask_threshold = mask_threshold
        if min_area is not None:
            self.min_area = min_area
        if max_area is not None:
            self.max_area = max_area
        if min_confidence is not None:
            self.min_confidence = min_confidence 