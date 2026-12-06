// Three-layer server-side media inspector (PNG, JPEG, and ISO-BMFF H.264 MP4)
// Uses R2 range reads so inspecting a 95 MiB video never buffers the full file in Worker memory.

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MiB (10,485,760 bytes)
export const MAX_VIDEO_BYTES = 95 * 1024 * 1024; // 95 MiB (99,614,720 bytes)
export const WARN_IMAGE_DIM = 1920;
export const MAX_IMAGE_DIM = 4096;
export const MAX_VIDEO_FPS = 30.1;

export interface MediaInspectResult {
  ok: boolean;
  rejectCode?:
    | 'empty_file'
    | 'bad_magic'
    | 'image_size'
    | 'video_size'
    | 'image_dimensions'
    | 'video_codec'
    | 'video_resolution'
    | 'video_fps'
    | 'corrupt_media';
  rejectReason?: string;
  kind?: 'image' | 'video';
  mime?: 'image/png' | 'image/jpeg' | 'video/mp4';
  size: number;
  width?: number;
  height?: number;
  duration?: number;
  fps?: number;
  codec?: string;
  warnings: string[];
}

function readU16BE(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}

function readU32BE(b: Uint8Array, o: number): number {
  return (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
}

function readU64BE(b: Uint8Array, o: number): number {
  const hi = readU32BE(b, o);
  const lo = readU32BE(b, o + 4);
  return hi * 4294967296 + lo;
}

function ascii(b: Uint8Array, start: number, end: number): string {
  let s = '';
  for (let i = start; i < end && i < b.length; i++) {
    s += String.fromCharCode(b[i]);
  }
  return s;
}

export function detectMagic(header: Uint8Array): 'image/png' | 'image/jpeg' | 'video/mp4' | null {
  if (
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }
  if (header.length >= 12 && ascii(header, 4, 8) === 'ftyp') {
    return 'video/mp4';
  }
  return null;
}

export function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24 || ascii(bytes, 12, 16) !== 'IHDR') return null;
  const width = readU32BE(bytes, 16);
  const height = readU32BE(bytes, 20);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

export function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];
    // Standalone markers without length
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      continue;
    }
    if (offset + 2 > bytes.length) break;
    const segLen = readU16BE(bytes, offset);
    if (segLen < 2) return null;
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (offset + 7 > bytes.length) return null;
      const height = readU16BE(bytes, offset + 3);
      const width = readU16BE(bytes, offset + 5);
      if (width <= 0 || height <= 0) return null;
      return { width, height };
    }
    offset += segLen;
  }
  return null;
}

interface BoxRef {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

function listChildBoxes(buf: Uint8Array, start: number, end: number): BoxRef[] {
  const out: BoxRef[] = [];
  let pos = start;
  while (pos + 8 <= end && pos + 8 <= buf.length) {
    let size = readU32BE(buf, pos);
    const type = ascii(buf, pos + 4, pos + 8);
    let headerLen = 8;
    if (size === 1) {
      if (pos + 16 > end) break;
      size = readU64BE(buf, pos + 8);
      headerLen = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < headerLen || pos + size > end) break;
    out.push({
      type,
      start: pos,
      dataStart: pos + headerLen,
      end: pos + size,
    });
    pos += size;
  }
  return out;
}

export interface ParsedMp4Metadata {
  codec: string;
  width: number;
  height: number;
  duration: number;
  fps: number;
}

export function parseMp4Moov(moovBytes: Uint8Array): ParsedMp4Metadata | null {
  // moovBytes begins at the start of the `moov` box (including its 8-byte header) or its payload
  let payloadStart = 0;
  if (moovBytes.length >= 8 && ascii(moovBytes, 4, 8) === 'moov') {
    payloadStart = readU32BE(moovBytes, 0) === 1 ? 16 : 8;
  }
  const moovChildren = listChildBoxes(moovBytes, payloadStart, moovBytes.length);

  let movieDuration = 0;
  const mvhd = moovChildren.find((b) => b.type === 'mvhd');
  if (mvhd && mvhd.dataStart + 20 <= mvhd.end) {
    const version = moovBytes[mvhd.dataStart];
    if (version === 1 && mvhd.dataStart + 32 <= mvhd.end) {
      const timescale = readU32BE(moovBytes, mvhd.dataStart + 20);
      const dur = readU64BE(moovBytes, mvhd.dataStart + 24);
      if (timescale > 0) movieDuration = dur / timescale;
    } else {
      const timescale = readU32BE(moovBytes, mvhd.dataStart + 12);
      const dur = readU32BE(moovBytes, mvhd.dataStart + 16);
      if (timescale > 0) movieDuration = dur / timescale;
    }
  }

  for (const trak of moovChildren.filter((b) => b.type === 'trak')) {
    const trakChildren = listChildBoxes(moovBytes, trak.dataStart, trak.end);
    let tkWidth = 0;
    let tkHeight = 0;
    const tkhd = trakChildren.find((b) => b.type === 'tkhd');
    if (tkhd) {
      const ver = moovBytes[tkhd.dataStart];
      const dimOffset = ver === 1 ? tkhd.dataStart + 88 : tkhd.dataStart + 76;
      if (dimOffset + 8 <= tkhd.end) {
        tkWidth = Math.round(readU32BE(moovBytes, dimOffset) / 65536);
        tkHeight = Math.round(readU32BE(moovBytes, dimOffset + 4) / 65536);
      }
    }

    const mdia = trakChildren.find((b) => b.type === 'mdia');
    if (!mdia) continue;
    const mdiaChildren = listChildBoxes(moovBytes, mdia.dataStart, mdia.end);

    const hdlr = mdiaChildren.find((b) => b.type === 'hdlr');
    if (!hdlr || hdlr.dataStart + 12 > hdlr.end) continue;
    const handlerType = ascii(moovBytes, hdlr.dataStart + 8, hdlr.dataStart + 12);
    if (handlerType !== 'vide') continue;

    let timescale = 0;
    let trackDuration = 0;
    const mdhd = mdiaChildren.find((b) => b.type === 'mdhd');
    if (mdhd && mdhd.dataStart + 20 <= mdhd.end) {
      const ver = moovBytes[mdhd.dataStart];
      if (ver === 1 && mdhd.dataStart + 32 <= mdhd.end) {
        timescale = readU32BE(moovBytes, mdhd.dataStart + 20);
        const dur = readU64BE(moovBytes, mdhd.dataStart + 24);
        if (timescale > 0) trackDuration = dur / timescale;
      } else {
        timescale = readU32BE(moovBytes, mdhd.dataStart + 12);
        const dur = readU32BE(moovBytes, mdhd.dataStart + 16);
        if (timescale > 0) trackDuration = dur / timescale;
      }
    }

    const minf = mdiaChildren.find((b) => b.type === 'minf');
    if (!minf) continue;
    const minfChildren = listChildBoxes(moovBytes, minf.dataStart, minf.end);
    const stbl = minfChildren.find((b) => b.type === 'stbl');
    if (!stbl) continue;
    const stblChildren = listChildBoxes(moovBytes, stbl.dataStart, stbl.end);

    let codec = 'unknown';
    let stsdWidth = 0;
    let stsdHeight = 0;
    const stsd = stblChildren.find((b) => b.type === 'stsd');
    if (stsd && stsd.dataStart + 16 <= stsd.end) {
      const entryStart = stsd.dataStart + 8;
      if (entryStart + 8 <= stsd.end) {
        const entrySize = readU32BE(moovBytes, entryStart);
        codec = ascii(moovBytes, entryStart + 4, entryStart + 8).trim();
        // VisualSampleEntry stores width/height at entryStart + 32..36
        if (entrySize >= 36 && entryStart + 36 <= stsd.end) {
          stsdWidth = readU16BE(moovBytes, entryStart + 32);
          stsdHeight = readU16BE(moovBytes, entryStart + 34);
        }
      }
    }

    let totalSamples = 0;
    let totalDelta = 0;
    const stts = stblChildren.find((b) => b.type === 'stts');
    if (stts && stts.dataStart + 8 <= stts.end) {
      const entryCount = readU32BE(moovBytes, stts.dataStart + 4);
      let ptr = stts.dataStart + 8;
      for (let i = 0; i < entryCount && ptr + 8 <= stts.end; i++) {
        const sampleCount = readU32BE(moovBytes, ptr);
        const sampleDelta = readU32BE(moovBytes, ptr + 4);
        totalSamples += sampleCount;
        totalDelta += sampleCount * sampleDelta;
        ptr += 8;
      }
    }

    const duration = trackDuration > 0 ? trackDuration : movieDuration;
    let fps = 0;
    if (timescale > 0 && totalDelta > 0 && totalSamples > 0) {
      fps = (totalSamples * timescale) / totalDelta;
    } else if (duration > 0 && totalSamples > 0) {
      fps = totalSamples / duration;
    }

    const width = stsdWidth > 0 ? stsdWidth : tkWidth;
    const height = stsdHeight > 0 ? stsdHeight : tkHeight;

    return {
      codec,
      width,
      height,
      duration: Math.round(duration * 100) / 100,
      fps: Math.round(fps * 100) / 100,
    };
  }

  return null;
}

export async function inspectR2Asset(bucket: R2Bucket, key: string): Promise<MediaInspectResult> {
  const head = await bucket.head(key);
  if (!head || head.size === 0) {
    return { ok: false, rejectCode: 'empty_file', rejectReason: 'Uploaded file is empty.', size: 0, warnings: [] };
  }

  const size = head.size;
  // Read initial 256 KiB slice for magic bytes + image headers
  const initialLen = Math.min(size, 256 * 1024);
  const initialObj = await bucket.get(key, { range: { offset: 0, length: initialLen } });
  if (!initialObj) {
    return { ok: false, rejectCode: 'empty_file', rejectReason: 'Uploaded file could not be read.', size, warnings: [] };
  }
  const initialBytes = new Uint8Array(await initialObj.arrayBuffer());
  const mime = detectMagic(initialBytes);

  if (!mime) {
    return {
      ok: false,
      rejectCode: 'bad_magic',
      rejectReason: 'Unsupported file format. Only real PNG, JPEG, or H.264 MP4 files are accepted.',
      size,
      warnings: [],
    };
  }

  const warnings: string[] = [];

  if (mime === 'image/png' || mime === 'image/jpeg') {
    if (size > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        rejectCode: 'image_size',
        rejectReason: 'Images must be 10 MB or smaller.',
        size,
        warnings,
      };
    }

    let dims = mime === 'image/png' ? parsePngDimensions(initialBytes) : parseJpegDimensions(initialBytes);
    // If JPEG SOF was beyond initial 256 KiB (e.g., huge EXIF/ICC profile), read full <=10 MiB image
    if (!dims && mime === 'image/jpeg') {
      const fullObj = await bucket.get(key);
      if (fullObj) {
        dims = parseJpegDimensions(new Uint8Array(await fullObj.arrayBuffer()));
      }
    }

    if (!dims) {
      return {
        ok: false,
        rejectCode: 'corrupt_media',
        rejectReason: 'Could not read image dimensions. The file may be corrupted.',
        size,
        warnings,
      };
    }

    if (dims.width > MAX_IMAGE_DIM || dims.height > MAX_IMAGE_DIM) {
      return {
        ok: false,
        rejectCode: 'image_dimensions',
        rejectReason: `Image dimensions (${dims.width}x${dims.height}) exceed the 4096 px maximum.`,
        size,
        width: dims.width,
        height: dims.height,
        warnings,
      };
    }

    if (dims.width > WARN_IMAGE_DIM || dims.height > WARN_IMAGE_DIM) {
      warnings.push(
        `Image is ${dims.width}x${dims.height} px (above 1920 px). Samsung TVs display at 1920x1080.`
      );
    }

    return {
      ok: true,
      kind: 'image',
      mime,
      size,
      width: dims.width,
      height: dims.height,
      warnings,
    };
  }

  // Video (MP4)
  if (size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      rejectCode: 'video_size',
      rejectReason: 'Videos must be 95 MB or smaller.',
      size,
      warnings,
    };
  }

  // Walk top-level MP4 boxes via 16-byte range reads to find moov and check +faststart
  let pos = 0;
  let moovOffset = -1;
  let moovSize = 0;
  let mdatSeenBeforeMoov = false;
  let safetySteps = 0;

  while (pos + 8 <= size && safetySteps++ < 128) {
    let hdrBytes: Uint8Array;
    if (pos + 16 <= initialBytes.length) {
      hdrBytes = initialBytes.slice(pos, pos + 16);
    } else {
      const sliceLen = Math.min(16, size - pos);
      const hdrObj = await bucket.get(key, { range: { offset: pos, length: sliceLen } });
      if (!hdrObj) break;
      hdrBytes = new Uint8Array(await hdrObj.arrayBuffer());
    }
    if (hdrBytes.length < 8) break;
    let boxSize = readU32BE(hdrBytes, 0);
    const boxType = ascii(hdrBytes, 4, 8);
    if (boxSize === 1) {
      if (hdrBytes.length < 16) break;
      boxSize = readU64BE(hdrBytes, 8);
    } else if (boxSize === 0) {
      boxSize = size - pos;
    }
    if (boxSize < 8 || pos + boxSize > size) break;

    if (boxType === 'mdat' && moovOffset < 0) {
      mdatSeenBeforeMoov = true;
    }
    if (boxType === 'moov') {
      moovOffset = pos;
      moovSize = boxSize;
      break;
    }
    pos += boxSize;
  }

  if (moovOffset < 0 || moovSize <= 0 || moovSize > 20 * 1024 * 1024) {
    return {
      ok: false,
      rejectCode: 'corrupt_media',
      rejectReason: 'Invalid MP4 container (missing or oversized moov metadata atom).',
      size,
      warnings,
    };
  }

  if (mdatSeenBeforeMoov) {
    warnings.push('MP4 index is at the end of the file. Re-exporting with -movflags +faststart starts playback faster on TVs.');
  }

  let moovBytes: Uint8Array;
  if (moovOffset + moovSize <= initialBytes.length) {
    moovBytes = initialBytes.slice(moovOffset, moovOffset + moovSize);
  } else {
    const moovObj = await bucket.get(key, { range: { offset: moovOffset, length: moovSize } });
    if (!moovObj) {
      return { ok: false, rejectCode: 'corrupt_media', rejectReason: 'Unable to read MP4 metadata.', size, warnings };
    }
    moovBytes = new Uint8Array(await moovObj.arrayBuffer());
  }

  const meta = parseMp4Moov(moovBytes);
  if (!meta) {
    return {
      ok: false,
      rejectCode: 'corrupt_media',
      rejectReason: 'MP4 file does not contain a readable video track.',
      size,
      warnings,
    };
  }

  if (meta.codec !== 'avc1' && meta.codec !== 'avc3') {
    return {
      ok: false,
      rejectCode: 'video_codec',
      rejectReason: `Unsupported video codec "${meta.codec}". Videos must use H.264 (avc1) inside MP4.`,
      size,
      width: meta.width,
      height: meta.height,
      fps: meta.fps,
      codec: meta.codec,
      warnings,
    };
  }

  const fitsLandscape = meta.width <= 1920 && meta.height <= 1080;
  const fitsPortrait = meta.width <= 1080 && meta.height <= 1920;
  if (meta.width <= 0 || meta.height <= 0 || (!fitsLandscape && !fitsPortrait)) {
    return {
      ok: false,
      rejectCode: 'video_resolution',
      rejectReason: `Video resolution (${meta.width}x${meta.height}) exceeds 1920x1080 (or portrait 1080x1920).`,
      size,
      width: meta.width,
      height: meta.height,
      fps: meta.fps,
      codec: meta.codec,
      warnings,
    };
  }

  if (meta.fps > MAX_VIDEO_FPS) {
    return {
      ok: false,
      rejectCode: 'video_fps',
      rejectReason: `Video frame rate (${meta.fps} fps) exceeds the 30 fps maximum.`,
      size,
      width: meta.width,
      height: meta.height,
      fps: meta.fps,
      codec: meta.codec,
      warnings,
    };
  }

  return {
    ok: true,
    kind: 'video',
    mime: 'video/mp4',
    size,
    width: meta.width,
    height: meta.height,
    duration: meta.duration,
    fps: meta.fps,
    codec: meta.codec,
    warnings,
  };
}
