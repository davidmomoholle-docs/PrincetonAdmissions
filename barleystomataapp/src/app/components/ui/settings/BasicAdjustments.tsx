import { FormControl, FormLabel, Slider, SliderTrack, SliderFilledTrack, SliderThumb, VStack } from '@chakra-ui/react';
import { BasicAdjustments as BasicAdjustmentsType } from '@/types/preprocessing';

interface BasicAdjustmentsProps {
  settings: BasicAdjustmentsType;
  onChange: (section: string, field: string, value: number) => void;
}

export const BasicAdjustments: React.FC<BasicAdjustmentsProps> = ({ settings, onChange }) => {
  return (
    <VStack spacing={4}>
      <FormControl>
        <FormLabel>Brightness</FormLabel>
        <Slider
          value={settings.brightness}
          onChange={(value) => onChange('settings', 'brightness', value)}
          min={-100}
          max={100}
        >
          <SliderTrack>
            <SliderFilledTrack />
          </SliderTrack>
          <SliderThumb />
        </Slider>
      </FormControl>

      <FormControl>
        <FormLabel>Contrast</FormLabel>
        <Slider
          value={settings.contrast}
          onChange={(value) => onChange('settings', 'contrast', value)}
          min={-100}
          max={100}
        >
          <SliderTrack>
            <SliderFilledTrack />
          </SliderTrack>
          <SliderThumb />
        </Slider>
      </FormControl>

      <FormControl>
        <FormLabel>Blur</FormLabel>
        <Slider
          value={settings.blur}
          onChange={(value) => onChange('settings', 'blur', value)}
          min={0}
          max={100}
        >
          <SliderTrack>
            <SliderFilledTrack />
          </SliderTrack>
          <SliderThumb />
        </Slider>
      </FormControl>

      <FormControl>
        <FormLabel>Resize (%)</FormLabel>
        <Slider
          value={settings.resize}
          onChange={(value) => onChange('settings', 'resize', value)}
          min={50}
          max={200}
        >
          <SliderTrack>
            <SliderFilledTrack />
          </SliderTrack>
          <SliderThumb />
        </Slider>
      </FormControl>

      <FormControl>
        <FormLabel>Sharpness</FormLabel>
        <Slider
          value={settings.sharpness}
          onChange={(value) => onChange('settings', 'sharpness', value)}
          min={0}
          max={100}
        >
          <SliderTrack>
            <SliderFilledTrack />
          </SliderTrack>
          <SliderThumb />
        </Slider>
      </FormControl>
    </VStack>
  );
}; 