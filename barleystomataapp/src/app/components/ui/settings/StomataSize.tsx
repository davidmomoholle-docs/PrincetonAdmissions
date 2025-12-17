import { FormControl, FormLabel, NumberInput, NumberInputField, NumberInputStepper, NumberIncrementStepper, NumberDecrementStepper } from '@chakra-ui/react';
import { StomataSizeSettings } from '@/types/preprocessing';

interface StomataSizeProps {
    settings: StomataSizeSettings;
    onChange: (section: string, field: string, value: number) => void;
}

export const StomataSize: React.FC<StomataSizeProps> = ({ settings, onChange }) => {
    return (
        <FormControl>
            <FormLabel>Stomata Diameter (μm)</FormLabel>
            <NumberInput
                value={settings.diameter}
                onChange={(_, value) => onChange('stomataSize', 'diameter', value)}
                min={1}
                max={100}
            >
                <NumberInputField />
                <NumberInputStepper>
                    <NumberIncrementStepper />
                    <NumberDecrementStepper />
                </NumberInputStepper>
            </NumberInput>
        </FormControl>
    );
}; 