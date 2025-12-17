import { PreprocessingSettings } from './preprocessing';

export interface DirectAnalysisResult {
  stomataCount?: number;
  averageSize?: number;
  stdDevSize?: number;
  density?: number;
  qualityMetrics?: { 
    focus_score: number; 
    contrast_score: number 
  };
  confidence?: number;
  processedImageBase64?: string | null;
  calibrationUsed?: { 
    magnification: number; 
    pixelSize: number 
  };
  settingsApplied?: PreprocessingSettings;
  error?: string;
  details?: string;
  regions?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    area: number;
  }>;
  // Image fields
  original?: string;
  enhanced?: string;
  binary_mask?: string;
  colored_mask?: string;
  overlay?: string;
  preprocessing_steps?: Array<{
    name: string;
    description: string;
    image: string;
  }>;
  tiles?: Array<DirectAnalysisResult>;
  summary?: {
    total_tiles: number;
    successful_tiles: number;
    failed_tiles: number;
    total_stomata: number;
  };
  detections?: any[];
  visualizations?: {
    mask_overlay?: string;
    boxes_overlay?: string;
  };
  model_info?: {
    id: string;
    name?: string;
  };
}

export interface BackendResult {
  original: string;
  enhanced: string;
  binary_mask: string;
  colored_mask: string;
  overlay: string;
  metrics: {
    num_stomata: number;
    flow_threshold: number;
    cellprob_threshold: number;
    diameter: number;
    avg_flow_magnitude: number;
    max_flow_magnitude: number;
  };
  model_id: string;
  magnification: number;
  image_dimensions: {
    width: number;
    height: number;
  };
  analyses: Array<{
    modelType: string;
    modelUsed: string;
    count: number;
    confidence: number;
    density: number;
    segmentation?: { regions: Array<any> };
  }>;
  image: {
    filename: string;
    width: number;
    height: number;
  };
  originalImage: string;
  processedImage: string;
  calibrationUsed?: {
    pixelSize?: number;
  };
  settingsApplied?: Record<string, any>;
  preprocessing_steps?: Array<{
    name: string;
    description: string;
    image: string;
  }>;
  batchResults?: {
    summary: {
      total_tiles: number;
      successful_tiles: number;
      failed_tiles: number;
      total_stomata: number;
    };
  };
} 