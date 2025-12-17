import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback } from 'react';

interface ImageProcessingSettings {
  enableInpainting: boolean;
  inpaintingStrength: number;
  minObjectSize: number;
  brightness?: number;
  contrast?: number;
  blur?: number;
  resize?: number;
  sharpness?: number;
  enableGridSplit?: boolean;
  columns?: number;
  rows?: number;
  overlap?: number;
  stomataSize?: number;
  enableNoiseReduction?: boolean;
  noiseReductionStrength?: number;
  enableEdgeEnhancement?: boolean;
  edgeEnhancementStrength?: number;
}

interface ImageProcessingContextType {
  originalImages: string[];
  processedImages: string[];
  previewImages: string[];
  isProcessing: boolean;
  error: string | null;
  settings: ImageProcessingSettings;
  processImages: (settings: ImageProcessingSettings) => Promise<void>;
  setError: (error: string | null) => void;
  updateSettings: (settings: ImageProcessingSettings) => void;
  uploadImages: (files: FileList) => void;
  currentStage: number;
  setCurrentStage: (stage: number) => void;
}

const defaultSettings: ImageProcessingSettings = {
  enableInpainting: false,
  inpaintingStrength: 0.5,
  minObjectSize: 100,
  brightness: 0,
  contrast: 0,
  blur: 0,
  resize: 100,
  sharpness: 0,
  enableGridSplit: false,
  columns: 5,
  rows: 9,
  overlap: 0,
  stomataSize: 15,
  enableNoiseReduction: false,
  noiseReductionStrength: 0,
  enableEdgeEnhancement: false,
  edgeEnhancementStrength: 0
};

const ImageProcessingContext = createContext<ImageProcessingContextType | undefined>(undefined);

export const ImageProcessingProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [originalImages, setOriginalImages] = useState<string[]>([]);
  const [processedImages, setProcessedImages] = useState<string[]>([]);
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<ImageProcessingSettings>(defaultSettings);
  const [currentStage, setCurrentStage] = useState(1); // 1 = Upload, 2 = Preprocess, etc.

  // Function to generate preview for a single image
  const generatePreview = useCallback(async (imageUrl: string, index: number) => {
    try {
      const preview = await applyPreprocessingToUrl(imageUrl, settings, true);
      setPreviewImages(prev => {
        const newPreviews = [...prev];
        newPreviews[index] = preview;
        return newPreviews;
      });
    } catch (error) {
      console.error(`Error generating preview for image ${index}:`, error);
    }
  }, [settings]);

  const uploadImages = useCallback((files: FileList) => {
    if (!files || files.length === 0) {
      console.error("No files provided to uploadImages");
      return;
    }

    try {
      // Convert FileList to Array and validate each file
      const fileArray = Array.from(files).filter(file => file instanceof File);
      
      if (fileArray.length === 0) {
        console.error("No valid files found in FileList");
        return;
      }

      // Create object URLs for valid files
      const fileUrls = fileArray.map(file => {
        try {
          return URL.createObjectURL(file);
        } catch (err) {
          console.error("Error creating object URL for file:", file.name, err);
          return null;
        }
      }).filter((url): url is string => url !== null);

      if (fileUrls.length === 0) {
        console.error("Failed to create object URLs for any files");
        return;
      }

      setOriginalImages(fileUrls);
      console.log("uploadImages: originalImages set. About to generate initial previews.", fileUrls);

      // Set initial previews for all uploaded images
      fileUrls.forEach((url, index) => {
        generatePreview(url, index);
      });

      // Update current stage
      setCurrentStage(2);
    } catch (error) {
      console.error("Error in uploadImages:", error);
    }
  }, [generatePreview, setCurrentStage]);

  // Function to apply preprocessing settings to an image URL using Canvas
  const applyPreprocessingToUrl = async (
    imageUrl: string, 
    currentSettings: ImageProcessingSettings,
    isInitial: boolean = false // Flag to bypass processing for initial load if desired
  ): Promise<string> => {
    console.log("applyPreprocessingToUrl called with imageUrl:", imageUrl, "currentSettings:", currentSettings, "isInitial:", isInitial); // DEBUG
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "Anonymous"; // Handle potential CORS issues if images are from different origins
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          console.error('Failed to get canvas context for image:', imageUrl); // DEBUG
          return reject(new Error('Failed to get canvas context'));
        }

        // Determine resize factor
        const resizeFactor = (currentSettings.resize || 100) / 100;
        canvas.width = img.width * resizeFactor;
        canvas.height = img.height * resizeFactor;
        
        // Condition to bypass actual filter processing
        const noBrightnessChange = (currentSettings.brightness || 0) === 0;
        const noContrastChange = (currentSettings.contrast || 0) === 0;
        const noBlurChange = (currentSettings.blur || 0) === 0;

        if (isInitial || (noBrightnessChange && noContrastChange && noBlurChange)) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          console.log("applyPreprocessingToUrl resolving (initial/no-filter) with data URL for:", imageUrl); // DEBUG
          resolve(canvas.toDataURL());
          return;
        }

        // Build filter string
        let filterString = '';
        const brightnessValue = 1 + (currentSettings.brightness || 0) / 100;
        const contrastValue = 1 + (currentSettings.contrast || 0) / 100;
        const blurValue = currentSettings.blur || 0;

        if (!noBrightnessChange) {
          filterString += `brightness(${brightnessValue}) `;
        }
        if (!noContrastChange) {
          filterString += `contrast(${contrastValue}) `;
        }
        if (!noBlurChange) {
          filterString += `blur(${blurValue}px) `;
        }
        
        if (filterString.trim() !== '') {
          console.log("Applying filter:", filterString.trim(), "to", imageUrl); // DEBUG
          ctx.filter = filterString.trim();
        }
        
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        ctx.filter = 'none'; 
        
        console.log("applyPreprocessingToUrl resolving (filtered) with data URL for:", imageUrl); // DEBUG
        resolve(canvas.toDataURL());
      };
      img.onerror = (e) => {
        console.error("ERROR in img.onerror:", e, "for imageUrl:", imageUrl); // DEBUG
        reject(new Error(`Failed to load image: ${imageUrl}`));
      };
      img.src = imageUrl;
    });
  };

  // Generate preview whenever settings change
  useEffect(() => {
    console.log("Effect triggered. Settings:", JSON.parse(JSON.stringify(settings)), "Original Images Count:", originalImages.length, "Current Stage:", currentStage); // DEBUG (stringify settings for full object view)
    if (originalImages.length > 0 && currentStage === 2) { // Only in preprocessing stage
      const generatePreviews = async () => {
        console.log("generatePreviews called"); // DEBUG
        try {
          const newPreviews = await Promise.all(
            originalImages.map(imgUrl => applyPreprocessingToUrl(imgUrl, settings))
          );
          console.log("Setting new preview images:", newPreviews.map(p => p.substring(0, 50) + "...")); // DEBUG (log snippet of dataURLs)
          setPreviewImages(newPreviews);
        } catch (e) {
          console.error("Error generating previews:", e);
          setError("Could not update previews due to an error.");
        }
      };
      generatePreviews();
    } else if (currentStage !== 2 && originalImages.length > 0) {
      console.log("Not in preprocess stage or no original images, ensuring previews are reset or match originals."); // DEBUG
      setPreviewImages(originalImages.map(url => {
        return url; 
      }));
    }
  }, [settings, originalImages, currentStage]);

  const processImages = async (currentSettings: ImageProcessingSettings) => {
    setIsProcessing(true);
    setError(null);
    
    try {
      // In a real implementation, call your API here
      await new Promise(resolve => setTimeout(resolve, 1500));
      setProcessedImages(previewImages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred during processing');
    } finally {
      setIsProcessing(false);
    }
  };

  const updateSettings = (newSettings: ImageProcessingSettings) => {
    setSettings(prevSettings => ({ ...prevSettings, ...newSettings }));
  };

  return (
    <ImageProcessingContext.Provider
      value={{
        originalImages,
        processedImages,
        previewImages,
        isProcessing,
        error,
        settings,
        processImages,
        setError,
        updateSettings,
        uploadImages,
        currentStage,
        setCurrentStage
      }}
    >
      {children}
    </ImageProcessingContext.Provider>
  );
};

export const useImageProcessing = (): ImageProcessingContextType => {
  const context = useContext(ImageProcessingContext);
  if (context === undefined) {
    throw new Error('useImageProcessing must be used within a ImageProcessingProvider');
  }
  return context;
}; 