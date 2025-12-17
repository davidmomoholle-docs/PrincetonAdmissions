import {
  Box,
  FormControl,
  FormLabel,
  Select,
  Slider,
  SliderTrack,
  SliderFilledTrack,
  SliderThumb,
  Switch,
  VStack,
  Text,
  Button,
  Input,
} from '@chakra-ui/react';
import { useState } from 'react';
import MeasurementTool from './MeasurementTool';

interface MaskSettingsProps {
  settings: {
    threshold: number;
    method: 'threshold' | 'adaptive' | 'otsu' | 'watershed' | 'grabcut' | 'multithreshold' | 'cellpose' | 'unet' | 'maskrcnn';
    invertMask: boolean;
    diameter?: number;
    pixelSizeUm?: number;
    imageUrl?: string;
    maskrcnn?: {
      score_threshold: number;
      mask_threshold: number;
      min_area: number;
      max_area: number;
      min_confidence: number;
    };
  };
  onSettingsChange: (settings: any) => void;
}

export default function MaskSettings({ settings, onSettingsChange }: MaskSettingsProps) {
  const [showMeasurementTool, setShowMeasurementTool] = useState(false);

  const handleChange = (field: string, value: any) => {
    onSettingsChange({
      ...settings,
      [field]: value
    });
  };

  const handleMaskRCNNChange = (field: string, value: any) => {
    onSettingsChange({
      ...settings,
      maskrcnn: {
        ...settings.maskrcnn,
        [field]: value
      }
    });
  };

  const handleMethodChange = (method: typeof settings.method) => {
    onSettingsChange({
      ...settings,
      method,
    });
  };

  const handleThresholdChange = (threshold: number) => {
    onSettingsChange({
      ...settings,
      threshold,
    });
  };

  const handleInvertChange = (invertMask: boolean) => {
    onSettingsChange({
      ...settings,
      invertMask,
    });
  };

  const handleDiameterChange = (diameter: number) => {
    onSettingsChange({
      ...settings,
      diameter,
    });
  };

  return (
    <Box borderWidth={1} borderRadius="md" p={4} mb={4}>
      <VStack spacing={4} align="stretch">
        <FormControl>
          <FormLabel>Masking Method</FormLabel>
          <Select
            value={settings.method}
            onChange={(e) => handleMethodChange(e.target.value as typeof settings.method)}
          >
            <optgroup label="Basic Methods">
              <option value="threshold">Simple Threshold</option>
              <option value="adaptive">Adaptive Threshold</option>
              <option value="otsu">Otsu's Method</option>
            </optgroup>
            <optgroup label="Advanced Methods">
              <option value="watershed">Watershed Segmentation</option>
              <option value="grabcut">GrabCut Algorithm</option>
              <option value="multithreshold">Multi-threshold</option>
            </optgroup>
            <optgroup label="Deep Learning">
              <option value="cellpose">Cellpose</option>
              <option value="unet">UNet</option>
              <option value="maskrcnn">Mask R-CNN</option>
            </optgroup>
          </Select>
        </FormControl>

        {(settings.method === 'threshold' || settings.method === 'multithreshold') && (
          <FormControl>
            <FormLabel>Threshold Value ({settings.threshold})</FormLabel>
            <Slider
              min={0}
              max={255}
              value={settings.threshold}
              onChange={handleThresholdChange}
            >
              <SliderTrack>
                <SliderFilledTrack />
              </SliderTrack>
              <SliderThumb />
            </Slider>
            <Text fontSize="sm" color="gray.500">
              Adjust the threshold value for binary segmentation
            </Text>
          </FormControl>
        )}

        {settings.method === 'cellpose' && (
          <FormControl>
            <FormLabel>Cellpose Diameter (px)</FormLabel>
            <Input
              type="number"
              min={1}
              value={settings.diameter || ''}
              onChange={e => handleDiameterChange(Number(e.target.value))}
              placeholder="Enter diameter in pixels"
            />
            <Button mt={2} size="sm" onClick={() => setShowMeasurementTool(v => !v)}>
              {showMeasurementTool ? 'Hide Measurement Tool' : 'Measure Stomata in Image'}
            </Button>
            {showMeasurementTool && settings.imageUrl && (
              <MeasurementTool
                imageUrl={settings.imageUrl}
                pixelSizeUm={settings.pixelSizeUm || 0.5}
                onDiameterMeasured={px => {
                  handleDiameterChange(Math.round(px));
                  setShowMeasurementTool(false);
                }}
              />
            )}
            <Text fontSize="sm" color="gray.500">
              Use the measurement tool to draw a line across a stomata and set the diameter automatically.
            </Text>
          </FormControl>
        )}

        {settings.method === 'maskrcnn' && (
          <VStack spacing={4} mt={4}>
            <FormControl>
              <FormLabel>Score Threshold</FormLabel>
              <Slider
                value={settings.maskrcnn?.score_threshold ?? 0.7}
                min={0}
                max={1}
                step={0.05}
                onChange={(val) => handleMaskRCNNChange('score_threshold', val)}
              >
                <SliderTrack>
                  <SliderFilledTrack />
                </SliderTrack>
                <SliderThumb />
              </Slider>
            </FormControl>

            <FormControl>
              <FormLabel>Mask Threshold</FormLabel>
              <Slider
                value={settings.maskrcnn?.mask_threshold ?? 0.5}
                min={0}
                max={1}
                step={0.05}
                onChange={(val) => handleMaskRCNNChange('mask_threshold', val)}
              >
                <SliderTrack>
                  <SliderFilledTrack />
                </SliderTrack>
                <SliderThumb />
              </Slider>
            </FormControl>

            <FormControl>
              <FormLabel>Min Area</FormLabel>
              <Input
                type="number"
                value={settings.maskrcnn?.min_area ?? 100}
                min={0}
                onChange={(e) => handleMaskRCNNChange('min_area', parseInt(e.target.value))}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Max Area</FormLabel>
              <Input
                type="number"
                value={settings.maskrcnn?.max_area ?? 10000}
                min={0}
                onChange={(e) => handleMaskRCNNChange('max_area', parseInt(e.target.value))}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Min Confidence</FormLabel>
              <Slider
                value={settings.maskrcnn?.min_confidence ?? 0.5}
                min={0}
                max={1}
                step={0.05}
                onChange={(val) => handleMaskRCNNChange('min_confidence', val)}
              >
                <SliderTrack>
                  <SliderFilledTrack />
                </SliderTrack>
                <SliderThumb />
              </Slider>
            </FormControl>
          </VStack>
        )}

        <FormControl display="flex" alignItems="center">
          <FormLabel mb="0">Invert Mask</FormLabel>
          <Switch
            isChecked={settings.invertMask}
            onChange={(e) => handleInvertChange(e.target.checked)}
          />
        </FormControl>
      </VStack>
    </Box>
  );
} 