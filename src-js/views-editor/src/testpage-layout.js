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

// Where the text cursor goes in a line: { index, x } for each place in the text. Some
// characters have no glyph of their own, because they are part of a ligature.
export function getCarets(glyphs, indices, isRTL) {
  const starts = new Map(); // cluster -> x before it
  let end = 0;
  for (const { cluster, left, advance } of glyphs) {
    const x = isRTL ? left + advance : left;
    const other = starts.get(cluster) ?? x;
    starts.set(cluster, isRTL ? Math.max(other, x) : Math.min(other, x));
  }
  if (glyphs.length) {
    const lefts = glyphs.map(({ left }) => left);
    const rights = glyphs.map(({ left, advance }) => left + advance);
    end = isRTL ? Math.min(...lefts) : Math.max(...rights);
  }
  const last = indices.length - 1;
  starts.set(last, end);
  const known = [...starts.keys()].sort((a, b) => a - b);
  return indices.map((index, i) => {
    if (starts.has(i)) {
      return { index, x: starts.get(i) };
    }
    const before = known.findLast((k) => k < i);
    const after = known.find((k) => k > i);
    if (before === undefined) {
      return { index, x: starts.get(after) };
    }
    const [from, to] = [starts.get(before), starts.get(after)];
    return { index, x: from + ((to - from) * (i - before)) / (after - before) };
  });
}

const hasText = (lines) => lines.some(({ items }) => items.length);

// A text with a place of its own. Without a height, it is as high as its lines.
async function layoutFrame(id, item, setText) {
  const { x, y, width, size, lineHeight, columns = 1 } = item;
  const pitch = size * lineHeight;
  const gap = Math.max(12, 2 * size);
  const columnWidth = Math.max(1, (width - (columns - 1) * gap) / columns);
  const lines = await setText(id, columnWidth);
  const numLines = item.height
    ? Math.max(1, Math.floor((item.height - size) / pitch + 1.01))
    : Math.ceil(lines.length / columns);
  const placed = lines.slice(0, numLines * columns).map((line, i) => ({
    ...line,
    block: id,
    x: x + Math.floor(i / numLines) * (columnWidth + gap),
    y: y + FIRST_BASELINE * size + (i % numLines) * pitch,
  }));
  return {
    lines: placed,
    box: {
      x,
      y,
      width,
      height: item.height ?? (Math.min(numLines, lines.length) - 1) * pitch + size,
    },
    isOverflowing: hasText(lines.slice(placed.length)),
  };
}

export const isPlaced = (item) => item.x !== undefined;

// `setText(id, width)` returns promises for lines, each with { items }. An item has an
// x, relative to the line. Returns where all lines and texts are.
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
      Math.floor((bottom - top - block.size) / pitch(block) + 1.01)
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
        width: inner.width,
        height: Math.max(blockHeight, columnHeight),
      };
    }
    return blockLines.slice(numLines);
  };

  // Blocks that were moved are not part of the flow
  const setFlowingText = async (name, maxWidth) =>
    isPlaced(page.blocks[name]) ? [] : await setText(name, maxWidth);

  // The caption is at the bottom of the page, the rest goes above it
  let { bottom } = inner;
  const caption = await setFlowingText("caption", inner.width);
  if (hasText(caption)) {
    const { caption: block } = page.blocks;
    const captionHeight = (caption.length - 1) * pitch(block) + block.size;
    const top = Math.max(margin, bottom - captionHeight);
    setColumn("caption", caption, margin, top, bottom, inner.width);
    bottom = top - pitch(page.blocks.body);
  }

  let y = margin;
  for (const name of ["title", "intro"]) {
    const blockLines = await setFlowingText(name, inner.width);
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
  let rest = await setFlowingText("body", columnWidth);
  if (hasText(rest)) {
    for (let i = 0; i < body.columns && rest.length; i++) {
      const x = margin + i * (columnWidth + gap);
      rest = setColumn("body", rest, x, y, bottom, columnWidth);
    }
    if (hasText(rest)) {
      overflow.body = true;
    }
  }

  for (const [id, item] of Object.entries({ ...page.blocks, ...page.objects })) {
    if (item.type === "text" && isPlaced(item)) {
      const frame = await layoutFrame(id, item, setText);
      lines.push(...frame.lines);
      blocks[id] = frame.box;
      if (frame.isOverflowing) {
        overflow[id] = true;
      }
    }
  }
  return { size, margin, lines, blocks, overflow };
}
