import { getSuggestedGlyphName } from "@fontra/core/glyph-data.js";
import { SVGPath2D } from "@fontra/core/glyph-svg.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { scheduleCalls } from "@fontra/core/utils.ts";
import {
  FONT_MAP_GROUPS,
  fitView,
  getFontMapLayout,
  getFontMapProgress,
  getGroupCharacters,
  getNeighborCell,
  zoomView,
} from "./font-map-data.js";

const GROUP_STORAGE_KEY = "fontra-font-map-group";
const DRAG_THRESHOLD = 4;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

// A map of the font, on top of the canvas: the letters to start with, the letters
// that grow from them, and what is drawn already. Clicking a letter opens it on the
// canvas. What goes where is in font-map-data.js.
export class FontMap {
  // For the hint line, see tool-hints.js
  identifier = "font-map";
  name = translate("font-map.button");

  constructor(editorController) {
    this.editorController = editorController;
    this.fontController = editorController.fontController;
    this.sceneController = editorController.sceneController;
    this.sceneModel = this.sceneController.sceneModel;
    this.sceneSettingsController = editorController.sceneSettingsController;
    this.sceneSettings = editorController.sceneSettings;

    this.isOpen = false;
    this.drawnCharacters = new Set();
    this.view = { x: 0, y: 0, zoom: 1 };
    this.isViewFitted = true; // false once the user pans or zooms

    this.bar = html.div({ class: "font-map-bar cleanable-overlay" });
    this.world = html.div({ class: "font-map-world" });
    this.element = html.div(
      {
        id: "font-map",
        role: "region",
        ariaLabel: translate("font-map.title"),
        tabIndex: -1,
        hidden: true,
      },
      [this.world, this.bar]
    );
    // On top of the canvas, but below the panel tabs
    document
      .querySelector(".main-container")
      .insertBefore(this.element, document.querySelector(".main-overlay-container"));

    this.element.addEventListener("keydown", (event) => this.handleKeyDown(event));
    this.element.addEventListener("wheel", (event) => this.handleWheel(event), {
      passive: false,
    });
    this.element.addEventListener("pointerdown", (event) =>
      this.handlePointerDown(event)
    );
    new ResizeObserver(() => {
      if (this.isOpen && this.isViewFitted) {
        this.fit();
      }
    }).observe(this.element);

    this.updateSoon = scheduleCalls(() => this.isOpen && this.updateGlyphs(), 30);
    this.fontController.ensureInitialized.then(() => {
      const characters = new Set(FONT_MAP_GROUPS.flatMap(getGroupCharacters));
      for (const character of characters) {
        this.fontController.addGlyphChangeListener(
          this.getGlyphName(character),
          this.updateSoon
        );
      }
      this.fontController.addChangeListener({ glyphMap: null }, this.updateSoon);
    });
    this.sceneSettingsController.addKeyListener(
      "fontLocationSourceMapped",
      this.updateSoon
    );
    // Whoever selects a glyph in another way wants to see it
    this.sceneSettingsController.addKeyListener("selectedGlyph", (event) => {
      if (event.newValue) {
        this.close();
      }
    });
  }

  getToolHints() {
    return [
      { keys: ["Click"], text: translate("tool-hints.font-map.open") },
      { keys: ["Drag"], text: translate("tool-hints.font-map.move") },
      { keys: ["Arrows"], text: translate("tool-hints.font-map.step") },
      { keys: ["Escape"], text: translate("tool-hints.font-map.back") },
    ];
  }

  getGlyphName(character) {
    const codePoint = character.codePointAt(0);
    return (
      this.fontController.characterMap[codePoint] ?? getSuggestedGlyphName(codePoint)
    );
  }

  async open() {
    if (this.isOpen) {
      return;
    }
    this.element.hidden = false;
    // This also ends typing on the canvas
    this.element.focus({ preventScroll: true });
    this.isOpen = true;
    document.documentElement.classList.add("font-map-open");
    this.onToggle?.();

    await this.fontController.ensureInitialized;
    this.setGroup(this.group ?? (await this.getInitialGroup()));
  }

  close() {
    if (!this.isOpen) {
      return;
    }
    const hadFocus = this.element.contains(document.activeElement);
    this.isOpen = false;
    this.element.hidden = true;
    document.documentElement.classList.remove("font-map-open");
    this.onToggle?.();
    if (hadFocus) {
      this.editorController.canvasController.canvas.focus();
    }
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  // The one that was used last, or else the first one that has something in it
  async getInitialGroup() {
    const storedId = localStorage.getItem(GROUP_STORAGE_KEY);
    const storedGroup = FONT_MAP_GROUPS.find(({ id }) => id === storedId);
    if (storedGroup) {
      return storedGroup;
    }
    for (const group of FONT_MAP_GROUPS) {
      const [character] = group.start;
      const capital = character.toUpperCase();
      if (
        character !== capital &&
        this.getGlyphName(character) === this.getGlyphName(capital)
      ) {
        continue; // A font with capitals only, that also get used for lowercase
      }
      const paths = await Promise.all(
        getGroupCharacters(group).map((character) => this.getGlyphShape(character))
      );
      if (paths.some((path) => path)) {
        return group;
      }
    }
    return FONT_MAP_GROUPS[0];
  }

  setGroup(group) {
    this.group = group;
    this.drawnCharacters = new Set();
    this.layout = getFontMapLayout(group);
    const { cells, titles, links, bounds } = this.layout;

    const svg = document.createElementNS(SVG_NAMESPACE, "svg");
    svg.setAttribute("width", bounds.width);
    svg.setAttribute("height", bounds.height);
    svg.setAttribute("aria-hidden", "true");
    for (const link of links) {
      const path = document.createElementNS(SVG_NAMESPACE, "path");
      path.setAttribute("d", link);
      svg.append(path);
    }

    this.buttons = new Map(
      cells.map((cell) => {
        const { character, familyId, x, y, size } = cell;
        const button = html.button({
          type: "button",
          class: "font-map-letter",
          onclick: () => this.openLetter(character),
        });
        button.classList.toggle("start", familyId.startsWith("start-"));
        Object.assign(button.style, {
          left: `${x}px`,
          top: `${y}px`,
          width: `${size}px`,
          height: `${size}px`,
        });
        return [character, button];
      })
    );
    this.world.replaceChildren(
      svg,
      ...titles.map(({ familyId, x, y }) => {
        const title = html.div({ class: "font-map-title" }, [
          translate(`font-map.${group.id}.${familyId}`),
        ]);
        title.style.left = `${x}px`;
        title.style.top = `${y}px`;
        return title;
      }),
      ...this.buttons.values()
    );
    this.updateBar();
    this.fit();
    return this.updateGlyphs();
  }

  // Return SVG path data and the advance width, or null if there is nothing drawn
  async getGlyphShape(character) {
    const glyph = await this.fontController.getGlyphInstance(
      this.getGlyphName(character),
      this.sceneSettings.fontLocationSourceMapped
    );
    if (!glyph?.controlBounds) {
      return null;
    }
    const svgPath = new SVGPath2D();
    glyph.flattenedPath.drawToPath2d(svgPath);
    return { path: svgPath.getPath(), bounds: glyph.controlBounds };
  }

  async updateGlyphs() {
    const { group } = this;
    if (!group) {
      return;
    }
    const characters = getGroupCharacters(group);
    const shapes = await Promise.all(
      characters.map((character) => this.getGlyphShape(character))
    );
    if (group !== this.group) {
      return; // The user went on to another group in the meantime
    }
    this.drawnCharacters = new Set(characters.filter((_, index) => shapes[index]));
    const { next } = this.progress;
    characters.forEach((character, index) => {
      const button = this.buttons.get(character);
      const shape = shapes[index];
      button.classList.toggle("missing", !shape);
      button.classList.toggle("next", character === next);
      button.dataset.next = character === next ? translate("font-map.next") : "";
      button.title = button.ariaLabel = translate(
        shape ? "font-map.open-letter" : "font-map.draw-letter",
        character
      );
      button.replaceChildren(
        shape ? this.makeGlyphImage(shape) : html.span({}, [character])
      );
    });
    this.updateBar();
  }

  // All letters have the same scale and baseline, so that they can be compared
  makeGlyphImage({ path, bounds: { xMin, xMax } }) {
    const { unitsPerEm } = this.fontController;
    const size = Math.max(unitsPerEm * 1.2, (xMax - xMin) * 1.1);
    const svg = document.createElementNS(SVG_NAMESPACE, "svg");
    svg.setAttribute(
      "viewBox",
      `${(xMin + xMax - size) / 2} ${-unitsPerEm * 0.32 - size / 2} ${size} ${size}`
    );
    svg.setAttribute("aria-hidden", "true");
    const pathElement = document.createElementNS(SVG_NAMESPACE, "path");
    pathElement.setAttribute("d", path);
    pathElement.setAttribute("transform", "scale(1 -1)");
    svg.append(pathElement);
    return svg;
  }

  get progress() {
    return getFontMapProgress(this.group, (character) =>
      this.drawnCharacters.has(character)
    );
  }

  updateBar() {
    if (!this.groupButtons) {
      this.groupButtons = FONT_MAP_GROUPS.map((group) =>
        html.button(
          {
            type: "button",
            onclick: () => {
              localStorage.setItem(GROUP_STORAGE_KEY, group.id);
              this.setGroup(group);
            },
          },
          [translate(`font-map.${group.id}`)]
        )
      );
      this.progressElement = html.span({ class: "font-map-progress" });
      this.nextButton = html.button({
        type: "button",
        class: "font-map-next",
        onclick: () => this.openLetter(this.progress.next),
      });
      this.bar.replaceChildren(
        ...this.groupButtons,
        this.progressElement,
        this.nextButton,
        html.button({ type: "button", onclick: () => this.fit() }, [
          translate("font-map.fit"),
        ]),
        html.button({ type: "button", onclick: () => this.close() }, [
          translate("font-map.back"),
        ])
      );
    }
    FONT_MAP_GROUPS.forEach((group, index) => {
      this.groupButtons[index].ariaPressed = `${group === this.group}`;
    });
    const { drawn, total, next } = this.progress;
    this.progressElement.textContent = translate("font-map.progress", drawn, total);
    this.nextButton.hidden = !next;
    this.nextButton.textContent = translate("font-map.draw-next", next ?? "");
  }

  // Looking around

  setView(view) {
    this.view = view;
    const { x, y, zoom } = view;
    this.world.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    this.world.style.setProperty("--zoom", zoom);
  }

  fit() {
    const { clientWidth: width, clientHeight: height } = this.element;
    if (!width || !height || !this.layout) {
      return;
    }
    // Leave room for the panel tabs at both sides, and for the bar at the top
    const area = { x: 60, y: 76, width: width - 120, height: height - 100 };
    this.setView(fitView(this.layout.bounds, area));
    this.isViewFitted = true;
  }

  handleWheel(event) {
    event.preventDefault();
    const { x, y, zoom } = this.view;
    const unit = event.deltaMode ? 16 : 1; // Lines, or pixels
    if (event.ctrlKey || event.metaKey || event.altKey) {
      const { left, top } = this.element.getBoundingClientRect();
      const delta = Math.max(-50, Math.min(50, event.deltaY * unit));
      this.setView(
        zoomView(this.view, Math.exp(-delta / 150), {
          x: event.clientX - left,
          y: event.clientY - top,
        })
      );
    } else {
      this.setView({
        x: x - event.deltaX * unit,
        y: y - event.deltaY * unit,
        zoom,
      });
    }
    this.isViewFitted = false;
  }

  // Drag anywhere to move the map, also when starting on a letter
  handlePointerDown(event) {
    if (event.button > 1 || this.bar.contains(event.target)) {
      return;
    }
    const { element, view } = this;
    let isDragging = false;
    const controller = new AbortController();
    const { signal } = controller;
    const onMove = ({ clientX, clientY, pointerId }) => {
      const dx = clientX - event.clientX;
      const dy = clientY - event.clientY;
      if (!isDragging && Math.hypot(dx, dy) < DRAG_THRESHOLD) {
        return;
      }
      if (!isDragging) {
        isDragging = true;
        element.setPointerCapture(pointerId);
        element.classList.add("dragging");
      }
      this.setView({ ...view, x: view.x + dx, y: view.y + dy });
      this.isViewFitted = false;
    };
    const onEnd = () => {
      controller.abort();
      element.classList.remove("dragging");
    };
    element.addEventListener("pointermove", onMove, { signal });
    element.addEventListener("pointerup", onEnd, { signal });
    element.addEventListener("pointercancel", onEnd, { signal });
  }

  handleKeyDown(event) {
    const { key } = event;
    if (event.ctrlKey || event.metaKey || key === "Tab") {
      return; // Undo, hiding the interface and so on
    }
    // The canvas is out of sight, so don't let any key change something there
    event.stopPropagation();
    if (key === "Escape") {
      this.close();
    } else if (key.startsWith("Arrow") && this.layout) {
      event.preventDefault();
      const { cells } = this.layout;
      const current = cells.find(
        ({ character }) => this.buttons.get(character) === document.activeElement
      );
      const target = current ? getNeighborCell(cells, current, key) : cells[0];
      this.buttons.get(target?.character)?.focus();
    } else {
      this.buttons?.get(key)?.focus();
    }
  }

  // Go from the map to the canvas

  findLetter(character) {
    const glyphName = this.getGlyphName(character);
    const { activeId } = this.sceneController.textFrames.state;
    for (const [frameId, lines] of [
      [activeId, this.sceneModel.positionedLines],
      ...this.sceneModel.passiveLines,
    ]) {
      for (const [lineIndex, { glyphs }] of lines.entries()) {
        const glyphIndex = glyphs.findIndex((glyph) => glyph.glyphName === glyphName);
        if (glyphIndex >= 0) {
          return { frameId, lineIndex, glyphIndex };
        }
      }
    }
  }

  // The letters that weren't on the canvas yet go together in a text of their own
  async addLetter(character) {
    const { textFrames } = this.sceneController;
    const before = textFrames.state;
    if (before.frames.some(({ id }) => id === this.frameId)) {
      textFrames.activate(this.frameId);
      textFrames.setState({
        ...textFrames.state,
        text: textFrames.state.text + character,
      });
    } else {
      const { lineHeight, allPositionedLines } = this.sceneModel;
      const { x } = before.frames[0];
      const lowest = Math.min(...allPositionedLines.map(({ origin }) => origin.y));
      const y = Number.isFinite(lowest) ? lowest - 1.5 * lineHeight : 0;
      textFrames.add({ x, y, text: character });
      this.frameId = textFrames.state.activeId;
    }
    textFrames.recordChange(before, translate("font-map.add-letter"));

    // It takes a moment before the new letter has its place
    for (let i = 0; i < 5 && !this.findLetter(character); i++) {
      await this.sceneSettingsController.waitForKeyChange(
        "positionedLines",
        false,
        500
      );
    }
  }

  async openLetter(character) {
    const { editorController, sceneController, sceneSettings } = this;
    if (!this.findLetter(character)) {
      await this.addLetter(character);
    }
    const found = this.findLetter(character);
    this.close();
    if (!found) {
      return;
    }
    const { frameId, lineIndex, glyphIndex } = found;
    sceneController.textFrames.activate(frameId);
    const exists = this.fontController.hasGlyph(this.getGlyphName(character));
    const isEditing = exists && !this.fontController.readOnly;
    sceneSettings.selectedGlyph = { lineIndex, glyphIndex, isEditing };
    editorController.setSelectedTool("pointer-tool");
    editorController.canvasController.canvas.focus();
    editorController.zoomFit();
    if (!exists) {
      await editorController.showDialogNewGlyph();
      if (this.fontController.hasGlyph(this.getGlyphName(character))) {
        // It takes a moment before the new glyph can be edited
        await this.sceneSettingsController.waitForKeyChange(
          "positionedLines",
          false,
          300
        );
        sceneSettings.selectedGlyph = { lineIndex, glyphIndex, isEditing: true };
      }
    }
  }
}
