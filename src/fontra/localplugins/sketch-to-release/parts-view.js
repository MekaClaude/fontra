// parts-view.js — draws the Key parts tab from what parts.js has measured.

import { analyseHarmony } from "./parts.js";
import { translate } from "./texts.js";

const round = Math.round;

/** The leading letter, with the measured part marked on it. */
export function partPicture(glyph, line) {
  const points = glyph.contours.flat();
  const xs = points.map(([x]) => x).concat(line[0], line[2]);
  const ys = points.map(([, y]) => y).concat(line[1], line[3]);
  const [x1, x2] = [Math.min(...xs), Math.max(...xs)];
  const [y1, y2] = [Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x2 - x1, y2 - y1, 1);
  const pad = size * 0.08;
  const outline = glyph.contours
    .map(
      (c) => `M${c.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join("L")}Z`
    )
    .join("");
  const box = [x1 - pad, -y2 - pad, x2 - x1 + 2 * pad, y2 - y1 + 2 * pad];
  return (
    `<svg viewBox="${box.map((n) => n.toFixed(1)).join(" ")}" aria-hidden="true">` +
    `<path d="${outline}" fill="currentColor" fill-opacity=".35"/>` +
    `<line x1="${line[0].toFixed(1)}" y1="${(-line[1]).toFixed(1)}" ` +
    `x2="${line[2].toFixed(1)}" y2="${(-line[3]).toFixed(1)}" ` +
    `style="stroke: var(--accent-color)" stroke-width="${(size * 0.045).toFixed(1)}"/></svg>`
  );
}

export function driftText({ part }, member) {
  const amount = Math.max(1, round(Math.abs(member.difference)));
  return `${member.letter} is ${amount} ${part.words[member.difference > 0 ? 0 : 1]}`;
}

const STATUS = {
  pass: translate("Shared"),
  look: translate("Look"),
  alone: translate("Alone"),
  missing: translate("Not drawn"),
};

function partCard(entry, source, { el, btn, showText }) {
  const { part, leader, members, drifting, status } = entry;
  if (status === "missing") {
    return el(
      "p",
      { class: "soft" },
      translate("%0: draw the %1 to find it.", part.title, part.letters[0][0])
    );
  }
  const picture = el("div", { class: "picture" });
  picture.innerHTML = partPicture(source.chars[leader.letter], leader.line);
  const sharing = members.filter((m) => m !== members[0] && !m.drifts);
  return el(
    "div",
    { class: "part" },
    picture,
    el(
      "div",
      { class: "t" },
      el("b", {}, part.title),
      el(
        "div",
        { class: `check ${status}` },
        el("span", { class: "m" }, STATUS[status]),
        el(
          "span",
          {},
          translate("%0 units, from the %1", round(leader.value), leader.letter)
        )
      ),
      el("p", { class: "soft" }, part.why),
      sharing.length
        ? el("p", {}, translate("Shared by %0", sharing.map((m) => m.letter).join(" ")))
        : null,
      drifting.length
        ? el(
            "p",
            {},
            translate(
              "Drifting: %0",
              drifting.map((m) => driftText(entry, m)).join(", ")
            )
          )
        : null,
      btn(translate("Show in the editor"), () =>
        showText(members.map((m) => m.letter).join(""))
      )
    )
  );
}

function harmonyRows(parts, { el }) {
  return analyseHarmony(parts).map((relation) =>
    el(
      "div",
      { class: `check ${relation.status}` },
      el(
        "span",
        { class: "m" },
        relation.status === "pass" ? translate("Usual") : translate("Look")
      ),
      el(
        "span",
        {},
        `${relation.label}: ${round(relation.ratio * 100)}%`,
        el("small", {}, relation.advice)
      )
    )
  );
}

// One column for each source: how the leading parts change over the family.
function familyTable(analyses, { el }) {
  const ids = analyses[0].parts
    .map((entry) => entry.part)
    .filter((part) =>
      analyses.some(({ parts }) => parts.find((p) => p.part.id === part.id)?.leader)
    );
  return el(
    "div",
    { class: "scroll" },
    el(
      "table",
      {},
      el(
        "tr",
        {},
        el("th", {}, translate("Part")),
        ...analyses.map(({ source }) => el("th", {}, source.name))
      ),
      ...ids.map((part) =>
        el(
          "tr",
          {},
          el("th", {}, part.title),
          ...analyses.map(({ parts }) => {
            const entry = parts.find((p) => p.part.id === part.id);
            return el("td", {}, entry?.leader ? String(round(entry.value)) : "–");
          })
        )
      )
    )
  );
}

/**
 * The whole tab. `analyses` is one { source, parts } for each source;
 * `current` is the one shown in detail.
 */
export function renderParts(analyses, current, tools) {
  const { el, btn, choose, openLesson } = tools;
  const intro = [
    el("h2", {}, translate("Key parts")),
    el(
      "p",
      {},
      translate(
        "Every typeface is built from a few parts that come back in letter after letter. Find them, decide them once, and the whole family belongs together."
      )
    ),
    el(
      "p",
      { class: "soft" },
      translate(
        "The first letter of each part leads and the others are compared with it. A drift may be a mistake or a decision. Your eyes have the last word."
      )
    ),
  ];
  const { source, parts } = current;
  if (parts.every((entry) => entry.status === "missing")) {
    return [
      ...intro,
      el("p", { class: "notice" }, translate("Draw an n and an o to begin.")),
    ];
  }

  let picker = null;
  if (analyses.length > 1) {
    const select = el(
      "select",
      {},
      ...analyses.map((a, index) =>
        el("option", { value: String(index) }, a.source.name)
      )
    );
    select.value = String(analyses.indexOf(current));
    select.addEventListener("change", () => choose(Number(select.value)));
    picker = el(
      "label",
      { class: "field" },
      el("span", {}, translate("Show the parts of")),
      select
    );
  }

  const drifting = parts.filter((entry) => entry.status === "look").length;
  const compared = parts.filter((entry) => entry.members.length > 1).length;
  const harmony = harmonyRows(parts, tools);
  const group = (name) => {
    const entries = parts.filter((entry) => entry.part.group === name);
    return entries.every((entry) => entry.status === "missing")
      ? [
          el(
            "p",
            { class: "soft" },
            translate("No letters of this kind are drawn yet.")
          ),
        ]
      : entries.map((entry) => partCard(entry, source, tools));
  };

  return [
    ...intro,
    picker,
    compared
      ? el(
          "p",
          {},
          el(
            "b",
            {},
            translate(
              "%0 of %1 parts are shared by all their letters.",
              compared - drifting,
              compared
            )
          )
        )
      : null,
    harmony.length ? el("h3", {}, translate("How the parts relate")) : null,
    ...harmony,
    analyses.length > 1 ? el("h3", {}, translate("Across the family")) : null,
    analyses.length > 1
      ? el(
          "p",
          { class: "soft" },
          translate(
            "The parts should grow together from one weight to the next. A part that jumps, or stays behind, is where a family falls apart."
          )
        )
      : null,
    analyses.length > 1 ? familyTable(analyses, tools) : null,
    el("h3", {}, translate("Lowercase")),
    ...group("lowercase"),
    el("h3", {}, translate("Capitals")),
    ...group("capitals"),
    el("h3", {}, translate("Draw a part once")),
    el(
      "p",
      {},
      translate(
        "A part that comes back in many letters can be one drawing with sliders of its own. Change the drawing, and every letter that uses it follows."
      )
    ),
    btn(translate("Learn about variable components"), openLesson),
  ];
}
