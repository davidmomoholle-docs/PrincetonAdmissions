import { LoggingService } from './logging.service';
import { ConfigService } from './config.service';
import { AnalysisSettings } from '../types/analysis';

const logger = LoggingService.getInstance();
const config = ConfigService.getInstance();

export class PythonBackendService {
    private baseUrl: string;

    constructor() {
        this.baseUrl = config.getApiConfig().baseUrl;
    }

    async runCellposeAnalysis(
        imageData: string,
        settings: AnalysisSettings
    ): Promise<any> {
        try {
            logger.info('Sending image to Python backend for analysis', { settings });

            const response = await fetch(`${this.baseUrl}/api/analyze`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    image: imageData,
                    settings: {
                        cellpose: {
                            diameter: settings.cellpose.diameter,
                            flow_threshold: 0.4,
                            cellprob_threshold: 0.0
                        },
                        calibration: {
                            magnification: settings.calibration.magnification,
                            pixel_size: settings.calibration.pixelSize
                        },
                        filtering: {
                            min_area: settings.filtering.min_area,
                            max_area: settings.filtering.max_area,
                            min_circularity: settings.filtering.min_circularity,
                            min_confidence: settings.filtering.min_confidence
                        },
                        dark_area_enhancement: {
                            enabled: settings.darkAreaEnhancement.enabled,
                            threshold: settings.darkAreaEnhancement.threshold,
                            strength: settings.darkAreaEnhancement.strength
                        }
                    }
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to analyze image');
            }

            const result = await response.json();
            logger.info('Received analysis results from Python backend', { 
                numDetections: result.detections?.length 
            });

            return result;
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            logger.error('Python backend analysis failed', { error });
            throw new Error(`Python backend analysis failed: ${errorMessage}`);
        }
    }

    async getAnalysisStatus(jobId: string): Promise<any> {
        try {
            const response = await fetch(`${this.baseUrl}/api/analyze/status/${jobId}`);
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to get analysis status');
            }

            return await response.json();
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            logger.error('Failed to get analysis status', { error });
            throw new Error(`Failed to get analysis status: ${errorMessage}`);
        }
    }

    async cancelAnalysis(jobId: string): Promise<void> {
        try {
            const response = await fetch(`${this.baseUrl}/api/analyze/cancel/${jobId}`, {
                method: 'POST'
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to cancel analysis');
            }
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            logger.error('Failed to cancel analysis', { error });
            throw new Error(`Failed to cancel analysis: ${errorMessage}`);
        }
    }
} 