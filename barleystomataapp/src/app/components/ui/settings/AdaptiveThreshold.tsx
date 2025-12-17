import { Box, FormControl, FormLabel, Switch, Slider, SliderTrack, SliderFilledTrack, SliderThumb } from '@chakra-ui/react';
import type { AdaptiveThresholdSettings } from '@/types/preprocessing';

interface AdaptiveThresholdProps {
    settings: AdaptiveThresholdSettings;
    onChange: (settings: AdaptiveThresholdSettings) => void;
}

export function AdaptiveThreshold({ settings, onChange }: AdaptiveThresholdProps) {
    return (
        <Box>
            <FormControl display="flex" alignItems="center">
                <FormLabel mb="0">Enable Adaptive Threshold</FormLabel>
                <Switch
                    isChecked={settings.enabled}
                    onChange={(e) => onChange({ ...settings, enabled: e.target.checked })}
                />
            </FormControl>

            {settings.enabled && (
                <>
                    <FormControl mt={4}>
                        <FormLabel>Block Size</FormLabel>
                        <Slider
                            value={settings.blockSize}
                            onChange={(value) => onChange({ ...settings, blockSize: value })}
                            min={3}
                            max={99}
                            step={2}
                        >
                            <SliderTrack>
                                <SliderFilledTrack />
                            </SliderTrack>
                            <SliderThumb />
                        </Slider>
                    </FormControl>

                    <FormControl mt={4}>
                        <FormLabel>C Value</FormLabel>
                        <Slider
                            value={settings.c}
                            onChange={(value) => onChange({ ...settings, c: value })}
                            min={-20}
                            max={20}
                        >
                            <SliderTrack>
                                <SliderFilledTrack />
                            </SliderTrack>
                            <SliderThumb />
                        </Slider>
                    </FormControl>
                </>
            )}
        </Box>
    );
} 