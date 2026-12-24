import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AUTO_FEATURE_MARKER,
  applyAutoFeatures,
  generateAutoFeatures,
} from "@fontra/core/auto-features.js";
import {
  LESSONS,
  STORAGE_KEY,
  loadProgress,
  nextLesson,
  saveProgress,
} from "../course.js";
import { DEMO_FONT } from "../demo-font.js";
import {
  choiceCount,
  explainMessage,
  featureTags,
  insertCode,
  missingGlyphs,
  promisedFeatures,
} from "../fea.js";

test("feature tags are read from code, not from comments", () => {
  assert.deepEqual(
    featureTags(
      "# feature none {\nfeature liga { } liga;\nfeature ss01 {} ss01; feature liga {} liga;"
    ),
    ["liga", "ss01"]
  );
  assert.equal(choiceCount("sub A from [A.a  A.b\n A.c];"), 3);
  assert.equal(choiceCount("sub A by B;"), 1);
});

test("a snippet goes under the existing code, which stays as it is", () => {
  const existing =
    "languagesystem DFLT dflt;\n\n# mine\nfeature liga {\n  sub f i by f_i;\n} liga;\n";
  const result = insertCode(existing, "feature case {\n} case;", "Case");
  assert.ok(result.startsWith(existing.trimEnd()));
  assert.ok(result.endsWith("feature case {\n} case;\n"));
  assert.match(insertCode("", "x", "T"), /^# T \(from[^\n]+\nx\n$/);
});

test("a snippet stays above the generated part, and survives a new one", () => {
  const existing = applyAutoFeatures("# mine", "feature liga { } liga;");
  const result = insertCode(existing, "feature case { } case;", "Case");
  assert.ok(result.indexOf("feature case") < result.indexOf(AUTO_FEATURE_MARKER));
  assert.match(applyAutoFeatures(result, "feature ss01 { } ss01;"), /feature case/);
});

test("a kerning marker inside a feature is not the end of the code", () => {
  const existing = "feature kern {\n  # Automatic Code\n} kern;\n";
  assert.ok(insertCode(existing, "X", "T").startsWith(existing.trimEnd()));
});

test("languagesystem lines go to the top, once", () => {
  const snippet =
    "languagesystem DFLT dflt;\nlanguagesystem latn ROM;\nfeature locl { } locl;";
  const once = insertCode(
    "languagesystem DFLT dflt;\nfeature liga { } liga;",
    snippet,
    "T"
  );
  assert.ok(
    once.startsWith("languagesystem DFLT dflt;\nlanguagesystem latn ROM;\nfeature liga")
  );
  assert.equal(insertCode(once, snippet, "T").match(/languagesystem/g).length, 2);
});

test("messages are explained, with their line", () => {
  const code = "feature liga {\n  sub f by nope;\n} liga;";
  const from = code.indexOf("nope");
  const result = explainMessage(
    { level: "error", text: "glyph not in font", span: [from, from + 4] },
    code
  );
  assert.equal(result.line, 2);
  assert.match(result.hint, /“nope”/);
});

test("missing glyphs are listed once", () => {
  const span = (from) => ({ text: "glyph not in font", span: [from, from + 1] });
  assert.deepEqual(missingGlyphs([span(0), span(2), span(4)], "f i f"), ["f", "i"]);
});

test("glyph names promise the same features as the app's generator", () => {
  const { glyphMap } = DEMO_FONT;
  const ours = [...promisedFeatures(Object.keys(glyphMap)).keys()].sort();
  assert.deepEqual(ours, featureTags(generateAutoFeatures(glyphMap)).sort());
});

test("progress survives a reload, and bad data does no harm", () => {
  const data = {};
  const storage = {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => (data[key] = value),
  };
  const progress = loadProgress(storage);
  assert.equal(nextLesson(progress), LESSONS[0]);
  progress.done[LESSONS[0].id] = true;
  assert.ok(saveProgress(storage, progress));
  assert.equal(nextLesson(loadProgress(storage)), LESSONS[1]);
  data[STORAGE_KEY] = "{broken";
  assert.deepEqual(loadProgress(storage).done, {});
  assert.equal(saveProgress(null, progress), false);
});
