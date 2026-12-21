/* global global */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { activateFocusTrap } from '../../src/utilities/focus-management.js';

let activeElementMock = null;

// Minimal DOM mock
class MockElement {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.attributes = {};
    this.children = [];
    this.parentNode = null;
    this.style = { display: '', visibility: '' };
    this.id = '';
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
  }
  getAttribute(name) {
    return this.attributes[name] || null;
  }
  hasAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name);
  }
  getAttributeNames() {
    return Object.keys(this.attributes);
  }

  appendChild(child) {
    this.children.push(child);
    child.parentNode = this;
  }

  removeChild(child) {
    this.children = this.children.filter((c) => c !== child);
    child.parentNode = null;
  }

  contains(node) {
    if (this === node) return true;
    for (const child of this.children) {
      if (child.contains(node)) return true;
    }
    return false;
  }

  querySelectorAll(selector) {
    // simplified selector match for test
    const matches = [];
    const walk = (node) => {
      let isMatch = false;
      if (selector.includes('button') && node.tagName === 'BUTTON') isMatch = true;
      if (selector === '#btn3' && node.id === 'btn3') isMatch = true;

      // if it matched the big focusable selector, we pretend it matches if it's a button
      if (isMatch) matches.push(node);
      for (const child of node.children) walk(child);
    };
    for (const child of this.children) walk(child);
    return matches;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  focus() {
    activeElementMock = this;
  }

  remove() {
    if (this.parentNode) {
      this.parentNode.removeChild(this);
    }
  }
}

global.window = {
  getComputedStyle: (node) => node.style,
};

global.HTMLElement = MockElement;

global.document = {
  body: new MockElement('body'),
  createElement: (tag) => new MockElement(tag),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: (event) => {
    // Simulate event bubbling to document
    const call = global.document.addEventListener.mock.calls.find((c) => c[0] === event.type);
    if (call) call[1](event);
  },
  get activeElement() {
    return activeElementMock;
  },
};

describe('Focus Management Utility', () => {
  let container;
  let btn1, btn2, btn3, hiddenBtn, disabledBtn;
  let triggerBtn;

  beforeEach(() => {
    activeElementMock = global.document.body;
    global.document.body.children = [];
    global.document.addEventListener.mockClear();
    global.document.removeEventListener.mockClear();

    // Setup trigger
    triggerBtn = global.document.createElement('button');
    triggerBtn.id = 'trigger';
    global.document.body.appendChild(triggerBtn);

    // Setup container
    container = global.document.createElement('div');
    container.id = 'dialog';

    btn1 = global.document.createElement('button');
    btn1.id = 'btn1';

    btn2 = global.document.createElement('button');
    btn2.id = 'btn2';

    btn3 = global.document.createElement('button');
    btn3.id = 'btn3';

    hiddenBtn = global.document.createElement('button');
    hiddenBtn.id = 'hiddenBtn';
    hiddenBtn.style.display = 'none';

    disabledBtn = global.document.createElement('button');
    disabledBtn.id = 'disabledBtn';
    disabledBtn.setAttribute('disabled', 'true');

    container.appendChild(btn1);
    container.appendChild(btn2);
    container.appendChild(hiddenBtn);
    container.appendChild(disabledBtn);
    container.appendChild(btn3);

    global.document.body.appendChild(container);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('1. Deterministic initial focus (first focusable element)', () => {
    triggerBtn.focus();
    activateFocusTrap(container);
    expect(document.activeElement).toBe(btn1);
  });

  it('2. Explicit initial-focus element', () => {
    triggerBtn.focus();
    activateFocusTrap(container, { initialFocus: btn2 });
    expect(document.activeElement).toBe(btn2);
  });

  it('3. Selector-based initial focus', () => {
    triggerBtn.focus();
    activateFocusTrap(container, { initialFocus: '#btn3' });
    expect(document.activeElement).toBe(btn3);
  });

  it('4. Forward Tab wrap', () => {
    activateFocusTrap(container);
    btn3.focus();

    const tabEvent = { type: 'keydown', key: 'Tab', preventDefault: vi.fn(), shiftKey: false };
    global.document.dispatchEvent(tabEvent);

    expect(tabEvent.preventDefault).toHaveBeenCalled();
    expect(global.document.activeElement).toBe(btn1);
  });

  it('5. Reverse Shift+Tab wrap', () => {
    activateFocusTrap(container);
    btn1.focus();

    const tabEvent = { type: 'keydown', key: 'Tab', preventDefault: vi.fn(), shiftKey: true };
    global.document.dispatchEvent(tabEvent);

    expect(tabEvent.preventDefault).toHaveBeenCalled();
    expect(global.document.activeElement).toBe(btn3);
  });

  it('6. One focusable descendant', () => {
    const singleContainer = global.document.createElement('div');
    const singleBtn = global.document.createElement('button');
    singleContainer.appendChild(singleBtn);
    global.document.body.appendChild(singleContainer);

    activateFocusTrap(singleContainer);

    const tabEvent = { type: 'keydown', key: 'Tab', preventDefault: vi.fn(), shiftKey: false };
    global.document.dispatchEvent(tabEvent);

    expect(tabEvent.preventDefault).toHaveBeenCalled();
    expect(global.document.activeElement).toBe(singleBtn);
  });

  it('7. No focusable descendants', () => {
    const emptyContainer = global.document.createElement('div');
    global.document.body.appendChild(emptyContainer);

    activateFocusTrap(emptyContainer);
    expect(global.document.activeElement).toBe(emptyContainer);

    const tabEvent = { type: 'keydown', key: 'Tab', preventDefault: vi.fn(), shiftKey: false };
    global.document.dispatchEvent(tabEvent);

    expect(tabEvent.preventDefault).toHaveBeenCalled();
  });

  it('8. Escape callback', () => {
    const onEscape = vi.fn();
    activateFocusTrap(container, { onEscape });

    const escapeEvent = { type: 'keydown', key: 'Escape', preventDefault: vi.fn() };
    global.document.dispatchEvent(escapeEvent);

    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(escapeEvent.preventDefault).toHaveBeenCalled();
  });

  it('9. Escape disabled', () => {
    const onEscape = undefined;
    activateFocusTrap(container, { onEscape });

    const escapeEvent = { type: 'keydown', key: 'Escape', preventDefault: vi.fn() };
    global.document.dispatchEvent(escapeEvent);

    expect(escapeEvent.preventDefault).not.toHaveBeenCalled();
  });

  it('10 & 12. Capture of previously focused element and Focus restoration', () => {
    triggerBtn.focus();
    const trap = activateFocusTrap(container);
    expect(document.activeElement).toBe(btn1);

    trap.deactivate();
    expect(document.activeElement).toBe(triggerBtn);
  });

  it('11. Explicit return-focus target', () => {
    triggerBtn.focus();
    const trap = activateFocusTrap(container, { returnFocus: btn2 });
    trap.deactivate();
    expect(document.activeElement).toBe(btn2);
  });

  it('13. Removed return-focus target safely falls back', () => {
    triggerBtn.focus();
    const trap = activateFocusTrap(container);
    triggerBtn.remove();

    expect(() => trap.deactivate()).not.toThrow();
  });

  it('14. Disabled return-focus target safely falls back', () => {
    triggerBtn.focus();
    const trap = activateFocusTrap(container);
    triggerBtn.setAttribute('disabled', 'true');

    trap.deactivate();
    expect(document.activeElement).not.toBe(triggerBtn);
  });

  it('15. Removed dialog safely deactivates', () => {
    triggerBtn.focus();
    const trap = activateFocusTrap(container);
    container.remove();

    expect(() => trap.deactivate()).not.toThrow();
    expect(document.activeElement).toBe(triggerBtn);
  });

  it('16. Removed focused child safely handles Tab wrap', () => {
    activateFocusTrap(container);
    btn3.focus();
    btn3.remove();

    const tabEvent = { type: 'keydown', key: 'Tab', preventDefault: vi.fn(), shiftKey: false };
    global.document.dispatchEvent(tabEvent);

    expect(tabEvent.preventDefault).toHaveBeenCalled();
    expect(global.document.activeElement).toBe(btn1);
  });

  it('17. Idempotent deactivation', () => {
    triggerBtn.focus();
    const trap = activateFocusTrap(container);
    trap.deactivate();
    expect(document.activeElement).toBe(triggerBtn);

    // Deactivating again shouldn't crash or re-focus (although re-focusing same btn is harmless)
    btn1.focus();
    trap.deactivate();
    expect(document.activeElement).toBe(btn1); // Should not restore to triggerBtn again
  });

  it('18 & 20. Repeated activation and Activation of second trap', () => {
    triggerBtn.focus();
    activateFocusTrap(container);
    expect(global.document.activeElement).toBe(btn1);

    const container2 = global.document.createElement('div');
    const btn4 = global.document.createElement('button');
    container2.appendChild(btn4);
    global.document.body.appendChild(container2);

    const trap2 = activateFocusTrap(container2);
    expect(global.document.activeElement).toBe(btn4);

    trap2.deactivate();
    expect(global.document.activeElement).toBe(btn1);
  });

  it('21 & 22. Hidden and disabled descendant exclusion', () => {
    activateFocusTrap(container);
    // btn1 is the first focusable. Shift+Tab should wrap to btn3, skipping disabledBtn and hiddenBtn
    btn1.focus();

    const tabEvent = { type: 'keydown', key: 'Tab', preventDefault: vi.fn(), shiftKey: true };
    global.document.dispatchEvent(tabEvent);

    expect(global.document.activeElement).toBe(btn3);
  });

  it('23. tabindex="-1" exclusion', () => {
    const tabIdxBtn = global.document.createElement('button');
    tabIdxBtn.setAttribute('tabindex', '-1');
    container.appendChild(tabIdxBtn);

    activateFocusTrap(container);
    // tabIdxBtn is technically at the end of the DOM, but should be excluded.
    // Therefore, btn3 is still the last focusable element.
    // Forward Tab from btn3 should wrap to btn1.
    btn3.focus();

    const tabEvent = { type: 'keydown', key: 'Tab', preventDefault: vi.fn(), shiftKey: false };
    global.document.dispatchEvent(tabEvent);

    expect(global.document.activeElement).toBe(btn1);
  });
});
