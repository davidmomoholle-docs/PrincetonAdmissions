import { NextResponse } from 'next/server';
import type { PreprocessingSettings } from '@/types/preprocessing';

interface TileInfo {
    imageDataUrl: string;
    coords: { x: number; y: number };
}

interface BatchAnalyzeRequestBody {
    tiles: TileInfo[];
    settings: PreprocessingSettings;
    modelId?: string;
}

interface AnalysisResult {
    stomataCount?: number;
    averageSize?: number;
    processedImageBase64?: string;
    error?: string;
    details?: any;
    original?: string;
    enhanced?: string;
    binary_mask?: string;
    colored_mask?: string;
    overlay?: string;
}

export async function POST(request: Request) {
    try {
        const body: BatchAnalyzeRequestBody = await request.json();
        const { tiles, settings, modelId = 'default' } = body;

        if (!tiles?.length || !settings) {
            return NextResponse.json({ error: 'Missing tiles data or settings' }, { status: 400 });
        }

        console.log(`Starting batch analysis of ${tiles.length} tiles with settings:`, settings);

        // Make request to Python FastAPI server
        const response = await fetch('http://localhost:8000/analyze-batch', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                tiles,
                settings,
                modelId
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`Python server error: ${error}`);
        }

        const result = await response.json();
        return NextResponse.json(result);

    } catch (error: any) {
        console.error("Batch Analysis API Error:", error);
        const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
        const errorResponse: AnalysisResult = { error: "Failed to process batch", details: errorMessage };
        return NextResponse.json(errorResponse, { status: 500 });
    }
} 