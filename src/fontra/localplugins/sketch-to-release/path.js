// path.js — the data layer: the stages, the library, and what the learner
// has done. No DOM here, so all of it runs under plain Node in the tests.

import { CHECK_TYPES } from "./checks.js";
import { translate } from "./texts.js";

export const STORAGE_KEY = "fontra.sketch-to-release.v1";

export const BRIEF_FIELDS = Object.freeze([
  ["name", translate("Working name")],
  ["use", translate("What it is for, and at what size")],
  ["idea", translate("The one idea, in a sentence")],
  ["reference", translate("What it starts from (a sign, a book, your hand…)")],
  ["not", translate("What it will not be")],
]);

/** The problems in the two documents, as a list of sentences. */
export function validatePath(path, library) {
  const errors = [];
  const resourceIds = new Set();
  for (const item of library?.resources || []) {
    if (resourceIds.has(item.id)) errors.push(`Duplicate resource "${item.id}".`);
    resourceIds.add(item.id);
    for (const key of ["title", "by", "kind", "cost", "why"]) {
      if (!item[key]) errors.push(`Resource "${item.id}" has no ${key}.`);
    }
    if (!/^https?:\/\//.test(item.url || "")) {
      errors.push(`Resource "${item.id}" has no web address.`);
    }
  }
  if (!path?.stages?.length) errors.push("The path has no stages.");
  const stageIds = new Set();
  for (const stage of path?.stages || []) {
    if (stageIds.has(stage.id)) errors.push(`Duplicate stage "${stage.id}".`);
    stageIds.add(stage.id);
    for (const key of ["title", "goal", "result", "ideas", "steps", "selfChecks"]) {
      if (!stage[key]?.length) errors.push(`Stage "${stage.id}" has no ${key}.`);
    }
    for (const check of stage.checks || []) {
      if (!CHECK_TYPES.includes(check.type)) {
        errors.push(`Stage "${stage.id}" uses an unknown check "${check.type}".`);
      }
    }
    for (const id of stage.library || []) {
      if (!resourceIds.has(id)) {
        errors.push(`Stage "${stage.id}" names an unknown resource "${id}".`);
      }
    }
  }
  return errors;
}

// --- progress, one record per font ---------------------------------------

export function emptyRecord() {
  return { stageId: null, self: {}, brief: {} };
}

export const isEmptyRecord = ({ stageId, self, brief }) =>
  !stageId && !Object.keys(self).length && !Object.values(brief).some((text) => text);

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function loadDocument(storage) {
  try {
    const value = JSON.parse(storage?.getItem(STORAGE_KEY) || "null");
    if (isRecord(value) && value.version === 1 && isRecord(value.projects)) {
      return value;
    }
  } catch {
    // Unreadable progress must not take the panel down.
  }
  return { version: 1, projects: {} };
}

export function loadRecord(storage, projectId) {
  const projects = loadDocument(storage).projects;
  return cleanRecord(Object.hasOwn(projects, projectId) ? projects[projectId] : null);
}

/** A record with all its parts, whatever was stored. */
export function cleanRecord(stored) {
  return {
    stageId: typeof stored?.stageId === "string" ? stored.stageId : null,
    self: isRecord(stored?.self) ? { ...stored.self } : {},
    brief: isRecord(stored?.brief) ? { ...stored.brief } : {},
  };
}

/** Save one font's record; the other fonts' records are left as they are. */
export function saveRecord(storage, projectId, record) {
  const document = loadDocument(storage);
  // fromEntries defines own properties, whatever the project is called.
  document.projects = Object.fromEntries([
    ...Object.entries(document.projects).filter(([id]) => id !== projectId),
    [projectId, record],
  ]);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(document));
    return true;
  } catch {
    return false;
  }
}

export const selfCheckId = (stage, index) => `${stage.id}:${index}`;

/**
 * How far one stage is. `results` are the outcomes of the live checks, or
 * null when they have not run: a stage is only done when they have.
 * A "look" is advice, so it never holds a stage back.
 */
export function stageStatus(stage, record, results) {
  const selfDone = stage.selfChecks.filter(
    (_, index) => record.self[selfCheckId(stage, index)]
  ).length;
  const autoTotal = (stage.checks || []).length;
  const autoDone = (results || []).filter((r) => r.status !== "todo").length;
  const total = stage.selfChecks.length + autoTotal;
  const done = selfDone + autoDone;
  return { done, total, complete: done === total };
}

export function filterResources(resources, { kind, cost, stage, query } = {}) {
  const words = (query || "").toLowerCase().split(/\s+/).filter(Boolean);
  return resources.filter((item) => {
    if (kind && item.kind !== kind) return false;
    if (cost === "free" && item.cost !== "free") return false;
    if (stage && !stage.library?.includes(item.id)) return false;
    const text = `${item.title} ${item.by} ${item.why} ${item.kind}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
