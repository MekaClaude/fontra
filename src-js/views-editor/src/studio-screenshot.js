import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { getPreviewColors } from "./preview-colors.js";

const STORAGE_KEY = "fontra-screenshot-subject";

// The desktop application can take a picture of its window. A web page can't.
const captureWindow = () => window.fontraPak?.captureWindow;

const SUBJECTS = {
  window: { isAvailable: () => !!captureWindow() },
  canvas: { isAvailable: () => true },
  preview: { isAvailable: () => true },
};

// Take a picture, look at it, then save or copy it
export class StudioScreenshot {
  constructor(editorController) {
    this.editorController = editorController;
    this.subjectButtons = Object.fromEntries(
      Object.keys(SUBJECTS).map((subject) => [
        subject,
        html.button({ type: "button", onclick: () => this.take(subject) }, [
          translate(`screenshot.${subject}`),
        ]),
      ])
    );
    this.image = html.createDomElement("img", { alt: translate("screenshot.title") });
    this.status = html.div({ class: "studio-screenshot-status", role: "status" });
    this.saveButton = html.button(
      { type: "button", class: "studio-builder-primary", onclick: () => this.save() },
      [translate("screenshot.save")]
    );
    this.copyButton = html.button({ type: "button", onclick: () => this.copy() }, [
      translate("screenshot.copy"),
    ]);
    this.element = html.createDomElement(
      "dialog",
      { class: "studio-screenshot", ariaLabel: translate("screenshot.title") },
      [
        html.div(
          { class: "studio-screenshot-subjects", role: "group" },
          Object.values(this.subjectButtons)
        ),
        html.div({ class: "studio-screenshot-picture" }, [this.image]),
        html.div({ class: "studio-screenshot-footer" }, [
          this.status,
          this.copyButton,
          this.saveButton,
        ]),
      ]
    );
    // A click next to the dialog closes it
    this.element.addEventListener("pointerdown", (event) => {
      const { left, right, top, bottom } = this.element.getBoundingClientRect();
      const { clientX: x, clientY: y } = event;
      if (x < left || x > right || y < top || y > bottom) {
        this.element.close();
      }
    });
    this.element.addEventListener("close", () => this.setPicture(null));
    // Keys must not end up being shortcuts of the editor, such as those for tools
    for (const eventName of ["keydown", "keyup"]) {
      this.element.addEventListener(eventName, (event) => event.stopPropagation());
    }
    document.body.append(this.element);
  }

  async open() {
    for (const [subject, button] of Object.entries(this.subjectButtons)) {
      button.hidden = !SUBJECTS[subject].isAvailable();
    }
    const subject = localStorage.getItem(STORAGE_KEY);
    await this.take(
      SUBJECTS[subject]?.isAvailable()
        ? subject
        : Object.keys(SUBJECTS).find((subject) => SUBJECTS[subject].isAvailable())
    );
  }

  async take(subject) {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    try {
      const blob =
        subject === "window"
          ? await this.takeWindow()
          : await takeCanvas(this.editorController, subject === "preview");
      localStorage.setItem(STORAGE_KEY, subject);
      this.setPicture(blob);
      this.status.textContent = "";
    } catch (error) {
      console.error("can't take a screenshot", error);
      this.setPicture(null);
      this.status.textContent = translate("screenshot.failed");
    } finally {
      this.isBusy = false;
    }
    for (const [key, button] of Object.entries(this.subjectButtons)) {
      button.ariaPressed = `${key === subject}`;
    }
    if (!this.element.open) {
      this.element.showModal();
      this.saveButton.focus();
    }
  }

  // The picture must not show the dialog
  async takeWindow() {
    const wasOpen = this.element.open;
    this.element.classList.add("taking-picture");
    try {
      await nextFrames(3); // Menus need to disappear, too
      const response = await fetch(await captureWindow()());
      return await response.blob();
    } finally {
      this.element.classList.remove("taking-picture");
      if (wasOpen) {
        this.saveButton.focus();
      }
    }
  }

  setPicture(blob) {
    URL.revokeObjectURL(this.image.src);
    this.blob = blob;
    if (blob) {
      this.image.src = URL.createObjectURL(blob);
    } else {
      this.image.removeAttribute("src");
    }
    this.saveButton.disabled = this.copyButton.disabled = !blob;
  }

  save() {
    // The dialog gives up its picture when it closes, but this needs to go on
    const url = URL.createObjectURL(this.blob);
    const link = html.a({
      href: url,
      download: getFileName(this.editorController.projectIdentifier, new Date()),
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    this.element.close();
  }

  async copy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": this.blob })]);
      this.status.textContent = translate("screenshot.copied");
    } catch (error) {
      console.error("can't copy the screenshot", error);
      this.status.textContent = translate("screenshot.failed");
    }
  }
}

function takeCanvas({ canvasController, cleanSceneView, defaultSceneView }, isPreview) {
  const { canvas, sceneView } = canvasController;
  const picture = html.createDomElement("canvas", {
    width: canvas.width,
    height: canvas.height,
  });
  const context = picture.getContext("2d");
  context.fillStyle = isPreview
    ? getPreviewColors().background
    : getComputedStyle(document.body).backgroundColor;
  context.fillRect(0, 0, picture.width, picture.height);
  try {
    canvasController.sceneView = isPreview ? cleanSceneView : defaultSceneView;
    canvasController.draw();
    context.drawImage(canvas, 0, 0);
  } finally {
    canvasController.sceneView = sceneView;
    canvasController.draw();
  }
  return new Promise((resolve, reject) =>
    picture.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no picture"))),
      "image/png"
    )
  );
}

// "MyFont 2026-12-26 04.05.06.png"
export function getFileName(projectIdentifier, date) {
  const name = (projectIdentifier ?? "")
    .split(/[\\/]/)
    .at(-1)
    .replace(/\.[^.]*$/, "")
    .replace(/[<>:"|?*]/g, "");
  const pad = (number) => `${number}`.padStart(2, "0");
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(pad);
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad);
  return `${name || "Fontra"} ${day.join("-")} ${time.join(".")}.png`;
}

async function nextFrames(count) {
  for (let i = 0; i < count; i++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}
