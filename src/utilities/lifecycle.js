/**
 * Lifecycle Utility
 *
 * Provides a minimal, DOM-agnostic cleanup registry to manage activity lifecycles safely.
 * Prevents timer leaks, animation frame leaks, and duplicate event listeners.
 */

export function createCleanupRegistry() {
  let cleanups = [];
  let isCleanedUp = false;

  const registry = {
    registerCleanup: (callback) => {
      if (typeof callback !== 'function') return null;
      if (isCleanedUp) {
        // Registration after cleanup: handle deterministically by executing immediately or ignoring.
        // For safety in teardown boundaries, we invoke immediately to prevent leaks.
        try {
          callback();
        } catch (e) {
          console.warn('Lifecycle: Error in late cleanup callback', e);
        }
        return () => {};
      }

      let executed = false;
      const wrapped = () => {
        if (executed) return;
        executed = true;
        try {
          callback();
        } catch (e) {
          console.warn('Lifecycle: Error in cleanup callback', e);
        }
      };

      cleanups.push(wrapped);

      // Return a disposer
      return () => {
        wrapped();
        cleanups = cleanups.filter((c) => c !== wrapped);
      };
    },

    registerTimeout: (callback, delay) => {
      if (isCleanedUp) return null;
      const handle = globalThis.setTimeout(callback, delay);
      const disposer = registry.registerCleanup(() => globalThis.clearTimeout(handle));
      return { handle, dispose: disposer };
    },

    registerInterval: (callback, delay) => {
      if (isCleanedUp) return null;
      const handle = globalThis.setInterval(callback, delay);
      const disposer = registry.registerCleanup(() => globalThis.clearInterval(handle));
      return { handle, dispose: disposer };
    },

    registerAnimationFrame: (callback) => {
      if (isCleanedUp) return null;
      const handle = globalThis.requestAnimationFrame(callback);
      const disposer = registry.registerCleanup(() => globalThis.cancelAnimationFrame(handle));
      return { handle, dispose: disposer };
    },

    registerEventListener: (target, type, listener, options) => {
      if (isCleanedUp) return null;
      if (!target || typeof target.addEventListener !== 'function') return null;

      target.addEventListener(type, listener, options);

      const disposer = registry.registerCleanup(() => {
        target.removeEventListener(type, listener, options);
      });
      return { dispose: disposer };
    },

    clearAll: () => {
      const currentCleanups = [...cleanups];
      cleanups = [];
      // Execute all cleanups, catching errors so one doesn't prevent others
      for (const cb of currentCleanups) {
        cb();
      }
    },

    cleanup: () => {
      isCleanedUp = true;
      registry.clearAll();
    },
  };

  return registry;
}
