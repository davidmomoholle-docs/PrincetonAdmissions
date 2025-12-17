import {
  Box,
  VStack,
  HStack,
  Text,
  Button,
  useToast,
  FormControl,
  FormLabel,
  Switch,
  Heading,
  Alert,
  AlertIcon,
  AlertTitle,
  AlertDescription,
  Collapse,
  Slider,
  SliderTrack,
  SliderFilledTrack,
  SliderThumb,
  Input,
  Select,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  NumberIncrementStepper,
  NumberDecrementStepper,
  SimpleGrid,
  Accordion,
  AccordionItem,
  AccordionButton,
  AccordionPanel,
  AccordionIcon,
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerOverlay,
  DrawerContent,
  DrawerCloseButton,
  useDisclosure
} from '@chakra-ui/react';
import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { FiRotateCcw } from 'react-icons/fi';
import { PreprocessingSettings as PreprocessingSettingsType, defaultPreprocessingSettings } from '@/types/preprocessing';
import { StomataSize } from './settings/StomataSize';
import { BasicAdjustments } from './settings/BasicAdjustments';
import { AdvancedProcessing } from './settings/AdvancedProcessing';
import { SplitImage } from './settings/SplitImage';
import { InpaintingPreview } from './InpaintingPreview';
import { API_ENDPOINTS } from '@/config';

interface PreprocessingSettingsProps {
  image?: string;
  onSettingsChange: (settings: PreprocessingSettingsType) => void;
  onPreviewUpdate: (preview: string | null) => void;
  currentStage?: number;
  variant?: 'full' | 'compact';
  hideSteps?: boolean;
  initialSettings: PreprocessingSettingsType;
  onInpaintingToggle?: (enabled: boolean) => void;
}

export function PreprocessingSettings({
  image,
  onSettingsChange,
  onPreviewUpdate,
  currentStage = 2,
  variant = 'full',
  hideSteps = false,
  initialSettings,
  onInpaintingToggle,
}: PreprocessingSettingsProps) {
  const toast = useToast();
  const [settings, setSettings] = useState<PreprocessingSettingsType>(initialSettings || {
    adaptiveThreshold: {
      enabled: false,
      blockSize: 11,
      constant: 2,
      c: 0
    },
    darkAreaEnhancement: {
      enabled: false,
      threshold: 40,
      strength: 0.8
    },
    split: {
      enabled: false,
      columns: 2,
      rows: 2,
      overlap: 0
    },
    stomataSize: {
      diameter: 30,
      minArea: 100,
      maxArea: 1000
    },
    basicAdjustments: {
      brightness: 0,
      contrast: 0,
      blur: 0,
      resize: 100,
      sharpness: 0
    },
    advancedProcessing: {
      noiseReduction: {
        enabled: false,
        strength: 50
      },
      edgeEnhancement: {
        enabled: false,
        strength: 50
      }
    },
    denoising: {
      h: 10,
      template_size: 7,
      search_size: 21
    },
    contrast: {
      clip_limit: 2.0,
      grid_size: 8
    },
    local_contrast: {
      kernel_size: 25,
      alpha: 1.5,
      beta: -0.5
    },
    quality: {
      min_focus_score: 0.6,
      min_contrast_score: 0.5
    },
    enableAiInpainting: false,
    inpainting: {
      strength: 0.8,
      prompt: "stomata",
      negative_prompt: "blur, noise, artifacts",
      model: "stable-diffusion-v1-5",
      steps: 50,
      guidance_scale: 7.5,
      seed: -1,
      batch_size: 1,
      batch_count: 1,
      batch_overlap: 0,
      batch_stride: 1,
      batch_padding: 0,
      batch_threshold: 0.5,
      batch_min_size: 0,
      batch_max_size: 1,
      batch_min_aspect_ratio: 0,
      batch_max_aspect_ratio: 1,
      batch_min_stomata_count: 0,
      batch_max_stomata_count: 100,
      batch_min_stomata_size: 0,
      batch_max_stomata_size: 100,
      batch_min_stomata_density: 0,
      batch_max_stomata_density: 1,
      batch_min_stomata_circularity: 0,
      batch_max_stomata_circularity: 1
    },
    splitTiles: [],
    calibration: {
      magnification: 40,
      pixel_size: 0.1,
      unit: 'um'
    },
    filtering: {
      use_adaptive: true,
      k_area_std_dev: 2.0,
      k_circularity_std_dev: 1.5,
      k_confidence_std_dev: 1.0,
      min_area: 100,
      max_area: 1000,
      min_circularity: 0.5,
      min_confidence: 0.5
    },
    useTraditionalInpainting: false
  });

  const [applyGrayscale, setApplyGrayscale] = useState<boolean>(
    initialSettings?.basicAdjustments?.enableGrayscale || false
  );

  const [qualityWarnings, setQualityWarnings] = useState<string[]>([]);
  const { isOpen, onOpen, onClose } = useDisclosure();
  const initialFocusRef = useRef<HTMLInputElement>(null);
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (initialSettings) {
      setSettings(initialSettings);
      setApplyGrayscale(initialSettings.basicAdjustments?.enableGrayscale || false);
    }
  }, [initialSettings]);

  const updatePreview = useCallback(async (currentLocalSettings: PreprocessingSettingsType) => {
    if (!image) return;

    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Failed to get canvas context');
      }

      const img = new window.Image();
      img.crossOrigin = 'anonymous';

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = image;
      });

      const { brightness, contrast, blur, resize } = currentLocalSettings.basicAdjustments;
      const { noiseReduction, edgeEnhancement } = currentLocalSettings.advancedProcessing;

      const resizeFactor = (resize || 100) / 100;
      canvas.width = img.width * resizeFactor;
      canvas.height = img.height * resizeFactor;
      
      // Initial draw (scaled if resize is set)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Apply basic filters (brightness, contrast, blur)
      let filterString = '';
      const brightnessValue = 1 + (brightness || 0) / 100;
      const contrastValue = 1 + (contrast || 0) / 100;
      const blurValuePx = blur || 0;

      if ((brightness || 0) !== 0) {
        filterString += `brightness(${brightnessValue}) `;
      }
      if ((contrast || 0) !== 0) {
        filterString += `contrast(${contrastValue}) `;
      }
      if (blurValuePx > 0) {
        filterString += `blur(${blurValuePx}px) `;
      }
      
      if (filterString.trim() !== '') {
        // Apply basic filters to a temporary canvas to avoid affecting subsequent pixel manipulations
        const tempCanvasBasic = document.createElement('canvas');
        const tempCtxBasic = tempCanvasBasic.getContext('2d');
        if (!tempCtxBasic) throw new Error('Failed to get temp basic canvas context');
        tempCanvasBasic.width = canvas.width;
        tempCanvasBasic.height = canvas.height;
        tempCtxBasic.filter = filterString.trim();
        tempCtxBasic.drawImage(canvas, 0, 0); // Draw from original canvas (which has the scaled image)
        ctx.clearRect(0,0, canvas.width, canvas.height); // Clear main canvas
        ctx.drawImage(tempCanvasBasic, 0, 0); // Draw filtered image back to main canvas
      }
      // Main canvas now has basic adjustments (brightness, contrast, blur, resize) applied.

      // Apply Noise Reduction (from page.tsx logic)
      if (noiseReduction.enabled && noiseReduction.strength > 0) {
        const strength = noiseReduction.strength / 100;
        // Create a temporary canvas for the blur operation
        const tempCanvasNoise = document.createElement('canvas');
        const tempCtxNoise = tempCanvasNoise.getContext('2d');
        if (!tempCtxNoise) throw new Error('Failed to get temp noise canvas context');
        tempCanvasNoise.width = canvas.width;
        tempCanvasNoise.height = canvas.height;

        tempCtxNoise.filter = `blur(${strength * 2}px)`; // Apply blur
        tempCtxNoise.drawImage(canvas, 0, 0); // Draw current state of main canvas
        
        ctx.globalAlpha = strength; // Set alpha for blending
        ctx.drawImage(tempCanvasNoise, 0, 0); // Blend blurred image onto main canvas
        ctx.globalAlpha = 1.0; // Reset alpha
      }

      // Apply Edge Enhancement (from page.tsx logic)
      if (edgeEnhancement.enabled && edgeEnhancement.strength > 0) {
        const strength = edgeEnhancement.strength / 100;
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = imageData.data;
        const tempPixels = new Uint8ClampedArray(pixels); // Operate on a copy
        
        const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
        const sobelY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
        
        for (let y = 1; y < canvas.height - 1; y++) {
          for (let x = 1; x < canvas.width - 1; x++) {
            const idx = (y * canvas.width + x) * 4;
            for (let c = 0; c < 3; c++) { // R, G, B channels
              let gx = 0, gy = 0;
              for (let ky = -1; ky <= 1; ky++) {
                for (let kx = -1; kx <= 1; kx++) {
                  const pidx = ((y + ky) * canvas.width + (x + kx)) * 4;
                  gx += tempPixels[pidx + c] * sobelX[(ky + 1) * 3 + (kx + 1)];
                  gy += tempPixels[pidx + c] * sobelY[(ky + 1) * 3 + (kx + 1)];
                }
              }
              const magnitude = Math.sqrt(gx * gx + gy * gy) * strength;
              pixels[idx + c] = Math.min(255, Math.max(0, tempPixels[idx + c] + magnitude));
            }
          }
        }
        ctx.putImageData(imageData, 0, 0);
      }

      // Apply Grayscale if enabled
      if (currentLocalSettings.basicAdjustments?.enableGrayscale) {
        const imageDataGrayscale = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageDataGrayscale.data;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Using the luminosity method for grayscale:
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;
          data[i] = gray;     // Red
          data[i + 1] = gray; // Green
          data[i + 2] = gray; // Blue
          // Alpha (data[i + 3]) remains unchanged
        }
        ctx.putImageData(imageDataGrayscale, 0, 0);
      }

      const previewUrl = canvas.toDataURL('image/jpeg', 0.9);
      onPreviewUpdate(previewUrl);
    } catch (error) {
      console.error('Error updating preview:', error);
      toast({
        title: 'Error updating preview',
        description: error instanceof Error ? error.message : 'Unknown error',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
      onPreviewUpdate(null);
    }
  }, [image, onPreviewUpdate, toast]);

  const handleStomataSizeChange = useCallback((section: string, field: string, value: any) => {
    const newSettings = {
      ...settings,
      stomataSize: { ...settings.stomataSize, [field]: value }
    };
    setSettings(newSettings);
    onSettingsChange(newSettings);
    updatePreview(newSettings);
  }, [settings, onSettingsChange, updatePreview]);

  const handleBasicAdjustmentsChange = useCallback((section: string, field: string, value: any) => {
    const newSettings = {
      ...settings,
      basicAdjustments: { ...settings.basicAdjustments, [field]: value }
    };
    setSettings(newSettings);
    onSettingsChange(newSettings);
    updatePreview(newSettings);
  }, [settings, onSettingsChange, updatePreview]);

  const handleAdvancedProcessingChange = useCallback((section: 'noiseReduction' | 'edgeEnhancement', field: string, value: any) => {
    const newSettings = {
      ...settings,
      advancedProcessing: {
        ...settings.advancedProcessing,
        [section]: {
          ...settings.advancedProcessing[section],
          [field]: value
        }
      }
    };
    setSettings(newSettings);
    onSettingsChange(newSettings);
    updatePreview(newSettings);
  }, [settings, onSettingsChange, updatePreview]);

  const handleSplitChange = useCallback((key: string | number | symbol, value: any) => {
    const newSettings = {
      ...settings,
      split: { ...settings.split, [key]: value }
    };
    setSettings(newSettings);
    onSettingsChange(newSettings);
    updatePreview(newSettings);
  }, [settings, onSettingsChange, updatePreview]);

  const handleAiInpaintingChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newSettings = {
      ...settings,
      enableAiInpainting: e.target.checked
    };
    setSettings(newSettings);
    onSettingsChange(newSettings);
    updatePreview(newSettings);
  }, [settings, onSettingsChange, updatePreview]);

  const resetSettings = useCallback(() => {
    const newSettings = defaultPreprocessingSettings;
    setSettings(newSettings);
    setApplyGrayscale(newSettings.basicAdjustments?.enableGrayscale || false);
    onSettingsChange(newSettings);
    updatePreview(newSettings);
  }, [onSettingsChange, updatePreview]);

  const handleSettingChange = (path: string[], value: any) => {
    const newSettings = { ...settings };
    let current: any = newSettings;

    // Navigate to the nested property
    for (let i = 0; i < path.length - 1; i++) {
      current = current[path[i]];
    }

    // Validate inpainting settings
    if (path[0] === 'inpainting') {
      switch (path[1]) {
        case 'strength':
          value = Math.max(0, Math.min(1, value));
          break;
        case 'steps':
          value = Math.max(1, Math.min(100, value));
          break;
        case 'guidance_scale':
          value = Math.max(1, Math.min(20, value));
          break;
        case 'batch_size':
          value = Math.max(1, Math.min(16, value));
          break;
        case 'batch_count':
          value = Math.max(1, Math.min(100, value));
          break;
        case 'batch_overlap':
          value = Math.max(0, Math.min(0.5, value));
          break;
        case 'batch_stride':
          value = Math.max(1, Math.min(10, value));
          break;
        case 'batch_min_stomata_count':
        case 'batch_max_stomata_count':
          value = Math.max(0, Math.min(100, value));
          break;
        case 'batch_min_stomata_size':
        case 'batch_max_stomata_size':
          value = Math.max(0, Math.min(100, value));
          break;
        case 'batch_min_stomata_density':
        case 'batch_max_stomata_density':
        case 'batch_min_stomata_circularity':
        case 'batch_max_stomata_circularity':
          value = Math.max(0, Math.min(1, value));
          break;
      }
    }

    // Validate calibration settings
    if (path[0] === 'calibration') {
      switch (path[1]) {
        case 'magnification':
          value = Math.max(10, Math.min(100, value));
          break;
        case 'pixel_size':
          value = Math.max(0.01, Math.min(1, value));
          break;
      }
    }

    // Validate filtering settings
    if (path[0] === 'filtering') {
      switch (path[1]) {
        case 'k_area_std_dev':
        case 'k_circularity_std_dev':
        case 'k_confidence_std_dev':
          value = Math.max(0.5, Math.min(5, value));
          break;
        case 'min_area':
          value = Math.max(50, Math.min(500, value));
          break;
        case 'max_area':
          value = Math.max(500, Math.min(2000, value));
          break;
        case 'min_circularity':
        case 'min_confidence':
          value = Math.max(0, Math.min(1, value));
          break;
      }
    }

    // Set the value
    current[path[path.length - 1]] = value;

    setSettings(newSettings as PreprocessingSettingsType);
    onSettingsChange(newSettings as PreprocessingSettingsType);
  };

  const handleQualityCheck = (focusScore: number, contrastScore: number) => {
    const warnings = [];
    if (focusScore < settings.quality.min_focus_score) {
      warnings.push('Low focus score');
    }
    if (contrastScore < settings.quality.min_contrast_score) {
      warnings.push('Low contrast score');
    }
    setQualityWarnings(warnings);
  };

  return (
    <HStack align="stretch" spacing={10} w="100%">
      {/* Left: Image Settings */}
      <Box flex="1" borderWidth={1} borderRadius="md" p={4} bg="white" minW="320px" overflow="hidden" boxSizing="border-box">
        <VStack spacing={4} align="stretch" p={0} m={0}>
          <HStack justify="space-between" align="center" mb={0}>
            <Text fontSize="lg" mt={0}>Image Settings</Text>
            <Button onClick={resetSettings} leftIcon={<FiRotateCcw />} mt={0}>Reset</Button>
          </HStack>
          <StomataSize settings={settings.stomataSize} onChange={handleStomataSizeChange} />
          <BasicAdjustments settings={settings.basicAdjustments} onChange={handleBasicAdjustmentsChange} />
          <FormControl display="flex" alignItems="center">
            <FormLabel htmlFor="grayscale-switch" mb="0" fontSize="sm">
              Grayscale
            </FormLabel>
            <Switch
              id="grayscale-switch"
              isChecked={applyGrayscale}
              onChange={(e) => {
                const newGrayscaleState = e.target.checked;
                setApplyGrayscale(newGrayscaleState);
                const newSettings = {
                  ...settings,
                  basicAdjustments: {
                    ...settings.basicAdjustments,
                    enableGrayscale: newGrayscaleState,
                  },
                };
                setSettings(newSettings);
                onSettingsChange(newSettings);
                updatePreview(newSettings);
              }}
            />
          </FormControl>
          <SplitImage settings={settings.split} onChange={handleSplitChange} />
          <FormControl display="flex" alignItems="center">
            <FormLabel htmlFor="ai-inpainting" mb="0">Enable AI Inpainting</FormLabel>
            <Switch
              id="ai-inpainting"
              isChecked={settings.enableAiInpainting}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                handleSettingChange(['enableAiInpainting'], e.target.checked);
                onInpaintingToggle?.(e.target.checked);
              }}
            />
          </FormControl>
        </VStack>
      </Box>
      {/* Right: Advanced Processing */}
      <Box flex="1" borderWidth={1} borderRadius="md" p={6} bg="white" h="100%" minW="320px" pt={0} pb={0} mb={0} overflow="hidden" boxSizing="border-box">
        <VStack spacing={4} align="stretch">
          <Text fontSize="lg">Advanced Processing</Text>
          <AdvancedProcessing settings={settings.advancedProcessing} onChange={handleAdvancedProcessingChange} />
          <Collapse in={qualityWarnings.length > 0}>
            <Alert status="warning" variant="subtle" flexDirection="column" alignItems="start">
              <AlertIcon />
              <AlertTitle>Image Quality Issues</AlertTitle>
              <AlertDescription>
                {qualityWarnings.map((warning, index) => (
                  <Text key={index}>{warning}</Text>
                ))}
              </AlertDescription>
            </Alert>
          </Collapse>
          <Button
            size="sm"
            variant="ghost"
            onClick={onOpen}
            alignSelf="flex-start"
          >
            Show Advanced Settings
          </Button>
        </VStack>
        {/* Drawer for Advanced Settings */}
        <Drawer isOpen={isOpen} placement="right" onClose={onClose} size="md" initialFocusRef={initialFocusRef}>
          <DrawerOverlay />
          <DrawerContent>
            <DrawerCloseButton />
            <DrawerHeader>Advanced Settings</DrawerHeader>
            <DrawerBody>
              <VStack spacing={6} align="stretch">
                {/* Denoising */}
                <Box borderWidth={1} p={4} borderRadius="md">
                  <Heading size="xs" mb={2}>Denoising</Heading>
                  <FormControl>
                    <FormLabel>Strength (h)</FormLabel>
                    <Slider min={1} max={20} step={1} value={typeof settings.denoising?.h === 'number' ? settings.denoising.h : 10} onChange={(val) => handleSettingChange(['denoising', 'h'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Template Size</FormLabel>
                    <Slider min={3} max={15} step={2} value={typeof settings.denoising?.template_size === 'number' ? settings.denoising.template_size : 7} onChange={(val) => handleSettingChange(['denoising', 'template_size'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Search Size</FormLabel>
                    <Slider min={7} max={35} step={2} value={typeof settings.denoising?.search_size === 'number' ? settings.denoising.search_size : 21} onChange={(val) => handleSettingChange(['denoising', 'search_size'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                </Box>
                {/* Contrast Enhancement */}
                <Box borderWidth={1} p={4} borderRadius="md">
                  <Heading size="xs" mb={2}>Contrast Enhancement</Heading>
                  <FormControl>
                    <FormLabel>Clip Limit</FormLabel>
                    <Slider min={1} max={5} step={0.1} value={settings.contrast.clip_limit} onChange={(val) => handleSettingChange(['contrast', 'clip_limit'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Grid Size</FormLabel>
                    <Slider min={2} max={16} step={2} value={settings.contrast.grid_size} onChange={(val) => handleSettingChange(['contrast', 'grid_size'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                </Box>
                {/* Local Contrast */}
                <Box borderWidth={1} p={4} borderRadius="md">
                  <Heading size="xs" mb={2}>Local Contrast</Heading>
                  <FormControl>
                    <FormLabel>Kernel Size</FormLabel>
                    <Slider min={5} max={51} step={2} value={settings.local_contrast.kernel_size} onChange={(val) => handleSettingChange(['local_contrast', 'kernel_size'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Alpha (Enhancement)</FormLabel>
                    <Slider min={0.5} max={3} step={0.1} value={settings.local_contrast.alpha} onChange={(val) => handleSettingChange(['local_contrast', 'alpha'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Beta (Subtraction)</FormLabel>
                    <Slider min={-1} max={0} step={0.1} value={settings.local_contrast.beta} onChange={(val) => handleSettingChange(['local_contrast', 'beta'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                </Box>
                {/* Quality Thresholds */}
                <Box borderWidth={1} p={4} borderRadius="md">
                  <Heading size="xs" mb={2}>Quality Thresholds</Heading>
                  <FormControl>
                    <FormLabel>Minimum Focus Score</FormLabel>
                    <Slider min={0} max={1} step={0.1} value={settings.quality.min_focus_score} onChange={(val) => handleSettingChange(['quality', 'min_focus_score'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Minimum Contrast Score</FormLabel>
                    <Slider min={0} max={1} step={0.1} value={settings.quality.min_contrast_score} onChange={(val) => handleSettingChange(['quality', 'min_contrast_score'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                </Box>
                {/* Calibration */}
                <Box borderWidth={1} p={4} borderRadius="md">
                  <Heading size="xs" mb={2}>Calibration</Heading>
                  <FormControl>
                    <FormLabel>Magnification</FormLabel>
                    <Slider min={10} max={100} step={1} value={settings.calibration?.magnification || 40} onChange={(val) => handleSettingChange(['calibration', 'magnification'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Pixel Size (μm)</FormLabel>
                    <Slider min={0.01} max={1} step={0.01} value={settings.calibration?.pixel_size || 0.1} onChange={(val) => handleSettingChange(['calibration', 'pixel_size'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                </Box>
                {/* Filtering */}
                <Box borderWidth={1} p={4} borderRadius="md">
                  <Heading size="xs" mb={2}>Filtering</Heading>
                  <FormControl display="flex" alignItems="center">
                    <FormLabel htmlFor="adaptive-filtering" mb="0">Use Adaptive Filtering</FormLabel>
                    <Switch id="adaptive-filtering" isChecked={settings.filtering?.use_adaptive || false} onChange={(e) => handleSettingChange(['filtering', 'use_adaptive'], e.target.checked)} />
                  </FormControl>
                  {settings.filtering?.use_adaptive && (
                    <>
                      <FormControl>
                        <FormLabel>Area Std Dev Factor</FormLabel>
                        <Slider min={0.5} max={5} step={0.1} value={settings.filtering?.k_area_std_dev || 2.0} onChange={(val) => handleSettingChange(['filtering', 'k_area_std_dev'], val)}>
                          <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                      </FormControl>
                      <FormControl>
                        <FormLabel>Circularity Std Dev Factor</FormLabel>
                        <Slider min={0.5} max={5} step={0.1} value={settings.filtering?.k_circularity_std_dev || 1.5} onChange={(val) => handleSettingChange(['filtering', 'k_circularity_std_dev'], val)}>
                          <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                      </FormControl>
                      <FormControl>
                        <FormLabel>Confidence Std Dev Factor</FormLabel>
                        <Slider min={0.5} max={5} step={0.1} value={settings.filtering?.k_confidence_std_dev || 1.0} onChange={(val) => handleSettingChange(['filtering', 'k_confidence_std_dev'], val)}>
                          <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                      </FormControl>
                    </>
                  )}
                  <FormControl>
                    <FormLabel>Minimum Area</FormLabel>
                    <Slider min={50} max={500} step={10} value={settings.filtering?.min_area || 100} onChange={(val) => handleSettingChange(['filtering', 'min_area'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Maximum Area</FormLabel>
                    <Slider min={500} max={2000} step={50} value={settings.filtering?.max_area || 1000} onChange={(val) => handleSettingChange(['filtering', 'max_area'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Minimum Circularity</FormLabel>
                    <Slider min={0} max={1} step={0.1} value={settings.filtering?.min_circularity || 0.5} onChange={(val) => handleSettingChange(['filtering', 'min_circularity'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                  <FormControl>
                    <FormLabel>Minimum Confidence</FormLabel>
                    <Slider min={0} max={1} step={0.1} value={settings.filtering?.min_confidence || 0.5} onChange={(val) => handleSettingChange(['filtering', 'min_confidence'], val)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb /></Slider>
                  </FormControl>
                </Box>
                {/* Inpainting Settings */}
                <Box borderWidth={1} p={4} borderRadius="md">
                  <Heading size="xs" mb={2}>AI Inpainting</Heading>
                  <FormControl display="flex" alignItems="center">
                    <FormLabel htmlFor="ai-inpainting" mb="0">Enable AI Inpainting</FormLabel>
                    <Switch 
                      id="ai-inpainting" 
                      isChecked={settings.enableAiInpainting} 
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => { 
                        handleSettingChange(['enableAiInpainting'], e.target.checked); 
                        onInpaintingToggle?.(e.target.checked); 
                      }} 
                    />
                  </FormControl>
                  {settings.enableAiInpainting && (
                    <VStack spacing={4} align="stretch">
                      <FormControl display="flex" alignItems="center">
                        <FormLabel htmlFor="traditional-inpainting" mb="0">Use Traditional (OpenCV) Inpainting</FormLabel>
                        <Switch
                          id="traditional-inpainting"
                          isChecked={settings.useTraditionalInpainting}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                            handleSettingChange(['useTraditionalInpainting'], e.target.checked);
                          }}
                        />
                      </FormControl>
                      <FormControl>
                        <FormLabel>Strength</FormLabel>
                        <Slider 
                          min={0} 
                          max={1} 
                          step={0.1} 
                          value={settings.inpainting.strength} 
                          onChange={(val: number) => handleSettingChange(['inpainting', 'strength'], val)}
                        >
                          <SliderTrack><SliderFilledTrack /></SliderTrack>
                          <SliderThumb />
                        </Slider>
                      </FormControl>
                      <FormControl>
                        <FormLabel>Prompt</FormLabel>
                        <Input 
                          value={settings.inpainting.prompt} 
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleSettingChange(['inpainting', 'prompt'], e.target.value)} 
                          placeholder="Enter prompt for inpainting" 
                        />
                      </FormControl>
                      <FormControl>
                        <FormLabel>Negative Prompt</FormLabel>
                        <Input 
                          value={settings.inpainting.negative_prompt} 
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleSettingChange(['inpainting', 'negative_prompt'], e.target.value)} 
                          placeholder="Enter negative prompt" 
                        />
                      </FormControl>
                      <FormControl>
                        <FormLabel>Model</FormLabel>
                        <Select 
                          value={settings.inpainting.model} 
                          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleSettingChange(['inpainting', 'model'], e.target.value)}
                        >
                          <option value="stable-diffusion-v1-5">Stable Diffusion v1.5</option>
                          <option value="stable-diffusion-v2">Stable Diffusion v2</option>
                          <option value="stable-diffusion-v2-1">Stable Diffusion v2.1</option>
                        </Select>
                      </FormControl>
                      <FormControl>
                        <FormLabel>Steps</FormLabel>
                        <Slider 
                          min={1} 
                          max={100} 
                          step={1} 
                          value={settings.inpainting.steps} 
                          onChange={(val: number) => handleSettingChange(['inpainting', 'steps'], val)}
                        >
                          <SliderTrack><SliderFilledTrack /></SliderTrack>
                          <SliderThumb />
                        </Slider>
                      </FormControl>
                      <FormControl>
                        <FormLabel>Guidance Scale</FormLabel>
                        <Slider 
                          min={1} 
                          max={20} 
                          step={0.1} 
                          value={settings.inpainting.guidance_scale} 
                          onChange={(val: number) => handleSettingChange(['inpainting', 'guidance_scale'], val)}
                        >
                          <SliderTrack><SliderFilledTrack /></SliderTrack>
                          <SliderThumb />
                        </Slider>
                      </FormControl>
                      <FormControl>
                        <FormLabel>Seed</FormLabel>
                        <NumberInput 
                          value={settings.inpainting.seed} 
                          onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'seed'], val)} 
                          min={-1} 
                          max={2147483647}
                        >
                          <NumberInputField />
                          <NumberInputStepper>
                            <NumberIncrementStepper />
                            <NumberDecrementStepper />
                          </NumberInputStepper>
                        </NumberInput>
                      </FormControl>
                      <Heading size="xs" mt={4}>Batch Processing</Heading>
                      <SimpleGrid columns={2} spacing={4}>
                        <FormControl>
                          <FormLabel>Batch Size</FormLabel>
                          <NumberInput 
                            value={settings.inpainting.batch_size} 
                            onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'batch_size'], val)} 
                            min={1} 
                            max={16}
                          >
                            <NumberInputField />
                            <NumberInputStepper>
                              <NumberIncrementStepper />
                              <NumberDecrementStepper />
                            </NumberInputStepper>
                          </NumberInput>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Batch Count</FormLabel>
                          <NumberInput 
                            value={settings.inpainting.batch_count} 
                            onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'batch_count'], val)} 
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
                        <FormControl>
                          <FormLabel>Batch Overlap</FormLabel>
                          <Slider 
                            min={0} 
                            max={0.5} 
                            step={0.01} 
                            value={settings.inpainting.batch_overlap} 
                            onChange={(val: number) => handleSettingChange(['inpainting', 'batch_overlap'], val)}
                          >
                            <SliderTrack><SliderFilledTrack /></SliderTrack>
                            <SliderThumb />
                          </Slider>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Batch Stride</FormLabel>
                          <NumberInput 
                            value={settings.inpainting.batch_stride} 
                            onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'batch_stride'], val)} 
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
                      </SimpleGrid>
                      <Heading size="xs" mt={4}>Stomata Filtering</Heading>
                      <SimpleGrid columns={2} spacing={4}>
                        <FormControl>
                          <FormLabel>Min Stomata Count</FormLabel>
                          <NumberInput 
                            value={settings.inpainting.batch_min_stomata_count} 
                            onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'batch_min_stomata_count'], val)} 
                            min={0} 
                            max={100}
                          >
                            <NumberInputField />
                            <NumberInputStepper>
                              <NumberIncrementStepper />
                              <NumberDecrementStepper />
                            </NumberInputStepper>
                          </NumberInput>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Max Stomata Count</FormLabel>
                          <NumberInput 
                            value={settings.inpainting.batch_max_stomata_count} 
                            onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'batch_max_stomata_count'], val)} 
                            min={0} 
                            max={100}
                          >
                            <NumberInputField />
                            <NumberInputStepper>
                              <NumberIncrementStepper />
                              <NumberDecrementStepper />
                            </NumberInputStepper>
                          </NumberInput>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Min Stomata Size</FormLabel>
                          <NumberInput 
                            value={settings.inpainting.batch_min_stomata_size} 
                            onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'batch_min_stomata_size'], val)} 
                            min={0} 
                            max={100}
                          >
                            <NumberInputField />
                            <NumberInputStepper>
                              <NumberIncrementStepper />
                              <NumberDecrementStepper />
                            </NumberInputStepper>
                          </NumberInput>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Max Stomata Size</FormLabel>
                          <NumberInput 
                            value={settings.inpainting.batch_max_stomata_size} 
                            onChange={(_: string, val: number) => handleSettingChange(['inpainting', 'batch_max_stomata_size'], val)} 
                            min={0} 
                            max={100}
                          >
                            <NumberInputField />
                            <NumberInputStepper>
                              <NumberIncrementStepper />
                              <NumberDecrementStepper />
                            </NumberInputStepper>
                          </NumberInput>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Min Stomata Density</FormLabel>
                          <Slider 
                            min={0} 
                            max={1} 
                            step={0.01} 
                            value={settings.inpainting.batch_min_stomata_density} 
                            onChange={(val: number) => handleSettingChange(['inpainting', 'batch_min_stomata_density'], val)}
                          >
                            <SliderTrack><SliderFilledTrack /></SliderTrack>
                            <SliderThumb />
                          </Slider>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Max Stomata Density</FormLabel>
                          <Slider 
                            min={0} 
                            max={1} 
                            step={0.01} 
                            value={settings.inpainting.batch_max_stomata_density} 
                            onChange={(val: number) => handleSettingChange(['inpainting', 'batch_max_stomata_density'], val)}
                          >
                            <SliderTrack><SliderFilledTrack /></SliderTrack>
                            <SliderThumb />
                          </Slider>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Min Stomata Circularity</FormLabel>
                          <Slider 
                            min={0} 
                            max={1} 
                            step={0.01} 
                            value={settings.inpainting.batch_min_stomata_circularity} 
                            onChange={(val: number) => handleSettingChange(['inpainting', 'batch_min_stomata_circularity'], val)}
                          >
                            <SliderTrack><SliderFilledTrack /></SliderTrack>
                            <SliderThumb />
                          </Slider>
                        </FormControl>
                        <FormControl>
                          <FormLabel>Max Stomata Circularity</FormLabel>
                          <Slider 
                            min={0} 
                            max={1} 
                            step={0.01} 
                            value={settings.inpainting.batch_max_stomata_circularity} 
                            onChange={(val: number) => handleSettingChange(['inpainting', 'batch_max_stomata_circularity'], val)}
                          >
                            <SliderTrack><SliderFilledTrack /></SliderTrack>
                            <SliderThumb />
                          </Slider>
                        </FormControl>
                      </SimpleGrid>
                    </VStack>
                  )}
                </Box>
              </VStack>
            </DrawerBody>
          </DrawerContent>
        </Drawer>
      </Box>
    </HStack>
  );
}