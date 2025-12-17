@echo off
setlocal enabledelayedexpansion

REM Configure logging
set "LOG_FILE=setup_env.log"
echo Starting environment setup at %date% %time% > %LOG_FILE%

REM Check if conda is available
where conda >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo Conda is not installed or not in PATH
    echo Please install Miniconda first
    echo Conda not found >> %LOG_FILE%
    exit /b 1
)

REM Create new environment with all required packages
echo Creating environment...
echo Creating environment... >> %LOG_FILE%
call conda create -n stomata_env python=3.10 -y
if %ERRORLEVEL% neq 0 (
    echo Failed to create environment
    echo Failed to create environment >> %LOG_FILE%
    exit /b 1
)

REM Activate environment
echo Activating environment...
echo Activating environment... >> %LOG_FILE%
call conda activate stomata_env
if %ERRORLEVEL% neq 0 (
    echo Failed to activate environment
    echo Failed to activate environment >> %LOG_FILE%
    exit /b 1
)

REM Install required packages
echo Installing required packages...
echo Installing required packages... >> %LOG_FILE%

REM Core dependencies
call pip install fastapi uvicorn pydantic
if %ERRORLEVEL% neq 0 (
    echo Failed to install core dependencies
    echo Failed to install core dependencies >> %LOG_FILE%
    exit /b 1
)

REM Image processing
call pip install numpy opencv-python pillow
if %ERRORLEVEL% neq 0 (
    echo Failed to install image processing packages
    echo Failed to install image processing packages >> %LOG_FILE%
    exit /b 1
)

REM Machine learning
call pip install cellpose
if %ERRORLEVEL% neq 0 (
    echo Failed to install Cellpose
    echo Failed to install Cellpose >> %LOG_FILE%
    exit /b 1
)

REM Deep learning
call pip install torch torchvision
if %ERRORLEVEL% neq 0 (
    echo Failed to install PyTorch
    echo Failed to install PyTorch >> %LOG_FILE%
    exit /b 1
)

REM Additional utilities
call pip install matplotlib scikit-image
if %ERRORLEVEL% neq 0 (
    echo Failed to install additional utilities
    echo Failed to install additional utilities >> %LOG_FILE%
    exit /b 1
)

echo Environment setup complete!
echo Environment setup complete! >> %LOG_FILE%
echo To activate the environment, use: conda activate stomata_env
echo To activate the environment, use: conda activate stomata_env >> %LOG_FILE%

REM Verify installation
echo Verifying installation...
echo Verifying installation... >> %LOG_FILE%
python -c "import torch; import cv2; import numpy; import cellpose; print('All packages imported successfully')"
if %ERRORLEVEL% neq 0 (
    echo Failed to verify installation
    echo Failed to verify installation >> %LOG_FILE%
    exit /b 1
)

echo Setup completed successfully!
echo Setup completed successfully! >> %LOG_FILE%
pause 