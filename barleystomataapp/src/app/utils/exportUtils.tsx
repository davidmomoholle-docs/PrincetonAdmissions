// Utility functions for exporting analysis results in various formats

import { DirectAnalysisResult } from '@/types/analysis';

/**
 * Convert analysis results to CSV format
 */
export const exportAsCSV = (result: DirectAnalysisResult, filename: string = 'stomata_analysis.csv') => {
  if (!result) return;
  
  // Create CSV header
  let csvContent = 'Parameter,Value,Unit\n';
  
  // Add basic metrics
  if (result.stomataCount !== undefined) csvContent += `Stomata Count,${result.stomataCount},\n`;
  if (result.averageSize !== undefined) csvContent += `Average Size,${result.averageSize.toFixed(2)},µm²\n`;
  if (result.stdDevSize !== undefined) csvContent += `Size Standard Deviation,${result.stdDevSize.toFixed(2)},µm²\n`;
  if (result.density !== undefined) csvContent += `Density,${result.density.toFixed(2)},stomata/mm²\n`;
  if (result.confidence !== undefined) csvContent += `Confidence,${(result.confidence * 100).toFixed(1)},%\n`;
  
  // Add quality metrics
  if (result.qualityMetrics) {
    csvContent += `Focus Score,${result.qualityMetrics.focus_score.toFixed(2)},\n`;
    csvContent += `Contrast Score,${result.qualityMetrics.contrast_score.toFixed(2)},\n`;
  }
  
  // Add calibration info
  if (result.calibrationUsed) {
    if (result.calibrationUsed.magnification) 
      csvContent += `Magnification,${result.calibrationUsed.magnification},x\n`;
    if (result.calibrationUsed.pixelSize) 
      csvContent += `Pixel Size,${result.calibrationUsed.pixelSize},µm\n`;
  }
  
  // Add timestamp
  csvContent += `Analysis Date,${new Date().toISOString()},\n`;
  
  // Create and download the file
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Export results in a format compatible with ImageJ
 */
export const exportForImageJ = (result: DirectAnalysisResult, filename: string = 'stomata_imageJ.txt') => {
  if (!result) return;
  
  // Format for ImageJ ROI Manager
  let ijContent = 'ImageJ ROI Data\n';
  ijContent += `# Stomata Analysis Results - ${new Date().toLocaleDateString()}\n`;
  ijContent += `# Total Stomata: ${result.stomataCount || 0}\n`;
  ijContent += '# x,y,width,height,area\n';
  
  // Add ROI data if available (this is placeholder - actual implementation would 
  // depend on how stomata regions are represented in your results)
  if (result.regions) {
    result.regions.forEach((region: any, index: number) => {
      // This is a simplified example - adjust based on your actual data structure
      ijContent += `${index+1},${region.x},${region.y},${region.width},${region.height},${region.area}\n`;
    });
  } else {
    ijContent += '# No region data available\n';
  }
  
  // Create and download the file
  const blob = new Blob([ijContent], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Create a complete analysis package as ZIP
 */
export const exportAnalysisPackage = async (
  result: DirectAnalysisResult, 
  originalImage: string,
  filename: string = 'stomata_analysis_package.zip'
) => {
  // This would require importing a ZIP library like JSZip
  // For simplicity, we're just showing the concept
  
  // Example implementation with JSZip would:
  // 1. Create a new ZIP file
  // 2. Add the original image
  // 3. Add all result images (overlay, mask, etc)
  // 4. Add CSV data
  // 5. Add a README with analysis information
  // 6. Trigger download of the ZIP

  alert('Export as ZIP package not implemented - requires JSZip library');
  
  // Actual implementation would look something like:
  /*
  const zip = new JSZip();
  
  // Add original image
  if (originalImage) {
    const imgData = originalImage.split(',')[1];
    zip.file("original.jpg", imgData, {base64: true});
  }
  
  // Add result images
  if (result.overlay) {
    const overlayData = result.overlay.split(',')[1];
    zip.file("overlay.jpg", overlayData, {base64: true});
  }
  
  // Add CSV data
  let csvContent = 'Parameter,Value,Unit\n';
  if (result.stomataCount !== undefined) csvContent += `Stomata Count,${result.stomataCount},\n`;
  // ... add other metrics ...
  zip.file("results.csv", csvContent);
  
  // Add README
  let readme = `# Stomata Analysis Results\n\n`;
  readme += `Analysis Date: ${new Date().toLocaleDateString()}\n`;
  readme += `Stomata Count: ${result.stomataCount || 0}\n`;
  // ... add other information ...
  zip.file("README.md", readme);
  
  // Generate and download ZIP
  zip.generateAsync({type:"blob"}).then(function(content) {
    const url = URL.createObjectURL(content);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });
  */
}; 