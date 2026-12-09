// Persistence + stroke bookkeeping for the Puppet Stroke plugin.
//
// A glyph's puppet data (per project, in localStorage — the same pattern as
// the sketch-layer plugin) is a list of strokes; a stroke is a sparse list
// of spine dots {x, y, w} in glyph coordinates. Everything loaded from
// storage is validated and clamped so a corrupted entry degrades to "no
// strokes" instead of garbage geometry.
//
// Phase 1 (core tool) replaces localStorage with Layer.customData; the
// in-memory shape here is deliberately the schema from the evaluation
// report (docs/puppet-stroke-handwritten-report.md §4.3).

import { clampWidth, insertDot as insertDotGeometry } from "./puppet-geometry.js";

export const STORAGE_KEY_PREFIX = "fontra-puppet-stroke.";

export const MAX_STROKES_PER_GLYPH = 200;
export const MAX_DOTS_PER_STROKE = 2000;
export const MAX_STORE_BYTES = 1_500_000;

export const state = {
  // Puppet mode on/off (overlay captures pointer events while on).
  mode: false,
  // Width given to a dot created by clicking empty canvas.
  defaultWidth: 80,
  // Cap style for newly created strokes.
  defaultCap: "round",
  // Current project identifier (set by start.js on registration).
  projectId: null,
  // Selected dot: {glyphName, strokeIndex, pointIndex} or null.
  selectedDot: null,
  // Last persist error message, or null (“_shared” plain-text status).
  persistError: null,
};

// projectId -> Map(glyphName -> strokes[])
const projects = new Map();
const persistTimers = new Map();

export function setProject(projectId) {
  state.projectId = projectId || "default";
  if (!projects.has(state.projectId)) {
    projects.set(state.projectId, loadProject(state.projectId));
  }
}

export function strokesFor(projectId, glyphName) {
  return ensureGlyph(projectId, glyphName);
}

export function ensureGlyph(projectId, glyphName) {
  let glyphs = projects.get(projectId);
  if (!glyphs) {
    glyphs = loadProject(projectId);
    projects.set(projectId, glyphs);
  }
  let strokes = glyphs.get(glyphName);
  if (!strokes) {
    strokes = [];
    glyphs.set(glyphName, strokes);
  }
  return strokes;
}

/** The stroke dots are appended to: the last stroke, created on demand. */
export function activeStroke(projectId, glyphName) {
  const strokes = ensureGlyph(projectId, glyphName);
  let stroke = strokes[strokes.length - 1];
  if (!stroke) {
    stroke = { capStart: state.defaultCap, capEnd: state.defaultCap, points: [] };
    strokes.push(stroke);
  }
  return stroke;
}

function validPoint(p) {
  return (
    p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    Number.isFinite(p.w)
  );
}

export function sanitizeStroke(raw) {
  if (!raw || !Array.isArray(raw.points)) return null;
  const points = [];
  for (const p of raw.points.slice(0, MAX_DOTS_PER_STROKE)) {
    if (validPoint(p)) {
      points.push({ x: Math.round(p.x), y: Math.round(p.y), w: clampWidth(p.w) });
    }
  }
  const cap = (c) => (c === "butt" ? "butt" : "round");
  return { capStart: cap(raw.capStart), capEnd: cap(raw.capEnd), points };
}

// ---------------------------------------------------------------------
// Dot mutations (all return the affected stroke or null)

export function appendDot(projectId, glyphName, x, y) {
  const stroke = activeStroke(projectId, glyphName);
  if (stroke.points.length >= MAX_DOTS_PER_STROKE) return null;
  stroke.points.push({ x: Math.round(x), y: Math.round(y), w: clampWidth(state.defaultWidth) });
  schedulePersist(projectId);
  return stroke;
}

export function moveDot(projectId, glyphName, strokeIndex, pointIndex, x, y) {
  const stroke = strokesFor(projectId, glyphName)[strokeIndex];
  const dot = stroke?.points?.[pointIndex];
  if (!dot) return null;
  dot.x = Math.round(x);
  dot.y = Math.round(y);
  schedulePersist(projectId);
  return stroke;
}

export function setDotWidth(projectId, glyphName, strokeIndex, pointIndex, w) {
  const stroke = strokesFor(projectId, glyphName)[strokeIndex];
  const dot = stroke?.points?.[pointIndex];
  if (!dot) return null;
  dot.w = clampWidth(w);
  schedulePersist(projectId);
  return stroke;
}

/** Insert a dot on the spine at a nearest-sample hit (segment + t + position). */
export function insertDotAt(projectId, glyphName, strokeIndex, hit) {
  const stroke = strokesFor(projectId, glyphName)[strokeIndex];
  if (!stroke || stroke.points.length < 2) return null;
  if (stroke.points.length >= MAX_DOTS_PER_STROKE) return null;
  // Map the dense-sample hit back to a dot segment: the overlay passes the
  // segment it resolved against the *dot* polyline's nearest samples, so we
  // recompute here from the hit position against dense samples is overkill;
  // the caller supplies segmentIndex/t directly (see puppet-overlay.js).
  stroke.points = insertDotGeometry(stroke.points, hit.segmentIndex, hit.t, hit.x, hit.y);
  schedulePersist(projectId);
  return { stroke, pointIndex: hit.segmentIndex + 1 };
}

export function removeDot(projectId, glyphName, strokeIndex, pointIndex) {
  const strokes = strokesFor(projectId, glyphName);
  const stroke = strokes[strokeIndex];
  if (!stroke || !stroke.points[pointIndex]) return null;
  stroke.points.splice(pointIndex, 1);
  if (stroke.points.length === 0) {
    strokes.splice(strokeIndex, 1);
  }
  schedulePersist(projectId);
  return stroke;
}

export function removeLastDot(projectId, glyphName) {
  const strokes = strokesFor(projectId, glyphName);
  const stroke = strokes[strokes.length - 1];
  if (!stroke?.points?.length) return null;
  return removeDot(projectId, glyphName, strokes.length - 1, stroke.points.length - 1);
}

export function clearGlyph(projectId, glyphName) {
  ensureGlyph(projectId, glyphName);
  projects.get(projectId).set(glyphName, []);
  if (state.selectedDot?.glyphName === glyphName) state.selectedDot = null;
  schedulePersist(projectId);
}

export function selectedStrokeDot() {
  const sel = state.selectedDot;
  if (!sel || !state.projectId) return null;
  const stroke = strokesFor(state.projectId, sel.glyphName)[sel.strokeIndex];
  const dot = stroke?.points?.[sel.pointIndex];
  return dot ? { ...sel, dot, stroke } : null;
}

// ---------------------------------------------------------------------
// Persistence (localStorage, debounced — same pattern as sketch-layer)

function loadProject(projectId) {
  const glyphs = new Map();
  try {
    const raw =
      typeof localStorage !== "undefined"
        ? localStorage.getItem(STORAGE_KEY_PREFIX + projectId)
        : null;
    if (!raw) return glyphs;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return glyphs;
    for (const [glyphName, strokes] of Object.entries(data)) {
      if (!Array.isArray(strokes)) continue;
      const clean = strokes
        .slice(0, MAX_STROKES_PER_GLYPH)
        .map(sanitizeStroke)
        .filter((s) => s && s.points.length);
      if (clean.length) glyphs.set(glyphName, clean);
    }
  } catch {
    // Corrupted storage: start empty rather than fail the editor.
  }
  return glyphs;
}

export function schedulePersist(projectId) {
  if (!projectId) return;
  clearTimeout(persistTimers.get(projectId));
  const timer = setTimeout(() => persistProject(projectId), 250);
  persistTimers.set(projectId, timer);
}

export function persistProject(projectId) {
  persistTimers.delete(projectId);
  try {
    if (typeof localStorage === "undefined") return;
    const glyphs = projects.get(projectId);
    const data = {};
    if (glyphs) {
      for (const [glyphName, strokes] of glyphs) {
        if (strokes.length) data[glyphName] = strokes;
      }
    }
    const text = JSON.stringify(data);
    if (text.length > MAX_STORE_BYTES) {
      state.persistError = "Puppet strokes too large to save in this browser profile.";
      return;
    }
    localStorage.setItem(STORAGE_KEY_PREFIX + projectId, text);
    state.persistError = null;
  } catch (e) {
    state.persistError = `Could not save puppet strokes (${e?.name || "storage error"}).`;
  }
}

export function getPersistError() {
  return state.persistError;
}
