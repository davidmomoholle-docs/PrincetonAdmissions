# Technical Documentation

## Architecture Overview
The application follows a full-stack architecture with the following components:

### Frontend
- Next.js 14 with App Router
- React 18
- TypeScript
- Chakra UI for components
- Zustand for state management

### Backend
- Next.js API Routes
- Prisma ORM
- PostgreSQL database
- Python ML services

### ML Pipeline
1. Image Preprocessing
   - Resizing
   - Normalization
   - Augmentation

2. Model Analysis
   - Cellpose
   - UNet with ResNet-54
   - Mask R-CNN

3. Post-processing
   - Confidence scoring
   - Result aggregation
   - Visualization

## Database Schema
```prisma
model Image {
  id          String      @id @default(cuid())
  filename    String
  path        String
  uploadedAt  DateTime    @default(now())
  predictions Prediction[]
}

model Prediction {
  id          String   @id @default(cuid())
  imageId     String
  model       String
  count       Int
  confidence  Float
  metadata    Json
  createdAt   DateTime @default(now())
  image       Image    @relation(fields: [imageId], references: [id])
}
```

## API Endpoints

### POST /api/analyze
Analyzes an image using selected models.

Request:
```json
{
  "image": "base64_encoded_image",
  "models": ["cellpose", "unet", "maskrcnn"]
}
```

Response:
```json
{
  "results": {
    "cellpose": {
      "count": 42,
      "confidence": 0.92,
      "segmentation": "base64_encoded_mask"
    },
    "unet": {
      "count": 45,
      "confidence": 0.88,
      "segmentation": "base64_encoded_mask"
    },
    "maskrcnn": {
      "count": 43,
      "confidence": 0.95,
      "segmentation": "base64_encoded_mask"
    }
  },
  "aggregated": {
    "count": 43,
    "confidence": 0.92
  }
}
```

### GET /api/images
Retrieves analysis history.

Response:
```json
{
  "images": [
    {
      "id": "string",
      "filename": "string",
      "uploadedAt": "datetime",
      "predictions": [
        {
          "model": "string",
          "count": "number",
          "confidence": "number"
        }
      ]
    }
  ]
}
```

## Environment Variables
```env
DATABASE_URL="postgresql://user:password@localhost:5432/barleystomata"
NEXT_PUBLIC_API_URL="http://localhost:3000/api"
ML_SERVICE_URL="http://localhost:5000"
```

## Development Setup
1. Install dependencies:
   ```bash
   npm install
   ```

2. Set up database:
   ```bash
   npx prisma generate
   npx prisma db push
   ```

3. Start services:
   ```bash
   # Terminal 1 - Next.js
   npm run dev

   # Terminal 2 - ML Service
   python ml_service/main.py
   ```

## Testing
- Jest for unit tests
- Cypress for E2E tests
- Postman for API testing

## Deployment
1. Build the application:
   ```bash
   npm run build
   ```

2. Start the production server:
   ```bash
   npm start
   ```

## Performance Optimization
- Image compression
- Caching strategies
- Lazy loading
- Code splitting

## Security
- Input validation
- Rate limiting
- CORS configuration
- Authentication (future)

## Monitoring
- Error tracking
- Performance metrics
- Usage analytics
- Logging 