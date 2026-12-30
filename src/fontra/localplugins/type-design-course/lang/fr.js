// The French texts, see _shared/translate.js. The terms are explained in
// docs/french-terms.md.
import { lessons } from "./fr-lessons.js";

export const texts = {
  ...lessons,
  "← Previous": "← Précédente",
  "primary foundation": "fondation principale",
  "secondary": "lettre dérivée",
  "arch family": "famille de l’arche",
  "bowl family": "famille de la panse",
  "diagonal family": "famille des diagonales",
  "capital foundation": "fondation des capitales",
  "Type Design School": "École de dessin de caractères",
  "The course could not be loaded.": "Le cours n’a pas pu être chargé.",
  "Loading the course…": "Chargement du cours…",
  "search the lessons": "chercher une leçon",
  "No lesson mentions that.": "Aucune leçon n’en parle.",
  "A course in type design": "Un cours de dessin de caractères",
  "%0 of %1 lessons done": "%0 leçons terminées sur %1",
  "Continue →": "Continuer →",
  "Start the course →": "Commencer le cours →",
  "Glossary": "Glossaire",
  "Letter audit": "Examen des lettres",
  "From the preset to a QA-checked export, one step at a time":
    "Du préréglage à l’export contrôlé, étape par étape",
  "Guided studio (%0/%1)": "Atelier guidé (%0/%1)",
  "Forget every tick: the course starts from the beginning again":
    "Effacer toutes les coches et reprendre le cours au début",
  "Forget every lesson and check you ticked?\n\nThis cannot be undone.":
    "Effacer toutes les leçons et vérifications cochées ?\n\nC’est définitif.",
  "Start over": "Tout recommencer",
  "%0 copied to the clipboard.": "%0 copié.",
  "The .fontra, .designspace or .ufo the workflow reads":
    "Le fichier .fontra, .designspace ou .ufo à traiter",
  "Lesson: %0": "Leçon : %0",
  "The workflow config that runs automation, export and QA":
    "La configuration qui lance l’automatisation, l’export et le contrôle qualité",
  "Copy workflow.json": "Copier workflow.json",
  "Run it from the folder that holds workflow.json":
    "À lancer depuis le dossier qui contient workflow.json",
  "The command": "La commande",
  "Copy command": "Copier la commande",
  "Guided studio": "Atelier guidé",
  "Preset, design, automation, QA, export: tick each step when it is done. The workflow buttons give you the exact config and command to run.":
    "Préréglage, dessin, automatisation, contrôle qualité, export : cochez chaque étape terminée. Les boutons vous donnent la configuration et la commande exactes.",
  "%0 of %1 steps done. Next: %2.": "%0 étapes terminées sur %1. Ensuite : %2.",
  "All %0 steps done.": "Les %0 étapes sont terminées.",
  "Font source": "Fichier source",
  "On the canvas: %0.": "Sur le canevas : %0.",
  "Not in this font yet: %0.": "Absents de cette police : %0.",
  "Could not show the glyphs: %0": "Impossible d’afficher les glyphes : %0",
  "You are done with this phase when…": "Cette phase est terminée quand…",
  "← All phases": "← Toutes les phases",
  "Do this": "À faire",
  "Before you move on": "Avant de continuer",
  "Watch out for": "À surveiller",
  "In Fontra": "Dans Fontra",
  "The glyph you are on": "Le glyphe en cours",
  "The glyphs of this lesson": "Les glyphes de cette leçon",
  "Add these glyphs to the text on the canvas":
    "Ajouter ces glyphes au texte du canevas",
  "Practise %0 →": "S’exercer sur %0 →",
  "Mark as not done": "Marquer comme non terminée",
  "Mark this lesson done ✓": "Marquer comme terminée ✓",
  "Next lesson →": "Leçon suivante →",
  "%0 of %1 checklist items ticked": "%0 points cochés sur %1",
  "Back to the phase": "Retour à la phase",
  "Common mistake: %0": "Erreur courante : %0",
  "Open the Glyph Advisor panel": "Ouvrir le panneau Conseils de dessin",
  "Glyph Advisor →": "Conseils de dessin →",
  "Check your capital against these, one at a time. A check you cannot answer is a thing to go and look at.":
    "Comparez votre capitale à chacun de ces points. Celui auquel vous ne savez pas répondre mérite un nouvel examen.",
  "I have checked this letter": "J’ai examiné cette lettre",
  "← All letters": "← Toutes les lettres",
  "Reference": "Référence",
  "Twenty-six capitals, each with a handful of checks. They are comparisons rather than measurements: the bar of the H is compared with the centre of the letter, the leg of the L with the arm of the E.":
    "Vingt-six capitales, avec quelques points à vérifier pour chacune. Il s’agit de comparer plutôt que de mesurer : la traverse du H avec le centre de la lettre, la jambe du L avec le bras du E.",
  "← Back to the course": "← Retour au cours",
  "search the glossary": "chercher dans le glossaire",
  "Nothing matches that.": "Aucun résultat.",
  "Latin text family": "Famille latine de texte",
  "Choose the preset": "Choisir le préréglage",
  "Start a Latin text family. The preset fixes the axes, the glyph set and the order of the work.":
    "Commencez une famille latine de texte. Le préréglage fixe les axes, le jeu de glyphes et l’ordre du travail.",
  "Draw o, n, then the DNA letters": "Dessiner o, n, puis les lettres-mères",
  "Set the counter and stem rhythm first; the rest of the lowercase derives from those shapes.":
    "Fixez d’abord le rythme des fûts et des contreformes ; le reste des bas de casse en découle.",
  "Run the automation steps": "Lancer l’automatisation",
  "Suggest components, position diacritics from real anchors, then let smart-compose record suggestions for variable glyphs. Nothing is applied without review.":
    "Des composants sont proposés, les diacritiques sont placés d’après les ancres, puis smart-compose suggère des glyphes variables. Rien n’est appliqué sans relecture.",
  "Pass the QA gate": "Passer le contrôle qualité",
  "Checksums, a TTX round trip and Font Bakery must pass before anything ships.":
    "Sommes de contrôle, aller-retour TTX et Font Bakery doivent réussir avant toute diffusion.",
  "Export the family": "Exporter la famille",
  "Static TTF/OTF, a variable TTF, WOFF2 files and the editable sources, built with fontmake/ufo2ft.":
    "TTF/OTF statiques, TTF variable, WOFF2 et sources modifiables, produits avec fontmake/ufo2ft.",
  "Phase %0 · %1/%2 done": "Phase %0 · %1/%2 terminées",
  "Phase %0 · %1": "Phase %0 · %1",
  "glyph": "glyphe",
  " (also: %0)": " (aussi : %0)",
};
