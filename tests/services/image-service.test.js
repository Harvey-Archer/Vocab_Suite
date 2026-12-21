import { describe, it, expect, vi } from 'vitest';
import { LIMITS } from '../../src/config/limits.js';
import {
  getEncodedByteLength,
  computeScaledDimensions,
  canAddPairCount,
  normalizeDataUrl,
  normalizeImageFile,
} from '../../src/services/image-service.js';

describe('ImageService & Capacity Limits (CP12C)', () => {
  it('computes exact UTF-8 byte length and remaining pair capacity', () => {
    expect(getEncodedByteLength('data:image/png;base64,AAAA')).toBe(26);
    expect(canAddPairCount(0)).toBe(50);
    expect(canAddPairCount(48)).toBe(2);
    expect(canAddPairCount(50)).toBe(0);
    expect(canAddPairCount(55)).toBe(0);
  });

  it('computeScaledDimensions leaves images <= 1600px unresized and preserves aspect ratio when oversized', () => {
    expect(computeScaledDimensions(800, 600)).toEqual({ width: 800, height: 600, resized: false });
    expect(computeScaledDimensions(1600, 1600)).toEqual({
      width: 1600,
      height: 1600,
      resized: false,
    });
    expect(computeScaledDimensions(3200, 1600)).toEqual({
      width: 1600,
      height: 800,
      resized: true,
    });
    expect(computeScaledDimensions(1200, 2400)).toEqual({
      width: 800,
      height: 1600,
      resized: true,
    });
  });

  it('passes through normal images (<= 1600px and <= 1MB) verbatim without invoking canvas', async () => {
    const rawDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const createCanvas = vi.fn();

    const result = await normalizeImageFile(
      { name: 'tiny.png', type: 'image/png' },
      {
        readAsDataURL: async () => rawDataUrl,
        loadImage: async () => ({ width: 800, height: 600 }),
        createCanvas,
      },
    );

    expect(result).toEqual({
      ok: true,
      dataUrl: rawDataUrl,
      resized: false,
      bytes: getEncodedByteLength(rawDataUrl),
      width: 800,
      height: 600,
    });
    expect(createCanvas).not.toHaveBeenCalled();
  });

  it('downscales oversized dimensions (> 1600px) preserving aspect ratio on offscreen canvas', async () => {
    const rawDataUrl = 'data:image/png;base64,' + 'A'.repeat(200);
    const canvasInstances = [];

    const result = await normalizeImageFile(
      { name: 'huge-photo.png', type: 'image/png' },
      {
        readAsDataURL: async () => rawDataUrl,
        loadImage: async () => ({ width: 3200, height: 1600 }),
        createCanvas: (w, h) => {
          const canvas = {
            width: w,
            height: h,
            getContext: () => ({ drawImage: vi.fn() }),
            toDataURL: (mime) => `data:${mime};base64,${'B'.repeat(120)}`,
          };
          canvasInstances.push(canvas);
          return canvas;
        },
      },
    );

    expect(result.ok).toBe(true);
    expect(result.resized).toBe(true);
    expect(result.width).toBe(1600);
    expect(result.height).toBe(800);
    expect(result.bytes).toBeLessThanOrEqual(LIMITS.MAX_ENCODED_IMAGE_BYTES);
    expect(canvasInstances[0].width).toBe(1600);
    expect(canvasInstances[0].height).toBe(800);
  });

  it('compresses images <= 1600px that exceed 1MB encoded payload via bounded attempts', async () => {
    const oversizedUrl =
      'data:image/png;base64,' + 'A'.repeat(LIMITS.MAX_ENCODED_IMAGE_BYTES + 5000);
    const attempts = [];

    const result = await normalizeDataUrl(oversizedUrl, {
      loadImage: async () => ({ width: 1200, height: 900 }),
      createCanvas: (w, h) => ({
        width: w,
        height: h,
        getContext: () => ({ drawImage: vi.fn() }),
        toDataURL: (mime, quality) => {
          attempts.push({ mime, quality, w, h });
          if (attempts.length < 3) {
            return 'data:image/png;base64,' + 'X'.repeat(LIMITS.MAX_ENCODED_IMAGE_BYTES + 100);
          }
          return 'data:image/jpeg;base64,' + 'C'.repeat(4000);
        },
      }),
    });

    expect(result.ok).toBe(true);
    expect(result.resized).toBe(true);
    expect(result.bytes).toBeLessThanOrEqual(LIMITS.MAX_ENCODED_IMAGE_BYTES);
    expect(attempts.length).toBeGreaterThanOrEqual(3);
  });

  it('returns { ok: false, reason: "exceeds-max-bytes" } cleanly when bounded compression still exceeds 1MB', async () => {
    const oversizedUrl =
      'data:image/png;base64,' + 'A'.repeat(LIMITS.MAX_ENCODED_IMAGE_BYTES + 5000);

    const result = await normalizeImageFile(
      { name: 'dense.png', type: 'image/png' },
      {
        readAsDataURL: async () => oversizedUrl,
        loadImage: async () => ({ width: 1600, height: 1600 }),
        createCanvas: (w, h) => ({
          width: w,
          height: h,
          getContext: () => ({ drawImage: vi.fn() }),
          toDataURL: () =>
            'data:image/jpeg;base64,' + 'Z'.repeat(LIMITS.MAX_ENCODED_IMAGE_BYTES + 200),
        }),
      },
    );

    expect(result).toEqual({
      ok: false,
      reason: 'exceeds-max-bytes',
    });
  });

  it('returns { ok: false, reason: "unreadable" } when image metadata fails to decode', async () => {
    const result = await normalizeImageFile(
      { name: 'corrupt.png', type: 'image/png' },
      {
        readAsDataURL: async () => 'data:image/png;base64,corrupt',
        loadImage: async () => {
          throw new Error('decode failed');
        },
      },
    );

    expect(result).toEqual({
      ok: false,
      reason: 'unreadable',
    });
  });
});
