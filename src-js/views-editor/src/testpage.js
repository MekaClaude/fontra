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
import { ViewController } from "@fontra/core/view-controller.js";
import { RangeSlider } from "@fontra/web-components/range-slider.js";
import { changeFont } from "./image-crop-glyphs.js";
import { getFileName } from "./studio-screenshot.js";
import {
  ALIGNMENTS,
  BLOCKS,
  COLOR_PRESETS,
  completePage,
  FORMATS,
  getContrast,
  getStoredPage,
  rateContrast,
  storePage,
} from "./testpage-data.js";
import { layoutPage } from "./testpage-layout.js";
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

const text = (key, ...args) => translate(`testpage.${key}`, ...args);

export class TestPageController extends ViewController {
  static titlePattern(displayName) {
    return `${text("title")} — ${displayName}`;
  }

  async start() {
    await super.start();

    this.undoStack = new UndoStack();
    this.stored = getStoredPage(this.fontController.customData);
    this.blockName = "title";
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

  get block() {
    return this.page.blocks[this.blockName];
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

  getText(blockName) {
    return this.page.blocks[blockName].text ?? this.sample[blockName];
  }

  setDraft(editFunc) {
    this.draft = structuredClone(this.draft ?? this.stored);
    editFunc(this.draft);
    this.scheduleRender();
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

  editBlock(page, values) {
    page.blocks ??= {};
    page.blocks[this.blockName] = { ...page.blocks[this.blockName], ...values };
  }

  changeBlock(values, isDraft) {
    const edit = (page) => this.editBlock(page, values);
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

  typeText(value) {
    this.setDraft((page) =>
      this.editBlock(page, {
        text: value === this.sample[this.blockName] ? undefined : value,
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
      page.sample = sample;
      for (const block of Object.values(page.blocks ?? {})) {
        delete block.text;
      }
    });
  }

  swapColors() {
    const { ink, paper } = this.page;
    this.changePage("undo.colors", { ink: paper, paper: ink });
  }

  async doUndoRedo(isRedo) {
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
    const layout = await layoutPage(page, (blockName, width) =>
      this.setter.setText(
        this.getText(blockName),
        page.blocks[blockName],
        width,
        missing
      )
    );
    const { unitsPerEm } = this.fontController;
    const items = layout.lines.flatMap(({ block, items, x, y }) =>
      items.map((item) => ({
        path: item.outline,
        scale: page.blocks[block].size / unitsPerEm,
        x: x + item.x,
        y: y - item.dy,
      }))
    );
    this.layout = layout;
    this.drawing = {
      size: layout.size,
      items,
      ink: page.ink,
      paper: page.paper,
    };
    this.updateBlocks();
    this.updateView();
    this.updateNotes(missing);
  }

  // Draw the page, or the part of it that is in sight. `scale` is in pixels per point.
  draw(context, scale, origin) {
    const { size, items, ink, paper } = this.drawing;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = paper;
    const [left, top] = [Math.round(origin.x), Math.round(origin.y)];
    context.fillRect(
      left,
      top,
      Math.round(origin.x + size.width * scale) - left,
      Math.round(origin.y + size.height * scale) - top
    );
    context.fillStyle = ink;
    const { width, height } = context.canvas;
    const { unitsPerEm } = this.fontController;
    for (const { path, scale: itemScale, x, y } of items) {
      const s = itemScale * scale;
      const [itemX, itemY] = [origin.x + x * scale, origin.y + y * scale];
      const reach = 3 * unitsPerEm * s; // No glyph is larger, or it is a rare one
      if (
        itemX < -reach ||
        itemY < -reach ||
        itemX > width + reach ||
        itemY > height + reach
      ) {
        continue;
      }
      context.setTransform(s, 0, 0, -s, itemX, itemY);
      context.fill(this.getPath(path));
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
      this.zoom = Math.max(
        MIN_ZOOM,
        Math.min(
          (clientWidth - 2 * STAGE_MARGIN) / (width * PIXELS_PER_POINT),
          (clientHeight - 2 * STAGE_MARGIN) / (height * PIXELS_PER_POINT)
        )
      );
      const rect = this.pageRect;
      this.origin = {
        x: (clientWidth - rect.width) / 2,
        y: (clientHeight - rect.height) / 2,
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
    // Drag to move the page, click to choose a text
    let start;
    stage.addEventListener("pointerdown", (event) => {
      if (event.button <= 1) {
        const { clientX: x, clientY: y, target } = event;
        start = { x, y, blockName: target.dataset?.block };
      }
    });
    stage.addEventListener("pointermove", (event) => {
      if (!start) {
        return;
      }
      const { clientX, clientY } = event;
      const [dx, dy] = [clientX - start.x, clientY - start.y];
      if (!start.isDragging && Math.hypot(dx, dy) > 4) {
        start.isDragging = true;
        stage.setPointerCapture(event.pointerId);
        stage.classList.add("dragging");
      }
      if (start.isDragging) {
        this.moveView(dx, dy);
        [start.x, start.y] = [clientX, clientY];
      }
    });
    const end = (event) => {
      if (start && !start.isDragging && start.blockName && event.type === "pointerup") {
        this.selectBlock(start.blockName);
      }
      start = undefined;
      stage.classList.remove("dragging");
    };
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    stage.addEventListener("keydown", (event) => {
      const step = event.shiftKey ? 200 : 40;
      const move = {
        ArrowLeft: [step, 0],
        ArrowRight: [-step, 0],
        ArrowUp: [0, step],
        ArrowDown: [0, -step],
        PageUp: [0, 0.8 * stage.clientHeight],
        PageDown: [0, -0.8 * stage.clientHeight],
      }[event.key];
      if (move && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        this.moveView(...move);
      }
    });
  }

  updateBlocks() {
    const { size, blocks } = this.layout;
    this.paper.replaceChildren(
      ...Object.entries(blocks).map(([name, { x, y, width, height }]) => {
        const area = html.div({
          class: "testpage-block",
          title: text(`block.${name}`),
        });
        area.dataset.block = name;
        area.classList.toggle("selected", name === this.blockName);
        const percent = (value, total) => `${(100 * value) / total}%`;
        area.style.left = percent(x, size.width);
        area.style.top = percent(y, size.height);
        area.style.width = percent(width, size.width);
        area.style.height = percent(height, size.height);
        return area;
      })
    );
  }

  selectBlock(blockName, hasFocus = true) {
    this.commitText();
    this.blockName = blockName;
    this.refresh();
    if (hasFocus) {
      this.textArea.focus();
    }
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
  }

  handleKeyDown(event) {
    const { activeElement } = document;
    if (activeElement === document.querySelector("menu-bar")) {
      return;
    }
    if (event.key === "Escape" && activeElement === this.textArea) {
      this.stage.focus();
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
    this.paper = html.div({ class: "testpage-paper" });
    this.stage = html.div({ class: "testpage-stage", tabindex: 0 }, [
      this.canvas,
      this.paper,
    ]);
    this.zoomLabel = this.makeButton("real-size", () => this.setZoom(1));
    this.zoomLabel.title = text("real-size");
    this.notes = html.div({ class: "testpage-notes", role: "status" });

    document
      .querySelector("#testpage")
      .append(
        this.stage,
        html.div({ class: "testpage-settings" }, [
          this.buildFormat(),
          this.buildColors(),
          this.buildText(),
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

  buildFormat() {
    this.formatSelect = this.makeSelect(
      Object.entries(FORMATS).map(([format, [width, height]]) => [
        format,
        `${/^[AB]\d$/.test(format) ? format : text(`format.${format}`)} (${width} × ${height} mm)`,
      ]),
      (format) => this.changePage("undo.format", { format })
    );
    this.orientationSelect = this.makeSelect(
      ["portrait", "landscape"].map((key) => [key, text(`orientation.${key}`)]),
      (value) => this.changePage("undo.format", { landscape: value === "landscape" })
    );
    this.marginSlider = this.makeSlider(
      { minValue: 0, maxValue: 60, step: 1, defaultValue: 20 },
      (margin, isDragging) => this.changePage("undo.format", { margin }, isDragging)
    );
    return this.makeSection("page", [
      this.makeRow("format", this.formatSelect),
      this.makeRow("orientation", this.orientationSelect),
      this.makeRow("margin", this.marginSlider),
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

  buildText() {
    this.sampleSelect = this.makeSelect(
      [...Object.keys(SAMPLES), FONT_LETTERS].map((id) => [id, text(`sample.${id}`)]),
      (sample) => this.chooseSample(sample)
    );
    this.blockButtons = Object.fromEntries(
      BLOCKS.map((name) => [
        name,
        html.button(
          {
            type: "button",
            role: "tab",
            onclick: () => this.selectBlock(name, false),
          },
          [text(`block.${name}`)]
        ),
      ])
    );
    this.textArea = html.createDomElement("textarea", {
      "rows": 5,
      "spellcheck": false,
      "aria-label": text("text"),
      "oninput": () => this.typeText(this.textArea.value),
      "onchange": () => this.commitText(),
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
    this.location = html.div({ class: "testpage-section" });
    return this.makeSection("text", [
      this.makeRow("sample", this.sampleSelect),
      html.div(
        { class: "testpage-tabs", role: "tablist" },
        Object.values(this.blockButtons)
      ),
      this.textArea,
      this.makeRow("size", this.sliders.size),
      this.makeRow("line-height", this.sliders.lineHeight),
      this.makeRow("tracking", this.sliders.tracking),
      this.makeRow("align", this.alignSelect),
      this.columnsRow,
      this.location,
    ]);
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
    this.location.hidden = !this.location.childElementCount;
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
    const { location } = this.block;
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
    const { page, block, blockName } = this;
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
    for (const [name, button] of Object.entries(this.blockButtons)) {
      button.ariaSelected = `${name === blockName}`;
    }
    const blockText = this.getText(blockName);
    if (this.textArea.value !== blockText) {
      this.textArea.value = blockText;
    }
    // Large text needs a larger range
    const { size } = completePage({ ...this.stored, blocks: {} }).blocks[blockName];
    this.sliders.size.maxValue = Math.max(Math.ceil((4 * size) / 10) * 10, block.size);
    this.sliders.size.defaultValue = size;
    const defaults = completePage({}).blocks[blockName];
    for (const key of ["lineHeight", "tracking", "columns"]) {
      this.sliders[key].defaultValue = defaults[key] ?? 1;
    }
    for (const [key, slider] of Object.entries(this.sliders)) {
      slider.value = block[key] ?? 1;
    }
    this.alignSelect.value = block.align;
    this.columnsRow.hidden = blockName !== "body";
    this.updateLocation();
    this.scheduleRender();
  }

  updateNotes(missing) {
    const { ink, paper } = this.drawing;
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
          text("overflow", overflow.map((name) => text(`block.${name}`)).join(", ")),
        ])
      );
    }
    this.notes.replaceChildren(
      ...(notes.length ? notes : [html.span({ class: "muted" }, [text("hint")])])
    );
  }
}
