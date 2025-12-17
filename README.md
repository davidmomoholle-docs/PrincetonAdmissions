# Barley Stomata Analysis Application

A comprehensive application for automated detection and analysis of stomata in barley leaf microscopy images using multiple machine learning models.

## Overview

This project provides a complete workflow for image processing, model training, and analysis of stomata in barley leaf images. It supports multiple segmentation models (Cellpose, UNet with ResNet-50, and Mask R-CNN) and offers a user-friendly web interface for researchers and scientists.

## Features

- **Multi-Model Support**: Compare results from Cellpose, UNet (ResNet-50 backbone), and Mask R-CNN
- **Image Preprocessing**: Advanced image enhancement including CLAHE, denoising, and contrast adjustment
- **Model Training**: Custom training pipeline with data augmentation
- **Batch Processing**: Analyze multiple images simultaneously
- **Results Visualization**: Interactive visualization of detection results
- **Export Capabilities**: Export results in CSV, JSON, and image formats
- **User-Friendly Interface**: Modern web interface built with Next.js and Chakra UI

## Project Structure

```
Master Project/
├── barleystomataapp/          # Main application
│   ├── src/
│   │   ├── app/               # Next.js frontend
│   │   ├── backend/           # Python backend
│   │   │   ├── analysis/      # Analysis modules
│   │   │   ├── models/        # ML model implementations
│   │   │   └── preprocessing/ # Image preprocessing
│   │   └── components/        # React components
│   ├── models/                # Trained model weights
│   └── prisma/                # Database schema
├── docs/                      # Project documentation
└── data/                      # Data and results
```

## Technology Stack

### Frontend
- **Framework**: Next.js 14+ (React)
- **UI Library**: Chakra UI
- **State Management**: React Hooks
- **TypeScript**: Type-safe development

### Backend
- **API**: Next.js API Routes + FastAPI
- **ML Framework**: PyTorch
- **Models**: Cellpose, UNet (ResNet-50), Mask R-CNN
- **Image Processing**: OpenCV, Pillow
- **Database**: PostgreSQL with Prisma ORM

## Getting Started

### Prerequisites

- Python 3.8+
- Node.js 16+
- PostgreSQL (for database features)
- CUDA-capable GPU (optional but recommended for model training)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd "Master Project"
   ```

2. **Backend Setup**
   ```bash
   cd barleystomataapp/src/backend
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   pip install -r requirements.txt
   ```

3. **Frontend Setup**
   ```bash
   cd barleystomataapp
   npm install
   ```

4. **Database Setup**
   ```bash
   # Create a .env file with your database URL
   DATABASE_URL="postgresql://username:password@localhost:5432/barley_stomata"
   
   # Initialize database
   npx prisma generate
   npx prisma db push
   ```

5. **Configuration**
   - Update `barleystomataapp/src/backend/config.py` with your settings
   - Configure model paths and GPU settings as needed

### Running the Application

1. **Start the backend** (if using FastAPI)
   ```bash
   cd barleystomataapp/src/backend
   uvicorn main:app --reload
   ```

2. **Start the frontend**
   ```bash
   cd barleystomataapp
   npm run dev
   ```

3. **Access the application**
   - Open [http://localhost:3000](http://localhost:3000) in your browser

## Usage

### Basic Workflow

1. **Upload Images**: Select or drag-and-drop barley leaf microscopy images
2. **Preprocess**: Adjust preprocessing settings (normalization, contrast, denoising)
3. **Select Models**: Choose one or more models for analysis
4. **Run Analysis**: Execute segmentation and detection
5. **Review Results**: Visualize detections and compare model outputs
6. **Export**: Download results in your preferred format

### Model Selection

- **Cellpose**: Best for general cell segmentation, fast inference
- **UNet (ResNet-50)**: Good balance of accuracy and speed
- **Mask R-CNN**: Best for instance segmentation, handles overlapping objects well

## Documentation

- **Project Documentation**: See `barleystomataapp/PROJECT_DOCUMENTATION.md` for comprehensive technical details
- **User Guide**: See `docs/USER_GUIDE.md` for user instructions
- **Technical Details**: See `docs/TECHNICAL.md` for technical specifications

## Model Training

The application supports custom model training. See the training pipeline documentation in `barleystomataapp/src/backend/training/` for details on:
- Data preparation
- Training configuration
- Hyperparameter tuning
- Model evaluation

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is open source. Please check the license file for details.

## Acknowledgments

- **Dataset**: Provided by Dr. Philippe Laissue
- **Technical Guidance**: Dr. Michael Barros
- **Institution**: University of Essex

## Contact

For questions or support, please open an issue in the repository.

---

**Note**: This is a research project for automated stomata analysis in barley leaf images. Model weights and large datasets are not included in this repository due to size constraints.

