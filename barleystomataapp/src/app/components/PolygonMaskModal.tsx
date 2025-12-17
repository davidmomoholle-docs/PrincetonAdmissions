import { Modal, ModalOverlay, ModalContent, ModalHeader, ModalCloseButton, ModalBody, ModalFooter, Box, Button } from '@chakra-ui/react';
import { Stage, Layer, Image as KonvaImage, Line } from 'react-konva';
import useImage from 'use-image';
import { useState } from 'react';

interface PolygonMaskModalProps {
  tile: { tileDataUrl: string };
  onClose: () => void;
  onSave: (points: number[]) => void;
}

const PolygonMaskModal = ({ tile, onClose, onSave }: PolygonMaskModalProps) => {
  const [image] = useImage(tile.tileDataUrl);
  const [points, setPoints] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  const handleClick = (e: import('konva/lib/Node').KonvaEventObject<MouseEvent>) => {
    const stage = e.target.getStage();
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    setPoints((prev) => [...prev, pointer.x, pointer.y]);
    setIsDrawing(true);
  };

  const handleDblClick = () => {
    setIsDrawing(false);
  };

  return (
    <Modal isOpen={!!tile} onClose={onClose} size="4xl" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Draw/Edit Mask for Tile</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Box minH="400px" display="flex" alignItems="center" justifyContent="center" bg="gray.100">
            <Stage
              width={400}
              height={400}
              onClick={handleClick}
              onDblClick={handleDblClick}
              style={{ border: '1px solid #ccc', background: '#eee' }}
            >
              <Layer>
                {image && <KonvaImage image={image} width={400} height={400} />}
                {points.length > 0 && (
                  <Line
                    points={points}
                    closed={!isDrawing && points.length > 3}
                    stroke="red"
                    strokeWidth={2}
                    fill="rgba(255,0,0,0.2)"
                  />
                )}
              </Layer>
            </Stage>
          </Box>
        </ModalBody>
        <ModalFooter>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            colorScheme="teal"
            ml={3}
            onClick={() => {
              onSave(points);
              onClose();
            }}
            isDisabled={points.length < 6}
          >
            Save Mask
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default PolygonMaskModal; 