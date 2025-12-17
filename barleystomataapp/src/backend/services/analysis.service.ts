import { AnalysisSettings, AnalysisResult, Detection } from '../types/analysis';
import { PreprocessingSettings } from '../types/preprocessing';
import { LoggingService } from './logging.service';
import { PreprocessingService } from './preprocessing.service';
import { ConfigService } from './config.service';
import { VisualizationService } from './visualization.service';
import { PythonBackendService } from './python-backend.service';

const logger = LoggingService.getInstance();
const config = ConfigService.getInstance();

export class AnalysisService {
    private preprocessingService: PreprocessingService;
    private visualizationService: VisualizationService;
    private pythonBackendService: PythonBackendService;

    constructor() {
        this.preprocessingService = new PreprocessingService();
        this.visualizationService = new VisualizationService();
        this.pythonBackendService = new PythonBackendService();
    }

    async analyzeImage(
        imageData: string,
        settings: AnalysisSettings,
        preprocessingSettings: PreprocessingSettings
    ): Promise<AnalysisResult> {
        try {
            logger.info('Starting image analysis', { settings, preprocessingSettings });

            // 1. Preprocess the image
            const processedImage = await this.preprocessingService.preprocessImage(
                imageData,
                preprocessingSettings
            );

            // 2. Run Cellpose analysis
            const cellposeResult = await this.pythonBackendService.runCellposeAnalysis(
                processedImage,
                settings
            );

            // 3. Process detections
            const detections = await this.processDetections(cellposeResult, settings);

            // 4. Calculate metrics
            const metrics = this.calculateMetrics(detections, settings);

            // 5. Create visualizations
            const visualizations = await this.createVisualizations(processedImage, detections);

            logger.info('Analysis completed successfully', { 
                numDetections: detections.length,
                metrics
            });

            return {
                detections,
                metrics,
                visualizations,
                quality_scores: {
                    focus: this.calculateFocusScore(processedImage),
                    contrast: this.calculateContrastScore(processedImage)
                }
            };
        } catch (error: unknown) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
            logger.error('Analysis failed', { error });
            throw new Error(`Analysis failed: ${errorMessage}`);
        }
    }

    private async processDetections(
        cellposeResult: any,
        settings: AnalysisSettings
    ): Promise<Detection[]> {
        try {
            const detections: Detection[] = [];
            const { min_area, max_area, min_circularity, min_confidence } = settings.filtering;

            // Process each detection from Cellpose
            for (const detection of cellposeResult.detections || []) {
                // Calculate detection properties
                const area = this.calculateArea(detection);
                const circularity = this.calculateCircularity(detection);
                const confidence = this.calculateConfidence(detection);

                // Apply filtering
                if (
                    area >= min_area &&
                    area <= max_area &&
                    circularity >= min_circularity &&
                    confidence >= min_confidence
                ) {
                    detections.push({
                        id: detection.id || Math.random().toString(36).substr(2, 9),
                        bbox: detection.bbox,
                        area,
                        circularity,
                        confidence,
                        centroid: detection.centroid,
                        mask: detection.mask
                    });
                }
            }

            return detections;
        } catch (error: unknown) {
            logger.error('Failed to process detections', { error });
            throw new Error('Failed to process detections');
        }
    }

    private calculateMetrics(detections: Detection[], settings: AnalysisSettings) {
        try {
            const { magnification, pixelSize } = settings.calibration;
            
            // Calculate pixels per mm
            const pixelsPerMm = (1000 / (magnification * pixelSize));
            
            // Calculate image area in mm²
            const imageAreaMm2 = (detections[0]?.bbox[2] || 0) * (detections[0]?.bbox[3] || 0) / (pixelsPerMm * pixelsPerMm);
            
            // Calculate stomata density
            const density = detections.length / imageAreaMm2;
            
            // Calculate average area
            const avgArea = detections.reduce((sum, d) => sum + d.area, 0) / detections.length;
            
            // Calculate standard deviation of area
            const stdArea = Math.sqrt(
                detections.reduce((sum, d) => sum + Math.pow(d.area - avgArea, 2), 0) / detections.length
            );

            return {
                count: detections.length,
                density_per_mm2: density,
                average_area: avgArea,
                std_area: stdArea,
                image_area_mm2: imageAreaMm2
            };
        } catch (error: unknown) {
            logger.error('Failed to calculate metrics', { error });
            throw new Error('Failed to calculate metrics');
        }
    }

    private async createVisualizations(
        imageData: string,
        detections: Detection[]
    ): Promise<{ mask_overlay: string; boxes_overlay: string }> {
        try {
            const maskOverlay = await this.visualizationService.createMaskOverlay(
                imageData,
                detections
            );

            const boxesOverlay = await this.visualizationService.createBoxesOverlay(
                imageData,
                detections
            );

            return {
                mask_overlay: maskOverlay,
                boxes_overlay: boxesOverlay
            };
        } catch (error: unknown) {
            logger.error('Failed to create visualizations', { error });
            throw new Error('Failed to create visualizations');
        }
    }

    private calculateArea(detection: any): number {
        const [x, y, width, height] = detection.bbox;
        return width * height;
    }

    private calculateCircularity(detection: any): number {
        const [x, y, width, height] = detection.bbox;
        const area = width * height;
        const perimeter = 2 * (width + height);
        return (4 * Math.PI * area) / (perimeter * perimeter);
    }

    private calculateConfidence(detection: any): number {
        return detection.confidence || 0.5;
    }

    private calculateFocusScore(imageData: string): number {
        // TODO: Implement focus score calculation
        return 0.5;
    }

    private calculateContrastScore(imageData: string): number {
        // TODO: Implement contrast score calculation
        return 0.5;
    }

    async preprocessImage(
        imageData: string,
        settings: PreprocessingSettings
    ): Promise<string> {
        try {
            // TODO: Implement preprocessing logic
            throw new Error('Not implemented');
        } catch (error) {
            throw new Error(`Preprocessing failed: ${error.message}`);
        }
    }
} 