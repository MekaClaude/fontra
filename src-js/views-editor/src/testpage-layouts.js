// Ready-made pages to show a font with. They are ordinary items, so that everything can
// be changed afterwards.
import { BLOCKS } from "./testpage-data.js";
import { round } from "./testpage-objects.js";

export const LAYOUTS = ["standard", "poster", "alphabet", "sizes", "masters"];

const ROW_SIZES = [120, 96, 72, 60, 48, 36, 28, 22, 18, 14, 12, 10, 8]; // On A4
const MAX_MASTERS = 9;
const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
const FIGURES = "0123456789&?!.,;:";

const hide = (names) => Object.fromEntries(names.map((name) => [name, { text: "" }]));

// `tools` have the `size` and `margin` of the page in points, the texts of the `sample`,
// the `masters` as { name, location }, and functions to measure with:
//   glyphName                         a good letter to show large
//   hasCharacter(character)
//   getGlyph(name)                    the bounds of a glyph, in ems
//   fit(text, width, height, style)   the largest size that fits
//   fitLine(text, width, style)       the first words that fit in a line
// Returns { blocks, objects }.
export async function makeLayout(id, tools) {
  const { size, margin } = tools;
  const area = {
    x: margin,
    y: margin,
    width: size.width - 2 * margin,
    height: size.height - 2 * margin,
  };
  const make = { poster, alphabet, sizes, masters }[id];
  return make ? await make(tools, area) : { blocks: {}, objects: {} };
}

const place = ({ x, y, width }) => ({ x: round(x), y: round(y), width: round(width) });

async function makeTitle({ sample, fit }, area, height) {
  const size = await fit(sample.title, area.width, height, { maxLines: 1 });
  return { ...place(area), size, align: "left" };
}

async function poster(tools, area) {
  const { size, glyphName, getGlyph } = tools;
  const title = await makeTitle(tools, area, 0.14 * area.height);
  const captionSize = Math.max(7, round(size.width / 70));
  const { bounds } = await getGlyph(glyphName);
  const [top, bottom] = [0.2 * area.height, 0.9 * area.height];
  const [width, height] = [bounds.xMax - bounds.xMin, bounds.yMax - bounds.yMin];
  const glyphSize = Math.floor(Math.min(area.width / width, (bottom - top) / height));
  return {
    blocks: {
      ...hide(["intro", "body"]),
      title,
      caption: {
        ...place({ ...area, y: area.y + area.height - 1.1 * captionSize }),
        size: captionSize,
      },
    },
    objects: {
      letter: {
        type: "glyph",
        glyph: glyphName,
        size: glyphSize,
        x: round(size.width / 2 - ((bounds.xMin + bounds.xMax) / 2) * glyphSize),
        y: round(
          area.y + (top + bottom) / 2 + ((bounds.yMin + bounds.yMax) / 2) * glyphSize
        ),
      },
    },
  };
}

async function alphabet(tools, area) {
  const { hasCharacter, fit, sample } = tools;
  const keep = (letters) => [...letters].filter(hasCharacter).join("");
  let rows = [UPPERCASE, LOWERCASE, FIGURES].map(keep).filter(Boolean);
  if (!rows.length) {
    rows = [sample.body]; // A font for another script
  }
  const title = await makeTitle(tools, area, 0.1 * area.height);
  const top = area.y + 0.16 * area.height;
  const rowHeight = (area.y + area.height - top) / rows.length;
  const style = { lineHeight: 1.15 };
  const sizes = [];
  for (const row of rows) {
    sizes.push(await fit(row, area.width, 0.88 * rowHeight, style));
  }
  const objects = Object.fromEntries(
    rows.map((text, i) => [
      `letters${i + 1}`,
      {
        type: "text",
        text,
        size: Math.min(...sizes),
        ...style,
        ...place({ ...area, y: top + i * rowHeight }),
      },
    ])
  );
  return { blocks: { ...hide(["intro", "body", "caption"]), title }, objects };
}

// Rows with a label at the left
async function makeRows({ size, hasCharacter }, rows) {
  const labelSize = Math.max(6, round(size.width / 85));
  const objects = {};
  rows.forEach(({ label, y, ...row }, i) => {
    if ([...label].every(hasCharacter)) {
      objects[`label${i + 1}`] = {
        type: "text",
        text: label,
        size: labelSize,
        x: row.labelX,
        // On the same baseline
        y: round(y + 0.8 * (row.size - labelSize)),
        width: row.labelWidth,
      };
    }
    const { labelX, labelWidth, ...text } = row;
    objects[`row${i + 1}`] = { type: "text", y: round(y), lineHeight: 1, ...text };
  });
  return { blocks: hide(BLOCKS), objects };
}

async function sizes(tools, area) {
  const { size, sample, fitLine } = tools;
  const labelWidth = round(0.08 * area.width);
  const scale = size.width / 595;
  const total = ROW_SIZES.reduce((sum, value) => sum + 1.25 * value, 0) * scale;
  const fitted = scale * Math.min(1, area.height / total);
  const text = `${sample.title} ${sample.intro}`.replace(/\s+/g, " ");
  const rows = [];
  let { y } = area;
  for (const value of ROW_SIZES) {
    const rowSize = Math.round(value * fitted * 2) / 2;
    const x = round(area.x + labelWidth);
    const width = round(area.width - labelWidth);
    rows.push({
      label: `${rowSize}`,
      labelX: round(area.x),
      labelWidth,
      text: await fitLine(text, width, { size: rowSize }),
      size: rowSize,
      x,
      y,
      width,
    });
    y += 1.25 * rowSize;
  }
  return await makeRows(tools, rows);
}

async function masters(tools, area) {
  const { sample, fit } = tools;
  const shown = tools.masters.slice(0, MAX_MASTERS);
  const labelWidth = round(0.18 * area.width);
  const x = round(area.x + labelWidth);
  const width = round(area.width - labelWidth);
  const rowHeight = area.height / Math.max(shown.length, 3);
  const text = sample.title
    .split(/\s+/)
    .reduce((a, b) => (b.length > a.length ? b : a));
  const sizes = [];
  for (const { location } of shown) {
    sizes.push(await fit(text, width, 0.8 * rowHeight, { maxLines: 1, location }));
  }
  return await makeRows(
    tools,
    shown.map(({ name, location }, i) => ({
      label: name,
      labelX: round(area.x),
      labelWidth: round(labelWidth * 0.92),
      text,
      size: Math.min(...sizes),
      location,
      x,
      y: area.y + i * rowHeight,
      width,
    }))
  );
}
