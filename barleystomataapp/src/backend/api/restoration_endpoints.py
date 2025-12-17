from fastapi import APIRouter, HTTPException, Depends
from typing import Dict, Any, Optional
import logging

from ..services.restoration_service import RestorationService
from ..schemas.image_schemas import RestoreImageRequest, RestoreImageResponse

# Set up logging
logger = logging.getLogger(__name__)

# Create router
router = APIRouter(
    prefix="/restore",
    tags=["restoration"],
    responses={404: {"description": "Not found"}},
)

# Dependency to get the restoration service
def get_restoration_service():
    return RestorationService()

@router.post("/", response_model=RestoreImageResponse)
async def restore_image(
    request: RestoreImageRequest,
    restoration_service: RestorationService = Depends(get_restoration_service)
):
    """
    Restore an image using the specified method.
    
    Parameters:
    - request: The request containing the image data, method, and parameters
    
    Returns:
    - A JSON object with the restored image data
    """
    try:
        logger.info(f"Processing image restoration with method: {request.method}")
        
        # Call the restoration service
        restored_image_data = restoration_service.restore_image(
            request.image_data,
            request.method,
            request.parameters
        )
        
        return RestoreImageResponse(
            restored_image=restored_image_data,
            method=request.method,
            success=True
        )
        
    except ValueError as e:
        logger.error(f"Value error in restoration: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Error in restoration: {str(e)}")
        raise HTTPException(status_code=500, detail="Image restoration failed") 