// course.js — walking the lessons, and remembering what is done. No DOM.

import { UNITS } from "./data/lessons.js";

export const STORAGE_KEY = "fontra.type-revival.v1";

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

const strings = (value) =>
  Object.fromEntries(
    Object.entries(isRecord(value) ? value : {}).filter(
      ([, text]) => typeof text === "string"
    )
  );

/** { done: { lessonId: true }, last, files: { projectId: { field: text } } } */
export function loadProgress(storage) {
  let stored = null;
  try {
    stored = JSON.parse(storage?.getItem(STORAGE_KEY) || "null");
  } catch {
    // Unreadable progress must not take the panel down.
  }
  const files = isRecord(stored?.files) ? stored.files : {};
  return {
    done: isRecord(stored?.done) ? { ...stored.done } : {},
    last: findLesson(stored?.last) ? stored.last : null,
    files: Object.fromEntries(
      Object.entries(files).map(([project, fields]) => [project, strings(fields)])
    ),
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

export const countDone = (progress) =>
  LESSONS.filter((lesson) => progress.done[lesson.id]).length;

/** The lesson to go on with: the last one opened, or the first not done. */
export function nextLesson(progress) {
  const last = findLesson(progress.last);
  if (last && !progress.done[last.id]) return last;
  return LESSONS.find((lesson) => !progress.done[lesson.id]) || null;
}

/** A number as people type it, with a comma or a point. */
export const readNumber = (text) => {
  const value = String(text).trim().replace(",", ".");
  return value === "" ? NaN : Number(value);
};

export function isRightNumber(exercise, text) {
  return Math.abs(readNumber(text) - exercise.answer) <= exercise.tolerance;
}

export const isRightChoice = (exercise, chosen) =>
  chosen.length === exercise.answer.length &&
  exercise.answer.every((item) => chosen.includes(item));
