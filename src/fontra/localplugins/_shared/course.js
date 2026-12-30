// Walking the lessons of a course, and remembering what is done. No DOM.
//
// Each course has its own storage key, and may keep more than this in it: see the
// course.js of the plug-ins.

export const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function createCourse(units, storageKey) {
  const LESSONS = Object.freeze(
    units.flatMap((unit) => unit.lessons.map((lesson) => ({ ...lesson, unit })))
  );

  const findLesson = (id) => LESSONS.find((lesson) => lesson.id === id);

  function neighbours(id) {
    const index = LESSONS.findIndex((lesson) => lesson.id === id);
    return { previous: LESSONS[index - 1], next: LESSONS[index + 1] };
  }

  /** What every course keeps, and `stored` for what only this one does. */
  function readProgress(storage) {
    let stored = null;
    try {
      stored = JSON.parse(storage?.getItem(storageKey) || "null");
    } catch {
      // Unreadable progress must not take the panel down.
    }
    return {
      stored,
      done: isRecord(stored?.done) ? { ...stored.done } : {},
      last: findLesson(stored?.last) ? stored.last : null,
    };
  }

  function saveProgress(storage, progress) {
    try {
      storage.setItem(storageKey, JSON.stringify(progress));
      return true;
    } catch {
      return false;
    }
  }

  const countDone = (progress, lessons = LESSONS) =>
    lessons.filter((lesson) => progress.done[lesson.id]).length;

  /** The lesson to go on with: the last one opened, or the first not done. */
  function nextLesson(progress) {
    const last = findLesson(progress.last);
    if (last && !progress.done[last.id]) return last;
    return LESSONS.find((lesson) => !progress.done[lesson.id]) || null;
  }

  return {
    LESSONS,
    findLesson,
    neighbours,
    readProgress,
    saveProgress,
    countDone,
    nextLesson,
  };
}
