// The mini tutorial card: runs a Feature Guide tutorial inside the editor.
//
// A small card over the canvas shows one step at a time and a ring points at
// the control the step is about. A step with a `done` condition ticks itself
// off when the editor sees it happen, and the card moves on. Nothing is
// blocked: the editor keeps working normally and the card can be closed.
//
// The guide page is another window. It asks for a tutorial over a
// BroadcastChannel; see feature-tutorials.js.

import * as html from "@fontra/core/html-utils.js";
import { FEATURE_GUIDE } from "./feature-guide-data.js";
import {
  TUTORIAL_CHANNEL,
  getTutorial,
  resumeStep,
  runsInEditor,
  takePendingTutorial,
  writeTutorialProgress,
} from "./feature-tutorials.js";
import { asList, isStepDone, snapshotForStep } from "./mini-tutorial-steps.js";
import { translateDocument, translateText } from "@fontra/core/translate-text.js";

const POLL_INTERVAL = 250; // ms, between two looks at the current step
const ADVANCE_DELAY = 900; // ms, so that the tick is seen before the card moves on
const RING_PADDING = 4;

const CARD_STYLES = `
.mini-tutorial-card {
  position: fixed;
  left: 50%;
  bottom: 1em;
  transform: translateX(-50%);
  z-index: 200;
  box-sizing: border-box;
  width: min(25em, calc(100vw - 2em));
  padding: 0.8em 1em 0.9em;
  display: grid;
  gap: 0.55em;
  border-radius: 0.7em;
  border: 1px solid #2ea86c;
  background-color: var(--ui-element-background-color, #fff);
  color: var(--ui-element-foreground-color, #222);
  box-shadow: 0 0.4em 1.6em #0005;
  font-family: var(--ui-font-family, system-ui, sans-serif);
  font-size: 0.95em;
  line-height: 1.4;
}
.mini-tutorial-header {
  display: flex;
  align-items: baseline;
  gap: 0.6em;
  cursor: move;
  touch-action: none;
  user-select: none;
}
.mini-tutorial-title { font-weight: 700; flex: 1; }
.mini-tutorial-count { font-size: 0.85em; opacity: 0.75; white-space: nowrap; }
.mini-tutorial-text { margin: 0; }
.mini-tutorial-tip { margin: 0; font-size: 0.9em; opacity: 0.8; }
.mini-tutorial-done { margin: 0; font-weight: 600; color: inherit; }
.mini-tutorial-done:empty { display: none; }
.mini-tutorial-buttons { display: flex; flex-wrap: wrap; gap: 0.4em; }
.mini-tutorial-buttons > .spacer { flex: 1; }
.mini-tutorial-card button {
  font: inherit;
  font-size: 0.9em;
  color: inherit;
  background: transparent;
  border: 1px solid #8888;
  border-radius: 0.4em;
  padding: 0.25em 0.8em;
  cursor: pointer;
}
.mini-tutorial-card button.primary {
  background-color: #1f7a4d;
  border-color: #1f7a4d;
  color: white;
}
.mini-tutorial-card button.close { border: none; padding: 0 0.3em; }
.mini-tutorial-card button:focus-visible { outline: 2px solid #4a86c8; outline-offset: 2px; }
.mini-tutorial-ring {
  position: fixed;
  z-index: 199;
  pointer-events: none;
  box-sizing: border-box;
  border: 2px solid #2ea86c;
  border-radius: 0.5em;
  box-shadow: 0 0 0 3px #2ea86c55;
}
.mini-tutorial-ring[hidden] { display: none; }
`;

export class MiniTutorialCard {
  constructor(editor) {
    this.editor = editor;
    this.lastFocus = document.hasFocus() ? Date.now() : 0;
    window.addEventListener("focus", () => (this.lastFocus = Date.now()));

    // For steps that wait for an edit
    this.editCount = 0;
    editor.fontController.addEditListener(async (editMethodName) => {
      if (editMethodName === "editFinal") {
        this.editCount++;
      }
    });

    this.channel = new BroadcastChannel(TUTORIAL_CHANNEL);
    this.channel.onmessage = (event) => this._handleMessage(event.data);
    this.windowId = crypto.randomUUID();
  }

  _handleMessage(data) {
    if (data?.type === "find-editor") {
      this.channel.postMessage({
        type: "editor-here",
        request: data.request,
        windowId: this.windowId,
        lastFocus: this.lastFocus,
        title: document.title,
      });
    } else if (data?.type === "start" && data.windowId === this.windowId) {
      this.start(data.id);
    }
  }

  // The guide page left a tutorial for the next editor that opens.
  startPending() {
    const id = takePendingTutorial();
    if (id) {
      this.start(id);
    }
  }

  start(featureId) {
    const tutorial = translateDocument(getTutorial(featureId));
    if (!tutorial || !runsInEditor(tutorial)) {
      return;
    }
    this.close();
    this.featureId = featureId;
    this.tutorial = tutorial;
    this.title = translateText(
      FEATURE_GUIDE.find((entry) => entry.id === featureId)?.title || featureId
    );

    if (!document.getElementById("mini-tutorial-styles")) {
      document.head.append(
        html.createDomElement("style", { id: "mini-tutorial-styles" }, [CARD_STYLES])
      );
    }
    this.ring = html.div({ class: "mini-tutorial-ring", hidden: true });
    this.element = html.div({
      "class": "mini-tutorial-card",
      "role": "region",
      "aria-label": translateText("Mini tutorial: %0", this.title),
    });
    // Keys pressed on the card's buttons are not editor shortcuts.
    this.element.addEventListener("keydown", (event) => event.stopPropagation());
    // Stay low, out of the way of the letters, unless the toolbar is down there.
    const toolbar = document.querySelector("#tools-draggable")?.getBoundingClientRect();
    if (toolbar?.bottom > innerHeight / 2) {
      this.element.style.bottom = "5.5em";
    }
    document.body.append(this.ring, this.element);

    if (tutorial.requires && !this._findPanelTab(tutorial.requires)) {
      this._renderMissing();
      return;
    }
    this._goToStep(resumeStep(featureId));
    this.timer = setInterval(() => this._poll(), POLL_INTERVAL);
  }

  close() {
    clearInterval(this.timer);
    clearTimeout(this.advanceTimer);
    this.advanceTimer = undefined;
    this.element?.remove();
    this.ring?.remove();
    this.element = this.ring = this.tutorial = undefined;
  }

  // ------------------------------------------------------------ steps

  _goToStep(index) {
    clearTimeout(this.advanceTimer);
    this.advanceTimer = undefined;
    this.stepIndex = index;
    this.step = this.tutorial.steps[index];
    this.snapshot = snapshotForStep(this.step, this._editorState());
    // A step that was already done when it came up waits for Next, so that its
    // text can be read.
    this.wasDone = isStepDone(this.step, this._editorState(), this.snapshot);
    writeTutorialProgress(this.featureId, { step: index });
    this._renderStep();
    this._poll();
  }

  _next() {
    if (this.stepIndex + 1 < this.tutorial.steps.length) {
      this._goToStep(this.stepIndex + 1);
    } else {
      clearInterval(this.timer);
      this.ring.hidden = true;
      writeTutorialProgress(this.featureId, { step: 0, done: true });
      this._renderFinished();
    }
    this._focusCanvas();
  }

  _back() {
    this._goToStep(this.stepIndex - 1);
    this._focusCanvas();
  }

  _poll() {
    this._placeRing();
    if (this.advanceTimer) {
      return;
    }
    const done = isStepDone(this.step, this._editorState(), this.snapshot);
    this.doneElement.textContent = done
      ? this.wasDone
        ? translateText("✓ Already done")
        : translateText("✓ Done")
      : "";
    if (done && !this.wasDone) {
      this.advanceTimer = setTimeout(() => {
        this.advanceTimer = undefined;
        this._next();
      }, ADVANCE_DELAY);
    } else if (!done) {
      this.wasDone = false;
    }
  }

  _editorState() {
    const editor = this.editor;
    return {
      isPanelOpen: (panel) =>
        !!this._findPanelTab(panel)?.classList.contains("selected"),
      tool: editor.selectedToolIdentifier,
      settings: editor.sceneController.sceneSettings,
      layers: editor.visualizationLayersSettings.model,
      editCount: this.editCount,
    };
  }

  // ------------------------------------------------------------ pointing

  _findPanelTab(panel) {
    for (const name of asList(panel)) {
      const tab = document.querySelector(
        `.sidebar-tab[data-sidebar-name="${CSS.escape(name)}"]`
      );
      if (tab) {
        return tab;
      }
    }
  }

  _findTarget({ panel, tool, selector }) {
    if (panel) {
      // The tab while the panel is closed, the panel itself once it is open
      const tab = this._findPanelTab(panel);
      return tab?.classList.contains("selected")
        ? document.querySelector(
            `.sidebar-content[data-sidebar-name="${CSS.escape(tab.dataset.sidebarName)}"]`
          )
        : (this.editor.studio?.getWayToPanel(tab?.dataset.sidebarName) ?? tab);
    }
    if (tool) {
      const button = document.querySelector(
        `#edit-tools [data-tool="${CSS.escape(tool)}"]`
      );
      // A tool inside a collapsed group: point at the group.
      return button && !button.offsetWidth ? button.closest(".multi-tool") : button;
    }
    return document.querySelector(selector);
  }

  _placeRing() {
    const rect =
      this.step.target && this._findTarget(this.step.target)?.getBoundingClientRect();
    this.ring.hidden = !rect?.width || !rect.height;
    if (!this.ring.hidden) {
      Object.assign(this.ring.style, {
        left: `${rect.left - RING_PADDING}px`,
        top: `${rect.top - RING_PADDING}px`,
        width: `${rect.width + 2 * RING_PADDING}px`,
        height: `${rect.height + 2 * RING_PADDING}px`,
      });
    }
  }

  _focusCanvas() {
    this.editor.canvasController.canvas.focus();
  }

  // ------------------------------------------------------------ rendering

  _render(count, body, buttons) {
    const header = html.div({ class: "mini-tutorial-header" }, [
      html.span({ class: "mini-tutorial-title" }, [this.title]),
      html.span({ class: "mini-tutorial-count" }, [count]),
      html.button(
        {
          "class": "close",
          "aria-label": translateText("Close the tutorial"),
          "title": translateText("Close. The tutorial resumes here next time."),
          "onclick": () => {
            this.close();
            this._focusCanvas();
          },
        },
        ["✕"]
      ),
    ]);
    header.addEventListener("pointerdown", (event) => this._drag(event, header));
    this.element.replaceChildren(
      header,
      html.div({ "aria-live": "polite", "style": "display: grid; gap: 0.4em" }, body),
      html.div({ class: "mini-tutorial-buttons" }, buttons)
    );
  }

  _renderStep() {
    const { steps } = this.tutorial;
    this.doneElement = html.createDomElement("p", { class: "mini-tutorial-done" });
    const isLast = this.stepIndex + 1 === steps.length;
    this._render(
      translateText("%0 of %1", this.stepIndex + 1, steps.length),
      [
        paragraph("mini-tutorial-text", this.step.text),
        ...(this.step.tip
          ? [paragraph("mini-tutorial-tip", translateText("Tip: %0", this.step.tip))]
          : []),
        this.doneElement,
      ],
      [
        ...(this.stepIndex > 0
          ? [button(translateText("Back"), () => this._back())]
          : []),
        html.span({ class: "spacer" }),
        button(
          isLast ? translateText("Finish") : translateText("Next"),
          () => this._next(),
          true
        ),
      ]
    );
  }

  _renderFinished() {
    this._render(
      translateText("Finished"),
      [
        paragraph(
          "mini-tutorial-text",
          translateText("Well done. %0", this.tutorial.goal)
        ),
      ],
      [
        button(translateText("Start again"), () => this.start(this.featureId)),
        html.span({ class: "spacer" }),
        button(translateText("More tutorials"), () => this._openGuide(), true),
      ]
    );
  }

  _renderMissing() {
    this._render(
      "",
      [
        paragraph(
          "mini-tutorial-text",
          translateText(
            "This feature is a plug-in, and it is switched off or not installed."
          )
        ),
        paragraph(
          "mini-tutorial-tip",
          translateText(
            "Switch it on in Fontra › Plugin Manager, reload this page, and start the tutorial again."
          )
        ),
      ],
      [
        html.span({ class: "spacer" }),
        button(translateText("Close"), () => this.close(), true),
      ]
    );
  }

  _openGuide() {
    this.close();
    window.open("/featureguide.html#tutorials", "fontra.featureguide");
  }

  _drag(event, header) {
    if (event.button !== 0 || event.target.closest("button")) {
      return;
    }
    const rect = this.element.getBoundingClientRect();
    const dx = event.clientX - rect.left;
    const dy = event.clientY - rect.top;
    const move = (event) => {
      const left = Math.max(0, Math.min(event.clientX - dx, innerWidth - rect.width));
      const top = Math.max(0, Math.min(event.clientY - dy, innerHeight - rect.height));
      Object.assign(this.element.style, {
        left: `${left}px`,
        top: `${top}px`,
        bottom: "auto",
        transform: "none",
      });
    };
    header.setPointerCapture(event.pointerId);
    header.addEventListener("pointermove", move);
    header.addEventListener(
      "lostpointercapture",
      () => header.removeEventListener("pointermove", move),
      { once: true }
    );
  }
}

function paragraph(className, text) {
  return html.createDomElement("p", { class: className }, [text]);
}

function button(label, onclick, primary = false) {
  return html.button({ class: primary ? "primary" : "", onclick }, [label]);
}
