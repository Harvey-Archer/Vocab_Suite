// memory.js - Memory Activity Module
/* global window, document, setTimeout, confirm */
import { activateFocusTrap } from '../utilities/focus-management.js';

export function createMemoryActivity(options) {
  const { root, onExit, celebrate, shuffle, escapeHtml, createCleanupRegistry } = options;

  // Configuration Constants
  const CONFIG = {
    CARD_GAP: 12,
    CONTAINER_PADDING: 24, // 12px on each side
    CARD_ASPECT_RATIO: 3 / 4,
    MAX_CARD_WIDTH: 200,
  };

  const gameGrid = root.querySelector('#gameGrid');
  const matchCountEl = root.querySelector('#matchCount');
  const matchMovesEl = root.querySelector('#matchMoves');
  const totalPairsEl = root.querySelector('#totalPairs');
  const exitMemoryBtn = root.querySelector('#exitMemory');
  const resetMemoryBtn = root.querySelector('#resetMemory');
  const revealAllBtn = root.querySelector('#revealAll');

  let pairs = [];
  let gameState = null;
  let resizeTicking = false;
  let memoryTrap = null;
  const cleanup = createCleanupRegistry();

  function getRevealedContentDescription(card) {
    if (card.kind === 'text') {
      return card.content || '(unlabeled text)';
    }
    if (card.description) {
      return card.description;
    }
    if (card.vocab) {
      return `Picture of ${card.vocab}`;
    }
    return 'Picture (description unavailable)';
  }

  function updateCardSemantics(cardEl, card, state) {
    const frontEl = cardEl.querySelector('.m-front');
    const imgEl = frontEl ? frontEl.querySelector('img') : null;

    if (state === 'face-down') {
      cardEl.setAttribute('aria-label', `Card number ${card.sequenceId}`);
      cardEl.removeAttribute('aria-disabled');
      if (frontEl) frontEl.setAttribute('aria-hidden', 'true');
      if (imgEl) {
        imgEl.setAttribute('alt', '');
        imgEl.setAttribute('aria-hidden', 'true');
      }
    } else if (state === 'flipped') {
      const desc = getRevealedContentDescription(card);
      cardEl.setAttribute('aria-label', `Card number ${card.sequenceId}: ${desc}`);
      cardEl.removeAttribute('aria-disabled');
      if (frontEl) frontEl.removeAttribute('aria-hidden');
      if (imgEl) {
        imgEl.setAttribute('alt', desc);
        imgEl.removeAttribute('aria-hidden');
      }
    } else if (state === 'matched') {
      const desc = getRevealedContentDescription(card);
      cardEl.setAttribute('aria-label', `Card number ${card.sequenceId}: ${desc}, matched`);
      cardEl.setAttribute('aria-disabled', 'true');
      if (frontEl) frontEl.removeAttribute('aria-hidden');
      if (imgEl) {
        imgEl.setAttribute('alt', desc);
        imgEl.removeAttribute('aria-hidden');
      }
    }
  }

  function adjustGridScale() {
    if (!gameState) return;

    const total = gameState.cards.length;
    const cols = Math.ceil(Math.sqrt(total));
    const rows = Math.ceil(total / cols);

    const containerWidth = gameGrid.parentElement.clientWidth - CONFIG.CONTAINER_PADDING;
    const containerHeight = gameGrid.parentElement.clientHeight - CONFIG.CONTAINER_PADDING;

    const maxCardWidthHoriz = (containerWidth - (cols - 1) * CONFIG.CARD_GAP) / cols;
    const maxCardHeightVert = (containerHeight - (rows - 1) * CONFIG.CARD_GAP) / rows;

    const optimalCardWidth = Math.min(
      maxCardWidthHoriz,
      maxCardHeightVert * CONFIG.CARD_ASPECT_RATIO,
      CONFIG.MAX_CARD_WIDTH,
    );
    const optimalCardHeight = optimalCardWidth / CONFIG.CARD_ASPECT_RATIO;

    const allCards = gameGrid.querySelectorAll('.m-card');
    allCards.forEach((card) => {
      card.style.width = `${optimalCardWidth}px`;
      card.style.height = `${optimalCardHeight}px`;
    });
  }

  const handleResize = () => {
    if (root.style.display !== 'block') return;
    if (!resizeTicking) {
      window.requestAnimationFrame(() => {
        adjustGridScale();
        resizeTicking = false;
      });
      resizeTicking = true;
    }
  };

  function renderMemoryGame() {
    gameGrid.innerHTML = '';
    if (!gameState) return;

    const total = gameState.cards.length;
    const cols = Math.ceil(Math.sqrt(total));
    gameGrid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

    gameState.cards.forEach((card, idx) => {
      const c = document.createElement('div');
      c.className = 'm-card';
      c.dataset.index = idx;
      c.setAttribute('role', 'button');
      c.setAttribute('tabindex', '0');

      const contentHtml =
        card.kind === 'image'
          ? `<img src="${card.content}" alt="" aria-hidden="true">`
          : `<div class="word">${escapeHtml(card.content)}</div>`;

      c.innerHTML = `
        <div class="m-card-inner">
          <div class="m-face m-back" data-seq="${card.sequenceId}">
            <div class="m-back-number">${card.sequenceId}</div>
            <div class="m-back-corner-bottom">${card.sequenceId}</div>
          </div>
          <div class="m-face m-front ${card.kind === 'text' ? 'text-only' : ''}" aria-hidden="true">
            ${contentHtml}
          </div>
        </div>
      `;

      updateCardSemantics(c, card, 'face-down');

      // small staggered entrance
      c.style.opacity = 0;
      c.style.transform = 'translateY(20px) scale(.9)';
      const t1 = setTimeout(() => {
        c.style.transition = 'all .4s cubic-bezier(.2,.9,.2,1)';
        c.style.opacity = 1;
        c.style.transform = 'none';
        const t2 = setTimeout(() => (c.style.transition = ''), 400);
        cleanup.registerTimeout(t2);
      }, idx * 40);
      cleanup.registerTimeout(t1);

      // click and keyboard events
      c.addEventListener('click', onCardClick);
      c.addEventListener('keydown', onCardKeyDown);

      gameGrid.appendChild(c);
    });

    // Re-calculate after DOM is populated
    const t3 = setTimeout(() => {
      adjustGridScale();
    }, 50);
    cleanup.registerTimeout(t3);
  }

  function onCardClick(e) {
    activateCard(e.currentTarget);
  }

  function onCardKeyDown(e) {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      activateCard(e.currentTarget);
    }
  }

  function activateCard(cardEl) {
    if (!gameState || gameState.locked) return;

    const idx = Number(cardEl.dataset.index);
    const card = gameState.cards[idx];

    if (!card || card.matched || gameState.flipped.includes(idx)) return;

    // Flip card
    cardEl.classList.add('flipped');
    updateCardSemantics(cardEl, card, 'flipped');
    gameState.flipped.push(idx);

    if (gameState.flipped.length === 2) {
      gameState.locked = true; // Lock board
      gameState.moves++;
      matchMovesEl.textContent = gameState.moves;

      const [aIdx, bIdx] = gameState.flipped;
      const a = gameState.cards[aIdx];
      const b = gameState.cards[bIdx];

      if (a.pairId === b.pairId && a.kind !== b.kind) {
        // Match!
        a.matched = b.matched = true;
        gameState.matches++;
        matchCountEl.textContent = gameState.matches;

        const els = Array.from(gameGrid.children);
        [aIdx, bIdx].forEach((i) => {
          const el = els[i];
          if (el) {
            el.classList.add('matched');
            // Ensure they stay flipped
            el.classList.add('flipped');
            updateCardSemantics(el, gameState.cards[i], 'matched');
          }
        });

        gameState.flipped = [];
        gameState.locked = false;

        if (gameState.matches === pairs.length) {
          celebrate();
        }
      } else {
        // No match - flip back
        const t = setTimeout(() => {
          const els = Array.from(gameGrid.children);
          [aIdx, bIdx].forEach((i) => {
            const el = els[i];
            if (el) {
              el.classList.remove('flipped');
              updateCardSemantics(el, gameState.cards[i], 'face-down');
            }
          });
          gameState.flipped = [];
          gameState.locked = false;
        }, 1200); // Give them time to read both cards
        cleanup.registerTimeout(t);
      }
    }
  }

  function start(lessonPairs, initialFocusEl = exitMemoryBtn) {
    pairs = lessonPairs;
    if (pairs.length === 0) return;

    root.style.display = 'block';

    if (memoryTrap) {
      memoryTrap.deactivate({ restoreFocus: false });
    }
    memoryTrap = activateFocusTrap(root, {
      initialFocus: initialFocusEl,
      returnFocus: document.getElementById('startGame'),
      onEscape: () => exit(false),
    });

    // Bind resize listener on start
    window.addEventListener('resize', handleResize);
    cleanup.registerCleanup(() => window.removeEventListener('resize', handleResize));

    // Handle direct activity switching while Memory is active
    const onAppSwitch = (e) => {
      if (
        root.style.display === 'block' &&
        e.detail &&
        e.detail.targetId !== 'memoryBoard' &&
        e.detail.targetId !== 'memoryApp'
      ) {
        exit(true);
      }
    };
    document.addEventListener('app-switch', onAppSwitch);
    cleanup.registerCleanup(() => document.removeEventListener('app-switch', onAppSwitch));

    const cards = [];
    pairs.forEach((p) => {
      cards.push({
        pairId: p.id,
        kind: 'image',
        content: p.imgData,
        vocab: p.vocab,
        description: p.description || p.altText || null,
      });
      cards.push({
        pairId: p.id,
        kind: 'text',
        content: p.vocab,
        vocab: p.vocab,
        description: null,
      });
    });

    const shuffled = shuffle(cards);
    gameState = {
      cards: shuffled.map((c, i) => ({ ...c, index: i, sequenceId: i + 1, matched: false })),
      flipped: [],
      matches: 0,
      moves: 0,
      startTime: Date.now(),
      locked: false, // Prevent clicking during animation
    };

    matchCountEl.textContent = '0';
    matchMovesEl.textContent = '0';
    totalPairsEl.textContent = pairs.length;

    renderMemoryGame();
  }

  function reset() {
    cleanup.clearAll();
    gameGrid.innerHTML = '';
    gameState = null;
    matchCountEl.textContent = '0';
    matchMovesEl.textContent = '0';
  }

  function exit(preventReturnFocus = false) {
    if (memoryTrap) {
      memoryTrap.deactivate({ restoreFocus: !preventReturnFocus });
      memoryTrap = null;
    }
    reset();
    root.style.display = 'none';
    if (onExit && !preventReturnFocus) onExit();
  }

  // Bind static listeners
  exitMemoryBtn.addEventListener('click', () => exit(false));

  resetMemoryBtn.addEventListener('click', () => {
    if (!gameState) return;
    if (!confirm('Restart this memory game?')) return;
    if (memoryTrap) {
      memoryTrap.deactivate({ restoreFocus: false });
      memoryTrap = null;
    }
    reset();
    start(pairs, resetMemoryBtn);
  });

  revealAllBtn.addEventListener('click', () => {
    if (!gameState) return;
    const els = Array.from(gameGrid.children);
    els.forEach((el, i) => {
      const card = gameState.cards[i];
      el.classList.add('flipped');
      if (!card.matched) {
        updateCardSemantics(el, card, 'flipped');
      }
    });

    gameState.locked = true;

    const t = setTimeout(() => {
      els.forEach((el, i) => {
        const card = gameState.cards[i];
        if (!card.matched) {
          el.classList.remove('flipped');
          updateCardSemantics(el, card, 'face-down');
        }
      });
      gameState.locked = false;
      gameState.flipped = []; // reset any half-flipped state
    }, 2000);
    cleanup.registerTimeout(t);
  });

  return { start, reset, exit };
}
