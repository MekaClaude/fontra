import { recordChanges } from "@fontra/core/change-recorder.js";
import { getSuggestedGlyphName } from "@fontra/core/glyph-data.js";
import { decomposedToTransform } from "@fontra/core/transform.js";
import {
  deepCopyObject,
  dumpURLFragment,
  getCharFromCodePoint,
  readFileOrBlobAsDataURL,
} from "@fontra/core/utils.ts";
import { StaticGlyph, VariableGlyph } from "@fontra/core/var-glyph.js";
import {
  CROP_LINK_KEY,
  DATA_VERSION,
  drawCrop,
  findInk,
  getCropPlacement,
  getCropSignature,
  getInitialTransform,
  getPageBaseline,
  getSourceImages,
  getZone,
  makeCropLink,
  SOURCE_IMAGES_KEY,
  updateCropTransformation,
} from "./image-crop-data.js";

// How crops get from the Images page into glyphs. The Images page and the editor both
// use this.

export const GLYPH_LOCKED_KEY = "fontra.glyph.locked";

// One message to the server can hold 32 MB, and the picture grows by a third on its way
const MAX_FILE_SIZE = 22e6;
const MAX_IMAGE_SIZE = 8000;

export const canStoreSourceImages = (fontController) =>
  !!fontController.backendInfo.features["source-image"] && !fontController.readOnly;

// === Change the data ===

// Record a change to the custom data and to glyphs, apply it, and send it. Returns an
// undo record, or undefined if nothing changed. `editFunc` gets copies.
export async function changeFont(fontController, label, glyphNames, editFunc) {
  const glyphs = await fontController.getMultipleGlyphs(glyphNames);
  const root = {
    customData: deepCopyObject(fontController.customData),
    glyphMap: { ...fontController.glyphMap },
    glyphs: Object.fromEntries(
      Object.entries(glyphs).map(([name, glyph]) => [
        name,
        VariableGlyph.fromObject(glyph),
      ])
    ),
  };
  const changes = recordChanges(root, editFunc);
  if (!changes.hasChange) {
    return undefined;
  }
  await fontController.applyChange(changes.change);
  await fontController.postChange(changes.change, changes.rollbackChange, label);
  return {
    change: changes.change,
    rollbackChange: changes.rollbackChange,
    info: { label },
  };
}

// The list of images inside a change
export function ensureSourceImages(root) {
  if (!root.customData[SOURCE_IMAGES_KEY]?.images) {
    root.customData[SOURCE_IMAGES_KEY] = { version: DATA_VERSION, images: [] };
  }
  return root.customData[SOURCE_IMAGES_KEY].images;
}

export function findImage(images, imageId) {
  return images.find(({ id }) => id === imageId);
}

// === Original images ===

export async function loadPicture(src) {
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  return picture;
}

// Read a file that the user gave us. Throws if it isn't a picture the browser knows.
export async function readPictureFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const picture = await loadPicture(url);
    let { naturalWidth: width, naturalHeight: height } = picture;
    if (!width || !height) {
      throw new Error("the picture has no size");
    }
    const isKnownType = ["image/png", "image/jpeg"].includes(file.type);
    const isSmallEnough =
      Math.max(width, height) <= MAX_IMAGE_SIZE && file.size <= MAX_FILE_SIZE;
    if (isKnownType && isSmallEnough) {
      return { dataURL: await readFileOrBlobAsDataURL(file), width, height };
    }

    const scale = Math.min(1, MAX_IMAGE_SIZE / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, 0, 0, width, height);
    let blob = isSmallEnough ? await canvasToBlob(canvas, "image/png") : null;
    if (!blob || blob.size > MAX_FILE_SIZE) {
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
    }
    if (blob.size > MAX_FILE_SIZE) {
      blob = await canvasToBlob(canvas, "image/jpeg", 0.75);
    }
    return {
      dataURL: await readFileOrBlobAsDataURL(blob),
      width,
      height,
      isReduced: !isSmallEnough,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no picture"))),
      type,
      quality
    )
  );
}

export async function putSourceImage(fontController, imageId, dataURL) {
  const [, type, data] = dataURL.match(/^data:image\/(png|jpeg);base64,(.*)$/s);
  await fontController.font.putSourceImage(imageId, { type, data });
}

// The address of the original, or null if it isn't there
export async function getSourceImageURL(fontController, imageId) {
  const imageData = await fontController.font.getSourceImage(imageId);
  return imageData && `data:image/${imageData.type};base64,${imageData.data}`;
}

// === Crops ===

export function renderCrop(picture, image, crop, maxSize) {
  const placement = getCropPlacement(image, crop, maxSize);
  const canvas = document.createElement("canvas");
  canvas.width = placement.width;
  canvas.height = placement.height;
  drawCrop(canvas.getContext("2d"), picture, image, crop, placement);
  return { canvas, placement };
}

export async function renderCropToBlob(picture, image, crop) {
  return await canvasToBlob(renderCrop(picture, image, crop).canvas, "image/png");
}

const getLink = (backgroundImage) => backgroundImage?.customData?.[CROP_LINK_KEY];

function* iterLinkedLayers(glyph, imageId, cropId) {
  for (const [layerName, layer] of Object.entries(glyph?.layers ?? {})) {
    const link = getLink(layer.glyph.backgroundImage);
    if (link?.image === imageId && (!cropId || link.crop === cropId)) {
      yield { layerName, layerGlyph: layer.glyph, link };
    }
  }
}

// Where the crop is used now, and whether it looks the same there
export async function getCropUses(fontController, image, crop) {
  const glyphs = await fontController.getMultipleGlyphs(crop.glyphs ?? []);
  const signature = getCropSignature(image, crop);
  return Object.entries(glyphs)
    .map(([glyphName, glyph]) => {
      const links = [...iterLinkedLayers(glyph, image.id, crop.id)];
      return {
        glyphName,
        isUsed: !!links.length,
        isCurrent: links.every(({ link }) => link.signature === signature),
        isLocked: isLocked(glyph),
      };
    })
    .filter(({ isUsed }) => isUsed);
}

const isLocked = (glyph) => !!glyph?.customData?.[GLYPH_LOCKED_KEY];

// What someone typed: a character, or the name of a glyph
export function parseGlyphInput(fontController, text) {
  text = text.trim().normalize("NFC");
  if (!text) {
    return null;
  }
  if ([...text].length === 1) {
    const codePoint = text.codePointAt(0);
    const glyphName =
      fontController.characterMap[codePoint] ?? getSuggestedGlyphName(codePoint);
    return { glyphName, codePoint, character: text };
  }
  if (!/^[^\s/\\]+$/.test(text)) {
    return null;
  }
  const codePoint = fontController.glyphMap[text]?.[0];
  return { glyphName: text, codePoint, character: getCharFromCodePoint(codePoint) };
}

// Two crops of the same page have to keep their proportions: how large is the page in
// a glyph that was placed already, and where is the baseline of flat letters? For a
// picture with this link.
async function getPlacedLetters(fontController, image, newLink) {
  let unitsPerPixel;
  const baselines = [];
  const lineMetrics = getLineMetrics(fontController);
  for (const { glyphs: glyphNames } of image.crops) {
    const glyphs = await fontController.getMultipleGlyphs(glyphNames ?? []);
    for (const [glyphName, glyph] of Object.entries(glyphs)) {
      const character = getCharFromCodePoint(fontController.glyphMap[glyphName]?.[0]);
      const { isFlat } = getZone(character, lineMetrics);
      for (const { layerGlyph, link } of iterLinkedLayers(glyph, image.id)) {
        const { transformation } = layerGlyph.backgroundImage;
        const { xx, xy, yx, yy } = decomposedToTransform(transformation);
        const pageScale = Math.sqrt(Math.abs(xx * yy - xy * yx)) * link.scale;
        unitsPerPixel ??= pageScale / newLink.scale;
        if (isFlat && link.angle === newLink.angle) {
          const y = getPageBaseline(transformation, link);
          if (y !== undefined) {
            baselines.push((y - newLink.top) * newLink.scale);
          }
        }
      }
    }
  }
  return { unitsPerPixel, baselines };
}

export function getLineMetrics(fontController, sourceIdentifier) {
  const metrics =
    fontController.sources[sourceIdentifier]?.lineMetricsHorizontalLayout ?? {};
  const { unitsPerEm } = fontController;
  const get = (key, factor) => metrics[key]?.value ?? factor * unitsPerEm;
  const getOvershoot = (key) => Math.abs(metrics[key]?.zone || 0.012 * unitsPerEm);
  return {
    ascender: get("ascender", 0.75),
    capHeight: get("capHeight", 0.7),
    xHeight: get("xHeight", 0.5),
    descender: get("descender", -0.25),
    overshoot: Object.fromEntries(
      ["ascender", "capHeight", "xHeight", "baseline"].map((key) => [
        key,
        getOvershoot(key),
      ])
    ),
  };
}

function findLayerName(glyph, sourceIdentifier, defaultSourceIdentifier) {
  const source =
    glyph.sources.find(({ locationBase }) => locationBase === sourceIdentifier) ??
    (sourceIdentifier === defaultSourceIdentifier ? glyph.sources[0] : undefined);
  return source?.layerName;
}

// Put a crop into a glyph, as its background image. Makes the glyph if the font
// doesn't have it. Returns { error } or { undoRecord, glyphName, isNew }.
export async function placeCrop(
  fontController,
  { picture, image, crop, target, sourceIdentifier }
) {
  const { glyphName, codePoint, character } = target;
  const defaultSourceIdentifier = fontController.defaultSourceIdentifier;
  sourceIdentifier ||= defaultSourceIdentifier;
  const isNew = !(glyphName in fontController.glyphMap);
  const existing = isNew ? null : (await fontController.getGlyph(glyphName))?.glyph;
  if (isLocked(existing)) {
    return { error: "locked" };
  }

  const { canvas, placement } = renderCrop(picture, image, crop);
  const pixels = canvas
    .getContext("2d")
    .getImageData(0, 0, placement.width, placement.height);
  const link = makeCropLink(image, crop, placement);
  const placedLetters = await getPlacedLetters(fontController, image, link);
  const ink = findInk(pixels);
  const zone = getZone(character, getLineMetrics(fontController, sourceIdentifier));

  let varGlyph;
  if (isNew) {
    const scale = getInitialTransform({
      ink,
      height: placement.height,
      zone,
      xAdvance: 0,
      ...placedLetters,
    }).xx;
    // Some white around the letter to start with
    const xAdvance = Math.round((ink.xMax - ink.xMin) * scale + 100);
    varGlyph = fontController.makeVariableGlyphFromSingleStaticGlyph(
      glyphName,
      StaticGlyph.fromObject({ xAdvance })
    );
  }
  const glyph = existing ?? varGlyph;
  const layerName = findLayerName(
    glyph,
    isNew ? defaultSourceIdentifier : sourceIdentifier,
    defaultSourceIdentifier
  );
  const layerGlyph = glyph.layers[layerName]?.glyph;
  if (!layerGlyph) {
    return { error: "no-source" };
  }

  const oldLink = getLink(layerGlyph.backgroundImage);
  const isSameCrop = oldLink?.image === image.id && oldLink.crop === crop.id;
  const transformation = isSameCrop
    ? updateCropTransformation(
        layerGlyph.backgroundImage.transformation,
        oldLink,
        link,
        image,
        crop
      )
    : getInitialTransform({
        ink,
        height: placement.height,
        zone,
        xAdvance: layerGlyph.xAdvance ?? 0,
        ...placedLetters,
      }).toDecomposed();

  // The picture goes first, so that it is there when others hear about it
  const identifier = crypto.randomUUID();
  await fontController.putBackgroundImageData(
    identifier,
    canvas.toDataURL("image/png")
  );
  const backgroundImage = {
    opacity: 1,
    ...(isSameCrop ? layerGlyph.backgroundImage : {}),
    identifier,
    transformation,
    customData: { [CROP_LINK_KEY]: link },
  };

  const undoRecord = await changeFont(
    fontController,
    glyphName,
    isNew ? [] : [glyphName],
    (root) => {
      if (isNew) {
        varGlyph.layers[layerName].glyph.backgroundImage = backgroundImage;
        root.glyphMap[glyphName] = codePoint ? [codePoint] : [];
        root.glyphs[glyphName] = varGlyph;
      } else {
        root.glyphs[glyphName].layers[layerName].glyph.backgroundImage =
          backgroundImage;
      }
      addGlyphName(root, image.id, crop.id, glyphName);
    }
  );
  return { undoRecord, glyphName, isNew };
}

function addGlyphName(root, imageId, cropId, glyphName) {
  const image = findImage(ensureSourceImages(root), imageId);
  const crop = image?.crops.find(({ id }) => id === cropId);
  if (crop && !crop.glyphs?.includes(glyphName)) {
    crop.glyphs = [...(crop.glyphs ?? []), glyphName];
  }
}

// Bring the glyphs that use this crop up to date. The ink stays where it is.
export async function updateCropInGlyphs(fontController, { picture, image, crop }) {
  const uses = (await getCropUses(fontController, image, crop)).filter(
    ({ isCurrent, isLocked }) => !isCurrent && !isLocked
  );
  if (!uses.length) {
    return { glyphNames: [] };
  }
  const { canvas, placement } = renderCrop(picture, image, crop);
  const newLink = makeCropLink(image, crop, placement);
  const identifier = crypto.randomUUID();
  await fontController.putBackgroundImageData(
    identifier,
    canvas.toDataURL("image/png")
  );
  const glyphNames = uses.map(({ glyphName }) => glyphName);
  const undoRecord = await changeFont(
    fontController,
    glyphNames.join(" "),
    glyphNames,
    (root) => {
      for (const glyphName of glyphNames) {
        const glyph = root.glyphs[glyphName];
        for (const { layerGlyph, link } of iterLinkedLayers(glyph, image.id, crop.id)) {
          const { backgroundImage } = layerGlyph;
          layerGlyph.backgroundImage = {
            ...backgroundImage,
            identifier,
            transformation: updateCropTransformation(
              backgroundImage.transformation,
              link,
              newLink,
              image,
              crop
            ),
            customData: { ...backgroundImage.customData, [CROP_LINK_KEY]: newLink },
          };
        }
      }
    }
  );
  return { undoRecord, glyphNames };
}

// === From the editor ===

function getImagesURL(selection) {
  const url = new URL(window.location);
  url.pathname = url.pathname.replace(/[^/]*$/, "images.html");
  url.hash = selection ? dumpURLFragment(selection) : "";
  return url.toString();
}

export function openImagesPage(projectIdentifier, selection) {
  window.open(getImagesURL(selection), `fontra.images.${projectIdentifier}`);
}

export function linkBackgroundImage(backgroundImage, link) {
  return {
    ...backgroundImage,
    customData: { ...backgroundImage.customData, [CROP_LINK_KEY]: link },
  };
}

// The crop that a background image was made from, if that still exists
export function findLinkedCrop(fontController, backgroundImage) {
  const link = getLink(backgroundImage);
  const image =
    link && findImage(getSourceImages(fontController.customData), link.image);
  const crop = image?.crops.find(({ id }) => id === link.crop);
  return crop && { image: image.id, crop: crop.id };
}

// Make a background image that came from somewhere else available on the Images page:
// it becomes an original, with a crop of all of it. Returns the link
// that the background image needs to have.
export async function importBackgroundImage(fontController, glyphName, identifier) {
  const picture = await fontController.getBackgroundImage(identifier);
  if (!picture) {
    return null;
  }
  const { naturalWidth: width, naturalHeight: height } = picture;
  const crop = {
    id: crypto.randomUUID(),
    name: getCharFromCodePoint(fontController.glyphMap[glyphName]?.[0]) || glyphName,
    shape: { type: "rectangle", x: width / 2, y: height / 2, width, height, angle: 0 },
    glyphs: [glyphName],
  };
  const image = {
    id: crypto.randomUUID(),
    name: glyphName,
    width,
    height,
    crops: [crop],
  };
  await putSourceImage(fontController, image.id, picture.src);
  await changeFont(fontController, "import image", [], (root) =>
    ensureSourceImages(root).push(image)
  );
  return {
    selection: { image: image.id, crop: crop.id },
    link: makeCropLink(image, crop, getCropPlacement(image, crop, Infinity)),
  };
}

// === Clipboard ===

export const CROP_CLIPBOARD_TYPE = "fontra-image-crop";

export async function makeCropClipboard(fontController, { picture, image, crop }) {
  const { canvas, placement } = renderCrop(picture, image, crop);
  const pixels = canvas
    .getContext("2d")
    .getImageData(0, 0, placement.width, placement.height);
  const link = makeCropLink(image, crop, placement);
  return JSON.stringify({
    type: CROP_CLIPBOARD_TYPE,
    data: {
      dataURL: canvas.toDataURL("image/png"),
      link,
      ink: findInk(pixels),
      height: placement.height,
      placedLetters: await getPlacedLetters(fontController, image, link),
    },
  });
}

// The background image for a glyph that a copied crop is pasted into
export function makePastedCrop(
  fontController,
  { ink, height, link, placedLetters },
  { identifier, character, sourceIdentifier, xAdvance }
) {
  return {
    identifier,
    opacity: 1,
    transformation: getInitialTransform({
      ink,
      height,
      zone: getZone(character, getLineMetrics(fontController, sourceIdentifier)),
      xAdvance,
      ...placedLetters,
    }).toDecomposed(),
    customData: { [CROP_LINK_KEY]: link },
  };
}

// Remember that a crop is used in a glyph, so that it can be updated there. The image
// may be from another font, then there is nothing to remember.
export async function rememberCropUse(fontController, link, glyphName) {
  if (findImage(getSourceImages(fontController.customData), link.image)) {
    await changeFont(fontController, "paste crop", [], (root) =>
      addGlyphName(root, link.image, link.crop, glyphName)
    );
  }
}
