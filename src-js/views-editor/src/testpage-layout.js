// Text on a page: where lines end, and where everything goes. All in points, with y
// going down from the top of the page.
import { getPageSize, POINTS_PER_MM } from "./testpage-data.js";

const FIRST_BASELINE = 0.8; // Below the top of a block, in ems

const isSpace = (character) => /^[ \t\u2000-\u200b\u3000]$/.test(character);
const isIdeograph = (character) => character >= "\u2e80" && character < "\ufb00";
const canBreakAfter = (character) =>
  isSpace(character) ||
  /^[-\u2010\u2012-\u2014]$/.test(character) ||
  isIdeograph(character);

// Divide a paragraph into lines. `advances` has the width of each character. Returns
// [start, end] pairs, without the spaces around a line break.
export function breakLines(characters, advances, maxWidth) {
  const lines = [];
  let start = 0;
  while (start < characters.length) {
    let width = 0; // Up to and including the last character that isn't a space
    let spaces = 0;
    let end; // The last possible line break that fits
    let i = start;
    for (; i < characters.length; i++) {
      if (isSpace(characters[i])) {
        spaces += advances[i];
      } else {
        if (width + spaces + advances[i] > maxWidth + 0.001 && i > start) {
          break;
        }
        width += spaces + advances[i];
        spaces = 0;
      }
      if (canBreakAfter(characters[i])) {
        end = i + 1;
      }
    }
    if (i >= characters.length) {
      end = characters.length;
    }
    end ??= i; // One long word
    let visibleEnd = end;
    while (visibleEnd > start && isSpace(characters[visibleEnd - 1])) {
      visibleEnd--;
    }
    lines.push([start, visibleEnd]);
    start = end;
  }
  return lines.length ? lines : [[0, 0]];
}

// Give the glyphs of a line their place. `glyphs` have an advance and an offset, in
// points. Returns the x of each.
export function placeLine(glyphs, { align, maxWidth, tracking, isLastLine, isRTL }) {
  const width = glyphs.reduce(
    (sum, { advance }) => sum + advance + (advance ? tracking : 0),
    glyphs.length ? -tracking : 0
  );
  const free = maxWidth - width;
  let x = 0;
  let wordSpace = 0;
  if (align === "justify") {
    const numSpaces = glyphs.filter(({ isSpace }) => isSpace).length;
    if (!isLastLine && numSpaces && free > 0) {
      wordSpace = free / numSpaces;
    } else if (isRTL) {
      x = free;
    }
  } else if (align === "center") {
    x = free / 2;
  } else if (align === "right") {
    x = free;
  }
  return glyphs.map(({ advance, offset, isSpace }) => {
    const position = x + offset;
    x += advance + (advance ? tracking : 0) + (isSpace ? wordSpace : 0);
    return position;
  });
}

// `setText(blockName, width)` returns promises for lines, each with { items, isEnd }.
// An item has an x, relative to the line. Returns where all lines and blocks are.
export async function layoutPage(page, setText) {
  const { width, height } = getPageSize(page);
  const size = { width: width * POINTS_PER_MM, height: height * POINTS_PER_MM };
  const margin = page.margin * POINTS_PER_MM;
  const inner = { width: size.width - 2 * margin, bottom: size.height - margin };
  const lines = [];
  const blocks = {};
  const overflow = {};
  const pitch = (block) => block.size * block.lineHeight;

  const setColumn = (name, blockLines, x, top, bottom, columnWidth) => {
    const block = page.blocks[name];
    // The last line doesn't need the space below it
    const numLines = Math.max(
      0,
      Math.floor((bottom - top - block.size) / pitch(block) + 1.001)
    );
    const placed = blockLines.slice(0, numLines);
    placed.forEach((line, i) =>
      lines.push({
        ...line,
        block: name,
        x,
        y: top + FIRST_BASELINE * block.size + i * pitch(block),
      })
    );
    if (placed.length) {
      const columnHeight = (placed.length - 1) * pitch(block) + block.size;
      const { height: blockHeight = 0 } = blocks[name] ?? {};
      blocks[name] = {
        x: margin,
        y: top,
        width: x + columnWidth - margin,
        height: Math.max(blockHeight, columnHeight),
      };
    }
    return blockLines.slice(numLines);
  };

  const hasText = (blockLines) => blockLines.some(({ items }) => items.length);

  // The caption is at the bottom of the page, the rest goes above it
  let { bottom } = inner;
  const caption = await setText("caption", inner.width);
  if (hasText(caption)) {
    const { caption: block } = page.blocks;
    const captionHeight = (caption.length - 1) * pitch(block) + block.size;
    const top = Math.max(margin, bottom - captionHeight);
    setColumn("caption", caption, margin, top, bottom, inner.width);
    bottom = top - pitch(page.blocks.body);
  }

  let y = margin;
  for (const name of ["title", "intro"]) {
    const blockLines = await setText(name, inner.width);
    if (hasText(blockLines)) {
      const rest = setColumn(name, blockLines, margin, y, bottom, inner.width);
      if (hasText(rest)) {
        overflow[name] = true;
      }
      const block = page.blocks[name];
      y +=
        (blocks[name]?.height ?? 0) + 0.35 * block.size + 1.2 * page.blocks.body.size;
    }
  }

  const { body } = page.blocks;
  const gap = Math.max(12, 2 * body.size);
  const columnWidth = (inner.width - (body.columns - 1) * gap) / body.columns;
  let rest = await setText("body", columnWidth);
  if (hasText(rest)) {
    for (let i = 0; i < body.columns && rest.length; i++) {
      const x = margin + i * (columnWidth + gap);
      rest = setColumn("body", rest, x, y, bottom, columnWidth);
    }
    if (hasText(rest)) {
      overflow.body = true;
    }
  }
  return { size, lines, blocks, overflow };
}
