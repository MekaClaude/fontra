// Sets text in the font of a font controller, for the test page
import { applicationSettingsController } from "@fontra/core/application-settings.js";
import { ShaperController } from "@fontra/core/shaper-controller.js";
import {
  getStrokedContourIndices,
  strokeOutlinePath,
} from "@fontra/core/stroke-expand.js";
import { guessDirectionFromCodePoints } from "@fontra/core/glyph-data.js";
import { mapObjectKeys, mapObjectValues } from "@fontra/core/utils.ts";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { normalizeLocation, unnormalizeLocation } from "@fontra/core/var-model.js";
import { breakLines, getCarets, placeLine } from "./testpage-layout.js";

const SPACE_WIDTH = 0.25; // In ems, if the font has no space yet

const isWhiteSpace = (character) => /^\s$/u.test(character);

// The outline of a glyph as it gets filled: a line with a weight becomes a shape
class Outline {
  constructor(glyph) {
    this.path = glyph.flattenedPath;
  }

  // With shapes instead of lines
  getFilledPath() {
    const { path } = this;
    const stroked = new Set(getStrokedContourIndices(path));
    if (!stroked.size) {
      return path;
    }
    const filled = new VarPackedPath();
    for (let i = 0; i < path.numContours; i++) {
      if (stroked.has(i)) {
        filled.appendPath(strokeOutlinePath(path, i));
      } else {
        filled.appendContour(path.getContour(i));
      }
    }
    return filled;
  }

  drawToPath2d(path2d) {
    const { path } = this;
    const stroked = new Set(getStrokedContourIndices(path));
    for (let i = 0; i < path.numContours; i++) {
      if (stroked.has(i)) {
        strokeOutlinePath(path, i).drawToPath2d(path2d);
      } else {
        path.drawContourToPath2d(path2d, i);
      }
    }
  }
}

// A frame, for a glyph that the font doesn't have
class MissingOutline {
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }

  drawToPath2d(path2d) {
    const { width, height } = this;
    const [margin, weight] = [0.1 * width, 0.03 * height];
    const [left, right] = [margin, width - margin];
    const draw = (...points) => {
      points.forEach((point, i) => path2d[i ? "lineTo" : "moveTo"](...point));
      path2d.closePath();
    };
    draw([left, 0], [right, 0], [right, height], [left, height]);
    draw(
      [left + weight, weight],
      [left + weight, height - weight],
      [right - weight, height - weight],
      [right - weight, weight]
    );
  }
}

export class TextSetter {
  constructor(fontController, onChange) {
    this.fontController = fontController;
    this.onChange = onChange;
    this.styles = new Map();
    this.outlines = new WeakMap(); // glyph instance -> outline
    this.shaperController = new ShaperController(
      fontController,
      applicationSettingsController
    );
    const resetShaper = () => {
      this.shaperInfo = undefined;
      this.reset();
    };
    this.shaperController.addInvalidateShaperListener(resetShaper);
    fontController.addChangeListener(
      {
        glyphMap: null,
        features: null,
        glyphInfos: null,
        conditionalSubstitutions: null,
        axes: null,
      },
      resetShaper
    );
    fontController.addChangeListener(
      { glyphs: null, kerning: null, sources: null, unitsPerEm: null },
      () => this.reset()
    );
  }

  reset() {
    this.styles.clear();
    this.onChange();
  }

  hasCharacter(character) {
    return (
      isWhiteSpace(character) ||
      character.codePointAt(0) in this.fontController.characterMap
    );
  }

  // Everything that is the same for all text at one place in the designspace
  async getStyle(userLocation) {
    const key = JSON.stringify(
      Object.entries(userLocation).sort(([a], [b]) => (a < b ? -1 : 1))
    );
    let style = this.styles.get(key);
    if (!style) {
      const { fontController } = this;
      const location = fontController.mapSourceLocationToMappedSourceLocation(
        fontController.mapUserLocationToSourceLocation(userLocation)
      );
      this.shaperInfo ??= this.shaperController.getShaper(true);
      const { shaper } = await this.shaperInfo;
      const kerning = shaper.emulatedDefaultValues["kern"]
        ? (await fontController.getKerningController("kern"))?.instantiate(location)
        : null;
      style = {
        location,
        shaper,
        glyphs: {},
        shapedTexts: new Map(),
        options: {
          variations: this.getShaperLocation(location),
          emulatedFeatures: {},
          kerningPairFunc: kerning
            ? (left, right) => kerning.getGlyphPairValue(left, right)
            : null,
        },
      };
      this.styles.set(key, style);
      if (this.styles.size > 12) {
        // Moving a slider makes many
        this.styles.delete(this.styles.keys().next().value);
      }
    }
    return style;
  }

  // See SceneModel.getShaperLocation()
  getShaperLocation(location) {
    const { fontController } = this;
    const isContinuous = (axis) => !axis.values;
    const names = Object.fromEntries(
      fontController.axes.axes.map((axis) => [axis.name, axis.tag])
    );
    return mapObjectKeys(
      unnormalizeLocation(
        normalizeLocation(
          location,
          fontController.fontAxesSourceSpace.filter(isContinuous)
        ),
        fontController.axes.axes.filter(isContinuous)
      ),
      (name) => names[name]
    );
  }

  // One glyph by its name: { outline, bounds, advance }, with the bounds in ems.
  // `outline` has no getFilledPath() if the font doesn't have the glyph.
  async getGlyph(glyphName, userLocation) {
    const { fontController } = this;
    const { unitsPerEm } = fontController;
    const style = await this.getStyle(userLocation);
    if (!(glyphName in style.glyphs) && glyphName in fontController.glyphMap) {
      style.glyphs[glyphName] =
        (await fontController.getGlyphInstance(glyphName, style.location)) ?? null;
    }
    const glyph = style.glyphs[glyphName];
    const advance = glyph?.xAdvance ?? 0.6 * unitsPerEm;
    const outline = glyph ? this.getOutline(glyph) : this.getMissingOutline(advance);
    const bounds = outline?.getFilledPath?.().getBounds() ?? {
      xMin: 0,
      yMin: 0,
      xMax: advance || 0.3 * unitsPerEm,
      yMax: 0.7 * unitsPerEm,
    };
    return { outline, bounds: mapObjectValues(bounds, (v) => v / unitsPerEm), advance };
  }

  async shape(style, codePoints, direction) {
    const { fontController } = this;
    const options = { ...style.options, direction };
    for (;;) {
      const { glyphs, requiredGlyphs } = style.shaper.shape(
        codePoints,
        style.glyphs,
        options
      );
      const needed = requiredGlyphs.filter(
        (name) => !(name in style.glyphs) && name in fontController.glyphMap
      );
      if (!needed.length) {
        return glyphs;
      }
      // Ask for all of them at once
      await fontController.loadGlyphs([...new Set(needed)]);
      for (const name of new Set(needed)) {
        style.glyphs[name] =
          (await fontController.getGlyphInstance(name, style.location)) ?? null;
      }
    }
  }

  // Returns the glyphs of a line in points, from left to right
  async getGlyphs(style, characters, size, direction) {
    const key = `${direction} ${characters.join("")}`;
    let glyphs = style.shapedTexts.get(key);
    if (!glyphs) {
      glyphs = await this.shapeText(style, characters, direction);
      if (style.shapedTexts.size > 1000) {
        style.shapedTexts.clear();
      }
      style.shapedTexts.set(key, glyphs);
    }
    const scale = size / this.fontController.unitsPerEm;
    return glyphs.map((glyph) => ({
      ...glyph,
      advance: glyph.advance * scale,
      offset: glyph.offset * scale,
      dy: glyph.dy * scale,
    }));
  }

  // The same in font units
  async shapeText(style, characters, direction) {
    const { unitsPerEm } = this.fontController;
    const codePoints = characters.map((character) => character.codePointAt(0));
    const shaped = await this.shape(style, codePoints, direction);
    return shaped.map((info) => {
      const character = characters[info.cluster];
      const glyph = info.codepoint ? style.glyphs[info.glyphname] : null;
      const isSpace = isWhiteSpace(character);
      let advance = info.xAdvance;
      let outline;
      if (glyph) {
        outline = this.getOutline(glyph);
      } else if (isSpace) {
        advance = SPACE_WIDTH * unitsPerEm;
      } else {
        outline = this.getMissingOutline(advance);
      }
      return {
        cluster: info.cluster,
        advance,
        offset: info.xOffset,
        dy: info.yOffset,
        isSpace,
        outline,
        missing: glyph || isSpace ? undefined : character,
      };
    });
  }

  getOutline(glyph) {
    if (!glyph.flattenedPath.numContours) {
      return undefined;
    }
    let outline = this.outlines.get(glyph);
    if (!outline) {
      outline = new Outline(glyph);
      this.outlines.set(glyph, outline);
    }
    return outline;
  }

  getMissingOutline(advance) {
    if (this.missingOutline?.width !== advance) {
      const height = 0.7 * this.fontController.unitsPerEm;
      this.missingOutline = new MissingOutline(advance, height);
    }
    return this.missingOutline;
  }

  // Returns lines for layoutPage(). Adds characters that the font lacks to `missing`.
  async setText(text, block, maxWidth, missing) {
    const { size, tracking, align } = block;
    const style = await this.getStyle(block.location);
    const letterSpace = (tracking / 1000) * size;
    const lines = [];
    let paragraphStart = 0;
    for (const paragraph of text.replace(/\r\n?/g, "\n").split("\n")) {
      const characters = [...paragraph];
      const textStart = paragraphStart;
      paragraphStart += paragraph.length + 1;
      if (!characters.length) {
        const x = { center: maxWidth / 2, right: maxWidth }[align] ?? 0;
        lines.push({ items: [], carets: [{ index: textStart, x }] });
        continue;
      }
      // Places in the text are in UTF-16, like those of a text field
      const indices = [textStart];
      characters.forEach((character, i) => indices.push(indices[i] + character.length));
      const isRTL =
        guessDirectionFromCodePoints(characters.map((c) => c.codePointAt(0))) === "rtl";
      const direction = isRTL ? "rtl" : "ltr";
      const advances = characters.map(() => 0);
      for (const glyph of await this.getGlyphs(style, characters, size, direction)) {
        advances[glyph.cluster] += glyph.advance + (glyph.advance ? letterSpace : 0);
        if (glyph.missing) {
          missing.add(glyph.missing);
        }
      }
      const breaks = breakLines(characters, advances, maxWidth + letterSpace);
      for (const [i, [start, end]] of breaks.entries()) {
        // Once more, because letters can have another shape at the end of a line
        const glyphs = await this.getGlyphs(
          style,
          characters.slice(start, end),
          size,
          direction
        );
        const positions = placeLine(glyphs, {
          // Where a line starts depends on the script
          align: isRTL ? ({ left: "right", right: "left" }[align] ?? align) : align,
          maxWidth,
          tracking: letterSpace,
          isLastLine: i === breaks.length - 1,
          isRTL,
        });
        lines.push({
          items: glyphs
            .map(({ outline, dy }, j) => ({ outline, x: positions[j], dy }))
            .filter(({ outline }) => outline),
          carets: getCarets(
            glyphs.map((glyph, j) => ({
              cluster: glyph.cluster,
              left: positions[j] - glyph.offset,
              advance: glyph.advance,
            })),
            indices.slice(start, end + 1),
            isRTL
          ),
        });
      }
    }
    return lines;
  }
}
