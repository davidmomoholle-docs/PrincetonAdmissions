# Model Weights System

This directory contains the model implementations used for stomata detection in the barley stomata app.

## Overview

The application supports multiple model architectures:

1. **Cellpose** - For cell and nucleus segmentation
2. **UNet with ResNet50 Backbone** - For stomata segmentation 
3. **Mask R-CNN** - For instance segmentation of stomata

## Directory Structure

- `base_model.py` - Abstract base class for all model implementations
- `cellpose_model.py` - Wrapper for Cellpose model
- `unet_model.py` - UNet with ResNet50 backbone implementation
- `maskrcnn_model.py` - Mask R-CNN implementation

## Weight Files

Model weights should be placed in the directory specified by `MODEL_DIR` in the config file (typically `/path/to/models/`).

### Naming Conventions

Each model type has its own naming convention:

1. **Cellpose Models**:
   - Standard models: automatically loaded by name (`cyto`, `cyto2`, `nuclei`)
   - Custom models: `[model_name]_cyto_0` or `[model_name].pth`

2. **UNet Models**:
   - Versioned: `unet_resnet50_[version].pth` (e.g., `unet_resnet50_v1.pth`)
   - Generic: `unet_resnet50.pth`

3. **Mask R-CNN Models**:
   - Versioned: `maskrcnn_[version].pth` (e.g., `maskrcnn_v1.pth`)
   - Generic: `maskrcnn.pth`

## Adding New Weights

1. **Training New Models**:
   - For UNet and Mask R-CNN, train and save the model weights as `.pth` files
   - For Cellpose, use the Cellpose training process and save the model

2. **Using Pre-trained Weights**:
   - Place the weights file in the `MODEL_DIR` directory
   - Make sure to follow the naming conventions above

## Sample Weights Generation

A utility script is provided to generate sample weights files for testing:

```bash
python scripts/generate_sample_weights.py
```

These sample weights don't represent trained models but allow the application to initialize and load.

## Common Errors

1. **Model Not Found**: Ensure the weight file exists in the configured `MODEL_DIR` directory.
2. **Architecture Mismatch**: Make sure the weights were saved from the exact model architecture.
3. **Version Mismatch**: Check the PyTorch version compatibility between training and loading.

## Model Version Guide

| Model ID | Description | When to Use |
|----------|-------------|-------------|
| `cellpose_cyto` | Cellpose cytoplasm model | General-purpose cell detection |
| `cellpose_nuclei` | Cellpose nucleus model | Nucleus detection |
| `unet_resnet50_v1` | UNet with ResNet50 | Stomata segmentation with good boundary detail |
| `maskrcnn_v1` | Mask R-CNN | Instance segmentation with overlap detection |

## Settings

Model-specific settings can be adjusted in the analysis settings:

```python
settings = {
    'cellpose': {
        'diameter': 30,
        # ...more cellpose settings
    },
    'unet': {
        'threshold': 0.5,
        # ...more unet settings
    },
    'maskrcnn': {
        'score_threshold': 0.7,
        'mask_threshold': 0.5
        # ...more maskrcnn settings
    }
} 