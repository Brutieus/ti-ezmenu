// Layer-1 Browser Pre-Check + Optional 1920px Image Auto-Resize before Upload

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MiB
export const MAX_VIDEO_BYTES = 95 * 1024 * 1024; // 95 MiB

export interface PrecheckResult {
  valid: boolean;
  error?: string;
  warnings: string[];
  kind: 'image' | 'video';
  width?: number;
  height?: number;
  duration?: number;
  needsAutoResizeOffer?: boolean;
  mustResize?: boolean; // > 4096px can be shrunk client-side if user clicks Auto-Resize!
}

export async function precheckMediaFile(file: File): Promise<PrecheckResult> {
  const warnings: string[] = [];
  const type = file.type.toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  const isImage = type === 'image/png' || type === 'image/jpeg' || ext === 'png' || ext === 'jpg' || ext === 'jpeg';
  const isVideo = type === 'video/mp4' || ext === 'mp4';

  if (!isImage && !isVideo) {
    return {
      valid: false,
      kind: 'image',
      warnings,
      error: 'Unsupported file type. Please choose a PNG, JPEG, or H.264 MP4 file.',
    };
  }

  if (isImage) {
    if (file.size > MAX_IMAGE_BYTES) {
      return {
        valid: false,
        kind: 'image',
        warnings,
        needsAutoResizeOffer: true,
        mustResize: true,
        error: `Image is ${(file.size / (1024 * 1024)).toFixed(2)} MB — above the 10 MB limit. Click "Auto-Resize to 1920px HD" to shrink it automatically.`,
      };
    }

    try {
      const bmp = await createImageBitmap(file);
      const { width, height } = bmp;
      bmp.close();

      if (width > 4096 || height > 4096) {
        return {
          valid: false,
          kind: 'image',
          width,
          height,
          warnings,
          needsAutoResizeOffer: true,
          mustResize: true,
          error: `Image dimensions (${width}x${height} px) exceed the 4096 px limit. Use "Auto-Resize to 1920px HD" below to shrink it right in your browser.`,
        };
      }

      if (width > 1920 || height > 1920) {
        warnings.push(
          `Image is ${width}x${height} px (larger than 1920x1080 TV resolution). You can auto-resize it to 1920px for faster TV loading.`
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

      return { valid: true, kind: 'image', width, height, warnings };
    } catch {
      return {
        valid: false,
        kind: 'image',
        warnings,
        error: 'Could not decode this image file. Ensure it is a valid PNG or JPEG.',
      };
    }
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
        error: `Video resolution (${meta.width}x${meta.height}) exceeds 1920x1080 (or portrait 1080x1920).`,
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

export async function resizeImageTo1920(file: File): Promise<File> {
  const bmp = await createImageBitmap(file);
  const maxSide = 1920;
  let targetW = bmp.width;
  let targetH = bmp.height;

  if (targetW > maxSide || targetH > maxSide) {
    const ratio = Math.min(maxSide / targetW, maxSide / targetH);
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bmp.close();
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(bmp, 0, 0, targetW, targetH);
  bmp.close();

  const outMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, outMime, 0.92));
  if (!blob) throw new Error('Image compression failed');

  // If PNG is still > 10 MiB, fall back to high-quality JPEG
  if (blob.size > MAX_IMAGE_BYTES && outMime === 'image/png') {
    const jpgBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
    if (jpgBlob) {
      const baseName = file.name.replace(/\.[^.]+$/, '');
      return new File([jpgBlob], `${baseName}-1920p.jpg`, { type: 'image/jpeg' });
    }
  }

  const ext = outMime === 'image/png' ? 'png' : 'jpg';
  const baseName = file.name.replace(/\.[^.]+$/, '');
  return new File([blob], `${baseName}-1920p.${ext}`, { type: outMime });
}
