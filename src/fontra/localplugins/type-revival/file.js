// file.js — the revival file: what is known about the source, and what the open
// font still needs. It reads a snapshot of the font and never changes it.

import { L } from "./i18n.js";

export const FIELDS = [
  {
    id: "original",
    label: L("Original typeface", "Caractère d'origine"),
    hint: L("Double Pica Roman", "Romain, corps Double Pica"),
  },
  {
    id: "maker",
    label: L("Punchcutter or foundry", "Graveur ou fonderie"),
    hint: L("William Caslon, London", "William Caslon, Londres"),
  },
  {
    id: "date",
    label: L("Dates, and where you found them", "Dates, et leur origine"),
    hint: L("Printed 1822. Cut before 1766.", "Imprimé en 1822. Gravé avant 1766."),
  },
  {
    id: "book",
    label: L(
      "Book or specimen, page, library, shelf mark",
      "Livre ou spécimen, page, bibliothèque, cote"
    ),
    long: true,
  },
  {
    id: "rights",
    label: L("Rights: design, scan, name", "Droits : dessin, image, nom"),
    long: true,
  },
  {
    id: "aim",
    label: L("My aim, and the use", "Mon intention, et l'usage"),
    long: true,
    hint: L(
      "Faithful, interpreted or inspired? For what?",
      "Fidèle, interprété ou inspiré ? Pour quoi ?"
    ),
  },
  { id: "keep", label: L("What must survive", "Ce qui doit survivre"), long: true },
  {
    id: "changed",
    label: L("What I changed or invented", "Ce que j'ai changé ou inventé"),
    long: true,
  },
];

export const LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

const plain = (text) =>
  String(text || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

// Words that name a kind or a size of type, or a trade, and belong to nobody.
const COMMON = new Set(
  (
    "roman romain italic italique black gothic gothique antiqua grotesque type types " +
    "typeface caractere caracteres corps size pica primer double great small long " +
    "english brevier canon lines line foundry fonderie company sons fils graveur " +
    "punchcutter before after avant apres from dans pour with avec london londres " +
    "paris berlin leipzig amsterdam venice venise lyon street original book livre " +
    "text texte titling display regular bold gras letter letters lettre lettres"
  ).split(" ")
);

/** Words of the source that come back in the name of the new font. */
export function sharedNames(familyName, ...sources) {
  const family = plain(familyName).match(/[\p{L}\d]+/gu) || [];
  const words = new Set(
    (plain(sources.join(" ")).match(/\p{L}{4,}/gu) || []).filter(
      (word) => !COMMON.has(word)
    )
  );
  return [...words].filter((word) => family.some((part) => part.includes(word)));
}

const some = (chars, limit = 14) =>
  chars.slice(0, limit).join(" ") + (chars.length > limit ? " …" : "");

/** [{ status: "pass" | "todo" | "look", label, message, values }] */
export function checkFont(font, file) {
  const letters = [...LETTERS].map((char) => ({ char, ...font.chars[char] }));
  const withImage = letters.filter(({ hasImage }) => hasImage);
  const drawn = letters.filter((letter) => letter.drawn);
  const waiting = withImage.filter((letter) => !letter.drawn);
  const invented = drawn.filter(({ hasImage }) => !hasImage);
  const pointy = drawn.filter(({ missingExtremes }) => missingExtremes);
  const chars = (list) => some(list.map(({ char }) => char));
  const checks = [];
  const add = (status, label, message, ...values) =>
    checks.push({ status, label, message, values });

  const source = L("Letters from the source", "Lettres de la source");
  if (withImage.length) {
    add(
      "pass",
      source,
      L("Placed behind %0 letters.", "Placées derrière %0 lettres."),
      withImage.length
    );
  } else {
    add(
      "todo",
      source,
      L(
        "None yet. The light table puts them behind your letters.",
        "Aucune pour l'instant. La table lumineuse les place derrière vos lettres."
      )
    );
  }

  const drawing = L("Drawing", "Dessin");
  if (!drawn.length) {
    add("todo", drawing, L("No letter drawn yet.", "Aucune lettre dessinée."));
  } else if (waiting.length) {
    add(
      "todo",
      drawing,
      L("Still to draw over the source: %0", "Encore à dessiner sur la source : %0"),
      chars(waiting)
    );
  } else {
    add("pass", drawing, L("%0 letters drawn.", "%0 lettres dessinées."), drawn.length);
  }
  if (pointy.length) {
    add(
      "look",
      L("Extreme points", "Points extrêmes"),
      L(
        "A curve bulges past its last point in: %0",
        "Une courbe dépasse son dernier point dans : %0"
      ),
      chars(pointy)
    );
  }
  if (withImage.length && invented.length) {
    add(
      "look",
      L("Without a source", "Sans source"),
      L(
        "Drawn without an old letter behind them: %0. If you invented them, say so in the file.",
        "Dessinées sans lettre ancienne en fond : %0. Si vous les avez inventées, notez-le dans le dossier."
      ),
      chars(invented)
    );
  }

  const name = L("Name", "Nom");
  const familyName = font.info.familyName;
  const shared = sharedNames(familyName, file.original, file.maker);
  if (!familyName) {
    add(
      "todo",
      name,
      L(
        "The font has no family name yet.",
        "La police n'a pas encore de nom de famille."
      )
    );
  } else if (shared.length) {
    add(
      "look",
      name,
      L(
        "“%0” uses a name from your source: %1. Check that it is not a trademark.",
        "« %0 » reprend un nom de votre source : %1. Vérifiez que ce n'est pas une marque déposée."
      ),
      familyName,
      shared.join(", ")
    );
  } else {
    add(
      "pass",
      name,
      L(
        "“%0” repeats no name from your file. Still search whether it is free.",
        "« %0 » ne reprend aucun nom de votre dossier. Vérifiez quand même s'il est libre."
      ),
      familyName
    );
  }

  const credit = L("Credit and licence", "Mentions et licence");
  const missing =
    !font.info.designer || !font.info.copyright || !font.info.licenseDescription;
  add(
    missing ? "todo" : "pass",
    credit,
    missing
      ? L(
          "Fill in designer, copyright and licence in Font Info.",
          "Remplissez l'auteur, le copyright et la licence dans les informations de police."
        )
      : L("Filled in.", "Remplies.")
  );

  const empty = FIELDS.filter(({ id }) => !file[id]?.trim());
  const notes = L("Notes", "Notes");
  if (empty.length) {
    add(
      "todo",
      notes,
      L("%0 of %1 filled in.", "%0 sur %1 remplies."),
      FIELDS.length - empty.length,
      FIELDS.length
    );
  } else {
    add("pass", notes, L("Complete.", "Complètes."));
  }
  return checks;
}

/** The file as a text to keep next to the font. */
export function fileAsText(tr, file, familyName) {
  const title = tr(L("Revival file", "Dossier de revival"));
  const heading = familyName ? `${title} – ${familyName}` : title;
  return (
    [
      `# ${heading}`,
      ...FIELDS.map(({ id, label }) => `## ${tr(label)}\n\n${file[id]?.trim() || "–"}`),
    ].join("\n\n") + "\n"
  );
}
