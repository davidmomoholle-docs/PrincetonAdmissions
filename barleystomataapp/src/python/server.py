import sys
import os

# Add the src directory to the Python path
src_dir = os.path.join(os.path.dirname(__file__), '..')
sys.path.insert(0, src_dir)

# Import the FastAPI app
from backend.main import app

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000) 