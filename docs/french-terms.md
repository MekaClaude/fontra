# French terms

The French of the interface, the modules and the courses uses the words of French type
designers, not literal translations. Keep to this list, so that one thing has one name
everywhere. Where French designers say the English word, we do too.

## Sources

- [Glyphs tutorials in French](https://glyphsapp.com/fr/learn): spacing, kerning, paths,
  diacritics, variable fonts, components, OpenType features, vertical metrics.
- [FontLab TypeTool 3 manual in French](https://help.fontlab.com/pdf/TT3WinMan-fr.pdf).
- [Jules Durand, Création typographique](https://jules-durand.fr/creation-typographique).
- French documentation of Adobe, Microsoft and MDN for the names of OpenType features.

## The font and the drawing

| English                          | French                                 |
| -------------------------------- | -------------------------------------- |
| font / typeface                  | police / caractère                     |
| glyph, layer, background         | glyphe, calque, fond                   |
| master, source, designspace      | master, source, designspace            |
| manufacturer, designer           | fonderie, designer                     |
| font info                        | informations de police                 |
| component, anchor, guideline     | composant, ancre, repère               |
| contour, path direction          | contour, sens du contour               |
| point, off-curve point, handle   | point, point de contrôle, poignée      |
| extremes, start point            | points extrêmes, point de départ       |
| smooth / corner point            | point lisse / angulaire                |
| stroke, stroke weight            | trait, épaisseur du trait              |
| curvature comb, kink             | peigne, cassure                        |
| snapping                         | magnétisme                             |
| proof, waterfall, spacing string | épreuve, waterfall, texte d’espacement |
| plug-in                          | module                                 |

## Styles, metrics and spacing

| English                             | French                                            |
| ----------------------------------- | ------------------------------------------------- |
| weight; light, regular, bold, black | graisse ; maigre, romain, gras, noir              |
| width (axis), condensed             | chasse, étroit                                    |
| slant, optical size                 | inclinaison, taille optique                       |
| type size, text / display           | corps, texte / titrage                            |
| sidebearing, advance width          | approche, chasse                                  |
| spacing, kerning, tracking          | espacement, crénage (créner), interlettrage       |
| metrics key                         | clé de mesures                                    |
| vertical metrics, line height       | mesures verticales, interlignage                  |
| baseline, x-height, cap height      | ligne de base, hauteur d’x, hauteur des capitales |
| ascender, descender, overshoot      | ascendante, descendante, dépassement              |
| lowercase, uppercase, em            | bas de casse, capitales, cadratin                 |

## Parts of letters

| English                           | French                                       |
| --------------------------------- | -------------------------------------------- |
| stem, bowl, counter               | fût, panse, contreforme                      |
| arch, shoulder, crossbar          | arche, épaule, traverse                      |
| serif, terminal, aperture         | empattement, terminaison, ouverture          |
| ear, loop, tail, leg, spur, spine | oreille, boucle, queue, jambe, éperon, épine |
| apex, vertex, crotch              | sommet, pointe, fourche                      |
| thick / thin, stress              | plein / délié, axe                           |
| ink trap                          | piège à encre                                |
| double-storey a / g               | a à crosse / g à lunettes                    |

## OpenType

| English                            | French                               |
| ---------------------------------- | ------------------------------------ |
| feature, tag, script               | fonction, balise, écriture           |
| alternates, stylistic set          | variantes, jeu stylistique           |
| standard / discretionary ligatures | ligatures standard / conditionnelles |
| small caps, swash                  | petites capitales, lettres ornées    |
| lining / old-style figures         | chiffres alignés / elzéviriens       |
| tabular / proportional figures     | chiffres tabulaires / proportionnels |

## Style

- Short: a label must fit its button or its panel. Use the infinitive for commands
  ("Rompre le contour"), and "vous" in sentences.
- Use ’ for the apostrophe, « » for quotes, and a no-break space before : ; ? ! » % and
  after «.
- Quote a label exactly as the interface shows it.

## Where the texts are

- Interface texts with a key: `src-js/fontra-core/assets/lang/fr.js`. See
  [localization.md](localization.md).
- Longer interface texts use the English text as the key: `translateText()` in
  `src-js/fontra-core/src/translate-text.js`, with the French in `texts-fr.js`,
  `texts-fr-guide.js` (Feature Guide, mini tutorials) and `texts-fr-advice.js` (drawing
  advice), next to `fr.js`.
- Modules: `translate()` in the module's `texts.js`, with the French in its `lang/fr.js`,
  and the lessons in `lang/fr-lessons.js`. See
  `src/fontra/localplugins/_shared/translate.js`.
- The desktop app: `translate()` and the French texts are in `fontra-pak/translations.py`.
  It follows the language setting of the editor.

A text without a translation is shown in English. So after changing an English text,
change its key in the French file, too.
