import React, { useRef, useState, useEffect } from 'react';
import { Box, Text, Button, Image, VStack, HStack } from '@chakra-ui/react';

interface MeasurementToolProps {
  imageUrl: string;
  pixelSizeUm: number;
  onDiameterMeasured: (pixels: number) => void;
}

const CANVAS_SIZE = 400;

const MeasurementTool: React.FC<MeasurementToolProps> = ({ imageUrl, pixelSizeUm, onDiameterMeasured }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPoint, setStartPoint] = useState<{ x: number; y: number } | null>(null);
  const [endPoint, setEndPoint] = useState<{ x: number; y: number } | null>(null);
  const [measurement, setMeasurement] = useState<{ pixels: number; microns: number } | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new window.Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      setImageLoaded(true);
    };
    img.src = imageUrl;
  }, [imageUrl]);

  const drawLine = () => {
    const canvas = canvasRef.current;
    if (!canvas || !startPoint || !endPoint) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear previous drawings
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const img = new window.Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
      
      // Draw the line
      ctx.beginPath();
      ctx.moveTo(startPoint.x, startPoint.y);
      ctx.lineTo(endPoint.x, endPoint.y);
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Draw points at start and end
      ctx.beginPath();
      ctx.arc(startPoint.x, startPoint.y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#ff0000';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(endPoint.x, endPoint.y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#ff0000';
      ctx.fill();

      // Draw measurement text
      const dx = endPoint.x - startPoint.x;
      const dy = endPoint.y - startPoint.y;
      const pixels = Math.sqrt(dx * dx + dy * dy);
      const microns = pixels * pixelSizeUm;
      
      // Position text above the line
      const textX = (startPoint.x + endPoint.x) / 2;
      const textY = (startPoint.y + endPoint.y) / 2 - 10;
      
      ctx.font = '14px Arial';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.strokeText(`${pixels.toFixed(1)} px (${microns.toFixed(1)} µm)`, textX, textY);
      ctx.fillText(`${pixels.toFixed(1)} px (${microns.toFixed(1)} µm)`, textX, textY);
    };
    img.src = imageUrl;
  };

  useEffect(() => {
    if (startPoint && endPoint) {
      drawLine();
      const dx = endPoint.x - startPoint.x;
      const dy = endPoint.y - startPoint.y;
      const pixels = Math.sqrt(dx * dx + dy * dy);
      const microns = pixels * pixelSizeUm;
      setMeasurement({ pixels, microns });
    }
  }, [startPoint, endPoint, pixelSizeUm]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setIsDrawing(true);
    setStartPoint({ x, y });
    setEndPoint({ x, y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setEndPoint({ x, y });
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
  };

  const handleReset = () => {
    setStartPoint(null);
    setEndPoint(null);
    setMeasurement(null);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new window.Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = imageUrl;
  };

  return (
    <VStack spacing={4} align="stretch">
      <Box position="relative" borderWidth={1} borderRadius="md" overflow="hidden">
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{ cursor: 'crosshair' }}
        />
        {!imageLoaded && (
          <Box
            position="absolute"
            top={0}
            left={0}
            right={0}
            bottom={0}
            display="flex"
            alignItems="center"
            justifyContent="center"
            bg="gray.100"
          >
            <Text>Loading image...</Text>
          </Box>
        )}
      </Box>

      <HStack spacing={4} justify="center">
        <Button
          colorScheme="blue"
          size="sm"
          onClick={() => measurement && onDiameterMeasured(measurement.pixels)}
          isDisabled={!measurement}
        >
          Use as Cellpose Diameter
        </Button>
        <Button
          colorScheme="gray"
          size="sm"
          onClick={handleReset}
          isDisabled={!measurement}
        >
          Reset Measurement
        </Button>
      </HStack>

      {measurement && (
        <Text textAlign="center" fontSize="sm">
          Measured: {measurement.pixels.toFixed(1)} pixels ({measurement.microns.toFixed(1)} µm)
        </Text>
      )}
    </VStack>
  );
};

export default MeasurementTool; 