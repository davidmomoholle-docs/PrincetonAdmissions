import { FormControl, FormLabel, Switch, Slider, SliderTrack, SliderFilledTrack, SliderThumb, VStack } from '@chakra-ui/react';
import { AdvancedProcessingSettings } from '@/types/preprocessing';

interface AdvancedProcessingProps {
    settings: AdvancedProcessingSettings;
    onChange: (section: 'noiseReduction' | 'edgeEnhancement', field: string, value: any) => void;
}

export const AdvancedProcessing: React.FC<AdvancedProcessingProps> = ({ settings, onChange }) => {
    return (
        <VStack spacing={4}>
            <FormControl display="flex" alignItems="center">
                <FormLabel mb="0">Enable Noise Reduction</FormLabel>
                <Switch
                    isChecked={settings.noiseReduction.enabled}
                    onChange={(e) => onChange('noiseReduction', 'enabled', e.target.checked)}
                />
            </FormControl>

            {settings.noiseReduction.enabled && (
                <FormControl>
                    <FormLabel>Noise Reduction Strength</FormLabel>
                    <Slider
                        value={settings.noiseReduction.strength}
                        onChange={(value) => onChange('noiseReduction', 'strength', value)}
                        min={0}
                        max={100}
                    >
                        <SliderTrack>
                            <SliderFilledTrack />
                        </SliderTrack>
                        <SliderThumb />
                    </Slider>
                </FormControl>
            )}

            <FormControl display="flex" alignItems="center">
                <FormLabel mb="0">Enable Edge Enhancement</FormLabel>
                <Switch
                    isChecked={settings.edgeEnhancement.enabled}
                    onChange={(e) => onChange('edgeEnhancement', 'enabled', e.target.checked)}
                />
            </FormControl>

            {settings.edgeEnhancement.enabled && (
                <FormControl>
                    <FormLabel>Edge Enhancement Strength</FormLabel>
                    <Slider
                        value={settings.edgeEnhancement.strength}
                        onChange={(value) => onChange('edgeEnhancement', 'strength', value)}
                        min={0}
                        max={100}
                    >
                        <SliderTrack>
                            <SliderFilledTrack />
                        </SliderTrack>
                        <SliderThumb />
                    </Slider>
                </FormControl>
            )}
        </VStack>
    );
}; 