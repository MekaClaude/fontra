// playground.js — code on top, the result under it. Compiles as you type.

import {
  choiceCount,
  explainMessage,
  featureTags,
  isMissingGlyph,
  missingGlyphs,
} from "./fea.js";
import { DEFAULT_ON } from "./lab.js";
import { translate } from "./texts.js";

const SVG = "http://www.w3.org/2000/svg";
const TYPING_DELAY = 250;

function svg(tag, attributes, ...children) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  element.append(...children);
  return element;
}

/** A shaped line as a picture. Swapped glyphs get the accent colour. */
export function drawLine(glyphs, font, label) {
  let x = 0;
  const shapes = [];
  for (const { drawing, swapped, xAdvance, xOffset, yOffset } of glyphs) {
    if (drawing?.d) {
      const path = svg("path", {
        d: drawing.d,
        ...(drawing.fill ? {} : { "stroke-width": drawing.stroke }),
        ...(drawing.transform ? { transform: drawing.transform } : {}),
      });
      shapes.push(
        svg(
          "g",
          {
            transform: `translate(${x + xOffset} ${yOffset})`,
            class: `${drawing.fill ? "fill" : "line"}${swapped ? " swapped" : ""}`,
          },
          path
        )
      );
    }
    x += xAdvance;
  }
  const height = font.ascender - font.descender;
  const pad = font.unitsPerEm * 0.12;
  const width = Math.max(x, font.unitsPerEm) + 2 * pad;
  return svg(
    "svg",
    {
      "viewBox": `${-pad} ${-font.ascender} ${width} ${height}`,
      "role": "img",
      "aria-label": label,
      "preserveAspectRatio": "xMinYMid meet",
    },
    svg("g", { transform: "scale(1 -1)" }, ...shapes)
  );
}

// "A −80" when the glyph is narrower than with the features off, and so on.
function glyphLabel(glyph, plain) {
  const width = plain ? glyph.xAdvance - plain.xAdvance : 0;
  const moved = plain
    ? [glyph.xOffset - plain.xOffset, glyph.yOffset - plain.yOffset]
    : [0, 0];
  const signed = (value) => (value > 0 ? `+${value}` : `−${-value}`);
  const notes = [
    width ? `width ${signed(width)}` : "",
    moved[0] || moved[1] ? `moved ${moved[0]}, ${moved[1]}` : "",
  ].filter(Boolean);
  return { text: [glyph.name, ...notes].join(" "), changed: notes.length > 0 };
}

/**
 * options: { el, btn, lab, font, code, text, on, language, languages, onCode }
 * Returns { element, getCode, setCode, setFont, ready }.
 */
export function createPlayground(options) {
  const { el, btn, lab } = options;
  let font = options.font;
  let settings = { ...options.on };
  let language = options.language || "";
  let compiled = null;
  let run = 0;
  let timer = null;

  const code = el("textarea", {
    class: "code",
    spellcheck: false,
    ariaLabel: translate("Feature code"),
    value: options.code,
    rows: Math.min(18, Math.max(5, options.code.split("\n").length + 1)),
  });
  const text = el("input", {
    type: "text",
    class: "sample",
    ariaLabel: translate("Text to try"),
    value: options.text,
  });
  const messages = el("div", { class: "messages", role: "status" });
  const chips = el("div", { class: "row" });
  const output = el("div", { class: "output" });

  const activeTags = () => featureTags(code.value);
  const isOn = (tag) => settings[tag] ?? (DEFAULT_ON.has(tag) ? 1 : 0);

  function drawChips() {
    const choices = choiceCount(code.value);
    const tags = activeTags().map((tag) => {
      const value = Number(isOn(tag));
      const chip = btn(
        value > 1 || (value && choices > 1) ? `${tag} ${value}` : tag,
        () => {
          settings[tag] = value >= choices ? 0 : value + 1;
          drawChips();
          shape();
        },
        {
          ariaPressed: String(value > 0),
          title: translate("Switch this feature on or off"),
        }
      );
      return chip;
    });
    const systems = [
      ...new Set(
        [...code.value.matchAll(/^\s*languagesystem\s+\S+\s+([A-Z]{3})\s*;/gm)].map(
          (match) => match[1]
        )
      ),
    ];
    let menu = null;
    if (systems.length) {
      menu = el(
        "select",
        { ariaLabel: translate("Language of the text") },
        el("option", { value: "" }, translate("Language: none")),
        ...systems.map((tag) =>
          el("option", { value: tag }, translate("Language: %0", tag))
        )
      );
      if (!systems.includes(language)) language = "";
      menu.value = language;
      menu.addEventListener("change", () => {
        language = menu.value;
        shape();
      });
    } else {
      language = "";
    }
    chips.replaceChildren(...tags, ...(menu ? [menu] : []));
  }

  function drawMessages() {
    // In a font that is still growing, missing glyphs are work to do and not
    // mistakes. Say so once, rather than once for each rule.
    const missing =
      font === options.font ? [] : missingGlyphs(compiled.messages, compiled.code);
    const others = missing.length
      ? compiled.messages.filter((message) => !isMissingGlyph(message))
      : compiled.messages;
    messages.replaceChildren(
      missing.length
        ? el(
            "p",
            { class: "problem warning" },
            translate(
              "Still to draw in your font: %0. The result appears here when they exist.",
              missing.join(", ")
            )
          )
        : "",
      ...others.slice(0, 4).map((message) => {
        const { line, text, hint, isError } = explainMessage(message, compiled.code);
        return el(
          "p",
          { class: isError ? "problem" : "problem warning" },
          el("b", {}, translate("Line %0: %1", line, text)),
          hint ? el("span", {}, ` ${hint}`) : null
        );
      })
    );
  }

  async function shape() {
    const current = ++run;
    if (!compiled?.shape) {
      output.classList.toggle("stale", !!compiled);
      return;
    }
    const tags = activeTags();
    const off = Object.fromEntries(tags.map((tag) => [tag, 0]));
    const wanted = Object.fromEntries(tags.map((tag) => [tag, isOn(tag)]));
    const usedFont = font;
    const [before, after] = [
      await compiled.shape(text.value, off),
      await compiled.shape(text.value, wanted, language),
    ];
    if (current !== run) return;
    output.classList.remove("stale");
    const sameGlyphs =
      before.map((g) => g.name).join() === after.map((g) => g.name).join();
    const row = (title, glyphs) =>
      el(
        "div",
        { class: "result" },
        el("small", {}, title),
        drawLine(glyphs, usedFont, `${title}: ${glyphs.map((g) => g.name).join(", ")}`)
      );
    const missing = after.filter((glyph) => glyph.name === ".notdef").length;
    output.replaceChildren(
      row(translate("Features off"), before),
      row(translate("With your settings"), after),
      el(
        "div",
        { class: "glyphs" },
        ...after.map((glyph, index) => {
          const label = glyphLabel(glyph, sameGlyphs ? before[index] : null);
          return el(
            "code",
            { class: glyph.swapped || label.changed ? "changed" : "" },
            label.text
          );
        })
      ),
      missing
        ? el(
            "p",
            { class: "soft" },
            translate("%0 has no glyph for some of this text.", usedFont.name)
          )
        : ""
    );
  }

  async function compile() {
    const source = code.value;
    drawChips();
    try {
      const result = await lab.compile(font, source);
      if (source !== code.value) return; // newer code is on its way
      compiled = { ...result, code: source };
    } catch (error) {
      console.error("OpenType Features: could not compile the code.", error);
      compiled = {
        code: source,
        shape: null,
        messages: [{ text: error.message || String(error), span: [0, 0] }],
      };
    }
    drawMessages();
    await shape();
  }

  code.addEventListener("input", () => {
    options.onCode?.(code.value);
    clearTimeout(timer);
    timer = setTimeout(compile, TYPING_DELAY);
  });
  // Tab indents, and Escape first gives Tab back its usual meaning.
  let trapTab = true;
  code.addEventListener("keydown", (event) => {
    if (event.key === "Escape") trapTab = false;
    if (event.key === "Tab" && !event.shiftKey && trapTab) {
      event.preventDefault();
      code.setRangeText("  ", code.selectionStart, code.selectionEnd, "end");
      code.dispatchEvent(new Event("input"));
    }
  });
  code.addEventListener("focus", () => (trapTab = true));
  text.addEventListener("input", () => shape());
  // The editor listens for single-key shortcuts; typing here is only typing.
  for (const field of [code, text]) {
    for (const type of ["keydown", "keyup", "copy", "cut", "paste"]) {
      field.addEventListener(type, (event) => event.stopPropagation());
    }
  }

  const element = el(
    "div",
    { class: "playground" },
    code,
    messages,
    chips,
    text,
    output
  );
  return {
    element,
    ready: compile(),
    getCode: () => code.value,
    setCode(value) {
      code.value = value;
      options.onCode?.(value);
      return compile();
    },
    setFont(newFont) {
      font = newFont;
      return compile();
    },
  };
}
