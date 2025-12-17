'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Step,
  StepDescription,
  StepIcon,
  StepIndicator,
  StepNumber,
  StepSeparator,
  StepStatus,
  StepTitle,
  Stepper,
  useBreakpointValue,
  Container,
  Center,
  HStack,
  useSteps,
  VStack
} from '@chakra-ui/react';

interface Stage {
  number: number;
  title: string;
  description: string;
}

const stages: Stage[] = [
  {
    number: 1,
    title: 'Upload',
    description: 'Upload your microscope images'
  },
  {
    number: 2,
    title: 'Preprocess',
    description: 'Adjust image settings and enhancement'
  },
  {
    number: 3,
    title: 'Split Review',
    description: 'Review and select image regions'
  },
  {
    number: 4,
    title: 'Inpainting',
    description: 'AI-powered dark area enhancement'
  },
  {
    number: 5,
    title: 'Analyze',
    description: 'Run stomata detection analysis'
  },
  {
    number: 6,
    title: 'Results',
    description: 'View analysis results and metrics'
  }
];

interface StagesProgressProps {
  currentStage: number;
  orientation?: 'vertical' | 'horizontal';
}

export function StagesProgress({ currentStage, orientation = 'vertical' }: StagesProgressProps) {
  const [mounted, setMounted] = useState(false);
  const { activeStep } = useSteps({
    index: currentStage,
    count: stages.length,
  });

  const defaultOrientation = useBreakpointValue<"vertical" | "horizontal">({ 
    base: "vertical", 
    lg: orientation || "horizontal" 
  });

  const stepSpacing = useBreakpointValue({ base: 6, md: 12 });
  const showDescription = useBreakpointValue({ base: defaultOrientation === 'vertical', md: true });

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <Box w="100%" mb={8}>
      <Container 
        maxW="container.xl" 
        py={6} 
        px={4}
        display="flex"
        flexDirection="row"
        gap={8}
      >
        <Box 
          width="300px"
          flexShrink={0}
        >
          <Stepper
            index={activeStep}
            orientation={defaultOrientation}
            height="auto"
            gap={stepSpacing}
            colorScheme="teal"
            size={{ base: 'sm', md: 'md' }}
            width="100%"
          >
            {stages.map((stage, index) => (
              <Step 
                key={stage.number} 
                flex={defaultOrientation === 'horizontal' ? 1 : undefined}
              >
                <StepIndicator>
                  <StepStatus
                    complete={<StepIcon />}
                    incomplete={<StepNumber>{stage.number}</StepNumber>}
                    active={<StepNumber>{stage.number}</StepNumber>}
                  />
                </StepIndicator>

                <Box 
                  flexShrink={0} 
                  minW={defaultOrientation === 'horizontal' ? '120px' : 'auto'}
                  px={defaultOrientation === 'horizontal' ? 2 : 0}
                  display="flex"
                  flexDirection="column"
                  alignItems="flex-start"
                >
                  <StepTitle 
                    fontSize={{ base: 'sm', md: 'md' }} 
                    fontWeight="semibold"
                    whiteSpace={defaultOrientation === 'horizontal' ? 'nowrap' : 'normal'}
                    mb={1}
                  >
                    {stage.title}
                  </StepTitle>
                  {showDescription && (
                    <StepDescription 
                      fontSize={{ base: 'xs', md: 'sm' }}
                      color="gray.600"
                      whiteSpace={defaultOrientation === 'horizontal' ? 'nowrap' : 'normal'}
                      maxW={defaultOrientation === 'horizontal' ? '150px' : 'auto'}
                    >
                      {stage.description}
                    </StepDescription>
                  )}
                </Box>

                <StepSeparator 
                  flex={defaultOrientation === 'horizontal' ? '1' : undefined}
                  minW={defaultOrientation === 'horizontal' ? '3rem' : undefined}
                  mx={defaultOrientation === 'horizontal' ? 4 : 0}
                />
              </Step>
            ))}
          </Stepper>
        </Box>
      </Container>
    </Box>
  );
} 