import {
  canPerformAction,
  doPerformAction,
  getActionIdentifierFromKeyEvent,
  getActionIdentifiers,
  getActionInfo,
  getActionTitle,
  getShortCutRepresentationFromActionIdentifier,
  registerAction,
  registerActionCallbacks,
} from "@fontra/core/actions.js";
import {
  applicationSettings,
  applicationSettingsController,
} from "@fontra/core/application-settings.js";
import { Backend } from "@fontra/core/backend-api.js";
import { getNewBundledPlugins } from "@fontra/core/bundled-plugins.js";
import { CanvasController } from "@fontra/core/canvas-controller.js";
import { recordChanges } from "@fontra/core/change-recorder.js";
import { applyChange } from "@fontra/core/changes.js";
import { FontController } from "@fontra/core/font-controller.js";
import { makeFontraMenuBar } from "@fontra/core/fontra-menus.js";
import { staticGlyphToGLIF } from "@fontra/core/glyph-glif.js";
import { pathToSVG } from "@fontra/core/glyph-svg.js";
import * as html from "@fontra/core/html-utils.js";
import { loaderSpinner } from "@fontra/core/loader-spinner.js";
import {
  applyMetricsKeyDelta,
  collectMetricsKeys,
  computeMetricsKeyDeltas,
} from "@fontra/core/metrics-keys.js";
import { ObservableController } from "@fontra/core/observable-object.ts";
import {
  addExtremesToPath,
  getBadDirectionContourIndices,
  removeTinySegments,
  reverseContour,
} from "@fontra/core/outline-checks.js";
import { matchContourOrder, matchStartPoints } from "@fontra/core/compatibility.js";
import {
  canConvertCurveType,
  convertCurveType,
  deleteSelectedPoints,
  filterPathByPointIndices,
} from "@fontra/core/path-functions.js";
import {
  centeredRect,
  rectAddMargin,
  rectCenter,
  rectFromArray,
  rectRound,
  rectScaleAroundCenter,
  rectSize,
  rectToArray,
} from "@fontra/core/rectangle.ts";
import { SceneView } from "@fontra/core/scene-view.js";
import { isSuperset } from "@fontra/core/set-ops.js";
import { themeController } from "@fontra/core/theme-settings.js";
import { getDecomposedIdentity } from "@fontra/core/transform.js";
import { labeledCheckbox, labeledTextInput, pickFile } from "@fontra/core/ui-utils.js";
import {
  commandKeyProperty,
  deepCopyObject,
  enumerate,
  eventIsCausedByWritingURLFragment,
  fetchJSON,
  filterObject,
  findNestedActiveElement,
  getCharFromCodePoint,
  hyphenatedToCamelCase,
  hyphenatedToLabel,
  isActiveElementTypeable,
  isObjectEmpty,
  loadURLFragment,
  makeUPlusStringFromCodePoint,
  modulo,
  parseDataURL,
  parseSelection,
  range,
  readFileOrBlobAsDataURL,
  readFromClipboard,
  reversed,
  scheduleCalls,
  unionIndexSets,
  withSavedState,
  writeObjectToURLFragment,
  writeToClipboard,
} from "@fontra/core/utils.ts";
import { addItemwise, mulScalar, subItemwise } from "@fontra/core/var-funcs.js";
import { StaticGlyph, VariableGlyph, copyComponent } from "@fontra/core/var-glyph.js";
import { locationToString, makeSparseLocation } from "@fontra/core/var-model.js";
import { VarPackedPath, joinPaths } from "@fontra/core/var-path.js";
import { getSelectedContourIndices } from "@fontra/core/selection-transformations.js";
import "@fontra/web-components/add-remove-buttons.js";
import "@fontra/web-components/inline-svg.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";
import {
  dialog,
  dialogSetup,
  message,
  askString,
} from "@fontra/web-components/modal-dialog.js";
import { registerQuickMenuAction } from "./quick-menu.js";
import { normalizeFontraVersion, parsePluginBasePath } from "@fontra/core/plugins.js";
import { BrushToolAdvanced } from "./edit-tools-brush-advanced.js";
import { StrokeWeightTool } from "./edit-tools-stroke.js";
import { CJKDesignFrame } from "./cjk-design-frame.js";
import { CurveTrajectoryTool } from "./edit-tools-curve-trajectory.js";
import { HandTool } from "./edit-tools-hand.js";
import { TextTool } from "./edit-tools-text.js";
import { getFrameText } from "./text-frame-data.js";
import { TextFrameStorage } from "./text-frame-storage.js";
import { KnifeTool } from "./edit-tools-knife.js";
import { MetricsTool } from "./edit-tools-metrics.js";
import { PenTool } from "./edit-tools-pen.js";
import { PointerTools } from "./edit-tools-pointer.js";
import { PowerRulerTool } from "./edit-tools-power-ruler.js";
import { ShapeBuilderTool } from "./edit-tools-shape-builder.js";
import { ShapeTool } from "./edit-tools-shape.js";
import { TriangleGuardianTool } from "./edit-tools-triangle-guardian.js";
import {
  canStoreSourceImages,
  CROP_CLIPBOARD_TYPE,
  findLinkedCrop,
  importBackgroundImage,
  linkBackgroundImage,
  makePastedCrop,
  openImagesPage,
  rememberCropUse,
} from "./image-crop-glyphs.js";
import { registerBrushVisualizationLayers } from "./brush-tool-base.js";
import {
  SceneController,
  numQuadraticOffCurvePointsOptions,
  persistentSceneSettingsKeysSet,
} from "./scene-controller.js";
import { MiniTutorialCard } from "./mini-tutorial-card.js";
import { MIN_SIDEBAR_WIDTH, Sidebar } from "./sidebar.js";
import { getToolTitle, makeToolIcon } from "./studio-builder.js";
import { isStudioEnabled, setStudioEnabled, Studio } from "./studio.js";
import { ToolFlyout } from "./tool-flyout.js";
import {
  getSelectionTransformationMenuItems,
  registerSelectionTransformationActions,
} from "./selection-transformations.js";
import {
  allGlyphsCleanVisualizationLayerDefinition,
  registerVisualizationLayerDefinition,
  visualizationLayerDefinitions,
} from "./visualization-layer-definitions.js";
import { VisualizationContext, VisualizationLayers } from "./visualization-layers.js";
import {
  ensureLanguageHasLoaded,
  translate,
  translatePlural,
} from "@fontra/core/localization.js";
import { subVectors } from "@fontra/core/vector.js";
import { ViewController } from "@fontra/core/view-controller.js";
import {
  getPreviewColors,
  getPreviewColorsMenuItems,
  previewColorsController,
  swapPreviewColors,
} from "./preview-colors.js";
import CharactersGlyphsPanel from "./panel-characters-glyphs.js";
import BrushPanel from "./panel-brush.js";
import StrokePanel from "./panel-stroke.js";
import DesignspaceNavigationPanel from "./panel-designspace-navigation.js";
import FeatureBuilderPanel from "./panel-feature-builder.js";
import FeatureCodePanel from "./panel-feature-code.js";
import GlyphNotePanel from "./panel-glyph-note.js";
import KerningManagerPanel from "./panel-kerning-manager.js";
import PreviewPanel from "./panel-preview.js";
import ToolHintsPanel from "./panel-tool-hints.js";
import GlyphCategoriesPanel from "./panel-glyph-categories.js";
import GlyphSearchPanel from "./panel-glyph-search.js";
import ReferenceFontPanel from "./panel-reference-font.js";
import RelatedGlyphsPanel from "./panel-related-glyphs.js";
import ProAdvicePanel from "./panel-pro-advice.js";
import CurveHarmonizerPanel from "./panel-curve-harmonizer.js";
import ShapeCoachPanel from "./panel-shape-coach.js";
import ShapeEffectsPanel from "./panel-shape-effects.js";
import SmartShapesPanel from "./panel-smart-shapes.js";
import SpeedPunkPanel from "./panel-speedpunk.js";
import SelectionInfoPanel from "./panel-selection-info.js";
import TextEntryPanel from "./panel-text-entry.js";
import TransformationPanel from "./panel-transformation.js";
import Panel from "./panel.js";
import SettingsPanel from "./panel-settings.js";

const MIN_CANVAS_SPACE = 200;

const PASTE_BEHAVIOR_REPLACE = "replace";
const PASTE_BEHAVIOR_ADD = "add";

// The tool that was in use when the page was left, see restoreToolAfterReload()
const SELECTED_TOOL_KEY = "fontra-selected-tool";

// How long a single plugin may take to load. A plugin that hangs (an
// unreachable CDN, a server that never answers) must not hold up the other
// plugins, nor the deferred restore of the sidebar tabs.
const PLUGIN_LOAD_TIMEOUT = 10000;

// Marks our own changes to the plug-in list, which do not need a page reload
const BUNDLED_PLUGINS_SENDER = Symbol("bundled-plugins");

// `AbortSignal.timeout` is not available in every browser Fontra runs in.
function pluginLoadSignal() {
  if (typeof AbortSignal !== "undefined" && AbortSignal.timeout) {
    return AbortSignal.timeout(PLUGIN_LOAD_TIMEOUT);
  }
  return undefined;
}

// Reject when the promise takes longer than PLUGIN_LOAD_TIMEOUT.
function withTimeout(promise, what) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${what} timed out after ${PLUGIN_LOAD_TIMEOUT} ms`)),
      PLUGIN_LOAD_TIMEOUT
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Cache busting for the plug-in files: they live outside the bundle, so the
// browser would otherwise keep serving a stale copy of a plug-in after it
// has been updated on disk.
const importTimeStamp = Date.now(); /* for cache busting */

export class EditorController extends ViewController {
  static titlePattern(displayName) {
    return translate("Type Design — %0", displayName);
  }

  constructor(font, projectIdentifier) {
    super(font, projectIdentifier);
    const canvas = document.querySelector("#edit-canvas");
    canvas.focus();
    // This relates to getActionIdentifierFromKeyEvent which contains logic that
    // allows selected text anywhere (say: a glyph name) to be copied. Normally,
    // clicking "elsewhere" resets the global text selection, but somehow this
    // doesn't happen when the canvas gets clicked. This selection interferes then
    // with our shortcut mechanism. So let's just reset the text selection when
    // the canvas receives focus.
    canvas.onfocus = (event) => window.getSelection().removeAllRanges();

    canvas.ondragenter = (event) => this._onDragEnter(event);
    canvas.ondragover = (event) => this._onDragOver(event);
    canvas.ondragleave = (event) => this._onDragLeave(event);
    canvas.ondrop = (event) => this._onDrop(event);

    const canvasController = new CanvasController(canvas, (magnification) =>
      this.canvasMagnificationChanged(magnification)
    );
    this.canvasController = canvasController;

    this.fontController.addEditListener(
      async (...args) => await this.editListenerCallback(...args)
    );

    this.visualizationLayers = new VisualizationLayers(
      visualizationLayerDefinitions,
      this.isThemeDark
    );

    this.visualizationLayersSettings = newVisualizationLayersSettings(
      this.visualizationLayers
    );
    this.visualizationLayersSettings.addListener((event) => {
      this.visualizationLayers.toggle(event.key, event.newValue);
      this.canvasController.requestUpdate();
    }, true);

    registerBrushVisualizationLayers();

    this.sceneController = new SceneController(
      this.fontController,
      canvasController,
      applicationSettingsController,
      this.visualizationLayersSettings
    );

    this.sceneSettingsController = this.sceneController.sceneSettingsController;
    this.sceneSettings = this.sceneSettingsController.model;
    this.sceneModel = this.sceneController.sceneModel;

    this.sceneSettingsController.addListener((event) => {
      if (
        (persistentSceneSettingsKeysSet.has(event.key) ||
          event.key === "glyphLocation") &&
        !event.senderInfoStack?.find((senderInfo) => senderInfo.senderID === this) &&
        !event.senderInfo?.adjustViewBox
      ) {
        this.updateWindowLocation(); // scheduled with delay
      }
    });

    this.cjkDesignFrame = new CJKDesignFrame(this);

    const sceneView = new SceneView(this.sceneModel, (model, controller) =>
      this.visualizationLayers.drawVisualizationLayers(
        new VisualizationContext(model, controller)
      )
    );
    canvasController.sceneView = sceneView;

    this.defaultSceneView = sceneView;

    this.cleanGlyphsLayers = new VisualizationLayers(
      [allGlyphsCleanVisualizationLayerDefinition],
      this.isThemeDark
    );
    this.cleanSceneView = new SceneView(this.sceneModel, (model, controller) => {
      this.fillPreviewBackground(controller);
      this.cleanGlyphsLayers.drawVisualizationLayers(
        new VisualizationContext(model, controller)
      );
    });

    // TODO move event stuff out of here
    this.sceneController.addEventListener("doubleClickedComponents", async (event) => {
      this.doubleClickedComponentsCallback(event);
    });

    this.sceneController.addEventListener("doubleClickedAnchors", async (event) => {
      this.doubleClickedAnchorsCallback(event);
    });

    this.sceneController.addEventListener("doubleClickedGuidelines", async (event) => {
      this.doubleClickedGuidelinesCallback(event);
    });

    // TODO: Font Guidelines
    // this.sceneController.addEventListener("doubleClickedFontGuidelines", async (event) => {
    //   this.doubleClickedFontGuidelinesCallback(event);
    // });

    this.sceneController.addEventListener("glyphEditCannotEditReadOnly", async () => {
      this.showDialogGlyphEditCannotEditReadOnly();
    });

    this.sceneController.addEventListener("glyphEditCannotEditLocked", async () => {
      this.showDialogGlyphEditCannotEditLocked();
    });

    this.sceneController.addEventListener("glyphEditLocationNotAtSource", async () => {
      this.showDialogGlyphEditLocationNotAtSource();
    });

    this.sceneController.addEventListener("doubleClickedUndefinedGlyph", () =>
      this.showDialogNewGlyph()
    );

    this.sidebars = [];
    this.currentPointerPosition = { x: 0, y: 0 };

    this.initSidebars();
    this.initTools();
    this.initActions();
    this.initTopBar();
    this.initContextMenuItems();
    this.initMiniConsole();
    this.studio?.start();

    // If a stored active panel is not a plug-in, we can restore it before the plug-ins
    // are loaded. Else, it has to wait until after.
    const deferRestoreOpenTabs = [];
    for (const sidebar of this.sidebars) {
      const panelName = localStorage.getItem(
        `fontra-selected-sidebar-${sidebar.identifier}`
      );
      if (sidebar.panelIdentifiers.includes(panelName)) {
        this.restoreOpenTabs(sidebar.identifier);
      } else {
        deferRestoreOpenTabs.push(sidebar.identifier);
      }
    }

    const pluginsReady = this.initPlugins();
    pluginsReady.then(
      () => {
        for (const identifier of deferRestoreOpenTabs) {
          this.restoreOpenTabs(identifier);
        }
      },
      (e) => {
        // A failure here must not stop the sidebar tabs from being restored.
        console.error("Could not load the plugins.", e);
        for (const identifier of deferRestoreOpenTabs) {
          this.restoreOpenTabs(identifier);
        }
      }
    );

    // A mini tutorial that the Feature Guide asked for starts after the plug-ins
    // are loaded, because it may need the panel of one of them.
    const miniTutorials = new MiniTutorialCard(this);
    pluginsReady.catch(() => {}).then(() => miniTutorials.startPending());

    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addListener((event) => this.themeChanged());
    previewColorsController.addListener((event) => this.previewColorsChanged());
    this.previewColorsChanged();
    themeController.addListener((event) => {
      this.themeChanged();
    });

    this.canvasController.canvas.addEventListener("contextmenu", (event) =>
      this.contextMenuHandler(event)
    );
    this.canvasController.canvas.addEventListener("pointermove", (event) =>
      this.pointerMoveHandler(event)
    );
    window.addEventListener("keydown", (event) => this.keyDownHandler(event));

    // Keep track of how the focus got where it is
    let usingPointer = false;
    window.addEventListener(
      "pointerdown",
      () => (this._focusedWithPointer = usingPointer = true),
      true
    );
    window.addEventListener("keydown", () => (usingPointer = false), true);
    window.addEventListener(
      "focusin",
      () => (this._focusedWithPointer = usingPointer),
      true
    );

    window.addEventListener("keyup", (event) => this.keyUpHandler(event));

    this.canvasController.canvas.addEventListener("pointerdown", (event) =>
      this.pointerDownHandler(event)
    );
    this.canvasController.canvas.addEventListener("pointerup", (event) =>
      this.pointerUpHandler(event)
    );

    this.enteredText = "";
    this.updateWindowLocation = scheduleCalls(
      (event) => this._updateWindowLocation(),
      200
    );

    // The "popstate" event fires when the active history entry changes.
    //
    // We need to listen for this event so we can load the view state from
    // the URL fragment, since the document does not reload if all that is
    // different between the previous URL and the new one is the fragment.
    window.addEventListener("popstate", (event) => {
      // When we write the URL fragment from our own code, with a call to our
      // `writeObjectToURLFragment` function, this will also trigger the event.
      //
      // I'm not entirely sure that is what should happen based on the
      // spec, but all 3 major browsers do it, so maybe it is correct.
      //
      // Regardless, we need to differentiate between a `popstate` caused by
      // the user navigating with the forward/back buttons in their browser
      // and one caused by us writing the URL fragment.
      //
      // We only need to run the setup function when it *wasn't* us who changed
      // the URL (since if we did then we should already be in the right state).
      if (!eventIsCausedByWritingURLFragment()) {
        this.setupFromWindowLocation();
      }
    });

    applicationSettingsController.addKeyListener(["plugins"], (event) => {
      if (event.senderInfo !== BUNDLED_PLUGINS_SENDER) {
        this.onPluginsUpdated();
      }
    });

    this.updateWithDelay();
  }

  initActions() {
    registerSelectionTransformationActions(this.sceneController, this.fontController);

    {
      const topic = "0030-action-topics.menu.edit";

      registerActionCallbacks(
        "action.undo",
        () => this.callDelegateMethod("doUndoRedo", false),
        () => this.callDelegateMethod("canUndoRedo", false),
        () => this.callDelegateMethod("getUndoRedoLabel", false)
      );

      registerActionCallbacks(
        "action.redo",
        () => this.callDelegateMethod("doUndoRedo", true),
        () => this.callDelegateMethod("canUndoRedo", true),
        () => this.callDelegateMethod("getUndoRedoLabel", true)
      );

      registerActionCallbacks(
        "action.cut",
        () => this.doCut(),
        () => this.canCut()
      );

      registerActionCallbacks(
        "action.copy",
        () => this.doCopy(),
        () => this.canCopy()
      );

      registerActionCallbacks(
        "action.paste",
        () => this.doPaste(),
        () => this.canPaste()
      );

      registerActionCallbacks(
        "action.delete",
        (event) => this.callDelegateMethod("doDelete", event),
        () => this.callDelegateMethod("canDelete"),
        () => this.callDelegateMethod("getDeleteLabel")
      );

      registerActionCallbacks(
        "action.select-all",
        () => this.doSelectAllNone(false),
        () => this.sceneSettings.selectedGlyph?.isEditing
      );

      registerActionCallbacks(
        "action.select-none",
        () => this.doSelectAllNone(true),
        () =>
          this.sceneSettings.selectedGlyph?.isEditing &&
          this.sceneSettings.selection.size
      );

      registerAction(
        "action.add-component",
        { topic },
        () => this.doAddComponent(),
        () => this.canEditGlyph()
      );

      registerAction(
        "action.component-from-selection",
        { topic },
        () => this.doComponentFromSelection(),
        () => {
          const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
          const path = positionedGlyph?.glyph.instance.path;
          return (
            this.canEditGlyph() &&
            path &&
            getSelectedContourIndices(path, this.sceneController.selection).length > 0
          );
        }
      );

      registerAction(
        "action.add-anchor",
        { topic },
        () => this.doAddAnchor(),
        () => this.canEditGlyph()
      );

      registerAction(
        "action.add-guideline",
        { topic },
        () => this.doAddGuideline(),
        () => this.canEditGlyph()
      );

      registerAction(
        "action.add-guideline-between-points",
        { topic },
        () => this.doAddGuidelineBetweenPoints(),
        () => {
          const {
            point: pointSelection,
            anchor: anchorSelection,
            guideline: guidelineSelection,
          } = parseSelection(this.sceneController.selection);
          const sum =
            (pointSelection?.length || 0) +
            (anchorSelection?.length || 0) +
            (guidelineSelection?.length || 0);
          return this.canEditGlyph() && sum == 2;
        }
      );

      registerAction(
        "action.lock-guideline",
        { topic },
        () => this.doLockGuideline(!this.selectionHasLockedGuidelines()),
        () => this.canLockGuideline(),
        () => this.getLockGuidelineLabel(this.selectionHasLockedGuidelines())
      );
    }

    {
      const topic = "0020-action-topics.menu.view";

      registerActionCallbacks("action.zoom-in", () => this.zoomIn());

      registerActionCallbacks("action.zoom-out", () => this.zoomOut());

      registerActionCallbacks(
        "action.zoom-fit-selection",
        () => this.zoomFit(),
        () => {
          let viewBox = this.sceneController.getSelectionBounds();
          if (!viewBox) {
            return false;
          }

          const size = rectSize(viewBox);
          if (size.width < 4 && size.height < 4) {
            const center = rectCenter(viewBox);
            viewBox = centeredRect(center.x, center.y, 10, 10);
          } else {
            viewBox = rectAddMargin(viewBox, 0.1);
          }
          return !this.canvasController.isActualViewBox(viewBox);
        }
      );

      registerAction(
        "action.select-previous-source",
        {
          topic,
          titleKey: "menubar.view.select-previous-source",
          defaultShortCuts: [{ baseKey: "ArrowUp", commandKey: true }],
        },
        () => this.doSelectPreviousNextSource(true)
      );

      registerAction(
        "action.select-next-source",
        {
          topic,
          titleKey: "menubar.view.select-next-source",
          defaultShortCuts: [{ baseKey: "ArrowDown", commandKey: true }],
        },
        () => this.doSelectPreviousNextSource(false)
      );

      registerAction(
        "action.select-previous-source-layer",
        {
          topic,
          titleKey: "menubar.view.select-previous-source-layer",
          defaultShortCuts: [{ baseKey: "ArrowUp", commandKey: true, altKey: true }],
        },
        () => this.doSelectPreviousNextSourceLayer(true)
      );

      registerAction(
        "action.select-next-source-layer",
        {
          topic,
          titleKey: "menubar.view.select-next-source-layer",
          defaultShortCuts: [{ baseKey: "ArrowDown", commandKey: true, altKey: true }],
        },
        () => this.doSelectPreviousNextSourceLayer(false)
      );

      registerAction(
        "action.select-previous-glyph",
        {
          topic,
          titleKey: "menubar.view.select-previous-glyph",
          defaultShortCuts: [{ baseKey: "ArrowLeft", commandKey: true }],
        },
        () => this.doSelectPreviousNextGlyph(true)
      );

      registerAction(
        "action.select-next-glyph",
        {
          topic,
          titleKey: "menubar.view.select-next-glyph",
          defaultShortCuts: [{ baseKey: "ArrowRight", commandKey: true }],
        },
        () => this.doSelectPreviousNextGlyph(false)
      );

      registerAction(
        "action.replace-selected-glyph-on-canvas",
        {
          topic,
          titleKey: "menubar.view.replace-selected-glyph-on-canvas",
        },
        () =>
          this.doCanvasInsertGlyph(
            translate("menubar.view.replace-selected-glyph-on-canvas"),
            translate("dialog.replace"),
            0
          )
      );

      registerAction(
        "action.remove-selected-glyph-from-canvas",
        {
          topic,
          titleKey: "menubar.view.remove-selected-glyph-from-canvas",
        },
        () => this.insertGlyphInfos([], 0) // empty array removes the selected glyph
      );

      registerAction(
        "action.add-glyph-before-selected-glyph",
        {
          topic,
          titleKey: "menubar.view.add-glyph-before-selected-glyph",
        },
        () =>
          this.doCanvasInsertGlyph(
            translate("menubar.view.add-glyph-before-selected-glyph"),
            translate("dialog.add"),
            -1
          )
      );

      registerAction(
        "action.add-glyph-after-selected-glyph",
        {
          topic,
          titleKey: "menubar.view.add-glyph-after-selected-glyph",
        },
        () =>
          this.doCanvasInsertGlyph(
            translate("menubar.view.add-glyph-after-selected-glyph"),
            translate("dialog.add"),
            1
          )
      );
    }

    {
      const topic = "0035-action-topics.menu.glyph";

      registerAction(
        "action.glyph.convert-curves-to-cubic",
        { topic },
        () => this.doConvertCurveType(null),
        () => this.canConvertCurveType(null)
      );

      for (const numQuadraticOffCurvePoints of numQuadraticOffCurvePointsOptions) {
        registerAction(
          `action.glyph.convert-curves-to-quadratic-${numQuadraticOffCurvePoints}`,
          { topic },
          () => this.doConvertCurveType(numQuadraticOffCurvePoints),
          () => this.canConvertCurveType(numQuadraticOffCurvePoints)
        );
      }

      registerAction(
        "action.glyph.add-background-image",
        { topic },
        () => this.addBackgroundImageFromFileSystem(),
        () => this.canPlaceBackgroundImage()
      );

      registerAction(
        "action.glyph.crop-background-image",
        { topic },
        () => this.cropBackgroundImage(),
        () => this.canCropBackgroundImage()
      );

      registerAction(
        "action.glyph.add-extremes",
        { topic },
        () => this.doAddExtremes(),
        () => this.canEditGlyphPath()
      );

      registerAction(
        "action.glyph.correct-path-direction",
        { topic },
        () => this.doCorrectPathDirection(),
        () => this.canEditGlyphPath()
      );

      registerAction(
        "action.glyph.remove-tiny-segments",
        { topic },
        () => this.doRemoveTinySegments(),
        () => this.canEditGlyphPath()
      );

      registerAction(
        "action.glyph.match-start-points",
        { topic },
        () => this.doMatchStartPoints(),
        () => this.canEditGlyphCompatibility()
      );

      registerAction(
        "action.glyph.match-contour-order",
        { topic },
        () => this.doMatchContourOrder(),
        () => this.canEditGlyphCompatibility()
      );

      registerAction(
        "action.glyph.show-compatibility-report",
        { topic },
        () => this.doShowCompatibilityReport(),
        () => this.canShowCompatibilityReport()
      );

      registerAction(
        "action.glyph.update-metrics-keys",
        { topic },
        () => this.doUpdateMetricsKeys(false),
        () => this.canUpdateMetricsKeys(false)
      );

      registerAction(
        "action.glyph.update-all-metrics-keys",
        { topic },
        () => this.doUpdateMetricsKeys(true),
        () => this.canUpdateMetricsKeys(true)
      );
    }

    registerAction(
      "action.canvas.clean-view-and-hand-tool",
      {
        topic: "0020-action-topics.menu.view",
        titleKey: "canvas.clean-view-and-hand-tool",
        // A little hack so we match any modifier combinations,
        // effectively ignoring the modifier
        defaultShortCuts: [...range(1 << 4)].map((i) => ({
          baseKey: "Space",
          altKey: !!(i & 0x01),
          shiftKey: !!(i & 0x02),
          metaKey: !!(i & 0x04),
          ctrlKey: !!(i & 0x08),
        })),
      },
      (event) => this.enterCleanViewAndHandTool(event)
    );

    registerAction(
      "action.view.toggle-user-interface",
      {
        topic: "0020-action-topics.menu.view",
        titleKey: "canvas.toggle-user-interface",
        defaultShortCuts: [{ baseKey: "Tab" }],
      },
      () => this.setUserInterfaceHidden(!this.isUserInterfaceHidden)
    );

    registerAction(
      "action.view.swap-preview-colors",
      { topic: "0020-action-topics.menu.view", titleKey: "preview-colors.swap" },
      () => swapPreviewColors()
    );

    if (this.studio) {
      registerAction(
        "action.view.screenshot",
        { topic: "0020-action-topics.menu.view", titleKey: "screenshot.take" },
        () => this.studio.screenshot.open()
      );

      registerAction(
        "action.view.font-map",
        { topic: "0020-action-topics.menu.view", titleKey: "font-map.title" },
        () => this.studio.fontMap.toggle()
      );
    }

    for (const layerDef of this.visualizationLayers.definitions) {
      this._registerActionForVisualizationLayer(layerDef);
    }

    registerQuickMenuAction(this);
  }

  registerVisualizationLayerDefinition(layerDef) {
    registerVisualizationLayerDefinition(layerDef);

    let onOff = true;

    if (layerDef.userSwitchable) {
      this.visualizationLayersSettings.synchronizeItemWithLocalStorage(
        layerDef.identifier,
        !!layerDef.defaultOn
      );

      onOff = this.visualizationLayersSettings.model[layerDef.identifier];

      this._registerActionForVisualizationLayer(layerDef);
    }

    this.visualizationLayers.toggle(layerDef.identifier, onOff);
    this.visualizationLayers.requestUpdate();
  }

  _registerActionForVisualizationLayer(layerDef) {
    if (!layerDef.userSwitchable) {
      return;
    }

    registerAction(
      `actions.glyph-editor-appearance.${layerDef.identifier}`,
      {
        topic: "0060-action-topics.glyph-editor-appearance",
        titleKey: layerDef.name,
      },
      () => {
        this.visualizationLayersSettings.model[layerDef.identifier] =
          !this.visualizationLayersSettings.model[layerDef.identifier];
      }
    );
  }

  initActionsAfterStart() {
    if (this.fontController.backendInfo.features["find-glyphs-that-use-glyph"]) {
      registerAction(
        "action.find-glyphs-that-use",
        {
          topic: "0030-action-topics.menu.edit",
          titleKey: "menubar.view.find-glyphs-that-use",
          disabled: true,
        },
        () => this.doFindGlyphsThatUseGlyph(),
        null,
        () =>
          translate(
            "menubar.view.find-glyphs-that-use",
            this.sceneSettings.selectedGlyphName
          )
      );
    }
  }

  initTopBar() {
    const myMenuBar = makeFontraMenuBar(
      ["File", "Edit", "View", "Font", "Glyph"],
      this
    );
    document.querySelector(".top-bar-container").appendChild(myMenuBar);
  }

  getEditMenuItems() {
    return this.basicContextMenuItems;
  }

  getViewMenuItems() {
    const items = [
      { actionIdentifier: "action.zoom-in" },
      { actionIdentifier: "action.zoom-out" },
      { actionIdentifier: "action.zoom-fit-selection" },
      { actionIdentifier: "action.view.toggle-user-interface" },
    ];
    if (this.studio) {
      items.push({ actionIdentifier: "action.view.font-map" });
      items.push({ actionIdentifier: "action.view.screenshot" });
    }
    items.push({
      title: translate("preview-colors.title"),
      getItems: getPreviewColorsMenuItems,
    });

    if (typeof this.sceneModel.selectedGlyph !== "undefined") {
      this.sceneController.updateContextMenuState();
      items.push(MenuItemDivider);
      items.push(...this.glyphSelectedContextMenuItems);
    }

    items.push(MenuItemDivider);
    items.push({
      title: translate("action-topics.glyph-editor-appearance"),
      getItems: () => {
        const layerDefs = this.visualizationLayers.definitions.filter(
          (layer) => layer.userSwitchable
        );

        return layerDefs.map((layerDef) => {
          return {
            actionIdentifier: `actions.glyph-editor-appearance.${layerDef.identifier}`,
            checked: this.visualizationLayersSettings.model[layerDef.identifier],
          };
        });
      },
    });

    items.push(MenuItemDivider);
    items.push(
      this.studio
        ? {
            title: translate("studio.workspace"),
            getItems: () => this.studio.getMenuItems(),
          }
        : {
            title: translate("studio.use-studio-layout"),
            callback: () => setStudioEnabled(true),
          }
    );

    return items;
  }

  getGlyphMenuItems() {
    this.sceneController.updateContextMenuState(event);
    return [
      { actionIdentifier: "action.glyph.add-source" },
      { actionIdentifier: "action.glyph.delete-source" },
      { actionIdentifier: "action.glyph.edit-glyph-axes" },
      MenuItemDivider,
      ...this.glyphEditContextMenuItems,
    ];
  }

  restoreOpenTabs(sidebarName) {
    if (this.studio) {
      return; // The studio restores its own layout
    }
    // Restore the sidebar selection/visible state from localStorage.
    const panelName = localStorage.getItem(`fontra-selected-sidebar-${sidebarName}`);
    if (panelName) {
      this.toggleSidebar(panelName, false);
    }
  }

  // Enable the plug-ins that are built into the application.
  //
  // The plug-in list lives in the application settings (and hence in the
  // browser's local storage), so a fresh installation starts out with none
  // of them — the editor looks like plain Fontra, and the panels that ship
  // with it are nowhere to be seen. The server knows which plug-ins are
  // bundled, so ask it, and enable the ones that weren't offered before. After
  // that the list belongs to the user: plug-ins they remove stay removed.
  async _enableBundledPlugins() {
    const seedKey = "fontra.plugins.bundledEnabled";
    try {
      const response = await fetch("/bundledplugins");
      if (!response.ok) {
        return;
      }
      const info = await response.json();
      const { newAddresses, seedValue } = getNewBundledPlugins(
        (info.plugins || []).map((plugin) => plugin.address),
        applicationSettings.plugins.map((plugin) => plugin.address),
        localStorage.getItem(seedKey)
      );
      if (newAddresses.length) {
        // They are about to be loaded, so there is no need to reload the page
        applicationSettingsController.setItem(
          "plugins",
          [
            ...applicationSettings.plugins,
            ...newAddresses.map((address) => ({ address, types: ["editor"] })),
          ],
          BUNDLED_PLUGINS_SENDER
        );
      }
      localStorage.setItem(seedKey, seedValue);
    } catch (e) {
      console.warn("Could not enable the bundled plug-ins.", e);
    }
  }

  async initPlugins() {
    await this._enableBundledPlugins();
    // Give plugins access to the action system (enumerate, title, execute,
    // register). Plugins can't import @fontra modules themselves.
    this.actionExecutor = {
      canPerformAction,
      doPerformAction,
      getActionIdentifierFromKeyEvent,
      getActionIdentifiers,
      getActionInfo,
      getActionTitle,
      getShortCutRepresentationFromActionIdentifier,
      registerAction,
      registerActionCallbacks,
    };

    // Modules that plug-ins may want to use, without importing @fontra/*
    // specifiers themselves (they are loaded as native modules).
    const coreInternals = await import("@fontra/core/core-internals.js");
    const editorInternals = await import("./editor-internals.js");
    const webComponentsInternals =
      await import("@fontra/web-components/web-components-internals.js");
    const internals = {
      core: coreInternals,
      editor: editorInternals,
      webComponents: webComponentsInternals,
    };

    const serverInfo = await fetchJSON("/serverinfo");
    const fontraVersion = normalizeFontraVersion(serverInfo["Fontra version"]);
    const loadPlugin = async ({ address, types, enabled }) => {
      // Plug-ins can be disabled in the plug-in manager; a disabled plug-in
      // must not be fetched or executed.
      if (enabled === false) {
        return;
      }
      // Legacy plug-ins predate plug-in types; they are editor plug-ins.
      if (types && !types.includes("editor")) {
        return;
      }
      let pluginPath;
      try {
        pluginPath = parsePluginBasePath(address);
      } catch (e) {
        console.error(`${address} Plugin address could not be parsed.`, e);
        return;
      }
      let meta;
      try {
        meta = await fetchJSON(`${pluginPath}/plugin.json?t=${importTimeStamp}`, {
          signal: pluginLoadSignal(),
        });
      } catch (e) {
        console.error(`${address} Plugin metadata not found.`, e);
        return;
      }
      // Support both the legacy init/function metadata and the newer
      // entry-points format.
      const entryPoint = meta["entry-points"]?.find(({ type }) => type === "editor");
      if (
        meta["minimum-fontra-version"] &&
        fontraVersion < normalizeFontraVersion(meta["minimum-fontra-version"])
      ) {
        console.error(
          `Plugin "${meta.name || address}" requires Fontra ${
            meta["minimum-fontra-version"]
          } or up`
        );
        return;
      }
      const initScript = entryPoint ? entryPoint.script : meta.init;
      const functionName = entryPoint ? entryPoint.function : meta.function;
      if (!initScript || !functionName) {
        console.error(`${address} No editor entry point found.`);
        return;
      }
      let module;
      try {
        // webpackIgnore: keep this a real dynamic import at runtime; the plug-in
        // lives outside the bundle (a URL or a server path), webpack must not
        // try to resolve it at build time.
        module = await withTimeout(
          import(
            /* webpackIgnore: true */ `${pluginPath}/${initScript}?t=${importTimeStamp}`
          ),
          `Loading the plugin at ${pluginPath}`
        );
      } catch (e) {
        console.error("Module didn't load");
        console.log(e);
        return;
      }
      try {
        module[functionName](this, pluginPath, internals);
      } catch (e) {
        console.error(`Error occured when running (${meta.name || address}) plugin.`);
        console.log(e);
        return;
      }
    };

    // The plugins are loaded in parallel: one slow or unreachable plugin must
    // not hold up the others, and must not hold up the deferred restore of
    // the sidebar tabs either.
    await Promise.allSettled(
      applicationSettings.plugins.map((plugin) => loadPlugin(plugin))
    );
  }

  async onPluginsUpdated() {
    const result = await dialog(
      translate("plugin-manager.reload-page-dialog.title"),
      translate("plugin-manager.reload-page-dialog.message"),
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        { title: translate("dialog.okay"), isDefaultButton: true },
      ]
    );

    if (result) {
      location.reload();
    }
  }

  async updateWithDelay() {
    // The first time ever on the page (or after a deep reload), we draw before
    // all webfonts are fully loaded, and any undefined glyphs show the wrong UI
    // font. Let's just reload after a tiny delay.
    //
    // Doing the following should help, but it doesn't, unless we add the delay.
    // await document.fonts.ready;
    setTimeout(() => this.canvasController.requestUpdate(), 50);
  }

  async start() {
    await loaderSpinner(this._start());
  }

  async _start() {
    await super.start();

    await this.fontController.subscribeChanges(
      this.fontController.getRootSubscriptionPattern(),
      false
    );

    await this.fontController.subscribeChanges(
      { kerning: null, features: null, conditionalSubstitutions: null },
      true
    );

    const blankFont = new FontFace("AdobeBlank", `url("/fonts/AdobeBlank.woff2")`, {});
    document.fonts.add(blankFont);
    await blankFont.load();

    this.initActionsAfterStart();

    // Delay a tiny amount to account for a delay in the sidebars being set up,
    // which affects the available viewBox
    setTimeout(async () => {
      await this.setupFromWindowLocation();
      this.restoreToolAfterReload();
    }, 20);
  }

  getSubscriptionPatterns() {
    const { subscriptionPattern, liveSubscriptionPattern } =
      this.sceneModel.getGlyphSubscriptionPatterns();
    const rootSubscriptionPattern = this.fontController.getRootSubscriptionPattern();
    return {
      subscriptionPattern: { ...rootSubscriptionPattern, ...subscriptionPattern },
      liveSubscriptionPattern: { kerning: null, ...liveSubscriptionPattern },
    };
  }

  async showDialogNewGlyph() {
    if (this.fontController.readOnly) {
      this.showDialogGlyphEditCannotEditReadOnly(true);
      return;
    }

    const positionedGlyph =
      this.sceneController.sceneModel.getSelectedPositionedGlyph();
    this.sceneSettings.selectedGlyph = {
      ...this.sceneSettings.selectedGlyph,
      isEditing: false,
    };
    const uniString = makeUPlusStringFromCodePoint(
      positionedGlyph.character?.codePointAt(0)
    );
    const charMsg = positionedGlyph.character
      ? translate(
          "dialog.create-new-glyph.body.2",
          positionedGlyph.character,
          uniString
        )
      : "";
    const result = await dialog(
      translate("dialog.create-new-glyph.title", positionedGlyph.glyphName),
      translate("dialog.create-new-glyph.body", positionedGlyph.glyphName, charMsg),
      [
        { title: translate("dialog.cancel"), resultValue: "no", isCancelButton: true },
        { title: translate("dialog.create"), resultValue: "ok", isDefaultButton: true },
      ]
    );
    if (result === "ok") {
      const sourceIdentifier = this.fontController.defaultSourceIdentifier;
      const fontSource = this.fontController.sources[sourceIdentifier];
      const layerName = sourceIdentifier || "default";
      const sourceName = fontSource ? "" : layerName;

      await this.fontController.newGlyph(
        positionedGlyph.glyphName,
        positionedGlyph.character?.codePointAt(0),
        null,
        positionedGlyph.glyph.instance
      );
      this.sceneSettings.selectedGlyph = {
        ...this.sceneSettings.selectedGlyph,
        isEditing: true,
      };
      // Navigate to the default location, so the new glyph's default source gets selected
      this.sceneSettings.fontLocationSourceMapped = {};
    }
  }

  async showDialogGlyphEditCannotEditReadOnly(create = false) {
    const glyphName = this.sceneSettings.selectedGlyphName;
    await message(
      translate(
        create ? "dialog.cant-create-glyph.title" : "dialog.cant-edit-glyph.title",
        glyphName
      ),
      translate("dialog.cant-edit-glyph.content")
    );
  }

  async showDialogGlyphEditCannotEditLocked() {
    const glyphName = this.sceneSettings.selectedGlyphName;
    await message(
      translate("dialog.cant-edit-glyph.title", glyphName),
      translate("dialog.cant-edit-glyph.content.locked-glyph")
    );
  }

  async showDialogGlyphEditLocationNotAtSource() {
    const glyphName = this.sceneSettings.selectedGlyphName;
    const result = await dialog(
      translate("dialog.cant-edit-glyph.title", glyphName),
      translate("dialog.cant-edit-glyph.content.location-not-at-source"),
      [
        {
          title: translate("dialog.cancel"),
          resultValue: "cancel",
          isCancelButton: true,
        },
        {
          title: translate("sources.button.new-glyph-source"),
          resultValue: "createNewSource",
        },
        {
          title: translate("sources.button.go-to-nearest-source"),
          resultValue: "goToNearestSource",
          isDefaultButton: true,
        },
      ]
    );
    switch (result) {
      case "createNewSource":
        this.getSidebarPanel("designspace-navigation").addSource();
        break;
      case "goToNearestSource":
        this.goToNearestSource();
        break;
    }
  }

  goToNearestSource(allowSparseSource = true) {
    const panel = this.getSidebarPanel("designspace-navigation");
    panel?.goToNearestSource(allowSparseSource);
  }

  initTools() {
    this.tools = {};
    this.topLevelTools = {};
    this.toolFlyout = new ToolFlyout({
      getTools: (group) => this.getToolsForFlyout(group),
      selectTool: (identifier) => this.setSelectedTool(identifier, true),
      focusCanvas: () => this.canvasController.canvas.focus(),
    });
    const editToolClasses = [
      PointerTools,
      PenTool,
      KnifeTool,
      ShapeBuilderTool,
      ShapeTool,
      MetricsTool,
      PowerRulerTool,
      TriangleGuardianTool,
      CurveTrajectoryTool,
      BrushToolAdvanced,
      StrokeWeightTool,
      TextTool,
      HandTool,
    ];

    let number = 1;
    for (const editToolClass of editToolClasses) {
      const tool = new editToolClass(this);
      // The first ten tools have the number keys, "0" being the last one
      tool.defaultShortCut ??= { baseKey: `${number++ % 10}` };
      this.addEditTool(tool);
    }

    this.setSelectedTool("pointer-tool");

    for (const zoomElement of document.querySelectorAll("#zoom-tools > .tool-button")) {
      const toolIdentifier = zoomElement.dataset.tool;
      zoomElement.title = translate(toolIdentifier);
      zoomElement.onclick = () => {
        switch (toolIdentifier) {
          case "zoom-in":
            this.zoomIn();
            break;
          case "zoom-out":
            this.zoomOut();
            break;
          case "zoom-fit-selection":
            this.zoomFit();
            break;
          case "toggle-fullscreen":
            this.toggleFullscreen();
            break;
        }
        this.canvasController.canvas.focus();
      };
    }

    // init fullscreen button
    this.updateFullscreenButton();
    document.addEventListener("fullscreenchange", () => {
      this.updateFullscreenButton();
    });

    // Initialize tools overlay position
    this.initToolsOverlayPosition();
  }

  initToolsOverlayPosition() {
    const toolsOverlay = document.getElementById("tools-draggable");
    if (!toolsOverlay) {
      return;
    }

    this._toolsOverlay = toolsOverlay;

    // Apply initial position
    this._updateToolsOverlayPosition();

    // Listen for position setting changes
    this._onToolsOverlayPositionChanged = () => {
      this._updateToolsOverlayPosition();
    };
    applicationSettingsController.addKeyListener(
      "toolsMenuPosition",
      this._onToolsOverlayPositionChanged
    );

    // Apply initial "show all tools" mode and listen for changes
    this._updateToolbarShowAllTools();
    this._onToolbarShowAllToolsChanged = () => {
      this._updateToolbarShowAllTools();
    };
    applicationSettingsController.addKeyListener(
      "showAllTools",
      this._onToolbarShowAllToolsChanged
    );
  }

  _updateToolsOverlayPosition() {
    const toolsOverlay = this._toolsOverlay;
    if (!toolsOverlay) {
      return;
    }
    const position = applicationSettingsController.model.toolsMenuPosition;
    // The overlay is anchored inside the viewport-bound editor container, so
    // a fixed bottom gutter always stays in view (see editor.css).
    toolsOverlay.classList.toggle("tools-overlay--bottom", position === "bottom");
  }

  _updateToolbarShowAllTools() {
    const editToolsElement = document.querySelector("#edit-tools");
    if (!editToolsElement) {
      return;
    }
    const showAll = !!applicationSettingsController.model.showAllTools;
    this._toolbarShowAllTools = showAll;
    editToolsElement.classList.toggle("tools-item--show-all", showAll);
    // Collapsed, a group shows its first tool, and the others open next to it. The
    // name of a group would be in the way there.
    this.toolFlyout.close();
    for (const button of editToolsElement.querySelectorAll(".subtool-button")) {
      button.title = showAll ? button.ariaLabel : "";
    }
    for (const group of editToolsElement.querySelectorAll(".multi-tool")) {
      group.tabIndex = showAll ? -1 : 0;
      // All in view, the tools have a fixed order. Collapsed, the one in use is first.
      const { subTools } = this.topLevelTools[group.dataset.tool];
      const getIndex = (button) =>
        subTools.indexOf(this.tools[button.dataset.tool].constructor);
      const buttons = [...group.children];
      if (showAll) {
        group.append(...buttons.sort((a, b) => getIndex(a) - getIndex(b)));
      } else {
        const selected = buttons.find(
          (button) => button.dataset.tool === this.selectedToolIdentifier
        );
        group.prepend(...(selected ? [selected] : []));
      }
    }
    if (this.selectedToolIdentifier) {
      this._refreshToolbarSelection();
    }
    if (this.studio?.isStarted) {
      this.setHiddenTools(this.studio.layout.hiddenTools);
    }
  }

  // The tools that the user does not want to see. They keep their shortcuts.
  setHiddenTools(identifiers) {
    const showAll = this.isToolbarShowAllTools;
    for (const button of document.querySelectorAll("#edit-tools > .tool-button")) {
      const children = [...button.children].filter((child) => child.dataset.tool);
      for (const element of children.length ? children : [button]) {
        element.classList.toggle(
          "tool-hidden",
          identifiers.includes(element.dataset.tool)
        );
      }
      if (children.length) {
        const shown = children.filter((el) => !el.classList.contains("tool-hidden"));
        button.classList.toggle("tool-hidden", !shown.length);
        if (!showAll && shown.length && shown[0] !== children[0]) {
          // The first one stands for the group
          button.prepend(shown[0]);
        }
      }
    }
  }

  // The tools that share a button, in an order that doesn't depend on what is selected
  getToolsForFlyout(group) {
    if (this.isToolbarShowAllTools) {
      return []; // they are all in view
    }
    const { subTools } = this.topLevelTools[group.dataset.tool];
    return [...group.children]
      .filter((button) => !button.classList.contains("tool-hidden"))
      .map((button) => this.tools[button.dataset.tool])
      .sort((a, b) => subTools.indexOf(a.constructor) - subTools.indexOf(b.constructor))
      .map((tool) => ({
        identifier: tool.identifier,
        title: getToolTitle(tool),
        icon: makeToolIcon(tool),
        isSelected: tool.identifier === this.selectedToolIdentifier,
      }));
  }

  get isToolbarShowAllTools() {
    return !!this._toolbarShowAllTools;
  }

  _refreshToolbarSelection() {
    const showAll = this.isToolbarShowAllTools;
    const selectedToolIdentifier = this.selectedToolIdentifier || "pointer-tool";
    for (const editToolItem of document.querySelectorAll(
      "#edit-tools > .tool-button"
    )) {
      if (editToolItem.classList.contains("multi-tool")) {
        let wrapperSelected = false;
        for (const childToolElement of editToolItem.children) {
          const childSelected =
            childToolElement.dataset.tool === selectedToolIdentifier;
          if (childSelected) {
            wrapperSelected = true;
          }
          // In flat mode each subtool gets its own highlight;
          // in dropdown mode only the wrapper is highlighted.
          childToolElement.classList.toggle("selected", showAll && childSelected);
        }
        editToolItem.classList.toggle("selected", showAll ? false : wrapperSelected);
      } else {
        editToolItem.classList.toggle(
          "selected",
          editToolItem.dataset.tool === selectedToolIdentifier
        );
      }
    }
  }

  addEditTool(tool) {
    this.tools[tool.identifier] = tool;
    this.topLevelTools[tool.identifier] = tool;

    this._registerActionForTool(tool);

    let wrapperID = "edit-tools";

    const toolDefs = [];

    if (tool.subTools) {
      for (const subToolClass of tool.subTools) {
        const subTool = new subToolClass(this);
        toolDefs.push(subTool);
        this.tools[subTool.identifier] = subTool;

        this._registerActionForTool(subTool);
      }

      wrapperID = `edit-tools-multi-wrapper-${tool.identifier}`;
      const groupElement = html.div({
        "id": wrapperID,
        "data-tool": tool.identifier,
        "class": "tool-button multi-tool",
        "role": "button",
        "tabIndex": this.isToolbarShowAllTools ? -1 : 0,
        "ariaLabel": getToolTitle(tool),
      });
      this.toolFlyout.addGroup(groupElement);
      groupElement.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          this.setSelectedTool(tool.identifier);
          this.canvasController.canvas.focus();
        }
      });
      document.querySelector("#edit-tools").appendChild(groupElement);
    } else {
      toolDefs.push(tool);
    }

    const editToolsElement = document.querySelector("#" + wrapperID);

    for (const tool of toolDefs) {
      const icon = makeToolIcon(tool);
      icon.classList.add("tool-icon");
      const toolButton = html.div(
        {
          "class":
            wrapperID === "edit-tools" ? "tool-button selected" : "subtool-button",
          "data-tool": tool.identifier,
          "title": getToolTitle(tool),
          "ariaLabel": getToolTitle(tool),
        },
        [icon]
      );

      toolButton.onclick = () => {
        this.setSelectedTool(tool.identifier);
        this.canvasController.canvas.focus();
      };
      editToolsElement.appendChild(toolButton);
    }

    if (this.isToolbarShowAllTools) {
      this._updateToolbarShowAllTools();
    }
  }

  // Start typing in one of the pieces of text on the canvas
  editTextFrame(id) {
    this.setSelectedTool("text-tool");
    this.tools["text-tool"].editTextFrame(id);
  }

  _registerActionForTool(tool) {
    const topic = "0010-action-topics.tools";

    const toolIdentifier = tool.identifier;

    const isSubTool = !this.topLevelTools[toolIdentifier];
    const titleKey = tool.name ?? `editor.${toolIdentifier}`;
    const defaultShortCuts = tool.defaultShortCut ? [tool.defaultShortCut] : [];

    registerAction(
      `actions.tools.${toolIdentifier}`,
      {
        topic,
        titleKey,
        titleSuffixKey: tool.titleSuffixKey,
        defaultShortCuts: defaultShortCuts,
      },
      () => {
        this.setSelectedTool(toolIdentifier, isSubTool);
      }
    );
  }

  initSidebars() {
    this.addSidebar(new Sidebar("left"));
    this.addSidebar(new Sidebar("right"));
    if (isStudioEnabled()) {
      this.studio = new Studio(this);
    }
    this._addingCorePanels = true;
    this.addSidebarPanel(new SettingsPanel(this), "left");
    this.addSidebarPanel(new TextEntryPanel(this), "left");
    if (this.studio) {
      this.addSidebarPanel(new GlyphCategoriesPanel(this), "left");
    }
    this.addSidebarPanel(new GlyphSearchPanel(this), "left");
    this.addSidebarPanel(new DesignspaceNavigationPanel(this), "left");
    this.addSidebarPanel(new ReferenceFontPanel(this), "left");
    this.addSidebarPanel(new FeatureBuilderPanel(this), "left");
    if (this.studio) {
      this.addSidebarPanel(new PreviewPanel(this), "right");
      this.addSidebarPanel(new ToolHintsPanel(this), "right");
    }
    this.addSidebarPanel(new SelectionInfoPanel(this), "right");
    this.addSidebarPanel(new TransformationPanel(this), "right");
    this.addSidebarPanel(new GlyphNotePanel(this), "right");
    this.addSidebarPanel(new KerningManagerPanel(this), "right");
    this.addSidebarPanel(new RelatedGlyphsPanel(this), "right");
    this.addSidebarPanel(new ProAdvicePanel(this), "right");
    this.addSidebarPanel(new CharactersGlyphsPanel(this), "right");
    this.addSidebarPanel(new ShapeCoachPanel(this), "right");
    this.addSidebarPanel(new SpeedPunkPanel(this), "right");
    this.addSidebarPanel(new BrushPanel(this), "right");
    this.addSidebarPanel(new StrokePanel(this), "right");
    this.addSidebarPanel(new SmartShapesPanel(this), "right");
    this.addSidebarPanel(new CurveHarmonizerPanel(this), "right");
    this.addSidebarPanel(new ShapeEffectsPanel(this), "right");
    this.addSidebarPanel(new FeatureCodePanel(this), "right");
    this._addingCorePanels = false;

    // Upon reload, the "animating" class may still be set (why?), so remove it
    for (const sidebarContainer of document.querySelectorAll(".sidebar-container")) {
      sidebarContainer.classList.remove("animating");
    }

    // After the initial set up we want clicking the sidebar tabs to animate in and out
    // (Here we can afford a longer delay.)
    setTimeout(() => {
      for (const sidebarContainer of document.querySelectorAll(".sidebar-container")) {
        sidebarContainer.classList.add("animating");
      }
    }, 100);

    const resizeObserver = new ResizeObserver(([element]) => {
      const totalWidth = this.sidebars.reduce(
        (total, sidebar) => total + sidebar.getDOMWidth(),
        0
      );
      if (element.contentRect.width < totalWidth + MIN_CANVAS_SPACE) {
        for (const sidebar of this.sidebars) {
          sidebar.applyWidth(MIN_SIDEBAR_WIDTH, true);
        }
      }
    });
    resizeObserver.observe(document.documentElement);
  }

  addSidebar(sidebar) {
    const editorContainer = document.querySelector(".editor-container");
    sidebar.attach(editorContainer);
    this.sidebars.push(sidebar);
  }

  registerToolChangeListener(callback) {
    this._toolChangeListeners ??= [];
    this._toolChangeListeners.push(callback);
    return () => this.unregisterToolChangeListener(callback);
  }

  unregisterToolChangeListener(callback) {
    if (!this._toolChangeListeners) return;
    this._toolChangeListeners = this._toolChangeListeners.filter(
      (cb) => cb !== callback
    );
  }

  addSidebarPanel(panelElement, sidebarName) {
    const sidebar = this.sidebars.find((sidebar) => sidebar.identifier === sidebarName);

    if (!sidebar) {
      throw new Error(
        `"${sidebarName}" not a valid sidebar name. Available sidebars: ${this.sidebars
          .map((sidebar) => `"${sidebar.identifier}"`)
          .join(", ")}`
      );
    }

    // `panelElement.name` is the native HTMLElement `name` IDL attribute,
    // which is always "" for these custom elements: the panel's identity is
    // its `identifier`. Comparing against `name` meant the guard never
    // fired, and the same panel could be registered twice.
    if (sidebar.panelIdentifiers.includes(panelElement.identifier)) {
      throw new Error(
        `Panel "${panelElement.identifier}" in "${sidebarName}" sidebar exists.`
      );
    }

    addSharedStyles(panelElement);
    sidebar.addPanel(panelElement, this._addingCorePanels ? "core" : "plugin");
    this.studio?.addPanel(panelElement, sidebarName);

    const tabElement = document.querySelector(
      `.sidebar-tab[data-sidebar-name="${panelElement.identifier}"]`
    );

    tabElement.addEventListener("click", () => {
      this.toggleSidebar(panelElement.identifier, true);
    });

    const topic = "0040-action-topics.sidebars";
    const panelIdentifier = panelElement.identifier;
    const titleKey = panelElement.name ?? `sidebar.${panelIdentifier}`;
    const defaultShortCuts = panelElement.defaultShortCut
      ? [panelElement.defaultShortCut]
      : [];

    registerAction(
      `action.sidebars.toggle.${panelIdentifier}`,
      {
        topic,
        titleKey,
        // Many panels have the name of a tool or of a layer on the canvas
        titleSuffixKey: panelElement.titleSuffixKey ?? "shortcuts.kind.panel",
        defaultShortCuts,
        allowGlobalOverride: true,
      },
      () => this.toggleSidebar(panelIdentifier, true)
    );
  }

  getSidebarPanel(panelName) {
    // Return null instead of throwing when the panel is not there: several
    // callers already use `panel?.…`, and a plug-in that asks for a panel
    // the host does not have should not take the plug-in down with it.
    const content = document.querySelector(
      `.sidebar-content[data-sidebar-name="${panelName}"]`
    );
    return content?.children[0] ?? null;
  }

  toggleSidebar(panelName, doFocus = false) {
    const sidebar = this.sidebars.find((sidebar) =>
      sidebar.panelIdentifiers.includes(panelName)
    );
    if (!sidebar) {
      return;
    }
    if (this.isUserInterfaceHidden) {
      this.setUserInterfaceHidden(false);
      if (
        this.getSidebarPanel(panelName).parentElement.classList.contains("selected")
      ) {
        return true; // It was open already, just not visible
      }
    }
    if (this.studio) {
      return this.studio.toggle(panelName, doFocus);
    }
    const onOff = sidebar.toggle(panelName);
    localStorage.setItem(
      `fontra-selected-sidebar-${sidebar.identifier}`,
      onOff ? panelName : ""
    );
    const panel = this.getSidebarPanel(panelName);
    if (typeof panel.toggle === "function") {
      panel.toggle(onOff, doFocus);
    }
    return onOff;
  }

  initMiniConsole() {
    this.miniConsole = document.querySelector("#mini-console");
    this._console_log = console.log.bind(console);
    const clearMiniConsole = scheduleCalls(() => {
      this.miniConsole.innerText = "";
      this.miniConsole.style.display = "none";
    }, 5000);
    console.log = (...args) => {
      this._console_log(...args);
      this.miniConsole.innerText = args
        .map((item) => {
          try {
            return typeof item == "string" ? item : JSON.stringify(item);
          } catch (error) {
            return item;
          }
        })
        .join(" ");
      this.miniConsole.style.display = "inherit";
      clearMiniConsole();
    };
  }

  // Reloading the page keeps the text, the location and the selection, as these are in
  // the URL. Do the same for the tool.
  restoreToolAfterReload() {
    const identifier = sessionStorage.getItem(SELECTED_TOOL_KEY);
    const [navigation] = performance.getEntriesByType("navigation");
    if (
      navigation?.type === "reload" &&
      this.tools[identifier] &&
      this.selectedToolIdentifier === "pointer-tool" // nobody chose another one yet
    ) {
      this.setSelectedTool(identifier, true);
    }
    window.addEventListener("pagehide", () =>
      sessionStorage.setItem(SELECTED_TOOL_KEY, this.selectedToolIdentifier)
    );
  }

  setSelectedTool(toolIdentifier, isSubtool = false) {
    let selectedToolIdentifier = toolIdentifier;
    const showAll = !!applicationSettingsController.model.showAllTools;

    for (const editToolItem of document.querySelectorAll(
      "#edit-tools > .tool-button"
    )) {
      let shouldSelect = editToolItem.dataset.tool === toolIdentifier;

      if (editToolItem.classList.contains("multi-tool")) {
        if (shouldSelect) {
          selectedToolIdentifier = editToolItem.children[0].dataset.tool;
        } else {
          for (const childToolElement of editToolItem.children) {
            if (childToolElement.dataset.tool === toolIdentifier) {
              shouldSelect = true;
              if (isSubtool && !showAll) {
                editToolItem.prepend(childToolElement);
              }
            }
          }
        }
      }
      if (showAll && editToolItem.classList.contains("multi-tool")) {
        // Flat mode: highlight the active subtool itself, not the wrapper.
        // Fixed order is kept, so never reorder here.
        let wrapperHasSelection = false;
        for (const childToolElement of editToolItem.children) {
          const childSelected =
            childToolElement.dataset.tool === selectedToolIdentifier ||
            (shouldSelect &&
              childToolElement === editToolItem.children[0] &&
              editToolItem.dataset.tool === toolIdentifier);
          if (childSelected) {
            wrapperHasSelection = true;
            if (editToolItem.dataset.tool === toolIdentifier) {
              selectedToolIdentifier = childToolElement.dataset.tool;
            }
          }
          childToolElement.classList.toggle("selected", childSelected);
        }
        editToolItem.classList.toggle("selected", false);
        // `shouldSelect` already reflects whether this wrapper contains
        // the active tool; keep it for clarity (no wrapper highlight).
        void wrapperHasSelection;
      } else {
        // Dropdown mode: only the wrapper carries the highlight; make sure
        // no stale per-subtool highlight survives a mode switch.
        if (editToolItem.classList.contains("multi-tool")) {
          for (const childToolElement of editToolItem.children) {
            childToolElement.classList.toggle("selected", false);
          }
        }
        editToolItem.classList.toggle("selected", shouldSelect);
      }
    }
    this.sceneController.setSelectedTool(this.tools[selectedToolIdentifier]);
    this.selectedToolIdentifier = selectedToolIdentifier;
    for (const cb of this._toolChangeListeners ?? []) {
      try {
        cb(this.tools[selectedToolIdentifier]);
      } catch (e) {
        console.warn("tool change listener failed", e);
      }
    }
  }

  getPenTool() {
    return this.tools[this.getToolIdentifierFromMultiTool("pen-tool")];
  }

  getToolIdentifierFromMultiTool(toolIdentifier) {
    for (const editToolItem of document.querySelectorAll(
      "#edit-tools > .tool-button"
    )) {
      if (
        editToolItem.classList.contains("multi-tool") &&
        editToolItem.dataset.tool === toolIdentifier
      ) {
        return editToolItem.children[0].dataset.tool;
      }
    }

    return toolIdentifier;
  }

  themeChanged() {
    this.visualizationLayers.darkTheme = this.isThemeDark;
    this.cleanGlyphsLayers.darkTheme = this.isThemeDark;
    this.previewColorsChanged();
  }

  previewColorsChanged() {
    const { palette, swapped } = previewColorsController.model;
    this.previewColors = palette === "theme" && !swapped ? null : getPreviewColors();
    const definition = allGlyphsCleanVisualizationLayerDefinition;
    const colors = { fillColor: this.previewColors?.foreground };
    this.cleanGlyphsLayers.definitions = [
      this.previewColors
        ? { ...definition, colors, colorsDarkMode: colors }
        : definition,
    ];
    this.cleanGlyphsLayers.requestUpdate();
    this.canvasController.requestUpdate();
  }

  fillPreviewBackground({ context, canvas }) {
    if (this.previewColors) {
      withSavedState(context, () => {
        context.resetTransform();
        context.fillStyle = this.previewColors.background;
        context.fillRect(0, 0, canvas.width, canvas.height);
      });
    }
  }

  get isThemeDark() {
    const themeValue = themeController.model.theme;
    if (themeValue === "automatic") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches;
    } else {
      return themeValue === "dark" || themeValue === "deep-dark";
    }
  }

  canvasMagnificationChanged(magnification) {
    this.visualizationLayers.scaleFactor = 1 / magnification;
    this.cleanGlyphsLayers.scaleFactor = 1 / magnification;
  }

  async doubleClickedComponentsCallback(event) {
    const glyphController = await this.sceneModel.getSelectedStaticGlyphController();
    const instance = glyphController.instance;

    const compoStrings = this.sceneController.doubleClickedComponentIndices.map(
      (componentIndex) =>
        `${instance.components[componentIndex].name} (#${componentIndex})`
    );
    const result = await dialog(
      compoStrings.length == 1
        ? translate("Would you like to add the selected component to the text string?")
        : translate(
            "Would you like to add the selected components to the text string?"
          ),
      compoStrings.join("\n"),
      [
        { title: translate("Cancel"), isCancelButton: true },
        { title: translate("Add"), isDefaultButton: true },
      ]
    );
    if (!result) {
      // User cancelled
      return;
    }

    const glyphLocations = {};
    const glyphInfos = [];

    for (const componentIndex of this.sceneController.doubleClickedComponentIndices) {
      const glyphName = instance.components[componentIndex].name;
      const location = instance.components[componentIndex].location;
      if (location) {
        glyphLocations[glyphName] = location;
      }
      glyphInfos.push(this.sceneController.glyphInfoFromGlyphName(glyphName));
    }
    this.sceneController.updateGlyphLocations(glyphLocations);
    this.insertGlyphInfos(glyphInfos, 1, true);
  }

  async insertGlyphInfos(glyphInfos, where = 0, select = false) {
    // where == 0: replace selected glyph
    // where == 1: insert after selected glyph
    // where == -1: insert before selected glyph
    const { lineIndex } = this.sceneSettings.selectedGlyph;
    const { cluster: characterIndex } = this.sceneModel.getSelectedPositionedGlyph();

    const characterLines = [...this.sceneSettings.characterLines];

    const insertIndex = characterIndex + (where == 1 ? 1 : 0);
    const selectionCharacterIndex =
      characterIndex + (select ? (where == 1 ? 1 : 0) : where == -1 ? 1 : 0);

    characterLines[lineIndex].splice(insertIndex, where ? 0 : 1, ...glyphInfos);
    this.sceneSettings.characterLines = characterLines;

    await this.sceneSettingsController.waitForKeyChange("positionedLines");

    const { glyphIndex } = this.sceneModel.characterSelectionToGlyphSelection({
      lineIndex,
      characterIndex: selectionCharacterIndex,
    });

    const glyphExists = !!this.fontController.glyphMap[glyphInfos[0]?.glyphName];

    this.sceneSettings.selectedGlyph = {
      lineIndex: lineIndex,
      glyphIndex: glyphIndex,
      isEditing:
        glyphExists &&
        (where && select ? false : this.sceneSettings.selectedGlyph.isEditing),
    };
  }

  async doubleClickedAnchorsCallback(event) {
    const glyphController = await this.sceneModel.getSelectedStaticGlyphController();
    if (!glyphController.canEdit) {
      this.sceneController._dispatchEvent("glyphEditLocationNotAtSource");
      return;
    }

    const instance = glyphController.instance;

    const anchorIndex = this.sceneController.doubleClickedAnchorIndices[0];
    let anchor = instance.anchors[anchorIndex];
    const { anchor: newAnchor } = await this.doAddEditAnchorDialog(anchor);
    if (!newAnchor) {
      return;
    }

    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        const oldAnchor = layerGlyph.anchors[anchorIndex];
        layerGlyph.anchors[anchorIndex] = {
          name: newAnchor.name ? newAnchor.name : oldAnchor.name,
          x: !isNaN(newAnchor.x) ? newAnchor.x : oldAnchor.x,
          y: !isNaN(newAnchor.y) ? newAnchor.y : oldAnchor.y,
        };
      }
      this.sceneController.selection = new Set([`anchor/${anchorIndex}`]);
      return translate("action.edit-anchor");
    });
  }

  async doubleClickedGuidelinesCallback(event) {
    const glyphController = await this.sceneModel.getSelectedStaticGlyphController();
    if (!glyphController.canEdit) {
      this.sceneController._dispatchEvent("glyphEditLocationNotAtSource");
      return;
    }

    const instance = glyphController.instance;

    const guidelineIndex = this.sceneController.doubleClickedGuidelineIndices[0];
    let guideline = instance.guidelines[guidelineIndex];
    const { guideline: newGuideline } = await this.doAddEditGuidelineDialog(guideline);
    if (!newGuideline) {
      return;
    }
    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        const oldGuideline = layerGlyph.guidelines[guidelineIndex];
        layerGlyph.guidelines[guidelineIndex] = {
          name: newGuideline.name,
          x: !isNaN(newGuideline.x) ? newGuideline.x : oldGuideline.x,
          y: !isNaN(newGuideline.y) ? newGuideline.y : oldGuideline.y,
          angle: !isNaN(newGuideline.angle) ? newGuideline.angle : oldGuideline.angle,
          locked: [true, false].includes(newGuideline.locked)
            ? newGuideline.locked
            : oldGuideline.locked,
        };
      }
      this.sceneController.selection = new Set([`guideline/${guidelineIndex}`]);
      return translate("action.edit-guideline");
    });
  }

  initContextMenuItems() {
    this.basicContextMenuItems = [];
    this.basicContextMenuItems.push({ actionIdentifier: "action.undo" });
    this.basicContextMenuItems.push({ actionIdentifier: "action.redo" });

    this.basicContextMenuItems.push(MenuItemDivider);

    this.basicContextMenuItems.push(
      { actionIdentifier: "action.cut" },
      { actionIdentifier: "action.copy" },
      { actionIdentifier: "action.paste" }
    );

    this.basicContextMenuItems.push({ actionIdentifier: "action.delete" });

    this.basicContextMenuItems.push(MenuItemDivider);

    this.basicContextMenuItems.push({
      actionIdentifier: "action.select-all",
    });

    this.basicContextMenuItems.push({
      actionIdentifier: "action.select-none",
    });

    this.glyphEditContextMenuItems = [];

    this.glyphEditContextMenuItems.push({ actionIdentifier: "action.add-component" });
    this.glyphEditContextMenuItems.push({
      actionIdentifier: "action.component-from-selection",
    });
    this.glyphEditContextMenuItems.push({ actionIdentifier: "action.add-anchor" });
    this.glyphEditContextMenuItems.push({ actionIdentifier: "action.add-guideline" });
    this.glyphEditContextMenuItems.push({
      actionIdentifier: "action.add-guideline-between-points",
    });

    this.glyphEditContextMenuItems.push({ actionIdentifier: "action.lock-guideline" });
    this.glyphEditContextMenuItems.push({
      actionIdentifier: "action.glyph.crop-background-image",
    });

    this.glyphEditContextMenuItems.push(...this.sceneController.getContextMenuItems());

    // Align / Distribute / Path Operations, for the selection that is being
    // edited. These are also available in the sidebar panel, but having them
    // here means they are one right-click away.
    this.selectionTransformContextMenuItems = getSelectionTransformationMenuItems();

    this.glyphSelectedContextMenuItems = [];

    this.glyphSelectedContextMenuItems.push({
      title: translate("menubar.view.select-glyph-source-layer"),
      getItems: () => [
        { actionIdentifier: "action.select-previous-glyph" },
        { actionIdentifier: "action.select-next-glyph" },
        { actionIdentifier: "action.select-previous-source" },
        { actionIdentifier: "action.select-next-source" },
        { actionIdentifier: "action.select-previous-source-layer" },
        { actionIdentifier: "action.select-next-source-layer" },
      ],
    });

    this.glyphSelectedContextMenuItems.push({
      actionIdentifier: "action.find-glyphs-that-use",
    });
    this.glyphSelectedContextMenuItems.push(MenuItemDivider);
    this.glyphSelectedContextMenuItems.push({
      actionIdentifier: "action.replace-selected-glyph-on-canvas",
    });
    this.glyphSelectedContextMenuItems.push({
      actionIdentifier: "action.remove-selected-glyph-from-canvas",
    });
    this.glyphSelectedContextMenuItems.push({
      actionIdentifier: "action.add-glyph-before-selected-glyph",
    });
    this.glyphSelectedContextMenuItems.push({
      actionIdentifier: "action.add-glyph-after-selected-glyph",
    });
  }

  // True if the focus is on a control that the user reached with the keyboard,
  // or that is not part of the regular interface, such as a dialog. In the
  // interface, a control that was clicked keeps the focus: that doesn't count.
  _isNavigatingWithKeyboard() {
    const element = document.activeElement;
    if (
      !element ||
      element === document.body ||
      element === this.canvasController.canvas
    ) {
      return false;
    }
    return (
      !this._focusedWithPointer || !element.closest(".cleanable-overlay, #font-map")
    );
  }

  // True for a button, checkbox and so on that was reached with the keyboard. After a
  // click on one, the space bar is for the canvas.
  _isPressingControl(event) {
    if (event.ctrlKey || event.altKey || event.metaKey) {
      return false;
    }
    return (
      !!findNestedActiveElement()?.matches(
        "button, input, select, summary, [role=button], [role=tab], [role=checkbox], [role=switch]"
      ) && this._isNavigatingWithKeyboard()
    );
  }

  async keyDownHandler(event) {
    if (event.key === "Tab" && this._isNavigatingWithKeyboard()) {
      return; // Let the tab key do what it does best
    }
    if (event.key === " " && this._isPressingControl(event)) {
      return; // The space bar presses the button that has the focus
    }
    const actionIdentifier = getActionIdentifierFromKeyEvent(event);
    if (actionIdentifier) {
      this.sceneController.updateContextMenuState(null);
      event.preventDefault();
      event.stopImmediatePropagation();
      doPerformAction(actionIdentifier, event);
    }
  }

  callDelegateMethod(methodName, ...args) {
    const tool = this.sceneController.selectedTool;
    if (tool?.[methodName]) {
      return tool[methodName](...args);
    } else {
      return this[methodName](...args);
    }
  }

  getUndoRedoLabel(isRedo) {
    const info = this.sceneController.getUndoRedoInfo(isRedo);
    return (
      (isRedo ? translate("action.redo") : translate("action.undo")) +
      (info ? " " + translate(info.label) : "")
    );
  }

  canUndoRedo(isRedo) {
    return !!this.sceneController.getUndoRedoInfo(isRedo);
  }

  async doUndoRedo(isRedo) {
    await this.sceneController.doUndoRedo(isRedo);
  }

  canCut() {
    if (this.fontController.readOnly || this.sceneModel.isSelectedGlyphLocked()) {
      return false;
    }
    return (
      (this.sceneSettings.selectedGlyph &&
        !this.sceneSettings.selectedGlyph.isEditing) ||
      this.sceneController.selection.size
    );
  }

  async doCut() {
    if (
      this.sceneSettings.selectedGlyph.isEditing &&
      !this.sceneController.selection.size
    ) {
      return;
    }

    if (!this.sceneSettings.selectedGlyph.isEditing) {
      await this.doCopy();
      this.fontController.deleteGlyph(
        this.sceneSettings.selectedGlyphName,
        translate('cut glyph "%0"', this.sceneSettings.selectedGlyphName)
      );
      return;
    }

    let copyResult;
    await this.sceneController.editGlyphAndRecordChanges(
      (glyph) => {
        copyResult = this._prepareCopyOrCutLayers(glyph, true);
        this.sceneController.selection = new Set();
        return "Cut Selection"; // TODO: translation translate("action.edit-guideline");
      },
      undefined,
      true
    );

    if (copyResult) {
      const { layerGlyphs, flattenedPath, backgroundImageData } = copyResult;
      await this._writeLayersToClipboard(
        null,
        layerGlyphs,
        flattenedPath,
        backgroundImageData
      );
    }
  }

  canCopy() {
    return this.sceneSettings.selectedGlyph;
  }

  async doCopy() {
    if (!this.canCopy()) {
      return;
    }

    if (this.sceneSettings.selectedGlyph.isEditing) {
      const { layerGlyphs, flattenedPath, backgroundImageData } =
        this._prepareCopyOrCutLayers(undefined, false);

      await this._writeLayersToClipboard(
        null,
        layerGlyphs,
        flattenedPath,
        backgroundImageData
      );
    } else {
      const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
      const varGlyph = positionedGlyph.varGlyph.glyph;
      const backgroundImageData =
        await this.fontController.collectBackgroundImageData(varGlyph);
      const glyphController = positionedGlyph.glyph;
      await this._writeLayersToClipboard(
        varGlyph,
        [{ glyph: glyphController.instance }],
        glyphController.flattenedPath,
        backgroundImageData
      );
    }
  }

  async _writeLayersToClipboard(
    varGlyph,
    layerGlyphs,
    flattenedPath,
    backgroundImageData
  ) {
    if (!layerGlyphs?.length) {
      // nothing to do
      return;
    }

    let bounds = flattenedPath?.getControlBounds();
    if (!bounds) {
      bounds = { xMin: 0, yMin: 0, xMax: 0, yMax: 0 };
    }

    const svgString = pathToSVG(flattenedPath, bounds);
    const glyphName = this.sceneSettings.selectedGlyphName;
    const codePoints = this.fontController.glyphMap[glyphName] || [];
    const glifString = staticGlyphToGLIF(glyphName, layerGlyphs[0].glyph, codePoints);
    const jsonObject = varGlyph
      ? {
          type: "fontra-variable-glyph",
          data: {
            variableGlyph: varGlyph,
            codePoints: codePoints,
            sourceLocations: this.fontController.getSourceLocations(),
          },
        }
      : { type: "fontra-layer-glyphs", data: { layerGlyphs, glyphName, codePoints } };

    const buildJSONString = async () => {
      const resolvedImageData = await backgroundImageData;
      if (resolvedImageData && !isObjectEmpty(resolvedImageData)) {
        jsonObject.data.backgroundImageData = resolvedImageData;
      }
      return JSON.stringify(jsonObject);
    };

    const jsonStringPromise = buildJSONString();

    const mapping = {
      "svg": svgString,
      "glif": glifString,
      "fontra-json": jsonStringPromise,
    };

    const plainTextString =
      mapping[applicationSettingsController.model.clipboardFormat] || glifString;

    if (plainTextString == jsonStringPromise) {
      localStorage.removeItem("clipboardSelection.text-plain");
      localStorage.removeItem("clipboardSelection.fontra-json");
    } else {
      localStorage.setItem("clipboardSelection.text-plain", plainTextString);
      jsonStringPromise.then((jsonString) => {
        localStorage.setItem("clipboardSelection.fontra-json", jsonString);
      });
    }

    const clipboardObject = {
      "text/plain": plainTextString,
      "text/html": svgString,
      "image/svg+xml": svgString,
      "web image/svg+xml": svgString,
      "web fontra/json-clipboard": jsonStringPromise,
    };

    this._addBackgroundImageToClipboard(clipboardObject, backgroundImageData);

    writeToClipboard(clipboardObject).catch((error) =>
      console.error("error during clipboard write:", error)
    );
  }

  _addBackgroundImageToClipboard(clipboardObject, backgroundImageData) {
    if (
      this.sceneController.selection.size == 1 &&
      this.sceneController.selection.has("backgroundImage/0")
    ) {
      const imageDataURL = Object.values(backgroundImageData)[0];
      const { type } = parseDataURL(imageDataURL);
      clipboardObject[type] = fetch(Object.values(backgroundImageData)[0]).then(
        (response) => response.blob()
      );
    }
  }

  _prepareCopyOrCutLayers(varGlyph, doCut) {
    let varGlyphController;
    if (!varGlyph) {
      varGlyphController = this.sceneModel.getSelectedPositionedGlyph().varGlyph;
      varGlyph = varGlyphController.glyph;
    } else {
      varGlyphController = this.fontController.makeVariableGlyphController(varGlyph);
    }
    if (!varGlyph) {
      return;
    }

    const layerLocations = {};
    for (const source of varGlyph.sources) {
      if (!(source.layerName in layerLocations)) {
        layerLocations[source.layerName] = makeSparseLocation(
          source.location,
          varGlyphController.combinedAxes
        );
      }
    }

    const layerGlyphs = [];
    let flattenedPath;
    const backgroundImageData = {};

    for (const [layerName, layerGlyph] of Object.entries(
      this.sceneController.getEditingLayerFromGlyphLayers(varGlyph.layers)
    )) {
      const copyResult = this._prepareCopyOrCut(layerGlyph, doCut, !flattenedPath);
      if (!copyResult.instance) {
        return;
      }
      if (!flattenedPath) {
        flattenedPath = copyResult.flattenedPath;
      }
      layerGlyphs.push({
        layerName,
        location: layerLocations[layerName],
        glyph: copyResult.instance,
      });
      if (copyResult.instance.backgroundImage) {
        const imageIdentifier = copyResult.instance.backgroundImage.identifier;
        const bgImage = this.fontController.getBackgroundImageCached(imageIdentifier);
        if (bgImage) {
          backgroundImageData[imageIdentifier] = bgImage.src;
        }
      }
    }
    if (!layerGlyphs.length && !doCut) {
      const { instance, flattenedPath: instancePath } = this._prepareCopyOrCut(
        undefined,
        false,
        true
      );
      flattenedPath = instancePath;
      if (!instance) {
        return;
      }
      layerGlyphs.push({ glyph: instance });
    }
    return { layerGlyphs, flattenedPath, backgroundImageData };
  }

  _prepareCopyOrCut(editInstance, doCut = false, wantFlattenedPath = false) {
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    const glyphController = positionedGlyph?.glyph;
    if (!glyphController) {
      return {};
    }

    if (!editInstance) {
      editInstance = glyphController.instance;
    }

    if (!this.sceneController.selection.size) {
      // No selection, fall back to "all", unless doCut is true
      return doCut
        ? {}
        : {
            instance: editInstance,
            flattenedPath: wantFlattenedPath
              ? glyphController.flattenedPath
              : undefined,
          };
    }

    const {
      point: pointIndices,
      component: componentIndicesFromComponent,
      componentOrigin: componentIndicesFromOrigin,
      componentTCenter: componentTCenterSelection,
      anchor: anchorIndices,
      guideline: guidelineIndices,
      backgroundImage: backgroundImageIndices,
    } = parseSelection(this.sceneController.selection);

    const componentIndices = unionIndexSets(
      componentIndicesFromComponent,
      componentIndicesFromOrigin,
      componentTCenterSelection
    );

    let path;
    let components;
    let anchors;
    let guidelines;
    let backgroundImage;
    const flattenedPathList = wantFlattenedPath ? [] : undefined;
    if (pointIndices) {
      path = filterPathByPointIndices(editInstance.path, pointIndices, doCut);
      flattenedPathList?.push(path);
    }
    if (componentIndices) {
      flattenedPathList?.push(
        ...componentIndices.map((i) => glyphController.components[i].path)
      );
      components = componentIndices.map((i) => editInstance.components[i]);
      if (doCut) {
        for (const componentIndex of reversed(componentIndices)) {
          editInstance.components.splice(componentIndex, 1);
        }
      }
    }
    if (anchorIndices) {
      anchors = anchorIndices.map((i) => editInstance.anchors[i]);
      if (doCut) {
        for (const anchorIndex of reversed(anchorIndices)) {
          editInstance.anchors.splice(anchorIndex, 1);
        }
      }
    }
    if (guidelineIndices) {
      guidelines = guidelineIndices.map((i) => editInstance.guidelines[i]);
      if (doCut) {
        for (const guidelineIndex of reversed(guidelineIndices)) {
          editInstance.guidelines.splice(guidelineIndex, 1);
        }
      }
    }
    if (backgroundImageIndices) {
      backgroundImage = editInstance.backgroundImage;
      if (doCut) {
        // TODO: don't delete if bg images are locked
        // (even though we shouldn't be able to select them)
        editInstance.backgroundImage = undefined;
      }
    }
    const instance = StaticGlyph.fromObject({
      ...editInstance,
      path,
      components,
      anchors,
      guidelines,
      backgroundImage,
    });
    return {
      instance: instance,
      flattenedPath: wantFlattenedPath ? joinPaths(flattenedPathList) : undefined,
    };
  }

  canPaste() {
    return !!(
      this.sceneSettings.selectedGlyph &&
      !this.fontController.readOnly &&
      !this.sceneModel.isSelectedGlyphLocked()
    );
  }

  async doPaste() {
    if (!this.sceneSettings.selectedGlyph) {
      return;
    }

    let {
      pasteVarGlyph,
      pasteLayerGlyphs,
      sourceLocations,
      backgroundImageData,
      imageCrop,
    } = await this._unpackClipboard();
    if (imageCrop) {
      await this._pasteImageCrop(imageCrop);
      return;
    }
    if (!pasteVarGlyph && !pasteLayerGlyphs?.length) {
      await this._pasteClipboardImage();
      return;
    }

    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    const glyphName = positionedGlyph.glyphName;

    if (backgroundImageData && !isObjectEmpty(backgroundImageData)) {
      // Ensure background images are visible and not locked
      this.visualizationLayersSettings.model["fontra.background-image"] = true;
      this.sceneSettings.backgroundImagesAreLocked = false;
    }

    if (pasteVarGlyph && this.sceneSettings.selectedGlyph.isEditing) {
      const result = await runDialogWholeGlyphPaste();
      if (!result) {
        return;
      }
      if (result === PASTE_BEHAVIOR_ADD) {
        // We will paste an entire variable glyph onto the existing layers.
        // Build pasteLayerGlyphs from the glyph's sources.
        const varGlyphController =
          this.fontController.makeVariableGlyphController(pasteVarGlyph);
        const combinedAxes = varGlyphController.combinedAxes;
        pasteLayerGlyphs = pasteVarGlyph.sources.map((source) => {
          return {
            layerName: source.layerName,
            location: makeSparseLocation(source.location, combinedAxes),
            glyph: pasteVarGlyph.layers[source.layerName].glyph,
          };
        });
        // Sort so the default source comes first, as it is used as a fallback
        pasteLayerGlyphs.sort((a, b) =>
          !isObjectEmpty(a.location) && isObjectEmpty(b.location) ? 1 : -1
        );
        pasteVarGlyph = null;
      }
    } else if (!pasteVarGlyph && !this.sceneSettings.selectedGlyph.isEditing) {
      // We're pasting layers onto a glyph in select mode. Build a VariableGlyph
      // from the layers as good as we can.
      if (pasteLayerGlyphs.length === 1) {
        pasteVarGlyph = this.fontController.makeVariableGlyphFromSingleStaticGlyph(
          glyphName,
          pasteLayerGlyphs[0].glyph
        );
      } else {
        const layers = {};
        const sources = [];
        for (const { layerName, location, glyph } of pasteLayerGlyphs) {
          if (layerName) {
            layers[layerName] = { glyph };
            sources.push({ name: layerName, layerName, location: location || {} });
          }
        }
        pasteVarGlyph = VariableGlyph.fromObject({ layers, sources });
      }
      pasteLayerGlyphs = null;
    }

    if (pasteVarGlyph) {
      const {
        glyphs: adjustedGlyphs,
        backgroundImageData: adjustedBackgroundImageData,
      } = this.fontController.adjustVariableGlyphsFromClipboard(
        [pasteVarGlyph],
        sourceLocations || {},
        backgroundImageData
      );

      [pasteVarGlyph] = adjustedGlyphs;
      backgroundImageData = adjustedBackgroundImageData;

      if (positionedGlyph.isUndefined) {
        await this.fontController.newGlyph(
          glyphName,
          positionedGlyph.character?.codePointAt(0),
          pasteVarGlyph,
          null,
          translate('paste new glyph "%0"', glyphName)
        );
      } else {
        await this._pasteReplaceGlyph(pasteVarGlyph);
      }
      // Force event trigger for fontLocationSource, as the glyph's
      // source list may have changed
      this.sceneSettings.fontLocationSource = {
        ...this.sceneSettings.fontLocationSource,
      };
      this.sceneSettings.glyphLocation = { ...this.sceneSettings.glyphLocation };
    } else {
      const {
        glyphs: adjustedGlyphs,
        backgroundImageData: adjustedBackgroundImageData,
      } = this.fontController.adjustStaticGlyphsFromClipboard(
        pasteLayerGlyphs.map((layerInfo) => layerInfo.glyph),
        backgroundImageData
      );

      for (const i of range(pasteLayerGlyphs.length)) {
        pasteLayerGlyphs[i].glyph = adjustedGlyphs[i];
      }
      backgroundImageData = adjustedBackgroundImageData;

      await this._pasteLayerGlyphs(pasteLayerGlyphs);
    }

    await this.fontController.writeBackgroundImages(backgroundImageData);
  }

  async _unpackClipboard() {
    const acceptableClipboardTypes = [
      "web fontra/json-clipboard",
      "web image/svg+xml",
      "image/svg+xml",
      "text/plain",
    ];

    const clipboardString = await readFromClipboard(acceptableClipboardTypes);

    if (!clipboardString) {
      return {};
    }

    let jsonString = clipboardString.startsWith("{") ? clipboardString : null;

    if (
      !jsonString &&
      clipboardString === localStorage.getItem("clipboardSelection.text-plain")
    ) {
      jsonString = localStorage.getItem("clipboardSelection.fontra-json");
    }

    let pasteLayerGlyphs;
    let pasteVarGlyph;
    let sourceLocations;
    let backgroundImageData;

    if (jsonString) {
      try {
        const clipboardObject = JSON.parse(jsonString);
        if (clipboardObject.type === CROP_CLIPBOARD_TYPE) {
          return { imageCrop: clipboardObject.data };
        }
        if (clipboardObject.type === "fontra-layer-glyphs") {
          pasteLayerGlyphs = clipboardObject.data.layerGlyphs?.map((layer) => {
            return {
              layerName: layer.layerName,
              location: layer.location,
              glyph: StaticGlyph.fromObject(layer.glyph),
            };
          });
          backgroundImageData = clipboardObject.data.backgroundImageData;
        } else if (clipboardObject.type === "fontra-variable-glyph") {
          pasteVarGlyph = VariableGlyph.fromObject(clipboardObject.data.variableGlyph);
          sourceLocations = clipboardObject.data.sourceLocations;
          backgroundImageData = clipboardObject.data.backgroundImageData;
        } else if (clipboardObject.type === "fontra-glyph-array") {
          pasteVarGlyph = VariableGlyph.fromObject(
            clipboardObject.data.glyphs[0].variableGlyph
          );
          sourceLocations = clipboardObject.data.sourceLocations;
          backgroundImageData = clipboardObject.data.backgroundImageData;
        }
      } catch (error) {
        console.log("couldn't paste from JSON:", error.toString());
      }
    } else {
      const glyph = await Backend.parseClipboard(clipboardString);
      if (glyph) {
        pasteLayerGlyphs = [{ glyph }];
      }
    }
    return { pasteVarGlyph, pasteLayerGlyphs, sourceLocations, backgroundImageData };
  }

  async _pasteClipboardImage() {
    if (!this.canPlaceBackgroundImage()) {
      return;
    }

    const imageBlob = await readFromClipboard(["image/png", "image/jpeg"], false);

    if (!imageBlob) {
      return;
    }

    await this._placeBackgroundImage(await readFileOrBlobAsDataURL(imageBlob));
  }

  _showBackgroundImages() {
    // Ensure background images are visible and not locked
    this.visualizationLayersSettings.model["fontra.background-image"] = true;
    this.sceneSettings.backgroundImagesAreLocked = false;
  }

  // A crop that was copied on the Images page. It gets the size of the letter, and
  // replaces nothing but the background image, also if the glyph isn't being edited.
  async _pasteImageCrop(imageCrop) {
    if (!this.fontController.backendInfo.features["background-image"]) {
      return;
    }
    const { isEditing } = this.sceneSettings.selectedGlyph;
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    const { glyphName, character, isUndefined } = positionedGlyph;
    if (isEditing && !positionedGlyph.glyph.canEdit) {
      this.sceneController._dispatchEvent("glyphEditLocationNotAtSource");
      return;
    }
    this._showBackgroundImages();

    const identifier = crypto.randomUUID();
    await this.fontController.putBackgroundImageData(identifier, imageCrop.dataURL);
    const makeBackgroundImage = (glyph, layerName) =>
      makePastedCrop(this.fontController, imageCrop, {
        identifier,
        character:
          character ||
          getCharFromCodePoint(this.fontController.glyphMap[glyphName]?.[0]),
        sourceIdentifier: glyph.sources.find((source) => source.layerName === layerName)
          ?.locationBase,
        xAdvance: glyph.layers[layerName].glyph.xAdvance ?? 0,
      });

    if (isUndefined) {
      const glyph = this.fontController.makeVariableGlyphFromSingleStaticGlyph(
        glyphName,
        StaticGlyph.fromObject({ xAdvance: this.fontController.unitsPerEm / 2 })
      );
      const { layerName } = glyph.sources[0];
      glyph.layers[layerName].glyph.backgroundImage = makeBackgroundImage(
        glyph,
        layerName
      );
      await this.fontController.newGlyph(
        glyphName,
        character?.codePointAt(0),
        glyph,
        null,
        `paste new glyph "${glyphName}"`
      );
    } else {
      await this.sceneController.editGlyphAndRecordChanges(
        (glyph) => {
          const layerNames = isEditing
            ? Object.keys(
                this.sceneController.getEditingLayerFromGlyphLayers(glyph.layers)
              )
            : [positionedGlyph.glyph.layerName ?? glyph.sources[0].layerName];
          for (const layerName of layerNames) {
            glyph.layers[layerName].glyph.backgroundImage = makeBackgroundImage(
              glyph,
              layerName
            );
          }
          if (isEditing) {
            this.sceneController.selection = new Set(["backgroundImage/0"]);
          }
          return translate("action.paste");
        },
        undefined,
        isEditing
      );
    }
    await rememberCropUse(this.fontController, imageCrop.link, glyphName);
    this.canvasController.requestUpdate();
  }

  _getSelectedBackgroundImage() {
    return this.sceneModel.getSelectedPositionedGlyph()?.glyph?.instance
      ?.backgroundImage;
  }

  canCropBackgroundImage() {
    return (
      canStoreSourceImages(this.fontController) &&
      this.canEditGlyph() &&
      !!this._getSelectedBackgroundImage()
    );
  }

  // Go to the Images page, with the crop that this image was made from. An image that
  // didn't come from there gets a crop of all of it.
  async cropBackgroundImage() {
    const backgroundImage = this._getSelectedBackgroundImage();
    let selection = findLinkedCrop(this.fontController, backgroundImage);
    if (!selection) {
      const imported = await loaderSpinner(
        importBackgroundImage(
          this.fontController,
          this.sceneSettings.selectedGlyphName,
          backgroundImage.identifier
        )
      );
      if (!imported) {
        return;
      }
      const { identifier } = backgroundImage;
      await this.sceneController.editGlyphAndRecordChanges((glyph) => {
        for (const layer of Object.values(glyph.layers)) {
          const image = layer.glyph.backgroundImage;
          if (image?.identifier === identifier) {
            layer.glyph.backgroundImage = linkBackgroundImage(image, imported.link);
          }
        }
        return translate("action.glyph.crop-background-image");
      });
      selection = imported.selection;
    }
    openImagesPage(this.projectIdentifier, selection);
  }

  async _placeBackgroundImage(dataURL) {
    this._showBackgroundImages();

    const imageIdentifiers = [];

    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        const imageIdentifier = crypto.randomUUID();
        layerGlyph.backgroundImage = {
          identifier: imageIdentifier,
          transformation: getDecomposedIdentity(),
          opacity: 1.0,
        };
        imageIdentifiers.push(imageIdentifier);
      }
      this.sceneController.selection = new Set(["backgroundImage/0"]);
      return translate("place background image"); // TODO: translate
    });

    for (const imageIdentifier of imageIdentifiers) {
      await this.fontController.putBackgroundImageData(imageIdentifier, dataURL);
    }
    // Writing the background image data does not cause a refresh
    this.canvasController.requestUpdate();
  }

  async addBackgroundImageFromFileSystem() {
    const file = await pickFile([".png", ".jpeg", ".jpg"]);
    if (!file) {
      // User cancelled
      return;
    }

    await this._placeBackgroundImage(await readFileOrBlobAsDataURL(file));
  }

  async _pasteReplaceGlyph(varGlyph) {
    await this.sceneController.editGlyphAndRecordChanges(
      (glyph) => {
        for (const [property, value] of Object.entries(varGlyph)) {
          if (property !== "name") {
            glyph[property] = value;
          }
        }
        return "Paste";
      },
      undefined,
      false
    );
  }

  async _pasteLayerGlyphs(pasteLayerGlyphs) {
    const defaultPasteGlyph = pasteLayerGlyphs[0].glyph;
    const pasteLayerGlyphsByLayerName = Object.fromEntries(
      pasteLayerGlyphs.map((layer) => [layer.layerName, layer.glyph])
    );

    const pasteLayerGlyphsByLocationString = Object.fromEntries(
      pasteLayerGlyphs
        .filter((layer) => layer.location)
        .map((layer) => [locationToString(layer.location), layer.glyph])
    );

    const varGlyphController =
      await this.sceneModel.getSelectedVariableGlyphController();
    const locationStringsBySourceLayerName = Object.fromEntries(
      varGlyphController.sources.map((source) => [
        source.layerName,
        locationToString(
          makeSparseLocation(source.location, varGlyphController.combinedAxes)
        ),
      ])
    );

    await this.sceneController.editGlyphAndRecordChanges(
      (glyph) => {
        const editLayerGlyphs = this.sceneController.getEditingLayerFromGlyphLayers(
          glyph.layers
        );
        const firstLayerGlyph = Object.values(editLayerGlyphs)[0];

        const selection = new Set();
        for (const pointIndex of range(defaultPasteGlyph.path.numPoints)) {
          const pointType =
            defaultPasteGlyph.path.pointTypes[pointIndex] &
            VarPackedPath.POINT_TYPE_MASK;
          if (pointType === VarPackedPath.ON_CURVE) {
            selection.add(`point/${pointIndex + firstLayerGlyph.path.numPoints}`);
          }
        }
        for (const componentIndex of range(
          firstLayerGlyph.components.length,
          firstLayerGlyph.components.length + defaultPasteGlyph.components.length
        )) {
          selection.add(`component/${componentIndex}`);
        }

        for (const anchorIndex of range(
          firstLayerGlyph.anchors.length,
          firstLayerGlyph.anchors.length + defaultPasteGlyph.anchors.length
        )) {
          selection.add(`anchor/${anchorIndex}`);
        }

        for (const guidelineIndex of range(
          firstLayerGlyph.guidelines.length,
          firstLayerGlyph.guidelines.length + defaultPasteGlyph.guidelines.length
        )) {
          selection.add(`guideline/${guidelineIndex}`);
        }

        for (const [layerName, layerGlyph] of Object.entries(editLayerGlyphs)) {
          const pasteGlyph =
            pasteLayerGlyphsByLayerName[layerName] ||
            pasteLayerGlyphsByLocationString[
              locationStringsBySourceLayerName[layerName]
            ] ||
            defaultPasteGlyph;
          layerGlyph.path.appendPath(pasteGlyph.path);
          layerGlyph.components.push(...pasteGlyph.components.map(copyComponent));
          layerGlyph.anchors.push(...pasteGlyph.anchors.map(deepCopyObject));
          layerGlyph.guidelines.push(...pasteGlyph.guidelines.map(deepCopyObject));
          if (pasteGlyph.backgroundImage) {
            layerGlyph.backgroundImage = pasteGlyph.backgroundImage;
            if (!this.sceneSettings.backgroundImagesAreLocked) {
              selection.add("backgroundImage/0");
            }
          }
        }
        this.sceneController.selection = selection;
        return "Paste";
      },
      undefined,
      true
    );
  }

  getDeleteLabel() {
    return translate(
      this.sceneSettings.selectedGlyph
        ? this.sceneSettings.selectedGlyph?.isEditing
          ? "action.delete-selection"
          : "action.delete-glyph"
        : "action.delete"
    );
  }

  canDelete() {
    if (this.fontController.readOnly || this.sceneModel.isSelectedGlyphLocked()) {
      return false;
    }
    return (
      (this.sceneSettings.selectedGlyph &&
        !this.sceneSettings.selectedGlyph.isEditing) ||
      (this.sceneSettings.selectedGlyph?.isEditing &&
        this.sceneController.selection.size > 0)
    );
  }

  async doDelete(event) {
    if (
      this.sceneSettings.selectedGlyph &&
      !this.sceneSettings.selectedGlyph.isEditing
    ) {
      await this._deleteCurrentGlyph(event);
    } else {
      await this._deleteSelection(event);
    }
  }

  async _deleteCurrentGlyph(event) {
    const glyphName = this.sceneSettings.selectedGlyphName;
    const result = await dialog(
      translate("dialog.delete-current-glyph.title", glyphName),
      "",
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        {
          title: translate("action.delete-glyph"),
          isDefaultButton: true,
          resultValue: "ok",
        },
      ]
    );
    if (!result) {
      return;
    }
    this.fontController.deleteGlyph(glyphName);
  }

  async _deleteSelection(event) {
    const {
      point: pointSelection,
      component: componentSelection,
      anchor: anchorSelection,
      guideline: guidelineSelection,
      backgroundImage: backgroundImageSelection,
      //fontGuideline: fontGuidelineSelection,
    } = parseSelection(this.sceneController.selection);
    // TODO: Font Guidelines
    // if (fontGuidelineSelection) {
    //   for (const guidelineIndex of reversed(fontGuidelineSelection)) {
    //     XXX
    //   }
    // }
    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        if (event.altKey) {
          // Behave like "cut", but don't put anything on the clipboard
          this._prepareCopyOrCut(layerGlyph, true, false);
        } else {
          if (pointSelection) {
            deleteSelectedPoints(layerGlyph.path, pointSelection);
          }
          if (componentSelection) {
            for (const componentIndex of reversed(componentSelection)) {
              layerGlyph.components.splice(componentIndex, 1);
            }
          }
          if (anchorSelection) {
            for (const anchorIndex of reversed(anchorSelection)) {
              layerGlyph.anchors.splice(anchorIndex, 1);
            }
          }
          if (guidelineSelection) {
            for (const guidelineIndex of reversed(guidelineSelection)) {
              const guideline = layerGlyph.guidelines[guidelineIndex];
              if (guideline.locked) {
                // don't delete locked guidelines
                continue;
              }
              layerGlyph.guidelines.splice(guidelineIndex, 1);
            }
          }
          if (backgroundImageSelection) {
            // TODO: don't delete if bg images are locked
            // (even though we shouldn't be able to select them)
            layerGlyph.backgroundImage = undefined;
          }
        }
      }
      this.sceneController.selection = new Set();
      return translate("action.delete-selection");
    });
  }

  async doAddComponent() {
    const glyphName = this.sceneController.getSelectedGlyphName();

    const componentGlyphName = await this.runGlyphSearchDialog(
      translate("action.add-component"),
      translate("dialog.add"),
      true,
      this.sceneController.getSelectedGlyphName()
    );

    if (!componentGlyphName) {
      return;
    }

    const baseGlyph = await this.fontController.getGlyph(componentGlyphName);

    const nestedComponentNames = await baseGlyph.getGlyphDependenciesDeep();
    if (nestedComponentNames.has(glyphName)) {
      await message(
        translate("dialog.cant-add-component.title", componentGlyphName),
        translate("dialog.cant-add-component.content-2")
      );
      return;
    }

    const location = Object.fromEntries(
      baseGlyph.glyph.axes.map((axis) => [axis.name, axis.defaultValue])
    );
    const newComponent = {
      name: componentGlyphName,
      transformation: getDecomposedIdentity(),
      location: location,
    };

    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        layerGlyph.components.push(copyComponent(newComponent));
      }
      const instance = this.sceneModel.getSelectedPositionedGlyph().glyph.instance;
      const newComponentIndex = instance.components.length - 1;
      this.sceneController.selection = new Set([`component/${newComponentIndex}`]);
      return translate("action.add-component");
    });
  }

  async doComponentFromSelection() {
    const glyphName = this.sceneController.getSelectedGlyphName();
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    const instance = positionedGlyph?.glyph.instance;
    const contourIndices = instance?.path
      ? getSelectedContourIndices(instance.path, this.sceneController.selection)
      : [];
    if (!contourIndices.length) {
      await message(
        translate("dialog.component-from-selection.title"),
        translate("dialog.component-from-selection.no-selection")
      );
      return;
    }

    const varGlyphController =
      await this.sceneModel.getSelectedVariableGlyphController();
    if (!varGlyphController) {
      return;
    }
    const varGlyph = varGlyphController.glyph;

    let defaultName = `_part.${glyphName}`;
    let counter = 2;
    while (this.fontController.glyphMap[defaultName]) {
      defaultName = `_part.${glyphName}.${counter++}`;
    }

    const partName = await askString(
      translate("dialog.component-from-selection.title"),
      defaultName
    );
    if (!partName) {
      return;
    }
    if (!/^_(part|corner|smart)\./.test(partName)) {
      await message(
        translate("dialog.component-from-selection.title"),
        translate("dialog.component-from-selection.invalid-name")
      );
      return;
    }
    if (this.fontController.glyphMap[partName]) {
      await message(
        translate("dialog.component-from-selection.title"),
        translate("dialog.component-from-selection.exists", partName)
      );
      return;
    }

    // Build the part glyph from the selected contours, layer by layer, so the
    // part is a variable glyph with the same masters as the source.
    const sortedIndices = [...contourIndices].sort((a, b) => a - b);
    const layers = {};
    for (const [layerName, layer] of Object.entries(varGlyph.layers)) {
      const path = layer.glyph.path;
      if (!path || sortedIndices.some((i) => i >= path.contourInfo.length)) {
        continue;
      }
      const partPath = new VarPackedPath();
      for (const contourIndex of sortedIndices) {
        partPath.appendContour(path.getContour(contourIndex));
      }
      layers[layerName] = {
        glyph: {
          xAdvance: 0,
          path: {
            coordinates: partPath.coordinates,
            pointTypes: partPath.pointTypes,
            contourInfo: partPath.contourInfo,
          },
        },
      };
    }
    if (!Object.keys(layers).length) {
      return;
    }
    const sources = varGlyph.sources
      .filter((source) => layers[source.layerName])
      .map((source) => ({
        name: source.name,
        layerName: source.layerName,
        location: { ...source.location },
        locationBase: source.locationBase,
        inactive: source.inactive,
      }));

    await this.fontController.newGlyph(
      partName,
      null,
      {
        name: partName,
        axes: varGlyph.axes.map((axis) => ({ ...axis })),
        sources,
        layers,
        customData: {},
      },
      null,
      translate("action.component-from-selection")
    );

    const location = Object.fromEntries(
      varGlyph.axes.map((axis) => [axis.name, axis.defaultValue])
    );
    const newComponent = {
      name: partName,
      transformation: getDecomposedIdentity(),
      location,
    };

    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        for (const contourIndex of [...sortedIndices].reverse()) {
          if (contourIndex < layerGlyph.path.contourInfo.length) {
            layerGlyph.path.deleteContour(contourIndex);
          }
        }
        layerGlyph.components.push(copyComponent(newComponent));
      }
      const newInstance = this.sceneModel.getSelectedPositionedGlyph().glyph.instance;
      this.sceneController.selection = new Set([
        `component/${newInstance.components.length - 1}`,
      ]);
      return translate("action.component-from-selection");
    });

    await message(
      translate("dialog.component-from-selection.title"),
      translate("dialog.component-from-selection.done", partName, sortedIndices.length)
    );
  }

  async doAddAnchor() {
    const point = this.sceneController.selectedGlyphPoint(this.currentPointerPosition);
    const { anchor: tempAnchor } = await this.doAddEditAnchorDialog(undefined, point);
    if (!tempAnchor) {
      return;
    }

    const newAnchor = {
      name: tempAnchor.name ? tempAnchor.name : "anchorName",
      x: !isNaN(tempAnchor.x) ? tempAnchor.x : Math.round(point.x),
      y: !isNaN(tempAnchor.y) ? tempAnchor.y : Math.round(point.y),
    };
    const instance = this.sceneModel.getSelectedPositionedGlyph().glyph.instance;
    const relativeScaleX = instance.xAdvance ? point.x / instance.xAdvance : null;

    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        if (isNaN(tempAnchor.x) && relativeScaleX != null) {
          newAnchor.x = Math.round(layerGlyph.xAdvance * relativeScaleX);
        }
        layerGlyph.anchors.push({ ...newAnchor });
      }
      const newAnchorIndex = instance.anchors.length - 1;
      this.sceneController.selection = new Set([`anchor/${newAnchorIndex}`]);
      return translate("action.add-anchor");
    });
  }

  async doAddEditAnchorDialog(anchor = undefined, point = undefined) {
    const titleDialog = translate(anchor ? "action.edit-anchor" : "action.add-anchor");
    const defaultButton = translate(anchor ? "dialog.edit" : "dialog.add");
    if (!anchor && !point) {
      // Need at least one of the two
      return {};
    }

    const instance = this.sceneModel.getSelectedPositionedGlyph().glyph.instance;

    const validateInput = () => {
      const warnings = [];
      const editedAnchorName =
        nameController.model.anchorName || nameController.model.suggestedAnchorName;
      if (!editedAnchorName.length) {
        warnings.push(`⚠️ ${translate("warning.name-must-not-be-empty")}`);
      }
      if (!(
        nameController.model.anchorName ||
        nameController.model.anchorX ||
        nameController.model.anchorY
      )) {
        warnings.push("");
      }
      for (const n of ["X", "Y"]) {
        const value = nameController.model[`anchor${n}`];
        if (isNaN(value)) {
          if (value !== undefined) {
            warnings.push(`⚠️ ${translate("warning.must-be-number", n.toLowerCase())}`);
          }
        }
      }
      if (
        editedAnchorName !== anchor?.name &&
        instance.anchors.some((anchor) => anchor.name === editedAnchorName)
      ) {
        warnings.push(`⚠️ ${translate("warning.name-must-be-unique")}`);
      }
      warningElement.innerText = warnings.length ? warnings.join("\n") : "";
      dialog.defaultButton.classList.toggle("disabled", warnings.length);
    };

    const anchorNameDefault = anchor ? anchor.name : "anchorName";
    const nameController = new ObservableController({
      anchorName: anchorNameDefault,
      anchorX: undefined,
      anchorY: undefined,
      suggestedAnchorName: anchorNameDefault,
      suggestedAnchorX: anchor ? anchor.x : Math.round(point.x),
      suggestedAnchorY: anchor ? anchor.y : Math.round(point.y),
    });

    nameController.addKeyListener("anchorName", (event) => {
      validateInput();
    });
    nameController.addKeyListener("anchorX", (event) => {
      validateInput();
    });
    nameController.addKeyListener("anchorY", (event) => {
      validateInput();
    });

    const disable =
      nameController.model.anchorName ||
      nameController.model.anchorX ||
      nameController.model.anchorY
        ? false
        : true;
    const { contentElement, warningElement } =
      this._anchorPropertiesContentElement(nameController);

    const dialog = await dialogSetup(titleDialog, null, [
      { title: translate("dialog.cancel"), isCancelButton: true },
      { title: defaultButton, isDefaultButton: true, disabled: disable },
    ]);

    dialog.setContent(contentElement);

    setTimeout(() => {
      const inputNameElement = contentElement.querySelector("#anchor-name-text-input");
      inputNameElement.focus();
      inputNameElement.select();
    }, 0);

    validateInput();

    if (!(await dialog.run())) {
      // User cancelled
      return {};
    }

    const newAnchor = {
      name: nameController.model.anchorName,
      x: Number(nameController.model.anchorX),
      y: Number(nameController.model.anchorY),
    };

    return { anchor: newAnchor };
  }

  _anchorPropertiesContentElement(controller) {
    const warningElement = html.div({
      id: "warning-text-anchor-name",
      style: `grid-column: 1 / -1; min-height: 1.5em;`,
    });
    const contentElement = html.div(
      {
        style: `overflow: hidden;
          white-space: nowrap;
          display: grid;
          gap: 0.5em;
          grid-template-columns: auto auto;
          align-items: center;
          height: 100%;
          min-height: 0;
        `,
      },
      [
        ...labeledTextInput(translate("anchor.labels.name"), controller, "anchorName", {
          placeholderKey: "suggestedAnchorName",
          id: "anchor-name-text-input",
        }),
        ...labeledTextInput("x", controller, "anchorX", {
          placeholderKey: "suggestedAnchorX",
        }),
        ...labeledTextInput("y", controller, "anchorY", {
          placeholderKey: "suggestedAnchorY",
        }),
        html.br(),
        warningElement,
      ]
    );
    return { contentElement, warningElement };
  }

  selectionHasLockedGuidelines() {
    const {
      guideline: guidelineSelection,
      //fontGuideline: fontGuidelineSelection,
    } = parseSelection(this.sceneController.selection);

    const instance = this.sceneModel.getSelectedPositionedGlyph()?.glyph.instance;
    if (guidelineSelection?.some((index) => instance.guidelines[index]?.locked)) {
      return true;
    }

    // TODO: Font Guidelines
    // check if any of the selected guidelines are locked

    return false;
  }

  getLockGuidelineLabel(hasLockedGuidelines) {
    const {
      guideline: guidelineSelection,
      //fontGuideline: fontGuidelineSelection,
    } = parseSelection(this.sceneController.selection);
    const numGuidelines = guidelineSelection?.length || 0;
    // + (fontGuidelineSelection?.length || 0);

    return translatePlural(
      hasLockedGuidelines ? "action.unlock-guideline" : "action.lock-guideline",
      numGuidelines
    );
  }

  canLockGuideline() {
    if (this.fontController.readOnly || this.sceneModel.isSelectedGlyphLocked()) {
      return false;
    }
    const {
      guideline: guidelineSelection,
      //fontGuideline: fontGuidelineSelection,
    } = parseSelection(this.sceneController.selection);
    const numGuidelines = guidelineSelection?.length || 0;
    // + (fontGuidelineSelection?.length || 0);

    return numGuidelines;
  }

  async doLockGuideline(locking = false) {
    const {
      guideline: guidelineSelection,
      //fontGuideline: fontGuidelineSelection,
    } = parseSelection(this.sceneController.selection);

    // Lock glyph guidelines
    if (guidelineSelection) {
      await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
        for (const layerGlyph of Object.values(layerGlyphs)) {
          for (const guidelineIndex of guidelineSelection) {
            const guideline = layerGlyph.guidelines[guidelineIndex];
            if (!guideline) {
              continue;
            }
            guideline.locked = locking;
          }
        }
        return translatePlural(
          locking ? "action.unlock-guideline" : "action.lock-guideline",
          guidelineSelection.length
        );
      });
    }
    // TODO: Font Guidelines locking
    // Lock font guidelines
    // if (fontGuidelineSelection) {
    //   XXX
    // }
  }

  // TODO: We may want to make a more general code for adding and editing
  // so we can handle both anchors and guidelines with the same code
  // Guidelines

  async doAddGuideline(global = false) {
    this.visualizationLayersSettings.model["fontra.guidelines"] = true;
    const point = this.sceneController.selectedGlyphPoint(this.currentPointerPosition);
    const { guideline: tempGuideline } = await this.doAddEditGuidelineDialog(
      undefined,
      point,
      global
    );
    if (!tempGuideline) {
      return;
    }

    const newGuideline = {
      x: !isNaN(tempGuideline.x) ? tempGuideline.x : Math.round(point.x),
      y: !isNaN(tempGuideline.y) ? tempGuideline.y : Math.round(point.y),
      angle: !isNaN(tempGuideline.angle) ? tempGuideline.angle : 0,
      locked: tempGuideline.locked !== undefined ? tempGuideline.locked : false,
    };
    if (tempGuideline.name) {
      newGuideline.name = tempGuideline.name;
    }

    if (!global) {
      const instance = this.sceneModel.getSelectedPositionedGlyph().glyph.instance;
      await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
        for (const layerGlyph of Object.values(layerGlyphs)) {
          layerGlyph.guidelines.push({ ...newGuideline });
        }
        const newGuidelineIndex = instance.guidelines.length - 1;
        this.sceneController.selection = new Set([`guideline/${newGuidelineIndex}`]);
        return translate("action.add-guideline");
      });
    }
    // TODO: Font Guidelines
  }

  async doAddEditGuidelineDialog(
    guideline = undefined,
    point = undefined,
    global = false
  ) {
    const titleDialog = translate(
      guideline ? "action.edit-guideline" : "action.add-guideline"
    );
    const defaultButton = translate(guideline ? "dialog.edit" : "dialog.add");
    if (!guideline && !point) {
      // Need at least one of the two
      return {};
    }

    const instance = this.sceneModel.getSelectedPositionedGlyph().glyph.instance;

    const validateInput = () => {
      const warnings = [];
      const editedGuidelineName =
        nameController.model.guidelineName ||
        nameController.model.suggestedGuidelineName;
      for (const n of ["X", "Y", "Angle"]) {
        const value = nameController.model[`guideline${n}`];
        if (isNaN(value)) {
          if (value !== undefined) {
            warnings.push(`⚠️ ${translate("warning.must-be-number", n.toLowerCase())}`);
          }
        }
      }
      if (
        editedGuidelineName &&
        editedGuidelineName !== guideline?.name &&
        instance.guidelines.some(
          (guideline) => guideline.name === editedGuidelineName.trim()
        )
      ) {
        warnings.push(`⚠️ ${translate("warning.name-must-be-unique")}`);
      }
      warningElement.innerText = warnings.length ? warnings.join("\n") : "";
      dialog.defaultButton.classList.toggle("disabled", warnings.length);
    };

    const nameController = new ObservableController({
      guidelineName: guideline ? guideline.name : undefined,
      guidelineX: guideline ? guideline.x : Math.round(point.x),
      guidelineY: guideline ? guideline.y : Math.round(point.y),
      guidelineAngle: guideline ? guideline.angle : 0,
      guidelineLocked: guideline ? guideline.locked : false,
    });

    nameController.addKeyListener("guidelineName", (event) => {
      validateInput();
    });
    nameController.addKeyListener("guidelineX", (event) => {
      validateInput();
    });
    nameController.addKeyListener("guidelineY", (event) => {
      validateInput();
    });
    nameController.addKeyListener("guidelineAngle", (event) => {
      validateInput();
    });
    nameController.addKeyListener("guidelineLocked", (event) => {
      validateInput();
    });

    const disable =
      nameController.model.guidelineName ||
      nameController.model.guidelineX ||
      nameController.model.guidelineY ||
      nameController.model.guidelineAngle
        ? false
        : true;
    const { contentElement, warningElement } =
      this._guidelinePropertiesContentElement(nameController);
    const dialog = await dialogSetup(titleDialog, null, [
      { title: translate("dialog.cancel"), isCancelButton: true },
      { title: defaultButton, isDefaultButton: true, disabled: disable },
    ]);

    dialog.setContent(contentElement);

    setTimeout(
      () => contentElement.querySelector("#guideline-name-text-input")?.focus(),
      0
    );

    validateInput();

    if (!(await dialog.run())) {
      // User cancelled
      return {};
    }

    const newGuideline = {
      name: nameController.model.guidelineName
        ? nameController.model.guidelineName.trim()
        : undefined,
      x: Number(nameController.model.guidelineX),
      y: Number(nameController.model.guidelineY),
      angle: Number(nameController.model.guidelineAngle),
      locked: nameController.model.guidelineLocked,
    };

    return { guideline: newGuideline };
  }

  _guidelinePropertiesContentElement(controller) {
    const warningElement = html.div({
      id: "warning-text-guideline-name",
      style: `grid-column: 1 / -1; min-height: 1.5em;`,
    });
    const contentElement = html.div(
      {
        style: `overflow: hidden;
          white-space: nowrap;
          display: grid;
          gap: 0.5em;
          grid-template-columns: auto auto;
          align-items: center;
          height: 100%;
          min-height: 0;
        `,
      },
      [
        ...labeledTextInput(
          translate("guideline.labels.name"),
          controller,
          "guidelineName",
          {
            id: "guideline-name-text-input",
          }
        ),
        ...labeledTextInput("x", controller, "guidelineX", {}),
        ...labeledTextInput("y", controller, "guidelineY", {}),
        ...labeledTextInput(
          translate("guideline.labels.angle"),
          controller,
          "guidelineAngle",
          {}
        ),
        html.div(),
        labeledCheckbox(
          translate("guideline.labels.locked"),
          controller,
          "guidelineLocked",
          {}
        ),
        html.br(),
        warningElement,
      ]
    );
    return { contentElement, warningElement };
  }

  async doAddGuidelineBetweenPoints(global = false) {
    // this function can only be called when exactly 2 points are selected

    this.visualizationLayersSettings.model["fontra.guidelines"] = true;
    const {
      point: pointSelection,
      anchor: anchorSelection,
      guideline: guidelineSelection,
    } = parseSelection(this.sceneController.selection);

    const glyph = this.sceneModel.getSelectedPositionedGlyph().glyph;

    const points = [];

    points.push(...(pointSelection?.map((index) => glyph.path.getPoint(index)) || []));
    points.push(...(anchorSelection?.map((index) => glyph.anchors[index]) || []));
    points.push(...(guidelineSelection?.map((index) => glyph.guidelines[index]) || []));

    const [pointA, pointB] = points;
    if (!pointA || !pointB) {
      return;
    }

    const delta = subVectors(pointB, pointA);

    const angle = ((Math.atan2(delta.y, delta.x) * 180) / Math.PI + 360) % 360;

    const newGuideline = {
      x: pointA.x,
      y: pointA.y,
      angle: angle,
      locked: false,
    };

    if (!global) {
      const instance = this.sceneModel.getSelectedPositionedGlyph().glyph.instance;
      await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
        for (const layerGlyph of Object.values(layerGlyphs)) {
          layerGlyph.guidelines.push({ ...newGuideline });
        }
        const newGuidelineIndex = instance.guidelines.length - 1;
        this.sceneController.selection = new Set([`guideline/${newGuidelineIndex}`]);
        return translate("action.add-guideline");
      });
    }
  }

  doSelectAllNone(selectNone) {
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();

    if (!positionedGlyph || !this.sceneSettings.selectedGlyph?.isEditing) {
      return;
    }

    if (selectNone) {
      this.sceneController.selection = new Set();
      return;
    }

    let {
      point: pointIndices,
      component: componentIndices,
      anchor: anchorIndices,
      guideline: guidelineIndices,
      //fontGuideline: fontGuidelineIndices,
    } = parseSelection(this.sceneController.selection);
    pointIndices = pointIndices || [];
    componentIndices = componentIndices || [];
    anchorIndices = anchorIndices || [];
    guidelineIndices = guidelineIndices || [];
    //fontGuidelineIndices = fontGuidelineIndices || [];

    let selectObjects = false;
    let selectAnchors = false;
    let selectGuidelines = false;

    const instance = positionedGlyph.glyph.instance;
    const hasObjects =
      instance.components.length > 0 || instance.path.pointTypes.length > 0;
    const hasAnchors = instance.anchors.length > 0;
    const hasGuidelines = instance.guidelines.length > 0;

    const glyphPath = positionedGlyph.glyph.path;
    let onCurvePoints = [];
    for (const [pointIndex, pointType] of enumerate(glyphPath.pointTypes)) {
      if ((pointType & VarPackedPath.POINT_TYPE_MASK) === VarPackedPath.ON_CURVE) {
        onCurvePoints.push(pointIndex);
      }
    }

    const allOnCurvePointsSelected = isSuperset(new Set(pointIndices), onCurvePoints);
    if (
      (!allOnCurvePointsSelected ||
        componentIndices.length < instance.components.length) &&
      !anchorIndices.length &&
      !guidelineIndices.length
      //&& !fontGuidelineIndices.length
    ) {
      if (hasObjects) {
        selectObjects = true;
      } else if (hasAnchors) {
        selectAnchors = true;
      } else if (hasGuidelines) {
        selectGuidelines = true;
      }
    }

    if (
      allOnCurvePointsSelected &&
      componentIndices.length == instance.components.length &&
      !anchorIndices.length &&
      !guidelineIndices.length
      //&& !fontGuidelineIndices.length
    ) {
      if (hasAnchors) {
        selectObjects = true;
        selectAnchors = true;
      } else if (hasGuidelines) {
        selectGuidelines = true;
      }
    }

    if (
      (pointIndices.length || componentIndices.length) &&
      anchorIndices.length &&
      !guidelineIndices.length
      //&& !fontGuidelineIndices.length
    ) {
      if (hasAnchors) {
        selectAnchors = true;
      }
    }

    if (
      !pointIndices.length &&
      !componentIndices.length &&
      anchorIndices.length &&
      !guidelineIndices.length
      //&& !fontGuidelineIndices.length
    ) {
      if (hasGuidelines) {
        selectGuidelines = true;
      }
    }

    let newSelection = new Set();

    if (selectObjects) {
      for (const pointIndex of onCurvePoints) {
        newSelection.add(`point/${pointIndex}`);
      }
      for (const componentIndex of range(positionedGlyph.glyph.components.length)) {
        newSelection.add(`component/${componentIndex}`);
      }
      if (
        !this.sceneSettings.backgroundImagesAreLocked &&
        this.visualizationLayersSettings.model["fontra.background-image"]
      ) {
        for (const backgroundImageIndex of positionedGlyph.glyph.backgroundImage
          ? [0]
          : []) {
          newSelection.add(`backgroundImage/${backgroundImageIndex}`);
        }
      }
    }

    if (selectAnchors) {
      for (const anchorIndex of range(positionedGlyph.glyph.anchors.length)) {
        newSelection.add(`anchor/${anchorIndex}`);
      }
    }

    if (
      selectGuidelines &&
      this.visualizationLayersSettings.model["fontra.guidelines"]
    ) {
      for (const guidelineIndex of range(positionedGlyph.glyph.guidelines.length)) {
        const guideline = positionedGlyph.glyph.guidelines[guidelineIndex];
        if (!guideline.locked) {
          newSelection.add(`guideline/${guidelineIndex}`);
        }
      }
      // TODO: Font Guidelines selection
    }
    this.sceneController.selection = newSelection;
  }

  async doConvertCurveType(numQuadraticOffCurvePoints) {
    const { point: pointSelection } = parseSelection(this.sceneController.selection);

    await this.sceneController.editLayersAndRecordChanges((layerGlyphs) => {
      for (const layerGlyph of Object.values(layerGlyphs)) {
        if (pointSelection) {
          convertCurveType(layerGlyph.path, pointSelection, numQuadraticOffCurvePoints);
        }
      }
      this.sceneController.selection = new Set();
      return translate(
        !numQuadraticOffCurvePoints
          ? "action.glyph.convert-curves-to-cubic"
          : `action.glyph.convert-curves-to-quadratic-${numQuadraticOffCurvePoints}`
      );
    });
  }

  canConvertCurveType(numQuadraticOffCurvePoints) {
    const { point: pointSelection } = parseSelection(this.sceneController.selection);

    if (!pointSelection) {
      return false;
    }

    const path = this.sceneModel.getSelectedPositionedGlyph()?.glyph.instance.path;

    if (!path) {
      return false;
    }

    return canConvertCurveType(path, pointSelection, numQuadraticOffCurvePoints);
  }

  doSelectPreviousNextSource(selectPrevious) {
    const panel = this.getSidebarPanel("designspace-navigation");
    panel?.doSelectPreviousNextSource(selectPrevious);
  }

  doSelectPreviousNextSourceLayer(selectPrevious) {
    const panel = this.getSidebarPanel("designspace-navigation");
    panel?.doSelectPreviousNextSourceLayer(selectPrevious);
  }

  async doSelectPreviousNextGlyph(selectPrevious) {
    const panel = this.getSidebarPanel("glyph-search");
    const glyphNames = panel.glyphSearch.getFilteredGlyphNames();
    if (!glyphNames.length) {
      return;
    }

    let newGlyphName;
    const selectedGlyphName = panel.glyphSearch.getSelectedGlyphName();
    if (selectedGlyphName) {
      const index = glyphNames.indexOf(selectedGlyphName);
      const newIndex =
        index == -1
          ? selectPrevious
            ? glyphNames.length - 1
            : 0
          : modulo(index + (selectPrevious ? -1 : 1), glyphNames.length);
      newGlyphName = glyphNames[newIndex];
    } else {
      newGlyphName = selectPrevious ? glyphNames.at(-1) : glyphNames[0];
    }

    panel.glyphSearch.setSelectedGlyphName(newGlyphName, true);
  }

  async doFindGlyphsThatUseGlyph() {
    const glyphName = this.sceneSettings.selectedGlyphName;

    const usedBy = await loaderSpinner(
      this.fontController.findGlyphsThatUseGlyph(glyphName)
    );

    if (!usedBy.length) {
      await message(
        translate("Glyph '%0' is not used as a component by any glyph.", glyphName),
        null
      );
      return;
    }

    usedBy.sort();

    const glyphMap = Object.fromEntries(
      usedBy.map((glyphName) => [glyphName, this.fontController.glyphMap[glyphName]])
    );

    const glyphSearch = document.createElement("glyph-search-list");
    glyphSearch.glyphMap = glyphMap;

    glyphSearch.addEventListener("selectedGlyphNameDoubleClicked", (event) => {
      theDialog.defaultButton.click();
    });

    const theDialog = await dialogSetup(
      translate("dialog.find-glyphs-that-use.title", glyphName),
      null,
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        {
          title: translate("dialog.find-glyphs-that-use.button.copy-names"),
          resultValue: "copy",
        },
        {
          title: translate("dialog.find-glyphs-that-use.button.add-to-text"),
          isDefaultButton: true,
          resultValue: "add",
        },
      ]
    );

    theDialog.setContent(glyphSearch);

    setTimeout(() => glyphSearch.focusSearchField(), 0); // next event loop iteration

    switch (await theDialog.run()) {
      case "copy": {
        const glyphNamesString = chunks(usedBy, 16)
          .map((chunked) =>
            chunked.map((glyphName) => "/" + glyphName.replaceAll(" ", "\\ ")).join("")
          )
          .join("\n");
        const clipboardObject = {
          "text/plain": glyphNamesString,
        };
        await writeToClipboard(clipboardObject);
        break;
      }
      case "add": {
        const glyphName = glyphSearch.getSelectedGlyphName();
        const MAX_NUM_GLYPHS = 100;
        const truncate = !glyphName && usedBy.length > MAX_NUM_GLYPHS;
        const glyphNames = glyphName
          ? [glyphName]
          : truncate
            ? usedBy.slice(0, MAX_NUM_GLYPHS)
            : usedBy;

        const glyphInfos = glyphNames.map((glyphName) =>
          this.sceneController.glyphInfoFromGlyphName(glyphName)
        );
        const selectedGlyphInfo = this.sceneSettings.selectedGlyph;
        const characterLines = [...this.sceneSettings.characterLines];
        characterLines[selectedGlyphInfo.lineIndex].splice(
          selectedGlyphInfo.glyphIndex + 1,
          0,
          ...glyphInfos
        );
        this.sceneSettings.characterLines = characterLines;
        if (truncate) {
          await message(
            translate("The number of added glyphs was truncated to %0", MAX_NUM_GLYPHS),
            null
          );
        }
        break;
      }
    }
  }

  async runGlyphSearchDialog(
    titleLabel = translate("dialog.glyphs.search"),
    okLabel = translate("dialog.add"),
    showOnlyGlyphsInFont = false,
    skipGlyphName = null
  ) {
    const glyphSearch = document.createElement("glyph-search-list");

    if (!showOnlyGlyphsInFont && !isObjectEmpty(this.sceneSettings.combinedGlyphMap)) {
      glyphSearch.glyphMap = this.sceneSettings.combinedGlyphMap;
      glyphSearch.fontGlyphMap = this.fontController.glyphMap;
      glyphSearch.allowUnknownGlyphSearchResults = true;
    } else {
      glyphSearch.glyphMap = this.fontController.glyphMap;
    }

    if (skipGlyphName) {
      glyphSearch.glyphMap = filterObject(
        this.fontController.glyphMap,
        (glyphName) => glyphName !== skipGlyphName
      );
    }

    glyphSearch.addEventListener("selectedGlyphNameChanged", (event) => {
      dialog.defaultButton.classList.toggle(
        "disabled",
        !glyphSearch.getSelectedGlyphName()
      );
    });

    glyphSearch.addEventListener("selectedGlyphNameDoubleClicked", (event) => {
      dialog.defaultButton.click();
    });

    const dialog = await dialogSetup(titleLabel, null, [
      { title: translate("dialog.cancel"), isCancelButton: true },
      { title: okLabel, isDefaultButton: true, resultValue: "ok", disabled: true },
    ]);

    dialog.setContent(glyphSearch);

    setTimeout(() => glyphSearch.focusSearchField(), 0); // next event loop iteration

    if (!(await dialog.run())) {
      // User cancelled
      return;
    }

    const glyphName = glyphSearch.getSelectedGlyphName();
    if (!glyphName) {
      // Invalid selection
      return;
    }

    return glyphName;
  }

  async doCanvasInsertGlyph(titleLabel, okLabel, where) {
    const glyphName = await this.runGlyphSearchDialog(titleLabel, okLabel);
    if (!glyphName) {
      return;
    }
    const glyphInfo = this.sceneController.glyphInfoFromGlyphName(glyphName);
    this.insertGlyphInfos([glyphInfo], where, true);
  }

  pointerDownHandler(event) {
    if (
      event.button !== 1 ||
      event.altKey ||
      event.shitKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }

    this.canvasController.canvas.setPointerCapture(event.pointerId);

    this.savedSelectedToolIdentifier = this.selectedToolIdentifier;
    this.setSelectedTool("hand-tool");
  }

  pointerUpHandler(event) {
    if (
      event.button !== 1 ||
      event.altKey ||
      event.shitKey ||
      event.ctrlKey ||
      event.metaKey
    ) {
      return;
    }

    this.canvasController.canvas.releasePointerCapture(event.pointerId);

    this.setSelectedTool(this.savedSelectedToolIdentifier);
  }

  keyUpHandler(event) {
    if (
      this._matchingKeyUpHandler &&
      // At least on macOS, in Chrome and Safari, if _while the space key is
      // pressed_ we additionally press the command key ("Meta"), we will never
      // receive a keyup event for the space key. So let's also respond to any
      // keyup for the Meta key.
      // Oddly, event.metaKey is false at keyup, so we check event.key instead.
      (this._matchingKeyUpHandler.code == event.code || event.key == "Meta")
    ) {
      this._matchingKeyUpHandler.callback(event);
      delete this._matchingKeyUpHandler;
    }
  }

  enterCleanViewAndHandTool(event) {
    this.canvasController.sceneView = this.cleanSceneView;
    this.canvasController.requestUpdate();
    for (const overlay of document.querySelectorAll(".cleanable-overlay")) {
      overlay.classList.add("overlay-layer-hidden");
    }
    this.savedSelectedToolIdentifier = this.selectedToolIdentifier;
    this.setSelectedTool("hand-tool");
    this._matchingKeyUpHandler = {
      code: event.code,
      callback: () => this.leaveCleanViewAndHandTool(),
    };
  }

  leaveCleanViewAndHandTool() {
    this.canvasController.sceneView = this.defaultSceneView;
    this.canvasController.requestUpdate();
    for (const overlay of document.querySelectorAll(".cleanable-overlay")) {
      overlay.classList.remove("overlay-layer-hidden");
    }
    this.setSelectedTool(this.savedSelectedToolIdentifier);
    delete this.savedSelectedToolIdentifier;
  }

  get isUserInterfaceHidden() {
    return document.documentElement.classList.contains("user-interface-hidden");
  }

  // Hide everything but the canvas, until further notice
  setUserInterfaceHidden(onOff) {
    if (onOff === this.isUserInterfaceHidden) {
      return;
    }
    // The canvas controller compensates for the canvas getting larger
    document.documentElement.classList.toggle("user-interface-hidden", onOff);

    clearTimeout(this._userInterfaceHintTimer);
    this._userInterfaceHint?.remove();
    if (onOff) {
      const shortCut = getShortCutRepresentationFromActionIdentifier(
        "action.view.toggle-user-interface"
      ).replace("⇥", "Tab");
      this._userInterfaceHint = html.div(
        { class: "user-interface-hint", role: "status" },
        [translate("canvas.toggle-user-interface.hint", shortCut)]
      );
      document.querySelector(".main-container").append(this._userInterfaceHint);
      this._userInterfaceHintTimer = setTimeout(
        () => this._userInterfaceHint.remove(),
        2500
      );
    }
    this.canvasController.canvas.focus();
  }

  buildContextMenuItems(event) {
    const menuItems = [
      { title: translate("menubar.edit"), getItems: () => this.basicContextMenuItems },
    ];
    if (this.sceneSettings.selectedGlyph?.isEditing) {
      this.sceneController.updateContextMenuState(event);
      menuItems.push(MenuItemDivider);
      menuItems.push(...this.selectionTransformContextMenuItems);
      menuItems.push(MenuItemDivider);
      menuItems.push(...this.glyphEditContextMenuItems);
    }
    if (this.sceneSettings.selectedGlyph) {
      menuItems.push(MenuItemDivider);
      menuItems.push(...this.glyphSelectedContextMenuItems);
    }

    const selectedTool = this.tools[this.selectedToolIdentifier];
    if (selectedTool) {
      menuItems.push(...selectedTool.getContextMenuItems());
    }

    return menuItems;
  }

  contextMenuHandler(event) {
    event.preventDefault();

    const { x, y } = event;
    this.currentPointerPosition = { x, y };
    if (!this.sceneSettings.selectedGlyph?.isEditing) {
      // The menu is about the piece of text that was clicked
      const { textFrames } = this.sceneController;
      textFrames.activateAtPoint(this.sceneController.localPoint(event));
    }
    showMenu(this.buildContextMenuItems(event), { x: x + 1, y: y - 1 });
  }

  pointerMoveHandler(event) {
    if (document.activeElement === this.canvasController.canvas) {
      const { x, y } = event;
      this.currentPointerPosition = { x, y };
    }
  }

  async externalChange(change, isLiveChange) {
    await super.externalChange(change, isLiveChange);

    // Force event trigger for fontLocationSource, as the glyph's
    // source list may have changed
    this.sceneSettings.fontLocationSource = {
      ...this.sceneSettings.fontLocationSource,
    };
    this.sceneSettings.glyphLocation = { ...this.sceneSettings.glyphLocation };
    await this.sceneModel.updateScene();
    this.canvasController.requestUpdate();
  }

  async reloadEverything() {
    await super.reloadEverything();
    await this.sceneModel.updateScene();
    this.canvasController.requestUpdate();
  }

  async reloadGlyphs(glyphNames) {
    if (glyphNames.includes(this.sceneSettings.selectedGlyphName)) {
      // If the glyph being edited is among the glyphs to be reloaded,
      // cancel the edit, but wait for the cancellation to be completed,
      // or else the reload and edit can get mixed up and the glyph data
      // will be out of sync.
      await this.sceneController.cancelEditing(translate("message.cancel-editing"));
    }
    await super.reloadGlyphs(glyphNames);
    await this.sceneModel.updateScene();
    this.canvasController.requestUpdate();
  }

  async setupFromWindowLocation() {
    this.sceneSettingsController.withSenderInfo({ senderID: this }, async () => {
      await this._setupFromWindowLocation();
    });
  }

  async _setupFromWindowLocation() {
    let viewInfo;
    const url = new URL(window.location);
    if (url.hash) {
      viewInfo = loadURLFragment(url.hash);
      if (!viewInfo) {
        viewInfo = {};
        message(
          translate("The URL is malformed"),
          translate("The UI settings could not be restored.")
        ); // TODO: translation
      }
    } else {
      // Legacy URL format
      viewInfo = {};
      for (const key of url.searchParams.keys()) {
        if (key == "project") {
          continue;
        }
        try {
          viewInfo[key] = JSON.parse(url.searchParams.get(key));
        } catch (e) {
          console.log("failed to parse legacy url format", e.toString());
        }
      }
    }

    if (viewInfo["viewBox"]) {
      this.sceneController.autoViewBox = false;
    }

    // Add the pieces of text that are saved in the font
    await this.fontController.ensureInitialized;
    this.textFrameStorage ??= new TextFrameStorage(this.sceneController);
    viewInfo = this.textFrameStorage.setupViewInfo(viewInfo);

    // Grab the autoViewBox state here, as it may get reset via isEditing
    const initialAutoViewBox = this.sceneController.autoViewBox;

    this.sceneModel.setGlyphLocations(viewInfo["glyphLocations"]);
    await this.sceneController.updateSceneSettingsFromViewInfo(viewInfo);

    if (initialAutoViewBox && this.sceneSettings.selectedGlyph?.isEditing) {
      // This is a bit of a hack: if isEditing is true, the autoViewBox
      // doesn't work. Also, autoViewBox *needs* to be off in edit mode,
      // or the canvas behaves really weirdly (it resizes as you drag points)
      // We can't call .zoomFit() right away as the scene isn't done setting
      // up. We add a temporary listener to do .zoomFit() once the scene is
      // there.
      const delayedZoomFit = () => {
        this.sceneSettingsController.removeKeyListener(
          "positionedLines",
          delayedZoomFit
        );
        this.zoomFit(false);
      };
      this.sceneSettingsController.addKeyListener("positionedLines", delayedZoomFit);
    }

    this.canvasController.requestUpdate();
    this._didFirstSetup = true;
  }

  _updateWindowLocation() {
    if (!this._didFirstSetup) {
      // We shall not change the window location ever before we've done
      // an initial setup _from_ the window location
      return;
    }
    const viewInfo = this.sceneController.getViewInfoFromSceneSettings();

    const url = new URL(window.location);
    clearSearchParams(url.searchParams); /* clear legacy URL format */
    // Only add a step to the browser's history if any of the texts changed, and not
    // when another piece of text became the active one
    const { state } = this.sceneController.textFrames;
    const texts = JSON.stringify(
      state.frames.map((frame) => getFrameText(state, frame))
    );
    writeObjectToURLFragment(viewInfo, this._previousURLText === texts);
    this._previousURLText = texts;
  }

  async editListenerCallback(editMethodName, senderID, ...args) {
    if (editMethodName === "editFinal") {
      this.sceneController.updateHoverState();
    }
  }

  zoomIn() {
    this._zoom(1 / Math.sqrt(2));
  }

  zoomOut() {
    this._zoom(Math.sqrt(2));
  }

  _zoom(factor) {
    // There is no view box in the settings until something was on the canvas
    let viewBox = this.sceneSettings.viewBox ?? this.canvasController.getViewBox();
    const selBox = this.sceneController.getSelectionBounds(false);
    const center = rectCenter(selBox || viewBox);
    viewBox = rectScaleAroundCenter(viewBox, factor, center);

    const adjustFactor =
      this.canvasController.getProposedViewBoxClampAdjustment(viewBox);
    if (adjustFactor !== 1) {
      // The viewBox is too large or too small
      if (Math.abs(adjustFactor * factor - 1) < 0.00000001) {
        // Already at min/max magnification
        return;
      }
      viewBox = rectScaleAroundCenter(viewBox, adjustFactor, center);
    }

    this.animateToViewBox(viewBox);
    this.sceneController.autoViewBox = false;
  }

  zoomFit(animate = true) {
    let viewBox = this.sceneController.getSelectionBounds();
    if (viewBox) {
      let size = rectSize(viewBox);
      if (size.width < 4 && size.height < 4) {
        const center = rectCenter(viewBox);
        viewBox = centeredRect(center.x, center.y, 10, 10);
      } else {
        viewBox = rectAddMargin(viewBox, 0.1);
      }
      if (animate) {
        this.animateToViewBox(viewBox);
      } else {
        this.sceneSettings.viewBox = viewBox;
      }
    }
    this.sceneController.autoViewBox = false;
  }

  toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      const element = document.documentElement;
      element.requestFullscreen();
    }
  }

  updateFullscreenButton() {
    // hide button in case fullscreen is not enabled on device
    const fullscreenButtonEl = document.querySelector(
      ".tool-button[data-tool='toggle-fullscreen']"
    );
    if (!document.fullscreenEnabled) {
      fullscreenButtonEl.style.display = "none";
      return;
    }
    // fullscreen is enabled, show the right icon depending on the fullscreen state
    const fullscreenEnterIconEl = fullscreenButtonEl.querySelector(
      ".tool-icon--fullscreen-enter"
    );
    const fullscreenExitIconEl = fullscreenButtonEl.querySelector(
      ".tool-icon--fullscreen-exit"
    );
    if (document.fullscreenElement) {
      // fullscreen state is on, display exit-fullscreen button icon
      fullscreenEnterIconEl.classList.add("tool-icon--hidden");
      fullscreenExitIconEl.classList.remove("tool-icon--hidden");
    } else {
      // fullscreen state is off, display enter-fullscreen button icon
      fullscreenEnterIconEl.classList.remove("tool-icon--hidden");
      fullscreenExitIconEl.classList.add("tool-icon--hidden");
    }
  }

  animateToViewBox(viewBox) {
    const startViewBox = this.sceneSettings.viewBox;
    if (!startViewBox) {
      // Nothing was shown yet, so there is nothing to animate from
      this.sceneSettings.viewBox = viewBox;
      return;
    }
    const deltaViewBox = subItemwise(viewBox, startViewBox);
    let start;
    const duration = 200;

    const animate = (timestamp) => {
      if (start === undefined) {
        start = timestamp;
      }
      let t = (timestamp - start) / duration;
      if (t > 1.0) {
        t = 1.0;
      }
      const animatingViewBox = addItemwise(
        startViewBox,
        mulScalar(deltaViewBox, easeOutQuad(t))
      );
      if (t < 1.0) {
        this.sceneSettings.viewBox = animatingViewBox;
        requestAnimationFrame(animate);
      } else {
        this.sceneSettings.viewBox = viewBox;
      }
    };
    requestAnimationFrame(animate);
  }

  canEditGlyphPath() {
    if (!this.canEditGlyph()) {
      return false;
    }
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    return !!positionedGlyph?.glyph.instance.path?.numPoints;
  }

  async _editEditingLayerPaths(editFunc, undoLabel) {
    await this.sceneController.editGlyphAndRecordChanges((glyph) => {
      for (const layerGlyph of Object.values(
        this.sceneController.getEditingLayerFromGlyphLayers(glyph.layers)
      )) {
        if (layerGlyph.path) {
          editFunc(layerGlyph.path);
        }
      }
      return undoLabel;
    });
  }

  async doAddExtremes() {
    await this._editEditingLayerPaths(
      (path) => addExtremesToPath(path),
      translate("action.glyph.add-extremes")
    );
  }

  async doCorrectPathDirection() {
    await this._editEditingLayerPaths((path) => {
      for (const contourIndex of getBadDirectionContourIndices(path)) {
        reverseContour(path, contourIndex);
      }
    }, translate("action.glyph.correct-path-direction"));
  }

  async doRemoveTinySegments() {
    await this._editEditingLayerPaths(
      (path) => removeTinySegments(path),
      translate("action.glyph.remove-tiny-segments")
    );
  }

  _getSelectedGlyphCompatibilityReport() {
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    return positionedGlyph?.glyph?.varGlyph?.compatibilityReport;
  }

  canEditGlyphCompatibility() {
    if (!this.canEditGlyph()) {
      return false;
    }
    const report = this._getSelectedGlyphCompatibilityReport();
    return !!report && !report.compatible;
  }

  canShowCompatibilityReport() {
    const report = this._getSelectedGlyphCompatibilityReport();
    return !!report && !report.compatible;
  }

  async doMatchStartPoints() {
    if (!this.canEditGlyph()) {
      return;
    }
    let result = null;
    await this.sceneController.editGlyphAndRecordChanges(
      (glyph) => {
        result = matchStartPoints(glyph);
        return translate("action.glyph.match-start-points");
      },
      undefined,
      false,
      true
    );
    if (!result?.changedLayers.length) {
      await message(
        translate("action.glyph.match-start-points"),
        translate("compatibility.nothing-to-match")
      );
    }
  }

  async doMatchContourOrder() {
    if (!this.canEditGlyph()) {
      return;
    }
    let result = null;
    await this.sceneController.editGlyphAndRecordChanges(
      (glyph) => {
        result = matchContourOrder(glyph);
        return translate("action.glyph.match-contour-order");
      },
      undefined,
      false,
      true
    );
    if (!result?.changedLayers.length) {
      await message(
        translate("action.glyph.match-contour-order"),
        translate("compatibility.nothing-to-match")
      );
    }
  }

  async doShowCompatibilityReport() {
    const report = this._getSelectedGlyphCompatibilityReport();
    if (!report || report.compatible) {
      return;
    }
    const lines = report.issues.map((issue) => {
      const kindLabel = translate("compatibility.issue." + issue.kind);
      return `${kindLabel}: ${issue.layerName} ${translate(
        "compatibility.vs-reference",
        report.referenceLayerName
      )} \u2014 ${issue.message}`;
    });
    await message(
      translate("action.glyph.show-compatibility-report"),
      lines.join("\n")
    );
  }

  canUpdateMetricsKeys(allGlyphs) {
    if (this.fontController.readOnly) {
      return false;
    }
    if (allGlyphs) {
      return Object.keys(this.fontController.glyphMap || {}).length > 0;
    }
    return !!this.sceneSettings.selectedGlyphName;
  }

  async doUpdateMetricsKeys(allGlyphs) {
    if (this.fontController.readOnly) {
      return;
    }
    const glyphNames =
      allGlyphs || !this.sceneSettings.selectedGlyphName
        ? null
        : [this.sceneSettings.selectedGlyphName];
    if (!allGlyphs && !glyphNames) {
      return;
    }

    const { order, cycles } = await collectMetricsKeys(this.fontController, glyphNames);
    const targetSet = glyphNames ? new Set(glyphNames) : null;
    const messages = [];
    if (cycles.length) {
      messages.push(
        translate("sidebar.selection-info.metrics-key.cycles", cycles.join(", "))
      );
    }

    let numUpdated = 0;
    for (const glyphName of order) {
      if (targetSet && !targetSet.has(glyphName)) {
        continue;
      }
      const varGlyph = await this.fontController.getGlyph(glyphName);
      if (varGlyph?.glyph?.customData?.["fontra.glyph.locked"]) {
        messages.push(
          `${glyphName}: ${translate("dialog.cant-edit-glyph.content.locked-glyph")}`
        );
        continue;
      }
      const result = await computeMetricsKeyDeltas(this.fontController, glyphName);
      if (!result) {
        continue;
      }
      for (const error of result.errors) {
        messages.push(
          translate(
            "sidebar.selection-info.metrics-key.glyph-error",
            glyphName,
            error.expression,
            error.error
          )
        );
      }
      if (!Object.keys(result.deltas).length) {
        continue;
      }
      await this.sceneController.editNamedGlyphAndRecordChanges(
        glyphName,
        (glyph) => {
          for (const [layerName, delta] of Object.entries(result.deltas)) {
            const layer = glyph.layers[layerName];
            if (layer?.glyph) {
              applyMetricsKeyDelta(layer.glyph, delta);
            }
          }
          return translate("sidebar.selection-info.metrics-key.update-undo-label");
        },
        undefined,
        false,
        false
      );
      numUpdated++;
    }

    if (messages.length) {
      await message(
        translate("sidebar.selection-info.metrics-key.update-title"),
        messages.join("\n")
      );
    } else if (!numUpdated) {
      await message(
        translate("sidebar.selection-info.metrics-key.update-title"),
        translate("sidebar.selection-info.metrics-key.nothing-to-update")
      );
    }
  }

  canPlaceBackgroundImage() {
    return (
      this.fontController.backendInfo.features["background-image"] &&
      this.canEditGlyph()
    );
  }

  canEditGlyph() {
    const positionedGlyph = this.sceneModel.getSelectedPositionedGlyph();
    return !!(
      positionedGlyph &&
      !this.fontController.readOnly &&
      !this.sceneModel.isSelectedGlyphLocked() &&
      positionedGlyph.glyph.canEdit
    );
  }

  // Drop files onto canvas

  _onDragEnter(event) {
    event.preventDefault();
    if (!this.canPlaceBackgroundImage()) {
      return;
    }
    this.canvasController.canvas.classList.add("dropping-files");
  }

  _onDragOver(event) {
    event.preventDefault();
    if (!this.canPlaceBackgroundImage()) {
      return;
    }
    this.canvasController.canvas.classList.add("dropping-files");
  }

  _onDragLeave(event) {
    event.preventDefault();
    if (!this.canPlaceBackgroundImage()) {
      return;
    }
    this.canvasController.canvas.classList.remove("dropping-files");
  }

  async _onDrop(event) {
    event.preventDefault();
    if (!this.canPlaceBackgroundImage()) {
      return;
    }
    this.canvasController.canvas.classList.remove("dropping-files");

    const items = [];

    for (const item of event.dataTransfer?.files || []) {
      const suffix = item.name.split(".").at(-1);
      if (suffix === "png" || suffix === "jpg" || suffix === "jpeg") {
        items.push(item);
      }
    }

    if (items.length != 1) {
      await dialog(
        translate("Can't drop files"),
        translate("Please drop a single .png, .jpg or .jpeg file"),
        [{ title: translate("dialog.okay"), resultValue: "ok", isDefaultButton: true }]
      );
      return;
    }

    await this._placeBackgroundImage(await readFileOrBlobAsDataURL(items[0]));
  }
}

function clearSearchParams(searchParams) {
  for (const key of Array.from(searchParams.keys())) {
    searchParams.delete(key);
  }
}

function easeOutQuad(t) {
  return 1 - (1 - t) ** 2;
}

function matchEvent(handlerDef, event) {
  for (const prop of ["ctrlKey", "shiftKey", "altKey", "repeat"]) {
    if (handlerDef[prop] !== undefined && handlerDef[prop] !== event[prop]) {
      return false;
    }
  }
  return true;
}

function newVisualizationLayersSettings(visualizationLayers) {
  const settings = [];
  for (const definition of visualizationLayers.definitions) {
    if (!definition.userSwitchable) {
      continue;
    }
    if (!(definition.identifier in settings)) {
      settings[definition.identifier] = !!definition.defaultOn;
    }
  }
  const controller = new ObservableController(settings);
  controller.synchronizeWithLocalStorage("fontra-editor-visualization-layers.");
  for (const [key, onOff] of Object.entries(controller.model)) {
    visualizationLayers.toggle(key, onOff);
  }
  return controller;
}

async function runDialogWholeGlyphPaste() {
  const controller = new ObservableController({ behavior: PASTE_BEHAVIOR_REPLACE });
  controller.synchronizeWithLocalStorage("fontra-glyph-paste.");
  if (
    controller.model.behavior !== PASTE_BEHAVIOR_REPLACE &&
    controller.model.behavior !== PASTE_BEHAVIOR_ADD
  ) {
    controller.model.behavior = PASTE_BEHAVIOR_REPLACE;
  }

  const dialog = await dialogSetup(translate("dialog.paste-whole-glyph.title"), null, [
    { title: translate("dialog.cancel"), resultValue: "cancel", isCancelButton: true },
    { title: translate("dialog.okay"), resultValue: "ok", isDefaultButton: true },
  ]);

  const radioGroup = [
    html.div({}, translate("dialog.paste-whole-glyph.content.question")),
    html.br(),
  ];

  for (const [label, value] of [
    [translate("dialog.paste-whole-glyph.content.replace"), PASTE_BEHAVIOR_REPLACE],
    [translate("dialog.paste-whole-glyph.content.add"), PASTE_BEHAVIOR_ADD],
  ]) {
    radioGroup.push(
      html.input({
        type: "radio",
        id: value,
        value: value,
        name: "paste-replace-radio-group",
        checked: controller.model.behavior === value,
        onchange: (event) => (controller.model.behavior = event.target.value),
      }),
      html.label({ for: value }, [label]),
      html.br()
    );
  }
  radioGroup.push(html.br());

  dialog.setContent(html.div({}, radioGroup));
  const result = await dialog.run();

  return result === "ok" ? controller.model.behavior : null;
}

function chunks(array, n) {
  const chunked = [];
  for (const i of range(0, array.length, n)) {
    chunked.push(array.slice(i, i + n));
  }
  return chunked;
}

const sharedStyleSheet = new CSSStyleSheet();
let sharedStylesPromise;

// Panels of plug-ins don't need to know about our design: their buttons and fields look
// like all others, unless they have a style of their own.
function addSharedStyles(panelElement) {
  const { shadowRoot } = panelElement;
  if (!shadowRoot || shadowRoot.querySelector(`link[href="/css/shared.css"]`)) {
    return;
  }
  sharedStylesPromise ??= fetch("/css/shared.css")
    .then((response) => response.text())
    .then((cssText) => sharedStyleSheet.replace(cssText))
    .catch((error) => console.error("can't load the shared styles", error));
  shadowRoot.adoptedStyleSheets = [sharedStyleSheet, ...shadowRoot.adoptedStyleSheets];
}
