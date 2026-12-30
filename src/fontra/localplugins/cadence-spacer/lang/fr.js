// The French texts, see _shared/translate.js. The terms are explained in
// docs/french-terms.md.
export const texts = {
  "Spacing table": "Table d’espacement",
  "Using: %0": "En cours : %0",
  "Save table…": "Enregistrer la table…",
  "Load a spacing table from a .txt or .csv file":
    "Charger une table d’espacement depuis un fichier .txt ou .csv",
  "Load table…": "Charger une table…",
  "Preset": "Préréglage",
  "Measurement": "Mesure",
  "From glyph": "D’après le glyphe",
  "Put the beam in the middle of the selected glyph":
    "Placer la ligne de mesure au milieu du glyphe sélectionné",
  "Overlay on": "Repères sur le canevas",
  "Show beam": "Ligne de mesure",
  "Show stem crossings": "Intersections avec les fûts",
  "Show sidebearings": "Approches actuelles",
  "Show desired sidebearings": "Approches visées",
  "Grid steps": "Pas de la grille",
  "Reference glyph": "Glyphe de référence",
  "Beam Y": "Hauteur Y",
  "Preview": "Aperçu",
  "Preview (dry run)": "Aperçu (sans modifier)",
  "Revert last run": "Annuler le dernier passage",
  "Undo the last spacing or tabular run in every glyph that was not edited since":
    "Annuler le dernier espacement ou passage en chasse fixe dans les glyphes non modifiés depuis",
  "Apply spacing": "Appliquer l’espacement",
  "Glyphs whose sidebearings follow metrics key expressions are skipped; the resulting sidebearings of the other glyphs are stored as numeric metrics keys.":
    "Les glyphes dont les approches suivent des clés de mesures sont ignorés ; pour les autres, les approches obtenues sont enregistrées comme clés de mesures chiffrées.",
  "Apply as metrics keys": "Enregistrer comme clés de mesures",
  "Only key glyphs are spaced; derived glyphs follow their metrics keys, and the result can be re-applied with Update Metrics.":
    "Seuls les glyphes clés sont espacés. Les glyphes dérivés suivent leurs clés de mesures ; « Actualiser les mesures » réapplique le résultat.",
  "editing layer(s)": "calques en cours",
  "all layers": "tous les calques",
  "all in the table": "tous ceux de la table",
  "only on the canvas": "ceux du canevas",
  "Apply to": "Appliquer à",
  "Glyphs": "Glyphes",
  "Table editor": "Modifier la table",
  "filter glyphs": "filtrer les glyphes",
  "Added a spacing-table entry.": "Entrée ajoutée à la table.",
  "Preview tabular": "Aperçu en chasse fixe",
  "Apply tabular": "Appliquer la chasse fixe",
  "Filter": "Filtrer",
  "Tabular figures": "Chiffres tabulaires",
  "Width": "Chasse",
  'Loaded the "%0" spacing table.': "Table d’espacement « %0 » chargée.",
  "Saved the spacing table as cadence-table.txt.":
    "Table d’espacement enregistrée sous cadence-table.txt.",
  "No glyph is selected.": "Aucun glyphe sélectionné.",
  "Could not load the selected glyph.": "Impossible de charger le glyphe sélectionné.",
  'Beam set to y=%0 (middle of "%1").':
    "Ligne de mesure placée à y=%0 (milieu de « %1 »).",
  'Reference "%0": %1 beam crossing(s), %2 stem(s).\nStem interval: %3 units\nCadence unit: %4 units (%5 grid steps)%6%7':
    "Référence « %0 » : %1 intersection(s), %2 fût(s).\nIntervalle entre fûts : %3 unités\nUnité de cadence : %4 unités (%5 pas)%6%7",
  'Cannot measure the reference glyph "%0": %1':
    "Impossible de mesurer le glyphe de référence « %0 » : %1",
  'Selected "%0": %1 beam crossing(s)%2': "Sélection « %0 » : %1 intersection(s)%2",
  " (odd or too few — check the beam height)":
    " (nombre impair ou trop faible : vérifiez la hauteur de mesure)",
  "Reverted %0 glyph(s).%1": "%0 glyphe(s) rétabli(s).%1",
  " Left alone, because they were edited or undone since: %0.":
    " Laissés tels quels, car modifiés ou annulés depuis : %0.",
  "Preview cancelled.": "Aperçu interrompu.",
  "The settings changed. Run Preview again.":
    "Les réglages ont changé. Relancez l’aperçu.",
  "Preview: %0 glyph(s) in the table, %1 measured successfully.":
    "Aperçu : %0 glyphe(s) dans la table, %1 mesuré(s).",
  "Another layer is being edited than in the preview. Run Preview again.":
    "Le calque en cours n’est plus celui de l’aperçu. Relancez l’aperçu.",
  " %0 carried by metrics keys.": " Dont %0 par clés de mesures.",
  "Cancelled after %0 glyph(s). Revert last run takes them back.":
    "Interrompu après %0 glyphe(s). « Annuler le dernier passage » les rétablit.",
  "Applied %0 of %1 glyph(s); %2 could not be applied.%3":
    "Appliqué à %0 glyphe(s) sur %1 ; %2 en échec.%3",
  "Applied %0 glyph(s).%1": "Appliqué à %0 glyphe(s).%1",
  "Tabular run cancelled.": "Passage en chasse fixe interrompu.",
  "Tabular preview: %0 glyph(s) with a fixed width of %1.":
    "Aperçu : %0 glyphe(s) avec une chasse fixe de %1.",
  "Tabular widths applied to %0 glyph(s).": "Chasse fixe appliquée à %0 glyphe(s).",
  '"%0" was edited: its measured sidebearings are out of date. Run Preview again to measure it anew.':
    "« %0 » a été modifié : ses approches mesurées ne sont plus à jour. Relancez l’aperçu.",
  "Glyph": "Glyphe",
  "Advance": "Chasse",
  "Fixed": "Fixe",
  "cur L": "G act.",
  "want L": "G visée",
  "cur R": "D act.",
  "want R": "D visée",
  "…and %0 more glyph(s). The full result is in the summary above.":
    "… et %0 autre(s) glyphe(s). Le résultat complet est dans le résumé ci-dessus.",
  "No preview yet — press “Preview (dry run)”.":
    "Pas encore d’aperçu : cliquez sur « Aperçu (sans modifier) ».",
  "A spacing-table entry needs a glyph name.":
    "Une entrée de la table doit avoir un nom de glyphe.",
  'An entry named "%0" already exists.': "L’entrée « %0 » existe déjà.",
  'Updated the entry for "%0".': "Entrée « %0 » mise à jour.",
  'Removed the entry for "%0".': "Entrée « %0 » supprimée.",
  "The font is read-only.": "La police est en lecture seule.",
  "Cancel": "Annuler",
  "\ncadence unit %0 (stem interval %1 / %2 steps)":
    "\nunité de cadence %0 (intervalle %1 / %2 pas)",
  'Line %0: expected "GlyphName=SIDEDEF,left,right,beam" — no "=" found.':
    "Ligne %0 : « NomDuGlyphe=CÔTÉ,gauche,droite,hauteur » attendu, « = » introuvable.",
  'Line %0: missing glyph name before "=".':
    "Ligne %0 : nom de glyphe manquant avant « = ».",
  "Line %0: expected 4 comma-separated fields (SIDEDEF,left,right,beam), got %1.":
    "Ligne %0 : 4 valeurs séparées par des virgules attendues (SIDEDEF,left,right,beam), %1 trouvée(s).",
  'Line %0: unknown side definition "%1" (expected one of %2).':
    "Ligne %0 : définition de côté « %1 » inconnue (possibles : %2).",
  'Line %0: "left" and "right" must be numbers.':
    "Ligne %0 : « left » et « right » doivent être des nombres.",
  'Line %0: "beam" must be the word "Beam" or a number.':
    "Ligne %0 : « beam » doit être le mot « Beam » ou un nombre.",
  'Line %0: duplicate entry for "%1" — later entry wins.':
    "Ligne %0 : « %1 » figure deux fois, la dernière entrée l’emporte.",
  "tabular= is present but tabularWidth= is missing (required).":
    "tabularWidth= est obligatoire avec tabular=.",
  "Could not read the spacing table (%0):\n%1":
    "Impossible de lire la table d’espacement (%0) :\n%1",
  'Unknown side definition "%0" (expected one of %1).':
    "Définition de côté « %0 » inconnue (possibles : %1).",
  "Left and right cadence units must be numbers.":
    "Les unités de cadence gauche et droite doivent être des nombres.",
  "The beam at y=%0 does not cleanly cross full stems in the reference glyph (found %1 crossing%2, expected an even number ≥ 4). Raise or lower the beam so it cuts through the stem body, not a serif, curve, or dot above it.":
    "À y=%0, la ligne de mesure ne coupe pas nettement les fûts du glyphe de référence (%1 intersection%2 ; il en faut un nombre pair, 4 au moins). Déplacez-la pour qu’elle traverse les fûts, et non un empattement, une courbe ou un point.",
  "grid-steps must be a positive number.":
    "Le pas de la grille doit être un nombre positif.",
  "The glyph has no outline to measure.": "Le glyphe n’a aucun contour à mesurer.",
  "The beam (y=%0) does not cross this glyph; the stem side was measured at the extreme instead.":
    "La ligne de mesure (y=%0) ne coupe pas ce glyphe ; la mesure a été prise à son extrémité.",
  "The beam (y=%0) crosses this glyph an odd number of times (%1); one side may be measured at the wrong edge.":
    "La ligne de mesure (y=%0) coupe ce glyphe un nombre impair de fois (%1) ; un côté est peut-être mal mesuré.",
  '"%0" is not in the font': "« %0 » n’est pas dans la police",
  '"%0" could not be loaded in layer "%1".':
    "« %0 » n’a pas pu être chargé dans le calque « %1 ».",
  '"%0" could not be loaded.': "« %0 » n’a pas pu être chargé.",
  'Could not measure the reference glyph "%0". %1':
    "Impossible de mesurer le glyphe de référence « %0 ». %1",
  'Glyph "%0" is not in the font.': "Le glyphe « %0 » n’est pas dans la police.",
  "Glyph is locked; skipped.": "Glyphe verrouillé, ignoré.",
  "No editable layer for this glyph. Open a glyph (or pick a layer) before running the spacer.":
    "Aucun calque modifiable. Ouvrez d’abord un glyphe, ou choisissez un calque.",
  "No outline to measure.": "Aucun contour à mesurer.",
  "Could not measure the glyph.": "Le glyphe n’a pas pu être mesuré.",
  "No layer was being edited; the glyph's only layer was used.":
    "Aucun calque en cours : le seul calque du glyphe a été utilisé.",
  "Auto-space %0 (Cadence Spacer)": "espacer %0 (Cadence Spacer)",
  "The font is read-only — nothing was changed.":
    "La police est en lecture seule : rien n’a changé.",
  "Nothing to apply.": "Rien à appliquer.",
  "Already at the desired sidebearings — nothing to do.":
    "Les approches sont déjà bonnes.",
  "The edit did not reach the font.": "La modification n’est pas parvenue à la police.",
  "Expected an advance width of %0, found %1.": "Chasse de %0 attendue, %1 trouvée.",
  "Applied (the advance width was clamped to stay positive).":
    "Appliqué (chasse limitée pour rester positive).",
  "Applied.": "Appliqué.",
  "The edit could not be verified — nothing may have changed.":
    "Modification non vérifiée : rien n’a peut-être changé.",
  " Saved sidebearings as metrics keys (%0).":
    " Approches enregistrées comme clés de mesures (%0).",
  " The %0 could not be stored as a metrics key because the layers have different sidebearings.":
    " %0 : pas de clé de mesures possible, car les approches diffèrent selon les calques.",
  "Not in the font.": "Absent de la police.",
  "Glyph is locked.": "Glyphe verrouillé.",
  "No editable layer for this glyph.": "Aucun calque modifiable pour ce glyphe.",
  "This font is read-only — cannot apply auto-spacing.":
    "Police en lecture seule : espacement impossible.",
  'The reference glyph could not be measured in layer "%0"; the default instance was used instead.':
    "Le glyphe de référence n’a pas pu être mesuré dans le calque « %0 » ; l’instance par défaut a servi à sa place.",
  'Layer "%0" was spaced with the unit of "%1": the reference glyph could not be measured in it.':
    "Le calque « %0 » a été espacé avec l’unité de « %1 », faute de pouvoir y mesurer le glyphe de référence.",
  "the current location": "la position actuelle",
  "Sidebearings or advance width follow metrics keys (carried by the key glyph); skipped.":
    "Approches ou chasse liées par des clés de mesures, ignoré.",
  "This font is read-only — cannot apply tabular widths.":
    "Police en lecture seule : chasse fixe impossible.",
  "applied": "appliqué",
};
