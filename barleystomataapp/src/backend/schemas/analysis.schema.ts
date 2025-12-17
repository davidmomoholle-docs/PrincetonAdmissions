import { z } from 'zod';

export const analysisSettingsSchema = z.object({
    cellpose: z.object({
        diameter: z.number().min(1).max(100)
    }),
    calibration: z.object({
        magnification: z.number().min(1),
        pixelSize: z.number().positive()
    }),
    filtering: z.object({
        min_area: z.number().min(0),
        max_area: z.number().min(0),
        min_circularity: z.number().min(0).max(1),
        min_confidence: z.number().min(0).max(1)
    }),
    darkAreaEnhancement: z.object({
        enabled: z.boolean(),
        threshold: z.number().min(0).max(100),
        strength: z.number().min(0).max(1)
    })
});

export const preprocessingSettingsSchema = z.object({
    basicAdjustments: z.object({
        brightness: z.number().min(-100).max(100),
        contrast: z.number().min(-100).max(100),
        blur: z.number().min(0).max(100),
        resize: z.number().min(1).max(200),
        sharpness: z.number().min(-100).max(100)
    }),
    stomataSize: z.object({
        diameter: z.number().min(1).max(100)
    }),
    adaptiveThresholding: z.object({
        enabled: z.boolean(),
        method: z.enum(['mean', 'gaussian']),
        blockSize: z.number().min(3).max(99).step(2),
        c: z.number().min(-10).max(10)
    }),
    darkAreaEnhancement: z.object({
        enabled: z.boolean(),
        threshold: z.number().min(0).max(255),
        strength: z.number().min(0).max(1)
    }),
    split: z.object({
        enabled: z.boolean(),
        mode: z.literal('grid'),
        rows: z.number().min(1),
        columns: z.number().min(1),
        selectedRegions: z.array(z.object({
            x: z.number(),
            y: z.number(),
            width: z.number(),
            height: z.number()
        })).optional()
    }),
    enableAiInpainting: z.boolean(),
    advancedProcessing: z.object({
        noiseReduction: z.object({
            enabled: z.boolean(),
            strength: z.number().min(0).max(100)
        }),
        edgeEnhancement: z.object({
            enabled: z.boolean(),
            strength: z.number().min(0).max(100)
        })
    }),
    mask: z.object({
        enabled: z.boolean(),
        method: z.enum(['threshold', 'adaptive', 'otsu', 'maskrcnn']),
        threshold: z.number().min(0).max(255),
        invert: z.boolean(),
        maskrcnn: z.object({
            score_threshold: z.number().min(0).max(1).default(0.7),
            mask_threshold: z.number().min(0).max(1).default(0.5),
            min_area: z.number().min(0).default(100),
            max_area: z.number().min(0).default(10000),
            min_confidence: z.number().min(0).max(1).default(0.5)
        }).optional()
    }).optional()
}); 