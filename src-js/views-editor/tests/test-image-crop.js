import { decomposedToTransform, Transform } from "@fontra/core/transform.js";
import { expect } from "chai";

import {
  convertToPath,
  findInk,
  getAdjustments,
  getCropPlacement,
  getCropSignature,
  getFilter,
  getInitialTransform,
  getPageBaseline,
  getPageTransform,
  getShapeBounds,
  getSourceImages,
  getStraightenAngle,
  getZone,
  makeBoxShape,
  makeCropLink,
  moveShape,
  packAdjustments,
  resizeBox,
  rotateShape,
  updateCropTransformation,
} from "../src/image-crop-data.js";

const lineMetrics = {
  ascender: 750,
  capHeight: 700,
  xHeight: 500,
  descender: -250,
  overshoot: { ascender: 15, capHeight: 15, xHeight: 12, baseline: 10 },
};
const rectangle = {
  type: "rectangle",
  x: 100,
  y: 50,
  width: 40,
  height: 20,
  angle: 0,
};
const image = { id: "scan", name: "Scan", width: 400, height: 200, crops: [] };
const makeCrop = (shape) => ({ id: "crop", name: "a", shape });

function expectClose(actual, expected, delta = 0.02) {
  expect(Object.keys(actual)).to.have.members(Object.keys(expected));
  for (const [key, value] of Object.entries(expected)) {
    expect(actual[key], key).to.be.closeTo(value, delta);
  }
}

describe("image crop: adjustments", () => {
  it("only stores what was changed, and never null", () => {
    expect(packAdjustments(getAdjustments(image))).to.deep.equal({});
    expect(
      packAdjustments({ ...getAdjustments(image), turns: 1, blackAndWhite: true })
    ).to.deep.equal({ turns: 1, blackAndWhite: true });
  });

  it("makes a filter", () => {
    expect(getFilter(getAdjustments(image))).to.equal("none");
    expect(getFilter(getAdjustments({ adjustments: { contrast: 150 } }))).to.equal(
      "contrast(150%)"
    );
    expect(
      getFilter(getAdjustments({ adjustments: { blackAndWhite: true, threshold: 25 } }))
    ).to.equal("grayscale(1) brightness(2) contrast(40)");
  });

  it("reads data that is not there", () => {
    expect(getSourceImages(undefined)).to.deep.equal([]);
    expect(getSourceImages({})).to.deep.equal([]);
  });

  const straightenData = [
    [{ x: 0, y: 0 }, { x: 100, y: 0 }, 3, 3],
    [{ x: 0, y: 0 }, { x: 100, y: 100 * Math.tan(Math.PI / 90) }, 0, -2],
    [{ x: 100, y: 100 * Math.tan(Math.PI / 90) }, { x: 0, y: 0 }, 0, -2],
    [{ x: 0, y: 0 }, { x: -100 * Math.tan(Math.PI / 90), y: 100 }, 1, -1],
  ];
  it("straightens to a line in any direction", () => {
    for (const [p1, p2, current, expected] of straightenData) {
      expect(getStraightenAngle(p1, p2, current)).to.be.closeTo(expected, 0.01);
    }
  });
});

describe("image crop: shapes", () => {
  it("has the right bounds", () => {
    const expected = { xMin: 80, yMin: 40, xMax: 120, yMax: 60 };
    expectClose(getShapeBounds(rectangle), expected);
    expectClose(getShapeBounds({ ...rectangle, type: "ellipse" }), expected);
    expectClose(getShapeBounds({ ...rectangle, angle: 90 }), {
      xMin: 90,
      yMin: 30,
      xMax: 110,
      yMax: 70,
    });
  });

  it("becomes a path of the same shape", () => {
    for (const type of ["rectangle", "ellipse"]) {
      const shape = { ...rectangle, type, angle: 30 };
      const path = convertToPath(shape);
      expect(path.points.length).to.equal(4);
      expectClose(getShapeBounds(path), getShapeBounds(shape), 0.1);
      expect(JSON.stringify(path)).to.not.include("null");
    }
  });

  it("moves and turns", () => {
    expect(moveShape(rectangle, 5, -5)).to.deep.equal({ ...rectangle, x: 105, y: 45 });
    const path = convertToPath(rectangle);
    expectClose(getShapeBounds(moveShape(path, 5, -5)), {
      xMin: 85,
      yMin: 35,
      xMax: 125,
      yMax: 55,
    });
    const center = { x: 100, y: 50 };
    expect(rotateShape(rectangle, 270, center).angle).to.equal(-90);
    expectClose(
      getShapeBounds(rotateShape(path, 90, center)),
      getShapeBounds(rotateShape(rectangle, 90, center))
    );
  });

  it("resizes from a handle", () => {
    const corner = resizeBox(rectangle, [1, 1], { x: 140, y: 80 });
    expectClose(getShapeBounds(corner), { xMin: 80, yMin: 40, xMax: 140, yMax: 80 });
    const side = resizeBox(rectangle, [-1, 0], { x: 60, y: 999 });
    expectClose(getShapeBounds(side), { xMin: 60, yMin: 40, xMax: 120, yMax: 60 });
    const centered = resizeBox(
      rectangle,
      [1, 0],
      { x: 130, y: 50 },
      { fromCenter: true }
    );
    expectClose(getShapeBounds(centered), { xMin: 70, yMin: 40, xMax: 130, yMax: 60 });
    const proportional = resizeBox(
      rectangle,
      [1, 1],
      { x: 160, y: 50 },
      { keepProportions: true }
    );
    expectClose(getShapeBounds(proportional), {
      xMin: 80,
      yMin: 40,
      xMax: 160,
      yMax: 80,
    });
    const inverted = resizeBox(rectangle, [1, 1], { x: 0, y: 0 });
    expect(inverted.width).to.equal(1);
    expect(inverted.height).to.equal(1);
  });

  it("is drawn upright on an image that is turned", () => {
    const turned = { ...image, adjustments: { turns: 1, straighten: 5 } };
    const transform = getPageTransform(turned);
    const shape = makeBoxShape("rectangle", 10, 20, 50, 40, transform.inverse(), -95);
    expectClose(getShapeBounds(shape, transform), {
      xMin: 10,
      yMin: 20,
      xMax: 50,
      yMax: 40,
    });
  });
});

describe("image crop: the picture", () => {
  it("has the size of the crop, up to a maximum", () => {
    const crop = makeCrop(rectangle);
    const placement = getCropPlacement(image, crop);
    expect(placement).to.deep.equal({
      left: -120,
      top: -60,
      width: 40,
      height: 20,
      scale: 1,
      angle: 0,
    });
    const small = getCropPlacement(image, crop, 10);
    expect([small.width, small.height, small.scale]).to.deep.equal([10, 5, 0.25]);
  });

  it("knows when it is out of date", () => {
    const signature = getCropSignature(image, makeCrop(rectangle));
    expect(getCropSignature({ ...image, name: "Other" }, makeCrop(rectangle))).to.equal(
      signature
    );
    expect(getCropSignature(image, makeCrop(moveShape(rectangle, 1, 0)))).to.not.equal(
      signature
    );
    expect(
      getCropSignature({ ...image, adjustments: { invert: true } }, makeCrop(rectangle))
    ).to.not.equal(signature);
  });

  it("stays in place in the glyph when the crop changes", () => {
    // A dot of ink at (110, 45) in the image, somewhere in both crops
    const inkOnPage = getPageTransform(image).transformPointObject({ x: 110, y: 45 });
    const whereInGlyph = (transformation, { left, top, height, scale }) =>
      decomposedToTransform(transformation).transformPointObject({
        x: (inkOnPage.x - left) * scale,
        y: height - (inkOnPage.y - top) * scale,
      });

    const crop = makeCrop(rectangle);
    const oldLink = makeCropLink(image, crop, getCropPlacement(image, crop));
    const transformation = new Transform()
      .translate(30, -20)
      .rotate(0.3)
      .scale(12, 11)
      .toDecomposed();

    const newCrop = makeCrop(resizeBox(rectangle, [-1, 1], { x: 20, y: 95 }));
    const newLink = makeCropLink(image, newCrop, getCropPlacement(image, newCrop, 60));
    const updated = updateCropTransformation(
      transformation,
      oldLink,
      newLink,
      image,
      newCrop
    );
    expectClose(
      whereInGlyph(updated, newLink),
      whereInGlyph(transformation, oldLink),
      0.05
    );
  });

  it("turns around its center when the image is straightened", () => {
    const crop = makeCrop(rectangle);
    const oldLink = makeCropLink(image, crop, getCropPlacement(image, crop));
    const turned = { ...image, adjustments: { turns: 1 } };
    const newLink = makeCropLink(turned, crop, getCropPlacement(turned, crop));
    const identity = new Transform().toDecomposed();
    const updated = decomposedToTransform(
      updateCropTransformation(identity, oldLink, newLink, turned, crop)
    );
    expectClose(updated.transformPointObject({ x: 10, y: 20 }), { x: 20, y: 10 });
  });
});

describe("image crop: in the glyph", () => {
  it("knows between which lines a letter stands", () => {
    const expectZone = (character, bottom, top) =>
      expect(getZone(character, lineMetrics)).to.include({ bottom, top });
    expectZone("x", 0, 500);
    expectZone("H", 0, 700);
    expectZone("5", -10, 700);
    expectZone("p", -250, 512);
    expectZone("d", -10, 750);
    expectZone("o", -10, 512);
    expectZone("é", -10, 512);
    expectZone("O", -10, 715);
    expectZone("V", -10, 700);
    expectZone("n", 0, 512);
    expectZone(undefined, 0, 700);
  });

  it("uses the baseline of the letters next to it", () => {
    const place = (baselines, character = "o") =>
      getInitialTransform({
        ...options,
        zone: getZone(character, lineMetrics),
        unitsPerPixel: 5,
        baselines,
      }).transformPoint(0, 150 - 120)[1]; // the bottom of the ink
    expect(place([])).to.equal(-10);
    expect(place([117])).to.equal(-15);
    // Not the one of another line of text
    expect(place([50, 300])).to.equal(-10);
    // A flat letter stands on the baseline
    expect(place([117], "x")).to.equal(0);
  });

  it("finds the baseline on the page", () => {
    const link = { left: 40, top: 60, height: 150, scale: 0.5 };
    const transform = new Transform(2, 0, 0, 2, 30, -40);
    // y = 20 in the picture is the baseline, 130 pixels from the top
    expect(getPageBaseline(transform.toDecomposed(), link)).to.be.closeTo(320, 0.01);
    expect(getPageBaseline(transform.rotate(0.2).toDecomposed(), link)).to.equal(
      undefined
    );
  });

  const ink = { xMin: 10, yMin: 20, xMax: 60, yMax: 120 };
  const options = { ink, height: 150, xAdvance: 600 };

  it("puts the letter on the baseline, in the middle", () => {
    const zone = getZone("x", lineMetrics);
    const transform = getInitialTransform({ ...options, zone });
    // The bottom left and top right of the ink
    expectClose(transform.transformPointObject({ x: 10, y: 30 }), { x: 175, y: 0 });
    expectClose(transform.transformPointObject({ x: 60, y: 130 }), { x: 425, y: 500 });
  });

  it("keeps the scale of other letters from the same page", () => {
    const x = getInitialTransform({
      ...options,
      zone: getZone("x", lineMetrics),
      unitsPerPixel: 2,
    });
    expect(x.xx).to.equal(2);
    expect(x.transformPoint(0, 30)[1]).to.equal(0);
    const p = getInitialTransform({
      ...options,
      zone: getZone("p", lineMetrics),
      unitsPerPixel: 2,
    });
    expect(p.transformPoint(0, 130)[1]).to.equal(512);
  });

  function makePicture(paper, inkValue) {
    const [width, height] = [100, 80];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const isInk = x >= 30 && x < 50 && y >= 10 && y < 60;
        const i = (y * width + x) * 4;
        data.fill(isInk ? inkValue : paper, i, i + 3);
        data[i + 3] = x < 5 ? 0 : 255; // outside the crop
      }
    }
    return { data, width, height };
  }

  it("finds the ink", () => {
    const expected = { xMin: 30, yMin: 10, xMax: 50, yMax: 60 };
    expect(findInk(makePicture(230, 40))).to.deep.equal(expected);
    expect(findInk(makePicture(20, 240))).to.deep.equal(expected);
    const everything = { xMin: 0, yMin: 0, xMax: 100, yMax: 80 };
    expect(findInk(makePicture(200, 210))).to.deep.equal(everything);
  });
});
