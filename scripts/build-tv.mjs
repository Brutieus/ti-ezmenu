import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as esbuild from 'esbuild';
import * as acorn from 'acorn';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'tv-player');
const WEB_OUT_DIR = path.join(ROOT, 'dist', 'tv');
const TIZEN_OUT_DIR = path.join(ROOT, 'samsung-tizen', 'app');

fs.mkdirSync(WEB_OUT_DIR, { recursive: true });
fs.mkdirSync(TIZEN_OUT_DIR, { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(SRC_DIR, 'src', 'main.ts')],
  bundle: true,
  minify: true,
  target: ['es2015'],
  format: 'iife',
  write: false,
});

const jsCode = result.outputFiles[0].text;

// Strict Chromium M56 / 2018 Samsung Tizen 4.0 verification: parse with acorn at ecmaVersion 2015!
acorn.parse(jsCode, { ecmaVersion: 2015, sourceType: 'script' });

const gzippedBytes = zlib.gzipSync(Buffer.from(jsCode, 'utf8')).length;
const maxGzipBytes = 300 * 1024;
if (gzippedBytes > maxGzipBytes) {
  throw new Error(`TV player bundle gzipped size (${gzippedBytes} B) exceeds 300 KB limit.`);
}

// Legacy Samsung TV CSS fallbacks: clamp()/min()/max() need Chromium 79+, but 2018-2021 Samsung TVs
// run Chromium 56-76 and would drop those declarations entirely. Before each such declaration we insert
// a plain-px fallback computed for the fixed 1920x1080 TV stage. Newer engines still use the clamp() line.
const STAGE = { vw: 1920 / 100, vh: 1080 / 100, vmin: 1080 / 100, vmax: 1920 / 100 };

function lengthToPx(token) {
  const m = /^(-?\d*\.?\d+)(px|vw|vh|vmin|vmax)?$/.exec(token.trim());
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = m[2] || 'px';
  return unit === 'px' ? n : n * STAGE[unit];
}

function evalCssMathFn(name, argsStr) {
  const parts = argsStr.split(',').map((a) => lengthToPx(a));
  if (parts.some((v) => v === null)) return null;
  if (name === 'clamp') {
    if (parts.length !== 3) return null;
    return Math.max(parts[0], Math.min(parts[1], parts[2]));
  }
  return name === 'min' ? Math.min(...parts) : Math.max(...parts);
}

function addLegacyCssFallbacks(css) {
  let added = 0;
  const out = css.replace(/^(\s*)([a-z-]+)\s*:\s*([^;{}]*\b(?:clamp|min|max)\([^;{}]*);/gm, (whole, indent, prop, value) => {
    let ok = true;
    const fallback = value.replace(/\b(clamp|min|max)\(([^()]*)\)/g, (fnWhole, name, args) => {
      const px = evalCssMathFn(name, args);
      if (px === null) {
        ok = false;
        return fnWhole;
      }
      return `${Math.round(px * 10) / 10}px`;
    });
    if (!ok || /\b(clamp|min|max)\(/.test(fallback)) return whole;
    added++;
    return `${indent}${prop}: ${fallback};\n${whole}`;
  });
  return { css: out, added };
}

const rawCss = fs.readFileSync(path.join(SRC_DIR, 'player.css'), 'utf8');
const { css: cssCode, added: legacyFallbacks } = addLegacyCssFallbacks(rawCss);
const rawHtml = fs.readFileSync(path.join(SRC_DIR, 'index.html'), 'utf8');

// 1. Browser /tv output (same-origin API, explicit /tv/ asset paths so /tv and /tv/ both work, removes $WEBAPIS script tag)
const webHtml = rawHtml
  .replace(/<script[^>]*\$WEBAPIS[^>]*><\/script>\s*/g, '')
  .replace('./player.css', '/tv/player.css')
  .replace('./player.js', '/tv/player.js');
fs.writeFileSync(path.join(WEB_OUT_DIR, 'index.html'), webHtml);
fs.writeFileSync(path.join(WEB_OUT_DIR, 'player.css'), cssCode);
fs.writeFileSync(path.join(WEB_OUT_DIR, 'player.js'), jsCode);

// 2. Packaged Samsung Tizen .wgt app output (targets https://tiezmenu.com API & keeps $WEBAPIS)
const tizenOrigin = process.env.TIZEN_API_ORIGIN || 'https://tiezmenu.com';
const tizenHtml = rawHtml.replace('data-api-base=""', `data-api-base="${tizenOrigin}"`);
fs.writeFileSync(path.join(TIZEN_OUT_DIR, 'index.html'), tizenHtml);
fs.writeFileSync(path.join(TIZEN_OUT_DIR, 'player.css'), cssCode);
fs.writeFileSync(path.join(TIZEN_OUT_DIR, 'player.js'), jsCode);

console.log(
  `TV Player built & verified: ES2015 acorn check PASSED, ${(gzippedBytes / 1024).toFixed(1)} KB gzipped (< 300 KB), ${legacyFallbacks} legacy CSS fallbacks added.`
);
