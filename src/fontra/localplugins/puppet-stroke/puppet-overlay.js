// Pointer-input overlay for Puppet Stroke.
//
// While puppet mode is on, a transparent div above the canvas captures
// pointer events (same shell as the sketch-layer overlay):
//   click empty canvas      → add a spine dot to the active stroke
//   click on the spine      → insert a dot there (profile width)
//   drag a bone dot         → move it on the spine
//   Alt/Shift+drag a dot    → change its width (drag up = wider)
//   wheel on a dot          → change its width
//   Delete                  → remove the selected dot
//   Esc                     → exit puppet mode
// Wheel otherwise forwards to the canvas so zoom/pan keeps working.

import { interpolateStroke, nearestOnSpine } from "./puppet-geometry.js";
import {
  appendDot,
  insertDotAt,
  moveDot,
  persistProject,
  removeDot,
  setDotWidth,
  state,
  strokesFor,
} from "./puppet-store.js";

const BADGE_TEXT =
  "Puppet mode — click to place spine dots · drag a dot to move · Alt+drag or wheel on a dot = width · Del removes · Esc exits";

const SAMPLES_PER_SEGMENT = 16;

export class PuppetOverlay {
  constructor(editor) {
    this.editor = editor;
    this.element = document.createElement("div");
    const style = this.element.style;
    style.position = "absolute";
    style.inset = "0";
    style.touchAction = "none";
    style.pointerEvents = "none";
    style.cursor = "crosshair";
    style.userSelect = "none";
    style.webkitUserSelect = "none";

    this._badge = document.createElement("div");
    const badgeStyle = this._badge.style;
    badgeStyle.position = "absolute";
    badgeStyle.left = "50%";
    badgeStyle.bottom = "14px";
    badgeStyle.transform = "translateX(-50%)";
    badgeStyle.display = "none";
    badgeStyle.whiteSpace = "nowrap";
    badgeStyle.fontSize = "11px";
    badgeStyle.fontFamily = "inherit";
    badgeStyle.color = "var(--foreground-color, #000)";
    badgeStyle.backgroundColor =
      "color-mix(in srgb, var(--background-color, #fff) 80%, transparent)";
    badgeStyle.border = "1px solid var(--border-color, #8888)";
    badgeStyle.borderRadius = "6px";
    badgeStyle.padding = "3px 10px";
    badgeStyle.pointerEvents = "none";
    badgeStyle.userSelect = "none";
    this._badge.textContent = BADGE_TEXT;
    this.element.appendChild(this._badge);

    const canvas = editor.canvasController.canvas;
    const parent = canvas.parentElement;
    if (parent?.insertBefore) {
      parent.insertBefore(this.element, canvas.nextSibling);
    } else {
      parent?.appendChild(this.element);
    }

    this._active = false;
    this._drag = null;
    this._pointerId = null;

    this.element.addEventListener("pointerdown", (e) => this._onPointerDown(e));
    this.element.addEventListener("pointermove", (e) => this._onPointerMove(e));
    this.element.addEventListener("pointerup", (e) => this._endDrag(e));
    this.element.addEventListener("pointercancel", (e) => this._endDrag(e));
    this.element.addEventListener("lostpointercapture", (e) => this._endDrag(e));
    this.element.addEventListener("wheel", (e) => this._onWheel(e), { passive: false });
    this.element.addEventListener("contextmenu", (e) => {
      if (this._active) e.preventDefault();
    });
    this.element.addEventListener("keydown", (e) => this._onKeyDown(e));
  }

  get plugin() {
    return this.editor.__puppetStroke;
  }

  setMode(onOff) {
    this._active = !!onOff;
    this.element.style.pointerEvents = onOff ? "auto" : "none";
    this._badge.style.display = onOff ? "block" : "none";
    if (!onOff) this._drag = null;
  }

  // ---------------------------------------------------------- coordinates

  _scenePoint(event) {
    const canvasController = this.editor.canvasController;
    const rect = canvasController.canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - canvasController.origin.x) / canvasController.magnification,
      y: -(event.clientY - rect.top - canvasController.origin.y) / canvasController.magnification,
    };
  }

  _glyphForScenePoint(point) {
    const lines = this.editor.sceneController?.sceneModel?.positionedLines || [];
    const selectedName = this.editor.sceneController?.sceneSettings?.selectedGlyphName;
    let selected = null;
    let best = null;
    let bestDistance = Infinity;
    let bestInside = false;
    for (const line of lines) {
      for (const glyph of line.glyphs || []) {
        if (selectedName && glyph.glyphName === selectedName && !selected) {
          selected = glyph;
        }
        const bounds = glyph.bounds;
        if (!bounds) continue;
        const centerX = (bounds.xMin + bounds.xMax) / 2;
        const centerY = (bounds.yMin + bounds.yMax) / 2;
        const distance = Math.hypot(point.x - centerX, point.y - centerY);
        const inside =
          point.x >= bounds.xMin && point.x <= bounds.xMax &&
          point.y >= bounds.yMin && point.y <= bounds.yMax;
        if ((inside && !bestInside) || (inside === bestInside && distance < bestDistance)) {
          best = glyph;
          bestDistance = distance;
          bestInside = inside;
        }
      }
    }
    return selected || best;
  }

  _local(event) {
    const scenePoint = this._scenePoint(event);
    const glyph = this._glyphForScenePoint(scenePoint);
    if (!glyph) return null;
    return {
      glyph,
      x: scenePoint.x - glyph.x,
      y: scenePoint.y - glyph.y,
    };
  }

  _magnification() {
    return this.editor.canvasController?.magnification || 1;
  }

  _dotHit(glyphName, local) {
    const hitR = 12 / this._magnification();
    const strokes = strokesFor(state.projectId, glyphName);
    let best = null;
    strokes.forEach((stroke, strokeIndex) => {
      stroke.points.forEach((dot, pointIndex) => {
        const distance = Math.hypot(local.x - dot.x, local.y - dot.y);
        if (distance <= hitR && (!best || distance < best.distance)) {
          best = { strokeIndex, pointIndex, distance, dot };
        }
      });
    });
    return best;
  }

  _spineHit(glyphName, local) {
    const hitR = 10 / this._magnification();
    const strokes = strokesFor(state.projectId, glyphName);
    let best = null;
    strokes.forEach((stroke, strokeIndex) => {
      if (stroke.points.length < 2) return;
      const samples = interpolateStroke(stroke.points, SAMPLES_PER_SEGMENT);
      const hit = nearestOnSpine(local, samples);
      if (hit && hit.distance <= hitR && (!best || hit.distance < best.distance)) {
        const segmentIndex = Math.min(
          stroke.points.length - 2,
          Math.floor(hit.sampleIndex / SAMPLES_PER_SEGMENT)
        );
        const t = Math.min(
          1,
          Math.max(0, (hit.sampleIndex % SAMPLES_PER_SEGMENT + (hit.t ?? 0)) / SAMPLES_PER_SEGMENT)
        );
        best = { strokeIndex, segmentIndex, t, x: hit.x, y: hit.y, distance: hit.distance };
      }
    });
    return best;
  }

  _select(glyphName, strokeIndex, pointIndex) {
    state.selectedDot = { glyphName, strokeIndex, pointIndex };
    this.plugin?.refreshStatus?.();
  }

  // ---------------------------------------------------------- pointer flow

  _onPointerDown(event) {
    if (!this._active || !event.isPrimary || this._drag) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const local = this._local(event);
    if (!local) return;
    event.preventDefault();
    this.element.setPointerCapture?.(event.pointerId);
    this._pointerId = event.pointerId;
    this.editor.canvasController.canvas.focus?.({ preventScroll: true });

    const glyphName = local.glyph.glyphName;
    const projectId = state.projectId;
    const widthDrag = event.altKey || event.shiftKey;

    const dotHit = this._dotHit(glyphName, local);
    if (dotHit) {
      this._select(glyphName, dotHit.strokeIndex, dotHit.pointIndex);
      this._drag = {
        kind: "dot",
        glyphName,
        strokeIndex: dotHit.strokeIndex,
        pointIndex: dotHit.pointIndex,
        widthDrag,
        startClientY: event.clientY,
        startW: dotHit.dot.w,
        moved: false,
      };
      this.editor.canvasController.requestUpdate();
      return;
    }

    const spineHit = this._spineHit(glyphName, local);
    if (spineHit) {
      const result = insertDotAt(projectId, glyphName, spineHit.strokeIndex, spineHit);
      if (result) {
        this._select(glyphName, spineHit.strokeIndex, result.pointIndex);
        this._drag = {
          kind: "dot",
          glyphName,
          strokeIndex: spineHit.strokeIndex,
          pointIndex: result.pointIndex,
          widthDrag,
          startClientY: event.clientY,
          startW: result.stroke.points[result.pointIndex].w,
          moved: false,
        };
        this.plugin?.refreshStatus?.();
        this.editor.canvasController.requestUpdate();
        return;
      }
    }

    // Empty canvas: append a dot to the active stroke (click-click spine).
    const strokes = strokesFor(projectId, glyphName);
    const active = strokes[strokes.length - 1];
    const lastDot = active?.points?.[active.points.length - 1];
    if (lastDot && Math.hypot(local.x - lastDot.x, local.y - lastDot.y) < 4 / this._magnification()) {
      return;
    }
    const stroke = appendDot(projectId, glyphName, local.x, local.y);
    if (stroke) {
      const strokeIndex = strokesFor(projectId, glyphName).indexOf(stroke);
      const pointIndex = stroke.points.length - 1;
      this._select(glyphName, strokeIndex, pointIndex);
      this._drag = {
        kind: "dot",
        glyphName,
        strokeIndex,
        pointIndex,
        widthDrag,
        startClientY: event.clientY,
        startW: stroke.points[pointIndex].w,
        moved: false,
      };
      this.plugin?.refreshStatus?.();
      this.editor.canvasController.requestUpdate();
    }
  }

  _onPointerMove(event) {
    if (!this._active || !this._drag) return;
    if (this._pointerId !== null && event.pointerId !== this._pointerId) return;
    if (event.buttons !== undefined && !(event.buttons & 1)) return;
    const drag = this._drag;
    event.preventDefault();
    if (drag.widthDrag) {
      const delta = (drag.startClientY - event.clientY) / this._magnification();
      setDotWidth(state.projectId, drag.glyphName, drag.strokeIndex, drag.pointIndex, drag.startW + delta);
    } else {
      const local = this._local(event);
      if (!local || local.glyph.glyphName !== drag.glyphName) return;
      moveDot(state.projectId, drag.glyphName, drag.strokeIndex, drag.pointIndex, local.x, local.y);
    }
    drag.moved = true;
    this.plugin?.refreshStatus?.();
    this.editor.canvasController.requestUpdate();
  }

  _endDrag(event) {
    if (!this._drag) return;
    if (this._pointerId !== null && event.pointerId !== this._pointerId) return;
    this._drag = null;
    this._pointerId = null;
    persistProject(state.projectId);
    this.plugin?.refreshStatus?.();
    this.editor.canvasController.requestUpdate();
  }

  _onWheel(event) {
    if (!this._active) return;
    const local = this._local(event);
    const dotHit = local ? this._dotHit(local.glyph.glyphName, local) : null;
    if (dotHit) {
      event.preventDefault();
      const step = Math.max(-1, Math.min(1, -event.deltaY / 50)) * (event.shiftKey ? 2 : 8);
      setDotWidth(
        state.projectId,
        local.glyph.glyphName,
        dotHit.strokeIndex,
        dotHit.pointIndex,
        dotHit.dot.w + step
      );
      this._select(local.glyph.glyphName, dotHit.strokeIndex, dotHit.pointIndex);
      this.editor.canvasController.requestUpdate();
      return;
    }
    event.preventDefault();
    const canvas = this.editor.canvasController.canvas;
    if (!canvas.dispatchEvent) return;
    const forwarded = new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      clientX: event.clientX,
      clientY: event.clientY,
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      deltaMode: event.deltaMode,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      metaKey: event.metaKey,
    });
    Object.defineProperty(forwarded, "wheelDeltaX", { value: event.wheelDeltaX || 0 });
    Object.defineProperty(forwarded, "wheelDeltaY", { value: event.wheelDeltaY || 0 });
    canvas.dispatchEvent(forwarded);
  }

  _onKeyDown(event) {
    if (!this._active) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.plugin?.setMode(false);
    } else if ((event.key === "Delete" || event.key === "Backspace") && state.selectedDot) {
      event.preventDefault();
      const sel = state.selectedDot;
      removeDot(state.projectId, sel.glyphName, sel.strokeIndex, sel.pointIndex);
      state.selectedDot = null;
      persistProject(state.projectId);
      this.plugin?.refreshStatus?.();
      this.editor.canvasController.requestUpdate();
    }
  }
}
