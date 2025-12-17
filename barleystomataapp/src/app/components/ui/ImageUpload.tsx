'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  Box,
  Button,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  useDisclosure,
  VStack,
  Text,
  IconButton,
  HStack,
  Image,
  Progress,
  Grid,
  Badge,
  useToast,
  SimpleGrid,
  Container,
  Center
} from '@chakra-ui/react';
import { useDropzone } from 'react-dropzone';
import { FiUpload, FiMaximize2 } from 'react-icons/fi';
import { RepeatIcon } from '@chakra-ui/icons';
import { PreprocessingSettings } from './PreprocessingSettings';
import { ImagePreview } from './ImagePreview';

interface ImageUploadProps {
  onUpload: (files: File[]) => void;
  onAnalysisComplete?: (results: any) => void;
  isProcessing?: boolean;
}

const ImageUpload: React.FC<ImageUploadProps> = ({ onUpload, onAnalysisComplete, isProcessing = false }) => {
  const [previews, setPreviews] = useState<string[]>([]);
  const [selectedPreview, setSelectedPreview] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0.5, y: 0.5 });
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [uploadedFiles, setUploadedFiles] = useState<Array<{ id: string; file: File; preview: string }>>([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const toast = useToast();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles = acceptedFiles.map(file => ({
      id: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file)
    }));
    
    setUploadedFiles(prev => [...prev, ...newFiles]);
    setPreviews(prev => [...prev, ...newFiles.map(f => f.preview)]);
    
    if (onUpload) {
      onUpload(acceptedFiles);
    }
  }, [onUpload]);

  const { getRootProps, getInputProps } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp']
    },
    onDragEnter: () => setIsDragActive(true),
    onDragLeave: () => setIsDragActive(false),
    onDropAccepted: () => setIsDragActive(false),
    onDropRejected: () => {
      setIsDragActive(false);
      toast({
        title: "Error",
        description: "Only image files are accepted",
        status: "error",
        duration: 3000,
        isClosable: true,
      });
    }
  });

  const handlePreview = (preview: string) => {
    setSelectedPreview(preview);
    setZoom(1);
    setPosition({ x: 0.5, y: 0.5 });
    onOpen();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (e.buttons === 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      setPosition({ x, y });
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.buttons === 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      setPosition({ x, y });
    }
  };

  const handleZoom = (delta: number) => {
    setZoom(prev => Math.max(0.5, Math.min(3, prev + delta)));
  };

  const handleReset = () => {
    setZoom(1);
    setPosition({ x: 0.5, y: 0.5 });
  };

  useEffect(() => {
    return () => {
      uploadedFiles.forEach(file => URL.revokeObjectURL(file.preview));
    };
  }, [uploadedFiles]);

  return (
    <Center w="100%">
      <Container maxW="container.xl">
        <VStack spacing={4} align="stretch">
          <Box
            {...getRootProps()}
            p={6}
            border="2px dashed"
            borderColor={isDragActive ? "blue.500" : "gray.300"}
            borderRadius="lg"
            bg={isDragActive ? "blue.50" : "transparent"}
            transition="all 0.2s"
            _hover={{ borderColor: "blue.500" }}
          >
            <input {...getInputProps()} />
            <VStack spacing={2}>
              <FiUpload size={24} />
              <Text>Drag & drop images here, or click to select files</Text>
            </VStack>
          </Box>

          {isProcessing && (
            <Progress size="xs" isIndeterminate />
          )}

          {uploadedFiles.length > 0 && (
            <SimpleGrid columns={[2, 3, 4]} spacing={4}>
              {uploadedFiles.map(({ id, preview }) => (
                <Box key={id} position="relative">
                  <Image
                    src={preview}
                    alt="Preview"
                    w="100%"
                    h="150px"
                    objectFit="cover"
                    borderRadius="md"
                  />
                  <IconButton
                    aria-label="Preview"
                    icon={<FiMaximize2 />}
                    size="sm"
                    position="absolute"
                    top={2}
                    right={2}
                    onClick={() => handlePreview(preview)}
                  />
                </Box>
              ))}
            </SimpleGrid>
          )}

          <Modal isOpen={isOpen} onClose={onClose} size="full">
            <ModalOverlay />
            <ModalContent bg="gray.800">
              <ModalHeader color="white">Image Preview</ModalHeader>
              <ModalCloseButton color="white" />
              <ModalBody>
                <ImagePreview
                  image={selectedPreview}
                  zoom={zoom}
                  position={position}
                  onMouseMove={handleMouseMove}
                  onMouseDown={handleMouseDown}
                  onReset={handleReset}
                  onZoom={handleZoom}
                />
              </ModalBody>
            </ModalContent>
          </Modal>
        </VStack>
      </Container>
    </Center>
  );
};

export default ImageUpload;