// Pure geometry for the Control Grid plugin.
//
// The grid is a family of parallel lines at `offset + index * spacing`.
// Keeping this free of DOM and localStorage lets the node test suite
// exercise it directly.

// A hard cap: a tiny spacing over a huge view must not freeze the canvas.
export const MAX_LINES = 5000;

// `count` lines spread evenly from min to max, both edges included.
// This is the "letter box" mode: the number of lines is fixed, the spacing
// follows the size of the box.
export function evenlySpacedLines({ min, max, count, majorEvery = 0 }) {
  const lines = [];
  if (
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    !Number.isFinite(count) ||
    !(max > min) ||
    !(count >= 1)
  ) {
    return lines;
  }

  const lineCount = Math.min(Math.round(count), MAX_LINES);
  if (lineCount === 1) {
    lines.push({ index: 0, position: min, major: majorEvery > 0 });
    return lines;
  }

  const step = (max - min) / (lineCount - 1);
  for (let index = 0; index < lineCount; index++) {
    lines.push({
      index,
      // The last line is pinned to max so rounding never leaves a gap.
      position: index === lineCount - 1 ? max : min + index * step,
      major: majorEvery > 0 && index % majorEvery === 0,
    });
  }
  return lines;
}

// Move grid lines onto nearby metric lines (baseline, x-height, ...).
// Each metric claims at most one line and each line is claimed once, so two
// lines never collapse into one.
export function snapLinesToMetrics(lines, metrics, threshold) {
  if (!(threshold > 0) || !lines.length || !metrics.length) {
    return lines;
  }
  const snapped = lines.map((line) => ({ ...line }));
  const candidates = [];

  for (const metric of metrics) {
    if (!Number.isFinite(metric)) {
      continue;
    }
    let bestIndex = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < snapped.length; i++) {
      const distance = Math.abs(snapped[i].position - metric);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = i;
      }
    }
    if (bestIndex >= 0 && bestDistance <= threshold) {
      candidates.push({ metric, index: bestIndex, distance: bestDistance });
    }
  }

  // The closest metric/line pair wins when two metrics compete for a line.
  candidates.sort((a, b) => a.distance - b.distance);
  const used = new Set();
  for (const { metric, index } of candidates) {
    if (used.has(index)) {
      continue;
    }
    used.add(index);
    snapped[index] = { ...snapped[index], position: metric, snapped: true };
  }
  return snapped;
}

export function axisLines({ min, max, spacing, offset = 0, majorEvery = 0 }) {
  const lines = [];
  if (
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    !Number.isFinite(spacing) ||
    !(spacing > 0) ||
    !(max > min)
  ) {
    return lines;
  }

  // A tiny tolerance keeps a line sitting exactly on the edge from being
  // dropped by floating-point noise.
  const epsilon = spacing * 1e-6;
  const firstIndex = Math.ceil((min - offset - epsilon) / spacing);
  const lastIndex = Math.floor((max - offset + epsilon) / spacing);

  for (
    let index = firstIndex;
    index <= lastIndex && lines.length < MAX_LINES;
    index++
  ) {
    // Math.ceil can return -0: normalize it so indices and positions
    // compare cleanly.
    index = index === 0 ? 0 : index;
    lines.push({
      index,
      position: offset + index * spacing,
      // `index % majorEvery === 0` also works for negative indices
      // (-5 % 5 is -0, which compares equal to 0).
      major: majorEvery > 0 && index % majorEvery === 0,
    });
  }
  return lines;
}
