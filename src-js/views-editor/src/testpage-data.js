// The test page: a sheet of paper with text in the font that is being designed. This
// module has its data and some calculations, but nothing about the font or the screen.

import {
  completeObjects,
  completeOrder,
  packObjects,
  round,
} from "./testpage-objects.js";

export const TEST_PAGES_KEY = "fontra.testPages";
const DATA_VERSION = 1;

export const POINTS_PER_MM = 72 / 25.4;

// Portrait, in millimeters
export const FORMATS = {
  A1: [594, 841],
  A2: [420, 594],
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  A6: [105, 148],
  B1: [707, 1000],
  B2: [500, 707],
  B3: [353, 500],
  B4: [250, 353],
  B5: [176, 250],
  letter: [215.9, 279.4],
  tabloid: [279.4, 431.8],
  square: [210, 210],
};

export const BLOCKS = ["title", "intro", "body", "caption"];
const BACK_TO_FRONT = [...BLOCKS].reverse();
export const ALIGNMENTS = ["left", "center", "right", "justify"];

export const COLOR_PRESETS = [
  { id: "black-on-white", ink: "#000000", paper: "#ffffff" },
  { id: "white-on-black", ink: "#ffffff", paper: "#000000" },
  { id: "book-paper", ink: "#231f1a", paper: "#f6f0e1" },
  { id: "newsprint", ink: "#2b2a28", paper: "#d6d1c4" },
  { id: "black-on-gray", ink: "#000000", paper: "#808080" },
  { id: "white-on-gray", ink: "#ffffff", paper: "#808080" },
  { id: "white-on-blue", ink: "#ffffff", paper: "#1d3fae" },
  { id: "black-on-yellow", ink: "#000000", paper: "#ffd400" },
  { id: "red-on-white", ink: "#c8102e", paper: "#ffffff" },
  { id: "blue-on-red", ink: "#1d3fae", paper: "#e0312f" },
];

const DEFAULT_PAGE = {
  format: "A4",
  landscape: false,
  margin: 20,
  ink: "#000000",
  paper: "#ffffff",
};

// The running text. Sizes are in points, on A4. A block with an x, y and width was
// moved by hand, all others follow each other on the page.
const DEFAULT_BLOCKS = {
  title: {
    size: 64,
    lineHeight: 1,
    tracking: 0,
    align: "left",
    rotation: 0,
    type: "text",
  },
  intro: {
    size: 18,
    lineHeight: 1.3,
    tracking: 0,
    align: "left",
    rotation: 0,
    type: "text",
  },
  body: {
    size: 10,
    lineHeight: 1.4,
    tracking: 0,
    align: "left",
    rotation: 0,
    type: "text",
    columns: 2,
  },
  caption: {
    size: 7,
    lineHeight: 1.4,
    tracking: 0,
    align: "left",
    rotation: 0,
    type: "text",
  },
};

export function getPageSize({ format, landscape }) {
  const [width, height] = FORMATS[format] ?? FORMATS[DEFAULT_PAGE.format];
  return landscape ? { width: height, height: width } : { width, height };
}

// A poster needs larger text than a book. Text for reading grows less than titles do.
function getDefaultSize(blockName, page) {
  const { width, height } = getPageSize(page);
  const factor = Math.sqrt((width * height) / (210 * 297));
  const size = DEFAULT_BLOCKS[blockName].size;
  const isReading = blockName === "body" || blockName === "caption";
  const scaled = size * (isReading ? Math.max(0.85, factor ** 0.75) : factor);
  return scaled < 20 ? Math.round(scaled * 2) / 2 : Math.round(scaled);
}

const isObject = (value) => !!value && typeof value === "object";

export function getStoredPage(customData) {
  const page = customData?.[TEST_PAGES_KEY]?.pages?.[0];
  return isObject(page) ? page : {};
}

// The stored page only has what was changed. This adds everything else.
export function completePage(stored) {
  const page = { ...DEFAULT_PAGE, ...stored };
  if (!FORMATS[page.format]) {
    page.format = DEFAULT_PAGE.format;
  }
  page.blocks = Object.fromEntries(
    BLOCKS.map((name) => [
      name,
      {
        ...DEFAULT_BLOCKS[name],
        size: getDefaultSize(name, page),
        location: {},
        ...stored.blocks?.[name],
      },
    ])
  );
  page.objects = completeObjects(stored.objects);
  page.order = completeOrder(stored.order, [
    ...BACK_TO_FRONT,
    ...Object.keys(page.objects),
  ]);
  return page;
}

export const getItem = (page, id) => page.blocks[id] ?? page.objects[id];

// Change items of a stored page, in place
export function editItems(stored, changes) {
  for (const [id, values] of Object.entries(changes)) {
    const isBlock = BLOCKS.includes(id);
    if (isBlock || stored.objects?.[id]) {
      const items = isBlock ? (stored.blocks ??= {}) : stored.objects;
      items[id] = { ...items[id], ...values };
    }
  }
  return stored;
}

// Give the running text a place of its own, where it is now, so that moving one block
// doesn't move the others. `boxes` are from layoutPage().
export function freezeBlocks(stored, boxes) {
  const { blocks } = completePage(stored);
  const places = Object.entries(blocks)
    .filter(([name, { x }]) => x === undefined && boxes[name])
    .map(([name, { columns = 1 }]) => {
      const { x, y, width, height } = boxes[name];
      const place = { x: round(x), y: round(y), width: round(width) };
      // Columns don't all have the same height
      return [name, columns > 1 ? { ...place, height: round(height) } : place];
    });
  return editItems(stored, Object.fromEntries(places));
}

// Leave out what is the same as without it. Never stores null or undefined.
export function packPage(stored) {
  const defaults = completePage({ ...stored, blocks: {} });
  const packed = {};
  for (const [key, value] of Object.entries(stored)) {
    if (
      !["blocks", "objects", "order"].includes(key) &&
      value != null &&
      value !== DEFAULT_PAGE[key]
    ) {
      packed[key] = value;
    }
  }
  const blocks = {};
  for (const [name, block] of Object.entries(stored.blocks ?? {})) {
    const entries = Object.entries(block).filter(
      ([key, value]) =>
        value != null &&
        value !== defaults.blocks[name]?.[key] &&
        !(isObject(value) && !Object.keys(value).length)
    );
    if (entries.length) {
      blocks[name] = Object.fromEntries(entries);
    }
  }
  if (Object.keys(blocks).length) {
    packed.blocks = blocks;
  }
  if (Object.keys(stored.objects ?? {}).length) {
    packed.objects = packObjects(stored.objects);
  }
  // Files don't keep the order of the objects themselves
  const objectIds = Object.keys(stored.objects ?? {});
  const order = completeOrder(stored.order, [...BACK_TO_FRONT, ...objectIds]);
  if (objectIds.length || order.join() !== BACK_TO_FRONT.join()) {
    packed.order = order;
  }
  return packed;
}

// `customData` gets changed
export function storePage(customData, stored) {
  const page = packPage(stored);
  if (Object.keys(page).length) {
    customData[TEST_PAGES_KEY] = {
      ...customData[TEST_PAGES_KEY],
      version: DATA_VERSION,
      pages: [page, ...(customData[TEST_PAGES_KEY]?.pages?.slice(1) ?? [])],
    };
  } else {
    delete customData[TEST_PAGES_KEY];
  }
}

// === Contrast ===

export function parseColor(color) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  return match ? match.slice(1).map((hex) => parseInt(hex, 16) / 255) : [0, 0, 0];
}

function getLuminance(color) {
  const [r, g, b] = parseColor(color).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// From 1 (the same color) to 21 (black on white), as in the guidelines for the web
export function getContrast(color1, color2) {
  const [dark, light] = [getLuminance(color1), getLuminance(color2)].sort(
    (a, b) => a - b
  );
  return (light + 0.05) / (dark + 0.05);
}

export function rateContrast(contrast) {
  return contrast >= 7
    ? "high"
    : contrast >= 4.5
      ? "good"
      : contrast >= 3
        ? "large-only"
        : "low";
}
