import React, { createContext, useContext, useState } from 'react';

interface ImageSettings {
  enableInpainting: boolean;
  inpaintingStrength: number;
  minObjectSize: number;
}

interface ImageProcessingContextType {
  originalImages: string[];
  processedImages: string[];
  processImages: (settings: ImageSettings) => Promise<void>;
  isProcessing: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  settings: ImageSettings;
  updateSettings: (settings: ImageSettings) => void;
}

const defaultSettings: ImageSettings = {
  enableInpainting: false,
  inpaintingStrength: 0.5,
  minObjectSize: 100
};

const ImageProcessingContext = createContext<ImageProcessingContextType | undefined>(undefined);

export const ImageProcessingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [originalImages, setOriginalImages] = useState<string[]>([]);
  const [processedImages, setProcessedImages] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<ImageSettings>(defaultSettings);

  const processImages = async (newSettings: ImageSettings) => {
    setIsProcessing(true);
    setError(null);
    try {
      const response = await fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: originalImages, settings: newSettings }),
      });
      if (!response.ok) throw new Error('Processing failed');
      const data = await response.json();
      setProcessedImages(data.processedImages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <ImageProcessingContext.Provider value={{
      originalImages,
      processedImages,
      processImages,
      isProcessing,
      error,
      setError,
      settings,
      updateSettings: setSettings,
    }}>
      {children}
    </ImageProcessingContext.Provider>
  );
};

export const useImageProcessing = () => {
  const context = useContext(ImageProcessingContext);
  if (!context) throw new Error('useImageProcessing must be used within ImageProcessingProvider');
  return context;
}; 