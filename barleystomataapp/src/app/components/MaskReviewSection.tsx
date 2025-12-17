import { Box, Image, Radio, RadioGroup, Stack, Text, VStack, HStack } from '@chakra-ui/react';

interface MaskReviewTile {
  id: string;
  tileDataUrl: string;
  manualMask?: string; // base64 or dataUrl
  autoMask?: string;   // base64 or dataUrl
  selectedMaskType: 'manual' | 'auto' | 'none';
}

interface MaskReviewSectionProps {
  tiles: MaskReviewTile[];
  onSelectionChange: (tileId: string, selectedMaskType: 'manual' | 'auto' | 'none') => void;
  onResetManualMask?: (tileId: string) => void;
}

export default function MaskReviewSection({ tiles, onSelectionChange, onResetManualMask }: MaskReviewSectionProps) {
  return (
    <VStack align="stretch" spacing={6}>
      <Text fontWeight="bold" fontSize="lg">Review and Select Masks for Each Tile</Text>
      <Stack direction="row" flexWrap="wrap" spacing={4}>
        {tiles.map(tile => (
          <Box key={tile.id} borderWidth={1} borderRadius="md" p={3} minW="260px" maxW="320px">
            <VStack spacing={2} align="stretch">
              <Image src={tile.tileDataUrl} alt="Tile" borderRadius="md" maxH="120px" objectFit="contain" />
              <HStack spacing={2}>
                {tile.manualMask && (
                  <Box position="relative">
                    <Image src={tile.manualMask} alt="Manual Mask" borderRadius="md" maxH="60px" opacity={0.7} />
                    <Text fontSize="xs" position="absolute" top={1} left={1} bg="whiteAlpha.700" px={1} borderRadius="sm">Manual</Text>
                    {onResetManualMask && (
                      <Box mt={1}>
                        <button
                          style={{ fontSize: '0.75rem', color: 'red', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}
                          onClick={() => onResetManualMask(tile.id)}
                        >
                          Reset Manual Mask
                        </button>
                      </Box>
                    )}
                  </Box>
                )}
                {tile.autoMask && (
                  <Box position="relative">
                    <Box position="relative" display="inline-block">
                      <Image src={tile.tileDataUrl} alt="Tile" borderRadius="md" maxH="60px" objectFit="contain" />
                      <Image src={tile.autoMask} alt="Auto Mask Overlay" borderRadius="md" maxH="60px" objectFit="contain" position="absolute" top={0} left={0} opacity={0.4} pointerEvents="none" />
                    </Box>
                    <Text fontSize="xs" position="absolute" top={1} left={1} bg="whiteAlpha.700" px={1} borderRadius="sm">Auto</Text>
                  </Box>
                )}
              </HStack>
              <RadioGroup
                value={tile.selectedMaskType}
                onChange={val => onSelectionChange(tile.id, val as 'manual' | 'auto' | 'none')}
              >
                <Stack direction="row">
                  <Radio value="manual" isDisabled={!tile.manualMask}>Manual</Radio>
                  <Radio value="auto" isDisabled={!tile.autoMask}>Auto</Radio>
                  <Radio value="none">None</Radio>
                </Stack>
              </RadioGroup>
            </VStack>
          </Box>
        ))}
      </Stack>
    </VStack>
  );
} 