import { translate } from "./texts.js";
// sheet.js — a printable A4 sheet with the font's own guide lines.
//
// Sketching between the real lines means a scan drops into the editor at the
// right proportions, instead of being squeezed to fit afterwards.

const PAGE = { width: 210, height: 297, margin: 14 };

const escapeXML = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]
  );

const LINES = [
  ["ascender", "ascender", false],
  ["capHeight", translate("cap height"), false],
  ["xHeight", "x-height", true],
  ["baseline", "baseline", true],
  ["descender", "descender", false],
];

export function sketchSheetSVG({
  metrics = {},
  word = "adhesion",
  title = "",
  rows = 4,
}) {
  const defaults = {
    ascender: 750,
    capHeight: 700,
    xHeight: 500,
    baseline: 0,
    descender: -250,
  };
  const m = Object.fromEntries(
    Object.entries(defaults).map(([name, value]) => [
      name,
      Number.isFinite(metrics[name]) ? metrics[name] : value,
    ])
  );
  const top = Math.max(m.ascender, m.capHeight);
  const span = Math.max(top - m.descender, 1);
  const headerHeight = 14;
  const rowHeight = (PAGE.height - 2 * PAGE.margin - headerHeight) / rows;
  const scale = (rowHeight * 0.82) / span;
  const right = PAGE.width - PAGE.margin;
  const parts = [];

  for (let row = 0; row < rows; row++) {
    const rowTop = PAGE.margin + headerHeight + row * rowHeight;
    const y = (value) => (rowTop + (top - value) * scale).toFixed(2);
    for (const [name, label, strong] of LINES) {
      parts.push(
        `<line x1="${PAGE.margin}" x2="${right}" y1="${y(m[name])}" y2="${y(m[name])}" ` +
          `stroke="#4a90c2" stroke-width="${strong ? 0.35 : 0.18}"` +
          `${strong ? "" : ' stroke-dasharray="1.5 1.5"'}/>`
      );
      if (row === 0) {
        // Cap height and ascender are often close: put their names at
        // opposite ends so they do not print over each other.
        const atRight = name === "capHeight";
        parts.push(
          `<text x="${atRight ? right : PAGE.margin}" y="${(+y(m[name]) - 0.6).toFixed(2)}" ` +
            `font-size="2.4" fill="#4a90c2"${atRight ? ' text-anchor="end"' : ""}>${label}</text>`
        );
      }
    }
  }

  const heading = [title, translate("Letters: %0", [...word].join(" "))]
    .filter(Boolean)
    .join("  ·  ");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.width}mm" height="${PAGE.height}mm" ` +
    `viewBox="0 0 ${PAGE.width} ${PAGE.height}" font-family="sans-serif">` +
    `<rect width="100%" height="100%" fill="white"/>` +
    `<text x="${PAGE.margin}" y="${PAGE.margin + 4}" font-size="4" fill="#222">${escapeXML(heading)}</text>` +
    parts.join("") +
    `</svg>`
  );
}
