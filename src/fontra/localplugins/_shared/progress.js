// One progress document for all three learning surfaces.
//
// The Type Design School, Fontra Tutorials and Fontra Coach used to keep
// separate records in localStorage. They now share `fontra.learning.progress.v1`,
// whose stages follow `LEARNING_SPINE`. The old keys are READ but never
// deleted or overwritten: a downgrade still sees its own state.

import { LEARNING_SPINE } from "./learning-spine.js";

export const PROGRESS_STORAGE_KEY = "fontra.learning.progress.v1";

export const LEGACY_KEYS = Object.freeze({
  course: "fontra.type-design-course.progress",
  tutorials: "fontra.tutorials",
  coachPrefix: "coach.dismissed.",
});

const COACH_PREFIX = LEGACY_KEYS.coachPrefix;

export function emptyLearningProgress() {
  return {
    version: 1,
    spine: LEARNING_SPINE.id,
    lessons: {},
    checks: {},
    tours: {},
    coach: { dismissed: {} },
    stages: {},
    migratedFrom: [],
  };
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function normalize(value) {
  if (!isRecord(value) || value.version !== 1 || value.spine !== LEARNING_SPINE.id) {
    return null;
  }
  const progress = emptyLearningProgress();
  for (const key of ["lessons", "checks", "tours", "stages"]) {
    if (isRecord(value[key])) {
      progress[key] = { ...value[key] };
    }
  }
  if (isRecord(value.coach) && isRecord(value.coach.dismissed)) {
    progress.coach.dismissed = { ...value.coach.dismissed };
  }
  if (Array.isArray(value.migratedFrom)) {
    progress.migratedFrom = value.migratedFrom.filter((item) => typeof item === "string");
  }
  return progress;
}

function storageKeys(storage) {
  if (typeof storage.length === "number" && typeof storage.key === "function") {
    const keys = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key !== null) keys.push(key);
    }
    return keys;
  }
  // Test doubles and simple wrappers often expose their backing object.
  return isRecord(storage.data) ? Object.keys(storage.data) : [];
}

function getItem(storage, key) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function parse(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Read legacy state into a new document without touching the old keys. */
export function migrateLegacyProgress(storage) {
  const progress = emptyLearningProgress();
  if (!storage) return progress;

  const course = parse(getItem(storage, LEGACY_KEYS.course));
  if (isRecord(course)) {
    if (isRecord(course.done)) progress.lessons = { ...course.done };
    if (isRecord(course.checks)) progress.checks = { ...course.checks };
    progress.migratedFrom.push(LEGACY_KEYS.course);
  }

  const tours = parse(getItem(storage, LEGACY_KEYS.tutorials));
  if (isRecord(tours) && Object.keys(tours).length) {
    progress.tours = { ...tours };
    progress.migratedFrom.push(LEGACY_KEYS.tutorials);
  }

  for (const key of storageKeys(storage)) {
    if (key.startsWith(COACH_PREFIX) && getItem(storage, key) === "true") {
      progress.coach.dismissed[key.slice(COACH_PREFIX.length)] = true;
    }
  }
  if (Object.keys(progress.coach.dismissed).length) {
    progress.migratedFrom.push(COACH_PREFIX + "*");
  }
  return progress;
}

/** Load the unified document, migrating legacy state if it is not there yet. */
export function loadLearningProgress(storage) {
  if (!storage) return emptyLearningProgress();
  const stored = normalize(parse(getItem(storage, PROGRESS_STORAGE_KEY)));
  return stored ?? migrateLegacyProgress(storage);
}

export function saveLearningProgress(storage, progress) {
  if (!storage) return false;
  const value = normalize(progress) ?? emptyLearningProgress();
  try {
    storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Load, change and save in one step. */
export function updateLearningProgress(storage, change) {
  const progress = loadLearningProgress(storage);
  const next = change(progress) ?? progress;
  saveLearningProgress(storage, next);
  return next;
}

export function withLessonDone(progress, lessonId, done) {
  const next = { ...progress, lessons: { ...progress.lessons } };
  if (done) next.lessons[lessonId] = true;
  else delete next.lessons[lessonId];
  return next;
}

export function withCheck(progress, checkId, checked) {
  const next = { ...progress, checks: { ...progress.checks } };
  if (checked) next.checks[checkId] = true;
  else delete next.checks[checkId];
  return next;
}

export function withTourState(progress, tourName, state) {
  const next = { ...progress, tours: { ...progress.tours } };
  if (state === undefined) delete next.tours[tourName];
  else next.tours[tourName] = state;
  return next;
}

export function withCoachDismissed(progress, key, dismissed) {
  const next = {
    ...progress,
    coach: { dismissed: { ...progress.coach?.dismissed } },
  };
  if (dismissed) next.coach.dismissed[key] = true;
  else delete next.coach.dismissed[key];
  return next;
}

function withStageRecord(progress, stageNumber, change) {
  const key = String(stageNumber);
  const stages = { ...progress.stages };
  const record = { done: false, checks: {}, ...(stages[key] || {}) };
  stages[key] = change({ ...record, checks: { ...record.checks } });
  return { ...progress, stages };
}

export function withStageDone(progress, stageNumber, done) {
  return withStageRecord(progress, stageNumber, (record) => ({
    ...record,
    done: !!done,
  }));
}

export function withStageCheck(progress, stageNumber, checkId, checked) {
  return withStageRecord(progress, stageNumber, (record) => {
    const checks = { ...record.checks };
    if (checked) checks[checkId] = true;
    else delete checks[checkId];
    return { ...record, checks };
  });
}

export function isStageDone(progress, stageNumber) {
  return !!progress?.stages?.[String(stageNumber)]?.done;
}

export function isStageCheckDone(progress, stageNumber, checkId) {
  return !!progress?.stages?.[String(stageNumber)]?.checks?.[checkId];
}
