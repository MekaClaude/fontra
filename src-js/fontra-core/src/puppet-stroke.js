/**
 * puppet-stroke — parametric stroke geometry for the Puppet Stroke tool.
 *
 * A puppet stroke is a sparse list of spine dots ({x, y, w}: position and
 * width in glyph units). The outline is derived, never stored as truth:
 * interpolate the spine (centripetal Catmull-Rom — no overshoot or cusps)
 * and the widths (smoothstep — monotone, cannot ring past its neighbours),
 * offset by ±w/2 with a curvature clamp, then cubic-fit the ring with the
 * brush engine's fitter so puppet contours match brush contours.
 *
 * Skeletons persist in GlyphSource.customData under PUPPET_CUSTOM_DATA_KEY.
 * The designspace backend stores source customData in each UFO layer
 * glyph's lib (xyz.fontra.glyph.source.customData), so skeletons survive
 * UFO round-trips — unlike Layer.customData, which the backend does not
 * write out.
 */
import { fitOutlineToContour, signedArea } from "./brush-engine.js";

export const PUPPET_CUSTOM_DATA_KEY = "com.fontra.puppet.v1";
export const PUPPET_SCHEMA_VERSION = 1;

const DEDUPE_EPS = 1e-9;

export function clampPuppetWidth(w, min = 1, max = 1200) {
  const v = Number(w);
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

/** Smoothstep 0→1: monotone, zero slope at both ends (no width ringing). */
export function puppetSmoothstep(t) {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Width on dot-segment i (points[i] → points[i+1]) at parameter t. */
export function puppetWidthAt(points, segmentIndex, t) {
  const a = points[segmentIndex];
  const b = points[segmentIndex + 1];
  if (!a || !b) return a?.w ?? b?.w ?? 0;
  return a.w + (b.w - a.w) * puppetSmoothstep(t);
}

/**
 * Centripetal Catmull-Rom (Barry–Goldman pyramid, α = ½) — cannot overshoot
 * or form cusps/loops between dots, unlike the uniform form.
 */
function catmullRom(p0, p1, p2, p3, t) {
  const knot = (a, b) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.pow(d * d, 0.25) || 1e-6; // |Pᵢ₊₁−Pᵢ|^½, guarded
  };
  const dt0 = knot(p0, p1);
  const dt1 = knot(p1, p2);
  const dt2 = knot(p2, p3);
  const t0 = 0;
  const t1 = dt0;
  const t2 = t1 + dt1;
  const t3 = t2 + dt2;
  const tt = t1 + dt1 * t;
  const lerp2 = (a, b, ta, tb, at) => ({
    x: ((ta - at) * a.x + (at - tb) * b.x) / (ta - tb),
    y: ((ta - at) * a.y + (at - tb) * b.y) / (ta - tb),
  });
  const a1 = lerp2(p0, p1, t1, t0, tt);
  const a2 = lerp2(p1, p2, t2, t1, tt);
  const a3 = lerp2(p2, p3, t3, t2, tt);
  const b1 = lerp2(a1, a2, t2, t0, tt);
  const b2 = lerp2(a2, a3, t3, t1, tt);
  return lerp2(b1, b2, t2, t1, tt);
}

/**
 * Dense spine samples with widths: [{x, y, w}]. End dots are reproduced
 * exactly. Widths follow puppetWidthAt() so preview, insertion and bake
 * all agree.
 */
export function interpolatePuppetStroke(points, samplesPerSegment = 16) {
  if (!points?.length) return [];
  if (points.length === 1) return [{ ...points[0] }];
  const out = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    for (let k = 0; k < samplesPerSegment; k++) {
      const t = k / samplesPerSegment;
      const { x, y } = catmullRom(p0, p1, p2, p3, t);
      out.push({ x, y, w: puppetWidthAt(points, i, t) });
    }
  }
  out.push({ ...points[n - 1] });
  return out;
}

function perpAngle(samples, i) {
  const a = samples[Math.max(0, i - 1)];
  const b = samples[Math.min(samples.length - 1, i + 1)];
  return Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
}

function circumRadius(a, b, c) {
  const ab = Math.hypot(b.x - a.x, b.y - a.y);
  const bc = Math.hypot(c.x - b.x, c.y - b.y);
  const ca = Math.hypot(c.x - a.x, c.y - a.y);
  const product = ab * bc * ca;
  if (product < DEDUPE_EPS) return undefined;
  const cross = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return cross < DEDUPE_EPS ? undefined : product / (2 * cross);
}

/**
 * Closed outline ring around dense samples: left edge forward, end cap,
 * right edge backward, start cap. Half-width is clamped by the windowed
 * minimum local radius of curvature so tight bends do not loop (same guard
 * idea as BrushEngine.buildOutline; windowed because a sparse-dot spline
 * can peak in curvature between samples at a corner dot).
 */
export function buildPuppetOutline(
  samples,
  { capStart = "round", capEnd = "round", capSteps = 6, curvatureClamp = 0.7 } = {}
) {
  const n = samples?.length || 0;
  if (n < 2) return [];
  const left = new Array(n);
  const right = new Array(n);
  for (let i = 0; i < n; i++) {
    let half = Math.max(1, samples[i].w / 2);
    if (i > 0 && i < n - 1) {
      let rMin = Infinity;
      for (let c = i - 1; c <= i + 1; c++) {
        if (c <= 0 || c >= n - 1) continue;
        const r = circumRadius(samples[c - 2] ?? samples[c - 1], samples[c], samples[c + 2] ?? samples[c + 1]);
        if (r !== undefined && r < rMin) rMin = r;
      }
      if (Number.isFinite(rMin)) half = Math.min(half, rMin * curvatureClamp);
    }
    const perp = perpAngle(samples, i);
    const ox = Math.cos(perp) * half;
    const oy = Math.sin(perp) * half;
    left[i] = { x: samples[i].x + ox, y: samples[i].y + oy };
    right[i] = { x: samples[i].x - ox, y: samples[i].y - oy };
  }
  const ring = [...left];
  const endHalf = Math.max(1, samples[n - 1].w / 2);
  const endPerp = perpAngle(samples, n - 1);
  if (capEnd === "round") {
    for (let k = 1; k < capSteps; k++) {
      const a = endPerp - (k / capSteps) * Math.PI;
      ring.push({
        x: samples[n - 1].x + Math.cos(a) * endHalf,
        y: samples[n - 1].y + Math.sin(a) * endHalf,
      });
    }
  }
  for (let i = n - 1; i >= 0; i--) ring.push(right[i]);
  const startHalf = Math.max(1, samples[0].w / 2);
  const startPerp = perpAngle(samples, 0);
  if (capStart === "round") {
    for (let k = 1; k < capSteps; k++) {
      const a = startPerp + Math.PI - (k / capSteps) * Math.PI;
      ring.push({
        x: samples[0].x + Math.cos(a) * startHalf,
        y: samples[0].y + Math.sin(a) * startHalf,
      });
    }
  }
  return ring;
}

/**
 * Bake-ready unpacked contour for one stroke: interpolate → outline →
 * orient CCW → cubic-fit with the brush fitter (keeps corners at sharp
 * joins). Falls back to a plain on-curve polygon when fitting fails.
 * Null for degenerate strokes (< 2 dots).
 */
export function puppetStrokeToContour(points, { capStart = "round", capEnd = "round" } = {}) {
  if (!points || points.length < 2) return null;
  const samples = interpolatePuppetStroke(points);
  const ring = buildPuppetOutline(samples, { capStart, capEnd });
  if (ring.length < 4) return null;
  const oriented = signedArea(ring) < 0 ? ring.slice().reverse() : ring;
  const fitted = fitOutlineToContour(oriented);
  if (fitted) return fitted;
  const polygon = oriented
    .map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
    .filter((p, i, arr) => i === 0 || p.x !== arr[i - 1].x || p.y !== arr[i - 1].y);
  return polygon.length >= 3 ? { points: polygon, isClosed: true } : null;
}

/** Nearest point on the dense sample polyline (for spine hit-testing). */
export function nearestOnPuppetSpine(point, samples) {
  if (!samples?.length) return null;
  let best = { distance: Infinity, x: samples[0].x, y: samples[0].y, sampleIndex: 0, t: 0 };
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t =
      len2 < DEDUPE_EPS
        ? 0
        : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
    const x = a.x + dx * t;
    const y = a.y + dy * t;
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < best.distance) best = { distance, x, y, sampleIndex: i, t };
  }
  return best;
}

// ---------------------------------------------------------------------
// Skeleton (de)serialisation for GlyphSource.customData

function sanitizeStroke(raw) {
  if (!raw || !Array.isArray(raw.points)) return null;
  const points = [];
  for (const p of raw.points) {
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.w)) {
      points.push({ x: Math.round(p.x), y: Math.round(p.y), w: clampPuppetWidth(p.w) });
    }
  }
  if (!points.length) return null;
  const cap = (c) => (c === "butt" ? "butt" : "round");
  return { capStart: cap(raw.capStart), capEnd: cap(raw.capEnd), points };
}

/** Sanitized deep copy of a raw skeleton value, or [] when absent/invalid. */
export function sanitizePuppetStrokes(raw) {
  if (!raw || !Array.isArray(raw.strokes)) return [];
  return raw.strokes.map(sanitizeStroke).filter(Boolean);
}

/** Strokes stored on a source's customData (deep-copied, sanitized). */
export function getPuppetStrokes(customData) {
  return sanitizePuppetStrokes(customData?.[PUPPET_CUSTOM_DATA_KEY]);
}

/**
 * New customData object with the skeleton replaced (other keys preserved).
 * Returns a fresh object so the recording proxy sees a clean assignment.
 */
export function withPuppetStrokes(customData, strokes) {
  const next = { ...(customData || {}) };
  const clean = sanitizePuppetStrokes({ strokes });
  if (clean.length) {
    next[PUPPET_CUSTOM_DATA_KEY] = { version: PUPPET_SCHEMA_VERSION, strokes: clean };
  } else {
    delete next[PUPPET_CUSTOM_DATA_KEY];
  }
  return next;
}
