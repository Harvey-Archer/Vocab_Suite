/* global window, document, setTimeout, clearTimeout, requestAnimationFrame, cancelAnimationFrame, performance */
import { synPath } from '../utilities/synapse-paths.js';
import { synShuffle, synRounds } from '../utilities/synapse-random.js';
import { activateFocusTrap } from '../utilities/focus-management.js';
export function createSynapseActivity(options) {
  const { root, getPairs, setActivityBarMode, onExit } = options;

  const matchingBoard = root;
  const matchingPictureField = document.getElementById('matchingPictureField');
  const matchingWordField = document.getElementById('matchingWordField');
  const matchingCompletedPaths = document.getElementById('matchingCompletedPaths');
  const matchingHintPath = document.getElementById('matchingHintPath');
  const matchingDragPath = document.getElementById('matchingDragPath');
  const matchingRoundEl = document.getElementById('matchingRound');
  const matchingProgressEl = document.getElementById('matchingProgress');
  const matchingAttemptsEl = document.getElementById('matchingAttempts');
  const matchingComboEl = document.getElementById('matchingCombo');
  const matchingToast = document.getElementById('matchingToast');
  const matchingCompleteTitle = document.getElementById('matchingCompleteTitle');
  const matchingCompleteText = document.getElementById('matchingCompleteText');
  const matchingSummary = document.getElementById('matchingSummary');
  const matchingCompleteOverlay = document.getElementById('matchingCompleteOverlay');
  let synapseTrap = null;
  let synapseTimeout = null;

  const cancelSynapseTimeout = () => {
    if (synapseTimeout !== null) {
      clearTimeout(synapseTimeout);
      synapseTimeout = null;
    }
  };

  const CSS = window.CSS;

  // --- Synapse Match Logic: Unified Continuous Path Render Loop ---
  let matchingState = null;
  const synGesture = {
    pointerId: null,
    wordId: null,
    startX: 0,
    startY: 0,
    x: 0,
    y: 0,
    dragging: false,
    target: null,
  };
  let synSuppressClickUntil = 0,
    synRenderLoopRaf = 0;

  function synAnchorClient(el, side) {
    const r = el.getBoundingClientRect();
    return { x: side === 'right' ? r.right : r.left, y: r.top + r.height / 2 };
  }
  function synGetNode(kind, id) {
    return matchingBoard.querySelector(`.syn-${kind}[data-pair-id="${CSS.escape(id)}"]`);
  }
  function synNode(kind, pair, index) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = `syn-node syn-${kind}`;
    node.dataset.pairId = pair.id;
    node.dataset.kind = kind;
    node.setAttribute('aria-pressed', 'false');
    node.setAttribute(
      'aria-label',
      kind === 'word' ? `Vocabulary ${pair.vocab}` : `Picture ${index + 1}`,
    );
    if (kind === 'picture') {
      const img = document.createElement('img');
      img.src = pair.imgData;
      img.alt = `Vocabulary picture ${index + 1}`;
      img.draggable = false;
      node.appendChild(img);
    } else {
      node.appendChild(document.createTextNode(pair.vocab));
    }
    const anchor = document.createElement('span');
    anchor.className = 'syn-anchor';
    node.appendChild(anchor);
    if (matchingState && matchingState.completed.has(pair.id)) {
      node.classList.add('correct', 'resolved');
      node.setAttribute('aria-pressed', 'false');
      node.disabled = true;
      node.tabIndex = -1;
    }
    return node;
  }
  function synClearSelection() {
    matchingBoard.querySelectorAll('.syn-node.selected').forEach((n) => {
      n.classList.remove('selected');
      n.setAttribute('aria-pressed', 'false');
    });
    if (matchingState) {
      matchingState.selectedWordId = null;
      matchingState.selectedPictureId = null;
    }
  }
  function synHud() {
    if (!matchingState) return;
    const total = matchingState.activePairs.length;
    matchingRoundEl.textContent = `Round ${matchingState.roundIndex + 1} / ${matchingState.rounds.length}`;
    matchingProgressEl.textContent = `Matches ${matchingState.completed.size} / ${total}`;
    matchingAttemptsEl.textContent = `Attempts ${matchingState.attempts}`;
    matchingComboEl.textContent = `Combo ×${Math.max(1, matchingState.combo)}`;
  }
  function synToast(msg, type = 'good') {
    matchingToast.textContent = '';
    clearTimeout(synToast.timer);
    setTimeout(() => {
      matchingToast.textContent = msg;
      matchingToast.className = `syn-toast ${type} show`;
      synToast.timer = setTimeout(() => matchingToast.classList.remove('show'), 1200);
    }, 20);
  }
  function synPermanentPath(id) {
    return Array.from(matchingCompletedPaths.children).find((p) => p.dataset.pairId === id) || null;
  }

  function synRenderLoop() {
    if (!matchingState || matchingBoard.style.display !== 'block') return;
    matchingState.completed.forEach((id) => {
      const word = synGetNode('word', id),
        picture = synGetNode('picture', id);
      if (word && picture && word.getClientRects().length && picture.getClientRects().length) {
        const a = synAnchorClient(picture, 'right'),
          b = synAnchorClient(word, 'left');
        let path = synPermanentPath(id);
        if (!path) {
          path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('class', 'syn-path syn-complete-path');
          path.dataset.pairId = id;
          matchingCompletedPaths.appendChild(path);
        }
        path.setAttribute('d', synPath(a, b));
        path.hidden = false;
      }
    });
    Array.from(matchingCompletedPaths.children).forEach((p) => {
      if (!matchingState.completed.has(p.dataset.pairId)) p.remove();
    });

    let dragD = '';
    if (synGesture.dragging && synGesture.wordId) {
      const word = synGetNode('word', synGesture.wordId);
      if (word && word.getClientRects().length) {
        const anchor = synAnchorClient(word, 'left');
        dragD = synPath({ x: synGesture.x, y: synGesture.y }, anchor);
      }
    }
    if (dragD) {
      matchingDragPath.setAttribute('d', dragD);
      matchingDragPath.hidden = false;
    } else {
      matchingDragPath.hidden = true;
      matchingDragPath.removeAttribute('d');
    }

    let hintD = '';
    if (matchingState.hintWordId && performance.now() < matchingState.hintExpires) {
      const word = synGetNode('word', matchingState.hintWordId),
        picture = synGetNode('picture', matchingState.hintWordId);
      if (word && picture && word.getClientRects().length && picture.getClientRects().length) {
        hintD = synPath(synAnchorClient(picture, 'right'), synAnchorClient(word, 'left'));
      }
    } else if (matchingState.hintWordId) {
      matchingState.hintWordId = null;
      matchingBoard
        .querySelectorAll('.syn-node.magnetic')
        .forEach((n) => n.classList.remove('magnetic'));
    }
    if (hintD) {
      matchingHintPath.setAttribute('d', hintD);
      matchingHintPath.hidden = false;
    } else {
      matchingHintPath.hidden = true;
      matchingHintPath.removeAttribute('d');
    }

    synRenderLoopRaf = requestAnimationFrame(synRenderLoop);
  }

  function synRenderRound() {
    synGesture.dragging = false;
    synGesture.wordId = null;
    synClearSelection();
    matchingCompletedPaths.replaceChildren();
    matchingPictureField.replaceChildren();
    matchingWordField.replaceChildren();
    const active = matchingState.activePairs;
    matchingPictureField.style.setProperty('--syn-count', active.length);
    matchingWordField.style.setProperty('--syn-count', active.length);
    // Natural DOM and Tab order: Words first, then Pictures
    synShuffle(active).forEach((p, i) => matchingWordField.appendChild(synNode('word', p, i)));
    synShuffle(active).forEach((p, i) =>
      matchingPictureField.appendChild(synNode('picture', p, i)),
    );
    synHud();
    const firstWord = matchingWordField.querySelector('.syn-word:not(.resolved):not(:disabled)');
    if (firstWord && typeof firstWord.focus === 'function') {
      firstWord.focus({ preventScroll: true });
    }
  }
  function synStartRound(index) {
    matchingState.roundIndex = index;
    matchingState.activePairs = matchingState.rounds[index];
    matchingState.completed = new Set();
    matchingState.selectedWordId = null;
    matchingState.selectedPictureId = null;
    matchingState.combo = 0;
    matchingState.roundAttempts = 0;
    matchingState.locked = false;
    matchingState.hintWordId = null;
    synHideComplete(false);
    synRenderRound();
  }
  function synStartGame(source = getPairs()) {
    if (!source.length) return;
    matchingState = {
      rounds: synRounds(source),
      roundIndex: 0,
      activePairs: [],
      completed: new Set(),
      selectedWordId: null,
      selectedPictureId: null,
      attempts: 0,
      roundAttempts: 0,
      combo: 0,
      bestCombo: 0,
      missedIds: new Set(),
      locked: false,
      startedAt: performance.now(),
      hintWordId: null,
      hintExpires: 0,
    };
    matchingBoard.style.display = 'block';
    setActivityBarMode(true);
    synStartRound(0);
    cancelAnimationFrame(synRenderLoopRaf);
    synRenderLoopRaf = requestAnimationFrame(synRenderLoop);
  }
  function synSelectWord(node) {
    if (
      !node ||
      !matchingState ||
      matchingState.locked ||
      matchingState.completed.has(node.dataset.pairId)
    ) {
      return;
    }
    const pairId = node.dataset.pairId;
    if (matchingState.selectedWordId === pairId) {
      node.classList.remove('selected');
      node.setAttribute('aria-pressed', 'false');
      matchingState.selectedWordId = null;
      return;
    }
    if (matchingState.selectedWordId) {
      const prev = synGetNode('word', matchingState.selectedWordId);
      if (prev) {
        prev.classList.remove('selected');
        prev.setAttribute('aria-pressed', 'false');
      }
    }
    matchingState.selectedWordId = pairId;
    node.classList.add('selected');
    node.setAttribute('aria-pressed', 'true');
    if (matchingState.selectedPictureId) {
      synResolveAttempt(pairId, matchingState.selectedPictureId, node);
    }
  }
  function synSelectPicture(node) {
    if (
      !node ||
      !matchingState ||
      matchingState.locked ||
      matchingState.completed.has(node.dataset.pairId)
    ) {
      return;
    }
    const pairId = node.dataset.pairId;
    if (matchingState.selectedPictureId === pairId) {
      node.classList.remove('selected');
      node.setAttribute('aria-pressed', 'false');
      matchingState.selectedPictureId = null;
      return;
    }
    if (matchingState.selectedPictureId) {
      const prev = synGetNode('picture', matchingState.selectedPictureId);
      if (prev) {
        prev.classList.remove('selected');
        prev.setAttribute('aria-pressed', 'false');
      }
    }
    matchingState.selectedPictureId = pairId;
    node.classList.add('selected');
    node.setAttribute('aria-pressed', 'true');
    if (matchingState.selectedWordId) {
      synResolveAttempt(matchingState.selectedWordId, pairId, node);
    }
  }
  function synFindNextFocusTarget(triggerNode) {
    const candidates = Array.from(
      matchingBoard.querySelectorAll('.syn-node:not(.resolved):not(:disabled)'),
    ).filter((btn) => btn !== triggerNode && btn.dataset.pairId !== triggerNode.dataset.pairId);

    if (candidates.length === 0) {
      const primaryOverlayBtn =
        matchingCompleteOverlay.querySelector('#matchingContinue:not([style*="display: none"])') ||
        matchingCompleteOverlay.querySelector('#matchingPlayAgain:not([style*="display: none"])') ||
        document.getElementById('matchingExitComplete');

      if (!matchingCompleteOverlay.classList.contains('hidden') && primaryOverlayBtn) {
        return primaryOverlayBtn;
      }
      return document.getElementById('exitMatching');
    }

    const allNodes = Array.from(matchingBoard.querySelectorAll('.syn-node'));
    const currIdx = allNodes.indexOf(triggerNode);
    if (currIdx !== -1) {
      for (let i = currIdx + 1; i < allNodes.length; i++) {
        const candidate = allNodes[i];
        if (candidates.includes(candidate)) {
          return candidate;
        }
      }
    }

    const otherKind = triggerNode.dataset.kind === 'word' ? 'picture' : 'word';
    const otherFieldTarget = candidates.find((btn) => btn.dataset.kind === otherKind);
    if (otherFieldTarget) return otherFieldTarget;

    return candidates[0];
  }
  function synCommitCorrect(wordId, triggerNode) {
    if (!matchingState || matchingState.completed.has(wordId)) return;
    matchingState.completed.add(wordId);
    matchingState.combo++;
    matchingState.bestCombo = Math.max(matchingState.bestCombo, matchingState.combo);
    const word = synGetNode('word', wordId);
    const picture = synGetNode('picture', wordId);

    const activeEl = document.activeElement;
    const isCurrentFocused = activeEl === word || activeEl === picture;
    const currentTarget = triggerNode || (activeEl === word ? word : picture);
    const nextTarget = synFindNextFocusTarget(currentTarget);

    if (isCurrentFocused && nextTarget && typeof nextTarget.focus === 'function') {
      nextTarget.focus();
    }

    if (word) {
      word.classList.add('correct', 'resolved');
      word.classList.remove('selected');
      word.setAttribute('aria-pressed', 'false');
      word.disabled = true;
      word.tabIndex = -1;
    }
    if (picture) {
      picture.classList.add('correct', 'resolved');
      picture.classList.remove('selected');
      picture.setAttribute('aria-pressed', 'false');
      picture.disabled = true;
      picture.tabIndex = -1;
    }
    synClearSelection();
    const pair = matchingState.activePairs.find((p) => p.id === wordId);
    const vocabName = pair ? pair.vocab : wordId;
    synToast(`Connected: ${vocabName}.`, 'good');
    synHud();
    setTimeout(() => {
      if (!matchingState) return;
      matchingState.locked = false;
      if (matchingState.completed.size === matchingState.activePairs.length) {
        synCompleteRound();
      }
    }, 520);
  }
  function synResolveAttempt(wordId, pictureId, triggerNode) {
    if (!matchingState || matchingState.locked || !wordId || !pictureId) return;
    matchingState.attempts++;
    matchingState.roundAttempts++;
    const word = synGetNode('word', wordId);
    const picture = synGetNode('picture', pictureId);
    if (wordId === pictureId) {
      matchingState.locked = true;
      synCommitCorrect(wordId, triggerNode);
    } else {
      matchingState.combo = 0;
      matchingState.missedIds.add(wordId);
      matchingState.missedIds.add(pictureId);
      if (word) {
        word.classList.remove('selected');
        word.setAttribute('aria-pressed', 'false');
        word.classList.add('wrong');
      }
      if (picture) {
        picture.classList.remove('selected');
        picture.setAttribute('aria-pressed', 'false');
        picture.classList.add('wrong');
      }
      matchingState.selectedWordId = null;
      matchingState.selectedPictureId = null;
      synToast('Mismatch: try again.', 'bad');
      if (triggerNode && typeof triggerNode.focus === 'function') {
        triggerNode.focus();
      }
      setTimeout(() => {
        word?.classList.remove('wrong');
        picture?.classList.remove('wrong');
      }, 440);
      synHud();
    }
  }
  function synShowComplete(final = false, review = false) {
    const elapsed = Math.max(1, Math.round((performance.now() - matchingState.startedAt) / 1000));
    matchingCompleteTitle.textContent = review
      ? 'Reinforcement Connected'
      : final
        ? 'Network Complete'
        : 'Round Connected';
    matchingCompleteText.textContent = final
      ? `${getPairs().length} vocabulary connections established.`
      : `${matchingState.activePairs.length} synapses completed.`;
    matchingSummary.replaceChildren();
    [
      [`${matchingState.attempts} attempts`, '🎯'],
      [`Best combo ×${Math.max(1, matchingState.bestCombo)}`, '⚡'],
      [`${elapsed}s elapsed`, '⏱️'],
    ].forEach(([label, icon]) => {
      const s = document.createElement('span');
      s.textContent = `${icon} ${label}`;
      matchingSummary.appendChild(s);
    });
    const contBtn = document.getElementById('matchingContinue');
    const playAgainBtn = document.getElementById('matchingPlayAgain');
    const reviewBtn = document.getElementById('matchingReview');

    contBtn.style.display = final ? 'none' : 'inline-flex';
    reviewBtn.style.display = matchingState.missedIds.size ? 'inline-flex' : 'none';
    playAgainBtn.style.display = final ? 'inline-flex' : 'none';

    if (final) {
      synToast(
        `Network complete: ${getPairs().length} vocabulary connections established.`,
        'good',
      );
    } else {
      synToast('Round complete: all connections established.', 'good');
    }

    cancelSynapseTimeout();
    matchingCompleteOverlay.classList.remove('hidden');
    matchingCompleteOverlay.setAttribute('aria-hidden', 'false');
    const tryFocusOverlay = () => {
      if (
        matchingCompleteOverlay.classList.contains('hidden') ||
        !document.body.contains(matchingCompleteOverlay) ||
        matchingBoard.style.display === 'none'
      ) {
        return;
      }
      if (!synapseTrap) {
        synapseTrap = activateFocusTrap(matchingCompleteOverlay, {
          returnFocus: document.getElementById('startMatching'),
        });
      }
      const primaryAction = final ? playAgainBtn : contBtn;
      if (primaryAction && typeof primaryAction.focus === 'function') {
        primaryAction.focus();
      }
    };

    synapseTimeout = setTimeout(() => {
      synapseTimeout = null;
      tryFocusOverlay();
      if (!matchingCompleteOverlay.contains(document.activeElement)) {
        requestAnimationFrame(() => {
          tryFocusOverlay();
          if (!matchingCompleteOverlay.contains(document.activeElement)) {
            setTimeout(tryFocusOverlay, 80);
          }
        });
      }
    }, 320);
  }
  function synHideComplete(restoreFocus = true) {
    cancelSynapseTimeout();
    matchingCompleteOverlay.classList.add('hidden');
    matchingCompleteOverlay.setAttribute('aria-hidden', 'true');
    if (synapseTrap) {
      synapseTrap.deactivate({ restoreFocus });
      synapseTrap = null;
    }
  }
  function synCompleteRound() {
    synShowComplete(matchingState.roundIndex === matchingState.rounds.length - 1, false);
  }
  function synRestartRound() {
    if (matchingState) synStartRound(matchingState.roundIndex);
  }
  function synShuffleLayout() {
    if (!matchingState) return;
    synRenderRound();
    synToast('LAYOUT SHIFTED', 'good');
  }
  function synHint() {
    if (!matchingState) return;
    const id = matchingState.selectedWordId || matchingState.selectedPictureId;
    if (!id) {
      synToast('SELECT A NODE FIRST', 'bad');
      return;
    }
    if (matchingState.completed.has(id)) {
      synToast('SELECT AN UNMATCHED NODE', 'bad');
      return;
    }
    matchingState.hintWordId = id;
    matchingState.hintExpires = performance.now() + 900;
    const targetNode = matchingState.selectedWordId
      ? synGetNode('picture', id)
      : synGetNode('word', id);
    if (targetNode) targetNode.classList.add('magnetic');
  }
  function synExit({ reason = 'explicit' } = {}) {
    synGesture.dragging = false;
    synGesture.wordId = null;
    if (matchingState) matchingState.hintWordId = null;
    synHideComplete(reason === 'explicit'); // MUST deactivate trap before exiting
    onExit({ reason });
    matchingState = null;
    matchingCompletedPaths.replaceChildren();
    cancelAnimationFrame(synRenderLoopRaf);
    synRenderLoopRaf = 0;
  }
  function synNearestPicture(clientX, clientY) {
    let nearest = null,
      best = 90;
    matchingPictureField.querySelectorAll('.syn-picture:not(.resolved)').forEach((node) => {
      const r = node.getBoundingClientRect(),
        d = Math.hypot(clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2));
      node.classList.remove('magnetic');
      if (d < best) {
        best = d;
        nearest = node;
      }
    });
    if (nearest) nearest.classList.add('magnetic');
    return nearest;
  }
  document.getElementById('restartMatching').addEventListener('click', synRestartRound);
  document.getElementById('shuffleMatching').addEventListener('click', synShuffleLayout);
  document.getElementById('hintMatching').addEventListener('click', synHint);
  document
    .getElementById('matchingContinue')
    .addEventListener('click', () => synStartRound(matchingState.roundIndex + 1));
  document
    .getElementById('matchingPlayAgain')
    .addEventListener('click', () => synStartGame(getPairs()));
  document
    .getElementById('matchingExitComplete')
    .addEventListener('click', () => synExit({ reason: 'explicit' }));
  document.getElementById('matchingReview').addEventListener('click', () => {
    const missed = getPairs().filter((p) => matchingState.missedIds.has(p.id));
    if (missed.length) synStartGame(missed);
  });
  matchingBoard.addEventListener('click', (e) => {
    if (performance.now() < synSuppressClickUntil) return;
    const node = e.target.closest('.syn-node');
    if (!node || node.classList.contains('resolved') || node.disabled) return;
    if (node.dataset.kind === 'word') synSelectWord(node);
    else if (node.dataset.kind === 'picture') synSelectPicture(node);
  });
  matchingBoard.addEventListener('pointerdown', (e) => {
    const word = e.target.closest('.syn-word:not(.resolved)');
    if (!word || matchingState?.locked) return;
    synGesture.pointerId = e.pointerId;
    synGesture.wordId = word.dataset.pairId;
    synGesture.startX = synGesture.x = e.clientX;
    synGesture.startY = synGesture.y = e.clientY;
    synGesture.dragging = false;
    synGesture.target = null;
    word.setPointerCapture?.(e.pointerId);
  });
  matchingBoard.addEventListener('pointermove', (e) => {
    if (synGesture.pointerId !== e.pointerId) return;
    synGesture.x = e.clientX;
    synGesture.y = e.clientY;
    if (
      !synGesture.dragging &&
      Math.hypot(e.clientX - synGesture.startX, e.clientY - synGesture.startY) >= 8
    ) {
      synGesture.dragging = true;
      synSelectWord(synGetNode('word', synGesture.wordId));
    }
    if (synGesture.dragging) {
      synGesture.target = synNearestPicture(synGesture.x, synGesture.y);
    }
  });
  function synEndPointer(e, cancelled = false) {
    if (synGesture.pointerId !== e.pointerId) return;
    const wasDragging = synGesture.dragging,
      wordId = synGesture.wordId,
      target =
        synGesture.target ||
        document.elementFromPoint(e.clientX, e.clientY)?.closest('.syn-picture:not(.resolved)');
    synGesture.pointerId = null;
    synGesture.wordId = null;
    synGesture.dragging = false;
    synGesture.target = null;
    if (wasDragging) {
      synSuppressClickUntil = performance.now() + 500;
      if (!cancelled && target) synResolveAttempt(wordId, target.dataset.pairId, target);
      else if (!cancelled) synClearSelection();
    }
  }
  matchingBoard.addEventListener('pointerup', (e) => synEndPointer(e, false));
  matchingBoard.addEventListener('pointercancel', (e) => synEndPointer(e, true));
  window.addEventListener('blur', () => {
    synGesture.dragging = false;
    synGesture.wordId = null;
  });
  document.addEventListener('keydown', (e) => {
    if (matchingBoard.style.display !== 'block') return;
    if (e.key === 'Escape') {
      if (matchingState?.selectedWordId || matchingState?.selectedPictureId) {
        synClearSelection();
      } else {
        synExit({ reason: 'explicit' });
      }
    }
    if (e.key === 'Enter') {
      const node = document.activeElement?.closest?.('.syn-node');
      if (node && !node.disabled && !node.classList.contains('resolved')) {
        e.preventDefault();
        node.click();
      }
    }
  });

  return {
    start: synStartGame,
    restart: synRestartRound,
    exit: synExit,
    destroy: () => {
      synExit({ reason: 'explicit' });
    },
  };
}
