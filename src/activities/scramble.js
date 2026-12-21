/* global document, setTimeout, clearTimeout, confirm, setInterval, clearInterval */
import { STORAGE_KEYS } from '../config/storage-keys.js';
import { DEFAULTS } from '../config/defaults.js';
import { StorageService } from '../services/storage.js';
import { createCleanupRegistry } from '../utilities/lifecycle.js';
import { ensureScrambled } from '../utilities/scramble.js';
import { uniqueWords } from '../utilities/vocabulary.js';
import { activateFocusTrap } from '../utilities/focus-management.js';

export function createScrambleActivity(options) {
  const { root, onExit } = options;

  let syncedWords = [],
    extraWords = [],
    words = [],
    currentDifficulty = DEFAULTS.SCRAMBLE_DIFFICULTY,
    index = 0,
    currentScramble = '',
    autoPlay = false,
    scrambleRegistry = createCleanupRegistry(),
    tempWords = [],
    tempDifficulty = DEFAULTS.SCRAMBLE_DIFFICULTY,
    autoTimer = null,
    teacherTrap = null,
    teacherTimeout = null;

  const cancelTeacherTimeout = () => {
    if (teacherTimeout !== null) {
      clearTimeout(teacherTimeout);
      teacherTimeout = null;
    }
  };

  const scrambleBoard = root;
  // Scramble words are synced from Memory setup vocabulary plus optional Scramble-only extra words.

  const scrambledText = document.getElementById('scrambledText'),
    answerText = document.getElementById('answerText'),
    showBtn = document.getElementById('showBtn'),
    nextBtn = document.getElementById('nextBtn'),
    prevBtn = document.getElementById('prevBtn'),
    shuffleBtn = document.getElementById('shuffleBtn'),
    autoBtn = document.getElementById('autoBtn'),
    countLabel = document.getElementById('countLabel'),
    cardEl = document.getElementById('card'),
    difficultyHint = document.getElementById('difficultyHint'),
    exitScrambleBtn = document.getElementById('exitScramble');
  const teacherBtn = document.getElementById('teacherBtn'),
    teacherModal = document.getElementById('teacherModal'),
    closeTeacherBtn = document.getElementById('closeTeacherBtn'),
    saveTeacherBtn = document.getElementById('saveTeacherBtn'),
    resetDefaultsBtn = document.getElementById('resetDefaultsBtn'),
    wordListEl = document.getElementById('wordList'),
    newWordInput = document.getElementById('newWordInput'),
    addWordBtn = document.getElementById('addWordBtn'),
    wordCountEl = document.getElementById('wordCount'),
    difficultyRadios = document.querySelectorAll('input[name="difficulty"]'),
    toastEl = document.getElementById('toast'),
    scrambleBarLeft = document.getElementById('scrambleBarLeft');

  exitScrambleBtn.className = 'scramble-exit-btn activity-bar-button';
  shuffleBtn.className = 'btn activity-bar-button';
  autoBtn.className = 'btn activity-bar-button';
  scrambleBarLeft.appendChild(exitScrambleBtn);
  scrambleBarLeft.appendChild(shuffleBtn);
  scrambleBarLeft.appendChild(autoBtn);
  function rebuildWords() {
    words = uniqueWords([...syncedWords, ...extraWords]);
    if (index >= words.length) index = 0;
  }
  function loadState() {
    try {
      extraWords = StorageService.readJson(STORAGE_KEYS.SCRAMBLE_EXTRA_WORDS, []);
      if (!Array.isArray(extraWords)) extraWords = [];
    } catch {
      extraWords = [];
    }
    const d = StorageService.readString(STORAGE_KEYS.SCRAMBLE_DIFFICULTY, null);
    currentDifficulty = ['easy', 'medium', 'hard'].includes(d) ? d : DEFAULTS.SCRAMBLE_DIFFICULTY;
    rebuildWords();
  }
  function saveState(newWords, newDiff) {
    const syncedKeys = new Set(syncedWords.map((w) => w.toLocaleLowerCase()));
    words = uniqueWords(newWords);
    extraWords = uniqueWords(words.filter((w) => !syncedKeys.has(w.toLocaleLowerCase())));
    currentDifficulty = newDiff;
    StorageService.writeJson(STORAGE_KEYS.SCRAMBLE_EXTRA_WORDS, extraWords);
    StorageService.writeString(STORAGE_KEYS.SCRAMBLE_DIFFICULTY, currentDifficulty);
    if (index >= words.length) index = 0;
    renderCard();
    updateHint();
    showToast('Settings Saved!');
  }
  function updateHint() {
    difficultyHint.textContent =
      currentDifficulty === 'easy'
        ? 'Slightly scrambled so kids can still read'
        : currentDifficulty === 'medium'
          ? 'Medium scramble: first letter kept intact'
          : 'Hard scramble: fully randomized';
  }
  let toastTimer = null;
  function showToast(msg) {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
      toastTimer = null;
    }, 2500);
  }

  function updateTheme(i) {
    const theme = i % 3;
    cardEl.classList.remove('theme-0', 'theme-1', 'theme-2');
    cardEl.classList.add('theme-' + theme);
  }
  function renderCard() {
    if (words.length === 0) {
      scrambledText.textContent = 'No words yet';
      answerText.textContent =
        'Open ⚙️ Teacher Controls to add Scramble-only words, or enter vocabulary in the Memory setup.';
      answerText.style.display = 'block';
      answerText.setAttribute('aria-hidden', 'false');
      showBtn.textContent = 'Show Answer';
      countLabel.textContent = '0 / 0';
      updateTheme(0);
      return;
    }
    const original = words[index];
    currentScramble = ensureScrambled(original, currentDifficulty);
    scrambledText.textContent = currentScramble;
    answerText.textContent = original;
    answerText.style.display = 'none';
    answerText.setAttribute('aria-hidden', 'true');
    showBtn.setAttribute('aria-pressed', 'false');
    showBtn.textContent = 'Show Answer';
    countLabel.textContent = `${index + 1} / ${words.length}`;
    updateTheme(index);
  }
  scrambleRegistry.registerEventListener(showBtn, 'click', () => {
    if (!words.length) return;
    const v = answerText.style.display !== 'none';
    answerText.style.display = v ? 'none' : 'block';
    answerText.setAttribute('aria-hidden', v ? 'true' : 'false');
    showBtn.setAttribute('aria-pressed', v ? 'false' : 'true');
    showBtn.textContent = v ? 'Show Answer' : 'Hide Answer';
  });
  scrambleRegistry.registerEventListener(nextBtn, 'click', () => {
    if (words.length) {
      index = (index + 1) % words.length;
      renderCard();
    }
  });
  scrambleRegistry.registerEventListener(prevBtn, 'click', () => {
    if (words.length) {
      index = (index - 1 + words.length) % words.length;
      renderCard();
    }
  });
  scrambleRegistry.registerEventListener(shuffleBtn, 'click', () => {
    if (words.length) {
      currentScramble = ensureScrambled(words[index], currentDifficulty);
      scrambledText.textContent = currentScramble;
      answerText.style.display = 'none';
      showBtn.textContent = 'Show Answer';
    }
  });
  scrambleRegistry.registerEventListener(autoBtn, 'click', () => {
    if (!words.length) return;
    autoPlay = !autoPlay;
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    if (autoPlay) {
      autoBtn.textContent = 'Stop';
      autoTimer = setInterval(() => {
        index = (index + 1) % words.length;
        renderCard();
      }, 3500);
    } else {
      autoBtn.textContent = 'Auto Play';
    }
  });
  scrambleRegistry.registerEventListener(exitScrambleBtn, 'click', exit);

  scrambleRegistry.registerEventListener(document, 'keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      if (!teacherModal.classList.contains('hidden')) {
        closeTeacherPanel();
        return;
      }
      const aboutModal = document.getElementById('aboutModal');
      if (aboutModal && !aboutModal.classList.contains('hidden')) return;
      if (document.getElementById('scrambleApp').style.display !== 'none') {
        exit(false);
        return;
      }
    }
    if (
      document.getElementById('scrambleApp').style.display === 'none' ||
      e.target.tagName === 'INPUT'
    )
      return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (words.length) {
        index = (index + 1) % words.length;
        renderCard();
      }
    } else if (e.code === 'Enter') showBtn.click();
    else if (e.code === 'ArrowRight') nextBtn.click();
    else if (e.code === 'ArrowLeft') prevBtn.click();
  });
  function openTeacherPanel() {
    cancelTeacherTimeout();
    tempWords = [...words];
    tempDifficulty = currentDifficulty;
    document.querySelector(`input[name="difficulty"][value="${tempDifficulty}"]`).checked = true;
    renderWordList();
    teacherModal.classList.remove('hidden');
    teacherModal.setAttribute('aria-hidden', 'false');
    teacherTimeout = setTimeout(() => {
      teacherTimeout = null;
      if (
        teacherModal.classList.contains('hidden') ||
        !document.body.contains(teacherModal) ||
        scrambleBoard.style.display === 'none'
      ) {
        return;
      }
      teacherTrap = activateFocusTrap(teacherModal, {
        returnFocus: teacherBtn,
        onEscape: closeTeacherPanel,
      });
    }, 320);
  }
  function closeTeacherPanel() {
    cancelTeacherTimeout();
    teacherModal.classList.add('hidden');
    teacherModal.setAttribute('aria-hidden', 'true');
    if (teacherTrap) {
      teacherTrap.deactivate();
      teacherTrap = null;
    } else if (teacherBtn && typeof teacherBtn.focus === 'function') {
      teacherBtn.focus();
    }
  }
  function renderWordList() {
    wordListEl.innerHTML = '';
    wordCountEl.textContent = tempWords.length;
    tempWords.forEach((word, idx) => {
      const div = document.createElement('div');
      div.className = 'word-item';
      const span = document.createElement('span');
      span.textContent = word;
      const btn = document.createElement('button');
      btn.className = 'remove-btn';
      btn.innerHTML = '&times;';
      btn.onclick = () => {
        tempWords.splice(idx, 1);
        renderWordList();
      };
      div.appendChild(span);
      div.appendChild(btn);
      wordListEl.appendChild(div);
    });
  }
  function addNewWord() {
    const val = newWordInput.value.trim();
    if (val) {
      tempWords.unshift(val);
      newWordInput.value = '';
      renderWordList();
    }
  }
  scrambleRegistry.registerEventListener(teacherBtn, 'click', openTeacherPanel);
  scrambleRegistry.registerEventListener(closeTeacherBtn, 'click', closeTeacherPanel);
  scrambleRegistry.registerEventListener(teacherModal, 'click', (e) => {
    if (e.target === teacherModal) closeTeacherPanel();
  });
  scrambleRegistry.registerEventListener(addWordBtn, 'click', addNewWord);
  scrambleRegistry.registerEventListener(newWordInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addNewWord();
    }
  });
  difficultyRadios.forEach((r) =>
    scrambleRegistry.registerEventListener(r, 'change', (e) => {
      if (e.target.checked) tempDifficulty = e.target.value;
    }),
  );
  resetDefaultsBtn.textContent = 'Keep Synced Only';
  scrambleRegistry.registerEventListener(resetDefaultsBtn, 'click', () => {
    if (
      confirm('Remove Scramble-only words and keep only vocabulary synced from the Memory setup?')
    ) {
      tempWords = [...syncedWords];
      tempDifficulty = 'easy';
      document.querySelector(`input[name="difficulty"][value="easy"]`).checked = true;
      renderWordList();
    }
  });
  scrambleRegistry.registerEventListener(saveTeacherBtn, 'click', () => {
    saveState(tempWords, tempDifficulty);
    closeTeacherPanel();
  });
  loadState();
  updateHint();
  renderCard();
  // --- Public API ---
  function updateVocabulary(newWords) {
    syncedWords = Array.isArray(newWords) ? newWords : [];
    loadState();
    updateHint();
    renderCard();
  }

  scrambleRegistry.registerEventListener(document, 'app-switch', (e) => {
    if (
      e.detail.targetId !== 'scrambleApp' &&
      document.getElementById('scrambleApp').style.display !== 'none'
    ) {
      exit(true);
    }
  });

  function start(vocabulary) {
    closeTeacherPanel();
    if (vocabulary) {
      syncedWords = Array.isArray(vocabulary) ? vocabulary : [];
    }
    loadState();
    updateHint();
    renderCard();
  }

  let isExiting = false;
  function exit(fromAppSwitch = false) {
    if (isExiting) return;
    isExiting = true;
    closeTeacherPanel();
    autoPlay = false;
    autoBtn.textContent = 'Auto Play';
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    if (onExit && fromAppSwitch !== true) onExit();
    isExiting = false;
  }

  return { start, exit, updateVocabulary };
}
