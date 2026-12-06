import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure-Node Samsung Seller Office PNG generator + .wgt ZIP packager
// Generates compliant 512x423 24-bit RGB icon.png (<300 KB), 1920x1080 32-bit RGBA logo,
// 1920x1080 24-bit RGB icon-bg (<300 KB), and packages samsung-tizen/dist/TIEZMenu-unsigned.wgt

const ROOT = process.cwd();
const TIZEN_DIR = path.join(ROOT, 'samsung-tizen');
const SELLER_DIR = path.join(TIZEN_DIR, 'seller-assets');
const DIST_DIR = path.join(TIZEN_DIR, 'dist');

fs.mkdirSync(SELLER_DIR, { recursive: true });
fs.mkdirSync(DIST_DIR, { recursive: true });

// CRC32 table for PNG chunks & ZIP archive entries
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgbaOrRgbBuffer, hasAlpha) {
  const channels = hasAlpha ? 4 : 3;
  const rowStride = width * channels;
  const raw = Buffer.alloc((rowStride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (rowStride + 1)] = 0; // filter type 0 (None)
    rgbaOrRgbBuffer.copy(raw, y * (rowStride + 1) + 1, y * rowStride, (y + 1) * rowStride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = hasAlpha ? 6 : 2; // 6 = 32-bit RGBA, 2 = 24-bit RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderBrandedRgb(width, height) {
  // Brand colors: Rich Black (#120E0B), Wood Brown (#2C1F17), Gold (#C89B3C), Ivory (#FAF7F2)
  const buf = Buffer.alloc(width * height * 3);
  const padX = Math.round(width * 0.14);
  const padY = Math.round(height * 0.16);
  const border = Math.max(4, Math.round(width * 0.015));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      let r = 18, g = 14, b = 11; // #120E0B background

      const inFrame = x >= padX && x < width - padX && y >= padY && y < height - padY;
      if (inFrame) {
        const onGoldBorder =
          x < padX + border ||
          x >= width - padX - border ||
          y < padY + border ||
          y >= height - padY - border;
        if (onGoldBorder) {
          r = 200; g = 155; b = 60; // #C89B3C gold bezel
        } else {
          r = 44; g = 31; b = 23; // #2C1F17 walnut interior
          // Stylized menu bars in ivory & gold
          const relX = (x - padX) / (width - 2 * padX);
          const relY = (y - padY) / (height - 2 * padY);
          if (relX > 0.15 && relX < 0.62 && ((relY > 0.25 && relY < 0.33) || (relY > 0.45 && relY < 0.53) || (relY > 0.65 && relY < 0.73))) {
            r = 250; g = 247; b = 242; // ivory menu lines
          } else if (relX > 0.70 && relX < 0.85 && relY > 0.25 && relY < 0.73) {
            r = 229; g = 190; b = 103; // gold price column accent
          }
        }
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
    }
  }
  return encodePng(width, height, buf, false);
}

function renderTransparentLogoRgba(width, height) {
  const buf = Buffer.alloc(width * height * 4, 0); // transparent background
  const boxW = 680;
  const boxH = 380;
  const x0 = Math.floor((width - boxW) / 2);
  const y0 = Math.floor((height - boxH) / 2);

  for (let y = y0; y < y0 + boxH; y++) {
    for (let x = x0; x < x0 + boxW; x++) {
      const idx = (y * width + x) * 4;
      const onBorder = x < x0 + 10 || x >= x0 + boxW - 10 || y < y0 + 10 || y >= y0 + boxH - 10;
      if (onBorder) {
        buf[idx] = 200; buf[idx + 1] = 155; buf[idx + 2] = 60; buf[idx + 3] = 255;
      } else {
        buf[idx] = 26; buf[idx + 1] = 19; buf[idx + 2] = 15; buf[idx + 3] = 255;
      }
    }
  }
  return encodePng(width, height, buf, true);
}

// 1. Seller Office images. Real brand artwork lives in samsung-tizen/icon.png and samsung-tizen/seller-assets/
//    (rendered from the TI EZMenu mark; see tiezmenu-plan/submission). Placeholders are generated ONLY when a
//    file is missing, so a build never overwrites the brand icons.
function writeIfMissing(file, makeBuffer) {
  if (fs.existsSync(file)) return false;
  fs.writeFileSync(file, makeBuffer());
  return true;
}
function assertUnder300k(file) {
  const size = fs.statSync(file).size;
  if (size >= 300 * 1024) throw new Error(`${path.relative(ROOT, file)} exceeds the 300 KB Seller Office limit`);
}
const placeholders = [];
if (writeIfMissing(path.join(TIZEN_DIR, 'icon.png'), () => renderBrandedRgb(512, 423))) placeholders.push('icon.png');
if (writeIfMissing(path.join(SELLER_DIR, 'icon-512x423.png'), () => renderBrandedRgb(512, 423))) placeholders.push('icon-512x423.png');
if (writeIfMissing(path.join(SELLER_DIR, 'logo-1920x1080.png'), () => renderTransparentLogoRgba(1920, 1080))) placeholders.push('logo-1920x1080.png');
if (!fs.existsSync(path.join(SELLER_DIR, 'icon-bg-1920x1080.jpg')) &&
    writeIfMissing(path.join(SELLER_DIR, 'icon-bg-1920x1080.png'), () => renderBrandedRgb(1920, 1080))) placeholders.push('icon-bg-1920x1080.png');
for (const f of ['icon.png', 'seller-assets/icon-512x423.png', 'seller-assets/logo-1920x1080.png']) {
  assertUnder300k(path.join(TIZEN_DIR, f));
}
if (placeholders.length) console.warn(`WARNING: generated placeholder artwork for: ${placeholders.join(', ')}`);

// 2. Build ZIP archive (.wgt is a standard ZIP archive containing config.xml, icon.png, and app/*)
function createZipArchive(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.relPath.replace(/\\/g, '/'), 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 9 });
    const crc = crc32(uncompressed);

    const localHdr = Buffer.alloc(30 + nameBuf.length);
    localHdr.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHdr.writeUInt16LE(20, 4); // Version needed (2.0)
    localHdr.writeUInt16LE(0, 6); // Flags
    localHdr.writeUInt16LE(8, 8); // Compression = deflate (8)
    localHdr.writeUInt16LE(0, 10); // Mod time
    localHdr.writeUInt16LE(0x5986, 12); // Mod date
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(uncompressed.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);
    nameBuf.copy(localHdr, 30);

    const centralHdr = Buffer.alloc(46 + nameBuf.length);
    centralHdr.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(0, 12);
    centralHdr.writeUInt16LE(0x5986, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(uncompressed.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHdr, 46);

    localParts.push(localHdr, compressed);
    centralParts.push(centralHdr);
    offset += localHdr.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

// Package config.xml, icon.png and everything under app/ (no dotfiles)
function listFiles(dirRel) {
  const out = [];
  for (const ent of fs.readdirSync(path.join(TIZEN_DIR, dirRel), { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const rel = dirRel + '/' + ent.name;
    if (ent.isDirectory()) out.push(...listFiles(rel));
    else out.push(rel);
  }
  return out.sort();
}
const wgtFiles = ['config.xml', 'icon.png', ...listFiles('app')];

const entries = wgtFiles.map((relPath) => ({
  relPath,
  data: fs.readFileSync(path.join(TIZEN_DIR, relPath)),
}));

const wgtBuffer = createZipArchive(entries);
const wgtOutPath = path.join(DIST_DIR, 'TIEZMenu-unsigned.wgt');
fs.writeFileSync(wgtOutPath, wgtBuffer);

console.log(
  `Samsung Tizen package built: ${path.relative(ROOT, wgtOutPath)} (${(wgtBuffer.length / 1024).toFixed(1)} KB) + Seller Office icons verified.`
);
