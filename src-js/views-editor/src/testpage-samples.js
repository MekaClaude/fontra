// Texts for the test page. They are about type, and written for this page.

export const SAMPLES = {
  en: {
    title: "The shape of a word",
    intro:
      "A letter is never alone. It stands next to others, in a line, in a column, on a page. That is where you find out if it works.",
    body: `When you draw a typeface, you look at one glyph for hours. Readers never do. They see words and lines, and a gray that is more or less even. Hold the page at arm’s length and squeeze your eyes: dark spots are letters that are too heavy or too narrow, white rivers are spaces that are too wide.

Now read it. Does your eye stumble? An “a” with a small eye fills up at 8 points, an “r” that reaches too far makes a hole before “n” and “v”. Numbers such as 1984 or 2,750 need to sit well between the words, and so do (brackets), commas; and question marks, don’t they?

Change one thing at a time, and look again. A little more space between the letters, a thinner joint, a shorter serif. Then try the same text in white on black. Light letters look bolder on a dark page, and what was open may close. Print it, too: paper is less patient than a screen.`,
    caption: "Quick wizards jump over the lazy fox. 0123456789 & @ € £ %",
  },
  fr: {
    title: "La forme d’un mot",
    intro:
      "Une lettre n’est jamais seule. Elle vit à côté des autres, dans une ligne, dans une colonne, sur une page. C’est là qu’on voit si elle fonctionne.",
    body: `Quand on dessine un caractère, on regarde un glyphe pendant des heures. Le lecteur, jamais. Il voit des mots, des lignes et un gris plus ou moins régulier. Éloignez la page et plissez les yeux : les taches sombres sont des lettres trop grasses ou trop étroites, les lézardes blanches sont des espaces trop larges.

Maintenant, lisez. L’œil trébuche-t-il ? Un « a » à la panse trop petite se bouche en corps 8, un « r » trop long creuse un trou devant « n » ou « v ». Les chiffres, comme 1984 ou 2 750, doivent bien s’asseoir entre les mots ; les accents aussi : été, forêt, maïs, garçon, où, hôtel.

Changez une seule chose à la fois, puis regardez encore. Un peu plus d’approche, une jonction plus fine, un empattement plus court. Essayez ensuite le même texte en blanc sur noir : les lettres claires paraissent plus grasses sur un fond sombre, et ce qui était ouvert peut se fermer. Imprimez-le aussi, car le papier est moins patient que l’écran.`,
    caption: "Portez ce vieux whisky au juge blond qui fume. 0123456789 & @ € £ %",
  },
  de: {
    title: "Die Form der Wörter",
    intro:
      "Ein Buchstabe ist nie allein. Er steht neben anderen, in einer Zeile, in einer Spalte, auf einer Seite. Erst dort zeigt sich, ob er funktioniert.",
    body: `Wer eine Schrift zeichnet, betrachtet stundenlang eine einzige Glyphe. Leser tun das nie. Sie sehen Wörter und Zeilen und ein mehr oder weniger gleichmäßiges Grau. Halten Sie die Seite weit weg und kneifen Sie die Augen zusammen: Dunkle Flecken sind zu fette oder zu enge Buchstaben, weiße Bäche sind zu große Abstände.

Lesen Sie jetzt den Text. Stolpert das Auge? Große Anfangsbuchstaben sind im Deutschen häufig, sie dürfen nicht schwerer wirken als die kleinen. Auch Umlaute und ß gehören dazu: Übergröße, Käse, schön, Straße. Zahlen wie 1984 oder 2.750 sollen ruhig zwischen den Wörtern stehen.

Ändern Sie immer nur eine Sache, und schauen Sie noch einmal hin. Danach probieren Sie denselben Text weiß auf schwarz: Helle Buchstaben wirken auf dunklem Grund fetter.`,
    caption:
      "Zwölf Boxkämpfer jagen Viktor quer über den großen Sylter Deich. 0123456789",
  },
  es: {
    title: "La forma de la palabra",
    intro:
      "Una letra nunca está sola. Vive junto a otras, en una línea, en una columna, en una página. Allí se descubre si funciona.",
    body: `Quien dibuja un tipo mira un solo glifo durante horas. El lector, jamás. Ve palabras, líneas y un gris más o menos uniforme. Aleje la página y entorne los ojos: las manchas oscuras son letras demasiado negras o estrechas, los ríos blancos son espacios demasiado anchos.

Ahora lea. ¿Tropieza el ojo? Los números, como 1984 o 2750, deben sentarse bien entre las palabras, y también los acentos y la eñe: mañana, corazón, pingüino, único, allí. ¡No olvide los signos que abren una frase!

Cambie una sola cosa cada vez y vuelva a mirar. Después pruebe el mismo texto en blanco sobre negro: las letras claras parecen más gruesas sobre un fondo oscuro.`,
    caption: "El veloz murciélago hindú comía feliz cardillo y kiwi. 0123456789",
  },
};

// For the letters that the font has so far
export const FONT_LETTERS = "font";

export const getDefaultSample = (language) => (SAMPLES[language] ? language : "en");

export function getSample(id, language, hasCharacter) {
  return id === FONT_LETTERS
    ? makeSampleFromLetters(hasCharacter, getDefaultSample(language))
    : SAMPLES[SAMPLES[id] ? id : getDefaultSample(language)];
}

// Texts that only have letters for which `hasCharacter(character)` is true: real words
// if there are enough of them, or else words that are made up.
export function makeSampleFromLetters(hasCharacter, language) {
  const isComplete = (word) => [...word].every(hasCharacter);
  const languages = [language, ...Object.keys(SAMPLES).filter((id) => id !== language)];
  const words = new Set();
  for (const id of languages) {
    for (const text of Object.values(SAMPLES[id])) {
      for (const word of text.match(/\p{L}{2,}/gu)) {
        const lower = word.toLowerCase();
        const found = [lower, word, word.toUpperCase()].find(isComplete);
        if (found) {
          words.add(found);
        }
      }
    }
    if (words.size >= 60) {
      break;
    }
  }

  const list = [...words];
  if (list.length < 12) {
    const isLetter = (character) => /\p{L}/u.test(character) && hasCharacter(character);
    const alphabet = "nohaeisrtldcumpbgvyfkwjxqz";
    const [lowercase, capitals] = [alphabet, alphabet.toUpperCase()].map((letters) =>
      [...letters].filter(isLetter)
    );
    const letters = lowercase.length > 1 ? lowercase : [...capitals, ...lowercase];
    if (!letters.length) {
      return { title: "", intro: "", body: "", caption: "" };
    }
    // Always the same ones, with the most common letters most often
    for (let i = 0; list.length < 40; i++) {
      const length = 3 + ((i * 5) % 4);
      list.push(
        Array.from({ length }, (_, j) => {
          const step = (i * 7 + j * 3 + ((i * j) % 5)) % (letters.length * 2);
          return letters[
            step >= letters.length ? step % Math.ceil(letters.length / 2) : step
          ];
        }).join("")
      );
    }
  }

  const capitalize = (word) => {
    const [first, ...rest] = [...word];
    const capital = first.toUpperCase();
    return isComplete(capital) ? capital + rest.join("") : word;
  };
  const end = hasCharacter(".") ? "." : "";
  const makeText = (numWords, offset) => {
    const sentences = [];
    for (let i = 0; i < numWords;) {
      const length = Math.min(numWords - i, 5 + ((i * 3 + offset) % 6));
      const sentence = Array.from(
        { length },
        (_, j) => list[(offset + (i + j) * 7) % list.length]
      );
      sentences.push(capitalize(sentence.join(" ")) + end);
      i += length;
    }
    return sentences.join(" ");
  };
  const byLength = [...list].sort((a, b) => b.length - a.length);
  return {
    title: capitalize(byLength.slice(0, 2).join(" ")),
    intro: makeText(14, 3),
    body: [makeText(60, 1), makeText(50, 5), makeText(40, 9)].join("\n\n"),
    caption: makeText(8, 2),
  };
}
