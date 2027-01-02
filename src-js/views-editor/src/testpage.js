import {
  doPerformAction,
  getActionIdentifierFromKeyEvent,
  registerAction,
  registerActionCallbacks,
} from "@fontra/core/actions.js";
import { reverseUndoRecord, UndoStack } from "@fontra/core/font-controller.js";
import { makeFontraMenuBar } from "@fontra/core/fontra-menus.js";
import * as html from "@fontra/core/html-utils.js";
import { loaderSpinner } from "@fontra/core/loader-spinner.js";
import { languageController, translate } from "@fontra/core/localization.js";
import { normalizeShape, SHAPE_KINDS } from "@fontra/core/smart-shapes.js";
import { ViewController } from "@fontra/core/view-controller.js";
import { dumpURLFragment } from "@fontra/core/utils.ts";
import "@fontra/web-components/glyph-search-list.js";
import { InlineSVG } from "@fontra/web-components/inline-svg.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";
import { dialogSetup } from "@fontra/web-components/modal-dialog.js";
import { RangeSlider } from "@fontra/web-components/range-slider.js";
import { changeFont } from "./image-crop-glyphs.js";
import { getFileName } from "./studio-screenshot.js";
import { PageCanvas } from "./testpage-canvas.js";
import {
  ALIGNMENTS,
  BLOCKS,
  COLOR_PRESETS,
  completePage,
  editItems,
  FORMATS,
  freezeBlocks,
  getContrast,
  getItem,
  getPageSize,
  getStoredPage,
  POINTS_PER_MM,
  rateContrast,
  storePage,
} from "./testpage-data.js";
import { isPlaced, layoutPage } from "./testpage-layout.js";
import { LAYOUTS, makeLayout } from "./testpage-layouts.js";
import {
  alignBoxes,
  distributeBoxes,
  fitToFrame,
  getBox,
  getFrame,
  makeId,
  makeMatrix,
  makeOutline,
  MIN_SIZE,
  NEW_SHAPES,
  OBJECT_DEFAULTS,
  OUTLINE_UNITS,
  reorder,
  rotateItem,
  round,
  scaleItem,
} from "./testpage-objects.js";
import { makePDF } from "./testpage-pdf.js";
import {
  FONT_LETTERS,
  getDefaultSample,
  getSample,
  SAMPLES,
} from "./testpage-samples.js";
import { TextSetter } from "./testpage-setter.js";

const PIXELS_PER_POINT = 96 / 72; // At its real size
const PICTURE_RESOLUTION = 300; // Pixels per inch
const MAX_PICTURE_SIZE = 7000;
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 16;
const STAGE_MARGIN = 32; // Pixels, around a page that fits
const MIN_VISIBLE = 80; // Pixels of the page that can't be moved out of sight
const TYPING_PAUSE = 1200; // Milliseconds

const CLIPBOARD_KEY = "fontra.testpage.clipboard";
const COPY_DISTANCE = 12; // Points
const SHOWN_LETTERS = ["a", "g", "R", "A", "n"]; // The first that the font has

const ICONS = {
  text: "/images/tool-text.svg",
  glyph: "/images/testpage-glyph.svg",
  rectangle: "/images/tool-rectangle.svg",
  ellipse: "/images/tool-ellipse.svg",
  polygon: "/images/testpage-polygon.svg",
  star: "/images/testpage-star.svg",
  line: "/images/testpage-line.svg",
  arrow: "/images/testpage-arrow.svg",
  path: "/images/testpage-path.svg",
};

const ALIGN_ICONS = {
  left: "/tabler-icons/vertical-align-left.svg",
  center: "/tabler-icons/vertical-align-center.svg",
  right: "/tabler-icons/vertical-align-right.svg",
  top: "/tabler-icons/horizontal-align-top.svg",
  middle: "/tabler-icons/horizontal-align-center.svg",
  bottom: "/tabler-icons/horizontal-align-bottom.svg",
};

const DISTRIBUTE_ICONS = {
  x: "/tabler-icons/layout-distribute-vertical.svg",
  y: "/tabler-icons/layout-distribute-horizontal.svg",
};

const text = (key, ...args) => translate(`testpage.${key}`, ...args);

export class TestPageController extends ViewController {
  static titlePattern(displayName) {
    return `${text("title")} — ${displayName}`;
  }

  async start() {
    await super.start();

    this.undoStack = new UndoStack();
    this.stored = getStoredPage(this.fontController.customData);
    this.selection = []; // Of blocks and objects, the last one is the main one
    this.frames = {};
    this.drawn = {};
    this.outlines = new Map(); // id -> { key, outline }
    this.zoom = 1;
    this.origin = { x: 0, y: 0 }; // Of the page, in pixels
    this.isFitted = true;
    this.paths = new WeakMap(); // outline -> Path2D
    this.setter = new TextSetter(this.fontController, () => this.scheduleRender());

    this.initActions();
    document
      .querySelector(".top-bar-container")
      .append(makeFontraMenuBar(["File", "Edit", "View", "Font"], this));
    this.buildPage();

    const { subscriptionPattern } = this.getSubscriptionPatterns();
    await this.fontController.subscribeChanges(subscriptionPattern, false);
    this.fontController.addChangeListener({ customData: null }, () => {
      this.stored = getStoredPage(this.fontController.customData);
      this.refresh();
    });
    this.fontController.addChangeListener({ axes: null, sources: null }, () =>
      this.buildLocation()
    );

    window.addEventListener("keydown", (event) => this.handleKeyDown(event));
    // Don't lose what was typed last
    window.addEventListener("pagehide", () => this.commitText());
    document.addEventListener("visibilitychange", () => this.commitText());
    this.refresh();
  }

  getSubscriptionPatterns() {
    return {
      subscriptionPattern: {
        axes: null,
        conditionalSubstitutions: null,
        customData: null,
        features: null,
        glyphInfos: null,
        glyphMap: null,
        glyphs: null,
        kerning: null,
        sources: null,
        unitsPerEm: null,
      },
    };
  }

  async reloadEverything() {
    await super.reloadEverything();
    this.undoStack.clear();
    this.stored = getStoredPage(this.fontController.customData);
    this.setter.reset();
    this.buildLocation();
    this.refresh();
  }

  // === The data ===

  // While a slider moves, or someone types, there is a draft
  get page() {
    return completePage(this.draft ?? this.stored);
  }

  // The item that the settings are about
  get block() {
    return getItem(this.page, this.selection.at(-1));
  }

  get isText() {
    return this.selection.length === 1 && this.block?.type === "text";
  }

  // With a text cursor on the page
  get isWriting() {
    return this.isText && document.activeElement === this.textArea;
  }

  get pixelsPerPoint() {
    return this.zoom * PIXELS_PER_POINT;
  }

  complete(page) {
    return completePage(page);
  }

  get sample() {
    const { sample } = this.page;
    const { language } = languageController.model;
    if (this.cachedSample?.key !== `${sample} ${language}` || sample === FONT_LETTERS) {
      this.cachedSample = {
        key: `${sample} ${language}`,
        ...getSample(sample, language, (character) =>
          this.setter.hasCharacter(character)
        ),
      };
    }
    return this.cachedSample;
  }

  getText(id, page = this.page) {
    return getItem(page, id)?.text ?? this.sample[id] ?? "";
  }

  setDraft(editFunc) {
    this.draft = structuredClone(this.draft ?? this.stored);
    editFunc(this.draft);
    this.scheduleRender();
  }

  setDraftPage(page) {
    this.draft = page;
    this.scheduleRender();
  }

  dropDraft() {
    this.draft = undefined;
    this.refresh();
  }

  // A copy to change items in. Running text gets a place of its own first.
  getEditablePage(ids) {
    const page = structuredClone(this.draft ?? this.stored);
    const { blocks } = this.page;
    return ids.some((id) => blocks[id] && !isPlaced(blocks[id]))
      ? freezeBlocks(page, this.layout.blocks)
      : page;
  }

  // Change the page, and keep it in the font
  async change(labelKey, editFunc) {
    const stored = structuredClone(this.draft ?? this.stored);
    editFunc?.(stored);
    this.draft = undefined;
    this.stored = stored;
    this.refresh();
    if (this.fontController.readOnly) {
      return; // It lasts as long as the page is open
    }
    const undoRecord = await changeFont(
      this.fontController,
      text(labelKey),
      [],
      (root) => storePage(root.customData, stored)
    );
    if (undoRecord) {
      this.undoStack.pushUndoRecord(undoRecord);
    }
  }

  // Change everything that is selected and has these settings
  editSelection(page, values) {
    const complete = completePage(page);
    const [key] = Object.keys(values);
    const ids = this.selection.filter((id) => {
      const { type } = getItem(complete, id) ?? {};
      return key === "color" || key in (OBJECT_DEFAULTS[type] ?? {});
    });
    editItems(page, Object.fromEntries(ids.map((id) => [id, values])));
  }

  changeBlock(values, isDraft) {
    const edit = (page) => this.editSelection(page, values);
    if (isDraft) {
      this.setDraft(edit);
    } else {
      this.change("undo.style", edit);
    }
  }

  changePage(labelKey, values, isDraft) {
    const edit = (page) => Object.assign(page, values);
    if (isDraft) {
      this.setDraft(edit);
    } else {
      this.change(labelKey, edit);
    }
  }

  // Everything that has a place of its own goes along with the size of the page
  changeFormat(values) {
    this.change("undo.format", (stored) => {
      const before = completePage(stored);
      Object.assign(stored, values);
      const [from, to] = [before, completePage(stored)].map((page) => {
        const { width, height } = getPageSize(page);
        return { width: width * POINTS_PER_MM, height: height * POINTS_PER_MM };
      });
      const changes = before.order
        .filter((id) => this.frames[id] && isPlaced(getItem(before, id)))
        .map((id) => [id, scaleItem(getItem(before, id), this.frames[id], from, to)]);
      editItems(stored, Object.fromEntries(changes));
    });
  }

  typeText(value) {
    const [id] = this.selection;
    this.setDraft((page) =>
      editItems(page, {
        [id]: { text: value === this.sample[id] ? undefined : value },
      })
    );
    this.isTyping = true;
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => this.commitText(), TYPING_PAUSE);
  }

  commitText() {
    clearTimeout(this.typingTimer);
    if (this.isTyping) {
      this.isTyping = false;
      this.change("undo.text");
    }
  }

  chooseSample(sample) {
    this.commitText();
    this.change("undo.text", (page) => {
      // What was removed from a page that someone arranged stays away
      const isArranged = Object.values(page.blocks ?? {}).some(isPlaced);
      page.sample = sample;
      for (const block of Object.values(page.blocks ?? {})) {
        if (!(isArranged && block.text === "" && !isPlaced(block))) {
          delete block.text;
        }
      }
    });
  }

  // === Items: add, copy, remove, arrange ===

  // In place of another object, in place of a block it isn't possible
  replaceObject(page, id, object) {
    return { ...page, objects: { ...page.objects, [id]: object } };
  }

  // As an object that doesn't depend on the sample text or the running text
  getCopy(page, id) {
    const item = getItem(completePage(page), id);
    if (!BLOCKS.includes(id)) {
      return structuredClone(item);
    }
    const { x, y, width } = this.frames[id] ?? {};
    return {
      ...structuredClone(item),
      text: this.getText(id),
      ...(isPlaced(item) ? {} : { x: round(x), y: round(y), width: round(width) }),
    };
  }

  // Returns the page and the ids of the copies
  addObjects(page, objects) {
    page = structuredClone(page);
    page.objects ??= {};
    const ids = objects.map((object) => {
      const id = makeId(page.objects);
      page.objects[id] = object;
      return id;
    });
    return [page, ids];
  }

  addCopies(page, ids, distance) {
    const { order } = this.page;
    const copies = [...ids]
      .sort((a, b) => order.indexOf(a) - order.indexOf(b))
      .map((id) => {
        const copy = this.getCopy(page, id);
        return { ...copy, x: round(copy.x + distance), y: round(copy.y + distance) };
      });
    return this.addObjects(page, copies);
  }

  duplicate() {
    const [page, ids] = this.addCopies(
      this.draft ?? this.stored,
      this.selection,
      COPY_DISTANCE
    );
    this.selection = ids;
    this.draft = page;
    this.change("undo.duplicate");
  }

  copy() {
    const page = this.draft ?? this.stored;
    const { order } = this.page;
    const items = order
      .filter((id) => this.selection.includes(id))
      .map((id) => this.getCopy(page, id));
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify({ items, pasted: 0 }));
  }

  getClipboard() {
    try {
      const data = JSON.parse(localStorage.getItem(CLIPBOARD_KEY));
      return data?.items?.length ? data : undefined;
    } catch {
      return undefined;
    }
  }

  paste() {
    const { items, pasted } = this.getClipboard() ?? {};
    if (!items) {
      return;
    }
    const distance = (pasted + 1) * COPY_DISTANCE;
    const moved = items.map((item) => ({
      ...item,
      x: round(item.x + distance),
      y: round(item.y + distance),
    }));
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify({ items, pasted: pasted + 1 }));
    const [page, ids] = this.addObjects(this.draft ?? this.stored, moved);
    this.selection = ids;
    this.draft = page;
    this.change("undo.paste");
  }

  deleteItems(ids, labelKey = "undo.delete") {
    const page = this.getEditablePage(ids);
    for (const id of ids) {
      if (BLOCKS.includes(id)) {
        page.blocks = { ...page.blocks, [id]: { text: "" } };
      } else {
        delete page.objects[id];
      }
    }
    this.selection = this.selection.filter((id) => !ids.includes(id));
    this.draft = page;
    this.change(labelKey);
  }

  changeOrder(step) {
    const order = reorder(this.page.order, new Set(this.selection), step);
    this.change("undo.order", (page) => (page.order = order));
  }

  moveItems(labelKey, moves) {
    const page = this.getEditablePage(this.selection);
    const complete = completePage(page);
    editItems(
      page,
      Object.fromEntries(
        moves.map(([id, { dx, dy }]) => {
          const { x, y } = getItem(complete, id);
          return [id, { x: round(x + dx), y: round(y + dy) }];
        })
      )
    );
    this.draft = page;
    this.change(labelKey);
  }

  align(side) {
    const { size, margin } = this.layout;
    const ids = this.selection.filter((id) => this.frames[id]);
    const area = {
      x: margin,
      y: margin,
      width: size.width - 2 * margin,
      height: size.height - 2 * margin,
    };
    const boxes = ids.map((id) => getBox([this.frames[id]]));
    const moves = alignBoxes(boxes, side, area);
    this.moveItems(
      "undo.move",
      ids.map((id, i) => [id, moves[i]])
    );
  }

  distribute(axis) {
    const ids = this.selection.filter((id) => this.frames[id]);
    const moves = distributeBoxes(
      ids.map((id) => getBox([this.frames[id]])),
      axis
    );
    this.moveItems(
      "undo.move",
      ids.map((id, i) => [id, moves[i]])
    );
  }

  // With the arrow keys: one step in the undo history for as long as a key is down
  nudge(dx, dy) {
    const page = this.getEditablePage(this.selection);
    const complete = completePage(page);
    const changes = this.selection
      .filter((id) => this.frames[id])
      .map((id) => {
        const { x, y } = getItem(complete, id);
        return [id, { x: round(x + dx), y: round(y + dy) }];
      });
    this.isNudging = true;
    this.setDraftPage(editItems(page, Object.fromEntries(changes)));
  }

  endNudge() {
    if (this.isNudging) {
      this.isNudging = false;
      this.change("undo.move");
    }
  }

  // A number for the place or size of an item
  setPlace(key, value) {
    const [id] = this.selection;
    const frame = this.frames[id];
    if (!frame || !Number.isFinite(value)) {
      this.refresh();
      return;
    }
    const page = this.getEditablePage([id]);
    const item = getItem(completePage(page), id);
    let changes;
    if (key === "rotation") {
      changes = rotateItem(item, frame, value);
    } else {
      const points = value * POINTS_PER_MM;
      const isSize = key === "width" || key === "height";
      const changed = { ...frame, [key]: isSize ? Math.max(MIN_SIZE, points) : points };
      if (item.type === "glyph" && isSize) {
        const scale = changed[key] / frame[key];
        changed.width = frame.width * scale;
        changed.height = frame.height * scale;
      }
      changes = fitToFrame(item, frame, changed, [1, 0]);
      if (item.type === "text" && key === "height") {
        changes = { height: round(changed.height) };
      }
    }
    this.draft = editItems(page, { [id]: changes });
    this.change(key === "rotation" ? "undo.turn" : "undo.place");
  }

  get glyphToShow() {
    const { glyphMap } = this.fontController;
    return (
      SHOWN_LETTERS.find((name) => glyphMap[name]?.length) ??
      Object.keys(glyphMap).find((name) => glyphMap[name].length) ??
      Object.keys(glyphMap)[0]
    );
  }

  async measureGlyph(name) {
    return { name, bounds: (await this.setter.getGlyph(name, {})).bounds };
  }

  // A new item with its center at this point of the page: { object, frame }. `glyph`
  // comes from measureGlyph().
  makeNewItem(kind, point, glyph) {
    const { size } = this.layout;
    const unit = Math.min(size.width, size.height);
    let object;
    const info = {};
    if (kind === "text") {
      const textSize = Math.round(unit / 25);
      object = {
        type: "text",
        text: text("new-text"),
        size: textSize,
        width: round(unit * 0.45),
      };
      info.height = textSize;
    } else if (kind === "glyph") {
      object = { type: "glyph", glyph: glyph.name, size: Math.round(unit * 0.5) };
      info.bounds = glyph.bounds;
    } else {
      object = structuredClone(NEW_SHAPES[kind]);
      object.width = round(unit * 0.25);
      if (object.type === "line") {
        object.width = round(unit * 0.4);
        object.weight = round((unit / 600) * (object.weight ?? 1));
      } else {
        object.height = object.width;
      }
    }
    const zero = getFrame({ ...OBJECT_DEFAULTS[object.type], ...object }, info);
    object.x = round(point.x - zero.x - zero.width / 2);
    object.y = round(point.y - zero.y - zero.height / 2);
    const frame = getFrame({ ...OBJECT_DEFAULTS[object.type], ...object }, info);
    return { object, frame };
  }

  // In the middle of what is in sight
  async addItem(kind) {
    this.commitText();
    let glyph;
    if (kind === "glyph") {
      const name = await this.chooseGlyph();
      if (!name) {
        return;
      }
      glyph = await this.measureGlyph(name);
    }
    const { left, top, width, height } = this.stage.getBoundingClientRect();
    const { size } = this.layout;
    const middle = this.pageCanvas.getPagePoint({
      clientX: left + width / 2,
      clientY: top + height / 2,
    });
    const { object } = this.makeNewItem(
      kind,
      {
        x: Math.min(size.width, Math.max(0, middle.x)),
        y: Math.min(size.height, Math.max(0, middle.y)),
      },
      glyph
    );
    const [page, ids] = this.addObjects(this.stored, [object]);
    this.pageCanvas.stopPoints();
    this.selection = ids;
    this.draft = page;
    this.change("undo.add");
    await this.isRendering;
    if (kind === "text") {
      this.pageCanvas.editItem(ids[0]);
    } else {
      this.stage.focus({ preventScroll: true });
    }
  }

  // Drag a button of the tool bar onto the page
  initToolDrag(button, kind) {
    let start;
    let glyph;
    let wasDragged = false;
    button.addEventListener("pointerdown", async (event) => {
      wasDragged = false;
      if (event.button === 0 && this.layout) {
        start = { x: event.clientX, y: event.clientY };
        button.setPointerCapture(event.pointerId);
        if (kind === "glyph") {
          glyph = undefined;
          glyph = await this.measureGlyph(this.glyphToShow);
        }
      }
    });
    button.addEventListener("pointermove", (event) => {
      if (
        !start ||
        (kind === "glyph" && !glyph) ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6
      ) {
        return;
      }
      start = undefined;
      wasDragged = true;
      const { pointerId, clientX, clientY } = event;
      const { pageCanvas } = this;
      this.commitText();
      pageCanvas.stopPoints();
      const point = pageCanvas.getPagePoint(event);
      const { object, frame } = this.makeNewItem(kind, point, glyph);
      const [base, ids] = this.addObjects(this.stored, [object]);
      this.selection = ids;
      this.stage.focus({ preventScroll: true });
      const gesture = pageCanvas.makeMove(ids, point, {
        base,
        frames: { [ids[0]]: frame },
        labelKey: "undo.add",
      });
      const isOnPage = () => {
        const { x, y } = this.lastToolPoint;
        const { width, height } = this.layout.size;
        return x > 0 && y > 0 && x < width && y < height;
      };
      pageCanvas.startGesture(
        { pointerId, clientX, clientY },
        {
          ...gesture,
          move: (place, moveEvent) => {
            this.lastToolPoint = place;
            gesture.move(place, moveEvent);
          },
          // Next to the page is nowhere
          end: () => (isOnPage() ? gesture.end() : gesture.cancel()),
        },
        0
      );
    });
    const end = () => (start = undefined);
    button.addEventListener("pointerup", end);
    button.addEventListener("pointercancel", end);
    button.addEventListener(
      "click",
      (event) => {
        if (wasDragged) {
          wasDragged = false;
          event.stopImmediatePropagation();
        }
      },
      { capture: true }
    );
  }

  async chooseGlyph(glyphName) {
    const dialog = await dialogSetup(text("choose-glyph"), null, [
      { title: translate("dialog.cancel"), isCancelButton: true },
      { title: translate("dialog.okay"), isDefaultButton: true, resultValue: true },
    ]);
    const list = document.createElement("glyph-search-list");
    list.classList.add("testpage-glyph-list");
    list.glyphMap = this.fontController.glyphMap;
    list.addEventListener("selectedGlyphNameDoubleClicked", () =>
      dialog.defaultButton?.click()
    );
    dialog.setContent(list);
    setTimeout(() => {
      list.focusSearchField();
      if (glyphName) {
        list.setSelectedGlyphName(glyphName);
      }
    }, 0);
    const isChosen = await dialog.run();
    return isChosen ? list.getSelectedGlyphName() : undefined;
  }

  async changeGlyph() {
    const [id] = this.selection;
    const glyph = await this.chooseGlyph(this.block.glyph);
    if (glyph) {
      this.change("undo.glyph", (page) => editItems(page, { [id]: { glyph } }));
    }
  }

  // The glyph itself, in the editor
  openGlyph() {
    const { glyph, location } = this.block;
    const url = new URL(window.location);
    url.pathname = url.pathname.replace(/[^/]*$/, "editor.html");
    const codePoint = this.fontController.glyphMap[glyph]?.[0];
    url.hash = dumpURLFragment({
      location: location ?? {},
      text:
        codePoint === undefined
          ? `/${glyph}`
          : codePoint === 0x2f
            ? "//"
            : String.fromCodePoint(codePoint),
      selectedGlyph: { lineIndex: 0, glyphIndex: 0, isEditing: true },
    });
    window.open(url.toString());
  }

  // === Ready-made layouts ===

  async useLayout(id) {
    this.commitText();
    const { setter, sample } = this;
    const { size, margin } = this.layout;
    const setText = (string, width, style) =>
      setter.setText(string, { ...OBJECT_DEFAULTS.text, ...style }, width, new Set());
    const layout = await loaderSpinner(
      makeLayout(id, {
        size,
        margin,
        sample: Object.fromEntries(BLOCKS.map((name) => [name, sample[name]])),
        masters: Object.values(this.masters),
        glyphName: this.glyphToShow,
        hasCharacter: (character) => setter.hasCharacter(character),
        getGlyph: (name) => setter.getGlyph(name, {}),
        fit: async (string, width, height, { maxLines = Infinity, ...style }) => {
          let [low, high] = [8, Math.ceil(2 * height)]; // In halves of a point
          while (low < high) {
            const half = Math.ceil((low + high) / 2);
            const lineHeight = (half / 2) * (style.lineHeight ?? 1);
            const lines = await setText(string, width, { ...style, size: half / 2 });
            const fits =
              lines.length <= maxLines &&
              (lines.length - 1) * lineHeight + half / 2 <= height;
            [low, high] = fits ? [half, high] : [low, half - 1];
          }
          return low / 2;
        },
        fitLine: async (string, width, style) => {
          const [line] = await setText(string, width, style);
          return string.slice(0, line.carets.at(-1).index);
        },
      })
    );
    this.pageCanvas.stopPoints();
    this.selection = [];
    this.change("undo.layout", (stored) => {
      const texts = Object.entries(stored.blocks ?? {})
        .filter(([, block]) => block.text)
        .map(([name, block]) => [name, { text: block.text }]);
      // Keep the words of the texts that are in the new layout too
      stored.blocks = { ...Object.fromEntries(texts) };
      for (const [name, block] of Object.entries(layout.blocks)) {
        stored.blocks[name] = { ...stored.blocks[name], ...block };
      }
      stored.objects = layout.objects;
      delete stored.order;
    });
    this.fit();
  }

  swapColors() {
    const { ink, paper } = this.page;
    this.changePage("undo.colors", { ink: paper, paper: ink });
  }

  async doUndoRedo(isRedo) {
    if (this.pageCanvas.cancel()) {
      return;
    }
    this.commitText();
    let undoRecord = this.undoStack.popUndoRedoRecord(isRedo);
    if (!undoRecord) {
      return;
    }
    if (isRedo) {
      undoRecord = reverseUndoRecord(undoRecord);
    }
    const { change, rollbackChange, info } = undoRecord;
    await this.fontController.applyChange(rollbackChange);
    this.stored = getStoredPage(this.fontController.customData);
    this.refresh();
    await this.fontController.postChange(rollbackChange, change, info.label);
  }

  getUndoRedoLabel(isRedo) {
    const { label } = this.undoStack.getTopUndoRedoRecord(isRedo)?.info ?? {};
    return (
      translate(isRedo ? "action.redo" : "action.undo") + (label ? ` ${label}` : "")
    );
  }

  // === Set the text ===

  scheduleRender() {
    this.needsRender = true;
    this.isRendering ??= this.renderUntilDone().finally(() => {
      this.isRendering = undefined;
    });
    return this.isRendering;
  }

  async renderUntilDone() {
    while (this.needsRender) {
      await new Promise((resolve) => {
        // A page in the background doesn't get animation frames
        requestAnimationFrame(resolve);
        setTimeout(resolve, 100);
      });
      this.needsRender = false;
      try {
        await this.render();
      } catch (error) {
        console.error("can't set the test page", error);
      }
    }
  }

  async render() {
    const { page } = this;
    const missing = new Set();
    const layout = await layoutPage(page, (id, width) =>
      this.setter.setText(this.getText(id, page), getItem(page, id), width, missing)
    );
    const { unitsPerEm } = this.fontController;
    const frames = {};
    const drawn = {};
    const items = [];
    const lines = Map.groupBy(layout.lines, ({ block }) => block);
    for (const id of page.order) {
      const item = getItem(page, id);
      const color = item.color ?? page.ink;
      if (item.type === "text") {
        if (!layout.blocks[id]) {
          continue;
        }
        const frame = { ...layout.blocks[id], rotation: item.rotation, isText: true };
        frames[id] = frame;
        for (const { items: glyphs, x, y } of lines.get(id) ?? []) {
          for (const { outline, x: glyphX, dy } of glyphs) {
            items.push({
              path: outline,
              matrix: makeMatrix(frame, x + glyphX, y - dy, item.size / unitsPerEm),
              color,
              reach: 3 * item.size, // No glyph is larger, or it is a rare one
            });
          }
        }
        continue;
      }
      let outline;
      let frame;
      let matrix;
      if (item.type === "glyph") {
        const glyph = await this.setter.getGlyph(item.glyph, item.location);
        ({ outline } = glyph);
        frame = getFrame(item, glyph);
        matrix = makeMatrix(frame, item.x, item.y, item.size / unitsPerEm);
      } else {
        outline = this.getShapeOutline(id, item);
        frame = getFrame(item);
        matrix = makeMatrix(frame, frame.x, frame.y + frame.height, 1 / OUTLINE_UNITS);
      }
      const weight = item.outline ?? 0;
      frames[id] = frame;
      drawn[id] = { outline, matrix, weight };
      if (outline) {
        const reach = Math.hypot(frame.width, frame.height) + 5 * weight + item.size;
        items.push({
          path: outline,
          matrix,
          color,
          outline: weight,
          reach: Number.isFinite(reach) ? 2 * reach : Infinity,
        });
      }
    }
    for (const id of this.outlines.keys()) {
      if (!drawn[id]) {
        this.outlines.delete(id); // Of an object that is gone
      }
    }
    Object.assign(this, { layout, frames, drawn });
    this.drawing = { size: layout.size, items, paper: page.paper };
    this.missing = missing;
    this.updateView();
    this.updateNotes();
    this.updatePlace();
  }

  // The same one for as long as the shape doesn't change
  getShapeOutline(id, item) {
    const { type, shape, width, height, weight, arrow, contours } = item;
    const key = JSON.stringify([type, shape, width, height, weight, arrow, contours]);
    let known = this.outlines.get(id);
    if (known?.key !== key) {
      known = { key, outline: makeOutline(item) };
      this.outlines.set(id, known);
    }
    return known.outline;
  }

  // Draw the page, or the part of it that is in sight. `scale` is in pixels per point.
  draw(context, scale, origin) {
    const { size, items, paper } = this.drawing;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = paper;
    const [left, top] = [Math.round(origin.x), Math.round(origin.y)];
    context.fillRect(
      left,
      top,
      Math.round(origin.x + size.width * scale) - left,
      Math.round(origin.y + size.height * scale) - top
    );
    const { width, height } = context.canvas;
    for (const { path, matrix, color, outline, reach } of items) {
      const [a, b, c, d, e, f] = matrix;
      const [x, y] = [origin.x + e * scale, origin.y + f * scale];
      const distance = reach * scale;
      if (
        x < -distance ||
        y < -distance ||
        x > width + distance ||
        y > height + distance
      ) {
        continue;
      }
      context.setTransform(a * scale, b * scale, c * scale, d * scale, x, y);
      if (outline) {
        context.strokeStyle = color;
        context.lineWidth = outline / Math.hypot(a, b);
        context.stroke(this.getPath(path));
      } else {
        context.fillStyle = color;
        context.fill(this.getPath(path));
      }
    }
  }

  getPath(outline) {
    let path = this.paths.get(outline);
    if (!path) {
      path = new Path2D();
      outline.drawToPath2d(path);
      this.paths.set(outline, path);
    }
    return path;
  }

  // === The view ===

  // Where the page is, in pixels of the stage
  get pageRect() {
    const { width, height } = this.layout.size;
    const scale = this.zoom * PIXELS_PER_POINT;
    return { ...this.origin, width: width * scale, height: height * scale };
  }

  updateView() {
    if (!this.layout) {
      return;
    }
    const { clientWidth, clientHeight } = this.stage;
    if (this.isFitted) {
      const { width, height } = this.layout.size;
      const freeHeight = clientHeight - this.tools.offsetHeight - STAGE_MARGIN / 2;
      this.zoom = Math.max(
        MIN_ZOOM,
        Math.min(
          (clientWidth - 2 * STAGE_MARGIN) / (width * PIXELS_PER_POINT),
          (freeHeight - 2 * STAGE_MARGIN) / (height * PIXELS_PER_POINT)
        )
      );
      const rect = this.pageRect;
      this.origin = {
        x: (clientWidth - rect.width) / 2,
        y: (freeHeight - rect.height) / 2,
      };
    }
    const { width, height } = this.pageRect;
    const clamp = (value, size, stageSize) =>
      Math.max(MIN_VISIBLE - size, Math.min(stageSize - MIN_VISIBLE, value));
    this.origin.x = clamp(this.origin.x, width, clientWidth);
    this.origin.y = clamp(this.origin.y, height, clientHeight);
    this.zoomLabel.textContent = `${Math.round(this.zoom * 100)}%`;
    this.viewRequest ??= requestAnimationFrame(() => {
      this.viewRequest = undefined;
      this.drawView();
    });
  }

  drawView() {
    const { canvas, paper, zoom, origin } = this;
    const { width, height } = this.pageRect;
    paper.style.left = `${origin.x}px`;
    paper.style.top = `${origin.y}px`;
    paper.style.width = `${width}px`;
    paper.style.height = `${height}px`;

    const ratio = window.devicePixelRatio;
    const canvasWidth = Math.round(this.stage.clientWidth * ratio);
    const canvasHeight = Math.round(this.stage.clientHeight * ratio);
    if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
    }
    // Not on the graphics card: that loses parts of thin strokes in small text
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    this.draw(context, zoom * PIXELS_PER_POINT * ratio, {
      x: origin.x * ratio,
      y: origin.y * ratio,
    });
    this.pageCanvas.drawNow();
  }

  moveView(dx, dy) {
    this.isFitted = false;
    this.origin.x += dx;
    this.origin.y += dy;
    this.updateView();
  }

  // Keep the same place of the page at this point of the window, or in the middle
  setZoom(zoom, clientX, clientY) {
    const { left, top, width, height } = this.stage.getBoundingClientRect();
    const x = clientX === undefined ? width / 2 : clientX - left;
    const y = clientY === undefined ? height / 2 : clientY - top;
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
    const factor = zoom / this.zoom;
    this.isFitted = false;
    this.zoom = zoom;
    this.origin.x = x + (this.origin.x - x) * factor;
    this.origin.y = y + (this.origin.y - y) * factor;
    this.updateView();
  }

  fit() {
    this.isFitted = true;
    this.updateView();
  }

  initStage() {
    const { stage } = this;
    new ResizeObserver(() => this.updateView()).observe(stage);
    // The same as in the editor
    stage.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const { deltaX, deltaY, wheelDeltaY, clientX, clientY } = event;
        const isMouseWheel =
          Math.abs(deltaY) > 50 && Math.abs(wheelDeltaY / deltaY) < 2;
        if (event.ctrlKey || event.altKey || event.metaKey) {
          const factor = 1 - deltaY / (isMouseWheel ? 500 : event.ctrlKey ? 100 : 300);
          this.setZoom(this.zoom * Math.max(0.2, factor), clientX, clientY);
        } else {
          this.moveView(
            -(event.shiftKey ? deltaY || deltaX : deltaX),
            -(event.shiftKey ? 0 : deltaY)
          );
        }
      },
      { passive: false }
    );
    this.pageCanvas = new PageCanvas(this, stage, this.overlay);
    stage.addEventListener("keydown", (event) => this.handleStageKey(event));
    stage.addEventListener("keyup", () => this.endNudge());
    stage.addEventListener("blur", () => this.endNudge());
  }

  handleStageKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target !== this.stage) {
      return;
    }
    const { stage, selection, pageCanvas } = this;
    if (event.key === "Enter" && selection.length === 1 && !pageCanvas.points) {
      event.preventDefault();
      pageCanvas.editItem(selection[0]);
      return;
    }
    const direction = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    const page = { PageUp: 0.8, PageDown: -0.8 }[event.key];
    if (!direction && !page) {
      return;
    }
    event.preventDefault();
    if (page) {
      this.moveView(0, page * stage.clientHeight);
    } else if (pageCanvas.points) {
      const step = event.shiftKey ? 10 : 1;
      pageCanvas.nudgePoints(direction[0] * step, direction[1] * step);
    } else if (selection.length) {
      const step = event.shiftKey ? 10 : 1;
      this.nudge(direction[0] * step, direction[1] * step);
    } else {
      const step = event.shiftKey ? -200 : -40;
      this.moveView(direction[0] * step, direction[1] * step);
    }
  }

  // === Selection ===

  setSelection(ids) {
    this.selection = ids;
    this.pageCanvas.draw();
  }

  select(ids) {
    if (ids.join() !== this.selection.join()) {
      this.commitText();
      if (this.pageCanvas.points && ids[0] !== this.pageCanvas.points.id) {
        this.pageCanvas.points = undefined;
      }
    }
    this.selection = ids;
    this.refreshSelection();
    this.pageCanvas.draw();
  }

  selectAll() {
    if (this.pageCanvas.points) {
      this.pageCanvas.selectAllPoints();
    } else {
      this.select(this.page.order.filter((id) => this.frames[id]));
    }
  }

  write() {
    this.isOnPage = true;
    this.textArea.focus({ preventScroll: true });
    this.pageCanvas.showCaret();
  }

  // === Save ===

  getFileName(suffix) {
    return getFileName(this.projectIdentifier, new Date()).replace(/\.png$/, suffix);
  }

  save(blob, suffix) {
    const url = URL.createObjectURL(blob);
    html.a({ href: url, download: this.getFileName(suffix) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async savePDF() {
    await this.scheduleRender();
    const title = `${text("title")} — ${this.getFileName("")}`;
    this.save(await loaderSpinner(makePDF({ ...this.drawing, title })), ".pdf");
  }

  async savePicture() {
    await this.scheduleRender();
    this.save(await loaderSpinner(this.makePicture()), ".png");
  }

  makePicture() {
    const { size } = this.drawing;
    const scale = Math.min(
      PICTURE_RESOLUTION / 72,
      MAX_PICTURE_SIZE / Math.max(size.width, size.height)
    );
    const canvas = html.createDomElement("canvas", {
      width: Math.round(size.width * scale),
      height: Math.round(size.height * scale),
    });
    this.draw(canvas.getContext("2d"), scale, { x: 0, y: 0 });
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("no picture"))),
        "image/png"
      )
    );
  }

  // === Actions and keys ===

  initActions() {
    for (const isRedo of [false, true]) {
      registerActionCallbacks(
        isRedo ? "action.redo" : "action.undo",
        () => this.doUndoRedo(isRedo),
        () => !!this.undoStack.getTopUndoRedoRecord(isRedo),
        () => this.getUndoRedoLabel(isRedo)
      );
    }
    registerActionCallbacks("action.zoom-in", () =>
      this.setZoom(this.zoom * Math.SQRT2)
    );
    registerActionCallbacks("action.zoom-out", () =>
      this.setZoom(this.zoom * Math.SQRT1_2)
    );
    registerActionCallbacks("action.zoom-fit-selection", () => this.fit());

    const hasSelection = () => !!this.selection.length;
    const hasItems = () => hasSelection() && !this.pageCanvas.points;
    registerActionCallbacks(
      "action.cut",
      () => {
        this.copy();
        this.deleteItems(this.selection, "undo.cut");
      },
      hasItems
    );
    registerActionCallbacks("action.copy", () => this.copy(), hasItems);
    registerActionCallbacks(
      "action.paste",
      () => this.paste(),
      () => !!this.getClipboard()
    );
    registerActionCallbacks(
      "action.delete",
      () =>
        this.pageCanvas.points
          ? this.pageCanvas.deletePoints()
          : this.deleteItems(this.selection),
      hasSelection
    );
    registerActionCallbacks("action.select-all", () => this.selectAll());
    registerActionCallbacks("action.select-none", () => this.select([]), hasSelection);

    const topic = "0045-action-topics.testpage";
    registerAction(
      "action.testpage.save-pdf",
      {
        topic,
        titleKey: "testpage.save-pdf",
        defaultShortCuts: [{ baseKey: "p", commandKey: true }],
      },
      () => this.savePDF()
    );
    registerAction(
      "action.testpage.save-picture",
      { topic, titleKey: "testpage.save-picture" },
      () => this.savePicture()
    );
    registerAction(
      "action.testpage.swap-colors",
      { topic, titleKey: "testpage.swap", defaultShortCuts: [{ baseKey: "x" }] },
      () => this.swapColors()
    );
    const itemActions = {
      "duplicate": () => this.duplicate(),
      "edit": () => this.pageCanvas.editItem(this.selection[0]),
      "forward": () => this.changeOrder(1),
      "backward": () => this.changeOrder(-1),
      "to-front": () => this.changeOrder(Infinity),
      "to-back": () => this.changeOrder(-Infinity),
    };
    for (const [key, callback] of Object.entries(itemActions)) {
      registerAction(
        `action.testpage.${key}`,
        {
          topic,
          titleKey: `testpage.${key}`,
          defaultShortCuts:
            key === "duplicate" ? [{ baseKey: "d", commandKey: true }] : [],
        },
        callback,
        key === "edit"
          ? () => this.selection.length === 1 && !this.pageCanvas.points
          : hasItems
      );
    }
    registerAction(
      "action.testpage.edit-in-font",
      { topic, titleKey: "testpage.edit-in-font" },
      () => this.openGlyph(),
      () => this.selection.length === 1 && !!this.block?.glyph
    );
  }

  showContextMenu({ clientX, clientY }) {
    const action = (actionIdentifier) => ({ actionIdentifier });
    const items = this.pageCanvas.points
      ? [action("action.delete"), action("action.select-all")]
      : this.selection.length
        ? [
            action("action.testpage.edit"),
            ...(this.block?.glyph ? [action("action.testpage.edit-in-font")] : []),
            "-",
            action("action.cut"),
            action("action.copy"),
            action("action.paste"),
            action("action.testpage.duplicate"),
            action("action.delete"),
            "-",
            ...["to-front", "forward", "backward", "to-back"].map((key) =>
              action(`action.testpage.${key}`)
            ),
          ]
        : [action("action.paste"), action("action.select-all")];
    showMenu(
      items.map((item) => (item === "-" ? MenuItemDivider : item)),
      { x: clientX + 1, y: clientY - 1 }
    );
  }

  handleKeyDown(event) {
    const { activeElement } = document;
    if (activeElement === document.querySelector("menu-bar")) {
      return;
    }
    if (document.querySelector("modal-dialog")?.isActive?.()) {
      return;
    }
    if (event.key === "Escape") {
      if (this.pageCanvas.cancel()) {
        return;
      }
      if (activeElement === this.textArea) {
        this.commitText();
        this.stage.focus();
      } else if (this.pageCanvas.points) {
        this.pageCanvas.stopPoints();
      } else if (activeElement === this.stage) {
        this.select([]);
      }
      return;
    }
    if (
      this.isOnPage &&
      activeElement === this.textArea &&
      this.pageCanvas.handleTextKey(event)
    ) {
      return;
    }
    const isUndo =
      (event.ctrlKey || event.metaKey) && ["z", "y"].includes(event.key.toLowerCase());
    if (isUndo && activeElement === this.textArea && this.isTyping) {
      return; // The text field does it
    }
    const actionIdentifier = getActionIdentifierFromKeyEvent(event);
    if (actionIdentifier) {
      event.preventDefault();
      event.stopImmediatePropagation();
      doPerformAction(actionIdentifier, event);
    }
  }

  // === The page ===

  buildPage() {
    this.canvas = html.createDomElement("canvas");
    this.overlay = html.createDomElement("canvas", { class: "testpage-overlay" });
    this.paper = html.div({ class: "testpage-paper" });
    this.tools = this.buildTools();
    this.stage = html.div(
      {
        "class": "testpage-stage",
        "tabindex": 0,
        "role": "application",
        "aria-label": text("title"),
      },
      [this.paper, this.canvas, this.overlay, this.tools]
    );
    this.zoomLabel = this.makeButton("real-size", () => this.setZoom(1));
    this.zoomLabel.title = text("real-size");
    this.notes = html.div({ class: "testpage-notes", role: "status" });

    document
      .querySelector("#testpage")
      .append(
        this.stage,
        html.div({ class: "testpage-settings" }, [
          this.buildList(),
          this.buildItem(),
          this.buildLayouts(),
          this.buildFormat(),
          this.buildColors(),
          html.div({ class: "testpage-buttons" }, [
            this.makeButton("save-pdf", () => this.savePDF(), "primary"),
            this.makeButton("save-picture", () => this.savePicture()),
          ]),
        ]),
        html.div({ class: "testpage-status" }, [
          this.notes,
          this.makeButton("fit", () => this.fit()),
          this.zoomLabel,
        ])
      );
    this.initStage();
    this.buildLocation();
  }

  makeButton(key, onclick, kind = "") {
    return html.button({ type: "button", class: `fontra-button ${kind}`, onclick }, [
      text(key),
    ]);
  }

  makeRow(key, control) {
    return html.label({ class: "testpage-row" }, [html.span({}, [text(key)]), control]);
  }

  makeIconButton(key, icon, onclick) {
    const title = text(key);
    return html.button(
      {
        "type": "button",
        "class": "testpage-icon",
        title,
        "aria-label": title,
        onclick,
      },
      [new InlineSVG(icon)]
    );
  }

  makeSelect(options, onchange) {
    const select = html.select(
      { onchange: () => onchange(select.value) },
      options.map(([value, label]) => html.option({ value }, [label]))
    );
    return select;
  }

  makeSlider(options, onChange) {
    const slider = new RangeSlider();
    Object.assign(slider, {
      ...options,
      value: options.defaultValue,
      onChangeCallback: ({ value, isDragging }) => onChange(value, isDragging),
    });
    return slider;
  }

  makeSection(key, children) {
    return html.div({ class: "testpage-section" }, [
      html.div({ class: "testpage-title" }, [text(key)]),
      ...children,
    ]);
  }

  // Click to add, or drag to where it should go
  buildTools() {
    const buttons = ["text", "glyph", ...Object.keys(NEW_SHAPES)].map((kind) => {
      const button = this.makeIconButton(`add.${kind}`, ICONS[kind], () =>
        this.addItem(kind)
      );
      this.initToolDrag(button, kind);
      return button;
    });
    return html.div(
      { "class": "testpage-tools", "role": "toolbar", "aria-label": text("add") },
      buttons
    );
  }

  buildLayouts() {
    return this.makeSection("layouts", [
      html.div(
        { class: "testpage-layouts" },
        LAYOUTS.map((id) => {
          const button = this.makeButton(`layout.${id}`, () => this.useLayout(id));
          button.title = text(`layout.${id}.info`);
          return button;
        })
      ),
    ]);
  }

  buildFormat() {
    this.formatSelect = this.makeSelect(
      Object.entries(FORMATS).map(([format, [width, height]]) => [
        format,
        `${/^[AB]\d$/.test(format) ? format : text(`format.${format}`)} (${width} × ${height} mm)`,
      ]),
      (format) => this.changeFormat({ format })
    );
    this.orientationSelect = this.makeSelect(
      ["portrait", "landscape"].map((key) => [key, text(`orientation.${key}`)]),
      (value) => this.changeFormat({ landscape: value === "landscape" })
    );
    this.marginSlider = this.makeSlider(
      { minValue: 0, maxValue: 60, step: 1, defaultValue: 20 },
      (margin, isDragging) => this.changePage("undo.format", { margin }, isDragging)
    );
    this.sampleSelect = this.makeSelect(
      [...Object.keys(SAMPLES), FONT_LETTERS].map((id) => [id, text(`sample.${id}`)]),
      (sample) => this.chooseSample(sample)
    );
    return this.makeSection("page", [
      this.makeRow("format", this.formatSelect),
      this.makeRow("orientation", this.orientationSelect),
      this.makeRow("margin", this.marginSlider),
      this.makeRow("sample", this.sampleSelect),
    ]);
  }

  buildColors() {
    this.presetButtons = COLOR_PRESETS.map(({ id, ink, paper }) => {
      const title = text(`colors.${id}`);
      const button = html.button(
        {
          "type": "button",
          title,
          "aria-label": title,
          "onclick": () => this.changePage("undo.colors", { ink, paper }),
        },
        ["Aa"]
      );
      button.style.color = ink;
      button.style.backgroundColor = paper;
      return button;
    });
    const makeInput = (key) => {
      const input = html.input({
        type: "color",
        oninput: () => this.changePage("undo.colors", { [key]: input.value }, true),
        onchange: () => this.changePage("undo.colors", { [key]: input.value }),
      });
      return input;
    };
    this.inkInput = makeInput("ink");
    this.paperInput = makeInput("paper");
    this.contrastLabel = html.div({ class: "testpage-contrast" });
    return this.makeSection("colors", [
      html.div({ class: "testpage-presets" }, this.presetButtons),
      html.div({ class: "testpage-colors" }, [
        html.label({}, [this.inkInput, text("ink")]),
        html.label({}, [this.paperInput, text("paper")]),
        this.makeButton("swap", () => this.swapColors()),
      ]),
      this.contrastLabel,
    ]);
  }

  // Everything on the page, with what is in front at the top
  buildList() {
    this.list = html.div({ class: "testpage-list" });
    return this.makeSection("on-page", [this.list]);
  }

  getItemName(id) {
    if (BLOCKS.includes(id)) {
      return text(`block.${id}`);
    }
    const item = this.page.objects[id];
    if (item.type === "text") {
      return item.text.trim().split(/\s+/).slice(0, 6).join(" ") || text("text");
    }
    return item.type === "glyph"
      ? text("name.glyph", item.glyph)
      : item.type === "path" && item.glyph
        ? text("name.copy", item.glyph)
        : text(`name.${this.getKind(item)}`);
  }

  getKind({ type, shape, arrow }) {
    if (type === "line") {
      return arrow ? "arrow" : "line";
    }
    if (type !== "shape") {
      return type;
    }
    const { corners = 4, radius = 0, depth = 0 } = shape;
    return depth
      ? "star"
      : corners !== 4
        ? "polygon"
        : radius === 100
          ? "ellipse"
          : "rectangle";
  }

  updateList() {
    const { page, selection } = this;
    const entries = page.order
      .filter(
        (id) =>
          page.objects[id] || this.getText(id, page) !== "" || selection.includes(id)
      )
      .reverse()
      .map((id) => [id, this.getItemName(id), ICONS[this.getKind(getItem(page, id))]]);
    const key = JSON.stringify(entries);
    if (key !== this.listKey) {
      this.listKey = key;
      const focused = document.activeElement?.dataset?.item;
      this.list.replaceChildren(
        ...entries.map(([id, name, icon]) => {
          const button = html.button(
            {
              type: "button",
              title: name,
              onclick: (event) => {
                const isAdding = event.shiftKey || event.ctrlKey || event.metaKey;
                const others = this.selection.filter((other) => other !== id);
                this.select(
                  !isAdding
                    ? [id]
                    : others.length < this.selection.length
                      ? others
                      : [...others, id]
                );
              },
              ondblclick: () => this.pageCanvas.editItem(id),
            },
            [new InlineSVG(icon), html.span({}, [name])]
          );
          button.dataset.item = id;
          return button;
        })
      );
      if (focused) {
        this.list.querySelector(`[data-item="${CSS.escape(focused)}"]`)?.focus();
      }
    }
    for (const button of this.list.children) {
      const isSelected = selection.includes(button.dataset.item);
      button.ariaPressed = `${isSelected}`;
      if (isSelected && selection.length === 1) {
        button.scrollIntoView({ block: "nearest" });
      }
    }
  }

  // The settings of what is selected
  buildItem() {
    this.itemTitle = html.div({ class: "testpage-title" });
    this.itemButtons = [
      this.makeIconButton("duplicate", "/phosphor-icons/copy.svg", () =>
        this.duplicate()
      ),
      this.makeIconButton("forward", "/images/testpage-forward.svg", () =>
        this.changeOrder(1)
      ),
      this.makeIconButton("backward", "/images/testpage-backward.svg", () =>
        this.changeOrder(-1)
      ),
      this.makeIconButton("delete", "/tabler-icons/trash.svg", () =>
        this.deleteItems(this.selection)
      ),
    ];
    this.item = html.div({ class: "testpage-section testpage-item" }, [
      html.div({ class: "testpage-item-head" }, [this.itemTitle, ...this.itemButtons]),
      this.buildText(),
      this.buildShape(),
      this.buildLocationArea(),
      this.buildItemColor(),
      this.buildPlace(),
    ]);
    return this.item;
  }

  buildLocationArea() {
    this.location = html.div({ class: "testpage-section" });
    return this.location;
  }

  buildShape() {
    const change = (key) => (value, isDragging) =>
      this.changeBlock({ [key]: value }, isDragging);
    const changeShape = (key) => (value, isDragging) =>
      this.changeBlock({ shape: { ...this.block.shape, [key]: value } }, isDragging);
    const { corners, radius, depth, tension } = SHAPE_KINDS.polygon;
    const slider = ({ min, max, defaultValue }, onChange) =>
      this.makeSlider(
        { minValue: min, maxValue: max, step: 1, defaultValue },
        onChange
      );
    this.shapeSliders = {
      corners: slider(corners, changeShape("corners")),
      radius: slider(radius, changeShape("radius")),
      tension: slider(tension, changeShape("tension")),
      depth: slider(depth, changeShape("depth")),
    };
    this.glyphSize = this.makeSlider(
      { minValue: 10, maxValue: 1000, step: 1, defaultValue: 200 },
      change("size")
    );
    const weight = { minValue: 0, maxValue: 30, step: 0.25, defaultValue: 0 };
    this.outlineSlider = this.makeSlider(weight, change("outline"));
    this.weightSlider = this.makeSlider(
      { ...weight, minValue: 0.25, defaultValue: 1 },
      change("weight")
    );
    this.arrowInput = html.input({
      type: "checkbox",
      onchange: () => this.changeBlock({ arrow: this.arrowInput.checked }),
    });
    this.glyphButton = html.button(
      { type: "button", class: "fontra-button", onclick: () => this.changeGlyph() },
      []
    );
    this.pointsButton = this.makeButton("edit-points", () => {
      if (this.pageCanvas.points) {
        this.pageCanvas.stopPoints();
      } else {
        this.pageCanvas.editItem(this.selection[0]);
        this.stage.focus({ preventScroll: true });
      }
    });
    this.fontButton = this.makeButton("edit-in-font", () => this.openGlyph());
    this.pointsNote = html.div({ class: "testpage-note" });
    this.shapeRows = {
      glyph: this.makeRow("glyph", this.glyphButton),
      size: this.makeRow("size", this.glyphSize),
      corners: this.makeRow("corners", this.shapeSliders.corners),
      radius: this.makeRow("radius", this.shapeSliders.radius),
      tension: this.makeRow("tension", this.shapeSliders.tension),
      depth: this.makeRow("depth", this.shapeSliders.depth),
      outline: this.makeRow("outline", this.outlineSlider),
      weight: this.makeRow("weight", this.weightSlider),
      arrow: this.makeRow("arrowhead", this.arrowInput),
    };
    this.shapeRows.outline.title = text("outline.info");
    this.shape = html.div({ class: "testpage-section" }, [
      ...Object.values(this.shapeRows),
      html.div({ class: "testpage-layouts" }, [this.pointsButton, this.fontButton]),
      this.pointsNote,
    ]);
    return this.shape;
  }

  buildItemColor() {
    const setColor = (isDraft) =>
      this.changeBlock({ color: this.colorInput.value }, isDraft);
    this.colorInput = html.input({
      type: "color",
      oninput: () => setColor(true),
      onchange: () => setColor(false),
    });
    this.autoColorButton = this.makeButton("color.auto", () =>
      this.changeBlock({ color: undefined })
    );
    return html.div({ class: "testpage-row" }, [
      html.span({}, [text("color")]),
      html.div({ class: "testpage-colors" }, [this.colorInput, this.autoColorButton]),
    ]);
  }

  buildPlace() {
    const makeInput = (key) =>
      html.input({
        "type": "number",
        "step": key === "rotation" ? 1 : 0.5,
        "aria-label": text(`place.${key}`),
        "onchange": (event) => this.setPlace(key, event.target.valueAsNumber),
      });
    this.placeInputs = Object.fromEntries(
      ["x", "y", "width", "height", "rotation"].map((key) => [key, makeInput(key)])
    );
    this.place = html.div(
      { class: "testpage-place" },
      Object.entries(this.placeInputs).map(([key, input]) =>
        html.label({}, [html.span({}, [text(`place.${key}`)]), input])
      )
    );
    const makeButtons = (icons, prefix, callback) =>
      Object.entries(icons).map(([key, icon]) =>
        this.makeIconButton(`${prefix}.${key}`, icon, () => callback(key))
      );
    this.distributeButtons = makeButtons(DISTRIBUTE_ICONS, "distribute", (axis) =>
      this.distribute(axis)
    );
    return html.div({ class: "testpage-section" }, [
      html.div({ class: "testpage-align" }, [
        ...makeButtons(ALIGN_ICONS, "arrange", (side) => this.align(side)),
        ...this.distributeButtons,
      ]),
      this.place,
    ]);
  }

  buildText() {
    this.textArea = html.createDomElement("textarea", {
      "rows": 5,
      "spellcheck": false,
      "aria-label": text("text"),
      "oninput": () => this.typeText(this.textArea.value),
      "onchange": () => this.commitText(),
      "onpointerdown": () => (this.isOnPage = false),
      "onfocus": () => this.pageCanvas.showCaret(),
      "onblur": () => {
        this.isOnPage = false;
        this.commitText();
        this.pageCanvas.showCaret();
      },
    });
    const slider = (key, options) =>
      this.makeSlider(options, (value, isDragging) =>
        this.changeBlock({ [key]: value }, isDragging)
      );
    this.sliders = {
      size: slider("size", { minValue: 4, maxValue: 100, step: 0.5, defaultValue: 10 }),
      lineHeight: slider("lineHeight", {
        minValue: 0.7,
        maxValue: 2.5,
        step: 0.05,
        defaultValue: 1.2,
      }),
      tracking: slider("tracking", {
        minValue: -100,
        maxValue: 300,
        step: 1,
        defaultValue: 0,
      }),
      columns: slider("columns", {
        minValue: 1,
        maxValue: 6,
        step: 1,
        defaultValue: 2,
      }),
    };
    this.alignSelect = this.makeSelect(
      ALIGNMENTS.map((align) => [align, text(`align.${align}`)]),
      (align) => this.changeBlock({ align })
    );
    this.columnsRow = this.makeRow("columns", this.sliders.columns);
    this.textSettings = html.div({ class: "testpage-section" }, [
      this.textArea,
      this.makeRow("size", this.sliders.size),
      this.makeRow("line-height", this.sliders.lineHeight),
      this.makeRow("tracking", this.sliders.tracking),
      this.makeRow("align", this.alignSelect),
      this.columnsRow,
    ]);
    return this.textSettings;
  }

  // The masters and axes of the font, if it has them
  buildLocation() {
    const { fontController } = this;
    const axes = fontController.axes.axes;
    this.masters = Object.fromEntries(
      fontController.getSortedSourceIdentifiers().map((identifier) => {
        const { name, location } = fontController.sources[identifier];
        const dense = Object.fromEntries(
          fontController.fontAxesSourceSpace.map((axis) => [
            axis.name,
            location[axis.name] ?? axis.defaultValue,
          ])
        );
        return [
          identifier,
          { name, location: fontController.mapSourceLocationToUserLocation(dense) },
        ];
      })
    );
    this.masterSelect = this.makeSelect(
      [
        ...Object.entries(this.masters).map(([id, { name }]) => [id, name]),
        ["", text("between-masters")],
      ],
      (id) => this.masters[id] && this.setLocation(this.masters[id].location)
    );
    this.axisSliders = Object.fromEntries(
      axes.map((axis) => [
        axis.name,
        this.makeSlider(
          {
            minValue: axis.minValue ?? Math.min(...axis.values),
            maxValue: axis.maxValue ?? Math.max(...axis.values),
            defaultValue: axis.defaultValue,
            values: axis.values,
          },
          (value, isDragging) =>
            this.setLocation({ ...this.block.location, [axis.name]: value }, isDragging)
        ),
      ])
    );
    this.location.replaceChildren(
      ...(Object.keys(this.masters).length > 1
        ? [this.makeRow("master", this.masterSelect)]
        : []),
      ...Object.entries(this.axisSliders).map(([name, slider]) =>
        html.label({ class: "testpage-row" }, [
          html.span({ title: name }, [name]),
          slider,
        ])
      )
    );
    this.updateLocation();
  }

  // Axes at their default are left out
  setLocation(location, isDraft) {
    const axes = Object.fromEntries(
      this.fontController.axes.axes.map((axis) => [axis.name, axis])
    );
    this.changeBlock(
      {
        location: Object.fromEntries(
          Object.entries(location).filter(
            ([name, value]) => axes[name] && value !== axes[name].defaultValue
          )
        ),
      },
      isDraft
    );
    if (isDraft) {
      this.updateLocation();
    }
  }

  updateLocation() {
    const { location } = this.block ?? {};
    this.location.hidden = !this.location.childElementCount || !location;
    if (!location) {
      return;
    }
    const { axes } = this.fontController.axes;
    const getValue = (axis, location) => location[axis.name] ?? axis.defaultValue;
    for (const axis of axes) {
      this.axisSliders[axis.name].value = getValue(axis, location);
    }
    const master = Object.entries(this.masters).find(([, master]) =>
      axes.every(
        (axis) =>
          Math.abs(getValue(axis, location) - getValue(axis, master.location)) < 0.01
      )
    );
    this.masterSelect.value = master?.[0] ?? "";
  }

  // Bring everything up to date with the data
  refresh() {
    const { page } = this;
    this.selection = this.selection.filter((id) => getItem(page, id));
    if (this.pageCanvas.points && !page.objects[this.pageCanvas.points.id]) {
      this.pageCanvas.points = undefined;
    }
    this.formatSelect.value = page.format;
    this.orientationSelect.value = page.landscape ? "landscape" : "portrait";
    this.marginSlider.value = page.margin;

    this.inkInput.value = page.ink;
    this.paperInput.value = page.paper;
    for (const [i, { ink, paper }] of COLOR_PRESETS.entries()) {
      this.presetButtons[i].ariaPressed = `${ink === page.ink && paper === page.paper}`;
    }
    this.sampleSelect.value =
      page.sample ?? getDefaultSample(languageController.model.language);
    this.refreshSelection();
    this.scheduleRender();
  }

  // The list, and the settings of what is selected
  refreshSelection() {
    const { page, block, selection } = this;
    this.updateList();
    this.item.hidden = !block;
    if (!block) {
      this.updateHint();
      return;
    }
    const isSingle = selection.length === 1;
    this.itemTitle.textContent = isSingle
      ? this.getItemName(selection[0])
      : text("selected", selection.length);
    this.textSettings.hidden = !this.isText;
    this.shape.hidden = !isSingle || block.type === "text";
    if (this.isText) {
      this.refreshText();
    } else if (isSingle) {
      this.refreshShape();
    }
    this.colorInput.value = block.color ?? page.ink;
    this.autoColorButton.hidden = !block.color;
    this.distributeButtons.forEach(
      (button) => (button.disabled = selection.length < 3)
    );
    this.updateLocation();
    this.location.hidden ||= !isSingle;
    this.updatePlace();
    this.updateHint();
  }

  refreshText() {
    const { block } = this;
    const [id] = this.selection;
    const blockText = this.getText(id);
    if (this.textArea.value !== blockText) {
      this.textArea.value = blockText;
    }
    // Large text needs a larger range
    const isBlock = BLOCKS.includes(id);
    const { size } = isBlock
      ? completePage({ ...this.stored, blocks: {} }).blocks[id]
      : OBJECT_DEFAULTS.text;
    const maxSize = Math.max(Math.ceil((4 * size) / 10) * 10, block.size, 100);
    this.sliders.size.maxValue = maxSize;
    this.sliders.size.defaultValue = size;
    const defaults = isBlock ? completePage({}).blocks[id] : OBJECT_DEFAULTS.text;
    for (const key of ["lineHeight", "tracking", "columns"]) {
      this.sliders[key].defaultValue = defaults[key] ?? 1;
    }
    for (const [key, slider] of Object.entries(this.sliders)) {
      slider.value = block[key] ?? 1;
    }
    this.alignSelect.value = block.align;
    // The running text only has columns in the body copy
    this.columnsRow.hidden = id !== "body" && !isPlaced(block);
  }

  refreshShape() {
    const { block } = this;
    const { type } = block;
    const shape = type === "shape" ? normalizeShape(block.shape) : undefined;
    const isPolygon = shape?.kind === "polygon";
    const isShown = {
      glyph: type === "glyph",
      size: type === "glyph",
      corners: isPolygon,
      radius: isPolygon,
      tension: isPolygon && shape.radius > 0,
      depth: isPolygon,
      outline: type === "shape" || type === "path",
      weight: type === "line",
      arrow: type === "line",
    };
    for (const [key, row] of Object.entries(this.shapeRows)) {
      row.hidden = !isShown[key];
    }
    if (isPolygon) {
      for (const [key, slider] of Object.entries(this.shapeSliders)) {
        slider.value = shape[key];
      }
    }
    this.glyphButton.textContent = block.glyph ?? "";
    if (type === "glyph") {
      this.glyphSize.maxValue = Math.max(1000, Math.ceil(block.size));
      this.glyphSize.value = block.size;
    }
    this.outlineSlider.value = block.outline ?? 0;
    this.weightSlider.maxValue = Math.max(30, Math.ceil(block.weight ?? 0));
    this.weightSlider.value = block.weight ?? 1;
    this.arrowInput.checked = !!block.arrow;
    const isEditing = !!this.pageCanvas.points;
    this.pointsButton.textContent = text(isEditing ? "stop-points" : "edit-points");
    this.pointsButton.ariaPressed = `${isEditing}`;
    this.fontButton.hidden = !block.glyph;
    const note =
      type === "glyph" && isEditing
        ? "points.glyph"
        : type === "path" && block.glyph
          ? "points.copy"
          : type === "shape" && isEditing
            ? "points.shape"
            : undefined;
    this.pointsNote.hidden = !note;
    this.pointsNote.textContent = note ? text(note, block.glyph) : "";
  }

  updatePlace() {
    const frame = this.selection.length === 1 && this.frames[this.selection[0]];
    this.place.hidden = !frame;
    if (!frame) {
      return;
    }
    for (const [key, input] of Object.entries(this.placeInputs)) {
      const value = key === "rotation" ? frame[key] : frame[key] / POINTS_PER_MM;
      const shown = `${Math.round(value * 10) / 10}`;
      if (document.activeElement !== input || !this.draft) {
        input.value = shown;
      }
    }
    this.placeInputs.height.disabled = this.block?.type === "line";
  }

  updateHint() {
    const { block, pageCanvas } = this;
    const key = pageCanvas.points
      ? "hint.points"
      : this.selection.length > 1
        ? "hint.several"
        : block
          ? block.type === "text"
            ? "hint.text"
            : "hint.object"
          : "hint";
    this.hint ??= html.span({ class: "muted" });
    this.hint.textContent = text(key);
  }

  updateNotes() {
    const { missing } = this;
    const { ink, paper } = this.page;
    const contrast = getContrast(ink, paper);
    const rating = rateContrast(contrast);
    this.contrastLabel.dataset.rating = rating;
    this.contrastLabel.replaceChildren(
      html.span({}, [text("contrast", (Math.floor(contrast * 10) / 10).toFixed(1))]),
      html.span({}, [text(`contrast.${rating}`)])
    );

    const notes = [];
    if (missing.size) {
      const characters = [...missing].sort();
      const shown = characters.slice(0, 24).join(" ");
      notes.push(
        html.span({ title: characters.join(" ") }, [
          text("missing", shown + (characters.length > 24 ? " …" : "")),
        ]),
        this.makeButton("only-font-letters", () => this.chooseSample(FONT_LETTERS))
      );
    }
    const overflow = Object.keys(this.layout.overflow);
    if (overflow.length) {
      notes.push(
        html.span({}, [
          text("overflow", overflow.map((id) => this.getItemName(id)).join(", ")),
        ])
      );
    }
    this.updateHint();
    this.notes.replaceChildren(...notes, this.hint);
  }
}
