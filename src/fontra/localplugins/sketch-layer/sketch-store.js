import { translate } from "./texts.js";
// Persistence + stroke bookkeeping for the Sketch Layer plugin.
//
// Sketches are saved in the font (see sketch-font-storage.js). Fonts that can't hold
// them, or that can't be changed, have their sketches in localStorage, as all fonts had.
//
// Pure data logic: no DOM and no editor imports, so this module is
// unit-tested directly. All values coming out of localStorage are validated
// (guarded JSON.parse, type checks, clamping, size caps) so a corrupted or
// hand-edited storage entry can never produce garbage geometry.

export const STORAGE_KEY_PREFIX = "fontra-sketch-layer.";

// Serialized payload budget per project, and per-glyph/stroke caps. These
// keep the localStorage usage bounded (origin quota is ~5MB, shared with the
// editor's own settings). A project over budget is never trimmed: it is not
// saved, the last saved copy stays, and the panel says so.
export const MAX_STORE_BYTES = 2_500_000;
export const MAX_POINTS_PER_STROKE = 4000;
export const MAX_STROKES_PER_GLYPH = 500;

export const MIN_STROKE_WIDTH = 0.5;
export const MAX_STROKE_WIDTH = 1000;

export const state = {
  // Drawing mode on/off (overlay captures pointer events while on).
  mode: false,
  // Pen settings applied to newly drawn strokes.
  color: "#FF5470",
  width: 24,
  // Opacity of the whole layer, in percent.
  opacity: 100,
  // "pen" or "eraser".
  tool: "pen",
  // The current project identifier (set by start.js on registration).
  projectId: null,
  // The stroke being drawn right now:
  // { glyphName, color, width, points: [[x, y], ...] } — or null.
  activeStroke: null,
};

// projectId -> Map(glyphName -> strokes[])
const projects = new Map();

// projectId -> timeout id (debounced persist)
const persistTimers = new Map();

// ---------------------------------------------------------------------
// Project access

/** With `fontSaver` (an async function), the sketches are in the font. */
export function setProject(projectId, fontSaver = null) {
  state.projectId = projectId;
  saveToFont = fontSaver;
  if (!projects.has(projectId)) {
    projects.set(projectId, fontSaver ? new Map() : loadProject(projectId));
  }
}

let saveToFont = null;

// projectId -> Set of glyph names whose sketch is not yet in the font
const changedGlyphs = new Map();

export function changedGlyphsFor(projectId) {
  if (!changedGlyphs.has(projectId)) {
    changedGlyphs.set(projectId, new Set());
  }
  return changedGlyphs.get(projectId);
}

export function ensureProject(projectId) {
  let glyphs = projects.get(projectId);
  if (!glyphs) {
    glyphs = loadProject(projectId);
    projects.set(projectId, glyphs);
  }
  return glyphs;
}

export function strokesFor(projectId, glyphName) {
  return ensureProject(projectId).get(glyphName) || [];
}

export function strokeCount(projectId, glyphName) {
  return strokesFor(projectId, glyphName).length;
}

// ---------------------------------------------------------------------
// Mutation

export function addStroke(projectId, glyphName, stroke) {
  const strokes = strokesFor(projectId, glyphName);
  // The oldest strokes are dropped once a glyph is at the cap.
  replaceStrokes(projectId, [
    [glyphName, [...strokes, stroke].slice(-MAX_STROKES_PER_GLYPH)],
  ]);
  return stroke;
}

export function clearGlyph(projectId, glyphName) {
  if (!strokeCount(projectId, glyphName)) {
    return false;
  }
  replaceStrokes(projectId, [[glyphName, []]]);
  return true;
}

export function clearProject(projectId) {
  replaceStrokes(
    projectId,
    [...ensureProject(projectId).keys()].map((glyphName) => [glyphName, []])
  );
  if (saveToFont) {
    persist(projectId);
    return;
  }
  lastPersistError = null;
  storeUsage = 0;
  try {
    localStorage.removeItem(STORAGE_KEY_PREFIX + projectId);
  } catch (error) {
    // Storage unavailable (private mode, quota): keep the in-memory state.
  }
}

// ---------------------------------------------------------------------
// Undo
//
// The stroke list of a glyph is never changed in place: every edit puts a new
// list in the map. An undo step is just the lists before and after.

const MAX_UNDO_STEPS = 200;

// projectId -> { undo: steps[], redo: steps[] }, a step being a list of
// { glyphName, before, after }
const histories = new Map();

function historyFor(projectId) {
  if (!histories.has(projectId)) {
    histories.set(projectId, { undo: [], redo: [] });
  }
  return histories.get(projectId);
}

/**
 * Put in the strokes that the font has. If they are not the ones we had, the undo steps
 * of this glyph are dropped: these would bring back the older sketch.
 */
export function setLoadedStrokes(projectId, glyphName, strokes) {
  const present = strokesFor(projectId, glyphName);
  if (
    present.length === strokes.length &&
    present.every(
      (stroke, i) => serializeStroke(stroke) === serializeStroke(strokes[i])
    )
  ) {
    return false;
  }
  const history = historyFor(projectId);
  for (const key of ["undo", "redo"]) {
    history[key] = history[key]
      .map((step) => step.filter((item) => item.glyphName !== glyphName))
      .filter((step) => step.length);
  }
  putStrokes(projectId, glyphName, strokes);
  return true;
}

/** The strokes that are not in `known`. */
export function strokesNotIn(strokes, known) {
  const keys = new Set(known.map(serializeStroke));
  return strokes.filter((stroke) => !keys.has(serializeStroke(stroke)));
}

function setStrokes(projectId, glyphName, strokes) {
  putStrokes(projectId, glyphName, strokes);
  changedGlyphsFor(projectId).add(glyphName);
}

function putStrokes(projectId, glyphName, strokes) {
  const glyphs = ensureProject(projectId);
  if (strokes.length) {
    glyphs.set(glyphName, strokes);
  } else {
    glyphs.delete(glyphName);
  }
}

function pushStep(projectId, step) {
  if (!step.length) {
    return;
  }
  const history = historyFor(projectId);
  history.undo.push(step);
  if (history.undo.length > MAX_UNDO_STEPS) {
    history.undo.shift();
  }
  history.redo = [];
}

function replaceStrokes(projectId, entries) {
  const step = entries.map(([glyphName, after]) => ({
    glyphName,
    before: strokesFor(projectId, glyphName),
    after,
  }));
  for (const { glyphName, after } of step) {
    setStrokes(projectId, glyphName, after);
  }
  pushStep(projectId, step);
}

export function canUndo(projectId, isRedo = false) {
  return historyFor(projectId)[isRedo ? "redo" : "undo"].length > 0;
}

/** Undo (or redo) the last change to the sketches. Returns false if none. */
export function undoRedo(projectId, isRedo = false) {
  const history = historyFor(projectId);
  const step = history[isRedo ? "redo" : "undo"].pop();
  if (!step) {
    return false;
  }
  for (const { glyphName, before, after } of step) {
    setStrokes(projectId, glyphName, isRedo ? after : before);
  }
  history[isRedo ? "undo" : "redo"].push(step);
  return true;
}

// ---------------------------------------------------------------------
// Eraser

const strokeBounds = new WeakMap();

function boundsOf(stroke) {
  let bounds = strokeBounds.get(stroke);
  if (!bounds) {
    bounds = { xMin: Infinity, yMin: Infinity, xMax: -Infinity, yMax: -Infinity };
    for (const [x, y] of stroke.points) {
      bounds.xMin = Math.min(bounds.xMin, x);
      bounds.yMin = Math.min(bounds.yMin, y);
      bounds.xMax = Math.max(bounds.xMax, x);
      bounds.yMax = Math.max(bounds.yMax, y);
    }
    strokeBounds.set(stroke, bounds);
  }
  return bounds;
}

function segmentDistance([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared
    ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
    : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export function strokeHit(stroke, point, radius) {
  const reach = radius + stroke.width / 2;
  const { xMin, yMin, xMax, yMax } = boundsOf(stroke);
  const [x, y] = point;
  if (x < xMin - reach || x > xMax + reach || y < yMin - reach || y > yMax + reach) {
    return false;
  }
  const { points } = stroke;
  if (points.length === 1) {
    return distance(points[0], point) <= reach;
  }
  for (let index = 1; index < points.length; index++) {
    if (segmentDistance(point, points[index - 1], points[index]) <= reach) {
      return true;
    }
  }
  return false;
}

/** Start an eraser drag: everything it removes is one undo step. */
export function beginErase(projectId) {
  const before = new Map();
  return {
    /** Remove the strokes under a point. Returns true if there were any. */
    at(glyphName, point, radius) {
      const strokes = strokesFor(projectId, glyphName);
      const kept = strokes.filter((stroke) => !strokeHit(stroke, point, radius));
      if (kept.length === strokes.length) {
        return false;
      }
      if (!before.has(glyphName)) {
        before.set(glyphName, strokes);
      }
      setStrokes(projectId, glyphName, kept);
      return true;
    },
    end() {
      pushStep(
        projectId,
        [...before].map(([glyphName, strokes]) => ({
          glyphName,
          before: strokes,
          after: strokesFor(projectId, glyphName),
        }))
      );
      return before.size > 0;
    },
  };
}

/**
 * Add the sketches of an exported file to the project, as one undo step.
 * Returns the number of strokes added.
 */
export function importSketches(projectId, raw) {
  let count = 0;
  const entries = [];
  for (const [glyphName, strokes] of parseSketches(raw)) {
    const merged = [...strokesFor(projectId, glyphName), ...strokes];
    if (merged.length > MAX_STROKES_PER_GLYPH) {
      throw new Error(
        translate(
          '"%0" would have more than %1 strokes',
          glyphName,
          MAX_STROKES_PER_GLYPH
        )
      );
    }
    entries.push([glyphName, merged]);
    count += strokes.length;
  }
  if (count) {
    replaceStrokes(projectId, entries);
  }
  return count;
}

// ---------------------------------------------------------------------
// Input helpers

/** Euclidean distance between two [x, y] points. */
export function distance([ax, ay], [bx, by]) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Drop intermediate points that are closer than `minDist` to the previously
 * kept point. Always keeps the first and last point.
 */
export function decimatePoints(points, minDist) {
  if (points.length <= 2 || !(minDist > 0)) {
    return points.slice();
  }
  const result = [points[0]];
  let last = points[0];
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index];
    if (distance(point, last) >= minDist) {
      result.push(point);
      last = point;
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

/**
 * Remove the points a stroke does not need: the result stays within
 * `tolerance` of the drawn line (Ramer-Douglas-Peucker, without recursion).
 */
export function simplifyPoints(points, tolerance) {
  if (points.length <= 2 || !(tolerance > 0)) {
    return points.slice();
  }
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const ranges = [[0, points.length - 1]];
  while (ranges.length) {
    const [first, last] = ranges.pop();
    let farthest = -1;
    let farthestDistance = tolerance;
    for (let index = first + 1; index < last; index++) {
      const d = segmentDistance(points[index], points[first], points[last]);
      if (d > farthestDistance) {
        farthest = index;
        farthestDistance = d;
      }
    }
    if (farthest >= 0) {
      keep[farthest] = 1;
      ranges.push([first, farthest], [farthest, last]);
    }
  }
  return points.filter((point, index) => keep[index]);
}

/**
 * Progressively decimate an over-long stroke in place (doubling the
 * distance threshold until it fits the cap).
 */
export function capStrokePoints(points, minDist) {
  let current = points;
  let threshold = minDist > 0 ? minDist : 1;
  while (current.length > MAX_POINTS_PER_STROKE) {
    current = decimatePoints(current, threshold);
    threshold *= 2;
  }
  return current;
}

// ---------------------------------------------------------------------
// Serialization

// A stroke is not changed after it was drawn, so its JSON is made once. A
// save then only has to join strings, however big the project is.
const strokeJSON = new WeakMap();

export function serializeProject(glyphsMap) {
  const glyphs = [];
  for (const [glyphName, strokes] of glyphsMap) {
    if (strokes.length) {
      glyphs.push(
        `${JSON.stringify(glyphName)}:[${strokes.map(serializeStroke).join(",")}]`
      );
    }
  }
  return `{"version":1,"glyphs":{${glyphs.join(",")}}}`;
}

function serializeStroke(stroke) {
  let json = strokeJSON.get(stroke);
  if (json === undefined) {
    const points = [];
    for (const [x, y] of stroke.points) {
      points.push(round2(x), round2(y));
    }
    json = JSON.stringify({ c: stroke.color, w: round2(stroke.width), p: points });
    strokeJSON.set(stroke, json);
  }
  return json;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

// The form in the font. The points are a string, because a font format may write each
// number of a list on a line of its own.
export function packSketch(strokes) {
  return {
    version: 1,
    strokes: strokes.map(({ color, width, points }) => ({
      color,
      width: round2(width),
      points: points.map(([x, y]) => `${round2(x)},${round2(y)}`).join(" "),
    })),
  };
}

/** The strokes of a sketch in the font. Damaged strokes are left out. */
export function unpackSketch(sketch) {
  if (!sketch || typeof sketch !== "object" || !Array.isArray(sketch.strokes)) {
    return [];
  }
  return sketch.strokes
    .map((stroke) =>
      parseStroke({
        c: stroke?.color,
        w: stroke?.width,
        p: String(stroke?.points ?? "")
          .split(/[ ,]+/)
          .map((number) => (number ? Number(number) : NaN)),
      })
    )
    .filter((stroke) => stroke);
}

// ---------------------------------------------------------------------
// Parsing (all input validated)

export function loadProject(projectId) {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY_PREFIX + projectId);
  } catch (error) {
    return new Map();
  }
  return parseSketches(raw);
}

/** All fonts that have sketches in localStorage: [{ projectId, glyphCount }, ...] */
export function listStoredProjects() {
  const result = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith(STORAGE_KEY_PREFIX)) {
        const projectId = key.slice(STORAGE_KEY_PREFIX.length);
        const glyphCount = loadProject(projectId).size;
        if (glyphCount) {
          result.push({ projectId, glyphCount });
        }
      }
    }
  } catch (error) {
    // Storage unavailable
  }
  return result;
}

/**
 * Parse a serialized sketch payload into a Map(glyphName -> strokes[]).
 * Never throws: any malformed input yields an empty (or partial) result.
 */
export function parseSketches(raw) {
  const glyphs = new Map();
  if (!raw || typeof raw !== "string") {
    return glyphs;
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    return glyphs;
  }
  if (!data || typeof data !== "object" || data.version !== 1) {
    return glyphs;
  }
  const glyphData = data.glyphs;
  if (!glyphData || typeof glyphData !== "object") {
    return glyphs;
  }
  for (const [glyphName, strokeList] of Object.entries(glyphData)) {
    if (!glyphName || !Array.isArray(strokeList)) {
      continue;
    }
    const strokes = [];
    for (const item of strokeList) {
      const stroke = parseStroke(item);
      if (stroke) {
        strokes.push(stroke);
      }
      if (strokes.length >= MAX_STROKES_PER_GLYPH) {
        break;
      }
    }
    if (strokes.length) {
      glyphs.set(String(glyphName).slice(0, 200), strokes);
    }
  }
  return glyphs;
}

function parseStroke(item) {
  if (!item || typeof item !== "object") {
    return null;
  }
  const color = sanitizeColor(item.c);
  if (!color) {
    return null;
  }
  const width = clampNumber(item.w, MIN_STROKE_WIDTH, MAX_STROKE_WIDTH, 24);
  if (!Array.isArray(item.p) || item.p.length < 2 || item.p.length % 2 !== 0) {
    // An odd-length point list is a truncated/corrupted pair list: reject it
    // instead of silently dropping the tail.
    return null;
  }
  const points = [];
  for (let index = 0; index + 1 < item.p.length; index += 2) {
    const x = item.p[index];
    const y = item.p[index + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return null; // reject the whole stroke on a single bad coordinate
    }
    points.push([x, y]);
    if (points.length >= MAX_POINTS_PER_STROKE) {
      break;
    }
  }
  if (!points.length) {
    return null;
  }
  return { color, width, points };
}

function sanitizeColor(value) {
  if (typeof value !== "string") {
    return null;
  }
  return /^#[0-9a-fA-F]{3,8}$/.test(value) && value.length <= 9 ? value : null;
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

// ---------------------------------------------------------------------
// Persistence

export function schedulePersist(projectId, delay = 400) {
  if (!projectId) {
    return;
  }
  if (saveToFont) {
    persist(projectId);
    return;
  }
  clearTimeout(persistTimers.get(projectId));
  persistTimers.set(
    projectId,
    setTimeout(() => {
      persistTimers.delete(projectId);
      persist(projectId);
    }, delay)
  );
}

// The last failed save, for the panel to show. A save that fails silently is
// a save that loses the user's work on the next reload.
let lastPersistError = null;

// How full the project's storage is, from 0 to 1.
let storeUsage = 0;

export function getStoreUsage() {
  return storeUsage;
}

/** The message of the last failed save, or null. */
export function getPersistError() {
  return lastPersistError;
}

function setPersistError(message) {
  lastPersistError = message;
  // Tell the panel: a save is not finished when the stroke is, so the panel can't
  // see it by itself.
  if (typeof window !== "undefined" && window.dispatchEvent) {
    window.dispatchEvent(
      new CustomEvent("fontra-sketch-layer-persist-error", { detail: message })
    );
  }
}

/** Save the project's sketches, in the font or in localStorage. Never throws. */
export function persist(projectId) {
  if (!projectId) {
    return false;
  }
  if (saveToFont) {
    saveToFont().then(
      () => {
        if (lastPersistError) {
          setPersistError(null);
        }
      },
      (error) => {
        console.warn("[Sketch Layer] could not save sketches:", error);
        setPersistError(
          translate("Sketches could not be saved: %0", error?.message || error)
        );
      }
    );
    return true;
  }
  clearTimeout(persistTimers.get(projectId));
  persistTimers.delete(projectId);
  const json = serializeProject(ensureProject(projectId));
  try {
    if (json.length > MAX_STORE_BYTES) {
      throw new Error(
        translate(
          "this project's sketches are too big for the browser. The last saved version is kept. Export them to a file, then clear or erase some."
        )
      );
    }
    storeUsage = json.length / MAX_STORE_BYTES;
    if (json === '{"version":1,"glyphs":{}}') {
      localStorage.removeItem(STORAGE_KEY_PREFIX + projectId);
    } else {
      localStorage.setItem(STORAGE_KEY_PREFIX + projectId, json);
    }
    lastPersistError = null;
    return true;
  } catch (error) {
    console.warn("[Sketch Layer] could not save sketches:", error);
    setPersistError(
      error?.name === "QuotaExceededError" || error?.code === 22
        ? translate(
            "Sketches could not be saved: this browser's storage is full. Clear the sketches you no longer need, or use a different browser profile."
          )
        : translate("Sketches could not be saved: %0", error?.message || error)
    );
    return false;
  }
}

// ---------------------------------------------------------------------
// Pen settings: shared by all projects

const SETTINGS_KEY = "fontra.sketchLayerSettings";

export function loadPenSettings() {
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(SETTINGS_KEY));
  } catch (error) {
    // Unreadable: keep the defaults.
  }
  state.color = sanitizeColor(stored?.color) || state.color;
  state.width = clampNumber(stored?.width ?? NaN, 2, 80, state.width);
  state.opacity = clampNumber(stored?.opacity ?? NaN, 10, 100, state.opacity);
}

export function savePenSettings() {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        color: state.color,
        width: state.width,
        opacity: state.opacity,
      })
    );
  } catch (error) {
    // Not remembered, but the pen works.
  }
}
