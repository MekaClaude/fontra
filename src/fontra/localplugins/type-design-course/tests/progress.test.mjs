// The shared learning progress document: migration from the three old
// surfaces, round-tripping, and the canonical spine's link to the coach KB.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  LEGACY_KEYS,
  PROGRESS_STORAGE_KEY,
  loadLearningProgress,
  saveLearningProgress,
  withStageCheck,
  withStageDone,
} from "../../_shared/progress.js";
import {
  LEARNING_SPINE,
  SPINE_SOURCE,
  stagesForLesson,
} from "../../_shared/learning-spine.js";
import {
  loadProgress,
  saveProgress,
} from "../course.js";

function makeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    get length() {
      return Object.keys(data).length;
    },
    key(index) {
      return Object.keys(data)[index] ?? null;
    },
    getItem(key) {
      return key in data ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

// ---------------------------------------------------------------- the spine

test("the learning spine matches the coach knowledge base", async () => {
  const path = new URL(`../../../../../${SPINE_SOURCE}`, import.meta.url);
  const document = JSON.parse(await readFile(path, "utf-8"));
  const sequence = document.sequences.find((seq) => seq.id === LEARNING_SPINE.id);
  assert.ok(sequence, "the canonical sequence is missing from the KB");
  assert.equal(sequence.name, LEARNING_SPINE.name);
  assert.equal(sequence.stages.length, LEARNING_SPINE.stages.length);
  for (const [index, stage] of sequence.stages.entries()) {
    const copy = LEARNING_SPINE.stages[index];
    assert.equal(copy.stage, stage.stage);
    assert.equal(copy.name, stage.name);
    assert.equal(copy.completionCriteria, stage.completion_criteria);
    const glyphs = [
      ...(stage.glyphs || []),
      ...(stage.glyphs_first || []),
      ...(stage.glyphs_second || []),
      ...(stage.glyphs_third || []),
      ...(stage.glyphs_remainder || []),
    ];
    assert.deepEqual([...copy.glyphs], glyphs, `stage ${stage.stage} glyphs`);
  }
  assert.deepEqual([...stagesForLesson("capitals.figures").map((s) => s.stage)], [7]);
});

// ------------------------------------------------------------- migration

test("legacy course, tour and coach state is migrated without deletion", () => {
  const legacyCourse = JSON.stringify({ done: { "seeing.shapes": true }, checks: { "seeing.shapes:0": true } });
  const legacyTours = JSON.stringify({ editor: "done", "first-font": { step: "welcome" } });
  const coachKey = `${LEGACY_KEYS.coachPrefix}rule.glyph.abc123`;
  const storage = makeStorage({
    [LEGACY_KEYS.course]: legacyCourse,
    [LEGACY_KEYS.tutorials]: legacyTours,
    [coachKey]: "true",
  });

  const progress = loadLearningProgress(storage);
  assert.deepEqual(progress.lessons, { "seeing.shapes": true });
  assert.deepEqual(progress.checks, { "seeing.shapes:0": true });
  assert.deepEqual(progress.tours, {
    editor: "done",
    "first-font": { step: "welcome" },
  });
  assert.deepEqual(progress.coach.dismissed, { "rule.glyph.abc123": true });
  assert.equal(storage.getItem(LEGACY_KEYS.course), legacyCourse);
  assert.equal(storage.getItem(LEGACY_KEYS.tutorials), legacyTours);
  assert.equal(storage.getItem(coachKey), "true");

  assert.equal(saveLearningProgress(storage, progress), true);
  assert.equal(loadLearningProgress(storage).spine, LEARNING_SPINE.id);
  assert.equal(storage.getItem(LEGACY_KEYS.course), legacyCourse);
});

test("a corrupted shared document falls back to legacy state", () => {
  const storage = makeStorage({
    [PROGRESS_STORAGE_KEY]: "{broken",
    [LEGACY_KEYS.course]: JSON.stringify({ done: { a: true } }),
  });
  assert.deepEqual(loadLearningProgress(storage).lessons, { a: true });
});

// ------------------------------------------------- one document, 3 surfaces

test("course progress and shared state do not overwrite each other", () => {
  const storage = makeStorage();
  assert.equal(saveProgress(storage, { done: { a: true }, checks: {} }), true);
  const withTour = loadLearningProgress(storage);
  withTour.tours.editor = "done";
  withTour.coach.dismissed.rule = true;
  saveLearningProgress(storage, withTour);

  assert.deepEqual(loadProgress(storage), { done: { a: true }, checks: {} });
  const shared = loadLearningProgress(storage);
  assert.equal(shared.tours.editor, "done");
  assert.equal(shared.coach.dismissed.rule, true);
});

test("stage state lives in the same document", () => {
  const storage = makeStorage();
  let progress = loadLearningProgress(storage);
  progress = withStageDone(progress, 1, true);
  progress = withStageCheck(progress, 1, "qa", true);
  saveLearningProgress(storage, progress);
  const loaded = loadLearningProgress(storage);
  assert.equal(loaded.stages["1"].done, true);
  assert.equal(loaded.stages["1"].checks.qa, true);
});

test("coach dismissals are written to the shared document", async () => {
  const storage = makeStorage();
  globalThis.localStorage = storage;
  try {
    const { dismiss, isDismissed } = await import(
      "../../../../../fontra-coach/src/knowledge/rule-evaluator.js"
    );
    const glyph = { path: { coordinates: [1, 2, 3, 4] } };
    assert.equal(isDismissed("rule", "A", glyph), false);
    dismiss("rule", "A", glyph);
    assert.equal(isDismissed("rule", "A", glyph), true);
    const dismissed = loadLearningProgress(storage).coach.dismissed;
    const keys = Object.keys(dismissed);
    assert.equal(keys.length, 1);
    assert.match(keys[0], /^rule\.A\./);
    assert.equal(dismissed[keys[0]], true);
  } finally {
    delete globalThis.localStorage;
  }
});
