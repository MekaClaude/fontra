import { SVGPath2D } from "@fontra/core/glyph-svg.js";

export const DEFAULT_WATERFALL_SIZES = [72, 48, 36, 24, 18, 14, 12];

export const SPACING_STRING_PRESETS = [
  "HOHOH",
  "nonon",
  "HHHHH",
  "nnnnn",
  "OOOOO",
  "ooooo",
];

export const KERNING_STRING_PRESETS = [
  "AVATAR",
  "ToTa",
  "LTAV",
  "Fafta",
  "Pony",
  "YoYo",
];

export function parseWaterfallSizes(value, fallback = DEFAULT_WATERFALL_SIZES) {
  const sizes = [];
  for (const part of String(value ?? "").split(/[\s,;]+/)) {
    if (!part) {
      continue;
    }
    const size = Number(part);
    if (!Number.isFinite(size) || size <= 0 || size > 400) {
      continue;
    }
    if (!sizes.includes(size)) {
      sizes.push(size);
    }
    if (sizes.length >= 16) {
      break;
    }
  }
  return sizes.length ? sizes.sort((a, b) => b - a) : [...fallback];
}

export function buildKerningProofString(kerningController, glyphMap, maxPairs = 8) {
  const kernData = kerningController?.kernData;
  const values = kernData?.values || {};
  const groupsSide1 = kernData?.groupsSide1 || {};
  const groupsSide2 = kernData?.groupsSide2 || {};

  const resolveCharacter = (name, groups) => {
    let glyphName;
    if (name.startsWith("@")) {
      const groupGlyphs = groups[name.slice(1)] || [];
      glyphName = groupGlyphs.find((gn) => glyphMap[gn]?.length);
    } else if (glyphMap[name]?.length) {
      glyphName = name;
    }
    if (!glyphName) {
      return null;
    }
    const codePoint = glyphMap[glyphName][0];
    return codePoint != null ? String.fromCodePoint(codePoint) : null;
  };

  const pairs = [];
  for (const [leftName, rightMap] of Object.entries(values)) {
    const left = resolveCharacter(leftName, groupsSide1);
    if (!left) {
      continue;
    }
    for (const [rightName, sourceValues] of Object.entries(rightMap || {})) {
      if (
        !Array.isArray(sourceValues) ||
        !sourceValues.some((value) => value != null && value !== 0)
      ) {
        continue;
      }
      const right = resolveCharacter(rightName, groupsSide2);
      if (!right) {
        continue;
      }
      const strength = Math.max(
        0,
        ...sourceValues
          .filter((value) => typeof value === "number")
          .map((value) => Math.abs(value))
      );
      pairs.push({ chunk: left + right, strength });
    }
  }

  pairs.sort((a, b) => b.strength - a.strength || a.chunk.localeCompare(b.chunk));

  const seen = new Set();
  const chunks = [];
  for (const { chunk } of pairs) {
    if (seen.has(chunk)) {
      continue;
    }
    seen.add(chunk);
    chunks.push(chunk);
    if (chunks.length >= maxPairs) {
      break;
    }
  }
  return chunks.join(" ");
}

function roundTo(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function makePositionedLineSvg(positionedLine, metrics, sizePt, label = "") {
  const { unitsPerEm, ascender, descender } = metrics;
  // Lines are positioned at their absolute y in the text (0, -lineHeight,
  // ...), but each line gets its own SVG: normalize by the line's origin so
  // the box doesn't grow with the line offset.
  const originY = positionedLine.origin?.y ?? 0;
  const rawBounds = positionedLine.bounds;
  const bounds = rawBounds
    ? {
        xMin: rawBounds.xMin,
        yMin: rawBounds.yMin - originY,
        xMax: rawBounds.xMax,
        yMax: rawBounds.yMax - originY,
      }
    : null;
  const xMin = bounds ? Math.min(bounds.xMin, 0) : 0;
  const xMax = bounds ? Math.max(bounds.xMax, xMin + 1) : 1;
  const topFont = Math.max(ascender, bounds?.yMax ?? ascender);
  const bottomFont = Math.min(descender, bounds?.yMin ?? descender);
  const widthUnits = Math.max(xMax - xMin, 1);
  const heightUnits = Math.max(topFont - bottomFont, 1);
  const scale = (sizePt * 96) / 72 / unitsPerEm;
  const widthPx = roundTo(widthUnits * scale);
  const heightPx = roundTo(heightUnits * scale);

  const pathParts = [];
  for (const item of positionedLine.glyphs || []) {
    const flattenedPath = item.glyph?.flattenedPath;
    if (!flattenedPath) {
      continue;
    }
    const svgPath = new SVGPath2D();
    flattenedPath.drawToPath2d(svgPath);
    const pathData = svgPath.getPath();
    if (!pathData) {
      continue;
    }
    pathParts.push(
      `<path d="${pathData}" transform="translate(${roundTo(
        item.x - xMin
      )} ${roundTo(item.y - originY)})"/>`
    );
  }
  if (!pathParts.length) {
    return "";
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="proof-line" ` +
    `viewBox="0 0 ${roundTo(widthUnits)} ${roundTo(heightUnits)}" ` +
    `width="${widthPx}" height="${heightPx}" role="img" aria-label="${escapeHtml(
      label
    )}">` +
    `<g transform="translate(0 ${roundTo(topFont)}) scale(1 -1)">` +
    pathParts.join("") +
    `</g></svg>`
  );
}

function renderLineSvgs(positionedLines, metrics, sizePt, label) {
  return positionedLines
    .map((positionedLine) =>
      makePositionedLineSvg(positionedLine, metrics, sizePt, label)
    )
    .filter(Boolean)
    .join("\n");
}

export function makeProofSheetHtml({
  familyName,
  text,
  metrics,
  waterfall,
  spacingSamples,
  kerningSamples,
  labels,
}) {
  const waterfallBlocks = waterfall
    .map(({ sizePt, positionedLines }) => {
      const svgs = renderLineSvgs(
        positionedLines,
        metrics,
        sizePt,
        `${sizePt} pt: ${text}`
      );
      return (
        `<section class="proof-block">` +
        `<div class="proof-size">${sizePt} pt</div>` +
        svgs +
        `</section>`
      );
    })
    .join("\n");

  const sampleBlock = (title, samples, sampleSizePt) => {
    if (!samples.length) {
      return "";
    }
    const blocks = samples
      .map(({ label, positionedLines }) => {
        const svgs = renderLineSvgs(positionedLines, metrics, sampleSizePt, label);
        return (
          `<div class="proof-sample">` +
          `<div class="proof-sample-label">${escapeHtml(label)}</div>` +
          svgs +
          `</div>`
        );
      })
      .join("\n");
    return `<section class="proof-section"><h2>${escapeHtml(
      title
    )}</h2>${blocks}</section>`;
  };

  const spacingHtml = sampleBlock(labels.spacing, spacingSamples, 28);
  const kerningHtml = sampleBlock(labels.kerning, kerningSamples, 28);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(labels.sheetTitle)} - ${escapeHtml(familyName)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 32px 40px 48px;
    background: #f4f4f4;
    color: #111;
    font-family: system-ui, sans-serif;
  }
  .page {
    max-width: 900px;
    margin: 0 auto;
    background: #fff;
    padding: 36px 44px 56px;
    box-shadow: 0 2px 12px #0002;
  }
  .toolbar {
    position: sticky;
    top: 0;
    display: flex;
    justify-content: flex-end;
    margin: 0 0 16px;
    z-index: 2;
  }
  .toolbar button {
    font: inherit;
    padding: 0.55em 1.1em;
    border-radius: 0.4em;
    border: 1px solid #555;
    background: #2a6fdb;
    color: white;
    cursor: pointer;
    font-weight: 600;
  }
  h1 {
    font-size: 1.35rem;
    margin: 0 0 0.15em;
  }
  .proof-subtitle {
    margin: 0 0 1.5em;
    color: #555;
    font-size: 0.95rem;
  }
  h2 {
    font-size: 1.05rem;
    border-bottom: 1px solid #ccc;
    padding-bottom: 0.25em;
    margin: 1.75em 0 0.75em;
  }
  .proof-block {
    padding: 0.35em 0 0.7em;
    border-bottom: 1px solid #eee;
    break-inside: avoid;
  }
  .proof-size {
    font-size: 0.72rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #777;
    margin-bottom: 0.15em;
  }
  .proof-line {
    display: block;
    max-width: 100%;
    height: auto;
    overflow: visible;
    margin: 0.1em 0;
    fill: #111;
  }
  .proof-sample {
    margin: 0.9em 0;
    break-inside: avoid;
  }
  .proof-sample-label {
    font-family: ui-monospace, monospace;
    font-size: 0.78rem;
    color: #555;
    margin-bottom: 0.15em;
  }
  @page {
    size: A4;
    margin: 12mm;
  }
  @media print {
    body {
      background: #fff;
      padding: 0;
    }
    .page {
      max-width: none;
      margin: 0;
      padding: 0;
      box-shadow: none;
    }
    .toolbar {
      display: none;
    }
  }
</style>
</head>
<body>
<div class="toolbar"><button type="button" onclick="window.print()">${escapeHtml(
    labels.print
  )}</button></div>
<div class="page">
<h1>${escapeHtml(familyName)}</h1>
<p class="proof-subtitle">${escapeHtml(text)}</p>
<section class="proof-section">
<h2>${escapeHtml(labels.waterfall)}</h2>
${waterfallBlocks}
</section>
${spacingHtml}
${kerningHtml}
</div>
</body>
</html>`;
}
