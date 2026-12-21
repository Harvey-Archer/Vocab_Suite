/* global TextEncoder, Buffer, Image, document */
/**
 * Image Ingest & Capacity Service
 * Enforces pair limits and downscales/compresses oversized images while
 * passing normal images (<= MAX_IMAGE_DIMENSION and <= MAX_ENCODED_IMAGE_BYTES)
 * through verbatim.
 */
import { LIMITS } from '../config/limits.js';
import { LessonFileService } from './lesson-file.js';

const COMPRESSION_ATTEMPTS = [
  ['image/webp', 0.85],
  ['image/webp', 0.7],
  ['image/jpeg', 0.8],
  ['image/jpeg', 0.6],
  ['image/jpeg', 0.45],
];

const DIMENSION_STEP_FACTORS = [0.75, 0.5];

export function getEncodedByteLength(dataUrl) {
  if (typeof dataUrl !== 'string') return 0;
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(dataUrl).length;
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.byteLength(dataUrl, 'utf8');
  }
  return dataUrl.length;
}

export function computeScaledDimensions(width, height, maxDimension = LIMITS.MAX_IMAGE_DIMENSION) {
  const safeW = Number(width) || 0;
  const safeH = Number(height) || 0;
  if (safeW <= maxDimension && safeH <= maxDimension) {
    return { width: safeW, height: safeH, resized: false };
  }
  const scale = Math.min(maxDimension / safeW, maxDimension / safeH);
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
    resized: true,
  };
}

export function canAddPairCount(currentCount, maxPairs = LIMITS.MAX_PAIRS) {
  return Math.max(0, maxPairs - (Number(currentCount) || 0));
}

function defaultLoadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        img,
        width: img.naturalWidth || img.width || 0,
        height: img.naturalHeight || img.height || 0,
      });
    };
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = dataUrl;
  });
}

function defaultCreateCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function tryCompressCanvas(source, width, height, createCanvas, maxBytes) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, width, height);

  for (const [mime, quality] of COMPRESSION_ATTEMPTS) {
    const candidate = canvas.toDataURL(mime, quality);
    const bytes = getEncodedByteLength(candidate);
    if (bytes <= maxBytes) {
      return { dataUrl: candidate, bytes, width, height };
    }
  }
  return null;
}

export async function normalizeDataUrl(rawDataUrl, options = {}) {
  const maxDimension = options.maxDimension || LIMITS.MAX_IMAGE_DIMENSION;
  const maxBytes = options.maxBytes || LIMITS.MAX_ENCODED_IMAGE_BYTES;
  const loadImage = options.loadImage || defaultLoadImage;
  const createCanvas = options.createCanvas || defaultCreateCanvas;

  if (typeof rawDataUrl !== 'string' || !rawDataUrl) {
    return { ok: false, reason: 'unreadable' };
  }

  let loaded;
  try {
    loaded = await loadImage(rawDataUrl);
  } catch {
    return { ok: false, reason: 'unreadable' };
  }

  const width = Number(loaded?.width ?? loaded?.img?.naturalWidth ?? loaded?.img?.width ?? 0);
  const height = Number(loaded?.height ?? loaded?.img?.naturalHeight ?? loaded?.img?.height ?? 0);
  if (width <= 0 || height <= 0) {
    return { ok: false, reason: 'unreadable' };
  }

  const rawBytes = getEncodedByteLength(rawDataUrl);

  // Critical invariant: images within both dimension and byte caps pass through verbatim
  if (width <= maxDimension && height <= maxDimension && rawBytes <= maxBytes) {
    return {
      ok: true,
      dataUrl: rawDataUrl,
      resized: false,
      bytes: rawBytes,
      width,
      height,
    };
  }

  const source = loaded.img || loaded;
  const target = computeScaledDimensions(width, height, maxDimension);

  const primary = tryCompressCanvas(source, target.width, target.height, createCanvas, maxBytes);
  if (primary) {
    return {
      ok: true,
      dataUrl: primary.dataUrl,
      resized: true,
      bytes: primary.bytes,
      width: primary.width,
      height: primary.height,
    };
  }

  for (const factor of DIMENSION_STEP_FACTORS) {
    const stepW = Math.max(1, Math.round(target.width * factor));
    const stepH = Math.max(1, Math.round(target.height * factor));
    const canvas = createCanvas(stepW, stepH);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(source, 0, 0, stepW, stepH);
    const candidate = canvas.toDataURL('image/jpeg', 0.6);
    const bytes = getEncodedByteLength(candidate);
    if (bytes <= maxBytes) {
      return {
        ok: true,
        dataUrl: candidate,
        resized: true,
        bytes,
        width: stepW,
        height: stepH,
      };
    }
  }

  return { ok: false, reason: 'exceeds-max-bytes' };
}

export async function normalizeImageFile(file, options = {}) {
  const readAsDataURL = options.readAsDataURL || ((f) => LessonFileService.readAsDataUrl(f));
  let rawDataUrl;
  try {
    rawDataUrl = await readAsDataURL(file);
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
  return normalizeDataUrl(rawDataUrl, options);
}

export const ImageService = {
  getEncodedByteLength,
  computeScaledDimensions,
  canAddPairCount,
  normalizeDataUrl,
  normalizeImageFile,
};
