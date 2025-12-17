export function generateEllipseMaskDataUrl(
  tileDataUrl: string,
  ellipses: { centerX: number; centerY: number; radiusX: number; radiusY: number; rotation: number }[],
  width: number,
  height: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Draw the tile image as background
  const image = new window.Image();
  image.src = tileDataUrl;
  ctx.drawImage(image, 0, 0, width, height);

  // Draw all ellipses as mask overlay
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = 'red';
  ellipses.forEach(e => {
    ctx.beginPath();
    ctx.ellipse(e.centerX, e.centerY, e.radiusX, e.radiusY, e.rotation, 0, 2 * Math.PI);
    ctx.fill();
  });
  ctx.restore();

  return canvas.toDataURL('image/png');
} 