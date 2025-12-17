'use client';

import { Box, Container, Heading, VStack, useToast, Tabs, TabList, TabPanels, Tab, TabPanel, Progress, Text, Button, HStack, Spinner, Center, Select, FormControl, FormLabel, Checkbox, SimpleGrid, Image, Grid, Circle, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalCloseButton, Slider, SliderTrack, SliderFilledTrack, SliderThumb, IconButton, Switch, AlertDialog, AlertDialogBody, AlertDialogFooter, AlertDialogHeader, AlertDialogContent, AlertDialogOverlay, ModalFooter } from '@chakra-ui/react';
import ImageUpload from '@/app/components/ui/ImageUpload';
import { AnalysisResults } from '@/app/components/ui/AnalysisResults';
import { PreprocessingSettings } from '@/app/components/ui/PreprocessingSettings';
import type { PreprocessingSettings as PreprocessingSettingsType } from '@/types/preprocessing';
import { defaultPreprocessingSettings } from '@/types/preprocessing';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { FiArrowLeft, FiCheck, FiLoader, FiDownload, FiUpload, FiSettings, FiGrid, FiRotateCcw, FiMaximize, FiArrowRight } from 'react-icons/fi';
import { InpaintingPreview } from '@/app/components/ui/InpaintingPreview';
import { TilePreview } from '@/app/components/ui/TilePreview';
import { API_ENDPOINTS } from '@/config';
import { HelpTooltip } from '@/app/components/ui/HelpTooltip';
import { HelpContent } from '@/app/components/ui/HelpContent';
import useSessionStorage from '@/app/hooks/useSessionStorage';
import { DirectAnalysisResult, BackendResult } from '@/types/analysis';
import { exportAsCSV, exportForImageJ, exportAnalysisPackage } from '@/app/utils/exportUtils';
import { ModelComparisonView } from '@/app/components/ui/ModelComparisonView';
import dynamic from 'next/dynamic';
import MaskChoice from './components/MaskChoice';
import MaskReviewSection from './components/MaskReviewSection';
import { generateEllipseMaskDataUrl } from './utils/maskUtils';
import { useImageProcessing } from './contexts/ImageProcessingContext'; // ADDED IMPORT

const PolygonMaskModal = dynamic(() => import('@/components/PolygonMaskModal'), { ssr: false });

interface PreprocessingStep {
  name: string;
  description: string;
  image: string;
}

// Define the structure expected BY the AnalysisResults component
interface AnalysisResultsProps {
  results: BackendResult;
  onRetry?: () => void;
  isLoading?: boolean;
}

// --- Mock Available Models --- //
const AVAILABLE_MODELS = [
    { id: 'cellpose_cyto', name: 'Cellpose (Cyto)' },
    { id: 'cellpose_nuclei', name: 'Cellpose (Nuclei)' },
    { id: 'unet_resnet50_v1', name: 'UNet (ResNet50)' },
    { id: 'maskrcnn_v1', name: 'Mask R-CNN' },
];

// --- Helper Functions for Downloads ---

const downloadJson = (data: any, filename: string) => {
  if (!data) return;
  const jsonString = JSON.stringify(data, null, 2); // Pretty print JSON
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link); // Required for Firefox
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url); // Clean up
};

const downloadImageFromBase64 = (base64Data: string | null | undefined, filename: string) => {
  if (!base64Data) return;
  const link = document.createElement('a');
  // Assuming base64 data is JPEG as encoded in Python
  link.href = `data:image/jpeg;base64,${base64Data}`;
  link.download = filename;
  document.body.appendChild(link); // Required for Firefox
  link.click();
  document.body.removeChild(link);
};

// --- State for Split Tiles ---
type MaskType = 'manual' | 'auto' | 'none';
interface SplitTile {
    tileDataUrl: string;
    originalTileDataUrl: string; // Store the original tile image
    maskDataUrl?: string; // Add mask data URL
    coords: { x: number; y: number };
    originalIndex: number;
    selected: boolean;
    id: string; // Unique ID for react key
    manualMask?: string; // data URL for manual mask
    autoMask?: string;   // data URL for auto mask
    selectedMaskType: MaskType;
    split?: 'train' | 'val' | 'test';
    pixelSizeUm?: number; // Optional pixel size in micrometers
}

// Define a unified MaskMethod type
export type MaskMethod =
  | 'threshold'
  | 'adaptive'
  | 'otsu'
  | 'cellpose'
  | 'watershed'
  | 'grabcut'
  | 'multithreshold'
  | 'unet'
  | 'maskrcnn';

export interface MaskSettingsType {
  threshold: number;
  method: MaskMethod;
  invertMask: boolean;
  diameter?: number;
}

interface StageProgress {
  stage: number;
  status: 'pending' | 'in_progress' | 'completed' | 'error';
  message?: string;
}

// Add debounce utility at the top of the file
const debounce = (func: Function, wait: number) => {
  let timeout: NodeJS.Timeout;
  return (...args: any[]) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

export default function Home() {
  const [overlayOpacity, setOverlayOpacity] = useState(0.7);
  // ADDED: Get uploadImages and setCurrentStage from context
  const { 
    uploadImages: uploadImagesToContext, 
    setCurrentStage: setCurrentStageInContext, 
    currentStage: contextCurrentStage // Also get currentStage from context if we plan to use it for navigation logic
  } = useImageProcessing();

   // Add state for training parameters
   const [trainEpochs, setTrainEpochs] = useState(25);
   const [trainBatchSize, setTrainBatchSize] = useState(8);
   const [useCellposePretrained, setUseCellposePretrained] = useState(true);

    // --- Add state for per-tile navigation ---
    const [activeTileIndex, setActiveTileIndex] = useState(0);
   
  const [previewIndex, setPreviewIndex] = useState(0);

  const [featureEngSettings, setFeatureEngSettings] = useState({
    rotation: 0,
    flip: false,
    contrast: 1.0,
    brightness: 0,
    scale: 1.0,
    noise: 0.0,
  });
  const [augPreview, setAugPreview] = useState<string | null>(null);

  // At the top of Home component:
  const [splitAssignments, setSplitAssignments] = useState<{id: string, split: 'train' | 'val' | 'test'}[]>([]);
  const [originalSelectedTiles, setOriginalSelectedTiles] = useState<SplitTile[]>([]); // ENSURE THIS LINE IS ADDED
  
  // Add state for image restoration
  const [selectedRestorationMethod, setSelectedRestorationMethod] = useState<string | null>(null);
  const [isProcessingRestore, setIsProcessingRestore] = useState(false);
  
// Add state for inpainting processing
  const [isInpaintingProcessing, setIsInpaintingProcessing] = useState(false);

    // Add these handlers near the annotation state
    const handleAnnotationChange = useCallback((value: any) => {
      setAnnotation((prev: any) => {
        if (JSON.stringify(prev) !== JSON.stringify(value)) {
          return value;
        }
        return prev;
      });
    }, []);
    const handleAnnotationSubmit = useCallback((ann: any) => {
      setAnnotations((prev: any[]) => prev.concat(ann));
    }, []);
    // 1. Add modelIsTrained state (default to false)
  const [modelIsTrained, setModelIsTrained] = useState(false);
  const [images, setImages] = useSessionStorage<string[]>('stomata_images', []);
  const [preprocessingSettings, setPreprocessingSettings] = useSessionStorage<PreprocessingSettingsType>('stomata_preprocessing_settings', defaultPreprocessingSettings);
  const [analysisResults, setAnalysisResults] = useSessionStorage<DirectAnalysisResult | null>('stomata_analysis_results', null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useSessionStorage<number>('stomata_active_image_index', 0);
  const [currentStage, setCurrentStage] = useSessionStorage<number>('stomata_current_stage', 0);
  const [selectedModel, setSelectedModel] = useSessionStorage<string>('stomata_selected_model', AVAILABLE_MODELS[0]?.id || '');
  const [selectedModelName, setSelectedModelName] = useSessionStorage<string>('stomata_selected_model_name', AVAILABLE_MODELS[0]?.name || '');
  const [analysisMode, setAnalysisMode] = useSessionStorage<'one' | 'all'>('stomata_analysis_mode', 'one');
  const toast = useToast();

  // New state for split tiles
  const [splitTiles, setSplitTiles] = useState<SplitTile[]>([]);

  // Add a ref to store AbortControllers for inpainting requests
  const inpaintingControllersRef = useRef<{ [tileId: string]: AbortController }>({});

  // Add new state for progress tracking
  const [analysisProgress, setAnalysisProgress] = useState<{
      stage: string;
      progress: number;
      message: string;
  } | null>(null);

  // Add state for processed preview
  const [processedPreview, setProcessedPreview] = useState<string | null>(null);

  // Add state for full-screen mode
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Add new state for mask settings
  const [maskSettings, setMaskSettings] = useSessionStorage<MaskSettingsType>('stomata_mask_settings', {
    threshold: 128,
    method: 'threshold',
    invertMask: false,
  });

  // Add new state for dataset type
  const [datasetType, setDatasetType] = useSessionStorage<'train' | 'validate' | 'test'>('stomata_dataset_type', 'train');

  // Add new state for stage progress
  const [stageProgress, setStageProgress] = useSessionStorage<StageProgress[]>('stomata_stage_progress', []);

  // Add new state for confirmation dialog
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [pendingStage, setPendingStage] = useState<number | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Add new state for model comparison
  const [compareModels, setCompareModels] = useState(false);
  const [modelsToCompare, setModelsToCompare] = useState<string[]>([]);
  const [comparisonResults, setComparisonResults] = useSessionStorage<Record<string, DirectAnalysisResult>>('stomata_comparison_results', {});

  // Add state for fullscreen mask modal
  const [fullscreenMaskTile, setFullscreenMaskTile] = useState<SplitTile | null>(null);

  // Add state for manual annotation modal
  const [annotationTile, setAnnotationTile] = useState<SplitTile | null>(null);

  // Add state for annotation
  const [annotation, setAnnotation] = useState<any>({});
  const [annotations, setAnnotations] = useState<any[]>([]);

  const prevAnnotationTile = useRef<SplitTile | null>(null);
  useEffect(() => {
    if (prevAnnotationTile.current === null && annotationTile !== null) {
      setAnnotation({});
      setAnnotations([]);
    }
    prevAnnotationTile.current = annotationTile;
  }, [annotationTile]);

  // Function to toggle full-screen mode
  const toggleFullscreen = () => setIsFullscreen(!isFullscreen);

  // Create a reusable FullScreenButton component
  const FullScreenButton = ({ onClick }: { onClick: () => void }) => (
    <Button
      onClick={onClick}
      colorScheme="teal"
      position="absolute"
      top={2}
      right={2}
      size="sm"
      zIndex={10}
    >
      Full Screen
    </Button>
  );

  // Memoize darkSettings to prevent unnecessary re-renders
  const memoizedDarkSettings = useMemo(() => {
    if (!preprocessingSettings?.darkAreaEnhancement) {
      return defaultPreprocessingSettings.darkAreaEnhancement;
    }
    return preprocessingSettings.darkAreaEnhancement;
  }, [
    preprocessingSettings?.darkAreaEnhancement?.enabled,
    preprocessingSettings?.darkAreaEnhancement?.threshold,
    preprocessingSettings?.darkAreaEnhancement?.strength
  ]);

  // Create a memoized callback factory for each tile
  const createTileCallback = useCallback((tileId: string) => {
    return (inpaintedImageUrl: string) => {
      setSplitTiles(prev => prev.map(t => 
        t.id === tileId ? { ...t, tileDataUrl: inpaintedImageUrl } : t
      ));
    };
  }, []); // No dependencies needed since we're using functional updates

  const updateStageProgress = (stage: number, status: StageProgress['status'], message?: string) => {
    setStageProgress(prev => {
      const newProgress = [...prev];
      const stageIndex = newProgress.findIndex(p => p.stage === stage);
      
      if (stageIndex >= 0) {
        newProgress[stageIndex] = { stage, status, message };
      } else {
        newProgress.push({ stage, status, message });
      }
      
      return newProgress;
    });
  };

  const handleBack = () => {
    if (currentStage > 1) { // This currentStage is from useSessionStorage, ensure it's consistent with contextCurrentStage or use contextCurrentStage
      const prevStage = currentStage - 1;
      
      // Update progress for current stage
      updateStageProgress(currentStage, 'pending');
      
      // Set progress for previous stage
      updateStageProgress(prevStage, 'in_progress');
      
      if (setCurrentStageInContext) {
        setCurrentStageInContext(prevStage);
      }

      // Reset relevant state when going back
      if (prevStage <= 1) { // Back to upload
        setImages([]);
        setActiveImageIndex(0);
        setPreprocessingSettings(defaultPreprocessingSettings);
        setAnalysisResults(null);
        setIsAnalyzing(false);
        setSplitTiles([]); // Clear tiles
      }
      if (prevStage === 2) { // Back to Preprocessing from Split Review
        setSplitTiles([]); // Clear generated tiles
      }
      if (prevStage <= 3) { // Back to Split Review or Preprocessing from Confirm
        setAnalysisResults(null);
        setIsAnalyzing(false);
      }
    }
  };

  const handleUpload = useCallback(async (files: File[]) => {
    // ---- MODIFICATION ----
    // Adapt File[] to a FileList-like structure for the context's uploadImages function
    const fileListLike = {
      length: files.length,
      item: (index: number) => files[index],
      // Implement other FileList methods if absolutely necessary, but item and length are often enough for simple iteration
    } as FileList; // Type assertion

    if (uploadImagesToContext) {
      uploadImagesToContext(fileListLike);
    }
    // ---- END MODIFICATION ----

    // Simplified progress for upload only
    let processedCount = 0;
    const totalFiles = files.length;
    try {
      toast({ title: `Reading ${totalFiles} file(s)...`, status: 'info' });
      const newImages = await Promise.all(
        files.map((file) => new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (e) => {
            processedCount++;
            resolve(e.target?.result as string);
          };
          reader.onerror = (err) => reject(err);
          reader.readAsDataURL(file);
        }))
      );
      setImages(newImages);
      setAnalysisResults(null); // Reset previous results
      setActiveImageIndex(0);
      toast({ 
        title: 'Upload complete', 
        description: 'Click Next to proceed to preprocessing',
        status: 'success', 
        duration: 3000 
      });
      // Remove automatic stage transition
      // setCurrentStage(2);
    } catch (error) {
      console.error("Upload Error:", error);
      toast({ title: 'Error uploading images', description: String(error), status: 'error' });
    }
  }, [toast, uploadImagesToContext]); // Added uploadImagesToContext to dependencies

  const handlePreprocessingSettingsChange = useCallback((newSettings: PreprocessingSettingsType) => {
    setPreprocessingSettings((prevSettings: PreprocessingSettingsType) => ({
      ...prevSettings,
      ...newSettings
    }));
  }, []);

  // Debounce the preview update handler
  const debouncedPreviewUpdate = useMemo(
    () => debounce((preview: string | null) => {
      setProcessedPreview(preview);
    }, 300),
    []
  );

  // Update the preview handler to use debounced version
  const handlePreviewUpdate = useCallback((preview: string | null) => {
    debouncedPreviewUpdate(preview);
  }, [debouncedPreviewUpdate]);

  // Need the splitImage function again
  const splitImage = async (imageDataUrl: string, splitSettings: PreprocessingSettingsType['split']): Promise<Omit<SplitTile, 'selected' | 'originalIndex' | 'id'>[]> => {
    console.log("Starting splitImage function");
    console.log("Image data URL length:", imageDataUrl ? imageDataUrl.length : 0);
    console.log("Split settings:", splitSettings);
    
    return new Promise((resolve, reject) => {
        const img = new window.Image();
        
        img.onload = () => {
            console.log("Image loaded successfully. Dimensions:", img.naturalWidth, "x", img.naturalHeight);
            const tiles: Omit<SplitTile, 'selected' | 'originalIndex' | 'id'>[] = [];
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                console.error("Failed to get canvas context");
                return reject("Canvas context error");
            }

            const naturalWidth = img.naturalWidth;
            const naturalHeight = img.naturalHeight;
            // Ensure we use the settings passed in
            const cols = splitSettings.columns;
            const rows = splitSettings.rows;
            if (!cols || !rows || cols <= 0 || rows <= 0) {
                console.error("Invalid split dimensions:", cols, rows);
                return reject("Invalid split dimensions");
            }
            
            const tileWidth = Math.floor(naturalWidth / cols);
            const tileHeight = Math.floor(naturalHeight / rows);

            if (tileWidth <= 0 || tileHeight <= 0) {
                console.error("Calculated negative dimensions:", tileWidth, tileHeight);
                return reject("Calculated tile dimension is zero or negative");
            }

            console.log("Tile dimensions:", tileWidth, "x", tileHeight);
            console.log("Will create", rows * cols, "tiles");
            
            canvas.width = tileWidth;
            canvas.height = tileHeight;

            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const startX = c * tileWidth;
                    const startY = r * tileHeight;
                    try {
                        ctx.clearRect(0, 0, tileWidth, tileHeight);
                        ctx.drawImage(img, startX, startY, tileWidth, tileHeight, 0, 0, tileWidth, tileHeight);
                        // Get base64 data with proper MIME type and encoding
                        const tileDataUrl = canvas.toDataURL('image/jpeg', 1.0);
                        // Ensure the data URL is properly formatted
                        if (!tileDataUrl.startsWith('data:image/')) {
                            throw new Error(`Invalid data URL format for tile R${r}C${c}`);
                        }
                        tiles.push({ tileDataUrl, originalTileDataUrl: tileDataUrl, coords: { x: c, y: r }, selectedMaskType: 'none' as const });
                        console.log(`Created tile for row ${r}, col ${c}`);
                    } catch (drawError) {
                        console.error(`Error drawing tile at row ${r}, col ${c}:`, drawError);
                        // Skip this tile and continue with others
                        continue;
                    }
                }
            }
            
            console.log("Successfully created", tiles.length, "tiles");
            resolve(tiles);
        };
        
        img.onerror = (err) => {
            console.error("Image loading failed:", err);
            reject(`Image loading failed: ${err}`);
        };
        
        img.src = imageDataUrl;
        console.log("Set image source, waiting for load");
    });
  };

  // --- Handler for Tile Selection ---
  const handleTileSelection = (tileId: string) => {
    setSplitTiles(prevTiles =>
        prevTiles.map(tile =>
            tile.id === tileId ? { ...tile, selected: !tile.selected } : tile
        )
    );
  };

  const handleSelectAllTiles = () => {
    setSplitTiles(prevTiles => prevTiles.map(tile => ({ ...tile, selected: true })));
  };

  const handleDeselectAllTiles = () => {
    setSplitTiles(prevTiles => prevTiles.map(tile => ({ ...tile, selected: false })));
  };

  const handleConfirmTileSelection = () => {
    const selectedTiles = splitTiles.filter(tile => tile.selected);
    console.log('Selected tiles after confirmation:', selectedTiles);
    if (selectedTiles.length === 0) {
      toast({ title: "No tiles selected", description: "Please select at least one tile to analyze.", status: "warning" });
      return;
    }

    setSplitTiles(selectedTiles); // Only keep selected tiles for subsequent steps
    setOriginalSelectedTiles(JSON.parse(JSON.stringify(selectedTiles))); // Deep copy for reset all

    setPreprocessingSettings({
      ...preprocessingSettings,
      splitTiles: selectedTiles
    });

    setCurrentStage(5); // Move to Masking stage
    setCurrentStageInContext?.(5); // Also update context if available
    toast({ 
      title: `${selectedTiles.length} tiles selected`, 
      description: "Proceed with mask creation.",
      status: "info", 
      duration: 2000 
    });
  };

  // Add a new function for handling the inpainting toggle
  const handleInpaintingToggle = (enabled: boolean) => {
    setPreprocessingSettings(prev => ({
      ...prev,
      enableAiInpainting: enabled
    }));
  };

  // Modified Preprocessing Confirmation
  const handleConfirmPreprocessingAndSplit = async (settings: PreprocessingSettingsType) => {
    console.log("Starting handleConfirmPreprocessingAndSplit with settings:", settings);
    console.log("Current active image index:", activeImageIndex);
    console.log("Available images:", images.length);
    console.log("Current processedPreview available:", !!processedPreview);
    
    if (!images || !images.length) {
      console.error("No images available for splitting");
      toast({
        title: "Error",
        description: "No images available for splitting. Please upload an image first.",
        status: "error",
        duration: 3000
      });
      return;
    }
    
    // Determine which image to split
    const imageToSplit = processedPreview || images[activeImageIndex];
    if (!imageToSplit) {
        console.error("No image data available to split (neither original nor preview).");
        toast({
            title: "Error",
            description: "No image data found to split.",
            status: "error",
            duration: 3000
        });
        return;
    }

    if (settings.split.enabled) {
      try {
        console.log("Split is enabled, attempting to split image");
        console.log("Using rows:", settings.split.rows, "columns:", settings.split.columns);
        console.log(`Splitting image: ${processedPreview ? 'Processed Preview' : 'Original Image'}`);
        
        const tiles = await splitImage(imageToSplit, settings.split);
        console.log("Successfully split image into tiles:", tiles.length);
        
        const tilesWithIds = tiles.map((tile, index) => ({
          ...tile,
          originalTileDataUrl: tile.tileDataUrl, // Store the original tile image
          id: `tile-${tile.coords.y}-${tile.coords.x}`,
          selected: true,
          originalIndex: index,
          selectedMaskType: 'none' as const
        }));
        
        console.log("Created tiles with IDs:", tilesWithIds.length);
        setSplitTiles(tilesWithIds);
        
        // Use console to debug state updates
        setTimeout(() => {
          console.log("Current splitTiles state after update:", splitTiles.length);
        }, 100);
        
        setPreprocessingSettings({
          ...settings,
          splitTiles: tilesWithIds
        });
        
        // Show success message
        toast({
          title: "Image Split Complete",
          description: `Created ${tilesWithIds.length} tiles for analysis.`,
          status: "success",
          duration: 3000
        });
      } catch (error) {
        console.error("Error generating tiles:", error);
        toast({
          title: "Error",
          description: "Failed to generate image tiles. Please try adjusting split settings.",
          status: "error",
          duration: 3000
        });
        return;
      }
    } else {
      console.log("Split is not enabled, skipping splitting");
      // Clear any existing tiles
      setSplitTiles([]);
    }
    
    setCurrentStage(4); // Move to Split Review stage
  };

  // --- Modified Analysis Trigger --- V
  const startDirectAnalysis = async () => {
    if (!splitTiles.length) {
      toast({ title: "No tiles selected", status: "warning" });
      return;
    }
    setIsAnalyzing(true);
    setAnalysisResults(null);

    try {
      const selectedTiles = splitTiles.filter(tile => tile.selected);
      // Helper to map settings to backend format
      const mapSettings = (settings: any) => ({
        cellpose: settings.cellpose || { diameter: 30 },
        calibration: {
          magnification: settings.calibration?.magnification ?? 40,
          pixelSize: settings.calibration?.pixelSize ?? settings.calibration?.pixel_size ?? 0.1,
          unit: settings.calibration?.unit ?? 'um',
        },
        filtering: settings.filtering || {
          min_area: 230,
          max_area: 1000,
          min_circularity: 0.5,
          min_confidence: 0.5
        },
        darkAreaEnhancement: settings.darkAreaEnhancement || {
          enabled: true,
          threshold: 128,
          strength: 0.5
        }
      });
      const backendSettings = mapSettings(preprocessingSettings);
      if (selectedTiles.length === 1) {
        const tile = selectedTiles[0];
        const response = await fetch(API_ENDPOINTS.ANALYZE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_data: tile.tileDataUrl.split(',')[1],
            mask_data: tile.manualMask
              ? (typeof tile.manualMask === 'string' && tile.manualMask.includes(',') ? tile.manualMask.split(',')[1] : tile.manualMask)
              : tile.autoMask
                ? (typeof tile.autoMask === 'string' && tile.autoMask.includes(',') ? tile.autoMask.split(',')[1] : tile.autoMask)
                : undefined,
            model_id: selectedModel,
            tile_info: { row: tile.coords.y, col: tile.coords.x },
            settings: backendSettings
          }),
        });
        const result = await response.json();
        if (!response.ok || result.error) {
          throw new Error(result.error || "Analysis failed");
        }
        setAnalysisResults(combineTileResults([result]));
      } else {
        // Batch mode
        const tilesPayload = selectedTiles.map(tile => ({
          image_data: tile.tileDataUrl.split(',')[1],
          mask_data: tile.manualMask
            ? (typeof tile.manualMask === 'string' && tile.manualMask.includes(',') ? tile.manualMask.split(',')[1] : tile.manualMask)
            : tile.autoMask
              ? (typeof tile.autoMask === 'string' && tile.autoMask.includes(',') ? tile.autoMask.split(',')[1] : tile.autoMask)
              : undefined,
          tile_info: { row: tile.coords.y, col: tile.coords.x }
        }));
        const response = await fetch(API_ENDPOINTS.ANALYZE_BATCH, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tiles: tilesPayload,
            model_id: selectedModel,
            settings: backendSettings
          }),
        });
        const result = await response.json();
        if (!response.ok || result.error) {
          throw new Error(result.error || "Batch analysis failed");
        }
        setAnalysisResults(result.results); // Store array of per-tile results
      }
      setCurrentStage(7); // Move to Analyze/Results stage
      toast({ title: "Analysis Complete!", status: "success" });
    } catch (error: any) {
      toast({ title: "Analysis Failed", description: error.message, status: "error" });
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Helper function to combine results from multiple tiles
  const combineTileResults = (tileResults: DirectAnalysisResult[]): DirectAnalysisResult => {
    if (tileResults.length === 0) return {};

    // Merge all detections from all tiles
    const allDetections = tileResults.flatMap(result => result.detections || []);

    // Calculate averages and totals
    const totalCount = tileResults.reduce((sum, result) => sum + (result.stomataCount || 0), 0);
    const avgSize = tileResults.reduce((sum, result) => sum + (result.averageSize || 0), 0) / tileResults.length;
    const avgDensity = tileResults.reduce((sum, result) => sum + (result.density || 0), 0) / tileResults.length;
    const avgConfidence = tileResults.reduce((sum, result) => sum + (result.confidence || 0), 0) / tileResults.length;

    // Combine quality metrics
    const avgQualityMetrics = {
        focus_score: tileResults.reduce((sum, result) => sum + (result.qualityMetrics?.focus_score || 0), 0) / tileResults.length,
        contrast_score: tileResults.reduce((sum, result) => sum + (result.qualityMetrics?.contrast_score || 0), 0) / tileResults.length
    };

    return {
        stomataCount: totalCount,
        averageSize: avgSize,
        density: avgDensity,
        confidence: avgConfidence,
        qualityMetrics: avgQualityMetrics,
        // Use settings from first tile
        calibrationUsed: tileResults[0].calibrationUsed,
        settingsApplied: tileResults[0].settingsApplied,
        preprocessing_steps: tileResults[0].preprocessing_steps || [],
        detections: allDetections, // Add merged detections
        visualizations: tileResults[0].visualizations, // Keep visualizations from first tile
        model_info: tileResults[0].model_info // Keep model info from first tile
    };
  };

  const handleRetry = useCallback(() => {
    console.log("Manual retry requested. Resetting attempt flag and starting analysis.");
    setHasAttemptedAnalysisOnStage6(false); // Allow new attempt
    startDirectAnalysis();
  }, [startDirectAnalysis]); // Ensure startDirectAnalysis is stable or memoized if not already

  // Removed useEffect for polling

  // UPDATED: Properly map backend response to BackendResult for AnalysisResults
  const transformToBackendResult = (result: any): BackendResult => ({
    original: '', // Not provided by backend
    enhanced: '', // Not provided by backend
    binary_mask: '', // Not provided by backend
    colored_mask: '', // Not provided by backend
    overlay: result.visualizations?.boxes_overlay
      ? `data:image/png;base64,${result.visualizations.boxes_overlay}`
      : '',
    metrics: {
      num_stomata: result.density?.count ?? 0,
      flow_threshold: 0,
      cellprob_threshold: 0,
      diameter: 0,
      avg_flow_magnitude: 0,
      max_flow_magnitude: 0,
    },
    model_id: result.model_info?.id || 'N/A',
    magnification: 40,
    image_dimensions: { width: 0, height: 0 },
    analyses: [
      {
        modelType: result.model_info?.type || 'N/A',
        modelUsed: result.model_info?.id || 'N/A',
        count: result.density?.count ?? 0,
        confidence: result.detections?.length
          ? (result.detections.reduce((sum: number, d: any) => sum + (d.confidence ?? 1), 0) / result.detections.length)
          : 0,
        density: result.density?.density_per_mm2 ?? null, // <-- ADD THIS LINE
        segmentation: {
          regions: result.detections ?? [],
        },
      },
    ],
    image: {
      filename: '',
      width: 0,
      height: 0,
    },
    originalImage: '',
    processedImage: '',
    calibrationUsed: undefined,
    settingsApplied: undefined,
    preprocessing_steps: undefined,
    batchResults: undefined,
  });

  // Helper: ensure transformToBackendResult always returns a valid BackendResult
const safeTransformToBackendResult = (result: any): BackendResult | null => {
  try {
    if (!result) return null;
    const transformed = transformToBackendResult(result);
    // Check for required fields
    if (transformed && transformed.analyses && transformed.analyses.length > 0) {
      return transformed;
    }
    return null;
  } catch {
    return null;
  }
};

  const shouldShowConfirmation = (currentStage: number, nextStage: number): boolean => {
    if (nextStage < currentStage) return false; // No confirmation when going back
    
    // Do NOT show confirmation for Masking to Inpainting (stage 4 to 5) if inpainting is disabled and we are skipping to Analysis (stage 6)
    // However, the button logic now directly calls handleStageTransition(6) if skipping.
    // So, this function primarily decides for explicit transitions.

    switch (currentStage) {
      case 2: // Preprocessing to Split Review
        return true;
      case 3: // Split Review to Masking
        return true;
      case 4: // Masking to Inpainting or Analysis
        if (nextStage === 5) return true;  // Confirm for Inpainting (stage 5)
        if (nextStage === 6) return false; // DO NOT Confirm for direct to Analysis (stage 6)
        return true; // Default for other case 4 transitions (if any)
      case 5: // Inpainting to Analysis
        return false; // No confirmation from Inpainting to Analysis
      default:
        return false;
    }
  };

  const getStageTransitionError = (currentStage: number): string => {
    switch (currentStage) {
      case 1:
        return "Please upload at least one image before proceeding.";
      case 3:
        return "Please select at least one tile before proceeding.";
      case 4:
        return "Please create masks for selected tiles before proceeding.";
      case 5:
        if (isAnalyzing) {
          return "Analysis is currently in progress. Please wait.";
        }
        return "Please select an analysis model before proceeding.";
      case 6:
        return "Analysis is still in progress. Please wait.";
      case 8:
        return "Please select a model before proceeding to training.";
      default:
        return "Cannot proceed to next stage.";
    }
  };

  const proceedToNextStage = (nextStage: number) => {
    // Update progress for current stage
    updateStageProgress(currentStage, 'completed');
    
    // Set progress for next stage
    updateStageProgress(nextStage, 'in_progress');
    
    setCurrentStage(nextStage);
  };

  const renderCurrentStage = () => {
      switch (currentStage) {
        case 1: // Upload
          // ... existing upload UI ...
          return null;
        case 2: // Restore
          return (
            <VStack spacing={6}>
              <Heading size="md">Image Restoration</Heading>
              <Text>
                Image restoration involves reversing the effects of degradation to recover the original or desired state of an image. Select a restoration technique below:
              </Text>
              {/* Display Original and Processed Side-by-Side */}
              <HStack spacing={4} align="start" w="100%">
                <Box flex={1} borderWidth={1} borderRadius="md" p={2} overflow="hidden">
                  <Text mb={2} fontWeight="semibold">Original Image</Text>
                  {images[activeImageIndex] ? (
                    <Image 
                      src={images[activeImageIndex]} 
                      alt="Original Image" 
                      objectFit="contain" 
                      maxH="300px"
                    />
                  ) : (
                    <Center h="300px" bg="gray.100" borderRadius="md">
                      <Text color="gray.500">No image loaded</Text>
                    </Center>
                  )}
                </Box>
                <Box flex={1} borderWidth={1} borderRadius="md" p={2} overflow="hidden">
                  <Text mb={2} fontWeight="semibold">Restored Preview</Text>
                  {processedPreview ? (
                    <Image 
                      src={processedPreview} 
                      alt="Restored Preview" 
                      objectFit="contain" 
                      maxH="300px"
                    />
                  ) : (
                    <Center h="300px" bg="gray.100" borderRadius="md">
                      <Text color="gray.500">Restoration preview will appear here</Text>
                    </Center>
                  )}
                </Box>
              </HStack>
              <VStack align="stretch" spacing={4}>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'inverse' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('inverse')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  Inverse Filtering
                </Button>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'wiener' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('wiener')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  Wiener Filtering
                </Button>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'denoise_ae' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('denoise_ae')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  Denoising Autoencoder (CNN)
                </Button>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'super_res' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('super_res')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  Super-Resolution Network (CNN)
                </Button>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'unet' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('unet')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  U-Net Restoration
                </Button>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'deep_prior' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('deep_prior')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  Deep Image Prior
                </Button>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'tv_reg' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('tv_reg')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  Total Variation (TV) Regularization
                </Button>
                <Button 
                  colorScheme="teal" 
                  variant={selectedRestorationMethod === 'blind_deconv' ? "solid" : "outline"}
                  onClick={() => handleRestoreImage('blind_deconv')}
                  isDisabled={!images.length || isProcessingRestore}
                >
                  Blind Deconvolution
                </Button>
              </VStack>
              {isProcessingRestore && (
                <HStack spacing={3}>
                  <Spinner size="sm" color="teal.500" />
                  <Text color="teal.500">Processing image...</Text>
                </HStack>
              )}
              <HStack spacing={4}>
                <Button 
                  colorScheme="gray" 
                  onClick={() => handleStageTransition(1)}
                >
                  Back to Upload
                </Button>
                <Button 
                  colorScheme="teal" 
                  onClick={() => {
                    if (processedPreview) {
                      // Replace the original image with the restored version
                      const newImages = [...images];
                      newImages[activeImageIndex] = processedPreview;
                      setImages(newImages);
                      toast({
                        title: 'Restoration Applied',
                        description: 'The original image has been replaced with the restored version.',
                        status: 'success',
                        duration: 3000
                      });
                    }
                    // Update the stage in both local state and context
                    setCurrentStage(3);
                    setCurrentStageInContext?.(3);
                    console.log("Navigating to Preprocessing stage (3)");
                  }}
                  isDisabled={!processedPreview}
                >
                  Next: Preprocessing
                </Button>
              </HStack>
            </VStack>
          );
        case 3: // Preprocess
          if (!images.length) return <Text>Error: No image loaded.</Text>;
          return (
            <VStack spacing={6}>
              <Heading size="md">Preprocessing Settings</Heading>
              {/* Display Original and Processed Side-by-Side or just Processed */}
              <HStack spacing={4} align="start" w="100%">
                <Box flex={1} borderWidth={1} borderRadius="md" p={2} overflow="hidden">
                  <Text mb={2} fontWeight="semibold">Original Image</Text>
                  <Image 
                    src={images[activeImageIndex]} 
                    alt="Original Image for Preprocessing" 
                    objectFit="contain" 
                    maxH="400px"
                  />
                </Box>
                <Box flex={1} borderWidth={1} borderRadius="md" p={2} overflow="hidden">
                  <Text mb={2} fontWeight="semibold">Processed Preview</Text>
                  {processedPreview ? (
                    <Image 
                      src={processedPreview} 
                      alt="Processed Preview" 
                      objectFit="contain" 
                      maxH="400px"
                    />
                  ) : (
                    <Center h="400px" bg="gray.100" borderRadius="md">
                      <Text color="gray.500">Preview will appear here</Text>
                    </Center>
                  )}
                </Box>
              </HStack>
              <PreprocessingSettings
                image={images[activeImageIndex]}
                onSettingsChange={handlePreprocessingSettingsChange}
                onPreviewUpdate={handlePreviewUpdate}
                currentStage={currentStage}
                initialSettings={preprocessingSettings}
                onInpaintingToggle={handleInpaintingToggle}
              />
              <Button colorScheme="teal" onClick={() => handleConfirmPreprocessingAndSplit(preprocessingSettings)}>
                Next: Split Review
              </Button>
            </VStack>
          );
        
        case 4: // Split Review
          if (!images.length) return <Text>Error: No image loaded.</Text>;
          // Add a check if splitTiles is empty (and it should have tiles because split is enabled)
          if (preprocessingSettings.split.enabled && (!splitTiles || splitTiles.length === 0)) {
            return (
              <VStack spacing={6} align="center">
                <HStack spacing={2}>
                  <FiGrid />
                  <Heading size="md">Tile Selection</Heading>
                  <HelpTooltip label={HelpContent.stages.splitReview} />
                </HStack>
                <Button colorScheme="gray" variant="outline" onClick={() => handleStageTransition(2)} leftIcon={<FiArrowLeft />}>Back to Preprocessing</Button>
                <Box 
                  p={6} 
                  borderWidth={1} 
                  borderRadius="md" 
                  borderStyle="dashed" 
                  borderColor="orange.300" 
                  bg="orange.50" 
                  maxW="600px"
                  textAlign="center"
                >
                  <Text fontSize="lg" mb={4}>No tiles were generated during the splitting process.</Text>
                  <Text mb={4}>This may happen if:</Text>
                  <VStack align="start" spacing={2} mb={4}>
                    <Text>• The grid split settings were not properly configured</Text>
                    <Text>• The image is too small to split into the requested number of tiles</Text>
                    <Text>• There was an error during the splitting process</Text>
                  </VStack>
                  <Button 
                    colorScheme="blue" 
                    onClick={() => handleStageTransition(2)}
                  >
                    Return to Preprocessing Settings
                  </Button>
                </Box>
              </VStack>
            );
          }
          return (
            <VStack w="100%" spacing={4} align="stretch">
              <HStack spacing={2} mb={2}>
                <FiGrid />
                <Heading size="md">Tile Selection</Heading>
                <HelpTooltip label={HelpContent.stages?.splitReview || 'Select tiles for analysis.'} />
              </HStack>
              <Button colorScheme="gray" variant="outline" onClick={() => handleStageTransition(2)} leftIcon={<FiArrowLeft />} alignSelf="flex-start">Back to Preprocessing</Button>
              <Box mb={4}>
                <Text fontSize="sm" color="gray.600">
                  Select tiles that contain clear stomata for best analysis results. Unselect tiles with artifacts or empty areas.
                </Text>
              </Box>
              <HStack mb={4} spacing={4}>
                <Button size="sm" leftIcon={<FiCheck />} colorScheme="green" onClick={handleSelectAllTiles}>Select All</Button>
                <Button size="sm" colorScheme="red" onClick={handleDeselectAllTiles}>Deselect All</Button>
              </HStack>
              {splitTiles && splitTiles.length > 0 ? (
                <SimpleGrid columns={{ base: 2, md: 3, lg: 4 }} spacing={4}>
                  {splitTiles.map((tile) => (
                    <Box key={tile.id} position="relative">
                      <TilePreview
                        tile={tile}
                        isSelected={tile.selected}
                        onToggleSelect={() => handleTileSelection(tile.id)}
                        coordinates={`R${tile.coords.y},C${tile.coords.x}`}
                      />
                    </Box>
                  ))}
                </SimpleGrid>
              ) : (
                <Box p={4} textAlign="center">
                  <Text>No tiles available to display. Please go back and adjust your grid settings.</Text>
                </Box>
              )}
              <Button
                colorScheme="teal"
                size="lg"
                alignSelf="flex-end"
                mt={4}
                onClick={handleConfirmTileSelection}
                isDisabled={!splitTiles.some(tile => tile.selected)}
              >
                Confirm Tile Selection
              </Button>
            </VStack>
          );
        
        case 5: // Masking
          if (splitTiles.length === 0) {
            return (
              <VStack spacing={4}>
                <Text>No tiles to mask. Please go back and configure image splitting.</Text>
                <Button onClick={() => handleStageTransition(2)}>
                  Back to Preprocessing
                </Button>
              </VStack>
            );
          }
          const selectedTiles = splitTiles.filter(tile => tile.selected);
          // Before rendering the review section and button in the Masking stage:
          selectedTiles.forEach(tile => {
            if ((tile.manualMask && (!tile.selectedMaskType || tile.selectedMaskType === 'none')) && !tile.autoMask) {
              tile.selectedMaskType = 'manual';
            } else if ((tile.autoMask && (!tile.selectedMaskType || tile.selectedMaskType === 'none')) && !tile.manualMask) {
              tile.selectedMaskType = 'auto';
            }
          });
          console.log('Selected tiles for inpainting:', selectedTiles.map(t => ({id: t.id, selectedMaskType: t.selectedMaskType, manualMask: !!t.manualMask, autoMask: !!t.autoMask})));
          return (
            <VStack w="100%" spacing={4}>
              <HStack spacing={2} alignSelf="start" mb={2}>
                <FiLoader />
                <Heading size="md">Create Masks</Heading>
                <HelpTooltip label={HelpContent.stages.masking} />
              </HStack>
              <Button colorScheme="gray" variant="outline" onClick={() => handleStageTransition(4)} leftIcon={<FiArrowLeft />} alignSelf="flex-start">Back to Split Review</Button>
              <Text fontSize="sm" color="gray.600" alignSelf="start">
                Create masks to focus analysis on regions of interest and exclude artifacts.
              </Text>
              {/* Reset All Button */}
              <Button colorScheme="orange" size="sm" mb={2} onClick={handleResetAllMasks}>
                Reset All Tiles to Original
              </Button>
              <Button
                colorScheme="blue"
                mb={4}
                isDisabled={selectedTiles.length === 0}
                onClick={async () => {
                  setIsAnalyzing(true);
                  for (const tile of selectedTiles) {
                    await handleAutoMask(tile.id, maskSettings as MaskSettingsType);
                  }
                  setIsAnalyzing(false);
                }}
              >
                Auto Mask All Selected
              </Button>
              <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={4} w="100%">
                {selectedTiles.map((tile) => (
                  <Box key={tile.id}>
                    <MaskChoice
                      tile={{ ...tile, pixelSizeUm: 0.5 }}
                      onManualMask={() => setAnnotationTile(tile)}
                      onAutoMask={(settings) => handleAutoMask(tile.id, settings as MaskSettingsType)}
                      onGenerateAll={handleGenerateAllMasks}
                    />
                    <Button size="xs" colorScheme="red" mt={2} onClick={() => handleResetMask(tile.id)}>
                      Reset Mask
                    </Button>
                  </Box>
                ))}
              </SimpleGrid>
              {/* After mask creation, show review section */}
              <MaskReviewSection
                tiles={selectedTiles.map(tile => ({
                  ...tile,
                  selectedMaskType: tile.selectedMaskType ?? 'none',
                }))}
                onSelectionChange={(tileId, selectedMaskType) => {
                  setSplitTiles(prev =>
                    prev.map(tile =>
                      tile.id === tileId
                        ? { ...tile, selectedMaskType }
                        : tile
                    )
                  );
                }}
                onResetManualMask={(tileId) => {
                  setSplitTiles(prev =>
                    prev.map(tile =>
                      tile.id === tileId
                        ? ({
                            ...tile,
                            manualMask: undefined,
                            selectedMaskType: tile.selectedMaskType === 'manual'
                              ? (tile.autoMask ? 'auto' : 'none')
                              : tile.selectedMaskType
                          } as SplitTile)
                        : tile
                    )
                  );
                }}
              />
              <HStack spacing={4} justify="flex-end">
                <Button
                  colorScheme="teal"
                  size="lg"
                  onClick={() => {
                    if (!selectedTiles.some(tile => {
                      if (tile.selectedMaskType === 'manual' && tile.manualMask) return true;
                      if (tile.selectedMaskType === 'auto' && tile.autoMask) return true;
                      return false;
                    })) {
                      toast({
                        title: "Masks not ready",
                        description: "Please create masks for at least one tile before proceeding.",
                        status: "warning"
                      });
                      return;
                    }
                    // Conditional stage transition
                    if (preprocessingSettings.enableAiInpainting) {
                      handleStageTransition(6); // Go to Inpainting
                    } else {
                      handleStageTransition(7); // Skip to Analysis
                    }
                  }}
                  isDisabled={!selectedTiles.some(tile => {
                    if (tile.selectedMaskType === 'manual' && tile.manualMask) return true;
                    if (tile.selectedMaskType === 'auto' && tile.autoMask) return true;
                    return false;
                  })}
                >
                  {preprocessingSettings.enableAiInpainting ? "Proceed to Inpainting" : "Proceed to Analysis"}
                </Button>
              </HStack>
              <Button colorScheme="orange" size="sm" mb={2} onClick={handleResetAllMasks}>
                Reset All Tiles to Original
              </Button>
            </VStack>
          );
        
        case 6: // Inpainting
          return (
            <VStack spacing={6} w="100%">
              <HStack spacing={2} alignSelf="start" mb={2}>
                <FiSettings />
                <Heading size="md">Inpainting</Heading>
                <HelpTooltip label={HelpContent.stages.inpainting} />
              </HStack>
              <Text fontSize="sm" color="gray.600" alignSelf="start">
                Enhance dark areas in the image to improve stomata visibility using inpainting.
              </Text>
              <Box p={4} borderWidth={1} borderRadius="md" w="100%">
                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
                  {splitTiles.filter(tile => tile.selected).map((tile) => (
                    <Box key={tile.id} borderWidth={1} borderRadius="md" overflow="hidden" p={2}>
                      <Text mb={2} fontWeight="medium">Tile R{tile.coords.y}C{tile.coords.x}</Text>
                      <InpaintingPreview
                        imageUrl={tile.tileDataUrl}
                        originalImageUrl={tile.originalTileDataUrl}
                        darkSettings={preprocessingSettings.darkAreaEnhancement || {
                          enabled: true,
                          threshold: 40,
                          strength: 0.5
                        }}
                        isEnabled={!!inpaintingEnabledTiles[tile.id]}
                        tileInfo={{ row: tile.coords.y, col: tile.coords.x }}
                        onInpaintingComplete={(inpaintedUrl) => {
                          setSplitTiles(prevTiles =>
                            prevTiles.map(t =>
                              t.id === tile.id ? { ...t, tileDataUrl: inpaintedUrl } : t
                            )
                          );
                        }}
                        useTraditionalInpainting={preprocessingSettings.useTraditionalInpainting}
                      />
                      <Button
                        size="xs"
                        colorScheme="orange"
                        mt={2}
                        onClick={() => {
                          setSplitTiles(prev =>
                            prev.map(t =>
                              t.id === tile.id
                                ? { ...t, tileDataUrl: t.originalTileDataUrl }
                                : t
                            )
                          );
                          setInpaintingEnabledTiles(prev => ({ ...prev, [tile.id]: false }));
                        }}
                      >
                        Reset Inpainting
                      </Button>
                    </Box>
                  ))}
                </SimpleGrid>
              </Box>
              <HStack spacing={4} justify="flex-end">
                <Button
                  colorScheme="teal"
                  size="lg"
                  onClick={() => {
                    const enabled: {[tileId: string]: boolean} = {};
                    splitTiles.filter(tile => tile.selected).forEach(tile => {
                      enabled[tile.id] = true;
                    });
                    setInpaintingEnabledTiles(enabled);
                  }}
                  isLoading={isInpaintingProcessing}
                >
                  Process Inpainting
                </Button>
                <Button
                  colorScheme="gray"
                  variant="outline"
                  onClick={() => handleStageTransition(5)}
                >
                  Back
                </Button>
                <Button
                  colorScheme="teal"
                  onClick={() => handleStageTransition(7)}
                  isDisabled={isInpaintingProcessing}
                >
                  Proceed to Analysis
                </Button>
              </HStack>
            </VStack>
          );
        
        case 7: // Results/Analyze
          if (isAnalyzing) {
            return (
              <VStack spacing={6}>
                <Spinner size="lg" color="teal.500" />
                <Text color="teal.500">Running analysis...</Text>
              </VStack>
            );
          }

          // Get selected tiles
          const selectedTilesForAnalysis = splitTiles.filter(tile => tile.selected);
          // Create model names mapping
          const modelNamesMapping = AVAILABLE_MODELS.reduce((acc, model) => {
            acc[model.id] = model.name;
            return acc;
          }, {} as Record<string, string>);

          // --- Fix: Cast analysisResults to any for backend properties ---
          const backendResults = analysisResults as any;

          // Utility: Combine an array of BackendResult objects into a summary BackendResult
          const combineBackendResults = (results: BackendResult[]): BackendResult => {
            if (!results || results.length === 0) return {} as BackendResult;

            // Sum stomata counts and average confidence
            const totalStomata = results.reduce((sum, r) => sum + (r.metrics?.num_stomata || 0), 0);
            const avgConfidence = results.reduce((sum, r) => sum + (r.analyses[0]?.confidence || 0), 0) / results.length;

            // Optionally, merge overlays or visualizations (here, just use the first)
            return {
              ...results[0],
              overlay: '', // Do not show overlay for summary
              colored_mask: '',
              binary_mask: '',
              original: '',
              enhanced: '',
              metrics: {
                ...results[0].metrics,
                num_stomata: totalStomata,
              },
              analyses: [
                {
                  ...results[0].analyses[0],
                  count: totalStomata,
                  confidence: avgConfidence,
                },
              ],
            };
          }

          // If analysisResults is an array, show both summary and per-tile views
          let summaryResult: BackendResult | null = null;
          let perTileResults: BackendResult[] = [];
          if (Array.isArray(analysisResults)) {
            perTileResults = analysisResults.map(safeTransformToBackendResult).filter(r => r !== null) as BackendResult[];
            summaryResult = perTileResults.length > 0 ? combineBackendResults(perTileResults) : null;
          } else if (analysisResults) {
            const single = safeTransformToBackendResult(analysisResults);
            summaryResult = single;
            perTileResults = single ? [single] : [];
          }

          // --- Model selection dropdown and display ---
          return (
            <VStack w="100%" spacing={6}>
              <Box w="100%" mb={2}>
                <FormControl maxW="350px">
                  <FormLabel fontWeight="bold">Segmentation Model</FormLabel>
                  <Select
                    value={selectedModel}
                    onChange={e => setSelectedModel(e.target.value)}
                    size="md"
                  >
                    {AVAILABLE_MODELS.map(model => (
                      <option key={model.id} value={model.id}>{model.name}</option>
                    ))}
                  </Select>
                </FormControl>
                <Text mt={2} fontSize="sm" color="gray.600">
                  <b>Model Used:</b> {modelNamesMapping[summaryResult?.model_id || selectedModel] || 'N/A'}
                </Text>
              </Box>

              {/* Summary Card */}
              {summaryResult && (
                <Box mb={8} w="100%">
                  <Heading size="md" mb={2}>Overall Summary</Heading>
                  <AnalysisResults results={summaryResult} onRetry={handleRetry} isLoading={isAnalyzing} onSaveAnnotations={() => {}} onUpdateDetection={() => {}} hideVisualization={true} />
                </Box>
              )}

              {/* Per-tile navigation */}
              {perTileResults.length > 0 && perTileResults[activeTileIndex] && (
                <Box w="100%">
                  <HStack justify="center" mb={4}>
                    <IconButton
                      icon={<FiArrowLeft />}
                      aria-label="Previous Tile"
                      onClick={() => setActiveTileIndex(i => Math.max(0, i - 1))}
                      isDisabled={activeTileIndex === 0}
                    />
                    <Text>
                      Tile {activeTileIndex + 1} of {perTileResults.length}
                    </Text>
                    <IconButton
                      icon={<FiArrowRight />}
                      aria-label="Next Tile"
                      onClick={() => setActiveTileIndex(i => Math.min(perTileResults.length - 1, i + 1))}
                      isDisabled={activeTileIndex === perTileResults.length - 1}
                    />
                  </HStack>
                  {perTileResults[activeTileIndex] && (
                    <AnalysisResults
                      results={perTileResults[activeTileIndex]}
                      onRetry={handleRetry}
                      isLoading={isAnalyzing}
                      onSaveAnnotations={() => {}}
                      onUpdateDetection={() => {}}
                    />
                  )}
                </Box>
              )}

              {/* Navigation and export controls */}
              <HStack spacing={4} justify="center" mt={4}>
                <Button colorScheme="gray" onClick={() => handleStageTransition(preprocessingSettings.enableAiInpainting ? 6 : 5)}>
                  {preprocessingSettings.enableAiInpainting ? "Back to Inpainting" : "Back to Masking"}
                </Button>
                <Button colorScheme="teal" onClick={handleRetry}>
                  Analyze
                </Button>
                <Button colorScheme="orange" onClick={() => handleStageTransition(8)}>
                  Proceed to Dataset Split
                </Button>
              </HStack>
              {/* Scientific Export Options */}
              <Box p={4} borderWidth={1} borderRadius="md" w="100%">
                <VStack align="stretch" spacing={4}>
                  <HStack spacing={2}>
                    <Heading size="md">Export Results</Heading>
                    <HelpTooltip label="Export your results in various formats for further analysis or publication." />
                  </HStack>
                  <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                    <Button 
                      leftIcon={<FiDownload />} 
                      colorScheme="blue" 
                      onClick={() => exportAsCSV(analysisResults as DirectAnalysisResult, `stomata_${new Date().toISOString().slice(0,10)}.csv`)}
                      isDisabled={!analysisResults}
                    >
                      Export as CSV
                    </Button>
                    <Button 
                      leftIcon={<FiDownload />} 
                      colorScheme="purple" 
                      onClick={() => exportForImageJ(analysisResults as DirectAnalysisResult, `stomata_imageJ_${new Date().toISOString().slice(0,10)}.txt`)}
                      isDisabled={!analysisResults}
                    >
                      Export for ImageJ
                    </Button>
                    <Button 
                      leftIcon={<FiDownload />} 
                      colorScheme="green" 
                      onClick={() => exportAnalysisPackage(
                        analysisResults as DirectAnalysisResult, 
                        images[activeImageIndex], 
                        `stomata_package_${new Date().toISOString().slice(0,10)}.zip`
                      )}
                      isDisabled={!analysisResults}
                    >
                      Complete Package (ZIP)
                    </Button>
                  </SimpleGrid>
                  <Text fontSize="sm" color="gray.600">
                    Export your results for use with specialized scientific software or for publication.
                    The CSV format is compatible with spreadsheet programs, while the ImageJ format can be
                    imported directly into ImageJ for further analysis.
                  </Text>
                </VStack>
              </Box>
            </VStack>
          );
        case 9: // Feature Engineering
          // Handler to update feature engineering settings
          const handleFeatureEngChange = (field: string, value: any) => {
            setFeatureEngSettings(prev => ({ ...prev, [field]: value }));
          };

          // Add state for preview selection (already at top level)
          // Build preview options: selected tiles if any, else images
          const splitTilesWithAssignment = splitTiles.filter(tile => tile.split);
          const previewOptions = splitTilesWithAssignment.length > 0
            ? splitTilesWithAssignment.map((tile, idx) => ({
                label: `Tile R${tile.coords.y}C${tile.coords.x} (${tile.split})`,
                value: idx,
                img: tile.tileDataUrl,
                thumb: tile.tileDataUrl
              }))
            : images.map((img, idx) => ({
                label: `Image ${idx + 1}`,
                value: idx,
                img,
                thumb: img
              }));
          const previewGroupLabel = splitTilesWithAssignment.length > 0 ? 'Dataset Split Tiles' : 'Uploaded Images';
          const sampleImg = previewOptions[previewIndex]?.img;

          // Handler to preview augmentation (client-side, simple demo)
          const handlePreviewAugmentation = () => {
            if (!sampleImg) return;
            applyAugmentationToImage(sampleImg, featureEngSettings).then(setAugPreview);
          };

          return (
            <VStack spacing={6} align="stretch">
              <Heading>Feature Engineering</Heading>
              <Text>Apply data augmentation to improve model robustness. Adjust the options below and preview the effect on a sample image.</Text>
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing={6}>
                <Box>
                  <FormControl mb={2}>
                    <FormLabel>{previewGroupLabel}</FormLabel>
                    <Select value={previewIndex} onChange={e => setPreviewIndex(Number(e.target.value))} maxW="300px">
                      {previewOptions.map((opt, idx) => (
                        <option key={idx} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </Select>
                    {/* Thumbnails below dropdown for visual reference */}
                    <HStack mt={2} spacing={2} wrap="wrap">
                      {previewOptions.map((opt, idx) => (
                        <Box key={idx} border={previewIndex === idx ? '2px solid #319795' : '1px solid #ccc'} borderRadius="md" p={1} cursor="pointer" onClick={() => setPreviewIndex(idx)}>
                          <Image src={opt.thumb} alt={opt.label} boxSize="40px" objectFit="cover" borderRadius="sm" />
                          <Text fontSize="xs" textAlign="center" noOfLines={1}>{opt.label}</Text>
                        </Box>
                      ))}
                    </HStack>
                  </FormControl>
                  <FormControl mb={2}>
                    <FormLabel>Rotation (degrees)</FormLabel>
                    <Slider min={-45} max={45} step={1} value={featureEngSettings.rotation} onChange={v => handleFeatureEngChange('rotation', v)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb />
                    </Slider>
                    <Text>{featureEngSettings.rotation}°</Text>
                  </FormControl>
                  <FormControl mb={2}>
                    <FormLabel>Flip Horizontally</FormLabel>
                    <Switch isChecked={featureEngSettings.flip} onChange={e => handleFeatureEngChange('flip', e.target.checked)} />
                  </FormControl>
                  <FormControl mb={2}>
                    <FormLabel>Contrast</FormLabel>
                    <Slider min={0.5} max={2.0} step={0.01} value={featureEngSettings.contrast} onChange={v => handleFeatureEngChange('contrast', v)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb />
                    </Slider>
                    <Text>{featureEngSettings.contrast.toFixed(2)}</Text>
                  </FormControl>
                  <FormControl mb={2}>
                    <FormLabel>Brightness</FormLabel>
                    <Slider min={-100} max={100} step={1} value={featureEngSettings.brightness} onChange={v => handleFeatureEngChange('brightness', v)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb />
                    </Slider>
                    <Text>{featureEngSettings.brightness}</Text>
                  </FormControl>
                  <FormControl mb={2}>
                    <FormLabel>Scale</FormLabel>
                    <Slider min={0.5} max={1.5} step={0.01} value={featureEngSettings.scale} onChange={v => handleFeatureEngChange('scale', v)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb />
                    </Slider>
                    <Text>{featureEngSettings.scale.toFixed(2)}x</Text>
                  </FormControl>
                  <FormControl mb={2}>
                    <FormLabel>Noise</FormLabel>
                    <Slider min={0} max={0.2} step={0.01} value={featureEngSettings.noise} onChange={v => handleFeatureEngChange('noise', v)}>
                      <SliderTrack><SliderFilledTrack /></SliderTrack><SliderThumb />
                    </Slider>
                    <Text>{featureEngSettings.noise.toFixed(2)}</Text>
                  </FormControl>
                  <Button colorScheme="teal" mt={4} onClick={handlePreviewAugmentation}>Preview Augmentation</Button>
                </Box>
                <Box>
                  <Text mb={2}>Preview:</Text>
                  {augPreview ? (
                    <Image src={augPreview} alt="Augmented Preview" maxH="300px" objectFit="contain" borderRadius="md" boxShadow="md" />
                  ) : (
                    <Text color="gray.500">No preview available. Click "Preview Augmentation" to see the effect.</Text>
                  )}
                </Box>
              </SimpleGrid>
              <HStack spacing={4} justify="flex-end">
                <Button colorScheme="gray" onClick={() => handleStageTransition(8)}>Back</Button>
                <Button colorScheme="teal" onClick={() => handleStageTransition(10)}>Next: Model Selection</Button>
              </HStack>
            </VStack>
          );
        case 10: // Model Selection
          return (
            <VStack spacing={6}>
              <Heading>Model Selection</Heading>
              <Text>Select a model or ensemble for training.</Text>
              <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} spacing={4}>
                {AVAILABLE_MODELS.map(model => (
                  <Box
                    key={model.id}
                    borderWidth={2}
                    borderColor={selectedModel === model.id ? 'teal.500' : 'gray.200'}
                    borderRadius="md"
                    p={4}
                    cursor="pointer"
                    bg={selectedModel === model.id ? 'teal.50' : 'white'}
                    onClick={() => setSelectedModel(model.id)}
                    _hover={{ borderColor: 'teal.400', bg: 'teal.25' }}
                  >
                    <Text fontWeight="bold">{model.name}</Text>
                    <Text fontSize="sm" color="gray.600">{model.id}</Text>
                    {selectedModel === model.id && (
                      <Text color="teal.600" fontWeight="bold" mt={2}>Selected</Text>
                    )}
                  </Box>
                ))}
              </SimpleGrid>
              <HStack spacing={4} justify="flex-end">
                <Button colorScheme="gray" onClick={() => handleStageTransition(9)}>Back</Button>
                <Button
                  colorScheme="teal"
                  onClick={() => handleStageTransition(11)}
                  isDisabled={!selectedModel}
                >
                  Next: Training
                </Button>
              </HStack>
            </VStack>
          );
        case 11: // Training
         
          // Add state for Cellpose pretrained toggle
          const isCellposeModel = selectedModel.startsWith('cellpose_');
          return (
            <VStack>
              <Heading>Training</Heading>
              <Text>Train your model (with uncertainty estimation option).</Text>
              {isCellposeModel && (
                <FormControl display="flex" alignItems="center" mb={4} maxW="300px">
                  <FormLabel htmlFor="cellpose-pretrained-switch" mb="0">
                    Use Pretrained Cellpose Model
                  </FormLabel>
                  <Switch
                    id="cellpose-pretrained-switch"
                    isChecked={useCellposePretrained}
                    onChange={e => setUseCellposePretrained(e.target.checked)}
                    colorScheme="teal"
                    ml={2}
                  />
                  <HelpTooltip label="Use the official pretrained Cellpose model for this type. Disable to train a custom model on your data." />
                </FormControl>
              )}
              <FormControl mb={2} maxW="300px" isDisabled={isCellposeModel && useCellposePretrained}>
                <FormLabel>Epochs</FormLabel>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={isCellposeModel && useCellposePretrained ? 0 : trainEpochs}
                  onChange={e => setTrainEpochs(Number(e.target.value))}
                  style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid #ccc' }}
                  disabled={isCellposeModel && useCellposePretrained}
                />
                {isCellposeModel && useCellposePretrained && (
                  <Text fontSize="xs" color="gray.500">Pretrained mode: no training will be performed.</Text>
                )}
              </FormControl>
              <FormControl mb={4} maxW="300px">
                <FormLabel>Batch Size</FormLabel>
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={trainBatchSize}
                  onChange={e => setTrainBatchSize(Number(e.target.value))}
                  style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid #ccc' }}
                />
              </FormControl>
              <HStack spacing={4} justify="flex-end">
                <Button colorScheme="gray" onClick={() => handleStageTransition(9)}>Back</Button>
                <Button
                  colorScheme="teal"
                  mt={4}
                  isLoading={isAnalyzing}
                  onClick={async () => {
                    setIsAnalyzing(true);
                    try {
                      const response = await fetch(API_ENDPOINTS.TRAIN, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          model_id: selectedModel,
                          epochs: isCellposeModel && useCellposePretrained ? 0 : trainEpochs,
                          batch_size: trainBatchSize,
                          learning_rate: 1e-4,
                        }),
                      });
                      const data = await response.json();
                      if (data.success) {
                        setModelIsTrained(true);
                        toast({ title: "Training complete!", status: "success" });
                      } else {
                        toast({ title: "Training failed", description: data.error, status: "error" });
                      }
                    } catch (err) {
                      toast({ title: "Training error", description: String(err), status: "error" });
                    }
                    setIsAnalyzing(false);
                  }}
                >
                  {isCellposeModel && useCellposePretrained ? 'Use Pretrained Model' : 'Start Training'}
                </Button>
              </HStack>
            </VStack>
          );
        case 11: // Analyze
          const canAnalyze = selectedModel && modelIsTrained;

          return (
            <VStack w="100%" spacing={6}>
              <Button
                colorScheme="teal"
                size="lg"
                onClick={handleRetry}
                isDisabled={!canAnalyze}
              >
                Start Analysis
              </Button>
              {!canAnalyze && (
                <Text color="red.500" mt={2}>
                  Please select and train a model before running analysis.
                </Text>
              )}
              {analysisResults === null && canAnalyze && (
                <Text color="gray.500" mt={2}>
                  No analysis results available. Run analysis to see results here.
                </Text>
              )}
              {/* Render analysis results if available */}
              {analysisResults && (
                <AnalysisResults
                  results={transformToBackendResult(analysisResults)}
                  onRetry={handleRetry}
                  isLoading={isAnalyzing}
                  onSaveAnnotations={() => {}}
                  onUpdateDetection={() => {}}
                />
              )}
            </VStack>
          );
        case 12: // Evaluation
          return <VStack><Heading>Model Evaluation</Heading><Text>Evaluate your model (IoU, Dice, Hausdorff, etc.).</Text></VStack>;
        case 13: // Explainable AI
          return <VStack><Heading>Explainable AI</Heading><Text>Explain your model predictions (SHAP/LIME).</Text></VStack>;
        case 14: // Optimization
          return <VStack><Heading>Model Optimization</Heading><Text>Optimize your model (pruning/quantization).</Text></VStack>;
        case 15: // Export
          return <VStack><Heading>Model Export</Heading><Text>Export your trained model.</Text></VStack>;
        
        case 16: // Results
          return <VStack><Heading>Results</Heading><Text>View final analysis results and reports.</Text></VStack>;
        
        default:
          return <Text>Invalid stage</Text>;
      }
    };

  // Function to update the processed preview
  const updateProcessedPreview = useCallback(
    (processedImageUrl: string) => {
      setProcessedPreview(processedImageUrl);
    },
    []
  );

  // Function to handle image restoration
  const handleRestoreImage = async (method: string) => {
    if (!images.length) {
      toast({
        title: 'No image selected',
        description: 'Please upload an image first.',
        status: 'warning',
        duration: 3000
      });
      return;
    }

    setSelectedRestorationMethod(method);
    setIsProcessingRestore(true);
    setProcessedPreview(null);

    try {
      // Get the current image
      const currentImage = images[activeImageIndex];
      if (!currentImage) throw new Error("No image available for restoration");
      
      const imageData = currentImage.split(',')[1]; // Remove the data URL prefix
      
      // Send to backend
      const response = await fetch(API_ENDPOINTS.RESTORE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_data: imageData,
          method: method,
          parameters: {
            // Default parameters for each method
            // These could be made configurable via UI sliders/inputs
            inverse: {
              kernel_size: 3,
              sigma: 1.5
            },
            wiener: {
              noise_power: 0.1,
              kernel_size: 5
            },
            denoise_ae: {
              noise_level: 25
            },
            super_res: {
              scale_factor: 2
            },
            unet: {
              iterations: 100
            },
            deep_prior: {
              iterations: 1000
            },
            tv_reg: {
              weight: 0.1,
              iterations: 200
            },
            blind_deconv: {
              max_iter: 30,
              kernel_size: 5
            }
          }
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Failed to restore image');
      }

      const result = await response.json();
      
      if (result.restored_image) {
        setProcessedPreview(`data:image/jpeg;base64,${result.restored_image}`);
        toast({
          title: 'Restoration Complete',
          description: `Image restored using ${method.replace('_', ' ')} method.`,
          status: 'success',
          duration: 3000
        });
      } else {
        throw new Error('No restored image returned from server');
      }
    } catch (error) {
      console.error('Image restoration error:', error);
      toast({
        title: 'Restoration Failed',
        description: error instanceof Error ? error.message : 'Unknown error occurred',
        status: 'error',
        duration: 5000
      });
    } finally {
      setIsProcessingRestore(false);
    }
  };

  // Function to generate the processed preview
  const generateProcessedPreview = useCallback(
    (settings: PreprocessingSettingsType, activeImageIndex: number, images: string[]) => {
      if (!images || !images[activeImageIndex]) return;
      const imageUrl = images[activeImageIndex];
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const img = document.createElement('img');
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Apply brightness and contrast adjustments
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        const brightness = settings.basicAdjustments.brightness;
        const contrast = settings.basicAdjustments.contrast;
        const blur = settings.basicAdjustments.blur;
        const sharpness = settings.basicAdjustments.sharpness;

        // Create a temporary canvas for advanced processing
        const tempCanvas = document.createElement('canvas');
        const tempCtx = tempCanvas.getContext('2d');
        if (!tempCtx) return;
        tempCanvas.width = canvas.width;
        tempCanvas.height = canvas.height;

        // Apply basic adjustments first
        for (let i = 0; i < data.length; i += 4) {
          // Brightness adjustment
          data[i] = Math.min(255, Math.max(0, data[i] + brightness));
          data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + brightness));
          data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + brightness));

          // Contrast adjustment
          const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
          data[i] = Math.min(255, Math.max(0, factor * (data[i] - 128) + 128));
          data[i + 1] = Math.min(255, Math.max(0, factor * (data[i + 1] - 128) + 128));
          data[i + 2] = Math.min(255, Math.max(0, factor * (data[i + 2] - 128) + 128));
        }

        ctx.putImageData(imageData, 0, 0);

        // Apply blur if enabled
        if (blur > 0) {
          tempCtx.filter = `blur(${blur}px)`;
          tempCtx.drawImage(canvas, 0, 0);
          ctx.drawImage(tempCanvas, 0, 0);
        }

        // Apply sharpness if enabled
        if (sharpness !== 0) {
          const sharpnessMatrix = [
            0, -1, 0,
            -1, 5 + (sharpness / 25), -1,
            0, -1, 0
          ];
          tempCtx.filter = 'none';
          tempCtx.drawImage(canvas, 0, 0);
          const imageData = tempCtx.getImageData(0, 0, canvas.width, canvas.height);
          const pixels = imageData.data;
          const temp = new Uint8ClampedArray(pixels);
          
          for (let y = 1; y < canvas.height - 1; y++) {
            for (let x = 1; x < canvas.width - 1; x++) {
              const idx = (y * canvas.width + x) * 4;
              for (let c = 0; c < 3; c++) {
                let val = 0;
                for (let ky = -1; ky <= 1; ky++) {
                  for (let kx = -1; kx <= 1; kx++) {
                    const pidx = ((y + ky) * canvas.width + (x + kx)) * 4;
                    val += temp[pidx + c] * sharpnessMatrix[(ky + 1) * 3 + (kx + 1)];
                  }
                }
                pixels[idx + c] = Math.min(255, Math.max(0, val));
              }
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        // Apply noise reduction if enabled
        if (settings.advancedProcessing.noiseReduction.enabled) {
          const strength = settings.advancedProcessing.noiseReduction.strength / 100;
          tempCtx.filter = `blur(${strength * 2}px)`;
          tempCtx.drawImage(canvas, 0, 0);
          ctx.globalAlpha = strength;
          ctx.drawImage(tempCanvas, 0, 0);
          ctx.globalAlpha = 1.0;
        }

        // Apply edge enhancement if enabled
        if (settings.advancedProcessing.edgeEnhancement.enabled) {
          const strength = settings.advancedProcessing.edgeEnhancement.strength / 100;
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const pixels = imageData.data;
          const temp = new Uint8ClampedArray(pixels);
          
          // Sobel operator for edge detection
          const sobelX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
          const sobelY = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
          
          for (let y = 1; y < canvas.height - 1; y++) {
            for (let x = 1; x < canvas.width - 1; x++) {
              const idx = (y * canvas.width + x) * 4;
              for (let c = 0; c < 3; c++) {
                let gx = 0, gy = 0;
                for (let ky = -1; ky <= 1; ky++) {
                  for (let kx = -1; kx <= 1; kx++) {
                    const pidx = ((y + ky) * canvas.width + (x + kx)) * 4;
                    gx += temp[pidx + c] * sobelX[(ky + 1) * 3 + (kx + 1)];
                    gy += temp[pidx + c] * sobelY[(ky + 1) * 3 + (kx + 1)];
                  }
                }
                const magnitude = Math.sqrt(gx * gx + gy * gy) * strength;
                pixels[idx + c] = Math.min(255, Math.max(0, temp[idx + c] + magnitude));
              }
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        const processedImageUrl = canvas.toDataURL('image/jpeg', 0.9);
        updateProcessedPreview(processedImageUrl);
      };
      img.src = imageUrl;
    },
    [updateProcessedPreview]
  );

  // Add this function near the other handlers
  const handleInpaintingStage = async () => {
    setIsAnalyzing(true);
    if (!preprocessingSettings.enableAiInpainting) {
      setCurrentStage(6);
      return;
    }

    const selectedTiles = splitTiles.filter(tile => tile.selected);
    if (selectedTiles.length === 0) {
      toast({
        title: "No tiles selected",
        description: "Please select at least one tile to process.",
        status: "warning"
      });
      return;
    }

    try {
      setIsAnalyzing(true);
      toast({
        title: "Starting AI Inpainting",
        description: "Processing selected tiles...",
        status: "info",
        duration: 3000
      });

      // Process tiles in batches of 4
      const batchSize = 4;
      for (let i = 0; i < selectedTiles.length; i += batchSize) {
        const batch = selectedTiles.slice(i, i + batchSize);
        
        // Process batch in parallel
        const processedTiles = await Promise.all(
          batch.map(async (tile) => {
            if (!tile.tileDataUrl || !tile.tileDataUrl.includes('base64,')) {
              throw new Error(`Invalid image data for tile R${tile.coords?.y}C${tile.coords?.x}`);
            }

            let base64Data = tile.tileDataUrl.split('base64,')[1];
            base64Data = base64Data.replace(/[\n\r\s]/g, '');

            let maskBase64Data = null;
            if (tile.maskDataUrl && tile.maskDataUrl.includes('base64,')) {
              maskBase64Data = tile.maskDataUrl.split('base64,')[1].replace(/[\n\r\s]/g, '');
            }

            const requestBody = {
              image_data: base64Data,
              mask_data: maskBase64Data,
              settings: {
                dark_area_enhancement: preprocessingSettings.darkAreaEnhancement,
                inpainting: {
                  ...preprocessingSettings.inpainting,
                  enabled: preprocessingSettings.enableAiInpainting,
                },
                useTraditionalInpainting: preprocessingSettings.useTraditionalInpainting,
                enableAiInpainting: preprocessingSettings.enableAiInpainting,
              },
              tile_info: tile.coords ? {
                row: tile.coords.y,
                col: tile.coords.x
              } : undefined
            };

            const controller = new AbortController();
            inpaintingControllersRef.current[tile.id] = controller;

            try {
              const response = await fetch(API_ENDPOINTS.INPAINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody),
                signal: controller.signal,
              });

              if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(`Failed to inpaint tile at R${tile.coords?.y}C${tile.coords?.x}: ${errorData.detail || response.statusText}`);
              }

              const data = await response.json();
              if (!data.inpainted_image) {
                throw new Error('Response missing inpainted image data');
              }

              return {
                ...tile,
                tileDataUrl: `data:image/jpeg;base64,${data.inpainted_image}`,
                inpaintedDataUrl: `data:image/jpeg;base64,${data.inpainted_image}`,
              };
            } finally {
              delete inpaintingControllersRef.current[tile.id];
            }
          })
        );

        // Update tiles with processed batch
        setSplitTiles(prevTiles =>
          prevTiles.map(tile => {
            const processedTile = processedTiles.find(pt => pt.id === tile.id);
            return processedTile || tile;
          })
        );

        // Update progress
        setAnalysisProgress({
          stage: 'processing',
          progress: Math.min(1, (i + batch.length) / selectedTiles.length),
          message: `Processed ${i + batch.length} of ${selectedTiles.length} tiles`
        });
      }

      toast({
        title: "Inpainting Complete",
        description: `Successfully processed ${selectedTiles.length} tiles`,
        status: "success",
        duration: 3000
      });

    } catch (error) {
      console.error('Inpainting error:', error);
      toast({
        title: "Inpainting Failed",
        description: error instanceof Error ? error.message : "Failed to process tiles",
        status: "error",
        duration: 5000,
        isClosable: true
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Add mask creation handler
  const handleCreateMasks = async () => {
    const selectedTiles = splitTiles.filter(tile => tile.selected);
    if (selectedTiles.length === 0) {
      toast({
        title: "No tiles selected",
        description: "Please select at least one tile to create masks.",
        status: "warning"
      });
      return;
    }

    try {
      setIsAnalyzing(true);
      toast({
        title: "Creating Masks",
        description: "Processing selected tiles...",
        status: "info",
        duration: 3000
      });

      const processedTiles = await Promise.all(
        selectedTiles.map(async (tile) => {
          if (!tile.tileDataUrl || !tile.tileDataUrl.includes('base64,')) {
            throw new Error(`Invalid image data for tile R${tile.coords?.y}C${tile.coords?.x}`);
          }

          let base64Data = tile.tileDataUrl.split('base64,')[1];
          base64Data = base64Data.replace(/[\n\r\s]/g, '');

          const requestBody = {
            image_data: base64Data,
            settings: {
              mask: {
                threshold: maskSettings.threshold,
                method: maskSettings.method,
                invert: maskSettings.invertMask
              }
            },
            dataset_type: datasetType,
            tile_info: tile.coords ? {
              row: tile.coords.y,
              col: tile.coords.x
            } : undefined
          };

          const response = await fetch(API_ENDPOINTS.CREATE_MASK, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
          });

          if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(`Failed to create mask for tile R${tile.coords?.y}C${tile.coords?.x}: ${errorData.detail || response.statusText}`);
          }

          const data = await response.json();
          
          if (!data.mask_image) {
            throw new Error('Response missing mask image data');
          }

          return {
            ...tile,
            maskDataUrl: `data:image/jpeg;base64,${data.mask_image}`
          };
        })
      );

      // Update tiles with masks
      setSplitTiles(prevTiles =>
        prevTiles.map(tile => {
          const processedTile = processedTiles.find(pt => pt.id === tile.id);
          return processedTile || tile;
        })
      );

      toast({
        title: "Mask Creation Complete",
        description: `Successfully created masks for ${processedTiles.length} tiles in ${datasetType} dataset`,
        status: "success",
        duration: 3000
      });

    } catch (error) {
      console.error('Mask creation error:', error);
      toast({
        title: "Mask Creation Failed",
        description: error instanceof Error ? error.message : "Failed to create masks",
        status: "error",
        duration: 5000,
        isClosable: true
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Update the workflow steps display to show progress
  const renderWorkflowSteps = () => (
    <VStack align="stretch" spacing={4}>
      {[
        { step: 1, title: 'Upload', desc: 'Upload your microscope images' },
        { step: 2, title: 'Restore', desc: 'Restore or enhance image quality before preprocessing' },
        { step: 3, title: 'Preprocess', desc: 'Adjust image settings' },
        { step: 4, title: 'Split Review', desc: 'Review image regions' },
        { step: 5, title: 'Masking', desc: 'Create and edit masks' },
        { step: 6, title: 'Inpainting', desc: 'Enhance dark areas' },
        { step: 7, title: 'Analyze', desc: 'Run stomata detection' },
        { step: 8, title: 'Dataset Split', desc: 'Split your data into train/val/test sets' },
        { step: 9, title: 'Feature Engineering', desc: 'Apply feature engineering' },
        { step: 10, title: 'Model Selection', desc: 'Select a model or ensemble' },
        { step: 11, title: 'Training', desc: 'Train your model' },
        { step: 12, title: 'Evaluation', desc: 'Evaluate your model' },
        { step: 13, title: 'Explainable AI', desc: 'Explain your model' },
        { step: 14, title: 'Optimization', desc: 'Optimize your model' },
        { step: 15, title: 'Export', desc: 'Export your model' },
        { step: 16, title: 'Results', desc: 'View analysis results' }
      ].map(({ step, title, desc }) => {
        const progress = stageProgress.find(p => p.stage === step);
        const status = progress?.status || 'pending';
        
        return (
          <Box 
            key={step}
            p={3}
            borderWidth={1}
            borderRadius="md"
            bg={currentStage === step ? "teal.50" : "white"}
            borderColor={currentStage === step ? "teal.500" : "gray.200"}
            position="relative"
          >
            <HStack spacing={3}>
              <Circle 
                size="24px" 
                bg={getStatusColor(status)}
                color="white"
              >
                <Text fontSize="sm">{step}</Text>
              </Circle>
              <VStack align="start" spacing={0}>
                <Text fontWeight="semibold" fontSize="sm">{title}</Text>
                <Text fontSize="xs" color="gray.600">{desc}</Text>
                {progress?.message && (
                  <Text fontSize="xs" color="gray.500">{progress.message}</Text>
                )}
              </VStack>
            </HStack>
          </Box>
        );
      })}
    </VStack>
  );

  const getStatusColor = (status: StageProgress['status']): string => {
    switch (status) {
      case 'completed':
        return 'green.500';
      case 'in_progress':
        return 'blue.500';
      case 'error':
        return 'red.500';
      default:
        return 'gray.200';
    }
  };

  // Add the confirmation dialog
  const renderConfirmationDialog = () => (
    <AlertDialog
      isOpen={showConfirmDialog}
      leastDestructiveRef={cancelRef}
      onClose={() => setShowConfirmDialog(false)}
    >
      <AlertDialogOverlay>
        <AlertDialogContent>
          <AlertDialogHeader fontSize="lg" fontWeight="bold">
            Confirm Action
          </AlertDialogHeader>

          <AlertDialogBody>
            {pendingStage !== null && (
              <Text>Are you sure you want to proceed?</Text>
            )}
          </AlertDialogBody>

          <AlertDialogFooter>
            <Button ref={cancelRef} onClick={() => setShowConfirmDialog(false)}>
              Cancel
            </Button>
            <Button
              colorScheme="teal"
              onClick={() => {
                if (pendingStage !== null) {
                  proceedToNextStage(pendingStage);
                }
                setShowConfirmDialog(false);
              }}
              ml={3}
            >
              Proceed
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialogOverlay>
    </AlertDialog>
  );

  // Check if this is a recovered session
  useEffect(() => {
    if (images.length > 0 || currentStage > 1) {
      toast({
        title: "Session Restored",
        description: "Your previous work has been recovered.",
        status: "info",
        duration: 3000,
        isClosable: true,
      });
    }
  }, []);

  // Add function to analyze with multiple models
  const startMultiModelAnalysis = async () => {
    if (!preprocessingSettings) {
      toast({ title: 'Missing Configuration', description: 'Please ensure settings are configured.', status: 'warning' });
      return;
    }
    if (modelsToCompare.length === 0) {
      toast({ title: 'No Models Selected', description: 'Please select at least one model to compare.', status: 'warning' });
      return;
    }

    setIsAnalyzing(true);
    setComparisonResults({});

    // --- Add User Notification for AI Cold Start --- V
    toast({
      title: "Starting Multi-Model Analysis...",
      description: `Analyzing with ${modelsToCompare.length} models. This may take several minutes.`,
      status: "info",
      duration: 6000,
      isClosable: true,
    });

    try {
      const results: Record<string, DirectAnalysisResult> = {};
      
      // Process each model in sequence
      for (let i = 0; i < modelsToCompare.length; i++) {
        const modelId = modelsToCompare[i];
        const modelInfo = AVAILABLE_MODELS.find(m => m.id === modelId);
        const modelName = modelInfo?.name || modelId;
        
        setAnalysisProgress({
          stage: 'processing',
          progress: i / modelsToCompare.length,
          message: `Analyzing with model ${i + 1} of ${modelsToCompare.length}: ${modelName}`
        });

        // Run analysis with this model
        const currentImage = images[activeImageIndex];
        if (!currentImage) {
          throw new Error("No image available for analysis");
        }

        const response = await fetch(API_ENDPOINTS.ANALYZE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_data: currentImage,
            settings: preprocessingSettings,
            model_id: modelId
          }),
        });

        const modelResult = await response.json();
        if (!response.ok || modelResult?.error) {
          throw new Error(modelResult?.error || `Analysis with ${modelName} failed with status ${response.status}`);
        }
        
        // Store this model's result
        results[modelId] = modelResult;
      }

      // Update progress to complete
      setAnalysisProgress({
        stage: 'complete',
        progress: 1.0,
        message: 'Multi-model analysis complete'
      });

      // Store all results
      setComparisonResults(results);
      
      // Also set the first model's result as the main result for display
      if (Object.keys(results).length > 0) {
        const firstModelId = Object.keys(results)[0];
        setAnalysisResults(results[firstModelId]);
        setSelectedModel(firstModelId);
      }
      
      setCurrentStage(6);
      toast({ 
        title: "Multi-Model Analysis Complete!", 
        description: `Completed analysis with ${modelsToCompare.length} models.`,
        status: "success", 
        duration: 3000 
      });

    } catch (error: any) {
      console.error("Multi-Model Analysis Error:", error);
      toast({
        title: 'Analysis Failed', 
        description: error.message, 
        status: 'error',
        duration: 9000, 
        isClosable: true 
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const [isClient, setIsClient] = useState(false);
  
  // Fix hydration error by ensuring client-side only rendering for dynamic content
  useEffect(() => {
    setIsClient(true);
  }, []);

  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => { setHasMounted(true); }, []);

  useEffect(() => {
    setSplitAssignments(splitTiles.map(tile => ({
      id: tile.id,
      split: (tile as any).split || 'train'
    })));
  }, [splitTiles]);

  // Add this state at the top of Home:
  const [inpaintingEnabledTiles, setInpaintingEnabledTiles] = useState<{[tileId: string]: boolean}>({});

  // ADDED: State to track if analysis has been attempted since entering stage 6
  const [hasAttemptedAnalysisOnStage6, setHasAttemptedAnalysisOnStage6] = useState(false);

  // In Home component, after useState for previewIndex:
  useEffect(() => {
    // When entering Feature Engineering, default previewIndex to 0 if there are split tiles with assignment
    if (currentStage === 8 && splitTiles.filter(tile => tile.split).length > 0) {
      setPreviewIndex(0);
    }
    // Optionally, reset augPreview
    // setAugPreview(null);
  }, [currentStage, splitTiles]);

  // ADDED: useEffect to trigger analysis if stage 6 is entered without results
  useEffect(() => {
    if (currentStage === 6) {
      if (!analysisResults && !isAnalyzing && !hasAttemptedAnalysisOnStage6) {
        console.log("Stage 6 entered, no results, no analysis in progress, and no prior attempt this session. Triggering startDirectAnalysis.");
        setHasAttemptedAnalysisOnStage6(true); // Mark that an attempt is being made
        startDirectAnalysis();
      }
    } else {
      // Reset the flag when navigating away from stage 6, so analysis can be attempted if user returns
      if (hasAttemptedAnalysisOnStage6) {
        console.log("Navigated away from stage 6, resetting analysis attempt flag.");
        setHasAttemptedAnalysisOnStage6(false);
      }
    }
  }, [currentStage, analysisResults, isAnalyzing, startDirectAnalysis, hasAttemptedAnalysisOnStage6]);

  // Add state for tiles
  const [tiles, setTiles] = useState<SplitTile[]>([]);

  // Update handleAutoMask function
  const handleAutoMask = async (tileId: string, settings: MaskSettingsType) => {
    try {
      const tile = splitTiles.find(t => t.id === tileId);
      if (!tile) return;

      // Extract base64 data from the tileDataUrl
      const base64Data = tile.tileDataUrl.split('base64,')[1];

      // Build mask settings
      let maskSettings: any = {
        threshold: settings.threshold,
        method: settings.method,
        invert: settings.invertMask,
      };

      // Add diameter for Cellpose
      if (settings.method === 'cellpose' && settings.diameter) {
        maskSettings.diameter = settings.diameter;
      }

      const response = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000'}/create-mask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image_data: base64Data,
          settings: {
            mask: maskSettings
          }
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create mask');
      }

      const { mask_image } = await response.json();
      
      setSplitTiles(prevTiles => prevTiles.map(t => 
        t.id === tileId 
          ? { ...t, autoMask: `data:image/png;base64,${mask_image}` }
          : t
      ));
    } catch (error) {
      console.error('Error creating mask:', error);
      // Handle error appropriately
    }
  };

  // Update the masking stage render
  {currentStage === 4 && (
    <Box>
      <Heading size="md" mb={4}>Create Masks</Heading>
      {tiles.map(tile => (
        <Box key={tile.id} mb={4}>
          <MaskChoice
            tile={{ ...tile, pixelSizeUm: 0.5 }}
            onManualMask={() => setAnnotationTile(tile)}
            onAutoMask={(settings) => handleAutoMask(tile.id, settings as MaskSettingsType)}
            onGenerateAll={handleGenerateAllMasks}
          />
        </Box>
      ))} 
    </Box>
  )}

  if (!hasMounted) return null;

  // StepsBar: update to be 100vw wide, responsive, and only show if currentStage !== 0
  const StepsBar = (
    <Box
      w="100vw"
      px={0}
      py={2}
      position="sticky"
      top={0}
      zIndex={10}
      bg="white"
      boxShadow="sm"
      // Remove overflowX="auto"
    >
      <HStack
        spacing={2}
        w="100%"
        maxW="100vw"
        justify="center"
        flexWrap="wrap" // Always allow wrapping
        alignItems="center"
      >
        {[
          { step: 1, title: 'Upload', desc: 'Upload your microscope images' },
          { step: 2, title: 'Restore', desc: 'Restore or enhance image quality before preprocessing' },
          { step: 3, title: 'Preprocess', desc: 'Adjust image settings' },
          { step: 4, title: 'Split Review', desc: 'Review image regions' },
          { step: 5, title: 'Masking', desc: 'Create and edit masks' },
          { step: 6, title: 'Inpainting', desc: 'Enhance dark areas' },
          { step: 7, title: 'Analyze', desc: 'Run stomata detection' },
          { step: 8, title: 'Dataset Split', desc: 'Split your data into train/val/test sets' },
          { step: 9, title: 'Feature Engineering', desc: 'Apply feature engineering' },
          { step: 10, title: 'Model Selection', desc: 'Select a model or ensemble' },
          { step: 11, title: 'Training', desc: 'Train your model' },
          { step: 12, title: 'Evaluation', desc: 'Evaluate your model' },
          { step: 13, title: 'Explainable AI', desc: 'Explain your model' },
          { step: 14, title: 'Optimization', desc: 'Optimize your model' },
          { step: 15, title: 'Export', desc: 'Export your model' },
          { step: 16, title: 'Results', desc: 'View analysis results' }
        ].map(({ step, title }) => {
          const isActive = currentStage === step;
          return (
            <Box
              key={step}
              p={{ base: 1, md: 2 }}
              px={{ base: 2, md: 4 }}
              borderWidth={2}
              borderRadius="full"
              bg={isActive ? "teal.400" : "gray.50"}
              color={isActive ? "white" : "gray.700"}
              borderColor={isActive ? "teal.500" : "gray.200"}
              boxShadow={isActive ? "md" : "none"}
              cursor="pointer"
              minW={{ base: '70px', md: '110px' }}
              textAlign="center"
              fontSize={{ base: 'xs', md: 'sm' }}
              transition="all 0.2s"
              _hover={{
                bg: isActive ? "teal.500" : "gray.100",
                transform: "scale(1.05)",
              }}
              onClick={() => setCurrentStage(step)}
            >
              <VStack spacing={0}>
                <Circle size={{ base: '22px', md: '28px' }} bg={isActive ? "white" : "teal.100"} color={isActive ? "teal.500" : "teal.700"} mb={1} boxShadow={isActive ? "md" : undefined}>
                  <Text fontWeight="bold" fontSize={{ base: 'sm', md: 'md' }}>{step}</Text>
                </Circle>
                <Text fontWeight="semibold" fontSize={{ base: 'xs', md: 'sm' }}>{title}</Text>
              </VStack>
            </Box>
          );
        })}
      </HStack>
    </Box>
  );

  // 2. Move the analysis step after training in the workflow steps array
  const workflowSteps = [
    { step: 1, title: 'Upload', desc: 'Upload your microscope images' },
    { step: 2, title: 'Restore', desc: 'Restore or enhance image quality before preprocessing' },
    { step: 3, title: 'Preprocess', desc: 'Adjust image settings' },
    { step: 4, title: 'Split Review', desc: 'Review image regions' },
    { step: 5, title: 'Masking', desc: 'Create and edit masks' },
    { step: 6, title: 'Inpainting', desc: 'Enhance dark areas' },
    { step: 7, title: 'Analyze', desc: 'Run stomata detection' },
    { step: 8, title: 'Dataset Split', desc: 'Split your data into train/val/test sets' },
    { step: 9, title: 'Feature Engineering', desc: 'Apply feature engineering' },
    { step: 10, title: 'Model Selection', desc: 'Select a model or ensemble' },
    { step: 11, title: 'Training', desc: 'Train your model' },
    { step: 12, title: 'Evaluation', desc: 'Evaluate your model' },
    { step: 13, title: 'Explainable AI', desc: 'Explain your model' },
    { step: 14, title: 'Optimization', desc: 'Optimize your model' },
    { step: 15, title: 'Export', desc: 'Export your model' },
    { step: 16, title: 'Results', desc: 'View analysis results' }
  ];

  // 3. Update validateStageTransition for analysis step (now step 10)
  const validateStageTransition = (currentStage: number, nextStage: number): boolean => {
    // Allow going back to any previous stage
    if (nextStage < currentStage) return true;
    // Validate stage transitions
    switch (currentStage) {
      case 1: // Upload to Preprocessing
        return images.length > 0;
      case 2: // Preprocessing to Split Review
        return true;
      case 3: // Split Review to Masking
        return splitTiles.some(tile => tile.selected);
      case 4: // Masking to Inpainting/Analysis
        return splitTiles.some(tile => tile.selectedMaskType !== 'none');
      case 5: // Inpainting to Dataset Split
        return true;
      case 6: // Dataset Split to Feature Engineering
        return true;
      case 7: // Feature Engineering to Model Selection
        return true;
      case 8: // Feature Engineering to Model Selection
        return true;
      case 9: // Model Selection to Training
        return selectedModel !== '';
      case 10: // Training to Analyze
        return modelIsTrained;
      case 11: // Analyze to Evaluation
        return analysisResults !== null;
      default:
        return false;
    }
  };

  // 5. In the Training step (case 9), set modelIsTrained to true after training completes
  // Example (pseudo):
  // await runTraining();
  // setModelIsTrained(true);

  const handleStageTransition = (nextStage: number) => {
    console.log('[DEBUG] handleStageTransition called. Current:', currentStage, 'Next:', nextStage, 'Selected Model:', selectedModel, 'isAnalyzing:', isAnalyzing);

    const isValid = validateStageTransition(currentStage, nextStage);
    console.log('[DEBUG] validateStageTransition returned:', isValid);

    if (!isValid) {
      const errorMessage = getStageTransitionError(currentStage);
      console.log('[DEBUG] Stage transition validation failed:', errorMessage);
      toast({
        title: "Cannot proceed",
        description: errorMessage,
        status: "warning",
        duration: 3000,
        isClosable: true
      });
      return;
    }

    const showConfirmation = shouldShowConfirmation(currentStage, nextStage);
    console.log('[DEBUG] shouldShowConfirmation returned:', showConfirmation);

    if (showConfirmation) {
      console.log('[DEBUG] Showing confirmation dialog for stage:', nextStage);
      setPendingStage(nextStage);
      setShowConfirmDialog(true);
      return;
    }

    console.log('[DEBUG] Proceeding to next stage directly:', nextStage);
    proceedToNextStage(nextStage);
  };

  // Handler to open annotation modal
  const handleDrawMask = (tile: SplitTile) => {
    console.log('handleDrawMask called', tile);
    setAnnotationTile(tile);
  };

  // Stub for auto mask generation (replace with backend call as needed)
  function generateAutoMaskForTile(tile: SplitTile): Promise<string> {
    // TODO: Replace with backend call to generate mask for the tile
    // For now, return a transparent PNG as a placeholder
    const width = 256, height = 256;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
    }
    return Promise.resolve(canvas.toDataURL('image/png'));
  }


  // Add this handler near the other handlers in Home:
  const handleResetMask = (tileId: string) => {
    setSplitTiles(prev =>
      prev.map(tile =>
        tile.id === tileId
          ? { ...tile, manualMask: undefined, autoMask: undefined, selectedMaskType: 'none' }
          : tile
      )
    );
  };

  // Add this handler near the other handlers in Home:
  const handleResetAllMasks = () => {
    setSplitTiles(JSON.parse(JSON.stringify(originalSelectedTiles)));
  };

  const handleGenerateAllMasks = async (settings: MaskSettingsType) => {
    try {
      setIsAnalyzing(true);
      for (const tile of tiles) {
        await handleAutoMask(tile.id, settings);
      }
      setIsAnalyzing(false);
    } catch (error) {
      console.error('Error generating all masks:', error);
      setIsAnalyzing(false);
    }
  };

  // 3. Main render logic
  if (currentStage === 0) {
    return (
      <Box w="100vw" minH="100vh" bg="gray.50">
        {/* StepsBar hidden on welcome page */}
        <Box display="flex" alignItems="center" justifyContent="center" minH="80vh">
          <Box bg="white" p={10} borderRadius="2xl" boxShadow="2xl" maxW="500px" textAlign="center">
            <Heading size="lg" mb={4}>Welcome to the Barley Stomata Analysis App</Heading>
            <Text fontSize="md" mb={6}>
              Created by <b>David Temitope Momoh-Olle</b><br/>
              Masters Student<br/>
              Dissertation & Project: Automated Tracking and Analysis of Stomata in Barley Microscopy Images
            </Text>
            <Text fontSize="md" mb={8}>
              This application is designed to help researchers and students upload, preprocess, and analyze barley leaf microscopy images for stomata detection and quantification. The workflow guides you through each step, from image upload to advanced analysis and results export.
            </Text>
            <Button colorScheme="teal" size="lg" onClick={() => setCurrentStage(1)}>
              Start Analysis
            </Button>
          </Box>
        </Box>
      </Box>
    );
  }

  return (
    <Box w="100vw" minH="100vh" bg="gray.50">
      {/* StepsBar always visible except on welcome page */}
      {currentStage !== 0 && StepsBar}
      <Box w="100%" px={{ base: 2, md: 8 }} py={8} maxW="1800px" mx="auto">
        {currentStage === 1 ? (
          <VStack spacing={6}>
            <Heading size="md">Upload Images</Heading>
            <ImageUpload onUpload={handleUpload} />
            <Button colorScheme="teal" onClick={() => handleStageTransition(2)} isDisabled={images.length === 0}>
              Next: Proceed to Preprocessing
            </Button>
          </VStack>
        ) : (
          renderCurrentStage()
        )}
      </Box>
      {process.env.NODE_ENV !== 'production' && currentStage !== 0 && (
        <Button
          position="fixed"
          bottom={4}
          left={4}
          zIndex={3000}
          size="sm"
          colorScheme="gray"
          onClick={() => setCurrentStage(0)}
          opacity={0.7}
          _hover={{ opacity: 1 }}
        >
          Back to Welcome
        </Button>
      )}
      {/* Clear Session / Reset App button for recovery */}
      {(images.length === 0 && currentStage !== 0) && (
        <Button
          colorScheme="red"
          position="fixed"
          bottom={4}
          right={4}
          zIndex={3000}
          onClick={() => {
            sessionStorage.clear();
            setCurrentStage(0);
            setImages([]);
            setPreprocessingSettings(defaultPreprocessingSettings);
            setAnalysisResults(null);
            setSplitTiles([]);
            toast({
              title: "Session Cleared",
              description: "The app has been reset. You can start over.",
              status: "info",
            });
          }}
        >
          Clear Session / Reset App
        </Button>
      )}

      {/* Fullscreen Mask Modal */}
      <Modal isOpen={fullscreenMaskTile !== null} onClose={() => setFullscreenMaskTile(null)} size="6xl" isCentered motionPreset="slideInBottom">
        <ModalOverlay bg="blackAlpha.700" backdropFilter="blur(4px)" />
        <ModalContent borderRadius="2xl" boxShadow="2xl" bg="white" maxW="90vw">
          <ModalHeader textAlign="center" fontSize={{ base: "xl", md: "2xl" }} fontWeight="bold" letterSpacing="wide">
            Tile Fullscreen View
          </ModalHeader>
          <ModalCloseButton size="lg" />
          <ModalBody p={{ base: 2, md: 6 }}>
            {fullscreenMaskTile !== null && (
              <Box
                w="100%"
                display="flex"
                flexDirection={{ base: "column", md: "row" }}
                alignItems="center"
                justifyContent="center"
                gap={{ base: 6, md: 10 }}
              >
                <Box
                  flex="1"
                  bg="gray.50"
                  borderRadius="xl"
                  boxShadow="lg"
                  p={4}
                  display="flex"
                  flexDirection="column"
                  alignItems="center"
                  mb={{ base: 4, md: 0 }}
                  maxW={{ base: "100%", md: "48%" }}
                >
                  <Text fontWeight="semibold" fontSize="lg" mb={2}>
                    Original Tile
                  </Text>
                  <Image
                    src={fullscreenMaskTile.tileDataUrl}
                    alt="Original Tile"
                    maxH={{ base: "40vh", md: "60vh" }}
                    maxW="100%"
                    objectFit="contain"
                    borderRadius="md"
                    boxShadow="md"
                    transition="transform 0.2s"
                    _hover={{ transform: "scale(1.04)" }}
                  />
                </Box>

                <Box display={{ base: "none", md: "block" }} h="60vh" w="2px" bg="gray.200" borderRadius="full" />

                <Box
                  flex="1"
                  bg="gray.50"
                  borderRadius="xl"
                  boxShadow="lg"
                  p={4}
                  display="flex"
                  flexDirection="column"
                  alignItems="center"
                  maxW={{ base: "100%", md: "48%" }}
                >
                  <Text fontWeight="semibold" fontSize="lg" mb={2}>
                    Mask Preview
                  </Text>
                  {fullscreenMaskTile.maskDataUrl ? (
                    <Image
                      src={fullscreenMaskTile.maskDataUrl}
                      alt="Mask Preview"
                      maxH={{ base: "40vh", md: "60vh" }}
                      maxW="100%"
                      objectFit="contain"
                      borderRadius="md"
                      boxShadow="md"
                      transition="transform 0.2s"
                      _hover={{ transform: "scale(1.04)" }}
                    />
                  ) : (
                    <Text color="gray.500" mt={4}>No mask available for this tile</Text>
                  )}
                </Box>
              </Box>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* Manual Annotation Modal with annotation tool */}
      {annotationTile && (
        <PolygonMaskModal
          tile={annotationTile}
          onClose={() => setAnnotationTile(null)}
          onSave={(ellipses) => {
            // Get image size
            const img = new window.Image();
            img.src = annotationTile.tileDataUrl;
            img.onload = () => {
              const width = img.naturalWidth || 400;
              const height = img.naturalHeight || 400;
              const maskDataUrl = generateEllipseMaskDataUrl(
                annotationTile.tileDataUrl,
                ellipses,
                width,
                height
              );
              setSplitTiles(prev => {
                const updated = prev.map(tile =>
                  tile.id === annotationTile.id
                    ? ({ ...tile, manualMask: maskDataUrl, selectedMaskType: 'manual' as const } as SplitTile)
                    : tile
                );
                debugger;
                console.log('Manual mask saved, updated splitTiles:', updated);
                return updated;
              });
              setAnnotationTile(null);
            };
          }}
        />
      )}
    </Box>
  );
}

// Place this before handlePreviewAugmentation
function applyAugmentationToImage(
  imgUrl: string,
  featureEngSettings: {
    rotation: number;
    flip: boolean;
    contrast: number;
    brightness: number;
    scale: number;
    noise: number;
  }
): Promise<string> {
  return new Promise<string>((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(imgUrl);
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.save();
      // Rotation
      if (featureEngSettings.rotation !== 0) {
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((featureEngSettings.rotation * Math.PI) / 180);
        ctx.translate(-canvas.width / 2, -canvas.height / 2);
      }
      // Flip
      if (featureEngSettings.flip) {
        ctx.scale(-1, 1);
        ctx.drawImage(img, -canvas.width, 0, canvas.width, canvas.height);
      } else {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      ctx.restore();
      // Contrast & Brightness
      let imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let data = imageData.data;
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.min(255, Math.max(0, ((data[i] - 128) * featureEngSettings.contrast + 128) + featureEngSettings.brightness));
        data[i+1] = Math.min(255, Math.max(0, ((data[i+1] - 128) * featureEngSettings.contrast + 128) + featureEngSettings.brightness));
        data[i+2] = Math.min(255, Math.max(0, ((data[i+2] - 128) * featureEngSettings.contrast + 128) + featureEngSettings.brightness));
      }
      ctx.putImageData(imageData, 0, 0);
      // Noise
      if (featureEngSettings.noise > 0) {
        imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const noise = (Math.random() - 0.5) * 2 * featureEngSettings.noise * 255;
          data[i] = Math.min(255, Math.max(0, data[i] + noise));
          data[i+1] = Math.min(255, Math.max(0, data[i+1] + noise));
          data[i+2] = Math.min(255, Math.max(0, data[i+2] + noise));
        }
        ctx.putImageData(imageData, 0, 0);
      }
      // Scale
      if (featureEngSettings.scale !== 1.0) {
        const scaledCanvas = document.createElement('canvas');
        scaledCanvas.width = canvas.width * featureEngSettings.scale;
        scaledCanvas.height = canvas.height * featureEngSettings.scale;
        const scaledCtx = scaledCanvas.getContext('2d');
        if (scaledCtx) {
          scaledCtx.drawImage(canvas, 0, 0, scaledCanvas.width, scaledCanvas.height);
          resolve(scaledCanvas.toDataURL('image/jpeg', 0.9));
          return;
        }
      }
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.src = imgUrl;
  });
}


