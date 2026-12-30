// panel-feature-code — the code of the OpenType features, next to the letters it is for.
// The editor itself is shared with the OpenType Features page of Font Info.

import { translate } from "@fontra/core/localization.js";
import * as html from "@fontra/core/html-utils.js";
import { FeatureCodeEditor } from "@fontra/web-components/feature-code-editor.js";
import { openCourseLesson } from "./feature-course.js";
import Panel from "./panel.js";

export default class FeatureCodePanel extends Panel {
  identifier = "feature-code";
  iconPath = "/images/panel-feature-code.svg";

  static styles = `
    .panel { min-height: 22em; }
    .container { flex: 1; min-height: 0; }
    .status:empty { display: none; }
    .status { padding: 0.6em 1em; color: var(--ui-warning-color); }
    feature-code-editor { --feature-code-header-padding: 0.4em 1em 0.6em; }
  `;

  getContentElement() {
    return html.div({ class: "panel" }, [
      html.div({ class: "panel-section panel-title" }, [
        translate("sidebar.feature-code"),
      ]),
      html.div({ class: "container", id: "container" }),
      html.div({ class: "status", id: "status", role: "status" }),
    ]);
  }

  // The editor is made when somebody wants to see it
  async getCodeEditor() {
    this._codeEditor ??= this._makeCodeEditor();
    return await this._codeEditor;
  }

  async _makeCodeEditor() {
    await this.fontController.ensureInitialized;
    const codeEditor = new FeatureCodeEditor({
      fontController: this.fontController,
      shaperController: this.editorController.sceneController.shaperController,
      onLesson: (lessonId) => {
        const isOpened = openCourseLesson(this.editorController, lessonId);
        this.contentElement.querySelector("#status").textContent = isOpened
          ? ""
          : translate("feature-builder.no-course");
      },
    });
    this.contentElement.querySelector("#container").append(codeEditor);
    await codeEditor.setup();
    return codeEditor;
  }

  // Write what was typed just now, before something else changes the code
  async flush() {
    await (await this._codeEditor)?.flush();
  }

  async goToFeature(tag) {
    const codeEditor = await this.getCodeEditor();
    await codeEditor.reload();
    if (tag) {
      codeEditor.goToFeature(tag);
    } else {
      codeEditor.focus();
    }
  }

  async toggle(on, focus) {
    if (on) {
      const codeEditor = await this.getCodeEditor();
      codeEditor.editorView.requestMeasure();
      if (focus) {
        codeEditor.focus();
      }
    }
  }
}

customElements.define("panel-feature-code", FeatureCodePanel);
