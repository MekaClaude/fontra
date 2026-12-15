import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { fetchJSON, throttleCalls } from "@fontra/core/utils.js";
import Panel from "./panel.js";

let _knowledgeBase = null;

async function loadKnowledgeBase() {
  if (!_knowledgeBase) {
    try {
      _knowledgeBase = await fetchJSON("/data/type-design-knowledge.json");
    } catch (e) {
      console.warn("Could not load type design knowledge base:", e);
      _knowledgeBase = {};
    }
  }
  return _knowledgeBase;
}

export default class ProAdvicePanel extends Panel {
  identifier = "pro-advice";
  inlineSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M176,68a12,12,0,1,1-12-12A12,12,0,0,1,176,68Zm64,12a8,8,0,0,1-3.56,6.66L216,100.28V120A104.11,104.11,0,0,1,112,224H24a16,16,0,0,1-12.49-26l.1-.12L96,96.63V76.89C96,43.47,122.79,16.16,155.71,16H156a60,60,0,0,1,57.21,41.86l23.23,15.48A8,8,0,0,1,240,80Zm-22.42,0L201.9,69.54a8,8,0,0,1-3.31-4.64A44,44,0,0,0,156,32h-.22C131.64,32.12,112,52.25,112,76.89V99.52a8,8,0,0,1-1.85,5.13L24,208h26.9l70.94-85.12a8,8,0,1,1,12.29,10.24L71.75,208H112a88.1,88.1,0,0,0,88-88V96a8,8,0,0,1,3.56-6.66Z"/></svg>`;

  static styles = `
    .pro-advice-container {
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 0.55em;
      overflow-y: auto;
      padding: 0.15em 0.1em 1em;
      font-size: 1em;
      line-height: 1.55;
      color: var(--foreground-color, inherit);
      overflow-wrap: break-word;
    }

    .pro-advice-header {
      margin: 0 0 0.25em;
      font-size: 1.08em;
      font-weight: 650;
      line-height: 1.3;
      padding-bottom: 0.4em;
      border-bottom: 1px solid var(--horizontal-rule-color, #8884);
    }

    .pro-advice-section {
      background: color-mix(in srgb, var(--ui-element-background-color, #8881) 88%, transparent);
      border: 1px solid var(--horizontal-rule-color, #8883);
      border-radius: 8px;
      padding: 0.7em 0.8em;
    }

    .pro-advice-section-title {
      margin: 0 0 0.5em;
      font-size: 0.78em;
      font-weight: 700;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      opacity: 0.85;
    }

    /* Semantic lists: screen readers announce list structure. */
    .pro-advice-list {
      margin: 0;
      padding-left: 1.15em;
      display: grid;
      gap: 0.35em;
    }

    .pro-advice-list > li {
      margin: 0;
    }

    .pro-advice-list > li::marker {
      color: #4a86c8;
    }

    .pro-advice-warning {
      display: flex;
      gap: 0.45em;
      align-items: baseline;
      margin: 0.35em 0 0;
      padding: 0.35em 0.55em;
      border-left: 3px solid #c77c02;
      border-radius: 4px;
      background: color-mix(in srgb, #c77c02 12%, transparent);
    }

    .pro-advice-warning-icon {
      color: #c77c02;
      flex: none;
    }

    .pro-advice-phase {
      display: grid;
      gap: 0.3em;
    }

    .pro-advice-phase-badge-row {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.5em;
    }

    .pro-advice-phase-badge {
      display: inline-block;
      background: #2f6fb5;
      color: #fff;
      padding: 0.15em 0.6em;
      border-radius: 999px;
      font-size: 0.78em;
      font-weight: 700;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }

    .pro-advice-phase-name {
      font-weight: 650;
    }

    .pro-advice-phase-description {
      margin: 0;
      opacity: 0.85;
    }

    .pro-advice-related {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35em;
      margin-top: 0.2em;
    }

    .pro-advice-glyph-tag {
      border: 1px solid color-mix(in srgb, #4a86c8 60%, transparent);
      background: color-mix(in srgb, #4a86c8 14%, transparent);
      color: inherit;
      padding: 0.1em 0.55em;
      border-radius: 999px;
      font-size: 0.85em;
      font-weight: 550;
      cursor: default;
    }

    .pro-advice-glyph-tag.informed-by {
      border-color: var(--horizontal-rule-color, #8886);
      background: color-mix(in srgb, var(--ui-element-background-color, #888) 60%, transparent);
    }

    .pro-advice-correction-name {
      font-weight: 650;
    }

    .pro-advice-muted {
      opacity: 0.8;
      font-style: italic;
    }

    .pro-advice-empty {
      opacity: 0.7;
      padding-top: 1em;
      font-style: italic;
    }

    .pro-advice-term {
      border-bottom: 1px dotted currentColor;
      cursor: help;
    }

    @media (forced-colors: active) {
      .pro-advice-section,
      .pro-advice-warning {
        border: 1px solid ButtonText;
      }
    }
  `;

  constructor(editorController) {
    super(editorController);
    this.throttledUpdate = throttleCalls(() => this.update(), 200);
    this.sceneController = this.editorController.sceneController;
    this.knowledgeBase = null;

    this.sceneController.sceneSettingsController.addKeyListener(
      ["selectedGlyphName"],
      () => this.throttledUpdate()
    );
  }

  getContentElement() {
    return html.div({ class: "panel" }, [
      html.div(
        { class: "panel-section panel-section--flex panel-section--scrollable" },
        [
          html.div({ class: "pro-advice-container", id: "pro-advice-content" }, [
            html.createDomElement("h2", { class: "pro-advice-header" }, [
              translate("sidebar.pro-advice"),
            ]),
            html.div({ class: "pro-advice-empty" }, [
              translate("sidebar.pro-advice.select-glyph"),
            ]),
          ]),
        ]
      ),
    ]);
  }

  async update() {
    const container = this.contentElement.querySelector("#pro-advice-content");
    if (!container) return;

    const glyphName = this.sceneController.sceneSettings.selectedGlyphName;

    if (!glyphName) {
      container.innerHTML = "";
      container.appendChild(
        html.createDomElement("h2", { class: "pro-advice-header" }, [
          translate("sidebar.pro-advice"),
        ])
      );
      container.appendChild(
        html.div({ class: "pro-advice-empty" }, [
          translate("sidebar.pro-advice.select-glyph"),
        ])
      );
      return;
    }

    const kb = await loadKnowledgeBase();
    const glyphData = kb.glyphs?.[glyphName];
    const corrections = kb.opticalCorrections || {};
    const phases = kb.designOrder?.phases || [];
    const terms = kb.commonTerms || {};

    container.innerHTML = "";
    container.appendChild(
      html.createDomElement("h2", { class: "pro-advice-header" }, [
        `${translate("sidebar.pro-advice")}: “${glyphName}”`,
      ])
    );

    if (!glyphData) {
      container.appendChild(
        html.div({ class: "pro-advice-section" }, [
          html.div({ class: "pro-advice-muted" }, [
            translate("sidebar.pro-advice.no-specific-tips", glyphName),
          ]),
        ])
      );
      this._addSpacingSection(container, kb);
      return;
    }

    // Phase & Category
    const phase = phases.find((p) => p.phase === glyphData.phase);
    if (phase) {
      container.appendChild(
        html.div({ class: "pro-advice-section" }, [
          html.createDomElement("h3", { class: "pro-advice-section-title" }, [
            translate("sidebar.pro-advice.design-phase"),
          ]),
          html.div({ class: "pro-advice-phase" }, [
            html.div({ class: "pro-advice-phase-badge-row" }, [
              html.span({ class: "pro-advice-phase-badge" }, [
                translate("sidebar.pro-advice.phase", phase.phase),
              ]),
              html.span({ class: "pro-advice-phase-name" }, [phase.name]),
            ]),
            html.createDomElement(
              "p",
              { class: "pro-advice-phase-description" },
              [phase.description]
            ),
          ]),
        ])
      );
    }

    // Construction Tips
    if (glyphData.tips?.length) {
      const tipsSection = html.div({ class: "pro-advice-section" }, [
        html.createDomElement("h3", { class: "pro-advice-section-title" }, [
          translate("sidebar.pro-advice.construction-tips"),
        ]),
        html.createDomElement(
          "ul",
          { class: "pro-advice-list" },
          glyphData.tips.map((tip) => html.createDomElement("li", {}, [tip]))
        ),
      ]);
      container.appendChild(tipsSection);
    }

    // Common Mistakes
    if (glyphData.commonMistakes?.length) {
      const mistakesSection = html.div({ class: "pro-advice-section" }, [
        html.createDomElement("h3", { class: "pro-advice-section-title" }, [
          translate("sidebar.pro-advice.common-mistakes"),
        ]),
      ]);
      for (const mistake of glyphData.commonMistakes) {
        mistakesSection.appendChild(
          html.div({ class: "pro-advice-warning" }, [
            html.span({ class: "pro-advice-warning-icon", ariaHidden: "true" }, [
              "⚠",
            ]),
            html.span({}, [mistake]),
          ])
        );
      }
      container.appendChild(mistakesSection);
    }

    // Pro Tips
    if (glyphData.proTips?.length) {
      const proSection = html.div({ class: "pro-advice-section" }, [
        html.createDomElement("h3", { class: "pro-advice-section-title" }, [
          translate("sidebar.pro-advice.pro-tips"),
        ]),
        html.createDomElement(
          "ul",
          { class: "pro-advice-list" },
          glyphData.proTips.map((tip) => html.createDomElement("li", {}, [tip]))
        ),
      ]);
      container.appendChild(proSection);
    }

    // Suggestions
    if (glyphData.suggestions?.length) {
      const sugSection = html.div({ class: "pro-advice-section" }, [
        html.createDomElement("h3", { class: "pro-advice-section-title" }, [
          translate("sidebar.pro-advice.suggestions"),
        ]),
      ]);
      for (const sug of glyphData.suggestions) {
        sugSection.appendChild(
          html.div({ class: "pro-advice-warning" }, [
            html.span({ class: "pro-advice-warning-icon", ariaHidden: "true" }, [
              "→",
            ]),
            html.span({}, [sug]),
          ])
        );
      }
      container.appendChild(sugSection);
    }

    // Related Glyphs
    const informsOf = glyphData.informsDesignOf || [];
    const informsCapitals = glyphData.informsDesignOfCapitals || [];
    const informedBy = glyphData.informedBy || [];
    const allInforms = [...informsOf, ...informsCapitals];

    if (allInforms.length || informedBy.length) {
      const relSection = html.div({ class: "pro-advice-section" }, [
        html.createDomElement("h3", { class: "pro-advice-section-title" }, [
          translate("sidebar.pro-advice.letter-relationships"),
        ]),
      ]);

      if (allInforms.length) {
        relSection.appendChild(
          html.div({}, [translate("sidebar.pro-advice.this-letter-informs")])
        );
        const tagsDiv = html.div({ class: "pro-advice-related" });
        for (const g of allInforms) {
          tagsDiv.appendChild(html.span({ class: "pro-advice-glyph-tag" }, [g]));
        }
        relSection.appendChild(tagsDiv);
      }

      if (informedBy.length) {
        relSection.appendChild(
          html.div({ style: "margin-top: 0.4em" }, [
            translate("sidebar.pro-advice.informed-by"),
          ])
        );
        const tagsDiv = html.div({ class: "pro-advice-related" });
        for (const g of informedBy) {
          tagsDiv.appendChild(
            html.span({ class: "pro-advice-glyph-tag informed-by" }, [g])
          );
        }
        relSection.appendChild(tagsDiv);
      }

      container.appendChild(relSection);
    }

    // Reusable Components (single merged section: glyph components plus the
    // knowledge-base definitions, with the acceleration note).
    const reusableComponents =
      glyphData.components || glyphData.reusableComponents || [];
    if (reusableComponents.length) {
      const compSection = html.div({ class: "pro-advice-section" }, [
        html.createDomElement("h3", { class: "pro-advice-section-title" }, [
          translate("sidebar.pro-advice.reusable-components"),
        ]),
        html.createDomElement(
          "ul",
          { class: "pro-advice-list" },
          reusableComponents.map((comp) => {
            const definition = terms[comp] || (kb.components?.[comp] ?? "");
            return html.createDomElement("li", {}, [
              definition ? `${comp}: ${definition}` : comp,
            ]);
          })
        ),
        html.div({ class: "pro-advice-muted" }, [
          translate("sidebar.pro-advice.reuse-accelerates"),
        ]),
      ]);
      container.appendChild(compSection);
    }

    // Optical Corrections
    const correctionIds = glyphData.opticalCorrections || [];
    if (correctionIds.length) {
      const corrSection = html.div({ class: "pro-advice-section" }, [
        html.createDomElement("h3", { class: "pro-advice-section-title" }, [
          translate("sidebar.pro-advice.optical-corrections"),
        ]),
      ]);
      for (const corrId of correctionIds) {
        const corr = corrections[corrId];
        if (corr) {
          corrSection.appendChild(
            html.div({}, [
              html.span({ class: "pro-advice-correction-name" }, [corr.name]),
              `: ${corr.description}`,
            ])
          );
          if (corr.rule) {
            corrSection.appendChild(
              html.div({ class: "pro-advice-muted" }, [`↳ ${corr.rule}`])
            );
          }
        }
      }
      container.appendChild(corrSection);
    }
  }

  _addSpacingSection(container, kb) {
    const spacing = kb.spacingPrinciples;
    if (!spacing) return;

    const section = html.div({ class: "pro-advice-section" }, [
      html.createDomElement("h3", { class: "pro-advice-section-title" }, [
        translate("sidebar.pro-advice.spacing-fundamentals"),
      ]),
      html.createDomElement(
        "ul",
        { class: "pro-advice-list" },
        (spacing.fundamentals || [])
          .slice(0, 3)
          .map((principle) => html.createDomElement("li", {}, [principle]))
      ),
    ]);
    container.appendChild(section);
  }

  async toggle(on, focus) {
    if (on) {
      this.update();
    }
  }
}

customElements.define("panel-pro-advice", ProAdvicePanel);
