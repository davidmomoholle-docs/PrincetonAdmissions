import { Box, Image as ChakraImage, Text } from '@chakra-ui/react';
import type { PreprocessingSettings } from '@/types/preprocessing';
import { useEffect, useRef, useState } from 'react';

interface ProcessedPreviewProps {
    image?: string;
    processedImage?: string | null;
    settings: PreprocessingSettings;
}

export function ProcessedPreview({ image, processedImage, settings }: ProcessedPreviewProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [imgDims, setImgDims] = useState<{width: number, height: number}>({width: 0, height: 0});

    useEffect(() => {
        if (!processedImage) return;
        const img = new window.Image();
        img.onload = () => setImgDims({ width: img.naturalWidth, height: img.naturalHeight });
        img.src = processedImage;
    }, [processedImage]);

    useEffect(() => {
        if (!canvasRef.current || !imgDims.width || !imgDims.height) return;
        const ctx = canvasRef.current.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, imgDims.width, imgDims.height);

        // Draw grid if enabled
        if (settings.split?.enabled && settings.split.columns > 1 && settings.split.rows > 1) {
            ctx.save();
            ctx.strokeStyle = '#FF0000'; // Brighter red
            ctx.setLineDash([5, 5]); // Shorter dashes for more visibility
            ctx.lineWidth = 3; // Thicker lines

            // Vertical lines
            for (let c = 1; c < settings.split.columns; c++) {
                const x = (imgDims.width / settings.split.columns) * c;
                ctx.beginPath();
                ctx.moveTo(x, 0);
                ctx.lineTo(x, imgDims.height);
                ctx.stroke();
            }
            // Horizontal lines
            for (let r = 1; r < settings.split.rows; r++) {
                const y = (imgDims.height / settings.split.rows) * r;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(imgDims.width, y);
                ctx.stroke();
            }
            ctx.restore();
        }
    }, [settings.split, imgDims]);

    if (!processedImage) {
        return (
            <Box p={4} bg="gray.100" borderRadius="md">
                <Text color="gray.600">No processed preview available</Text>
            </Box>
        );
    }

    return (
        <Box position="relative" w="100%" maxW="600px">
            <ChakraImage
                src={processedImage}
                alt="Processed"
                w="100%"
                onLoad={e => {
                    const img = e.currentTarget;
                    setImgDims({ width: img.naturalWidth, height: img.naturalHeight });
                }}
            />
            {/* Overlay canvas for grid */}
            {imgDims.width > 0 && imgDims.height > 0 && (
                <canvas
                    ref={canvasRef}
                    width={imgDims.width}
                    height={imgDims.height}
                    style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        pointerEvents: 'none',
                    }}
                />
            )}
        </Box>
    );
} 