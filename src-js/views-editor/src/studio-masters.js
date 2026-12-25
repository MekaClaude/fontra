import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { scheduleCalls } from "@fontra/core/utils.ts";
import { addThemeListener, fillCanvas } from "./studio-canvas.js";

const MAX_BUTTONS = 6;
const SAMPLE_GLYPHS = ["n", "a", "H", "o"];
const SAMPLE_SIZE = { width: 26, height: 24 };

// A button for each font source (master), drawn with a letter of that source.
// With many sources it turns into a popup menu.
export class StudioMasters {
  constructor(editorController) {
    this.fontController = editorController.fontController;
    this.sceneController = editorController.sceneController;
    this.sceneSettingsController = editorController.sceneSettingsController;
    this.element = html.div({
      class: "studio-masters",
      role: "group",
      ariaLabel: translate("studio.masters"),
    });

    const update = scheduleCalls(() => this.update(), 50);
    this.fontController.ensureInitialized.then(() => {
      this.fontController.addChangeListener({ sources: null, axes: null }, update);
      for (const glyphName of SAMPLE_GLYPHS) {
        this.fontController.addGlyphChangeListener(glyphName, update);
      }
      this.sceneSettingsController.addKeyListener("fontLocationSourceMapped", () =>
        this.updateSelected()
      );
      addThemeListener(update);
      update();
    });
  }

  get selectedSource() {
    return this.fontController.fontSourcesInstancer.getSourceIdentifierForLocation(
      this.sceneSettingsController.model.fontLocationSourceMapped
    );
  }

  selectSource(sourceIdentifier) {
    this.sceneController.scrollAdjustBehavior = "pin-glyph";
    this.sceneSettingsController.model.fontLocationSourceMapped = {
      ...this.fontController.fontSourcesInstancer.defaultSourceLocation,
      ...this.fontController.sources[sourceIdentifier].location,
    };
  }

  async update() {
    const { sources } = this.fontController;
    const identifiers = this.fontController.getSortedSourceIdentifiers(true);
    this.items = [];

    if (identifiers.length < 2) {
      this.element.replaceChildren();
    } else if (identifiers.length > MAX_BUTTONS) {
      this.popup = html.select(
        {
          ariaLabel: translate("studio.masters"),
          onchange: () => this.popup.value && this.selectSource(this.popup.value),
        },
        [
          html.option({ value: "" }, ["–"]),
          ...identifiers.map((id) => html.option({ value: id }, [sources[id].name])),
        ]
      );
      this.element.replaceChildren(this.popup);
    } else {
      this.popup = null;
      this.items = identifiers.map((sourceIdentifier) => {
        // Until there is a sample, take no room: by default, a canvas is so large that
        // the tools would wrap, which would move what the user is looking at
        const canvas = html.createDomElement("canvas", { width: 0, height: 0 });
        const button = html.button(
          {
            type: "button",
            title: sources[sourceIdentifier].name,
            ariaLabel: sources[sourceIdentifier].name,
            onclick: () => this.selectSource(sourceIdentifier),
          },
          [canvas]
        );
        return { sourceIdentifier, canvas, button };
      });
      this.element.replaceChildren(...this.items.map(({ button }) => button));
    }
    this.updateSelected();
    await Promise.all(this.items.map((item) => this.drawSample(item)));
  }

  updateSelected() {
    const selectedSource = this.selectedSource;
    if (this.popup) {
      this.popup.value = selectedSource ?? "";
    }
    for (const { sourceIdentifier, button } of this.items ?? []) {
      button.ariaPressed = `${sourceIdentifier === selectedSource}`;
    }
  }

  async drawSample({ sourceIdentifier, canvas, button }) {
    const glyphName = SAMPLE_GLYPHS.find((name) => this.fontController.hasGlyph(name));
    const glyph =
      glyphName &&
      (await this.fontController.getGlyphInstance(glyphName, {
        ...this.fontController.fontSourcesInstancer.defaultSourceLocation,
        ...this.fontController.sources[sourceIdentifier]?.location,
      }));
    if (!glyph?.controlBounds) {
      button.textContent = this.fontController.sources[sourceIdentifier]?.name ?? "";
      return;
    }
    const { xMin, xMax, yMin, yMax } = glyph.controlBounds;
    const { width, height } = SAMPLE_SIZE;
    // The same scale for every master, so that they can be compared
    const scale = (height / this.fontController.unitsPerEm) * 1.15;
    fillCanvas(canvas, width, height, (context) => {
      context.translate(width / 2, height / 2);
      context.scale(scale, -scale);
      context.translate(-(xMin + xMax) / 2, -(yMin + yMax) / 2);
      context.fill(glyph.flattenedPath2d);
    });
  }
}
