import { LoggingService } from '../services/logging.service';

const logger = LoggingService.getInstance();

export function adjustBrightness(imageData: ImageData, value: number): ImageData {
    try {
        const data = new Uint8ClampedArray(imageData.data);
        const factor = 1 + (value / 100);
        
        for (let i = 0; i < data.length; i += 4) {
            data[i] = Math.min(255, Math.max(0, data[i] * factor));     // R
            data[i + 1] = Math.min(255, Math.max(0, data[i + 1] * factor)); // G
            data[i + 2] = Math.min(255, Math.max(0, data[i + 2] * factor)); // B
        }
        
        return new ImageData(data, imageData.width, imageData.height);
    } catch (error: unknown) {
        logger.error('Failed to adjust brightness', { error });
        throw new Error('Failed to adjust brightness');
    }
}

export function adjustContrast(imageData: ImageData, value: number): ImageData {
    try {
        const data = new Uint8ClampedArray(imageData.data);
        const factor = (259 * (value + 255)) / (255 * (259 - value));
        
        for (let i = 0; i < data.length; i += 4) {
            data[i] = Math.min(255, Math.max(0, factor * (data[i] - 128) + 128));     // R
            data[i + 1] = Math.min(255, Math.max(0, factor * (data[i + 1] - 128) + 128)); // G
            data[i + 2] = Math.min(255, Math.max(0, factor * (data[i + 2] - 128) + 128)); // B
        }
        
        return new ImageData(data, imageData.width, imageData.height);
    } catch (error: unknown) {
        logger.error('Failed to adjust contrast', { error });
        throw new Error('Failed to adjust contrast');
    }
}

export function applyBlur(imageData: ImageData, radius: number): ImageData {
    try {
        const data = new Uint8ClampedArray(imageData.data);
        const width = imageData.width;
        const height = imageData.height;
        
        // Create a temporary array for the blurred data
        const temp = new Uint8ClampedArray(data);
        
        // Apply horizontal blur
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let r = 0, g = 0, b = 0, count = 0;
                
                for (let i = -radius; i <= radius; i++) {
                    const nx = x + i;
                    if (nx >= 0 && nx < width) {
                        const idx = (y * width + nx) * 4;
                        r += temp[idx];
                        g += temp[idx + 1];
                        b += temp[idx + 2];
                        count++;
                    }
                }
                
                const idx = (y * width + x) * 4;
                data[idx] = r / count;
                data[idx + 1] = g / count;
                data[idx + 2] = b / count;
            }
        }
        
        // Apply vertical blur
        for (let x = 0; x < width; x++) {
            for (let y = 0; y < height; y++) {
                let r = 0, g = 0, b = 0, count = 0;
                
                for (let i = -radius; i <= radius; i++) {
                    const ny = y + i;
                    if (ny >= 0 && ny < height) {
                        const idx = (ny * width + x) * 4;
                        r += data[idx];
                        g += data[idx + 1];
                        b += data[idx + 2];
                        count++;
                    }
                }
                
                const idx = (y * width + x) * 4;
                data[idx] = r / count;
                data[idx + 1] = g / count;
                data[idx + 2] = b / count;
            }
        }
        
        return new ImageData(data, width, height);
    } catch (error: unknown) {
        logger.error('Failed to apply blur', { error });
        throw new Error('Failed to apply blur');
    }
}

export function resizeImage(imageData: ImageData, scale: number): ImageData {
    try {
        const width = Math.round(imageData.width * scale);
        const height = Math.round(imageData.height * scale);
        
        // Create a canvas for resizing
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('Failed to get canvas context');
        }
        
        // Draw the original image
        ctx.putImageData(imageData, 0, 0);
        
        // Get the resized image data
        return ctx.getImageData(0, 0, width, height);
    } catch (error: unknown) {
        logger.error('Failed to resize image', { error });
        throw new Error('Failed to resize image');
    }
}

export function enhanceSharpness(imageData: ImageData, amount: number): ImageData {
    try {
        const data = new Uint8ClampedArray(imageData.data);
        const width = imageData.width;
        const height = imageData.height;
        
        // Create a temporary array for the enhanced data
        const temp = new Uint8ClampedArray(data);
        
        // Apply sharpening kernel
        const kernel = [
            0, -1, 0,
            -1, 5, -1,
            0, -1, 0
        ];
        
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                let r = 0, g = 0, b = 0;
                
                for (let ky = -1; ky <= 1; ky++) {
                    for (let kx = -1; kx <= 1; kx++) {
                        const idx = ((y + ky) * width + (x + kx)) * 4;
                        const k = kernel[(ky + 1) * 3 + (kx + 1)];
                        
                        r += temp[idx] * k;
                        g += temp[idx + 1] * k;
                        b += temp[idx + 2] * k;
                    }
                }
                
                const idx = (y * width + x) * 4;
                data[idx] = Math.min(255, Math.max(0, r));
                data[idx + 1] = Math.min(255, Math.max(0, g));
                data[idx + 2] = Math.min(255, Math.max(0, b));
            }
        }
        
        return new ImageData(data, width, height);
    } catch (error: unknown) {
        logger.error('Failed to enhance sharpness', { error });
        throw new Error('Failed to enhance sharpness');
    }
}

export function applyAdaptiveThreshold(
    imageData: ImageData,
    method: 'mean' | 'gaussian',
    blockSize: number,
    c: number
): ImageData {
    try {
        const data = new Uint8ClampedArray(imageData.data);
        const width = imageData.width;
        const height = imageData.height;
        
        // Convert to grayscale if needed
        const grayscale = new Uint8ClampedArray(width * height);
        for (let i = 0; i < data.length; i += 4) {
            grayscale[i / 4] = Math.round(
                (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114)
            );
        }
        
        // Apply thresholding
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let sum = 0;
                let count = 0;
                
                // Calculate local mean or Gaussian weighted sum
                for (let ky = -blockSize; ky <= blockSize; ky++) {
                    for (let kx = -blockSize; kx <= blockSize; kx++) {
                        const nx = x + kx;
                        const ny = y + ky;
                        
                        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                            if (method === 'mean') {
                                sum += grayscale[ny * width + nx];
                                count++;
                            } else {
                                // Gaussian weight
                                const weight = Math.exp(-(kx * kx + ky * ky) / (2 * blockSize * blockSize));
                                sum += grayscale[ny * width + nx] * weight;
                                count += weight;
                            }
                        }
                    }
                }
                
                const threshold = (sum / count) - c;
                const idx = (y * width + x) * 4;
                const value = grayscale[y * width + x] > threshold ? 255 : 0;
                
                data[idx] = value;
                data[idx + 1] = value;
                data[idx + 2] = value;
            }
        }
        
        return new ImageData(data, width, height);
    } catch (error: unknown) {
        logger.error('Failed to apply adaptive threshold', { error });
        throw new Error('Failed to apply adaptive threshold');
    }
}

export function enhanceDarkAreas(
    imageData: ImageData,
    threshold: number,
    strength: number
): ImageData {
    try {
        const data = new Uint8ClampedArray(imageData.data);
        
        for (let i = 0; i < data.length; i += 4) {
            const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
            
            if (brightness < threshold) {
                const factor = 1 + (strength * (1 - brightness / threshold));
                data[i] = Math.min(255, Math.max(0, data[i] * factor));
                data[i + 1] = Math.min(255, Math.max(0, data[i + 1] * factor));
                data[i + 2] = Math.min(255, Math.max(0, data[i + 2] * factor));
            }
        }
        
        return new ImageData(data, imageData.width, imageData.height);
    } catch (error: unknown) {
        logger.error('Failed to enhance dark areas', { error });
        throw new Error('Failed to enhance dark areas');
    }
} 