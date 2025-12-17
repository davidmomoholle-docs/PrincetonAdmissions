import React from 'react';
import { Box, HStack, IconButton, Image } from '@chakra-ui/react';
import { FiZoomIn, FiZoomOut } from 'react-icons/fi';
import { RepeatIcon } from '@chakra-ui/icons';

interface ImagePreviewProps {
  image: string | null;
  zoom: number;
  position: { x: number; y: number };
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseDown: (e: React.MouseEvent) => void;
  onReset: () => void;
  onZoom: (delta: number) => void;
}

export const ImagePreview: React.FC<ImagePreviewProps> = ({
  image,
  zoom,
  position,
  onMouseMove,
  onMouseDown,
  onReset,
  onZoom,
}) => {
  return (
    <Box
      display="flex"
      justifyContent="center"
      alignItems="center"
      h="90vh"
      position="relative"
      onMouseMove={onMouseMove}
      onMouseDown={onMouseDown}
    >
      <Image
        src={image || ''}
        alt="Full preview"
        maxH="90vh"
        maxW="95vw"
        objectFit="contain"
        loading="lazy"
        style={{
          transform: `scale(${zoom})`,
          transformOrigin: `${position.x * 100}% ${position.y * 100}%`,
          transition: 'transform 0.2s',
        }}
      />
      <HStack
        position="absolute"
        bottom={4}
        right={4}
        spacing={2}
        bg="rgba(0, 0, 0, 0.7)"
        p={2}
        borderRadius="md"
      >
        <IconButton
          aria-label="Zoom in"
          icon={<FiZoomIn />}
          onClick={() => onZoom(0.1)}
          size="sm"
          colorScheme="whiteAlpha"
        />
        <IconButton
          aria-label="Zoom out"
          icon={<FiZoomOut />}
          onClick={() => onZoom(-0.1)}
          size="sm"
          colorScheme="whiteAlpha"
        />
        <IconButton
          aria-label="Reset view"
          icon={<RepeatIcon />}
          onClick={onReset}
          size="sm"
          colorScheme="whiteAlpha"
        />
      </HStack>
    </Box>
  );
}; 