# Barley Stomata Analysis Backend

This is the backend server for the Barley Stomata Analysis application. It provides APIs for image analysis, model training, and data management.

## Setup

1. **Create a Python virtual environment:**
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Create required directories:**
   ```bash
   mkdir -p data/train/images data/train/masks data/val/images data/val/masks models
   ```

## Running the Server

1. **Start the FastAPI server:**
   ```bash
   uvicorn main:app --reload
   ```

2. **Access the API documentation:**
   - Open your browser and go to `http://localhost:8000/docs`
   - This will show the Swagger UI with all available endpoints

## API Endpoints

### Training
- `POST /train`: Train a model (Cellpose, Mask R-CNN, or UNet)
  - Parameters:
    - `model_id`: Model identifier (e.g., "cellpose_cyto")
    - `epochs`: Number of training epochs (0 for pretrained)
    - `batch_size`: Training batch size
    - `learning_rate`: Learning rate

### Analysis
- `POST /analyze`: Analyze a single image
- `POST /analyze-batch`: Analyze multiple images

### Data Management
- `POST /create-mask`: Create masks for images
- `POST /inpaint`: Apply inpainting to images

## Directory Structure

```
backend/
├── data/
│   ├── train/
│   │   ├── images/
│   │   └── masks/
│   └── val/
│       ├── images/
│       └── masks/
├── models/
├── training/
│   ├── train_cellpose.py
│   ├── train_maskrcnn.py
│   └── train_unet.py
├── main.py
├── requirements.txt
└── README.md
```

## Troubleshooting

1. **Missing Dependencies:**
   - Run `pip install -r requirements.txt` again
   - Check for any error messages during installation

2. **Training Errors:**
   - Check the logs in the terminal
   - Ensure training data is in the correct format
   - Verify GPU availability if using GPU training

3. **API Errors:**
   - Check the FastAPI logs
   - Verify request payload format
   - Check CORS settings if calling from frontend

## Development

- The server uses FastAPI's hot-reload feature
- Changes to Python files will automatically restart the server
- Check the terminal for any error messages

## License

This project is part of the Barley Stomata Analysis application. 