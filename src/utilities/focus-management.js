/* global document, window, HTMLElement */
/**
 * Reusable, activity-independent focus-management utility.
 * Handles focus trapping, initial focus, Escape key handling, and focus restoration.
 */

let activeTrap = null;

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'a[href]',
  'area[href]',
  'summary',
  'audio[controls]',
  'video[controls]',
  '[contenteditable="true"]',
  '[tabindex]',
].join(', ');

function isFocusable(element) {
  if (element.hasAttribute('disabled')) return false;

  const tabindex = element.getAttribute('tabindex');
  if (tabindex === '-1') return false;

  // Check visibility (including ancestors)
  let current = element;
  while (current && current !== document.body) {
    if (current.nodeType === 1) {
      const style = window.getComputedStyle(current);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
      if (current.hasAttribute('inert') || current.getAttribute('aria-hidden') === 'true') {
        return false;
      }
    }
    current = current.parentNode;
  }
  return true;
}

export function activateFocusTrap(container, options = {}) {
  if (!container || !(container instanceof HTMLElement)) {
    throw new Error('Valid container required for focus trap.');
  }

  // Deactivate existing trap if there is one
  if (activeTrap) {
    activeTrap.deactivate({ restoreFocus: false });
  }

  const {
    initialFocus = null,
    returnFocus = null,
    onEscape = null,
    fallbackFocus = container,
  } = options;

  const capturedReturnFocus = returnFocus || document.activeElement;
  let isActive = true;

  function getFocusableDescendants() {
    const descendants = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
    return descendants.filter(isFocusable);
  }

  function handleKeyDown(event) {
    if (!isActive) return;

    if (event.key === 'Escape' && typeof onEscape === 'function') {
      event.preventDefault();
      onEscape(event);
      return;
    }

    if (event.key === 'Tab') {
      const focusable = getFocusableDescendants();

      if (focusable.length === 0) {
        event.preventDefault();
        return; // No focusable elements, prevent default tab behavior
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey) {
        // Reverse tab
        if (document.activeElement === first || !container.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else {
        // Forward tab
        if (document.activeElement === last || !container.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    }
  }

  // Add the event listener to the container (or document for capture)
  // We use document to capture Tab and Escape even if focus somehow escapes
  document.addEventListener('keydown', handleKeyDown, true);

  // Set initial focus
  const focusableDescendants = getFocusableDescendants();
  let targetToFocus = fallbackFocus;

  if (initialFocus && container.contains(initialFocus) && isFocusable(initialFocus)) {
    targetToFocus = initialFocus;
  } else if (initialFocus && container.querySelector(initialFocus)) {
    // initialFocus could be a selector
    const found = container.querySelector(initialFocus);
    if (isFocusable(found)) targetToFocus = found;
  } else if (focusableDescendants.length > 0) {
    targetToFocus = focusableDescendants[0];
  }

  if (targetToFocus) {
    targetToFocus.focus();
  }

  const trapController = {
    deactivate: (deactivateOptions = {}) => {
      if (!isActive) return;
      isActive = false;
      document.removeEventListener('keydown', handleKeyDown, true);

      if (activeTrap === trapController) {
        activeTrap = null;
      }

      const shouldRestore = deactivateOptions.restoreFocus !== false;
      if (shouldRestore && capturedReturnFocus && document.body.contains(capturedReturnFocus)) {
        if (!capturedReturnFocus.hasAttribute('disabled')) {
          capturedReturnFocus.focus({ preventScroll: true });
        }
      }
    },
  };

  activeTrap = trapController;
  return trapController;
}
