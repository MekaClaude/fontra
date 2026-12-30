// course.js — walking the lessons, and remembering what is done. No DOM.

import { createCourse, isRecord } from "../_shared/course.js";
import { UNITS } from "./data/lessons.js";
import { AXIS_NAMES, LETTERS, SINGLE, copyLetter } from "./stroke.js";

export const STORAGE_KEY = "fontra.variable-components.v1";

const course = createCourse(UNITS, STORAGE_KEY);
export const { LESSONS, findLesson, neighbours, saveProgress, countDone, nextLesson } =
  course;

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
  const { stored, done, last } = course.readProgress(storage);
  return { done, drafts: readDrafts(stored?.drafts), last };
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
