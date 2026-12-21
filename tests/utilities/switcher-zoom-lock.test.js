import { describe, it, expect, vi } from 'vitest';
import {
  computeInverseZoomScale,
  initSwitcherZoomLock,
} from '../../src/utilities/switcher-zoom-lock.js';

describe('switcher-zoom-lock', () => {
  it('returns 1 at 100% zoom regardless of HiDPI baseline', () => {
    expect(computeInverseZoomScale({ currentDpr: 1, initialDpr: 1 })).toBe(1);
    expect(computeInverseZoomScale({ currentDpr: 1.5, initialDpr: 1.5 })).toBe(1);
    expect(computeInverseZoomScale({ currentDpr: 2, initialDpr: 2 })).toBe(1);
  });

  it('computes exact inverse scale when zooming in or out', () => {
    expect(computeInverseZoomScale({ currentDpr: 2, initialDpr: 1 })).toBe(0.5);
    expect(computeInverseZoomScale({ currentDpr: 0.5, initialDpr: 1 })).toBe(2);
    expect(computeInverseZoomScale({ currentDpr: 3, initialDpr: 1.5 })).toBe(0.5);
    expect(computeInverseZoomScale({ currentDpr: 1, initialDpr: 1, viewportScale: 2 })).toBe(0.5);
  });

  it('clamps extreme zoom ratios safely', () => {
    expect(computeInverseZoomScale({ currentDpr: 10, initialDpr: 1 })).toBe(0.25);
    expect(computeInverseZoomScale({ currentDpr: 0.1, initialDpr: 1 })).toBe(4);
  });

  it('updates --switcher-inv-scale on resize and cleans up on destroy', () => {
    const props = new Map();
    const listeners = new Map();
    const fakeEl = {
      style: {
        setProperty: (k, v) => props.set(k, v),
      },
    };
    const fakeWin = {
      devicePixelRatio: 1,
      visualViewport: {
        scale: 1,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
      addEventListener: (evt, fn) => listeners.set(evt, fn),
      removeEventListener: (evt) => listeners.delete(evt),
    };

    const handle = initSwitcherZoomLock(fakeEl, fakeWin);
    expect(props.get('--switcher-inv-scale')).toBe('1');

    fakeWin.devicePixelRatio = 2;
    listeners.get('resize')();
    expect(props.get('--switcher-inv-scale')).toBe('0.5');

    fakeWin.devicePixelRatio = 0.5;
    listeners.get('resize')();
    expect(props.get('--switcher-inv-scale')).toBe('2');

    handle.destroy();
    expect(listeners.has('resize')).toBe(false);
    expect(fakeWin.visualViewport.removeEventListener).toHaveBeenCalledOnce();
  });
});
