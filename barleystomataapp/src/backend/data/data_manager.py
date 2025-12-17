import os
import json
import shutil
from pathlib import Path
from typing import Dict, Any, List, Optional
from datetime import datetime
import logging
from dataclasses import dataclass, asdict
import hashlib

logger = logging.getLogger(__name__)

@dataclass
class DatasetMetadata:
    name: str
    description: str
    created_at: datetime
    updated_at: datetime
    version: str
    split: Dict[str, float]  # train/val/test ratios
    total_images: int
    total_stomata: int
    average_density: float
    calibration: Dict[str, Any]
    preprocessing_settings: Dict[str, Any]

@dataclass
class ImageMetadata:
    filename: str
    original_path: str
    processed_path: str
    mask_path: Optional[str]
    width: int
    height: int
    stomata_count: int
    density: float
    quality_scores: Dict[str, float]
    preprocessing_steps: List[Dict[str, Any]]
    calibration: Dict[str, Any]
    created_at: datetime
    updated_at: datetime
    version: str

class DataManager:
    """Class to handle data organization, versioning, and metadata storage."""
    
    def __init__(self, base_dir: str):
        self.base_dir = Path(base_dir)
        self.datasets_dir = self.base_dir / "datasets"
        self.versions_dir = self.base_dir / "versions"
        self.metadata_dir = self.base_dir / "metadata"
        
        # Create necessary directories
        for dir_path in [self.datasets_dir, self.versions_dir, self.metadata_dir]:
            dir_path.mkdir(parents=True, exist_ok=True)
    
    def create_dataset(self, 
                      name: str, 
                      description: str,
                      split_ratios: Dict[str, float] = {"train": 0.7, "val": 0.15, "test": 0.15}) -> str:
        """Create a new dataset with proper organization."""
        try:
            # Create dataset directory
            dataset_dir = self.datasets_dir / name
            dataset_dir.mkdir(parents=True, exist_ok=True)
            
            # Create split directories
            for split in split_ratios.keys():
                (dataset_dir / split).mkdir(exist_ok=True)
            
            # Create metadata
            metadata = DatasetMetadata(
                name=name,
                description=description,
                created_at=datetime.now(),
                updated_at=datetime.now(),
                version="1.0.0",
                split=split_ratios,
                total_images=0,
                total_stomata=0,
                average_density=0.0,
                calibration={},
                preprocessing_settings={}
            )
            
            # Save metadata
            self._save_dataset_metadata(name, metadata)
            
            return str(dataset_dir)
            
        except Exception as e:
            logger.error(f"Error creating dataset: {str(e)}")
            raise
    
    def add_image(self,
                 dataset_name: str,
                 image_path: str,
                 split: str,
                 metadata: Dict[str, Any]) -> str:
        """Add an image to the dataset with metadata."""
        try:
            dataset_dir = self.datasets_dir / dataset_name
            if not dataset_dir.exists():
                raise ValueError(f"Dataset {dataset_name} does not exist")
            
            # Generate unique filename
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            original_filename = Path(image_path).name
            new_filename = f"{timestamp}_{original_filename}"
            
            # Copy image to dataset
            split_dir = dataset_dir / split
            new_path = split_dir / new_filename
            shutil.copy2(image_path, new_path)
            
            # Create image metadata
            image_metadata = ImageMetadata(
                filename=new_filename,
                original_path=str(new_path),
                processed_path="",  # Will be updated after processing
                mask_path=None,
                width=metadata.get('width', 0),
                height=metadata.get('height', 0),
                stomata_count=metadata.get('stomata_count', 0),
                density=metadata.get('density', 0.0),
                quality_scores=metadata.get('quality_scores', {}),
                preprocessing_steps=metadata.get('preprocessing_steps', []),
                calibration=metadata.get('calibration', {}),
                created_at=datetime.now(),
                updated_at=datetime.now(),
                version="1.0.0"
            )
            
            # Save image metadata
            self._save_image_metadata(dataset_name, new_filename, image_metadata)
            
            # Update dataset metadata
            self._update_dataset_metadata(dataset_name)
            
            return str(new_path)
            
        except Exception as e:
            logger.error(f"Error adding image: {str(e)}")
            raise
    
    def create_version(self, dataset_name: str, description: str) -> str:
        """Create a new version of the dataset."""
        try:
            dataset_dir = self.datasets_dir / dataset_name
            if not dataset_dir.exists():
                raise ValueError(f"Dataset {dataset_name} does not exist")
            
            # Get current version
            metadata = self._load_dataset_metadata(dataset_name)
            current_version = metadata.version
            
            # Create new version directory
            version_dir = self.versions_dir / f"{dataset_name}_v{current_version}"
            version_dir.mkdir(parents=True, exist_ok=True)
            
            # Copy dataset to version directory
            shutil.copytree(dataset_dir, version_dir / "data", dirs_exist_ok=True)
            
            # Create version metadata
            version_metadata = {
                'dataset_name': dataset_name,
                'version': current_version,
                'description': description,
                'created_at': datetime.now().isoformat(),
                'parent_version': current_version,
                'changes': []
            }
            
            # Save version metadata
            with open(version_dir / "metadata.json", 'w') as f:
                json.dump(version_metadata, f, indent=2)
            
            return str(version_dir)
            
        except Exception as e:
            logger.error(f"Error creating version: {str(e)}")
            raise
    
    def _save_dataset_metadata(self, dataset_name: str, metadata: DatasetMetadata) -> None:
        """Save dataset metadata to file."""
        metadata_path = self.metadata_dir / f"{dataset_name}_metadata.json"
        with open(metadata_path, 'w') as f:
            json.dump(asdict(metadata), f, indent=2)
    
    def _load_dataset_metadata(self, dataset_name: str) -> DatasetMetadata:
        """Load dataset metadata from file."""
        metadata_path = self.metadata_dir / f"{dataset_name}_metadata.json"
        with open(metadata_path, 'r') as f:
            data = json.load(f)
            return DatasetMetadata(**data)
    
    def _save_image_metadata(self, dataset_name: str, image_name: str, metadata: ImageMetadata) -> None:
        """Save image metadata to file."""
        metadata_path = self.metadata_dir / f"{dataset_name}_{image_name}_metadata.json"
        with open(metadata_path, 'w') as f:
            json.dump(asdict(metadata), f, indent=2)
    
    def _update_dataset_metadata(self, dataset_name: str) -> None:
        """Update dataset metadata with current statistics."""
        try:
            metadata = self._load_dataset_metadata(dataset_name)
            dataset_dir = self.datasets_dir / dataset_name
            
            # Calculate statistics
            total_images = 0
            total_stomata = 0
            total_density = 0.0
            
            for split in metadata.split.keys():
                split_dir = dataset_dir / split
                if split_dir.exists():
                    for image_file in split_dir.glob("*.*"):
                        if image_file.suffix.lower() in ['.jpg', '.jpeg', '.png', '.tif', '.tiff']:
                            total_images += 1
                            
                            # Load image metadata
                            image_metadata_path = self.metadata_dir / f"{dataset_name}_{image_file.name}_metadata.json"
                            if image_metadata_path.exists():
                                with open(image_metadata_path, 'r') as f:
                                    img_meta = json.load(f)
                                    total_stomata += img_meta.get('stomata_count', 0)
                                    total_density += img_meta.get('density', 0.0)
            
            # Update metadata
            metadata.total_images = total_images
            metadata.total_stomata = total_stomata
            metadata.average_density = total_density / total_images if total_images > 0 else 0.0
            metadata.updated_at = datetime.now()
            
            # Save updated metadata
            self._save_dataset_metadata(dataset_name, metadata)
            
        except Exception as e:
            logger.error(f"Error updating dataset metadata: {str(e)}")
            raise
    
    def get_dataset_info(self, dataset_name: str) -> Dict[str, Any]:
        """Get information about a dataset."""
        try:
            metadata = self._load_dataset_metadata(dataset_name)
            return asdict(metadata)
        except Exception as e:
            logger.error(f"Error getting dataset info: {str(e)}")
            raise
    
    def get_image_info(self, dataset_name: str, image_name: str) -> Dict[str, Any]:
        """Get information about a specific image."""
        try:
            metadata_path = self.metadata_dir / f"{dataset_name}_{image_name}_metadata.json"
            with open(metadata_path, 'r') as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Error getting image info: {str(e)}")
            raise 