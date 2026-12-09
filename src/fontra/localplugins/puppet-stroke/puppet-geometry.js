// Pure geometry for Puppet Stroke: a stroke is a sparse list of spine dots
// ({x, y, w} — position + width in glyph units). The outline the designer
// sees (and that Bake writes into the glyph) is *derived*: interpolate the
// spine (Catmull-Rom) and the widths (smoothstep, so the profile can never
// overshoot its neighbouring dots), offset by ±w/2, clamp by curvature.
//
// This mirrors the pipeline of Fontra's brush engine
// (src-js/fontra-core/src/brush-engine.js: buildOutline + curvature clamp),
// re-implemented here because a localplugin may only use relative imports.
// When the tool graduates to a core brush sub-tool, this module should be
// replaced by the engine's own stages.

const DEDUPE_EPS = 1e-9;

export function clampWidth(w, min = 2, max = 1200) {
  const v = Number(w);
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

/** Smoothstep 0→1: monotone, zero slope at both ends (no width ringing). */
export function smoothstep(t) {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Width on segment i (points[i] → points[i+1]) at parameter t. */
export function widthAt(points, segmentIndex, t) {
  const a = points[segmentIndex];
  const b = points[segmentIndex + 1];
  if (!a || !b) return a?.w ?? b?.w ?? 0;
  return a.w + (b.w - a.w) * smoothstep(t);
}

/**
 * Centripetal Catmull-Rom (Barry–Goldman pyramid, α = ½) — the variant
 * editors use because it cannot overshoot or form cusps/loops between
 * dots, unlike the uniform form. Segment parameter t ∈ [0, 1) maps onto
 * the knot interval [t1, t2).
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
 * Dense spine samples with widths: [{x, y, w}]. Endpoints of the dot list
 * are reproduced exactly. Widths follow widthAt() so preview and any
 * inserted-dot math agree.
 */
export function interpolateStroke(points, samplesPerSegment = 16) {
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
      out.push({ x, y, w: widthAt(points, i, t) });
    }
  }
  out.push({ ...points[n - 1] });
  return out;
}

/** Perpendicular (left normal) angle at sample i, from its neighbours. */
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
 * right edge backward, start cap. Half-width is clamped to 85% of the local
 * radius of curvature (same guard as the brush engine) so tight bends do
 * not loop onto themselves. Caps: "round" (semicircle fan) or "butt".
 * Returns plain [{x, y}] — feed through outlineToContour() to bake.
 */
export function buildOutline(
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
      // Windowed minimum radius: a sparse-dot spline can peak in curvature
      // *between* samples at a corner dot, so take the smallest radius over
      // the triples centred on i−1, i, i+1 (stride 2) — conservative where
      // it matters, invisible on straight runs (radius = ∞).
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
  // End cap: rotate from the left offset through the tangent direction.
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
  // Start cap: rotate from the right offset back to the left offset.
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

/** Douglas–Peucker on an open polyline. */
export function douglasPeucker(points, epsilon) {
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
      len < DEDUPE_EPS
        ? Math.hypot(p.x - start.x, p.y - start.y)
        : Math.abs((p.x - start.x) * dy - (p.y - start.y) * dx) / len;
    if (dist > maxDist) {
      maxDist = dist;
      maxIndex = i;
    }
  }
  if (maxDist > epsilon && maxIndex > 0) {
    const left = douglasPeucker(points.slice(0, maxIndex + 1), epsilon);
    const right = douglasPeucker(points.slice(maxIndex), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [start, end];
}

/**
 * Bake-ready contour ({points: [{x, y}], isClosed: true}) for a stroke:
 * interpolate → outline → simplify the closed ring. Null when degenerate.
 * Points are plain on-curve (the straight-brush commit shape); Fontra
 * converts on export. The core-tool graduation will cubic-fit instead.
 */
export function strokeToContour(points, { epsilon = 1.2, ...outlineOpts } = {}) {
  if (!points || points.length < 2) return null;
  const samples = interpolateStroke(points);
  const ring = buildOutline(samples, outlineOpts);
  if (ring.length < 4) return null;
  const simplified = douglasPeucker([...ring, ring[0]], epsilon);
  const contourPoints = simplified
    .slice(0, -1)
    .map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }))
    .filter((p, i, arr) => i === 0 || p.x !== arr[i - 1].x || p.y !== arr[i - 1].y);
  if (contourPoints.length < 3) return null;
  // Closing edge must not collapse onto the first point after rounding.
  const last = contourPoints[contourPoints.length - 1];
  const first = contourPoints[0];
  if (last.x === first.x && last.y === first.y) contourPoints.pop();
  return contourPoints.length >= 3 ? { points: contourPoints, isClosed: true } : null;
}

/**
 * Nearest point on the dense sample polyline. Returns the distance, the
 * nearest sample position, and the owning dot-segment + t (for inserting a
 * dot whose width matches the profile there).
 */
export function nearestOnSpine(point, samples) {
  if (!samples?.length) return null;
  let best = { distance: Infinity, x: samples[0].x, y: samples[0].y, sampleIndex: 0 };
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 < DEDUPE_EPS ? 0 : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
    const x = a.x + dx * t;
    const y = a.y + dy * t;
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < best.distance) {
      best = { distance, x, y, sampleIndex: i, t };
    }
  }
  return best;
}

/** New dot list with a dot inserted on segment `segmentIndex` at t (width from the profile). */
export function insertDot(points, segmentIndex, t, x, y) {
  const out = points.slice();
  const at = Math.min(out.length - 1, Math.max(0, segmentIndex));
  const dot = { x: Math.round(x), y: Math.round(y), w: clampWidth(widthAt(points, at, t)) };
  out.splice(at + 1, 0, dot);
  return out;
}

/** Signed area of a ring; positive = counter-clockwise in y-up space. */
export function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    area += p.x * q.y - q.x * p.y;
  }
  return area / 2;
}
