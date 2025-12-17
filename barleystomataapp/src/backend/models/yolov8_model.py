"""
YOLOv8-Seg Model Implementation for Stomata Detection

This module implements the YOLOv8-Segmentation model for detecting and segmenting stomata in microscope images.
The model uses the Ultralytics YOLOv8 framework and is specifically configured for stomata detection.

End-to-End Process:
1. Model Initialization:
   - Loads pretrained YOLOv8 model
   - Sets default confidence and IoU thresholds
   - Configures device (CPU/GPU)

2. Image Preprocessing:
   - YOLOv8 handles internal preprocessing
   - Input validation and type checking
   - Device transfer if needed

3. Model Prediction:
   - Runs inference on input image
   - Returns masks, bounding boxes, and confidence scores
   - Handles batch processing if needed

4. Post-processing:
   - Combines individual masks into single segmentation
   - Calculates average confidence
   - Formats results for stomata analysis

5. Parameter Management:
   - Allows dynamic adjustment of confidence threshold
   - Supports IoU threshold modification
   - Maintains model state

Usage:
    model = YOLOv8Model('yolov8_seg')
    results = model.predict(image)
    processed_results = model.postprocess(results)
"""

import numpy as np
import torch
from ultralytics import YOLO
from typing import Dict, Any, Optional
from .base_model import BaseModel

class YOLOv8Model(BaseModel):
    """YOLOv8-Seg model for stomata detection."""
    
    def __init__(self, model_id: str):
        """Initialize YOLOv8 model.
        
        Args:
            model_id: Model identifier (e.g., 'yolov8_seg')
        """
        super().__init__(model_id)
        # Default thresholds for detection
        self.confidence_threshold = 0.5  # Minimum confidence for detection
        self.iou_threshold = 0.45       # IoU threshold for non-maximum suppression
        
    def load_model(self) -> None:
        """Load YOLOv8 model.
        
        This method:
        1. Loads the pretrained YOLOv8 model
        2. Moves model to appropriate device (CPU/GPU)
        3. Handles loading errors
        """
        try:
            self.model = YOLO('yolov8n-seg.pt')  # Load pretrained model
            self.model.to(self.device)
        except Exception as e:
            raise RuntimeError(f"Failed to load YOLOv8 model: {str(e)}")
    
    def preprocess(self, image: np.ndarray) -> np.ndarray:
        """Preprocess image for YOLOv8.
        
        Args:
            image: Input image as numpy array
            
        Returns:
            Preprocessed image
            
        Note:
            YOLOv8 handles preprocessing internally, including:
            - Resizing
            - Normalization
            - Channel ordering
        """
        # YOLOv8 handles preprocessing internally
        return image
    
    def predict(self, image: np.ndarray) -> Dict[str, Any]:
        """Run YOLOv8 prediction.
        
        Args:
            image: Preprocessed image
            
        Returns:
            Dictionary containing:
            - masks: Binary masks for each detection
            - boxes: Bounding boxes for each detection
            - confidences: Confidence scores for each detection
            
        Raises:
            RuntimeError: If prediction fails
        """
        if self.model is None:
            self.load_model()
            
        try:
            # Run inference with configured parameters
            results = self.model(
                image,
                conf=self.confidence_threshold,
                iou=self.iou_threshold,
                verbose=False
            )
            
            # Get the first result (single image)
            result = results[0]
            
            # Extract and format predictions
            return {
                'masks': result.masks.data.cpu().numpy() if result.masks is not None else None,
                'boxes': result.boxes.data.cpu().numpy() if result.boxes is not None else None,
                'confidences': result.boxes.conf.cpu().numpy() if result.boxes is not None else None
            }
        except Exception as e:
            raise RuntimeError(f"YOLOv8 prediction failed: {str(e)}")
    
    def postprocess(self, prediction: Dict[str, Any]) -> Dict[str, Any]:
        """Process YOLOv8 output into stomata counts.
        
        Args:
            prediction: Raw model predictions containing:
                - masks: Binary masks for each detection
                - confidences: Confidence scores
                
        Returns:
            Dictionary containing:
            - count: Number of detected stomata
            - confidence: Average confidence score
            - segmentation: Combined segmentation mask
            - model_info: Model metadata
            
        Note:
            This method:
            1. Combines individual masks into a single segmentation
            2. Calculates average confidence
            3. Formats results for stomata analysis
        """
        masks = prediction['masks']
        confidences = prediction['confidences']
        
        # Handle case with no detections
        if masks is None or len(masks) == 0:
            return {
                'count': 0,
                'confidence': 0.0,
                'segmentation': None,
                'model_info': self.get_model_info()
            }
        
        # Combine all masks into a single segmentation
        combined_mask = np.zeros(masks[0].shape, dtype=np.uint8)
        for i, mask in enumerate(masks):
            combined_mask[mask > 0.5] = i + 1
        
        # Calculate average confidence
        confidence = float(np.mean(confidences)) if confidences is not None else 0.0
        
        return {
            'count': len(masks),
            'confidence': confidence,
            'segmentation': combined_mask,
            'model_info': self.get_model_info()
        }
    
    def set_parameters(self, confidence_threshold: Optional[float] = None,
                      iou_threshold: Optional[float] = None) -> None:
        """Set model parameters.
        
        Args:
            confidence_threshold: Detection confidence threshold (0-1)
            iou_threshold: IoU threshold for NMS (0-1)
            
        Note:
            These parameters affect:
            - Detection sensitivity (confidence_threshold)
            - Overlap handling (iou_threshold)
        """
        if confidence_threshold is not None:
            self.confidence_threshold = confidence_threshold
        if iou_threshold is not None:
            self.iou_threshold = iou_threshold 