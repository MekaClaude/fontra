// Work on the test page itself: choose, move, resize, turn, write, and move points.
// The page is drawn by the controller. This is the layer on top of it.
import { applyChange } from "@fontra/core/changes.js";
import {
  deleteSelectedPoints,
  insertPoint,
  toggleSmooth,
} from "@fontra/core/path-functions.js";
import { PathHitTester } from "@fontra/core/path-hit-tester.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { EditBehaviorFactory } from "./edit-behavior.js";
import { editItems, getItem } from "./testpage-data.js";
import {
  applyMatrix,
  fitToFrame,
  fromFrame,
  getBox,
  getCenter,
  getCorners,
  getHandles,
  getSnapLines,
  invertPoint,
  isInFrame,
  makePathItem,
  moveLineEnd,
  OUTLINE_UNITS,
  resizeFrame,
  rotateItem,
  round,
  snapBox,
  snapValues,
} from "./testpage-objects.js";

// All in pixels of the window
const DRAG_DISTANCE = 4;
const HANDLE_SIZE = 8;
const HANDLE_REACH = 8;
const TURN_DISTANCE = 26;
const SNAP_DISTANCE = 6;
const BLINK_TIME = 530; // Milliseconds

// The page can have any color, in every theme
const HALO_COLOR = "#ffffff";

const RESIZE_CURSORS = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"];

export class PageCanvas {
  constructor(controller, stage, overlay) {
    this.controller = controller;
    this.stage = stage;
    this.overlay = overlay;
    this.points = undefined; // { id, selected } while points are edited
    this.guides = {};

    stage.addEventListener("pointerdown", (event) => this.handleDown(event));
    stage.addEventListener("pointermove", (event) => this.handleMove(event));
    stage.addEventListener("pointerup", (event) => this.handleUp(event));
    stage.addEventListener("pointercancel", () => this.cancel());
    stage.addEventListener("dblclick", (event) => this.handleDoubleClick(event));
    stage.addEventListener("contextmenu", (event) => this.handleContextMenu(event));
    window.addEventListener("keydown", (event) => {
      if (event.key === " ") {
        this.isSpaceDown = true;
      }
    });
    window.addEventListener("keyup", (event) => {
      if (event.key === " ") {
        this.isSpaceDown = false;
      }
    });
    window.addEventListener("blur", () => (this.isSpaceDown = false));
    document.addEventListener("selectionchange", () => this.showCaret());
  }

  // === Places ===

  get scale() {
    return this.controller.pixelsPerPoint;
  }

  getPagePoint({ clientX, clientY }) {
    const { left, top } = this.stage.getBoundingClientRect();
    const { origin } = this.controller;
    return {
      x: (clientX - left - origin.x) / this.scale,
      y: (clientY - top - origin.y) / this.scale,
    };
  }

  toStage({ x, y }) {
    const { origin } = this.controller;
    return { x: origin.x + x * this.scale, y: origin.y + y * this.scale };
  }

  // What is at this point of the page, from front to back
  findItem(point) {
    const { page, frames } = this.controller;
    const ids = [...page.order].reverse().filter((id) => frames[id]);
    const margin = 3 / this.scale;
    return (
      ids.find(
        (id) =>
          isInFrame(frames[id], point, margin) &&
          (getItem(page, id).type === "text" || this.isOnOutline(id, point))
      ) ??
      // Next to the lines of a letter is good enough, if nothing else is there
      ids.find(
        (id) => getItem(page, id).type === "glyph" && isInFrame(frames[id], point)
      )
    );
  }

  isOnOutline(id, point) {
    const { controller } = this;
    const { outline, matrix, weight } = controller.drawn[id];
    if (!outline) {
      return true;
    }
    const path = controller.getPath(outline);
    const { x, y } = invertPoint(matrix, point);
    const context = this.overlay.getContext("2d");
    const pointSize = Math.hypot(matrix[0], matrix[1]);
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.lineWidth = (weight + 10 / this.scale) / pointSize;
    const isHit =
      (!weight && context.isPointInPath(path, x, y)) ||
      context.isPointInStroke(path, x, y);
    context.restore();
    return isHit;
  }

  // The places to drag of what is selected, in pixels of the stage
  getHandlePlaces() {
    const { controller } = this;
    const { page, frames, selection } = controller;
    const frame = frames[selection[0]];
    if (selection.length !== 1 || !frame || this.points || controller.isWriting) {
      return [];
    }
    const item = getItem(page, selection[0]);
    const { x, y } = getCenter(frame);
    const places = getHandles(item).map((handle) => ({
      handle,
      point: this.toStage(
        fromFrame(frame, {
          x: x + (handle[0] * frame.width) / 2,
          y: y + (handle[1] * frame.height) / 2,
        })
      ),
    }));
    if (item.type !== "line") {
      const top = this.toStage(fromFrame(frame, { x, y: frame.y }));
      const angle = (frame.rotation * Math.PI) / 180;
      places.push({
        handle: "turn",
        point: {
          x: top.x + Math.sin(angle) * TURN_DISTANCE,
          y: top.y - Math.cos(angle) * TURN_DISTANCE,
        },
        from: top,
      });
    }
    return places;
  }

  findHandle({ clientX, clientY }) {
    const { left, top } = this.stage.getBoundingClientRect();
    const [x, y] = [clientX - left, clientY - top];
    let best;
    let bestDistance = HANDLE_REACH;
    for (const { handle, point } of this.getHandlePlaces()) {
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance <= bestDistance) {
        [best, bestDistance] = [handle, distance];
      }
    }
    return best;
  }

  // === Mouse and pen ===

  handleDown(event) {
    if (event.target.closest(".testpage-tools") || this.gesture) {
      return;
    }
    const { controller, stage } = this;
    if (event.button > 1) {
      return;
    }
    if (event.button === 1 || this.isSpaceDown) {
      event.preventDefault();
      this.startGesture(event, this.makePan());
      return;
    }
    if (!controller.layout) {
      return;
    }
    const point = this.getPagePoint(event);
    if (controller.isWriting) {
      const [id] = controller.selection;
      if (controller.frames[id] && isInFrame(controller.frames[id], point)) {
        event.preventDefault(); // Keep the focus in the text field
        this.startGesture(event, this.makeTextSelection(id, point, event.shiftKey), 0);
        return;
      }
    }
    controller.commitText();
    stage.focus({ preventScroll: true });
    this.startGesture(event, this.findGesture(event, point));
  }

  findGesture(event, point) {
    const { controller } = this;
    const handle = this.findHandle(event);
    if (handle) {
      return handle === "turn" ? this.makeTurn(point) : this.makeResize(handle);
    }
    if (this.points) {
      const gesture = this.makePointGesture(event, point);
      if (gesture) {
        return gesture;
      }
      this.stopPoints();
    }
    const id = this.findItem(point);
    if (id) {
      const isSelected = controller.selection.includes(id);
      if (event.shiftKey) {
        controller.select(
          isSelected
            ? controller.selection.filter((other) => other !== id)
            : [...controller.selection, id]
        );
        if (isSelected) {
          return {};
        }
      } else if (!isSelected) {
        controller.select([id]);
      }
      return {
        ...this.makeMove(controller.selection, point),
        click: () => !event.shiftKey && controller.select([id]),
      };
    }
    return event.shiftKey
      ? this.makeMarquee(point)
      : { ...this.makePan(), click: () => controller.select([]) };
  }

  // A gesture has move(point, event), end(), cancel() and click(), all optional
  startGesture(event, gesture, distance = DRAG_DISTANCE) {
    this.gesture = { ...gesture, distance, x: event.clientX, y: event.clientY };
    this.gesture.pointerId = event.pointerId;
    this.stage.setPointerCapture(event.pointerId);
  }

  handleMove(event) {
    const { gesture } = this;
    if (!gesture) {
      this.updateCursor(event);
      return;
    }
    const { clientX, clientY } = event;
    if (
      !gesture.isDragging &&
      Math.hypot(clientX - gesture.x, clientY - gesture.y) < gesture.distance
    ) {
      return;
    }
    gesture.isDragging = true;
    gesture.move?.(this.getPagePoint(event), event);
  }

  handleUp() {
    const { gesture } = this;
    this.gesture = undefined;
    this.guides = {};
    if (gesture?.isDragging) {
      gesture.end?.();
    } else {
      gesture?.click?.();
    }
    this.stage.classList.remove("dragging");
    this.draw();
  }

  // Returns whether there was something to cancel
  cancel() {
    const { gesture } = this;
    if (!gesture) {
      return false;
    }
    this.gesture = undefined;
    this.guides = {};
    this.stage.classList.remove("dragging");
    if (this.stage.hasPointerCapture(gesture.pointerId)) {
      this.stage.releasePointerCapture(gesture.pointerId);
    }
    gesture.cancel?.();
    this.draw();
    return true;
  }

  handleDoubleClick(event) {
    if (event.target.closest(".testpage-tools")) {
      return;
    }
    const { controller } = this;
    const point = this.getPagePoint(event);
    if (controller.isWriting) {
      this.selectWord();
    } else if (this.points) {
      this.changePointAt(point);
    } else {
      const id = this.findItem(point);
      if (id) {
        this.editItem(id, point);
      }
    }
  }

  // Write in a text, or move the points of something else
  editItem(id, point) {
    const { controller } = this;
    controller.select([id]);
    if (getItem(controller.page, id).type !== "text") {
      this.points = { id, selected: new Set() };
      controller.refreshSelection();
      this.draw();
      return;
    }
    controller.write();
    const { textArea } = controller;
    if (point) {
      const index = this.findTextIndex(id, point);
      textArea.setSelectionRange(index, index);
    } else {
      textArea.select();
    }
  }

  stopPoints() {
    if (this.points) {
      this.points = undefined;
      this.controller.refreshSelection();
      this.draw();
    }
  }

  handleContextMenu(event) {
    event.preventDefault();
    const { controller } = this;
    if (event.target.closest(".testpage-tools") || !controller.layout) {
      return;
    }
    const id = this.findItem(this.getPagePoint(event));
    if (!this.points && !controller.selection.includes(id)) {
      controller.select(id ? [id] : []);
    }
    controller.showContextMenu(event);
  }

  updateCursor(event) {
    const { stage, controller } = this;
    if (!controller.layout) {
      return;
    }
    let cursor = "grab";
    const handle = this.findHandle(event);
    if (event.target !== stage && event.target.closest?.(".testpage-tools")) {
      cursor = "default";
    } else if (handle === "turn") {
      cursor = "crosshair";
    } else if (handle) {
      const { rotation } = controller.frames[controller.selection[0]];
      const angle = (Math.atan2(handle[1], handle[0]) * 180) / Math.PI + rotation;
      cursor = RESIZE_CURSORS[((Math.round(angle / 45) % 4) + 4) % 4];
    } else {
      const point = this.getPagePoint(event);
      const id = this.findItem(point);
      if (controller.isWriting && id === controller.selection[0]) {
        cursor = "text";
      } else if (this.points) {
        cursor = "default";
      } else if (id) {
        cursor = "move";
      }
    }
    stage.style.cursor = cursor;
  }

  // === Gestures ===

  makePan() {
    let last;
    return {
      move: (_, { clientX, clientY }) => {
        last ??= [this.gesture.x, this.gesture.y];
        this.stage.classList.add("dragging");
        this.controller.moveView(clientX - last[0], clientY - last[1]);
        last = [clientX, clientY];
      },
    };
  }

  // Lines to snap to, from everything that doesn't move
  getLines(ids) {
    const { frames, layout } = this.controller;
    const others = Object.keys(frames).filter((id) => !ids.includes(id));
    return getSnapLines(
      layout.size,
      layout.margin,
      others.map((id) => getBox([frames[id]]))
    );
  }

  // `added` has frames of items that are new in `base`
  makeMove(ids, start, { base, frames = this.controller.frames, labelKey } = {}) {
    const { controller } = this;
    let current; // Made when it really moves
    const begin = (isCopy) => {
      let page = base ?? controller.getEditablePage(ids);
      let moving = ids;
      let label = labelKey ?? "undo.move";
      if (isCopy && !base) {
        [page, moving] = controller.addCopies(page, ids, 0);
        label = "undo.duplicate";
      }
      const box = getBox(ids.map((id) => frames[id]).filter(Boolean));
      current = { page, moving, label, box, isCopy, lines: this.getLines(moving) };
      current.places = moving.map((id) => {
        const { x, y } = getItem(controller.complete(page), id);
        return [id, x, y];
      });
    };
    return {
      move: (point, event) => {
        if (!current || (!base && current.isCopy !== event.altKey)) {
          begin(event.altKey);
          controller.setSelection(current.moving);
        }
        let [dx, dy] = [point.x - start.x, point.y - start.y];
        if (event.shiftKey) {
          [dx, dy] = Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy];
        }
        this.guides = {};
        if (!event.ctrlKey && !event.metaKey) {
          const { box } = current;
          const snapped = snapBox(
            { ...box, x: box.x + dx, y: box.y + dy },
            current.lines,
            SNAP_DISTANCE / this.scale
          );
          if (!event.shiftKey || dx) {
            dx += snapped.dx;
            this.guides.x = snapped.guides.x;
          }
          if (!event.shiftKey || dy) {
            dy += snapped.dy;
            this.guides.y = snapped.guides.y;
          }
        }
        controller.setDraftPage(
          editItems(
            structuredClone(current.page),
            Object.fromEntries(
              current.places.map(([id, x, y]) => [
                id,
                { x: round(x + dx), y: round(y + dy) },
              ])
            )
          )
        );
      },
      end: () => controller.change(current.label),
      cancel: () => {
        if (current) {
          controller.setSelection(base ? [] : ids);
          controller.dropDraft();
        }
      },
    };
  }

  // Change the one item that is selected, while something is dragged
  makeItemGesture(labelKey, getValues) {
    const { controller } = this;
    const [id] = controller.selection;
    const base = controller.getEditablePage([id]);
    const item = getItem(controller.complete(base), id);
    return {
      move: (point, event) =>
        controller.setDraftPage(
          editItems(structuredClone(base), { [id]: getValues(item, point, event) })
        ),
      end: () => controller.change(labelKey),
      cancel: () => controller.dropDraft(),
    };
  }

  makeResize(handle) {
    const { controller } = this;
    const [id] = controller.selection;
    const frame = controller.frames[id];
    const lines = this.getLines([id]);
    return this.makeItemGesture("undo.size", (item, point, event) => {
      if (item.type === "line") {
        return moveLineEnd(item, handle[0] > 0, point, event.shiftKey);
      }
      this.guides = {};
      if (!frame.rotation && !event.ctrlKey && !event.metaKey) {
        const tolerance = SNAP_DISTANCE / this.scale;
        const snapped = {
          x: handle[0] ? snapValues([point.x], lines.x, tolerance) : undefined,
          y: handle[1] ? snapValues([point.y], lines.y, tolerance) : undefined,
        };
        point = {
          x: point.x + (snapped.x?.delta ?? 0),
          y: point.y + (snapped.y?.delta ?? 0),
        };
        this.guides = { x: snapped.x?.line, y: snapped.y?.line };
      }
      const isCorner = handle[0] && handle[1];
      const keepRatio =
        item.type === "glyph" || (item.type === "text" && isCorner) || event.shiftKey;
      const resized = resizeFrame(frame, handle, point, {
        keepRatio,
        fromCenter: event.altKey,
      });
      if (keepRatio) {
        this.guides = {};
      }
      return fitToFrame(item, frame, resized, handle);
    });
  }

  makeTurn(start) {
    const { controller } = this;
    const frame = controller.frames[controller.selection[0]];
    const center = fromFrame(frame, getCenter(frame));
    const getAngle = ({ x, y }) =>
      (Math.atan2(y - center.y, x - center.x) * 180) / Math.PI;
    const startAngle = getAngle(start);
    return this.makeItemGesture("undo.turn", (item, point, event) => {
      let angle = frame.rotation + getAngle(point) - startAngle;
      const straight = Math.round(angle / 45) * 45;
      if (event.shiftKey) {
        angle = Math.round(angle / 15) * 15;
      } else if (Math.abs(angle - straight) < 2 && !event.ctrlKey && !event.metaKey) {
        angle = straight;
      } else {
        angle = Math.round(angle);
      }
      return rotateItem(item, frame, angle);
    });
  }

  makeMarquee(start) {
    const { controller } = this;
    const before = controller.selection;
    const getRect = (point) => ({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    });
    return {
      move: (point) => {
        const rect = getRect(point);
        this.marquee = rect;
        const touched = Object.entries(controller.frames)
          .filter(([, frame]) => {
            const box = getBox([frame]);
            return (
              box.x < rect.x + rect.width &&
              box.y < rect.y + rect.height &&
              box.x + box.width > rect.x &&
              box.y + box.height > rect.y
            );
          })
          .map(([id]) => id);
        controller.setSelection([...new Set([...before, ...touched])]);
        this.draw();
      },
      end: () => {
        this.marquee = undefined;
        controller.select(controller.selection);
      },
      cancel: () => {
        this.marquee = undefined;
        controller.select(before);
      },
    };
  }

  // === Write ===

  getTextLines(id) {
    return this.controller.layout.lines.filter(({ block }) => block === id);
  }

  findTextIndex(id, point) {
    const { page, frames } = this.controller;
    const frame = frames[id];
    const { size, lineHeight } = getItem(page, id);
    const { x, y } = invertPoint(
      [...this.getTextMatrix(frame), frame.x, frame.y],
      point
    );
    const local = { x: frame.x + x, y: frame.y + y };
    let best = { distance: Infinity, index: 0 };
    for (const { carets, x: left, y: baseline } of this.getTextLines(id)) {
      const middle = baseline - 0.3 * size;
      const dy = Math.max(0, Math.abs(local.y - middle) - (size * lineHeight) / 2);
      for (const caret of carets) {
        // The line comes first, then the place in it
        const distance = dy * 1000 + Math.abs(left + caret.x - local.x);
        if (distance < best.distance) {
          best = { distance, index: caret.index };
        }
      }
    }
    return best.index;
  }

  getTextMatrix({ rotation }) {
    const angle = (rotation * Math.PI) / 180;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    return [cos, sin, -sin, cos];
  }

  makeTextSelection(id, point, isExtending) {
    const { textArea } = this.controller;
    const index = this.findTextIndex(id, point);
    const anchor = isExtending ? textArea.selectionStart : index;
    const select = (to) =>
      textArea.setSelectionRange(
        Math.min(anchor, to),
        Math.max(anchor, to),
        to < anchor ? "backward" : "forward"
      );
    select(index);
    return { move: (place) => select(this.findTextIndex(id, place)) };
  }

  selectWord() {
    const { textArea } = this.controller;
    const { value, selectionStart } = textArea;
    const isLetter = (character) => /[\p{L}\p{M}\p{N}'’]/u.test(character ?? "");
    let [start, end] = [selectionStart, selectionStart];
    while (isLetter(value[start - 1])) {
      start--;
    }
    while (isLetter(value[end])) {
      end++;
    }
    textArea.setSelectionRange(start, end);
  }

  // Up, down, home and end go by the lines on the page, not by those of the text field
  handleTextKey(event) {
    const isVertical = ["ArrowUp", "ArrowDown"].includes(event.key);
    if (!isVertical) {
      this.goalX = undefined;
    }
    if (
      !(isVertical || ["Home", "End"].includes(event.key)) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return false;
    }
    const { textArea, selection } = this.controller;
    const lines = this.getTextLines(selection[0]);
    const isBackward = textArea.selectionDirection === "backward";
    const { selectionStart, selectionEnd } = textArea;
    const focus = isBackward ? selectionStart : selectionEnd;
    const i = lines.findLastIndex(({ carets }) => carets[0].index <= focus);
    if (i < 0) {
      return false;
    }
    const nearest = (line, x) =>
      line.carets.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    let index;
    if (isVertical) {
      const current = lines[i].carets.findLast((caret) => caret.index <= focus);
      this.goalX ??= current.x;
      const line = lines[i + (event.key === "ArrowUp" ? -1 : 1)];
      index = line
        ? nearest(line, this.goalX).index
        : event.key === "ArrowUp"
          ? 0
          : textArea.value.length;
    } else {
      index = lines[i].carets.at(event.key === "Home" ? 0 : -1).index;
    }
    const anchor = !event.shiftKey ? index : isBackward ? selectionEnd : selectionStart;
    textArea.setSelectionRange(
      Math.min(anchor, index),
      Math.max(anchor, index),
      index < anchor ? "backward" : "forward"
    );
    event.preventDefault();
    return true;
  }

  // The text cursor is visible right after something happened, and blinks from then on
  showCaret() {
    clearInterval(this.blinkTimer);
    this.isCaretVisible = true;
    if (this.controller.isWriting) {
      this.blinkTimer = setInterval(() => {
        this.isCaretVisible = !this.isCaretVisible;
        this.draw();
      }, BLINK_TIME);
    }
    this.draw();
  }

  drawCaret(context) {
    const { controller } = this;
    const [id] = controller.selection;
    const frame = controller.frames[id];
    if (!frame) {
      return;
    }
    const { size } = getItem(controller.page, id);
    const { selectionStart: start, selectionEnd: end } = controller.textArea;
    const origin = this.toStage(frame);
    const [a, b, c, d] = this.getTextMatrix(frame);
    context.save();
    context.transform(a, b, c, d, origin.x, origin.y);
    context.scale(this.scale, this.scale);
    context.translate(-frame.x, -frame.y);
    const lines = this.getTextLines(id);
    const caretLine = lines.findLastIndex(({ carets }) => carets[0].index <= start);
    lines.forEach(({ carets, x, y }, i) => {
      const inside = carets.filter(({ index }) => index >= start && index <= end);
      if (start !== end && inside.length > 1) {
        const xs = inside.map((caret) => caret.x);
        const left = Math.min(...xs);
        context.globalAlpha = 0.3;
        context.fillRect(x + left, y - 0.8 * size, Math.max(...xs) - left, 1.1 * size);
        context.globalAlpha = 1;
      } else if (start === end && i === caretLine && this.isCaretVisible) {
        const caret = carets.findLast(({ index }) => index <= start) ?? carets[0];
        const width = 2 / this.scale;
        context.fillRect(x + caret.x - width / 2, y - 0.8 * size, width, 1.1 * size);
      }
    });
    context.restore();
  }

  // === Points ===

  // The outline that is edited, in its own units, with the matrix to the page
  getOutline(id) {
    const { outline, matrix } = this.controller.drawn[id] ?? {};
    const path = outline?.getFilledPath?.() ?? outline;
    return path instanceof VarPackedPath ? { path, matrix } : undefined;
  }

  findPoint(path, matrix, point) {
    const margin = HANDLE_REACH / this.scale;
    let best;
    let bestDistance = margin;
    for (let i = 0; i < path.numPoints; i++) {
      const { x, y } = applyMatrix(matrix, path.getPoint(i));
      const distance = Math.hypot(x - point.x, y - point.y);
      if (distance < bestDistance) {
        [best, bestDistance] = [i, distance];
      }
    }
    return best;
  }

  makePointGesture(event, start) {
    const { id, selected } = this.points;
    const { path, matrix } = this.getOutline(id) ?? {};
    if (!path) {
      return undefined;
    }
    const index = this.findPoint(path, matrix, start);
    if (index === undefined) {
      const { frames } = this.controller;
      // Somewhere in the shape: choose more points, or none
      return isInFrame(frames[id], start, HANDLE_REACH / this.scale)
        ? this.makePointMarquee(path, matrix, start, event.shiftKey)
        : undefined;
    }
    if (event.shiftKey && selected.has(index)) {
      selected.delete(index);
      return {};
    }
    if (!selected.has(index)) {
      if (!event.shiftKey) {
        selected.clear();
      }
      selected.add(index);
    }
    this.draw();
    const factory = new EditBehaviorFactory(
      { path, components: [], anchors: [], guidelines: [] },
      new Set([...selected].map((i) => `point/${i}`))
    );
    const from = invertPoint(matrix, start);
    const makeItem = this.makePathMaker(id);
    const { controller } = this;
    const base = controller.getEditablePage([id]);
    return {
      move: (point, { shiftKey, altKey }) => {
        const to = invertPoint(matrix, point);
        const name =
          ["alternate", "constrain"]
            .filter((_, i) => [altKey, shiftKey][i])
            .join("-") || "default";
        const change = factory
          .getBehavior(name)
          .makeChangeForDelta({ x: to.x - from.x, y: to.y - from.y });
        const edited = { path: path.copy() };
        applyChange(edited, change);
        controller.setDraftPage(
          controller.replaceObject(base, id, makeItem(edited.path))
        );
      },
      end: () => controller.change("undo.points"),
      cancel: () => controller.dropDraft(),
    };
  }

  makePointMarquee(path, matrix, start, isAdding) {
    const before = isAdding ? [...this.points.selected] : [];
    return {
      click: () => {
        this.points.selected = new Set(before);
      },
      move: (point) => {
        const [x, y] = [Math.min(start.x, point.x), Math.min(start.y, point.y)];
        const width = Math.abs(start.x - point.x);
        const height = Math.abs(start.y - point.y);
        this.marquee = { x, y, width, height };
        const selected = new Set(before);
        for (let i = 0; i < path.numPoints; i++) {
          const place = applyMatrix(matrix, path.getPoint(i));
          if (
            place.x >= x &&
            place.x <= x + width &&
            place.y >= y &&
            place.y <= y + height
          ) {
            selected.add(i);
          }
        }
        this.points.selected = selected;
        this.draw();
      },
      end: () => {
        this.marquee = undefined;
      },
      cancel: () => {
        this.marquee = undefined;
      },
    };
  }

  // Returns a function that makes an item of an edited outline, in the same place
  makePathMaker(id) {
    const { controller } = this;
    const item = getItem(controller.page, id);
    const frame = controller.frames[id];
    const { glyph, color, outline } = item;
    const isGlyph = item.type === "glyph";
    const others = Object.fromEntries(
      Object.entries({ glyph, color, outline }).filter(([, value]) => value)
    );
    return (path) =>
      makePathItem(path, {
        ...others,
        frame,
        scale: isGlyph
          ? item.size / controller.fontController.unitsPerEm
          : 1 / OUTLINE_UNITS,
        origin: isGlyph
          ? { x: item.x, y: item.y }
          : { x: frame.x, y: frame.y + frame.height },
      });
  }

  // Change the outline at once. The function gets a copy of the path.
  editOutline(labelKey, editFunc) {
    const { controller } = this;
    const { id } = this.points;
    const { path } = this.getOutline(id) ?? {};
    if (!path) {
      return;
    }
    const makeItem = this.makePathMaker(id);
    const edited = path.copy();
    editFunc(edited);
    const item = edited.numContours ? makeItem(edited) : undefined;
    if (!item) {
      this.points = undefined;
      controller.deleteItems([id]);
      return;
    }
    controller.setDraftPage(
      controller.replaceObject(controller.getEditablePage([id]), id, item)
    );
    controller.change(labelKey);
  }

  // A double click: another kind of point, or a new one on the outline
  changePointAt(point) {
    const { id } = this.points;
    const { path, matrix } = this.getOutline(id) ?? {};
    if (!path) {
      return;
    }
    const index = this.findPoint(path, matrix, point);
    if (index !== undefined) {
      if (!path.getPoint(index).type) {
        this.editOutline("undo.points", (edited) => toggleSmooth(edited, [index]));
      }
      return;
    }
    const size = Math.hypot(matrix[0], matrix[1]) * this.scale;
    const hit = new PathHitTester(path, path.getControlBounds()).hitTest(
      invertPoint(matrix, point),
      HANDLE_REACH / size
    );
    if (hit.segment) {
      this.editOutline("undo.points", (edited) => {
        const { selectedPointIndices } = insertPoint(edited, hit);
        this.points.selected = new Set(selectedPointIndices);
      });
    } else if (!isInFrame(this.controller.frames[id], point)) {
      this.stopPoints();
    }
  }

  deletePoints() {
    const { selected } = this.points;
    if (selected.size) {
      const indices = [...selected].sort((a, b) => a - b);
      selected.clear();
      this.editOutline("undo.points", (path) => deleteSelectedPoints(path, indices));
    }
  }

  selectAllPoints() {
    const { path } = this.getOutline(this.points.id) ?? {};
    this.points.selected = new Set(
      Array.from({ length: path?.numPoints ?? 0 }, (_, i) => i).filter(
        (i) => !path.getPoint(i).type
      )
    );
    this.draw();
  }

  nudgePoints(dx, dy) {
    const { id, selected } = this.points;
    const { path, matrix } = this.getOutline(id) ?? {};
    if (!path || !selected.size) {
      return;
    }
    const [from, to] = [
      { x: 0, y: 0 },
      { x: dx, y: dy },
    ].map((point) => invertPoint(matrix, point));
    this.editOutline("undo.points", (edited) => {
      const change = new EditBehaviorFactory(
        { path, components: [], anchors: [], guidelines: [] },
        new Set([...selected].map((i) => `point/${i}`))
      )
        .getBehavior("default")
        .makeChangeForDelta({ x: to.x - from.x, y: to.y - from.y });
      applyChange({ path: edited }, change);
    });
  }

  // === Draw ===

  draw() {
    this.drawRequest ??= requestAnimationFrame(() => this.drawNow());
  }

  drawNow() {
    cancelAnimationFrame(this.drawRequest);
    this.drawRequest = undefined;
    const { overlay, stage, controller } = this;
    if (!controller.layout) {
      return;
    }
    const ratio = window.devicePixelRatio;
    const [width, height] = [stage.clientWidth, stage.clientHeight];
    const [pixelWidth, pixelHeight] = [width, height].map((v) => Math.round(v * ratio));
    if (overlay.width !== pixelWidth || overlay.height !== pixelHeight) {
      [overlay.width, overlay.height] = [pixelWidth, pixelHeight];
    }
    const context = overlay.getContext("2d");
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    this.accentColor = getComputedStyle(stage).getPropertyValue("--accent-color");
    context.fillStyle = this.accentColor;

    this.drawGuides(context);
    const { frames, selection, page } = controller;
    for (const id of selection) {
      if (frames[id]) {
        const corners = getCorners(frames[id]).map((point) => this.toStage(point));
        const isQuiet = this.points || getItem(page, id)?.type === "line";
        if (!isQuiet) {
          this.strokeShape(context, corners, true);
        }
      }
    }
    if (controller.isWriting) {
      this.drawCaret(context);
    }
    if (this.points) {
      this.drawPoints(context);
    }
    for (const { handle, point, from } of this.getHandlePlaces()) {
      if (from) {
        this.strokeShape(context, [from, point], false);
      }
      this.drawMark(context, point, HANDLE_SIZE, handle === "turn", false);
    }
    if (this.marquee) {
      const { x, y } = this.toStage(this.marquee);
      const [w, h] = [this.marquee.width, this.marquee.height].map(
        (value) => value * this.scale
      );
      context.globalAlpha = 0.15;
      context.fillRect(x, y, w, h);
      context.globalAlpha = 1;
      context.strokeStyle = this.accentColor;
      context.lineWidth = 1;
      context.strokeRect(x, y, w, h);
    }
  }

  // With a light line around it, to be visible on any color
  strokeShape(context, points, isClosed) {
    context.beginPath();
    points.forEach(({ x, y }, i) => context[i ? "lineTo" : "moveTo"](x, y));
    if (isClosed) {
      context.closePath();
    }
    this.strokeTwice(context);
  }

  strokeTwice(context, path) {
    const args = path ? [path] : [];
    const scale = Math.hypot(context.getTransform().a, context.getTransform().b);
    const unit = window.devicePixelRatio / scale;
    context.strokeStyle = HALO_COLOR;
    context.lineWidth = 3.5 * unit;
    context.stroke(...args);
    context.strokeStyle = this.accentColor;
    context.lineWidth = 1.5 * unit;
    context.stroke(...args);
  }

  drawMark(context, { x, y }, size, isRound, isSelected) {
    context.beginPath();
    if (isRound) {
      context.arc(x, y, size / 2 + 0.5, 0, 2 * Math.PI);
    } else {
      context.rect(x - size / 2, y - size / 2, size, size);
    }
    context.fillStyle = isSelected ? this.accentColor : HALO_COLOR;
    context.fill();
    context.strokeStyle = this.accentColor;
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = this.accentColor;
  }

  drawGuides(context) {
    const { width, height } = this.controller.layout.size;
    for (const [axis, value] of Object.entries(this.guides)) {
      if (value !== undefined) {
        const line =
          axis === "x"
            ? [
                { x: value, y: 0 },
                { x: value, y: height },
              ]
            : [
                { x: 0, y: value },
                { x: width, y: value },
              ];
        context.beginPath();
        const [from, to] = line.map((point) => this.toStage(point));
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.strokeStyle = this.accentColor;
        context.lineWidth = 1;
        context.setLineDash([5, 4]);
        context.stroke();
        context.setLineDash([]);
      }
    }
  }

  drawPoints(context) {
    const { id, selected } = this.points;
    const { path, matrix } = this.getOutline(id) ?? {};
    if (!path) {
      return;
    }
    const origin = this.toStage({ x: matrix[4], y: matrix[5] });
    const [a, b, c, d] = matrix.map((value) => value * this.scale);
    context.save();
    context.transform(a, b, c, d, origin.x, origin.y);
    this.strokeTwice(context, this.controller.getPath(path));
    context.restore();
    const place = (point) => this.toStage(applyMatrix(matrix, point));
    for (const [from, to] of path.iterHandles()) {
      this.strokeShape(context, [place(from), place(to)], false);
    }
    for (let i = 0; i < path.numPoints; i++) {
      const point = path.getPoint(i);
      const isRound = !!point.type || !!point.smooth;
      const size = point.type ? HANDLE_SIZE - 2 : HANDLE_SIZE;
      this.drawMark(context, place(point), size, isRound, selected.has(i));
    }
  }
}
