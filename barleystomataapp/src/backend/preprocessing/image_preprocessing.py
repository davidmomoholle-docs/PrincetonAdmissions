import cv2
import numpy as np
from typing import Tuple

def preprocess_for_maskrcnn(image: np.ndarray) -> np.ndarray:
    """
    Preprocess image for Mask R-CNN according to the Smart Robotics Viticulture Group's method.
    - Histogram equalization (CLAHE) on Y channel (clipLimit=1.0, tileGridSize=(25,25))
    - Convert to grayscale
    - Output as 3-channel grayscale
    Args:
        image: Input image in BGR format (OpenCV default)
    Returns:
        Preprocessed image in 3-channel grayscale
    """
    # Histogram equalization on Y channel
    ycrcb = cv2.cvtColor(image, cv2.COLOR_BGR2YCrCb)
    channels = list(cv2.split(ycrcb))  # Convert tuple to list for assignment
    clahe = cv2.createCLAHE(clipLimit=1.0, tileGridSize=(25,25))
    channels[0] = clahe.apply(channels[0])
    ycrcb = cv2.merge(channels)
    histeq_img = cv2.cvtColor(ycrcb, cv2.COLOR_YCrCb2BGR)
    # Convert to grayscale
    gray = cv2.cvtColor(histeq_img, cv2.COLOR_BGR2GRAY)
    # Convert to 3-channel grayscale
    gray_3channel = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
    return gray_3channel

def apply_statistical_filter(
    masks: np.ndarray,
    scores: np.ndarray,
    min_area: int = 100,
    max_area: int = 10000,
    min_confidence: float = 0.5,
    use_statistical_filter: bool = False
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Apply statistical filter to reduce false positives in Mask R-CNN results.
    If use_statistical_filter is True, use the algorithm from the paper.
    Otherwise, use simple area/confidence filtering.
    """
    if not use_statistical_filter:
        # Simple filter (legacy)
        filtered_masks = []
        filtered_scores = []
        for mask, score in zip(masks, scores):
            area = np.sum(mask > 0)
            if (min_area <= area <= max_area) and (score >= min_confidence):
                filtered_masks.append(mask)
                filtered_scores.append(score)
        if not filtered_masks:
            return np.array([]), np.array([])
        return np.array(filtered_masks), np.array(filtered_scores)

    # --- Statistical filter algorithm from the paper ---
    # Step 1: Select high-confidence detections (conf >= 0.9)
    high_conf_indices = np.where(scores >= 0.9)[0]
    if len(high_conf_indices) == 0:
        return np.array([]), np.array([])
    areas = np.array([np.sum(masks[i] > 0) for i in high_conf_indices])
    confs = scores[high_conf_indices]
    # Step 2: Compute mean area
    mean_area = np.mean(areas)
    # Step 3: Split into small (< mean) and large (>= mean)
    small_indices = np.where(areas < mean_area)[0]
    large_indices = np.where(areas >= mean_area)[0]
    # Step 4: Compute mean confidence for each group
    mean_conf_small = np.mean(confs[small_indices]) if len(small_indices) > 0 else 0
    mean_conf_large = np.mean(confs[large_indices]) if len(large_indices) > 0 else 0
    # Step 5: Determine optimal area
    if (len(small_indices) > len(large_indices)) and (mean_conf_small > mean_conf_large):
        optimal_area = np.mean(areas[small_indices]) if len(small_indices) > 0 else mean_area
    else:
        optimal_area = np.mean(areas[large_indices]) if len(large_indices) > 0 else mean_area
    # Step 6: Final filter: keep all detections (from all, not just high conf) with area in (0.65*optimal, 1.5*optimal]
    all_areas = np.array([np.sum(mask > 0) for mask in masks])
    keep_indices = [i for i, area in enumerate(all_areas)
                    if (area > 0.65 * optimal_area) and (area <= 1.5 * optimal_area)]
    filtered_masks = [masks[i] for i in keep_indices]
    filtered_scores = [scores[i] for i in keep_indices]
    if not filtered_masks:
        return np.array([]), np.array([])
    return np.array(filtered_masks), np.array(filtered_scores) 