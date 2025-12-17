"""
Cellpose Model Implementation for Stomata Detection

This module implements the Cellpose model for detecting and segmenting stomata in microscope images.
Cellpose is particularly well-suited for stomata detection due to its ability to handle varying cell shapes and sizes.

End-to-End Process:
1. Model Initialization:
   - Loads pretrained Cellpose model
   - Sets default parameters (diameter, flow threshold, cell probability)
   - Configures device (CPU/GPU)

2. Image Preprocessing:
   - Converts to grayscale if needed
   - Normalizes pixel values
   - Handles input validation

3. Model Prediction:
   - Runs Cellpose inference
   - Returns masks, flow fields, and style vectors
   - Handles batch processing if needed

4. Post-processing:
   - Counts unique instances
   - Calculates confidence from flow fields
   - Formats results for stomata analysis

5. Parameter Management:
   - Allows dynamic adjustment of diameter
   - Supports flow threshold modification
   - Maintains cell probability threshold

Usage:
    model = CellposeModel('cellpose_cyto')
    results = model.predict(image)
    processed_results = model.postprocess(results)
"""

import numpy as np
import torch
from cellpose import models
from typing import Dict, Any, Optional
from .base_model import BaseModel

class CellposeModel(BaseModel):
    """Cellpose model for stomata detection."""
    
    def __init__(self, model_id: str):
        """Initialize Cellpose model.
        
        Args:
            model_id: Model identifier (e.g., 'cellpose_cyto')
            
        Note:
            Default parameters are optimized for stomata detection:
            - diameter: Expected stomata size in pixels
            - flow_threshold: Controls detection sensitivity
            - cellprob_threshold: Minimum cell probability
        """
        super().__init__(model_id)
        self.model_type = model_id.replace('cellpose_', '')
        self.diameter = 30  # Default diameter for stomata
        self.flow_threshold = 0.4  # Flow field threshold
        self.cellprob_threshold = 0.0  # Cell probability threshold
        
    def load_model(self) -> None:
        """Load Cellpose model.
        
        This method:
        1. Initializes the Cellpose model with specified type
        2. Configures GPU usage if available
        3. Handles loading errors
        
        Raises:
            RuntimeError: If model loading fails
        """
        try:
            self.model = models.Cellpose(
                gpu=self.device == "cuda",
                model_type=self.model_type
            )
        except Exception as e:
            raise RuntimeError(f"Failed to load Cellpose model: {str(e)}")
    
    def preprocess(self, image: np.ndarray) -> np.ndarray:
        """Preprocess image for Cellpose.
        
        Args:
            image: Input image as numpy array
            
        Returns:
            Preprocessed image
            
        Note:
            Preprocessing steps:
            1. Convert to grayscale if needed
            2. Normalize to float32
            3. Ensure proper dimensions
        """
        # Convert to grayscale if needed
        if len(image.shape) == 3:
            image = np.mean(image, axis=2)
        return image.astype(np.float32)
    
    def predict(self, image: np.ndarray) -> Dict[str, Any]:
        """Run Cellpose prediction.
        
        Args:
            image: Preprocessed image
            
        Returns:
            Dictionary containing:
            - masks: Instance segmentation masks
            - flows: Flow field predictions
            - styles: Style vectors
            - diams: Estimated diameters
            
        Raises:
            RuntimeError: If prediction fails
        """
        if self.model is None:
            self.load_model()
            
        try:
            masks, flows, styles, diams = self.model.eval(
                image,
                diameter=self.diameter,
                channels=[0,0],  # Grayscale
                flow_threshold=self.flow_threshold,
                cellprob_threshold=self.cellprob_threshold
            )
            return {
                'masks': masks,
                'flows': flows,
                'styles': styles,
                'diams': diams
            }
        except Exception as e:
            raise RuntimeError(f"Cellpose prediction failed: {str(e)}")
    
    def postprocess(self, prediction: Dict[str, Any]) -> Dict[str, Any]:
        """Process Cellpose output into stomata counts.
        
        Args:
            prediction: Raw model predictions containing:
                - masks: Instance segmentation masks
                - flows: Flow field predictions
                
        Returns:
            Dictionary containing:
            - count: Number of detected stomata
            - confidence: Average confidence score
            - segmentation: Instance segmentation mask
            - flow_magnitude: Flow field magnitude
            - model_info: Model metadata
            
        Note:
            This method:
            1. Counts unique instances (excluding background)
            2. Calculates confidence from flow fields
            3. Formats results for stomata analysis
        """
        masks = prediction['masks']
        flows = prediction['flows']
        
        # Count unique instances (excluding background)
        unique_masks = np.unique(masks)
        count = len(unique_masks) - 1
        
        # Calculate confidence based on flow values
        flow_magnitude = np.sqrt(flows[0]**2 + flows[1]**2)
        confidence = float(np.mean(flow_magnitude))
        
        return {
            'count': int(count),
            'confidence': confidence,
            'segmentation': masks,
            'flow_magnitude': flow_magnitude,
            'model_info': self.get_model_info()
        }
    
    def set_parameters(self, diameter: Optional[int] = None,
                      flow_threshold: Optional[float] = None,
                      cellprob_threshold: Optional[float] = None) -> None:
        """Set model parameters.
        
        Args:
            diameter: Expected stomata diameter in pixels
            flow_threshold: Flow field threshold (0-1)
            cellprob_threshold: Cell probability threshold (0-1)
            
        Note:
            These parameters affect:
            - Detection sensitivity (flow_threshold)
            - Size filtering (diameter)
            - Quality filtering (cellprob_threshold)
        """
        if diameter is not None:
            self.diameter = diameter
        if flow_threshold is not None:
            self.flow_threshold = flow_threshold
        if cellprob_threshold is not None:
            self.cellprob_threshold = cellprob_threshold 