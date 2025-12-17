'use client';

import {
  Box,
  VStack,
  HStack,
  Text,
  Button,
  Slider,
  SliderTrack,
  SliderFilledTrack,
  SliderThumb,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  Badge,
  IconButton,
  useToast,
  SimpleGrid,
  Image,
  Tooltip,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  useDisclosure,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  NumberIncrementStepper,
  NumberDecrementStepper,
  FormControl,
  FormLabel,
  Switch,
} from '@chakra-ui/react';
import { useState, useEffect, useRef } from 'react';
import { FiShuffle, FiSave, FiFolder, FiRefreshCw, FiMaximize2, FiZoomIn, FiZoomOut, FiRotateCw } from 'react-icons/fi';

interface DataSplitManagerProps {
  images: Array<{
    id: string;
    filename: string;
    preview: string;
    size: number;
    type: string;
  }>;
  onSplitConfirm: (splits: {
    train: string[];
    validation: string[];
    test: string[];
  }) => void;
}

export function DataSplitManager({ images, onSplitConfirm }: DataSplitManagerProps) {
  const [splits, setSplits] = useState({
    train: 70,
    validation: 20,
    test: 10
  });

  const [splitResults, setSplitResults] = useState<{
    train: string[];
    validation: string[];
    test: string[];
  }>({
    train: [],
    validation: [],
    test: []
  });

  const toast = useToast();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [autoZoom, setAutoZoom] = useState(false);
  const [targetCount, setTargetCount] = useState(100); // Target number of images to process
  const imageRef = useRef<HTMLImageElement>(null);
  const { isOpen, onOpen, onClose } = useDisclosure();

  const handleSplitChange = (type: 'train' | 'validation' | 'test', value: number) => {
    const otherTypes = ['train', 'validation', 'test'].filter(t => t !== type);
    const remaining = 100 - value;
    const ratio = splits[otherTypes[0] as keyof typeof splits] / 
                 (splits[otherTypes[0] as keyof typeof splits] + splits[otherTypes[1] as keyof typeof splits]);

    setSplits({
      ...splits,
      [type]: value,
      [otherTypes[0]]: Math.round(remaining * ratio),
      [otherTypes[1]]: Math.round(remaining * (1 - ratio))
    });
  };

  const performSplit = () => {
    const shuffledImages = [...images].sort(() => Math.random() - 0.5);
    const totalImages = shuffledImages.length;
    
    const trainCount = Math.floor(totalImages * splits.train / 100);
    const validationCount = Math.floor(totalImages * splits.validation / 100);
    
    const trainImages = shuffledImages.slice(0, trainCount);
    const validationImages = shuffledImages.slice(trainCount, trainCount + validationCount);
    const testImages = shuffledImages.slice(trainCount + validationCount);

    setSplitResults({
      train: trainImages.map(img => img.id),
      validation: validationImages.map(img => img.id),
      test: testImages.map(img => img.id)
    });

    toast({
      title: 'Dataset Split Complete',
      description: `Train: ${trainImages.length}, Validation: ${validationImages.length}, Test: ${testImages.length} images`,
      status: 'success',
      duration: 3000,
    });
  };

  const getImagesForSet = (set: 'train' | 'validation' | 'test') => {
    return images.filter(img => splitResults[set].includes(img.id));
  };

  const handleImageClick = (preview: string) => {
    setSelectedImage(preview);
    onOpen();
  };

  const handleZoom = (delta: number) => {
    setZoom(prev => Math.max(1, Math.min(5, prev + delta)));
  };

  const handleReset = () => {
    setZoom(1);
  };

  const handleAutoZoom = (isEnabled: boolean) => {
    setAutoZoom(isEnabled);
    if (isEnabled) {
      // Start with default zoom level that works well for most stomata images
      setZoom(2.5);
    } else {
      setZoom(1);
    }
  };

  return (
    <Box p={6} bg="white" borderRadius="lg" shadow="sm">
      <VStack spacing={6} align="stretch">
        <HStack justify="space-between">
          <Text fontSize="xl" fontWeight="bold">Dataset Split Manager</Text>
          <HStack spacing={4}>
            <FormControl display="flex" alignItems="center">
              <FormLabel htmlFor="auto-zoom" mb="0" mr={2}>
                Auto Zoom
              </FormLabel>
              <Switch
                id="auto-zoom"
                isChecked={autoZoom}
                onChange={(e) => handleAutoZoom(e.target.checked)}
              />
            </FormControl>
            <NumberInput
              size="sm"
              maxW={32}
              value={targetCount}
              min={1}
              onChange={(_, value) => setTargetCount(value)}
            >
              <NumberInputField placeholder="Target count" />
              <NumberInputStepper>
                <NumberIncrementStepper />
                <NumberDecrementStepper />
              </NumberInputStepper>
            </NumberInput>
          </HStack>
        </HStack>
        
        <SimpleGrid columns={3} spacing={4}>
          <Box>
            <Text mb={2}>Training Set ({splits.train}%)</Text>
            <Slider
              value={splits.train}
              onChange={(v) => handleSplitChange('train', v)}
              min={50}
              max={90}
            >
              <SliderTrack>
                <SliderFilledTrack />
              </SliderTrack>
              <SliderThumb />
            </Slider>
          </Box>
          <Box>
            <Text mb={2}>Validation Set ({splits.validation}%)</Text>
            <Slider
              value={splits.validation}
              onChange={(v) => handleSplitChange('validation', v)}
              min={5}
              max={30}
            >
              <SliderTrack>
                <SliderFilledTrack />
              </SliderTrack>
              <SliderThumb />
            </Slider>
          </Box>
          <Box>
            <Text mb={2}>Test Set ({splits.test}%)</Text>
            <Slider
              value={splits.test}
              onChange={(v) => handleSplitChange('test', v)}
              min={5}
              max={30}
            >
              <SliderTrack>
                <SliderFilledTrack />
              </SliderTrack>
              <SliderThumb />
            </Slider>
          </Box>
        </SimpleGrid>

        <HStack justify="space-between">
          <Button
            leftIcon={<FiShuffle />}
            colorScheme="blue"
            onClick={performSplit}
          >
            Perform Split
          </Button>
          <Button
            leftIcon={<FiSave />}
            colorScheme="green"
            onClick={() => onSplitConfirm(splitResults)}
            isDisabled={!splitResults.train.length}
          >
            Confirm Split
          </Button>
        </HStack>

        {splitResults.train.length > 0 && (
          <VStack spacing={4}>
            {['train', 'validation', 'test'].map((set) => (
              <Box key={set} w="100%">
                <Text fontWeight="bold" mb={2}>
                  {set.charAt(0).toUpperCase() + set.slice(1)} Set ({getImagesForSet(set as keyof typeof splitResults).length} images)
                </Text>
                <SimpleGrid columns={6} spacing={2}>
                  {getImagesForSet(set as keyof typeof splitResults).slice(0, 6).map((img) => (
                    <Box key={img.id} position="relative">
                      <Box
                        position="relative"
                        cursor="pointer"
                        onClick={() => handleImageClick(img.preview)}
                        transition="transform 0.2s"
                        _hover={{ transform: 'scale(1.05)' }}
                      >
                        <Image
                          src={img.preview}
                          alt={img.filename}
                          borderRadius="md"
                          boxSize="100px"
                          objectFit="cover"
                          style={{
                            transform: autoZoom ? `scale(${zoom})` : 'none',
                            transformOrigin: 'center',
                          }}
                        />
                        <IconButton
                          aria-label="View fullscreen"
                          icon={<FiMaximize2 />}
                          size="xs"
                          position="absolute"
                          top={1}
                          right={1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleImageClick(img.preview);
                          }}
                        />
                        <Badge
                          position="absolute"
                          bottom={1}
                          right={1}
                          colorScheme={
                            set === 'train' ? 'green' :
                            set === 'validation' ? 'blue' : 'purple'
                          }
                          fontSize="xs"
                        >
                          {set === 'validation' ? 'Val' : set}
                        </Badge>
                      </Box>
                    </Box>
                  ))}
                </SimpleGrid>
              </Box>
            ))}
          </VStack>
        )}

        <Modal isOpen={isOpen} onClose={onClose} size="6xl">
          <ModalOverlay />
          <ModalContent>
            <ModalHeader>Image Viewer</ModalHeader>
            <ModalCloseButton />
            <ModalBody>
              <VStack spacing={4}>
                <Box position="relative" width="100%" height="70vh">
                  <Image
                    ref={imageRef}
                    src={selectedImage || ''}
                    alt="Selected image"
                    objectFit="contain"
                    width="100%"
                    height="100%"
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: 'center',
                      transition: 'transform 0.2s',
                    }}
                  />
                </Box>
                <HStack spacing={4}>
                  <IconButton
                    aria-label="Zoom in"
                    icon={<FiZoomIn />}
                    onClick={() => handleZoom(0.5)}
                  />
                  <IconButton
                    aria-label="Zoom out"
                    icon={<FiZoomOut />}
                    onClick={() => handleZoom(-0.5)}
                  />
                  <IconButton
                    aria-label="Reset zoom"
                    icon={<FiRotateCw />}
                    onClick={handleReset}
                  />
                  <Text>Zoom: {zoom.toFixed(1)}x</Text>
                </HStack>
              </VStack>
            </ModalBody>
          </ModalContent>
        </Modal>
      </VStack>
    </Box>
  );
} 