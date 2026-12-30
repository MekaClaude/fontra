// course.js — walking the lessons, and remembering what is done. No DOM.

import { createCourse, isRecord } from "../_shared/course.js";
import { UNITS } from "./data/lessons.js";

export const STORAGE_KEY = "fontra.opentype-course.v1";

const course = createCourse(UNITS, STORAGE_KEY);
export const { LESSONS, findLesson, neighbours, saveProgress, countDone, nextLesson } =
  course;

/** { done: { lessonId: true }, drafts: { lessonId: code }, last: lessonId } */
export function loadProgress(storage) {
  const { stored, done, last } = course.readProgress(storage);
  return {
    done,
    drafts: isRecord(stored?.drafts) ? { ...stored.drafts } : {},
    last,
  };
}
