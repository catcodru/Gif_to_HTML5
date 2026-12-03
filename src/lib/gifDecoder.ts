import { GifReader } from 'omggif';
import type { DecodedFrame, DecodedSource } from '../types/banner';

export async function decodeMediaBlob(blob: Blob, fileName: string): Promise<DecodedSource> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const isGifSignature =
    bytes.length >= 6 &&
    bytes[0] === 0x47 && // G
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x38; // 8

  if (isGifSignature || blob.type === 'image/gif' || fileName.toLowerCase().endsWith('.gif')) {
    return decodeGifBytes(bytes, blob.size);
  }

  return decodeStaticImageBlob(blob);
}

function decodeGifBytes(bytes: Uint8Array, originalBytes: number): DecodedSource {
  const reader = new GifReader(bytes);
  const width = reader.width;
  const height = reader.height;
  const numFrames = reader.numFrames();

  if (numFrames === 0 || width === 0 || height === 0) {
    throw new Error('GIF-файл не содержит корректных кадров.');
  }

  // Keep all frames for standard banner sizes (e.g. 600x100 x 225 frames = 13.5M px)
  // Only thin frames if total decoded pixels exceed ~45M px (~180 MB RGBA)
  const totalPixels = width * height * numFrames;
  const maxPixelBudget = 45_000_000;
  const storeStride = totalPixels > maxPixelBudget ? Math.ceil(totalPixels / maxPixelBudget) : 1;

  const canvasBuffer = new Uint8ClampedArray(width * height * 4);
  let previousSnapshot: Uint8ClampedArray | null = null;

  const frames: DecodedFrame[] = [];
  let totalDurationMs = 0;
  let pendingDelayMs = 0;

  for (let i = 0; i < numFrames; i++) {
    const info = reader.frameInfo(i);
    // Standard browser GIF timing: delay 0 or 1 centisecond clamps to 100ms
    const rawDelay = info.delay <= 1 ? 100 : info.delay * 10;
    totalDurationMs += rawDelay;

    if (info.disposal === 3) {
      previousSnapshot = new Uint8ClampedArray(canvasBuffer);
    }

    reader.decodeAndBlitFrameRGBA(i, canvasBuffer);

    pendingDelayMs += rawDelay;
    const shouldKeep = i === 0 || i % storeStride === 0 || i === numFrames - 1;
    if (shouldKeep) {
      const frameCopy = new Uint8ClampedArray(canvasBuffer);
      frames.push({
        imageData: new ImageData(frameCopy, width, height),
        delayMs: pendingDelayMs,
      });
      pendingDelayMs = 0;
    }

    // Apply disposal for next frame
    if (info.disposal === 2) {
      for (let y = info.y; y < info.y + info.height; y++) {
        if (y < 0 || y >= height) continue;
        for (let x = info.x; x < info.x + info.width; x++) {
          if (x < 0 || x >= width) continue;
          const idx = (y * width + x) * 4;
          canvasBuffer[idx] = 0;
          canvasBuffer[idx + 1] = 0;
          canvasBuffer[idx + 2] = 0;
          canvasBuffer[idx + 3] = 0;
        }
      }
    } else if (info.disposal === 3 && previousSnapshot) {
      canvasBuffer.set(previousSnapshot);
      previousSnapshot = null;
    }
  }

  const sourceFps = totalDurationMs > 0 ? +(frames.length / (totalDurationMs / 1000)).toFixed(1) : 1;

  return {
    width,
    height,
    frames,
    totalDurationMs,
    sourceFps,
    originalBytes,
    mimeType: 'image/gif',
    isAnimated: frames.length > 1,
  };
}

async function decodeStaticImageBlob(blob: Blob): Promise<DecodedSource> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Не удалось декодировать изображение.'));
      el.src = url;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D недоступен в браузере.');
    }
    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);

    return {
      width,
      height,
      frames: [{ imageData, delayMs: 1000 }],
      totalDurationMs: 1000,
      sourceFps: 1,
      originalBytes: blob.size,
      mimeType: blob.type || 'image/png',
      isAnimated: false,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
