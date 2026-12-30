// scan.js — reading letters in a scanned page. Pure arithmetic on pixels, so
// that it can be tested without a browser.
//
// A "page" is { gray, width, height }: one byte for each pixel, 0 is black.
// A "line" is where a line of text stands: { x, y, angle }, one point of the
// baseline in pixels and its slope in radians. Rows count downwards.

export function toGray(rgba) {
  const gray = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    // Transparent pixels count as paper.
    const alpha = rgba[j + 3] / 255;
    const value = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
    gray[i] = Math.round(value * alpha + 255 * (1 - alpha));
  }
  return gray;
}

/** The level that separates ink from paper best (Otsu's method). */
export function inkLevel(gray) {
  const counts = new Array(256).fill(0);
  for (const value of gray) counts[value]++;
  let sum = 0;
  counts.forEach((count, value) => (sum += count * value));
  let [dark, darkSum, best, first, last] = [0, 0, -1, 128, 128];
  for (let value = 0; value < 256; value++) {
    dark += counts[value];
    if (!dark) continue;
    const light = gray.length - dark;
    if (!light) break;
    darkSum += counts[value] * value;
    const distance = darkSum / dark - (sum - darkSum) / light;
    const between = dark * light * distance * distance;
    if (between > best) {
      [best, first, last] = [between, value, value];
    } else if (between === best) {
      last = value;
    }
  }
  // Several levels can be equally good. The middle leaves room on both sides.
  return Math.round((first + last) / 2) + 1;
}

/** Connected pieces of ink inside a rectangle: [{ xMin, yMin, xMax, yMax, area }].
 *  xMax and yMax lie just outside the piece. */
export function findPieces(page, level, rect) {
  const { gray, width, height } = page;
  const x0 = Math.max(0, Math.floor(rect.xMin));
  const y0 = Math.max(0, Math.floor(rect.yMin));
  const x1 = Math.min(width, Math.ceil(rect.xMax));
  const y1 = Math.min(height, Math.ceil(rect.yMax));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return [];
  const seen = new Uint8Array(w * h);
  const isInk = (x, y) => gray[(y + y0) * width + x + x0] < level;
  const pieces = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !isInk(start % w, Math.floor(start / w))) continue;
    const piece = { xMin: w, yMin: h, xMax: 0, yMax: 0, area: 0 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const index = stack.pop();
      const x = index % w;
      const y = (index - x) / w;
      piece.area++;
      if (x < piece.xMin) piece.xMin = x;
      if (x >= piece.xMax) piece.xMax = x + 1;
      if (y < piece.yMin) piece.yMin = y;
      if (y >= piece.yMax) piece.yMax = y + 1;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const next = ny * w + nx;
          if (!seen[next] && isInk(nx, ny)) {
            seen[next] = 1;
            stack.push(next);
          }
        }
      }
    }
    pieces.push({
      xMin: piece.xMin + x0,
      yMin: piece.yMin + y0,
      xMax: piece.xMax + x0,
      yMax: piece.yMax + y0,
      area: piece.area,
    });
  }
  return pieces;
}

const union = (a, b) => ({
  xMin: Math.min(a.xMin, b.xMin),
  yMin: Math.min(a.yMin, b.yMin),
  xMax: Math.max(a.xMax, b.xMax),
  yMax: Math.max(a.yMax, b.yMax),
});

/** The baseline's row at column x. */
export const baselineAt = (line, x) => line.y + (x - line.x) * Math.tan(line.angle);

/**
 * The box of the letter at a point, or null. Pieces above and below each other
 * belong together, such as the dot and the stem of an i. `size` is the height
 * of an x in pixels.
 */
export function letterAt(page, level, line, size, x, y) {
  const base = baselineAt(line, x);
  const rect = {
    xMin: x - size * 3,
    xMax: x + size * 3,
    yMin: base - size * 2.3,
    yMax: base + size * 1.1,
  };
  const speck = Math.max(3, size * size * 0.002);
  const pieces = findPieces(page, level, rect).filter(({ area }) => area >= speck);
  const distance = (p) =>
    Math.hypot(
      Math.max(p.xMin - x, 0, x - p.xMax),
      Math.max(p.yMin - y, 0, y - p.yMax)
    );
  // Of all boxes around the point, the smallest one is meant.
  const [picked] = pieces
    .filter((p) => distance(p) <= size * 0.2)
    .sort((a, b) => distance(a) - distance(b) || a.area - b.area);
  if (!picked) return null;
  let box = union(picked, picked);
  // A piece that the window cuts off belongs to another letter or line.
  const isWhole = (p) =>
    p.xMin > rect.xMin &&
    p.xMax < rect.xMax &&
    p.yMin > rect.yMin &&
    p.yMax < rect.yMax;
  let rest = pieces.filter((p) => p !== picked && isWhole(p));
  for (let grown = true; grown;) {
    grown = false;
    rest = rest.filter((p) => {
      const shared = Math.min(p.xMax, box.xMax) - Math.max(p.xMin, box.xMin);
      if (shared < Math.min(p.xMax - p.xMin, box.xMax - box.xMin) * 0.6) return true;
      box = union(box, p);
      grown = true;
      return false;
    });
  }
  return box;
}

/** The runs of ink on one row: [[from, to]], measured to parts of a pixel. */
export function inkRuns(page, level, y, xMin, xMax) {
  const { gray, width } = page;
  const row = Math.round(y) * width;
  const runs = [];
  // Where the grey between two neighbours passes the level.
  const edge = (x) => {
    const [a, b] = [gray[row + x - 1], gray[row + x]];
    return x - 0.5 + (a === b ? 0.5 : (level - a) / (b - a));
  };
  let from = null;
  for (
    let x = Math.max(1, Math.floor(xMin));
    x < Math.min(width, Math.ceil(xMax));
    x++
  ) {
    const [before, now] = [gray[row + x - 1] < level, gray[row + x] < level];
    if (now && !before) from = edge(x);
    if (!now && before && from !== null) {
      runs.push([from, edge(x)]);
      from = null;
    }
  }
  return runs;
}

/** From two clicks on the baseline to a line. */
export function lineThrough(a, b) {
  const [left, right] = a.x <= b.x ? [a, b] : [b, a];
  const width = right.x - left.x;
  if (width < 1) return null;
  return { x: left.x, y: left.y, angle: Math.atan2(right.y - left.y, width) };
}

/** How far a point stands above the baseline, in pixels, on a sloping page too. */
export const heightAbove = (line, { x, y }) =>
  (baselineAt(line, x) - y) * Math.cos(line.angle);

/**
 * How to put a letter behind a glyph. `scale` is font units per pixel, `left` is
 * where the ink should start, in units. The picture is turned until its
 * baseline is level, so all numbers in the result are for the straight picture.
 *
 *   crop    { width, height } of the picture, { x, y } the point of the page
 *           that comes to its `origin`
 *   translateX, translateY, scale    where Fontra must put the picture
 */
export function placement(box, line, scale, left, margin) {
  const middle = (box.xMin + box.xMax) / 2;
  const pivot = { x: middle, y: baselineAt(line, middle) };
  const cos = Math.cos(-line.angle);
  const sin = Math.sin(-line.angle);
  const corners = [
    [box.xMin, box.yMin],
    [box.xMax, box.yMin],
    [box.xMin, box.yMax],
    [box.xMax, box.yMax],
  ].map(([x, y]) => {
    const [dx, dy] = [x - pivot.x, y - pivot.y];
    return [dx * cos - dy * sin, dx * sin + dy * cos];
  });
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const inkLeft = Math.min(...xs);
  const inkRight = Math.max(...xs);
  const originX = Math.ceil(margin - inkLeft);
  const originY = Math.ceil(margin - Math.min(...ys));
  const width = Math.ceil(originX + inkRight + margin);
  // The baseline has to be in the picture, also for a quotation mark.
  const height = Math.ceil(originY + Math.max(0, ...ys) + margin);
  return {
    crop: { width, height, x: pivot.x, y: pivot.y, origin: { x: originX, y: originY } },
    scale,
    translateX: left - (originX + inkLeft) * scale,
    translateY: -(height - originY) * scale,
    inkWidth: (inkRight - inkLeft) * scale,
  };
}
