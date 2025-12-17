'use client';

import {
  Box,
  Grid,
  Text,
  Progress,
  VStack,
  HStack,
  Image,
  Stat,
  StatLabel,
  StatNumber,
  StatHelpText,
  StatArrow,
  Badge,
  Button,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  SimpleGrid,
  IconButton,
  Tooltip,
  useDisclosure,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  Slider,
  SliderTrack,
  SliderFilledTrack,
  SliderThumb,
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerOverlay,
  DrawerContent,
  DrawerCloseButton,
  Select,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Switch,
  FormControl,
  FormLabel,
  Card,
  CardHeader,
  CardBody,
  Heading,
  ButtonGroup
} from '@chakra-ui/react';
import { FiDownload, FiChevronDown, FiEdit2, FiFilter, FiEye, FiEyeOff, FiZoomIn, FiZoomOut } from 'react-icons/fi';
import { DownloadIcon, AddIcon, CheckIcon, ChevronUpIcon, ChevronDownIcon, RepeatIcon } from '@chakra-ui/icons';
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';

interface BackendDetection {
  id: string;
  confidence: number;
  bbox: [number, number, number, number]; // [x_min, y_min, width, height] in pixels relative to original image size
  area: number;
  type: 'stomata' | 'artifact' | 'uncertain';
}

interface SingleAnalysisResult {
  modelType: string;
  modelUsed: string;
  count: number;
  confidence: number;
  density?: number;
  qualityMetrics?: { focusScore: number; contrastScore: number; };
  segmentation?: {
    regions: BackendDetection[];
  };
  stomataSize?: {
    mean: number;
    median: number;
    std: number;
    min: number;
    max: number;
    unit: string;
    measurements: Array<{
      id: string;
      width: number;
      height: number;
      area: number;
    }>;
  };
}

interface BackendResult {
  original: string;
  enhanced: string;
  binary_mask: string;
  colored_mask: string;
  overlay: string;
  metrics: {
    num_stomata: number;
    flow_threshold: number;
    cellprob_threshold: number;
    diameter: number;
    avg_flow_magnitude: number;
    max_flow_magnitude: number;
  };
  model_id: string;
  magnification: number;
  image_dimensions: {
    width: number;
    height: number;
  };
  analyses: Array<SingleAnalysisResult>;
  image: {
    filename: string;
    width: number;
    height: number;
  };
  originalImage: string;
  processedImage: string;
  calibrationUsed?: {
    pixelSize?: number;
  };
  settingsApplied?: Record<string, any>;
  stomataSize?: {
    mean: number;
    median: number;
    std: number;
    min: number;
    max: number;
    unit: string;
    measurements: Array<{
      id: string;
      width: number;
      height: number;
      area: number;
    }>;
  };
}

interface AnalysisResultsProps {
  results: BackendResult;
  onRetry: () => void;
  isLoading: boolean;
  onSaveAnnotations: (annotations: Annotation[]) => void;
  onUpdateDetection: (id: string, type: 'stomata' | 'artifact' | 'uncertain') => void;
  showControls?: boolean;
  initialView?: 'original' | 'enhanced' | 'binary' | 'colored' | 'overlay';
  showMetricsPanel?: boolean;
  hideVisualization?: boolean;
}

interface FilterSettings {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  confidenceThreshold: number;
  showStomata: boolean;
  showArtifacts: boolean;
  showUncertain: boolean;
  showAnnotations: boolean;
  showBoundingBoxes: boolean;
  showLabels: boolean;
  showConfidence: boolean;
}

interface Annotation {
  id: string;
  type: 'stomata' | 'artifact' | 'note';
  x: number;
  y: number;
  label?: string;
}

export function AnalysisResults({
  results,
  onRetry,
  isLoading,
  onSaveAnnotations,
  onUpdateDetection,
  showControls = true,
  initialView = 'colored',
  showMetricsPanel = true,
  hideVisualization = false,
}: AnalysisResultsProps): JSX.Element {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { isOpen: isDrawerOpen, onOpen: onDrawerOpen, onClose: onDrawerClose } = useDisclosure();
  const [activeView, setActiveView] = useState<'original' | 'enhanced' | 'binary' | 'colored' | 'overlay'>('overlay');
  const [showMetrics, setShowMetrics] = useState(true);
  const [opacity, setOpacity] = useState(0.7);
  const [zoom, setZoom] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [filters, setFilters] = useState<FilterSettings>({
    brightness: 0,
    contrast: 1,
    saturation: 1,
    blur: 0,
    confidenceThreshold: 0.5,
    showStomata: true,
    showArtifacts: true,
    showUncertain: true,
    showAnnotations: true,
    showBoundingBoxes: true,
    showLabels: true,
    showConfidence: true,
  });
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedAnnotationType, setSelectedAnnotationType] = useState<Annotation['type']>('stomata');
  const [isDrawing, setIsDrawing] = useState(false);
  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [showSegmentation, setShowSegmentation] = useState(true);
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);
  const [segmentationOpacity, setSegmentationOpacity] = useState(0.5);
  const [showDetections, setShowDetections] = useState(true);
  const [detectionOpacity, setDetectionOpacity] = useState(0.7);
  const [selectedModelIndex, setSelectedModelIndex] = useState(0);

  const currentDisplayAnalysis = useMemo<SingleAnalysisResult | undefined>(() => results?.analyses?.[selectedModelIndex], [results, selectedModelIndex]);
  const currentDetections = useMemo(() => currentDisplayAnalysis?.segmentation?.regions || [], [currentDisplayAnalysis]);
  const stomataCount = useMemo(() => currentDisplayAnalysis?.count || 0, [currentDisplayAnalysis]);
  const densityText = useMemo(() => {
    if (currentDisplayAnalysis?.density !== undefined && currentDisplayAnalysis.density !== null) {
      return currentDisplayAnalysis.density.toFixed(2);
    } else if (results.calibrationUsed?.pixelSize) {
      return "Calculation Error";
    } else {
      return "N/A";
    }
  }, [currentDisplayAnalysis, results.calibrationUsed]);

  const helpTextForDensity = useMemo(() => {
    if (currentDisplayAnalysis?.density !== undefined && currentDisplayAnalysis.density !== null) {
      return `Based on Pixel Size: ${results.calibrationUsed?.pixelSize || 'Unknown'} µm`;
    } else if (results.calibrationUsed?.pixelSize) {
      return "Pixel size known, but density missing from results.";
    } else {
      return "Requires calibration (pixel size) for calculation.";
    }
  }, [currentDisplayAnalysis, results.calibrationUsed]);

  const drawDetections = useCallback(() => {
    if (!canvasRef.current || !imageRef.current || !showDetections || !currentDetections.length) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = imageRef.current;
    if (!ctx) return;

    const displayWidth = img.offsetWidth;
    const displayHeight = img.offsetHeight;
    const naturalWidth = img.naturalWidth || results.image.width;
    const naturalHeight = img.naturalHeight || results.image.height;

    canvas.width = displayWidth;
    canvas.height = displayHeight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const scaleX = displayWidth / naturalWidth;
    const scaleY = displayHeight / naturalHeight;

    ctx.globalAlpha = detectionOpacity;
    ctx.lineWidth = 2;

    currentDetections.forEach(det => {
      const [x, y, w, h] = det.bbox;

      const canvasX = x * scaleX;
      const canvasY = y * scaleY;
      const canvasW = w * scaleX;
      const canvasH = h * scaleY;

      switch (det.type) {
        case 'stomata':
          ctx.strokeStyle = 'rgba(0, 255, 0, 1)';
          break;
        case 'artifact':
          ctx.strokeStyle = 'rgba(255, 0, 0, 1)';
          break;
        case 'uncertain':
          ctx.strokeStyle = 'rgba(255, 255, 0, 1)';
          break;
        default:
          ctx.strokeStyle = 'rgba(200, 200, 200, 1)';
      }

      ctx.strokeRect(canvasX, canvasY, canvasW, canvasH);
    });

    ctx.globalAlpha = 1.0;
  }, [showDetections, currentDetections, detectionOpacity, results.image.width, results.image.height]);

  useEffect(() => {
    const img = imageRef.current;
    if (img) {
      if (img.complete) {
        drawDetections();
      } else {
        img.onload = () => {
          drawDetections();
        };
      }
    }

    const handleResize = () => drawDetections();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (img) img.onload = null;
    };
  }, [drawDetections]);

  const handleExport = (format: 'json' | 'csv' | 'image') => {
    const baseFilename = results.image.filename.split('.')[0] || 'analysis';
    const analysisDataForExport = currentDisplayAnalysis;
    if (!analysisDataForExport) return;

    if (format === 'image') {
      const exportCanvas = document.createElement('canvas');
      const exportCtx = exportCanvas.getContext('2d');
      if (!exportCtx) return;

      const originalImg = new window.Image();
      originalImg.onload = () => {
        exportCanvas.width = originalImg.naturalWidth;
        exportCanvas.height = originalImg.naturalHeight;
        exportCtx.drawImage(originalImg, 0, 0);
        exportCtx.lineWidth = Math.max(2, originalImg.naturalWidth / 500);

        const regionsToExport: BackendDetection[] = analysisDataForExport.segmentation?.regions || [];

        regionsToExport.forEach((det: BackendDetection) => {
          const [x, y, w, h] = det.bbox;
          switch (det.type) {
            case 'stomata': exportCtx.strokeStyle = 'rgba(0, 255, 0, 1)'; break;
            case 'artifact': exportCtx.strokeStyle = 'rgba(255, 0, 0, 1)'; break;
            case 'uncertain': exportCtx.strokeStyle = 'rgba(255, 255, 0, 1)'; break;
            default: exportCtx.strokeStyle = 'rgba(200, 200, 200, 1)';
          }
          exportCtx.strokeRect(x, y, w, h);
        });

      const link = document.createElement('a');
        link.href = exportCanvas.toDataURL('image/png');
        link.download = `${baseFilename}_${analysisDataForExport.modelUsed}_detections.png`;
      link.click();
      };
      originalImg.onerror = () => console.error("Export failed: Original image could not load");
      originalImg.src = results.originalImage;
      return;
    }

    const exportData = {
      image: results.image,
      analysis: analysisDataForExport,
      calibration: results.calibrationUsed,
      settings: results.settingsApplied
    };

    if (format === 'json') {
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseFilename}_analysis_${analysisDataForExport.modelUsed}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }

    if (format === 'csv') {
      const headers = ['Image', 'Width', 'Height', 'Model', 'Total Stomata Count', 'Detection ID', 'Detection Type', 'Confidence', 'X_min', 'Y_min', 'Width', 'Height'];
      const rows = analysisDataForExport.segmentation?.regions?.map((det: any) => [
          results.image.filename,
          results.image.width,
          results.image.height,
        analysisDataForExport.modelUsed,
        analysisDataForExport.count,
        det.id,
        det.type,
        det.confidence?.toFixed(4) ?? 'N/A',
        det.bbox?.[0] ?? 'N/A',
        det.bbox?.[1] ?? 'N/A',
        det.bbox?.[2] ?? 'N/A',
        det.bbox?.[3] ?? 'N/A',
      ]) || [];

      const csv = [headers.join(','), ...rows.map(row => row.join(','))].join('\n');

      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${baseFilename}_detections_${analysisDataForExport.modelUsed}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleZoom = (delta: number) => {
    setZoom(prev => Math.max(0.5, Math.min(3, prev + delta)));
  };

  const handleReset = () => {
    setZoom(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (zoom > 1) {
      const rect = imageRef.current?.getBoundingClientRect();
      if (rect) {
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setPosition({ x, y });
      }
    }
  };

  const handleFilterChange = (key: keyof FilterSettings, value: number) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (!isDrawing || !imageRef.current || !canvasRef.current) return;

    const rect = imageRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    const newAnnotation: Annotation = {
      id: Date.now().toString(),
      type: selectedAnnotationType,
      x,
      y,
    };

    setAnnotations(prev => [...prev, newAnnotation]);
  };

  const handleAnnotationDelete = (id: string) => {
    setAnnotations(prev => prev.filter(anno => anno.id !== id));
  };

  const handleAnnotationLabel = (id: string, label: string) => {
    setAnnotations(prev => prev.map(anno => 
      anno.id === id ? { ...anno, label } : anno
    ));
  };

  useEffect(() => {
    if (!canvasRef.current || !imageRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = imageRef.current.width;
    canvas.height = imageRef.current.height;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    annotations.forEach(anno => {
      const x = (anno.x / 100) * canvas.width;
      const y = (anno.y / 100) * canvas.height;

      ctx.beginPath();
      ctx.arc(x, y, 10, 0, 2 * Math.PI);
      ctx.fillStyle = anno.type === 'stomata' ? 'rgba(0, 255, 0, 0.5)' : 
                     anno.type === 'artifact' ? 'rgba(255, 0, 0, 0.5)' : 
                     'rgba(0, 0, 255, 0.5)';
      ctx.fill();

      if (anno.label) {
        ctx.fillStyle = 'black';
        ctx.font = '12px Arial';
        ctx.fillText(anno.label, x + 15, y + 5);
      }
    });
  }, [annotations]);

  const getActiveImage = () => {
    switch (activeView) {
      case 'original': return results.original;
      case 'enhanced': return results.enhanced;
      case 'binary': return results.binary_mask;
      case 'colored': return results.colored_mask;
      case 'overlay': return results.overlay;
      default: return results.overlay;
    }
  };

  if (!results || !currentDisplayAnalysis) {
    return <Text>No analysis results available or selected analysis is invalid.</Text>;
  }

  return (
      <VStack spacing={6} align="stretch">
      {results.analyses.length > 1 && (
        <FormControl w={{ base: '100%', md: '300px' }} mb={4}>
          <FormLabel htmlFor='results-model-select'>Viewing Analysis From</FormLabel>
          <Select
            id='results-model-select'
            value={selectedModelIndex}
            onChange={(e) => setSelectedModelIndex(parseInt(e.target.value, 10))}
          >
            {results.analyses.map((analysis, index) => (
              <option key={index} value={index}>
                {analysis.modelUsed || `Model ${index + 1}`}
              </option>
            ))}
          </Select>
        </FormControl>
      )}

      <SimpleGrid columns={{ base: 1, md: 2, lg: 4 }} spacing={6}>
        <StatCard label="Detected Stomata" value={stomataCount} />
        <StatCard label="Avg. Confidence" value={currentDisplayAnalysis.confidence?.toFixed(3) || 'N/A'} />
        <StatCard label="Density (per mm²)" value={densityText} helpText={helpTextForDensity} />
        <StatCard label="Model Used" value={currentDisplayAnalysis.modelUsed} />
      </SimpleGrid>

      {!hideVisualization && (
        <Card>
          <CardHeader>
            <HStack justify="space-between">
              <Heading size="md">Analysis Visualization</Heading>
              <HStack>
                <ButtonGroup size="sm" isAttached variant="outline">
                  <Button
                    onClick={() => setActiveView('original')}
                    isActive={activeView === 'original'}
                  >
                    Original
                  </Button>
                  <Button
                    onClick={() => setActiveView('enhanced')}
                    isActive={activeView === 'enhanced'}
                  >
                    Enhanced
                  </Button>
                  <Button
                    onClick={() => setActiveView('binary')}
                    isActive={activeView === 'binary'}
                  >
                    Binary
                  </Button>
                  <Button
                    onClick={() => setActiveView('colored')}
                    isActive={activeView === 'colored'}
                  >
                    Colored
                  </Button>
                  <Button
                    onClick={() => setActiveView('overlay')}
                    isActive={activeView === 'overlay'}
                  >
                    Overlay
                  </Button>
                </ButtonGroup>
                <IconButton
                  aria-label="Toggle metrics"
                  icon={showMetrics ? <FiEye /> : <FiEyeOff />}
                  onClick={() => setShowMetrics(!showMetrics)}
                  variant="ghost"
                />
              </HStack>
            </HStack>
          </CardHeader>
          <CardBody>
            <Box
              position="relative"
              w="100%"
              overflow="hidden"
              bg="gray.100"
              onMouseMove={handleMouseMove}
            >
              <Image
                ref={imageRef}
                src={getActiveImage()}
                alt={`${activeView} view`}
                objectFit="contain"
                w="100%"
                h="auto"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: `${position.x * 100}% ${position.y * 100}%`,
                }}
              />
              {showMetrics && (
                <Box
                  position="absolute"
                  top={4}
                  right={4}
                  bg="rgba(0, 0, 0, 0.7)"
                  color="white"
                  p={3}
                  borderRadius="md"
                  fontSize="sm"
                >
                  <VStack align="start" spacing={1}>
                    <Text>Width: {results.image_dimensions.width}px</Text>
                    <Text>Height: {results.image_dimensions.height}px</Text>
                    <Text>Zoom: {(zoom * 100).toFixed(0)}%</Text>
                  </VStack>
                </Box>
              )}
            </Box>
            
            <HStack mt={4} justify="space-between">
              <HStack>
                <Text fontSize="sm">Opacity:</Text>
                <Slider
                  aria-label='opacity-slider'
                  value={opacity}
                  min={0.1}
                  max={1}
                  step={0.1}
                  onChange={setOpacity}
                  w="150px"
                >
                  <SliderTrack>
                    <SliderFilledTrack />
                  </SliderTrack>
                  <SliderThumb />
                </Slider>
            </HStack>
              <HStack>
                              <IconButton
                                aria-label="Zoom in"
                      icon={<FiZoomIn />}
                      onClick={() => handleZoom(0.1)}
                                size="sm"
                              />
                              <IconButton
                                aria-label="Zoom out"
                      icon={<FiZoomOut />}
                      onClick={() => handleZoom(-0.1)}
                                size="sm"
                              />
                              <IconButton
                    aria-label="Reset view"
                                icon={<RepeatIcon />}
                    onClick={handleReset}
                                size="sm"
                              />
                          </HStack>
                            </HStack>
          </CardBody>
        </Card>
      )}

          <Modal isOpen={isOpen} onClose={onClose} size="full">
            <ModalOverlay />
            <ModalContent>
              <ModalHeader>Image Details</ModalHeader>
              <ModalCloseButton />
              <ModalBody>
                <SimpleGrid columns={2} spacing={4}>
                  <Box>
                    <Text fontSize="sm" color="gray.600" mb={1}>Original Image</Text>
                    <Image
                      src={results.originalImage}
                      alt="Original"
                      maxH="80vh"
                      fit="contain"
                      borderRadius="md"
                    />
                  </Box>
                  <Box>
                    <Text fontSize="sm" color="gray.600" mb={1}>Processed Image</Text>
                    <Image
                      src={results.processedImage}
                      alt="Processed"
                      maxH="80vh"
                      fit="contain"
                      borderRadius="md"
                    />
                  </Box>
                </SimpleGrid>
              </ModalBody>
            </ModalContent>
          </Modal>
        </VStack>
    );
}

interface StatCardProps {
  label: string;
  value: string | number;
  helpText?: string;
}

function StatCard({ label, value, helpText }: StatCardProps) {
  return (
    <Card variant="outline" p={4}>
      <Stat>
        <StatLabel color="gray.600">{label}</StatLabel>
        <StatNumber>{value}</StatNumber>
        {helpText && <StatHelpText>{helpText}</StatHelpText>}
      </Stat>
    </Card>
  );
}