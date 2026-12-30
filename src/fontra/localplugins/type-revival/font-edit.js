// font-edit.js — the only place that changes the open font. It puts pictures
// behind glyphs, and adds a glyph when the font does not have it yet. It never
// changes an outline, a width or a component.

const layerOf = (glyph, name) => glyph.layers[name]?.glyph;

/** The layer of the default source, where a revival starts. */
export function defaultLayerName(glyph, defaultSourceIdentifier) {
  const sources = glyph.sources.filter(
    (source) => !source.inactive && glyph.layers[source.layerName]
  );
  const source =
    sources.find(({ locationBase }) => locationBase === defaultSourceIdentifier) ||
    sources.find(({ location }) => !Object.values(location || {}).some(Boolean)) ||
    sources[0];
  return source?.layerName;
}

export const canPlaceImages = ({ readOnly, backendInfo }) =>
  !readOnly && !!backendInfo?.features?.["background-image"];

const isEmpty = (drawing) =>
  !drawing.path?.pointTypes?.length && !drawing.components?.length;

/**
 * items: [{ char, make(left) }], where make() returns { dataURL, scale,
 * translateX, translateY, inkWidth } for a letter whose ink starts at `left`.
 * Resolves to { placed: [char], failed: [char], shared: [char], records } for undoPlacing().
 * `shared` are lowercase letters that have the capital's glyph, as in an
 * all-capitals font. Their picture does not belong behind that glyph.
 */
export async function placeLetters(editor, core, items, onProgress = () => {}) {
  const { fontController, sceneController } = editor;
  await fontController.ensureInitialized;
  const upm = fontController.unitsPerEm || 1000;
  const sourceIdentifier = fontController.defaultSourceIdentifier;
  const result = { placed: [], failed: [], shared: [], records: [] };

  for (const [index, { char, make }] of items.entries()) {
    onProgress(index, items.length);
    const codePoint = char.codePointAt(0);
    const known = fontController.characterMap[codePoint];
    const capital = char.toUpperCase();
    if (
      known &&
      capital !== char &&
      fontController.characterMap[capital.codePointAt(0)] === known
    ) {
      result.shared.push(char);
      continue;
    }
    const name = known || core.glyphData.getSuggestedGlyphName(codePoint);
    const side = Math.round(upm * 0.05);
    const identifier = crypto.randomUUID();
    const image = (picture) => ({
      identifier,
      transformation: {
        ...core.transform.getDecomposedIdentity(),
        translateX: picture.translateX,
        translateY: picture.translateY,
        scaleX: picture.scale,
        scaleY: picture.scale,
      },
      opacity: 0.6,
    });

    if (!known && !fontController.hasGlyph(name)) {
      const picture = make(side);
      await fontController.putBackgroundImageData(identifier, picture.dataURL);
      const glyph = fontController.makeVariableGlyphFromSingleStaticGlyph(
        name,
        core.varGlyph.StaticGlyph.fromObject({
          xAdvance: Math.round(picture.inkWidth) + 2 * side,
          backgroundImage: image(picture),
        })
      );
      await fontController.newGlyph(
        name,
        codePoint,
        glyph,
        null,
        `place source letter "${char}"`
      );
      result.placed.push(char);
      result.records.push({ name, identifier, created: true });
      continue;
    }

    const { glyph } = await fontController.getGlyph(name);
    const layerName = defaultLayerName(glyph, sourceIdentifier);
    const drawing = layerName && layerOf(glyph, layerName);
    if (!drawing) {
      result.failed.push(char);
      continue;
    }
    // Next to an outline, the picture starts where the outline does.
    let left = side;
    if (!isEmpty(drawing)) {
      const instance = await fontController.getGlyphInstance(name, {}, layerName);
      left = instance?.leftMargin ?? side;
    }
    const picture = make(left);
    const before = drawing.backgroundImage
      ? JSON.parse(JSON.stringify(drawing.backgroundImage))
      : undefined;
    await fontController.putBackgroundImageData(identifier, picture.dataURL);
    await setImage(sceneController, name, layerName, image(picture), char);
    // A locked glyph refuses the edit without an error.
    const after = layerOf((await fontController.getGlyph(name)).glyph, layerName);
    if (after?.backgroundImage?.identifier !== identifier) {
      result.failed.push(char);
      continue;
    }
    result.placed.push(char);
    result.records.push({ name, identifier, layerName, before });
  }
  return result;
}

function setImage(sceneController, name, layerName, image, char) {
  return sceneController.editNamedGlyphAndRecordChanges(name, (glyph) => {
    layerOf(glyph, layerName).backgroundImage = image;
    return `place source letter "${char}"`;
  });
}

/**
 * Take the pictures away again, or put back the ones that were there. A picture
 * that has been replaced since, and a new glyph that has been drawn in, stay.
 */
export async function undoPlacing(editor, records) {
  const { fontController, sceneController } = editor;
  const kept = [];
  for (const { name, identifier, layerName, before, created } of [
    ...records,
  ].reverse()) {
    if (!fontController.hasGlyph(name)) continue;
    const { glyph } = await fontController.getGlyph(name);
    if (created) {
      const drawings = Object.values(glyph.layers).map((layer) => layer.glyph);
      const isOurs =
        drawings.length === 1 &&
        isEmpty(drawings[0]) &&
        drawings[0].backgroundImage?.identifier === identifier;
      if (isOurs) {
        await fontController.deleteGlyph(name, `remove source letter "${name}"`);
      } else {
        kept.push(name);
      }
      continue;
    }
    if (layerOf(glyph, layerName)?.backgroundImage?.identifier !== identifier) {
      kept.push(name);
      continue;
    }
    await setImage(sceneController, name, layerName, before, name);
  }
  return { kept };
}
