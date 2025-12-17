import { NextRequest, NextResponse } from 'next/server';
import { PreprocessingService } from '../../services/preprocessing.service';
import { preprocessingSettingsSchema } from '../../schemas/analysis.schema';
import { LoggingService } from '../../services/logging.service';

const preprocessingService = new PreprocessingService();
const logger = LoggingService.getInstance();

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        
        // Validate request body
        const validatedSettings = preprocessingSettingsSchema.parse(body.settings);
        
        // Process the image
        const result = await preprocessingService.preprocessImage(
            body.imageData,
            validatedSettings
        );
        
        return NextResponse.json({ processedImage: result });
    } catch (error: unknown) {
        logger.error('Preprocessing API error', { error });
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
        return NextResponse.json(
            { error: 'Preprocessing failed', details: errorMessage },
            { status: 500 }
        );
    }
}

export async function PUT(req: NextRequest) {
    try {
        const body = await req.json();
        
        // Validate request body
        const validatedSettings = preprocessingSettingsSchema.parse(body.settings);
        
        // Split the image
        const tiles = await preprocessingService.splitImage(
            body.imageData,
            validatedSettings
        );
        
        return NextResponse.json({ tiles });
    } catch (error: unknown) {
        logger.error('Image splitting API error', { error });
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
        return NextResponse.json(
            { error: 'Image splitting failed', details: errorMessage },
            { status: 500 }
        );
    }
} 