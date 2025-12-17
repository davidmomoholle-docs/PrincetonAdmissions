# User Guide

## Getting Started
1. Open the application in your web browser
2. Click the "Upload Image" button or drag and drop an image
3. Select the models you want to use for analysis
4. Click "Analyze" to start the process

## Supported Image Formats
- JPEG (.jpg, .jpeg)
- PNG (.png)
- Recommended size: 1024x1024 pixels or larger
- Maximum file size: 10MB

## Model Selection
### Cellpose
- Best for: Clear, well-separated stomata
- Use when: You need quick results
- Avoid when: Stomata are overlapping

### UNet with ResNet-54
- Best for: Complex patterns
- Use when: You need detailed analysis
- Avoid when: Processing time is critical

### Mask R-CNN
- Best for: Precise segmentation
- Use when: Accuracy is most important
- Avoid when: Quick results are needed

## Understanding Results
1. Original Image: Your uploaded image
2. Model Results: Individual model outputs
3. Combined Analysis: Aggregated results
4. Statistics: Stomata count and confidence scores

## Interpreting Confidence Scores
- 90-100%: Very high confidence
- 70-89%: High confidence
- 50-69%: Moderate confidence
- Below 50%: Low confidence

## Troubleshooting
### Common Issues
1. Image upload fails
   - Check file format
   - Verify file size
   - Try a different browser

2. Analysis takes too long
   - Reduce image size
   - Select fewer models
   - Check internet connection

3. Results seem inaccurate
   - Try different models
   - Adjust image contrast
   - Upload a clearer image

## Best Practices
1. Image Preparation
   - Use well-lit images
   - Ensure focus is sharp
   - Avoid shadows
   - Maintain consistent lighting

2. Analysis
   - Start with one model
   - Compare results
   - Use multiple models for verification
   - Save successful analyses

3. Results
   - Review confidence scores
   - Compare model outputs
   - Export results for record-keeping
   - Share successful analyses

## Keyboard Shortcuts
- Ctrl + O: Open file dialog
- Ctrl + S: Save results
- Ctrl + P: Print results
- Esc: Cancel current operation

## Support
For additional help:
1. Check the FAQ section
2. Contact support at support@barleystomata.com
3. Visit our community forum
4. Submit a bug report 