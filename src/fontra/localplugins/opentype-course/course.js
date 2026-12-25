// course.js — walking the lessons, and remembering what is done. No DOM.

import { UNITS } from "./data/lessons.js";

export const STORAGE_KEY = "fontra.opentype-course.v1";

export const LESSONS = Object.freeze(
  UNITS.flatMap((unit) => unit.lessons.map((lesson) => ({ ...lesson, unit })))
);

export const findLesson = (id) => LESSONS.find((lesson) => lesson.id === id);

export function neighbours(id) {
  const index = LESSONS.findIndex((lesson) => lesson.id === id);
  return { previous: LESSONS[index - 1], next: LESSONS[index + 1] };
}

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** { done: { lessonId: true }, drafts: { lessonId: code }, last: lessonId } */
export function loadProgress(storage) {
  let stored = null;
  try {
    stored = JSON.parse(storage?.getItem(STORAGE_KEY) || "null");
  } catch {
    // Unreadable progress must not take the panel down.
  }
  return {
    done: isRecord(stored?.done) ? { ...stored.done } : {},
    drafts: isRecord(stored?.drafts) ? { ...stored.drafts } : {},
    last: findLesson(stored?.last) ? stored.last : null,
  };
}

export function saveProgress(storage, progress) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function countDone(progress, lessons = LESSONS) {
  return lessons.filter((lesson) => progress.done[lesson.id]).length;
}

/** The lesson to go on with: the last one opened, or the first not done. */
export function nextLesson(progress) {
  const last = findLesson(progress.last);
  if (last && !progress.done[last.id]) return last;
  return LESSONS.find((lesson) => !progress.done[lesson.id]) || null;
}
