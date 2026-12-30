// course.js — walking the lessons, and remembering what is done. No DOM.

import { createCourse, isRecord } from "../_shared/course.js";
import { UNITS } from "./data/lessons.js";

export const STORAGE_KEY = "fontra.type-revival.v1";

const course = createCourse(UNITS, STORAGE_KEY);
export const { LESSONS, findLesson, neighbours, saveProgress, countDone, nextLesson } =
  course;

const strings = (value) =>
  Object.fromEntries(
    Object.entries(isRecord(value) ? value : {}).filter(
      ([, text]) => typeof text === "string"
    )
  );

/** { done: { lessonId: true }, last, files: { projectId: { field: text } } } */
export function loadProgress(storage) {
  const { stored, done, last } = course.readProgress(storage);
  const files = isRecord(stored?.files) ? stored.files : {};
  return {
    done,
    last,
    files: Object.fromEntries(
      Object.entries(files).map(([project, fields]) => [project, strings(fields)])
    ),
  };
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
