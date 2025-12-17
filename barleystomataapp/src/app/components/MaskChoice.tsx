import { Box, Button, VStack, Image, Text, HStack, Radio, RadioGroup } from '@chakra-ui/react';
import MaskSettings from './MaskSettings';
import { useState } from 'react';
import MeasurementTool from './MeasurementTool';
import type { MaskSettingsType } from '../page';

interface MaskChoiceProps {
  tile: {
    id: string;
    tileDataUrl: string;
    manualMask?: string;
    autoMask?: string;
    pixelSizeUm: number;
  };
  onManualMask: () => void;
  onAutoMask: (settings: MaskSettingsType) => void;
  onGenerateAll?: (settings: MaskSettingsType) => void;
}

export default function MaskChoice({ tile, onManualMask, onAutoMask, onGenerateAll }: MaskChoiceProps) {
  const [maskSettings, setMaskSettings] = useState<MaskSettingsType>({
    threshold: 128,
    method: 'threshold',
    invertMask: false,
  });
  const [activeTool, setActiveTool] = useState<'none' | 'manual' | 'measure'>('none');

  return (
    <Box borderWidth={1} borderRadius="md" p={4} mb={4}>
      <RadioGroup
        value={activeTool}
        onChange={(val) => setActiveTool(val as 'none' | 'manual' | 'measure')}
        mb={2}
      >
        <HStack spacing={4}>
          <Radio value="manual">Manual Mask</Radio>
          <Radio value="measure">Measure Stomata</Radio>
        </HStack>
      </RadioGroup>

      {activeTool === 'manual' && (
        <Button colorScheme="blue" size="sm" onClick={() => onManualMask()} mb={2}>
          Start Manual Masking
        </Button>
      )}

      {activeTool === 'measure' && tile.tileDataUrl && (
        <MeasurementTool
          imageUrl={tile.tileDataUrl}
          pixelSizeUm={tile.pixelSizeUm}
          onDiameterMeasured={px => {
            onAutoMask({
              method: 'cellpose',
              diameter: Math.round(px),
              threshold: maskSettings.threshold,
              invertMask: maskSettings.invertMask
            });
            setActiveTool('none');
          }}
        />
      )}

      <Box borderWidth={1} borderRadius="md" p={4}>
        <Text fontWeight="bold" mb={2}>Original Image</Text>
        <Image src={tile.tileDataUrl} alt="Original tile" maxH="200px" borderRadius="md" />
      </Box>

      <MaskSettings
        settings={maskSettings}
        onSettingsChange={setMaskSettings}
      />
      
      <HStack spacing={4}>
        <Button
          colorScheme="green"
          onClick={() => onAutoMask(maskSettings)}
          flex={1}
        >
          Automatic Mask
        </Button>
        {onGenerateAll && (
          <Button
            colorScheme="purple"
            onClick={() => onGenerateAll(maskSettings)}
            flex={1}
          >
            Generate All
          </Button>
        )}
      </HStack>

      <HStack spacing={4} align="start">
        {tile.manualMask && (
          <Box flex={1}>
            <Text fontWeight="bold" mb={2}>Manual Mask</Text>
            <Image src={tile.manualMask} alt="Manual mask" maxH="200px" borderRadius="md" />
          </Box>
        )}

        {tile.autoMask && (
          <Box flex={1}>
            <Text fontWeight="bold" mb={2}>Automatic Mask</Text>
            <Image src={tile.autoMask} alt="Automatic mask" maxH="200px" borderRadius="md" />
          </Box>
        )}
      </HStack>
    </Box>
  );
} 