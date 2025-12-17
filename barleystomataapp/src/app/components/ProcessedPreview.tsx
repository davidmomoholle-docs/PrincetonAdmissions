import React from 'react';
import { Box, SimpleGrid, Image, Text, Center, Grid, GridItem, Heading } from '@chakra-ui/react';
import { useImageProcessing } from '../contexts/ImageProcessingContext';

export const ProcessedPreview: React.FC = () => {
  const { originalImages, previewImages } = useImageProcessing();

  if (originalImages.length === 0) {
    return (
      <Center p={8} borderWidth="1px" borderRadius="md" borderStyle="dashed">
        <Text color="gray.500">No images to preview. Please upload images in the Upload stage first.</Text>
      </Center>
    );
  }

  return (
    <Box>
      <Grid templateColumns="repeat(2, 1fr)" gap={6}>
        <GridItem>
          <Heading size="sm" mb={4}>Original Image</Heading>
          <Box borderWidth="1px" borderRadius="md" overflow="hidden">
            <Image
              src={originalImages[0]}
              alt="Original"
              w="100%"
              h="auto"
              objectFit="contain"
            />
          </Box>
        </GridItem>
        <GridItem>
          <Heading size="sm" mb={4}>Processed Preview</Heading>
          <Box borderWidth="1px" borderRadius="md" overflow="hidden">
            <Image
              src={previewImages[0] || originalImages[0]}
              alt="Preview"
              w="100%"
              h="auto"
              objectFit="contain"
            />
          </Box>
        </GridItem>
      </Grid>

      {originalImages.length > 1 && (
        <>
          <Heading size="sm" mt={8} mb={4}>Additional Images</Heading>
          <SimpleGrid columns={{ base: 2, md: 3 }} gap={4}>
            {originalImages.slice(1).map((image: string, index: number) => (
              <Box key={index} borderWidth="1px" borderRadius="md" overflow="hidden">
                <Image
                  src={previewImages[index + 1] || image}
                  alt={`Preview ${index + 2}`}
                  w="100%"
                  h="auto"
                  objectFit="contain"
                />
              </Box>
            ))}
          </SimpleGrid>
        </>
      )}
    </Box>
  );
}; 