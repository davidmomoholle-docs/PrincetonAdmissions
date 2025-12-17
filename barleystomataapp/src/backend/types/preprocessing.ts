export interface AdaptiveThresholdSettings {
  enabled: boolean;
  method: 'mean' | 'gaussian';
  blockSize: number;
  c: number;
}

export interface DarkAreaEnhancementSettings {
  enabled: boolean;
  threshold: number;
  strength: number;
}

export interface BasicAdjustments {
  brightness: number;
  blur: number;
  resize: number;
  contrast: number;
  sharpness: number;
}

export interface StomataSizeSettings {
  diameter: number;
}

export interface GridSplitSettings {
  enabled: boolean;
  mode: 'grid';
  rows: number;
  columns: number;
  selectedRegions?: Array<{ x: number; y: number; width: number; height: number }>;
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
  basicAdjustments: {
    brightness: number;
    contrast: number;
    blur: number;
    resize: number;
    sharpness: number;
  };
  stomataSize: {
    diameter: number;
  };
  adaptiveThresholding: AdaptiveThresholdSettings;
  darkAreaEnhancement: DarkAreaEnhancementSettings;
  split: GridSplitSettings;
  enableAiInpainting: boolean;
  advancedProcessing: AdvancedProcessingSettings;
  splitTiles?: Array<{
    id: string;
    tileDataUrl: string;
    coords: { x: number; y: number };
    selected: boolean;
  }>;
}

export type PreprocessingStep = {
  name: string;
  description: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
  error?: string;
  result?: {
    imageUrl: string;
    metadata?: Record<string, any>;
  };
};

export const defaultPreprocessingSettings: PreprocessingSettings = {
  basicAdjustments: {
    brightness: 0,
    contrast: 0,
    blur: 0,
    resize: 100,
    sharpness: 0
  },
  stomataSize: {
    diameter: 30
  },
  adaptiveThresholding: {
    enabled: false,
    method: 'mean',
    blockSize: 11,
    c: 2
  },
  darkAreaEnhancement: {
    enabled: false,
    threshold: 128,
    strength: 0.5
  },
  split: {
    enabled: false,
    mode: 'grid',
    rows: 2,
    columns: 2,
    selectedRegions: []
  },
  enableAiInpainting: false,
  advancedProcessing: {
    noiseReduction: {
      enabled: false,
      strength: 50
    },
    edgeEnhancement: {
      enabled: false,
      strength: 50
    }
  }
}; 