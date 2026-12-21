/* global window, document, clearTimeout, requestAnimationFrame, cancelAnimationFrame */
import { createCleanupRegistry } from '../utilities/lifecycle.js';
import { escapeHtml } from '../utilities/escaping.js';
import { activateFocusTrap } from '../utilities/focus-management.js';

export function createCasinoActivity(options) {
  const { root, onExit, setActivityBarMode, celebrate } = options;
  const casinoRegistry = createCleanupRegistry();

  // DOM Elements
  const casinoBoard = root;
  const casinoReviewOverlay = root.querySelector('.casino-review-overlay');
  const casinoReviewTrack = root.querySelector('#casinoReviewTrack');
  const casinoReviewBelt = root.querySelector('#casinoReviewBelt');

  const autoWashBtn = document.getElementById('autoWash');
  const reviewCardsBtn = document.getElementById('reviewCards');
  const closeReviewCardsBtn = document.getElementById('closeReviewCards');

  let casinoMaxZ = 100;
  let draggedCard = null;
  let dragStartX = 0,
    dragStartY = 0;
  let cardInitLeft = 0,
    cardInitTop = 0;
  let dragHasMoved = false;
  let currentPairs = [];
  let casinoReviewTrap = null;
  let casinoReviewTimeout = null;
  let reviewReadinessHandler = null;
  let activeLayout = null;
  let resizeRafId = null;

  // Initialize review belt region semantics
  if (casinoReviewBelt) {
    casinoReviewBelt.setAttribute('role', 'region');
    casinoReviewBelt.setAttribute('tabindex', '0');
  }

  const cancelCasinoReviewReadiness = () => {
    if (casinoReviewTimeout !== null) {
      clearTimeout(casinoReviewTimeout);
      casinoReviewTimeout = null;
    }
    if (reviewReadinessHandler !== null && casinoReviewOverlay) {
      casinoReviewOverlay.removeEventListener('transitionend', reviewReadinessHandler);
      reviewReadinessHandler = null;
    }
  };

  function updateVocabulary(newPairs) {
    currentPairs = newPairs || [];
  }

  function updateCardAccessibleState(card, index, pair) {
    const state = card.dataset.state;
    const isFaceUp = state === 'initial' || state === 'revealed';
    const cardNum = index + 1;
    const front = card.querySelector('.c-front');
    const back = card.querySelector('.c-back');
    const img = front ? front.querySelector('img') : null;
    const vocab = (pair && pair.vocab) || '';
    const desc = (pair && pair.pictureDescription) || (vocab ? `Picture of ${vocab}` : '');

    if (isFaceUp) {
      card.setAttribute('aria-label', `Card ${cardNum}: ${vocab}`);
      card.setAttribute('aria-pressed', 'true');
      if (front) front.removeAttribute('aria-hidden');
      if (back) back.setAttribute('aria-hidden', 'true');
      if (img) {
        if (desc) {
          img.setAttribute('alt', desc);
          img.removeAttribute('aria-hidden');
        } else {
          img.setAttribute('alt', '');
          img.setAttribute('aria-hidden', 'true');
        }
      }
    } else {
      // Face-down state: 'flipped' or 'focused'
      card.setAttribute('aria-label', `Card ${cardNum}`);
      card.setAttribute('aria-pressed', 'false');
      if (front) front.setAttribute('aria-hidden', 'true');
      if (back) back.removeAttribute('aria-hidden');
      if (img) {
        img.setAttribute('alt', '');
        img.setAttribute('aria-hidden', 'true');
      }
    }
  }

  function activateCard(card) {
    const cardIndex = parseInt(card.dataset.cardIndex, 10);
    const pair = currentPairs[cardIndex] || {};
    const state = card.dataset.state;

    if (state === 'initial') {
      card.dataset.state = 'flipped';
    } else if (state === 'flipped') {
      casinoBoard.querySelectorAll('.c-card[data-state="focused"]').forEach((c) => {
        c.dataset.state = 'flipped';
        const cIdx = parseInt(c.dataset.cardIndex, 10);
        updateCardAccessibleState(c, cIdx, currentPairs[cIdx] || {});
      });
      card.dataset.state = 'focused';
      card.style.zIndex = ++casinoMaxZ;
    } else if (state === 'focused') {
      card.dataset.state = 'revealed';
      card.style.zIndex = ++casinoMaxZ;
      celebrate();
    } else if (state === 'revealed') {
      card.dataset.state = 'flipped';
    }

    updateCardAccessibleState(card, cardIndex, pair);
  }

  function handleBoardPointerDown(e) {
    const card = e.target.closest('.c-card');
    if (!card) return;
    if (e.button !== 0 && e.type.startsWith('mouse')) return; // Left click only

    draggedCard = card;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    cardInitLeft = parseFloat(card.style.left) || 0;
    cardInitTop = parseFloat(card.style.top) || 0;
    dragHasMoved = false;

    card.style.zIndex = ++casinoMaxZ;
    try {
      card.setPointerCapture(e.pointerId);
    } catch {
      // In case element is not connected or pointer capture fails
    }
  }

  function handleBoardPointerMove(e) {
    if (!draggedCard) return;

    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;

    if (!dragHasMoved && (Math.abs(dx) > 5 || Math.abs(dy) > 5)) {
      dragHasMoved = true;
      draggedCard.classList.add('dragging');
    }

    if (dragHasMoved) {
      let newX = cardInitLeft + dx;
      let newY = cardInitTop + dy;

      if (activeLayout && activeLayout.mode === 'fit-fallback') {
        const { minX, maxX, minY, maxY } = activeLayout.bounds;
        newX = Math.max(minX, Math.min(newX, maxX));
        newY = Math.max(minY, Math.min(newY, maxY));
        draggedCard.style.left = `${newX}px`;
        draggedCard.style.top = `${newY}px`;
        draggedCard.style.transform = 'none';
      } else {
        newX = Math.max(-100, Math.min(newX, window.innerWidth - 120));
        newY = Math.max(68, Math.min(newY, window.innerHeight - 200));
        draggedCard.style.left = `${newX}px`;
        draggedCard.style.top = `${newY}px`;

        const rot = Math.max(-25, Math.min(25, dx * 0.15));
        draggedCard.style.transform = `rotate(${rot}deg)`;
      }
    }
  }

  function handleBoardPointerUp(e) {
    if (!draggedCard) return;

    const card = draggedCard;
    if (dragHasMoved) {
      card.dataset.userDragged = 'true';
      card.classList.remove('dragging');
      if (typeof card.focus === 'function') {
        card.focus();
      }
    } else {
      activateCard(card);
      if (typeof card.focus === 'function') {
        card.focus();
      }
    }

    try {
      if (card.hasPointerCapture && card.hasPointerCapture(e.pointerId)) {
        card.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    draggedCard = null;
  }

  function handleBoardPointerCancel(e) {
    if (!draggedCard) return;
    draggedCard.classList.remove('dragging');
    try {
      if (draggedCard.hasPointerCapture && draggedCard.hasPointerCapture(e.pointerId)) {
        draggedCard.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    draggedCard = null;
  }

  function handleBoardKeyDown(e) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      const card = e.target.closest('.c-card');
      if (card && casinoBoard.contains(card)) {
        if (e.repeat) return;
        e.preventDefault();
        activateCard(card);
      }
    }
  }

  function clearBoardCardSizeVars() {
    casinoBoard.style.removeProperty('--casino-card-w');
    casinoBoard.style.removeProperty('--casino-card-h');
    casinoBoard.style.removeProperty('--casino-card-gap');
  }

  function applyBoardCardSizeVars(layout) {
    if (layout && layout.mode === 'fit-fallback') {
      casinoBoard.style.setProperty('--casino-card-w', `${layout.cardW}px`);
      casinoBoard.style.setProperty('--casino-card-h', `${layout.cardH}px`);
      casinoBoard.style.setProperty('--casino-card-gap', `${layout.gap}px`);
    } else {
      clearBoardCardSizeVars();
    }
  }

  function computeCasinoLayout(pairCount) {
    clearBoardCardSizeVars();
    const boardStyle = typeof window !== 'undefined' ? window.getComputedStyle(casinoBoard) : null;
    const baseCardW =
      (boardStyle && parseFloat(boardStyle.getPropertyValue('--casino-card-w'))) || 220;
    const baseCardH =
      (boardStyle && parseFloat(boardStyle.getPropertyValue('--casino-card-h'))) || 310;
    const baseGap =
      (boardStyle && parseFloat(boardStyle.getPropertyValue('--casino-card-gap'))) || 40;

    const boardW = casinoBoard.clientWidth || window.innerWidth;
    const boardH = casinoBoard.clientHeight || window.innerHeight;
    const controlsEl = casinoBoard.querySelector('.casino-controls');
    const boardRect =
      typeof casinoBoard.getBoundingClientRect === 'function'
        ? casinoBoard.getBoundingClientRect()
        : null;
    const ctrlRect =
      controlsEl && typeof controlsEl.getBoundingClientRect === 'function'
        ? controlsEl.getBoundingClientRect()
        : null;
    const controlsBottomRel =
      ctrlRect && ctrlRect.height > 0 && boardRect
        ? ctrlRect.bottom - (boardRect.top + (casinoBoard.clientTop || 0))
        : 68;

    const cols = Math.ceil(Math.sqrt(pairCount));
    const rows = Math.ceil(pairCount / cols);
    const startX = (window.innerWidth - (cols * baseCardW + (cols - 1) * baseGap)) / 2;
    const barH = 68;
    const usableH = window.innerHeight - barH;
    const startY = barH + (usableH - (rows * baseCardH + (rows - 1) * baseGap)) / 2;

    const legacyPositions = [];
    for (let i = 0; i < pairCount; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = startX + col * (baseCardW + baseGap);
      const y = startY + row * (baseCardH + baseGap);
      legacyPositions.push({
        x: Math.max(20, x),
        y: Math.max(88, y),
      });
    }

    const legacyFitsHoriz = legacyPositions.every(
      (pos) => pos.x >= 0 && pos.x + baseCardW <= boardW,
    );
    const legacyFitsControls = legacyPositions.every((pos) => pos.y >= controlsBottomRel + 8);
    const legacyFitsShortVp =
      rows <= 1 || boardH < 500
        ? legacyPositions.every((pos) => pos.y + baseCardH <= boardH - 8)
        : true;

    if (legacyFitsHoriz && legacyFitsControls && legacyFitsShortVp) {
      return {
        mode: 'legacy-fit',
        cardW: baseCardW,
        cardH: baseCardH,
        gap: baseGap,
        cols,
        rows,
        positions: legacyPositions,
        bounds: null,
      };
    }

    const insetX = 8;
    const insetBottom = 8;
    const topStart = Math.max(8, Math.ceil(controlsBottomRel + 8));
    const availW = Math.max(40, boardW - insetX * 2);
    const availH = Math.max(40, boardH - topStart - insetBottom);
    const gap =
      pairCount <= 1 ? 0 : Math.min(12, Math.max(6, Math.floor(Math.min(availW, availH) * 0.025)));

    let best = null;
    for (let c = 1; c <= pairCount; c++) {
      const r = Math.ceil(pairCount / c);
      const maxW = Math.floor((availW - (c - 1) * gap) / c);
      const maxH = Math.floor((availH - (r - 1) * gap) / r);
      if (maxW <= 20 || maxH <= 20) continue;

      let w = Math.min(baseCardW, maxW);
      let h = Math.min(baseCardH, maxH);
      const maxRatio = 1.65;
      if (w / h > maxRatio) w = Math.floor(h * maxRatio);
      if (h / w > maxRatio) h = Math.floor(w * maxRatio);

      const score = Math.min(w, h) * 1000 + w * h;
      if (!best || score > best.score) {
        best = { c, r, w, h, gap, score };
      }
    }

    if (!best) {
      best = {
        c: 1,
        r: pairCount,
        w: availW,
        h: Math.max(24, Math.floor(availH / pairCount)),
        gap: 4,
      };
    }

    const gridW = best.c * best.w + (best.c - 1) * best.gap;
    const gridH = best.r * best.h + (best.r - 1) * best.gap;
    const originX = insetX + Math.max(0, Math.floor((availW - gridW) / 2));
    const originY = topStart + Math.max(0, Math.floor((availH - gridH) / 2));

    const positions = [];
    for (let i = 0; i < pairCount; i++) {
      const row = Math.floor(i / best.c);
      const col = i % best.c;
      positions.push({
        x: originX + col * (best.w + best.gap),
        y: originY + row * (best.h + best.gap),
      });
    }

    const minX = insetX;
    const maxX = Math.max(insetX, boardW - insetX - best.w);
    const minY = topStart;
    const maxY = Math.max(topStart, boardH - insetBottom - best.h);

    return {
      mode: 'fit-fallback',
      cardW: best.w,
      cardH: best.h,
      gap: best.gap,
      cols: best.c,
      rows: best.r,
      positions,
      bounds: { minX, maxX, minY, maxY },
    };
  }

  function refitCardsOnResize() {
    if (casinoBoard.style.display !== 'block') return;
    const cards = Array.from(casinoBoard.querySelectorAll('.c-card'));
    if (cards.length === 0) return;

    const prevMode = activeLayout ? activeLayout.mode : null;
    const prevCols = activeLayout ? activeLayout.cols : null;
    const nextLayout = computeCasinoLayout(cards.length);
    applyBoardCardSizeVars(nextLayout);
    activeLayout = nextLayout;

    if (prevMode !== nextLayout.mode) {
      cards.forEach((card, i) => {
        const pos = nextLayout.positions[i];
        if (pos) {
          card.style.left = `${pos.x}px`;
          card.style.top = `${pos.y}px`;
        }
      });
      return;
    }

    if (nextLayout.mode === 'fit-fallback') {
      const { minX, maxX, minY, maxY } = nextLayout.bounds;
      cards.forEach((card, i) => {
        const curX = parseFloat(card.style.left) || 0;
        const curY = parseFloat(card.style.top) || 0;
        const isUncontained = curX < minX || curX > maxX || curY < minY || curY > maxY;
        if (card.dataset.userDragged === 'true') {
          if (isUncontained) {
            card.style.left = `${Math.max(minX, Math.min(curX, maxX))}px`;
            card.style.top = `${Math.max(minY, Math.min(curY, maxY))}px`;
          }
        } else if (prevCols !== nextLayout.cols || isUncontained) {
          const pos = nextLayout.positions[i];
          if (pos) {
            card.style.left = `${pos.x}px`;
            card.style.top = `${pos.y}px`;
          }
        }
      });
    } else {
      const boardW = casinoBoard.clientWidth || window.innerWidth;
      const maxX = Math.max(20, boardW - nextLayout.cardW);
      cards.forEach((card) => {
        const curX = parseFloat(card.style.left) || 0;
        if (curX < 0 || curX + nextLayout.cardW > boardW) {
          card.style.left = `${Math.max(20, Math.min(curX, maxX))}px`;
        }
      });
    }
  }

  function handleWindowResize() {
    if (resizeRafId !== null) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null;
      refitCardsOnResize();
    });
  }

  function setupBoardInteractions() {
    casinoRegistry.registerEventListener(casinoBoard, 'pointerdown', handleBoardPointerDown);
    casinoRegistry.registerEventListener(casinoBoard, 'pointermove', handleBoardPointerMove);
    casinoRegistry.registerEventListener(casinoBoard, 'pointerup', handleBoardPointerUp);
    casinoRegistry.registerEventListener(casinoBoard, 'pointercancel', handleBoardPointerCancel);
    casinoRegistry.registerEventListener(casinoBoard, 'keydown', handleBoardKeyDown);
    casinoRegistry.registerEventListener(window, 'resize', handleWindowResize);
    casinoRegistry.registerCleanup(() => {
      if (resizeRafId !== null) {
        cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
    });
  }

  function start() {
    if (currentPairs.length === 0) return;
    casinoRegistry.clearAll();
    closeCasinoReview();

    casinoBoard.style.display = 'block';
    setActivityBarMode(true);

    // Clear old cards, keep controls
    Array.from(casinoBoard.children).forEach((child) => {
      if (
        !child.classList.contains('casino-controls') &&
        !child.classList.contains('casino-review-overlay')
      ) {
        child.remove();
      }
    });

    const layout = computeCasinoLayout(currentPairs.length);
    activeLayout = layout;
    applyBoardCardSizeVars(layout);

    currentPairs.forEach((p, i) => {
      const pos = layout.positions[i];

      const card = document.createElement('div');
      card.className = 'c-card';
      card.dataset.state = 'initial'; // initial (face up)
      card.dataset.cardIndex = String(i);
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.style.left = `${pos.x}px`;
      card.style.top = `${pos.y}px`;
      card.style.zIndex = ++casinoMaxZ;

      const vocab = p.vocab || '';

      card.innerHTML = `
        <div class="c-card-inner">
          <div class="c-face c-front">
            <img src="${p.imgData}" draggable="false" />
            <div class="vocab">${escapeHtml(vocab)}</div>
          </div>
          <div class="c-face c-back"></div>
        </div>
      `;

      updateCardAccessibleState(card, i, p);

      // Entrance animation
      card.style.opacity = 0;
      card.style.transform = 'translateY(20px) scale(0.9)';
      casinoRegistry.registerTimeout(() => {
        card.style.transition = 'all 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)';
        card.style.opacity = 1;
        card.style.transform = 'none';
        // Remove transition after entrance to avoid drag lag
        casinoRegistry.registerTimeout(() => (card.style.transition = ''), 500);
      }, i * 60);

      casinoBoard.appendChild(card);
    });

    setupBoardInteractions();
  }

  function renderCasinoReviewBelt() {
    casinoReviewTrack.innerHTML = '';
    if (!currentPairs.length) {
      const empty = document.createElement('div');
      empty.className = 'casino-review-empty';
      empty.textContent = 'No review cards available.';
      casinoReviewTrack.appendChild(empty);
      if (casinoReviewBelt) {
        casinoReviewBelt.setAttribute('aria-label', 'Horizontal list of lesson flashcards (empty)');
      }
      return;
    }
    currentPairs.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'review-card';
      const vocab = p.vocab || '';
      const desc =
        p.pictureDescription || (vocab ? `Picture of ${vocab}` : `Review picture ${idx + 1}`);
      card.setAttribute('role', 'group');
      card.setAttribute('aria-label', `Review card ${idx + 1} of ${currentPairs.length}: ${vocab}`);
      card.innerHTML = `<img src="${p.imgData}" alt="${escapeHtml(desc)}" draggable="false"/><div class="review-vocab">${escapeHtml(vocab)}</div>`;
      casinoReviewTrack.appendChild(card);
    });
    if (casinoReviewBelt) {
      casinoReviewBelt.setAttribute(
        'aria-label',
        `Horizontal list of lesson flashcards (${currentPairs.length} cards)`,
      );
      casinoReviewBelt.scrollLeft = 0;
    }
  }

  function activateReviewTrapWhenReady() {
    cancelCasinoReviewReadiness();
    if (
      casinoReviewOverlay.classList.contains('hidden') ||
      casinoReviewOverlay.getAttribute('aria-hidden') === 'true' ||
      !document.body.contains(casinoReviewOverlay)
    ) {
      return;
    }
    casinoReviewTrap = activateFocusTrap(casinoReviewOverlay, {
      initialFocus: closeReviewCardsBtn,
      returnFocus: reviewCardsBtn,
      onEscape: closeCasinoReview,
    });
  }

  function openCasinoReview() {
    cancelCasinoReviewReadiness();
    renderCasinoReviewBelt();
    casinoReviewOverlay.classList.remove('hidden');
    casinoReviewOverlay.setAttribute('aria-hidden', 'false');

    const isReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const computedStyle =
      typeof window !== 'undefined' ? window.getComputedStyle(casinoReviewOverlay) : null;
    const isAlreadyVisible =
      computedStyle &&
      computedStyle.visibility === 'visible' &&
      parseFloat(computedStyle.opacity) >= 0.95;

    if (isReducedMotion || isAlreadyVisible) {
      activateReviewTrapWhenReady();
      return;
    }

    reviewReadinessHandler = (e) => {
      if (
        e.target === casinoReviewOverlay &&
        (e.propertyName === 'opacity' || e.propertyName === 'visibility')
      ) {
        activateReviewTrapWhenReady();
      }
    };
    casinoReviewOverlay.addEventListener('transitionend', reviewReadinessHandler);

    // Bounded fallback in case transition doesn't fire or completes differently
    casinoReviewTimeout = setTimeout(() => {
      activateReviewTrapWhenReady();
    }, 280);
  }

  function closeCasinoReview() {
    cancelCasinoReviewReadiness();
    casinoReviewOverlay.classList.add('hidden');
    casinoReviewOverlay.setAttribute('aria-hidden', 'true');
    casinoReviewBelt.classList.remove('dragging');
    if (casinoReviewTrap) {
      casinoReviewTrap.deactivate();
      casinoReviewTrap = null;
    } else if (reviewCardsBtn && typeof reviewCardsBtn.focus === 'function') {
      reviewCardsBtn.focus();
    }
  }

  reviewCardsBtn.addEventListener('click', openCasinoReview);
  closeReviewCardsBtn.addEventListener('click', closeCasinoReview);
  casinoReviewOverlay.addEventListener('click', (e) => {
    if (e.target === casinoReviewOverlay) closeCasinoReview();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (!casinoReviewOverlay.classList.contains('hidden')) {
      closeCasinoReview();
      return;
    }
    const aboutModal = document.getElementById('aboutModal');
    if (aboutModal && !aboutModal.classList.contains('hidden')) return;
    if (casinoBoard.style.display === 'block') {
      exit(false);
    }
  });

  let reviewDragActive = false,
    reviewDragStartX = 0,
    reviewScrollStart = 0;

  casinoReviewBelt.addEventListener('pointerdown', (e) => {
    reviewDragActive = true;
    reviewDragStartX = e.clientX;
    reviewScrollStart = casinoReviewBelt.scrollLeft;
    casinoReviewBelt.classList.add('dragging');
    casinoReviewBelt.setPointerCapture(e.pointerId);
  });

  casinoReviewBelt.addEventListener('pointermove', (e) => {
    if (!reviewDragActive) return;
    const dx = e.clientX - reviewDragStartX;
    if (Math.abs(dx) > 4) {
      e.preventDefault();
      casinoReviewBelt.scrollLeft = reviewScrollStart - dx;
    }
  });

  casinoReviewBelt.addEventListener('pointerup', (e) => {
    if (!reviewDragActive) return;
    reviewDragActive = false;
    casinoReviewBelt.classList.remove('dragging');
    casinoReviewBelt.releasePointerCapture(e.pointerId);
  });

  casinoReviewBelt.addEventListener('pointercancel', () => {
    reviewDragActive = false;
    casinoReviewBelt.classList.remove('dragging');
  });

  function getBeltStepWidth() {
    const firstCard = casinoReviewTrack.querySelector('.review-card');
    if (firstCard) {
      const cardRect = firstCard.getBoundingClientRect();
      const nextCard = firstCard.nextElementSibling;
      if (nextCard && nextCard.classList.contains('review-card')) {
        const nextRect = nextCard.getBoundingClientRect();
        const step = nextRect.left - cardRect.left;
        if (step > 0) return step;
      }
      return cardRect.width + 24;
    }
    return 240;
  }

  function handleBeltKeyDown(e) {
    const navKeys = ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'];
    if (!navKeys.includes(e.key)) return;

    const maxScroll = casinoReviewBelt.scrollWidth - casinoReviewBelt.clientWidth;
    if (maxScroll <= 0) {
      e.preventDefault();
      return;
    }

    const step = getBeltStepWidth();
    const pageStep = Math.max(step, casinoReviewBelt.clientWidth * 0.8);
    let target = casinoReviewBelt.scrollLeft;

    switch (e.key) {
      case 'ArrowLeft':
        target = Math.max(0, casinoReviewBelt.scrollLeft - step);
        break;
      case 'ArrowRight':
        target = Math.min(maxScroll, casinoReviewBelt.scrollLeft + step);
        break;
      case 'Home':
        target = 0;
        break;
      case 'End':
        target = maxScroll;
        break;
      case 'PageUp':
        target = Math.max(0, casinoReviewBelt.scrollLeft - pageStep);
        break;
      case 'PageDown':
        target = Math.min(maxScroll, casinoReviewBelt.scrollLeft + pageStep);
        break;
    }

    e.preventDefault();
    casinoReviewBelt.scrollTo({
      left: target,
      behavior: 'smooth',
    });
  }

  casinoReviewBelt.addEventListener('keydown', handleBeltKeyDown);

  function exit(fromAppSwitch = false) {
    casinoRegistry.clearAll();
    closeCasinoReview();
    casinoBoard.style.display = 'none';

    // Ensure transient cards are removed upon exit
    Array.from(casinoBoard.children).forEach((child) => {
      if (
        !child.classList.contains('casino-controls') &&
        !child.classList.contains('casino-review-overlay')
      ) {
        child.remove();
      }
    });

    draggedCard = null;
    activeLayout = null;
    clearBoardCardSizeVars();
    setActivityBarMode(false);

    if (!fromAppSwitch && onExit) {
      onExit();
    }
  }

  autoWashBtn.addEventListener('click', () => {
    const cards = root.querySelectorAll('.c-card');
    const focusedCard =
      document.activeElement && document.activeElement.classList.contains('c-card')
        ? document.activeElement
        : null;

    let washLayout = activeLayout;
    if (cards.length > 0 && activeLayout && activeLayout.mode === 'fit-fallback') {
      washLayout = computeCasinoLayout(cards.length);
      applyBoardCardSizeVars(washLayout);
      activeLayout = washLayout;
    }

    cards.forEach((card) => {
      card.classList.add('auto-washing');
      delete card.dataset.userDragged;

      let newX;
      let newY;
      let rot;
      if (washLayout && washLayout.mode === 'fit-fallback') {
        const { minX, maxX, minY, maxY } = washLayout.bounds;
        newX = minX + Math.random() * Math.max(0, maxX - minX);
        newY = minY + Math.random() * Math.max(0, maxY - minY);
        rot = 0;
      } else {
        newX = Math.random() * (window.innerWidth - 250) + 20;
        newY = Math.random() * Math.max(80, window.innerHeight - 420) + 88;
        rot = (Math.random() - 0.5) * 80;
      }

      card.style.left = `${newX}px`;
      card.style.top = `${newY}px`;
      card.style.transform = `rotate(${rot}deg)`;
      card.style.zIndex = ++casinoMaxZ;

      casinoRegistry.registerTimeout(() => {
        card.classList.remove('auto-washing');
        if (focusedCard && document.body.contains(focusedCard)) {
          focusedCard.focus();
        }
      }, 850);
    });
  });

  return { start, exit, updateVocabulary };
}
