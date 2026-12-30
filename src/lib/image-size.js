// Reads the pixel size of an image in /public at build time, so <img> tags can
// carry width and height and the page does not jump while images load.
// Supports PNG, JPEG and SVG. Returns undefined for anything it cannot read.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** @typedef {{ width: number, height: number }} ImageSize */

/** @type {Map<string, ImageSize | undefined>} */
const cache = new Map();

/**
 * @param {string | undefined} publicPath Path as used in the content files, e.g. "/projects/cover.jpg"
 * @returns {ImageSize | undefined}
 */
export function getImageSize(publicPath) {
  if (!publicPath || !publicPath.startsWith('/')) return undefined;
  if (cache.has(publicPath)) return cache.get(publicPath);

  /** @type {ImageSize | undefined} */
  let size;
  try {
    const file = join(process.cwd(), 'public', decodeURI(publicPath));
    const data = readFileSync(file);
    size = readPng(data) ?? readJpeg(data) ?? readSvg(data);
  } catch {
    size = undefined;
  }
  cache.set(publicPath, size);
  return size;
}

function readPng(data) {
  const isPng = data.length > 24 && data[0] === 0x89 && data.toString('ascii', 1, 4) === 'PNG';
  if (!isPng) return undefined;
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

function readJpeg(data) {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return undefined;
  let offset = 2;
  while (offset + 9 < data.length) {
    if (data[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = data[offset + 1];
    // Start-of-frame markers hold the size; C4, C8 and CC are not frame headers.
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      return { height: data.readUInt16BE(offset + 5), width: data.readUInt16BE(offset + 7) };
    }
    // Markers without a length field
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    offset += 2 + data.readUInt16BE(offset + 2);
  }
  return undefined;
}

function readSvg(data) {
  const head = data.toString('utf8', 0, Math.min(data.length, 2048));
  if (!head.includes('<svg')) return undefined;
  const viewBox = head.match(
    /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/
  );
  if (viewBox) {
    return { width: Math.round(Number(viewBox[1])), height: Math.round(Number(viewBox[2])) };
  }
  const width = head.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/);
  const height = head.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/);
  if (width && height) {
    return { width: Math.round(Number(width[1])), height: Math.round(Number(height[1])) };
  }
  return undefined;
}
