import os
import cv2
import numpy as np
from pathlib import Path
from typing import List, Tuple, Optional
from dataclasses import dataclass
from sklearn.model_selection import train_test_split

@dataclass
class AugmentationParams:
    """Parameters for image augmentation"""
    rotation_range: Tuple[int, int] = (0, 360)
    flip_probability: float = 0.5
    contrast_range: Tuple[float, float] = (0.8, 1.2)
    brightness_range: Tuple[int, int] = (-30, 30)
    scale_range: Tuple[float, float] = (0.8, 1.2)
    noise_probability: float = 0.3
    noise_variance: Tuple[float, float] = (0, 0.01)

class ImageAugmenter:
    def __init__(self, params: Optional[AugmentationParams] = None):
        self.params = params or AugmentationParams()
    
    def _apply_rotation(self, image: np.ndarray) -> np.ndarray:
        """Apply random rotation to image"""
        angle = np.random.randint(*self.params.rotation_range)
        rows, cols = image.shape[:2]
        M = cv2.getRotationMatrix2D((cols/2, rows/2), angle, 1)
        return cv2.warpAffine(image, M, (cols, rows))
    
    def _apply_flip(self, image: np.ndarray) -> np.ndarray:
        """Apply random flip to image"""
        if np.random.random() < self.params.flip_probability:
            return cv2.flip(image, 1)  # Horizontal flip
        return image
    
    def _apply_contrast_brightness(self, image: np.ndarray) -> np.ndarray:
        """Apply random contrast and brightness adjustments"""
        alpha = np.random.uniform(*self.params.contrast_range)
        beta = np.random.randint(*self.params.brightness_range)
        return cv2.convertScaleAbs(image, alpha=alpha, beta=beta)
    
    def _apply_scale(self, image: np.ndarray) -> np.ndarray:
        """Apply random scaling to image"""
        scale = np.random.uniform(*self.params.scale_range)
        rows, cols = image.shape[:2]
        new_rows, new_cols = int(rows * scale), int(cols * scale)
        scaled = cv2.resize(image, (new_cols, new_rows))
        
        # Pad or crop to original size
        if scale > 1:
            start_row = (new_rows - rows) // 2
            start_col = (new_cols - cols) // 2
            return scaled[start_row:start_row+rows, start_col:start_col+cols]
        else:
            pad_row = (rows - new_rows) // 2
            pad_col = (cols - new_cols) // 2
            return cv2.copyMakeBorder(scaled, pad_row, pad_row, pad_col, pad_col, 
                                    cv2.BORDER_CONSTANT, value=[0, 0, 0])
    
    def _apply_noise(self, image: np.ndarray) -> np.ndarray:
        """Apply random Gaussian noise"""
        if np.random.random() < self.params.noise_probability:
            variance = np.random.uniform(*self.params.noise_variance)
            noise = np.random.normal(0, np.sqrt(variance), image.shape).astype(np.float32)
            noisy = cv2.add(image.astype(np.float32), noise * 255)
            return np.clip(noisy, 0, 255).astype(np.uint8)
        return image
    
    def augment_single(self, image: np.ndarray) -> np.ndarray:
        """Apply all augmentations to a single image"""
        augmented = image.copy()
        augmented = self._apply_rotation(augmented)
        augmented = self._apply_flip(augmented)
        augmented = self._apply_contrast_brightness(augmented)
        augmented = self._apply_scale(augmented)
        augmented = self._apply_noise(augmented)
        return augmented

    def augment_batch(self, image_paths: List[str], output_dir: str, num_augmentations: int = 10) -> None:
        """Augment multiple images and save results"""
        os.makedirs(output_dir, exist_ok=True)
        
        for image_path in image_paths:
            img = cv2.imread(image_path)
            if img is None:
                print(f"Could not read image: {image_path}")
                continue
            
            base_name = Path(image_path).stem
            # Save original image
            cv2.imwrite(os.path.join(output_dir, f"{base_name}_original.jpg"), img)
            
            # Generate augmentations
            for i in range(num_augmentations):
                augmented = self.augment_single(img)
                cv2.imwrite(os.path.join(output_dir, f"{base_name}_aug_{i}.jpg"), augmented)

def split_dataset(image_dir: str, output_base_dir: str, split_ratios: Tuple[float, float, float] = (0.7, 0.15, 0.15)) -> None:
    """Split dataset into train, validation, and test sets"""
    assert sum(split_ratios) == 1.0, "Split ratios must sum to 1"
    
    # Get all image paths
    image_paths = [os.path.join(image_dir, f) for f in os.listdir(image_dir) 
                  if f.lower().endswith(('.jpg', '.jpeg', '.png'))]
    
    # Calculate split sizes
    val_test_size = 1 - split_ratios[0]
    test_ratio = split_ratios[2] / (split_ratios[1] + split_ratios[2])
    
    # Split into train, validation, and test sets
    train_paths, temp_paths = train_test_split(image_paths, test_size=val_test_size, random_state=42)
    val_paths, test_paths = train_test_split(temp_paths, test_size=test_ratio, random_state=42)
    
    # Create output directories
    splits = {
        'train': train_paths,
        'val': val_paths,
        'test': test_paths
    }
    
    for split_name, paths in splits.items():
        split_dir = os.path.join(output_base_dir, split_name)
        os.makedirs(split_dir, exist_ok=True)
        
        for path in paths:
            filename = os.path.basename(path)
            os.rename(path, os.path.join(split_dir, filename))

if __name__ == "__main__":
    # Example usage
    original_images_dir = "data/original"
    augmented_dir = "data/augmented"
    final_dataset_dir = "data/dataset"
    
    # Create augmenter with custom parameters
    params = AugmentationParams(
        rotation_range=(-30, 30),
        contrast_range=(0.9, 1.1),
        brightness_range=(-20, 20),
        scale_range=(0.9, 1.1)
    )
    augmenter = ImageAugmenter(params)
    
    # Get list of images
    image_paths = [os.path.join(original_images_dir, f) for f in os.listdir(original_images_dir)
                  if f.lower().endswith(('.jpg', '.jpeg', '.png'))]
    
    # Create augmented images
    augmenter.augment_batch(image_paths, augmented_dir, num_augmentations=5)
    
    # Split into train/val/test sets
    split_dataset(augmented_dir, final_dataset_dir)
    
    # Print statistics
    print("Dataset preparation complete!")
    print(f"Original images: {len(os.listdir(original_images_dir))}")
    print(f"Augmented images: {len(os.listdir(augmented_dir))}")
    print(f"Training set: {len(os.listdir(os.path.join(final_dataset_dir, 'train')))}")
    print(f"Validation set: {len(os.listdir(os.path.join(final_dataset_dir, 'val')))}")
    print(f"Test set: {len(os.listdir(os.path.join(final_dataset_dir, 'test')))}") 