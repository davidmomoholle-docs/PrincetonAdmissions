import { QuestionOutlineIcon } from '@chakra-ui/icons';
import { IconButton, Tooltip } from '@chakra-ui/react';
import { ReactNode } from 'react';

interface HelpTooltipProps {
  label: string;
  children?: ReactNode;
  placement?: 'top' | 'right' | 'bottom' | 'left';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function HelpTooltip({ 
  label, 
  children,
  placement = 'top',
  size = 'sm'
}: HelpTooltipProps) {
  return (
    <Tooltip 
      label={label} 
      placement={placement} 
      hasArrow 
      bg="gray.700" 
      color="white"
      fontSize="sm"
      maxW="300px"
      p={2}
      borderRadius="md"
    >
      {children ? (
        children
      ) : (
        <IconButton
          aria-label="Help"
          icon={<QuestionOutlineIcon />}
          size={size}
          variant="ghost"
          colorScheme="gray"
          isRound
        />
      )}
    </Tooltip>
  );
} 