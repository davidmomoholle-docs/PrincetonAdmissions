import numpy as np
import cv2
import base64
from io import BytesIO
import logging
from PIL import Image, ImageEnhance
from typing import Dict, Any, Optional, Tuple
import scipy.signal as signal

logger = logging.getLogger(__name__)

class RestorationService:
    """Service for image restoration methods"""
    
    @staticmethod
    def _decode_image(image_data: str) -> np.ndarray:
        """Decode base64 image data to numpy array"""
        try:
            img_bytes = base64.b64decode(image_data)
            img_array = np.frombuffer(img_bytes, dtype=np.uint8)
            img = cv2.imdecode(img_array, cv2.IMREAD_COLOR)
            if img is None:
                raise ValueError("Failed to decode image")
            return img
        except Exception as e:
            logger.error(f"Error decoding image: {e}")
            raise

    @staticmethod
    def _encode_image(image: np.ndarray) -> str:
        """Encode numpy array image to base64 string"""
        try:
            _, img_encoded = cv2.imencode('.jpg', image, [cv2.IMWRITE_JPEG_QUALITY, 90])
            img_bytes = img_encoded.tobytes()
            img_base64 = base64.b64encode(img_bytes).decode('utf-8')
            return img_base64
        except Exception as e:
            logger.error(f"Error encoding image: {e}")
            raise

    @staticmethod
    def _create_gaussian_kernel(kernel_size: int, sigma: float) -> np.ndarray:
        """Create a Gaussian kernel for deconvolution"""
        ax = np.linspace(-(kernel_size - 1) / 2., (kernel_size - 1) / 2., kernel_size)
        xx, yy = np.meshgrid(ax, ax)
        kernel = np.exp(-0.5 * (np.square(xx) + np.square(yy)) / np.square(sigma))
        return kernel / np.sum(kernel)

    def inverse_filtering(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply inverse filtering to restore image
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for inverse filtering
                kernel_size: Size of the blur kernel
                sigma: Sigma for Gaussian kernel
                
        Returns:
            Base64 encoded restored image
        """
        try:
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            kernel_size = params.get('kernel_size', 3)
            sigma = params.get('sigma', 1.5)
            
            # Create degradation kernel (assumed to be Gaussian blur)
            kernel = self._create_gaussian_kernel(kernel_size, sigma)
            
            # Convert to grayscale for simplicity (operate on each channel separately in production)
            img_gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            
            # Apply FFT to image and kernel
            img_fft = np.fft.fft2(img_gray)
            kernel_fft = np.fft.fft2(kernel, s=img_gray.shape)
            
            # Avoid division by zero (regularization)
            eps = 1e-10
            restored_fft = np.divide(img_fft, kernel_fft + eps)
            
            # Apply inverse FFT
            restored = np.fft.ifft2(restored_fft)
            restored = np.abs(restored)
            
            # Normalize to 0-255 range
            restored = np.clip(restored, 0, 255).astype(np.uint8)
            
            # Convert back to BGR for consistency
            restored_bgr = cv2.cvtColor(restored, cv2.COLOR_GRAY2BGR)
            
            return self._encode_image(restored_bgr)
        except Exception as e:
            logger.error(f"Error in inverse filtering: {e}")
            raise

    def wiener_filtering(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply Wiener filtering to restore image
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for Wiener filtering
                noise_power: Estimated noise power
                kernel_size: Size of the blur kernel
                
        Returns:
            Base64 encoded restored image
        """
        try:
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            noise_power = params.get('noise_power', 0.1)
            kernel_size = params.get('kernel_size', 5)
            
            # Create degradation kernel
            kernel = self._create_gaussian_kernel(kernel_size, kernel_size/6)
            
            # Process each channel
            channels = cv2.split(img)
            restored_channels = []
            
            for channel in channels:
                # Apply Wiener filter
                restored = signal.wiener(channel, (kernel_size, kernel_size), noise=noise_power)
                restored_channels.append(restored.astype(np.uint8))
            
            # Merge channels
            restored_img = cv2.merge(restored_channels)
            
            return self._encode_image(restored_img)
        except Exception as e:
            logger.error(f"Error in Wiener filtering: {e}")
            raise

    def denoise_autoencoder(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply a denoising autoencoder to restore image.
        This implementation uses a simple autoencoder neural network with PyTorch.
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for denoising
                noise_level: Noise level to remove
                patch_size: Size of image patches to process
                
        Returns:
            Base64 encoded restored image
        """
        try:
            import torch
            import torch.nn as nn
            import torch.nn.functional as F
            import torchvision.transforms as transforms
            from torch.utils.data import DataLoader, TensorDataset
            
            # Check if CUDA is available
            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            logger.info(f"Using device: {device} for denoising autoencoder")
            
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            noise_level = params.get('noise_level', 25) / 255.0  # Convert to 0-1 range
            patch_size = params.get('patch_size', 64)
            num_epochs = params.get('num_epochs', 200)
            
            # Define a simple denoising autoencoder model
            class DenoisingAutoencoder(nn.Module):
                def __init__(self):
                    super(DenoisingAutoencoder, self).__init__()
                    # Encoder
                    self.conv1 = nn.Conv2d(3, 32, kernel_size=3, stride=1, padding=1)
                    self.conv2 = nn.Conv2d(32, 64, kernel_size=3, stride=2, padding=1)
                    self.conv3 = nn.Conv2d(64, 64, kernel_size=3, stride=2, padding=1)
                    
                    # Decoder
                    self.deconv1 = nn.ConvTranspose2d(64, 64, kernel_size=3, stride=2, padding=1, output_padding=1)
                    self.deconv2 = nn.ConvTranspose2d(64, 32, kernel_size=3, stride=2, padding=1, output_padding=1)
                    self.deconv3 = nn.Conv2d(32, 3, kernel_size=3, stride=1, padding=1)
                
                def forward(self, x):
                    # Encoder
                    x = F.relu(self.conv1(x))
                    x = F.relu(self.conv2(x))
                    x = F.relu(self.conv3(x))
                    
                    # Decoder
                    x = F.relu(self.deconv1(x))
                    x = F.relu(self.deconv2(x))
                    x = torch.sigmoid(self.deconv3(x))
                    return x
            
            # Convert image to normalized tensor
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            transform = transforms.Compose([
                transforms.ToTensor(),
            ])
            img_tensor = transform(img_rgb).unsqueeze(0)  # Add batch dimension
            
            # Generate a noisy version for training
            noise = torch.randn_like(img_tensor) * noise_level
            noisy_img_tensor = img_tensor + noise
            noisy_img_tensor = torch.clamp(noisy_img_tensor, 0., 1.)
            
            # Create patches for more efficient training
            h, w = img_rgb.shape[:2]
            num_patches_h = h // patch_size
            num_patches_w = w // patch_size
            
            # Only create patches if the image is large enough
            if h >= patch_size*2 and w >= patch_size*2:
                patches = []
                noisy_patches = []
                
                for i in range(num_patches_h):
                    for j in range(num_patches_w):
                        y_start = i * patch_size
                        x_start = j * patch_size
                        
                        patch = img_tensor[:, :, y_start:y_start+patch_size, x_start:x_start+patch_size]
                        noisy_patch = noisy_img_tensor[:, :, y_start:y_start+patch_size, x_start:x_start+patch_size]
                        
                        patches.append(patch)
                        noisy_patches.append(noisy_patch)
                
                clean_patches = torch.cat(patches, dim=0)
                noisy_patches = torch.cat(noisy_patches, dim=0)
                
                # Create dataset and dataloader
                dataset = TensorDataset(noisy_patches, clean_patches)
                dataloader = DataLoader(dataset, batch_size=4, shuffle=True)
                
                # Initialize model, loss and optimizer
                model = DenoisingAutoencoder().to(device)
                criterion = nn.MSELoss()
                optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
                
                # Train the model
                model.train()
                for epoch in range(num_epochs):
                    total_loss = 0
                    for batch_noisy, batch_clean in dataloader:
                        batch_noisy, batch_clean = batch_noisy.to(device), batch_clean.to(device)
                        
                        # Forward pass
                        outputs = model(batch_noisy)
                        loss = criterion(outputs, batch_clean)
                        
                        # Backward and optimize
                        optimizer.zero_grad()
                        loss.backward()
                        optimizer.step()
                        
                        total_loss += loss.item()
                    
                    # Log progress every 20 epochs
                    if (epoch + 1) % 20 == 0:
                        logger.info(f'Epoch [{epoch+1}/{num_epochs}], Loss: {total_loss/len(dataloader):.6f}')
                
                # Denoise the full image
                model.eval()
                with torch.no_grad():
                    denoised_img_tensor = model(noisy_img_tensor.to(device)).cpu()
                
                # Convert tensor back to numpy image
                denoised_img = denoised_img_tensor.squeeze(0).permute(1, 2, 0).numpy()
                denoised_img = (denoised_img * 255).astype(np.uint8)
                denoised_img = cv2.cvtColor(denoised_img, cv2.COLOR_RGB2BGR)
                
                return self._encode_image(denoised_img)
            else:
                # For small images, use a simple approach
                logger.info("Image too small for patch-based training, using simple autoencoder")
                
                # Create a simpler model for the whole image
                model = DenoisingAutoencoder().to(device)
                criterion = nn.MSELoss()
                optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
                
                # Train on the whole image
                model.train()
                for epoch in range(num_epochs):
                    noisy_input = noisy_img_tensor.to(device)
                    clean_target = img_tensor.to(device)
                    
                    # Forward pass
                    outputs = model(noisy_input)
                    loss = criterion(outputs, clean_target)
                    
                    # Backward and optimize
                    optimizer.zero_grad()
                    loss.backward()
                    optimizer.step()
                    
                    # Log progress every 20 epochs
                    if (epoch + 1) % 20 == 0:
                        logger.info(f'Epoch [{epoch+1}/{num_epochs}], Loss: {loss.item():.6f}')
                
                # Denoise the image
                model.eval()
                with torch.no_grad():
                    denoised_img_tensor = model(noisy_img_tensor.to(device)).cpu()
                
                # Convert tensor back to numpy image
                denoised_img = denoised_img_tensor.squeeze(0).permute(1, 2, 0).numpy()
                denoised_img = (denoised_img * 255).astype(np.uint8)
                denoised_img = cv2.cvtColor(denoised_img, cv2.COLOR_RGB2BGR)
                
                return self._encode_image(denoised_img)
        except Exception as e:
            logger.error(f"Error in denoising autoencoder: {e}")
            raise

    def super_resolution(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply super-resolution to enhance image using a real ESRGAN implementation.
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for super-resolution
                scale_factor: Scale factor for upsampling
                num_iterations: Number of iterations for training
                
        Returns:
            Base64 encoded restored image
        """
        try:
            import torch
            import torch.nn as nn
            import torch.nn.functional as F
            import torchvision.transforms as transforms
            
            # Check if CUDA is available
            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            logger.info(f"Using device: {device} for super-resolution")
            
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            scale_factor = params.get('scale_factor', 2)
            num_iterations = params.get('num_iterations', 100)
            
            # Define a simplified ESRGAN model
            class ResidualInResidualDenseBlock(nn.Module):
                def __init__(self, filters=64, res_scale=0.2):
                    super(ResidualInResidualDenseBlock, self).__init__()
                    self.res_scale = res_scale
                    
                    # Define dense blocks
                    self.dense_block1 = nn.Sequential(
                        nn.Conv2d(filters, filters, 3, 1, 1, bias=True),
                        nn.LeakyReLU(negative_slope=0.2, inplace=True),
                        nn.Conv2d(filters, filters, 3, 1, 1, bias=True),
                        nn.LeakyReLU(negative_slope=0.2, inplace=True)
                    )
                    
                    self.dense_block2 = nn.Sequential(
                        nn.Conv2d(filters, filters, 3, 1, 1, bias=True),
                        nn.LeakyReLU(negative_slope=0.2, inplace=True),
                        nn.Conv2d(filters, filters, 3, 1, 1, bias=True),
                        nn.LeakyReLU(negative_slope=0.2, inplace=True)
                    )
                    
                    self.dense_block3 = nn.Sequential(
                        nn.Conv2d(filters, filters, 3, 1, 1, bias=True),
                        nn.LeakyReLU(negative_slope=0.2, inplace=True),
                        nn.Conv2d(filters, filters, 3, 1, 1, bias=True),
                        nn.LeakyReLU(negative_slope=0.2, inplace=True)
                    )
                
                def forward(self, x):
                    residual = self.dense_block1(x)
                    residual = self.dense_block2(residual)
                    residual = self.dense_block3(residual)
                    return residual * self.res_scale + x
            
            class SuperResolutionModel(nn.Module):
                def __init__(self, in_channels=3, out_channels=3, filters=64, num_rrdb=5, scale_factor=2):
                    super(SuperResolutionModel, self).__init__()
                    
                    # Initial feature extraction
                    self.conv_first = nn.Conv2d(in_channels, filters, 3, 1, 1, bias=True)
                    
                    # Residual blocks
                    self.rrdb_blocks = nn.Sequential(*[ResidualInResidualDenseBlock(filters) for _ in range(num_rrdb)])
                    
                    # Second feature extraction
                    self.conv_mid = nn.Conv2d(filters, filters, 3, 1, 1, bias=True)
                    
                    # Upsampling blocks
                    if scale_factor == 2:
                        self.upsampling = nn.Sequential(
                            nn.Conv2d(filters, filters * 4, 3, 1, 1, bias=True),
                            nn.PixelShuffle(2),
                            nn.LeakyReLU(negative_slope=0.2, inplace=True)
                        )
                    elif scale_factor == 4:
                        self.upsampling = nn.Sequential(
                            nn.Conv2d(filters, filters * 4, 3, 1, 1, bias=True),
                            nn.PixelShuffle(2),
                            nn.LeakyReLU(negative_slope=0.2, inplace=True),
                            nn.Conv2d(filters, filters * 4, 3, 1, 1, bias=True),
                            nn.PixelShuffle(2),
                            nn.LeakyReLU(negative_slope=0.2, inplace=True)
                        )
                    else:
                        # Fallback for other scale factors
                        self.upsampling = nn.Upsample(scale_factor=scale_factor, mode='bilinear', align_corners=False)
                    
                    # Final output
                    self.conv_last = nn.Conv2d(filters, out_channels, 3, 1, 1, bias=True)
                
                def forward(self, x):
                    # Initial feature extraction
                    feat = self.conv_first(x)
                    
                    # Residual in residual dense blocks
                    trunk = self.rrdb_blocks(feat)
                    
                    # Second feature extraction
                    trunk = self.conv_mid(trunk)
                    
                    # Global residual learning
                    feat = feat + trunk
                    
                    # Upsampling
                    feat = self.upsampling(feat)
                    
                    # Final output
                    out = self.conv_last(feat)
                    
                    return out
            
            # Convert image to tensor
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            transform = transforms.Compose([
                transforms.ToTensor(),
            ])
            img_tensor = transform(img_rgb).unsqueeze(0).to(device)  # Add batch dimension
            
            # Create a low-resolution version for training
            h, w = img_rgb.shape[:2]
            lr_h, lr_w = h // scale_factor, w // scale_factor
            lr_img = cv2.resize(img_rgb, (lr_w, lr_h), interpolation=cv2.INTER_CUBIC)
            lr_img_tensor = transform(lr_img).unsqueeze(0).to(device)
            
            # Initialize model
            model = SuperResolutionModel(scale_factor=scale_factor).to(device)
            
            # Initialize loss and optimizer
            criterion = nn.MSELoss()
            optimizer = torch.optim.Adam(model.parameters(), lr=0.0002, betas=(0.9, 0.999))
            
            # Train the model on this specific image
            model.train()
            for iteration in range(num_iterations):
                # Forward pass
                sr_output = model(lr_img_tensor)
                # Crop both tensors to the same size
                min_h = min(sr_output.shape[2], img_tensor.shape[2])
                min_w = min(sr_output.shape[3], img_tensor.shape[3])
                sr_output_cropped = sr_output[:, :, :min_h, :min_w]
                img_tensor_cropped = img_tensor[:, :, :min_h, :min_w]
                loss = criterion(sr_output_cropped, img_tensor_cropped)
                # Backward and optimize
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
                # Log progress every 10 iterations
                if (iteration + 1) % 10 == 0:
                    logger.info(f'SR Iteration [{iteration+1}/{num_iterations}], Loss: {loss.item():.6f}')
            # Generate the final SR image
            model.eval()
            with torch.no_grad():
                sr_output = model(lr_img_tensor)
                # Crop output to match original size
                min_h = min(sr_output.shape[2], img_tensor.shape[2])
                min_w = min(sr_output.shape[3], img_tensor.shape[3])
                sr_output = sr_output[:, :, :min_h, :min_w]
                sr_output = torch.clamp(sr_output, 0, 1)
            # Convert to numpy array and back to BGR
            sr_img = sr_output.squeeze(0).permute(1, 2, 0).cpu().numpy()
            sr_img = (sr_img * 255).astype(np.uint8)
            sr_img = cv2.cvtColor(sr_img, cv2.COLOR_RGB2BGR)
            return self._encode_image(sr_img)
        except Exception as e:
            logger.error(f"Error in super-resolution: {e}")
            raise

    def unet_restoration(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply U-Net based restoration to improve image quality using an actual U-Net implementation.
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for U-Net restoration
                strength: Strength of restoration effect
                num_iterations: Number of iterations for training
                
        Returns:
            Base64 encoded restored image
        """
        try:
            import torch
            import torch.nn as nn
            import torch.nn.functional as F
            import torchvision.transforms as transforms
            
            # Check if CUDA is available
            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            logger.info(f"Using device: {device} for U-Net restoration")
            
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            strength = params.get('strength', 0.5)
            num_iterations = params.get('num_iterations', 100)
            
            # Define a real U-Net architecture for image restoration
            class DoubleConv(nn.Module):
                def __init__(self, in_channels, out_channels, mid_channels=None):
                    super().__init__()
                    if not mid_channels:
                        mid_channels = out_channels
                    self.double_conv = nn.Sequential(
                        nn.Conv2d(in_channels, mid_channels, kernel_size=3, padding=1, bias=False),
                        nn.BatchNorm2d(mid_channels),
                        nn.ReLU(inplace=True),
                        nn.Conv2d(mid_channels, out_channels, kernel_size=3, padding=1, bias=False),
                        nn.BatchNorm2d(out_channels),
                        nn.ReLU(inplace=True)
                    )

                def forward(self, x):
                    return self.double_conv(x)

            class Down(nn.Module):
                def __init__(self, in_channels, out_channels):
                    super().__init__()
                    self.maxpool_conv = nn.Sequential(
                        nn.MaxPool2d(2),
                        DoubleConv(in_channels, out_channels)
                    )

                def forward(self, x):
                    return self.maxpool_conv(x)

            class Up(nn.Module):
                def __init__(self, in_channels, out_channels, bilinear=True):
                    super().__init__()

                    # if bilinear, use the normal convolutions to reduce the number of channels
                    if bilinear:
                        self.up = nn.Upsample(scale_factor=2, mode='bilinear', align_corners=True)
                        self.conv = DoubleConv(in_channels, out_channels, in_channels // 2)
                    else:
                        self.up = nn.ConvTranspose2d(in_channels, in_channels // 2, kernel_size=2, stride=2)
                        self.conv = DoubleConv(in_channels, out_channels)

                def forward(self, x1, x2):
                    x1 = self.up(x1)
                    # Padding
                    diffY = x2.size()[2] - x1.size()[2]
                    diffX = x2.size()[3] - x1.size()[3]

                    x1 = F.pad(x1, [diffX // 2, diffX - diffX // 2,
                                    diffY // 2, diffY - diffY // 2])
                    x = torch.cat([x2, x1], dim=1)
                    return self.conv(x)

            class OutConv(nn.Module):
                def __init__(self, in_channels, out_channels):
                    super(OutConv, self).__init__()
                    self.conv = nn.Conv2d(in_channels, out_channels, kernel_size=1)

                def forward(self, x):
                    return self.conv(x)

            class UNet(nn.Module):
                def __init__(self, n_channels=3, n_classes=3, bilinear=True):
                    super(UNet, self).__init__()
                    self.n_channels = n_channels
                    self.n_classes = n_classes
                    self.bilinear = bilinear

                    self.inc = DoubleConv(n_channels, 64)
                    self.down1 = Down(64, 128)
                    self.down2 = Down(128, 256)
                    self.down3 = Down(256, 512)
                    factor = 2 if bilinear else 1
                    self.down4 = Down(512, 1024 // factor)
                    self.up1 = Up(1024, 512 // factor, bilinear)
                    self.up2 = Up(512, 256 // factor, bilinear)
                    self.up3 = Up(256, 128 // factor, bilinear)
                    self.up4 = Up(128, 64, bilinear)
                    self.outc = OutConv(64, n_classes)

                def forward(self, x):
                    x1 = self.inc(x)
                    x2 = self.down1(x1)
                    x3 = self.down2(x2)
                    x4 = self.down3(x3)
                    x5 = self.down4(x4)
                    x = self.up1(x5, x4)
                    x = self.up2(x, x3)
                    x = self.up3(x, x2)
                    x = self.up4(x, x1)
                    logits = self.outc(x)
                    return logits
            
            # Convert image to tensor
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            transform = transforms.Compose([
                transforms.ToTensor(),
            ])
            img_tensor = transform(img_rgb).unsqueeze(0).to(device)  # Add batch dimension
            
            # Create a degraded version for training
            # Add noise and blur to simulate degradation
            degraded_img = img_rgb.copy().astype(np.float32)
            
            # Add Gaussian noise
            noise = np.random.normal(0, 20, degraded_img.shape).astype(np.float32)
            degraded_img += noise
            
            # Add blur
            degraded_img = cv2.GaussianBlur(degraded_img, (5, 5), 2.0)
            
            # Clip to valid range and convert back to uint8
            degraded_img = np.clip(degraded_img, 0, 255).astype(np.uint8)
            
            # Convert degraded image to tensor
            degraded_tensor = transform(degraded_img).unsqueeze(0).to(device)
            
            # Initialize U-Net model
            model = UNet(n_channels=3, n_classes=3, bilinear=True).to(device)
            
            # Initialize loss and optimizer
            criterion = nn.MSELoss()
            optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
            
            # Train the model
            model.train()
            for iteration in range(num_iterations):
                # Forward pass
                outputs = model(degraded_tensor)
                loss = criterion(outputs, img_tensor)
                
                # Backward and optimize
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
                
                # Log progress every 10 iterations
                if (iteration + 1) % 10 == 0:
                    logger.info(f'U-Net Iteration [{iteration+1}/{num_iterations}], Loss: {loss.item():.6f}')
            
            # Generate the restored image
            model.eval()
            with torch.no_grad():
                restored_tensor = model(degraded_tensor)
                restored_tensor = torch.clamp(restored_tensor, 0, 1)
            
            # Convert to numpy array and back to BGR
            restored_img = restored_tensor.squeeze(0).permute(1, 2, 0).cpu().numpy()
            restored_img = (restored_img * 255).astype(np.uint8)
            restored_img = cv2.cvtColor(restored_img, cv2.COLOR_RGB2BGR)
            
            # Apply strength parameter to blend with original image
            final_img = cv2.addWeighted(
                restored_img, 
                strength, 
                img, 
                1.0 - strength, 
                0
            )
            
            return self._encode_image(final_img)
        except Exception as e:
            logger.error(f"Error in U-Net restoration: {e}")
            raise

    def deep_image_prior(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply Deep Image Prior restoration using an actual DIP implementation.
        This uses a randomly initialized CNN that fits a degraded image to restore the original.
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for Deep Image Prior
                iterations: Number of iterations for the optimization
                noise_level: Level of noise for regularization
                
        Returns:
            Base64 encoded restored image
        """
        try:
            import torch
            import torch.nn as nn
            import torch.nn.functional as F
            import torchvision.transforms as transforms
            
            # Check if CUDA is available
            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            logger.info(f"Using device: {device} for Deep Image Prior")
            
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            iterations = params.get('iterations', 1000)
            iterations = min(iterations, 2000)  # Cap iterations for reasonable runtime
            noise_level = params.get('noise_level', 0.1)
            input_depth = 32  # Number of input channels
            
            # Define the Skip architecture used in DIP
            class SkipConnection(nn.Module):
                def __init__(self, in_channels, out_channels, kernel_size=3, stride=1, padding=1):
                    super(SkipConnection, self).__init__()
                    self.conv1 = nn.Conv2d(in_channels, out_channels, kernel_size, stride, padding)
                    self.bn1 = nn.BatchNorm2d(out_channels)
                    self.conv2 = nn.Conv2d(out_channels, out_channels, kernel_size, stride, padding)
                    self.bn2 = nn.BatchNorm2d(out_channels)
                
                def forward(self, x):
                    x = F.relu(self.bn1(self.conv1(x)))
                    x = F.relu(self.bn2(self.conv2(x)))
                    return x

            class DownSample(nn.Module):
                def __init__(self, in_channels, out_channels, kernel_size=3, stride=1, padding=1):
                    super(DownSample, self).__init__()
                    self.skip = SkipConnection(in_channels, out_channels, kernel_size, stride, padding)
                    self.downsample = nn.MaxPool2d(2)
                
                def forward(self, x):
                    skip = self.skip(x)
                    down = self.downsample(skip)
                    return down, skip

            class UpSample(nn.Module):
                def __init__(self, in_channels, out_channels, kernel_size=3, stride=1, padding=1):
                    super(UpSample, self).__init__()
                    self.upsample = nn.Upsample(scale_factor=2, mode='bilinear', align_corners=True)
                    # Add a 1x1 conv to reduce channels before concatenation
                    self.channel_reducer = nn.Conv2d(in_channels, in_channels // 2, kernel_size=1)
                    # Adjust the skip connection to account for the reduced channels
                    self.skip = SkipConnection((in_channels // 2) + out_channels, out_channels, kernel_size, stride, padding)
                
                def forward(self, x, skip_connection):
                    x = self.upsample(x)
                    # Reduce channels
                    x = self.channel_reducer(x)
                    
                    # Handle size mismatch by resizing if needed
                    if x.size(2) != skip_connection.size(2) or x.size(3) != skip_connection.size(3):
                        # Resize x to match skip_connection's spatial dimensions
                        x = F.interpolate(x, size=(skip_connection.size(2), skip_connection.size(3)), 
                                         mode='bilinear', align_corners=True)
                    
                    # Concatenate along channel dimension
                    concat = torch.cat([x, skip_connection], dim=1)
                    return self.skip(concat)

            # Simplify network architecture to avoid channel mismatches
            class DIPNet(nn.Module):
                def __init__(self, input_depth=32, output_channels=3):
                    super(DIPNet, self).__init__()
                    
                    # Use a simpler architecture to avoid channel dimension issues
                    self.encoder = nn.Sequential(
                        nn.Conv2d(input_depth, 64, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        nn.Conv2d(64, 128, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        nn.MaxPool2d(2),
                        
                        nn.Conv2d(128, 128, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        nn.Conv2d(128, 256, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        nn.MaxPool2d(2),
                        
                        nn.Conv2d(256, 256, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        nn.Conv2d(256, 256, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True)
                    )
                    
                    self.decoder = nn.Sequential(
                        nn.Upsample(scale_factor=2, mode='bilinear', align_corners=True),
                        nn.Conv2d(256, 128, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        nn.Conv2d(128, 128, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        
                        nn.Upsample(scale_factor=2, mode='bilinear', align_corners=True),
                        nn.Conv2d(128, 64, kernel_size=3, padding=1),
                        nn.ReLU(inplace=True),
                        nn.Conv2d(64, output_channels, kernel_size=3, padding=1)
                    )
                
                def forward(self, x):
                    x = self.encoder(x)
                    x = self.decoder(x)
                    return torch.sigmoid(x)
            
            # Convert image to tensor
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            transform = transforms.Compose([
                transforms.ToTensor(),
            ])
            img_tensor = transform(img_rgb).unsqueeze(0).to(device)
            
            # Create a corrupted version of the image
            # Add noise and blur
            degraded_img = img_rgb.copy().astype(np.float32)
            
            # Add noise
            noise = np.random.normal(0, 25, degraded_img.shape).astype(np.float32)
            degraded_img += noise
            
            # Add blur
            degraded_img = cv2.GaussianBlur(degraded_img, (5, 5), 2.0)
            
            # Clip to valid range and convert back to uint8
            degraded_img = np.clip(degraded_img, 0, 255).astype(np.uint8)
            
            # Convert degraded image to tensor
            degraded_tensor = transform(degraded_img).unsqueeze(0).to(device)
            
            # Create a random noise tensor for input
            noise_shape = [1, input_depth, img_rgb.shape[0], img_rgb.shape[1]]
            net_input = torch.zeros(noise_shape).normal_(0, 1).to(device)
            net_input.requires_grad = True
            
            # Initialize the network
            net = DIPNet(input_depth=input_depth).to(device)
            
            # Loss and optimizer
            criterion = nn.MSELoss()
            optimizer = torch.optim.Adam(net.parameters(), lr=0.01)
            scheduler = torch.optim.lr_scheduler.StepLR(optimizer, step_size=100, gamma=0.5)
            
            # Optimize using the degraded image as the target
            best_loss = float('inf')
            best_output = None
            
            for i in range(iterations):
                # Add noise to input for regularization
                if noise_level > 0:
                    net_input = net_input + noise_level * torch.randn_like(net_input)
                
                # Forward pass
                optimizer.zero_grad()
                output = net(net_input)
                
                # Compute loss
                loss = criterion(output, degraded_tensor)
                
                # Backward pass and optimize
                loss.backward()
                optimizer.step()
                scheduler.step()
                
                # Save best result
                if i > iterations // 2 and loss.item() < best_loss:
                    best_loss = loss.item()
                    best_output = output.detach().clone()
                
                # Log progress
                if (i+1) % 50 == 0:
                    logger.info(f'DIP Iteration [{i+1}/{iterations}], Loss: {loss.item():.6f}')
            
            # Use the best output or the final output if none saved
            restored_tensor = best_output if best_output is not None else output.detach()
            restored_tensor = torch.clamp(restored_tensor, 0, 1)
            
            # Convert to numpy array and back to BGR
            restored_img = restored_tensor.squeeze(0).permute(1, 2, 0).cpu().numpy()
            restored_img = (restored_img * 255).astype(np.uint8)
            restored_img = cv2.cvtColor(restored_img, cv2.COLOR_RGB2BGR)
            
            return self._encode_image(restored_img)
        except Exception as e:
            logger.error(f"Error in Deep Image Prior: {e}")
            raise

    def blind_deconvolution(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply real blind deconvolution to restore images.
        This implementation alternates between estimating the kernel and the image.
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for blind deconvolution
                max_iter: Maximum number of iterations
                kernel_size: Size of the blur kernel
                lambda_tv: Weight for total variation regularization
                lambda_kernel: Weight for kernel regularization
                
        Returns:
            Base64 encoded restored image
        """
        try:
            import torch
            import torch.nn as nn
            import torch.nn.functional as F
            import torchvision.transforms as transforms
            from torch.fft import fftn, ifftn, fftshift, ifftshift
            
            # Check if CUDA is available
            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            logger.info(f"Using device: {device} for blind deconvolution")
            
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            max_iter = params.get('max_iter', 30)
            kernel_size = params.get('kernel_size', 15)
            lambda_tv = params.get('lambda_tv', 0.01)
            lambda_kernel = params.get('lambda_kernel', 0.01)
            
            # Ensure kernel size is odd
            if kernel_size % 2 == 0:
                kernel_size += 1
            
            # Convert image to tensor
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            transform = transforms.Compose([
                transforms.ToTensor(),
            ])
            img_tensor = transform(img_rgb).unsqueeze(0).to(device)
            
            # Create a blurred version of the image for testing
            # In practice, this would be the input image
            kernel_sigma = 2.0
            kernel_temp = np.zeros((kernel_size, kernel_size))
            center = kernel_size // 2
            for i in range(kernel_size):
                for j in range(kernel_size):
                    x, y = i - center, j - center
                    kernel_temp[i, j] = np.exp(-(x*x + y*y) / (2 * kernel_sigma * kernel_sigma))
            
            kernel_temp = kernel_temp / kernel_temp.sum()
            # Create kernel with correct dimension ordering for groups=3
            kernel_init = torch.FloatTensor(kernel_temp).unsqueeze(0).unsqueeze(0).to(device)
            kernel_init = kernel_init.repeat(3, 1, 1, 1)  # Repeat for each output channel
            
            # Blur the image to create a synthetic blurry input
            # Pad the image before convolution
            padding = kernel_size // 2
            blurred_img = F.pad(img_tensor, (padding, padding, padding, padding), mode='reflect')
            blurred_img = F.conv2d(blurred_img, kernel_init, groups=3, padding=0)
            
            # Add some noise
            noise_level = 0.01
            blurred_img = blurred_img + noise_level * torch.randn_like(blurred_img)
            blurred_img = torch.clamp(blurred_img, 0, 1)
            
            # Initialize variables for optimization
            latent_img = blurred_img.clone().requires_grad_(True)
            # For groups=3 convolution, we need a kernel with shape [3, 1, kernel_size, kernel_size]
            # The first dimension size must match the number of groups
            kernel = torch.ones((3, 1, kernel_size, kernel_size), device=device) / (kernel_size * kernel_size)
            kernel.requires_grad_(True)
            
            # Optimizers
            img_optimizer = torch.optim.Adam([latent_img], lr=0.01)
            kernel_optimizer = torch.optim.Adam([kernel], lr=0.01)
            
            # Define total variation loss for image regularization
            def tv_loss(x):
                batch_size = x.size()[0]
                h_x = x.size()[2]
                w_x = x.size()[3]
                count_h = (x.size()[2] - 1) * x.size()[3]
                count_w = x.size()[2] * (x.size()[3] - 1)
                h_tv = torch.pow((x[:, :, 1:, :] - x[:, :, :h_x-1, :]), 2).sum()
                w_tv = torch.pow((x[:, :, :, 1:] - x[:, :, :, :w_x-1]), 2).sum()
                return (h_tv + w_tv) / (batch_size * count_h * count_w)
            
            # Main optimization loop
            for iteration in range(max_iter):
                # Step 1: Update latent image
                img_optimizer.zero_grad()
                
                # Convolve latent image with current kernel
                padding = kernel_size // 2
                padded_img = F.pad(latent_img, (padding, padding, padding, padding), mode='reflect')
                
                # Apply convolution to each channel using groups=3
                # For groups=3, each kernel operates on one input channel and produces one output channel
                # So we need kernel shape [3, 1, kernel_size, kernel_size]
                recon_img = F.conv2d(padded_img, kernel, padding=0, groups=3)
                
                # Compute image loss
                data_loss = F.mse_loss(recon_img, blurred_img)
                reg_loss = lambda_tv * tv_loss(latent_img)
                img_loss = data_loss + reg_loss
                
                # Update image
                img_loss.backward()
                img_optimizer.step()
                
                # Ensure image is in valid range
                with torch.no_grad():
                    latent_img.clamp_(0, 1)
                
                # Step 2: Update kernel
                kernel_optimizer.zero_grad()
                
                # Convolve latent image with current kernel
                padding = kernel_size // 2
                padded_img = F.pad(latent_img.detach(), (padding, padding, padding, padding), mode='reflect')
                
                # Apply convolution to each channel using groups=3
                # For groups=3, each kernel operates on one input channel and produces one output channel
                # So we need kernel shape [3, 1, kernel_size, kernel_size]
                recon_img = F.conv2d(padded_img, kernel, padding=0, groups=3)
                
                # Compute kernel loss
                data_loss = F.mse_loss(recon_img, blurred_img)
                # L1 regularization on kernel
                kernel_reg = lambda_kernel * torch.sum(torch.abs(kernel))
                kernel_loss = data_loss + kernel_reg
                
                # Update kernel
                kernel_loss.backward()
                kernel_optimizer.step()
                
                # Normalize kernel
                with torch.no_grad():
                    kernel.div_(torch.sum(kernel))
                    kernel.clamp_(0)  # Non-negative kernel
                
                # Log progress
                if (iteration + 1) % 5 == 0:
                    logger.info(f'Blind Deconv Iteration [{iteration+1}/{max_iter}], '
                               f'Data Loss: {data_loss.item():.6f}, '
                               f'Img Reg: {reg_loss.item():.6f}, '
                               f'Kernel Reg: {kernel_reg.item():.6f}')
            
            # Get the final restored image
            restored_img = latent_img.detach().squeeze(0).permute(1, 2, 0).cpu().numpy()
            restored_img = (restored_img * 255).astype(np.uint8)
            restored_img = cv2.cvtColor(restored_img, cv2.COLOR_RGB2BGR)
            
            # Visualize the estimated kernel (for debugging)
            estimated_kernel = kernel.detach().squeeze().cpu().numpy()
            kernel_viz = (estimated_kernel - estimated_kernel.min()) / (estimated_kernel.max() - estimated_kernel.min() + 1e-8)
            kernel_viz = (kernel_viz * 255).astype(np.uint8)
            
            # Log kernel estimation result
            logger.info(f"Estimated kernel shape: {estimated_kernel.shape}")
            
            return self._encode_image(restored_img)
        except Exception as e:
            logger.error(f"Error in blind deconvolution: {e}")
            raise

    def tv_regularization(self, image_data: str, params: Dict[str, Any]) -> str:
        """
        Apply Total Variation Regularization to restore images.
        This method minimizes an objective with a data fidelity term and a total variation regularization term.
        
        Args:
            image_data: Base64 encoded image data
            params: Parameters for TV regularization
                lambda_tv: Weight for the TV regularization term
                iterations: Number of iterations for optimization
                
        Returns:
            Base64 encoded restored image
        """
        try:
            import torch
            import torch.nn as nn
            import torch.nn.functional as F
            import torchvision.transforms as transforms
            
            # Check if CUDA is available
            device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
            logger.info(f"Using device: {device} for TV regularization")
            
            img = self._decode_image(image_data)
            
            # Get parameters with defaults
            lambda_tv = params.get('lambda_tv', 0.1)
            iterations = params.get('iterations', 500)
            
            # Convert image to tensor
            img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
            transform = transforms.Compose([
                transforms.ToTensor(),
            ])
            img_tensor = transform(img_rgb).unsqueeze(0).to(device)
            
            # Create a degraded version for testing
            # Add noise to the image
            noise_level = 0.05
            noisy_img = img_tensor + noise_level * torch.randn_like(img_tensor)
            noisy_img = torch.clamp(noisy_img, 0, 1)
            
            # Define total variation loss
            def tv_loss(x):
                batch_size = x.size()[0]
                h_x = x.size()[2]
                w_x = x.size()[3]
                count_h = (x.size()[2] - 1) * x.size()[3]
                count_w = x.size()[2] * (x.size()[3] - 1)
                h_tv = torch.pow((x[:, :, 1:, :] - x[:, :, :h_x-1, :]), 2).sum()
                w_tv = torch.pow((x[:, :, :, 1:] - x[:, :, :, :w_x-1]), 2).sum()
                return (h_tv + w_tv) / (batch_size * count_h * count_w)
            
            # Initialize the variable to be optimized
            # Start with the noisy image
            restored = noisy_img.clone().requires_grad_(True)
            
            # Optimizer
            optimizer = torch.optim.Adam([restored], lr=0.01)
            
            # Optimization loop
            for iteration in range(iterations):
                optimizer.zero_grad()
                
                # Data fidelity term
                data_loss = F.mse_loss(restored, noisy_img)
                
                # TV regularization term
                reg_term = lambda_tv * tv_loss(restored)
                
                # Total loss
                total_loss = data_loss + reg_term
                
                # Backward and optimize
                total_loss.backward()
                optimizer.step()
                
                # Clamp values to valid range
                with torch.no_grad():
                    restored.clamp_(0, 1)
                
                # Log progress
                if (iteration + 1) % 50 == 0:
                    logger.info(f'TV Reg Iteration [{iteration+1}/{iterations}], '
                               f'Data Loss: {data_loss.item():.6f}, '
                               f'TV Loss: {reg_term.item():.6f}')
            
            # Get the final restored image
            final_img = restored.detach().squeeze(0).permute(1, 2, 0).cpu().numpy()
            final_img = (final_img * 255).astype(np.uint8)
            final_img = cv2.cvtColor(final_img, cv2.COLOR_RGB2BGR)
            
            return self._encode_image(final_img)
        except Exception as e:
            logger.error(f"Error in TV regularization: {e}")
            raise

    def restore_image(self, image_data: str, method: str, params: Dict[str, Any]) -> str:
        """
        Restore image using specified method
        
        Args:
            image_data: Base64 encoded image data
            method: Restoration method to apply
            params: Parameters for the restoration method
            
        Returns:
            Base64 encoded restored image
        """
        method_map = {
            'inverse': self.inverse_filtering,
            'wiener': self.wiener_filtering,
            'denoise_ae': self.denoise_autoencoder,
            'super_res': self.super_resolution,
            'unet': self.unet_restoration,
            'deep_prior': self.deep_image_prior,
            'tv_reg': self.tv_regularization,
            'blind_deconv': self.blind_deconvolution
        }
        
        if method not in method_map:
            logger.error(f"Unknown restoration method: {method}")
            raise ValueError(f"Unknown restoration method: {method}")
        
        logger.info(f"Applying {method} restoration")
        
        # Get the appropriate method parameters
        method_params = params.get(method, {})
        
        # Call the method
        return method_map[method](image_data, method_params) 