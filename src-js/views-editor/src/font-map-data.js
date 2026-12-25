// The font as one map: the letters to draw first, and the families of letters that
// can be made from them.
//
// Everything in this module is plain data, so it can be tested without a browser.
// The view itself is in font-map.js.

// `start` has the two letters that set the shapes for all others. A family says
// where it sits ("left", "right" or "bottom") and which start letters it builds on.
// The order of the families is the order to draw them in.
export const FONT_MAP_GROUPS = [
  {
    id: "lowercase",
    start: ["n", "o"],
    families: [
      { id: "arches", side: "left", from: ["n"], characters: "hmur" },
      { id: "stems", side: "left", from: ["n"], characters: "iljtfk" },
      { id: "rounds", side: "right", from: ["o"], characters: "ceæœ" },
      { id: "bowls", side: "right", from: ["n", "o"], characters: "bdpqag" },
      { id: "diagonals", side: "bottom", from: ["n", "o"], characters: "vwyxzs" },
    ],
  },
  {
    id: "capitals",
    start: ["H", "O"],
    families: [
      { id: "stems", side: "left", from: ["H"], characters: "IEFLT" },
      { id: "stems-diagonals", side: "left", from: ["H"], characters: "NMKZ" },
      { id: "rounds", side: "right", from: ["O"], characters: "CGQ" },
      { id: "bowls", side: "right", from: ["H", "O"], characters: "DPBRUJ" },
      { id: "diagonals", side: "bottom", from: ["H", "O"], characters: "VAWXYS" },
    ],
  },
  {
    id: "figures",
    start: ["1", "0"],
    families: [
      { id: "stems", side: "left", from: ["1"], characters: "47" },
      { id: "rounds", side: "right", from: ["0"], characters: "6983" },
      { id: "mixed", side: "bottom", from: ["1", "0"], characters: "25" },
    ],
  },
];

const COLUMNS = 4;
const CELL = 76;
const GAP = 8;
const TITLE = 28;
const FAMILY_WIDTH = COLUMNS * CELL + (COLUMNS - 1) * GAP;
const START_SIZE = 210;
const START_Y = 75;
const START_X = [424, 694];
const FAMILY_Y = [0, 300];
const SIDE_X = { left: 0, right: 1000, bottom: 500 };
const BOTTOM_Y = 388;

// Return where everything goes, in pixels at a zoom of 100%:
// - cells: { character, familyId, x, y, size }, in the order to draw them in
// - titles: { familyId, x, y }, with familyId "start-0" and "start-1" for the start
// - links: SVG path data for the lines between the start letters and the families
// - bounds: { width, height }
export function getFontMapLayout({ start, families }) {
  const cells = [];
  const titles = [];
  const links = [];
  const middleY = START_Y + START_SIZE / 2;

  start.forEach((character, index) => {
    const familyId = `start-${index}`;
    cells.push({
      character,
      familyId,
      x: START_X[index],
      y: START_Y,
      size: START_SIZE,
    });
    titles.push({ familyId, x: START_X[index], y: START_Y - TITLE });
  });
  links.push(`M${START_X[0] + START_SIZE} ${middleY}H${START_X[1]}`);

  let height = START_Y + START_SIZE;
  const numPerSide = { left: 0, right: 0, bottom: 0 };
  for (const { id: familyId, side, characters } of families) {
    const index = numPerSide[side]++;
    const x = SIDE_X[side];
    const y = side === "bottom" ? BOTTOM_Y : FAMILY_Y[index];
    const letters = [...characters];
    titles.push({ familyId, x, y });
    letters.forEach((character, i) => {
      cells.push({
        character,
        familyId,
        x: x + (i % COLUMNS) * (CELL + GAP),
        y: y + TITLE + Math.floor(i / COLUMNS) * (CELL + GAP),
        size: CELL,
      });
    });
    const numRows = Math.ceil(letters.length / COLUMNS);
    height = Math.max(height, y + TITLE + numRows * (CELL + GAP) - GAP);

    if (side === "bottom") {
      const linkX = (START_X[0] + START_SIZE + START_X[1]) / 2;
      links.push(`M${linkX} ${middleY}V${y - GAP}`);
      continue;
    }
    const isLeft = side === "left";
    const startX = isLeft ? START_X[0] : START_X[1] + START_SIZE;
    const startY = middleY + (index ? 30 : -30);
    // Short rows end before the edge of their column
    const rowWidth = Math.min(letters.length, COLUMNS) * (CELL + GAP) - GAP;
    const endX = isLeft ? x + rowWidth : x;
    const endY = y + TITLE + CELL / 2;
    const bendX = isLeft ? startX - 50 : startX + 50;
    links.push(
      `M${startX} ${startY}C${bendX} ${startY} ${bendX} ${endY} ` +
        `${isLeft ? FAMILY_WIDTH : endX} ${endY}` +
        (isLeft && rowWidth < FAMILY_WIDTH ? `H${endX}` : "")
    );
  }

  return { cells, titles, links, bounds: { width: 1000 + FAMILY_WIDTH, height } };
}

export function getGroupCharacters({ start, families }) {
  return [...start, ...families.flatMap(({ characters }) => [...characters])];
}

// `isDrawn` is a function that takes a character
export function getFontMapProgress(group, isDrawn) {
  const characters = getGroupCharacters(group);
  const missing = characters.filter((character) => !isDrawn(character));
  return {
    total: characters.length,
    drawn: characters.length - missing.length,
    next: missing[0],
  };
}

// The nearest cell in the direction of an arrow key, or undefined
export function getNeighborCell(cells, cell, key) {
  const [dx, dy] = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[key];
  const getCenter = ({ x, y, size }) => [x + size / 2, y + size / 2];
  const [x, y] = getCenter(cell);
  let nearest;
  let nearestDistance = Infinity;
  for (const other of cells) {
    const [otherX, otherY] = getCenter(other);
    const along = (otherX - x) * dx + (otherY - y) * dy;
    const across = Math.abs((otherX - x) * dy) + Math.abs((otherY - y) * dx);
    const distance = along + 2 * across;
    if (along > 1 && distance < nearestDistance) {
      nearest = other;
      nearestDistance = distance;
    }
  }
  return nearest;
}

// Views are { x, y, zoom }: where the top left corner of the map is, and its scale

export function fitView(bounds, area) {
  const zoom = Math.min(
    area.width / bounds.width,
    area.height / bounds.height,
    1.5 // Don't blow up a small map
  );
  return {
    x: area.x + (area.width - bounds.width * zoom) / 2,
    y: area.y + (area.height - bounds.height * zoom) / 2,
    zoom,
  };
}

export function zoomView(view, factor, point) {
  const zoom = Math.max(0.15, Math.min(8, view.zoom * factor));
  const scale = zoom / view.zoom;
  return {
    x: point.x - (point.x - view.x) * scale,
    y: point.y - (point.y - view.y) * scale,
    zoom,
  };
}
