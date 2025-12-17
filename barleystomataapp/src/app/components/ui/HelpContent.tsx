// Store help content for different stages and components
export const HelpContent = {
  stages: {
    upload: "Upload high-quality microscope images of plant leaf stomata. For best results, use well-focused images with good contrast.",
    preprocess: "Adjust image settings to enhance the visibility of stomata. Brightness and contrast adjustments can significantly improve detection accuracy.",
    splitReview: "Divide large images into smaller regions for more detailed analysis. Selecting specific regions helps focus analysis on areas with clear stomata.",
    masking: "Create masks to define regions of interest and exclude artifacts. This step helps improve detection accuracy by focusing on relevant areas.",
    inpainting: "AI-powered enhancement can improve dark or unclear areas of your image, making stomata more visible.",
    analysis: "Run stomata detection using the selected AI model. Different models have different strengths - try multiple for best results.",
    results: "Review analysis results including stomata count, size measurements, and visualization overlays."
  },
  models: {
    cellpose: "A generalist model for cell segmentation. Works well for clearly defined stomata with good contrast.",
    unet_resnet50: "A U-Net architecture using ResNet50 backbone. Good for detecting stomata with varying sizes and orientations.",
    mask_rcnn: "Instance segmentation model that can distinguish individual stomata even when clustered together.",
    yolov8_seg: "Fast and accurate object detection model with segmentation capabilities. Good for processing large images quickly."
  },
  settings: {
    brightness: "Increase to make dark images lighter, decrease to make bright images darker.",
    contrast: "Increase to make differences between light and dark areas more pronounced.",
    blur: "Apply to reduce noise in images, but use sparingly to avoid losing stomata detail.",
    sharpness: "Increase to enhance edges and fine details of stomata.",
    noiseReduction: "Reduce random variation in pixel intensity to make stomata detection more reliable.",
    edgeEnhancement: "Emphasize boundaries between stomata and surrounding cells.",
    split: {
      enabled: "Enable to divide large images into smaller, more manageable tiles.",
      tileSize: "Larger tiles include more context but require more processing power.",
      overlap: "Higher overlap ensures stomata at tile edges aren't missed, but increases processing time."
    },
    magnification: "Set to match your microscope's magnification level for accurate size measurements.",
    pixelSize: "The physical size represented by each pixel. Critical for accurate size calculations."
  },
  workflow: {
    expressAnalysis: "Use default settings to quickly analyze images. Best for standardized, high-quality images.",
    advancedWorkflow: "Step through each stage for maximum control over the analysis process. Recommended for challenging images."
  }
}; 