import assert from "node:assert/strict";
import { test } from "node:test";

import {
  LESSONS,
  STORAGE_KEY,
  exerciseLetters,
  loadProgress,
  saveProgress,
} from "../course.js";
import { checkExercise, createLab } from "../lab.js";
import { AXES, AXIS_NAMES, LETTERS, settingsOf } from "../stroke.js";
import { core } from "./core.mjs";

const lab = createLab(core);

test("lessons are complete, in the order of the course, with unique ids", () => {
  assert.equal(new Set(LESSONS.map(({ id }) => id)).size, LESSONS.length);
  for (const lesson of LESSONS) {
    assert.ok(lesson.id.startsWith(`${lesson.unit.id}.`), lesson.id);
    for (const key of [
      "title",
      "goal",
      "ideas",
      "scene",
      "note",
      "howto",
      "mistakes",
    ]) {
      assert.ok(lesson[key], `${lesson.id}: ${key}`);
    }
    assert.ok(lesson.at >= 0 && lesson.at < 1049, `${lesson.id}: inside the video`);
    assert.ok(!!lesson.exercise !== !!lesson.quiz, `${lesson.id}: exercise or quiz`);
    if (lesson.quiz) {
      assert.equal(lesson.quiz.options.filter((o) => o.correct).length, 1, lesson.id);
    }
    for (const axis of [
      ...(lesson.scene.axes || []),
      ...(lesson.exercise?.axes || []),
    ]) {
      assert.ok(AXIS_NAMES.includes(axis), `${lesson.id}: ${axis}`);
    }
    for (const { action } of lesson.howto) {
      if (action)
        assert.match(
          action,
          /^(text:.+|fontinfo:axes-panel|workshop:[fontra]|add|myfont)$/
        );
    }
  }
});

for (const lesson of LESSONS.filter(({ exercise }) => exercise)) {
  test(`${lesson.id}: the solution passes, the start does not`, () => {
    const { exercise } = lesson;
    const { start, target } = exerciseLetters(exercise);
    assert.ok(checkExercise(lab, target, exercise, target).passed);
    assert.ok(!checkExercise(lab, start, exercise, target).passed);
    // Everything the solution changes must have a slider, within its range.
    for (const settings of Object.values(exercise.solution)) {
      for (const [name, value] of Object.entries(settings)) {
        const axis = AXES.find((a) => a.name === name);
        assert.ok(exercise.axes.includes(name), name);
        assert.ok(value >= axis.minValue && value <= axis.maxValue, name);
      }
    }
    // An exercise about a real letter ends at that letter.
    if (LETTERS[exercise.letter]) {
      assert.deepEqual(
        target.strokes.map((s) => (s.bar ? null : settingsOf(s))),
        LETTERS[exercise.letter].strokes.map((s) => (s.bar ? null : settingsOf(s)))
      );
    }
  });
}

test("the o exercise cannot be passed by making everything thin", () => {
  const { exercise } = LESSONS.find(({ id }) => id === "letters.o");
  const { target } = exerciseLetters(exercise);
  for (const placed of target.strokes) {
    Object.assign(placed.set, { weight_left: 10, weight_right: 10 });
  }
  const { passed, missed } = checkExercise(lab, target, exercise, target);
  assert.ok(!passed && missed);
});

test("progress survives saving, and damaged progress is ignored", () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  const progress = loadProgress(storage);
  progress.done["idea.stroke"] = true;
  progress.drafts.o = [{ weight_left: 70 }, {}];
  progress.last = "stroke.stem";
  assert.ok(saveProgress(storage, progress));
  assert.deepEqual(loadProgress(storage), progress);

  store.set(STORAGE_KEY, "{broken");
  assert.deepEqual(loadProgress(storage), { done: {}, drafts: {}, last: null });
  store.set(
    STORAGE_KEY,
    JSON.stringify({
      done: [],
      drafts: { o: [{ weight_left: "x", nope: 1 }, null], n: [1] },
      last: "gone",
    })
  );
  assert.deepEqual(loadProgress(storage), {
    done: {},
    drafts: { o: [{}, {}] },
    last: null,
  });
});
