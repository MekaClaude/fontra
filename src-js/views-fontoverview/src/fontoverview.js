import {
  doPerformAction,
  getActionIdentifierFromKeyEvent,
  registerActionCallbacks,
} from "@fontra/core/actions.js";
import { applicationSettingsController } from "@fontra/core/application-settings.js";
import {
  setupLocationDependencies,
  ShowLocationSettings,
} from "@fontra/core/axis-ui.js";
import { Backend } from "@fontra/core/backend-api.js";
import { recordChanges } from "@fontra/core/change-recorder.js";
import { reverseUndoRecord, UndoStack } from "@fontra/core/font-controller.js";
import { makeFontraMenuBar } from "@fontra/core/fontra-menus.js";
import { staticGlyphToGLIF } from "@fontra/core/glyph-glif.js";
import { GlyphOrganizer } from "@fontra/core/glyph-organizer.js";
import { pathToSVG } from "@fontra/core/glyph-svg.js";
import {
  getMyGlyphSets,
  GlyphSetsController,
  PROJECT_GLYPH_SETS_CUSTOM_DATA_KEY,
  readProjectGlyphSets,
  THIS_FONTS_GLYPHSET,
} from "@fontra/core/glyphsets-controller.js";
import * as html from "@fontra/core/html-utils.js";
import { loaderSpinner } from "@fontra/core/loader-spinner.js";
import { translate, translatePlural } from "@fontra/core/localization.js";
import { ObservableController } from "@fontra/core/observable-object.ts";
import { labeledTextInput } from "@fontra/core/ui-utils.js";
import {
  assert,
  asyncMap,
  consolidateCalls,
  dumpURLFragment,
  eventIsCausedByWritingURLFragment,
  glyphMapToItemList,
  isActiveElementTypeable,
  modulo,
  objectsEqual,
  range,
  readFromClipboard,
  readObjectFromURLFragment,
  scheduleCalls,
  sleepAsync,
  writeObjectToURLFragment,
  writeToClipboard,
} from "@fontra/core/utils.ts";
import { VariableGlyph } from "@fontra/core/var-glyph.js";
import { ViewController } from "@fontra/core/view-controller.js";
import { GlyphCellView } from "@fontra/web-components/glyph-cell-view.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";
import { dialogSetup, message } from "@fontra/web-components/modal-dialog.js";
import { decomposeComponents } from "@fontra/core/glyph-controller.js";
import {
  addExtremesToPath,
  getBadDirectionContourIndices,
  removeTinySegments,
  reverseContour,
} from "@fontra/core/outline-checks.js";
import {
  applyMetricsKeyDelta,
  collectMetricsKeyUpdates,
} from "@fontra/core/metrics-keys.js";
import { GlyphListView } from "./glyph-list-view.js";
import { FontOverviewNavigation } from "./panel-navigation.js";

const persistentSettings = [
  { key: "searchString" },
  { key: "fontLocationUser", infoKey: "location" },
  { key: "fontAxesUseSourceCoordinates" },
  { key: "fontAxesShowEffectiveLocation" },
  { key: "hiddenFontAxesShowEffectiveLocation" },
  { key: "fontAxesSkipMapping" },
  { key: "glyphSelection", toJSON: (v) => [...v], fromJSON: (v) => new Set(v) },
  { key: "closedGlyphSections", toJSON: (v) => [...v], fromJSON: (v) => new Set(v) },
  {
    key: "closedNavigationSections",
    toJSON: (v) => [...v],
    fromJSON: (v) => new Set(v),
  },
  { key: "groupByKeys" },
  { key: "projectGlyphSetSelection" },
  { key: "myGlyphSetSelection" },
  { key: "cellMagnification" },
  { key: "viewMode" },
];

function getDefaultFontOverviewSettings() {
  return {
    searchString: "",
    fontLocationUser: {},
    fontLocationSource: {},
    fontLocationSourceMapped: {},
    fontAxesUseSourceCoordinates: false,
    fontAxesShowEffectiveLocation: ShowLocationSettings.DontShowEffectiveLocation,
    hiddenFontAxesShowEffectiveLocation: ShowLocationSettings.DontShowEffectiveLocation,
    fontAxesSkipMapping: false,
    glyphSelection: new Set(),
    closedGlyphSections: new Set(),
    closedNavigationSections: new Set(["hidden-font-axes"]),
    groupByKeys: [],
    projectGlyphSets: {},
    myGlyphSets: {},
    projectGlyphSetSelection: [],
    myGlyphSetSelection: [],
    glyphSetErrors: {},
    cellMagnification: 1,
    viewMode: "cells",
  };
}

const GLYPH_EXPORT_CUSTOM_DATA_KEY = "fontra.glyph.export";

const CELL_MAGNIFICATION_FACTOR = 2 ** (1 / 4);
const CELL_MAGNIFICATION_MIN = 0.25;
const CELL_MAGNIFICATION_MAX = 4;

export class FontOverviewController extends ViewController {
  static titlePattern(displayName) {
    return translate("Fontra Font Overview — %0", displayName);
  }

  constructor(font, projectIdentifier) {
    super(font, projectIdentifier);

    this.undoStack = new UndoStack();

    this.initActions();

    const myMenuBar = makeFontraMenuBar(["File", "Edit", "View", "Font"], this);
    document.querySelector(".top-bar-container").appendChild(myMenuBar);

    this.updateGlyphSelection = consolidateCalls(() => this._updateGlyphSelection());

    this.updateWindowLocation = scheduleCalls(
      (event) => this._updateWindowLocation(),
      200
    );
  }

  getEditMenuItems() {
    const menuItems = [
      { actionIdentifier: "action.undo" },
      { actionIdentifier: "action.redo" },
      MenuItemDivider,
      { actionIdentifier: "action.cut" }, // TODO: see comment below
      { actionIdentifier: "action.copy" },
      { actionIdentifier: "action.paste" },
      { actionIdentifier: "action.delete" },
      MenuItemDivider,
      { actionIdentifier: "action.copy-glyphname" },
      { actionIdentifier: "action.copy-character" },
      MenuItemDivider,
      { actionIdentifier: "action.select-all" },
      { actionIdentifier: "action.select-none" },
      MenuItemDivider,
      {
        title: translate("font-overview.menu.add-extremes"),
        enabled: () => this.canEditSelectedGlyphs(),
        callback: () => this.doBatchOutlineFix("add-extremes"),
      },
      {
        title: translate("font-overview.menu.correct-path-direction"),
        enabled: () => this.canEditSelectedGlyphs(),
        callback: () => this.doBatchOutlineFix("correct-path-direction"),
      },
      {
        title: translate("font-overview.menu.remove-tiny-segments"),
        enabled: () => this.canEditSelectedGlyphs(),
        callback: () => this.doBatchOutlineFix("remove-tiny-segments"),
      },
      {
        title: translate("font-overview.menu.decompose"),
        enabled: () => this.canEditSelectedGlyphs(),
        callback: () => this.doBatchDecomposeComponents(),
      },
      {
        title: translate("font-overview.menu.update-metrics"),
        enabled: () => this.canEditSelectedGlyphs(),
        callback: () => this.doBatchUpdateMetricsKeys(),
      },
      {
        title: translate("font-overview.menu.export-flag"),
        enabled: () => this.canEditSelectedGlyphs(),
        getItems: () => [
          {
            title: translate("font-overview.menu.export"),
            callback: () => this.doSetExportFlag(true),
          },
          {
            title: translate("font-overview.menu.do-not-export"),
            callback: () => this.doSetExportFlag(false),
          },
        ],
      },
    ];

    return menuItems;
  }

  async start() {
    await loaderSpinner(this._start());
  }

  async _start() {
    await super.start();

    this.fontSources = await this.fontController.getSources();

    // Set window.name so that others can navigate back to us, using the
    // same string as a target
    window.name = `fontra.fontoverview.${this.projectIdentifier}`;

    window.addEventListener("popstate", (event) => {
      if (!eventIsCausedByWritingURLFragment()) {
        this._updateFromWindowLocation();
      }
    });

    this.fontOverviewSettingsController = new ObservableController({
      ...getDefaultFontOverviewSettings(),
      projectGlyphSets: readProjectGlyphSets(this.fontController),
      myGlyphSets: getMyGlyphSets(),
    });
    this.fontOverviewSettings = this.fontOverviewSettingsController.model;

    this.glyphSetsController = new GlyphSetsController(
      this.fontController,
      this.fontOverviewSettingsController
    );

    this.glyphOrganizer = new GlyphOrganizer();
    this.glyphOrganizer.setSearchString(this.fontOverviewSettings.searchString);
    this.glyphOrganizer.setGroupByKeys(this.fontOverviewSettings.groupByKeys);

    this.fontOverviewSettingsController.addKeyListener(
      persistentSettings.map(({ key }) => key),
      (event) => {
        if (event.senderInfo?.senderID !== this) {
          this.updateWindowLocation();
        }
      }
    );

    this.fontOverviewSettingsController.addKeyListener("searchString", (event) => {
      this.glyphOrganizer.setSearchString(event.newValue);
      this.updateGlyphSelection();
    });

    this.fontOverviewSettingsController.addKeyListener("groupByKeys", (event) => {
      this.glyphOrganizer.setGroupByKeys(event.newValue);
      this.updateGlyphSelection();
    });

    this.fontOverviewSettingsController.addKeyListener(
      [
        "projectGlyphSets",
        "myGlyphSets",
        "projectGlyphSetSelection",
        "myGlyphSetSelection",
      ],
      (event) => {
        this.updateGlyphSelection();
      }
    );

    setupLocationDependencies(this.fontController, this.fontOverviewSettingsController);

    this._updateFromWindowLocation();

    const { subscriptionPattern } = this.getSubscriptionPatterns();
    await this.fontController.subscribeChanges(subscriptionPattern, false);

    const sidebarContainer = document.querySelector("#sidebar-container");
    const glyphCellViewContainer = document.querySelector("#glyph-cell-view-container");

    glyphCellViewContainer.appendChild(
      html.div({ id: "font-overview-no-glyphs" }, [
        translate("font-overview.dialog.no-glyphs-found"),
      ])
    );

    this.navigation = new FontOverviewNavigation(this);

    this._cellView = new GlyphCellView(
      this.fontController,
      this.fontOverviewSettingsController
    );
    this._listView = new GlyphListView(
      this.fontController,
      this.fontOverviewSettingsController
    );
    for (const view of [this._cellView, this._listView]) {
      view.onOpenSelectedGlyphs = (event) => this.openSelectedGlyphs();
      view.oncontextmenu = (event) => this.handleContextMenu(event);
    }
    this._activeView = this._cellView;

    this.fontOverviewSettingsController.addKeyListener("cellMagnification", (event) => {
      this._cellView.magnification = event.newValue;
    });
    this._cellView.magnification = this.fontOverviewSettings.cellMagnification;

    this.fontOverviewSettingsController.addKeyListener("viewMode", (event) => {
      this._updateViewMode();
    });

    sidebarContainer.appendChild(this.navigation);
    glyphCellViewContainer.appendChild(this._cellView);
    glyphCellViewContainer.appendChild(this._listView);
    this._updateViewMode();

    this.fontController.addChangeListener({ glyphMap: null }, () => {
      this._updateGlyphItemList();
    });

    this.fontController.addChangeListener(
      { sources: null, customData: { "fontra.sourceStatusFieldDefinitions": null } },
      () => {
        /*
         * The glyph cells may need updating because of changes in the font sources
         * (eg. the ascender/descender values determine the relative glyph size in
         * the cells) or because the status definitions changed.
         * Trigger active cell update by setting the location again. It has to be
         * a distinct object, as the ObservableController ignores "same" objects
         */
        this.fontOverviewSettings.fontLocationUser = {
          ...this.fontOverviewSettings.fontLocationUser,
        };
      }
    );

    document.addEventListener("keydown", (event) => this.handleKeyDown(event));

    this._updateGlyphItemList();
  }

  async externalChange(change, isLiveChange) {
    await super.externalChange(change, isLiveChange);
    this.undoStack.clear();
  }

  async reloadEverything() {
    await super.reloadEverything();
    this.undoStack.clear();
  }

  _updateFromWindowLocation() {
    const viewInfo = readObjectFromURLFragment();
    if (!viewInfo) {
      message(
        translate("The URL is malformed"),
        translate("The UI settings could not be restored.")
      ); // TODO: translation
      return;
    }
    const defaultSettings = getDefaultFontOverviewSettings();
    this.fontOverviewSettingsController.withSenderInfo({ senderID: this }, () => {
      for (const { key, infoKey, fromJSON } of persistentSettings) {
        const value = viewInfo[infoKey ?? key];
        if (value !== undefined) {
          this.fontOverviewSettings[key] = fromJSON?.(value) || value;
        } else {
          this.fontOverviewSettings[key] = defaultSettings[key];
        }
      }
    });
    if (
      !this.fontOverviewSettings.myGlyphSetSelection.length &&
      !this.fontOverviewSettings.projectGlyphSetSelection.length
    ) {
      this.fontOverviewSettings.projectGlyphSetSelection = [
        THIS_FONTS_GLYPHSET,
        ...Object.values(this.fontOverviewSettings.projectGlyphSets)
          .map(({ url }) => url)
          .filter((url) => url),
      ];
    }
  }

  _updateWindowLocation() {
    const viewInfo = Object.fromEntries(
      persistentSettings.map(({ key, infoKey, toJSON }) => [
        infoKey ?? key,
        toJSON?.(this.fontOverviewSettings[key]) || this.fontOverviewSettings[key],
      ])
    );
    writeObjectToURLFragment(viewInfo);
  }

  _updateGlyphItemList() {
    this._fontGlyphItemList = this.glyphOrganizer.sortGlyphs(
      glyphMapToItemList(this.fontController.glyphMap)
    );
    this.updateGlyphSelection();
  }

  async _updateGlyphSelection() {
    const { combinedGlyphMap, shouldSort } =
      await this.glyphSetsController.getCombinedGlyphMap(this._fontGlyphItemList);

    let combinedItemList = glyphMapToItemList(combinedGlyphMap);

    if (shouldSort) {
      combinedItemList = this.glyphOrganizer.sortGlyphs(combinedItemList);
    }

    const glyphItemList = this.glyphOrganizer.filterGlyphs(combinedItemList, true);
    const glyphSections = this.glyphOrganizer.groupGlyphs(glyphItemList);
    this._glyphSections = glyphSections;
    this.glyphCellView.setGlyphSections(glyphSections);

    // Show placeholder if no glyphs are found
    const noGlyphsElement = document.querySelector("#font-overview-no-glyphs");
    noGlyphsElement.classList.toggle("shown", !glyphSections.length);

    if (this.glyphCellView.glyphSelection?.size) {
      // If we have a selection, make sure the (beginning of) the selection
      // is visible. But wait until the next event cycle.
      await sleepAsync(0);
      this.glyphCellView.scrollFirstSelectedGlyphIntoView();
    }
  }

  // The view that is currently shown: the glyph cell view or the list view.
  // Both share the same selection and section settings.
  get glyphCellView() {
    return this._activeView || this._cellView;
  }

  _updateViewMode() {
    const mode = this.fontOverviewSettings.viewMode === "list" ? "list" : "cells";
    this._activeView = mode === "list" ? this._listView : this._cellView;
    this._cellView.style.display = mode === "list" ? "none" : "";
    this._listView.style.display = mode === "list" ? "" : "none";
    this._cellView.magnification = this.fontOverviewSettings.cellMagnification;
    if (this._glyphSections) {
      this._activeView.setGlyphSections(this._glyphSections);
    }
  }

  handleContextMenu(event) {
    event.preventDefault();

    const { x, y } = event;
    showMenu(this.getEditMenuItems(), { x: x + 1, y: y - 1 });
  }

  openSelectedGlyphs() {
    const selectedGlyphInfo = this.glyphCellView.getSelectedGlyphInfo();
    if (!selectedGlyphInfo.length) {
      return;
    }

    openGlyphsInEditor(
      selectedGlyphInfo,
      this.fontOverviewSettings.fontLocationUser,
      this.fontController.glyphMap,
      this.fontOverviewSettings.projectGlyphSetSelection,
      this.fontOverviewSettings.myGlyphSetSelection
    );
  }

  handleKeyDown(event) {
    if (document.activeElement === document.querySelector("menu-bar")) {
      return;
    }
    const actionIdentifier = getActionIdentifierFromKeyEvent(event);
    if (actionIdentifier) {
      event.preventDefault();
      event.stopImmediatePropagation();
      doPerformAction(actionIdentifier, event);
    } else {
      if (isActiveElementTypeable()) {
        // The cell area for sure doesn't have the focus
        return;
      }
      this.glyphCellView.handleKeyDown(event);
    }
  }

  initActions() {
    registerActionCallbacks(
      "action.undo",
      () => this.doUndoRedo(false),
      () => this.canUndoRedo(false),
      () => this.getUndoRedoLabel(false)
    );

    registerActionCallbacks(
      "action.redo",
      () => this.doUndoRedo(true),
      () => this.canUndoRedo(true),
      () => this.getUndoRedoLabel(true)
    );

    registerActionCallbacks(
      "action.cut",
      () => this.doCut(),
      () => this.canCutCopyOrDelete()
    );

    registerActionCallbacks(
      "action.copy",
      () => this.doCopy(),
      () => this.canCutCopyOrDelete()
    );

    registerActionCallbacks(
      "action.copy-glyphname",
      () => this.doCopyGlyphNames(),
      () => !!this.glyphCellView.glyphSelection?.size,
      () =>
        translatePlural(
          "action.copy-glyphname",
          this.glyphCellView.glyphSelection?.size ?? 0
        )
    );

    registerActionCallbacks(
      "action.copy-character",
      () => this.doCopyCharacters(),
      () => !!this.glyphCellView.glyphSelection?.size,
      () =>
        translatePlural(
          "action.copy-character",
          this.glyphCellView.glyphSelection?.size ?? 0
        )
    );

    registerActionCallbacks(
      "action.paste",
      () => this.doPaste(),
      () => this.canPaste()
    );

    registerActionCallbacks(
      "action.delete",
      (event) => this.doDelete(),
      () => this.canCutCopyOrDelete()
    );

    registerActionCallbacks(
      "action.select-all",
      async () => {
        const { combinedGlyphMap } = await this.glyphSetsController.getCombinedGlyphMap(
          this._fontGlyphItemList
        );
        this.glyphCellView.glyphSelection = new Set(Object.keys(combinedGlyphMap));
      },
      () => true
    );

    registerActionCallbacks(
      "action.select-none",
      () => (this.glyphCellView.glyphSelection = new Set()),
      () => this.glyphCellView.glyphSelection?.size > 0
    );

    registerActionCallbacks("action.zoom-in", () => this.zoomIn());
    registerActionCallbacks("action.zoom-out", () => this.zoomOut());
  }

  getSubscriptionPatterns() {
    const subscriptionPattern = this.fontController.getRootSubscriptionPattern();
    subscriptionPattern["glyphs"] = null;
    return { subscriptionPattern };
  }

  getUndoRedoLabel(isRedo) {
    const info = this.undoStack.getTopUndoRedoRecord(isRedo)?.info;
    return (
      (isRedo ? translate("action.redo") : translate("action.undo")) +
      (info ? " " + translate(info.label) : "")
    );
  }

  canUndoRedo(isRedo) {
    return this.undoStack.getTopUndoRedoRecord(isRedo)?.info;
  }

  async doUndoRedo(isRedo) {
    let undoRecord = this.undoStack.popUndoRedoRecord(isRedo);
    if (!undoRecord) {
      return;
    }
    if (isRedo) {
      undoRecord = reverseUndoRecord(undoRecord);
    }
    this.fontController.applyChange(undoRecord.rollbackChange);

    await this.fontController.postChange(
      undoRecord.rollbackChange,
      undoRecord.change,
      undoRecord.info.label
    );

    await sleepAsync(0);
    undoRecord.info.contextCallbacks?.[isRedo ? "redoCallback" : "undoCallback"]?.();
  }

  doCut() {
    this.doCopy();
    this.doDelete();
  }

  doCopy() {
    const glyphNamesToCopy = this.getSelectedExistingGlyphNames();

    const jsonStringPromise = this.buildJSONStringForGlyphs(glyphNamesToCopy);

    let svgStringPromise;
    let glifStringPromise;

    if (glyphNamesToCopy.length == 1) {
      const stringPromises = this.buildPathStringsForGlyph(glyphNamesToCopy[0]);
      svgStringPromise = stringPromises.then((strings) => strings.svgString);
      glifStringPromise = stringPromises.then((strings) => strings.glifString);
    }

    const mapping = {
      "svg": svgStringPromise,
      "glif": glifStringPromise,
      "fontra-json": jsonStringPromise,
    };

    const plainTextStringPromise =
      mapping[applicationSettingsController.model.clipboardFormat] || jsonStringPromise;

    if (plainTextStringPromise == jsonStringPromise) {
      localStorage.removeItem("clipboardSelection.text-plain");
      localStorage.removeItem("clipboardSelection.fontra-json");
    } else {
      plainTextStringPromise.then((plainTextString) => {
        localStorage.setItem("clipboardSelection.text-plain", plainTextString);
      });
      jsonStringPromise.then((jsonString) => {
        localStorage.setItem("clipboardSelection.fontra-json", jsonString);
      });
    }

    const clipboardObject = {
      "text/plain": plainTextStringPromise,
      "web fontra/json-clipboard": jsonStringPromise,
    };

    if (svgStringPromise) {
      clipboardObject["text/html"] = svgStringPromise;
      clipboardObject["image/svg+xml"] = svgStringPromise;
      clipboardObject["web image/svg+xml"] = svgStringPromise;
    }

    writeToClipboard(clipboardObject).catch((error) =>
      console.error("error during clipboard write:", error)
    );

    this.glyphCellView.glyphSelection = new Set(glyphNamesToCopy);
  }

  async buildJSONStringForGlyphs(glyphNames) {
    const glyphs = await this.fontController.getMultipleGlyphs(glyphNames);
    const sourceLocations = this.fontController.getSourceLocations();
    // We need to freeze the glyphMap because it may otherwise have been changed
    const glyphMap = Object.fromEntries(
      glyphNames.map((glyphName) => [
        glyphName,
        this.fontController.glyphMap[glyphName],
      ])
    );

    const clipboardGlyphs = glyphNames.map((glyphName) => ({
      codePoints: glyphMap[glyphName],
      variableGlyph: glyphs[glyphName],
    }));

    const backgroundImageData = await this.fontController.collectBackgroundImageData(
      ...clipboardGlyphs.map((g) => g.variableGlyph)
    );

    const clipboardData = {
      type: "fontra-glyph-array",
      data: {
        glyphs: clipboardGlyphs,
        sourceLocations,
        backgroundImageData,
      },
    };

    return JSON.stringify(clipboardData);
  }

  async buildPathStringsForGlyph(glyphName) {
    const glyphController = await this.fontController.getGlyphInstance(
      glyphName,
      this.fontOverviewSettings.fontLocationSource
    );

    const flattenedPath = glyphController.flattenedPath;
    const bounds = flattenedPath.getControlBounds() || {
      xMin: 0,
      yMin: 0,
      xMax: 0,
      yMax: 0,
    };

    const svgString = pathToSVG(flattenedPath, bounds);
    const glifString = staticGlyphToGLIF(
      glyphName,
      glyphController.instance,
      this.fontController.glyphMap[glyphName] || []
    );

    return { svgString, glifString };
  }

  async doCopyGlyphNames() {
    await writeToClipboard({
      "text/plain": Array.from(this.glyphCellView.glyphSelection).join(" "),
    });
  }

  async doCopyCharacters() {
    const { combinedGlyphMap } = await this.glyphSetsController.getCombinedGlyphMap(
      this._fontGlyphItemList
    );

    await writeToClipboard({
      "text/plain": Array.from(this.glyphCellView.glyphSelection)
        .map((glyphName) => combinedGlyphMap[glyphName][0])
        .filter((codePoint) => codePoint)
        .map((codePoint) => String.fromCodePoint(codePoint))
        .join(""),
    });
  }

  canPaste() {
    // TODO: do we have a pastable clipboard?
    // We need async support in the "canXxx" mechanism to find out.
    return true;
  }

  async doPaste() {
    const acceptableClipboardTypes = [
      "web fontra/json-clipboard",
      "web image/svg+xml",
      "image/svg+xml",
      "text/plain",
    ];

    const clipboardString = await readFromClipboard(acceptableClipboardTypes);

    if (!clipboardString) {
      return;
    }

    let jsonString = clipboardString.startsWith("{") ? clipboardString : null;

    if (
      !jsonString &&
      clipboardString === localStorage.getItem("clipboardSelection.text-plain")
    ) {
      jsonString = localStorage.getItem("clipboardSelection.fontra-json");
    }

    let clipboardData;

    const {
      glyphs: clipboardGlyphArray,
      sourceLocations,
      backgroundImageData,
    } = jsonString
      ? this._unpackJSONClipboard(jsonString)
      : await this._unpackOtherClipboard(clipboardString);

    if (!clipboardGlyphArray) {
      return;
    }

    let selectedGlyphInfos = this.glyphCellView.getSelectedGlyphInfo();
    let selectedGlyphNames = selectedGlyphInfos.map((info) => info.glyphName);

    const glyphMap = { ...this.fontController.glyphMap };

    if (!selectedGlyphInfos.length) {
      if (clipboardGlyphArray.some((glyphData) => !glyphData.variableGlyph.name)) {
        console.log("can't paste: clipboard has no glyph names");
        return;
      }

      selectedGlyphInfos = null;

      if (
        clipboardGlyphArray.some((glyphInfo) => glyphMap[glyphInfo.variableGlyph.name])
      ) {
        // At least some glyphs would be overwritten by the paste. Give the user some options.

        const newGlyphNames = await runDialogReplaceGlyphs(
          clipboardGlyphArray.map((glyphInfo) => glyphInfo.variableGlyph.name),
          glyphMap
        );
        if (!newGlyphNames) {
          // user cancelled
          return;
        }

        assert(newGlyphNames.length == clipboardGlyphArray.length);

        for (const i of range(clipboardGlyphArray.length)) {
          const glyphInfo = clipboardGlyphArray[i];
          const glyphName = newGlyphNames[i];

          if (glyphInfo.variableGlyph.name != glyphName) {
            glyphInfo.variableGlyph.name = glyphName;
            glyphInfo.codePoints = [];
          }
        }
      }

      selectedGlyphNames = clipboardGlyphArray.map(
        (glyphInfo) => glyphInfo.variableGlyph.name
      );
    }

    if (clipboardGlyphArray.length == 1 && selectedGlyphNames.length > 1) {
      // The clipboard contains a single glyph, yet multiple glyphs are selected.
      // Let's paste the copied glyph into all selected glyphs.
      for (const i of range(selectedGlyphNames.length - 1)) {
        clipboardGlyphArray.push(clipboardGlyphArray[0]);
      }
    }

    if (clipboardGlyphArray.length != selectedGlyphNames.length) {
      // TODO: warn if the source and target array lengths don't match?
    }

    const numGlyphs = Math.min(clipboardGlyphArray.length, selectedGlyphNames.length);
    selectedGlyphNames = selectedGlyphNames.slice(0, numGlyphs);

    const {
      glyphs: adjustedClipboardGlyphs,
      backgroundImageData: adjustedBackgroundImageData,
    } = this.fontController.adjustVariableGlyphsFromClipboard(
      clipboardGlyphArray
        .slice(0, numGlyphs)
        .map((clipboardGlyphInfo) => clipboardGlyphInfo.variableGlyph),
      sourceLocations || {},
      backgroundImageData
    );

    const clipboardGlyphsByName = Object.fromEntries(
      adjustedClipboardGlyphs.map((glyph) => [glyph.name, glyph])
    );

    const glyphs = await this.fontController.getMultipleGlyphs(selectedGlyphNames);
    const root = { glyphs, glyphMap };

    const changes = recordChanges(root, (root) => {
      for (const i of range(numGlyphs)) {
        const clipboardGlyphInfo = clipboardGlyphArray[i];
        const selectedGlyphInfo = selectedGlyphInfos?.[i];
        const destinationGlyphName = selectedGlyphNames[i];
        assert(clipboardGlyphInfo);
        assert(destinationGlyphName);
        const sourceGlyphName = clipboardGlyphInfo.variableGlyph.name;

        if (!selectedGlyphInfo) {
          root.glyphMap[destinationGlyphName] = clipboardGlyphInfo.codePoints || [];
        } else if (!glyphMap[destinationGlyphName]) {
          root.glyphMap[destinationGlyphName] = selectedGlyphInfo.codePoints || [];
        }

        const glyph = VariableGlyph.fromObject(clipboardGlyphsByName[sourceGlyphName]);
        glyph.name = destinationGlyphName;
        root.glyphs[destinationGlyphName] = glyph;
      }
    });

    this.glyphCellView.glyphSelection = new Set(selectedGlyphNames);

    this.fontController.applyChange(changes.change);

    {
      // glyphSelection closure
      const glyphSelection = this.glyphCellView.glyphSelection;
      const plural_s = numGlyphs > 1 ? "s" : "";
      await this.postChange(
        changes,
        plural_s ? translate("paste glyphs") : translate("paste glyph"),
        {
          undoCallback: () => {
            this.glyphCellView.glyphSelection = glyphSelection;
          },
          redoCallback: () => {
            this.glyphCellView.glyphSelection = glyphSelection;
          },
        }
      );
    }

    await Promise.all(
      selectedGlyphNames.map((glyphName) => this.fontController.glyphChanged(glyphName))
    );

    await this.fontController.writeBackgroundImages(adjustedBackgroundImageData);
  }

  _unpackJSONClipboard(jsonString) {
    let clipboardData;

    try {
      clipboardData = JSON.parse(jsonString);
    } catch (error) {
      console.error("can't parse JSON:", error);
      return {};
    }

    let clipboardGlyphs;

    if (clipboardData.type == "fontra-glyph-array") {
      clipboardGlyphs = clipboardData.data.glyphs;
    } else if (clipboardData.type == "fontra-variable-glyph") {
      clipboardGlyphs = [clipboardData.data];
    } else if (clipboardData.type == "fontra-layer-glyphs") {
      const glyphName = clipboardData.data.glyphName;
      const codePoints = clipboardData.data.codePoints || [];
      assert(glyphName);

      const glyph = clipboardData.data.layerGlyphs[0]?.glyph;
      assert(glyph);

      const variableGlyph = this.fontController.makeVariableGlyphFromSingleStaticGlyph(
        glyphName,
        glyph
      );

      clipboardGlyphs = [{ variableGlyph, glyphName, codePoints }];
    } else {
      console.log("Unrecognized JSON clipboard data format");
      return {};
    }

    return {
      glyphs: clipboardGlyphs,
      sourceLocations: clipboardData.data.sourceLocations,
      backgroundImageData: clipboardData.data.backgroundImageData,
    };
  }

  async _unpackOtherClipboard(clipboardString) {
    const glyph = await Backend.parseClipboard(clipboardString);
    if (!glyph) {
      return {};
    }

    const variableGlyph = this.fontController.makeVariableGlyphFromSingleStaticGlyph(
      undefined,
      glyph
    );
    return { glyphs: [{ variableGlyph }] };
  }

  canCutCopyOrDelete() {
    return this.getSelectedExistingGlyphNames().length > 0;
  }

  async doDelete() {
    const glyphMap = this.fontController.glyphMap;
    const glyphNamesToDelete = this.getSelectedExistingGlyphNames();
    // TODO: The following can take a long time for a big font with a big selection
    // Should there be:
    // - a warning?
    // - a progress dialog?
    const glyphs = await this.fontController.getMultipleGlyphs(glyphNamesToDelete);

    const root = { glyphs, glyphMap };
    const changes = recordChanges(root, (root) => {
      for (const glyphName of glyphNamesToDelete) {
        delete root.glyphMap[glyphName];
        delete root.glyphs[glyphName];
      }
    });
    {
      // glyphSelection closure
      const glyphSelection = this.glyphCellView.glyphSelection;
      const plural_s = glyphNamesToDelete.length > 1 ? "s" : "";
      await this.postChange(
        changes,
        plural_s ? translate("delete glyphs") : translate("delete glyph"),
        {
          undoCallback: () => {
            this.glyphCellView.glyphSelection = glyphSelection;
          },
          redoCallback: () => {
            this.glyphCellView.glyphSelection = new Set();
          },
        }
      );
    }
  }

  getSelectedGlyphNames(filterDuplicates = false) {
    const selectedGlyphInfo = this.glyphCellView.getSelectedGlyphInfo(filterDuplicates);
    return selectedGlyphInfo.map((info) => info.glyphName);
  }

  getSelectedExistingGlyphNames() {
    const glyphMap = this.fontController.glyphMap;
    return this.getSelectedGlyphNames().filter((glyphName) => glyphName in glyphMap);
  }

  canEditSelectedGlyphs() {
    return (
      !this.fontController.readOnly && this.getSelectedExistingGlyphNames().length > 0
    );
  }

  async _editSelectedGlyphs(editFunc, undoLabel) {
    const glyphNames = this.getSelectedExistingGlyphNames();
    if (!glyphNames.length) {
      return;
    }
    const glyphs = await this.fontController.getMultipleGlyphs(glyphNames);
    const root = { glyphs };
    const changes = recordChanges(root, (root) => {
      for (const glyphName of glyphNames) {
        const glyph = root.glyphs[glyphName];
        if (!glyph) {
          continue;
        }
        for (const [layerName, layer] of Object.entries(glyph.layers)) {
          if (layer.glyph) {
            editFunc(layer.glyph, layerName, glyph, glyphName);
          }
        }
      }
    });
    if (!changes.change) {
      return;
    }
    await this.postChange(changes, undoLabel);
    await Promise.all(
      glyphNames.map((glyphName) => this.fontController.glyphChanged(glyphName))
    );
  }

  async doBatchOutlineFix(fix) {
    const editFuncs = {
      "add-extremes": (layerGlyph) => {
        if (layerGlyph.path) {
          addExtremesToPath(layerGlyph.path);
        }
      },
      "correct-path-direction": (layerGlyph) => {
        const path = layerGlyph.path;
        if (!path) {
          return;
        }
        for (const contourIndex of getBadDirectionContourIndices(path)) {
          reverseContour(path, contourIndex);
        }
      },
      "remove-tiny-segments": (layerGlyph) => {
        if (layerGlyph.path) {
          removeTinySegments(layerGlyph.path);
        }
      },
    };
    const labels = {
      "add-extremes": "font-overview.menu.add-extremes",
      "correct-path-direction": "font-overview.menu.correct-path-direction",
      "remove-tiny-segments": "font-overview.menu.remove-tiny-segments",
    };
    await this._editSelectedGlyphs(editFuncs[fix], translate(labels[fix]));
  }

  async doBatchDecomposeComponents() {
    const glyphNames = this.getSelectedExistingGlyphNames();
    const decompositions = {};
    for (const glyphName of glyphNames) {
      const varGlyph = await this.fontController.getGlyph(glyphName);
      if (!varGlyph) {
        continue;
      }
      const layerLocations = {};
      for (let sourceIndex = 0; sourceIndex < varGlyph.sources.length; sourceIndex++) {
        const source = varGlyph.sources[sourceIndex];
        if (!(source.layerName in layerLocations)) {
          layerLocations[source.layerName] =
            varGlyph.getDenseSourceLocationForSourceIndex(sourceIndex);
        }
      }
      for (const [layerName, layer] of Object.entries(varGlyph.layers)) {
        const layerGlyph = layer.glyph;
        if (!layerGlyph?.components?.length) {
          continue;
        }
        const componentIndices = layerGlyph.components.map((component, index) => index);
        decompositions[glyphName] ??= {};
        decompositions[glyphName][layerName] = await decomposeComponents(
          layerGlyph.components,
          componentIndices,
          layerLocations[layerName] || {},
          (name) => this.fontController.getGlyph(name)
        );
      }
    }
    await this._editSelectedGlyphs((layerGlyph, layerName, glyph, glyphName) => {
      const info = decompositions[glyphName]?.[layerName];
      if (!info) {
        return;
      }
      for (const contour of info.path.iterContours()) {
        layerGlyph.path.appendContour(contour);
      }
      layerGlyph.components.splice(0, layerGlyph.components.length, ...info.components);
      for (const anchor of info.anchors) {
        if (!layerGlyph.anchors.some((a) => a.name === anchor.name)) {
          layerGlyph.anchors.push(anchor);
        }
      }
    }, translate("font-overview.menu.decompose"));
  }

  async doBatchUpdateMetricsKeys() {
    const glyphNames = this.getSelectedExistingGlyphNames();
    const errors = new Map();
    const cycles = new Set();

    // A glyph's metrics keys can reference other glyphs that are updated in
    // the same batch (e.g. A = H, H = O + 10). Recompute until the updates
    // settle, so a chain of dependencies does not lag one pass behind.
    // A chain can be as long as the selection, so allow one pass per glyph.
    for (let iteration = 0; iteration <= glyphNames.length; iteration++) {
      const result = await collectMetricsKeyUpdates(this.fontController, glyphNames);
      for (const error of result.errors) {
        const key = [error.glyphName, error.metricProperty, error.expression].join(
          "\u0000"
        );
        errors.set(key, error);
      }
      for (const cycle of result.cycles) {
        cycles.add(cycle);
      }
      const updatedGlyphNames = Object.keys(result.updates);
      if (!updatedGlyphNames.length) {
        break;
      }
      const glyphs = await this.fontController.getMultipleGlyphs(updatedGlyphNames);
      const root = { glyphs };
      const changes = recordChanges(root, (root) => {
        for (const [glyphName, layerDeltas] of Object.entries(result.updates)) {
          const glyph = root.glyphs[glyphName];
          if (!glyph) {
            continue;
          }
          for (const [layerName, delta] of Object.entries(layerDeltas)) {
            const layerGlyph = glyph.layers[layerName]?.glyph;
            if (layerGlyph) {
              applyMetricsKeyDelta(layerGlyph, delta);
            }
          }
        }
      });
      if (!changes.change) {
        break;
      }
      await this.postChange(changes, translate("font-overview.menu.update-metrics"));
      await Promise.all(
        updatedGlyphNames.map((glyphName) =>
          this.fontController.glyphChanged(glyphName)
        )
      );
    }

    const errorList = [...errors.values()];
    if (errorList.length || cycles.size) {
      const lines = [];
      if (cycles.size) {
        lines.push(
          translate("sidebar.selection-info.metrics-key.cycles", [...cycles].join(", "))
        );
      }
      for (const error of errorList.slice(0, 12)) {
        lines.push(`${error.glyphName}: ${error.expression} - ${error.error}`);
      }
      if (errorList.length > 12) {
        lines.push("\u2026");
      }
      await message(translate("font-overview.menu.update-metrics"), lines.join("\n"));
    }
  }

  async doSetExportFlag(exported) {
    const glyphNames = this.getSelectedExistingGlyphNames();
    if (!glyphNames.length) {
      return;
    }
    const glyphs = await this.fontController.getMultipleGlyphs(glyphNames);
    const root = { glyphs };
    const changes = recordChanges(root, (root) => {
      for (const glyphName of glyphNames) {
        const glyph = root.glyphs[glyphName];
        if (!glyph) {
          continue;
        }
        if (exported) {
          if (GLYPH_EXPORT_CUSTOM_DATA_KEY in glyph.customData) {
            delete glyph.customData[GLYPH_EXPORT_CUSTOM_DATA_KEY];
          }
        } else if (glyph.customData[GLYPH_EXPORT_CUSTOM_DATA_KEY] !== false) {
          glyph.customData[GLYPH_EXPORT_CUSTOM_DATA_KEY] = false;
        }
      }
    });
    if (!changes.change) {
      return;
    }
    await this.postChange(
      changes,
      translate(
        exported ? "font-overview.menu.export" : "font-overview.menu.do-not-export"
      )
    );
    await Promise.all(
      glyphNames.map((glyphName) => this.fontController.glyphChanged(glyphName))
    );
  }

  zoomIn() {
    this.fontOverviewSettings.cellMagnification = Math.min(
      this.fontOverviewSettings.cellMagnification * CELL_MAGNIFICATION_FACTOR,
      CELL_MAGNIFICATION_MAX
    );
  }

  zoomOut() {
    this.fontOverviewSettings.cellMagnification = Math.max(
      this.fontOverviewSettings.cellMagnification / CELL_MAGNIFICATION_FACTOR,
      CELL_MAGNIFICATION_MIN
    );
  }

  async postChange(changes, undoLabel, contextCallbacks) {
    const undoRecord = {
      change: changes.change,
      rollbackChange: changes.rollbackChange,
      info: {
        label: undoLabel,
        contextCallbacks: contextCallbacks,
      },
    };

    this.undoStack.pushUndoRecord(undoRecord);

    await this.fontController.postChange(
      changes.change,
      changes.rollbackChange,
      undoLabel
    );
  }
}

function openGlyphsInEditor(
  glyphsInfo,
  userLocation,
  glyphMap,
  projectGlyphSetSelection,
  myGlyphSetSelection
) {
  const url = new URL(window.location);
  url.pathname = url.pathname.replace("/fontoverview.html", "/editor.html");

  const viewInfo = {
    location: userLocation,
    text: "",
  };

  if (glyphsInfo.length === 1) {
    viewInfo.selectedGlyph = {
      lineIndex: 0,
      glyphIndex: 0,
      isEditing: glyphsInfo[0].glyphName in glyphMap,
    };
  }

  for (const { glyphName, codePoints } of glyphsInfo) {
    if (codePoints.length) {
      viewInfo.text +=
        0x002f === codePoints[0] ? "//" : String.fromCodePoint(codePoints[0]);
    } else {
      viewInfo.text += `/${glyphName.replaceAll(" ", "\\ ")}`;
    }
  }

  if (projectGlyphSetSelection.length) {
    viewInfo["projectGlyphSetSelection"] = projectGlyphSetSelection;
  }

  if (myGlyphSetSelection.length) {
    viewInfo["myGlyphSetSelection"] = myGlyphSetSelection;
  }

  url.hash = dumpURLFragment(viewInfo);
  window.open(url.toString());
}

const PASTE_REPLACE = "replace";
const PASTE_ADD_SUFFIX_TO_DUPLICATES = "add-suffix-to-duplicates";
const PASTE_ADD_SUFFIX_TO_ALL = "add-suffix-to-all";

async function runDialogReplaceGlyphs(glyphNames, glyphMap) {
  let outputGlyphNames = glyphNames;

  const controller = new ObservableController({
    behavior: PASTE_REPLACE,
    suffix: ".alt",
  });

  controller.synchronizeWithLocalStorage("fontra-paste-replace-glyphs.");

  if (
    controller.model.behavior !== PASTE_REPLACE &&
    controller.model.behavior !== PASTE_ADD_SUFFIX_TO_DUPLICATES &&
    controller.model.behavior !== PASTE_ADD_SUFFIX_TO_ALL
  ) {
    controller.model.behavior = PASTE_REPLACE;
  }

  const dialog = await dialogSetup(
    translate("font-overview.dialog.replace-existing-glyphs"),
    null,
    [
      {
        title: translate("dialog.cancel"),
        resultValue: "cancel",
        isCancelButton: true,
      },
      { title: translate("dialog.okay"), resultValue: "ok", isDefaultButton: true },
    ]
  );

  const radioGroup = [];

  for (const [label, value] of [
    [translate("font-overview.dialog.option.replace-existing-glyphs"), PASTE_REPLACE],
    [
      translate("font-overview.dialog.option.add-suffix-to-duplicates"),
      PASTE_ADD_SUFFIX_TO_DUPLICATES,
    ],
    [
      translate("font-overview.dialog.option.add-suffix-to-all-pasted"),
      PASTE_ADD_SUFFIX_TO_ALL,
    ],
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

  radioGroup.push(
    html.div(
      {
        style: `
        margin-top: 0.5em;
        margin-bottom: 0.5em;
        display: grid;
        grid-template-columns: min-content auto;
        justify-items: start;
        align-items: center;
        align-content: start;
        gap: 0.25em;
      `,
      },
      labeledTextInput(
        translate("font-overview.dialog.label.suffix"),
        controller,
        "suffix",
        { id: "suffix-text-input" }
      )
    ),
    html.div({ id: "warning-string" }, [""])
  );

  const dialogContent = html.div({}, radioGroup);

  const updateAndValidate = () => {
    const { behavior, suffix } = controller.model;
    const cleanSuffix = suffix.trim();

    switch (behavior) {
      case PASTE_ADD_SUFFIX_TO_ALL:
        outputGlyphNames = glyphNames.map((glyphName) => glyphName + cleanSuffix);
        break;
      case PASTE_ADD_SUFFIX_TO_DUPLICATES:
        outputGlyphNames = glyphNames.map((glyphName) =>
          glyphMap[glyphName] ? glyphName + cleanSuffix : glyphName
        );
        break;
      default:
        outputGlyphNames = glyphNames;
    }

    const warningString = makeOverwriteGlyphsWarningString(outputGlyphNames, glyphMap);
    const warningElement = dialogContent.querySelector("#warning-string");
    warningElement.innerText = warningString;
  };

  controller.addKeyListener(["behavior", "suffix"], (event) => updateAndValidate());
  updateAndValidate();

  dialog.setContent(dialogContent);

  const result = await dialog.run();

  return result === "ok" ? outputGlyphNames : null;
}

function makeOverwriteGlyphsWarningString(
  glyphNames,
  glyphMap,
  numMentionedGlyphs = 3
) {
  glyphNames = glyphNames.filter((glyphName) => glyphMap[glyphName]);

  if (glyphNames.length <= 1) {
    return glyphNames.length
      ? translate("⚠️ Glyph '%0' will be overwritten.", glyphNames[0])
      : translate("No glyphs will be overwritten.");
  }

  const numMore = glyphNames.length - numMentionedGlyphs;
  const mentioned = glyphNames
    .slice(0, numMentionedGlyphs)
    .map((glyphName) => `'${glyphName}'`);

  return numMore > 0
    ? translate(
        "⚠️ Glyphs %0 and %1 more will be overwritten.",
        mentioned.join(", "),
        numMore
      )
    : translate(
        "⚠️ Glyphs %0 and %1 will be overwritten.",
        mentioned.slice(0, -1).join(", "),
        mentioned.at(-1)
      );
}
