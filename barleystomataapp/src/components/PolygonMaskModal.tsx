'use client';
import { useRef, useState, useEffect } from 'react';
import { Modal, ModalOverlay, ModalContent, ModalHeader, ModalCloseButton, ModalBody, ModalFooter, Box, Button, HStack } from '@chakra-ui/react';

interface Ellipse {
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  rotation: number;
}

interface PolygonMaskModalProps {
  tile: { tileDataUrl: string };
  onClose: () => void;
  onSave: (ellipses: Ellipse[]) => void;
}

export default function PolygonMaskModal({ tile, onClose, onSave }: PolygonMaskModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ellipses, setEllipses] = useState<Ellipse[]>([]);
  const [drawing, setDrawing] = useState(false);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [imgSize, setImgSize] = useState<{ width: number; height: number }>({ width: 400, height: 400 });
  const [imageLoaded, setImageLoaded] = useState(false);

  // Load image and set size immediately
  useEffect(() => {
    const image = new window.Image();
    image.src = tile.tileDataUrl;
    image.onload = () => {
      setImgSize({ width: image.naturalWidth, height: image.naturalHeight });
      setImageLoaded(true);
    };
  }, [tile]);

  // Draw image and all ellipses
  useEffect(() => {
    if (!imageLoaded) return;
    const image = new window.Image();
    image.src = tile.tileDataUrl;
    image.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, image.naturalWidth, image.naturalHeight);
      ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight);
      ellipses.forEach(ellipse => {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(
          ellipse.centerX,
          ellipse.centerY,
          ellipse.radiusX,
          ellipse.radiusY,
          ellipse.rotation,
          0,
          2 * Math.PI
        );
        ctx.strokeStyle = 'red';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,0,0,0.2)';
        ctx.fill();
        ctx.restore();
      });
    };
  }, [tile, ellipses, imageLoaded, imgSize]);

  // Draw preview ellipse while dragging
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!imageLoaded) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) * imgSize.width) / rect.width;
    const y = ((e.clientY - rect.top) * imgSize.height) / rect.height;
    setStart({ x, y });
    setDrawing(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawing || !start || !imageLoaded) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) * imgSize.width) / rect.width;
    const y = ((e.clientY - rect.top) * imgSize.height) / rect.height;
    const radiusX = Math.abs(x - start.x);
    const radiusY = Math.abs(y - start.y);
    // Draw preview ellipse
    const image = new window.Image();
    image.src = tile.tileDataUrl;
    image.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, image.naturalWidth, image.naturalHeight);
      ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight);
      ellipses.forEach(ellipse => {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(
          ellipse.centerX,
          ellipse.centerY,
          ellipse.radiusX,
          ellipse.radiusY,
          ellipse.rotation,
          0,
          2 * Math.PI
        );
        ctx.strokeStyle = 'red';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,0,0,0.2)';
        ctx.fill();
        ctx.restore();
      });
      // Draw preview ellipse
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(start.x, start.y, radiusX, radiusY, 0, 0, 2 * Math.PI);
      ctx.strokeStyle = 'blue';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,255,0.1)';
      ctx.fill();
      ctx.restore();
    };
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawing || !start || !imageLoaded) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) * imgSize.width) / rect.width;
    const y = ((e.clientY - rect.top) * imgSize.height) / rect.height;
    const radiusX = Math.abs(x - start.x);
    const radiusY = Math.abs(y - start.y);
    setEllipses([...ellipses, {
      centerX: start.x,
      centerY: start.y,
      radiusX,
      radiusY,
      rotation: 0,
    }]);
    setDrawing(false);
    setStart(null);
  };

  const handleClear = () => setEllipses([]);

  return (
    <Modal isOpen={!!tile} onClose={onClose} size="4xl" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Draw/Edit Mask for Tile</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Box minH={imgSize.height} display="flex" alignItems="center" justifyContent="center" bg="gray.100">
            <canvas
              ref={canvasRef}
              width={imgSize.width}
              height={imgSize.height}
              style={{ border: '1px solid #ccc', background: '#eee', maxWidth: '100%', height: 'auto' }}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
            />
          </Box>
        </ModalBody>
        <ModalFooter>
          <HStack spacing={3} w="100%" justify="space-between">
            <Button onClick={handleClear} colorScheme="gray" variant="outline">Clear</Button>
            <Box>
              <Button onClick={onClose}>Cancel</Button>
              <Button
                colorScheme="teal"
                ml={3}
                onClick={() => { onSave(ellipses); onClose(); }}
                isDisabled={ellipses.length === 0}
              >
                Save Mask
              </Button>
            </Box>
          </HStack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
} 