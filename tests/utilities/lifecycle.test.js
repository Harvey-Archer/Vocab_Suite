import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createCleanupRegistry } from '../../src/utilities/lifecycle.js';

describe('createCleanupRegistry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('supports arbitrary cleanup callback', () => {
    const registry = createCleanupRegistry();
    const callback = vi.fn();
    registry.registerCleanup(callback);

    expect(callback).not.toHaveBeenCalled();
    registry.cleanup();
    expect(callback).toHaveBeenCalledOnce();
  });

  it('maintains registration order during cleanup', () => {
    const registry = createCleanupRegistry();
    const order = [];
    registry.registerCleanup(() => order.push(1));
    registry.registerCleanup(() => order.push(2));
    registry.registerCleanup(() => order.push(3));

    registry.cleanup();
    expect(order).toEqual([1, 2, 3]);
  });

  it('cleanup is idempotent', () => {
    const registry = createCleanupRegistry();
    const callback = vi.fn();
    registry.registerCleanup(callback);

    registry.cleanup();
    registry.cleanup();
    registry.cleanup();

    expect(callback).toHaveBeenCalledOnce();
  });

  it('cancels timeouts on cleanup', () => {
    const registry = createCleanupRegistry();
    const callback = vi.fn();
    registry.registerTimeout(callback, 100);

    registry.cleanup();
    vi.advanceTimersByTime(200);

    expect(callback).not.toHaveBeenCalled();
  });

  it('cancels intervals on cleanup', () => {
    const registry = createCleanupRegistry();
    const callback = vi.fn();
    registry.registerInterval(callback, 50);

    vi.advanceTimersByTime(110); // should fire twice
    expect(callback).toHaveBeenCalledTimes(2);

    registry.cleanup();
    vi.advanceTimersByTime(200); // should not fire again
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('cancels animation frames on cleanup', () => {
    const registry = createCleanupRegistry();
    const callback = vi.fn();

    // Mock requestAnimationFrame and cancelAnimationFrame
    let rafCallback = null;
    let rafHandle = null;
    vi.stubGlobal('requestAnimationFrame', (cb) => {
      rafCallback = cb;
      rafHandle = 123;
      return rafHandle;
    });
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((handle) => {
        if (handle === 123) rafCallback = null;
      }),
    );

    registry.registerAnimationFrame(callback);

    registry.cleanup();
    expect(globalThis.cancelAnimationFrame).toHaveBeenCalledWith(123);

    if (rafCallback) rafCallback();
    expect(callback).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it('removes event listeners on cleanup', () => {
    const registry = createCleanupRegistry();
    const listener = vi.fn();
    const target = {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    registry.registerEventListener(target, 'click', listener, { capture: true });

    expect(target.addEventListener).toHaveBeenCalledWith('click', listener, { capture: true });

    registry.cleanup();

    expect(target.removeEventListener).toHaveBeenCalledWith('click', listener, { capture: true });
  });

  it('allows partial-initialization cleanup via disposer', () => {
    const registry = createCleanupRegistry();
    const callback1 = vi.fn();
    const callback2 = vi.fn();

    const disposer = registry.registerCleanup(callback1);
    registry.registerCleanup(callback2);

    disposer(); // Manual early disposal
    expect(callback1).toHaveBeenCalledOnce();

    registry.cleanup();
    // callback1 should not be called again
    expect(callback1).toHaveBeenCalledOnce();
    expect(callback2).toHaveBeenCalledOnce();
  });

  it('one failing cleanup callback does not prevent remaining cleanup', () => {
    const registry = createCleanupRegistry();
    const callback1 = vi.fn(() => {
      throw new Error('Fail');
    });
    const callback2 = vi.fn();

    // Silence console.warn for this test
    const warnMock = vi.spyOn(console, 'warn').mockImplementation(() => {});

    registry.registerCleanup(callback1);
    registry.registerCleanup(callback2);

    registry.cleanup();

    expect(callback1).toHaveBeenCalledOnce();
    expect(callback2).toHaveBeenCalledOnce();

    warnMock.mockRestore();
  });

  it('registration after cleanup is handled deterministically (executes immediately)', () => {
    const registry = createCleanupRegistry();
    registry.cleanup();

    const callback = vi.fn();
    registry.registerCleanup(callback);

    expect(callback).toHaveBeenCalledOnce();
  });

  it('ensures zero duplicate cleanup execution', () => {
    const registry = createCleanupRegistry();
    const callback = vi.fn();

    const disposer = registry.registerCleanup(callback);

    disposer();
    disposer();
    registry.cleanup();

    expect(callback).toHaveBeenCalledOnce();
  });
});
