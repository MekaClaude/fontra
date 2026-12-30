// bench.js — the light table: pick letters on a scanned page and put them
// behind the glyphs of the open font. The page is one that comes with the
// course, or a scan from the computer, which never leaves it.

import { L } from "./i18n.js";
import { readNumber } from "./course.js";
import { ALPHABETS, findLetter, lettersOf } from "./data/samples.js";
import { cutPlaced, openScan } from "./picture.js";
import { baselineAt, heightAbove, letterAt, lineThrough, placement } from "./scan.js";

export const START_LETTERS = [..."adhesion"];
const CAP_LETTERS = /^\p{Lu}$/u;
const SVG = "http://www.w3.org/2000/svg";

const svg = (tag, attributes) => {
  const element = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, value);
  return element;
};

/** The one light table of a panel. It keeps its page when it is drawn again. */
export class LightTable {
  /**
   * tools: { el, btn, tr, page, say }, getXHeight(): units,
   * place(items): puts them in the font, see placeLetters() in font-edit.js
   */
  constructor(tools, { getXHeight, place }) {
    Object.assign(this, tools);
    this.getXHeight = getXHeight;
    this.place = place;
    this.element = this.el("div", { class: "bench" });
    this.own = null;
    this.zoom = 1;
    this.units = null; // what was typed; otherwise the font decides
    this.useSample(ALPHABETS[0]);
  }

  // --- which page ------------------------------------------------------------

  useSample(alphabet) {
    const letters = Object.fromEntries(
      lettersOf(alphabet).map((char) => [char, findLetter(alphabet, char)])
    );
    this._use({
      id: alphabet.id,
      letters,
      xHeight: alphabet.xHeight,
      page: null,
      mode: "letter",
    });
    this.page(alphabet.file).then(
      (page) => {
        if (this.sheet.id !== alphabet.id) return;
        this.sheet.page = page;
        this.draw();
      },
      (error) => {
        console.error("Type Revival: could not open the page.", error);
        this.say(L("The picture could not be opened.", "L'image n'a pas pu s'ouvrir."));
      }
    );
  }

  _use(sheet) {
    this.sheet = sheet;
    this.zoom = 1;
    this.selected = new Set(START_LETTERS.filter((char) => sheet.letters[char]));
    this.pending = null;
    this.marker = null;
    this.draw();
  }

  async openFile(file) {
    if (!file) return;
    try {
      const page = await openScan(file);
      this.own = {
        id: "own",
        letters: {},
        xHeight: null,
        line: null,
        page,
        mode: "baseline",
      };
      this._use(this.own);
      if (page.shrunk) {
        this.say(
          L(
            "This scan is very large, so I made it smaller here. For more detail, open a part of the page.",
            "Ce scan est très grand : je l'ai réduit ici. Pour plus de détail, ouvrez une partie de la page."
          )
        );
      }
    } catch (error) {
      console.error("Type Revival: could not open the scan.", error);
      this.say(
        L(
          "This file could not be opened as a picture. Use a JPEG or PNG file.",
          "Ce fichier ne s'ouvre pas comme une image. Utilisez un fichier JPEG ou PNG."
        )
      );
    }
  }

  // --- pointing at the page --------------------------------------------------

  /** One click, or Enter on the marker, at a point of the page. */
  pointAt(point) {
    const { sheet } = this;
    this.pending = null;
    if (sheet.id !== "own") {
      const hit = Object.entries(sheet.letters).find(
        ([, { box }]) =>
          point.x >= box.xMin &&
          point.x <= box.xMax &&
          point.y >= box.yMin &&
          point.y <= box.yMax
      );
      if (hit) this.toggleLetter(hit[0]);
      return;
    }
    if (sheet.mode === "baseline") {
      if (!sheet.from) {
        sheet.from = point;
      } else {
        const line = lineThrough(sheet.from, point);
        sheet.from = null;
        if (!line || Math.abs(line.angle) > 0.35) {
          this.say(
            L(
              "Click two letters that stand further apart on the same line.",
              "Cliquez sous deux lettres plus éloignées de la même ligne."
            )
          );
        } else {
          sheet.line = line;
          sheet.mode = sheet.xHeight ? "letter" : "height";
        }
      }
    } else if (sheet.mode === "height") {
      const height = heightAbove(sheet.line, point);
      if (height < 8) {
        this.say(
          L(
            "Click above the baseline, on the flat top of an x.",
            "Cliquez au-dessus de la ligne de base, en haut d'un x."
          )
        );
      } else {
        sheet.xHeight = height;
        sheet.mode = "letter";
      }
    } else {
      const box = letterAt(
        sheet.page,
        sheet.page.level,
        sheet.line,
        sheet.xHeight,
        point.x,
        point.y
      );
      if (box) {
        this.pending = { box, line: sheet.line };
      } else {
        this.say(
          L(
            "There is no letter here. You can also drag a box around one.",
            "Il n'y a pas de lettre ici. Vous pouvez aussi tracer un cadre autour d'une lettre."
          )
        );
      }
    }
    this.draw();
  }

  boxAround(a, b) {
    this.pending = {
      box: {
        xMin: Math.min(a.x, b.x),
        yMin: Math.min(a.y, b.y),
        xMax: Math.max(a.x, b.x),
        yMax: Math.max(a.y, b.y),
      },
      line: this.sheet.line,
    };
    this.draw();
  }

  keepPending(text) {
    const [char] = [...text.trim().normalize("NFC")];
    if (!char || !this.pending) return;
    this.sheet.letters[char] = this.pending;
    this.selected.add(char);
    this.pending = null;
    this.draw();
    this.viewport?.focus();
  }

  toggleLetter(char) {
    if (!this.selected.delete(char)) this.selected.add(char);
    this.draw();
  }

  // --- into the font ---------------------------------------------------------

  xHeightUnits() {
    return this.units ?? this.getXHeight();
  }

  /** What placeLetters() needs for the chosen letters. */
  items(chars) {
    const { page, letters, xHeight } = this.sheet;
    const scale = this.xHeightUnits() / xHeight;
    const margin = Math.round(xHeight * 0.1);
    return chars.map((char) => {
      const { box, line } = letters[char];
      return {
        char,
        make: (left) => {
          const placed = placement(box, line, scale, left, margin);
          return { ...placed, dataURL: cutPlaced(page, placed, line.angle) };
        },
      };
    });
  }

  // --- drawing ---------------------------------------------------------------

  draw() {
    const { el, btn, tr, sheet } = this;
    const scroll = [this.viewport?.scrollLeft || 0, this.viewport?.scrollTop || 0];
    const input = el("input", {
      type: "file",
      accept: "image/*",
      hidden: true,
      onchange: () => this.openFile(input.files[0]),
    });
    const source = (id, label, use) =>
      btn(label, use, { ariaPressed: String(sheet.id === id) });
    this.element.replaceChildren(
      el("h3", {}, tr(L("1. Choose a page", "1. Choisir une page"))),
      el(
        "div",
        { class: "row" },
        ...ALPHABETS.map((alphabet) =>
          source(alphabet.id, tr(alphabet.title), () => this.useSample(alphabet))
        ),
        this.own
          ? source("own", tr(L("My scan", "Mon scan")), () => this._use(this.own))
          : null,
        btn(tr(L("Open a scan…", "Ouvrir un scan…")), () => input.click()),
        input
      ),
      el(
        "p",
        { class: "soft" },
        tr(
          L(
            "Your scan stays on this computer. It is closed when you close the font.",
            "Votre scan reste sur cet ordinateur. Il se ferme en même temps que la police."
          )
        )
      ),
      ...(sheet.page
        ? this._drawPage()
        : [
            el(
              "p",
              { class: "soft" },
              tr(L("Opening the page…", "Ouverture de la page…"))
            ),
          ])
    );
    if (this.viewport) [this.viewport.scrollLeft, this.viewport.scrollTop] = scroll;
    if (this.pending) {
      const question = this.element.querySelector(".pending");
      question.querySelector("input").focus({ preventScroll: true });
      question.scrollIntoView({ block: "nearest" });
    }
  }

  _drawPage() {
    const { el, btn, tr, sheet } = this;
    const isOwn = sheet.id === "own";
    const chars = Object.keys(sheet.letters);
    // The eight letters to start with spell a word. The others follow.
    const chosen = [...new Set([...START_LETTERS, ...chars])].filter(
      (char) => sheet.letters[char] && this.selected.has(char)
    );
    return [
      isOwn
        ? el(
            "h3",
            {},
            tr(
              L(
                "2. Measure it, then click the letters",
                "2. Mesurer, puis cliquer sur les lettres"
              )
            )
          )
        : null,
      isOwn ? this._drawModes() : null,
      this._drawViewport(),
      el(
        "div",
        { class: "row" },
        btn("−", () => this._setZoom(this.zoom / 1.6), {
          ariaLabel: tr(L("Zoom out", "Réduire")),
          disabled: this.zoom <= 1,
        }),
        btn("+", () => this._setZoom(this.zoom * 1.6), {
          ariaLabel: tr(L("Zoom in", "Agrandir")),
          disabled: this.zoom >= 16,
        }),
        this.zoom > 1
          ? btn(tr(L("Whole page", "Page entière")), () => this._setZoom(1))
          : null
      ),
      this.pending ? this._drawPending() : null,
      chars.length || !isOwn
        ? el(
            "h3",
            {},
            tr(
              isOwn
                ? L(
                    "3. Put them behind your glyphs",
                    "3. Les placer derrière vos glyphes"
                  )
                : L(
                    "2. Put letters behind your glyphs",
                    "2. Placer des lettres derrière vos glyphes"
                  )
            )
          )
        : null,
      ...(chars.length ? this._drawLetters(chars, chosen) : []),
    ].filter(Boolean);
  }

  _drawModes() {
    const { btn, el, tr, sheet } = this;
    const mode = (id, label, enabled) =>
      btn(
        tr(label),
        () => {
          sheet.mode = id;
          sheet.from = null;
          this.draw();
        },
        { ariaPressed: String(sheet.mode === id), disabled: !enabled }
      );
    const help = {
      baseline: sheet.from
        ? L(
            "Now click under a letter at the other end of the same line.",
            "Cliquez maintenant sous une lettre à l'autre bout de la même ligne."
          )
        : L(
            "Zoom in. Click where a flat letter such as n stands, near the start of a line. A second click at its end gives the baseline.",
            "Agrandissez. Cliquez au pied d'une lettre plate comme le n, au début d'une ligne. Un second clic, au bout, donne la ligne de base."
          ),
      height: L(
        "Click the flat top of an x. This sets the size for the whole page.",
        "Cliquez en haut d'un x, à plat. Cela règle l'échelle de toute la page."
      ),
      letter: L(
        "Click a letter, or drag a box around it. For another line of text, set its baseline first.",
        "Cliquez sur une lettre, ou tracez un cadre autour. Pour une autre ligne de texte, réglez d'abord sa ligne de base."
      ),
    }[sheet.mode];
    return el(
      "div",
      {},
      el(
        "div",
        { class: "row" },
        mode("baseline", L("Baseline", "Ligne de base"), true),
        mode("height", L("x-height", "Hauteur d'x"), sheet.line),
        mode("letter", L("Letters", "Lettres"), sheet.line && sheet.xHeight)
      ),
      el("p", { role: "status", class: "help" }, tr(help))
    );
  }

  _setZoom(zoom) {
    const view = this.viewport;
    // Keep the middle of the view where it is.
    const middle = [
      (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth,
      (view.scrollTop + view.clientHeight / 2) / view.scrollHeight,
    ];
    this.zoom = Math.min(16, Math.max(1, zoom));
    this.draw();
    const next = this.viewport;
    next.scrollLeft = middle[0] * next.scrollWidth - next.clientWidth / 2;
    next.scrollTop = middle[1] * next.scrollHeight - next.clientHeight / 2;
  }

  _drawViewport() {
    const { el, tr, sheet } = this;
    const { page } = sheet;
    this.overlay = svg("svg", { viewBox: `0 0 ${page.width} ${page.height}` });
    const table = el("div", { class: "table" }, page.canvas, this.overlay);
    table.style.width = `${this.zoom * 100}%`;
    const viewport = el(
      "div",
      {
        class: "viewport",
        tabIndex: 0,
        role: "application",
        ariaLabel: tr(
          L(
            "Scanned page. Move the marker with the arrow keys and press Enter to click.",
            "Page scannée. Déplacez le repère avec les flèches et appuyez sur Entrée pour cliquer."
          )
        ),
      },
      table
    );
    const pointOf = (event) => {
      const rect = table.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * page.width,
        y: ((event.clientY - rect.top) / rect.height) * page.height,
      };
    };
    let start = null;
    const canDrag = sheet.id === "own" && sheet.mode === "letter";
    table.onpointerdown = (event) => {
      if (event.button) return;
      start = {
        point: pointOf(event),
        x: event.clientX,
        y: event.clientY,
        dragged: false,
      };
      table.setPointerCapture(event.pointerId);
      event.preventDefault();
      viewport.focus({ preventScroll: true });
    };
    table.onpointermove = (event) => {
      if (!start || !canDrag) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5)
        start.dragged = true;
      if (start.dragged) this._drawOverlay({ from: start.point, to: pointOf(event) });
    };
    table.onpointercancel = () => (start = null);
    table.onpointerup = (event) => {
      if (!start) return;
      const { point, dragged } = start;
      start = null;
      this.marker = null;
      if (dragged) this.boxAround(point, pointOf(event));
      else this.pointAt(point);
    };
    viewport.onkeydown = (event) => {
      const move = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[event.key];
      if (move) {
        const step = (page.width / 400 / this.zoom) * (event.shiftKey ? 10 : 1);
        const from = this.marker || { x: page.width / 2, y: page.height / 2 };
        this.marker = {
          x: Math.min(page.width, Math.max(0, from.x + move[0] * step)),
          y: Math.min(page.height, Math.max(0, from.y + move[1] * step)),
        };
        this._drawOverlay();
      } else if (event.key === "Enter" && this.marker) {
        this.pointAt(this.marker);
        this.viewport.focus({ preventScroll: true });
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    this.viewport = viewport;
    this._drawOverlay();
    return viewport;
  }

  _drawOverlay(drag = null) {
    const { sheet, overlay } = this;
    const { width } = sheet.page;
    const frame = ({ xMin, yMin, xMax, yMax }, className) =>
      svg("rect", {
        x: xMin,
        y: yMin,
        width: xMax - xMin,
        height: yMax - yMin,
        class: className,
      });
    const level = (line, up, className) =>
      svg("line", {
        x1: 0,
        x2: width,
        y1: baselineAt(line, 0) - up,
        y2: baselineAt(line, width) - up,
        class: className,
      });
    const cross = ({ x, y }) => {
      const arm = width / 60 / this.zoom;
      return svg("path", {
        d: `M${x - arm} ${y}h${2 * arm}M${x} ${y - arm}v${2 * arm}`,
        class: "cross",
      });
    };
    overlay.replaceChildren(
      ...[
        sheet.line ? level(sheet.line, 0, "level") : null,
        sheet.line && sheet.xHeight
          ? level(sheet.line, sheet.xHeight, "level dashed")
          : null,
        ...Object.entries(sheet.letters).map(([char, { box }]) =>
          frame(box, this.selected.has(char) ? "box chosen" : "box")
        ),
        this.pending ? frame(this.pending.box, "box new") : null,
        sheet.from ? cross(sheet.from) : null,
        this.marker ? cross(this.marker) : null,
        drag
          ? frame(
              {
                xMin: Math.min(drag.from.x, drag.to.x),
                yMin: Math.min(drag.from.y, drag.to.y),
                xMax: Math.max(drag.from.x, drag.to.x),
                yMax: Math.max(drag.from.y, drag.to.y),
              },
              "box new"
            )
          : null,
      ].filter(Boolean)
    );
  }

  _drawPending() {
    const { el, btn, tr } = this;
    const input = el("input", {
      type: "text",
      class: "char",
      maxLength: 2,
      autocomplete: "off",
      onkeydown: (event) => event.key === "Enter" && this.keepPending(input.value),
    });
    return el(
      "div",
      { class: "row pending" },
      el(
        "label",
        {},
        tr(L("Which letter is this? ", "Quelle est cette lettre ? ")),
        input
      ),
      btn(tr(L("Keep", "Garder")), () => this.keepPending(input.value), {
        class: "primary",
      }),
      btn(tr(L("Cancel", "Annuler")), () => {
        this.pending = null;
        this.draw();
      })
    );
  }

  _drawLetters(chars, chosen) {
    const { el, btn, tr, sheet } = this;
    const select = (label, wanted) =>
      btn(tr(label), () => {
        this.selected = new Set(wanted.filter((char) => sheet.letters[char]));
        this.draw();
      });
    const units = el("input", {
      type: "number",
      min: 50,
      max: 2000,
      value: Math.round(this.xHeightUnits()),
      onchange: () => {
        const value = readNumber(units.value);
        this.units = value > 0 ? value : null;
        this.draw();
      },
    });
    const place = btn(
      chosen.length === 1
        ? tr(L("Place %0 behind my glyph", "Placer %0 derrière mon glyphe"), chosen[0])
        : tr(
            L(
              "Place %0 letters behind my glyphs",
              "Placer %0 lettres derrière mes glyphes"
            ),
            chosen.length
          ),
      () => this.place(this.items(chosen)),
      { class: "primary", disabled: !chosen.length }
    );
    return [
      el(
        "div",
        { class: "chars" },
        ...chars.map((char) =>
          btn(char, () => this.toggleLetter(char), {
            class: "char",
            ariaPressed: String(this.selected.has(char)),
          })
        )
      ),
      el(
        "div",
        { class: "row" },
        el("span", { class: "soft" }, tr(L("Choose:", "Choisir :"))),
        select(L("a d h e s i o n", "a d h e s i o n"), START_LETTERS),
        select(
          L("Lowercase", "Bas de casse"),
          chars.filter((char) => !CAP_LETTERS.test(char))
        ),
        select(
          L("Capitals", "Capitales"),
          chars.filter((char) => CAP_LETTERS.test(char))
        ),
        select(L("None", "Aucune"), [])
      ),
      el(
        "label",
        { class: "row" },
        tr(L("x-height in units", "Hauteur d'x en unités")),
        units
      ),
      el(
        "p",
        { class: "soft" },
        tr(
          L(
            "The number comes from your font. All letters get the same scale and stand on the baseline.",
            "La valeur vient de votre police. Toutes les lettres ont la même échelle et se posent sur la ligne de base."
          )
        )
      ),
      el("div", { class: "row" }, place),
      el(
        "p",
        { class: "soft" },
        tr(
          L(
            "Your outlines and widths stay as they are. Missing glyphs are added, empty except for the picture.",
            "Vos contours et vos chasses ne changent pas. Les glyphes absents sont créés, avec l'image seule."
          )
        )
      ),
    ];
  }
}
