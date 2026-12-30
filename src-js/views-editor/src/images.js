import {
  doPerformAction,
  getActionIdentifierFromKeyEvent,
  getShortCutRepresentationFromActionIdentifier,
  registerAction,
  registerActionCallbacks,
} from "@fontra/core/actions.js";
import { reverseUndoRecord, UndoStack } from "@fontra/core/font-controller.js";
import { makeFontraMenuBar } from "@fontra/core/fontra-menus.js";
import * as html from "@fontra/core/html-utils.js";
import { loaderSpinner } from "@fontra/core/loader-spinner.js";
import { translate } from "@fontra/core/localization.js";
import { pickFile } from "@fontra/core/ui-utils.js";
import {
  dumpURLFragment,
  isActiveElementTypeable,
  readObjectFromURLFragment,
  writeToClipboard,
} from "@fontra/core/utils.ts";
import { ViewController } from "@fontra/core/view-controller.js";
import { InlineSVG } from "@fontra/web-components/inline-svg.js";
import { dialog, message } from "@fontra/web-components/modal-dialog.js";
import { RangeSlider } from "@fontra/web-components/range-slider.js";
import {
  DEFAULT_ADJUSTMENTS,
  getAdjustments,
  getAngle,
  getCropSignature,
  getFilter,
  getSourceImages,
  packAdjustments,
} from "./image-crop-data.js";
import {
  canStoreSourceImages,
  changeFont,
  ensureSourceImages,
  findImage,
  getCropUses,
  getSourceImageURL,
  loadPicture,
  makeCropClipboard,
  parseGlyphInput,
  placeCrop,
  putSourceImage,
  readPictureFile,
  renderCrop,
  renderCropToBlob,
  updateCropInGlyphs,
} from "./image-crop-glyphs.js";
import { ImagesCanvas } from "./images-canvas.js";

const THUMBNAIL_SIZE = 160;
const MAX_LOADED_PICTURES = 3; // the originals are large

const TOOLS = [
  { id: "pointer-tool", icon: "/images/tool-pointer.svg", key: "v" },
  { id: "rectangle-tool", icon: "/images/tool-rectangle.svg", key: "r" },
  { id: "ellipse-tool", icon: "/images/tool-ellipse.svg", key: "o" },
  { id: "pen-tool", icon: "/images/tool-pen.svg", key: "p" },
  { id: "straighten-tool", icon: "/images/tool-ruler.svg", key: "l" },
  { id: "hand-tool", icon: "/images/tool-hand.svg", key: "h" },
];

const BOX_HINTS = [
  ["draw", "Drag"],
  ["proportions", "Shift"],
  ["from-center", "Alt"],
];

const HINTS = {
  "pointer-tool": [
    ["select", "Click"],
    ["move", "Drag"],
    ["nudge", "Arrows"],
    ["proportions", "Shift"],
    ["from-center", "Alt"],
  ],
  "path": [
    ["move-point", "Drag"],
    ["toggle-smooth", "DoubleClick"],
    ["add-point"],
    ["delete-point", "Backspace"],
  ],
  "rectangle-tool": BOX_HINTS,
  "ellipse-tool": BOX_HINTS,
  "pen-tool": [
    ["pen-corner", "Click"],
    ["pen-curve", "Drag"],
    ["pen-close", "Enter"],
    ["pen-back", "Backspace"],
  ],
  "straighten-tool": [["straighten", "Drag"]],
  "hand-tool": [["pan", "Drag"]],
};

const text = (key, ...args) => translate(`images.${key}`, ...args);

export class ImagesController extends ViewController {
  static titlePattern(displayName) {
    return `${text("title")} — ${displayName}`;
  }

  async start() {
    await super.start();

    this.undoStack = new UndoStack();
    this.pictures = new Map(); // image id -> promise for the original
    this.thumbnails = new Map(); // image id -> small canvas, without adjustments
    this.canEdit = canStoreSourceImages(this.fontController);
    this.canvas = new ImagesCanvas(this);
    this.canvas.isReadOnly = !this.canEdit;

    this.initActions();
    document
      .querySelector(".top-bar-container")
      .append(makeFontraMenuBar(["File", "Edit", "View", "Font"], this));
    this.buildPage();

    const { subscriptionPattern } = this.getSubscriptionPatterns();
    await this.fontController.subscribeChanges(subscriptionPattern, false);
    this.fontController.addChangeListener({ customData: null }, () => this.refresh());
    this.fontController.addChangeListener({ glyphs: null, glyphMap: null }, () =>
      this.scheduleUpdateUses()
    );

    window.addEventListener("keydown", (event) => this.handleKeyDown(event));
    window.addEventListener("keyup", (event) => this.canvas.handleKeyUp(event));
    window.addEventListener("blur", () => this.canvas.handleKeyUp({ key: " " }));
    window.addEventListener("hashchange", () => this.readSelectionFromURL());
    window.addEventListener("paste", (event) => this.handlePaste(event));
    this.initDrop();

    this.readSelectionFromURL();
    this.setTool(this.image?.crops.length ? "pointer-tool" : "rectangle-tool");
    this.loadThumbnails();
  }

  getSubscriptionPatterns() {
    return {
      subscriptionPattern: {
        customData: null,
        glyphs: null,
        glyphMap: null,
        sources: null,
      },
    };
  }

  async reloadEverything() {
    await super.reloadEverything();
    this.undoStack.clear();
    this.refresh();
  }

  // === The data ===

  get images() {
    return getSourceImages(this.fontController.customData);
  }

  get image() {
    return findImage(this.images, this.imageId);
  }

  get crop() {
    return this.image?.crops.find(({ id }) => id === this.cropId);
  }

  async change(labelKey, editFunc) {
    if (!this.canEdit) {
      return;
    }
    this.setStatus("");
    this.pushUndoRecord(
      await changeFont(this.fontController, text(labelKey), [], (root) =>
        editFunc(ensureSourceImages(root))
      )
    );
    this.refresh();
  }

  async changeImage(labelKey, editFunc) {
    const { imageId } = this;
    await this.change(labelKey, (images) => {
      const image = findImage(images, imageId);
      if (image) {
        editFunc(image);
      }
    });
  }

  async changeAdjustments(values) {
    this.canvas.setDraftAdjustments(undefined);
    await this.changeImage("undo.adjust", (image) => {
      image.adjustments = packAdjustments({ ...getAdjustments(image), ...values });
    });
  }

  pushUndoRecord(undoRecord) {
    if (undoRecord) {
      this.undoStack.pushUndoRecord(undoRecord);
    }
  }

  async doUndoRedo(isRedo) {
    let undoRecord = this.undoStack.popUndoRedoRecord(isRedo);
    if (!undoRecord) {
      return;
    }
    if (isRedo) {
      undoRecord = reverseUndoRecord(undoRecord);
    }
    const { change, rollbackChange, info } = undoRecord;
    await this.fontController.applyChange(rollbackChange);
    await this.fontController.postChange(rollbackChange, change, info.label);
    this.refresh();
  }

  getUndoRedoLabel(isRedo) {
    const { label } = this.undoStack.getTopUndoRedoRecord(isRedo)?.info ?? {};
    return (
      translate(isRedo ? "action.redo" : "action.undo") + (label ? ` ${label}` : "")
    );
  }

  // === What is selected ===

  readSelectionFromURL() {
    const selection = readObjectFromURLFragment() ?? {};
    const { image, crop } = selection;
    const isKnown = !!findImage(this.images, image);
    // The image may be on its way: the editor makes it, and then opens this page
    this.awaitedSelection = image && !isKnown ? selection : undefined;
    this.select(isKnown ? image : (this.image?.id ?? this.images[0]?.id), crop);
  }

  select(imageId, cropId) {
    const isOtherImage = imageId !== this.imageId;
    const isOtherCrop = cropId !== this.cropId;
    this.imageId = imageId;
    this.cropId = cropId;
    if (isOtherImage) {
      this.canvas.setDraftAdjustments(undefined);
    }
    if (isOtherImage || isOtherCrop) {
      this.setStatus("");
      const url = new URL(window.location);
      url.hash = imageId ? dumpURLFragment({ image: imageId, crop: cropId }) : "";
      window.history.replaceState(null, "", url);
    }
    this.refresh();
  }

  // Bring the page up to date with the data
  refresh() {
    const { awaitedSelection } = this;
    if (awaitedSelection && findImage(this.images, awaitedSelection.image)) {
      this.awaitedSelection = undefined;
      this.select(awaitedSelection.image, awaitedSelection.crop);
      this.loadThumbnails();
      return;
    }
    const { image } = this;
    if (this.imageId && !image) {
      // It was deleted, here or elsewhere
      this.select(this.images[0]?.id);
      return;
    }
    if (this.cropId && !this.crop) {
      this.cropId = undefined;
    }
    this.updatePicture();
    this.canvas.setSelectedCrop(this.cropId);
    this.updateImageList();
    this.updateAdjustments();
    this.updateCropList();
    this.updateCropSettings();
    this.updateHints();
    this.scheduleUpdateUses();
    this.page.classList.toggle("images-is-empty", !this.images.length);
  }

  async updatePicture() {
    const { image } = this;
    if (!image) {
      this.picture = undefined;
      this.canvas.setImage(undefined, undefined);
      return;
    }
    if (this.picture && this.pictureImageId === image.id) {
      this.canvas.setImage(this.picture, image);
      return;
    }
    this.picture = undefined;
    this.pictureImageId = image.id;
    this.canvas.setImage(undefined, undefined);
    const picture = await loaderSpinner(this.getPicture(image.id));
    if (this.pictureImageId !== image.id || !this.image) {
      return; // Another one was chosen in the meantime
    }
    this.missingLabel.hidden = !!picture;
    if (picture) {
      this.picture = picture;
      this.canvas.setImage(picture, this.image);
      this.canvas.setSelectedCrop(this.cropId);
      this.updateCropList();
      this.updateCropSettings();
    }
  }

  getPicture(imageId) {
    let promise = this.pictures.get(imageId);
    if (!promise) {
      promise = getSourceImageURL(this.fontController, imageId)
        .then((url) => url && loadPicture(url))
        .catch((error) => {
          console.error(error);
          return null;
        })
        .then((picture) => {
          if (!picture) {
            this.pictures.delete(imageId); // Try again next time
          }
          return picture;
        });
    }
    // The last one used is the last one that is dropped
    this.pictures.delete(imageId);
    this.pictures.set(imageId, promise);
    for (const oldId of [...this.pictures.keys()].slice(0, -MAX_LOADED_PICTURES)) {
      this.pictures.delete(oldId);
    }
    return promise;
  }

  // One by one, so that a font with many scans doesn't need them all in memory
  async loadThumbnails() {
    if (this.isLoadingThumbnails) {
      return;
    }
    this.isLoadingThumbnails = true;
    const failed = new Set();
    for (;;) {
      const image = this.images.find(
        ({ id }) => !this.thumbnails.has(id) && !failed.has(id)
      );
      if (!image) {
        break;
      }
      const picture = await this.getPicture(image.id);
      if (picture) {
        this.makeThumbnail(image.id, picture);
        this.updateImageList();
      } else {
        failed.add(image.id);
      }
    }
    this.isLoadingThumbnails = false;
  }

  makeThumbnail(imageId, picture) {
    const { naturalWidth, naturalHeight } = picture;
    const scale = Math.min(1, THUMBNAIL_SIZE / Math.max(naturalWidth, naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(naturalHeight * scale));
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    this.thumbnails.set(imageId, canvas);
  }

  // === What the canvas tells us ===

  selectCrop(cropId) {
    if (cropId !== this.cropId) {
      this.select(this.imageId, cropId);
    }
  }

  async addCrop(shape) {
    const crop = { id: crypto.randomUUID(), name: "", shape };
    // The user can type the letter right away
    this.cropId = this.nameCropId = crop.id;
    this.nameInput.value = "";
    this.cropSettings.hidden = false;
    this.nameInput.focus();
    await this.changeImage("undo.add-crop", (image) => image.crops.push(crop));
    this.select(this.imageId, crop.id);
  }

  changeCrop(cropId, shape) {
    // Show it now, the font follows
    const image = structuredClone(this.image);
    const crop = image.crops.find(({ id }) => id === cropId);
    if (crop) {
      crop.shape = shape;
      this.canvas.setImage(this.picture, image);
    }
    this.changeImage("undo.change-crop", (image) => {
      const crop = image.crops.find(({ id }) => id === cropId);
      if (crop) {
        crop.shape = shape;
      }
    });
  }

  straighten(degrees) {
    this.changeAdjustments({ straighten: degrees });
  }

  viewChanged() {
    if (this.zoomButton) {
      this.zoomButton.textContent = `${Math.round(this.canvas.view.zoom * 100)}%`;
    }
  }

  // === Add and remove images ===

  async addImageFromFile() {
    const file = await pickFile(["image/*"]);
    if (file) {
      await this.addImageFiles([file]);
    }
  }

  async addImageFiles(files) {
    if (!this.canEdit) {
      return;
    }
    const added = [];
    const failed = [];
    let isReduced = false;
    for (const file of files) {
      try {
        const picture = await loaderSpinner(readPictureFile(file));
        const image = {
          id: crypto.randomUUID(),
          name: file.name?.replace(/\.[^.]+$/, "") || text("untitled"),
          width: picture.width,
          height: picture.height,
          crops: [],
        };
        await loaderSpinner(
          putSourceImage(this.fontController, image.id, picture.dataURL)
        );
        isReduced ||= !!picture.isReduced;
        added.push(image);
      } catch (error) {
        console.error(error);
        failed.push(file.name || text("untitled"));
      }
    }
    if (added.length) {
      await this.change("undo.add-image", (images) => images.push(...added));
      this.select(added[0].id);
      this.setTool("rectangle-tool");
      this.setStatus(isReduced ? text("status.reduced") : "");
      this.loadThumbnails();
    }
    if (failed.length) {
      await message(text("cannot-open.title"), text("cannot-open", failed.join(", ")));
    }
  }

  async removeImage() {
    const { image } = this;
    if (!image || !this.canEdit) {
      return;
    }
    const isConfirmed = await dialog(
      text("remove-image.title", image.name),
      text("remove-image.message"),
      [
        { title: translate("dialog.cancel"), isCancelButton: true },
        { title: text("remove-image"), isDefaultButton: true, resultValue: true },
      ]
    );
    if (!isConfirmed) {
      return;
    }
    // The file goes away for good, so going back in time would only bring back the name
    await this.change("undo.remove-image", (images) => {
      const index = images.findIndex(({ id }) => id === image.id);
      if (index >= 0) {
        images.splice(index, 1);
      }
    });
    this.undoStack.clear();
    this.pictures.delete(image.id);
    this.thumbnails.delete(image.id);
    await this.fontController.font.deleteSourceImage(image.id);
  }

  handlePaste(event) {
    const files = [...(event.clipboardData?.files ?? [])].filter(({ type }) =>
      type.startsWith("image/")
    );
    if (files.length && !this.isDialogOpen()) {
      event.preventDefault();
      this.addImageFiles(files);
    }
  }

  isDialogOpen() {
    return !!document
      .querySelector("modal-dialog")
      .shadowRoot?.querySelector("dialog[open]");
  }

  initDrop() {
    const setDropping = (event, isDropping) => {
      event.preventDefault();
      this.page.classList.toggle("images-is-dropping", isDropping && this.canEdit);
    };
    window.addEventListener("dragover", (event) => setDropping(event, true));
    window.addEventListener("dragleave", (event) => {
      if (!event.relatedTarget) {
        setDropping(event, false);
      }
    });
    window.addEventListener("drop", (event) => {
      setDropping(event, false);
      this.addImageFiles([...(event.dataTransfer?.files ?? [])]);
    });
  }

  // === Crops ===

  async deleteCrop() {
    const { cropId } = this;
    await this.changeImage("undo.delete-crop", (image) => {
      const index = image.crops.findIndex(({ id }) => id === cropId);
      if (index >= 0) {
        image.crops.splice(index, 1);
      }
    });
  }

  async setCropName(name) {
    const { cropId } = this;
    name = name.trim();
    if (name === this.crop?.name) {
      return;
    }
    await this.changeImage("undo.name-crop", (image) => {
      const crop = image.crops.find(({ id }) => id === cropId);
      if (crop) {
        crop.name = name;
      }
    });
  }

  async placeInGlyph() {
    if (this.isPlacing || !this.canPlace()) {
      return;
    }
    const target = parseGlyphInput(this.fontController, this.nameInput.value);
    if (!target) {
      this.setStatus(text("status.no-name"), "error");
      this.nameInput.focus();
      return;
    }
    this.isPlacing = true;
    try {
      await this.setCropName(this.nameInput.value);
      const result = await loaderSpinner(
        placeCrop(this.fontController, {
          picture: this.picture,
          image: this.image,
          crop: this.crop,
          target,
          sourceIdentifier: this.sourceSelect.value,
        })
      );
      if (result.error) {
        this.setStatus(text(`status.${result.error}`, target.glyphName), "error");
        return;
      }
      this.pushUndoRecord(result.undoRecord);
      this.refresh();
      this.setStatus(
        text(result.isNew ? "status.placed-new" : "status.placed", target.glyphName),
        "ok"
      );
      this.canvas.canvas.focus();
    } finally {
      this.isPlacing = false;
    }
  }

  canPlace() {
    return (
      this.canEdit &&
      !!this.crop &&
      !!this.picture &&
      !!this.fontController.backendInfo.features["background-image"]
    );
  }

  async updateInGlyphs() {
    const { undoRecord, glyphNames } = await loaderSpinner(
      updateCropInGlyphs(this.fontController, {
        picture: this.picture,
        image: this.image,
        crop: this.crop,
      })
    );
    this.pushUndoRecord(undoRecord);
    this.refresh();
    if (glyphNames.length) {
      this.setStatus(text("status.updated", glyphNames.join(", ")), "ok");
    }
  }

  async copyCrop() {
    const { picture, image, crop } = this;
    const blobPromise = renderCropToBlob(picture, image, crop);
    const jsonPromise = makeCropClipboard(this.fontController, {
      picture,
      image,
      crop,
    }).then((json) => new Blob([json], { type: "web fontra/json-clipboard" }));
    await writeToClipboard({
      "image/png": blobPromise,
      "web fontra/json-clipboard": jsonPromise,
    });
    this.setStatus(text("status.copied"), "ok");
  }

  openGlyph(glyphName) {
    const url = new URL(window.location);
    url.pathname = url.pathname.replace(/[^/]*$/, "editor.html");
    const codePoint = this.fontController.glyphMap[glyphName]?.[0];
    const source = this.fontController.sources[this.sourceSelect.value];
    url.hash = dumpURLFragment({
      location: source
        ? this.fontController.mapSourceLocationToUserLocation(source.location)
        : {},
      text:
        codePoint === undefined
          ? `/${glyphName}`
          : codePoint === 0x2f
            ? "//"
            : String.fromCodePoint(codePoint),
      selectedGlyph: { lineIndex: 0, glyphIndex: 0, isEditing: true },
    });
    window.open(url.toString());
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
    registerActionCallbacks(
      "action.copy",
      () => this.copyCrop(),
      () => !!this.crop && !!this.picture
    );
    registerActionCallbacks(
      "action.delete",
      () => this.deleteCrop(),
      () => !!this.crop && this.canEdit
    );
    registerActionCallbacks("action.zoom-in", () => this.canvas.zoomBy(Math.SQRT2));
    registerActionCallbacks("action.zoom-out", () => this.canvas.zoomBy(Math.SQRT1_2));
    registerActionCallbacks("action.zoom-fit-selection", () => this.canvas.fitCrop());

    const topic = "0040-action-topics.images";
    for (const { id, key } of TOOLS) {
      registerAction(
        `action.images.${id}`,
        { topic, titleKey: `images.${id}`, defaultShortCuts: [{ baseKey: key }] },
        () => this.setTool(id)
      );
    }
    registerAction(
      "action.images.place-in-glyph",
      { topic, defaultShortCuts: [{ baseKey: "Enter", commandKey: true }] },
      () => this.placeInGlyph(),
      () => this.canPlace()
    );
    registerAction(
      "action.images.edit-as-points",
      { topic },
      () => this.canvas.convertSelectedToPath(),
      () => this.canEdit && !!this.crop && this.crop.shape.type !== "path"
    );
  }

  handleKeyDown(event) {
    if (document.activeElement === document.querySelector("menu-bar")) {
      return;
    }
    const isInControl =
      isActiveElementTypeable() ||
      ![document.body, this.canvas.canvas, null].includes(document.activeElement);
    if (!isInControl && this.canvas.handleKeyDown(event)) {
      this.canvas.updateCursor();
      event.preventDefault();
      return;
    }
    const actionIdentifier = getActionIdentifierFromKeyEvent(event);
    if (actionIdentifier) {
      event.preventDefault();
      event.stopImmediatePropagation();
      doPerformAction(actionIdentifier, event);
    }
  }

  setTool(toolId) {
    this.canvas.setTool(toolId);
    for (const [id, button] of Object.entries(this.toolButtons)) {
      button.setAttribute("aria-pressed", id === toolId);
    }
    this.updateHints();
  }

  // === The page ===

  buildPage() {
    this.toolButtons = {};
    for (const { id, icon } of TOOLS) {
      const shortCut = getShortCutRepresentationFromActionIdentifier(
        `action.images.${id}`
      );
      const title = text(id) + (shortCut ? ` (${shortCut})` : "");
      this.toolButtons[id] = html.button(
        {
          "type": "button",
          "title": title,
          "aria-label": title,
          "aria-pressed": false,
          "disabled": !this.canEdit && !["pointer-tool", "hand-tool"].includes(id),
          "onclick": () => {
            this.setTool(id);
            this.canvas.canvas.focus();
          },
        },
        [new InlineSVG(icon)]
      );
    }

    this.missingLabel = html.div({ class: "images-message", hidden: true }, [
      text("missing"),
    ]);
    const emptyState = html.div({ class: "images-empty" }, [
      html.div({ class: "images-empty-title" }, [
        text(this.canEdit ? "empty.title" : "cannot-store.title"),
      ]),
      html.div({}, [text(this.canEdit ? "empty.message" : "cannot-store.message")]),
      this.canEdit
        ? this.makeButton("add-image", () => this.addImageFromFile(), "primary")
        : "",
    ]);

    this.imageList = html.div({ class: "images-list", role: "listbox" });
    this.zoomButton = this.makeButton("fit", () => this.canvas.fit());
    this.zoomButton.title = text("fit");
    this.hints = html.div({ class: "images-hints" });

    this.page = document.querySelector("#images-page");
    this.page.append(
      html.div({ class: "images-sidebar" }, [
        html.div({ class: "images-title" }, [text("title")]),
        this.imageList,
        this.canEdit ? this.makeButton("add-image", () => this.addImageFromFile()) : "",
      ]),
      html.div({ class: "images-stage" }, [
        this.canvas.element,
        html.div(
          { class: "images-tools", role: "toolbar" },
          Object.values(this.toolButtons)
        ),
        this.missingLabel,
        emptyState,
      ]),
      html.div({ class: "images-sidebar images-settings" }, [
        this.buildAdjustments(),
        this.buildCrops(),
      ]),
      html.div({ class: "images-status" }, [this.hints, this.zoomButton])
    );
  }

  makeButton(key, onclick, kind = "") {
    return html.button({ type: "button", class: `fontra-button ${kind}`, onclick }, [
      text(key),
    ]);
  }

  updateImageList() {
    this.imageList.replaceChildren(
      ...this.images.map((image) => {
        const isSelected = image.id === this.imageId;
        const button = html.button(
          {
            "type": "button",
            "role": "option",
            "aria-selected": isSelected,
            "title": image.name,
            "onclick": () => this.select(image.id),
          },
          [
            html.span({ class: "images-thumbnail" }, [this.drawThumbnail(image)]),
            html.span({ class: "images-name" }, [image.name]),
          ]
        );
        const count = image.crops.length;
        if (count) {
          button.append(html.span({ class: "images-count" }, [`${count}`]));
        }
        return button;
      })
    );
  }

  drawThumbnail(image) {
    const original = this.thumbnails.get(image.id);
    if (!original) {
      return "";
    }
    const adjustments = getAdjustments(image);
    const angle = (getAngle(adjustments) * Math.PI) / 180;
    const { width, height } = original;
    const [sin, cos] = [Math.abs(Math.sin(angle)), Math.abs(Math.cos(angle))];
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * cos + height * sin);
    canvas.height = Math.ceil(width * sin + height * cos);
    const context = canvas.getContext("2d");
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(angle);
    context.filter = getFilter(adjustments);
    context.drawImage(original, -width / 2, -height / 2);
    return canvas;
  }

  // The quick tools

  buildAdjustments() {
    this.sliders = {};
    const sliderRow = (key, minValue, maxValue, step) => {
      const slider = new RangeSlider();
      Object.assign(slider, {
        minValue,
        maxValue,
        step,
        defaultValue: DEFAULT_ADJUSTMENTS[key],
        value: DEFAULT_ADJUSTMENTS[key],
        disabled: !this.canEdit,
        onChangeCallback: ({ value, isDragging }) => {
          if (!this.image) {
            return;
          }
          if (isDragging) {
            this.canvas.setDraftAdjustments({
              ...getAdjustments(this.image),
              [key]: value,
            });
          } else {
            this.changeAdjustments({ [key]: value });
          }
        },
      });
      this.sliders[key] = slider;
      return html.div({ class: "images-row" }, [
        html.span({}, [text(`adjust.${key}`)]),
        slider,
      ]);
    };
    const checkboxRow = (key) => {
      const checkbox = html.input({
        type: "checkbox",
        disabled: !this.canEdit,
        onchange: () => this.changeAdjustments({ [key]: checkbox.checked }),
      });
      this.checkboxes[key] = checkbox;
      return html.label({ class: "images-checkbox" }, [
        checkbox,
        text(`adjust.${key}`),
      ]);
    };
    const turn = (step) => {
      const { turns } = getAdjustments(this.image);
      this.canvas.setDraftAdjustments(undefined);
      this.changeAdjustments({ turns: (turns + step + 4) % 4 }).then(() =>
        this.canvas.fit()
      );
    };
    const iconButton = (key, className, onclick) =>
      html.button(
        {
          "type": "button",
          "class": className,
          "title": text(key),
          "aria-label": text(key),
          "disabled": !this.canEdit,
          onclick,
        },
        [new InlineSVG("/tabler-icons/rotate.svg")]
      );

    this.checkboxes = {};
    this.thresholdRow = sliderRow("threshold", 5, 95, 1);
    this.resetButton = this.makeButton("adjust.reset", () =>
      this.changeAdjustments(DEFAULT_ADJUSTMENTS)
    );
    this.adjustments = html.div({ class: "images-section" }, [
      html.div({ class: "images-title" }, [
        html.span({}, [text("adjust.title")]),
        html.div({ class: "images-icon-buttons" }, [
          iconButton("adjust.turn-left", "", () => turn(-1)),
          iconButton("adjust.turn-right", "mirrored", () => turn(1)),
        ]),
      ]),
      sliderRow("straighten", -45, 45, 0.1),
      sliderRow("brightness", 20, 250, 1),
      sliderRow("contrast", 20, 400, 1),
      checkboxRow("blackAndWhite"),
      this.thresholdRow,
      checkboxRow("invert"),
      html.div({ class: "images-buttons" }, [
        this.resetButton,
        this.canEdit
          ? this.makeButton("remove-image", () => this.removeImage(), "quiet")
          : "",
      ]),
    ]);
    return this.adjustments;
  }

  updateAdjustments() {
    this.adjustments.hidden = !this.image;
    const adjustments = this.canvas.adjustments;
    for (const [key, slider] of Object.entries(this.sliders)) {
      slider.value = adjustments[key];
    }
    for (const [key, checkbox] of Object.entries(this.checkboxes)) {
      checkbox.checked = adjustments[key];
    }
    this.thresholdRow.hidden = !adjustments.blackAndWhite;
    this.resetButton.disabled =
      !this.canEdit || !Object.keys(packAdjustments(adjustments)).length;
  }

  // The crops

  buildCrops() {
    this.cropList = html.div({ class: "images-crop-list", role: "listbox" });
    this.cropHelp = html.div({ class: "images-muted" }, [text("crops.none")]);

    this.nameInput = html.input({
      type: "text",
      disabled: !this.canEdit,
      placeholder: text("crop.name-placeholder"),
      spellcheck: false,
      onchange: () => this.setCropName(this.nameInput.value),
      onkeydown: (event) => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          this.placeInGlyph();
        } else if (
          event.key === "Escape" ||
          (!this.nameInput.value &&
            (["Backspace", "Delete"].includes(event.key) ||
              event.key.startsWith("Arrow") ||
              ((event.ctrlKey || event.metaKey) && "zy".includes(event.key))))
        ) {
          // Nothing to do with the text, so it is about the crop
          this.canvas.canvas.focus();
          if (event.key === "Escape") {
            event.stopPropagation();
          }
        }
      },
    });
    this.sourceSelect = html.select({
      onchange: () => this.canvas.canvas.focus(),
    });
    this.placeButton = this.makeButton(
      "crop.place",
      () => this.placeInGlyph(),
      "primary"
    );
    this.copyButton = this.makeButton("crop.copy", () => this.copyCrop());
    this.pointsButton = this.makeButton("crop.edit-as-points", () => {
      this.canvas.convertSelectedToPath();
      this.canvas.canvas.focus();
    });
    this.deleteButton = this.makeButton(
      "crop.delete",
      () => this.deleteCrop(),
      "quiet"
    );
    this.status = html.div({ class: "images-crop-status", role: "status" });
    this.uses = html.div({ class: "images-uses" });
    this.sourceRow = html.label({ class: "images-row" }, [
      html.span({}, [text("crop.source")]),
      this.sourceSelect,
    ]);
    this.cropSettings = html.div({ class: "images-crop-settings" }, [
      html.label({ class: "images-row" }, [
        html.span({}, [text("crop.name")]),
        this.nameInput,
      ]),
      this.sourceRow,
      this.placeButton,
      html.div({ class: "images-buttons" }, [this.copyButton, this.pointsButton]),
      this.uses,
      html.div({ class: "images-buttons" }, [this.deleteButton]),
    ]);
    return html.div({ class: "images-section" }, [
      html.div({ class: "images-title" }, [text("crops.title")]),
      this.cropHelp,
      this.cropList,
      this.cropSettings,
      this.status,
    ]);
  }

  updateCropList() {
    const { image, picture } = this;
    this.cropThumbnails ??= new Map();
    const thumbnails = new Map();
    this.cropHelp.hidden = !image || !!image.crops.length;
    this.cropList.replaceChildren(
      ...(image?.crops ?? []).map((crop) => {
        const signature = `${crop.id}/${getCropSignature(image, crop)}`;
        const thumbnail =
          this.cropThumbnails.get(signature) ??
          (picture
            ? renderCrop(picture, image, crop, THUMBNAIL_SIZE).canvas
            : undefined);
        if (thumbnail) {
          thumbnails.set(signature, thumbnail);
        }
        const name = crop.name || text("crop.unnamed");
        return html.button(
          {
            "type": "button",
            "role": "option",
            "aria-selected": crop.id === this.cropId,
            "title": name,
            "onclick": () => this.selectCrop(crop.id),
            "ondblclick": () => this.canvas.fitCrop(),
          },
          [
            html.span({ class: "images-thumbnail" }, [thumbnail ?? ""]),
            html.span({ class: "images-name" }, [name]),
          ]
        );
      })
    );
    this.cropThumbnails = thumbnails;
  }

  updateCropSettings() {
    const { crop } = this;
    this.cropSettings.hidden = !crop;
    if (!crop) {
      return;
    }
    if (this.nameCropId !== crop.id || document.activeElement !== this.nameInput) {
      this.nameInput.value = crop.name ?? "";
      this.nameCropId = crop.id;
    }
    const identifiers = this.fontController.getSortedSourceIdentifiers();
    const selected = this.sourceSelect.value;
    this.sourceSelect.replaceChildren(
      ...identifiers.map((identifier) =>
        html.option({ value: identifier }, [
          this.fontController.sources[identifier].name,
        ])
      )
    );
    this.sourceSelect.value = identifiers.includes(selected)
      ? selected
      : (this.fontController.defaultSourceIdentifier ?? "");
    this.sourceRow.hidden = identifiers.length < 2;
    this.placeButton.disabled = !this.canPlace();
    this.copyButton.disabled = !this.picture;
    this.pointsButton.disabled = !this.canEdit;
    this.pointsButton.hidden = crop.shape.type === "path";
    this.deleteButton.hidden = !this.canEdit;
  }

  scheduleUpdateUses() {
    clearTimeout(this.usesTimer);
    this.usesTimer = setTimeout(() => this.updateUses(), 50);
  }

  async updateUses() {
    const { image, crop } = this;
    const uses = crop ? await getCropUses(this.fontController, image, crop) : [];
    if (this.crop !== crop) {
      return; // Something changed, and we will be called again
    }
    const children = [];
    if (uses.length) {
      children.push(
        html.div({ class: "images-muted" }, [text("crop.used-in")]),
        html.div(
          { class: "images-buttons" },
          uses.map(({ glyphName }) =>
            html.button(
              {
                type: "button",
                class: "fontra-button",
                title: text("crop.open-glyph", glyphName),
                onclick: () => this.openGlyph(glyphName),
              },
              [glyphName]
            )
          )
        )
      );
    }
    const outdated = uses.filter(({ isCurrent }) => !isCurrent);
    if (outdated.some(({ isLocked }) => !isLocked) && this.canEdit) {
      const button = this.makeButton("crop.update", () => this.updateInGlyphs());
      button.disabled = !this.picture;
      children.push(html.div({}, [text("crop.changed")]), button);
    } else if (outdated.length) {
      children.push(
        html.div({ class: "images-muted" }, [
          text("status.locked", outdated.map(({ glyphName }) => glyphName).join(", ")),
        ])
      );
    }
    this.uses.replaceChildren(...children);
  }

  setStatus(message, kind = "") {
    if (this.status) {
      this.status.textContent = message;
      this.status.dataset.kind = kind;
    }
  }

  updateHints() {
    const { tool } = this.canvas;
    const isPath = tool === "pointer-tool" && this.crop?.shape.type === "path";
    this.hints.replaceChildren(
      ...(this.image && this.canEdit ? HINTS[isPath ? "path" : tool] : []).map(
        ([key, ...keys]) =>
          html.span({ class: "images-hint" }, [
            ...keys.map((name) =>
              html.createDomElement("kbd", {}, [
                name === "Enter" ? "↵" : translate(`tool-hints.key.${name}`),
              ])
            ),
            text(`hint.${key}`),
          ])
      )
    );
  }
}
