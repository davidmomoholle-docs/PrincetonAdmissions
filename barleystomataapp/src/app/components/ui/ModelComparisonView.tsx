import { useState } from 'react';
import {
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  Image,
  Select,
  SimpleGrid,
  Stat,
  StatGroup,
  StatLabel,
  StatNumber,
  StatHelpText,
  Table,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  VStack,
} from '@chakra-ui/react';
import { DirectAnalysisResult } from '@/types/analysis';

interface ModelComparisonViewProps {
  results: Record<string, DirectAnalysisResult>;
  modelNames: Record<string, string>;
}

export function ModelComparisonView({ results, modelNames }: ModelComparisonViewProps) {
  const modelIds = Object.keys(results);
  const [selectedView, setSelectedView] = useState<'metrics' | 'images' | 'summary'>('metrics');
  const [selectedImageType, setSelectedImageType] = useState<string>('overlay');
  
  if (modelIds.length === 0) {
    return <Text>No comparison data available</Text>;
  }
  
  const imageTypes = [
    { value: 'original', label: 'Original' },
    { value: 'enhanced', label: 'Enhanced' },
    { value: 'binary_mask', label: 'Binary Mask' },
    { value: 'colored_mask', label: 'Colored Mask' },
    { value: 'overlay', label: 'Overlay' },
  ];
  
  const findBestModel = (metric: 'stomataCount' | 'density' | 'confidence'): string => {
    let bestModelId = modelIds[0];
    let bestValue = results[bestModelId][metric] || 0;
    
    for (const modelId of modelIds) {
      const value = results[modelId][metric] || 0;
      if (metric === 'confidence') {
        if (value > bestValue) {
          bestValue = value;
          bestModelId = modelId;
        }
      } else {
        // For count and density, we can't automatically determine what's "best"
        // So we don't highlight a "best" model for these
        return '';
      }
    }
    
    return bestModelId;
  };
  
  const bestConfidenceModel = findBestModel('confidence');
  
  // Calculate average metrics across models
  const calculateAverages = () => {
    let totalCount = 0;
    let totalSize = 0;
    let totalDensity = 0;
    let totalConfidence = 0;
    let totalFocus = 0;
    let totalContrast = 0;
    
    let countModels = 0;
    let sizeModels = 0;
    let densityModels = 0;
    let confidenceModels = 0;
    let focusModels = 0;
    let contrastModels = 0;
    
    modelIds.forEach(modelId => {
      const result = results[modelId];
      
      if (result.stomataCount !== undefined) {
        totalCount += result.stomataCount;
        countModels++;
      }
      
      if (result.averageSize !== undefined) {
        totalSize += result.averageSize;
        sizeModels++;
      }
      
      if (result.density !== undefined) {
        totalDensity += result.density;
        densityModels++;
      }
      
      if (result.confidence !== undefined) {
        totalConfidence += result.confidence;
        confidenceModels++;
      }
      
      if (result.qualityMetrics?.focus_score !== undefined) {
        totalFocus += result.qualityMetrics.focus_score;
        focusModels++;
      }
      
      if (result.qualityMetrics?.contrast_score !== undefined) {
        totalContrast += result.qualityMetrics.contrast_score;
        contrastModels++;
      }
    });
    
    return {
      avgCount: countModels > 0 ? totalCount / countModels : 0,
      avgSize: sizeModels > 0 ? totalSize / sizeModels : 0,
      avgDensity: densityModels > 0 ? totalDensity / densityModels : 0,
      avgConfidence: confidenceModels > 0 ? totalConfidence / confidenceModels : 0,
      avgFocus: focusModels > 0 ? totalFocus / focusModels : 0,
      avgContrast: contrastModels > 0 ? totalContrast / contrastModels : 0
    };
  };
  
  const averages = calculateAverages();
  
  return (
    <Box w="100%">
      <VStack spacing={6} align="stretch">
        <HStack justify="space-between">
          <Heading size="md">Model Comparison</Heading>
          <HStack>
            <Button
              size="sm"
              colorScheme={selectedView === 'summary' ? 'teal' : 'gray'}
              onClick={() => setSelectedView('summary')}
            >
              Summary
            </Button>
            <Button
              size="sm"
              colorScheme={selectedView === 'metrics' ? 'teal' : 'gray'}
              onClick={() => setSelectedView('metrics')}
            >
              Metrics
            </Button>
            <Button
              size="sm"
              colorScheme={selectedView === 'images' ? 'teal' : 'gray'}
              onClick={() => setSelectedView('images')}
            >
              Images
            </Button>
          </HStack>
        </HStack>
        
        {selectedView === 'summary' && (
          <Box>
            <Heading size="sm" mb={4}>Models Overview</Heading>
            <Flex direction={{ base: "column", md: "row" }} justify="space-around" wrap="wrap" gap={4}>
              <StatGroup>
                <Stat>
                  <StatLabel>Avg. Stomata Count</StatLabel>
                  <StatNumber>{averages.avgCount.toFixed(1)}</StatNumber>
                  <StatHelpText>Across {modelIds.length} models</StatHelpText>
                </Stat>
              </StatGroup>
              
              <StatGroup>
                <Stat>
                  <StatLabel>Avg. Size (µm²)</StatLabel>
                  <StatNumber>{averages.avgSize.toFixed(2)}</StatNumber>
                  <StatHelpText>Mean size of detected stomata</StatHelpText>
                </Stat>
              </StatGroup>
              
              <StatGroup>
                <Stat>
                  <StatLabel>Avg. Confidence</StatLabel>
                  <StatNumber>{(averages.avgConfidence * 100).toFixed(1)}%</StatNumber>
                  <StatHelpText>Detection reliability</StatHelpText>
                </Stat>
              </StatGroup>
            </Flex>
            
            <Heading size="sm" mt={6} mb={4}>Best Performing Model</Heading>
            {bestConfidenceModel && (
              <Box p={4} borderWidth={1} borderRadius="md" bg="green.50">
                <Flex align="center" justify="space-between">
                  <Box>
                    <Heading size="md">{modelNames[bestConfidenceModel]}</Heading>
                    <Text mt={2}>Highest confidence detection model</Text>
                  </Box>
                  <StatGroup>
                    <Stat>
                      <StatLabel>Confidence</StatLabel>
                      <StatNumber>
                        {results[bestConfidenceModel].confidence !== undefined 
                          ? (results[bestConfidenceModel].confidence * 100).toFixed(1) + '%' 
                          : 'N/A'}
                      </StatNumber>
                      <StatHelpText>
                        {results[bestConfidenceModel].stomataCount} stomata detected
                      </StatHelpText>
                    </Stat>
                  </StatGroup>
                </Flex>
              </Box>
            )}
          </Box>
        )}
        
        {selectedView === 'metrics' && (
          <Box overflowX="auto">
            <Table variant="simple" size="sm">
              <Thead>
                <Tr>
                  <Th>Metric</Th>
                  {modelIds.map(modelId => (
                    <Th key={modelId}>{modelNames[modelId] || modelId}</Th>
                  ))}
                </Tr>
              </Thead>
              <Tbody>
                <Tr>
                  <Td fontWeight="bold">Stomata Count</Td>
                  {modelIds.map(modelId => (
                    <Td key={modelId}>
                      {results[modelId].stomataCount !== undefined ? 
                        results[modelId].stomataCount : 
                        'N/A'}
                    </Td>
                  ))}
                </Tr>
                <Tr>
                  <Td fontWeight="bold">Average Size (µm²)</Td>
                  {modelIds.map(modelId => (
                    <Td key={modelId}>
                      {results[modelId].averageSize !== undefined ? 
                        results[modelId].averageSize.toFixed(2) : 
                        'N/A'}
                    </Td>
                  ))}
                </Tr>
                <Tr>
                  <Td fontWeight="bold">Density (stomata/mm²)</Td>
                  {modelIds.map(modelId => (
                    <Td key={modelId}>
                      {results[modelId].density !== undefined ? 
                        results[modelId].density.toFixed(2) : 
                        'N/A'}
                    </Td>
                  ))}
                </Tr>
                <Tr>
                  <Td fontWeight="bold">Confidence (%)</Td>
                  {modelIds.map(modelId => (
                    <Td 
                      key={modelId}
                      bg={modelId === bestConfidenceModel ? 'green.100' : undefined}
                    >
                      {results[modelId].confidence !== undefined ? 
                        (results[modelId].confidence * 100).toFixed(1) + '%' : 
                        'N/A'}
                      {modelId === bestConfidenceModel && ' (Best)'}
                    </Td>
                  ))}
                </Tr>
                <Tr>
                  <Td fontWeight="bold">Focus Score</Td>
                  {modelIds.map(modelId => (
                    <Td key={modelId}>
                      {results[modelId].qualityMetrics?.focus_score !== undefined ? 
                        results[modelId].qualityMetrics.focus_score.toFixed(2) : 
                        'N/A'}
                    </Td>
                  ))}
                </Tr>
                <Tr>
                  <Td fontWeight="bold">Contrast Score</Td>
                  {modelIds.map(modelId => (
                    <Td key={modelId}>
                      {results[modelId].qualityMetrics?.contrast_score !== undefined ? 
                        results[modelId].qualityMetrics.contrast_score.toFixed(2) : 
                        'N/A'}
                    </Td>
                  ))}
                </Tr>
              </Tbody>
            </Table>
          </Box>
        )}
        
        {selectedView === 'images' && (
          <VStack spacing={4}>
            <Select
              value={selectedImageType}
              onChange={(e) => setSelectedImageType(e.target.value)}
              w="auto"
              maxW="200px"
              alignSelf="flex-end"
            >
              {imageTypes.map(type => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </Select>
            
            <SimpleGrid columns={{ base: 1, md: 2, lg: modelIds.length > 2 ? 3 : 2 }} spacing={6}>
              {modelIds.map(modelId => (
                <Box 
                  key={modelId} 
                  borderWidth={1} 
                  borderRadius="md" 
                  overflow="hidden"
                  p={2}
                >
                  <VStack spacing={2}>
                    <Heading size="sm">{modelNames[modelId] || modelId}</Heading>
                    <Box position="relative" w="100%">
                      {results[modelId][selectedImageType as keyof DirectAnalysisResult] ? (
                        <Image 
                          src={results[modelId][selectedImageType as keyof DirectAnalysisResult] as string} 
                          alt={`${selectedImageType} - ${modelNames[modelId]}`}
                          maxH="300px"
                          objectFit="contain"
                        />
                      ) : (
                        <Box h="200px" bg="gray.100" display="flex" alignItems="center" justifyContent="center">
                          <Text color="gray.500">Image not available</Text>
                        </Box>
                      )}
                    </Box>
                    <Text fontSize="sm">
                      Count: {results[modelId].stomataCount || 'N/A'} | 
                      Confidence: {results[modelId].confidence !== undefined ? 
                        (results[modelId].confidence * 100).toFixed(1) + '%' : 
                        'N/A'}
                    </Text>
                  </VStack>
                </Box>
              ))}
            </SimpleGrid>
          </VStack>
        )}
      </VStack>
    </Box>
  );
} 