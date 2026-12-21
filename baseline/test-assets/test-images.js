/**
 * Deterministic Test Image Generator
 *
 * Generates small, visually distinct PNG data URLs for use in baseline tests.
 * Each image is a solid-color 20x20 PNG created via Canvas-free manual encoding.
 * These are used for visual gameplay tests where pairs need to be distinguishable.
 */

// Manually constructed minimal valid PNGs with distinct solid colors.
// These are 1x1 pixel PNGs - small but valid browser-readable images.

// Red pixel (RGB 255,0,0)
export const RED_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

// Blue pixel (RGB 0,0,255)
export const BLUE_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwI/lHq3XwAAAABJRU5ErkJggg==';

// Green pixel (RGB 0,255,0)
export const GREEN_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// Yellow pixel (RGB 255,255,0)
export const YELLOW_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

/**
 * All test images as an array for convenient iteration.
 * Each entry has a label and the corresponding data URL.
 */
export const TEST_IMAGES = [
  { label: 'Red', dataUrl: RED_IMAGE },
  { label: 'Blue', dataUrl: BLUE_IMAGE },
  { label: 'Green', dataUrl: GREEN_IMAGE },
  { label: 'Yellow', dataUrl: YELLOW_IMAGE },
];
