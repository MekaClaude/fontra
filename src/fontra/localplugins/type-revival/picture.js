// picture.js — scanned pages as canvases: open them, cut letters out of them,
// and turn ink into a shape that takes the colours of the app.

import { inkLevel, toGray } from "./scan.js";

const LARGEST = 24e6; // pixels, about an A4 page at 600 dpi and a bit less than A3

const makeCanvas = (width, height) =>
  Object.assign(document.createElement("canvas"), {
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
  });

/** A page: { canvas, gray, width, height, level, shrunk }. */
async function readPage(blob) {
  const bitmap = await createImageBitmap(blob);
  const factor = Math.min(1, Math.sqrt(LARGEST / (bitmap.width * bitmap.height)));
  const canvas = makeCanvas(bitmap.width * factor, bitmap.height * factor);
  const { width, height } = canvas;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const gray = toGray(context.getImageData(0, 0, width, height).data);
  return { canvas, gray, width, height, level: inkLevel(gray), shrunk: factor < 1 };
}

export const openScan = (file) => readPage(file);

/** The pages that come with the course. Each is read once. */
export function makeLibrary(pluginPath) {
  const pages = new Map();
  return (file) => {
    if (!pages.has(file)) {
      const page = fetch(`${pluginPath}/images/${file}`)
        .then((response) => {
          if (!response.ok) throw new Error(`${file}: ${response.status}`);
          return response.blob();
        })
        .then(readPage);
      page.catch(() => pages.delete(file));
      pages.set(file, page);
    }
    return pages.get(file);
  };
}

/** A part of a page, as it was scanned. */
export function cut(page, { xMin, yMin, xMax, yMax }) {
  const canvas = makeCanvas(xMax - xMin, yMax - yMin);
  canvas.getContext("2d").drawImage(page.canvas, -Math.round(xMin), -Math.round(yMin));
  return canvas;
}

/** The picture for placement() in scan.js, turned level, as a PNG. */
export function cutPlaced(page, { crop }, angle) {
  const canvas = makeCanvas(crop.width, crop.height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(crop.origin.x, crop.origin.y);
  context.rotate(-angle);
  context.translate(-crop.x, -crop.y);
  context.drawImage(page.canvas, 0, 0);
  return canvas.toDataURL("image/png");
}

/** The ink of a part of a page as a mask: opaque where there is ink. */
export function inkMask(page, level, { xMin, yMin, xMax, yMax }) {
  const canvas = makeCanvas(xMax - xMin, yMax - yMin);
  const context = canvas.getContext("2d");
  const image = context.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const value = page.gray[(y + yMin) * page.width + x + xMin];
      if (value < level) image.data[(y * canvas.width + x) * 4 + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}
