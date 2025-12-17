import { Detection } from '../types/analysis';
import { LoggingService } from './logging.service';

const logger = LoggingService.getInstance();

export class VisualizationService {
    async createMaskOverlay(
        imageData: string,
        detections: Detection[]
    ): Promise<string> {
        try {
            // Convert base64 to image
            const image = await this.base64_to_image(imageData);
            if (!image) {
                throw new Error('Failed to decode image');
            }

            // Create a canvas for the overlay
            const canvas = document.createElement('canvas');
            canvas.width = image.width;
            canvas.height = image.height;

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('Failed to get canvas context');
            }

            // Draw the original image
            ctx.drawImage(image, 0, 0);

            // Draw detection masks
            for (const detection of detections) {
                if (detection.mask) {
                    // Create a temporary canvas for the mask
                    const maskCanvas = document.createElement('canvas');
                    maskCanvas.width = image.width;
                    maskCanvas.height = image.height;

                    const maskCtx = maskCanvas.getContext('2d');
                    if (!maskCtx) {
                        throw new Error('Failed to get mask canvas context');
                    }

                    // Draw the mask
                    const maskData = new ImageData(
                        new Uint8ClampedArray(detection.mask.flat()),
                        image.width,
                        image.height
                    );
                    maskCtx.putImageData(maskData, 0, 0);

                    // Set the composite operation
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.globalAlpha = 0.5;

                    // Draw the mask with a color based on confidence
                    const hue = (1 - detection.confidence) * 120; // Red to Green
                    ctx.fillStyle = `hsla(${hue}, 100%, 50%, 0.5)`;
                    ctx.fillRect(0, 0, canvas.width, canvas.height);

                    // Reset composite operation
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.globalAlpha = 1.0;
                }
            }

            // Convert back to base64
            return canvas.toDataURL('image/png');
        } catch (error: unknown) {
            logger.error('Failed to create mask overlay', { error });
            throw new Error('Failed to create mask overlay');
        }
    }

    async createBoxesOverlay(
        imageData: string,
        detections: Detection[]
    ): Promise<string> {
        try {
            // Convert base64 to image
            const image = await this.base64_to_image(imageData);
            if (!image) {
                throw new Error('Failed to decode image');
            }

            // Create a canvas for the overlay
            const canvas = document.createElement('canvas');
            canvas.width = image.width;
            canvas.height = image.height;

            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('Failed to get canvas context');
            }

            // Draw the original image
            ctx.drawImage(image, 0, 0);

            // Draw detection boxes
            for (const detection of detections) {
                const [x, y, width, height] = detection.bbox;

                // Set the box color based on confidence
                const hue = (1 - detection.confidence) * 120; // Red to Green
                ctx.strokeStyle = `hsl(${hue}, 100%, 50%)`;
                ctx.lineWidth = 2;

                // Draw the box
                ctx.strokeRect(x, y, width, height);

                // Draw the label
                ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
                ctx.font = '12px Arial';
                ctx.fillText(
                    `conf: ${detection.confidence.toFixed(2)}`,
                    x,
                    y - 5
                );
            }

            // Convert back to base64
            return canvas.toDataURL('image/png');
        } catch (error: unknown) {
            logger.error('Failed to create boxes overlay', { error });
            throw new Error('Failed to create boxes overlay');
        }
    }

    private async base64_to_image(base64String: string): Promise<HTMLImageElement | null> {
        try {
            // Remove data URL prefix if present
            const base64Data = base64String.split(',')[1] || base64String;
            
            // Create a new Image object
            const img = new Image();
            
            // Create a promise to handle the image loading
            return new Promise((resolve, reject) => {
                img.onload = () => resolve(img);
                img.onerror = () => reject(new Error('Failed to load image'));
                img.src = `data:image/png;base64,${base64Data}`;
            });
        } catch (error: unknown) {
            logger.error('Failed to convert base64 to image', { error });
            return null;
        }
    }
} 