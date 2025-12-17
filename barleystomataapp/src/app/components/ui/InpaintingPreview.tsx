import { useState, useEffect, useCallback, useRef } from 'react';
import { Box, Button, Center, Image, Spinner, useToast, IconButton, VStack, Text, Alert, AlertIcon, Flex, HStack } from '@chakra-ui/react';
import { ExpandIcon } from 'lucide-react';
import { FiUpload, FiSettings } from 'react-icons/fi';
import { API_ENDPOINTS } from '@/config';
import { ImageComparisonModal } from './ImageComparisonModal';
import type { DarkAreaEnhancementSettings } from '@/types/preprocessing';

interface InpaintingPreviewProps {
  imageUrl: string;
  originalImageUrl?: string;
  darkSettings: DarkAreaEnhancementSettings;
  isEnabled: boolean;
  onFullscreen?: (imageUrl: string) => void;
  onInpaintingComplete?: (inpaintedImageUrl: string) => void;
  tileInfo?: { row: number; col: number };
}

export const InpaintingPreview: React.FC<InpaintingPreviewProps & { useTraditionalInpainting?: boolean }> = ({ 
  imageUrl, 
  originalImageUrl,
  darkSettings, 
  isEnabled, 
  onFullscreen,
  onInpaintingComplete,
  tileInfo,
  useTraditionalInpainting = false
}) => {
  console.log('[InpaintingPreview] Rendered', { imageUrl, originalImageUrl, darkSettings, isEnabled, tileInfo });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [originalImageData, setOriginalImageData] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [isComparisonModalOpen, setIsComparisonModalOpen] = useState(false);
  const isMountedRef = useRef(true);
  const retryTimeoutRef = useRef<NodeJS.Timeout>();
  const debounceTimeoutRef = useRef<NodeJS.Timeout>();
  const toast = useToast();
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 2000; // 2 seconds
  const DEBOUNCE_DELAY = 500; // 500ms debounce

  // Store the original image when it changes
  useEffect(() => {
    const imgUrl = originalImageUrl || imageUrl;
    if (imgUrl) {
      try {
        // Format the image data if needed
        let formattedImageData = imgUrl;
        if (!imgUrl.startsWith('data:image/')) {
          // Try to detect the image type from the base64 data
          const imageType = detectImageType(imgUrl);
          formattedImageData = `data:image/${imageType};base64,${imgUrl}`;
        }
        setOriginalImageData(formattedImageData);
        console.log('[InpaintingPreview] Original image formatted:', { 
          originalUrl: imgUrl.substring(0, 50) + '...',
          formattedUrl: formattedImageData.substring(0, 50) + '...'
        });
      } catch (error) {
        console.error('[InpaintingPreview] Error formatting original image:', error);
        setError('Failed to format original image');
      }
    }
  }, [originalImageUrl, imageUrl]);

  // Helper function to detect image type from base64 data
  const detectImageType = (base64Data: string): string => {
    // Check the first few characters of the base64 data to determine image type
    const header = atob(base64Data.slice(0, 8));
    
    if (header.startsWith('\xFF\xD8')) return 'jpeg';
    if (header.startsWith('\x89PNG')) return 'png';
    if (header.startsWith('GIF8')) return 'gif';
    if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'webp';
    
    // Default to JPEG if can't determine
    return 'jpeg';
  };

  // Format the preview URL when it changes
  useEffect(() => {
    if (previewUrl) {
      try {
        let formattedPreviewUrl = previewUrl;
        if (!previewUrl.startsWith('data:image/')) {
          const imageType = detectImageType(previewUrl);
          formattedPreviewUrl = `data:image/${imageType};base64,${previewUrl}`;
        }
        setPreviewUrl(formattedPreviewUrl);
        console.log('[InpaintingPreview] Preview image formatted:', {
          originalUrl: previewUrl.substring(0, 50) + '...',
          formattedUrl: formattedPreviewUrl.substring(0, 50) + '...'
        });
      } catch (error) {
        console.error('[InpaintingPreview] Error formatting preview image:', error);
        setError('Failed to format preview image');
      }
    }
  }, [previewUrl]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
      }
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, []);

  const runInpainting = useCallback(async () => {
    if (!imageUrl || !isEnabled) return;
    
    try {
      setIsLoading(true);
      setError(null);
      
      // Extract base64 data from the image URL
      const base64Data = imageUrl.split('base64,')[1];
      
      // Prepare the request body
      const requestBody = {
        image_data: base64Data,
        settings: {
          dark_area_enhancement: {
            enabled: darkSettings.enabled,
            threshold: darkSettings.threshold,
            strength: darkSettings.strength
          },
          inpainting: {
            enabled: true,
            strength: 0.75,
            prompt: "stomata",
            negative_prompt: "blur, noise, artifacts",
            model: "stabilityai/stable-diffusion-2-inpainting",
            steps: 20,
            guidance_scale: 7.5
          }
        },
        tile_info: tileInfo
      };
      
      // Make API request
      const response = await fetch(API_ENDPOINTS.INPAINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Failed to inpaint image');
      }
      
      const data = await response.json();
      
      if (!data.inpainted_image) {
        throw new Error('Response missing inpainted image data');
      }
      
      // Set the inpainted image
      const inpaintedUrl = `data:image/jpeg;base64,${data.inpainted_image}`;
      setPreviewUrl(inpaintedUrl);
      
      // Call the completion callback
      if (onInpaintingComplete) {
        onInpaintingComplete(inpaintedUrl);
      }
      
    } catch (error) {
      console.error('Inpainting error:', error);
      setError(error instanceof Error ? error.message : 'Failed to inpaint image');
    } finally {
      setIsLoading(false);
    }
  }, [imageUrl, darkSettings, isEnabled, onInpaintingComplete, tileInfo]);

  // New: function to call OpenCV inpainting endpoint
  const runTraditionalInpainting = useCallback(async () => {
    if (!imageUrl || !isEnabled) return;
    try {
      setIsLoading(true);
      setError(null);
      const base64Data = imageUrl.split('base64,')[1];
      const requestBody = {
        image_data: base64Data,
        settings: {
          dark_area_enhancement: {
            enabled: darkSettings.enabled,
            threshold: darkSettings.threshold,
            strength: darkSettings.strength
          },
          inpainting: {
            enabled: false // explicitly disable AI inpainting
          },
          useTraditionalInpainting: useTraditionalInpainting
        },
        tile_info: tileInfo
      };
      // Use a different endpoint if needed, or the same with a flag
      const response = await fetch(API_ENDPOINTS.INPAINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Failed to inpaint image');
      }
      const data = await response.json();
      if (!data.inpainted_image) {
        throw new Error('Response missing inpainted image data');
      }
      const inpaintedUrl = `data:image/jpeg;base64,${data.inpainted_image}`;
      setPreviewUrl(inpaintedUrl);
      if (onInpaintingComplete) {
        onInpaintingComplete(inpaintedUrl);
      }
    } catch (error) {
      console.error('Traditional inpainting error:', error);
      setError(error instanceof Error ? error.message : 'Failed to inpaint image');
    } finally {
      setIsLoading(false);
    }
  }, [imageUrl, isEnabled, darkSettings, tileInfo, onInpaintingComplete, useTraditionalInpainting]);

  // Modified effect to choose inpainting method
  useEffect(() => {
    if (isEnabled && !previewUrl && !isLoading) {
      if (useTraditionalInpainting) {
        runTraditionalInpainting();
      } else {
        runInpainting();
      }
    }
  }, [isEnabled, previewUrl, isLoading, runInpainting, runTraditionalInpainting, useTraditionalInpainting]);

  const handleReset = () => {
    setPreviewUrl(null);
    setError(null);
    setRetryCount(0);
    onInpaintingComplete?.(originalImageData || imageUrl);
  };

  return (
    <Box position="relative" width="100%" height="100%">
      {error && (
        <Alert status={'error'} mb={4}>
          <AlertIcon />
          <Text>{error}</Text>
        </Alert>
      )}

      {previewUrl ? (
        <Box position="relative" borderRadius="md" overflow="hidden" border="1px solid" borderColor="gray.200" minHeight="200px">
          {tileInfo && (
            <Box bg="gray.50" p={2} borderBottom="1px solid" borderColor="gray.200">
              <Text fontSize="sm" fontWeight="medium" color="gray.700" textAlign="center">
                Tile R{tileInfo.row}C{tileInfo.col}
              </Text>
            </Box>
          )}
          <Image
            src={previewUrl}
            alt="Inpainting preview"
            width="100%"
            height="100%"
            objectFit="contain"
            padding={2}
          />
          {previewUrl && originalImageData && (
            <IconButton
              aria-label="Compare images"
              icon={<ExpandIcon />}
              position="absolute"
              top={tileInfo ? 12 : 2}
              right={2}
              onClick={() => setIsComparisonModalOpen(true)}
              size="sm"
            />
          )}
        </Box>
      ) : (
        <Center height="200px" bg="gray.50" borderRadius="md" border="1px dashed" borderColor="gray.200">
          <VStack spacing={2}>
            {tileInfo && (
              <Text fontSize="sm" fontWeight="medium" color="gray.700">
                Tile R{tileInfo.row}C{tileInfo.col}
              </Text>
            )}
            <Text color="gray.500">
              {isEnabled ? 'Processing...' : 'Inpainting disabled'}
            </Text>
          </VStack>
        </Center>
      )}
      
      {isLoading && (
        <Center 
          position="absolute" 
          top={0} 
          left={0} 
          right={0} 
          bottom={0} 
          bg="rgba(255, 255, 255, 0.8)"
          zIndex={1}
          flexDirection="column"
          gap={4}
        >
          <Spinner size="xl" />
          <Text>Processing image...</Text>
        </Center>
      )}

      <ImageComparisonModal
        isOpen={isComparisonModalOpen}
        onClose={() => setIsComparisonModalOpen(false)}
        maskedOriginalImage={originalImageData || ''}
        inpaintedImage={previewUrl || ''}
        tileInfo={tileInfo}
      />
    </Box>
  );
}

export default InpaintingPreview;