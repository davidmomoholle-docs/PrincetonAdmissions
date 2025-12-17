import numpy as np
from typing import Dict, Any, List, Optional
from dataclasses import dataclass
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

@dataclass
class ModelMetrics:
    precision: float
    recall: float
    f1_score: float
    accuracy: float
    iou: float
    timestamp: datetime = datetime.now()

@dataclass
class ModelComparison:
    model_id: str
    metrics: ModelMetrics
    inference_time: float
    memory_usage: float
    confidence_scores: List[float]

class ModelValidator:
    """Class to handle model validation and comparison."""
    
    def __init__(self):
        self.metrics_history: Dict[str, List[ModelMetrics]] = {}
        self.comparison_results: Dict[str, ModelComparison] = {}
    
    def calculate_metrics(self, 
                         predictions: np.ndarray, 
                         ground_truth: np.ndarray,
                         confidence_threshold: float = 0.5) -> ModelMetrics:
        """Calculate model performance metrics."""
        try:
            # Convert predictions to binary using threshold
            binary_predictions = (predictions >= confidence_threshold).astype(np.uint8)
            
            # Calculate true positives, false positives, false negatives
            tp = np.sum((binary_predictions == 1) & (ground_truth == 1))
            fp = np.sum((binary_predictions == 1) & (ground_truth == 0))
            fn = np.sum((binary_predictions == 0) & (ground_truth == 1))
            tn = np.sum((binary_predictions == 0) & (ground_truth == 0))
            
            # Calculate metrics
            precision = tp / (tp + fp) if (tp + fp) > 0 else 0
            recall = tp / (tp + fn) if (tp + fn) > 0 else 0
            f1_score = 2 * (precision * recall) / (precision + recall) if (precision + recall) > 0 else 0
            accuracy = (tp + tn) / (tp + tn + fp + fn) if (tp + tn + fp + fn) > 0 else 0
            
            # Calculate IoU
            intersection = np.sum((binary_predictions == 1) & (ground_truth == 1))
            union = np.sum((binary_predictions == 1) | (ground_truth == 1))
            iou = intersection / union if union > 0 else 0
            
            return ModelMetrics(
                precision=precision,
                recall=recall,
                f1_score=f1_score,
                accuracy=accuracy,
                iou=iou
            )
            
        except Exception as e:
            logger.error(f"Error calculating metrics: {str(e)}")
            return ModelMetrics(0, 0, 0, 0, 0)
    
    def validate_model(self, 
                      model_id: str,
                      predictions: np.ndarray,
                      ground_truth: np.ndarray,
                      confidence_threshold: float = 0.5) -> ModelMetrics:
        """Validate a model's performance."""
        metrics = self.calculate_metrics(predictions, ground_truth, confidence_threshold)
        
        # Store metrics in history
        if model_id not in self.metrics_history:
            self.metrics_history[model_id] = []
        self.metrics_history[model_id].append(metrics)
        
        return metrics
    
    def compare_models(self,
                      model_predictions: Dict[str, np.ndarray],
                      ground_truth: np.ndarray,
                      inference_times: Dict[str, float],
                      memory_usage: Dict[str, float],
                      confidence_threshold: float = 0.5) -> Dict[str, ModelComparison]:
        """Compare multiple models' performance."""
        comparison_results = {}
        
        for model_id, predictions in model_predictions.items():
            metrics = self.calculate_metrics(predictions, ground_truth, confidence_threshold)
            confidence_scores = predictions[predictions >= confidence_threshold].tolist()
            
            comparison_results[model_id] = ModelComparison(
                model_id=model_id,
                metrics=metrics,
                inference_time=inference_times.get(model_id, 0),
                memory_usage=memory_usage.get(model_id, 0),
                confidence_scores=confidence_scores
            )
        
        self.comparison_results = comparison_results
        return comparison_results
    
    def get_model_history(self, model_id: str) -> List[ModelMetrics]:
        """Get validation history for a specific model."""
        return self.metrics_history.get(model_id, [])
    
    def get_best_model(self, metric: str = 'f1_score') -> Optional[str]:
        """Get the best performing model based on a specific metric."""
        if not self.comparison_results:
            return None
            
        best_model = max(
            self.comparison_results.items(),
            key=lambda x: getattr(x[1].metrics, metric)
        )
        return best_model[0]
    
    def export_validation_results(self, output_path: str) -> None:
        """Export validation results to a file."""
        try:
            import json
            from datetime import datetime
            
            results = {
                'timestamp': datetime.now().isoformat(),
                'metrics_history': {
                    model_id: [
                        {
                            'precision': m.precision,
                            'recall': m.recall,
                            'f1_score': m.f1_score,
                            'accuracy': m.accuracy,
                            'iou': m.iou,
                            'timestamp': m.timestamp.isoformat()
                        }
                        for m in metrics
                    ]
                    for model_id, metrics in self.metrics_history.items()
                },
                'comparison_results': {
                    model_id: {
                        'metrics': {
                            'precision': c.metrics.precision,
                            'recall': c.metrics.recall,
                            'f1_score': c.metrics.f1_score,
                            'accuracy': c.metrics.accuracy,
                            'iou': c.metrics.iou
                        },
                        'inference_time': c.inference_time,
                        'memory_usage': c.memory_usage,
                        'confidence_scores': c.confidence_scores
                    }
                    for model_id, c in self.comparison_results.items()
                }
            }
            
            with open(output_path, 'w') as f:
                json.dump(results, f, indent=2)
                
        except Exception as e:
            logger.error(f"Error exporting validation results: {str(e)}") 