import { Box, FormControl, FormLabel, Switch, NumberInput, NumberInputField, NumberInputStepper, NumberIncrementStepper, NumberDecrementStepper, VStack } from '@chakra-ui/react';
import { SplitSettings } from '@/types/preprocessing';

interface SplitImageProps {
    settings: SplitSettings;
    onChange: (key: string | number | symbol, value: any) => void;
}

export const SplitImage: React.FC<SplitImageProps> = ({ settings, onChange }) => {
    return (
        <Box>
            <FormControl display="flex" alignItems="center">
                <FormLabel mb="0">Enable Grid Split</FormLabel>
                <Switch
                    isChecked={settings.enabled}
                    onChange={(e) => onChange('enabled', e.target.checked)}
                />
            </FormControl>

            {settings.enabled && (
                <>
                    <FormControl>
                        <FormLabel>Columns</FormLabel>
                        <NumberInput
                            value={settings.columns}
                            onChange={(_, value) => onChange('columns', value)}
                            min={1}
                            max={10}
                        >
                            <NumberInputField />
                            <NumberInputStepper>
                                <NumberIncrementStepper />
                                <NumberDecrementStepper />
                            </NumberInputStepper>
                        </NumberInput>
                    </FormControl>

                    <FormControl>
                        <FormLabel>Rows</FormLabel>
                        <NumberInput
                            value={settings.rows}
                            onChange={(_, value) => onChange('rows', value)}
                            min={1}
                            max={10}
                        >
                            <NumberInputField />
                            <NumberInputStepper>
                                <NumberIncrementStepper />
                                <NumberDecrementStepper />
                            </NumberInputStepper>
                        </NumberInput>
                    </FormControl>

                    <FormControl>
                        <FormLabel>Overlap (%)</FormLabel>
                        <NumberInput
                            value={settings.overlap}
                            onChange={(_, value) => onChange('overlap', value)}
                            min={0}
                            max={50}
                        >
                            <NumberInputField />
                            <NumberInputStepper>
                                <NumberIncrementStepper />
                                <NumberDecrementStepper />
                            </NumberInputStepper>
                        </NumberInput>
                    </FormControl>
                </>
            )}
        </Box>
    );
}; 