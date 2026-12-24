// Every example and every solution goes through the compiler and the shaper
// that the editor itself uses.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as shaperController from "@fontra/core/shaper-controller.js";
import * as shaper from "@fontra/core/shaper.js";
import { LESSONS } from "../course.js";
import { FEATURE_GROUPS, FEATURES } from "../data/features.js";
import { DEMO_FONT } from "../demo-font.js";
import { featureTags } from "../fea.js";
import { createLab } from "../lab.js";

const lab = createLab({ shaperController, shaper });

const names = (glyphs) => glyphs.map((glyph) => glyph.name).join(" ");

test("lessons are complete and have unique ids", () => {
  assert.equal(new Set(LESSONS.map(({ id }) => id)).size, LESSONS.length);
  for (const lesson of LESSONS) {
    assert.ok(lesson.id.startsWith(`${lesson.unit.id}.`), lesson.id);
    for (const key of ["title", "goal", "ideas", "example", "howto", "mistakes"]) {
      assert.ok(lesson[key]?.length || lesson[key]?.code, `${lesson.id}: ${key}`);
    }
    assert.ok(!!lesson.exercise !== !!lesson.quiz, `${lesson.id}: exercise or quiz`);
    if (lesson.quiz) {
      assert.equal(lesson.quiz.options.filter((o) => o.correct).length, 1, lesson.id);
    }
  }
});

for (const lesson of LESSONS) {
  test(`${lesson.id}: the example works, and its feature does something`, async () => {
    const { code, text, on, language } = lesson.example;
    const { messages, shape } = await lab.compile(DEMO_FONT, code);
    assert.deepEqual(messages, []);
    const off = Object.fromEntries(featureTags(code).map((tag) => [tag, 0]));
    const before = await shape(text, off);
    const after = await shape(text, { ...off, ...on }, language);
    assert.notDeepEqual(after, before);
    for (const glyph of [...before, ...after]) {
      assert.notEqual(glyph.name, ".notdef", `${text}: ${names(after)}`);
      assert.ok(glyph.drawing, glyph.name);
    }
    for (const tag of featureTags(code)) assert.ok(tag in on, `${tag} has no setting`);
  });

  if (lesson.exercise) {
    const { start, solution, tests, contains } = lesson.exercise;
    test(`${lesson.id}: the solution passes, and the start does not`, async () => {
      const good = await lab.check(DEMO_FONT, solution, tests);
      assert.deepEqual(good.messages, []);
      assert.ok(
        good.passed,
        good.results
          .map((r) =>
            r.glyphs.map((g) => `${g.name} ${g.xAdvance} ${g.xOffset} ${g.yOffset}`)
          )
          .join(" | ")
      );
      assert.ok(!(await lab.check(DEMO_FONT, start, tests)).passed);
      if (contains) assert.match(solution, new RegExp(contains.pattern));
    });
  }
}

test("what the lessons claim about order and length", async () => {
  const word = async (id, change = (code) => code) => {
    const { example } = LESSONS.find((lesson) => lesson.id === id);
    const { shape } = await lab.compile(DEMO_FONT, change(example.code));
    return names(await shape(example.text, example.on, example.language));
  };
  assert.match(await word("letters.liga"), /^o f_f_i c e/);
  assert.equal(await word("ship.order"), "f_i n.sc a.sc l.sc");
  const swapped = (code) => code.split("\n\n").reverse().join("\n\n");
  assert.equal(await word("ship.order", swapped), "f.sc i.sc n.sc a.sc l.sc");
  assert.equal(
    await word("figures.frac"),
    "one.numr fraction two.dnom space one.numr three.numr fraction two.dnom four.dnom"
  );
  assert.equal(
    await word("context.calt"),
    "a t colon space one zero colon.case three zero"
  );
  assert.equal(await word("letters.salt"), "A.alt space R o s e");
  assert.equal(await word("languages.locl"), "o r a scommaaccent");
});

test("broken code gives messages and no shaper", async () => {
  const { messages, shape } = await lab.compile(
    DEMO_FONT,
    "feature liga { sub f by nope; } liga;"
  );
  assert.equal(shape, null);
  assert.equal(messages.length, 1);
});

test("the reference points to real lessons and groups", () => {
  const ids = new Set(LESSONS.map(({ id }) => id));
  assert.equal(new Set(FEATURES.map(({ tag }) => tag)).size, FEATURES.length);
  for (const feature of FEATURES) {
    assert.ok(ids.has(feature.lesson), feature.tag);
    assert.ok(FEATURE_GROUPS.includes(feature.group), feature.tag);
  }
});
