import React from 'react';
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  Box,
  Image,
  Flex,
  Text,
  Spinner,
  Center,
  Alert,
  AlertIcon,
} from '@chakra-ui/react';

interface ImageComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  maskedOriginalImage: string;
  inpaintedImage: string;
  tileInfo?: {
    row: number;
    col: number;
  };
}

export const ImageComparisonModal: React.FC<ImageComparisonModalProps> = ({
  isOpen,
  onClose,
  maskedOriginalImage,
  inpaintedImage,
  tileInfo,
}) => {
  const [isOriginalLoading, setIsOriginalLoading] = React.useState(true);
  const [isInpaintedLoading, setIsInpaintedLoading] = React.useState(true);
  const [hasOriginalError, setHasOriginalError] = React.useState(false);
  const [hasInpaintedError, setHasInpaintedError] = React.useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setIsOriginalLoading(true);
      setIsInpaintedLoading(true);
      setHasOriginalError(false);
      setHasInpaintedError(false);
    }
  }, [isOpen, maskedOriginalImage, inpaintedImage]);

  const isLoading = isOriginalLoading || isInpaintedLoading;
  const hasError = hasOriginalError || hasInpaintedError;

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="5xl" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>
          Compare Images {tileInfo ? `- Tile R${tileInfo.row}C${tileInfo.col}` : ''}
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          {isLoading && (
            <Center height="400px">
              <Spinner size="xl" />
              <Text ml={4}>Loading images...</Text>
            </Center>
          )}
          {!isLoading && hasError && (
            <Alert status="error" mb={4}>
              <AlertIcon />
              {hasOriginalError && "Failed to load masked original image. "}
              {hasInpaintedError && "Failed to load inpainted image."}
            </Alert>
          )}
          {!isLoading && !hasError && (
            <Flex width="100%" gap={6} height="400px" align="center" justify="center">
              <Box flex="1" textAlign="center">
                <Text fontWeight="bold" mb={2}>Masked Original</Text>
                <Image
                  src={maskedOriginalImage}
                  alt="Masked Original"
                  maxH="350px"
                  mx="auto"
                  objectFit="contain"
                  onLoad={() => setIsOriginalLoading(false)}
                  onError={() => setHasOriginalError(true)}
                  borderRadius="md"
                  boxShadow="md"
                />
              </Box>
              <Box flex="1" textAlign="center">
                <Text fontWeight="bold" mb={2}>Inpainted Result</Text>
                <Image
                  src={inpaintedImage}
                  alt="Inpainted"
                  maxH="350px"
                  mx="auto"
                  objectFit="contain"
                  onLoad={() => setIsInpaintedLoading(false)}
                  onError={() => setHasInpaintedError(true)}
                  borderRadius="md"
                  boxShadow="md"
                />
              </Box>
            </Flex>
          )}
          {tileInfo && (
            <Box mt={4} p={3} bg="gray.50" borderRadius="md" textAlign="center">
              <Text fontWeight="bold">Tile Information:</Text>
              <Text>Row: {tileInfo.row}</Text>
              <Text>Column: {tileInfo.col}</Text>
            </Box>
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}; 