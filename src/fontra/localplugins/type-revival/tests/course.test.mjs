import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import {
  LESSONS,
  STORAGE_KEY,
  isRightChoice,
  isRightNumber,
  loadProgress,
  neighbours,
  nextLesson,
  saveProgress,
} from "../course.js";
import { SOURCES } from "../data/lessons.js";
import {
  ALPHABETS,
  DATE_LINE,
  TEXT_PAGE,
  findLetter,
  lettersOf,
} from "../data/samples.js";
import { FIELDS, checkFont, fileAsText, sharedNames } from "../file.js";
import { makeTranslate, typesetFrench } from "../i18n.js";
import { KINDS, spacingErrors } from "../scenes.js";

const makeStorage = (value = null) => ({
  value,
  getItem() {
    return this.value;
  },
  setItem(key, text) {
    assert.equal(key, STORAGE_KEY);
    this.value = text;
  },
});

/** Every L(en, fr) in a value. */
function* textsIn(value) {
  if (value && typeof value === "object") {
    if (typeof value.en === "string") yield value;
    else for (const item of Object.values(value)) yield* textsIn(item);
  }
}

test("lessons are complete", () => {
  assert.equal(LESSONS.length, 16);
  assert.equal(new Set(LESSONS.map(({ id }) => id)).size, LESSONS.length);
  for (const lesson of LESSONS) {
    assert.ok(lesson.id.startsWith(`${lesson.unit.id}.`), lesson.id);
    for (const key of ["title", "goal", "ideas", "howto", "mistakes", "basedOn"]) {
      assert.ok(lesson[key], `${lesson.id}: ${key}`);
    }
    assert.ok(!!lesson.exercise !== !!lesson.quiz, `${lesson.id}: exercise or quiz`);
    if (lesson.quiz) {
      assert.equal(lesson.quiz.options.filter((o) => o.correct).length, 1, lesson.id);
      for (const option of lesson.quiz.options) assert.ok(option.why, lesson.id);
    } else {
      assert.ok(KINDS.exercises.includes(lesson.exercise.kind), lesson.id);
    }
    if (lesson.scene) assert.ok(KINDS.scenes.includes(lesson.scene.kind), lesson.id);
    if (lesson.scene?.kind === "sheet") {
      assert.ok(KINDS.sheets.includes(lesson.scene.which), lesson.id);
    }
    for (const source of lesson.basedOn)
      assert.ok(SOURCES[source], `${lesson.id}: ${source}`);
    for (const { action } of lesson.howto) {
      if (!action) continue;
      assert.match(
        action,
        /^(table|images|file|parts|text:[^]+|fontinfo:(font-info|sources)-panel|stage:[a-z-]+|opentype:[a-z.]+|panel:(shape-coach|reference-font))$/
      );
    }
  }
});

test("links to the other courses lead somewhere", async () => {
  const { readFileSync } = await import("node:fs");
  const stages = readFileSync(
    new URL("../../sketch-to-release/data/path.json", import.meta.url),
    "utf8"
  );
  const { LESSONS: features } = await import("../../opentype-course/course.js");
  for (const { action } of LESSONS.flatMap(({ howto }) => howto)) {
    const [kind, id] = (action || "").split(":");
    if (kind === "stage") assert.ok(stages.includes(`"id": "${id}"`), id);
    if (kind === "opentype")
      assert.ok(
        features.some((l) => l.id === id),
        id
      );
  }
});

test("every text is there in both languages", () => {
  let count = 0;
  for (const { en, fr } of textsIn([LESSONS, SOURCES, FIELDS])) {
    count++;
    assert.ok(en.trim() && fr.trim(), en);
    assert.deepEqual(en.match(/%\d/g)?.sort(), fr.match(/%\d/g)?.sort(), en);
    assert.doesNotMatch(en + fr, / — | -> |→/, "no long dashes or arrows");
  }
  assert.ok(count > 200);
});

test("translating", () => {
  const text = { en: "%0 of %1", fr: "l'état : %0 sur %1 ?" };
  assert.equal(makeTranslate("en")(text, 1, 2), "1 of 2");
  assert.equal(makeTranslate("fr")(text, 1, 2), "l’état\u00a0: 1 sur 2\u202f?");
  assert.equal(makeTranslate("nl")(text, 1), "1 of %1");
  assert.equal(makeTranslate(undefined)(text, 1, 2), "1 of 2");
  assert.equal(
    makeTranslate("fr").number(4.25),
    "4,3".replace("3", (4.25).toFixed(1)[2])
  );
  assert.equal(typesetFrench("« a »"), "«\u202fa\u202f»");
});

test("progress and notes survive a reload, and damage", () => {
  const storage = makeStorage();
  const progress = loadProgress(storage);
  assert.equal(nextLesson(progress).id, LESSONS[0].id);
  progress.done[LESSONS[0].id] = true;
  progress.last = LESSONS[0].id;
  progress.files["my font"] = { maker: "Caslon" };
  assert.ok(saveProgress(storage, progress));
  const again = loadProgress(storage);
  assert.deepEqual(again, progress);
  assert.equal(nextLesson(again).id, LESSONS[1].id);
  for (const damaged of ["{", "[]", '{"done":3,"files":{"a":4},"last":"x"}']) {
    const { done, last } = loadProgress(makeStorage(damaged));
    assert.deepEqual([done, last], [{}, null]);
  }
  assert.equal(neighbours(LESSONS[0].id).previous, undefined);
  assert.equal(neighbours(LESSONS.at(-1).id).next, undefined);
});

test("exercises have the answer they say", () => {
  const find = (kind) =>
    LESSONS.find(({ exercise }) => exercise?.kind === kind).exercise;
  const number = find("number");
  const [{ xHeight, capHeight }] = ALPHABETS;
  assert.ok(isRightNumber(number, String((430 / xHeight) * capHeight)));
  assert.ok(isRightNumber(number, " 659,7 "));
  assert.ok(!isRightNumber(number, "") && !isRightNumber(number, "430"));

  const missing = find("missing");
  assert.ok(isRightChoice(missing, [...missing.answer].reverse()));
  assert.ok(!isRightChoice(missing, missing.options));
  const shown = new Set(lettersOf(ALPHABETS[0]));
  assert.deepEqual(
    missing.options.filter((char) => !shown.has(char)),
    missing.answer
  );

  assert.ok(TEXT_PAGE.prints.a[find("print").answer]);
  assert.deepEqual(spacingErrors([1, 1]), [0, 0]);
});

test("the pages are there, with every letter inside them", () => {
  for (const { file } of [...ALPHABETS, TEXT_PAGE, DATE_LINE]) {
    assert.ok(existsSync(new URL(`../images/${file}`, import.meta.url)), file);
  }
  for (const alphabet of ALPHABETS) {
    for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz&ſ") {
      const { box } = findLetter(alphabet, char);
      assert.ok(
        box.xMin >= 0 && box.xMax <= alphabet.width && box.xMin < box.xMax,
        char
      );
      assert.ok(
        box.yMin >= 0 && box.yMax <= alphabet.height && box.yMin < box.yMax,
        char
      );
    }
  }
});

const letter = (more = {}) => ({
  drawn: true,
  hasImage: true,
  missingExtremes: false,
  ...more,
});
const statuses = (font, file) =>
  Object.fromEntries(
    checkFont(font, file).map(({ status, label }) => [label.en, status])
  );

test("checks of the open font", () => {
  const empty = statuses({ chars: {}, info: {} }, {});
  assert.ok(Object.values(empty).every((status) => status === "todo"));

  const file = Object.fromEntries(FIELDS.map(({ id }) => [id, "x"]));
  const info = {
    familyName: "Foxglove",
    designer: "a",
    copyright: "b",
    licenseDescription: "c",
  };
  const done = statuses({ chars: { n: letter() }, info }, file);
  assert.ok(Object.values(done).every((status) => status === "pass"));

  const mixed = statuses(
    {
      chars: {
        n: letter({ drawn: false }),
        o: letter({ hasImage: false, missingExtremes: true }),
      },
      info: { ...info, familyName: "New Caslon" },
    },
    { ...file, maker: "William Caslon, London" }
  );
  assert.equal(mixed.Drawing, "todo");
  assert.equal(mixed["Extreme points"], "look");
  assert.equal(mixed["Without a source"], "look");
  assert.equal(mixed.Name, "look");
});

test("names that come from the source", () => {
  assert.deepEqual(sharedNames("Garamónd Neue", "Claude Garamond, Paris"), [
    "garamond",
  ]);
  assert.deepEqual(
    sharedNames("London Roman", "Romain, corps Double Pica", "Caslon, London"),
    []
  );
});

test("the file as text", () => {
  const text = fileAsText(makeTranslate("fr"), { maker: "Caslon" }, "Foxglove");
  assert.match(text, /^# Dossier de revival – Foxglove\n/);
  assert.match(text, /## Graveur ou fonderie\n\nCaslon\n/);
});
