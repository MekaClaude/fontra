import { applicationSettingsController } from "@fontra/core/application-settings.js";
import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { ShaperController } from "@fontra/core/shaper-controller.js";
import { FeatureCodeEditor } from "@fontra/web-components/feature-code-editor.js";
import { BaseInfoPanel } from "./panel-base.js";

html.addStyleSheet(`
#opentype-feature-code-panel {
  height: 100%;
}

.font-info-opentype-feature-code-container {
  background-color: var(--ui-element-background-color);
  border-radius: var(--ui-radius-l);
  overflow: hidden;
}
`);

export class OpenTypeFeatureCodePanel extends BaseInfoPanel {
  static title = "opentype-feature-code.title";
  static id = "opentype-feature-code-panel";
  static fontAttributes = ["features", "glyphMap", "conditionalSubstitutions"];

  // This is called again for every change that comes from another window. The code
  // editor takes over changed code by itself, and keeps the cursor and the undo steps.
  async setupUI() {
    if (this.codeEditor) {
      await this.codeEditor.checkCode();
      return;
    }

    const codeEditor = new FeatureCodeEditor({
      fontController: this.fontController,
      shaperController: new ShaperController(
        this.fontController,
        applicationSettingsController
      ),
      heading: translate("opentype-feature-code.title"),
    });
    this.codeEditor = codeEditor;

    this.panelElement.innerHTML = "";
    this.panelElement.appendChild(
      html.div({ class: "font-info-opentype-feature-code-container" }, [codeEditor])
    );
    this.isReady = codeEditor.setup();
    await this.isReady;
    codeEditor.focus();

    this.navigateToURLData(this._initialURLData);
  }

  async setURLData(urlData) {
    if (!this.codeEditor?.editorView) {
      this._initialURLData = urlData;
    } else {
      this.navigateToURLData(urlData);
    }
  }

  navigateToURLData(urlData) {
    if (!urlData) {
      return;
    }

    const match = urlData.match(
      /^(?<type>L|C)(?<N>\d+)((-(?<M>\d+))|(:(?<COL>\d+)))?$/
    );

    if (!match) {
      return;
    }

    const lineNumbers = match.groups.type == "L";
    let N = parseInt(match.groups.N);
    let M = match.groups.M ? parseInt(match.groups.M) : undefined;
    const COL = match.groups.COL ? parseInt(match.groups.COL) : 0;

    if (lineNumbers) {
      const doc = this.codeEditor.editorView.state.doc;
      if (N <= doc.lines) {
        const lineN = doc.line(N);
        const lineM = M >= N ? doc.line(Math.min(M, doc.lines)) : undefined;
        N = Math.min(lineN.from + COL, doc.length);
        M = Math.min((lineM ? lineM.to : lineN.to) + 1, doc.length);
      } else {
        N = doc.length;
        M = undefined;
      }
    }

    this.codeEditor.goToSpan(N, M);
  }

  getUndoRedoLabel(isRedo) {
    return isRedo ? "action.redo" : "action.undo";
  }

  canUndoRedo(isRedo) {
    return this.codeEditor.canUndoRedo(isRedo);
  }

  async doUndoRedo(isRedo) {
    this.codeEditor.doUndoRedo(isRedo);
  }

  visibilityChanged(onOff) {
    super.visibilityChanged(onOff);
    if (onOff) {
      this.codeEditor?.focus();
    }
  }

  zoomIn() {
    this.codeEditor.doZoom(1);
  }

  canZoomIn() {
    return true;
  }

  zoomOut() {
    this.codeEditor.doZoom(-1);
  }

  canZoomOut() {
    return this.codeEditor.canZoomOut();
  }
}
