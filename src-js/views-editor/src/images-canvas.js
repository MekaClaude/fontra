import * as html from "@fontra/core/html-utils.js";
import { Transform } from "@fontra/core/transform.js";
import { commandKeyProperty } from "@fontra/core/utils.ts";
import {
  BOX_HANDLES,
  cleanShape,
  convertToPath,
  drawPoints,
  drawShape,
  getAdjustments,
  getAngle,
  getBoxHandlePosition,
  getFilter,
  getPageTransform,
  getSegments,
  getShapeBounds,
  getShapePoints,
  getStraightenAngle,
  makeBoxShape,
  moveShape,
  pointOnSegment,
  resizeBox,
  rotateShape,
  transformPoints,
} from "./image-crop-data.js";

const MARGIN = 40; // around the image, when it is fitted into the window
const HANDLE_SIZE = 8;
const HIT_SIZE = 9;
const ROTATE_DISTANCE = 26;
const MIN_ZOOM = 0.02;
const MAX_ZOOM = 32;

const BOX_TOOLS = { "rectangle-tool": "rectangle", "ellipse-tool": "ellipse" };

// Drawn on any kind of image, so these are the same in all themes
const SHADE_COLOR = "#000a";
const OUTLINE_BACKDROP_COLOR = "#000b";
const OUTLINE_COLOR = "#fff";

// The image with its crops. The image itself is an element that is moved, turned and
// filtered by the compositor, which stays smooth with very large scans. The crops are
// drawn on a canvas on top.
//
// `delegate` gets to hear what the user does:
//   selectCrop(cropId), addCrop(shape), changeCrop(cropId, shape, isFinal),
//   straighten(degrees), viewChanged()
export class ImagesCanvas {
  constructor(delegate) {
    this.delegate = delegate;
    this.view = { x: 0, y: 0, zoom: 1 };
    this.tool = "pointer-tool";
    this.isReadOnly = false;
    this.crops = [];
    this.pictureHolder = html.div({ class: "images-picture" });
    this.canvas = html.createDomElement("canvas", { tabindex: 0 });
    this.element = html.div({ class: "images-canvas" }, [
      this.pictureHolder,
      this.canvas,
    ]);
    this.context = this.canvas.getContext("2d");

    this.canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    this.canvas.addEventListener("pointermove", (event) => this.onPointerMove(event));
    this.canvas.addEventListener("pointerup", (event) => this.onPointerUp(event));
    this.canvas.addEventListener("pointercancel", () => this.cancel());
    this.canvas.addEventListener("dblclick", (event) => this.onDoubleClick(event));
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.element.addEventListener("wheel", (event) => this.onWheel(event), {
      passive: false,
    });
    new ResizeObserver(() => this.resize()).observe(this.element);
  }

  // === What is shown ===

  setImage(picture, image) {
    const isOther = picture !== this.picture;
    this.picture = picture;
    this.image = image;
    this.crops = image?.crops ?? [];
    if (isOther) {
      this.cancel();
      this.pictureHolder.replaceChildren(...(picture ? [picture] : []));
      this.fit();
    }
    if (!this.selectedCrop) {
      this.selectedCropId = undefined;
    }
    this.checkSelectedPoint();
    this.requestUpdate();
  }

  get selectedCrop() {
    return this.crops.find(({ id }) => id === this.selectedCropId);
  }

  setSelectedCrop(cropId) {
    if (cropId !== this.selectedCropId) {
      this.selectedPoint = undefined;
    }
    this.selectedCropId = cropId;
    this.requestUpdate();
  }

  // While something is dragged, that is newer than what is in the font
  setDraftAdjustments(adjustments) {
    this.draftAdjustments = adjustments;
    this.requestUpdate();
  }

  setTool(tool) {
    if (tool !== this.tool) {
      this.cancel();
      this.tool = tool;
      this.selectedPoint = undefined;
      this.updateCursor();
      this.requestUpdate();
    }
  }

  get adjustments() {
    return this.draftAdjustments ?? getAdjustments(this.image);
  }

  get pageTransform() {
    return getPageTransform(this.image, this.adjustments);
  }

  get viewTransform() {
    const { x, y, zoom } = this.view;
    return new Transform(zoom, 0, 0, zoom, x, y);
  }

  // From image space to the screen
  get imageTransform() {
    return this.viewTransform.transform(this.pageTransform);
  }

  resize() {
    const { width, height } = this.element.getBoundingClientRect();
    if (!width || !height) {
      return;
    }
    if (this.width) {
      this.view.x += (width - this.width) / 2;
      this.view.y += (height - this.height) / 2;
    }
    [this.width, this.height] = [width, height];
    if (this.isFitted) {
      this.fit();
    }
    this.update();
  }

  // All of the image. It stays that way until the user zooms or scrolls.
  fit() {
    this.isFitted = true;
    if (!this.image || !this.width) {
      return;
    }
    const { width, height } = this.image;
    const corners = [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ].map(([x, y]) => this.pageTransform.transformPointObject({ x, y }));
    this.fitBounds({
      xMin: Math.min(...corners.map(({ x }) => x)),
      yMin: Math.min(...corners.map(({ y }) => y)),
      xMax: Math.max(...corners.map(({ x }) => x)),
      yMax: Math.max(...corners.map(({ y }) => y)),
    });
  }

  fitCrop() {
    const crop = this.selectedCrop;
    if (crop) {
      this.isFitted = false;
      this.fitBounds(getShapeBounds(crop.shape, this.pageTransform));
    } else {
      this.fit();
    }
  }

  fitBounds({ xMin, yMin, xMax, yMax }) {
    const zoom = clampZoom(
      Math.min(
        (this.width - 2 * MARGIN) / Math.max(1, xMax - xMin),
        (this.height - 2 * MARGIN) / Math.max(1, yMax - yMin)
      )
    );
    this.view = {
      zoom,
      x: this.width / 2 - ((xMin + xMax) / 2) * zoom,
      y: this.height / 2 - ((yMin + yMax) / 2) * zoom,
    };
    this.viewChanged();
  }

  zoomBy(factor, center = { x: this.width / 2, y: this.height / 2 }) {
    const zoom = clampZoom(this.view.zoom * factor);
    const change = zoom / this.view.zoom;
    this.isFitted = false;
    this.view = {
      zoom,
      x: center.x - (center.x - this.view.x) * change,
      y: center.y - (center.y - this.view.y) * change,
    };
    this.viewChanged();
  }

  viewChanged() {
    this.requestUpdate();
    this.delegate.viewChanged();
  }

  // === Drawing ===

  requestUpdate() {
    this.frame ??= requestAnimationFrame(() => {
      this.frame = undefined;
      this.update();
    });
  }

  update() {
    const { context } = this;
    const scale = window.devicePixelRatio;
    // The scale can change without the size, on another monitor
    const width = Math.round((this.width ?? 0) * scale);
    const height = Math.round((this.height ?? 0) * scale);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, this.width, this.height);
    if (!this.picture) {
      return;
    }

    const imageTransform = this.imageTransform;
    const { style } = this.picture;
    style.width = `${this.image.width}px`;
    style.height = `${this.image.height}px`;
    style.transform = `matrix(${imageTransform.toArray().join(",")})`;
    const filter = getFilter(this.adjustments);
    if (style.filter !== filter) {
      style.filter = filter;
    }

    const selected = this.selectedCrop;
    const shape = this.draftShape ?? selected?.shape;
    if (shape) {
      context.fillStyle = SHADE_COLOR;
      context.beginPath();
      context.rect(0, 0, this.width, this.height);
      drawShape(context, shape, imageTransform);
      context.fill("evenodd");
    }

    for (const crop of this.crops) {
      if (crop !== selected) {
        this.strokeShape(crop.shape, imageTransform, crop === this.hoveredCrop);
      }
    }
    if (shape) {
      this.strokeShape(shape, imageTransform, true);
      if (!this.isReadOnly) {
        this.drawHandles(shape, imageTransform);
      }
    }
    if (this.penPoints?.length) {
      this.drawPen(imageTransform);
    }
    if (this.straightenLine) {
      const { from, to } = this.straightenLine;
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      this.strokeTwice(true);
    }
  }

  strokeShape(shape, transform, isStrong) {
    this.context.beginPath();
    drawShape(this.context, shape, transform);
    this.strokeTwice(isStrong);
  }

  strokeTwice(isStrong) {
    const { context } = this;
    context.strokeStyle = OUTLINE_BACKDROP_COLOR;
    context.lineWidth = isStrong ? 4 : 3;
    context.stroke();
    context.strokeStyle = isStrong ? this.accentColor : OUTLINE_COLOR;
    context.lineWidth = isStrong ? 2 : 1;
    context.stroke();
  }

  get accentColor() {
    return (
      getComputedStyle(this.element).getPropertyValue("--accent-color") || "#5c9dff"
    );
  }

  drawHandles(shape, transform) {
    if (shape.type !== "path") {
      const { top, rotate } = this.getRotateHandle(shape, transform);
      this.context.beginPath();
      this.context.moveTo(top.x, top.y);
      this.context.lineTo(rotate.x, rotate.y);
      this.strokeTwice(false);
      this.drawHandle(rotate, true);
      for (const handle of BOX_HANDLES) {
        this.drawHandle(
          transform.transformPointObject(getBoxHandlePosition(shape, handle))
        );
      }
    } else {
      this.drawPathHandles(transformPoints(getShapePoints(shape), transform));
    }
  }

  drawPathHandles(points) {
    points.forEach((point, index) => {
      if (this.selectedPoint === index) {
        for (const handle of [point.in, point.out]) {
          if (handle) {
            this.context.beginPath();
            this.context.moveTo(point.x, point.y);
            this.context.lineTo(handle.x, handle.y);
            this.strokeTwice(false);
            this.drawHandle(handle, true);
          }
        }
      }
      this.drawHandle(point, false, this.selectedPoint === index);
    });
  }

  // As in the outlines of a glyph: square on the curve, round for a handle
  drawHandle({ x, y }, isRound = false, isFilled = false) {
    const { context } = this;
    const size = HANDLE_SIZE / 2;
    context.beginPath();
    if (isRound) {
      context.arc(x, y, size, 0, 2 * Math.PI);
    } else {
      context.rect(x - size, y - size, 2 * size, 2 * size);
    }
    context.fillStyle = isFilled ? this.accentColor : OUTLINE_COLOR;
    context.fill();
    context.strokeStyle = isFilled ? OUTLINE_COLOR : this.accentColor;
    context.lineWidth = 1.5;
    context.stroke();
  }

  drawPen(transform) {
    const points = transformPoints(getShapePoints(this.penShape), transform);
    const { context } = this;
    context.beginPath();
    const last = points.at(-1);
    // Without the line back to the start
    drawPoints(context, [
      { ...points[0], in: null },
      ...points.slice(1, -1),
      ...(points.length > 1 ? [{ ...last, out: null }] : []),
    ]);
    if (this.pointer && !this.drag) {
      context.moveTo(last.x, last.y);
      if (last.out) {
        const { x, y } = this.pointer;
        context.bezierCurveTo(last.out.x, last.out.y, x, y, x, y);
      } else {
        context.lineTo(this.pointer.x, this.pointer.y);
      }
    }
    this.strokeTwice(true);
    this.selectedPoint = points.length - 1;
    this.drawPathHandles(points);
    if (points.length > 2 && this.isNear(this.pointer, points[0])) {
      this.drawHandle(points[0], false, true);
    }
  }

  // === Finding things ===

  getRotateHandle(shape, transform) {
    const top = transform.transformPointObject(getBoxHandlePosition(shape, [0, -1]));
    const center = transform.transformPointObject({ x: shape.x, y: shape.y });
    const distance = Math.hypot(top.x - center.x, top.y - center.y) || 1;
    const factor = (distance + ROTATE_DISTANCE) / distance;
    return {
      top,
      rotate: {
        x: center.x + (top.x - center.x) * factor,
        y: center.y + (top.y - center.y) * factor,
      },
    };
  }

  isNear(a, b, distance = HIT_SIZE) {
    return !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) <= distance;
  }

  handleAt(point) {
    const shape = this.selectedCrop?.shape;
    if (!shape || this.isReadOnly) {
      return undefined;
    }
    const transform = this.imageTransform;
    if (shape.type !== "path") {
      if (this.isNear(point, this.getRotateHandle(shape, transform).rotate)) {
        return { type: "rotate" };
      }
      // The corners win from the sides
      const box = [...BOX_HANDLES]
        .sort((a, b) => Math.abs(b[0] * b[1]) - Math.abs(a[0] * a[1]))
        .find((handle) =>
          this.isNear(
            point,
            transform.transformPointObject(getBoxHandlePosition(shape, handle))
          )
        );
      return box && { type: "box", box };
    }
    const points = transformPoints(getShapePoints(shape), transform);
    const selected = points[this.selectedPoint];
    for (const side of ["in", "out"]) {
      if (selected && this.isNear(point, selected[side])) {
        return { type: "handle", side, index: this.selectedPoint };
      }
    }
    const index = points.findIndex((candidate) => this.isNear(point, candidate));
    return index >= 0 ? { type: "point", index } : undefined;
  }

  cropAt(point) {
    const scale = window.devicePixelRatio;
    const transform = this.imageTransform;
    const isInside = ({ shape }) => {
      const path = new Path2D();
      drawShape(path, shape, transform);
      return this.context.isPointInPath(path, point.x * scale, point.y * scale);
    };
    const selected = this.selectedCrop;
    if (selected && isInside(selected)) {
      return selected;
    }
    return this.crops.findLast(isInside);
  }

  getPoint(event) {
    const { left, top } = this.canvas.getBoundingClientRect();
    // In the desktop app and in tests, the page can be zoomed
    const scale =
      this.width / (this.canvas.getBoundingClientRect().width || this.width);
    return { x: (event.clientX - left) * scale, y: (event.clientY - top) * scale };
  }

  toImage(point) {
    return this.imageTransform.inverse().transformPointObject(point);
  }

  toPage(point) {
    return this.viewTransform.inverse().transformPointObject(point);
  }

  // === Mouse ===

  onPointerDown(event) {
    this.canvas.focus({ preventScroll: true });
    if (this.drag || !this.picture) {
      return;
    }
    const point = (this.pointer = this.getPoint(event));
    if (event.button === 1 || (event.button === 0 && this.isPanning)) {
      this.startDrag(event, this.makePanDrag(point));
      return;
    }
    if (event.button !== 0) {
      return;
    }

    const handle = this.penPoints ? undefined : this.handleAt(point);
    let drag;
    if (this.tool === "hand-tool") {
      drag = this.makePanDrag(point);
    } else if (this.tool === "straighten-tool") {
      drag = this.isReadOnly ? undefined : this.makeStraightenDrag(point);
    } else if (this.tool === "pen-tool" && !handle) {
      drag = this.isReadOnly ? undefined : this.makePenDrag(point);
    } else if (handle) {
      drag = this.makeHandleDrag(handle, point);
    } else if (BOX_TOOLS[this.tool]) {
      drag = this.isReadOnly ? undefined : this.makeBoxDrag(point);
    } else {
      const crop = this.cropAt(point);
      this.selectedPoint = undefined;
      this.delegate.selectCrop(crop?.id);
      drag = crop && !this.isReadOnly ? this.makeMoveDrag(crop, point) : undefined;
    }
    if (drag) {
      this.startDrag(event, drag);
    }
    this.requestUpdate();
  }

  startDrag(event, drag) {
    event.preventDefault();
    this.drag = drag;
    this.canvas.setPointerCapture(event.pointerId);
    this.updateCursor();
  }

  onPointerMove(event) {
    this.pointer = this.getPoint(event);
    if (this.drag) {
      this.drag.move(this.pointer, event);
      this.requestUpdate();
      return;
    }
    const hovered =
      this.tool === "pointer-tool" ? this.cropAt(this.pointer) : undefined;
    if (hovered !== this.hoveredCrop || this.penPoints) {
      this.hoveredCrop = hovered;
      this.requestUpdate();
    }
    this.updateCursor();
  }

  onPointerUp(event) {
    const { drag } = this;
    if (drag) {
      this.drag = undefined;
      this.pointer = this.getPoint(event);
      drag.end?.(this.pointer, event);
      this.updateCursor();
      this.requestUpdate();
    }
  }

  // Stop what is going on. Returns whether there was something.
  cancel() {
    const wasBusy = !!(this.drag || this.penPoints);
    this.drag?.cancel?.();
    this.drag = undefined;
    this.draftShape = undefined;
    this.straightenLine = undefined;
    this.penPoints = undefined;
    this.requestUpdate();
    return wasBusy;
  }

  // Change the shape of a crop while dragging, and store it at the end
  makeShapeDrag(cropId, changeShape) {
    let shape;
    return {
      move: (point, event) => {
        shape = changeShape(point, event);
        this.draftShape = shape;
      },
      end: () => {
        this.draftShape = undefined;
        if (shape) {
          this.delegate.changeCrop(cropId, shape);
        }
      },
      cancel: () => (this.draftShape = undefined),
    };
  }

  makeMoveDrag(crop, start) {
    const from = this.toImage(start);
    let hasMoved = false;
    return this.makeShapeDrag(crop.id, (point, event) => {
      // A click is not a drag
      hasMoved ||= !this.isNear(start, point, 3);
      if (!hasMoved) {
        return undefined;
      }
      const to = this.toImage(constrainPoint(start, point, event.shiftKey));
      return moveShape(crop.shape, to.x - from.x, to.y - from.y);
    });
  }

  makeHandleDrag(handle, start) {
    const crop = this.selectedCrop;
    const { shape } = crop;
    if (handle.type === "box") {
      return this.makeShapeDrag(crop.id, (point, event) =>
        resizeBox(shape, handle.box, this.toImage(point), {
          keepProportions: event.shiftKey,
          fromCenter: event.altKey,
        })
      );
    }
    if (handle.type === "rotate") {
      const center = { x: shape.x, y: shape.y };
      const angleTo = (point) => {
        const { x, y } = this.toImage(point);
        return (Math.atan2(y - center.y, x - center.x) * 180) / Math.PI;
      };
      const startAngle = angleTo(start);
      const imageAngle = getAngle(this.adjustments);
      return this.makeShapeDrag(crop.id, (point, event) => {
        let degrees = angleTo(point) - startAngle;
        if (event.shiftKey) {
          // Steps of 15 degrees, as seen on the screen
          const total = (shape.angle ?? 0) + imageAngle;
          degrees = Math.round((total + degrees) / 15) * 15 - total;
        }
        return rotateShape(shape, degrees, center);
      });
    }

    const { index, side } = handle;
    this.selectedPoint = index;
    if (handle.type === "point") {
      let hasMoved = false;
      return this.makeShapeDrag(crop.id, (point, event) => {
        hasMoved ||= !this.isNear(start, point, 3);
        return hasMoved
          ? replacePoint(
              shape,
              index,
              this.toImage(constrainPoint(start, point, event.shiftKey))
            )
          : undefined;
      });
    }
    return this.makeShapeDrag(crop.id, (point, event) => {
      const { x, y } = this.toImage(point);
      return dragHandle(shape, index, side, { x, y }, event.altKey);
    });
  }

  makeBoxDrag(start) {
    const type = BOX_TOOLS[this.tool];
    const from = this.toPage(start);
    const toImage = this.pageTransform.inverse();
    const angle = -getAngle(this.adjustments);
    this.delegate.selectCrop(undefined);
    let shape;
    return {
      move: (point, event) => {
        if (this.isNear(start, point, 3)) {
          shape = this.draftShape = undefined;
          return;
        }
        let { x: width, y: height } = this.toPage(point);
        width -= from.x;
        height -= from.y;
        if (event.shiftKey) {
          const size = Math.max(Math.abs(width), Math.abs(height));
          width = Math.sign(width || 1) * size;
          height = Math.sign(height || 1) * size;
        }
        const back = event.altKey ? { x: width, y: height } : { x: 0, y: 0 };
        shape = makeBoxShape(
          type,
          from.x - back.x,
          from.y - back.y,
          from.x + width,
          from.y + height,
          toImage,
          angle
        );
        this.draftShape = shape;
      },
      end: () => {
        this.draftShape = undefined;
        if (shape?.width >= 2 && shape.height >= 2) {
          this.delegate.addCrop(shape);
        }
      },
    };
  }

  makePenDrag(start) {
    this.delegate.selectCrop(undefined);
    const points = (this.penPoints ??= []);
    const transform = this.imageTransform;
    if (
      points.length > 2 &&
      this.isNear(start, transform.transformPointObject(points[0]))
    ) {
      return { move: () => {}, end: () => this.finishPen() };
    }
    const position = this.toImage(start);
    const index = points.length;
    points.push(position);
    return {
      move: (point) => {
        if (this.isNear(start, point, 4)) {
          points[index] = position;
          return;
        }
        const { x, y } = this.toImage(point);
        const [outX, outY] = [x - position.x, y - position.y];
        points[index] = { ...position, inX: -outX, inY: -outY, outX, outY };
      },
    };
  }

  get penShape() {
    return { type: "path", points: this.penPoints };
  }

  finishPen() {
    const points = this.penPoints;
    this.penPoints = undefined;
    this.selectedPoint = undefined;
    this.requestUpdate();
    if (points?.length > 2) {
      this.delegate.addCrop(cleanShape({ type: "path", points }));
    }
  }

  makeStraightenDrag(start) {
    const from = this.toPage(start);
    return {
      move: (point) => (this.straightenLine = { from: start, to: point }),
      end: (point) => {
        this.straightenLine = undefined;
        if (!this.isNear(start, point, 10)) {
          this.delegate.straighten(
            getStraightenAngle(from, this.toPage(point), this.adjustments.straighten)
          );
        }
      },
      cancel: () => (this.straightenLine = undefined),
    };
  }

  makePanDrag(start) {
    const { x, y } = this.view;
    return {
      isPan: true,
      move: (point) => {
        this.isFitted = false;
        this.view.x = x + point.x - start.x;
        this.view.y = y + point.y - start.y;
        this.viewChanged();
      },
    };
  }

  onDoubleClick(event) {
    if (this.penPoints) {
      // The two clicks each added a point
      this.penPoints.pop();
      this.finishPen();
      return;
    }
    const shape = this.selectedCrop?.shape;
    if (shape?.type !== "path" || this.isReadOnly || this.tool === "hand-tool") {
      return;
    }
    const point = this.getPoint(event);
    const handle = this.handleAt(point);
    if (handle?.type === "point") {
      this.changeSelected(toggleSmooth(shape, handle.index));
    } else if (!handle) {
      const inserted = insertPoint(shape, point, this.imageTransform, HIT_SIZE);
      if (inserted) {
        this.selectedPoint = inserted.index;
        this.changeSelected(inserted.shape);
      }
    }
  }

  changeSelected(shape) {
    this.delegate.changeCrop(this.selectedCropId, shape);
  }

  onWheel(event) {
    event.preventDefault();
    if (!this.picture) {
      return;
    }
    const { deltaX, deltaY, wheelDeltaY } = event;
    const isMouseWheel = Math.abs(deltaY) > 50 && Math.abs(wheelDeltaY / deltaY) < 2;
    if (event.ctrlKey || event.altKey || event.metaKey) {
      const factor = 1 - deltaY / (isMouseWheel ? 500 : event.ctrlKey ? 100 : 300);
      this.zoomBy(Math.max(0.2, factor), this.getPoint(event));
    } else {
      const scale = isMouseWheel ? 1 / 3 : 1;
      this.isFitted = false;
      this.view.x -= (event.shiftKey ? deltaY || deltaX : deltaX) * scale;
      this.view.y -= (event.shiftKey ? 0 : deltaY) * scale;
      this.viewChanged();
    }
  }

  // === Keys ===

  // Returns whether the key was for us
  handleKeyDown(event) {
    if (event[commandKeyProperty]) {
      return false;
    }
    switch (event.key) {
      case " ":
        this.isPanning = true;
        this.updateCursor();
        return true;
      case "Escape":
        if (!this.cancel()) {
          if (this.selectedPoint !== undefined) {
            this.selectedPoint = undefined;
          } else {
            this.delegate.selectCrop(undefined);
          }
          this.requestUpdate();
        }
        return true;
      case "Enter":
        if (this.penPoints) {
          this.finishPen();
          return true;
        }
        return false;
      case "Backspace":
      case "Delete":
        return this.deletePoint();
      case "ArrowLeft":
        return this.nudge(-1, 0, event);
      case "ArrowRight":
        return this.nudge(1, 0, event);
      case "ArrowUp":
        return this.nudge(0, -1, event);
      case "ArrowDown":
        return this.nudge(0, 1, event);
    }
    return false;
  }

  handleKeyUp(event) {
    if (event.key === " ") {
      this.isPanning = false;
      this.updateCursor();
    }
  }

  deletePoint() {
    if (this.penPoints) {
      this.penPoints.pop();
      if (!this.penPoints.length) {
        this.penPoints = undefined;
      }
      this.requestUpdate();
      return true;
    }
    const shape = this.selectedCrop?.shape;
    if (this.selectedPoint === undefined || shape?.type !== "path" || this.isReadOnly) {
      return false;
    }
    if (shape.points.length > 3) {
      const index = this.selectedPoint;
      this.selectedPoint = undefined;
      this.changeSelected({
        ...shape,
        points: shape.points.filter((_, i) => i !== index),
      });
    }
    return true;
  }

  nudge(dx, dy, event) {
    const shape = this.selectedCrop?.shape;
    if (!shape || this.isReadOnly || this.drag) {
      return false;
    }
    const step = event.shiftKey ? 10 : 1;
    // Left on the screen, also when the image is turned
    const toImage = this.pageTransform.inverse();
    const origin = toImage.transformPointObject({ x: 0, y: 0 });
    const target = toImage.transformPointObject({ x: dx * step, y: dy * step });
    const [x, y] = [target.x - origin.x, target.y - origin.y];
    const point = shape.points?.[this.selectedPoint];
    this.changeSelected(
      point
        ? replacePoint(shape, this.selectedPoint, { x: point.x + x, y: point.y + y })
        : moveShape(shape, x, y)
    );
    return true;
  }

  convertSelectedToPath() {
    const shape = this.selectedCrop?.shape;
    if (shape && shape.type !== "path") {
      this.changeSelected(convertToPath(shape));
    }
  }

  checkSelectedPoint() {
    const shape = this.selectedCrop?.shape;
    if (!(this.selectedPoint < (shape?.points?.length ?? 0))) {
      this.selectedPoint = undefined;
    }
  }

  updateCursor() {
    let cursor = "default";
    if (this.drag?.isPan) {
      cursor = "grabbing";
    } else if (this.isPanning || this.tool === "hand-tool") {
      cursor = "grab";
    } else if (this.pointer && this.picture) {
      const handle =
        this.penPoints || this.tool === "straighten-tool"
          ? undefined
          : this.handleAt(this.pointer);
      if (handle?.type === "box") {
        cursor = this.getResizeCursor(handle.box);
      } else if (handle) {
        cursor = "pointer";
      } else if (this.tool !== "pointer-tool") {
        cursor = "crosshair";
      } else if (this.cropAt(this.pointer)) {
        cursor = "move";
      }
    }
    this.canvas.style.cursor = cursor;
  }

  getResizeCursor([hx, hy]) {
    const angle =
      (Math.atan2(hy, hx) * 180) / Math.PI +
      (this.selectedCrop.shape.angle ?? 0) +
      getAngle(this.adjustments);
    const cursors = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"];
    return cursors[((Math.round(angle / 45) % 4) + 4) % 4];
  }
}

const clampZoom = (zoom) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom || 1));

function constrainPoint(start, point, isConstrained) {
  if (!isConstrained) {
    return point;
  }
  return Math.abs(point.x - start.x) > Math.abs(point.y - start.y)
    ? { x: point.x, y: start.y }
    : { x: start.x, y: point.y };
}

function changePoint(shape, index, changeFunc) {
  return cleanShape({
    type: "path",
    points: shape.points.map((point, i) => (i === index ? changeFunc(point) : point)),
  });
}

function replacePoint(shape, index, position) {
  return changePoint(shape, index, (point) => ({ ...point, ...position }));
}

// Smooth points stay smooth, unless the handle is moved alone
function dragHandle(shape, index, side, { x, y }, isAlone) {
  return changePoint(shape, index, (point) => {
    const [dx, dy] = [x - point.x, y - point.y];
    const other = side === "in" ? "out" : "in";
    const result = { ...point, [`${side}X`]: dx, [`${side}Y`]: dy };
    if (!isAlone && isSmooth(point)) {
      const length = Math.hypot(point[`${other}X`], point[`${other}Y`]);
      const newLength = Math.hypot(dx, dy) || 1;
      result[`${other}X`] = (-dx / newLength) * length;
      result[`${other}Y`] = (-dy / newLength) * length;
    }
    return result;
  });
}

function isSmooth({ inX, inY, outX, outY }) {
  if (inX === undefined || outX === undefined) {
    return false;
  }
  const lengths = Math.hypot(inX, inY) * Math.hypot(outX, outY);
  return lengths > 0 && (inX * outX + inY * outY) / lengths < -0.99;
}

function toggleSmooth(shape, index) {
  const { points } = shape;
  const previous = points.at(index - 1);
  const next = points[(index + 1) % points.length];
  return changePoint(shape, index, ({ x, y, inX, outX }) => {
    if (inX !== undefined || outX !== undefined) {
      return { x, y };
    }
    const [dx, dy] = [(next.x - previous.x) / 6, (next.y - previous.y) / 6];
    return { x, y, inX: -dx, inY: -dy, outX: dx, outY: dy };
  });
}

// Add a point where the outline was clicked, without changing the outline
function insertPoint(shape, clicked, transform, maxDistance) {
  const segments = getSegments(transformPoints(getShapePoints(shape), transform));
  let best = { distance: maxDistance };
  segments.forEach((segment, index) => {
    for (let i = 1; i < 100; i++) {
      const { x, y } = pointOnSegment(segment, i / 100);
      const distance = Math.hypot(x - clicked.x, y - clicked.y);
      if (distance < best.distance) {
        best = { distance, index, t: i / 100 };
      }
    }
  });
  if (best.index === undefined) {
    return undefined;
  }
  const { index, t } = best;
  const points = shape.points.map((point) => ({ ...point }));
  const from = points[index];
  const to = points[(index + 1) % points.length];
  let point;
  if (from.outX === undefined && to.inX === undefined) {
    point = pointOnSegment([from, to], t);
  } else {
    // De Casteljau
    const mix = (a, b) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const c1 = { x: from.x + (from.outX ?? 0), y: from.y + (from.outY ?? 0) };
    const c2 = { x: to.x + (to.inX ?? 0), y: to.y + (to.inY ?? 0) };
    const [a, b, c] = [mix(from, c1), mix(c1, c2), mix(c2, to)];
    const [d, e] = [mix(a, b), mix(b, c)];
    const { x, y } = mix(d, e);
    point = { x, y, inX: d.x - x, inY: d.y - y, outX: e.x - x, outY: e.y - y };
    Object.assign(from, { outX: a.x - from.x, outY: a.y - from.y });
    Object.assign(to, { inX: c.x - to.x, inY: c.y - to.y });
  }
  points.splice(index + 1, 0, point);
  return { index: index + 1, shape: cleanShape({ type: "path", points }) };
}
