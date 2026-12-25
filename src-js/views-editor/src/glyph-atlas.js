// Draws many small glyphs quickly.
//
// Filling a thousand outlines takes a graphics card too long to keep up with the
// screen. Copying small pictures is something it's very good at, so this module
// fills each outline once, into a picture called the atlas, and copies it from there
// wherever the glyph occurs.
//
// - While the view moves, the pictures get scaled a little, to be reused at the next
//   zoom level.
// - Once the view rests, there are pictures for exactly this zoom level, at a
//   precision of a quarter pixel. They look the same as the outlines do.
//
// Few or large glyphs aren't handled here: they are fast enough by themselves.

const MIN_GLYPHS = 40;
const MAX_EM_SIZE = 256; // In pixels of the screen
const REST_DELAY = 120; // Milliseconds

const PAGE_SIZE = 2048;
const MAX_PAGES = 4;
const MARGIN = 2; // Room for soft edges, and for what's next to it in the atlas
const NUM_PHASES = 4; // Steps per pixel, for the exact pictures
const LEVELS_PER_OCTAVE = 2;

export class GlyphAtlas {
  constructor(requestUpdate, createCanvas = createAtlasCanvas) {
    this.requestUpdate = requestUpdate;
    this.createCanvas = createCanvas;
    this.pages = [];
    this.clear();
  }

  clear() {
    this.sprites = new WeakMap(); // path -> Map of sprites
    this.pages.forEach((page) => page.clear());
    this.isFull = false;
  }

  // Call this once per frame, before drawing. The arguments say what is in view.
  startFrame({ numGlyphs, unitsPerEm, scale, x, y }) {
    if (this.isFull) {
      // Start over, instead of keeping track of what is still in use
      this.clear();
    }
    const view = `${scale} ${x} ${y}`;
    const isMoving = this.view !== undefined && this.view !== view;
    this.view = view;
    this.isActive = numGlyphs >= MIN_GLYPHS && scale * unitsPerEm <= MAX_EM_SIZE;
    if (isMoving) {
      this.isMoving = true;
      clearTimeout(this._restTimer);
      this._restTimer = setTimeout(() => {
        this.isMoving = false;
        if (this.isActive) {
          this.requestUpdate();
        }
      }, REST_DELAY);
    }
  }

  // Fill the glyphs with a color. `getColor` is a function that takes a glyph.
  fillGlyphs(context, positionedGlyphs, getColor) {
    const { a: scale, e: originX, f: originY } = context.getTransform();
    const copies = [];
    const outlines = [];
    for (const positionedGlyph of positionedGlyphs) {
      const { x, y, glyph } = positionedGlyph;
      const path = glyph.filledPath2d;
      const color = getColor(positionedGlyph);
      const position = { x: originX + x * scale, y: originY - y * scale };
      // The bounds don't include the weight of lines
      const bounds = path === glyph.flattenedPath2d ? glyph.controlBounds : null;
      const sprite =
        this.isActive && bounds
          ? this.getSprite(path, bounds, color, scale, position)
          : null;
      if (sprite) {
        copies.push({ sprite, position });
      } else if (bounds || path !== glyph.flattenedPath2d) {
        outlines.push({ path, color, x, y });
      }
    }

    // Do this after all sprites are made: going back and forth between drawing the
    // atlas and copying from it is slow
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.imageSmoothingEnabled = true;
    for (const { sprite, position } of copies) {
      const { page, left, top, width, height, offsetX, offsetY, isExact } = sprite;
      const factor = isExact ? 1 : scale / sprite.scale;
      const x = isExact ? snap(position.x).pixel : position.x;
      const y = isExact ? snap(position.y).pixel : position.y;
      context.drawImage(
        page.canvas,
        left,
        top,
        width,
        height,
        x + offsetX * factor,
        y + offsetY * factor,
        width * factor,
        height * factor
      );
    }
    context.restore();

    for (const { path, color, x, y } of outlines) {
      context.save();
      context.translate(x, y);
      context.fillStyle = color;
      context.fill(path);
      context.restore();
    }
  }

  // Return a sprite, or null if the outline has to be used
  getSprite(path, bounds, color, scale, position) {
    let sprites = this.sprites.get(path);
    if (!sprites) {
      // An outline that is being edited is a new one in every frame. Making a sprite
      // pays off only when the outline is still there in the next frame.
      this.sprites.set(path, new Map());
      this.requestUpdate();
      return null;
    }
    const isExact = !this.isMoving;
    const level = isExact ? scale : getLevelScale(scale);
    const phaseX = isExact ? snap(position.x).phase : 0;
    const phaseY = isExact ? snap(position.y).phase : 0;
    const key = `${level} ${phaseX} ${phaseY} ${color}`;
    let sprite = sprites.get(key);
    if (sprite === undefined) {
      sprite = this.makeSprite(path, bounds, color, level, phaseX, phaseY);
      if (!sprite) {
        return null; // No room, see startFrame()
      }
      sprite.isExact = isExact;
      sprites.set(key, sprite);
    }
    return sprite;
  }

  makeSprite(path, { xMin, yMin, xMax, yMax }, color, scale, phaseX, phaseY) {
    const offsetX = Math.floor(xMin * scale) - MARGIN;
    const offsetY = Math.floor(-yMax * scale) - MARGIN;
    const width = Math.ceil(xMax * scale) + MARGIN + 1 - offsetX;
    const height = Math.ceil(-yMin * scale) + MARGIN + 1 - offsetY;
    const place = this.findPlace(width, height);
    if (!place) {
      return null;
    }
    const { page, left, top } = place;
    const { context } = page;
    context.setTransform(
      scale,
      0,
      0,
      -scale,
      left - offsetX + phaseX / NUM_PHASES,
      top - offsetY + phaseY / NUM_PHASES
    );
    context.fillStyle = color;
    context.fill(path);
    return { page, left, top, width, height, offsetX, offsetY, scale };
  }

  makePage() {
    const canvas = this.createCanvas(PAGE_SIZE);
    // The browser empties the canvas when the graphics card gets reset
    canvas.addEventListener("contextrestored", () => {
      this.clear();
      this.requestUpdate();
    });
    return new AtlasPage(canvas);
  }

  findPlace(width, height) {
    if (width > PAGE_SIZE || height > PAGE_SIZE) {
      return null;
    }
    for (let i = 0; i < MAX_PAGES; i++) {
      this.pages[i] ??= this.makePage();
      const place = this.pages[i].shelves.findPlace(width, height);
      if (place) {
        return { page: this.pages[i], ...place };
      }
    }
    this.isFull = true;
    return null;
  }
}

class AtlasPage {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.shelves = new Shelves(PAGE_SIZE);
  }

  clear() {
    this.context.setTransform(1, 0, 0, 1, 0, 0);
    this.context.clearRect(0, 0, PAGE_SIZE, PAGE_SIZE);
    this.shelves = new Shelves(PAGE_SIZE);
  }
}

// Finds room for rectangles in a square, by putting them next to each other on
// shelves
export class Shelves {
  constructor(size) {
    this.size = size;
    this.shelves = [];
    this.bottom = 0;
  }

  findPlace(width, height) {
    // Heights go in steps, so that a shelf can be used for many glyphs
    const shelfHeight = Math.min(Math.ceil(height / 8) * 8, this.size);
    let shelf = this.shelves.find(
      (shelf) => shelf.height === shelfHeight && shelf.right + width <= this.size
    );
    if (!shelf) {
      if (width > this.size || this.bottom + shelfHeight > this.size) {
        return null;
      }
      shelf = { top: this.bottom, height: shelfHeight, right: 0 };
      this.bottom += shelfHeight;
      this.shelves.push(shelf);
    }
    const left = shelf.right;
    shelf.right += width;
    return { left, top: shelf.top };
  }
}

// The nearest zoom level that isn't smaller, as shrinking looks better than growing
export function getLevelScale(scale) {
  const level = Math.ceil(Math.log2(scale) * LEVELS_PER_OCTAVE - 1e-6);
  return 2 ** (level / LEVELS_PER_OCTAVE);
}

// Split a position into whole pixels and a number of steps
export function snap(value) {
  const steps = Math.round(value * NUM_PHASES);
  const pixel = Math.floor(steps / NUM_PHASES);
  return { pixel, phase: steps - pixel * NUM_PHASES };
}

function createAtlasCanvas(size) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas;
}
