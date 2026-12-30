// The guided spine: preset → design → automation → QA → export.
//
// This is not a third learning model. Every step is anchored to a stage of
// the coach's workflow-sequences.json and ends in either a lesson in this
// course or a real workflow action. The config produced here is the same
// config `fontra-workflow` reads, so what a lesson says to run is what runs.

import { LEARNING_SPINE, getStage } from "../_shared/learning-spine.js";
import { isStageCheckDone, withStageCheck } from "../_shared/progress.js";
import { translate } from "./texts.js";

export const LATIN_TEXT_PRESET = Object.freeze({
  id: "latin-text",
  name: translate("Latin text family"),
  spine: LEARNING_SPINE.id,
  steps: Object.freeze([
    Object.freeze({
      id: "preset",
      stage: 1,
      kind: "preset",
      lessonIds: Object.freeze(["idea.axes", "idea.designspace"]),
      title: translate("Choose the preset"),
      detail: translate(
        "Start a Latin text family. The preset fixes the axes, the glyph set and the order of the work."
      ),
    }),
    Object.freeze({
      id: "design",
      stage: 1,
      kind: "design",
      lessonIds: Object.freeze(["lowercase.foundations", "lowercase.agbdpq"]),
      title: translate("Draw o, n, then the DNA letters"),
      detail: translate(
        "Set the counter and stem rhythm first; the rest of the lowercase derives from those shapes."
      ),
    }),
    Object.freeze({
      id: "automation",
      stage: 2,
      kind: "automation",
      lessonIds: Object.freeze(["family.interpolation"]),
      title: translate("Run the automation steps"),
      detail: translate(
        "Suggest components, position diacritics from real anchors, then let smart-compose record suggestions for variable glyphs. Nothing is applied without review."
      ),
      filters: Object.freeze([
        "suggest-components",
        "auto-position-diacritics",
        "smart-compose-glyphs",
      ]),
    }),
    Object.freeze({
      id: "qa",
      stage: 5,
      kind: "qa",
      lessonIds: Object.freeze(["proofing.what", "proofing.contents"]),
      title: translate("Pass the QA gate"),
      detail: translate(
        "Checksums, a TTX round trip and Font Bakery must pass before anything ships."
      ),
      outputs: Object.freeze(["qa-check"]),
    }),
    Object.freeze({
      id: "export",
      stage: 7,
      kind: "export",
      lessonIds: Object.freeze(["shipping.production", "shipping.release"]),
      title: translate("Export the family"),
      detail: translate(
        "Static TTF/OTF, a variable TTF, WOFF2 files and the editable sources, built with fontmake/ufo2ft."
      ),
      outputs: Object.freeze(["fontmake-build"]),
    }),
  ]),
});

/** The filters of the preset's automation step, in the order they run. */
export function automationFilters(preset = LATIN_TEXT_PRESET) {
  return preset.steps.find((step) => step.kind === "automation")?.filters || [];
}

// Per-filter settings the workflow needs beyond the action name.
const FILTER_OPTIONS = Object.freeze({
  "auto-position-diacritics": Object.freeze({ use_anchors: true }),
});

/**
 * A workflow config that matches the action names registered in this fork.
 *
 * The export step has no `source`: it builds the font as the automation
 * filters left it, so what the lesson calls "run the automation" is what
 * ends up in the binaries. The QA gate then checks every file of the bundle.
 */
export function buildWorkflowConfig(
  preset = LATIN_TEXT_PRESET,
  { source = "{source}", familyName = null } = {}
) {
  const exportStep = {
    output: "fontmake-build",
    destination: "bundle",
    includeSource: true,
  };
  if (familyName) {
    exportStep.familyName = familyName;
  }
  return {
    steps: [
      { input: "fontra-read", source },
      ...automationFilters(preset).map((filter) => ({
        filter,
        ...(FILTER_OPTIONS[filter] || {}),
      })),
      exportStep,
      {
        output: "qa-check",
        files: [
          "bundle/static/*.ttf",
          "bundle/static/*.otf",
          "bundle/variable/*.ttf",
          "bundle/woff2/*.woff2",
        ],
        reportDir: "qa-reports",
      },
    ],
  };
}

/** The workflow config as the text of a workflow.json file. */
export function workflowConfigText(preset = LATIN_TEXT_PRESET, options = {}) {
  return JSON.stringify(buildWorkflowConfig(preset, options), null, 2) + "\n";
}

function shellQuote(value) {
  const text = String(value);
  return /^[A-Za-z0-9._\/:@%+=-]+$/.test(text)
    ? text
    : `'${text.replace(/'/g, "'\\''")}'`;
}

export function workflowCommand({
  configFile = "workflow.json",
  outputDir = "build",
  source = "MyFont.fontra",
} = {}) {
  return [
    "fontra-workflow",
    `--output-dir ${shellQuote(outputDir)}`,
    `--substitute ${shellQuote(`source:${source}`)}`,
    shellQuote(configFile),
  ].join(" ");
}

/**
 * The lessons of the course that teach a step: its own list when it has one
 * (the QA and export steps are taught by the proofing and shipping lessons,
 * not by the glyphs of their spine stage), else its spine stage's lessons.
 */
export function lessonIdsForStep(step) {
  return step.lessonIds || getStage(step.stage)?.lessonIds || [];
}

export function studioProgress(progress, preset = LATIN_TEXT_PRESET) {
  const steps = preset.steps.map((step) => ({
    step,
    stage: getStage(step.stage),
    done: isStageCheckDone(progress, step.stage, `studio:${step.id}`),
  }));
  const done = steps.filter((entry) => entry.done).length;
  return {
    done,
    total: steps.length,
    percent: steps.length ? Math.round((done / steps.length) * 100) : 0,
    steps,
  };
}

export function markStudioStep(progress, step, done) {
  return withStageCheck(progress, step.stage, `studio:${step.id}`, done);
}
