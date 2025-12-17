import numpy as np
from typing import List, Dict, Any, Optional
from pathlib import Path
import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
import time
from dataclasses import dataclass
from datetime import datetime
import json
import hashlib
import os

logger = logging.getLogger(__name__)

@dataclass
class BatchResult:
    image_path: str
    results: Dict[str, Any]
    processing_time: float
    error: Optional[str] = None

class BatchProcessor:
    """Class to handle efficient batch processing and caching."""
    
    def __init__(self, 
                 cache_dir: str = "cache",
                 max_workers: int = 4,
                 batch_size: int = 8):
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.max_workers = max_workers
        self.batch_size = batch_size
        
        # Initialize cache
        self.cache = {}
        self._load_cache()
    
    def process_batch(self,
                     images: List[str],
                     settings: Dict[str, Any],
                     model_id: str) -> List[BatchResult]:
        """Process a batch of images efficiently."""
        results = []
        
        # Group images into batches
        batches = [images[i:i + self.batch_size] for i in range(0, len(images), self.batch_size)]
        
        for batch in batches:
            batch_results = self._process_batch(batch, settings, model_id)
            results.extend(batch_results)
        
        return results
    
    def _process_batch(self,
                      batch: List[str],
                      settings: Dict[str, Any],
                      model_id: str) -> List[BatchResult]:
        """Process a single batch of images."""
        results = []
        
        with ThreadPoolExecutor(max_workers=self.max_workers) as executor:
            # Submit all tasks
            future_to_image = {
                executor.submit(
                    self._process_single_image,
                    image_path,
                    settings,
                    model_id
                ): image_path
                for image_path in batch
            }
            
            # Collect results as they complete
            for future in as_completed(future_to_image):
                image_path = future_to_image[future]
                try:
                    result = future.result()
                    results.append(result)
                except Exception as e:
                    logger.error(f"Error processing {image_path}: {str(e)}")
                    results.append(BatchResult(
                        image_path=image_path,
                        results={},
                        processing_time=0,
                        error=str(e)
                    ))
        
        return results
    
    def _process_single_image(self,
                            image_path: str,
                            settings: Dict[str, Any],
                            model_id: str) -> BatchResult:
        """Process a single image with caching."""
        start_time = time.time()
        
        try:
            # Check cache
            cache_key = self._generate_cache_key(image_path, settings, model_id)
            if cache_key in self.cache:
                logger.info(f"Cache hit for {image_path}")
                return self.cache[cache_key]
            
            # Process image
            from backend.analysis.analyze import run_stomata_analysis
            from backend.utils.image_utils import load_image
            
            image = load_image(image_path)
            if image is None:
                raise ValueError(f"Failed to load image: {image_path}")
            
            results = run_stomata_analysis(image, model_id, settings)
            
            # Create result
            result = BatchResult(
                image_path=image_path,
                results=results,
                processing_time=time.time() - start_time
            )
            
            # Cache result
            self._cache_result(cache_key, result)
            
            return result
            
        except Exception as e:
            logger.error(f"Error processing {image_path}: {str(e)}")
            return BatchResult(
                image_path=image_path,
                results={},
                processing_time=time.time() - start_time,
                error=str(e)
            )
    
    def _generate_cache_key(self,
                          image_path: str,
                          settings: Dict[str, Any],
                          model_id: str) -> str:
        """Generate a unique cache key for an image and settings."""
        # Create a string representation of the settings
        settings_str = json.dumps(settings, sort_keys=True)
        
        # Get image modification time
        mtime = os.path.getmtime(image_path)
        
        # Create hash
        key_str = f"{image_path}:{mtime}:{settings_str}:{model_id}"
        return hashlib.md5(key_str.encode()).hexdigest()
    
    def _cache_result(self, key: str, result: BatchResult) -> None:
        """Cache a processing result."""
        self.cache[key] = result
        self._save_cache()
    
    def _load_cache(self) -> None:
        """Load cache from disk."""
        cache_file = self.cache_dir / "cache.json"
        if cache_file.exists():
            try:
                with open(cache_file, 'r') as f:
                    data = json.load(f)
                    self.cache = {
                        k: BatchResult(**v)
                        for k, v in data.items()
                    }
            except Exception as e:
                logger.error(f"Error loading cache: {str(e)}")
                self.cache = {}
    
    def _save_cache(self) -> None:
        """Save cache to disk."""
        try:
            cache_file = self.cache_dir / "cache.json"
            with open(cache_file, 'w') as f:
                json.dump(
                    {k: asdict(v) for k, v in self.cache.items()},
                    f,
                    indent=2
                )
        except Exception as e:
            logger.error(f"Error saving cache: {str(e)}")
    
    def clear_cache(self) -> None:
        """Clear the cache."""
        self.cache = {}
        self._save_cache()
    
    def get_cache_stats(self) -> Dict[str, Any]:
        """Get cache statistics."""
        return {
            'total_entries': len(self.cache),
            'cache_size': sum(
                len(json.dumps(asdict(v)))
                for v in self.cache.values()
            ),
            'last_updated': datetime.now().isoformat()
        } 