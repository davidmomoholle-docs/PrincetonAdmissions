import os
import json
import numpy as np
import cv2
import sys
import unittest
from pathlib import Path

# Add the parent directory to the Python path
sys.path.append(str(Path(__file__).parent.parent))
from analysis.segmentation import run_segmentation
from models import CellposeModel

class TestMaskSaving(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        """Set up test fixtures before running tests."""
        # Initialize Cellpose model
        cls.model = CellposeModel("cellpose_cyto")
        
        # Create test directory
        cls.test_dir = Path("data/test/segmentations")
        cls.test_dir.mkdir(parents=True, exist_ok=True)
    
    def create_sample_image(self):
        """Create a sample image with simulated stomata patterns."""
        # Create a blank image
        img = np.zeros((512, 512), dtype=np.uint8)
        
        # Add some simulated stomata (dark circles)
        for i in range(10):
            center = (np.random.randint(50, 462), np.random.randint(50, 462))
            radius = np.random.randint(5, 15)
            cv2.circle(img, center, radius, 255, -1)
        
        # Add some noise
        noise = np.random.normal(0, 10, img.shape).astype(np.uint8)
        img = cv2.add(img, noise)
        
        # Convert to 3-channel image
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
        return img
    
    def test_mask_saving(self):
        """Test the mask saving functionality."""
        # Create sample image
        sample_image = self.create_sample_image()
        
        # Define test settings
        test_settings = {
            'darkAreaEnhancement': {
                'enabled': False
            },
            'cellpose': {
                'diameter': 15,
                'flow_threshold': 0.4,
                'cellprob_threshold': -1
            }
        }
        
        # Run analysis
        results = run_segmentation(self.model, sample_image, test_settings)
        self.assertIsNotNone(results, "Analysis failed")
        
        # Check if all expected files were created
        mask_files = results['mask_files']
        
        for file_type, file_path in mask_files.items():
            # Check file existence
            self.assertTrue(os.path.exists(file_path), f"{file_type} file not found: {file_path}")
            
            # Additional checks for specific file types
            if file_type == 'raw':
                # Check if it's a valid numpy file
                masks = np.load(file_path)
                self.assertIsInstance(masks, np.ndarray, "Raw mask is not a numpy array")
                self.assertEqual(masks.ndim, 2, "Raw mask should be 2D")
            
            elif file_type in ['colored', 'overlay']:
                # Check if it's a valid image file
                img = cv2.imread(file_path)
                self.assertIsNotNone(img, f"Failed to read {file_type} image")
                self.assertEqual(img.ndim, 3, f"{file_type} image should be 3D (RGB)")
            
            elif file_type == 'metadata':
                # Check if it's a valid JSON file
                with open(file_path, 'r') as f:
                    metadata = json.load(f)
                self.assertIsInstance(metadata, dict, "Metadata should be a dictionary")
                required_keys = ['timestamp', 'model_id', 'image_shape', 'num_detections', 'settings']
                for key in required_keys:
                    self.assertIn(key, metadata, f"Missing required key in metadata: {key}")
    
    def test_mask_visualization(self):
        """Test the visualization quality of saved masks."""
        # Create sample image
        sample_image = self.create_sample_image()
        
        # Run analysis
        results = run_segmentation(self.model, sample_image, {})
        
        # Check visualization files
        colored_path = results['mask_files']['colored']
        overlay_path = results['mask_files']['overlay']
        
        # Load images
        colored = cv2.imread(colored_path)
        overlay = cv2.imread(overlay_path)
        
        # Check image quality
        self.assertGreater(np.mean(colored), 0, "Colored mask should not be empty")
        self.assertGreater(np.mean(overlay), 0, "Overlay should not be empty")
        
        # Check dimensions
        self.assertEqual(colored.shape, sample_image.shape, "Colored mask dimensions mismatch")
        self.assertEqual(overlay.shape, sample_image.shape, "Overlay dimensions mismatch")

if __name__ == '__main__':
    unittest.main() 