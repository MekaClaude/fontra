// course.js — walking the lessons, and remembering what is done. No DOM.

import { UNITS } from "./data/lessons.js";
import { AXIS_NAMES, LETTERS, SINGLE, copyLetter } from "./stroke.js";

export const STORAGE_KEY = "fontra.variable-components.v1";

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

// Only what fits the letters of today: one record of numbers for each stroke.
function readDrafts(stored) {
  const drafts = {};
  for (const [name, letter] of Object.entries(LETTERS)) {
    const saved = stored?.[name];
    if (!Array.isArray(saved) || saved.length !== letter.strokes.length) continue;
    drafts[name] = saved.map((set) =>
      Object.fromEntries(
        Object.entries(isRecord(set) ? set : {}).filter(
          ([axis, value]) => AXIS_NAMES.includes(axis) && Number.isFinite(value)
        )
      )
    );
  }
  return drafts;
}

/** { done: { lessonId: true }, drafts: { letter: [settings] }, last } */
export function loadProgress(storage) {
  let stored = null;
  try {
    stored = JSON.parse(storage?.getItem(STORAGE_KEY) || "null");
  } catch {
    // Unreadable progress must not take the panel down.
  }
  return {
    done: isRecord(stored?.done) ? { ...stored.done } : {},
    drafts: readDrafts(stored?.drafts),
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

export function countDone(progress) {
  return LESSONS.filter((lesson) => progress.done[lesson.id]).length;
}

/** The lesson to go on with: the last one opened, or the first not done. */
export function nextLesson(progress) {
  const last = findLesson(progress.last);
  if (last && !progress.done[last.id]) return last;
  return LESSONS.find((lesson) => !progress.done[lesson.id]) || null;
}

/** A letter, or "stroke", with other axis values: { strokeIndex: settings }. */
export function changedLetter(name, changes = {}) {
  const letter = copyLetter(name === "stroke" ? SINGLE : LETTERS[name]);
  for (const [index, settings] of Object.entries(changes)) {
    Object.assign(letter.strokes[index].set, settings);
  }
  return letter;
}

/** A letter of the workshop: strokes in place, with the learner's settings. */
export function workshopLetter(name, draft) {
  const letter = copyLetter(LETTERS[name]);
  letter.strokes.forEach((placed, index) => {
    if (!placed.bar) placed.set = { ...draft?.[index] };
  });
  return letter;
}

/** What an exercise starts with, and the shape it asks for. */
export function exerciseLetters({ letter, start, solution }) {
  const target = changedLetter(letter, start);
  for (const [index, settings] of Object.entries(solution)) {
    Object.assign(target.strokes[index].set, settings);
  }
  return { start: changedLetter(letter, start), target };
}
