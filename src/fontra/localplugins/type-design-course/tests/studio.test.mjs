// The guided spine is data plus a workflow config; both can be checked
// without a browser.

import { test } from "node:test";
import assert from "node:assert/strict";

import { LEARNING_SPINE } from "../../_shared/learning-spine.js";
import { emptyLearningProgress } from "../../_shared/progress.js";
import {
  LATIN_TEXT_PRESET,
  automationFilters,
  buildWorkflowConfig,
  lessonIdsForStep,
  markStudioStep,
  studioProgress,
  workflowCommand,
  workflowConfigText,
} from "../studio.js";

test("the preset follows the guided order and the canonical spine", () => {
  assert.deepEqual(
    LATIN_TEXT_PRESET.steps.map((step) => step.kind),
    ["preset", "design", "automation", "qa", "export"]
  );
  assert.equal(LATIN_TEXT_PRESET.spine, LEARNING_SPINE.id);
  for (const step of LATIN_TEXT_PRESET.steps) {
    assert.ok(
      LEARNING_SPINE.stages.some((stage) => stage.stage === step.stage),
      `stage ${step.stage} is not on the spine`
    );
  }
});

test("the generated workflow uses the fork's registered actions", () => {
  const config = buildWorkflowConfig();
  const steps = config.steps;
  assert.deepEqual(
    steps.map((step) => Object.keys(step)[0]),
    ["input", "filter", "filter", "filter", "output", "output"]
  );
  assert.equal(steps[0].input, "fontra-read");
  assert.deepEqual(
    steps.slice(1, 4).map((step) => step.filter),
    ["suggest-components", "auto-position-diacritics", "smart-compose-glyphs"]
  );
  assert.equal(steps[4].output, "fontmake-build");
  assert.equal(steps[5].output, "qa-check");
  assert.ok(steps[5].files.some((pattern) => pattern.startsWith("bundle/variable/")));
  assert.ok(steps[5].files.some((pattern) => pattern.startsWith("bundle/woff2/")));
});

test("the command and progress document agree", () => {
  const command = workflowCommand({ source: "A.fontra" });
  assert.match(command, /^fontra-workflow /);
  assert.match(command, /--substitute source:A\.fontra/);
  assert.match(command, /workflow\.json$/);

  let progress = emptyLearningProgress();
  assert.equal(studioProgress(progress).done, 0);
  const first = LATIN_TEXT_PRESET.steps[0];
  progress = markStudioStep(progress, first, true);
  const state = studioProgress(progress);
  assert.equal(state.done, 1);
  assert.equal(state.total, 5);
  assert.equal(state.steps[0].done, true);
  assert.equal(state.steps[1].done, false);
});

test("the export builds the automated font, not a designspace on disk", () => {
  const steps = buildWorkflowConfig().steps;
  const exportStep = steps.find((step) => step.output === "fontmake-build");
  assert.equal(exportStep.source, undefined);
  assert.equal(exportStep.familyName, undefined);
  const named = buildWorkflowConfig(LATIN_TEXT_PRESET, { familyName: "Demo" });
  assert.equal(
    named.steps.find((step) => step.output === "fontmake-build").familyName,
    "Demo"
  );
});

test("the filters come from the preset", () => {
  const filters = buildWorkflowConfig()
    .steps.filter((step) => step.filter)
    .map((step) => step.filter);
  assert.deepEqual(filters, [...automationFilters()]);
});

test("the config text is the config, as JSON", () => {
  const text = workflowConfigText(LATIN_TEXT_PRESET, { source: "A.fontra" });
  assert.ok(text.endsWith("\n"));
  assert.deepEqual(
    JSON.parse(text),
    buildWorkflowConfig(LATIN_TEXT_PRESET, { source: "A.fontra" })
  );
});

test("the command quotes paths with spaces", () => {
  const command = workflowCommand({ source: "My Font.fontra" });
  assert.match(command, /--substitute 'source:My Font\.fontra'/);
});

test("every step links to lessons through its spine stage", () => {
  for (const step of LATIN_TEXT_PRESET.steps) {
    assert.ok(Array.isArray(lessonIdsForStep(step)));
  }
  assert.ok(lessonIdsForStep(LATIN_TEXT_PRESET.steps[0]).length > 0);
});

test("every lesson a step links to is in the course", async () => {
  const { readFileSync } = await import("node:fs");
  const course = JSON.parse(
    readFileSync(new URL("../data/course.json", import.meta.url), "utf-8")
  );
  const ids = new Set(course.phases.flatMap((phase) => phase.lessons.map((l) => l.id)));
  for (const step of LATIN_TEXT_PRESET.steps) {
    for (const lessonId of lessonIdsForStep(step)) {
      assert.ok(ids.has(lessonId), `${step.id} links to unknown lesson ${lessonId}`);
    }
  }
});
