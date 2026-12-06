// Layer-1 Browser Pre-Check + Guaranteed <=1920px / <=10 MB Image Auto-Resize before Upload

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB (10,485,760 bytes)
export const MAX_VIDEO_BYTES = 95 * 1024 * 1024; // 95 MB (99,614,720 bytes)

export interface PrecheckResult {
  valid: boolean;
  error?: string;
  warnings: string[];
  kind: 'image' | 'video';
  width?: number;
  height?: number;
  duration?: number;
  needsAutoResizeOffer?: boolean;
  mustResize?: boolean;
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => URL.revokeObjectURL(url);
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      cleanup();
      if (!width || !height) reject(new Error('Invalid image dimensions'));
      else resolve({ width, height });
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('Could not decode image'));
    };
    img.src = url;
  });
}

export async function precheckMediaFile(file: File): Promise<PrecheckResult> {
  const warnings: string[] = [];
  const type = file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  const isSupportedImage =
    type === 'image/png' || type === 'image/jpeg' || ext === 'png' || ext === 'jpg' || ext === 'jpeg';
  const isConvertibleImage =
    !isSupportedImage && (type.startsWith('image/') || ['webp', 'bmp', 'gif', 'avif'].includes(ext));
  const isVideo = type === 'video/mp4' || ext === 'mp4';

  if (!isSupportedImage && !isConvertibleImage && !isVideo) {
    return {
      valid: false,
      kind: 'image',
      warnings,
      error: 'Unsupported file type. Please choose a PNG, JPEG, or H.264 MP4 file.',
    };
  }

  if (isConvertibleImage) {
    try {
      const { width, height } = await readImageDimensions(file);
      return {
        valid: false,
        kind: 'image',
        width,
        height,
        warnings,
        needsAutoResizeOffer: true,
        mustResize: true,
        error: `This image is ${ext.toUpperCase() || type}. Click "Auto-Resize to 1920px HD" to convert it to a TV-ready JPEG/PNG automatically.`,
      };
    } catch {
      return {
        valid: false,
        kind: 'image',
        warnings,
        error: 'Unsupported image format. Please convert to PNG or JPEG.',
      };
    }
  }

  if (isSupportedImage) {
    let width: number | undefined;
    let height: number | undefined;
    try {
      const dims = await readImageDimensions(file);
      width = dims.width;
      height = dims.height;
    } catch {
      return {
        valid: false,
        kind: 'image',
        warnings,
        error: 'Could not decode this image file. Ensure it is a valid PNG or JPEG.',
      };
    }

    if (file.size > MAX_IMAGE_BYTES) {
      return {
        valid: false,
        kind: 'image',
        width,
        height,
        warnings,
        needsAutoResizeOffer: true,
        mustResize: true,
        error: `Image is ${(file.size / (1024 * 1024)).toFixed(2)} MB — above the 10 MB limit. Click "Auto-Resize to 1920px HD" to shrink it automatically.`,
      };
    }

    if (width > 4096 || height > 4096) {
      return {
        valid: false,
        kind: 'image',
        width,
        height,
        warnings,
        needsAutoResizeOffer: true,
        mustResize: true,
        error: `Image dimensions (${width}×${height} px) exceed the 4096 px limit. Click "Auto-Resize to 1920px HD" to shrink it right in your browser.`,
      };
    }

    const isExactStandardTv =
      (width === 1920 && height === 1080) || (width === 1080 && height === 1920);

    if (!isExactStandardTv) {
      warnings.push(
        `Resolution warning: Your image is ${width}×${height} px. The average TV is 1920×1080 (or 1080×1920 vertical). Click "Auto-Resize to TV Size" to resize it before uploading.`
      );
      return {
        valid: true,
        kind: 'image',
        width,
        height,
        warnings,
        needsAutoResizeOffer: true,
      };
    }

    return { valid: true, kind: 'image', width, height, warnings, needsAutoResizeOffer: false };
  }

  // Video (MP4)
  if (file.size > MAX_VIDEO_BYTES) {
    return {
      valid: false,
      kind: 'video',
      warnings,
      error: `Video is ${(file.size / (1024 * 1024)).toFixed(2)} MB — above the 95 MB limit. Re-export using the 6 Mbps ffmpeg command in the Export Guide.`,
    };
  }

  try {
    const meta = await readVideoElementMeta(file);
    const fitsLandscape = meta.width <= 1920 && meta.height <= 1080;
    const fitsPortrait = meta.width <= 1080 && meta.height <= 1920;

    if (!fitsLandscape && !fitsPortrait) {
      return {
        valid: false,
        kind: 'video',
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
        warnings,
        error: `Video resolution (${meta.width}×${meta.height}) exceeds 1920×1080 (or portrait 1080×1920).`,
      };
    }

    return {
      valid: true,
      kind: 'video',
      width: meta.width,
      height: meta.height,
      duration: meta.duration,
      warnings,
    };
  } catch {
    return {
      valid: false,
      kind: 'video',
      warnings,
      error: 'Browser could not decode this MP4 video. Ensure it uses H.264 (avc1) video encoding.',
    };
  }
}

function readVideoElementMeta(file: File): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    video.onloadedmetadata = () => {
      const width = video.videoWidth;
      const height = video.videoHeight;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      cleanup();
      if (!width || !height) reject(new Error('Invalid video dimensions'));
      else resolve({ width, height, duration });
    };
    video.onerror = () => {
      cleanup();
      reject(new Error('Video decode failed'));
    };
    video.src = url;
  });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load image for resizing.'));
    };
    img.src = url;
  });
}

export async function resizeImageTo1920(file: File): Promise<{ file: File; width: number; height: number }> {
  const img = await loadImageElement(file);
  const isPortrait = img.naturalHeight > img.naturalWidth;
  const maxW = isPortrait ? 1080 : 1920;
  const maxH = isPortrait ? 1920 : 1080;
  const ratio = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const targetW = Math.min(maxW, Math.max(1, Math.round(img.naturalWidth * ratio)));
  const targetH = Math.min(maxH, Math.max(1, Math.round(img.naturalHeight * ratio)));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'menu';
  const preferPng = file.type === 'image/png';

  if (preferPng) {
    const pngBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (pngBlob && pngBlob.size <= MAX_IMAGE_BYTES) {
      return {
        file: new File([pngBlob], `${baseName}-1920p.png`, { type: 'image/png' }),
        width: targetW,
        height: targetH,
      };
    }
  }

  // Export as high-quality JPEG, stepping down quality if needed so it is guaranteed <= 10 MB
  for (const quality of [0.92, 0.84, 0.75, 0.65]) {
    const jpgBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
    if (jpgBlob && jpgBlob.size <= MAX_IMAGE_BYTES) {
      return {
        file: new File([jpgBlob], `${baseName}-1920p.jpg`, { type: 'image/jpeg' }),
        width: targetW,
        height: targetH,
      };
    }
  }

  throw new Error('Image could not be compressed under 10 MB. Try cropping or lowering resolution.');
}
