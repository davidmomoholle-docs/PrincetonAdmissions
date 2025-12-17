import os
import logging
from pathlib import Path
import torch

logger = logging.getLogger(__name__)

# --- Environment Variable Loading with Defaults ---

# File Paths
RESULTS_FILE_PATH = os.environ.get("RESULTS_FILE_PATH", "saved_results.json")
MODEL_BASE_DIR = os.environ.get("MODEL_DIR", "models") # Relative path to backend root

# Default Model
DEFAULT_MODEL_ID = os.environ.get("DEFAULT_CELLPOSE_MODEL", "cellpose_cyto") # Use prefix for clarity

# GPU Configuration
USE_GPU_ENV = os.environ.get("USE_GPU", "false").lower() == "true"

# Cellpose Parameters
CELLPOSE_FLOW_THRESHOLD = float(os.environ.get("CELLPOSE_FLOW_THRESHOLD", "0.4"))

# --- Derived Configurations ---

# Model Directory (Absolute Path)
# Assumes config.py is in src/backend/
MODEL_DIR = Path(__file__).parent / MODEL_BASE_DIR
if not MODEL_DIR.is_dir():
    # Try one level up if backend is nested further, adjust if needed
    MODEL_DIR = Path(__file__).parent.parent / MODEL_BASE_DIR 
    if not MODEL_DIR.is_dir():
         logger.warning(f"Model directory not found: {MODEL_DIR}. Custom models may not load.")

# Determine effective GPU usage
GPU_AVAILABLE = torch.cuda.is_available()
USE_GPU = GPU_AVAILABLE and USE_GPU_ENV

# --- Logging Configuration Details ---
logger.info("-" * 30)
logger.info("Backend Configuration:")
logger.info(f"  Results File Path: {RESULTS_FILE_PATH}")
logger.info(f"  Model Directory:     {MODEL_DIR}")
logger.info(f"  Default Model ID:  {DEFAULT_MODEL_ID}")
logger.info(f"  GPU Available:     {GPU_AVAILABLE}")
logger.info(f"  USE_GPU (Env Var): {USE_GPU_ENV}")
logger.info(f"  Effective USE_GPU: {USE_GPU}")
logger.info(f"  Cellpose Flow Thr: {CELLPOSE_FLOW_THRESHOLD}")
logger.info("-" * 30)

# --- You can add other configurations below ---
# e.g., database connection strings, external API keys, etc. 