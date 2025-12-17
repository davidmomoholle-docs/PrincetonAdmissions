import os
import cv2
import numpy as np
import matplotlib.pyplot as plt
import unittest
from pathlib import Path
import sys

# Add the parent directory to the Python path
sys.path.append(str(Path(__file__).parent.parent))
from models import CellposeModel, UNetModel, MaskRCNNModel

class TestModels(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        """Set up test fixtures before running tests."""
        # Create test directories
        cls.test_dir = Path("data/test")
        cls.test_dir.mkdir(parents=True, exist_ok=True)
        
        # Initialize models
        cls.cellpose_model = CellposeModel("cellpose_cyto")
        cls.unet_model = UNetModel("unet_resnet54")
        cls.maskrcnn_model = MaskRCNNModel("maskrcnn_resnet50")
    
    def load_image(self, image_path):
        """Load and preprocess image"""
        image = cv2.imread(image_path)
        if image is None:
            raise ValueError(f"Could not load image: {image_path}")
        return cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    
    def test_model_initialization(self):
        """Test that all models initialize correctly."""
        self.assertIsNotNone(self.cellpose_model, "Cellpose model failed to initialize")
        self.assertIsNotNone(self.unet_model, "UNet model failed to initialize")
        self.assertIsNotNone(self.maskrcnn_model, "Mask R-CNN model failed to initialize")
    
    def test_model_analysis(self):
        """Test that models can analyze images."""
        # Create a sample image
        image = np.zeros((512, 512, 3), dtype=np.uint8)
        cv2.circle(image, (256, 256), 50, (255, 255, 255), -1)
        
        # Test each model
        for model_name, model in [
            ('Cellpose', self.cellpose_model),
            ('UNet', self.unet_model),
            ('Mask R-CNN', self.maskrcnn_model)
        ]:
            with self.subTest(model=model_name):
                try:
                    result = model.analyze(image)
                    self.assertIsInstance(result, dict, f"{model_name} result should be a dictionary")
                    self.assertIn('count', result, f"{model_name} result should include count")
                    self.assertIn('confidence', result, f"{model_name} result should include confidence")
                    self.assertIn('segmentation', result, f"{model_name} result should include segmentation")
                except Exception as e:
                    self.fail(f"{model_name} analysis failed: {str(e)}")
    
    def test_model_comparison(self):
        """Test model comparison visualization."""
        # Create a sample image
        image = np.zeros((512, 512, 3), dtype=np.uint8)
        cv2.circle(image, (256, 256), 50, (255, 255, 255), -1)
        
        # Run all models
        results = {
            'Cellpose': self.cellpose_model.analyze(image),
            'UNet': self.unet_model.analyze(image),
            'Mask R-CNN': self.maskrcnn_model.analyze(image)
        }
        
        # Create visualization
        fig, axes = plt.subplots(2, 2, figsize=(15, 15))
        
        # Original image
        axes[0, 0].imshow(image)
        axes[0, 0].set_title('Original Image')
        axes[0, 0].axis('off')
        
        # Model results
        for i, (model_name, result) in enumerate(results.items()):
            row = (i + 1) // 2
            col = (i + 1) % 2
            
            # Overlay segmentation on original image
            overlay = image.copy()
            mask = result['segmentation']
            overlay[mask > 0] = [255, 0, 0]  # Red overlay for detected regions
            
            axes[row, col].imshow(overlay)
            axes[row, col].set_title(f'{model_name}\nCount: {result["count"]}, Confidence: {result["confidence"]:.2f}')
            axes[row, col].axis('off')
        
        # Save visualization
        output_path = self.test_dir / 'model_comparison.png'
        plt.tight_layout()
        plt.savefig(output_path)
        plt.close()
        
        # Verify file was created
        self.assertTrue(output_path.exists(), "Comparison visualization was not saved")

if __name__ == '__main__':
    unittest.main() 