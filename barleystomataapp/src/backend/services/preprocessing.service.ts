import { PreprocessingSettings } from '../types/preprocessing';
import { LoggingService } from './logging.service';
import {
    adjustBrightness,
    adjustContrast,
    applyBlur,
    resizeImage,
    enhanceSharpness,
    applyAdaptiveThreshold,
    enhanceDarkAreas
} from '../utils/image-processing';

const logger = LoggingService.getInstance();

export class PreprocessingService {
    async preprocessImage(
        imageData: string,
        settings: PreprocessingSettings
    ): Promise<string> {
        try {
            // Convert base64 to image
            const image = await this.base64_to_image(imageData);
            if (!image) {
                throw new Error('Failed to decode image');
            }

            let processedImage = image;

            // Apply basic adjustments
            if (settings.basicAdjustments) {
                const { brightness, contrast, blur, resize, sharpness } = settings.basicAdjustments;
                
                if (brightness !== 0) {
                    processedImage = adjustBrightness(processedImage, brightness);
                }
                
                if (contrast !== 0) {
                    processedImage = adjustContrast(processedImage, contrast);
                }
                
                if (blur > 0) {
                    processedImage = applyBlur(processedImage, blur);
                }
                
                if (resize !== 100) {
                    processedImage = resizeImage(processedImage, resize / 100);
                }
                
                if (sharpness !== 0) {
                    processedImage = enhanceSharpness(processedImage, sharpness);
                }
            }

            // Apply adaptive thresholding if enabled
            if (settings.adaptiveThresholding?.enabled) {
                processedImage = applyAdaptiveThreshold(
                    processedImage,
                    settings.adaptiveThresholding.method,
                    settings.adaptiveThresholding.blockSize,
                    settings.adaptiveThresholding.c
                );
            }

            // Apply dark area enhancement if enabled
            if (settings.darkAreaEnhancement?.enabled) {
                processedImage = enhanceDarkAreas(
                    processedImage,
                    settings.darkAreaEnhancement.threshold,
                    settings.darkAreaEnhancement.strength
                );
            }

            // Apply advanced processing if enabled
            if (settings.advancedProcessing) {
                if (settings.advancedProcessing.noiseReduction.enabled) {
                    // Apply blur for noise reduction
                    processedImage = applyBlur(processedImage, settings.advancedProcessing.noiseReduction.strength / 10);
                }
                
                if (settings.advancedProcessing.edgeEnhancement.enabled) {
                    // Apply sharpening for edge enhancement
                    processedImage = enhanceSharpness(processedImage, settings.advancedProcessing.edgeEnhancement.strength);
                }
            }

            // Convert back to base64
            return this.image_to_base64(processedImage);
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            logger.error('Preprocessing failed', { error });
            throw new Error(`Preprocessing failed: ${errorMessage}`);
        }
    }

    async splitImage(
        imageData: string,
        settings: PreprocessingSettings
    ): Promise<Array<{ id: string; imageData: string; coords: { x: number; y: number } }>> {
        try {
            // Convert base64 to image
            const image = await this.base64_to_image(imageData);
            if (!image) {
                throw new Error('Failed to decode image');
            }

            if (!settings.split.enabled) {
                return [{ id: '1', imageData, coords: { x: 0, y: 0 } }];
            }

            const { rows, columns } = settings.split;
            const tiles: Array<{ id: string; imageData: string; coords: { x: number; y: number } }> = [];
            
            const tileWidth = Math.floor(image.width / columns);
            const tileHeight = Math.floor(image.height / rows);
            
            // Create a canvas for tile extraction
            const canvas = document.createElement('canvas');
            canvas.width = tileWidth;
            canvas.height = tileHeight;
            
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('Failed to get canvas context');
            }
            
            // Create a temporary canvas for the source image
            const sourceCanvas = document.createElement('canvas');
            sourceCanvas.width = image.width;
            sourceCanvas.height = image.height;
            
            const sourceCtx = sourceCanvas.getContext('2d');
            if (!sourceCtx) {
                throw new Error('Failed to get source canvas context');
            }
            
            // Draw the source image on the temporary canvas
            sourceCtx.putImageData(image, 0, 0);
            
            // Extract tiles
            for (let row = 0; row < rows; row++) {
                for (let col = 0; col < columns; col++) {
                    // Clear canvas
                    ctx.clearRect(0, 0, tileWidth, tileHeight);
                    
                    // Draw tile
                    ctx.drawImage(
                        sourceCanvas,
                        col * tileWidth,
                        row * tileHeight,
                        tileWidth,
                        tileHeight,
                        0,
                        0,
                        tileWidth,
                        tileHeight
                    );
                    
                    // Get tile data
                    const tileData = ctx.getImageData(0, 0, tileWidth, tileHeight);
                    
                    // Convert to base64
                    const tileBase64 = this.image_to_base64(tileData);
                    
                    // Add tile to result
                    tiles.push({
                        id: `${row}-${col}`,
                        imageData: tileBase64,
                        coords: {
                            x: col * tileWidth,
                            y: row * tileHeight
                        }
                    });
                }
            }
            
            return tiles;
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            logger.error('Image splitting failed', { error });
            throw new Error(`Image splitting failed: ${errorMessage}`);
        }
    }

    private async base64_to_image(base64String: string): Promise<ImageData | null> {
        try {
            // Remove data URL prefix if present
            const base64Data = base64String.split(',')[1] || base64String;
            
            // Create a new Image object
            const img = new Image();
            
            // Create a promise to handle the image loading
            return new Promise((resolve, reject) => {
                img.onload = () => {
                    // Create a canvas to get the image data
                    const canvas = document.createElement('canvas');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                        reject(new Error('Failed to get canvas context'));
                        return;
                    }
                    
                    // Draw the image on the canvas
                    ctx.drawImage(img, 0, 0);
                    
                    // Get the image data
                    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    resolve(imageData);
                };
                
                img.onerror = () => {
                    reject(new Error('Failed to load image'));
                };
                
                // Set the image source
                img.src = `data:image/png;base64,${base64Data}`;
            });
        } catch (error: unknown) {
            logger.error('Failed to convert base64 to image', { error });
            return null;
        }
    }

    private image_to_base64(imageData: ImageData): string {
        try {
            // Create a canvas
            const canvas = document.createElement('canvas');
            canvas.width = imageData.width;
            canvas.height = imageData.height;
            
            // Get the context and put the image data
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('Failed to get canvas context');
            }
            
            ctx.putImageData(imageData, 0, 0);
            
            // Convert to base64
            return canvas.toDataURL('image/png');
        } catch (error: unknown) {
            logger.error('Failed to convert image to base64', { error });
            throw new Error('Failed to convert image to base64');
        }
    }
} 