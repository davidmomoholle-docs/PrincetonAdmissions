export interface CellposeSettings {
    diameter: number;
}

export interface CalibrationSettings {
    magnification: number;
    pixelSize: number; // in micrometers per pixel
}

export interface FilteringSettings {
    min_area: number;
    max_area: number;
    min_circularity: number; // 0-1 range
    min_confidence: number; // 0-1 range
}

export interface DarkAreaEnhancementSettings {
    enabled: boolean;
    threshold: number; // 0-100 range
    strength: number; // 0-1 range
}

export interface AnalysisSettings {
    cellpose: CellposeSettings;
    calibration: CalibrationSettings;
    filtering: FilteringSettings;
    darkAreaEnhancement: DarkAreaEnhancementSettings;
}

export interface DensityMetrics {
    count: number;
    density_per_mm2: number;
    average_area: number;
    std_area: number;
    image_area_mm2: number;
}

export interface Detection {
    id: string;
    bbox: [number, number, number, number]; // [x, y, width, height]
    area: number;
    circularity: number;
    confidence: number;
    centroid: [number, number];
    mask?: number[][]; // Binary mask for the detection
}

export interface AnalysisResult {
    detections: Detection[];
    metrics: DensityMetrics;
    visualizations: {
        mask_overlay: string; // base64 image string
        boxes_overlay: string; // base64 image string
    };
    quality_scores: {
        focus: number;
        contrast: number;
    };
    error?: string;
}

export interface AnalysisProgress {
    currentImage: number;
    totalImages: number;
    status: 'idle' | 'processing' | 'success' | 'error';
    message: string;
}

export interface TileProgress {
    tileIndex: number;
    totalTiles: number;
    status: 'pending' | 'processing' | 'success' | 'error';
    message?: string;
}

export interface ImageProgress {
    imageId: string;
    fileName: string;
    status: 'pending' | 'processing' | 'success' | 'error';
    tiles: TileProgress[];
    startTime?: number;
    endTime?: number;
    error?: string;
}

export interface BatchProgress {
    images: ImageProgress[];
    currentImageIndex: number;
    status: 'idle' | 'processing' | 'success' | 'error';
    message: string;
}

export interface SavedResult {
    id: string;
    timestamp: string;
    imageId: string;
    imageName: string;
    settings: AnalysisSettings;
    result: AnalysisResult;
} 