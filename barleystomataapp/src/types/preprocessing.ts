export interface AdaptiveThresholdSettings {
  enabled: boolean;
  blockSize: number;
  constant: number;
  c: number;
}

export interface DarkAreaEnhancementSettings {
  enabled: boolean;
  threshold: number;
  strength: number;
}

export interface SplitSettings {
  enabled: boolean;
  columns: number;
  rows: number;
  overlap: number;
  mode?: 'grid';
  selectedRegions?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
}

export interface StomataSizeSettings {
  diameter: number;
  minArea: number;
  maxArea: number;
}

export interface BasicAdjustmentsType {
  brightness: number;
  contrast: number;
  blur: number;
  resize: number;
  sharpness: number;
  enableGrayscale?: boolean;
}

export interface AdvancedProcessingSettings {
  noiseReduction: {
    enabled: boolean;
    strength: number;
  };
  edgeEnhancement: {
    enabled: boolean;
    strength: number;
  };
}

export interface PreprocessingSettings {
  adaptiveThreshold: AdaptiveThresholdSettings;
  darkAreaEnhancement: DarkAreaEnhancementSettings;
  split: SplitSettings;
  stomataSize: StomataSizeSettings;
  basicAdjustments: BasicAdjustmentsType;
  advancedProcessing: AdvancedProcessingSettings;
  denoising: {
    h: number;
    template_size: number;
    search_size: number;
  };
  contrast: {
    clip_limit: number;
    grid_size: number;
  };
  local_contrast: {
    kernel_size: number;
    alpha: number;
    beta: number;
  };
  quality: {
    min_focus_score: number;
    min_contrast_score: number;
  };
  enableAiInpainting: boolean;
  useTraditionalInpainting?: boolean;
  inpainting: {
    strength: number;
    prompt: string;
    negative_prompt: string;
    model: string;
    steps: number;
    guidance_scale: number;
    seed: number;
    batch_size: number;
    batch_count: number;
    batch_overlap: number;
    batch_stride: number;
    batch_padding: number;
    batch_threshold: number;
    batch_min_size: number;
    batch_max_size: number;
    batch_min_aspect_ratio: number;
    batch_max_aspect_ratio: number;
    batch_min_stomata_count: number;
    batch_max_stomata_count: number;
    batch_min_stomata_size: number;
    batch_max_stomata_size: number;
    batch_min_stomata_density: number;
    batch_max_stomata_density: number;
    batch_min_stomata_circularity: number;
    batch_max_stomata_circularity: number;
  };
  splitTiles?: Array<{
    id: string;
    tileDataUrl: string;
    coords: { x: number; y: number };
    selected: boolean;
  }>;
  calibration?: {
    magnification: number;
    pixel_size: number;
    unit: string;
  };
  filtering?: {
    use_adaptive: boolean;
    k_area_std_dev: number;
    k_circularity_std_dev: number;
    k_confidence_std_dev: number;
    min_area: number;
    max_area: number;
    min_circularity: number;
    min_confidence: number;
  };
}

export const defaultPreprocessingSettings: PreprocessingSettings = {
  adaptiveThreshold: {
    enabled: false,
    blockSize: 11,
    constant: 2,
    c: 0
  },
  darkAreaEnhancement: {
    enabled: false,
    threshold: 40,
    strength: 0.8
  },
  split: {
    enabled: false,
    columns: 2,
    rows: 2,
    overlap: 0
  },
  stomataSize: {
    diameter: 30,
    minArea: 100,
    maxArea: 1000
  },
  basicAdjustments: {
    brightness: 0,
    contrast: 0,
    blur: 0,
    resize: 100,
    sharpness: 0,
    enableGrayscale: false
  },
  advancedProcessing: {
    noiseReduction: {
      enabled: false,
      strength: 50
    },
    edgeEnhancement: {
      enabled: false,
      strength: 50
    }
  },
  denoising: {
    h: 10,
    template_size: 7,
    search_size: 21
  },
  contrast: {
    clip_limit: 2.0,
    grid_size: 8
  },
  local_contrast: {
    kernel_size: 25,
    alpha: 1.5,
    beta: -0.5
  },
  quality: {
    min_focus_score: 0.6,
    min_contrast_score: 0.5
  },
  enableAiInpainting: false,
  useTraditionalInpainting: false,
  inpainting: {
    strength: 0.7,
    prompt: "clear barley stomata, high contrast, sharp cell outlines, microscopy, scientific, no blur",
    negative_prompt: "blur, noise, artifacts, low contrast, out of focus, unrealistic, painting, cartoon",
    model: "stable-diffusion-v2",
    steps: 40,
    guidance_scale: 7.5,
    seed: -1,
    batch_size: 1,
    batch_count: 1,
    batch_overlap: 0,
    batch_stride: 1,
    batch_padding: 0,
    batch_threshold: 0.5,
    batch_min_size: 0,
    batch_max_size: 1,
    batch_min_aspect_ratio: 0,
    batch_max_aspect_ratio: 1,
    batch_min_stomata_count: 0,
    batch_max_stomata_count: 100,
    batch_min_stomata_size: 0,
    batch_max_stomata_size: 100,
    batch_min_stomata_density: 0,
    batch_max_stomata_density: 1,
    batch_min_stomata_circularity: 0,
    batch_max_stomata_circularity: 1
  },
  splitTiles: [],
  calibration: {
    magnification: 40,
    pixel_size: 0.1,
    unit: 'um'
  },
  filtering: {
    use_adaptive: true,
    k_area_std_dev: 2.0,
    k_circularity_std_dev: 1.5,
    k_confidence_std_dev: 1.0,
    min_area: 100,
    max_area: 1000,
    min_circularity: 0.5,
    min_confidence: 0.5
  }
}; 