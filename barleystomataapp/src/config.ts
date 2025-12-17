// Backend API configuration
export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:8000';

// API endpoints
export const API_ENDPOINTS = {
  INPAINT: `${BACKEND_URL}/inpaint`,
  ANALYZE: `${BACKEND_URL}/analyze`,
  ANALYZE_BATCH: `${BACKEND_URL}/analyze-batch`,
  INPAINT_STATUS: `${BACKEND_URL}/inpaint/status`,
  CREATE_MASK: `${BACKEND_URL}/create-mask`,
  TRAIN: `${BACKEND_URL}/train`,
  RESTORE: `${BACKEND_URL}/restore`,         // Already added
  SPLIT_REVIEW: `${BACKEND_URL}/split-review`, // Add if you have this endpoint
  PREPROCESS: `${BACKEND_URL}/preprocess`,     // Add if you have this endpoint
  MASKING: `${BACKEND_URL}/masking`,           // Add if you have this endpoint
  // ...add any other endpoints you use
};
// API endpoints