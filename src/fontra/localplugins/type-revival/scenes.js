// scenes.js — what a lesson shows, and the exercises that are done on a page.
// Every function gets the tools { el, btn, tr, page } and returns an element.
// page(file) resolves to one of the pages of the course.

import { L } from "./i18n.js";
import { isRightChoice, isRightNumber, readNumber } from "./course.js";
import { ALPHABETS, DATE_LINE, TEXT_PAGE, findLetter } from "./data/samples.js";
import { cut, inkMask } from "./picture.js";
import { baselineAt, inkRuns } from "./scan.js";

const [FIRST, SECOND] = ALPHABETS;

/** Fill a box once the page is there, or say that it is not. */
function whenReady({ el, tr, page }, file, fill) {
  const box = el("div", { class: "scene" });
  page(file).then(
    (loaded) => box.replaceChildren(...fill(loaded)),
    (error) => {
      console.error("Type Revival: could not open a page.", error);
      box.replaceChildren(
        el(
          "p",
          { class: "problem" },
          tr(L("The picture could not be opened.", "L'image n'a pas pu s'ouvrir."))
        )
      );
    }
  );
  return box;
}

/** A shape of ink that has the colour of the text, or of a class. */
function shape(el, page, level, box, className = "") {
  const element = el("div", { class: `ink ${className}` });
  element.style.aspectRatio = `${box.xMax - box.xMin} / ${box.yMax - box.yMin}`;
  element.style.maskImage = `url(${inkMask(page, level, box)})`;
  return element;
}

const boxOf = ([xMin, yMin, xMax, yMax]) => ({ xMin, yMin, xMax, yMax });

const grown = (box, margin) => ({
  xMin: box.xMin - margin,
  yMin: box.yMin - margin,
  xMax: box.xMax + margin,
  yMax: box.yMax + margin,
});

const SHEETS = {
  first: {
    file: FIRST.file,
    box: { xMin: 30, yMin: 20, xMax: 3370, yMax: 620 },
    alt: L(
      "Two lines of type: the capitals A to Z, then the lowercase a to z with a long s, and an ampersand.",
      "Deux lignes de caractères : les capitales de A à Z, puis les bas de casse de a à z avec un s long, et une esperluette."
    ),
  },
  date: {
    file: DATE_LINE.file,
    box: { xMin: 0, yMin: 0, xMax: DATE_LINE.width, yMax: DATE_LINE.height },
    alt: L(
      "A line of small type that ends in 1734.",
      "Une ligne en petit corps qui se termine par 1734."
    ),
  },
  text: {
    file: TEXT_PAGE.file,
    box: { xMin: 0, yMin: 0, xMax: TEXT_PAGE.width, yMax: TEXT_PAGE.height },
    alt: L(
      "Latin text set in a large roman.",
      "Un texte latin composé en romain de grand corps."
    ),
  },
};

function sheet(tools, { which }) {
  const { el, btn, tr } = tools;
  const { file, box, alt } = SHEETS[which];
  return whenReady(tools, file, (page) => {
    const picture = cut(page, box);
    picture.role = "img";
    picture.ariaLabel = tr(alt);
    const frame = el("div", { class: "sheet", tabIndex: 0 }, picture);
    const zoom = btn(tr(L("Enlarge", "Agrandir")), () => {
      const large = frame.classList.toggle("large");
      picture.style.width = large ? `${Math.max(box.xMax - box.xMin, 1200)}px` : "";
      zoom.textContent = tr(
        large ? L("Show all of it", "Tout afficher") : L("Enlarge", "Agrandir")
      );
    });
    return [frame, el("div", { class: "row" }, zoom)];
  });
}

function slider({ el }, label, attributes, show, onInput) {
  const output = el("output", {}, show(attributes.value));
  const input = el("input", {
    type: "range",
    ...attributes,
    oninput: () => {
      output.textContent = show(Number(input.value));
      onInput(Number(input.value));
    },
  });
  return el("label", { class: "slider" }, el("span", {}, label), input, output);
}

/** How wide the left stem of the n is, halfway up, at one ink level. */
export function stemOf(page, level) {
  const { box, line } = findLetter(FIRST, "n");
  const y = baselineAt(line, box.xMin) - FIRST.xHeight * 0.4;
  const [stem] = inkRuns(page, level, y, box.xMin - 8, box.xMax + 8);
  return stem ? stem[1] - stem[0] : 0;
}

function ink(tools) {
  const { el, tr } = tools;
  return whenReady(tools, FIRST.file, (page) => {
    const box = grown(findLetter(FIRST, "n").box, 8);
    const result = el("div", {});
    const facts = el("p", { role: "status" });
    const show = (level) => {
      const stem = stemOf(page, level);
      result.replaceChildren(shape(el, page, level, box));
      facts.textContent = tr(
        L(
          "Stem: %0 pixels, or %1% of the x-height.",
          "Fût : %0 pixels, soit %1 % de la hauteur d'x."
        ),
        tr.number(stem),
        Math.round((stem / FIRST.xHeight) * 100)
      );
    };
    show(page.level);
    return [
      el(
        "div",
        { class: "pair" },
        el(
          "figure",
          {},
          cut(page, box),
          el("figcaption", {}, tr(L("The scan", "Le scan")))
        ),
        el(
          "figure",
          {},
          result,
          el("figcaption", {}, tr(L("What counts as ink", "Ce qui compte comme encre")))
        )
      ),
      slider(
        tools,
        tr(L("Ink level", "Seuil")),
        { min: 90, max: 205, value: page.level },
        String,
        show
      ),
      facts,
    ];
  });
}

const PRINTS = TEXT_PAGE.prints.a;
// All prints in a frame of the same size, standing on the same line.
const printBox = ([xMin, , , yMax]) => ({
  xMin: xMin - 3,
  yMin: yMax - 46,
  xMax: xMin + 41,
  yMax: yMax + 3,
});

function printButtons({ el, btn, tr }, page, onPress) {
  return PRINTS.map((print, index) =>
    el(
      "button",
      {
        type: "button",
        class: "print",
        ariaLabel: tr(L("Print %0", "Impression %0"), index + 1),
        onclick: () => onPress(index),
      },
      cut(page, printBox(print)),
      el("span", {}, String(index + 1))
    )
  );
}

function prints(tools) {
  const { el, tr } = tools;
  return whenReady(tools, TEXT_PAGE.file, (page) => {
    const used = new Set(PRINTS.keys());
    const stack = el("div", { class: "stack" });
    const facts = el("p", { role: "status" });
    const show = () => {
      buttons.forEach((button, i) => (button.ariaPressed = String(used.has(i))));
      stack.replaceChildren(
        ...[...used].map((index) => {
          const layer = shape(el, page, page.level, printBox(PRINTS[index]));
          layer.style.opacity = 1 / Math.max(1, used.size * 0.6);
          return layer;
        })
      );
      facts.textContent = tr(
        L(
          "%0 of %1 prints on top of each other. Where it is darkest, they agree.",
          "%0 impressions sur %1 superposées. Là où c'est le plus foncé, elles s'accordent."
        ),
        used.size,
        PRINTS.length
      );
    };
    const buttons = printButtons(tools, page, (index) => {
      if (!used.delete(index)) used.add(index);
      show();
    });
    show();
    return [el("div", { class: "row" }, ...buttons), stack, facts];
  });
}

function compare(tools) {
  const { el, btn, tr } = tools;
  return whenReady(tools, FIRST.file, (page) => {
    const view = el("div", { class: "pair" });
    const letters = [..."neagoJQR"];
    const show = (char) => {
      buttons.forEach(
        (button, i) => (button.ariaPressed = String(letters[i] === char))
      );
      const boxes = [FIRST, SECOND].map((alphabet) => {
        const { box, line } = findLetter(alphabet, char);
        return { box, base: baselineAt(line, box.xMin) };
      });
      // The same frame around the baseline for both, so that sizes compare.
      const above = Math.max(...boxes.map(({ box, base }) => base - box.yMin));
      const below = Math.max(...boxes.map(({ box, base }) => box.yMax - base));
      const width = Math.max(...boxes.map(({ box }) => box.xMax - box.xMin));
      const frames = boxes.map(({ box, base }) => ({
        xMin: box.xMin - 2,
        xMax: box.xMin + width + 2,
        yMin: Math.round(base - above) - 2,
        yMax: Math.round(base + below) + 2,
      }));
      const letter = (index, className) =>
        shape(el, page, page.level, frames[index], className);
      const figure = (caption, ...children) =>
        el("figure", {}, ...children, el("figcaption", {}, tr(caption)));
      view.replaceChildren(
        figure(FIRST.title, letter(0)),
        figure(SECOND.title, letter(1, "accent")),
        figure(
          L("Both, 1796 in colour", "Les deux, 1796 en couleur"),
          el("div", { class: "stack" }, letter(0), letter(1, "accent half"))
        )
      );
    };
    const buttons = letters.map((char) => btn(char, () => show(char)));
    show("n");
    return [el("div", { class: "row" }, ...buttons), view];
  });
}

function scale({ el, tr }) {
  const [d, p] = ["d", "p"].map((char) => {
    const { box, line } = findLetter(FIRST, char);
    const base = baselineAt(line, box.xMin);
    return { up: base - box.yMin, down: base - box.yMax };
  });
  const rows = [
    [L("x-height", "Hauteur d'x"), FIRST.xHeight],
    [L("Cap height", "Hauteur des capitales"), FIRST.capHeight],
    [L("Ascender (d)", "Ascendante (d)"), d.up],
    [L("Descender (p)", "Descendante (p)"), p.down],
  ].map(([label, pixels]) => ({ label, pixels, cell: el("td", {}) }));
  const factor = el("p", { role: "status" });
  const input = el("input", {
    type: "number",
    min: 100,
    max: 900,
    step: 10,
    value: 430,
  });
  const show = () => {
    const units = readNumber(input.value) / FIRST.xHeight;
    const isValid = units > 0;
    factor.textContent = isValid
      ? tr(
          L("Scale: 1 pixel is %0 units.", "Échelle : 1 pixel vaut %0 unités."),
          tr.number(units, 2)
        )
      : "";
    for (const { pixels, cell } of rows) {
      cell.textContent = isValid ? String(Math.round(pixels * units)) : "–";
    }
  };
  input.oninput = show;
  show();
  return el(
    "div",
    { class: "scene" },
    el(
      "label",
      { class: "row" },
      tr(L("x-height of my font, in units", "Hauteur d'x de ma police, en unités")),
      input
    ),
    factor,
    el(
      "table",
      {},
      el(
        "tr",
        {},
        el("th", {}),
        el("th", {}, "pixels"),
        el("th", {}, tr(L("units", "unités")))
      ),
      ...rows.map(({ label, pixels, cell }) =>
        el(
          "tr",
          {},
          el("th", {}, tr(label)),
          el("td", {}, String(Math.round(pixels))),
          cell
        )
      )
    )
  );
}

const SCENES = { sheet, ink, prints, compare, scale };

export const createScene = (tools, scene) => SCENES[scene.kind](tools, scene);

// --- exercises: they call done() once, and say what is right or not ---------

function printExercise(tools, exercise, { say }) {
  return whenReady(tools, TEXT_PAGE.file, (page) => {
    const buttons = printButtons(tools, page, (index) => {
      buttons.forEach((button, i) => (button.ariaPressed = String(i === index)));
      const isRight = index === exercise.answer;
      say(isRight, isRight ? exercise.right : exercise.wrong);
    });
    return [tools.el("div", { class: "row" }, ...buttons)];
  });
}

const checkLabel = L("Check", "Vérifier");

function numberExercise({ el, btn, tr }, exercise, { say }) {
  const input = el("input", {
    type: "text",
    inputMode: "decimal",
    ariaLabel: tr(L("Your answer", "Votre réponse")),
  });
  const check = () => {
    const isRight = isRightNumber(exercise, input.value);
    say(
      isRight,
      isRight
        ? L("Correct. This lesson is done.", "Oui. Cette leçon est terminée.")
        : L("Not yet. The hint may help.", "Pas encore. L'indice peut vous aider.")
    );
  };
  input.onkeydown = (event) => event.key === "Enter" && check();
  return el(
    "div",
    { class: "row" },
    input,
    btn(tr(checkLabel), check, { class: "primary" }),
    btn(tr(L("Hint", "Indice")), () => say(false, exercise.hint))
  );
}

function missingExercise({ el, btn, tr }, exercise, { say, clear }) {
  const chosen = new Set();
  const buttons = exercise.options.map((char) =>
    btn(
      char,
      () => {
        if (!chosen.delete(char)) chosen.add(char);
        buttons.forEach(
          (b, i) => (b.ariaPressed = String(chosen.has(exercise.options[i])))
        );
        clear();
      },
      { class: "char", ariaPressed: "false" }
    )
  );
  return el(
    "div",
    {},
    el("div", { class: "row" }, ...buttons),
    btn(
      tr(checkLabel),
      () => {
        const isRight = isRightChoice(exercise, [...chosen]);
        say(isRight, isRight ? exercise.right : exercise.wrong);
      },
      { class: "primary" }
    )
  );
}

const WORD = TEXT_PAGE.word.letters;
const WORD_GAPS = [WORD[1][0] - WORD[0][2], WORD[2][0] - WORD[1][2]];
const WORD_START = [10, -4];

/** How far each gap is from the printed one, in pixels of the page. */
export const spacingErrors = (gaps) => gaps.map((gap, i) => gap - WORD_GAPS[i]);

function spacingExercise(tools, exercise, { say, clear }) {
  const { el, btn, tr } = tools;
  return whenReady(tools, TEXT_PAGE.file, (page) => {
    const top = Math.min(...WORD.map(([, y]) => y)) - 1;
    const bottom = Math.max(...WORD.map(([, , , y]) => y)) + 1;
    const gaps = [...WORD_START];
    const wide = (pixels) => `calc(${pixels} * var(--px))`;
    const letters = WORD.map(([xMin, , xMax]) => {
      const letter = shape(el, page, page.level, boxOf([xMin, top, xMax, bottom]));
      letter.style.width = wide(xMax - xMin);
      return letter;
    });
    const place = () =>
      gaps.forEach((gap, i) => (letters[i + 1].style.marginLeft = wide(gap)));
    place();
    const gapSlider = (label, index) =>
      slider(
        tools,
        label,
        { min: -8, max: 16, value: gaps[index] },
        String,
        (value) => {
          gaps[index] = value;
          place();
          clear();
        }
      );
    const original = el("div", {});
    const check = () => {
      const errors = spacingErrors(gaps);
      const wrong = errors.findIndex((error) => Math.abs(error) > exercise.tolerance);
      if (wrong >= 0) {
        const pair = ["n o", "o s"][wrong];
        say(
          false,
          errors[wrong] > 0
            ? L(
                "Not yet. %0 still stands too far apart.",
                "Pas encore. L'écart %0 est trop large."
              )
            : L("Not yet. %0 is too tight.", "Pas encore. L'écart %0 est trop serré."),
          pair
        );
        return;
      }
      say(
        true,
        L(
          "Correct. Below is the word as Caslon's type set it. The serifs nearly touch.",
          "Oui. Voici le mot tel que le caractère de Caslon le compose. Les empattements se touchent presque."
        )
      );
      const picture = cut(
        page,
        boxOf([WORD[0][0] - 3, top - 3, WORD[2][2] + 3, bottom + 3])
      );
      picture.style.width = wide(picture.width);
      original.replaceChildren(picture);
    };
    return [
      el("div", { class: "word" }, ...letters),
      gapSlider("n – o", 0),
      gapSlider("o – s", 1),
      btn(tr(checkLabel), check, { class: "primary" }),
      original,
    ];
  });
}

const EXERCISES = {
  print: printExercise,
  number: numberExercise,
  missing: missingExercise,
  spacing: spacingExercise,
};

export const createExercise = (tools, exercise, answers) =>
  EXERCISES[exercise.kind](tools, exercise, answers);

export const KINDS = {
  scenes: Object.keys(SCENES),
  exercises: Object.keys(EXERCISES),
  sheets: Object.keys(SHEETS),
};
