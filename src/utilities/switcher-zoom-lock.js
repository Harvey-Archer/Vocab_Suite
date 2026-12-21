/**
 * Keeps the top #appSwitcher bar at a constant visual size even when the
 * browser page is zoomed in or out (Ctrl+/Ctrl- or pinch-zoom).
 */

export function computeInverseZoomScale({
  currentDpr = 1,
  initialDpr = 1,
  viewportScale = 1,
  minZoom = 0.25,
  maxZoom = 4,
} = {}) {
  const safeInitial = Number.isFinite(initialDpr) && initialDpr > 0 ? initialDpr : 1;
  const safeCurrent = Number.isFinite(currentDpr) && currentDpr > 0 ? currentDpr : safeInitial;
  const safeVpScale = Number.isFinite(viewportScale) && viewportScale > 0 ? viewportScale : 1;

  const rawZoom = (safeCurrent / safeInitial) * safeVpScale;
  const clampedZoom = Math.min(maxZoom, Math.max(minZoom, rawZoom));
  const invScale = 1 / clampedZoom;
  return Math.abs(invScale - 1) < 0.001 ? 1 : Number(invScale.toFixed(6));
}

export function initSwitcherZoomLock(switcherEl, win = globalThis.window) {
  if (!switcherEl || !win) {
    return { update: () => 1, destroy: () => {} };
  }

  const initialDpr =
    typeof win.devicePixelRatio === 'number' && win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
  let rafId = null;

  const applyScale = () => {
    rafId = null;
    const invScale = computeInverseZoomScale({
      currentDpr: win.devicePixelRatio || initialDpr,
      initialDpr,
      viewportScale: win.visualViewport?.scale || 1,
    });
    switcherEl.style.setProperty('--switcher-inv-scale', String(invScale));
    return invScale;
  };

  const scheduleUpdate = () => {
    if (rafId !== null) return;
    if (typeof win.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(applyScale);
    } else {
      applyScale();
    }
  };

  applyScale();

  win.addEventListener('resize', scheduleUpdate);
  if (win.visualViewport && typeof win.visualViewport.addEventListener === 'function') {
    win.visualViewport.addEventListener('resize', scheduleUpdate);
  }

  return {
    update: applyScale,
    destroy() {
      if (rafId !== null && typeof win.cancelAnimationFrame === 'function') {
        win.cancelAnimationFrame(rafId);
        rafId = null;
      }
      win.removeEventListener('resize', scheduleUpdate);
      if (win.visualViewport && typeof win.visualViewport.removeEventListener === 'function') {
        win.visualViewport.removeEventListener('resize', scheduleUpdate);
      }
    },
  };
}
