import { Box, Checkbox, Image, Text, Button, Circle } from '@chakra-ui/react';

interface TileProps {
  tile: {
    tileDataUrl: string;
    coords: { x: number; y: number };
    selected: boolean;
    maskDataUrl?: string;
  };
  isSelected: boolean;
  onToggleSelect: () => void;
  coordinates?: string;
  onDrawMask?: (tile: any) => void;
}

export function TilePreview({ tile, isSelected, onToggleSelect, coordinates, onDrawMask }: TileProps) {
  console.log('TilePreview props:', { tile, isSelected, onToggleSelect, coordinates, onDrawMask });
  return (
    <Box position="relative" borderWidth={isSelected ? 2 : 1} borderColor={isSelected ? 'teal.500' : 'gray.200'} borderRadius="md" overflow="hidden">
      <Image
        src={tile.tileDataUrl}
        alt={`Tile ${coordinates}`}
        w="100%"
        h="100%"
        objectFit="cover"
        onClick={onToggleSelect}
        cursor="pointer"
      />
      <Box position="absolute" top={2} left={2} zIndex={2}>
        <Circle size="24px" bg={isSelected ? 'teal.500' : 'gray.300'} color="white" fontWeight="bold">
          {isSelected ? '✓' : ''}
        </Circle>
      </Box>
      <Box position="absolute" bottom={2} left={2} zIndex={2}>
        <Text fontSize="xs" bg="whiteAlpha.800" px={2} py={1} borderRadius="md">{coordinates}</Text>
      </Box>
      {/* Draw/Edit Mask Button */}
      <Box position="absolute" bottom={2} right={2} zIndex={2}>
        <Button size="xs" colorScheme="purple" onClick={e => { e.stopPropagation(); console.log('Draw/Edit Mask clicked', tile); onDrawMask?.(tile); }}>
          Draw/Edit Mask
        </Button>
      </Box>
    </Box>
  );
} 