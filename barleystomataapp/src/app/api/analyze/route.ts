import { NextResponse } from 'next/server';
import type { PreprocessingSettings } from '@/types/preprocessing';
// import { spawn } from 'child_process';
// import { writeFile, unlink } from 'fs/promises';
// import { join } from 'path';
// import { tmpdir } from 'os';
// import { randomUUID } from 'crypto';
// import { PrismaClient } from '@prisma/client'; // Uncomment when Prisma is set up

// const prisma = new PrismaClient(); // Uncomment when Prisma is set up

interface AnalyzeRequestBody {
    imageDataUrl: string;
    settings: PreprocessingSettings;
    modelId?: string;
}

// Define a more specific structure for your analysis results
// This should match the output structure of your analyze.py script
interface AnalysisResult {
    stomataCount?: number;
    averageSize?: number;
    processedImageBase64?: string;
    error?: string;
    details?: any; // To capture potential Python errors
    original?: string;
    enhanced?: string;
    binary_mask?: string;
    colored_mask?: string;
    overlay?: string;
}

// Type guard to check if an object is a valid AnalysisResult (or at least has expected fields)
function isAnalysisResult(obj: any): obj is AnalysisResult {
    return typeof obj === 'object' && obj !== null;
    // Add more specific checks if needed, e.g.:
    // && (obj.stomataCount === undefined || typeof obj.stomataCount === 'number')
    // && (obj.error === undefined || typeof obj.error === 'string')
}

const ANALYSIS_TIMEOUT = 120000; // 2 minutes timeout

export async function POST(request: Request) {
    try {
        const body: AnalyzeRequestBody = await request.json();
        const { imageDataUrl, settings, modelId = 'default' } = body;

        if (!imageDataUrl || !settings) {
            return NextResponse.json({ error: 'Missing image data or settings' }, { status: 400 });
        }

        console.log("Starting image analysis with settings:", settings);

        // Make request to Python FastAPI server
        const response = await fetch('http://localhost:8000/analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                imageDataUrl,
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
        console.error("Analysis API Error:", error);
        const errorMessage = error instanceof Error ? error.message : "An unknown error occurred";
        const errorResponse: AnalysisResult = { error: "Failed to process image", details: errorMessage };
        return NextResponse.json(errorResponse, { status: 500 });
    }
}

// --- Placeholder Functions (REMOVED as logic is now in Python) --- 