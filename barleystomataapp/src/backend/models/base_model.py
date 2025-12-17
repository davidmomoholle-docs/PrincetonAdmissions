from abc import ABC, abstractmethod
import numpy as np
import torch
from typing import Dict, Any, Optional, Tuple

class BaseModel(ABC):
    """Base class for all stomata detection models."""
    
    def __init__(self, model_id: str):
        """Initialize the model.
        
        Args:
            model_id: Unique identifier for the model
        """
        self.model_id = model_id
        self.model = None
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
    
    @abstractmethod
    def load_model(self) -> None:
        """Load the model weights and configuration."""
        pass
    
    @abstractmethod
    def preprocess(self, image: np.ndarray) -> np.ndarray:
        """Preprocess the image for analysis.
        
        Args:
            image: Input image as numpy array
            
        Returns:
            Preprocessed image
        """
        pass
    
    @abstractmethod
    def predict(self, image: np.ndarray) -> Dict[str, Any]:
        """Run the model prediction on the image.
        
        Args:
            image: Preprocessed image
            
        Returns:
            Dictionary containing raw model predictions
        """
        pass
    
    @abstractmethod
    def postprocess(self, prediction: Dict[str, Any]) -> Dict[str, Any]:
        """Process the model output into final results.
        
        Args:
            prediction: Raw model predictions
            
        Returns:
            Dictionary containing processed results
        """
        pass
    
    def analyze(self, image: np.ndarray) -> Dict[str, Any]:
        """Complete analysis pipeline.
        
        Args:
            image: Input image as numpy array
            
        Returns:
            Dictionary containing analysis results
        """
        if self.model is None:
            self.load_model()
            
        preprocessed = self.preprocess(image)
        prediction = self.predict(preprocessed)
        return self.postprocess(prediction)
    
    def get_model_info(self) -> Dict[str, Any]:
        """Get information about the model.
        
        Returns:
            Dictionary containing model metadata
        """
        return {
            'model_id': self.model_id,
            'device': self.device,
            'type': self.__class__.__name__
        } 