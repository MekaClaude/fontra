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
  const stroke = { capStart: cap(raw.capStart), capEnd: cap(raw.capEnd), points };
  if (raw.closed) stroke.closed = true;
  return stroke;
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

// ---------------------------------------------------------------------
// Closed-loop strokes (counters: o, a, e eyes…)
// ---------------------------------------------------------------------

function interpolateClosedStroke(points, samplesPerSegment = 16) {
  if (!points?.length) return [];
  const extended = [...points, points[0]];
  const samples = interpolatePuppetStroke(extended, samplesPerSegment);
  samples.pop(); // last sample duplicates the first point
  return samples;
}

function buildClosedRings(samples, curvatureClamp = 0.7) {
  const n = samples.length;
  const wrap = (i) => samples[((i % n) + n) % n];
  const left = new Array(n);
  const right = new Array(n);
  for (let i = 0; i < n; i++) {
    let half = Math.max(1, samples[i].w / 2);
    let rMin = Infinity;
    for (let c = i - 1; c <= i + 1; c++) {
      const r = circumRadius(wrap(c - 2), wrap(c), wrap(c + 2));
      if (r !== undefined && r < rMin) rMin = r;
    }
    if (Number.isFinite(rMin)) half = Math.min(half, rMin * curvatureClamp);
    const a = wrap(i - 1);
    const b = wrap(i + 1);
    const perp = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    const ox = Math.cos(perp) * half;
    const oy = Math.sin(perp) * half;
    left[i] = { x: samples[i].x + ox, y: samples[i].y + oy };
    right[i] = { x: samples[i].x - ox, y: samples[i].y - oy };
  }
  return [left, right];
}

function fitRing(ring, wantPositiveArea) {
  if (ring.length < 4) return null;
  let oriented = ring;
  const area = signedArea(oriented);
  if ((wantPositiveArea && area < 0) || (!wantPositiveArea && area > 0)) {
    oriented = ring.slice().reverse();
  }
  const fitted = fitOutlineToContour(oriented);
  if (fitted) return fitted;
  const polygon = oriented
    .map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
    .filter((p, i, arr) => i === 0 || p.x !== arr[i - 1].x || p.y !== arr[i - 1].y);
  return polygon.length >= 3 ? { points: polygon, isClosed: true } : null;
}

/**
 * Bake-ready contours for one stroke: one contour for an open stroke;
 * outer + inner rings for a closed loop stroke (stroke.closed).
 */
export function puppetStrokeToContours(stroke, { samplesPerSegment = 16 } = {}) {
  const points = stroke?.points;
  if (!points || points.length < 2) return [];
  if (stroke.closed && points.length >= 3) {
    const samples = interpolateClosedStroke(points, samplesPerSegment);
    if (samples.length < 4) return [];
    const [ringA, ringB] = buildClosedRings(samples);
    const outer = Math.abs(signedArea(ringA)) >= Math.abs(signedArea(ringB)) ? ringA : ringB;
    const inner = outer === ringA ? ringB : ringA;
    return [fitRing(outer, true), fitRing(inner, false)].filter(Boolean);
  }
  const contour = puppetStrokeToContour(points, {
    capStart: stroke.capStart,
    capEnd: stroke.capEnd,
  });
  return contour ? [contour] : [];
}

// ---------------------------------------------------------------------
// Flattening unpacked contours (for skeletonisation)
// ---------------------------------------------------------------------

function evalQuad(p0, c, p1, t) {
  const u = 1 - t;
  return { x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p1.y };
}

function evalCubic(p0, c1, c2, p1, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y,
  };
}

/** Flatten one unpacked contour ({points: [{x,y,type?}], isClosed}) to a polyline. */
export function flattenUnpackedContour(contour, curveSteps = 12) {
  const pts = contour?.points || [];
  if (!pts.length) return [];
  const onIndices = [];
  pts.forEach((p, i) => {
    if (!p.type) onIndices.push(i);
  });
  if (!onIndices.length) return pts.map((p) => ({ x: p.x, y: p.y }));
  const n = pts.length;
  const out = [];
  for (let s = 0; s < onIndices.length; s++) {
    const startIdx = onIndices[s];
    const nextIdx = onIndices[(s + 1) % onIndices.length];
    const start = pts[startIdx];
    const end = pts[nextIdx];
    const offs = [];
    for (let i = (startIdx + 1) % n; i !== nextIdx; i = (i + 1) % n) offs.push(pts[i]);
    out.push({ x: start.x, y: start.y });
    const pushEval = (fn) => {
      for (let k = 1; k < curveSteps; k++) out.push(fn(k / curveSteps));
    };
    if (!offs.length) {
      // straight line: nothing between the endpoints
    } else if (offs.some((o) => o.type === "cubic") && offs.length >= 2) {
      pushEval((t) => evalCubic(start, offs[0], offs[1], end, t));
    } else if (offs.length === 1) {
      pushEval((t) => evalQuad(start, offs[0], end, t));
    } else if (offs.length === 2) {
      // Two quad off-curves: implied on-curve midpoint between them.
      const mid = { x: (offs[0].x + offs[1].x) / 2, y: (offs[0].y + offs[1].y) / 2 };
      pushEval((t) => evalQuad(start, offs[0], mid, t));
      out.push(mid);
      pushEval((t) => evalQuad(mid, offs[1], end, t));
    } else {
      for (const o of offs) out.push({ x: o.x, y: o.y });
    }
  }
  return out;
}

export function flattenUnpackedContours(contours, curveSteps = 12) {
  return (contours || [])
    .map((c) => flattenUnpackedContour(c, curveSteps))
    .filter((p) => p.length >= 3);
}

// ---------------------------------------------------------------------
// Skeletonisation: outline → medial axis → spine dots
// ---------------------------------------------------------------------

function rasterizePolylines(polylines, cellSize) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const ring of polylines) {
    for (const p of ring) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
  }
  if (!Number.isFinite(minX)) return null;
  const pad = cellSize * 2;
  const originX = minX - pad;
  const originY = minY - pad;
  const width = Math.ceil((maxX + pad - originX) / cellSize);
  const height = Math.ceil((maxY + pad - originY) / cellSize);
  const mask = new Uint8Array(width * height);
  // Even–odd scanline fill (counters subtract correctly).
  for (let row = 0; row < height; row++) {
    const yc = originY + (row + 0.5) * cellSize;
    const xs = [];
    for (const ring of polylines) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        if (a.y <= yc !== b.y <= yc) {
          xs.push(a.x + ((yc - a.y) * (b.x - a.x)) / (b.y - a.y));
        }
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.floor((xs[k] - originX) / cellSize));
      const c1 = Math.min(width - 1, Math.floor((xs[k + 1] - originX) / cellSize));
      for (let c = c0; c <= c1; c++) mask[row * width + c] = 1;
    }
  }
  return { mask, width, height, originX, originY };
}

function distanceTransform(mask, width, height) {
  const dist = new Float32Array(width * height);
  const INF = 1e9;
  for (let i = 0; i < dist.length; i++) dist[i] = mask[i] ? INF : 0;
  const SQRT2 = Math.SQRT2;
  const at = (x, y) => dist[y * width + x];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      let d = dist[i];
      if (x > 0) d = Math.min(d, at(x - 1, y) + 1);
      if (y > 0) d = Math.min(d, at(x, y - 1) + 1);
      if (x > 0 && y > 0) d = Math.min(d, at(x - 1, y - 1) + SQRT2);
      if (x < width - 1 && y > 0) d = Math.min(d, at(x + 1, y - 1) + SQRT2);
      dist[i] = d;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (!mask[i]) continue;
      let d = dist[i];
      if (x < width - 1) d = Math.min(d, at(x + 1, y) + 1);
      if (y < height - 1) d = Math.min(d, at(x, y + 1) + 1);
      if (x < width - 1 && y < height - 1) d = Math.min(d, at(x + 1, y + 1) + SQRT2);
      if (x > 0 && y < height - 1) d = Math.min(d, at(x - 1, y + 1) + SQRT2);
      dist[i] = d;
    }
  }
  return dist;
}

/**
 * Distance-ordered simple-point thinning: visit foreground pixels from
 * the boundary inward (increasing distance) and delete a pixel when it is
 * "simple" (its foreground neighbours in the 3×3 ring form exactly one
 * 8-connected component) and not an endpoint. Deleting only simple points
 * preserves topology; processing by increasing distance leaves the medial
 * axis; endpoint preservation keeps terminal branches intact. (Plain
 * Zhang–Suen was tried first and eroded diagonal branches on even shapes.)
 */
function extractSkeletonRidge(mask, dist, width, height) {
  const work = Uint8Array.from(mask);
  const order = [];
  for (let i = 0; i < work.length; i++) if (work[i]) order.push(i);
  order.sort((a, b) => dist[a] - dist[b]);

  for (const idx of order) {
    if (!work[idx]) continue;
    const x = idx % width;
    const y = Math.floor(idx / width);
    const neighbors = [];
    for (const [dx, dy] of NEIGHBORS8) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      if (work[ny * width + nx]) neighbors.push([dx, dy]);
    }
    if (neighbors.length <= 1) continue; // endpoint (or isolated): preserve
    // Connected components among the neighbour cells (8-adjacency).
    const remaining = new Set(neighbors.map(([dx, dy]) => `${dx},${dy}`));
    let components = 0;
    while (remaining.size) {
      components++;
      if (components > 1) break;
      const [seed] = remaining;
      remaining.delete(seed);
      const stack = [seed.split(",").map(Number)];
      while (stack.length) {
        const [cx, cy] = stack.pop();
        for (const [dx, dy] of NEIGHBORS8) {
          const key = `${cx + dx},${cy + dy}`;
          if (remaining.delete(key)) stack.push([cx + dx, cy + dy]);
        }
      }
    }
    if (components === 1) work[idx] = 0;
  }
  return work;
}

/**
 * If every branch connects two junction ends and every junction touches
 * exactly two branches, the branches form one closed loop (e.g. the four
 * sides of an "o" skeleton, split at corner junctions by diagonal
 * adjacency). Merge them into a single closed branch.
 */
function tryMergeLoopBranches(branches) {
  if (branches.length < 3) return null;
  const ends = branches.map((b) => [b.pixels[0], b.pixels[b.pixels.length - 1]]);
  const endCount = new Map();
  for (const [a, b] of ends) {
    endCount.set(a, (endCount.get(a) || 0) + 1);
    endCount.set(b, (endCount.get(b) || 0) + 1);
  }
  for (const v of endCount.values()) if (v !== 2) return null;
  const byEnd = new Map();
  branches.forEach((b, i) => {
    for (const e of ends[i]) {
      if (!byEnd.has(e)) byEnd.set(e, []);
      byEnd.get(e).push(i);
    }
  });
  const used = new Set([0]);
  const path = [...branches[0].pixels];
  let currentEnd = ends[0][1];
  while (used.size < branches.length) {
    const nextIdx = (byEnd.get(currentEnd) || []).find((i) => !used.has(i));
    if (nextIdx === undefined) return null;
    used.add(nextIdx);
    let px = branches[nextIdx].pixels;
    if (px[0] !== currentEnd) px = [...px].reverse();
    if (px[0] !== currentEnd) return null;
    path.push(...px.slice(1));
    currentEnd = px[px.length - 1];
  }
  if (currentEnd !== path[0]) return null;
  return { pixels: path.slice(0, -1), closed: true };
}

const NEIGHBORS8 = [
  [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1],
];

function traceBranches(skel, width, height) {
  const idx = (x, y) => y * width + x;
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const degree = (x, y) => {
    let d = 0;
    for (const [dx, dy] of NEIGHBORS8) {
      if (inBounds(x + dx, y + dy) && skel[idx(x + dx, y + dy)]) d++;
    }
    return d;
  };
  const pixels = [];
  for (let i = 0; i < skel.length; i++) if (skel[i]) pixels.push(i);
  const visited = new Set();
  const edgeKey = (a, b) => (a < b ? a * skel.length + b : b * skel.length + a);
  const branches = [];
  const xy = (i) => [i % width, Math.floor(i / width)];

  const walk = (start, first) => {
    const path = [start, first];
    visited.add(edgeKey(start, first));
    let prev = start;
    let cur = first;
    while (true) {
      const [cx, cy] = xy(cur);
      if (degree(cx, cy) !== 2) break;
      let next = -1;
      for (const [dx, dy] of NEIGHBORS8) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(nx, ny)) continue;
        const ni = idx(nx, ny);
        if (skel[ni] && ni !== prev) {
          next = ni;
          break;
        }
      }
      if (next === -1) break;
      if (visited.has(edgeKey(cur, next))) break;
      visited.add(edgeKey(cur, next));
      path.push(next);
      prev = cur;
      cur = next;
      if (cur === start) break;
    }
    return path;
  };

  for (const i of pixels) {
    const [x, y] = xy(i);
    const deg = degree(x, y);
    if (deg === 0) {
      branches.push({ pixels: [i], closed: false });
      continue;
    }
    if (deg === 2) continue; // handled as loop or via node branches
    for (const [dx, dy] of NEIGHBORS8) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const ni = idx(nx, ny);
      if (!skel[ni] || visited.has(edgeKey(i, ni))) continue;
      branches.push({ pixels: walk(i, ni), closed: false });
    }
  }
  // Remaining degree-2 components are pure loops.
  for (const i of pixels) {
    const [x, y] = xy(i);
    if (degree(x, y) !== 2) continue;
    const [nx, ny] = [x + 1, y];
    let first = -1;
    for (const [dx, dy] of NEIGHBORS8) {
      const tx = x + dx;
      const ty = y + dy;
      if (inBounds(tx, ty) && skel[idx(tx, ty)] && !visited.has(edgeKey(i, idx(tx, ty)))) {
        first = idx(tx, ty);
        break;
      }
    }
    if (first === -1) continue;
    const path = walk(i, first);
    if (path.length >= 3) branches.push({ pixels: path, closed: true });
  }
  return { branches, degree, xy };
}

function simplifyPolyline(points, epsilon) {
  if (points.length <= 2) return points.slice();
  const start = points[0];
  const end = points[points.length - 1];
  let maxDist = 0;
  let maxIndex = 0;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const dist =
      len < 1e-9
        ? Math.hypot(p.x - start.x, p.y - start.y)
        : Math.abs((p.x - start.x) * dy - (p.y - start.y) * dx) / len;
    if (dist > maxDist) {
      maxDist = dist;
      maxIndex = i;
    }
  }
  if (maxDist > epsilon && maxIndex > 0) {
    const left = simplifyPolyline(points.slice(0, maxIndex + 1), epsilon);
    const right = simplifyPolyline(points.slice(maxIndex), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [start, end];
}

/**
 * Derive puppet strokes (spine dots + widths) from flattened outline
 * polylines via raster medial-axis skeletonisation. This is a starting
 * suggestion, not gospel: junctions split into separate strokes and
 * spurs at flat terminals are pruned, but the user should expect to
 * correct dots by hand afterwards.
 */
export function skeletonizeContours(polylines, opts = {}) {
  const cellSize = opts.cellSize ?? 6;
  const pruneGlyphUnits = opts.pruneGlyphUnits ?? 30;
  const simplifyEpsilon = opts.simplifyEpsilon ?? 3;
  const dotSpacing = opts.dotSpacing ?? 90;
  if (!polylines?.length) return [];

  const raster = rasterizePolylines(polylines, cellSize);
  if (!raster || !raster.mask.some((v) => v)) return [];
  const { mask, width, height, originX, originY } = raster;
  const dist = distanceTransform(mask, width, height);
  let skel = extractSkeletonRidge(mask, dist, width, height);

  const toGlyph = (i) => ({
    x: originX + ((i % width) + 0.5) * cellSize,
    y: originY + (Math.floor(i / width) + 0.5) * cellSize,
  });
  const distAtGlyph = (x, y) => {
    const fx = (x - originX) / cellSize - 0.5;
    const fy = (y - originY) / cellSize - 0.5;
    const x0 = Math.max(0, Math.min(width - 1, Math.round(fx)));
    const y0 = Math.max(0, Math.min(height - 1, Math.round(fy)));
    return dist[y0 * width + x0] * cellSize;
  };

  let traced = traceBranches(skel, width, height);
  // Prune short spurs hanging off junctions (serif/terminal artifacts).
  for (let pass = 0; pass < 3; pass++) {
    const { branches, degree, xy } = traced;
    let pruned = false;
    for (const branch of branches) {
      if (branch.closed || branch.pixels.length < 2) continue;
      const ends = [branch.pixels[0], branch.pixels[branch.pixels.length - 1]];
      const degs = ends.map((i) => {
        const [x, y] = xy(i);
        return degree(x, y);
      });
      const junctionEnds = degs.filter((d) => d > 2).length;
      const endpointEnds = degs.filter((d) => d === 1).length;
      if (junctionEnds !== 1 || endpointEnds !== 1) continue;
      if (branch.pixels.length * cellSize >= pruneGlyphUnits) continue;
      const keepJunctionPixel = degs[0] > 2 ? ends[0] : ends[1];
      for (const p of branch.pixels) {
        if (p !== keepJunctionPixel) skel[p] = 0;
      }
      pruned = true;
    }
    if (!pruned) break;
    traced = traceBranches(skel, width, height);
  }

  // Corner junctions split a counter's loop into per-side branches;
  // merge a pure cycle back into one closed branch.
  const mergedLoop = tryMergeLoopBranches(traced.branches);
  if (mergedLoop) traced = { ...traced, branches: [mergedLoop] };

  // A branch that starts and ends at the same junction pixel is a closed
  // loop even when other branches hang off that junction.
  for (const branch of traced.branches) {
    if (
      !branch.closed &&
      branch.pixels.length >= 3 &&
      branch.pixels[0] === branch.pixels[branch.pixels.length - 1]
    ) {
      branch.closed = true;
    }
  }

  const strokes = [];
  for (const branch of traced.branches) {
    if (branch.pixels.length < 2 && !branch.closed) continue;
    let pixelPoints = branch.pixels.map(toGlyph);
    if (branch.closed && pixelPoints.length > 1) {
      const first = pixelPoints[0];
      const last = pixelPoints[pixelPoints.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < cellSize) {
        pixelPoints = pixelPoints.slice(0, -1);
      }
    }
    if (pixelPoints.length < 2) continue;
    const simplified = branch.closed
      ? simplifyPolyline([...pixelPoints, pixelPoints[0]], simplifyEpsilon).slice(0, -1)
      : simplifyPolyline(pixelPoints, simplifyEpsilon);
    if (simplified.length < 2) continue;

    // Emit dots: simplified vertices plus subdivisions so no dot gap
    // exceeds dotSpacing; width from the distance transform (2 × radius).
    const ring = branch.closed ? [...simplified, simplified[0]] : simplified;
    const dots = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i];
      const b = ring[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(segLen / dotSpacing));
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        dots.push({ x: Math.round(x), y: Math.round(y), w: clampPuppetWidth(2 * distAtGlyph(x, y)) });
      }
    }
    if (dots.length < 2) continue;
    const stroke = { capStart: "round", capEnd: "round", points: dots };
    if (branch.closed) stroke.closed = true;
    strokes.push(stroke);
  }
  return sanitizePuppetStrokes({ strokes });
}

// ---------------------------------------------------------------------
// Variant generation (seeded jitter) + calt feature builder
// ---------------------------------------------------------------------

/** Deterministic PRNG (mulberry32): same seed → same variants, every time. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothFactors(values) {
  return values.map((v, i) => {
    const prev = values[Math.max(0, i - 1)];
    const next = values[Math.min(values.length - 1, i + 1)];
    return (prev + 2 * v + next) / 4;
  });
}

/**
 * One jittered copy of a stroke: per-dot width and perpendicular position
 * offsets from the PRNG, smoothed so neighbours move together. Deterministic
 * for a given rng sequence.
 */
export function jitterPuppetStroke(stroke, rng, { widthJitter = 0.14, positionJitter = 5 } = {}) {
  const points = stroke.points || [];
  if (!points.length) return { ...stroke, points: [] };
  const widthFactors = smoothFactors(points.map(() => 1 + (rng() * 2 - 1) * widthJitter));
  const offsets = smoothFactors(points.map(() => (rng() * 2 - 1) * positionJitter));
  const jittered = points.map((dot, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    return {
      x: Math.round(dot.x + nx * offsets[i]),
      y: Math.round(dot.y + ny * offsets[i]),
      w: clampPuppetWidth(dot.w * widthFactors[i]),
    };
  });
  const out = { capStart: stroke.capStart, capEnd: stroke.capEnd, points: jittered };
  if (stroke.closed) out.closed = true;
  return out;
}

/** `count` jittered copies of a stroke set, from one seeded PRNG stream. */
export function generatePuppetVariants(strokes, { count = 2, seed = 1, ...jitterOpts } = {}) {
  const rng = mulberry32(seed);
  const variants = [];
  for (let v = 0; v < count; v++) {
    variants.push(strokes.map((s) => jitterPuppetStroke(s, rng, jitterOpts)));
  }
  return variants;
}

export const PUPPET_CALT_MARKER_START = "# --- puppet calt (generated — safe to regenerate) ---";
export const PUPPET_CALT_MARKER_END = "# --- end puppet calt ---";

function feaIdentifier(name) {
  return String(name).replace(/[^A-Za-z0-9_]/g, "_");
}

/**
 * Build a `calt` feature (between markers) that cycles variant glyphs so
 * the same letter does not repeat back-to-back: after any variant of the
 * letter, the next occurrence advances to the following variant.
 * groups: [{base: "a", variants: ["a.001", "a.002"]}]
 */
export function buildPuppetCaltFeature(groups) {
  const lookups = [];
  const refs = [];
  for (const group of groups || []) {
    const cycle = [group.base, ...(group.variants || [])];
    if (cycle.length < 2) continue;
    const lookupName = `puppet_${feaIdentifier(group.base)}_cycle`;
    const targetClass = `[${cycle.join(" ")}]`;
    const rules = cycle.map((prev, i) => {
      const next = i + 1 < cycle.length ? cycle[i + 1] : cycle[1];
      return `  sub ${prev} ${targetClass}' by ${next};`;
    });
    lookups.push(`lookup ${lookupName} {\n${rules.join("\n")}\n} ${lookupName};`);
    refs.push(lookupName);
  }
  if (!refs.length) return "";
  return [
    PUPPET_CALT_MARKER_START,
    "feature calt {",
    ...lookups.flatMap((l) => l.split("\n")),
    ...refs.map((r) => `  lookup ${r};`),
    "} calt;",
    PUPPET_CALT_MARKER_END,
  ].join("\n");
}

/** Insert or replace the generated puppet calt block in existing .fea text. */
export function upsertPuppetCalt(featureText, groups) {
  const block = buildPuppetCaltFeature(groups);
  const text = featureText || "";
  const start = text.indexOf(PUPPET_CALT_MARKER_START);
  const end = text.indexOf(PUPPET_CALT_MARKER_END);
  if (!block) {
    if (start !== -1 && end !== -1 && end > start) {
      return (text.slice(0, start) + text.slice(end + PUPPET_CALT_MARKER_END.length)).trim() + "\n";
    }
    return text;
  }
  if (start !== -1 && end !== -1 && end > start) {
    return (
      text.slice(0, start) + block + text.slice(end + PUPPET_CALT_MARKER_END.length)
    );
  }
  const separator = text && !text.endsWith("\n") ? "\n\n" : text ? "\n" : "";
  return `${text}${separator}${block}\n`;
}
