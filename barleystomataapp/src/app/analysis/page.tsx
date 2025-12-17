'use client'; // Required for useState, useEffect, event handlers

import { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Box, Button, Container, Heading, VStack, HStack, Text, Input, Image, Spinner, Alert, AlertIcon, 
  SimpleGrid, FormControl, FormLabel, NumberInput, NumberInputField, NumberInputStepper, 
  NumberIncrementStepper, NumberDecrementStepper, Slider, SliderTrack, SliderFilledTrack, SliderThumb,
  Switch, Divider, Flex, Tooltip, IconButton, Grid, AspectRatio, Tabs, TabList, Tab, TabPanels, 
  TabPanel, Stat, StatLabel, StatNumber, StatHelpText, Badge, Stack, Progress, ButtonGroup,
  Table, Thead, Tbody, Tr, Th, Td, TableContainer, Menu, MenuButton, MenuList, MenuItem,
  useDisclosure,
  Circle,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalFooter,
  ModalBody,
  ModalCloseButton,
  Code,
} from '@chakra-ui/react';
import { InfoIcon, DeleteIcon, AddIcon, ViewIcon, ViewOffIcon, RepeatIcon, DownloadIcon, ChevronDownIcon, EditIcon, CheckIcon, CloseIcon } from '@chakra-ui/icons'; // For tooltips
import dynamic from 'next/dynamic';

const PolygonMaskModal = dynamic(() => import('@/components/PolygonMaskModal'), { ssr: false });

// Define interfaces for Analysis settings and results (based on backend)
interface CellposeSettings {
  diameter: number;
}

interface CalibrationSettings {
  magnification: number;
  pixelSize: number; // in micrometers per pixel
}

// Add settings used in process_detections_with_pattern
interface FilteringSettings {
    min_area: number;
    max_area: number;
    min_circularity: number; // 0-1 range
    min_confidence: number; // 0-1 range
    // Add compactness, convexity, solidity later if needed
}

interface DarkAreaEnhancementSettings {
    enabled: boolean;
    threshold: number; // 0-100 range
    strength: number; // 0-1 range
    // type: 'traditional' | 'ai'; // Option for later
}

interface AnalysisSettings {
  cellpose: CellposeSettings;
  calibration: CalibrationSettings;
  filtering: FilteringSettings;
  darkAreaEnhancement: DarkAreaEnhancementSettings;
}

interface DensityMetrics {
  count: number;
  density_per_mm2: number;
  average_area: number;
  std_area: number;
  image_area_mm2: number;
}

interface AnalysisResult {
  detections: any[]; // Replace 'any' with a proper type later
  density: DensityMetrics;
  visualizations: {
    mask_overlay: string; // base64 image string
    boxes_overlay: string; // base64 image string
  };
  quality_scores: {
    focus: number;
    contrast: number;
  };
  error?: string;
}

interface ImageFile {
  file: File;
  previewUrl: string;
  id: string; // unique identifier
}

// Add new interface for visualization state
interface VisualizationState {
  showBoxes: boolean;
  showMask: boolean;
  opacity: number;
}

interface AnalysisProgress {
  currentImage: number;
  totalImages: number;
  status: 'idle' | 'processing' | 'success' | 'error';
  message: string;
}

interface TileProgress {
  tileIndex: number;
  totalTiles: number;
  status: 'pending' | 'processing' | 'success' | 'error';
  message?: string;
}

interface ImageProgress {
  imageId: string;
  fileName: string;
  status: 'pending' | 'processing' | 'success' | 'error';
  tiles: TileProgress[];
  startTime?: number;
  endTime?: number;
  error?: string;
}

interface BatchProgress {
  images: ImageProgress[];
  currentImageIndex: number;
  status: 'idle' | 'processing' | 'success' | 'error';
  message: string;
}

// Add interfaces for result management
interface SavedResult {
  id: string;
  timestamp: string;
  imageId: string;
  imageName: string;
  settings: AnalysisSettings;
  result: AnalysisResult;
}

interface ExportFormat {
  type: 'csv' | 'json' | 'excel';
  label: string;
}

// Interface for added points (relative coordinates 0-1)
interface AddedPoint {
  x: number;
  y: number;
  id: string; // Unique ID for the added point
}

// Add debounce utility at the top with other imports
const debounce = <T extends (...args: any[]) => void>(func: T, wait: number) => {
  let timeout: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

interface PreprocessingSettings {
  stomataDiameter: number;
  brightness: number;
  contrast: number;
  blur: number;
  resize: number;
  sharpness: number;
  noiseReduction: {
    enabled: boolean;
    strength: number;
  };
  edgeEnhancement: {
    enabled: boolean;
    strength: number;
  };
}

export default function AnalysisPage() {
  const [uploadedImages, setUploadedImages] = useState<ImageFile[]>([]);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Default Settings - Add new sections
  const [settings, setSettings] = useState<AnalysisSettings>({
    cellpose: {
      diameter: 30,
    },
    calibration: {
      magnification: 40,
      pixelSize: 0.25,
    },
    filtering: { // Defaults based on backend logic inspection
        min_area: 10,
        max_area: 500, // Increased default from code comment
        min_circularity: 0.5,
        min_confidence: 0.3,
    },
    darkAreaEnhancement: { // Defaults based on backend code
        enabled: false, // Default to off
        threshold: 40,
        strength: 0.8,
    }
  });

  // Add state for visualization controls
  const [visualizationState, setVisualizationState] = useState<VisualizationState>({
    showBoxes: true,
    showMask: false,
    opacity: 0.7
  });

  // Add state for analysis progress
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgress>({
    currentImage: 0,
    totalImages: 0,
    status: 'idle',
    message: ''
  });

  const [batchProgress, setBatchProgress] = useState<BatchProgress>({
    images: [],
    currentImageIndex: 0,
    status: 'idle',
    message: ''
  });

  // Add state for saved results
  const [savedResults, setSavedResults] = useState<SavedResult[]>([]);

  // --- NEW State for Correction --- 
  const [isEditingDetections, setIsEditingDetections] = useState<boolean>(false);
  const [removedDetectionIds, setRemovedDetectionIds] = useState<Set<string>>(new Set());
  const [addedDetectionPoints, setAddedDetectionPoints] = useState<AddedPoint[]>([]);
  // --------------------------------

  const exportFormats: ExportFormat[] = [
    { type: 'csv', label: 'CSV' },
    { type: 'json', label: 'JSON' },
    { type: 'excel', label: 'Excel' }
  ];

  const imageContainerRef = useRef<HTMLDivElement>(null); // Ref for image container dimensions

  const { isOpen, onOpen, onClose } = useDisclosure();
  const [debugImage, setDebugImage] = useState<string | null>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newImages: ImageFile[] = [];
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const previewUrl = await readFileAsDataURL(file);
        newImages.push({
          file,
          previewUrl,
          id: generateUniqueId(),
        });
      } catch (err) {
        console.error(`Error processing file ${file.name}:`, err);
      }
    }

    setUploadedImages(prev => [...prev, ...newImages]);
    if (newImages.length > 0 && !selectedImageId) {
      setSelectedImageId(newImages[0].id);
    }
    setAnalysisResult(null);
    setError(null);
  };

  const readFileAsDataURL = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const generateUniqueId = () => {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  };

  const handleImageSelect = (id: string) => {
    setSelectedImageId(id);
    setAnalysisResult(null);
    setError(null);
  };

  const handleImageDelete = (id: string) => {
    setUploadedImages(prev => prev.filter(img => img.id !== id));
    if (selectedImageId === id) {
      const remaining = uploadedImages.filter(img => img.id !== id);
      setSelectedImageId(remaining.length > 0 ? remaining[0].id : null);
      setAnalysisResult(null);
    }
  };

  // Helper function to calculate tiles needed based on image size
  const calculateTiles = async (imageUrl: string): Promise<number> => {
    return new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => {
        const tileSize = 1024; // Assuming 1024x1024 tiles
        const tilesX = Math.ceil(img.width / tileSize);
        const tilesY = Math.ceil(img.height / tileSize);
        resolve(tilesX * tilesY);
      };
      img.src = imageUrl;
    });
  };

  // Enhanced analyze function with tile support
  const handleAnalyze = async (isBatch: boolean = false) => {
    const imagesToProcess = isBatch ? uploadedImages : uploadedImages.filter(img => img.id === selectedImageId);
    
    if (imagesToProcess.length === 0) {
      setError(isBatch ? "Please upload images to analyze." : "Please select an image to analyze.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setAnalysisResult(null);

    // Initialize batch progress
    const initialProgress: ImageProgress[] = await Promise.all(
      imagesToProcess.map(async (img) => {
        const totalTiles = await calculateTiles(img.previewUrl);
        return {
          imageId: img.id,
          fileName: img.file.name,
          status: 'pending',
          tiles: Array.from({ length: totalTiles }, (_, index) => ({
            tileIndex: index,
            totalTiles,
            status: 'pending'
          }))
        };
      })
    );

    setBatchProgress({
      images: initialProgress,
      currentImageIndex: 0,
      status: 'processing',
      message: `Preparing to analyze ${imagesToProcess.length} image${imagesToProcess.length > 1 ? 's' : ''}...`
    });

    try {
      const backendUrl = process.env.NEXT_PUBLIC_PYTHON_API_URL || 'http://127.0.0.1:8000';

      for (let i = 0; i < imagesToProcess.length; i++) {
        const currentImage = imagesToProcess[i];
        const startTime = Date.now();

        // Update current image status
        setBatchProgress(prev => ({
          ...prev,
          currentImageIndex: i,
          images: prev.images.map(img => 
            img.imageId === currentImage.id 
              ? { ...img, status: 'processing', startTime }
              : img
          )
        }));

        try {
          const response = await fetch(`${backendUrl}/analyze-batch`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              imageDataUrl: currentImage.previewUrl,
              settings: settings,
              imageId: currentImage.id,
              fileName: currentImage.file.name
            }),
          });

          if (!response.ok) {
            throw new Error(`Analysis failed with status: ${response.status}`);
          }

          // Set up SSE for progress updates
          const progressUrl = `${backendUrl}/analysis-progress/${currentImage.id}`;
          const eventSource = new EventSource(progressUrl);

          eventSource.onmessage = (event) => {
            const progress = JSON.parse(event.data);
            setBatchProgress(prev => ({
              ...prev,
              images: prev.images.map(img => 
                img.imageId === currentImage.id
                  ? {
                      ...img,
                      tiles: img.tiles.map(tile =>
                        tile.tileIndex === progress.tileIndex
                          ? { ...tile, status: 'processing', message: progress.message }
                          : tile
                      )
                    }
                  : img
              )
            }));
          };

          const result = await response.json();
          eventSource.close();

          if (result.error) {
            throw new Error(result.error);
          }

          // Update image completion status
          setBatchProgress(prev => ({
            ...prev,
            images: prev.images.map(img => 
              img.imageId === currentImage.id
                ? {
                    ...img,
                    status: 'success',
                    endTime: Date.now(),
                    tiles: img.tiles.map(tile => ({ ...tile, status: 'success' }))
                  }
                : img
            )
          }));

          // For single image analysis, update the result
          if (!isBatch) {
            setAnalysisResult(result);
          }

        } catch (err: any) {
          setBatchProgress(prev => ({
            ...prev,
            images: prev.images.map(img => 
              img.imageId === currentImage.id
                ? {
                    ...img,
                    status: 'error',
                    endTime: Date.now(),
                    error: err.message
                  }
                : img
            )
          }));

          if (!isBatch) {
            throw err; // Re-throw for single image analysis
          }
        }
      }

      setBatchProgress(prev => ({
        ...prev,
        status: 'success',
        message: `Successfully completed analysis of ${imagesToProcess.length} image${imagesToProcess.length > 1 ? 's' : ''}`
      }));

    } catch (err: any) {
      console.error("Analysis error:", err);
      setError(err.message || "An unexpected error occurred during analysis.");
      setBatchProgress(prev => ({
        ...prev,
        status: 'error',
        message: err.message || "Analysis failed"
      }));
    } finally {
      setIsLoading(false);
    }
  };

  // --- Settings Handlers ---
  const handleDiameterChange = (valueAsString: string, valueAsNumber: number) => {
    setSettings(prev => ({ ...prev, cellpose: { ...prev.cellpose, diameter: valueAsNumber } }));
  };

  const handleMagnificationChange = (valueAsString: string, valueAsNumber: number) => {
    setSettings(prev => ({ ...prev, calibration: { ...prev.calibration, magnification: valueAsNumber } }));
  };
    
  const handlePixelSizeChange = (valueAsString: string, valueAsNumber: number) => {
    setSettings(prev => ({ ...prev, calibration: { ...prev.calibration, pixelSize: valueAsNumber } }));
  };

  // Handlers for Filtering settings
  const handleFilteringChange = (field: keyof FilteringSettings, value: number) => {
     setSettings(prev => ({ 
       ...prev, 
       filtering: { ...prev.filtering, [field]: value } 
     }));
  };

  // Create debounced version of the dark area processing
  const processImageWithDelay = useCallback(
    debounce(async () => {
      if (imageContainerRef.current && selectedImageId) {
        const selectedImage = uploadedImages.find(img => img.id === selectedImageId);
        if (selectedImage) {
          const tempImg = document.createElement('img');
          tempImg.src = selectedImage.previewUrl;
          
          await new Promise((resolve) => {
            tempImg.onload = resolve;
            tempImg.onerror = resolve; // Handle load errors gracefully
          });

          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          
          if (ctx) {
            canvas.width = tempImg.naturalWidth;
            canvas.height = tempImg.naturalHeight;
            ctx.drawImage(tempImg, 0, 0);
            
            // Apply current settings
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            
            // Apply dark area enhancement
            const threshold = settings.darkAreaEnhancement.threshold / 100;
            const strength = settings.darkAreaEnhancement.strength;
            
            for (let i = 0; i < data.length; i += 4) {
              const brightness = (data[i] + data[i + 1] + data[i + 2]) / (255 * 3);
              
              if (brightness < threshold) {
                const factor = 1 + strength * (1 - brightness / threshold);
                data[i] = Math.min(255, data[i] * factor);
                data[i + 1] = Math.min(255, data[i + 1] * factor);
                data[i + 2] = Math.min(255, data[i + 2] * factor);
              }
            }
            
            ctx.putImageData(imageData, 0, 0);
            setDebugImage(canvas.toDataURL('image/jpeg', 0.9));
            onOpen();
          }
        }
      }
    }, 200),
    [selectedImageId, settings, uploadedImages, onOpen]
  );

  // Update the handler to use the debounced version
  // Removed duplicate declaration of handleDarkEnhancementChange

  // --- End Settings Handlers ---

  // Helper function to format numbers
  const formatNumber = (num: number, precision: number = 2) => {
    return num.toLocaleString(undefined, { 
      minimumFractionDigits: precision,
      maximumFractionDigits: precision 
    });
  };

  // Helper to get quality score color
  const getQualityScoreColor = (score: number) => {
    if (score >= 0.8) return "green";
    if (score >= 0.6) return "yellow";
    return "red";
  };

  // --- Correction Handlers --- 
  const handleToggleEdit = () => {
    if (isEditingDetections) {
      // If turning off editing, reset temporary changes
      handleCancelCorrections(); 
    }
    setIsEditingDetections(!isEditingDetections);
  };

  const handleCancelCorrections = () => {
    setRemovedDetectionIds(new Set());
    setAddedDetectionPoints([]);
    setIsEditingDetections(false);
  };

  const handleImageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!isEditingDetections || !imageContainerRef.current) return;

    const rect = imageContainerRef.current.getBoundingClientRect();
    // Calculate click relative to the image container (0-1 range)
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;

    // Basic boundary check
    if (x < 0 || x > 1 || y < 0 || y > 1) return; 

    // Check if the click was on an existing box (to avoid adding when clicking a box)
    // This requires knowing the box positions relative to the container
    // For simplicity, we might skip this check initially or assume clicks far from boxes are adds
    // TODO: Add logic to check if click is within any bounding box

    // Add a new point
    setAddedDetectionPoints(prev => [...prev, { x, y, id: `added-${Date.now()}` }]);
  };

  const handleBoxClick = (event: React.MouseEvent<SVGElement>, detectionId: string) => {
    if (!isEditingDetections) return;
    event.stopPropagation(); // Prevent triggering handleImageClick

    setRemovedDetectionIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(detectionId)) {
        newSet.delete(detectionId);
      } else {
        newSet.add(detectionId);
      }
      return newSet;
    });
  };
  // --- End Correction Handlers ---

  // --- Update Save Result Logic --- 
  const handleSaveResult = async () => {
    if (!analysisResult || !selectedImageId) return;

    const selectedImage = uploadedImages.find(img => img.id === selectedImageId);
    if (!selectedImage) return;

    let resultToSaveData: AnalysisResult = analysisResult; // Start with original
    let finalSettings = settings;

    // If editing, create the corrected result object
    if (isEditingDetections && (removedDetectionIds.size > 0 || addedDetectionPoints.length > 0)) {
      const originalDetections = analysisResult.detections || [];
      
      // Filter out removed detections
      const correctedDetections = originalDetections.filter(det => 
          !removedDetectionIds.has(det.id.toString()) // Ensure ID is string if needed
      );

      // Calculate corrected count
      const correctedCount = correctedDetections.length + addedDetectionPoints.length;

      // Recalculate density (basic recalculation)
      const imageAreaMm2 = analysisResult.density.image_area_mm2 || 0;
      const correctedDensityPerMm2 = imageAreaMm2 > 0 ? correctedCount / imageAreaMm2 : 0;
      
      // Note: Avg/Std Area are harder to update without full info for added points
      // For now, keep original avg/std or set to null/0?
      // Let's keep original for simplicity, acknowledging it's based on pre-correction data.
      const correctedDensity: DensityMetrics = {
        ...analysisResult.density,
        count: correctedCount,
        density_per_mm2: correctedDensityPerMm2,
        // average_area: recalculated_avg_area, // Requires more info
        // std_area: recalculated_std_area,     // Requires more info
      };

      // Create a new result object with corrections
      // We don't store added points details here, only count adjustments
      resultToSaveData = {
        ...analysisResult,
        detections: correctedDetections, // Only contains original, non-removed detections
        density: correctedDensity,
        // Potentially add a flag indicating correction
        // corrected: true, 
      };

      // Maybe also save the correction info itself?
      // finalSettings = { ...settings, corrections: { removedIds: Array.from(removedDetectionIds), addedPoints: addedDetectionPoints } };
    }

    // Prepare the final SavedResult object for the backend
    const finalSavedResult: SavedResult = {
      id: `saved-${Date.now()}`, // Generate new ID for saved entry
      timestamp: new Date().toISOString(),
      imageId: selectedImageId,
      imageName: selectedImage.file.name,
      settings: finalSettings, // Use original or potentially modified settings
      result: resultToSaveData // Use original or corrected result data
    };

    setIsLoading(true); // Indicate saving process
    setError(null);
    try {
      const backendUrl = process.env.NEXT_PUBLIC_PYTHON_API_URL || 'http://127.0.0.1:8000';
      const response = await fetch(`${backendUrl}/save-result`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(finalSavedResult),
      });

      if (!response.ok) {
        throw new Error('Failed to save result');
      }

      // Add to local list of saved results (optional, if displaying saved)
      setSavedResults(prev => [...prev, finalSavedResult]);
      
      // Reset editing state after successful save
      handleCancelCorrections(); 

    } catch (err: any) {
      setError(err.message || 'Failed to save analysis result');
    } finally {
      setIsLoading(false);
    }
  };
  // --- End Update Save Result Logic ---

  // Function to export results
  const handleExport = async (format: ExportFormat['type']) => {
    // Load saved results from backend or use local state if no backend persistence
    // For now, assume local state is the source of truth for export
    if (savedResults.length === 0) {
      setError("No saved results to export.");
      return;
    }

    setError(null); // Clear previous errors
    
    try {
      const backendUrl = process.env.NEXT_PUBLIC_PYTHON_API_URL || 'http://127.0.0.1:8000';
      const response = await fetch(`${backendUrl}/export-results`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        // Send only the format, backend reads from its storage
        body: JSON.stringify({
          format
          // results: savedResults // Remove sending results from frontend
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ detail: 'Export failed' }));
        throw new Error(errorData.detail || 'Failed to export results');
      }

      // Get the blob from response
      const blob = await response.blob();
      
      // Create download link
      const filename = `stomata-analysis-${new Date().toISOString().split('T')[0]}.${format}`;
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      console.error("Export error:", err);
      setError(err.message || 'Failed to export results');
    }
  };

  // Render saved results table
  const renderSavedResults = () => {
    if (savedResults.length === 0) return null;

    return (
      <Box mt={4}>
        <Heading size="md" mb={4}>Saved Results</Heading>
        <TableContainer>
          <Table variant="simple" size="sm">
            <Thead>
              <Tr>
                <Th>Timestamp</Th>
                <Th>Image</Th>
                <Th>Count</Th>
                <Th>Density</Th>
                <Th>Quality</Th>
                <Th>Actions</Th>
              </Tr>
            </Thead>
            <Tbody>
              {savedResults.map((saved) => (
                <Tr key={saved.id}>
                  <Td>{new Date(saved.timestamp).toLocaleString()}</Td>
                  <Td>{saved.imageName}</Td>
                  <Td>{saved.result.density.count}</Td>
                  <Td>{saved.result.density.density_per_mm2.toFixed(2)} /mm²</Td>
                  <Td>
                    <HStack spacing={2}>
                      <Badge 
                        colorScheme={getQualityScoreColor(saved.result.quality_scores.focus)}
                        title="Focus Score"
                      >
                        F: {saved.result.quality_scores.focus.toFixed(2)}
                      </Badge>
                      <Badge 
                        colorScheme={getQualityScoreColor(saved.result.quality_scores.contrast)}
                        title="Contrast Score"
                      >
                        C: {saved.result.quality_scores.contrast.toFixed(2)}
                      </Badge>
                    </HStack>
                  </Td>
                  <Td>
                    <IconButton
                      aria-label="Delete result"
                      icon={<DeleteIcon />}
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSavedResults(prev => prev.filter(r => r.id !== saved.id));
                      }}
                    />
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </TableContainer>
      </Box>
    );
  };

  // Enhance the results section to include save and export buttons
  const renderResultActions = () => {
    if (!analysisResult) return null;

    return (
      <ButtonGroup spacing={4} mt={4}>
        <Button
          leftIcon={<AddIcon />}
          onClick={handleSaveResult}
          colorScheme="green"
          size="sm"
        >
          Save Result
        </Button>

        <Menu>
          <MenuButton as={Button} rightIcon={<ChevronDownIcon />} size="sm">
            Export Results
          </MenuButton>
          <MenuList>
            {exportFormats.map(format => (
              <MenuItem
                key={format.type}
                icon={<DownloadIcon />}
                onClick={() => handleExport(format.type)}
              >
                Export as {format.label}
              </MenuItem>
            ))}
          </MenuList>
        </Menu>
      </ButtonGroup>
    );
  };

  // Render the results section
  const renderResults = () => {
    if (!analysisResult || isLoading) return null;

    const originalCount = analysisResult?.density?.count ?? 0;
    const correctedCount = isEditingDetections 
      ? originalCount - removedDetectionIds.size + addedDetectionPoints.length
      : originalCount;
      
    // Calculate corrected density for display
    const imageAreaMm2 = analysisResult?.density?.image_area_mm2 ?? 0;
    const displayDensity = imageAreaMm2 > 0 ? correctedCount / imageAreaMm2 : 0;

    return (
      <Box p={5} shadow="md" borderWidth="1px" borderRadius="md">
        <Flex justify="space-between" align="center" mb={4}>
          <Heading as="h2" size="lg">3. Analysis Results</Heading>
          {/* Conditionally show Save/Export or Edit Actions */}
          {isEditingDetections ? (
            <ButtonGroup size="sm">
              <Button colorScheme="green" onClick={handleSaveResult} leftIcon={<CheckIcon />}>
                Save Corrections
              </Button>
              <Button onClick={handleCancelCorrections} leftIcon={<CloseIcon />}>
                Cancel
              </Button>
            </ButtonGroup>
          ) : (
            renderResultActions() // Original Save/Export buttons
          )}
        </Flex>
        
        <Tabs isFitted variant="enclosed" colorScheme="blue">
          <TabList mb="1em">
            <Tab>Summary</Tab>
            <Tab>Visualizations</Tab>
          </TabList>

          <TabPanels>
            {/* Summary Panel - Display Corrected Count/Density */}
            <TabPanel>
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
                {/* Density Metrics */}
                <Box>
                  <Heading size="md" mb={4}>Detection Metrics</Heading>
                  <Stack spacing={4}>
                    <Stat>
                      <StatLabel>Total Stomata Count{isEditingDetections ? ' (Corrected)' : ''}</StatLabel>
                      <StatNumber>{correctedCount}</StatNumber>
                      {isEditingDetections && <StatHelpText>Original: {originalCount}</StatHelpText>}
                    </Stat>
                    
                    <Stat>
                      <StatLabel>Density{isEditingDetections ? ' (Corrected)' : ''}</StatLabel>
                      <StatNumber>{formatNumber(displayDensity)} /mm²</StatNumber>
                      <StatHelpText>
                        Image Area: {formatNumber(imageAreaMm2)} mm²
                      </StatHelpText>
                    </Stat>

                    <Stat>
                      <StatLabel>Average Area</StatLabel>
                      <StatNumber>{formatNumber(analysisResult.density.average_area)} px²</StatNumber>
                      <StatHelpText>
                        Standard Deviation: ±{formatNumber(analysisResult.density.std_area)} px²
                      </StatHelpText>
                    </Stat>
                  </Stack>
                </Box>

                {/* Quality Scores */}
                <Box>
                  <Heading size="md" mb={4}>Image Quality</Heading>
                  <Stack spacing={4}>
                    <Stat>
                      <StatLabel>Focus Score</StatLabel>
                      <Flex align="center" mt={2}>
                        <StatNumber>{formatNumber(analysisResult.quality_scores.focus, 3)}</StatNumber>
                        <Badge 
                          ml={2} 
                          colorScheme={getQualityScoreColor(analysisResult.quality_scores.focus)}
                        >
                          {analysisResult.quality_scores.focus >= 0.8 ? "Good" : 
                           analysisResult.quality_scores.focus >= 0.6 ? "Fair" : "Poor"}
                        </Badge>
                      </Flex>
                      <StatHelpText>
                        Measures image sharpness and clarity
                      </StatHelpText>
                    </Stat>

                    <Stat>
                      <StatLabel>Contrast Score</StatLabel>
                      <Flex align="center" mt={2}>
                        <StatNumber>{formatNumber(analysisResult.quality_scores.contrast, 3)}</StatNumber>
                        <Badge 
                          ml={2} 
                          colorScheme={getQualityScoreColor(analysisResult.quality_scores.contrast)}
                        >
                          {analysisResult.quality_scores.contrast >= 0.8 ? "Good" : 
                           analysisResult.quality_scores.contrast >= 0.6 ? "Fair" : "Poor"}
                        </Badge>
                      </Flex>
                      <StatHelpText>
                        Measures distinction between stomata and background
                      </StatHelpText>
                    </Stat>
                  </Stack>
                </Box>
              </SimpleGrid>
            </TabPanel>

            {/* Visualizations Panel - Add Editing UI */}
            <TabPanel>
              <VStack spacing={4} align="stretch">
                {/* Visualization Controls */}
                <Box mb={4}>
                  <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                    <FormControl display="flex" alignItems="center">
                      <FormLabel htmlFor="show-boxes" mb="0">
                        Show Detections
                      </FormLabel>
                      <Switch
                        id="show-boxes"
                        isChecked={visualizationState.showBoxes}
                        onChange={(e) => setVisualizationState(prev => ({
                          ...prev,
                          showBoxes: e.target.checked
                        }))}
                      />
                    </FormControl>

                    <FormControl display="flex" alignItems="center">
                      <FormLabel htmlFor="show-mask" mb="0">
                        Show Masks
                      </FormLabel>
                      <Switch
                        id="show-mask"
                        isChecked={visualizationState.showMask}
                        onChange={(e) => setVisualizationState(prev => ({
                          ...prev,
                          showMask: e.target.checked
                        }))}
                      />
                    </FormControl>

                    <FormControl>
                      <FormLabel htmlFor="overlay-opacity" mb="0">
                        Overlay Opacity
                      </FormLabel>
                      <Slider
                        id="overlay-opacity"
                        min={0}
                        max={1}
                        step={0.1}
                        value={visualizationState.opacity}
                        onChange={(value) => setVisualizationState(prev => ({
                          ...prev,
                          opacity: value
                        }))}
                      >
                        <SliderTrack>
                          <SliderFilledTrack />
                        </SliderTrack>
                        <SliderThumb />
                      </Slider>
                    </FormControl>
                  </SimpleGrid>
                </Box>

                {/* --- Edit Toggle --- */} 
                <Flex justify="flex-end">
                   <FormControl display="flex" alignItems="center" w="auto">
                     <FormLabel htmlFor="edit-detections" mb="0">
                       Edit Detections
                     </FormLabel>
                     <Switch 
                       id="edit-detections"
                       isChecked={isEditingDetections}
                       onChange={handleToggleEdit}
                       isDisabled={!analysisResult} // Disable if no results
                     />
                   </FormControl>
                </Flex>
                {/* ----------------- */}

                {/* Image Display with Interactive Overlay */}
                <Box 
                  ref={imageContainerRef} 
                  position="relative" 
                  width="100%" 
                  cursor={isEditingDetections ? 'crosshair' : 'default'}
                  onClick={handleImageClick} // Add click handler to the container
                  overflow="hidden" // Ensure SVG overlays fit
                >
                  {/* Base Image */}
                  <Image
                    src={uploadedImages.find(img => img.id === selectedImageId)?.previewUrl}
                    alt="Original"
                    width="100%"
                    maxH="600px"
                    objectFit="contain"
                    opacity={isEditingDetections ? 0.8 : 1} // Dim base image slightly when editing
                  />

                  {/* --- Interactive SVG Overlay --- */} 
                  {analysisResult && (
                    <Box 
                      position="absolute" 
                      top={0} left={0} 
                      width="100%" height="100%"
                      pointerEvents={isEditingDetections ? 'auto' : 'none'} // Only allow clicks when editing
                    >
                      <svg width="100%" height="100%" viewBox={`0 0 ${imageContainerRef.current?.clientWidth || 1000} ${imageContainerRef.current?.clientHeight || 1000}`} preserveAspectRatio="xMidYMid meet">
                        {/* Render Original Boxes */} 
                        {(visualizationState.showBoxes && analysisResult.visualizations.boxes_overlay) && (
                            analysisResult.detections?.map(det => {
                                if (!det.bbox) return null;
                                const [x1, y1, x2, y2] = det.bbox;
                                const width = x2 - x1;
                                const height = y2 - y1;
                                const isRemoved = removedDetectionIds.has(det.id.toString());
                                
                                // Need to scale bbox coords if SVG viewbox != original image dims
                                // Assuming for now they match, otherwise scaling needed here
                                
                                return (
                                  <rect
                                    key={det.id}
                                    x={x1}
                                    y={y1}
                                    width={width}
                                    height={height}
                                    fill={isRemoved ? "rgba(255,0,0,0.3)" : "none"}
                                    stroke={isRemoved ? "red" : "lime"}
                                    strokeWidth={2}
                                    opacity={visualizationState.opacity}
                                    onClick={(e) => handleBoxClick(e, det.id.toString())}
                                    cursor={isEditingDetections ? 'pointer' : 'default'}
                                    pointerEvents="all" // Ensure rect receives clicks
                                  />
                                );
                            })
                        )}
                        {/* Render Added Points */} 
                        {isEditingDetections && addedDetectionPoints.map(point => {
                          // Convert relative coords (0-1) to SVG coords
                          const svgX = point.x * (imageContainerRef.current?.clientWidth || 0);
                          const svgY = point.y * (imageContainerRef.current?.clientHeight || 0);
                          return (
                            <circle
                              key={point.id}
                              cx={svgX}
                              cy={svgY}
                              r={5}
                              fill="rgba(0, 255, 0, 0.7)"
                              stroke="white"
                              strokeWidth={1}
                              pointerEvents="none"
                            />
                          );
                        })}
                      </svg>
                    </Box>
                  )}
                  {/* --- End Interactive Overlay --- */}
                  
                  {/* Non-interactive Mask Overlay (keep original logic) */} 
                  {visualizationState.showMask && analysisResult?.visualizations?.mask_overlay && (
                     <Image
                       src={`data:image/png;base64,${analysisResult.visualizations.mask_overlay}`}
                       alt="Mask Overlay"
                       position="absolute"
                       top={0}
                       left={0}
                       width="100%"
                       height="100%"
                       objectFit="contain"
                       opacity={visualizationState.opacity * (isEditingDetections ? 0.5 : 1)}
                       pointerEvents="none"
                     />
                   )}
                   
                </Box>
              </VStack>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </Box>
    );
  };

  // Replace the existing analysis button section with this enhanced version
  const renderAnalysisButtons = () => {
    const isProcessing = batchProgress.status === 'processing';
    const hasImages = uploadedImages.length > 0;
    const hasSelectedImage = selectedImageId != null;
    
    return (
      <Box textAlign="center">
        <VStack spacing={4} align="center">
          <ButtonGroup spacing={4}>
            <Button
              colorScheme="blue"
              size="lg"
              onClick={() => handleAnalyze(false)}
              isDisabled={!hasSelectedImage || isProcessing}
              leftIcon={isProcessing ? <Spinner size="sm" /> : undefined}
            >
              {isProcessing ? 'Analyzing...' : 'Analyze Selected Image'}
            </Button>

            <Button
              colorScheme="teal"
              size="lg"
              onClick={() => handleAnalyze(true)}
              isDisabled={!hasImages || isProcessing}
              leftIcon={isProcessing ? <Spinner size="sm" /> : <RepeatIcon />}
            >
              {isProcessing ? 'Processing Batch...' : 'Analyze All Images'}
            </Button>
          </ButtonGroup>

          {/* Progress Indicator */}
          {isProcessing && (
            <Box w="100%" maxW="600px">
              <Progress 
                value={(batchProgress.currentImageIndex / uploadedImages.length) * 100}
                size="sm"
                colorScheme="blue"
                hasStripe
                isAnimated
              />
              <Text mt={2} color="gray.600" fontSize="sm">
                {batchProgress.message}
              </Text>
            </Box>
          )}

          {/* Success/Error Messages */}
          {batchProgress.status === 'success' && (
            <Alert status="success" borderRadius="md">
              <AlertIcon />
              {batchProgress.message}
            </Alert>
          )}
        </VStack>
      </Box>
    );
  };

  // Render batch progress table
  const renderBatchProgress = () => {
    if (batchProgress.status === 'idle') return null;

    return (
      <Box mt={4}>
        <Heading size="md" mb={4}>Processing Progress</Heading>
        <TableContainer>
          <Table variant="simple">
            <Thead>
              <Tr>
                <Th>Image</Th>
                <Th>Status</Th>
                <Th>Progress</Th>
                <Th>Time</Th>
              </Tr>
            </Thead>
            <Tbody>
              {batchProgress.images.map((img) => {
                const completedTiles = img.tiles.filter(t => t.status === 'success').length;
                const progressPercent = (completedTiles / img.tiles.length) * 100;
                const duration = img.endTime && img.startTime 
                  ? ((img.endTime - img.startTime) / 1000).toFixed(1)
                  : null;

                return (
                  <Tr key={img.imageId}>
                    <Td>{img.fileName}</Td>
                    <Td>
                      <Badge
                        colorScheme={
                          img.status === 'success' ? 'green' :
                          img.status === 'error' ? 'red' :
                          img.status === 'processing' ? 'blue' :
                          'gray'
                        }
                      >
                        {img.status}
                      </Badge>
                    </Td>
                    <Td>
                      <Box>
                        <Progress
                          value={progressPercent}
                          size="sm"
                          colorScheme={img.status === 'error' ? 'red' : 'blue'}
                          hasStripe={img.status === 'processing'}
                          isAnimated={img.status === 'processing'}
                        />
                        <Text fontSize="sm" mt={1}>
                          {completedTiles} / {img.tiles.length} tiles
                        </Text>
                      </Box>
                    </Td>
                    <Td>
                      {duration ? `${duration}s` : '-'}
                    </Td>
                  </Tr>
                );
              })}
            </Tbody>
          </Table>
        </TableContainer>

        {/* Overall Status */}
        <Alert 
          status={batchProgress.status === 'success' ? 'success' : 
                 batchProgress.status === 'error' ? 'error' : 
                 'info'} 
          mt={4}
        >
          <AlertIcon />
          {batchProgress.message}
        </Alert>
      </Box>
    );
  };

  // Function to apply settings dynamically to the displayed image
  const applyDynamicImageAdjustments = () => {
    if (!imageContainerRef.current || !selectedImageId) return;

    const imageElement = imageContainerRef.current.querySelector('img');
    if (imageElement) {
      const { threshold, strength } = settings.darkAreaEnhancement;
      imageElement.style.filter = settings.darkAreaEnhancement.enabled
        ? `brightness(${1 + strength}) contrast(${1 + threshold / 100})`
        : 'none';
    }
  };

  // Reprocess the image when settings change
  useEffect(() => {
    if (settings.darkAreaEnhancement.enabled) {
      applyDynamicImageAdjustments();
    }
  }, [settings.darkAreaEnhancement]); // React to changes in dark area enhancement settings

  const renderDebugDialog = () => (
    <Modal isOpen={isOpen} onClose={onClose} size="xl">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Debug: Image Processing</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <VStack spacing={4}>
            <Text>Current Settings:</Text>
            <Code>
              {JSON.stringify(settings.darkAreaEnhancement, null, 2)}
            </Code>
            {debugImage && (
              <Image 
                src={debugImage} 
                alt="Debug preview"
                maxH="400px"
                objectFit="contain"
              />
            )}
          </VStack>
        </ModalBody>
        <ModalFooter>
          <Button onClick={onClose}>Close</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );

  // Add new ref for canvas
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const originalImageRef = useRef<HTMLImageElement | null>(null);

  // Add function to process image with current settings
  const processImage = useCallback(() => {
    if (!canvasRef.current || !selectedImageId) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Get the selected image
    const selectedImage = uploadedImages.find(img => img.id === selectedImageId);
    if (!selectedImage) return;

    // Create new image if not cached
    if (!originalImageRef.current) {
      const img = document.createElement('img') as HTMLImageElement;
      img.src = selectedImage.previewUrl;
      img.onload = () => {
        originalImageRef.current = img;
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        applyImageProcessing(ctx, img);
      };
    } else {
      applyImageProcessing(ctx, originalImageRef.current);
    }
  }, [selectedImageId, settings, uploadedImages]);

  // Function to apply image processing
  const applyImageProcessing = (ctx: CanvasRenderingContext2D, img: HTMLImageElement) => {
    // Draw original image
    ctx.drawImage(img, 0, 0);

    if (settings.darkAreaEnhancement.enabled) {
      // Get image data
      const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
      const data = imageData.data;

      // Apply dark area enhancement
      const threshold = settings.darkAreaEnhancement.threshold / 100;
      const strength = settings.darkAreaEnhancement.strength;

      for (let i = 0; i < data.length; i += 4) {
        // Calculate pixel brightness (0-1)
        const brightness = (data[i] + data[i + 1] + data[i + 2]) / (255 * 3);

        if (brightness < threshold) {
          // Enhance dark areas
          const factor = 1 + strength * (1 - brightness / threshold);
          data[i] = Math.min(255, data[i] * factor);     // R
          data[i + 1] = Math.min(255, data[i + 1] * factor); // G
          data[i + 2] = Math.min(255, data[i + 2] * factor); // B
        }
      }

      // Put processed image back
      ctx.putImageData(imageData, 0, 0);
    }

    // Update debug image
    setDebugImage(ctx.canvas.toDataURL('image/jpeg', 0.9));
  };

  // Update handler to trigger processing
  const handleDarkEnhancementChange = (field: keyof DarkAreaEnhancementSettings, value: number | boolean) => {
    setSettings(prev => ({ 
      ...prev, 
      darkAreaEnhancement: { ...prev.darkAreaEnhancement, [field]: value } 
    }));
    processImage();
  };

  // Process image when settings or selected image changes
  useEffect(() => {
    processImage();
  }, [processImage, settings.darkAreaEnhancement]);

  // Add preprocessing settings
  const [preprocessingSettings, setPreprocessingSettings] = useState<PreprocessingSettings>({
    stomataDiameter: 30,
    brightness: 0,
    contrast: 0,
    blur: 0,
    resize: 100,
    sharpness: 0,
    noiseReduction: {
      enabled: false,
      strength: 0.5
    },
    edgeEnhancement: {
      enabled: false,
      strength: 0.5
    }
  });

  const [processedImageUrl, setProcessedImageUrl] = useState<string | null>(null);

  // Add image processing function
  const processPreview = useCallback(() => {
    if (!selectedImageId) return;

    const selectedImage = uploadedImages.find(img => img.id === selectedImageId);
    if (!selectedImage) return;

    console.log('Updating preview with settings:', preprocessingSettings);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = document.createElement('img') as HTMLImageElement;
    img.onload = () => {
      // Set canvas size
      const scale = preprocessingSettings.resize / 100;
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;

      // Draw image with current scale
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // Get image data
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      // Apply brightness and contrast
      for (let i = 0; i < data.length; i += 4) {
        // Brightness
        const brightness = preprocessingSettings.brightness * 2.55; // Convert to 0-255 range
        data[i] = Math.min(255, Math.max(0, data[i] + brightness));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + brightness));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + brightness));

        // Contrast
        const contrast = (preprocessingSettings.contrast + 100) / 100;
        data[i] = Math.min(255, Math.max(0, ((data[i] - 128) * contrast) + 128));
        data[i + 1] = Math.min(255, Math.max(0, ((data[i + 1] - 128) * contrast) + 128));
        data[i + 2] = Math.min(255, Math.max(0, ((data[i + 2] - 128) * contrast) + 128));
      }

      // Apply blur if needed
      if (preprocessingSettings.blur > 0) {
        // Simple box blur implementation
        const blurRadius = Math.ceil(preprocessingSettings.blur * 0.1);
        // ... blur implementation
      }

      // Apply sharpness if needed
      if (preprocessingSettings.sharpness > 0) {
        // Unsharp masking implementation
        // ... sharpness implementation
      }

      // Apply noise reduction if enabled
      if (preprocessingSettings.noiseReduction.enabled) {
        // Median filter implementation
        // ... noise reduction implementation
      }

      // Apply edge enhancement if enabled
      if (preprocessingSettings.edgeEnhancement.enabled) {
        // Sobel filter implementation
        // ... edge enhancement implementation
      }

      ctx.putImageData(imageData, 0, 0);
      const url = canvas.toDataURL('image/jpeg', 0.9);
      setProcessedImageUrl(url);
      
      console.log('Preview updated with new settings');
      console.log('Preview URL generated');
    };

    img.src = selectedImage.previewUrl;
  }, [selectedImageId, uploadedImages, preprocessingSettings]);

  // Update preprocessing settings
  const handlePreprocessingChange = (
    field: keyof PreprocessingSettings,
    value: number | boolean | { enabled: boolean; strength: number }
  ) => {
    console.log('Setting change:', {
      section: 'settings',
      field,
      value
    });
    
    setPreprocessingSettings(prev => ({
      ...prev,
      [field]: value
    }));
  };

  // Process image when settings change
  useEffect(() => {
    processPreview();
  }, [processPreview, preprocessingSettings]);

  // Add to the render section where the image preview is shown
  const renderImagePreview = () => (
    <SimpleGrid columns={2} spacing={4}>
      {/* Original Image */}
      <Box>
        <Text mb={2}>Original Image</Text>
        <Image
          src={uploadedImages.find(img => img.id === selectedImageId)?.previewUrl}
          alt="Original"
          maxH="400px"
          objectFit="contain"
        />
      </Box>

      {/* Processed Image */}
      <Box>
        <Text mb={2}>Processed Preview</Text>
        <Image
          src={processedImageUrl || ''}
          alt="Processed"
          maxH="400px"
          objectFit="contain"
        />
      </Box>
    </SimpleGrid>
  );

  // Add preprocessing controls section
  const renderPreprocessingControls = () => (
    <Box>
      <Heading size="md" mb={4}>Image Preprocessing</Heading>
      <SimpleGrid columns={2} spacing={4}>
        <FormControl>
          <FormLabel>Stomata Diameter (μm)</FormLabel>
          <NumberInput
            value={preprocessingSettings.stomataDiameter}
            onChange={(_, val) => handlePreprocessingChange('stomataDiameter', val)}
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

        {/* Add other controls similarly */}
        {/* ...rest of the preprocessing controls... */}
      </SimpleGrid>
    </Box>
  );

  return (
    <Container maxW="container.xl" py={8}>
      {/* Add hidden canvas for processing */}
      <canvas
        ref={canvasRef}
        style={{ display: 'none' }}
      />
      
      <VStack spacing={8} align="stretch">
        <Heading as="h1" size="xl">Barley Stomata Analysis</Heading>

        {/* Section 1: Upload and Gallery */}
        <Box p={5} shadow="md" borderWidth="1px" borderRadius="md">
          <Heading as="h2" size="lg" mb={4}>1. Image Gallery</Heading>
          
          {/* Guidance Text */}
          <Alert status="info" variant="subtle" borderRadius="md" mb={4}>
            <AlertIcon />
            For best results, please upload images taken at a consistent magnification and ensure calibration settings are accurate.
          </Alert>
          
          {/* Upload Button */}
          <FormControl>
            <Button
              as="label"
              htmlFor="image-upload"
              cursor="pointer"
              leftIcon={<AddIcon />}
              colorScheme="blue"
              mb={4}
            >
              Add Images
              <Input
                id="image-upload"
                type="file"
                accept="image/*"
                multiple
                onChange={handleFileChange}
                display="none"
              />
            </Button>
          </FormControl>

          {/* Image Gallery Grid */}
          {uploadedImages.length > 0 ? (
            <Grid templateColumns="repeat(auto-fill, minmax(200px, 1fr))" gap={4}>
              {uploadedImages.map((img) => (
                <Box
                  key={img.id}
                  position="relative"
                  cursor="pointer"
                  onClick={() => handleImageSelect(img.id)}
                  borderWidth={2}
                  borderColor={selectedImageId === img.id ? "blue.500" : "transparent"}
                  borderRadius="md"
                  transition="all 0.2s"
                  _hover={{ shadow: "md" }}
                >
                  <AspectRatio ratio={1}>
                    <Image
                      src={img.previewUrl}
                      alt={`Upload ${img.file.name}`}
                      objectFit="cover"
                      borderRadius="md"
                    />
                  </AspectRatio>
                  <IconButton
                    aria-label="Delete image"
                    icon={<DeleteIcon />}
                    size="sm"
                    position="absolute"
                    top={2}
                    right={2}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleImageDelete(img.id);
                    }}
                  />
                  {selectedImageId === img.id && (
                    <Text
                      position="absolute"
                      bottom={0}
                      left={0}
                      right={0}
                      bg="blackAlpha.600"
                      color="white"
                      fontSize="sm"
                      p={1}
                      textAlign="center"
                      borderBottomRadius="md"
                    >
                      Selected
                    </Text>
                  )}
                </Box>
              ))}
            </Grid>
          ) : (
            <Box
              borderWidth={2}
              borderStyle="dashed"
              borderRadius="md"
              p={8}
              textAlign="center"
              color="gray.500"
            >
              <Text>Drag and drop images here or click "Add Images" to begin</Text>
            </Box>
          )}
        </Box>

        {/* Section 2: Settings */}
        <Box p={5} shadow="md" borderWidth="1px" borderRadius="md">
          <Heading as="h2" size="lg" mb={4}>2. Configure Settings</Heading>
          <VStack spacing={6} align="stretch">
            
            {/* --- Cellpose & Calibration --- */}
            <Box>
                <Heading size="md" mb={3}>Segmentation & Calibration</Heading>
                {/* Guidance Text */}
                <Text fontSize="sm" color="gray.600" mb={4}>
                  Accurate calibration is crucial for physical measurements (density, area µm²). Ensure the Magnification and Pixel Size match your image acquisition setup. The Cellpose Diameter depends heavily on the image scale.
                </Text>
                <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                    <FormControl>
                       <Flex align="center">
                           <FormLabel htmlFor='diameter'>Cellpose: Expected Diameter</FormLabel>
                           <Tooltip label='The expected diameter of stomata in pixels. This helps Cellpose identify objects of the right size. Measure a few stomata in your images to get a good estimate.'>
                              <InfoIcon color="gray.400" ml={2} />
                           </Tooltip>
                       </Flex>
                       <NumberInput 
                           id='diameter' 
                           value={settings.cellpose.diameter} 
                           onChange={handleDiameterChange} 
                           min={5} 
                           max={200} 
                           step={1}
                       >
                           <NumberInputField />
                           <NumberInputStepper><NumberIncrementStepper /><NumberDecrementStepper /></NumberInputStepper>
                       </NumberInput>
                       <Text fontSize="xs" color="gray.500" mt={1}>
                         Ensure this value (in pixels) corresponds to the actual average stomata diameter at the specific image magnification/resolution being analyzed.
                       </Text>
                    </FormControl>
                    <FormControl>
                       <Flex align="center">
                           <FormLabel htmlFor='magnification'>Magnification</FormLabel>
                           <Tooltip label='The microscope objective magnification used (e.g., 40X). This is used for accurate size measurements.'>
                              <InfoIcon color="gray.400" ml={2} />
                           </Tooltip>
                       </Flex>
                        <NumberInput 
                            id='magnification' 
                            value={settings.calibration.magnification} 
                            onChange={handleMagnificationChange} 
                            min={1} 
                            step={1}
                        >
                           <NumberInputField />
                           <NumberInputStepper><NumberIncrementStepper /><NumberDecrementStepper /></NumberInputStepper>
                       </NumberInput>
                    </FormControl>
                    <FormControl>
                       <Flex align="center">
                           <FormLabel htmlFor='pixelSize'>Pixel Size (µm)</FormLabel>
                           <Tooltip label='The size of each pixel in micrometers. This is typically provided by your microscope software or can be calculated using a calibration slide.'>
                              <InfoIcon color="gray.400" ml={2} />
                           </Tooltip>
                       </Flex>
                        <NumberInput 
                            id='pixelSize' 
                            value={settings.calibration.pixelSize} 
                            onChange={handlePixelSizeChange} 
                            min={0.01} 
                            step={0.01} 
                            precision={2}
                        >
                           <NumberInputField />
                           <NumberInputStepper><NumberIncrementStepper /><NumberDecrementStepper /></NumberInputStepper>
                       </NumberInput>
                    </FormControl>
                </SimpleGrid>
            </Box>

            <Divider />

             {/* --- Filtering Thresholds --- */}
             <Box>
                <Heading size="md" mb={3}>Filtering Thresholds</Heading>
                <Text fontSize="sm" color="gray.600" mb={4}>
                    These settings help remove false detections and ensure accurate stomata identification.
                </Text>
                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                     <FormControl>
                        <Flex align="center">
                            <FormLabel htmlFor='min_area'>Minimum Area (px²)</FormLabel>
                            <Tooltip label='The smallest acceptable area for a detected stomata in square pixels. Helps filter out noise and small artifacts.'>
                               <InfoIcon color="gray.400" ml={2} />
                            </Tooltip>
                        </Flex>
                        <NumberInput 
                            id='min_area' 
                            value={settings.filtering.min_area} 
                            onChange={(_, val) => handleFilteringChange('min_area', val)} 
                            min={0} 
                            step={1}
                        >
                           <NumberInputField />
                           <NumberInputStepper><NumberIncrementStepper /><NumberDecrementStepper /></NumberInputStepper>
                        </NumberInput>
                     </FormControl>
                     <FormControl>
                        <Flex align="center">
                            <FormLabel htmlFor='max_area'>Maximum Area (px²)</FormLabel>
                            <Tooltip label='The largest acceptable area for a detected stomata. Helps filter out merged detections or other large artifacts.'>
                               <InfoIcon color="gray.400" ml={2} />
                            </Tooltip>
                        </Flex>
                        <NumberInput 
                            id='max_area' 
                            value={settings.filtering.max_area} 
                            onChange={(_, val) => handleFilteringChange('max_area', val)} 
                            min={settings.filtering.min_area + 1} 
                            step={1}
                        >
                           <NumberInputField />
                           <NumberInputStepper><NumberIncrementStepper /><NumberDecrementStepper /></NumberInputStepper>
                        </NumberInput>
                     </FormControl>
                     <FormControl>
                        <Flex align="center">
                            <FormLabel htmlFor='min_circularity'>Minimum Circularity</FormLabel>
                            <Tooltip label='How circular the detection must be (0-1). Stomata are typically oval-shaped, so this helps filter out irregular shapes. 1.0 is perfectly circular.'>
                               <InfoIcon color="gray.400" ml={2} />
                            </Tooltip>
                        </Flex>
                        <NumberInput 
                            id='min_circularity' 
                            value={settings.filtering.min_circularity} 
                            onChange={(_, val) => handleFilteringChange('min_circularity', val)} 
                            min={0} 
                            max={1} 
                            step={0.05} 
                            precision={2}
                        >
                           <NumberInputField />
                           <NumberInputStepper><NumberIncrementStepper /><NumberDecrementStepper /></NumberInputStepper>
                        </NumberInput>
                     </FormControl>
                     <FormControl>
                        <Flex align="center">
                            <FormLabel htmlFor='min_confidence'>Minimum Confidence</FormLabel>
                            <Tooltip label='The minimum confidence score (0-1) required for a detection to be accepted. Higher values mean stricter detection but may miss some stomata.'>
                               <InfoIcon color="gray.400" ml={2} />
                            </Tooltip>
                        </Flex>
                        <NumberInput 
                            id='min_confidence' 
                            value={settings.filtering.min_confidence} 
                            onChange={(_, val) => handleFilteringChange('min_confidence', val)} 
                            min={0} 
                            max={1} 
                            step={0.05} 
                            precision={2}
                        >
                           <NumberInputField />
                           <NumberInputStepper><NumberIncrementStepper /><NumberDecrementStepper /></NumberInputStepper>
                        </NumberInput>
                     </FormControl>
                </SimpleGrid>
             </Box>

            <Divider />

            {/* --- Dark Area Enhancement --- */}
            <Box>
                 <Flex justify="space-between" align="center" mb={3}>
                    <Heading size="md">Dark Area Enhancement</Heading>
                    <FormControl display='flex' alignItems='center' w="auto">
                        <Tooltip label='Enable this feature to enhance dark areas in the image, making stomata more visible.'>
                            <Flex alignItems='center'>
                                <FormLabel htmlFor='dark-enabled' mb='0' mr={2}>
                                    Enable Enhancement
                                </FormLabel>
                                <Switch 
                                    id='dark-enabled' 
                                    isChecked={settings.darkAreaEnhancement.enabled} 
                                    onChange={(e) => handleDarkEnhancementChange('enabled', e.target.checked)} 
                                />
                            </Flex>
                        </Tooltip>
                    </FormControl>
                 </Flex>
                 <Text fontSize="sm" color="gray.600" mb={4}>
                    Enhance dark regions in the image to improve stomata visibility and detection accuracy.
                 </Text>
                 <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4} opacity={settings.darkAreaEnhancement.enabled ? 1 : 0.4} pointerEvents={settings.darkAreaEnhancement.enabled ? 'auto' : 'none'}>
                     <FormControl>
                        <Flex align="center">
                             <FormLabel htmlFor='dark-threshold' mb="0" mr={2}>Threshold (%)</FormLabel>
                             <Tooltip label='The brightness level below which enhancement is applied. Lower values affect only the darkest areas, while higher values affect more of the image.'>
                                <InfoIcon color="gray.400" />
                             </Tooltip>
                         </Flex>
                         <HStack>
                            <Slider 
                                aria-label='dark-threshold-slider' 
                                value={settings.darkAreaEnhancement.threshold} 
                                onChange={(val) => handleDarkEnhancementChange('threshold', val)} 
                                min={0} 
                                max={100} 
                                step={1} 
                                flex="1"
                                isDisabled={!settings.darkAreaEnhancement.enabled}
                            >
                                <SliderTrack><SliderFilledTrack /></SliderTrack>
                                <SliderThumb />
                            </Slider>
                            <NumberInput 
                                value={settings.darkAreaEnhancement.threshold} 
                                onChange={(_, val) => handleDarkEnhancementChange('threshold', val)}
                                min={0} 
                                max={100} 
                                step={1} 
                                maxW="100px"
                                isDisabled={!settings.darkAreaEnhancement.enabled}
                            >
                               <NumberInputField />
                            </NumberInput>
                         </HStack>
                     </FormControl>
                     <FormControl>
                         <Flex align="center">
                             <FormLabel htmlFor='dark-strength' mb="0" mr={2}>Enhancement Strength</FormLabel>
                             <Tooltip label='How strongly to enhance the dark areas. Higher values create more contrast but may introduce artifacts.'>
                                <InfoIcon color="gray.400" />
                             </Tooltip>
                         </Flex>
                         <HStack>
                             <Slider 
                                aria-label='dark-strength-slider' 
                                value={settings.darkAreaEnhancement.strength} 
                                onChange={(val) => handleDarkEnhancementChange('strength', val)} 
                                min={0} 
                                max={1} 
                                step={0.05} 
                                flex="1"
                                isDisabled={!settings.darkAreaEnhancement.enabled}
                            >
                                <SliderTrack><SliderFilledTrack /></SliderTrack>
                                <SliderThumb />
                            </Slider>
                            <NumberInput 
                                value={settings.darkAreaEnhancement.strength} 
                                onChange={(_, val) => handleDarkEnhancementChange('strength', val)}
                                min={0} 
                                max={1} 
                                step={0.05} 
                                precision={2} 
                                maxW="100px"
                                isDisabled={!settings.darkAreaEnhancement.enabled}
                            >
                               <NumberInputField />
                            </NumberInput>
                         </HStack>
                     </FormControl>
                 </SimpleGrid>
             </Box>

          </VStack>
        </Box>

        {/* Analysis Buttons Section */}
        {renderAnalysisButtons()}

        {/* Batch Progress Section */}
        {renderBatchProgress()}

        {/* Saved Results Section */}
        {renderSavedResults()}

        {/* Error Alert */}
        {error && (
          <Alert status="error" borderRadius="md">
            <AlertIcon />
            {error}
          </Alert>
        )}

        {/* Results Section */}
        {renderResults()}

        {/* Add preprocessing controls before analysis section */}
        {renderPreprocessingControls()}
        {/* Add image preview section */}
        {renderImagePreview()}
      </VStack>
      {renderDebugDialog()}
    </Container>
  );
}