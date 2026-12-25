/**
 * edit-tools-puppet — Puppet Stroke brush sub-tool (Phase 1 core tool).
 *
 * A puppet glyph is authored as spine dots ({x, y, w}) stored in
 * GlyphSource.customData["com.fontra.puppet.v1"] (survives UFO round-trips
 * via the backend's per-source lib entry). The glyph outline is derived:
 * every persisted edit rebuilds the outline from the skeleton and writes
 * both in one undoable transaction, so the baked result stays standard
 * Fontra/UFO outlines.
 *
 * Interactions (mirroring the Phase-0 plugin):
 *   click empty canvas      → add a spine dot to the active stroke
 *   click on the spine      → insert a dot there (profile width)
 *   drag a bone dot         → move it on the spine
 *   Alt/Shift+drag a dot    → change its width (drag up = wider)
 *   Delete                  → remove the selected dot
 *   [ / ]                   → selected dot width ∓/±, else the default width
 *   Escape                  → cancel the current drag (nothing persisted)
 *
 * Phase-1 scope limits (documented, deliberate):
 *   - One skeleton shape is shared by all editing layers of the glyph;
 *     per-master width divergence is a later refinement.
 *   - Persisting replaces the glyph path(s) with the rebuilt strokes.
 *     Components and advances are untouched.
 *   - Baked contours are cubic-fitted per layer; identical topology
 *     across masters (interpolation-safe bake) is a later refinement.
 */
import { translate } from "@fontra/core/localization.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { StaticGlyph } from "@fontra/core/var-glyph.js";
import {
  buildPuppetOutline,
  clampPuppetWidth,
  flattenUnpackedContours,
  generatePuppetVariants,
  getPuppetStrokes,
  interpolatePuppetStroke,
  nearestOnPuppetSpine,
  puppetStrokeToContours,
  puppetWidthAt,
  sanitizePuppetStrokes,
  skeletonizeContours,
  upsertPuppetCalt,
  withPuppetStrokes,
} from "@fontra/core/puppet-stroke.js";
import { BRUSH_MODES, BRUSH_MODE_TO_TOOL_ID } from "@fontra/core/brush-settings.js";
import { BrushDrawingToolBase, snapshotSettings } from "./brush-tool-base.js";
import { getToolKey } from "./edit-tools-base.js";
import { registerVisualizationLayerDefinition } from "./visualization-layer-definitions.js";

const PUPPET_LAYER_IDENTIFIER = "fontra.puppet.skeleton";
const SAMPLES_PER_SEGMENT = 16;

let activeToolInstance = null;

try {
  registerVisualizationLayerDefinition({
    identifier: PUPPET_LAYER_IDENTIFIER,
    name: "sidebar.user-settings.glyph.puppet-skeleton",
    selectionFunc: (visContext) => visContext.glyphsBySelectionMode?.all || [],
    userSwitchable: true,
    defaultOn: true,
    zIndex: 530,
    draw: ({ context, positionedGlyph, model, controller }) =>
      activeToolInstance?.drawPuppetLayer(context, positionedGlyph, model, controller),
  });
} catch (e) {
  console.warn("Puppet skeleton visualization layer already registered:", e);
}

export class PuppetStrokeTool extends BrushDrawingToolBase {
  iconPath = "/images/brush-puppet.svg";
  identifier = "brush-tool-puppet";
  brushMode = BRUSH_MODES.PUPPET;

  constructor(editor) {
    super(editor);
    activeToolInstance = this;
    this.fontController = editor.fontController;
    // Shared-prefix store (same object sculpt/eraser/the panel use), so the
    // panel's Puppet slider and this tool stay in sync via the store.
    this._initSettingsStore("fontra.brush-v2.");
    this._puppetWidth = this._store.get("puppetWidth") ?? 90;
    this._syncFromStore();
    this._working = null; // {glyphName, strokes, selected} | null
    this._drag = null;
    this.sceneController.addCurrentGlyphChangeListener(() => {
      if (!this.isActive) return;
      // Only reload when the editing glyph actually changed. Our own
      // persist fires this listener too — reloading then would race the
      // next drag and resurrect the pre-edit skeleton.
      const glyphName = this.sceneController.sceneSettings?.selectedGlyphName;
      if (this._working && this._working.glyphName === glyphName) return;
      this._working = null;
      this._clearPreviewModel();
      this._ensureWorking().then(() => this.canvasController.requestUpdate());
    });
  }

  get settings() {
    return { ...snapshotSettings(this), puppetWidth: this._puppetWidth ?? 90 };
  }

  _syncFromStore() {
    super._syncFromStore();
    if (!this._store) return;
    this._puppetWidth = this._store.get("puppetWidth") ?? 90;
  }

  setBrushMode(mode) {
    const targetId = BRUSH_MODE_TO_TOOL_ID[mode];
    if (targetId && targetId !== this.identifier) this.editor.setSelectedTool(targetId);
  }

  _brushAngleForHover() {
    return 0;
  }

  // ------------------------------------------------------------ lifecycle

  activate() {
    super.activate();
    this.setCursor();
    const settings = this.editor.visualizationLayersSettings;
    if (settings && settings.model[PUPPET_LAYER_IDENTIFIER] === undefined) {
      settings.model[PUPPET_LAYER_IDENTIFIER] = true;
    }
    this._ensureWorking().then(() => this.canvasController.requestUpdate());
    this.canvasController.requestUpdate();
  }

  deactivate() {
    super.deactivate();
    this.cancelStroke();
    this._working = null;
    this.canvasController.requestUpdate();
  }

  _resetStrokeState() {
    this._drag = null;
  }

  _clearPreviewModel() {
    delete this.sceneModel.puppetPreviewPath;
    delete this.sceneModel.puppetHoverDot;
  }

  // ------------------------------------------------------------ working copy

  async _ensureWorking() {
    const glyphName = this.sceneController.sceneSettings?.selectedGlyphName;
    if (!glyphName) return false;
    if (this._working?.glyphName === glyphName) return true;
    let strokes = [];
    try {
      const varGlyph = await this.fontController.getGlyph(glyphName);
      if (varGlyph) {
        const editingLayers = this.sceneController.getEditingLayerFromGlyphLayers(varGlyph.layers);
        const primaryLayerName = Object.keys(editingLayers)[0];
        const source = varGlyph.sources?.find((s) => s.layerName === primaryLayerName);
        strokes = getPuppetStrokes(source?.customData);
      }
    } catch (e) {
      console.warn("puppet: failed to load skeleton", e);
    }
    this._working = { glyphName, strokes, selected: null };
    return true;
  }

  _activeStroke() {
    const strokes = this._working.strokes;
    let stroke = strokes[strokes.length - 1];
    if (!stroke) {
      stroke = { capStart: "round", capEnd: "round", points: [] };
      strokes.push(stroke);
    }
    return { stroke, strokeIndex: strokes.length - 1 };
  }

  // ------------------------------------------------------------ hit testing

  _magnification() {
    return this.sceneController.magnification || 1;
  }

  _dotHit(glyphName, local) {
    if (!this._working || this._working.glyphName !== glyphName) return null;
    const hitR = 12 / this._magnification();
    let best = null;
    this._working.strokes.forEach((stroke, strokeIndex) => {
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
    if (!this._working || this._working.glyphName !== glyphName) return null;
    const hitR = 10 / this._magnification();
    let best = null;
    this._working.strokes.forEach((stroke, strokeIndex) => {
      if (stroke.points.length < 2) return;
      const samples = interpolatePuppetStroke(stroke.points, SAMPLES_PER_SEGMENT);
      const hit = nearestOnPuppetSpine(local, samples);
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

  // ------------------------------------------------------------ preview

  _updatePreview() {
    if (!this._working) return;
    const path = new Path2D();
    for (const stroke of this._working.strokes) {
      if (stroke.points.length < 2) continue;
      const samples = interpolatePuppetStroke(stroke.points, SAMPLES_PER_SEGMENT);
      const ring = buildPuppetOutline(samples, { capStart: stroke.capStart, capEnd: stroke.capEnd });
      if (ring.length < 3) continue;
      path.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i++) path.lineTo(ring[i].x, ring[i].y);
      path.closePath();
    }
    this.sceneModel.puppetPreviewPath = path;
    this.canvasController.requestUpdate();
  }

  // ------------------------------------------------------------ drag loop

  handleHover(event) {
    if (!this.sceneModel.selectedGlyph?.isEditing) {
      this.editor.tools["pointer-tool"].handleHover(event);
      return;
    }
    this.setCursor();
    if (event?.x === undefined || !this._working) return;
    const local = this.sceneController.localPoint(event);
    const glyphName = this._working.glyphName;
    const hit = this._dotHit(glyphName, local);
    const next = hit
      ? { glyphName, strokeIndex: hit.strokeIndex, pointIndex: hit.pointIndex }
      : null;
    const prev = this.sceneModel.puppetHoverDot;
    if (JSON.stringify(prev || null) !== JSON.stringify(next)) {
      if (next) this.sceneModel.puppetHoverDot = next;
      else delete this.sceneModel.puppetHoverDot;
      this.canvasController.requestUpdate();
    }
  }

  async handleDrag(eventStream, initialEvent) {
    if (!this.sceneModel.selectedGlyph?.isEditing) {
      await this.editor.tools["pointer-tool"].handleDrag(eventStream, initialEvent);
      return;
    }
    const initialPoint = this.sceneController.selectedGlyphPoint(initialEvent);
    if (!initialPoint || initialPoint.x === undefined) return;
    if (!(await this._ensureWorking())) return;

    const glyphName = this._working.glyphName;
    const local = { x: initialPoint.x, y: initialPoint.y };
    const drag = this._beginDrag(glyphName, local, initialEvent);
    if (!drag) return;

    this.isDrawing = true;
    this._strokeCancelled = false;
    this._drag = drag;
    this._updatePreview();

    for await (const event of eventStream) {
      if (!this.isDrawing) continue;
      const point = this.sceneController.selectedGlyphPoint(event);
      if (!point || point.x === undefined) continue;
      const dot = drag.stroke.points[drag.pointIndex];
      if (!dot) continue;
      if (event.altKey || event.shiftKey) {
        const delta = (drag.startClientY - event.clientY) / this._magnification();
        dot.w = clampPuppetWidth(drag.startW + delta);
      } else {
        dot.x = Math.round(point.x);
        dot.y = Math.round(point.y);
      }
      drag.moved = true;
      this._schedulePreview();
    }

    if (this._strokeCancelled) {
      this.isDrawing = false;
      this._working = null; // force reload from stored skeleton
      this._clearPreviewModel();
      await this._ensureWorking();
      this.canvasController.requestUpdate();
      return;
    }
    this.isDrawing = false;
    delete this.sceneModel.puppetPreviewPath;

    if (drag.moved) {
      await this._persistWorking();
    }
    this._drag = null;
    this.canvasController.requestUpdate();
  }

  _beginDrag(glyphName, local, initialEvent) {
    const widthDrag = initialEvent?.altKey || initialEvent?.shiftKey;

    const dotHit = this._dotHit(glyphName, local);
    if (dotHit) {
      const drag = {
        strokeIndex: dotHit.strokeIndex,
        pointIndex: dotHit.pointIndex,
        stroke: this._working.strokes[dotHit.strokeIndex],
        startClientY: initialEvent.clientY,
        startW: dotHit.dot.w,
        moved: false,
        widthDrag,
      };
      this._working.selected = { strokeIndex: drag.strokeIndex, pointIndex: drag.pointIndex };
      return drag;
    }

    const spineHit = this._spineHit(glyphName, local);
    if (spineHit) {
      const stroke = this._working.strokes[spineHit.strokeIndex];
      const w = puppetWidthAt(stroke.points, spineHit.segmentIndex, spineHit.t);
      stroke.points.splice(spineHit.segmentIndex + 1, 0, {
        x: Math.round(spineHit.x),
        y: Math.round(spineHit.y),
        w: clampPuppetWidth(w),
      });
      const pointIndex = spineHit.segmentIndex + 1;
      this._working.selected = { strokeIndex: spineHit.strokeIndex, pointIndex };
      return {
        strokeIndex: spineHit.strokeIndex,
        pointIndex,
        stroke,
        startClientY: initialEvent.clientY,
        startW: stroke.points[pointIndex].w,
        moved: true,
        widthDrag,
      };
    }

    // Empty canvas: append a dot to the active stroke (click-click spine).
    const { stroke, strokeIndex } = this._activeStroke();
    const lastDot = stroke.points[stroke.points.length - 1];
    if (lastDot && Math.hypot(local.x - lastDot.x, local.y - lastDot.y) < 4 / this._magnification()) {
      return null;
    }
    stroke.points.push({
      x: Math.round(local.x),
      y: Math.round(local.y),
      w: clampPuppetWidth(this._puppetWidth ?? 90),
    });
    const pointIndex = stroke.points.length - 1;
    this._working.selected = { strokeIndex, pointIndex };
    return {
      strokeIndex,
      pointIndex,
      stroke,
      startClientY: initialEvent.clientY,
      startW: stroke.points[pointIndex].w,
      moved: true,
      widthDrag,
    };
  }

  // ------------------------------------------------------------ persistence

  async _persistWorking() {
    if (!this._working) return;
    const glyphName = this._working.glyphName;
    if (this.fontController?.readOnly) {
      this._showToast(translate("edit-tools-puppet.read-only"), "puppet-readonly");
      this._working = null;
      await this._ensureWorking();
      return;
    }
    const clean = sanitizePuppetStrokes({ strokes: this._working.strokes });
    this._working.strokes = clean;
    const contours = clean.flatMap((s) => puppetStrokeToContours(s));
    // A skeleton still being built (e.g. one lone dot) yields no contour.
    // Storing it must not wipe the existing outline — only replace the
    // path when we have contours, or when the skeleton is truly empty.
    const keepExistingPath = clean.length > 0 && contours.length === 0;

    await this.sceneController.editGlyphAndRecordChanges(
      (glyph) => {
        const editLayers = this.sceneController.getEditingLayerFromGlyphLayers(glyph.layers);
        for (const [layerName, layerGlyph] of Object.entries(editLayers)) {
          const source = glyph.sources?.find((s) => s.layerName === layerName);
          if (source) {
            source.customData = withPuppetStrokes(source.customData, clean);
          }
          if (!keepExistingPath) {
            layerGlyph.path = VarPackedPath.fromUnpackedContours(contours).roundCoordinates();
          }
        }
        return translate("edit-tools-puppet.undo.puppet");
      },
      undefined,
      true
    );
    this.canvasController.requestUpdate();
  }

  // ------------------------------------------------------------ skeletonize + variants

  /**
   * Replace the working skeleton with one derived from the glyph's current
   * outline (medial axis). Persists immediately (one undo step). Returns a
   * status message; failures are toasted.
   */
  async skeletonizeGlyph() {
    if (!this.sceneModel.selectedGlyph?.isEditing || !(await this._ensureWorking())) {
      this._showToast(translate("edit-tools-puppet.no-glyph"), "puppet-skel");
      return;
    }
    if (this.fontController?.readOnly) {
      this._showToast(translate("edit-tools-puppet.read-only"), "puppet-skel");
      return;
    }
    const glyphName = this._working.glyphName;
    const varGlyph = await this.fontController.getGlyph(glyphName);
    if (!varGlyph) return;
    const editingLayers = this.sceneController.getEditingLayerFromGlyphLayers(varGlyph.layers);
    const primary = Object.values(editingLayers)[0];
    const polylines = flattenUnpackedContours(primary?.path?.unpackedContours?.() || []);
    const strokes = skeletonizeContours(polylines);
    if (!strokes.length) {
      this._showToast(translate("edit-tools-puppet.skeletonize-empty"), "puppet-skel");
      return;
    }
    this._working.strokes = strokes;
    this._working.selected = null;
    await this._persistWorking();
    this._showToast(
      `${strokes.length} ${translate("edit-tools-puppet.strokes")}`,
      "puppet-skel"
    );
  }

  /**
   * Generate `count` seeded-jitter variants of the editing glyph
   * (n.001, n.002, …) with their own skeletons + baked outlines, and
   * upsert the generated `calt` cycling feature. Deterministic per base
   * glyph name: re-running regenerates the same variants in place.
   */
  async generateVariantsAndCalt(count = 2) {
    if (!this.sceneModel.selectedGlyph?.isEditing || !(await this._ensureWorking())) {
      this._showToast(translate("edit-tools-puppet.no-glyph"), "puppet-variants");
      return;
    }
    if (this.fontController?.readOnly) {
      this._showToast(translate("edit-tools-puppet.read-only"), "puppet-variants");
      return;
    }
    const base = this._working.glyphName;
    const baseStrokes = sanitizePuppetStrokes({ strokes: this._working.strokes });
    if (!baseStrokes.length) {
      this._showToast(translate("edit-tools-puppet.variants-no-skeleton"), "puppet-variants");
      return;
    }
    const baseGlyph = await this.fontController.getGlyph(base);
    if (!baseGlyph) return;
    const editingLayers = this.sceneController.getEditingLayerFromGlyphLayers(baseGlyph.layers);
    const primaryGlyph = Object.values(editingLayers)[0];
    const xAdvance = primaryGlyph?.xAdvance ?? 500;
    const anchors = JSON.parse(JSON.stringify(primaryGlyph?.anchors || []));

    let seed = 0;
    for (const ch of base) seed = (seed * 31 + ch.codePointAt(0)) >>> 0;
    const variants = generatePuppetVariants(baseStrokes, { count, seed: seed || 1 });

    const variantNames = [];
    for (let i = 0; i < variants.length; i++) {
      const name = `${base}.${String(i + 1).padStart(3, "0")}`;
      const contours = variants[i].flatMap((s) => puppetStrokeToContours(s));
      const label = translate("edit-tools-puppet.undo.variants");
      if (this.fontController.glyphMap?.[name]) {
        await this.sceneController.editNamedGlyphAndRecordChanges(name, (glyph) => {
          for (const layerGlyph of Object.values(glyph.layers || {}).map((l) => l.glyph)) {
            layerGlyph.path = VarPackedPath.fromUnpackedContours(contours).roundCoordinates();
          }
          for (const source of glyph.sources || []) {
            source.customData = withPuppetStrokes(source.customData, variants[i]);
          }
          return label;
        });
      } else {
        await this.fontController.newGlyph(
          name,
          null,
          null,
          StaticGlyph.fromObject({ xAdvance, anchors, path: { contours } }),
          label
        );
        await this.sceneController.editNamedGlyphAndRecordChanges(name, (glyph) => {
          for (const source of glyph.sources || []) {
            source.customData = withPuppetStrokes(source.customData, variants[i]);
          }
          return label;
        });
      }
      variantNames.push(name);
    }

    const features = await this.fontController.getFeatures();
    const newText = upsertPuppetCalt(features.text || "", [
      { base, variants: variantNames },
    ]);
    await this.fontController.performEdit(
      translate("edit-tools-puppet.undo.variants"),
      "features",
      (root) => {
        root.features.text = newText;
      }
    );

    this._showToast(
      `${variantNames.length} ${translate("edit-tools-puppet.variants")} (${variantNames.join(", ")})`,
      "puppet-variants"
    );
    this.canvasController.requestUpdate();
  }

  // ------------------------------------------------------------ keyboard

  async handleKeyDown(event) {
    if (!this.isActive || !this.sceneModel.selectedGlyph?.isEditing) return;
    const key = getToolKey(event);
    if (key === "Escape") {
      if (this.isDrawing) this.cancelStroke();
      event.preventDefault();
      return;
    }
    if (!(await this._ensureWorking())) return;
    const working = this._working;
    const sel = working.selected;

    if ((key === "Delete" || key === "Backspace") && sel) {
      const stroke = working.strokes[sel.strokeIndex];
      if (stroke?.points?.[sel.pointIndex]) {
        stroke.points.splice(sel.pointIndex, 1);
        if (!stroke.points.length) working.strokes.splice(sel.strokeIndex, 1);
        working.selected = null;
        await this._persistWorking();
      }
      event.preventDefault();
      return;
    }

    if (key === "[" || key === "]") {
      const delta = key === "[" ? -4 : 4;
      if (sel) {
        const dot = working.strokes[sel.strokeIndex]?.points?.[sel.pointIndex];
        if (dot) {
          dot.w = clampPuppetWidth(dot.w + delta);
          await this._persistWorking();
        }
      } else {
        this.applySettings({ puppetWidth: (this._puppetWidth ?? 90) + delta });
        this._showToast(
          `${translate("sidebar.brush-settings.puppet-width")} ${Math.round(this._puppetWidth ?? 90)}`,
          "puppet-width"
        );
      }
      event.preventDefault();
    }
  }

  // ------------------------------------------------------------ viz layer

  drawPuppetLayer(context, positionedGlyph, model, controller) {
    const glyphName = positionedGlyph.glyphName;
    const strokes = this._resolveStrokes(positionedGlyph);
    if (!strokes?.length && !model.puppetPreviewPath) return;

    const magnification = controller?.magnification || 1;
    const invMag = 1 / magnification;

    // Live rebuild preview for the glyph being edited.
    const editingName = model.getSelectedPositionedGlyph?.()?.glyphName;
    if (model.puppetPreviewPath && editingName === glyphName) {
      context.fillStyle = "rgba(0,180,255,0.18)";
      context.fill(model.puppetPreviewPath);
      context.strokeStyle = "#0099FF";
      context.lineWidth = Math.max(1, invMag);
      context.stroke(model.puppetPreviewPath);
    }

    if (!strokes?.length) return;
    const selected = this._working?.glyphName === glyphName ? this._working.selected : null;
    const hover = model.puppetHoverDot?.glyphName === glyphName ? model.puppetHoverDot : null;

    strokes.forEach((stroke, strokeIndex) => {
      if (stroke.points.length >= 2) {
        const samples = interpolatePuppetStroke(stroke.points, SAMPLES_PER_SEGMENT);
        context.beginPath();
        context.moveTo(samples[0].x, samples[0].y);
        for (let i = 1; i < samples.length; i++) context.lineTo(samples[i].x, samples[i].y);
        context.strokeStyle = "rgba(255,105,180,0.85)";
        context.lineWidth = Math.max(1, invMag);
        context.setLineDash([4 * invMag, 3 * invMag]);
        context.stroke();
        context.setLineDash([]);
      }

      stroke.points.forEach((dot, pointIndex) => {
        const prev = stroke.points[Math.max(0, pointIndex - 1)];
        const next = stroke.points[Math.min(stroke.points.length - 1, pointIndex + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * (dot.w / 2);
        const ny = (dx / len) * (dot.w / 2);
        context.beginPath();
        context.moveTo(dot.x - nx, dot.y - ny);
        context.lineTo(dot.x + nx, dot.y + ny);
        context.strokeStyle = "rgba(0,200,255,0.7)";
        context.lineWidth = Math.max(1, invMag);
        context.stroke();

        const isSelected =
          selected?.strokeIndex === strokeIndex && selected?.pointIndex === pointIndex;
        const isHover =
          hover?.strokeIndex === strokeIndex && hover?.pointIndex === pointIndex;
        const r = (isSelected ? 9 : isHover ? 8 : 7) * invMag;
        context.beginPath();
        context.arc(dot.x, dot.y, r, 0, Math.PI * 2);
        context.fillStyle = isSelected ? "#FF69B4" : "rgba(255,255,255,0.85)";
        context.fill();
        context.strokeStyle = isSelected ? "#C2187A" : "rgba(20,20,30,0.75)";
        context.lineWidth = Math.max(1.2, 1.4 * invMag);
        context.stroke();
        context.beginPath();
        context.arc(dot.x, dot.y, Math.max(1.2, 2 * invMag), 0, Math.PI * 2);
        context.fillStyle = "rgba(20,20,30,0.85)";
        context.fill();
      });
    });
  }

  _resolveStrokes(positionedGlyph) {
    const glyphName = positionedGlyph.glyphName;
    if (this.isActive && this._working && this._working.glyphName === glyphName) {
      return this._working.strokes;
    }
    const controller = positionedGlyph.glyph;
    const varGlyph = controller?.varGlyph;
    const source = varGlyph?.sources?.find((s) => s.layerName === controller?.layerName);
    return getPuppetStrokes(source?.customData);
  }
}
