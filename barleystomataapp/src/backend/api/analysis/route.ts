import { NextRequest, NextResponse } from 'next/server';
import { AnalysisService } from '../../services/analysis.service';
import { validateRequest } from '../../middleware/validation.middleware';
import { analysisSettingsSchema, preprocessingSettingsSchema } from '../../schemas/analysis.schema';
import { LoggingService } from '../../services/logging.service';

const analysisService = new AnalysisService();
const logger = LoggingService.getInstance();

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        
        // Validate request body
        const validatedSettings = analysisSettingsSchema.parse(body.settings);
        const validatedPreprocessing = preprocessingSettingsSchema.parse(body.preprocessing);
        
        // Process the image
        const result = await analysisService.analyzeImage(
            body.imageData,
            validatedSettings,
            validatedPreprocessing
        );
        
        return NextResponse.json(result);
    } catch (error: unknown) {
        logger.error('Analysis API error', { error });
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
        return NextResponse.json(
            { error: 'Analysis failed', details: errorMessage },
            { status: 500 }
        );
    }
}

export async function GET(req: NextRequest) {
    try {
        const searchParams = req.nextUrl.searchParams;
        const imageId = searchParams.get('imageId');
        
        if (!imageId) {
            return NextResponse.json(
                { error: 'Missing imageId parameter' },
                { status: 400 }
            );
        }
        
        // TODO: Implement get analysis results by imageId
        return NextResponse.json({ message: 'Not implemented' });
    } catch (error: unknown) {
        logger.error('Analysis API error', { error });
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
        return NextResponse.json(
            { error: 'Failed to get analysis results', details: errorMessage },
            { status: 500 }
        );
    }
} 