from pydantic import BaseModel, Field
from typing import Dict, Any, Optional, List

class RestoreImageRequest(BaseModel):
    """
    Request model for image restoration
    """
    image_data: str = Field(..., description="Base64 encoded image data")
    method: str = Field(..., description="Restoration method to apply", 
                      examples=["inverse", "wiener", "denoise_ae", "super_res", "unet", "deep_prior", "tv_reg", "blind_deconv"])
    parameters: Dict[str, Any] = Field(default={}, description="Parameters for the restoration method")
    
    class Config:
        schema_extra = {
            "example": {
                "image_data": "base64_encoded_image_data_here",
                "method": "wiener",
                "parameters": {
                    "wiener": {
                        "noise_power": 0.1,
                        "kernel_size": 5
                    }
                }
            }
        }

class RestoreImageResponse(BaseModel):
    """
    Response model for image restoration
    """
    restored_image: str = Field(..., description="Base64 encoded restored image")
    method: str = Field(..., description="Restoration method applied")
    success: bool = Field(..., description="Whether the restoration was successful")
    
    class Config:
        schema_extra = {
            "example": {
                "restored_image": "base64_encoded_restored_image_data_here",
                "method": "wiener",
                "success": True
            }
        } 