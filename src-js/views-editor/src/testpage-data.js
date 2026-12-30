// The test page: a sheet of paper with text in the font that is being designed. This
// module has its data and some calculations, but nothing about the font or the screen.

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

// Sizes in points, on A4
const DEFAULT_BLOCKS = {
  title: { size: 64, lineHeight: 1, tracking: 0, align: "left" },
  intro: { size: 18, lineHeight: 1.3, tracking: 0, align: "left" },
  body: { size: 10, lineHeight: 1.4, tracking: 0, align: "left", columns: 2 },
  caption: { size: 7, lineHeight: 1.4, tracking: 0, align: "left" },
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
  return page;
}

// Leave out what is the same as without it. Never stores null or undefined.
export function packPage(stored) {
  const defaults = completePage({ ...stored, blocks: {} });
  const packed = {};
  for (const [key, value] of Object.entries(stored)) {
    if (key !== "blocks" && value != null && value !== DEFAULT_PAGE[key]) {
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
