import { expect } from "chai";
import { readdirSync, readFileSync } from "node:fs";
import { FEATURE_GUIDE } from "../src/feature-guide-data.js";
import {
  FEATURE_TUTORIALS,
  readTutorialProgress,
  resumeStep,
  setPendingTutorial,
  takePendingTutorial,
  writeTutorialProgress,
} from "../src/feature-tutorials.js";
import {
  DONE_CONDITIONS,
  asList,
  isStepDone,
  snapshotForStep,
} from "../src/mini-tutorial-steps.js";

const srcURL = new URL("../src/", import.meta.url);
const pluginsURL = new URL("../../../src/fontra/localplugins/", import.meta.url);

class FakeStorage {
  items = {};
  getItem(key) {
    return this.items[key] ?? null;
  }
  setItem(key, value) {
    this.items[key] = value;
  }
  removeItem(key) {
    delete this.items[key];
  }
}

// The identifiers and layers that exist in the editor's and the plug-ins' code,
// so that a renamed panel or tool does not silently break a tutorial.
function readSources() {
  const sources = readdirSync(srcURL)
    .filter((name) => /^(panel|edit-tools|visualization)-.*\.js$/.test(name))
    .map((name) => readFileSync(new URL(name, srcURL), "utf-8"));
  for (const name of readdirSync(pluginsURL, { recursive: true })) {
    if (/panel\.js$/.test(name) && !name.includes("node_modules")) {
      sources.push(
        readFileSync(new URL(name.replaceAll("\\", "/"), pluginsURL), "utf-8")
      );
    }
  }
  return sources.join("\n");
}

const steps = Object.entries(FEATURE_TUTORIALS).flatMap(([id, tutorial]) =>
  tutorial.steps.map((step, index) => ({ name: `${id} step ${index + 1}`, step }))
);

describe("feature guide data", () => {
  const ids = FEATURE_GUIDE.map((entry) => entry.id);

  it("has unique ids", () => {
    expect(new Set(ids).size).to.equal(ids.length);
  });

  it("has a date for every new entry", () => {
    for (const entry of FEATURE_GUIDE.filter((entry) => entry.status === "new")) {
      expect(entry.since, entry.id).to.match(/^\d{4}-\d\d-\d\d$/);
    }
  });

  it("relates to entries that exist", () => {
    for (const entry of FEATURE_GUIDE) {
      for (const id of entry.related || []) {
        expect(ids, entry.id).to.include(id);
      }
    }
  });

  it("has an entry for every tutorial", () => {
    for (const id of Object.keys(FEATURE_TUTORIALS)) {
      expect(ids).to.include(id);
    }
  });
});

describe("feature tutorials", () => {
  const sources = readSources();
  const expectIdentifier = (id, name) =>
    expect(sources.includes(`"${id}"`), `${name}: ${id}`).to.equal(true);

  it("are short and complete", () => {
    for (const [id, tutorial] of Object.entries(FEATURE_TUTORIALS)) {
      expect(tutorial.goal, id).to.be.a("string").and.not.equal("");
      expect(tutorial.minutes, id).to.be.within(1, 5);
      expect(tutorial.steps.length, id).to.be.within(2, 6);
    }
  });

  it("use known conditions", () => {
    for (const { name, step } of steps) {
      expect(step.text, name).to.be.a("string").and.not.equal("");
      for (const key of Object.keys(step.done || {})) {
        expect(DONE_CONDITIONS, name).to.include(key);
      }
    }
  });

  it("point at panels, tools and layers that exist", () => {
    for (const { name, step } of steps) {
      for (const where of [step.target, step.done]) {
        for (const key of ["panel", "tool", "layer"]) {
          for (const id of where?.[key] ? asList(where[key]) : []) {
            expectIdentifier(id, name);
          }
        }
      }
    }
    for (const [id, { requires }] of Object.entries(FEATURE_TUTORIALS)) {
      for (const panel of requires ? asList(requires) : []) {
        expectIdentifier(panel, id);
      }
    }
  });

  it("point at buttons that exist", () => {
    const studio = readFileSync(new URL("studio.js", srcURL), "utf-8");
    for (const { name, step } of steps) {
      if (step.target?.selector) {
        const className = step.target.selector.replace(/^\./, "");
        expect(studio.includes(`"${className}"`), `${name}: ${className}`).to.equal(
          true
        );
      }
    }
  });
});

describe("tutorial progress", () => {
  it("resumes an unfinished tutorial and restarts a finished one", () => {
    const storage = new FakeStorage();
    expect(resumeStep("sketch-layer", storage)).to.equal(0);
    writeTutorialProgress("sketch-layer", { step: 2 }, storage);
    expect(resumeStep("sketch-layer", storage)).to.equal(2);
    writeTutorialProgress("sketch-layer", { done: true }, storage);
    expect(resumeStep("sketch-layer", storage)).to.equal(0);
  });

  it("survives damaged or outdated data", () => {
    const storage = new FakeStorage();
    storage.setItem("fontra.mini-tutorials.v1", "{oops");
    expect(readTutorialProgress(storage)).to.deep.equal({});
    writeTutorialProgress("sketch-layer", { step: 99 }, storage);
    expect(resumeStep("sketch-layer", storage)).to.equal(0);
  });

  it("hands a pending tutorial over once, and not when it is old", () => {
    const storage = new FakeStorage();
    setPendingTutorial("sketch-layer", storage, 1000);
    expect(takePendingTutorial(storage, 2000)).to.equal("sketch-layer");
    expect(takePendingTutorial(storage, 2000)).to.equal(undefined);
    setPendingTutorial("sketch-layer", storage, 1000);
    expect(takePendingTutorial(storage, 1000 + 31 * 60 * 1000)).to.equal(undefined);
  });
});

describe("isStepDone", () => {
  const makeState = (changes = {}) => ({
    isPanelOpen: (panel) => asList(panel).includes("settings"),
    tool: "pen-tool-cubic",
    settings: { selection: new Set(), selectedGlyph: null, text: "abc" },
    layers: { "fontra.speedpunk": true },
    editCount: 3,
    ...changes,
  });
  const check = (done, before, after = before) =>
    isStepDone({ done }, after, snapshotForStep({ done }, before));

  it("never ticks off a step without a condition", () => {
    expect(isStepDone({}, makeState(), {})).to.equal(false);
  });

  it("looks at panels, tools and layers", () => {
    const state = makeState();
    expect(check({ panel: "settings" }, state)).to.equal(true);
    expect(check({ panel: "glyph-note" }, state)).to.equal(false);
    expect(check({ tool: ["pen-tool-quad", "pen-tool-cubic"] }, state)).to.equal(true);
    expect(check({ tool: "hand-tool" }, state)).to.equal(false);
    expect(check({ layer: "fontra.speedpunk" }, state)).to.equal(true);
    expect(check({ layer: "fontra.outline.check" }, state)).to.equal(false);
  });

  it("looks at the glyph", () => {
    const editing = makeState({
      settings: { selection: new Set(["point/1"]), selectedGlyph: { isEditing: true } },
    });
    expect(check({ editing: true }, makeState())).to.equal(false);
    expect(check({ editing: true }, editing)).to.equal(true);
    expect(check({ selection: true }, makeState())).to.equal(false);
    expect(check({ selection: true }, editing)).to.equal(true);
  });

  it("waits for a change during the step", () => {
    const before = makeState();
    expect(check({ edited: 1 }, before)).to.equal(false);
    expect(check({ edited: 1 }, before, makeState({ editCount: 4 }))).to.equal(true);
    expect(check({ edited: 3 }, before, makeState({ editCount: 5 }))).to.equal(false);
    expect(check({ edited: 3 }, before, makeState({ editCount: 6 }))).to.equal(true);
    expect(check({ changed: "text" }, before)).to.equal(false);
    const after = makeState({ settings: { text: "abcd" } });
    expect(check({ changed: "text" }, before, after)).to.equal(true);
  });
});
