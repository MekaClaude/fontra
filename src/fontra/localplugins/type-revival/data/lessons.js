// lessons.js — the course, in English and French. Original text. What it is
// based on is listed in SOURCES, and `basedOn` names them for each lesson.
//
// scene:    what to look at or play with, drawn by scenes.js:
//           sheet { which }, ink, prints, compare, scale
// exercise: { kind: "print" | "number" | "missing" | "spacing", … }, or a quiz
//           with one correct option. Every lesson has one of the two.
// Actions:  "table" opens the light table, "images" the page Font > Images,
//           "file" the revival file, "text:…"
//           shows a text in the editor, "fontinfo:…" opens a Font Info page,
//           "stage:…" a stage of Sketch to Release, "parts" its key parts,
//           "opentype:…" a lesson about features, "panel:…" another panel.

import { L } from "../i18n.js";

export const SOURCES = {
  downer: {
    title: "John Downer, Call It What It Is (2003)",
    url: "https://www.emigre.com/Essays/Type/CallItWhatItIs",
    why: L(
      "Names for everything between a faithful revival and a cheap copy.",
      "Des noms pour tout ce qui sépare le revival fidèle de la simple copie."
    ),
  },
  anrt: {
    title: "Alexis Faudot, Rafael Ribas, L’histoire par le dessin (ANRT, 2021)",
    url: "https://anrt-nancy.fr/en/papers/l-histoire-par-le-dessin/filter:article",
    why: L(
      "How a French research studio runs its revival workshops, step by step.",
      "La méthode des ateliers de revival de l'Atelier national de recherche typographique, étape par étape."
    ),
  },
  legitima: {
    title: "Reviving a Historic Typeface: Legitima (2012)",
    url: "https://www.smashingmagazine.com/2012/08/legitima-experience-fossils-revivals/",
    why: L(
      "A student revival from a badly printed book, made on the Type and Media course in The Hague.",
      "Un revival d'étudiant à partir d'un livre mal imprimé, réalisé dans le cursus Type and Media de La Haye."
    ),
  },
  graveur: {
    title: "Designing a Revival: Graveur",
    url: "https://mtm.madrid/designing-a-revival-graveur/",
    why: L(
      "A family drawn from Robert Granjon's punches, and why there is always room for one more.",
      "Une famille dessinée d'après les poinçons de Robert Granjon, et pourquoi il y a toujours place pour une autre."
    ),
  },
  dalton: {
    title: "Dalton Maag, Recasting the Past (2026)",
    url: "https://www.daltonmaag.com/resources/blog/2026-03-23-recasting-the-past.html",
    why: L(
      "Why many early digital versions look too thin, and why to go back to paper.",
      "Pourquoi beaucoup de premières versions numériques paraissent trop maigres, et pourquoi revenir au papier."
    ),
  },
  reviving: {
    title: "Céline Hurka, Nóra Békés, Reviving Type (2019)",
    url: "https://www.kabk.nl/nieuws/reviving-type-by-nora-bekes-and-celine-hurka-in-atypi-conference-tokyo",
    why: L(
      "A whole book about the work, from the archive to the finished typeface.",
      "Un livre entier sur ce travail, des archives au caractère terminé."
    ),
  },
  shaw: {
    title: "Paul Shaw, Revival Type (2017)",
    url: "https://yalebooks.yale.edu/book/9780300219296/revival-type/",
    why: L(
      "Many revivals compared with their models. Good training for the eye.",
      "De nombreux revivals comparés à leurs modèles. Un bon exercice pour l'œil."
    ),
  },
  reed: {
    title: "T. B. Reed, A History of the Old English Letter Foundries (1887)",
    url: "https://www.gutenberg.org/ebooks/54365",
    why: L(
      "The history behind the pages used in this course. Free to read.",
      "L'histoire des pages utilisées dans ce cours. En accès libre."
    ),
  },
  typeoff: {
    title: "Dan Reynolds, How old is the specimen? And the typeface? (2022)",
    url: "https://www.typeoff.de/2022/08/how-old-is-the-specimen-and-the-typeface/",
    why: L(
      "How to date a specimen without a date.",
      "Comment dater un spécimen qui ne porte pas de date."
    ),
  },
  us: {
    title: "37 CFR § 202.1 (US)",
    url: "https://www.law.cornell.edu/cfr/text/37/202.1",
    why: L(
      "The American rule about typeface designs.",
      "La règle américaine sur le dessin des caractères."
    ),
  },
  uk: {
    title: "Copyright, Designs and Patents Act 1988, s. 55 (UK)",
    url: "https://www.legislation.gov.uk/ukpga/1988/48/section/55",
    why: L("The British 25-year rule.", "La règle britannique des 25 ans."),
  },
  fr: {
    title: "Code de la propriété intellectuelle (FR)",
    url: "https://www.legifrance.gouv.fr/codes/texte_lc/LEGITEXT000006069414/",
    why: L(
      "French law. Articles L112-2 and L123-1 are the ones to read first.",
      "Le droit français. À lire d'abord : les articles L112-2 et L123-1."
    ),
  },
  bnf: {
    title: "BnF, Faire une utilisation commerciale d’une reproduction",
    url: "https://www.bnf.fr/fr/faire-une-utilisation-commerciale-dune-reproduction",
    why: L(
      "An example of a library that sets conditions for its scans.",
      "L'exemple d'une bibliothèque qui fixe des conditions pour ses numérisations."
    ),
  },
  ofl: {
    title: "SIL Open Font License, FAQ",
    url: "https://openfontlicense.org/ofl-faq/",
    why: L(
      "What a reserved font name is, and how to publish an open font.",
      "Ce qu'est un nom réservé, et comment publier une police libre."
    ),
  },
};

export const UNITS = [
  {
    id: "choose",
    title: L("Choose what to revive", "Choisir son modèle"),
    lessons: [
      {
        id: "choose.what",
        title: L("What a revival is", "Ce qu'est un revival"),
        minutes: 5,
        goal: L(
          "Decide how close to the original you want to stay.",
          "Décider jusqu'où rester fidèle à l'original."
        ),
        ideas: [
          L(
            "A revival brings a typeface that has gone out of use back into use. The old letters were metal, pressed into paper. Yours are outlines on a screen. So a revival is always a translation, never a copy.",
            "Un revival remet en usage un caractère qui ne servait plus. Les lettres d'origine étaient en métal, pressées dans le papier. Les vôtres sont des contours à l'écran. Un revival est donc toujours une traduction, jamais une copie."
          ),
          L(
            "You can stay close to the source and keep its quirks. You can interpret it, and correct what the old tools or bad printing did. Or you can take one idea from it and draw something new. All three are honest work, as long as you say which one you did.",
            "Vous pouvez rester près de la source et garder ses singularités. Vous pouvez l'interpréter, et corriger ce qui vient des outils ou d'une mauvaise impression. Vous pouvez aussi n'en retenir qu'une idée et dessiner autre chose. Les trois démarches sont honnêtes, à condition de dire laquelle est la vôtre."
          ),
          L(
            "Tracing somebody's recent font is none of these. It brings nothing back, because nothing was gone.",
            "Décalquer la police récente de quelqu'un d'autre n'est rien de tout cela. On ne fait rien revivre, puisque rien n'avait disparu."
          ),
        ],
        scene: { kind: "sheet", which: "first" },
        note: L(
          "This is the model for the whole course: a roman cut by William Caslon in London in the 18th century.",
          "Voici le modèle de tout le cours : un romain gravé par William Caslon à Londres au XVIIIe siècle."
        ),
        howto: [
          {
            text: L(
              "Write one sentence about your aim in the revival file: faithful, interpreted or inspired, and for what use.",
              "Notez votre intention en une phrase dans le dossier : fidèle, interprété ou inspiré, et pour quel usage."
            ),
            action: "file",
          },
        ],
        quiz: {
          question: L(
            "You redraw a 1790 type, but make it sturdier so that it works on screens. What do you call it?",
            "Vous redessinez un caractère de 1790, en plus robuste pour l'écran. Comment le présenter ?"
          ),
          options: [
            {
              text: L(
                "An interpretation of the 1790 type",
                "Une interprétation du caractère de 1790"
              ),
              correct: true,
              why: L(
                "Right. People know what they get, and nobody will miss the thin strokes.",
                "Oui. Chacun sait à quoi s'attendre, et personne ne cherchera les déliés d'origine."
              ),
            },
            {
              text: L(
                "The original 1790 type, restored",
                "Le caractère original de 1790, restauré"
              ),
              why: L(
                "You changed the weight on purpose. That is a good decision, but it is yours and not the punchcutter's.",
                "Vous avez changé la graisse exprès. C'est une bonne décision, mais c'est la vôtre, pas celle du graveur."
              ),
            },
            {
              text: L(
                "A new typeface, without naming the source",
                "Une création, sans citer la source"
              ),
              why: L(
                "Someone will recognise it. Name the source, and say what you changed.",
                "Quelqu'un le reconnaîtra. Citez la source, et dites ce que vous avez changé."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Starting from another revival. You would copy that designer's decisions together with the old letters.",
            "Partir d'un autre revival. Vous copieriez les choix de son auteur en même temps que les lettres anciennes."
          ),
        ],
        basedOn: ["downer", "graveur"],
      },
      {
        id: "choose.source",
        title: L("Find a source, and doubt it", "Trouver une source, et la vérifier"),
        minutes: 7,
        goal: L(
          "Know who made the type, when, and how sure that is.",
          "Savoir qui a gravé le caractère, quand, et avec quelle certitude."
        ),
        ideas: [
          L(
            "Good sources are type specimens, well-printed books and, best of all, the punches and matrices themselves. Look in libraries, printing museums, the Internet Archive and Wikimedia Commons.",
            "Les bonnes sources sont les spécimens de fonderie, les livres bien imprimés et, mieux encore, les poinçons et les matrices. Cherchez dans les bibliothèques, les musées de l'imprimerie, l'Internet Archive et Wikimedia Commons."
          ),
          L(
            "Choose one size. Punches were cut by hand for each size, and the small ones are wider, sturdier and more open than the large ones. Mixing two sizes mixes two designs.",
            "Choisissez un seul corps. Les poinçons étaient gravés à la main pour chaque corps, et les petits sont plus larges, plus robustes et plus ouverts que les grands. Mélanger deux corps, c'est mélanger deux dessins."
          ),
          L(
            "The date of a page is not the date of the type. The alphabet used in this course was printed in 1822, from types that William Caslon had designed long before: he died in 1766.",
            "La date d'une page n'est pas celle du caractère. L'alphabet de ce cours a été imprimé en 1822, avec des caractères que William Caslon avait gravés bien avant : il est mort en 1766."
          ),
          L(
            "Names mislead too. The largest roman text on Caslon's own specimen sheet, the Canon, was not cut by him. It came from an older foundry.",
            "Les noms trompent aussi. Le plus gros texte en romain du spécimen de Caslon, le Canon, n'est pas de sa main. Il venait d'une fonderie plus ancienne."
          ),
        ],
        scene: { kind: "sheet", which: "date" },
        note: L(
          "The last line of Caslon's specimen sheet. On Wikimedia Commons, the name of this picture says 1728. A printed history says the sheet was bound into the Cyclopædia of 1738.",
          "La dernière ligne du spécimen de Caslon. Sur Wikimedia Commons, le nom de cette image indique 1728. Une histoire imprimée dit que la feuille a été reliée dans la Cyclopædia de 1738."
        ),
        howto: [
          {
            text: L(
              "Compare at least two pages set in your type. Look for the same letters in both.",
              "Comparez au moins deux pages composées dans votre caractère. Cherchez-y les mêmes lettres."
            ),
          },
          {
            text: L(
              "Write down the book, the page, the library and the shelf mark. You will need them at the end.",
              "Notez le livre, la page, la bibliothèque et la cote. Vous en aurez besoin à la fin."
            ),
            action: "file",
          },
        ],
        quiz: {
          question: L(
            "Which date do you write down for this sheet?",
            "Quelle date notez-vous pour cette feuille ?"
          ),
          options: [
            {
              text: L(
                "1728, from the name of the picture",
                "1728, d'après le nom de l'image"
              ),
              why: L(
                "Somebody typed that name much later. The sheet itself says something else.",
                "Quelqu'un a tapé ce nom bien plus tard. La feuille elle-même dit autre chose."
              ),
            },
            {
              text: L(
                "1734, printed on the sheet, bound in 1738",
                "1734, imprimé sur la feuille, reliée en 1738"
              ),
              correct: true,
              why: L(
                "Right. Trust the object first, and note the other dates with where you found them.",
                "Oui. Fiez-vous d'abord à l'objet, et notez les autres dates avec leur origine."
              ),
            },
            {
              text: L(
                "1738, because the book is from that year",
                "1738, l'année du livre"
              ),
              why: L(
                "The sheet is older than the book it was bound into.",
                "La feuille est plus ancienne que le livre où elle a été reliée."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Believing a caption because it is in a catalogue or on a well-known site.",
            "Croire une légende parce qu'elle vient d'un catalogue ou d'un site connu."
          ),
          L(
            "Choosing a page for its beauty, and finding out later that it has no k and no capitals.",
            "Choisir une page pour sa beauté, et découvrir plus tard qu'elle n'a ni k ni capitales."
          ),
        ],
        basedOn: ["reed", "typeoff", "graveur"],
      },
      {
        id: "choose.rights",
        title: L("May you use it?", "En avez-vous le droit ?"),
        minutes: 7,
        goal: L(
          "Check the four things that can be protected: the design, the font file, the scan and the name.",
          "Vérifier les quatre choses qui peuvent être protégées : le dessin, le fichier, la numérisation et le nom."
        ),
        ideas: [
          L(
            "The design. The rules differ by country. In the United States, a typeface design as such has no copyright. In the United Kingdom, others may make the type 25 years after it was first sold. In France, works of typography can have copyright, which lasts until 70 years after the author's death.",
            "Le dessin. Les règles changent selon le pays. Aux États-Unis, le dessin d'un caractère n'est pas couvert par le copyright. Au Royaume-Uni, d'autres peuvent le produire 25 ans après sa mise en vente. En France, les œuvres typographiques peuvent relever du droit d'auteur, qui dure jusqu'à 70 ans après la mort de l'auteur."
          ),
          L(
            "The font file. A digital font is also software with a licence. An old design does not make a new font free: never open someone's font and take its outlines, unless the licence allows it.",
            "Le fichier. Une police numérique est aussi un logiciel, avec une licence. Un dessin ancien ne rend pas libre une police récente : n'ouvrez jamais la police d'un autre pour en reprendre les contours, sauf si sa licence l'autorise."
          ),
          L(
            "The scan. Libraries can set conditions for their pictures, even of very old books. The French national library, for example, asks for a licence for commercial use. Photograph the book yourself if you may, or look for scans marked public domain or CC0.",
            "La numérisation. Une bibliothèque peut fixer des conditions pour ses images, même de livres très anciens. La BnF, par exemple, demande une licence pour un usage commercial. Photographiez le livre vous-même si c'est permis, ou cherchez des images indiquées domaine public ou CC0."
          ),
          L(
            "The name. It can be a trademark long after the design is free. There is a lesson about names at the end.",
            "Le nom. Il peut être une marque déposée alors que le dessin est libre depuis longtemps. Une leçon y est consacrée à la fin."
          ),
          L(
            "This is a first check, not legal advice. For a type from the 20th century, or a font you will sell, ask someone who knows the law of your country.",
            "Ceci est une première vérification, pas un conseil juridique. Pour un caractère du XXe siècle, ou une police destinée à la vente, demandez à un spécialiste du droit de votre pays."
          ),
        ],
        howto: [
          {
            text: L(
              "Write down when the designer died, who owned the foundry last, and the terms of the scan.",
              "Notez la date de mort du dessinateur, le dernier propriétaire de la fonderie et les conditions de l'image."
            ),
            action: "file",
          },
        ],
        quiz: {
          question: L(
            "Which of these is the safest start for a revival you want to publish in France?",
            "Quel est le point de départ le plus sûr pour un revival publié en France ?"
          ),
          options: [
            {
              text: L(
                "A 1960 typeface that nobody sells any more",
                "Un caractère de 1960 que plus personne ne vend"
              ),
              why: L(
                "Out of sale is not out of copyright. The designer may still be alive.",
                "Épuisé ne veut pas dire libre de droits. Son auteur est peut-être encore en vie."
              ),
            },
            {
              text: L(
                "The outlines of a free download of Garamond",
                "Les contours d'un Garamond téléchargé gratuitement"
              ),
              why: L(
                "Free to download says nothing about changing it. Read the licence of the file.",
                "Gratuit ne veut pas dire modifiable. Lisez la licence du fichier."
              ),
            },
            {
              text: L(
                "Your own photographs of a book from 1760",
                "Vos propres photos d'un livre de 1760"
              ),
              correct: true,
              why: L(
                "Right. The design is long free, and the pictures are yours. Only the name still needs a check.",
                "Oui. Le dessin est libre depuis longtemps et les images sont à vous. Il reste le nom à vérifier."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Asking about rights when the font is finished.",
            "Se poser la question des droits une fois la police terminée."
          ),
        ],
        basedOn: ["us", "uk", "fr", "bnf"],
      },
    ],
  },
  {
    id: "read",
    title: L("Read the page", "Lire la page"),
    lessons: [
      {
        id: "read.scan",
        title: L("Photograph or scan it well", "Bien numériser"),
        minutes: 5,
        goal: L(
          "Come home with every picture you need.",
          "Revenir avec toutes les images nécessaires."
        ),
        ideas: [
          L(
            "Make three kinds of pictures. The whole page, to judge how dark the text looks. A paragraph, to study spacing. And single letters, as large as you can.",
            "Faites trois sortes d'images. La page entière, pour juger le gris du texte. Un paragraphe, pour étudier les approches. Et des lettres isolées, aussi grandes que possible."
          ),
          L(
            "Take several examples of each letter. One print hides a detail that another one shows.",
            "Prenez plusieurs exemples de chaque lettre. Une impression cache un détail qu'une autre révèle."
          ),
          L(
            "Scan in colour or greys, never in pure black and white, because the edge of the ink is in the greys. For text sizes, use 1200 dpi or more. Lay a ruler next to the text, so that you know the real size later.",
            "Numérisez en couleurs ou en niveaux de gris, jamais en noir et blanc pur, car le bord de l'encre se lit dans les gris. Pour un corps de texte, comptez au moins 1200 ppp. Posez une règle à côté du texte pour connaître plus tard la taille réelle."
          ),
        ],
        scene: { kind: "sheet", which: "text" },
        note: L(
          "A picture that has lost its greys. The edges have steps, and white specks look like part of the letters. It still shows spacing well.",
          "Une image qui a perdu ses gris. Les bords sont en escalier et des points blancs semblent faire partie des lettres. Elle reste utile pour les approches."
        ),
        howto: [
          {
            text: L(
              "Add your scan to the font, in Font › Images. It takes PNG, JPEG and WebP, so save a TIFF or PDF as PNG first. No scan yet? Practise on Caslon's page, on the light table.",
              "Ajoutez votre image à la police, dans Police › Images. La page accepte le PNG, le JPEG et le WebP : enregistrez d'abord un TIFF ou un PDF en PNG. Pas encore d'image ? Exercez-vous sur la page de Caslon, sur la table lumineuse."
            ),
            action: "images",
          },
          {
            text: L(
              "Is the text not level? Choose “Straighten along a line” (L) and drag along the baseline, from the first letter of a line to the last.",
              "Le texte penche ? Choisissez « Redresser le long d'une ligne » (L) et faites glisser le long de la ligne de base, de la première à la dernière lettre."
            ),
          },
        ],
        quiz: {
          question: L(
            "A page has an x that is 1.8 mm high. How high is it on a scan of 1200 dpi?",
            "Sur une page, un x mesure 1,8 mm de haut. Quelle hauteur sur une image à 1200 ppp ?"
          ),
          options: [
            {
              text: L("About 85 pixels", "Environ 85 pixels"),
              correct: true,
              why: L(
                "Right: 1.8 ÷ 25.4 × 1200. That is enough to see the shape of a serif.",
                "Oui : 1,8 ÷ 25,4 × 1200. C'est assez pour voir la forme d'un empattement."
              ),
            },
            {
              text: L("About 21 pixels", "Environ 21 pixels"),
              why: L(
                "That is what 300 dpi gives, and it is too little to draw from.",
                "C'est ce que donne 300 ppp, trop peu pour dessiner."
              ),
            },
            {
              text: L("About 2160 pixels", "Environ 2160 pixels"),
              why: L(
                "Dots per inch: divide the millimetres by 25.4 first.",
                "Il s'agit de points par pouce : divisez d'abord les millimètres par 25,4."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Photographing at an angle. The letters get narrower on one side, and you can't see it any more.",
            "Photographier de biais. Les lettres rétrécissent d'un côté, et cela ne se voit plus ensuite."
          ),
          L(
            "Using a small picture from a web page and letting software enlarge it.",
            "Partir d'une petite image du web et la faire agrandir par un logiciel."
          ),
        ],
        basedOn: ["anrt"],
      },
      {
        id: "read.ink",
        title: L("Ink is not the letter", "L'encre n'est pas la lettre"),
        minutes: 7,
        goal: L(
          "Choose where the letter ends and the spread of the ink begins.",
          "Choisir où finit la lettre et où commence l'étalement de l'encre."
        ),
        ideas: [
          L(
            "The metal pushes ink outwards. On paper, strokes get thicker, corners get round and small gaps fill up. Soft paper and much ink make it worse.",
            "Le métal chasse l'encre vers l'extérieur. Sur le papier, les traits engraissent, les angles s'arrondissent et les petits blancs se bouchent. Un papier tendre et trop d'encre accentuent l'effet."
          ),
          L(
            "So there are two letters to choose from: the one on the punch, thin and sharp, and the one readers saw, darker and softer. Many early digital fonts followed clean proofs of the metal, and look too light in text.",
            "Il y a donc deux lettres possibles : celle du poinçon, fine et nette, et celle que voyaient les lecteurs, plus noire et plus douce. Beaucoup de premières polices numériques ont suivi des fumés, des épreuves très nettes du métal, et paraissent trop maigres en texte."
          ),
          L(
            "For a text font, start from what readers saw. Then take away the accidents, not the warmth.",
            "Pour un caractère de texte, partez de ce que voyaient les lecteurs. Ôtez ensuite les accidents, pas la chaleur."
          ),
        ],
        scene: { kind: "ink" },
        note: L(
          "Move the slider. It decides which greys count as ink. See how much the stem of the same n can change.",
          "Déplacez le curseur. Il décide quels gris comptent comme de l'encre. Voyez combien le fût du même n peut changer."
        ),
        howto: [
          {
            text: L(
              "Measure the stem of your n at the edge you believe in, and write down the value. Use the same edge for every letter.",
              "Mesurez le fût de votre n au bord qui vous paraît juste, et notez la valeur. Gardez le même bord pour toutes les lettres."
            ),
            action: "file",
          },
          {
            text: L(
              "Try this on your own scan in Font › Images: turn on “Black and white” and move the threshold. Your original keeps its greys, and you can always go back.",
              "Essayez sur votre propre image dans Police › Images : activez « Noir et blanc » et déplacez le seuil. L'original garde ses gris, et vous pouvez toujours revenir en arrière."
            ),
            action: "images",
          },
        ],
        quiz: {
          question: L(
            "The corners of your scan are all round. Were they round on the metal?",
            "Sur votre image, tous les angles sont arrondis. L'étaient-ils sur le métal ?"
          ),
          options: [
            {
              text: L("Yes, the picture shows it", "Oui, l'image le montre"),
              why: L(
                "The picture shows the ink. Ink rounds every corner a little.",
                "L'image montre l'encre, et l'encre arrondit un peu tous les angles."
              ),
            },
            {
              text: L(
                "Probably less. Compare several prints",
                "Sans doute moins. Comparez plusieurs impressions"
              ),
              correct: true,
              why: L(
                "Right. The sharpest print of a corner comes closest to the metal. Then you choose how sharp yours will be.",
                "Oui. L'impression la plus nette d'un angle est la plus proche du métal. À vous de choisir ensuite la netteté du vôtre."
              ),
            },
            {
              text: L(
                "No, metal corners are always perfectly sharp",
                "Non, les angles du métal sont toujours vifs"
              ),
              why: L(
                "Punches were filed and engraved by hand, and types wore down with use.",
                "Les poinçons étaient taillés à la main, et les caractères s'usaient."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Letting automatic tracing decide. It follows every bump of the ink, and gives a hundred points where eight would do.",
            "Laisser décider la vectorisation automatique. Elle suit chaque bosse de l'encre et pose cent points là où huit suffisent."
          ),
        ],
        basedOn: ["dalton", "legitima"],
      },
      {
        id: "read.prints",
        title: L("Compare many prints of one letter", "Comparer plusieurs impressions"),
        minutes: 6,
        goal: L(
          "Tell the design from the accidents of printing.",
          "Distinguer le dessin des accidents d'impression."
        ),
        ideas: [
          L(
            "Every a on a page comes from the same punch, yet no two prints are equal. What they share is the design. What only one of them has is dirt, wear or too much ink.",
            "Tous les a d'une page viennent du même poinçon, et pourtant aucune impression n'est identique. Ce qu'elles ont en commun, c'est le dessin. Ce qu'une seule possède, c'est une saleté, l'usure ou un excès d'encre."
          ),
          L(
            "Lay the prints on top of each other. Where they agree it gets dark, and the accidents fade away. The dark core also shows the skeleton of the letter.",
            "Superposez les impressions. Là où elles s'accordent, l'image devient noire, et les accidents s'effacent. Ce noyau sombre montre aussi le squelette de la lettre."
          ),
          L(
            "Sometimes two groups appear. Then there may be two versions of the letter in the case, or a letter from another font. Don't mix them.",
            "Parfois, deux groupes apparaissent. La casse contenait peut-être deux versions de la lettre, ou une lettre d'une autre fonte. Ne les mélangez pas."
          ),
        ],
        scene: { kind: "prints" },
        note: L(
          "Nine prints of the a from Caslon's specimen. Click a print to leave it out, or to put it back.",
          "Neuf impressions du a du spécimen de Caslon. Cliquez sur une impression pour l'écarter ou la remettre."
        ),
        howto: [
          {
            text: L(
              "Collect at least five prints of n, o, a and e from your page. Lay them over each other in any image editor.",
              "Réunissez au moins cinq impressions de n, o, a et e de votre page. Superposez-les dans un logiciel d'image."
            ),
          },
        ],
        exercise: {
          kind: "print",
          task: L(
            "Which print would you leave out, because it is damaged? Click it.",
            "Quelle impression écarter, parce qu'elle est abîmée ? Cliquez dessus."
          ),
          answer: 1,
          right: L(
            "Correct. The bottom of this a hardly took any ink. The eight others agree about it.",
            "Oui. Le bas de ce a a à peine pris l'encre. Les huit autres s'accordent."
          ),
          wrong: L(
            "This one agrees with most of the others. Look at the bottom of the bowl.",
            "Celle-ci s'accorde avec la plupart des autres. Regardez le bas de la panse."
          ),
        },
        mistakes: [
          L(
            "Drawing from the single prettiest print. Its charm may be an accident.",
            "Dessiner d'après la plus belle impression seulement. Son charme est peut-être un accident."
          ),
        ],
        basedOn: ["legitima", "anrt"],
      },
      {
        id: "read.parts",
        title: L("See what holds it together", "Voir ce qui fait la famille"),
        minutes: 7,
        goal: L(
          "Name the key parts of the type before you draw it.",
          "Nommer les éléments clés du caractère avant de le dessiner."
        ),
        ideas: [
          L(
            "A typeface is a small number of parts that come back: the stem, the arch, the bowl, the serif, the thin stroke, the white inside. Find them first, and you draw a family instead of 26 pictures.",
            "Un caractère, c'est un petit nombre d'éléments qui reviennent : le fût, l'arche, la panse, l'empattement, le délié, la contreforme. Repérez-les d'abord, et vous dessinerez une famille plutôt que 26 images."
          ),
          L(
            "Ask the same questions of each one. How thick is the stem compared with the height of the x? Where is the round stroke thickest, and is that axis upright or leaning? Does the serif join the stem in a curve or a corner? Are the letters wide or narrow?",
            "Posez à chacun les mêmes questions. Quelle épaisseur a le fût par rapport à la hauteur d'x ? Où la courbe est-elle la plus épaisse, et cet axe est-il droit ou incliné ? L'empattement rejoint-il le fût par une courbe ou par un angle ? Les lettres sont-elles larges ou étroites ?"
          ),
          L(
            "Comparing with a neighbour makes the answers clear. The Caslon foundry itself replaced its old types by new ones in 1796, in the taste of that time.",
            "La comparaison avec un voisin rend les réponses évidentes. La fonderie Caslon elle-même a remplacé ses anciens caractères en 1796 par de nouveaux, au goût du jour."
          ),
        ],
        scene: { kind: "compare" },
        note: L(
          "The same letter in both types, at the same size. Try n, e, a, g and J.",
          "La même lettre dans les deux caractères, à la même taille. Essayez n, e, a, g et J."
        ),
        howto: [
          {
            text: L(
              "Write down three things that must survive in your revival, and one that may go.",
              "Notez trois choses qui doivent survivre dans votre revival, et une qui peut disparaître."
            ),
            action: "file",
          },
          {
            text: L(
              "Once you have drawn some letters, let Key parts measure them. It shows which letters share a part and which ones drift.",
              "Quand vous aurez dessiné quelques lettres, faites-les mesurer par « Formes clés ». Vous verrez lesquelles partagent un élément et lesquelles s'en écartent."
            ),
            action: "parts",
          },
        ],
        quiz: {
          question: L(
            "Look at both versions of n and e. What changed in 1796?",
            "Regardez les deux versions du n et du e. Qu'est-ce qui a changé en 1796 ?"
          ),
          options: [
            {
              text: L("The serifs were taken away", "Les empattements ont disparu"),
              why: L(
                "Look at the feet of the n. They are still there, but flatter.",
                "Regardez les pieds du n. Ils sont toujours là, mais plus plats."
              ),
            },
            {
              text: L(
                "Thick and thin differ more, and the axis is upright",
                "Le contraste est plus fort et l'axe est droit"
              ),
              correct: true,
              why: L(
                "Right. That is the difference between an old style and the new taste of the 1790s. In a Caslon revival, keep the leaning axis and the calm contrast.",
                "Oui. C'est ce qui sépare l'ancien style du goût nouveau des années 1790. Dans un revival de Caslon, gardez l'axe incliné et le contraste modéré."
              ),
            },
            {
              text: L(
                "The letters became slanted",
                "Les lettres sont devenues penchées"
              ),
              why: L(
                "Both are upright romans. It is the axis inside the round strokes that moved.",
                "Les deux sont des romains droits. C'est l'axe des courbes qui a bougé."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Keeping every irregularity, or none. Decide for each one whether it is character or accident.",
            "Garder toutes les irrégularités, ou aucune. Décidez pour chacune : caractère ou accident ?"
          ),
        ],
        basedOn: ["legitima", "reed", "shaw"],
      },
    ],
  },
  {
    id: "draw",
    title: L("Draw it", "Dessiner"),
    lessons: [
      {
        id: "draw.scale",
        title: L("From pixels to font units", "Des pixels aux unités"),
        minutes: 6,
        goal: L(
          "Give the font the proportions of the source.",
          "Donner à la police les proportions de la source."
        ),
        ideas: [
          L(
            "Measure flat letters: the x for the x-height, the H for the capitals. Round letters go a little past the lines, so they give a wrong height.",
            "Mesurez des lettres plates : le x pour la hauteur d'x, le H pour les capitales. Les lettres rondes débordent un peu des lignes et faussent la mesure."
          ),
          L(
            "Choose the x-height of your font, then calculate everything else with one single scale: units = pixels × (x-height in units ÷ x-height in pixels).",
            "Choisissez la hauteur d'x de votre police, puis calculez tout le reste avec une seule échelle : unités = pixels × (hauteur d'x en unités ÷ hauteur d'x en pixels)."
          ),
          L(
            "Use that scale for all letters of the source. If you fit every letter to the lines by eye, their proportions are lost.",
            "Gardez cette échelle pour toutes les lettres de la source. Si vous ajustez chaque lettre à l'œil entre les lignes, les proportions sont perdues."
          ),
        ],
        scene: { kind: "scale" },
        note: L(
          "Both heights are measured on the page of 1822. Change the x-height and see what follows.",
          "Les deux hauteurs sont mesurées sur la page de 1822. Changez la hauteur d'x et voyez ce qui en découle."
        ),
        howto: [
          {
            text: L(
              "Set the x-height, cap height, ascender and descender of your font to the values you calculated.",
              "Réglez la hauteur d'x, la hauteur des capitales, l'ascendante et la descendante de votre police sur les valeurs calculées."
            ),
            action: "fontinfo:sources-panel",
          },
        ],
        exercise: {
          kind: "number",
          task: L(
            "Your font has 1000 units and an x-height of 430. In Caslon's type, the x is 73 pixels high and the H is 112. What is the cap height of your font?",
            "Votre police a 1000 unités et une hauteur d'x de 430. Chez Caslon, le x mesure 73 pixels de haut et le H 112. Quelle est la hauteur des capitales de votre police ?"
          ),
          answer: 660,
          tolerance: 5,
          hint: L(
            "Divide 430 by 73. That is the scale. Then multiply by 112.",
            "Divisez 430 par 73 : c'est l'échelle. Multipliez ensuite par 112."
          ),
        },
        mistakes: [
          L(
            "Keeping the metrics of a new, empty font and squeezing the old letters into them.",
            "Garder les mesures d'une nouvelle police vide et y forcer les lettres anciennes."
          ),
        ],
        basedOn: ["anrt"],
      },
      {
        id: "draw.place",
        title: L(
          "Put the old letter behind yours",
          "Placer la lettre ancienne en fond"
        ),
        minutes: 6,
        goal: L(
          "Have eight letters of the source ready to draw over, all at the same scale.",
          "Avoir huit lettres de la source prêtes à redessiner, toutes à la même échelle."
        ),
        ideas: [
          L(
            "Start with a few letters that contain most of the parts: a d h e s i o n. They make real words soon, and mistakes are still easy to repair.",
            "Commencez par quelques lettres qui contiennent la plupart des éléments : a d h e s i o n. Elles forment vite de vrais mots, et les erreurs se corrigent encore facilement."
          ),
          L(
            "There are two ways. Use the light table for lines of type with clear space between the letters. You show it the baseline and the height of an x, then click the letters. Because it measures the line, a round o keeps going a little below it, as on the page.",
            "Il y a deux façons de faire. La table lumineuse convient aux lignes de texte où les lettres sont bien séparées. Vous lui montrez la ligne de base et la hauteur d'un x, puis vous cliquez sur les lettres. Comme elle mesure la ligne, un o rond la dépasse un peu, comme sur la page."
          ),
          L(
            "Use Font › Images when a letter needs care: it touches its neighbour, the photo is too dark, or it is your own sketch. You crop each letter with a shape. The whole scan stays in the font, so you can change a crop later.",
            "Police › Images convient aux lettres qui demandent du soin : l'une touche sa voisine, la photo est trop sombre, ou c'est votre propre croquis. Vous recadrez chaque lettre avec une forme. L'image entière reste dans la police, et un recadrage peut donc être modifié plus tard."
          ),
          L(
            "Not sure? Start with the light table. A glyph holds one picture, so the last one you place replaces the one before. Neither way touches your outlines, and the pictures are not in the exported font.",
            "Vous hésitez ? Commencez par la table lumineuse. Un glyphe ne contient qu'une image : la dernière placée remplace la précédente. Aucune des deux méthodes ne touche à vos contours, et les images ne figurent pas dans la police exportée."
          ),
        ],
        scene: { kind: "sheet", which: "first" },
        note: L(
          "This page is on the light table already, measured and ready.",
          "Cette page est déjà sur la table lumineuse, mesurée et prête."
        ),
        howto: [
          {
            text: L(
              "Open the light table. The eight letters are chosen already. Click “Place 8 letters behind my glyphs”.",
              "Ouvrez la table lumineuse. Les huit lettres sont déjà choisies. Cliquez sur « Placer 8 lettres derrière mes glyphes »."
            ),
            action: "table",
          },
          {
            text: L(
              "Double-click the n in the editor to see the old letter behind it.",
              "Double-cliquez sur le n dans l'éditeur pour voir la lettre ancienne en fond."
            ),
            action: "text:adhesion",
          },
          {
            text: L(
              "Now your own scan. On the light table, click “Open a scan…”.",
              "À votre image maintenant. Sur la table lumineuse, cliquez sur « Ouvrir un scan… »."
            ),
            action: "table",
          },
          {
            text: L(
              "For a letter that needs care, go to Font › Images. Draw a crop around it with the rectangle (R), the ellipse (O) or the pen (P), type the letter and press Enter. Take a flat letter first, such as n or x, because it sets the scale for the whole image.",
              "Pour une lettre qui demande du soin, allez dans Police › Images. Tracez un recadrage avec le rectangle (R), l'ellipse (O) ou la plume (P), tapez la lettre et appuyez sur Entrée. Commencez par une lettre plate, comme n ou x : elle fixe l'échelle de toute l'image."
            ),
            action: "images",
          },
          {
            text: L(
              "Is the crop not right? Change its shape there and click “Update in glyphs”. The letter stays where it is.",
              "Le recadrage ne convient pas ? Modifiez sa forme sur cette page et cliquez sur « Mettre à jour dans les glyphes ». La lettre reste à sa place."
            ),
          },
        ],
        quiz: {
          question: L(
            "The o looks bigger than the x-height behind your lines. What do you do?",
            "En fond, le o dépasse de la hauteur d'x. Que faire ?"
          ),
          options: [
            {
              text: L("Make its picture a little smaller", "Réduire un peu son image"),
              why: L(
                "Then the o gets another scale than the n, and looks too small in a word.",
                "Le o n'aurait plus la même échelle que le n et paraîtrait trop petit dans un mot."
              ),
            },
            {
              text: L(
                "Nothing. Round letters go past the lines",
                "Rien. Les rondes débordent des lignes"
              ),
              correct: true,
              why: L(
                "Right. This overshoot was cut on purpose, so that round and flat letters look equally high.",
                "Oui. Ce dépassement a été gravé exprès, pour que rondes et plates paraissent de même hauteur."
              ),
            },
            {
              text: L("Move the x-height line up", "Remonter la ligne de hauteur d'x"),
              why: L(
                "The line follows the flat letters, such as x and z.",
                "La ligne suit les lettres plates, comme x et z."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Placing the picture by hand for each letter, a little differently every time.",
            "Placer l'image à la main pour chaque lettre, un peu différemment à chaque fois."
          ),
          L(
            "Starting with an o in Font › Images. It is a little higher than the x, so every other letter comes out too small.",
            "Commencer par un o dans Police › Images. Il est un peu plus haut que le x, et toutes les autres lettres deviennent trop petites."
          ),
        ],
        basedOn: ["anrt"],
      },
      {
        id: "draw.outline",
        title: L("Draw, don't trace", "Dessiner, pas décalquer"),
        minutes: 8,
        goal: L(
          "Make a clean letter that has the same spirit as the print.",
          "Obtenir une lettre propre, dans l'esprit de l'imprimé."
        ),
        ideas: [
          L(
            "Take a pencil first. Print the letter large, lay thin paper over it and draw it by hand once or twice. Your hand finds the movement faster than your mouse.",
            "Prenez d'abord un crayon. Imprimez la lettre en grand, posez un calque et dessinez-la une ou deux fois. La main comprend le mouvement plus vite que la souris."
          ),
          L(
            "Then place as few points as you can. Put them where a curve is furthest left, right, up or down. The curve in between is your decision, not the ink's.",
            "Placez ensuite le moins de points possible, là où la courbe est la plus à gauche, à droite, en haut ou en bas. Entre deux points, c'est vous qui décidez de la courbe, pas l'encre."
          ),
          L(
            "Begin with the n and the o. Take the stem and the serif of the n to the i, h and d. Then hide the picture and look: does the letter stand by itself?",
            "Commencez par le n et le o. Reprenez le fût et l'empattement du n dans le i, le h et le d. Masquez ensuite l'image et regardez : la lettre tient-elle toute seule ?"
          ),
          L(
            "Punches have no perfectly straight lines. A stem that is slightly thinner in the middle, or a soft corner, can keep the warmth. Do it the same way everywhere, or not at all.",
            "Un poinçon n'a pas de ligne parfaitement droite. Un fût à peine aminci au milieu, un angle adouci peuvent garder cette chaleur. Faites-le partout de la même façon, ou pas du tout."
          ),
        ],
        howto: [
          {
            text: L(
              "Draw the n and the o over the source.",
              "Dessinez le n et le o sur la source."
            ),
            action: "text:no",
          },
          {
            text: L(
              "Open Shape Coach. It shows bumpy curves and missing points, and can repair many of them.",
              "Ouvrez le Coach de formes. Il montre les courbes bosselées et les points manquants, et sait en corriger beaucoup."
            ),
            action: "panel:shape-coach",
          },
          {
            text: L(
              "Continue with the eight letters. Sketch to Release goes with you, letter by letter.",
              "Continuez avec les huit lettres. « Du croquis à la police » vous accompagne lettre par lettre."
            ),
            action: "stage:first-letters",
          },
        ],
        quiz: {
          question: L(
            "The left foot of your printed n is longer than the right one, in all prints. What now?",
            "Dans toutes les impressions, le pied gauche du n est plus long que le droit. Et maintenant ?"
          ),
          options: [
            {
              text: L(
                "Make both the same, that is cleaner",
                "Les égaliser, c'est plus propre"
              ),
              why: L(
                "Possible in a free interpretation. But it comes back in every print, so it is part of the design.",
                "Possible dans une interprétation libre. Mais il revient partout : il fait partie du dessin."
              ),
            },
            {
              text: L(
                "Keep it, and look for it in m, h and i",
                "Le garder, et le chercher dans m, h et i"
              ),
              correct: true,
              why: L(
                "Right. What comes back is the design. If the neighbours have it too, it is a rule of this type.",
                "Oui. Ce qui revient est le dessin. Si ses voisines l'ont aussi, c'est une règle de ce caractère."
              ),
            },
            {
              text: L(
                "Follow the picture exactly, bump by bump",
                "Suivre l'image exactement, bosse par bosse"
              ),
              why: L(
                "Then the ink is drawing, not you.",
                "Alors c'est l'encre qui dessine, pas vous."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Working with the picture always visible. You see that the letter fits the picture, not whether it is good.",
            "Travailler avec l'image toujours visible. Vous voyez que la lettre colle à l'image, pas si elle est bonne."
          ),
          L(
            "Copying the stem of one print and the serif of another. Measure once, then repeat your own part.",
            "Prendre le fût d'une impression et l'empattement d'une autre. Mesurez une fois, puis répétez votre propre élément."
          ),
        ],
        basedOn: ["anrt", "legitima"],
      },
      {
        id: "draw.missing",
        title: L("Invent what is missing", "Inventer ce qui manque"),
        minutes: 6,
        goal: L(
          "Add characters the old type never had, and be open about it.",
          "Ajouter les signes que le caractère n'avait pas, et le dire."
        ),
        ideas: [
          L(
            "Hardly any source is complete. Latin books have few j, k and w. Old types have no €, no @ and few accents. Keep a list of everything you had to invent.",
            "Presque aucune source n'est complète. Les livres en latin contiennent peu de j, de k et de w. Les caractères anciens n'ont ni €, ni @, et peu d'accents. Tenez la liste de tout ce que vous avez inventé."
          ),
          L(
            "Look first at other pages by the same foundry, in the same size. Then at types of the same time and place. Only then build from your own parts: a k from the stem of the h, a w from two v's.",
            "Cherchez d'abord dans d'autres pages de la même fonderie, au même corps. Puis dans des caractères de la même époque et du même lieu. En dernier lieu, construisez avec vos propres éléments : un k avec le fût du h, un w avec deux v."
          ),
          L(
            "Some old letters need a choice. The long s ſ looks like an f to most readers now. Keep it and the old ligatures as extras, and let a normal s be the default.",
            "Certaines lettres anciennes demandent un choix. Le s long ſ se lit aujourd'hui comme un f. Gardez-le en option, avec les ligatures anciennes, et laissez le s rond par défaut."
          ),
        ],
        scene: { kind: "sheet", which: "first" },
        note: L(
          "Everything the 1822 page shows of the old type.",
          "Tout ce que la page de 1822 montre du caractère ancien."
        ),
        howto: [
          {
            text: L(
              "Put what you invent on the list in the revival file.",
              "Inscrivez vos inventions dans le dossier."
            ),
            action: "file",
          },
          {
            text: L(
              "Offer the long s and old ligatures as features that readers can switch on.",
              "Proposez le s long et les ligatures anciennes comme des fonctions OpenType que l'on active."
            ),
            action: "opentype:letters.dlig",
          },
        ],
        exercise: {
          kind: "missing",
          task: L(
            "Which of these does the page above not show? Choose all of them, then click Check.",
            "Lesquels de ces signes la page ci-dessus ne montre-t-elle pas ? Choisissez-les tous, puis cliquez sur « Vérifier »."
          ),
          options: ["J", "é", "&", "?", "w", "€", "ſ", "7"],
          answer: ["é", "?", "€", "7"],
          right: L(
            "Correct. The J and w are there, although many older sources lack them.",
            "Oui. Le J et le w sont là, alors que beaucoup de sources plus anciennes ne les ont pas."
          ),
          wrong: L(
            "Not yet. Look at both lines again, to the very end.",
            "Pas encore. Relisez les deux lignes jusqu'au bout."
          ),
        },
        mistakes: [
          L(
            "Taking the missing letters from another font. They bring their own style and their own rights.",
            "Prendre les lettres manquantes dans une autre police. Elles viennent avec leur style, et avec leurs droits."
          ),
        ],
        basedOn: ["anrt"],
      },
    ],
  },
  {
    id: "text",
    title: L("Make it work in text", "Le faire fonctionner en texte"),
    lessons: [
      {
        id: "text.spacing",
        title: L("Read the spacing from the page", "Lire les approches sur la page"),
        minutes: 7,
        goal: L(
          "Give your letters the rhythm of the source.",
          "Donner à vos lettres le rythme de la source."
        ),
        ideas: [
          L(
            "Each metal letter stood on its own small block, always with the same space left and right. So you can measure it: the gap between two letters is the right side of one plus the left side of the next.",
            "Chaque lettre de plomb avait son propre bloc, avec toujours le même blanc à gauche et à droite. Cela se mesure : l'écart entre deux lettres est l'approche droite de l'une plus l'approche gauche de l'autre."
          ),
          L(
            "Begin with nn and oo. Half the gap in nn is one side of the n. Then the n helps you find all other sides. Measure in several words and take the middle value.",
            "Commencez par nn et oo. La moitié de l'écart dans nn donne une approche du n. Le n sert ensuite à trouver toutes les autres. Mesurez dans plusieurs mots et prenez la valeur médiane."
          ),
          L(
            "Leave the spaces between words out of it. The compositor made them wider or narrower to fill the line.",
            "Ne mesurez pas les espaces entre les mots. Le compositeur les élargissait ou les réduisait pour remplir la ligne."
          ),
          L(
            "Metal had almost no kerning. First space well, then kern only the pairs that still jump out.",
            "Le plomb n'avait presque pas de crénage. Réglez bien les approches, puis ne crénez que les paires qui accrochent encore l'œil."
          ),
        ],
        howto: [
          {
            text: L(
              "Set the space of n and o in your font.",
              "Réglez les approches du n et du o dans votre police."
            ),
            action: "text:nnonoonn",
          },
          {
            text: L(
              "Then go through the other letters.",
              "Passez ensuite aux autres lettres."
            ),
            action: "stage:spacing",
          },
        ],
        exercise: {
          kind: "spacing",
          task: L(
            "This is the word nos, cut out of Caslon's specimen. Set both gaps by eye until it looks even, then click Check.",
            "Voici le mot nos, découpé dans le spécimen de Caslon. Réglez les deux écarts à l'œil jusqu'à un rythme régulier, puis cliquez sur « Vérifier »."
          ),
          tolerance: 2,
        },
        mistakes: [
          L(
            "Copying the tight spacing of a large size into a text font. Small sizes had more space.",
            "Reprendre les approches serrées d'un gros corps dans un caractère de texte. Les petits corps avaient plus de blanc."
          ),
        ],
        basedOn: ["anrt"],
      },
      {
        id: "text.compare",
        title: L("Lay it next to the page", "Le comparer à la page"),
        minutes: 6,
        goal: L(
          "Compare your font with the source at real size.",
          "Comparer la police à la source, à taille réelle."
        ),
        ideas: [
          L(
            "Set the same paragraph as the original, line for line, in the same size. Print it, and lay it next to the page. On a screen you compare light with ink, and that misleads.",
            "Composez le même paragraphe que l'original, ligne à ligne, au même corps. Imprimez-le et posez-le à côté de la page. À l'écran, vous compareriez de la lumière à de l'encre, et cela trompe."
          ),
          L(
            "Step back and squint. Is yours lighter or darker? That is the first thing to correct, and it is often a few units in all stems.",
            "Reculez et plissez les yeux. Votre texte est-il plus clair ou plus noir ? C'est la première chose à corriger, souvent quelques unités sur tous les fûts."
          ),
          L(
            "Then look at the rhythm, then at single letters. A digital text is always more even than a printed one. That is no mistake.",
            "Regardez ensuite le rythme, puis les lettres une à une. Un texte numérique est toujours plus régulier qu'un texte imprimé. Ce n'est pas un défaut."
          ),
        ],
        scene: { kind: "sheet", which: "text" },
        note: L(
          "To compare with this page, set: Quousque tandem abutere, Catilina, patientia nostra? quamdiu nos etiam",
          "Pour comparer avec cette page, composez : Quousque tandem abutere, Catilina, patientia nostra? quamdiu nos etiam"
        ),
        howto: [
          {
            text: L(
              "Show the same text in the editor.",
              "Affichez le même texte dans l'éditeur."
            ),
            action:
              "text:Quousque tandem\nabutere, Catilina,\npatientia nostra?\nquamdiu nos etiam",
          },
          {
            text: L(
              "Use another revival of the same type only now, to see what others decided. Load it as a reference font.",
              "Regardez seulement maintenant un autre revival du même caractère, pour voir les choix des autres. Chargez-le comme police de référence."
            ),
            action: "panel:reference-font",
          },
        ],
        quiz: {
          question: L(
            "Your printed test is paler than the old page. Every letter fits its picture. What is likely?",
            "Votre épreuve est plus pâle que la page ancienne, et pourtant chaque lettre colle à son image. Pourquoi ?"
          ),
          options: [
            {
              text: L(
                "Your edge of the ink was too far inside",
                "Vous avez pris le bord de l'encre trop à l'intérieur"
              ),
              correct: true,
              why: L(
                "Right. A laser printer adds hardly any ink, so the weight has to be in the outlines. Make all stems a little thicker, by the same amount.",
                "Oui. Une imprimante laser n'engraisse presque pas : la graisse doit être dans le dessin. Épaississez un peu tous les fûts, de la même valeur."
              ),
            },
            {
              text: L(
                "The word spaces are too narrow",
                "Les espaces entre les mots sont trop étroites"
              ),
              why: L(
                "Narrow spaces would make the text darker.",
                "Des espaces étroites rendraient le texte plus noir."
              ),
            },
            {
              text: L("The font needs kerning", "Il manque du crénage"),
              why: L(
                "Kerning changes single pairs, not the colour of a page.",
                "Le crénage corrige des paires, pas le gris d'une page."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Judging the revival at 600% on a screen.",
            "Juger le revival à 600 % sur un écran."
          ),
        ],
        basedOn: ["anrt", "dalton"],
      },
      {
        id: "text.today",
        title: L("Make it useful today", "Le rendre utile aujourd'hui"),
        minutes: 6,
        goal: L(
          "Decide what the family needs now, and what it can do without.",
          "Décider de ce qu'il faut à la famille aujourd'hui, et de ce dont elle peut se passer."
        ),
        ideas: [
          L(
            "The old type had one weight. A bold for it never existed, so a bold is your design. Draw it with the same parts, and ask what this punchcutter might have done.",
            "Le caractère ancien n'avait qu'une graisse. Son gras n'a jamais existé : c'est donc votre création. Dessinez-le avec les mêmes éléments, en vous demandant ce qu'aurait fait ce graveur."
          ),
          L(
            "If you have sources in two sizes, you can draw both and connect them with an optical size axis. It brings back what the metal could do and one single digital drawing can't.",
            "Si vous avez des sources dans deux corps, dessinez les deux et reliez-les par un axe de taille optique. Vous retrouvez ce que savait faire le plomb et qu'un seul dessin numérique ne peut pas."
          ),
          L(
            "Italic is a design of its own, with its own source. Leaning the roman is not a revival of anything.",
            "L'italique est un dessin à part, avec sa propre source. Pencher le romain ne fait rien revivre."
          ),
        ],
        howto: [
          {
            text: L(
              "Add the accents your readers need.",
              "Ajoutez les accents dont vos lecteurs ont besoin."
            ),
            action: "stage:accents",
          },
          {
            text: L("Try a second weight.", "Essayez une deuxième graisse."),
            action: "stage:weight",
          },
          {
            text: L(
              "Measure your key parts in all sources, and see whether the family still holds together.",
              "Mesurez vos éléments clés dans toutes les sources, et voyez si la famille tient toujours."
            ),
            action: "parts",
          },
        ],
        quiz: {
          question: L(
            "Your source is a large size, for titles. You want to set books in it. What do you do?",
            "Votre source est un gros corps, pour les titres. Vous voulez composer des livres avec. Que faire ?"
          ),
          options: [
            {
              text: L(
                "Use it as it is, only smaller",
                "L'utiliser tel quel, en plus petit"
              ),
              why: L(
                "The thin strokes nearly vanish, and the letters stand too close.",
                "Les déliés disparaissent presque, et les lettres sont trop serrées."
              ),
            },
            {
              text: L(
                "Look for the same foundry's text size",
                "Chercher le corps de texte de la même fonderie"
              ),
              correct: true,
              why: L(
                "Right. The punchcutter solved your problem already. If there is none, make thin strokes and spaces larger yourself.",
                "Oui. Le graveur a déjà résolu votre problème. S'il n'existe pas, renforcez vous-même les déliés et les approches."
              ),
            },
            {
              text: L("Make everything bold", "Tout mettre en gras"),
              why: L(
                "Then the thick strokes get too dark. The thin ones were the problem.",
                "Les pleins deviendraient trop noirs. Le problème venait des déliés."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Planning nine weights before the regular is good.",
            "Prévoir neuf graisses avant que le regular soit bon."
          ),
        ],
        basedOn: ["graveur", "dalton"],
      },
    ],
  },
  {
    id: "release",
    title: L("Name and release it", "Nommer et publier"),
    lessons: [
      {
        id: "release.name",
        title: L("Find a name", "Trouver un nom"),
        minutes: 5,
        goal: L(
          "Choose a name that is free, and that says where the design comes from without misleading.",
          "Choisir un nom libre, qui évoque l'origine du dessin sans tromper."
        ),
        ideas: [
          L(
            "The name of an old typeface can be a trademark today, also when its design is free. Search the trademark registers of the places where you publish, such as TMview for Europe, and the large font shops.",
            "Le nom d'un caractère ancien peut être aujourd'hui une marque déposée, même si son dessin est libre. Cherchez dans les registres de marques des pays où vous publiez, par exemple TMview et la base de l'INPI, et chez les grands distributeurs de polices."
          ),
          L(
            "Open fonts have a rule of their own. An author can reserve a name, and then nobody else may use it for a changed version.",
            "Les polices libres ont leur propre règle. Un auteur peut réserver un nom, et personne d'autre ne peut alors l'utiliser pour une version modifiée."
          ),
          L(
            "A new name with a small link to the source works best: the printer's street, the book, a town, the punchcutter's trade. Tell the full story in the description, where names may be mentioned as facts.",
            "Le mieux est un nom nouveau, avec un petit lien vers la source : la rue de l'imprimeur, le livre, une ville, le métier du graveur. Racontez toute l'histoire dans la description, où l'on peut citer les noms comme des faits."
          ),
        ],
        howto: [
          {
            text: L(
              "Collect five names and search for each of them.",
              "Notez cinq noms et cherchez chacun d'eux."
            ),
          },
          {
            text: L(
              "Fill in the family name. The revival file then checks whether it repeats a name from your source.",
              "Remplissez le nom de famille. Le dossier vérifie ensuite s'il reprend un nom de votre source."
            ),
            action: "fontinfo:font-info-panel",
          },
        ],
        quiz: {
          question: L(
            "You revive the type of Caslon's specimen from Chiswell Street. Which name is best?",
            "Vous faites revivre le caractère du spécimen de Caslon, imprimé à Chiswell Street. Quel est le meilleur nom ?"
          ),
          options: [
            {
              text: L("Original Caslon", "Original Caslon"),
              why: L(
                "It is not the original, and many Caslons are for sale. Some of those names are protected.",
                "Ce n'est pas l'original, et de nombreux Caslon sont en vente. Certains de ces noms sont protégés."
              ),
            },
            {
              text: L(
                "Chiswell, with the story in the description",
                "Chiswell, avec l'histoire dans la description"
              ),
              correct: true,
              why: L(
                "A good direction. Now search whether somebody already uses it.",
                "Bonne piste. Cherchez maintenant si quelqu'un l'utilise déjà."
              ),
            },
            {
              text: L("Font 1734 Final 2", "Font 1734 Final 2"),
              why: L(
                "Nobody will remember it, and nobody will find it.",
                "Personne ne le retiendra, et personne ne le trouvera."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Falling in love with a name before searching for it.",
            "S'attacher à un nom avant d'avoir cherché s'il est libre."
          ),
        ],
        basedOn: ["ofl", "fr"],
      },
      {
        id: "release.credit",
        title: L("Tell the story, then release", "Raconter l'histoire, puis publier"),
        minutes: 6,
        goal: L(
          "Publish a font with a history that others can check.",
          "Publier une police dont chacun peut vérifier l'histoire."
        ),
        ideas: [
          L(
            "Say who cut the type, when and where. Say which book you used and where it is kept. Say what you changed and what you invented. Four sentences are enough.",
            "Dites qui a gravé le caractère, quand et où. Dites quel livre vous avez utilisé et où il est conservé. Dites ce que vous avez changé et ce que vous avez inventé. Quatre phrases suffisent."
          ),
          L(
            "Write “based on” and not “by”. You are the designer of the font, and the punchcutter is the author of the model.",
            "Écrivez « d'après » et non « de ». Vous êtes l'auteur de la police, et le graveur est l'auteur du modèle."
          ),
          L(
            "Show the source next to the revival in your specimen, if the terms of the scan allow it. Nothing explains your decisions better.",
            "Montrez la source à côté du revival dans votre spécimen, si les conditions de l'image le permettent. Rien n'explique mieux vos choix."
          ),
        ],
        howto: [
          {
            text: L(
              "Finish the revival file and save it as a text.",
              "Complétez le dossier et enregistrez-le comme texte."
            ),
            action: "file",
          },
          {
            text: L(
              "Fill in designer, copyright, licence and description.",
              "Remplissez l'auteur, le copyright, la licence et la description."
            ),
            action: "fontinfo:font-info-panel",
          },
          {
            text: L(
              "Export, test and publish. Sketch to Release has the list.",
              "Exportez, testez et publiez. La liste est dans « Du croquis à la police »."
            ),
            action: "stage:release",
          },
        ],
        quiz: {
          question: L("Which credit is right?", "Quelle mention est juste ?"),
          options: [
            {
              text: L("Designed by William Caslon", "Dessiné par William Caslon"),
              why: L(
                "He never saw your outlines, nor your €.",
                "Il n'a jamais vu vos contours, ni votre €."
              ),
            },
            {
              text: L("Designed by you", "Dessiné par vous"),
              why: L(
                "True, but it hides where the shapes come from.",
                "C'est vrai, mais cela cache l'origine des formes."
              ),
            },
            {
              text: L(
                "Designed by you, based on types by William Caslon in a print of 1822",
                "Dessiné par vous, d'après des caractères de William Caslon imprimés en 1822"
              ),
              correct: true,
              why: L(
                "Right. Everybody gets their share, and everybody can check the source.",
                "Oui. À chacun sa part, et chacun peut vérifier la source."
              ),
            },
          ],
        },
        mistakes: [
          L(
            "Losing the notes. After a year, nobody remembers which page it was.",
            "Perdre ses notes. Un an plus tard, personne ne sait plus de quelle page il s'agissait."
          ),
        ],
        basedOn: ["downer", "anrt"],
      },
    ],
  },
];
