import os
import base64
import io
import uuid
import logging
import json
import csv
from datetime import datetime
from typing import List, Dict, Any, Optional
import sys
from pathlib import Path
import subprocess
import torch
import itertools

# Add the parent directory to sys.path to allow importing directly
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
import numpy as np
import cv2
from PIL import Image
from contextlib import asynccontextmanager

# Change back to absolute imports
from analysis.analyze_image import analyze_image_data
# from analysis.batch_processing import process_batch # Add if you have batch logic
from models import ensure_all_weights

# Load config from central file
import config

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# --- Lifespan Event Handler --- 
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Code here runs on startup
    logger.info("Application startup: Ensuring all weights are available...")
    if not ensure_all_weights():
        logger.error("Failed to ensure some model weights during startup. Downloads might be attempted on first use.")
    else:
        logger.info("Successfully ensured all required weights.")
    yield
    # Code here runs on shutdown (if needed)
    logger.info("Application shutdown.")

# Create FastAPI app with lifespan handler
app = FastAPI(lifespan=lifespan)

# --- CORS Middleware --- 
# Adjust origins as needed for your frontend URL
origins = [
    "http://localhost:3000", # Next.js default
    "http://127.0.0.1:3000",
    # Add your deployed frontend URL here
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Pydantic Models --- 

# Match frontend interfaces
class CellposeSettings(BaseModel):
    diameter: int

class CalibrationSettings(BaseModel):
    magnification: float
    pixelSize: float

class FilteringSettings(BaseModel):
    min_area: int
    max_area: int
    min_circularity: float
    min_confidence: float

class DarkAreaEnhancementSettings(BaseModel):
    enabled: bool
    threshold: int
    strength: float

class AnalysisSettings(BaseModel):
    cellpose: CellposeSettings
    calibration: CalibrationSettings
    filtering: FilteringSettings
    darkAreaEnhancement: DarkAreaEnhancementSettings
    # Optional: Add adaptive filtering toggle here if needed
    # use_adaptive_filtering: Optional[bool] = True

class AnalysisRequest(BaseModel):
    imageDataUrl: str
    maskDataUrl: Optional[str] = None
    settings: AnalysisSettings
    imageId: Optional[str] = None
    fileName: Optional[str] = None
    # Use the configured default model ID from config
    model_id: Optional[str] = Field(default=config.DEFAULT_MODEL_ID)

class DensityMetrics(BaseModel):
    count: int
    density_per_mm2: float
    average_area: float
    std_area: float
    image_area_mm2: float

class QualityScores(BaseModel):
    focus: float
    contrast: float

class Visualizations(BaseModel):
    mask_overlay: Optional[str] = None
    boxes_overlay: Optional[str] = None

class AnalysisResult(BaseModel):
    detections: List[Dict[str, Any]]
    density: DensityMetrics
    visualizations: Visualizations
    quality_scores: QualityScores
    error: Optional[str] = None

# --- Models for Saving/Exporting Results --- 
class SavedResult(BaseModel):
    id: str
    timestamp: str
    imageId: str
    imageName: str
    settings: AnalysisSettings
    result: AnalysisResult

class ExportRequest(BaseModel):
    format: str # 'csv' or 'json'

class InpaintingRequest(BaseModel):
    image_data: str  # Base64 encoded image data
    settings: Dict[str, Any] = Field(default_factory=lambda: {
        "darkAreaEnhancement": {
            "enabled": True,
            "threshold": 128,
            "strength": 0.5
        },
        "enableAiInpainting": True,
        "advancedProcessing": {
            "noiseReduction": {
                "enabled": False,
                "strength": 50
            },
            "edgeEnhancement": {
                "enabled": False,
                "strength": 50
            }
        }
    })
    tile_info: Optional[Dict[str, int]] = None

class MaskRequest(BaseModel):
    image_data: str  # Base64 encoded image data
    settings: Dict[str, Any] = Field(default_factory=lambda: {
        "mask": {
            "threshold": 128,
            "method": "threshold",
            "invert": False
        }
    })
    tile_info: Optional[Dict[str, int]] = None

class TrainRequest(BaseModel):
    model_id: str
    epochs: int = 25
    batch_size: int = 8
    learning_rate: float = 1e-4
    
class RestoreImageRequest(BaseModel):
    image_data: str
    method: str
    parameters: Dict[str, Any] = Field(default_factory=dict)

class TileAnalysisRequest(BaseModel):
    image_data: str
    mask_data: Optional[str] = None
    tile_info: Optional[Dict[str, Any]] = None

class BatchAnalysisRequest(BaseModel):
    tiles: List[TileAnalysisRequest]
    settings: AnalysisSettings
    model_id: Optional[str] = Field(default=config.DEFAULT_MODEL_ID)

# --- Helper Functions for File I/O --- 
def load_results() -> List[SavedResult]:
    """Loads saved results from the JSON file specified in config."""
    if not os.path.exists(config.RESULTS_FILE_PATH):
        logger.warning(f"Results file not found: {config.RESULTS_FILE_PATH}")
        return []
    try:
        with open(config.RESULTS_FILE_PATH, 'r') as f:
            data = json.load(f)
            # Use Pydantic to validate and parse each result
            return [SavedResult(**item) for item in data]
    except (json.JSONDecodeError, IOError, TypeError) as e:
        logger.error(f"Error loading results file: {config.RESULTS_FILE_PATH} - {e}")
        return []

def save_results(results: List[SavedResult]):
    """Saves the list of results to the JSON file specified in config."""
    try:
        results_dict = [result.dict() for result in results]
        with open(config.RESULTS_FILE_PATH, 'w') as f:
            json.dump(results_dict, f, indent=4)
    except IOError as e:
        logger.error(f"Error saving results file: {config.RESULTS_FILE_PATH} - {e}")
        raise HTTPException(status_code=500, detail=f"Failed to save results to file: {config.RESULTS_FILE_PATH}")

# --- API Endpoints --- 

@app.get("/")
async def root():
    return {"message": "Barley Stomata Analysis API"}

@app.post("/analyze", response_model=AnalysisResult, response_model_exclude_none=True)
async def analyze_single_image(request: AnalysisRequest):
    logger.info(f"Received single image analysis request for model: {request.model_id}")
    try:
        # Decode base64 image
        try:
            header, encoded = request.imageDataUrl.split(",", 1)
            image_data = base64.b64decode(encoded)
        except (ValueError, TypeError) as e:
            logger.error(f"Image data decoding error: {e}")
            raise HTTPException(status_code=400, detail="Invalid image data format.")
        
        # Convert to OpenCV format
        img_cv2 = cv2.imdecode(np.frombuffer(image_data, np.uint8), cv2.IMREAD_COLOR)
        if img_cv2 is None:
            logger.error("Could not decode image buffer to OpenCV format.")
            raise HTTPException(status_code=400, detail="Could not decode image data.")

        # Decode mask if provided
        mask_cv2 = None
        if request.maskDataUrl:
            from utils.image_utils import base64_to_image
            mask_cv2 = base64_to_image(request.maskDataUrl)

        # Run analysis (pass model_id and mask)
        # analyze_image_data now returns a dict, potentially with an 'error' key
        analysis_output = analyze_image_data(
            img_cv2,
            request.settings.dict(), 
            request.model_id,
            mask=mask_cv2
        )

        # Check if the analysis function itself returned an error
        if analysis_output.get("error"):
            logger.error(f"Analysis pipeline failed: {analysis_output['error']}")
            # Return a 200 OK but include the error message in the response body
            # Allows frontend to display specific analysis failures
            return AnalysisResult(
                detections=[],
                density=DensityMetrics(count=0, density_per_mm2=0, average_area=0, std_area=0, image_area_mm2=0),
                visualizations=Visualizations(),
                quality_scores=QualityScores(focus=0, contrast=0),
                error=f"Analysis Error: {analysis_output['error']}" 
            )
        
        # Map successful output to the Pydantic model
        result = AnalysisResult(
            detections=analysis_output.get('detections', []),
            density=DensityMetrics(**analysis_output.get('density', {})),
            visualizations=Visualizations(**analysis_output.get('visualizations', {})),
            quality_scores=QualityScores(**analysis_output.get('quality_scores', {}))
        )
        logger.info("Single image analysis successful.")
        return result

    except HTTPException as httpe:
        # Re-raise HTTPExceptions directly (like 400 Bad Request)
        raise httpe
    except Exception as e:
        logger.exception("An unexpected error occurred in /analyze endpoint.")
        raise HTTPException(status_code=500, detail=f"Internal server error: {e}")

@app.post("/analyze-batch")
async def analyze_batch_images(request: Request):
    # Print the raw request body for debugging
    raw_body = await request.body()
    print("/analyze-batch RAW BODY:", raw_body.decode(errors='replace'))
    # Parse as BatchAnalysisRequest
    parsed = BatchAnalysisRequest.parse_raw(raw_body)
    logger.info(f"Batch analysis endpoint called for model {parsed.model_id}. Processing {len(parsed.tiles)} tiles.")
    results = []
    from utils.image_utils import base64_to_image
    for i, tile in enumerate(parsed.tiles):
        try:
            img_cv2 = base64_to_image(tile.image_data)
            mask_cv2 = base64_to_image(tile.mask_data) if tile.mask_data else None
            result = analyze_image_data(
                img_cv2,
                parsed.settings.dict(),
                parsed.model_id,
                mask=mask_cv2
            )
            if tile.tile_info:
                result['tile_info'] = tile.tile_info
            results.append(result)
        except Exception as e:
            logger.error(f"Error processing tile {i}: {e}")
            results.append({"error": str(e), "tile_info": tile.tile_info})
    return {"results": results}

# --- NEW: Save and Export Endpoints --- 

@app.post("/save-result")
async def save_analysis_result(result_to_save: SavedResult):
    logger.info(f"Received request to save result for image: {result_to_save.imageName}")
    try:
        results = load_results()
        # Check for duplicates if necessary (e.g., based on id or imageId+timestamp)
        # For simplicity, we just append here
        results.append(result_to_save)
        save_results(results)
        logger.info(f"Result saved successfully. Total results: {len(results)}")
        return {"message": "Result saved successfully"}
    except Exception as e:
        logger.exception("Failed to save result.")
        # The HTTPException is raised within save_results if file writing fails
        # Re-raise a generic one if other errors occur
        raise HTTPException(status_code=500, detail="Failed to save result due to an internal error.")

@app.post("/export-results")
async def export_analysis_results(export_request: ExportRequest):
    logger.info(f"Received request to export results in {export_request.format} format.")
    results = load_results()
    if not results:
        raise HTTPException(status_code=404, detail="No saved results found to export.")

    try:
        stream = io.StringIO() # For CSV
        media_type = "text/plain"
        filename = f"stomata-analysis-{datetime.now().strftime('%Y%m%d')}"

        if export_request.format == 'csv':
            media_type = "text/csv"
            filename += ".csv"
            
            # Define CSV headers (flatten the structure)
            # Adjust these fields based on what you want in the CSV
            fieldnames = [
                'id', 'timestamp', 'imageId', 'imageName',
                'settings_diameter', 'settings_magnification', 'settings_pixelSize',
                'settings_min_area', 'settings_max_area', 'settings_min_circularity', 'settings_min_confidence',
                'settings_dark_enabled', 'settings_dark_threshold', 'settings_dark_strength',
                'result_count', 'result_density_per_mm2', 'result_avg_area', 'result_std_area', 'result_img_area_mm2',
                'result_focus_score', 'result_contrast_score'
                # Add fields for individual detections if needed (can make CSV very wide)
            ]
            writer = csv.DictWriter(stream, fieldnames=fieldnames)
            writer.writeheader()

            for saved_result in results:
                row = {
                    'id': saved_result.id,
                    'timestamp': saved_result.timestamp,
                    'imageId': saved_result.imageId,
                    'imageName': saved_result.imageName,
                    'settings_diameter': saved_result.settings.cellpose.diameter,
                    'settings_magnification': saved_result.settings.calibration.magnification,
                    'settings_pixelSize': saved_result.settings.calibration.pixelSize,
                    'settings_min_area': saved_result.settings.filtering.min_area,
                    'settings_max_area': saved_result.settings.filtering.max_area,
                    'settings_min_circularity': saved_result.settings.filtering.min_circularity,
                    'settings_min_confidence': saved_result.settings.filtering.min_confidence,
                    'settings_dark_enabled': saved_result.settings.darkAreaEnhancement.enabled,
                    'settings_dark_threshold': saved_result.settings.darkAreaEnhancement.threshold,
                    'settings_dark_strength': saved_result.settings.darkAreaEnhancement.strength,
                    'result_count': saved_result.result.density.count,
                    'result_density_per_mm2': saved_result.result.density.density_per_mm2,
                    'result_avg_area': saved_result.result.density.average_area,
                    'result_std_area': saved_result.result.density.std_area,
                    'result_img_area_mm2': saved_result.result.density.image_area_mm2,
                    'result_focus_score': saved_result.result.quality_scores.focus,
                    'result_contrast_score': saved_result.result.quality_scores.contrast
                }
                writer.writerow(row)
            
            # Convert StringIO to BytesIO for StreamingResponse
            stream.seek(0)
            content = io.BytesIO(stream.getvalue().encode('utf-8'))
            
        elif export_request.format == 'json':
            media_type = "application/json"
            filename += ".json"
            results_dict = [result.dict() for result in results]
            content = io.BytesIO(json.dumps(results_dict, indent=4).encode('utf-8'))
            
        else:
            raise HTTPException(status_code=400, detail="Unsupported export format.")

        logger.info(f"Prepared {export_request.format} export file.")
        return StreamingResponse(
            content,
            media_type=media_type,
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )

    except Exception as e:
        logger.exception("Failed to export results.")
        raise HTTPException(status_code=500, detail=f"Failed to export results: {e}")

@app.post("/inpaint")
async def inpaint_image(request: InpaintingRequest):
    logger.info("Received inpainting request")
    try:
        # Decode base64 image
        try:
            image_data = base64.b64decode(request.image_data)
        except (ValueError, TypeError) as e:
            logger.error(f"Image data decoding error: {e}")
            raise HTTPException(status_code=400, detail="Invalid image data format.")
        # Convert to OpenCV format
        img_cv2 = cv2.imdecode(np.frombuffer(image_data, np.uint8), cv2.IMREAD_COLOR)
        if img_cv2 is None:
            logger.error("Could not decode image buffer to OpenCV format.")
            raise HTTPException(status_code=400, detail="Could not decode image data.")
        # Process the image with inpainting
        from analysis.inpainting import InpaintingProcessor
        processor = InpaintingProcessor()
        # Convert to PIL Image for Stable Diffusion
        img_pil = Image.fromarray(cv2.cvtColor(img_cv2, cv2.COLOR_BGR2RGB))
        # Get settings with defaults
        dark_settings = request.settings.get("darkAreaEnhancement", {
            "enabled": True,
            "threshold": 128,
            "strength": 0.5
        })
        # Detect dark regions using frontend threshold
        mask = processor.detect_dark_regions(
            img_cv2, 
            threshold=dark_settings.get("threshold", 128)
        )
        mask_pil = Image.fromarray(mask)
        # --- Updated logic for traditional inpainting toggle ---
        use_traditional = request.settings.get("useTraditionalInpainting", False)
        enable_ai = request.settings.get("enableAiInpainting", True)
        if use_traditional:
            # Use OpenCV inpainting regardless of enableAiInpainting
            inpainted = processor.apply_cv2_inpainting(img_cv2, mask)
            if inpainted is not None:
                inpainted = Image.fromarray(cv2.cvtColor(inpainted, cv2.COLOR_BGR2RGB))
        elif enable_ai:
            # Use Stable Diffusion inpainting
            inpainted = processor.apply_sd_inpainting(
                img_pil,
                mask_pil,
                prompt="stomata",  # Could be made configurable from frontend
                strength=dark_settings.get("strength", 0.5)
            )
        else:
            # Use OpenCV inpainting
            inpainted = processor.apply_cv2_inpainting(img_cv2, mask)
            if inpainted is not None:
                inpainted = Image.fromarray(cv2.cvtColor(inpainted, cv2.COLOR_BGR2RGB))
        if inpainted is None:
            raise HTTPException(status_code=500, detail="Inpainting failed.")
        # Convert back to base64
        buffered = io.BytesIO()
        inpainted.save(buffered, format="PNG")
        img_str = base64.b64encode(buffered.getvalue()).decode()
        return {"inpainted_image": img_str}
    except HTTPException as httpe:
        raise httpe
    except Exception as e:
        logger.exception("An unexpected error occurred in /inpaint endpoint.")
        raise HTTPException(status_code=500, detail=f"Internal server error: {e}")

def run_segmentation(model_info: dict, image: np.ndarray, settings: dict) -> Optional[np.ndarray]:
    try:
        if model_info["type"] == "cellpose":
            from cellpose import models

            # Get user-specified or default ranges
            diameter_range = settings.get("diameter_range") or [settings.get("diameter", 30)]
            flow_range = settings.get("flow_threshold_range") or [settings.get("flow_threshold", 0.4)]
            cellprob_range = settings.get("cellprob_threshold_range") or [settings.get("cellprob_threshold", 0.0)]
            channels = settings.get("channels", [0, 0])

            model = models.Cellpose(gpu=torch.cuda.is_available(), model_type='cyto')

            best_mask = None
            best_count = 0
            best_params = {}

            # Try all combinations
            for diameter, flow, cellprob in itertools.product(diameter_range, flow_range, cellprob_range):
                logger.info(f"Trying Cellpose: diameter={diameter}, flow={flow}, cellprob={cellprob}, channels={channels}")
                masks = model.eval(
                    image,
                    diameter=diameter,
                    channels=channels,
                    flow_threshold=flow,
                    cellprob_threshold=cellprob
                )[0]
                count = len(np.unique(masks)) - 1
                if count > best_count:
                    best_count = count
                    best_mask = masks
                    best_params = {"diameter": diameter, "flow_threshold": flow, "cellprob_threshold": cellprob}

            logger.info(f"Best Cellpose params: {best_params}, objects found: {best_count}")
            if best_mask is not None:
                return best_mask.astype(np.uint8) * 255
            else:
                return None
        elif model_info["type"] == "unet":
            raise NotImplementedError("UNet segmentation not implemented yet")
        elif model_info["type"] == "maskrcnn":
            # Initialize Mask R-CNN model if not already loaded
            if model_info["model"] is None:
                from models.maskrcnn_model import MaskRCNNModel
                model_info["model"] = MaskRCNNModel("maskrcnn")
                model_info["model"].load_model()
            
            # Get Mask R-CNN settings
            maskrcnn_settings = settings.get("maskrcnn", {})
            
            # Update model parameters
            model_info["model"].set_parameters(
                score_threshold=maskrcnn_settings.get("score_threshold", 0.7),
                mask_threshold=maskrcnn_settings.get("mask_threshold", 0.5),
                min_area=maskrcnn_settings.get("min_area", 100),
                max_area=maskrcnn_settings.get("max_area", 10000),
                min_confidence=maskrcnn_settings.get("min_confidence", 0.5)
            )
            
            # Run prediction
            result = model_info["model"].analyze(image)
            
            # Extract masks from result
            masks = result.get("masks", None)
            
            if masks is None:
                logger.warning("Mask R-CNN model did not return any masks")
                masks = np.zeros(image.shape[:2], dtype=np.uint16)
            
            return masks
        else:
            return None
    except Exception as e:
        logger.error(f"Segmentation error: {str(e)}")
        return None

@app.post("/create-mask")
async def create_mask(request: MaskRequest):
    logger.info("Received mask creation request")
    try:
        # Decode base64 image
        try:
            image_data = base64.b64decode(request.image_data)
        except (ValueError, TypeError) as e:
            logger.error(f"Image data decoding error: {e}")
            raise HTTPException(status_code=400, detail="Invalid image data format.")
        
        # Convert to OpenCV format
        img_cv2 = cv2.imdecode(np.frombuffer(image_data, np.uint8), cv2.IMREAD_COLOR)
        if img_cv2 is None:
            logger.error("Could not decode image buffer to OpenCV format.")
            raise HTTPException(status_code=400, detail="Could not decode image data.")

        # Get mask settings
        mask_settings = request.settings.get("mask", {})
        method = mask_settings.get("method", "threshold")
        threshold = mask_settings.get("threshold", 128)
        invert = mask_settings.get("invert", False)

        # Create mask based on method
        if method == "threshold":
            # Simple thresholding
            gray = cv2.cvtColor(img_cv2, cv2.COLOR_BGR2GRAY)
            _, mask = cv2.threshold(gray, threshold, 255, cv2.THRESH_BINARY_INV if invert else cv2.THRESH_BINARY)
        elif method == "adaptive":
            # Adaptive thresholding
            gray = cv2.cvtColor(img_cv2, cv2.COLOR_BGR2GRAY)
            mask = cv2.adaptiveThreshold(
                gray, 
                255, 
                cv2.ADAPTIVE_THRESH_GAUSSIAN_C, 
                cv2.THRESH_BINARY_INV if invert else cv2.THRESH_BINARY,
                11,  # Block size
                2    # C constant
            )
        elif method == "otsu":
            # Otsu's method
            gray = cv2.cvtColor(img_cv2, cv2.COLOR_BGR2GRAY)
            _, mask = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU if invert else cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        elif method == "watershed":
            # Watershed segmentation
            gray = cv2.cvtColor(img_cv2, cv2.COLOR_BGR2GRAY)
            # Apply Gaussian blur
            blurred = cv2.GaussianBlur(gray, (5, 5), 0)
            # Threshold the image
            _, thresh = cv2.threshold(blurred, threshold, 255, cv2.THRESH_BINARY_INV if invert else cv2.THRESH_BINARY)
            # Noise removal
            kernel = np.ones((3,3), np.uint8)
            opening = cv2.morphologyEx(thresh, cv2.MORPH_OPEN, kernel, iterations=2)
            # Sure background area
            sure_bg = cv2.dilate(opening, kernel, iterations=3)
            # Finding sure foreground area
            dist_transform = cv2.distanceTransform(opening, cv2.DIST_L2, 5)
            _, sure_fg = cv2.threshold(dist_transform, 0.7*dist_transform.max(), 255, 0)
            sure_fg = np.uint8(sure_fg)
            # Finding unknown region
            unknown = cv2.subtract(sure_bg, sure_fg)
            # Marker labelling
            _, markers = cv2.connectedComponents(sure_fg)
            markers = markers + 1
            markers[unknown==255] = 0
            # Apply watershed
            markers = cv2.watershed(img_cv2, markers)
            mask = np.zeros_like(gray)
            mask[markers > 1] = 255
        elif method == "grabcut":
            # GrabCut algorithm
            mask = np.zeros(img_cv2.shape[:2], np.uint8)
            bgdModel = np.zeros((1,65), np.float64)
            fgdModel = np.zeros((1,65), np.float64)
            rect = (10, 10, img_cv2.shape[1]-10, img_cv2.shape[0]-10)
            cv2.grabCut(img_cv2, mask, rect, bgdModel, fgdModel, 5, cv2.GC_INIT_WITH_RECT)
            mask2 = np.where((mask==2)|(mask==0), 0, 1).astype('uint8')
            mask = mask2 * 255
            if invert:
                mask = cv2.bitwise_not(mask)
        elif method == "multithreshold":
            # Multi-threshold segmentation
            gray = cv2.cvtColor(img_cv2, cv2.COLOR_BGR2GRAY)
            # Apply multiple thresholds
            _, mask1 = cv2.threshold(gray, threshold-30, 255, cv2.THRESH_BINARY)
            _, mask2 = cv2.threshold(gray, threshold, 255, cv2.THRESH_BINARY)
            _, mask3 = cv2.threshold(gray, threshold+30, 255, cv2.THRESH_BINARY)
            # Combine masks
            mask = cv2.bitwise_or(mask1, mask2)
            mask = cv2.bitwise_or(mask, mask3)
            if invert:
                mask = cv2.bitwise_not(mask)
        elif method in ["cellpose", "unet", "maskrcnn"]:
            # Use the appropriate model for deep learning segmentation
            model_info = {
                "type": method,
                "model": None  # This should be loaded from your model registry
            }
            mask = run_segmentation(model_info, img_cv2, mask_settings)
            if mask is None:
                raise HTTPException(status_code=500, detail=f"Failed to run {method} segmentation")
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported mask method: {method}")

        # Clean up mask with morphological operations
        kernel = np.ones((5,5), np.uint8)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)

        # --- Filter out small objects ---
        def filter_small_objects(mask, min_size=8):
            binary_mask = (mask > 0).astype(np.uint8)
            num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(binary_mask, connectivity=8)
            filtered_mask = np.zeros_like(mask)
            for i in range(1, num_labels):  # skip background
                if stats[i, cv2.CC_STAT_AREA] >= min_size:
                    filtered_mask[labels == i] = 255
            return filtered_mask, num_labels - 1, [stats[i, cv2.CC_STAT_AREA] for i in range(1, num_labels)]

        mask, num_objects, object_areas = filter_small_objects(mask, min_size=20)
        logger.info(f"After filtering, objects found: {num_objects}, areas: {object_areas}")

        # Convert mask to base64
        _, buffer = cv2.imencode('.png', mask)
        mask_base64 = base64.b64encode(buffer).decode('utf-8')

        # --- Colored Overlay Generation ---
        def create_colored_mask_overlay(image, mask, alpha=0.4):
            # If mask is binary, label connected components
            if mask.ndim == 2 and mask.max() == 255 and mask.min() == 0:
                from scipy.ndimage import label
                labeled_mask, _ = label(mask > 0)
            else:
                labeled_mask = mask
            overlay = image.copy()
            unique_labels = np.unique(labeled_mask)
            np.random.seed(42)
            colors = {label: np.random.randint(0, 255, 3).tolist() for label in unique_labels if label != 0}
            for label, color in colors.items():
                overlay[labeled_mask == label] = color
            blended = cv2.addWeighted(overlay, alpha, image, 1 - alpha, 0)
            _, overlay_buffer = cv2.imencode('.png', blended)
            return base64.b64encode(overlay_buffer).decode('utf-8')

        mask_overlay_base64 = create_colored_mask_overlay(img_cv2, mask)

        return {
            "mask_image": mask_base64,
            "mask_overlay": mask_overlay_base64,
            "num_objects": int(num_objects),
            "object_areas": [int(a) for a in object_areas],
            "settings_applied": {
                "method": method,
                "threshold": threshold,
                "invert": invert
            }
        }

    except HTTPException as httpe:
        raise httpe
    except Exception as e:
        logger.exception("An unexpected error occurred in /create-mask endpoint.")
        raise HTTPException(status_code=500, detail=f"Internal server error: {e}")

@app.post("/train")
async def train_model_api(request: TrainRequest):
    logger.info(f"Training request received for model: {request.model_id}")
    
@app.post("/restore")
async def restore_image(request: RestoreImageRequest):
    """
    Restore an image using the specified method.
    
    Methods available:
    - inverse: Inverse filtering
    - wiener: Wiener filtering
    - denoise_ae: Denoising Autoencoder (simulated with OpenCV)
    - super_res: Super-Resolution Network (simulated with OpenCV)
    - unet: U-Net Restoration (simulated)
    - deep_prior: Deep Image Prior (simulated)
    - tv_reg: Total Variation Regularization (simulated)
    - blind_deconv: Blind Deconvolution (simulated)
    """
    try:
        # Import here to avoid circular imports
        from services.restoration_service import RestorationService
        
        logger.info(f"Processing image restoration with method: {request.method}")
        
        # Create restoration service
        restoration_service = RestorationService()
        
        # Call the restoration service
        restored_image_data = restoration_service.restore_image(
            request.image_data,
            request.method,
            request.parameters
        )
        
        return {
            "restored_image": restored_image_data,
            "method": request.method,
            "success": True
        }
        
    except ValueError as e:
        logger.error(f"Value error in restoration: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Error in restoration: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Image restoration failed: {str(e)}")
    
    try:
        # Ensure models directory exists
        os.makedirs("models", exist_ok=True)
        
        if request.model_id == "maskrcnn_v1":
            script = "training/train_maskrcnn.py"
            model_save_path = "models/maskrcnn_v1.pth"
            metrics_path = "training/last_metrics.json"
            args = [
                "python", script,
                "--epochs", str(request.epochs),
                "--batch_size", str(request.batch_size),
                "--lr", str(request.learning_rate),
                "--model_save_path", model_save_path,
                "--metrics_path", metrics_path,
                "--data_dir", "data"
            ]
        elif request.model_id == "unet_resnet50_v1":
            script = "training/train_unet.py"
            model_save_path = "models/unet_resnet50_v1.pth"
            metrics_path = "training/last_unet_metrics.json"
            args = [
                "python", script,
                "--epochs", str(request.epochs),
                "--batch_size", str(request.batch_size),
                "--lr", str(request.learning_rate),
                "--model_save_path", model_save_path,
                "--metrics_path", metrics_path,
                "--data_dir", "data"
            ]
        elif request.model_id.startswith("cellpose_"):
            script = "training/train_cellpose.py"
            model_type = request.model_id.replace("cellpose_", "")
            model_save_path = f"models/cellpose_{model_type}.pth"
            metrics_path = f"training/last_cellpose_{model_type}_metrics.json"
            pretrained = str(request.epochs) == "0"
            args = [
                "python", script,
                "--model_type", model_type,
                "--model_save_path", model_save_path,
                "--metrics_path", metrics_path,
                "--data_dir", "data"
            ]
            if pretrained:
                args.append("--pretrained")
            else:
                args += [
                    "--epochs", str(request.epochs),
                    "--learning_rate", str(request.learning_rate),
                    "--batch_size", str(request.batch_size)
                ]
        else:
            raise HTTPException(status_code=400, detail=f"Unsupported model_id: {request.model_id}")

        logger.info(f"Running training with args: {args}")
        
        # Run the training script
        result = subprocess.run(
            args, 
            capture_output=True, 
            text=True,
            cwd=os.path.dirname(os.path.abspath(__file__))  # Run from backend directory
        )
        
        if result.returncode != 0:
            error_msg = f"Training failed with error: {result.stderr}"
            logger.error(error_msg)
            return {"success": False, "error": error_msg}
        
        # Load metrics if available
        metrics = None
        if os.path.exists(metrics_path):
            try:
                with open(metrics_path, "r") as f:
                    metrics = json.load(f)
                    if metrics.get("error"):
                        return {"success": False, "error": metrics["error"]}
            except Exception as e:
                logger.error(f"Error loading metrics: {str(e)}")
        
        return {
            "success": True, 
            "message": "Training complete!", 
            "metrics": metrics, 
            "stdout": result.stdout
        }
        
    except HTTPException as httpe:
        raise httpe
    except Exception as e:
        error_msg = f"Exception during training: {str(e)}"
        logger.exception(error_msg)
        return {"success": False, "error": error_msg}

# Placeholder for progress endpoint if using SSE
# @app.get("/analysis-progress/{image_id}")
# async def get_analysis_progress(image_id: str):
#     # Implementation needed using background tasks or other mechanism
#     pass 

# --- Main Execution --- (Optional: for running directly)
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000) 