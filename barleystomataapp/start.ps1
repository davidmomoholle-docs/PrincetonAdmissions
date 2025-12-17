Write-Host "Starting BarleyStomataApp..." -ForegroundColor Green

# Store the root directory
$rootDir = $PWD

# Check if conda is available
if (-not (Get-Command conda -ErrorAction SilentlyContinue)) {
    Write-Host "Error: Conda is not installed or not in PATH" -ForegroundColor Red
    Write-Host "Please install Miniconda first" -ForegroundColor Yellow
    exit 1
}

# Check if node is available
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "Error: Node.js is not installed or not in PATH" -ForegroundColor Red
    Write-Host "Please install Node.js first" -ForegroundColor Yellow
    exit 1
}

# Check if npm is available
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "Error: npm is not installed or not in PATH" -ForegroundColor Red
    Write-Host "Please install Node.js first" -ForegroundColor Yellow
    exit 1
}

Write-Host "Cleaning up environment..." -ForegroundColor Yellow

# Kill any running Python processes
Get-Process python* -ErrorAction SilentlyContinue | Stop-Process -Force
Get-Process pythonw* -ErrorAction SilentlyContinue | Stop-Process -Force

# Kill any running Node processes
Get-Process node -ErrorAction SilentlyContinue | Stop-Process -Force

# Clean npm cache and node_modules
Write-Host "Cleaning npm cache..." -ForegroundColor Yellow
Set-Location "$rootDir\src"
npm cache clean --force
if (Test-Path node_modules) {
    Write-Host "Removing node_modules..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force node_modules
}

# Clean Next.js cache
Write-Host "Cleaning Next.js cache..." -ForegroundColor Yellow
if (Test-Path .next) {
    Write-Host "Removing .next directory..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force .next
}

# Clean Python temporary files
Write-Host "Cleaning Python temporary files..." -ForegroundColor Yellow
Set-Location "$rootDir\src\python"
if (Test-Path __pycache__) {
    Write-Host "Removing Python cache..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force __pycache__
}
Get-ChildItem -Filter *.pyc | Remove-Item -Force
if (Test-Path analysis_error.log) {
    Write-Host "Removing error log..." -ForegroundColor Yellow
    Remove-Item analysis_error.log
}

# Clean segmentation outputs
if (Test-Path segmentations) {
    Write-Host "Cleaning segmentation outputs..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force segmentations
    New-Item -ItemType Directory -Path segmentations | Out-Null
}

# Check if stomata_env exists
Write-Host "Checking Python environment..." -ForegroundColor Yellow
$envExists = conda env list | Select-String "stomata_env"
if (-not $envExists) {
    Write-Host "Creating Python environment..." -ForegroundColor Yellow
    conda create -n stomata_env python=3.10 -y
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Error: Failed to create Python environment" -ForegroundColor Red
        exit 1
    }
}

# Activate environment and install packages
Write-Host "Installing Python packages..." -ForegroundColor Yellow
conda activate stomata_env
pip install fastapi uvicorn pydantic requests tqdm python-multipart scipy aiofiles
pip install numpy opencv-python pillow
pip install cellpose
pip install torch torchvision
pip install diffusers transformers accelerate
pip install scikit-image
pip install matplotlib
pip install scikit-fuzzy
pip install ultralytics
pip install albumentations
pip install opencv-python-headless
pip install onnx
pip install onnxruntime
pip install onnx2torch
pip install onnx2keras
pip install keras
pip install keras-tuner
pip install keras-cv
pip install keras-cv-attention-models
pip install gdown


# Install detectron2
Write-Host "Installing detectron2..." -ForegroundColor Yellow
pip install 'git+https://github.com/facebookresearch/detectron2.git'

# Install npm dependencies
Write-Host "Installing npm dependencies..." -ForegroundColor Yellow
Set-Location "$rootDir\src"
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "Error: Failed to install npm dependencies" -ForegroundColor Red
    exit 1
}

# Start the backend server in a new window
Write-Host "Starting backend server..." -ForegroundColor Yellow
$backendProcess = Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$rootDir\src\backend'; conda activate stomata_env; uvicorn main:app --reload --port 8000" -WindowStyle Normal -PassThru

# Wait for backend to start and verify it's running
Write-Host "Waiting for backend to start..." -ForegroundColor Yellow
$maxRetries = 2  # Reduced retries
$retryCount = 0
$backendStarted = $false

while ($retryCount -lt $maxRetries -and -not $backendStarted) {
    Start-Sleep -Seconds 10  # Reduced wait time
    try {
        # Just check if the server is responding to any request
        $response = Invoke-WebRequest -Uri "http://localhost:8000" -UseBasicParsing -ErrorAction Stop
        $backendStarted = $true
        Write-Host "Backend server is running at http://localhost:8000" -ForegroundColor Green
    } catch {
        $retryCount++
        if ($retryCount -lt $maxRetries) {
            Write-Host "Retrying backend verification... (Attempt $retryCount of $maxRetries)" -ForegroundColor Yellow
        }
    }
}

# Even if backend verification fails, continue with frontend startup
if (-not $backendStarted) {
    Write-Host "Warning: Could not verify backend server status" -ForegroundColor Yellow
    Write-Host "Continuing with frontend startup..." -ForegroundColor Yellow
}

# Start the frontend server
Write-Host "Starting frontend server..." -ForegroundColor Yellow
$frontendProcess = Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$rootDir\src'; npm run dev" -WindowStyle Normal -PassThru

# Wait for frontend to start and verify it's running
Write-Host "Waiting for frontend to start..." -ForegroundColor Yellow
$maxRetries = 4
$retryCount = 0
$frontendStarted = $false

while ($retryCount -lt $maxRetries -and -not $frontendStarted) {
    Start-Sleep -Seconds 15
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:3000" -UseBasicParsing -ErrorAction Stop
        if ($response.StatusCode -eq 200) {
            $frontendStarted = $true
            Write-Host "Frontend server is running at http://localhost:3000" -ForegroundColor Green
        }
    } catch {
        $retryCount++
        if ($retryCount -lt $maxRetries) {
            Write-Host "Retrying frontend verification... (Attempt $retryCount of $maxRetries)" -ForegroundColor Yellow
            Write-Host "If this is the first run, it might take longer as Next.js builds the application" -ForegroundColor Yellow
        }
    }
}

if (-not $frontendStarted) {
    Write-Host "Error: Frontend server failed to start after $maxRetries attempts" -ForegroundColor Red
    Write-Host "Please check the frontend server window for errors" -ForegroundColor Yellow
    Write-Host "Try these steps if the frontend doesn't start:" -ForegroundColor Yellow
    Write-Host "1. Check if Node.js and npm are installed correctly" -ForegroundColor Yellow
    Write-Host "2. Run 'npm install' in the src directory" -ForegroundColor Yellow
    Write-Host "3. Check if port 3000 is already in use" -ForegroundColor Yellow
    Write-Host "4. Look for any error messages in the frontend window" -ForegroundColor Yellow
    exit 1
}

Write-Host "`nBoth servers are running successfully!" -ForegroundColor Green
Write-Host "Backend: http://localhost:8000" -ForegroundColor Cyan
Write-Host "Frontend: http://localhost:3000" -ForegroundColor Cyan
Write-Host "`nPress Ctrl+C in each server window to stop them" -ForegroundColor Yellow