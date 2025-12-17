# Barley Stomata Counter Documentation

## Overview
This application is designed to identify and count stomata in barley leaf images using multiple machine learning models. The system compares results from different models (Cellpose, UNet with ResNet-54, and Mask R-CNN) to provide accurate stomata detection and counting.

## Features
- Image upload and preprocessing
- Multiple model analysis (Cellpose, UNet, Mask R-CNN)
- Visual comparison of model results
- Database storage of analysis results
- User-friendly interface with Chakra UI

## Technical Stack
- Frontend: Next.js 14, React, Chakra UI
- Backend: Next.js API Routes
- Database: PostgreSQL with Prisma ORM
- ML Models: Cellpose, UNet with ResNet-54, Mask R-CNN

## Project Structure
```
src/
├── app/
│   ├── layout.tsx        # Root layout with Chakra UI provider
│   ├── page.tsx          # Main application page
│   ├── providers.tsx     # Chakra UI providers setup
│   └── api/
│       └── analyze/      # API routes for image analysis
├── prisma/
│   └── schema.prisma     # Database schema
└── public/              # Static assets
```

## Setup Instructions
1. Install dependencies:
```bash
npm install
```

2. Set up PostgreSQL database and update `.env`:
```
DATABASE_URL="postgresql://username:password@localhost:5432/barley_stomata?schema=public"
```

3. Initialize database:
```bash
npx prisma generate
npx prisma db push
```

4. Start development server:
```bash
npm run dev
```

## API Documentation
### POST /api/analyze
Analyzes an image using selected models.

**Request:**
- Method: POST
- Content-Type: multipart/form-data
- Body:
  - image: Image file (jpg, jpeg, png)
  - models: JSON array of selected models

**Response:**
```json
{
  "image": {
    "id": "string",
    "filename": "string",
    "path": "string",
    "createdAt": "datetime"
  },
  "predictions": [
    {
      "id": "string",
      "modelType": "string",
      "confidence": "float",
      "count": "integer",
      "metadata": "object"
    }
  ]
}
```

## Model Comparison
### Cellpose
- Strengths: Good at detecting individual stomata
- Weaknesses: May struggle with overlapping stomata

### UNet with ResNet-54
- Strengths: Good at handling complex patterns
- Weaknesses: Requires more computational resources

### Mask R-CNN
- Strengths: Excellent at instance segmentation
- Weaknesses: May be slower than other models

## Contributing
1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## License
MIT License 