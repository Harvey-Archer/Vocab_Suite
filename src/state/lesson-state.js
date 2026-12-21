export function createLessonState() {
  let lesson = null;
  let pairs = [];
  let lessonWords = [];
  const subscribers = new Set();

  function notify() {
    subscribers.forEach((cb) => cb());
  }

  function getLesson() {
    return lesson ? JSON.parse(JSON.stringify(lesson)) : null;
  }

  function getPairs() {
    return pairs.map((p) => ({ ...p }));
  }

  function getLessonWords() {
    return [...lessonWords];
  }

  function normalizePair(p) {
    const pair = {
      id: p.id,
      imgData: p.imgData,
      vocab: p.vocab || '',
    };
    if (typeof p.pictureDescription === 'string') {
      pair.pictureDescription = p.pictureDescription;
    }
    return pair;
  }

  function setLesson(newLesson) {
    if (!newLesson || !Array.isArray(newLesson.pairs)) {
      return false;
    }

    lesson = JSON.parse(JSON.stringify(newLesson));

    pairs = lesson.pairs.filter((p) => p.id && p.imgData).map(normalizePair);

    lessonWords = pairs.map((p) => p.vocab.trim()).filter(Boolean);

    notify();
    return true;
  }

  function replacePairs(newPairs, silent = false) {
    if (!Array.isArray(newPairs)) return false;
    if (!lesson) {
      lesson = { meta: { title: 'New Lesson' }, pairs: [] };
    }

    pairs = newPairs.filter((p) => p.id && p.imgData).map(normalizePair);

    lesson.pairs = JSON.parse(JSON.stringify(pairs));

    lessonWords = pairs.map((p) => p.vocab.trim()).filter(Boolean);

    if (!silent) notify();
    return true;
  }

  function updatePairs(updater, silent = false) {
    const currentPairs = getPairs();
    const newPairs = updater(currentPairs);
    return replacePairs(newPairs, silent);
  }

  function subscribe(cb) {
    subscribers.add(cb);
    return () => subscribers.delete(cb);
  }

  function createSnapshot() {
    return {
      lesson: getLesson(),
      pairs: getPairs(),
      lessonWords: getLessonWords(),
    };
  }

  function restoreSnapshot(snapshot, silent = false) {
    if (!snapshot || typeof snapshot !== 'object') return false;
    lesson = snapshot.lesson ? JSON.parse(JSON.stringify(snapshot.lesson)) : null;
    pairs = Array.isArray(snapshot.pairs) ? snapshot.pairs.map(normalizePair) : [];
    lessonWords = Array.isArray(snapshot.lessonWords) ? [...snapshot.lessonWords] : [];
    if (!silent) notify();
    return true;
  }

  return {
    getLesson,
    getPairs,
    getLessonWords,
    setLesson,
    replacePairs,
    updatePairs,
    createSnapshot,
    restoreSnapshot,
    subscribe,
  };
}

export const lessonState = createLessonState();
