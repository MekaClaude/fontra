// The French texts of the Feature Guide, its mini tutorials and Shape Coach, see src/translate-text.js. The terms are explained in
// docs/french-terms.md.
export const texts = {
  "Components": "Composants",
  "Editor UI": "Interface de l’éditeur",
  "Automation & export": "Automatisation et export",
  "Learning & help": "Apprentissage et aide",
  "Plugins": "Modules",
  "Component from Selection": "Composant d’après la sélection",
  "Turn selected contours into a reusable part glyph and leave a component in their place.":
    "Transforme les contours sélectionnés en élément réutilisable et met un composant à leur place.",
  "Select one or more contours in Type Design (click a contour with the pointer tool).":
    "Sélectionnez un ou plusieurs contours sur le canevas (cliquez sur un contour avec l’outil Sélection).",
  "Right-click and choose “Component from Selection”.":
    "Faites un clic droit et choisissez « Composant d’après la sélection ».",
  "Name the part (default: _part.<glyph>); the prefix _part., _corner. or _smart. keeps it non-exporting.":
    "Nommez l’élément (par défaut : _part.<glyphe>). Avec le préfixe _part., _corner. ou _smart., il n’est pas exporté.",
  "The contours move verbatim into the new part and a component referencing it appears in the glyph.":
    "Les contours passent tels quels dans le nouvel élément, et un composant qui y renvoie apparaît dans le glyphe.",
  "Stop redrawing the same shape in every glyph. One source of truth means one edit updates the whole family.":
    "Ne plus redessiner la même forme dans chaque glyphe. Avec une seule source, une modification met à jour toute la famille.",
  "Keeping stem, bowl and arch weights identical across a family.":
    "Garder des fûts, des panses et des arches identiques dans toute la famille.",
  "Building a part library as you draw the first glyphs.":
    "Constituer une bibliothèque d’éléments dès les premiers glyphes.",
  "Producing variable parts: with no layer selected, the extraction runs on every layer that has the contours.":
    "Créer des éléments variables : si aucun calque n’est sélectionné, l’extraction se fait sur tous les calques qui contiennent ces contours.",
  "Type Design → right-click menu": "Canevas → clic droit",
  "MCP tool component_from_selection": "Outil MCP component_from_selection",
  "CLI: fontra-cli glyph component-from-selection <font> <glyph> 0,2 --part-name _part.shoulder --write":
    "CLI : fontra-cli glyph component-from-selection <font> <glyph> 0,2 --part-name _part.shoulder --write",
  "Part Library": "Bibliothèque d’éléments",
  "A read-only inventory of the font's parts: kind, masters, connection anchors, dependents and orphans.":
    "Inventaire des éléments de la police, sans rien modifier : type, masters, ancres de raccord, glyphes qui en dépendent et éléments orphelins.",
  "Call part_library (MCP) or fontra-cli font parts <font>.":
    "Appelez part_library (MCP) ou fontra-cli font parts <font>.",
  "Read each part's usedBy list to see which glyphs share it.":
    "Lisez la liste usedBy de chaque élément pour savoir quels glyphes le partagent.",
  "An orphan part (usedBy empty) is dead weight: delete it or reuse it.":
    "Un élément orphelin (usedBy vide) ne sert à rien : supprimez-le ou réutilisez-le.",
  "Make the component library visible, so reuse is proven rather than assumed.":
    "Rendre la bibliothèque visible, pour constater le réemploi au lieu de le supposer.",
  "Auditing which shapes are really shared.":
    "Vérifier quelles formes sont vraiment partagées.",
  "Cleaning up unused parts before shipping.":
    "Supprimer les éléments inutilisés avant la livraison.",
  "Finding a part's connection anchors when building the next glyph.":
    "Retrouver les ancres de raccord d’un élément pour construire le glyphe suivant.",
  "MCP tool part_library": "Outil MCP part_library",
  "CLI: fontra-cli font parts <font>": "CLI : fontra-cli font parts <font>",
  "Part Health Report": "État des composants",
  "A read-only health check for the component graph, before interpolation or export fails.":
    "Contrôle des composants, sans rien modifier, avant que l’interpolation ou l’export n’échoue.",
  "Call part_health (MCP) or fontra-cli font health <font>.":
    "Appelez part_health (MCP) ou fontra-cli font health <font>.",
  "Fix errors first (they break interpolation or export), then warnings.":
    "Corrigez d’abord les erreurs (elles bloquent l’interpolation ou l’export), puis les avertissements.",
  "Each issue names its check, severity, glyph and a message.":
    "Chaque problème indique le contrôle, la gravité, le glyphe et un message.",
  "Surface the problems that otherwise appear as a cryptic build error much later.":
    "Montrer les problèmes qui, sinon, donnent bien plus tard une erreur d’export incompréhensible.",
  "Catching component mismatches across masters (the InterpolationError condition).":
    "Repérer les composants qui diffèrent d’un master à l’autre (cause d’InterpolationError).",
  "Spotting mixed path+component layers that a TTF build will decompose.":
    "Repérer les calques qui mêlent contours et composants, que l’export TTF décomposera.",
  "Finding deep nesting, missing components, cycles and missing connection anchors.":
    "Trouver les imbrications profondes, les composants manquants, les boucles et les ancres de raccord absentes.",
  "MCP tool part_health": "Outil MCP part_health",
  "CLI: fontra-cli font health <font>": "CLI : fontra-cli font health <font>",
  "Recipe Planner": "Plan de construction",
  "Turns the glyph-DNA build records into an ordered, suggest-only component plan for one glyph.":
    "À partir de la parenté entre les lettres, propose dans l’ordre les composants qui construisent un glyphe.",
  "Call plan_recipe (MCP) or fontra-cli workflow recipe <font> <glyph>.":
    "Appelez plan_recipe (MCP) ou fontra-cli workflow recipe <font> <glyph>.",
  "Read the steps: copy_glyph, add_component (with anchor-snapped transforms), set_anchors, set_glyph_layer.":
    "Lisez les étapes : copy_glyph, add_component (avec positions calées sur les ancres), set_anchors, set_glyph_layer.",
  "Apply a step with the real tool, dry_run=True first. The planner never writes.":
    "Appliquez une étape avec l’outil correspondant, d’abord avec dry_run=True. Le plan n’écrit jamais rien.",
  "Make the knowledge base (“m is built from n's arch”) executable advice instead of prose.":
    "Transformer un conseil (« le m se construit sur l’arche du n ») en étapes à suivre.",
  "Knowing which glyph to start from and which parts to place.":
    "Savoir de quel glyphe partir et quels éléments placer.",
  "Seeing which DNA parts have no matching part glyph yet (missingParts).":
    "Voir quels éléments n’ont pas encore de glyphe (missingParts).",
  "Diffing the proposal against the glyph's current components.":
    "Comparer la proposition aux composants actuels du glyphe.",
  "MCP tool plan_recipe": "Outil MCP plan_recipe",
  "CLI: fontra-cli workflow recipe <font> <glyph>":
    "CLI : fontra-cli workflow recipe <font> <glyph>",
  "Align Component to Anchor": "Aligner un composant sur une ancre",
  "Snaps an already placed component so its _anchor lands exactly on the base glyph's anchor.":
    "Cale un composant déjà placé pour que son _ancre tombe exactement sur l’ancre du glyphe de base.",
  "Give the part an anchor like _connect and the base a matching connect anchor.":
    "Donnez à l’élément une ancre telle que _connect, et à la base une ancre connect.",
  "Call align_component (MCP) or fontra-cli glyph align-component <font> <glyph> <component> --anchor connect --write.":
    "Appelez align_component (MCP) ou fontra-cli glyph align-component <font> <glyph> <component> --anchor connect --write.",
  "Omit the anchor to auto-pick the first matching _X / X pair.":
    "Sans ancre précisée, la première paire _X / X qui correspond est utilisée.",
  "Anchor-linked parts stay attached when the base moves; alignment should be a command, not manual nudging.":
    "Les éléments liés par une ancre suivent la base quand elle bouge. L’alignement doit être une commande, pas un réglage à la main.",
  "Joining shoulders to stems, tails to bowls, serifs to corners.":
    "Raccorder les épaules aux fûts, les queues aux panses, les empattements aux angles.",
  "Keeping rotation, scale and skew while fixing the translation.":
    "Corriger la position en gardant la rotation, l’échelle et l’inclinaison.",
  "MCP tool align_component": "Outil MCP align_component",
  "CLI: fontra-cli glyph align-component ...":
    "CLI : fontra-cli glyph align-component ...",
  "Part Badges": "Étiquettes des éléments",
  "Glyphs named _part.*, _corner.* or _smart.* show a coloured PART, CORNER or SMART badge in the glyph grid and glyph search.":
    "Les glyphes nommés _part.*, _corner.* ou _smart.* portent une étiquette colorée PART, CORNER ou SMART dans la vue d’ensemble et la recherche de glyphes.",
  "Just name a glyph with one of the part prefixes.":
    "Donnez simplement à un glyphe un nom qui commence par l’un de ces préfixes.",
  "Look for the badge next to its name in the font overview and the glyph search list.":
    "L’étiquette apparaît à côté du nom dans la vue d’ensemble et dans la recherche de glyphes.",
  "Make non-exporting helper glyphs obvious at a glance, so they are not mistaken for real letters.":
    "Distinguer d’un coup d’œil les glyphes auxiliaires, non exportés, des vraies lettres.",
  "Navigating a growing part library.":
    "S’y retrouver dans une bibliothèque d’éléments qui grandit.",
  "Understanding why a glyph does not appear in the exported font (leading underscore = non-exporting).":
    "Comprendre pourquoi un glyphe est absent de la police exportée (un tiret bas au début du nom : non exporté).",
  "Font overview": "Vue d’ensemble",
  "Glyph search": "Recherche de glyphes",
  "Variable Components": "Composants variables",
  "A component can carry its own designspace location, so one part serves many masters or parameters.":
    "Un composant peut avoir sa propre position dans le designspace : un seul élément sert à plusieurs masters ou réglages.",
  "Select a component in the editor.": "Sélectionnez un composant dans l’éditeur.",
  "Edit the Location values in the Selection Info panel: each axis of the component glyph gets a slider.":
    "Modifiez sa position dans le panneau Infos de la sélection : chaque axe du composant a son curseur.",
  "Use the checkbox on a global axis to inherit the current font location, or the reset button to clear.":
    "Cochez la case d’un axe global pour suivre la position actuelle de la police, ou réinitialisez la valeur.",
  "Reuse one shape across weights, widths and local parameters (the standards-based form of a “smart component”).":
    "Réutiliser une forme dans toutes les graisses, chasses et réglages locaux (la version normalisée du « composant intelligent »).",
  "Smart parts: narrow vs wide shoulders from one part.":
    "Éléments intelligents : une épaule étroite ou large à partir d’un seul élément.",
  "Keeping a component in sync when the base glyph changes.":
    "Garder un composant à jour quand le glyphe de base change.",
  "Selection Info panel → component Location section":
    "Panneau Infos de la sélection → Position du composant",
  "VARC Export (variable composites)": "Export VARC (composites variables)",
  "Writes composite glyphs as VARC records (ISO Open Font Format 5) instead of flattening them into outlines.":
    "Écrit les glyphes composites sous forme de données VARC (ISO Open Font Format 5) au lieu de les décomposer en contours.",
  "Have a compiled TrueType font (.ttf with glyf outlines).":
    "Partez d’une police TrueType compilée (.ttf avec contours glyf).",
  "Preview: fontra-cli font export-varc <font>.ttf --destination out.ttf":
    "Aperçu : fontra-cli font export-varc <font>.ttf --destination out.ttf",
  "Write: add --write (requires FONTRA_MCP_ALLOW_WRITES=1).":
    "Écriture : ajoutez --write (demande FONTRA_MCP_ALLOW_WRITES=1).",
  "Optionally limit with --glyphs Aacute,colon.":
    "Pour limiter à certains glyphes : --glyphs Aacute,colon.",
  "Keep components as components in the binary: smaller files and preserved reuse, per the VARC specification.":
    "Garder les composants dans le fichier final : fichiers plus légers et réemploi conservé, selon la spécification VARC.",
  "CJK and large families where composite data matters.":
    "Polices CJC et grandes familles, où les composites pèsent lourd.",
  "Moving component translation variations from gvar into the VARC variation store.":
    "Déplacer les variations de position des composants de gvar vers VARC.",
  "Inspection: the exported table round-trips through fontTools and Fontra.":
    "Contrôle : la table exportée se relit avec fontTools et Fontra.",
  "MCP tool export_varc": "Outil MCP export_varc",
  "CLI: fontra-cli font export-varc ...": "CLI : fontra-cli font export-varc ...",
  "Core API: fontra.core.varc.convertCompositesToVARC":
    "API : fontra.core.varc.convertCompositesToVARC",
  "Studio: Workspaces and Tabs": "Studio : espaces de travail et onglets",
  "Arrange the editor around your work: workspaces for each task, tabs at both sides, and panels as cards that you can move.":
    "Organisez l’éditeur autour de votre travail : un espace pour chaque tâche, des onglets des deux côtés et des panneaux en cartes à déplacer.",
  "Click Draw, Space, Learn or Focus in the bar at the top. Each workspace has its own tabs and tools.":
    "Cliquez sur Dessin, Espacement, Apprendre ou Concentration dans la barre du haut. Chaque espace a ses onglets et ses outils.",
  "Click a tab to see its cards. Click the arrow of a card to fold or unfold it.":
    "Cliquez sur un onglet pour voir ses cartes. Cliquez sur la flèche d’une carte pour la replier ou la déplier.",
  "Drag a card to another place or another tab. The … button of a card has more choices, such as Detach.":
    "Faites glisser une carte ailleurs ou vers un autre onglet. Le bouton … d’une carte offre d’autres choix, comme Détacher.",
  "Click + beside the tabs for a new tab, or “Add a module” at the bottom of a tab for another card.":
    "Cliquez sur + à côté des onglets pour en créer un, ou sur « Ajouter un module » en bas d’un onglet pour ajouter une carte.",
  "Click “Build your studio” to choose the tools, tabs and modules on one screen. Type a name and save it as your own workspace.":
    "Cliquez sur « Composer votre studio » pour choisir outils, onglets et modules sur un seul écran. Donnez un nom et enregistrez votre propre espace.",
  "Press Tab to hide everything around the canvas, and Tab again to bring it back.":
    "Appuyez sur Tab pour tout masquer autour du canevas, et de nouveau sur Tab pour tout réafficher.",
  "Drawing, spacing and learning need different tools. Show what you need now, and keep the rest out of the way.":
    "Dessiner, espacer et apprendre demandent des outils différents. Affichez ce qu’il vous faut et masquez le reste.",
  "Giving the canvas more room on a small screen.":
    "Donner plus de place au canevas sur un petit écran.",
  "Keeping your spacing panels together in one tab.":
    "Réunir les panneaux d’espacement dans un seul onglet.",
  "Going back to a clean start: open “Workspace options” (…) and choose Reset.":
    "Repartir de zéro : ouvrez « Options de l’espace de travail » (…) et choisissez Réinitialiser.",
  "Top bar → Draw, Space, Learn, Focus":
    "Barre du haut → Dessin, Espacement, Apprendre, Concentration",
  "Top bar → Workspace options (…)":
    "Barre du haut → Options de l’espace de travail (…)",
  "Top bar → Build your studio": "Barre du haut → Composer votre studio",
  "Font Map": "Carte de la police",
  "See your letters as families that grow from a few key letters, with what is drawn and what comes next.":
    "Vos lettres par familles, à partir de quelques lettres clés, avec ce qui est dessiné et ce qui vient ensuite.",
  "Click Map in the top bar.": "Cliquez sur Carte dans la barre du haut.",
  "Choose Lowercase, Capitals or Figures.":
    "Choisissez Bas de casse, Capitales ou Chiffres.",
  "Start with the two large letters, such as n and o. The lines show which letters grow from them.":
    "Commencez par les deux grandes lettres, par exemple n et o. Les lignes montrent celles qui en découlent.",
  "Grey letters are not drawn yet. Click “Next: draw …” to open the letter that the map suggests.":
    "Les lettres grises ne sont pas encore dessinées. Cliquez sur « Ensuite : dessiner … » pour ouvrir la lettre proposée.",
  "Click any letter to open it on the canvas. Drag to move around, and scroll to zoom.":
    "Cliquez sur une lettre pour l’ouvrir sur le canevas. Faites glisser pour vous déplacer, défilez pour zoomer.",
  "Press Escape, or click “Back to the canvas”, to close the map.":
    "Appuyez sur Échap ou cliquez sur « Retour au canevas » pour fermer la carte.",
  "Letters share parts. Draw the ones that decide the shapes first, and the others follow more easily.":
    "Les lettres partagent des formes. Dessinez d’abord celles qui les fixent, les autres suivront plus facilement.",
  "Knowing which letter to draw next.": "Savoir quelle lettre dessiner ensuite.",
  "Seeing how far you are, such as “12 of 26 drawn”.":
    "Voir où vous en êtes, par exemple « 12 sur 26 dessinés ».",
  "Finding the letters to check after you change the n.":
    "Trouver les lettres à revoir après une modification du n.",
  "Top bar → Map": "Barre du haut → Carte",
  "View menu → The font as one map": "Menu Affichage → Toute la police sur une carte",
  "Screenshots": "Captures d’écran",
  "Take a picture of your letters, look at it, then save or copy it.":
    "Prenez une image de vos lettres, regardez-la, puis enregistrez-la ou copiez-la.",
  "Click the camera in the status bar, at the bottom right.":
    "Cliquez sur l’appareil photo de la barre d’état, en bas à droite.",
  "Choose what to show: Window (in the desktop app), Canvas, or Preview for only the text.":
    "Choisissez ce qu’il faut montrer : Fenêtre (application de bureau), Canevas, ou Aperçu pour le texte seul.",
  "Click “Save…” to keep the picture as a file, or Copy to paste it somewhere else.":
    "Cliquez sur « Enregistrer… » pour garder l’image dans un fichier, ou sur Copier pour la coller ailleurs.",
  "Click beside the picture, or press Escape, to close it.":
    "Cliquez à côté de l’image ou appuyez sur Échap pour la fermer.",
  "Show your work, or keep a picture of today to compare with later.":
    "Montrer votre travail, ou garder une image du jour pour comparer plus tard.",
  "Asking somebody for feedback.": "Demander un avis.",
  "Keeping a record of how a letter changed.":
    "Garder une trace de l’évolution d’une lettre.",
  "A clean picture of a word, without points and guides.":
    "Une image nette d’un mot, sans points ni repères.",
  "Status bar → camera": "Barre d’état → appareil photo",
  "View menu → Take a Screenshot": "Menu Affichage → Faire une capture d’écran",
  "Sidebar Rail: Scrolling and Grouping": "Barre d’onglets : défilement et groupes",
  "The vertical tab rail now scrolls when crowded, uses denser tabs, and separates core panels from extension panels.":
    "La barre d’onglets verticale défile quand elle est pleine, serre ses onglets et sépare les panneaux de base de ceux des modules.",
  "Click a tab to open its panel; the rail scrolls the selected tab into view.":
    "Cliquez sur un onglet pour ouvrir son panneau. La barre défile pour que l’onglet reste visible.",
  "A thin divider separates the core Fontra panels from plugin/extension panels.":
    "Un filet sépare les panneaux de Fontra de ceux des modules.",
  "Scroll the rail with the wheel or trackpad when there are many panels.":
    "S’il y a beaucoup de panneaux, défilez avec la molette ou le pavé tactile.",
  "Many plugins mean many tabs; the rail should stay usable instead of running off the screen.":
    "Beaucoup de modules, c’est beaucoup d’onglets. La barre doit rester utilisable sans sortir de l’écran.",
  "Small screens with a full plugin load-out.":
    "Petits écrans avec tous les modules activés.",
  "Finding the panel you just opened in a long list.":
    "Retrouver le panneau que vous venez d’ouvrir dans une longue liste.",
  "Left and right sidebar tab rails": "Barres d’onglets à gauche et à droite",
  "Tools Toolbar Position": "Position de la barre d’outils",
  "The drawing-tools toolbar can sit at the top or the bottom of the editor, anchored to the visible viewport.":
    "La barre d’outils peut se placer en haut ou en bas de l’éditeur, toujours visible dans la fenêtre.",
  "Open the Settings panel (gear tab).": "Ouvrez le panneau Réglages (roue dentée).",
  "Under Toolbar, toggle “Toolbar at Bottom”.":
    "Sous Barre d’outils, cochez « Barre d’outils en bas ».",
  "“Show All Tools” flattens every subtool into the toolbar.":
    "« Afficher tous les outils » met tous les outils groupés dans la barre.",
  "Give the hand a comfortable place for the tools and never hide them behind the window edge.":
    "Garder les outils à portée de main, jamais cachés derrière le bord de la fenêtre.",
  "Tablet-style drawing with the toolbar near the bottom.":
    "Dessiner sur tablette, avec les outils près du bas.",
  "Narrow windows: the toolbar wraps and stays in view instead of overflowing.":
    "Fenêtres étroites : la barre passe à la ligne et reste visible.",
  "Settings panel → Toolbar": "Panneau Réglages → Barre d’outils",
  "Settings Panel": "Panneau Réglages",
  "One place for the theme, toolbar options, editor appearance layers and application behaviours.":
    "Un seul endroit pour le thème, la barre d’outils, l’affichage du canevas et le comportement de l’application.",
  "Click the gear tab in the left sidebar.": "Cliquez sur la roue dentée, à gauche.",
  "Pick a theme, move the toolbar, toggle visualization layers or behaviour checkboxes.":
    "Choisissez un thème, déplacez la barre d’outils, cochez les éléments à afficher ou les comportements.",
  "Keep per-user preferences together and immediately applied.":
    "Réunir vos préférences et les appliquer aussitôt.",
  "Switching between light, dark, Figma, deep-dark and clean-light themes.":
    "Changer de thème : clair, sombre, Figma, très sombre ou clair épuré.",
  "Turning editor overlays on and off.":
    "Afficher ou masquer les indications sur le canevas.",
  "Left sidebar → gear tab": "À gauche → roue dentée",
  "Text Entry": "Texte",
  "Type sample text and edit its glyphs in the canvas.":
    "Saisissez un texte d’essai et modifiez ses glyphes sur le canevas.",
  "Open the text-entry tab in the left sidebar.": "Ouvrez l’onglet Texte, à gauche.",
  "Type a string; the glyphs appear on the canvas, spaced with the font's metrics.":
    "Saisissez un texte : les glyphes apparaissent sur le canevas, avec l’espacement de la police.",
  "Select a glyph on the canvas to edit it.":
    "Sélectionnez un glyphe sur le canevas pour le modifier.",
  "Design in context: judge rhythm and spacing on real strings, not isolated glyphs.":
    "Dessiner en contexte : jugez le rythme et l’espacement sur de vrais mots, pas sur des glyphes isolés.",
  "Testing spacing with “Hamburgefonstiv” or “nonn”.":
    "Vérifier l’espacement avec « Hamburgefonstiv » ou « nonn ».",
  "Editing while seeing neighbours.": "Modifier une lettre en voyant ses voisines.",
  "Left sidebar → text-entry tab": "À gauche → onglet Texte",
  "Glyph Search": "Recherche de glyphes",
  "Find a glyph by name or character and open it.":
    "Trouvez un glyphe par son nom ou son caractère, et ouvrez-le.",
  "Open the glyph-search tab in the left sidebar.":
    "Ouvrez l’onglet Recherche de glyphes, à gauche.",
  "Type a glyph name or paste a character.":
    "Saisissez un nom de glyphe ou collez un caractère.",
  "Click a result to select it.": "Cliquez sur un résultat pour le sélectionner.",
  "Fast navigation in a large glyph set.":
    "Se déplacer vite dans un grand jeu de glyphes.",
  "Jumping to a glyph without the overview.":
    "Aller à un glyphe sans passer par la vue d’ensemble.",
  "Checking whether a glyph already exists.": "Vérifier si un glyphe existe déjà.",
  "Left sidebar → glyph-search tab": "À gauche → onglet Recherche de glyphes",
  "Font overview search": "Recherche de la vue d’ensemble",
  "Designspace Navigation": "Designspace",
  "Move between masters, sources and axis locations of a variable font.":
    "Passez d’un master à l’autre et parcourez les axes d’une police variable.",
  "Open the designspace-navigation tab in the left sidebar.":
    "Ouvrez l’onglet Designspace, à gauche.",
  "Pick a source or drag the axis sliders.":
    "Choisissez une source ou faites glisser les curseurs des axes.",
  "The canvas shows the interpolated instance at the current location.":
    "Le canevas montre l’instance interpolée à la position actuelle.",
  "Design at masters but judge at any point of the designspace.":
    "Dessiner aux masters, mais juger partout dans le designspace.",
  "Checking interpolation between masters.":
    "Vérifier l’interpolation entre les masters.",
  "Editing a specific source layer.": "Modifier le calque d’une source précise.",
  "Left sidebar → designspace-navigation tab": "À gauche → onglet Designspace",
  "Selection Info": "Infos de la sélection",
  "Details and editable values for the current selection: points, components (including their location parameters), anchors, dimensions.":
    "Détails et valeurs modifiables de la sélection : points, composants (et leur position sur les axes), ancres, dimensions.",
  "Select something on the canvas.": "Sélectionnez un élément sur le canevas.",
  "Open the selection-info tab in the right sidebar.":
    "Ouvrez l’onglet Infos de la sélection, à droite.",
  "Edit the numeric fields; the canvas updates live.":
    "Modifiez les valeurs : le canevas suit aussitôt.",
  "Numeric precision next to the drawing.":
    "La précision des chiffres à côté du dessin.",
  "Setting component axis values for variable parts.":
    "Régler les axes d’un composant variable.",
  "Reading coordinates, bounds and transformations.":
    "Lire les coordonnées, les dimensions et les transformations.",
  "Right sidebar → selection-info tab": "À droite → onglet Infos de la sélection",
  "Move, scale, rotate and skew the selection numerically or with the buttons.":
    "Déplacez, redimensionnez, faites pivoter ou inclinez la sélection avec des valeurs ou des boutons.",
  "Select contours, components or anchors.":
    "Sélectionnez des contours, des composants ou des ancres.",
  "Open the transformation tab in the right sidebar.":
    "Ouvrez l’onglet Transformation, à droite.",
  "Enter values or use the transform buttons.":
    "Saisissez des valeurs ou utilisez les boutons.",
  "Exact transforms when dragging is not precise enough.":
    "Transformer avec exactitude quand la souris ne suffit pas.",
  "Mirroring a part.": "Obtenir le symétrique d’un élément.",
  "Scaling a component by an exact factor.":
    "Redimensionner un composant selon un facteur exact.",
  "Right sidebar → transformation tab": "À droite → onglet Transformation",
  "Glyph Note": "Note du glyphe",
  "A per-glyph note stored with the font.":
    "Une note par glyphe, enregistrée avec la police.",
  "Open the glyph-note tab in the right sidebar.":
    "Ouvrez l’onglet Note du glyphe, à droite.",
  "Type a note; it is saved with the glyph's data.":
    "Écrivez une note : elle est enregistrée avec le glyphe.",
  "Keep design decisions next to the glyph they concern.":
    "Garder les choix de dessin à côté du glyphe concerné.",
  "Remembering “tighten this junction” between sessions.":
    "Se rappeler « affiner ce raccord » d’une séance à l’autre.",
  "Handing a project to someone else.": "Transmettre un projet à quelqu’un d’autre.",
  "Right sidebar → glyph-note tab": "À droite → onglet Note du glyphe",
  "Related Glyphs": "Glyphes associés",
  "Glyphs to compare with the one you are editing.":
    "Des glyphes à comparer avec celui que vous modifiez.",
  "Open the related-glyphs tab in the right sidebar.":
    "Ouvrez l’onglet Glyphes associés, à droite.",
  "Click a related glyph to inspect it next to the current one.":
    "Cliquez sur un glyphe associé pour l’examiner à côté du glyphe actuel.",
  "Consistency is relative: compare a glyph with its neighbours.":
    "La cohérence est relative : comparez un glyphe à ses voisins.",
  "Checking n against h, m and u.": "Comparer le n avec h, m et u.",
  "Spotting a stem that drifted.": "Repérer un fût dont l’épaisseur a dévié.",
  "Right sidebar → related-glyphs tab": "À droite → onglet Glyphes associés",
  "Characters & Glyphs": "Caractères et glyphes",
  "Browse encoded characters and their glyphs.":
    "Parcourez les caractères du texte et leurs glyphes.",
  "Open the characters-glyphs tab in the right sidebar.":
    "Ouvrez l’onglet Caractères et glyphes, à droite.",
  "Pick a character to select its glyph.":
    "Choisissez un caractère pour sélectionner son glyphe.",
  "Bridge Unicode text and glyph names.":
    "Faire le lien entre le texte Unicode et les noms de glyphes.",
  "Finding the glyph for a character.": "Trouver le glyphe d’un caractère.",
  "Checking encoding coverage.": "Vérifier la couverture des caractères.",
  "Right sidebar → characters-glyphs tab": "À droite → onglet Caractères et glyphes",
  "Shape Coach and snapping": "Coach de formes et magnétisme",
  "Shows which lines, curves and handles can be better, and explains how.":
    "Montre quelles lignes, courbes et poignées peuvent être améliorées, et explique comment.",
  "Open the Shape Coach tab in the right sidebar and edit a glyph.":
    "Ouvrez l’onglet Coach de formes, à droite, et modifiez un glyphe.",
  "Green lines sit on the baseline or another line; orange ones miss it.":
    "Les lignes vertes sont posées sur la ligne de base ou une autre ligne, les lignes orange la manquent.",
  "Select a marked point to read a short tip, or press Fix it for me.":
    "Sélectionnez un point marqué pour lire un court conseil, ou cliquez sur Corriger.",
  "Points and handles snap while you drag. Hold Ctrl or Cmd to move freely.":
    "Les points et les poignées s’aimantent pendant le déplacement. Maintenez Ctrl ou Cmd pour bouger librement.",
  "Learn to see small drawing mistakes while you draw.":
    "Apprendre à voir les petites erreurs de dessin pendant que vous dessinez.",
  "Getting stems onto the baseline.": "Poser les fûts sur la ligne de base.",
  "Learning where handles belong.": "Apprendre où placer les poignées.",
  "Right sidebar → Shape Coach tab": "À droite → onglet Coach de formes",
  "Speed Punk (curvature)": "Speed Punk (courbure)",
  "Curvature visualization for curve quality.":
    "Montre la courbure pour juger la qualité des courbes.",
  "Open the speedpunk tab in the right sidebar.":
    "Ouvrez l’onglet Speed Punk, à droite.",
  "Select a glyph with curves; the curvature comb shows on the canvas.":
    "Sélectionnez un glyphe avec des courbes : le peigne de courbure apparaît sur le canevas.",
  "Make curvature continuity visible.": "Rendre visible la continuité de la courbure.",
  "Fixing kinks at curve joins.": "Corriger les cassures aux raccords des courbes.",
  "Balancing contrast in a bowl.": "Équilibrer les pleins et les déliés d’une panse.",
  "Right sidebar → speedpunk tab": "À droite → onglet Speed Punk",
  "Brush Tool": "Pinceau",
  "Free-hand drawing with brush settings.":
    "Dessin à main levée, avec les réglages du pinceau.",
  "Pick the brush tool in the toolbar.":
    "Choisissez le pinceau dans la barre d’outils.",
  "Draw on the canvas; tune the brush in the brush panel.":
    "Dessinez sur le canevas et réglez le pinceau dans son panneau.",
  "Sketch shapes quickly, then refine them with the point tools.":
    "Esquisser vite une forme, puis l’affiner avec les outils de points.",
  "Roughing a new letter.": "Ébaucher une nouvelle lettre.",
  "Sketching calligraphic shapes.": "Esquisser des formes calligraphiques.",
  "Tools toolbar": "Barre d’outils",
  "Right sidebar → brush panel": "À droite → panneau Pinceau",
  "Shape Builder Tool": "Concepteur de forme",
  "Merge or cut away the pieces of overlapping shapes by dragging across them, right on the glyph.":
    "Fusionnez ou découpez des formes superposées en glissant dessus, directement sur le glyphe.",
  "Double-click a glyph to edit it, then pick the Shape Builder tool in the toolbar, or press Shift+M.":
    "Double-cliquez sur un glyphe pour le modifier, puis choisissez le Concepteur de forme dans la barre d’outils ou appuyez sur Maj+M.",
  "Point at overlapping shapes: the piece under the pointer lights up.":
    "Pointez des formes superposées : la zone sous le pointeur s’allume.",
  "Drag across pieces to merge them into one shape. Drag across a counter to fill it.":
    "Glissez sur plusieurs zones pour les fusionner. Glissez sur une contreforme pour la remplir.",
  "Hold Alt and click or drag to erase pieces instead. The highlight turns red.":
    "Maintenez Alt et cliquez ou glissez pour effacer des zones. La couleur passe au rouge.",
  "Press Escape while dragging to cancel. Undo works as usual.":
    "Appuyez sur Échap pendant le glissement pour annuler. L’annulation fonctionne comme d’habitude.",
  "Build letters from simple shapes, without having to think about which path operation to use.":
    "Construire des lettres avec des formes simples, sans se demander quelle opération employer.",
  "Joining a stem and a bowl.": "Raccorder un fût et une panse.",
  "Trimming the bits that stick out where strokes cross.":
    "Couper ce qui dépasse au croisement des traits.",
  "Building geometric letters from circles and rectangles.":
    "Construire des lettres géométriques avec des cercles et des rectangles.",
  "Shift+M": "Maj+M",
  "Stroke Weight Tool": "Outil Épaisseur du trait",
  "Draw a single line, give it a weight, and keep editing the line until the letter looks right.":
    "Dessinez une simple ligne, donnez-lui une épaisseur, et modifiez la ligne jusqu’à ce que la lettre vous convienne.",
  "Double-click a glyph to edit it, and draw an open line with the Pen Tool.":
    "Double-cliquez sur un glyphe pour le modifier, et dessinez une ligne ouverte avec l’outil Plume.",
  "Pick the Stroke Weight tool in the toolbar, or press Shift+W.":
    "Choisissez l’outil Épaisseur du trait dans la barre d’outils, ou appuyez sur Maj+W.",
  "Click the line to give it a weight, or drag away from it to make it thicker.":
    "Cliquez sur la ligne pour lui donner une épaisseur, ou éloignez le pointeur en glissant pour l’épaissir.",
  "Use the up and down arrow keys for small steps. Hold Shift for steps of 10.":
    "Les flèches haut et bas avancent par petits pas. Avec Maj, par pas de 10.",
  "Choose the ends and corners in the Stroke Weight panel.":
    "Choisissez les extrémités et les angles dans le panneau Épaisseur du trait.",
  "Move the points of the line as usual. The weight follows.":
    "Déplacez les points de la ligne comme d’habitude. L’épaisseur suit.",
  "Export the font whenever you like. The exported font gets shapes, and your own font keeps the lines.":
    "Exportez la police quand vous voulez. La police exportée contient des contours, votre fichier garde les lignes.",
  "Press Enter if you want to turn the line into a shape yourself, for example to edit its outline.":
    "Appuyez sur Entrée pour convertir vous-même la ligne en contour, par exemple pour le retoucher.",
  "Think about the skeleton of a letter first, and about its thickness second.":
    "Penser d’abord au squelette de la lettre, ensuite à son épaisseur.",
  "Letters with one even thickness.":
    "Les lettres sans contraste, d’une seule épaisseur.",
  "Trying several weights before you draw outlines.":
    "Essayer plusieurs graisses avant de dessiner les contours.",
  "Learning how a letter is built.": "Apprendre comment une lettre est construite.",
  "Right sidebar → Stroke Weight": "À droite → Épaisseur du trait",
  "Curve Trajectory": "Trajectoire des courbes",
  "Shape a curve by editing its trajectory rather than individual points.":
    "Modelez une courbe par sa trajectoire plutôt que point par point.",
  "Select a curve segment.": "Sélectionnez un segment courbe.",
  "Adjust the trajectory with the curve-trajectory tool.":
    "Ajustez sa trajectoire avec l’outil Trajectoire des courbes.",
  "Think in curves, not in control points.":
    "Penser en courbes, pas en points de contrôle.",
  "Smoothing a segment while keeping its endpoints.":
    "Lisser un segment en gardant ses extrémités.",
  "Refining a bowl quickly.": "Affiner rapidement une panse.",
  "Right sidebar → curve-trajectory panel":
    "À droite → panneau Trajectoire des courbes",
  "CJK Design Frame": "Cadre CJC",
  "Design frames and guides for CJK glyphs.":
    "Cadres et repères pour dessiner les glyphes chinois, japonais et coréens.",
  "Open a CJK glyph.": "Ouvrez un glyphe CJC.",
  "Use the design frame to position the glyph inside its em box.":
    "Servez-vous du cadre pour placer le glyphe dans son cadratin.",
  "CJK glyphs need their own proportion system (the em square, not Latin x-height).":
    "Les glyphes CJC ont leur propre système de proportions : le cadratin, et non la hauteur d’x latine.",
  "Centering a Han character.": "Centrer un sinogramme.",
  "Checking the em-box proportions.": "Vérifier les proportions dans le cadratin.",
  "Type Design overlay": "Affichage du dessin",
  "Kerning Manager": "Crénage",
  "One panel for the kerning of the whole font: groups, pairs and exceptions.":
    "Un panneau pour tout le crénage de la police : groupes, paires et exceptions.",
  "Open the Kerning Manager tab in the right sidebar.":
    "Ouvrez l’onglet Crénage, à droite.",
  "Filter by glyph or group name.": "Filtrez par nom de glyphe ou de groupe.",
  "Drag a glyph to another group to move it, or delete a pair.":
    "Faites glisser un glyphe vers un autre groupe pour l’y déplacer, ou supprimez une paire.",
  "Click Compress to fold glyph pairs into group pairs where the values do not conflict.":
    "Cliquez sur Regrouper pour réunir les paires de glyphes en paires de groupes quand leurs valeurs concordent.",
  "Kerning is easier to keep consistent when you can see all of it at once.":
    "Le crénage reste plus facilement cohérent quand on le voit en entier.",
  "Finding exceptions you forgot about.": "Retrouver des exceptions oubliées.",
  "Moving a glyph to the right group.": "Mettre un glyphe dans le bon groupe.",
  "Making a long list of pairs shorter.": "Raccourcir une longue liste de paires.",
  "Right sidebar → Kerning Manager": "À droite → Crénage",
  "Metrics Keys": "Clés de mesures",
  "Link the spacing of one glyph to another, such as the left side of h to n.":
    "Liez l’espacement d’un glyphe à un autre, par exemple le côté gauche du h au n.",
  "Open a glyph, then open Selection Info in the right sidebar.":
    "Ouvrez un glyphe, puis Infos de la sélection, à droite.",
  "Type an expression such as =n or =n+10 under “Sidebearing keys” or “Width key”.":
    "Saisissez une expression telle que =n ou =n+10 sous « Clés d’approche » ou « Clé de chasse ».",
  "To apply the link, now or after the source glyph changes, select the linked glyphs in the font overview and choose Edit → Update Metrics.":
    "Pour appliquer le lien, maintenant ou après une modification du glyphe source, sélectionnez les glyphes liés dans la vue d’ensemble et choisissez Édition → Actualiser les mesures.",
  "Letters with the same side should have the same space, without typing the number twice.":
    "Les lettres qui ont le même côté doivent avoir la même approche, sans saisir deux fois le nombre.",
  "Spacing h, m and r like n.": "Espacer h, m et r comme n.",
  "Giving accented letters the spacing of their base.":
    "Donner aux lettres accentuées l’espacement de leur lettre de base.",
  "Right sidebar → Selection Info": "À droite → Infos de la sélection",
  "Font overview → Edit → Update Metrics":
    "Vue d’ensemble → Édition → Actualiser les mesures",
  "Outline Checks": "Contrôle des contours",
  "Marks common outline mistakes on the glyph: missing extremes, wrong direction, tiny segments and open contours.":
    "Signale sur le glyphe les erreurs courantes : points extrêmes manquants, mauvais sens, segments minuscules et contours ouverts.",
  "Open Settings in the left sidebar and switch on “Outline Checks”.":
    "Ouvrez Réglages, à gauche, et activez « Contrôle des contours ».",
  "Open a glyph and look at the marks.": "Ouvrez un glyphe et regardez les marques.",
  "Repair many glyphs at once from the Edit menu of the font overview.":
    "Corrigez plusieurs glyphes à la fois avec le menu Édition de la vue d’ensemble.",
  "Find mistakes while you draw, not after the export.":
    "Trouver les erreurs en dessinant, pas après l’export.",
  "Checking a glyph before you call it finished.":
    "Contrôler un glyphe avant de le considérer comme fini.",
  "Cleaning up traced or imported outlines.":
    "Nettoyer des contours vectorisés ou importés.",
  "Left sidebar → Settings → Type Design appearance":
    "À gauche → Réglages → Affichage du dessin",
  "Font overview → list view": "Vue d’ensemble → Liste",
  "Font overview → Edit menu": "Vue d’ensemble → menu Édition",
  "Interpolation Compatibility": "Compatibilité d’interpolation",
  "Shows which glyphs do not interpolate between masters, and what differs.":
    "Montre quels glyphes n’interpolent pas entre les masters, et ce qui diffère.",
  "Set the font overview to its list view and look for warnings.":
    "Passez la vue d’ensemble en liste et cherchez les avertissements.",
  "Rest the pointer on a warning to read what differs.":
    "Laissez le pointeur sur un avertissement pour lire ce qui diffère.",
  "Open the glyph: contours that do not match are outlined in red.":
    "Ouvrez le glyphe : les contours qui ne correspondent pas sont entourés de rouge.",
  "An incompatible glyph breaks a variable font. It should be easy to find and to understand.":
    "Un glyphe incompatible casse une police variable. Il doit être facile à trouver et à comprendre.",
  "Checking a second master before you draw more of it.":
    "Vérifier un deuxième master avant d’aller plus loin.",
  "Finding a contour with a missing point.":
    "Trouver un contour auquel il manque un point.",
  "Proof Sheet": "Épreuve",
  "A printable sheet with your text at several sizes, spacing strings and kerning samples.":
    "Une feuille à imprimer avec votre texte à plusieurs corps, des textes d’espacement et des exemples de crénage.",
  "Open Text Entry in the left sidebar and scroll to Proofing.":
    "Ouvrez Texte, à gauche, et descendez jusqu’à Épreuves.",
  "Pick a spacing or kerning string, or type your own text.":
    "Choisissez un texte d’espacement ou de crénage, ou saisissez le vôtre.",
  "Click “Print proof sheet…” and print it or save it as a PDF.":
    "Cliquez sur « Imprimer une épreuve… », puis imprimez-la ou enregistrez-la en PDF.",
  "Problems that hide on the screen show up on paper.":
    "Les défauts qui se cachent à l’écran se voient sur le papier.",
  "Judging spacing at small sizes.": "Juger l’espacement aux petits corps.",
  "Sharing a sample with somebody.": "Montrer un exemple à quelqu’un.",
  "Left sidebar → Text Entry → Proofing": "À gauche → Texte → Épreuves",
  "Puppet Stroke": "Trait marionnette",
  "Draw a letter as a line of dots. The outline follows the dots, and each dot has its own thickness.":
    "Dessinez une lettre comme une ligne de points. Le contour suit les points, et chacun a sa propre épaisseur.",
  "Open an empty glyph and choose Puppet Stroke among the brushes.":
    "Ouvrez un glyphe vide et choisissez Trait marionnette parmi les pinceaux.",
  "Click to place dots along the line of the letter.":
    "Cliquez pour poser des points le long de la lettre.",
  "Drag a dot to move it. Hold Alt and drag it to change the thickness.":
    "Faites glisser un point pour le déplacer. Avec Alt, vous changez l’épaisseur.",
  "An existing outline is replaced, so start with an empty glyph.":
    "Un contour existant est remplacé : partez d’un glyphe vide.",
  "Try out the skeleton of a letter before you worry about its outline.":
    "Essayer le squelette d’une lettre avant de s’occuper de son contour.",
  "Exploring proportions quickly.": "Explorer rapidement des proportions.",
  "Rounded and hand-drawn styles.": "Caractères arrondis ou d’aspect manuscrit.",
  "Tools toolbar → brushes → Puppet Stroke":
    "Barre d’outils → pinceaux → Trait marionnette",
  "Right sidebar → Brush Settings": "À droite → Pinceau",
  "Quick Menu": "Menu rapide",
  "A round menu that opens at the pointer, with common editing commands.":
    "Un menu circulaire qui s’ouvre sous le pointeur, avec les commandes courantes.",
  "Point at the canvas and press Q.":
    "Placez le pointeur sur le canevas et appuyez sur Q.",
  "Click a command, or press Escape to close the menu.":
    "Cliquez sur une commande, ou appuyez sur Échap pour fermer le menu.",
  "Keep your eyes on the letter instead of travelling to a menu.":
    "Garder les yeux sur la lettre au lieu d’aller chercher un menu.",
  "Cut, copy, paste and delete.": "Couper, copier, coller et supprimer.",
  "Adding anchors and components while drawing.":
    "Ajouter des ancres et des composants en dessinant.",
  "Type Design → Q": "Canevas → Q",
  "Reference Font": "Police de référence",
  "Shows a letter of another font behind the one you are drawing.":
    "Montre une lettre d’une autre police derrière celle que vous dessinez.",
  "Open Reference Font in the left sidebar.": "Ouvrez Police de référence, à gauche.",
  "Drop a .ttf, .otf, .woff or .woff2 file on the list and click it.":
    "Déposez un fichier .ttf, .otf, .woff ou .woff2 dans la liste et cliquez dessus.",
  "Open a glyph. The same letter of the reference appears behind it.":
    "Ouvrez un glyphe. La même lettre de la référence apparaît derrière.",
  "Learn proportions by comparing, letter by letter.":
    "Apprendre les proportions en comparant lettre à lettre.",
  "Checking the width of a letter.": "Vérifier la largeur d’une lettre.",
  "Studying how a classic solves a detail.":
    "Étudier comment un classique résout un détail.",
  "Left sidebar → Reference Font": "À gauche → Police de référence",
  "fontra-workflow (automation pipeline)": "fontra-workflow (traitement automatisé)",
  "A YAML/JSON pipeline: read a font, run filter actions, write outputs. The same actions are available programmatically.":
    "Un enchaînement décrit en YAML ou JSON : lire une police, appliquer des actions, écrire le résultat. Les mêmes actions s’utilisent aussi par programme.",
  "Write a YAML file with steps: an input (fontra-read), filters (e.g. convert-to-quadratics) and an output.":
    "Écrivez un fichier YAML avec les étapes : une entrée (fontra-read), des filtres (par ex. convert-to-quadratics) et une sortie.",
  "Run: fontra-workflow myfont.yaml --output-dir out/":
    "Lancez : fontra-workflow myfont.yaml --output-dir out/",
  "See docs/workflow-actions.md for every action.":
    "Toutes les actions sont décrites dans docs/workflow-actions.md.",
  "Repeatable, scriptable font processing without a GUI.":
    "Traiter des polices de façon reproductible, sans interface.",
  "Batch processing many fonts.": "Traiter plusieurs polices en série.",
  "Chaining the same steps the editor offers (composition, features, subsetting, axes).":
    "Enchaîner les étapes que propose l’éditeur (composition, fonctions, sous-ensembles, axes).",
  "CLI: fontra-workflow": "CLI : fontra-workflow",
  "Docs: docs/workflow-actions.md": "Documentation : docs/workflow-actions.md",
  "Fontra MCP server": "Serveur MCP de Fontra",
  "Exposes a Fontra font to AI agents over the Model Context Protocol: read fonts and glyphs, analyze them, and (gated) write.":
    "Ouvre une police Fontra aux agents d’IA par le Model Context Protocol : lire la police et ses glyphes, les analyser et, avec autorisation, les modifier.",
  "Start: python -m fontra_mcp.server --root <fonts-dir>":
    "Démarrage : python -m fontra_mcp.server --root <dossier-des-polices>",
  "Writes are off unless FONTRA_MCP_ALLOW_WRITES=1; every write tool is dry-run by default.":
    "L’écriture est désactivée sauf avec FONTRA_MCP_ALLOW_WRITES=1, et chaque outil d’écriture commence par une simulation.",
  "Use the tools from an MCP client (e.g. OpenCode).":
    "Utilisez les outils depuis un client MCP (par ex. OpenCode).",
  "Let an agent inspect and edit a font through the same backend the editor uses.":
    "Laisser un agent examiner et modifier une police comme le fait l’éditeur.",
  "Agent-assisted design and audits.": "Dessin et contrôle assistés par un agent.",
  "Scriptable inspection from an AI client.":
    "Examen automatisé depuis un client d’IA.",
  "CLI: fontra-cli": "CLI : fontra-cli",
  "Export As": "Exporter",
  "Export the project to other formats (designspace + UFO, Fontra, Glyphs, OTF, TTF, WOFF2, ...) from the File menu or project manager.":
    "Exportez le projet vers d’autres formats (designspace + UFO, Fontra, Glyphs, OTF, TTF, WOFF2…) depuis le menu Fichier ou le gestionnaire de projets.",
  "File → Export As, or the project manager's export action.":
    "Fichier → Exporter, ou l’export du gestionnaire de projets.",
  "Pick the target format.": "Choisissez le format.",
  "Your data is yours: get it out in the format the next tool needs.":
    "Vos données vous appartiennent : récupérez-les dans le format dont l’outil suivant a besoin.",
  "Handing off to fontmake or Glyphs.": "Passer à fontmake ou à Glyphs.",
  "Shipping web fonts (WOFF2).": "Livrer des polices web (WOFF2).",
  "File menu": "Menu Fichier",
  "Project manager": "Gestionnaire de projets",
  "Automatic OpenType Features": "Fonctions OpenType automatiques",
  "Writes feature code, such as ligatures, small caps and stylistic sets, from the names of your glyphs.":
    "Écrit le code des fonctions (ligatures, petites capitales, jeux stylistiques…) d’après les noms de vos glyphes.",
  "Name glyphs with a suffix, such as a.ss01 or a.smcp.":
    "Nommez les glyphes avec un suffixe, par exemple a.ss01 ou a.smcp.",
  "Choose Font → OpenType Features and click “Generate from glyph names”.":
    "Choisissez Police → Fonctions OpenType et cliquez sur « Générer d’après les noms de glyphes ».",
  "Review the changes and click Apply. Code above “# Automatic Code” is kept.":
    "Vérifiez les changements et cliquez sur Appliquer. Le code au-dessus de « # Automatic Code » est conservé.",
  "You should not have to learn feature code to ship an alternate letter.":
    "Livrer une variante de lettre ne devrait pas obliger à apprendre le code des fonctions.",
  "Stylistic sets and small caps.": "Jeux stylistiques et petites capitales.",
  "Ligatures such as f_i.": "Ligatures telles que f_i.",
  "Font menu → OpenType Features": "Menu Police → Fonctions OpenType",
  "Feature Guide": "Guide des fonctionnalités",
  "This searchable page: every Fontra feature with how to use it, why it exists and what it is good for.":
    "Cette page : chaque fonctionnalité de Fontra, son mode d’emploi, sa raison d’être et son utilité.",
  "Help → Feature Guide (opens in its own window).":
    "Aide → Guide des fonctionnalités (dans sa propre fenêtre).",
  "Search by name, description or UI location.":
    "Cherchez par nom, par description ou par emplacement.",
  "Filter by status (New / Beta / Stable) or category.":
    "Filtrez par statut (Nouveau, Bêta, Stable) ou par catégorie.",
  "Click a related feature to jump to it.":
    "Cliquez sur une fonctionnalité associée pour y aller.",
  "Start a mini tutorial to follow the steps in the editor.":
    "Lancez un mini-tutoriel pour suivre les étapes dans l’éditeur.",
  "One maintained inventory of what Fontra can do, so new work is explained and nothing gets built twice.":
    "Un seul inventaire tenu à jour de ce que fait Fontra : les nouveautés sont expliquées et rien n’est construit deux fois.",
  "Discovering features you did not know existed.":
    "Découvrir des fonctionnalités inconnues.",
  "Checking a feature's status before relying on it.":
    "Vérifier le statut d’une fonctionnalité avant de compter dessus.",
  "Contributors: add an entry whenever a feature is added.":
    "Contributeurs : ajouter une entrée pour chaque nouvelle fonctionnalité.",
  "Help menu": "Menu Aide",
  "Type Design School": "École de dessin de caractères",
  "A ten-phase course in type design, in the right sidebar: from seeing a typeface to shipping a family.":
    "Un cours de dessin de caractères en dix phases, à droite : de l’observation d’une police à la livraison d’une famille.",
  "Open the course tab in the right sidebar.": "Ouvrez l’onglet du cours, à droite.",
  "Read the phase, do the practice, tick the checklist.":
    "Lisez la phase, faites l’exercice, cochez la liste.",
  "Progress is saved in the browser (localStorage).":
    "La progression est enregistrée dans le navigateur (localStorage).",
  "A structured path for a solo learner, inside the tool where you practise.":
    "Un parcours structuré pour apprendre seul, dans l’outil où vous pratiquez.",
  "Learning the full process.": "Apprendre tout le processus.",
  "Working through one milestone at a time.": "Avancer une étape à la fois.",
  "Right sidebar → Type Design School": "À droite → École de dessin de caractères",
  "Plugin: type-design-course": "Module : type-design-course",
  "Fontra Tutorials": "Visites guidées de Fontra",
  "Interactive tours that point at the real UI: Type Design, font info and font overview.":
    "Des visites interactives qui montrent l’interface elle-même : dessin de glyphes, informations de police et vue d’ensemble.",
  "Open the tutorials tab in the right sidebar.":
    "Ouvrez l’onglet Visites guidées, à droite.",
  "Pick a tour; the bubbles point at the controls as you go.":
    "Choisissez une visite : les bulles désignent les commandes au fur et à mesure.",
  "Learn the interface by using it, not by reading a manual.":
    "Apprendre l’interface en l’utilisant, pas en lisant un manuel.",
  "First run.": "Premier lancement.",
  "Coming from Glyphs or RoboFont (dedicated tours).":
    "Venir de Glyphs ou de RoboFont (visites dédiées).",
  "Right sidebar → Tutorials": "À droite → Visites guidées",
  "Plugin: fontra-tutorials": "Module : fontra-tutorials",
  "Pro Advice (coach)": "Conseils de dessin",
  "Contextual design advice from the fontra-coach knowledge base: tips, optical corrections, common mistakes, glyph DNA.":
    "Des conseils pour le glyphe actuel : construction, corrections optiques, erreurs courantes et parenté entre les lettres.",
  "Open the pro-advice tab in the right sidebar.":
    "Ouvrez l’onglet Conseils de dessin, à droite.",
  "Read the phase, tips and mistakes for the current glyph.":
    "Lisez la phase, les conseils et les erreurs du glyphe actuel.",
  "In MCP, call get_glyph_tips, get_pro_advice or get_glyph_dna.":
    "Avec MCP, appelez get_glyph_tips, get_pro_advice ou get_glyph_dna.",
  "A coach beside you that explains the *why* of each decision.":
    "Un coach à vos côtés, qui explique le pourquoi de chaque choix.",
  "Avoiding known mistakes.": "Éviter les erreurs connues.",
  "Understanding a glyph's role in the family.":
    "Comprendre le rôle d’un glyphe dans la famille.",
  "Right sidebar → pro-advice tab": "À droite → onglet Conseils de dessin",
  "MCP tools / CLI guide commands": "Outils MCP et commandes CLI guide",
  "Sketch to Release": "Du croquis à la police",
  "Twelve stages that carry your own font from the first sketch to a release, with checks that read the open font.":
    "Douze étapes qui mènent votre police du premier croquis à la publication, avec des contrôles qui lisent la police ouverte.",
  "Open Sketch to Release in the right sidebar.":
    "Ouvrez Du croquis à la police, à droite.",
  "Write the brief, then follow the stages in order.":
    "Rédigez le cahier des charges, puis suivez les étapes dans l’ordre.",
  "Use the checks to see what is still to do.":
    "Servez-vous des contrôles pour voir ce qui reste à faire.",
  "The School teaches the subject. This is the plan for the font you are making.":
    "L’École enseigne la matière. Ici, c’est le plan de la police que vous créez.",
  "Knowing what to do next.": "Savoir quoi faire ensuite.",
  "Having a working eight-letter font early.":
    "Avoir tôt une police de huit lettres qui fonctionne.",
  "Right sidebar → Sketch to Release": "À droite → Du croquis à la police",
  "Plugin: sketch-to-release": "Module : sketch-to-release",
  "OpenType Features Course": "Cours OpenType",
  "26 short lessons about ligatures, small capitals, alternates, fractions and kerning, with code that you can run and change.":
    "26 courtes leçons sur les ligatures, petites capitales, variantes, fractions et le crénage, avec du code à lancer et à modifier.",
  "Open OpenType Features in the Learn tab.":
    "Ouvrez Cours OpenType dans l’onglet Apprendre.",
  "On Course, click the first lesson. Change the code and watch the result.":
    "Dans Cours, cliquez sur la première leçon. Modifiez le code et regardez le résultat.",
  "Do the exercise and click “Check my code”. Ask for a hint when you are stuck.":
    "Faites l’exercice et cliquez sur « Vérifier mon code ». Demandez un indice si vous êtes bloqué.",
  "Use Reference to look up a feature.": "Cherchez une fonction dans Référence.",
  "Use “My font” to see which features work in the open font.":
    "« Ma police » montre quelles fonctions marchent dans la police ouverte.",
  "Features look like programming, but most are a few lines. Practise on a small font that comes with the course, so your own font is safe.":
    "Les fonctions ressemblent à de la programmation, mais la plupart tiennent en quelques lignes. Vous vous exercez sur une petite police fournie : la vôtre ne risque rien.",
  "Writing your first ligature.": "Écrire votre première ligature.",
  "Finding out why a feature does nothing.":
    "Comprendre pourquoi une fonction ne fait rien.",
  "Understanding the code that “Generate from glyph names” writes.":
    "Comprendre le code écrit par « Générer d’après les noms de glyphes ».",
  "Learn tab → OpenType Features": "Onglet Apprendre → Cours OpenType",
  "Plugin: opentype-course": "Module : opentype-course",
  "Variable Components Course": "Cours sur les composants variables",
  "13 short lessons and a workshop: draw one stroke that you can adjust, and build a whole word from it.":
    "13 courtes leçons et un atelier : dessinez un trait réglable et construisez-en un mot entier.",
  "Open the Variable Components panel.": "Ouvrez le panneau Composants variables.",
  "On Course, click the first lesson. Move the sliders and watch the letter change.":
    "Dans Cours, cliquez sur la première leçon. Bougez les curseurs et regardez la lettre changer.",
  "Do the exercise and click Check.": "Faites l’exercice et cliquez sur Vérifier.",
  "On Workshop, choose a letter and set its strokes yourself.":
    "Dans Atelier, choisissez une lettre et réglez vous-même ses traits.",
  "Click “Put this letter in my font” to add it as new glyphs. Your own letters stay as they are.":
    "Cliquez sur « Mettre cette lettre dans ma police » pour l’ajouter en nouveaux glyphes. Vos lettres restent telles quelles.",
  "One adjustable stroke in many letters keeps them alike, and one change reaches them all.":
    "Un trait réglable commun à plusieurs lettres les garde semblables, et une seule modification les atteint toutes.",
  "Understanding variable components before you use them in your font.":
    "Comprendre les composants variables avant de les utiliser dans votre police.",
  "Script letters that repeat the same stroke.":
    "Les scriptes qui répètent le même trait.",
  "Panel → Variable Components": "Panneau → Composants variables",
  "Plugin: variable-components": "Module : variable-components",
  "Control Grid": "Grille de construction",
  "A construction grid behind a glyph, with presets, metric lines, colors and opacity.":
    "Une grille derrière le glyphe, avec des préréglages, les lignes de mesure, des couleurs et l’opacité.",
  "Open Control Grid in the right sidebar and tick “Show grid”.":
    "Ouvrez Grille de construction, à droite, et cochez « Afficher la grille ».",
  "Pick a preset, or set the number of columns and rows.":
    "Choisissez un préréglage, ou le nombre de colonnes et de lignes.",
  "Tick “Snap to metrics” to follow the font's own lines.":
    "Cochez « Caler sur les mesures » pour suivre les lignes de la police.",
  "Save your settings as a preset.": "Enregistrez vos réglages comme préréglage.",
  "Construct letters on a system you can see.":
    "Construire les lettres sur un système visible.",
  "Geometric letters and logos.": "Lettres géométriques et logos.",
  "Keeping proportions equal between letters.":
    "Garder les mêmes proportions d’une lettre à l’autre.",
  "Right sidebar → Control Grid": "À droite → Grille de construction",
  "Ctrl+Shift+G": "Ctrl+Maj+G",
  "Plugin: control-grid": "Module : control-grid",
  "Auto-spacing: applies a Cadence Unit Spacing Table (CUST) to sidebearings, measured against the stem rhythm of a reference lowercase at a beam height.":
    "Espacement automatique : applique aux approches une table d’espacement en unités de cadence (CUST), mesurée d’après le rythme des fûts d’un bas de casse de référence, à la hauteur choisie.",
  "Open the Cadence panel in the right sidebar.":
    "Ouvrez le panneau Cadence Spacer, à droite.",
  "Pick or load a CUST table and a beam height.":
    "Choisissez ou chargez une table CUST et une hauteur de mesure.",
  "Preview the per-glyph result, then apply.":
    "Regardez l’aperçu glyphe par glyphe, puis appliquez.",
  "“Revert last run” takes a whole run back.":
    "« Annuler le dernier passage » rétablit tout d’un coup.",
  "Fast, consistent base spacing before kerning.":
    "Un espacement de base rapide et régulier, avant le crénage.",
  "Setting a first rhythm.": "Établir un premier rythme.",
  "Re-spacing after a design change.":
    "Refaire l’espacement après une modification du dessin.",
  "Right sidebar → Cadence": "À droite → Cadence Spacer",
  "Plugin: cadence-spacer": "Module : cadence-spacer",
  "Finds the shapes a typeface reuses (the common forms) across the whole font and reports how far the copies have drifted apart.":
    "Trouve dans toute la police les formes qu’elle répète et mesure à quel point les copies se sont écartées.",
  "Open the Commonform panel in the right sidebar.":
    "Ouvrez le panneau Commonform, à droite.",
  "Search for a shape or pick a glyph.": "Cherchez une forme ou choisissez un glyphe.",
  "Review the matches and their drift; fix the outliers.":
    "Examinez les correspondances et leurs écarts, puis corrigez les plus éloignées.",
  "Consistency is a property of the whole font, not one glyph.":
    "La cohérence est une qualité de toute la police, pas d’un seul glyphe.",
  "Finding a bowl that drifted.": "Trouver une panse qui a dévié.",
  "Proving two glyphs really match.": "Vérifier que deux glyphes concordent vraiment.",
  "Right sidebar → Commonform": "À droite → Commonform",
  "Plugin: commonform": "Module : commonform",
  "A mark and anchor placement assistant for the edited glyph.":
    "Un assistant pour placer les diacritiques et les ancres du glyphe modifié.",
  "Open the U+Marks panel in the right sidebar.":
    "Ouvrez le panneau U+Marks, à droite.",
  "Work through the mark/anchor placements it proposes.":
    "Suivez les positions de diacritiques et d’ancres qu’il propose.",
  "Diacritics and marks need consistent anchors; the assistant keeps them so.":
    "Les diacritiques ont besoin d’ancres cohérentes. L’assistant y veille.",
  "Building accented glyphs.": "Construire les lettres accentuées.",
  "Checking anchor names and positions.": "Vérifier le nom et la position des ancres.",
  "Right sidebar → U+Marks": "À droite → U+Marks",
  "Plugin: fontra-umarks": "Module : fontra-umarks",
  "Sketch Layer": "Croquis",
  "Draw free-hand sketches on top of glyphs; strokes live in glyph coordinates and are saved per project in localStorage.":
    "Dessinez à main levée par-dessus les glyphes. Les traits suivent le glyphe et sont enregistrés par projet dans le navigateur.",
  "Press S to toggle drawing mode.":
    "Appuyez sur S pour activer ou quitter le mode dessin.",
  "Sketch over the glyph; strokes follow it when you edit or move it.":
    "Dessinez sur le glyphe : les traits le suivent quand vous le modifiez ou le déplacez.",
  "Press E for the eraser, Ctrl+Z to undo a stroke and Escape to stop.":
    "Appuyez sur E pour la gomme, Ctrl+Z pour annuler un trait et Échap pour arrêter.",
  "Use Export… in the panel to save your sketches to a file.":
    "Exporter…, dans le panneau, enregistre vos croquis dans un fichier.",
  "Sketch and outline in the same space.": "Croquis et contour au même endroit.",
  "Tracing a reference.": "Repasser sur un modèle.",
  "Planning a shape before drawing it.": "Prévoir une forme avant de la dessiner.",
  "Plugin: sketch-layer": "Module : sketch-layer",
  "Visualizes the Adobe control-point triangle guideline on cubic Bézier segments, flagging handles outside the recommended boundary.":
    "Montre la règle du triangle d’Adobe sur les courbes de Bézier cubiques et signale les poignées qui sortent de la limite conseillée.",
  "Open the Triangle Guardian panel in the right sidebar.":
    "Ouvrez le panneau Triangle Guardian, à droite.",
  "Select a glyph with cubic curves; out-of-bound handles are flagged.":
    "Sélectionnez un glyphe à courbes cubiques : les poignées trop longues sont signalées.",
  "Click a row to select its curve, or click “Fix all handles”.":
    "Cliquez sur une ligne pour sélectionner sa courbe, ou sur « Corriger les poignées ».",
  "Click “Check all glyphs” to go through the whole font.":
    "Cliquez sur « Contrôler tous les glyphes » pour examiner toute la police.",
  "Catch awkward handles early, when they are cheap to fix.":
    "Repérer tôt les poignées maladroites, quand il est encore facile de les corriger.",
  "Improving curve quality.": "Améliorer la qualité des courbes.",
  "Right sidebar → Triangle Guardian": "À droite → Triangle Guardian",
  "Plugin: triangle-guardian": "Module : triangle-guardian",
  "Turn a shape you drew once into a part that other letters can share.":
    "Transformez une forme déjà dessinée en élément que d’autres lettres peuvent partager.",
  "Double-click a letter on the canvas to open it for editing.":
    "Double-cliquez sur une lettre du canevas pour la modifier.",
  "Is the canvas empty? Open Text Entry in the left sidebar and type a word first.":
    "Le canevas est vide ? Ouvrez Texte, à gauche, et saisissez d’abord un mot.",
  "With the Pointer Tool, click a point on the shape you want to reuse.":
    "Avec l’outil Sélection, cliquez sur un point de la forme à réutiliser.",
  "The whole contour becomes the part, even when one point is selected.":
    "Tout le contour devient l’élément, même si un seul point est sélectionné.",
  "Right-click the canvas and choose “Component from Selection”. Keep the suggested name, or type your own.":
    "Faites un clic droit sur le canevas et choisissez « Composant d’après la sélection ». Gardez le nom proposé ou saisissez le vôtre.",
  "Names that start with _part., _corner. or _smart. stay out of the exported font.":
    "Les noms qui commencent par _part., _corner. ou _smart. ne sont pas exportés dans la police.",
  "The shape is now a component. Add the same part to another letter with right-click, “Add Component”.":
    "La forme est maintenant un composant. Ajoutez le même élément à une autre lettre : clic droit, « Ajouter un composant ».",
  "Edit the part once, and every letter that uses it changes.":
    "Modifiez l’élément une fois, et toutes les lettres qui l’utilisent changent.",
  "Arrange the editor for the work you do today.":
    "Adaptez l’éditeur au travail du jour.",
  "Click Space in the top bar, then Draw. See how the tabs and the tools change.":
    "Cliquez sur Espacement dans la barre du haut, puis sur Dessin. Regardez changer les onglets et les outils.",
  "Each workspace remembers its own arrangement.":
    "Chaque espace garde sa propre disposition.",
  "Click the arrow of a card to fold it, and again to unfold it.":
    "Cliquez sur la flèche d’une carte pour la replier, et de nouveau pour la déplier.",
  "Drag a card by its title to another place in the tab, or to another tab.":
    "Faites glisser une carte par son titre ailleurs dans l’onglet, ou vers un autre onglet.",
  "Prefer a menu? Click the … button of the card.":
    "Vous préférez un menu ? Cliquez sur le bouton … de la carte.",
  "Click “Build your studio” and look around. Type a workspace name and save it, or click Cancel.":
    "Cliquez sur « Composer votre studio » et faites le tour. Donnez un nom à l’espace et enregistrez-le, ou cliquez sur Annuler.",
  "Come back to this card when you have closed that screen.":
    "Revenez à cette carte une fois cet écran fermé.",
  "Click the canvas and press Tab to hide everything else. Press Tab again to bring it back.":
    "Cliquez sur le canevas et appuyez sur Tab pour masquer tout le reste. Appuyez de nouveau sur Tab pour tout réafficher.",
  "Lost a panel? Open “Workspace options” (…) in the top bar and choose Reset.":
    "Un panneau a disparu ? Ouvrez « Options de l’espace de travail » (…) dans la barre du haut et choisissez Réinitialiser.",
  "Find out which letter to draw next.": "Trouvez quelle lettre dessiner ensuite.",
  "The two large letters come first. They decide the shapes of the others.":
    "Les deux grandes lettres viennent d’abord. Elles fixent les formes des autres.",
  "Look at the families around them. Grey letters are not drawn yet.":
    "Regardez les familles autour d’elles. Les lettres grises ne sont pas encore dessinées.",
  "Click a letter. The map closes and the letter is on the canvas.":
    "Cliquez sur une lettre. La carte se ferme et la lettre est sur le canevas.",
  "To close the map without choosing, press Escape.":
    "Pour fermer la carte sans choisir, appuyez sur Échap.",
  "Make a clean picture of a word.": "Faites une image nette d’un mot.",
  "Open Text Entry and type a word.": "Ouvrez Texte et saisissez un mot.",
  "Click the camera in the status bar, at the bottom right. Choose Preview, then “Save…”, or click beside the picture to close it.":
    "Cliquez sur l’appareil photo de la barre d’état, en bas à droite. Choisissez Aperçu, puis « Enregistrer… », ou cliquez à côté de l’image pour la fermer.",
  "Preview shows the word without points and guides. Canvas shows them.":
    "Aperçu montre le mot sans points ni repères. Canevas les montre.",
  "Draw a line, make it thick, and turn it into a shape.":
    "Dessinez une ligne, épaississez-la et convertissez-la en contour.",
  "Double-click a letter to open it for editing. An empty glyph is best.":
    "Double-cliquez sur une lettre pour la modifier. Un glyphe vide convient mieux.",
  "Choose the Pen Tool and click three or four places. Leave the line open.":
    "Choisissez l’outil Plume et cliquez à trois ou quatre endroits. Laissez la ligne ouverte.",
  "Choose the Stroke Weight tool in the toolbar.":
    "Choisissez l’outil Épaisseur du trait dans la barre d’outils.",
  "Drag away from the line until you like the thickness.":
    "Partez de la ligne et glissez jusqu’à l’épaisseur voulue.",
  "Open Stroke Weight in the right sidebar, and try other ends and corners.":
    "Ouvrez Épaisseur du trait, à droite, et essayez d’autres extrémités et d’autres angles.",
  "You can still move the points of the line with the Pointer Tool.":
    "Vous pouvez toujours déplacer les points de la ligne avec l’outil Sélection.",
  "Click “Convert Stroke to Shape”, or press Enter on the canvas.":
    "Cliquez sur « Convertir le trait en contour », ou appuyez sur Entrée sur le canevas.",
  "You only need this to edit the outline: an exported font gets shapes by itself. Ctrl+Z (Cmd+Z on a Mac) brings the line back.":
    "C’est utile seulement pour retoucher le contour : une police exportée reçoit les contours d’elle-même. Ctrl+Z (Cmd+Z sur Mac) rétablit la ligne.",
  "Put a test word on the canvas and judge letters next to each other.":
    "Mettez un mot d’essai sur le canevas et jugez les lettres les unes à côté des autres.",
  "Open Text Entry in the left sidebar.": "Ouvrez Texte, à gauche.",
  "Type a word, such as “nonono” or “Hamburg”.":
    "Saisissez un mot, par exemple « nonono » ou « Hamburg ».",
  "Type a slash and a glyph name for glyphs without a character, such as /a.alt.":
    "Pour un glyphe sans caractère, saisissez une barre oblique et son nom, par exemple /a.alt.",
  "Double-click a letter to edit it. Its neighbours stay visible.":
    "Double-cliquez sur une lettre pour la modifier. Ses voisines restent visibles.",
  "Print your font at several sizes, or save the sheet as a PDF.":
    "Imprimez votre police à plusieurs corps, ou enregistrez l’épreuve en PDF.",
  "Scroll to Proofing and click a spacing string, such as “nonon”.":
    "Descendez jusqu’à Épreuves et cliquez sur un texte d’espacement, par exemple « nonon ».",
  "Even rhythm in these strings means your basic spacing works.":
    "Si le rythme de ces textes est régulier, votre espacement de base fonctionne.",
  "Check “Waterfall sizes (pt)”. Remove the sizes you do not need.":
    "Vérifiez « Corps du waterfall (pt) ». Retirez les corps dont vous n’avez pas besoin.",
  "Click “Print proof sheet…”. In the new window, click “Print / Save as PDF”.":
    "Cliquez sur « Imprimer une épreuve… ». Dans la nouvelle fenêtre, cliquez sur « Imprimer ou enregistrer en PDF ».",
  "Nothing opened? Allow pop-ups for this page and try again.":
    "Rien ne s’est ouvert ? Autorisez les fenêtres pop-up pour cette page et réessayez.",
  "Move between the masters of a variable font and see what lies between.":
    "Passez d’un master à l’autre d’une police variable et regardez ce qui se trouve entre eux.",
  "Open Designspace Navigation in the left sidebar.": "Ouvrez Designspace, à gauche.",
  "You need a font with at least one axis, such as Weight.":
    "Il faut une police avec au moins un axe, par exemple la graisse.",
  "Drag an axis slider and watch the letters change.":
    "Faites glisser le curseur d’un axe et regardez les lettres changer.",
  "In the list of glyph sources, click a source to jump to that master. You can edit the outline there.":
    "Dans la liste des sources du glyphe, cliquez sur une source pour aller à ce master. Vous pouvez y modifier le contour.",
  "Between masters the shape is calculated, so there is nothing to edit.":
    "Entre les masters, la forme est calculée : il n’y a rien à modifier.",
  "Move, scale or align a shape by exact numbers.":
    "Déplacez, redimensionnez ou alignez une forme avec des valeurs exactes.",
  "Select part of the letter with the Pointer Tool.":
    "Sélectionnez une partie de la lettre avec l’outil Sélection.",
  "Open Selection Transformation in the right sidebar.":
    "Ouvrez Transformation, à droite.",
  "Choose the origin, type a value under Move, Scale, Rotate or Skew, then click the button beside it.":
    "Choisissez l’origine, saisissez une valeur sous Déplacer, Mettre à l’échelle, Pivoter ou Incliner, puis cliquez sur le bouton à côté.",
  "The origin is the point that stays put when you scale or rotate.":
    "L’origine est le point qui ne bouge pas quand vous redimensionnez ou faites pivoter.",
  "Not what you wanted? Press Ctrl+Z (Cmd+Z on a Mac) to undo.":
    "Ce n’est pas ce que vous vouliez ? Annulez avec Ctrl+Z (Cmd+Z sur Mac).",
  "See where a curve bends gently and where it turns sharply.":
    "Voyez où une courbe tourne doucement et où elle serre.",
  "Open Speed Punk in the right sidebar.": "Ouvrez Speed Punk, à droite.",
  "Click the red OFF button so that it says ON. If it is green, it is on already.":
    "Cliquez sur le bouton rouge DÉSACTIVÉ pour qu’il indique ACTIVÉ. S’il est vert, c’est déjà fait.",
  "Look for the colored lines on the outside of the curves. Drag “Comb length” if you want them longer or shorter.":
    "Repérez les lignes colorées à l’extérieur des courbes. Faites glisser « Longueur du peigne » pour les allonger ou les raccourcir.",
  "Read the colors: purple and blue are gentle, red and orange are sharp. Drag a handle and watch them change.":
    "Lisez les couleurs : violet et bleu, la courbe est douce ; rouge et orange, elle serre. Déplacez une poignée et regardez-les changer.",
  "Compare your curves with a reference and repair the ones that are off.":
    "Comparez vos courbes à une référence et corrigez celles qui s’en écartent.",
  "Choose the Curve Trajectory tool in the toolbar.":
    "Choisissez l’outil Trajectoire des courbes dans la barre d’outils.",
  "Open the Curve Trajectory panel in the right sidebar.":
    "Ouvrez le panneau Trajectoire des courbes, à droite.",
  "Look at Findings. Green is on the trajectory, orange is close, red is off.":
    "Regardez les résultats. Vert : sur la trajectoire. Orange : proche. Rouge : à l’écart.",
  "The reference is a guide. A curve you shaped on purpose may differ.":
    "La référence est un guide. Une courbe dessinée ainsi exprès peut s’en écarter.",
  "Select a curve and click “Fix selected”. Compare before and after with Ctrl+Z.":
    "Sélectionnez une courbe et cliquez sur « Corriger la sélection ». Comparez avant et après avec Ctrl+Z.",
  "Draw a stroke by hand and get an outline you can edit.":
    "Dessinez un trait à main levée et obtenez un contour modifiable.",
  "Choose the brush in the toolbar. Point at the button to see all brushes.":
    "Choisissez le pinceau dans la barre d’outils. Placez le pointeur sur le bouton pour voir tous les pinceaux.",
  "Drag across the canvas to draw a stroke.":
    "Glissez sur le canevas pour dessiner un trait.",
  "Open Brush Settings in the right sidebar.": "Ouvrez Pinceau, à droite.",
  "Change Size or the Contrast Range and draw again to compare.":
    "Changez la taille ou l’étendue du contraste, dessinez de nouveau et comparez.",
  "Settings apply to the next stroke, not to the ones already drawn.":
    "Les réglages valent pour le prochain trait, pas pour ceux déjà dessinés.",
  "Build a letter from a line of dots, and change its thickness dot by dot.":
    "Construisez une lettre avec une ligne de points, et changez son épaisseur point par point.",
  "Open an empty glyph: double-click a letter that has no drawing yet.":
    "Ouvrez un glyphe vide : double-cliquez sur une lettre qui n’est pas encore dessinée.",
  "Puppet Stroke replaces the outline of the glyph, so do not practise on a finished letter.":
    "Trait marionnette remplace le contour du glyphe : ne vous exercez pas sur une lettre finie.",
  "Hold the brush button in the toolbar and choose Puppet Stroke.":
    "Maintenez le bouton du pinceau dans la barre d’outils et choisissez Trait marionnette.",
  "Click three or four places along the line of your letter. The outline appears around the dots.":
    "Cliquez à trois ou quatre endroits le long de la lettre. Le contour apparaît autour des points.",
  "Drag a dot to bend the line.": "Faites glisser un point pour courber la ligne.",
  "Hold Alt and drag a dot upwards to make the stroke thicker there, or downwards to make it thinner.":
    "Maintenez Alt et faites glisser un point vers le haut pour épaissir le trait à cet endroit, vers le bas pour l’affiner.",
  "The dots are saved with the glyph, so you can come back to them later.":
    "Les points sont enregistrés avec le glyphe : vous pourrez y revenir.",
  "Reach common commands without leaving the canvas.":
    "Atteignez les commandes courantes sans quitter le canevas.",
  "Point at the canvas and press Q. A round menu opens at the pointer.":
    "Placez le pointeur sur le canevas et appuyez sur Q. Un menu circulaire s’ouvre sous le pointeur.",
  "Nothing happens? Click the canvas first, so that it receives your keys.":
    "Rien ne se passe ? Cliquez d’abord sur le canevas pour qu’il reçoive vos touches.",
  "Click a command. Dimmed commands need something else to be selected.":
    "Cliquez sur une commande. Les commandes grisées demandent une autre sélection.",
  "Press Escape to close the menu without choosing.":
    "Appuyez sur Échap pour fermer le menu sans choisir.",
  "Find outline mistakes before they cause trouble in the exported font.":
    "Trouvez les erreurs de contour avant qu’elles ne gênent dans la police exportée.",
  "Open Settings in the left sidebar.": "Ouvrez Réglages, à gauche.",
  "Under “Type Design appearance”, switch on “Outline Checks”.":
    "Sous « Affichage du dessin », activez « Contrôle des contours ».",
  "Look at the marks on the letter: orange is a missing extreme point, a red arrow is a wrong direction, purple is a tiny segment, blue is an open contour.":
    "Regardez les marques sur la lettre : orange, un point extrême manque ; flèche rouge, le sens est mauvais ; violet, un segment minuscule ; bleu, un contour ouvert.",
  "No marks means that nothing was found in this glyph.":
    "Aucune marque : rien n’a été trouvé dans ce glyphe.",
  "To repair several glyphs at once, open Font › Font overview, select them, and use “Add Extremes”, “Correct Path Direction” or “Remove Tiny Segments” in the Edit menu.":
    "Pour corriger plusieurs glyphes à la fois, ouvrez Police › Vue d’ensemble, sélectionnez-les et utilisez « Ajouter les points extrêmes », « Corriger le sens des contours » ou « Supprimer les segments minuscules » dans le menu Édition.",
  "Find out why a glyph does not interpolate between masters.":
    "Trouvez pourquoi un glyphe n’interpole pas entre les masters.",
  "In the editor, choose Font › Font overview.":
    "Dans l’éditeur, choisissez Police › Vue d’ensemble.",
  "You need a font with more than one master.":
    "Il faut une police avec plusieurs masters.",
  "Set View to List and look for glyphs with a compatibility warning.":
    "Réglez Affichage sur Liste et cherchez les glyphes signalés comme incompatibles.",
  "Rest the pointer on the warning to read what differs, such as the point count or the start point.":
    "Laissez le pointeur sur l’avertissement pour lire ce qui diffère, par exemple le nombre de points ou le point de départ.",
  "Open the glyph in the editor. The contours that do not match are outlined in red.":
    "Ouvrez le glyphe dans l’éditeur. Les contours qui ne correspondent pas sont entourés de rouge.",
  "The highlight is “Interpolation compatibility highlight” in the Settings panel. It is on unless you switched it off.":
    "Ce signal s’appelle « Incompatibilités d’interpolation » dans le panneau Réglages. Il est actif, sauf si vous l’avez désactivé.",
  "Give each master the same contours, with the same number of points in the same order. The red outline goes away.":
    "Donnez à chaque master les mêmes contours, avec le même nombre de points dans le même ordre. Le tracé rouge disparaît.",
  "Let one letter follow the spacing of another.":
    "Faites suivre à une lettre l’espacement d’une autre.",
  "Double-click the letter that should follow, such as h.":
    "Double-cliquez sur la lettre qui doit suivre, par exemple h.",
  "Open Selection Info in the right sidebar.":
    "Ouvrez Infos de la sélection, à droite.",
  "Find “Sidebearing keys”, two rows below Sidebearings. In the left field type =n and press Enter.":
    "Trouvez « Clés d’approche », deux lignes sous les approches. Dans le champ de gauche, saisissez =n et appuyez sur Entrée.",
  "It means: use the left sidebearing of n. Use the glyph's exact name. You can calculate too, such as =n+10.":
    "Cela signifie : reprendre l’approche gauche du n. Utilisez le nom exact du glyphe. Vous pouvez aussi calculer, par exemple =n+10.",
  "The link is stored, but the spacing has not moved yet. Open Font › Font overview, select the letter, and choose Edit › Update Metrics.":
    "Le lien est enregistré, mais l’espacement n’a pas encore bougé. Ouvrez Police › Vue d’ensemble, sélectionnez la lettre et choisissez Édition › Actualiser les mesures.",
  "Do the same whenever you change the n. You can select many letters at once.":
    "Refaites-le chaque fois que vous modifiez le n. Vous pouvez sélectionner plusieurs lettres à la fois.",
  "Find your way through the kerning groups and pairs of a font.":
    "Retrouvez-vous dans les groupes et les paires de crénage d’une police.",
  "Open Kerning Manager in the right sidebar.": "Ouvrez Crénage, à droite.",
  "Is it empty? Make a few pairs with the Kerning Tool first.":
    "C’est vide ? Créez d’abord quelques paires avec l’outil Crénage.",
  "Type a glyph name, such as A, in “Filter pairs and groups”.":
    "Saisissez un nom de glyphe, par exemple A, dans « Filtrer paires et groupes ».",
  "Read the groups. Letters in one group share their kerning, so one pair can cover many letters.":
    "Lisez les groupes. Les lettres d’un groupe partagent leur crénage : une seule paire peut couvrir beaucoup de lettres.",
  "Drag a glyph to another group to move it. This changes the font.":
    "Faites glisser un glyphe vers un autre groupe pour l’y déplacer. Cela modifie la police.",
  "Tick “Exceptions only” to see the pairs that differ from their group.":
    "Cochez « Exceptions seulement » pour voir les paires qui diffèrent de leur groupe.",
  "Exceptions are easy to forget. Check them again after you change a group.":
    "Les exceptions s’oublient facilement. Revoyez-les après chaque modification d’un groupe.",
  "Compare your letter with the same letter in another font.":
    "Comparez votre lettre avec la même lettre d’une autre police.",
  "Drop a .ttf, .otf, .woff or .woff2 file on the list, and click it.":
    "Déposez un fichier .ttf, .otf, .woff ou .woff2 dans la liste, et cliquez dessus.",
  "Use a font to learn from it. Copying its outlines may break its license.":
    "Une police sert ici à apprendre. Copier ses contours peut enfreindre sa licence.",
  "Open the letter you want to compare. The reference appears behind it.":
    "Ouvrez la lettre à comparer. La référence apparaît derrière.",
  "To see a different letter behind yours, type it in “Custom character”.":
    "Pour voir une autre lettre derrière la vôtre, saisissez-la dans « Caractère personnalisé ».",
  "Get OpenType features, such as ligatures and small caps, from your glyph names.":
    "Obtenez des fonctions OpenType, comme les ligatures et les petites capitales, à partir des noms de vos glyphes.",
  "Name your extra glyphs with a suffix, such as a.ss01 for a stylistic set, a.smcp for a small cap or f_i for a ligature.":
    "Donnez un suffixe à vos glyphes supplémentaires : a.ss01 pour un jeu stylistique, a.smcp pour une petite capitale, ou f_i pour une ligature.",
  "In the editor, choose Font › OpenType Features.":
    "Dans l’éditeur, choisissez Police › Fonctions OpenType.",
  "Click “Generate from glyph names”.":
    "Cliquez sur « Générer d’après les noms de glyphes ».",
  "Read the preview, then click Apply.": "Lisez l’aperçu, puis cliquez sur Appliquer.",
  "Code above “# Automatic Code” is kept. Everything below that line is replaced, so write your own code above it.":
    "Le code au-dessus de « # Automatic Code » est conservé. Tout ce qui est en dessous est remplacé : écrivez votre code au-dessus.",
  "Start the twelve-stage path that carries your own font to a release.":
    "Commencez le parcours en douze étapes qui mène votre police à la publication.",
  "Open the first stage and write your brief. It is saved for this font.":
    "Ouvrez la première étape et rédigez le cahier des charges. Il est enregistré pour cette police.",
  "Look at the checks in each stage. They read your font and never change it.":
    "Regardez les contrôles de chaque étape. Ils lisent votre police et ne la modifient jamais.",
  "“Look” is advice. Only “To do” holds a stage back.":
    "« À voir » est un conseil. Seul « À faire » retient une étape.",
  "Change a line of feature code and see what it does.":
    "Modifiez une ligne de code OpenType et regardez ce qu’elle fait.",
  "Open OpenType Features.": "Ouvrez Cours OpenType.",
  "On Course, open the first lesson and read it.":
    "Dans Cours, ouvrez la première leçon et lisez-la.",
  "Under “Try it”, change the text or the code and watch the result.":
    "Sous « Essayer », modifiez le texte ou le code et regardez le résultat.",
  "This is a practice font. Your own font does not change.":
    "C’est une police d’exercice. La vôtre ne change pas.",
  "Click “My font” at the top of the panel to see which features your font has.":
    "Cliquez sur « Ma police », en haut du panneau, pour voir les fonctions de votre police.",
  "Shape a letter with sliders instead of points.":
    "Modelez une lettre avec des curseurs au lieu de points.",
  "Open Variable Components.": "Ouvrez Composants variables.",
  "Click Workshop and choose a letter, such as o.":
    "Cliquez sur Atelier et choisissez une lettre, par exemple o.",
  "Move the sliders. Click “Show the example” to compare.":
    "Bougez les curseurs. Cliquez sur « Voir l’exemple » pour comparer.",
  "Nothing changes in your font until you click “Put this letter in my font”.":
    "Rien ne change dans votre police avant un clic sur « Mettre cette lettre dans ma police ».",
  "Put a construction grid behind a letter.":
    "Placez une grille de construction derrière une lettre.",
  "Click a letter on the canvas to select it.":
    "Cliquez sur une lettre du canevas pour la sélectionner.",
  "The grid belongs to the selected glyph.":
    "La grille appartient au glyphe sélectionné.",
  "Open Control Grid in the right sidebar.": "Ouvrez Grille de construction, à droite.",
  "Check that “Show grid” is ticked, then choose a preset such as “Thirds”.":
    "Vérifiez que « Afficher la grille » est coché, puis choisissez un préréglage tel que « Tiers ».",
  "Ctrl+Shift+G (Cmd+Shift+G on a Mac) shows or hides the grid.":
    "Ctrl+Maj+G (Cmd+Maj+G sur Mac) affiche ou masque la grille.",
  "Tick “Snap to metrics” to line the grid up with the font's own lines, such as the baseline and x-height.":
    "Cochez « Caler sur les mesures » pour aligner la grille sur les lignes de la police, comme la ligne de base et la hauteur d’x.",
  "Happy with it? Type a name and click Save to keep your own preset.":
    "Le résultat vous plaît ? Saisissez un nom et cliquez sur Enregistrer pour garder votre préréglage.",
  "Sketch over a letter without touching its outline.":
    "Faites un croquis sur une lettre sans toucher à son contour.",
  "Open Sketch Layer in the right sidebar.": "Ouvrez Croquis, à droite.",
  "Click the canvas and press S to start drawing. Draw a few strokes on a letter.":
    "Cliquez sur le canevas et appuyez sur S pour commencer. Tracez quelques traits sur une lettre.",
  "The outline is safe: sketches are kept apart from the font and are never exported.":
    "Le contour ne risque rien : les croquis sont gardés à part et ne sont jamais exportés.",
  "Press E to switch to the eraser, and E again for the pen. Ctrl+Z undoes a stroke.":
    "Appuyez sur E pour la gomme, et encore sur E pour revenir au crayon. Ctrl+Z annule un trait.",
  "Press Escape to stop drawing. Lower the opacity and trace your sketch with the Pen Tool.":
    "Appuyez sur Échap pour arrêter. Baissez l’opacité et repassez sur votre croquis avec l’outil Plume.",
  "Sketches are kept in this browser. Click “Export…” to save them to a file.":
    "Les croquis sont gardés dans ce navigateur. Cliquez sur « Exporter… » pour les enregistrer dans un fichier.",
  "Find handles that are too long, and shorten them.":
    "Trouvez les poignées trop longues et raccourcissez-les.",
  "Open Triangle Guardian in the right sidebar.": "Ouvrez Triangle Guardian, à droite.",
  "Tick “Show all segments” to see the triangle that belongs to each curve.":
    "Cochez « Afficher tous les segments » pour voir le triangle de chaque courbe.",
  "A handle that stays inside its triangle gives a calmer curve.":
    "Une poignée qui reste dans son triangle donne une courbe plus calme.",
  "Click a row under “This glyph” to select that curve.":
    "Cliquez sur une ligne sous « Ce glyphe » pour sélectionner cette courbe.",
  "“No violations” means that this letter is fine. Try an o or an s.":
    "« Aucun problème » : cette lettre est bonne. Essayez un o ou un s.",
  "Drag the handle shorter, or click “Fix all handles”. That is one undo step.":
    "Raccourcissez la poignée en la faisant glisser, ou cliquez sur « Corriger les poignées ». Tout s’annule en une fois.",
  "Find copies of one shape across the font, and see which ones drifted.":
    "Trouvez dans la police les copies d’une même forme, et celles qui se sont écartées.",
  "Double-click a letter with a shape that repeats, such as the bowl of b.":
    "Double-cliquez sur une lettre dont une forme se répète, comme la panse du b.",
  "Select a point on that shape.": "Sélectionnez un point de cette forme.",
  "The whole contour is compared, not only the point.":
    "Tout le contour est comparé, pas seulement le point.",
  "Open Commonform in the right sidebar.": "Ouvrez Commonform, à droite.",
  "Click “Find in font” and wait for the table.":
    "Cliquez sur « Chercher dans la police » et attendez le tableau.",
  "Tick “Allow mirrored” to find the bowl of d from the bowl of b.":
    "Cochez « Accepter les symétries » pour trouver la panse du d à partir de celle du b.",
  "Click a glyph in the results to open it with the matching shape selected. Repair the copies that drifted most.":
    "Cliquez sur un glyphe des résultats pour l’ouvrir avec la forme sélectionnée. Corrigez les copies les plus éloignées.",
  "Give the whole font a first, even spacing.":
    "Donnez à toute la police un premier espacement régulier.",
  "Draw the n first, then double-click it. Its stems set the rhythm.":
    "Dessinez d’abord le n, puis double-cliquez dessus. Ses fûts donnent le rythme.",
  "Open Cadence Spacer in the right sidebar.": "Ouvrez Cadence Spacer, à droite.",
  "Click “Beam from glyph”. The beam should cross the stems and nothing else.":
    "Cliquez sur « D’après le glyphe ». La ligne de mesure doit traverser les fûts et rien d’autre.",
  "Click “Preview (dry run)” and read the table. Nothing has changed yet.":
    "Cliquez sur « Aperçu (sans modifier) » et lisez le tableau. Rien n’a encore changé.",
  "Click “Apply spacing”, then look at a word on the canvas.":
    "Cliquez sur « Appliquer l’espacement », puis regardez un mot sur le canevas.",
  "“Revert last run” takes the whole run back.":
    "« Annuler le dernier passage » rétablit tout d’un coup.",
  "This line sits on the line": "Cette ligne est bien placée",
  "Flat edges that sit exactly on the baseline, x-height or cap height make a word stand straight.":
    "Des bords plats posés exactement sur la ligne de base, la hauteur d’x ou la hauteur des capitales donnent des mots bien droits.",
  "Nothing to do. Keep flat edges exactly on the line.":
    "Rien à faire. Gardez les bords plats exactement sur la ligne.",
  "This line misses the line": "Cette ligne manque la ligne de référence",
  "A flat edge a few units off looks like a mistake next to other letters: the letter seems to float or sink, and it can blur at small sizes.":
    "Un bord plat décalé de quelques unités passe pour une erreur à côté des autres lettres : la lettre semble flotter ou s’enfoncer, et elle peut devenir floue aux petits corps.",
  "Select both ends of the edge.": "Sélectionnez les deux extrémités du bord.",
  "Drag them towards the line until the pink line shows its name.":
    "Faites-les glisser vers la ligne jusqu’à ce que la ligne rose affiche son nom.",
  "Let go: the edge turns green.": "Relâchez : le bord devient vert.",
  "This line is slightly tilted": "Cette ligne penche un peu",
  "A line that is one or two units off level or upright usually comes from a small slip of the hand. On screen it shows as a small step.":
    "Une ligne qui s’écarte d’une ou deux unités de l’horizontale ou de la verticale vient souvent d’un petit geste de trop. À l’écran, cela donne une petite marche.",
  "Select one end of the line.": "Sélectionnez une extrémité de la ligne.",
  "Drag it until it is in line with the other end. A dashed pink line shows when it is.":
    "Faites-la glisser jusqu’à l’aligner sur l’autre. Un pointillé rose indique l’alignement.",
  "Keep the tilt if you want a tapered stem, but then make it clearly visible.":
    "Gardez l’inclinaison si vous voulez un fût évasé, mais rendez-la bien visible.",
  "Good overshoot": "Bon dépassement",
  "Round shapes look smaller than flat ones. Going a little past the line makes them look the same height.":
    "Les formes rondes paraissent plus petites que les plates. En dépassant un peu la ligne, elles semblent de la même hauteur.",
  "Nothing to do. Use about the same overshoot for all round letters.":
    "Rien à faire. Gardez à peu près le même dépassement pour toutes les lettres rondes.",
  "This curve has no overshoot": "Cette courbe n’a pas de dépassement",
  "A curve touches the line in only one spot, so an o that is exactly as tall as an x looks smaller. Most typefaces let curves pass the line by 1 to 2% of the letter height.":
    "Une courbe ne touche la ligne qu’en un point : un o exactement aussi haut qu’un x paraît plus petit. Dans la plupart des caractères, les courbes dépassent la ligne de 1 à 2 % de la hauteur de la lettre.",
  "Select the point at the top or bottom of the curve.":
    "Sélectionnez le point en haut ou en bas de la courbe.",
  "Move it just past the line, 10 to 15 units in a 1000 unit font.":
    "Placez-le juste au-delà de la ligne : 10 à 15 unités dans une police de 1000 unités.",
  "Use the same amount on every round letter.":
    "Donnez la même valeur à toutes les lettres rondes.",
  "This curve stops before the line": "Cette courbe s’arrête avant la ligne",
  "Curves already look smaller than flat shapes. One that doesn't reach the line looks clearly too short.":
    "Les courbes paraissent déjà plus petites que les formes plates. Celle qui n’atteint pas la ligne paraît nettement trop courte.",
  "Move it to the line, then 10 to 15 units past it.":
    "Amenez-le sur la ligne, puis 10 à 15 unités au-delà.",
  "This curve goes far past the line": "Cette courbe dépasse trop la ligne",
  "Too much overshoot makes the letter look bigger than its neighbours. More than 3% is rare, except in very bold or very large type.":
    "Trop de dépassement fait paraître la lettre plus grande que ses voisines. Plus de 3 % est rare, sauf dans les caractères très gras ou très grands.",
  "Compare it with your other round letters.":
    "Comparez-la à vos autres lettres rondes.",
  "Bring the point back to 10 to 15 units past the line.":
    "Ramenez le point à 10 ou 15 unités au-delà de la ligne.",
  "There is a small kink here": "Il y a une petite cassure ici",
  "The two sides of this point almost share one direction. The eye notices the small corner, most of all in large sizes.":
    "Les deux côtés de ce point ont presque la même direction. L’œil remarque ce petit angle, surtout aux grands corps.",
  "Double-click the point to make it smooth.":
    "Double-cliquez sur le point pour le rendre lisse.",
  "Both handles, or the handle and the straight line, now lie on one line.":
    "Les deux poignées, ou la poignée et la ligne droite, sont maintenant alignées.",
  "If you want a corner, make it a clear one.":
    "Si vous voulez un angle, faites-le franc.",
  "This handle is almost straight": "Cette poignée est presque droite",
  "At the top, bottom and sides of a curve, handles should be exactly horizontal or vertical. A small tilt makes the curve lean, and moves its highest spot away from the point.":
    "En haut, en bas et sur les côtés d’une courbe, les poignées doivent être exactement horizontales ou verticales. Une légère inclinaison fait pencher la courbe et éloigne son sommet du point.",
  "Drag the handle until the pink line says it is horizontal or vertical.":
    "Faites glisser la poignée jusqu’à ce que la ligne rose indique qu’elle est horizontale ou verticale.",
  "Or hold Shift while you drag to keep it straight.":
    "Ou maintenez Maj pendant le déplacement pour la garder droite.",
  "This handle is too long": "Cette poignée est trop longue",
  "Imagine both handles growing until they cross. A handle that passes the crossing pulls the curve out and back in, which makes a bump.":
    "Imaginez que les deux poignées s’allongent jusqu’à se croiser. Une poignée qui passe ce croisement tire la courbe vers l’extérieur puis la ramène, ce qui fait une bosse.",
  "Shorten the handle until it ends before the crossing.":
    "Raccourcissez la poignée pour qu’elle s’arrête avant le croisement.",
  "For a round curve, stop a little past halfway to the crossing.":
    "Pour une courbe ronde, arrêtez-vous un peu après la moitié du chemin.",
  "Triangle Guardian draws the crossing for you.":
    "Triangle Guardian dessine ce croisement pour vous.",
  "One handle does all the work": "Une seule poignée fait tout le travail",
  "With one long and one short handle, the curve bends sharply at one end and is nearly flat at the other. That can be right in a shoulder, but in a bowl it looks lumpy.":
    "Avec une poignée longue et une courte, la courbe serre à un bout et reste presque plate à l’autre. Cela peut convenir à une épaule, mais une panse paraît bosselée.",
  "Shorten the long handle and lengthen the short one.":
    "Raccourcissez la longue poignée et allongez la courte.",
  "Aim for handles that go equally far towards the spot where they would cross.":
    "Visez des poignées qui vont aussi loin l’une que l’autre vers le point où elles se croiseraient.",
  "Turn on Speed Punk to see the bend even out.":
    "Activez Speed Punk pour voir la courbure devenir régulière.",
  "Both handles are very short": "Les deux poignées sont très courtes",
  "Short handles give an almost straight line with a quick turn at both ends, so the curve looks like a cut corner.":
    "Des poignées courtes donnent une ligne presque droite avec un virage brusque à chaque bout : la courbe ressemble à un angle coupé.",
  "Pull both handles out to a little over half the way to where they would cross.":
    "Tirez les deux poignées un peu au-delà de la moitié du chemin vers leur croisement.",
  "Use the same share on both sides for an even curve.":
    "Gardez la même proportion des deux côtés pour une courbe régulière.",
  "A point is missing at the edge": "Il manque un point au bord",
  "The curve reaches its furthest spot here, but there is no point. With points at the top, bottom, left and right you control the height and width exactly, and the font renders better.":
    "La courbe atteint ici son point le plus éloigné, mais sans point. Avec des points en haut, en bas, à gauche et à droite, vous maîtrisez exactement la hauteur et la largeur, et la police s’affiche mieux.",
  "Use the pen tool to click on the curve at the mark.":
    "Avec l’outil Plume, cliquez sur la courbe à l’endroit marqué.",
  "Make its handles exactly horizontal or vertical.":
    "Mettez ses poignées exactement à l’horizontale ou à la verticale.",
  "Then remove points nearby that you no longer need.":
    "Supprimez ensuite les points voisins devenus inutiles.",
  "Type Revival": "Revival",
  "A course about bringing an old typeface back, from finding a source to releasing the font, in English and French. Its light table puts the letters of a scanned page behind your own.":
    "Un cours pour faire revivre un caractère ancien, de la recherche d’une source à la publication de la police. Sa table lumineuse place les lettres d’une page scannée derrière les vôtres.",
  "Open the Type Revival panel.": "Ouvrez le panneau Revival.",
  "On Course, click the first lesson. Each ends with a question or an exercise.":
    "Dans Cours, cliquez sur la première leçon. Chacune se termine par une question ou un exercice.",
  "On Light table, choose one of the two old alphabets, or click “Open a scan…” and measure your own page.":
    "Dans Table lumineuse, choisissez l’un des deux alphabets anciens, ou cliquez sur « Ouvrir un scan… » et mesurez votre propre page.",
  "Choose letters and click “Place … letters behind my glyphs”. They get the right size and stand on the baseline.":
    "Choisissez des lettres et cliquez sur « Placer … lettres derrière mes glyphes ». Elles prennent la bonne taille et se posent sur la ligne de base.",
  "On Revival file, note where the letters come from. The checks below it show what is still missing.":
    "Dans Dossier, notez d’où viennent les lettres. Les contrôles, plus bas, montrent ce qui manque encore.",
  "Most of the work in a revival happens before the first point: choosing a source, measuring it and deciding what must survive.":
    "L’essentiel d’un revival se joue avant le premier point : choisir une source, la mesurer et décider de ce qui doit survivre.",
  "Drawing a font after an old book or specimen.":
    "Dessiner une police d’après un livre ou un spécimen ancien.",
  "Putting a whole scanned alphabet behind your glyphs at one scale.":
    "Placer tout un alphabet scanné derrière vos glyphes, à une seule échelle.",
  "Learning to see what belongs to the type and what to the printing.":
    "Apprendre à distinguer ce qui vient du caractère et ce qui vient de l’impression.",
  "Learn tab → Type Revival": "Onglet Apprendre → Revival",
  "Plugin: type-revival": "Module : type-revival",
  "Put an 18th-century letter behind your own.":
    "Placez une lettre du XVIIIe siècle derrière la vôtre.",
  "Open Type Revival.": "Ouvrez Revival.",
  "Click Light table. The page with the first alphabet is ready to use.":
    "Cliquez sur Table lumineuse. La page du premier alphabet est prête.",
  "Next to “Choose”, click None. Then click the n.":
    "À côté de « Choisir », cliquez sur Aucune, puis sur le n.",
  "Click “Place n behind my glyph”.": "Cliquez sur « Placer n derrière mon glyphe ».",
  "Your outline does not change. Undo is in the message at the top of the panel.":
    "Votre contour ne change pas. Pour annuler, utilisez le message en haut du panneau.",
  "Double-click the n in the editor. The old letter is behind it, on the same baseline.":
    "Double-cliquez sur le n dans l’éditeur. La lettre ancienne est derrière lui, sur la même ligne de base.",
  "Adds ligatures, small capitals, fractions and other OpenType features without code. You see each one on your own letters first.":
    "Ajoute des ligatures, des petites capitales, des fractions et d’autres fonctions OpenType sans code. Vous voyez d’abord chacune sur vos propres lettres.",
  "Feature Builder": "Assistant de fonctions",
  "Choose the Features workspace at the top of the editor.":
    "Choisissez l’espace Fonctions en haut de l’éditeur.",
  "Pick a feature. The example shows what it does, and “On your own letters” shows it in your font.":
    "Choisissez une fonction. L’exemple montre son effet, et « Sur vos propres lettres » la montre dans votre police.",
  "Is a glyph missing? Click “Make it” and the app makes a first version for you to draw over.":
    "Il manque un glyphe ? Cliquez sur « Créer » : l’application en prépare une première version, à redessiner.",
  "Click “Add to my font”. The result appears on the canvas, and Undo takes it back.":
    "Cliquez sur « Ajouter à ma police ». Le résultat apparaît sur le canevas, et « Annuler » revient en arrière.",
  "Open “See the code” to read what the app wrote, line by line.":
    "Ouvrez « Voir le code » pour lire, ligne par ligne, ce que l’application a écrit.",
  "A first feature should take a minute. You see the result, and the code comes after that.":
    "Une première fonction doit prendre une minute. Vous voyez le résultat, le code vient ensuite.",
  "Your first ligature or stylistic set.":
    "Votre première ligature ou votre premier jeu stylistique.",
  "Finding out which features your font is ready for.":
    "Savoir quelles fonctions votre police peut déjà recevoir.",
  "Learning feature code from your own letters.":
    "Apprendre le code des fonctions à partir de vos propres lettres.",
  "Features workspace → Features": "Espace Fonctions → Fonctions",
  "Feature Code beside the canvas": "Code des fonctions à côté du canevas",
  "The OpenType code of the font next to your letters, with snippets, an explanation of each line and help with mistakes.":
    "Le code OpenType de la police à côté de vos lettres, avec des modèles, une explication de chaque ligne et une aide en cas d’erreur.",
  "Choose the Features workspace. The code is on the right.":
    "Choisissez l’espace Fonctions. Le code est à droite.",
  "Click “Snippets” and pick one. It says so when your font doesn't have the glyphs of the example yet.":
    "Cliquez sur « Modèles » et choisissez-en un. Il signale les glyphes de l’exemple que votre police n’a pas encore.",
  "Press Tab to go from one part of the snippet to the next.":
    "Appuyez sur Tab pour passer d’une partie du modèle à la suivante.",
  "Click a line to read what it does, under the code.":
    "Cliquez sur une ligne pour lire son effet, sous le code.",
  "Click a message to go to the mistake.":
    "Cliquez sur un message pour aller à l’erreur.",
  "Code is easier to learn when every line says what it does and the letters are next to it.":
    "Le code s’apprend mieux quand chaque ligne dit ce qu’elle fait et que les lettres sont à côté.",
  "Writing rules that the Feature Builder doesn't have.":
    "Écrire des règles que l’assistant ne propose pas.",
  "Repairing a mistake that stops all features.":
    "Corriger une erreur qui bloque toutes les fonctions.",
  "Features workspace → Code": "Espace Fonctions → Code",
  "Font menu → OpenType Features (larger)":
    "Menu Police → Fonctions OpenType (en plus grand)",
  "Add your first OpenType feature, without writing code.":
    "Ajouter votre première fonction OpenType, sans écrire de code.",
  "Open Features.": "Ouvrez Fonctions.",
  "The Features workspace at the top of the editor has everything together.":
    "L’espace Fonctions, en haut de l’éditeur, réunit tout.",
  "Click “Ligatures” and look at the example.":
    "Cliquez sur « Ligatures » et regardez l’exemple.",
  "“Before” is what people type. “After” is what they see.":
    "« Avant » : ce que l’on saisit. « Après » : ce que l’on voit.",
  "Is a glyph missing in your font? Click “Make it” for a first version.":
    "Il manque un glyphe dans votre police ? Cliquez sur « Créer » pour une première version.",
  "It is a new glyph. The letters it comes from do not change.":
    "C’est un nouveau glyphe. Les lettres d’origine ne changent pas.",
  "Click “Add to my font”, and see the ligature on the canvas.":
    "Cliquez sur « Ajouter à ma police » et regardez la ligature sur le canevas.",
  "Undo in the message takes it back.":
    "« Annuler », dans le message du panneau, revient en arrière.",
  "Open “See the code” to read what the app wrote for you.":
    "Ouvrez « Voir le code » pour lire ce que l’application a écrit pour vous.",
  "Put a snippet in the code and read what it does.":
    "Insérer un modèle dans le code et lire ce qu’il fait.",
  "Open Feature Code.": "Ouvrez Code des fonctions.",
  "Click “Snippets” and insert “Swap one letter”.":
    "Cliquez sur « Modèles » et insérez « Remplacer une lettre ».",
  "The names are examples. The snippet tells which of them your font doesn't have.":
    "Les noms sont des exemples. Le modèle indique ceux que votre police n’a pas.",
  "Press Tab to go to the next name, and type the glyph you want.":
    "Appuyez sur Tab pour passer au nom suivant, et saisissez le glyphe voulu.",
  "Read under the code what the line does. Is there a message? Click it to go to the mistake.":
    "Lisez sous le code ce que fait la ligne. Un message s’affiche ? Cliquez dessus pour aller à l’erreur.",
  "Ctrl+Z (Cmd+Z on a Mac) in the code takes your changes back.":
    "Ctrl+Z (Cmd+Z sur un Mac) dans le code annule vos changements.",
  "Versions and Duplicate": "Versions et duplication",
  "Save versions of a font, see which glyphs changed, and go back with the whole font or with single glyphs.":
    "Enregistrez des versions d’une police, voyez quels glyphes ont changé et revenez en arrière, pour toute la police ou pour certains glyphes.",
  "Choose File → “Save version…” (Ctrl+S, or Cmd+S on a Mac) and give it a name.":
    "Choisissez Fichier → « Enregistrer une version… » (Ctrl+S, ou Cmd+S sur Mac) et donnez-lui un nom.",
  "Choose File → “Version history…” and click a version: the glyphs that changed since then are shown with both outlines.":
    "Choisissez Fichier → « Historique des versions… » et cliquez sur une version : les glyphes modifiés depuis s’affichent avec les deux contours.",
  "Click “Restore whole font”, or select some of the glyphs to restore only those. What you had before is saved in the list first.":
    "Cliquez sur « Restaurer toute la police », ou sélectionnez des glyphes pour ne restaurer que ceux-ci. L’état précédent est d’abord enregistré dans la liste.",
  "Choose “Open as a copy…” to compare a version with the font, or File → “Duplicate font…” for a copy of the font as it is now.":
    "Choisissez « Ouvrir en tant que copie… » pour comparer une version avec la police, ou Fichier → « Dupliquer la police… » pour copier la police dans son état actuel.",
  "Try something bold without fear, and without folders full of “final-2” copies.":
    "Osez un essai audacieux sans risque, et sans dossiers remplis de copies « final-2 ».",
  "Trying other serifs or proportions, and keeping only the glyphs that got better.":
    "Essayer d’autres empattements ou proportions, et ne garder que les glyphes réussis.",
  "Finding out what you changed since last week.":
    "Retrouver ce que vous avez modifié depuis la semaine dernière.",
  "Starting a new family from an existing font.":
    "Commencer une nouvelle famille à partir d’une police existante.",
  "File menu, in Type Design, the font overview and font info":
    "Menu Fichier, dans le dessin, la vue d’ensemble et les informations de police",
  "The versions are in the folder “Versions”, next to the font: keep it with the font when you move it":
    "Les versions sont dans le dossier « Versions », à côté de la police : gardez-le avec elle quand vous la déplacez",
  "Images: crop scans and sketches": "Images : recadrer scans et croquis",
  "Keep scans, photos and sketches in the font, crop letters from them with a shape, and place the crops in glyphs to draw over.":
    "Gardez vos scans, photos et croquis dans la police, recadrez-y des lettres avec une forme et placez-les dans les glyphes pour dessiner par-dessus.",
  "Choose Font › Images, and add an image, drop one on the page, or paste one.":
    "Choisissez Police › Images, puis ajoutez une image, déposez-la sur la page ou collez-la.",
  "Straighten it: drag with the Straighten tool (L) along a line that should be level. Adjust brightness and contrast, or make it black and white.":
    "Redressez-la : avec l’outil Redresser (L), tracez le long d’une ligne qui doit être horizontale. Réglez la luminosité et le contraste, ou passez l’image en noir et blanc.",
  "Draw a crop around a letter with the rectangle (R), the ellipse (O) or the pen (P).":
    "Tracez un recadrage autour d’une lettre avec le rectangle (R), l’ellipse (O) ou la plume (P).",
  "Type the letter and press Enter. The crop becomes the background image of that glyph, at the height of the letter.":
    "Tapez la lettre et appuyez sur Entrée. Le recadrage devient l’image de fond de ce glyphe, à la hauteur de la lettre.",
  "Change the crop or the image at any time, and click “Update in glyphs”. The letter stays where you put it.":
    "Modifiez le recadrage ou l’image à tout moment, puis cliquez sur « Mettre à jour dans les glyphes ». La lettre reste là où vous l’avez placée.",
  "To paste a crop yourself, copy it here, and paste it in a glyph.":
    "Pour coller un recadrage vous-même, copiez-le ici et collez-le dans un glyphe.",
  "Preparing drawings used to need another application. The original is never changed: a crop is only a shape on top of it.":
    "Il fallait jusqu’ici une autre application pour préparer ses dessins. L’original n’est jamais modifié : un recadrage n’est qu’une forme posée dessus.",
  "Reviving a typeface from an old specimen, with all letters at the same scale.":
    "Faire revivre un caractère à partir d’un spécimen ancien, avec toutes les lettres à la même échelle.",
  "Drawing over your own sketches on paper.":
    "Dessiner par-dessus vos propres croquis sur papier.",
  "Cropping an image that is in a glyph already: right-click it and choose “Crop Image…”.":
    "Recadrer une image déjà présente dans un glyphe : faites un clic droit et choisissez « Recadrer l’image… ».",
  "Font › Images": "Police › Images",
  "Type Design → right-click menu → Crop Image…":
    "Canevas → clic droit → Recadrer l’image…",
  "Get a letter from a scan or a photo into a glyph, ready to draw over.":
    "Placer une lettre d’un scan ou d’une photo dans un glyphe, prête à être redessinée.",
  "Choose Font › Images, and click “Add image…”.":
    "Choisissez Police › Images et cliquez sur « Ajouter une image… ».",
  "PNG, JPEG and WebP work. The original is kept in the font.":
    "Les formats PNG, JPEG et WebP conviennent. L’original est conservé dans la police.",
  "Is the text not level? Press L and drag along the baseline, from the first letter to the last.":
    "Le texte est de travers ? Appuyez sur L et tracez le long de la ligne de base, de la première à la dernière lettre.",
  "Brightness, contrast and black and white are on the right. You can always go back.":
    "La luminosité, le contraste et le noir et blanc se règlent à droite. Vous pouvez toujours revenir en arrière.",
  "Press R and drag a rectangle around one letter. Leave some space on all sides.":
    "Appuyez sur R et tracez un rectangle autour d’une lettre. Laissez un peu d’espace de chaque côté.",
  "Do neighbors get in the way? Press P and click around the letter with the pen instead.":
    "Les lettres voisines gênent ? Appuyez sur P et cliquez autour de la lettre avec la plume.",
  "Type the letter, and press Enter. It is placed in its glyph, from the baseline up to the right height.":
    "Tapez la lettre et appuyez sur Entrée. Elle est placée dans son glyphe, sur la ligne de base et à la bonne hauteur.",
  "The next letters of the same image get the same scale, so they keep their proportions.":
    "Les lettres suivantes de la même image prennent la même échelle et gardent ainsi leurs proportions.",
  "Click the name of the glyph under “Used in” to open it, and draw over the image.":
    "Sous « Utilisé dans », cliquez sur le nom du glyphe pour l’ouvrir, puis dessinez par-dessus l’image.",
  "Back on the Images page, drag a side of the crop, and click “Update in glyphs”. The crop changes, and the letter stays in its place.":
    "De retour sur la page Images, tirez un côté du recadrage et cliquez sur « Mettre à jour dans les glyphes ». Le recadrage change et la lettre reste à sa place.",
  "Test Page: your font on paper": "Page d’épreuve : votre police sur le papier",
  "Choose Font › Test Page. The page starts with a sample text, so there is something to look at right away.":
    "Choisissez Police › Page d’épreuve. La page contient déjà un texte type : vous avez tout de suite quelque chose à regarder.",
  "Choose a format, such as A4 or B2, and set the margins.":
    "Choisissez un format, par exemple A4 ou B2, et réglez les marges.",
  "Click a color pair, or choose your own colors for the text and the background. The contrast tells you if the text is easy to read. Press X to swap the colors.":
    "Cliquez sur une paire de couleurs, ou choisissez vous-même celles du texte et du fond. Le contraste vous indique si le texte est facile à lire. Appuyez sur X pour inverser les couleurs.",
  "Choose a master, or move the axis sliders, to test another weight of the font.":
    "Choisissez un master, ou déplacez les curseurs des axes, pour essayer une autre graisse de la police.",
  "Click “Save as PDF…” to print the page, or “Save as Picture…” to show it to somebody.":
    "Cliquez sur « Enregistrer en PDF… » pour imprimer la page, ou sur « Enregistrer en image… » pour la montrer à quelqu’un.",
  "Letters that look right one by one can still make a restless page. You find that out in a real text, at a real size.":
    "Des lettres réussies une à une peuvent donner une page agitée. On ne le voit que dans un vrai texte, au vrai corps.",
  "Checking spacing and color of the text at 9 or 10 points.":
    "Vérifier l’approche et le gris typographique en corps 9 ou 10.",
  "Testing white letters on black, or on a colored background.":
    "Essayer des lettres blanches sur fond noir ou sur un fond de couleur.",
  "Seeing which letters are still missing for a real text.":
    "Voir quelles lettres manquent encore pour composer un vrai texte.",
  "Font › Test Page": "Police › Page d’épreuve",
  "Choose Font › Test Page.": "Choisissez Police › Page d’épreuve.",
  "Letters that are not in the font yet show as empty frames. Click “Only use letters in the font” at the bottom for a text without them.":
    "Les lettres qui ne sont pas encore dans la police apparaissent comme des cadres vides. Cliquez en bas sur « N’utiliser que les lettres de la police » pour obtenir un texte qui s’en passe.",
  "Under “Colors”, click white on black. Do the letters look bolder now?":
    "Sous « Couleurs », cliquez sur la paire blanc sur noir. Les lettres paraissent-elles plus grasses ?",
  "That is normal: light shapes seem to grow on a dark background. Press X to swap the colors and compare.":
    "C’est normal : les formes claires semblent grossir sur un fond sombre. Appuyez sur X pour inverser les couleurs et comparer.",
  "Click “Save as PDF…”, and print the page at 100%. Paper shows things that a screen hides.":
    "Cliquez sur « Enregistrer en PDF… » et imprimez la page à 100 %. Le papier montre ce que l’écran cache.",
  "Smart Shapes": "Formes intelligentes",
  "Draw circles, stars, bowls, arches and stems, and keep changing them with sliders afterwards.":
    "Dessinez des cercles, des étoiles, des panses, des arches et des fûts, puis continuez à les régler avec des curseurs.",
  "Double-click a glyph to edit it, and open Smart Shapes in the right sidebar.":
    "Double-cliquez sur un glyphe pour le modifier, puis ouvrez Formes intelligentes dans le panneau de droite.",
  "Choose a shape, and drag on the canvas to draw it. Hold Shift for the same width and height.":
    "Choisissez une forme et glissez sur le canevas pour la dessiner. Maintenez Maj pour une largeur et une hauteur égales.",
  "Move the sliders. The shape changes while you look at it.":
    "Déplacez les curseurs. La forme change sous vos yeux.",
  "Move or stretch the shape as usual. Select it later to get its sliders back, also after saving.":
    "Déplacez ou étirez la forme comme d’habitude. Sélectionnez-la plus tard pour retrouver ses curseurs, même après l’enregistrement.",
  "Combine shapes with the Shape Builder to make a letter.":
    "Combinez des formes avec le Concepteur de forme pour construire une lettre.",
  "Get from nothing to the first letters in minutes, with parts that fit together.":
    "Passer de la page blanche aux premières lettres en quelques minutes, avec des éléments qui vont ensemble.",
  "The first n and o of a new font.":
    "Le premier n et le premier o d’une nouvelle police.",
  "Trying how thick a stem should be.": "Essayer différentes graisses de fût.",
  "Dots, stars and other symbols.": "Les points, les étoiles et d’autres symboles.",
  "Right sidebar → Smart Shapes": "Panneau de droite → Formes intelligentes",
  "Curve Harmonizer": "Harmoniseur de courbes",
  "Make the curves of a letter flow with one click, and set how round or square they are.":
    "Rendez les courbes d’une lettre fluides en un clic, et réglez leur tension, de ronde à carrée.",
  "Double-click a glyph to edit it, and open Curve Harmonizer in the right sidebar.":
    "Double-cliquez sur un glyphe pour le modifier, puis ouvrez Harmoniseur de courbes dans le panneau de droite.",
  "Click “Harmonize Curves”, or press Shift+H. Flow shows how well the curves run into each other.":
    "Cliquez sur « Harmoniser les courbes » ou appuyez sur Maj+H. « Fluidité » montre la qualité du passage d’une courbe à l’autre.",
  "Choose a curve, from soft to square, or move the Fullness slider.":
    "Choisissez une courbe, de douce à carrée, ou déplacez le curseur Tension.",
  "Select some points first to change only their curves.":
    "Sélectionnez d’abord des points pour ne modifier que leurs courbes.",
  "Type a letter at “Same curves as” to give this letter the curves of that one.":
    "Tapez une lettre dans « Mêmes courbes que » pour donner à cette lettre les courbes de l’autre.",
  "Smooth curves take years of practice. Get them now, and see what makes them smooth.":
    "Dessiner des courbes fluides demande des années de pratique. Obtenez-les dès maintenant, et voyez ce qui les rend fluides.",
  "Cleaning up a traced or a quickly drawn letter.":
    "Nettoyer une lettre vectorisée ou dessinée rapidement.",
  "Giving all round letters the same character.":
    "Donner le même caractère à toutes les lettres rondes.",
  "Turning a geometric font into a squarer one.":
    "Rendre plus carrée une police géométrique.",
  "Right sidebar → Curve Harmonizer": "Panneau de droite → Harmoniseur de courbes",
  "Shift+H": "Maj+H",
  "Shape Effects": "Effets de forme",
  "Live symmetry, thicker or thinner strokes, pucker and bloat, and repeated shapes.":
    "Symétrie en direct, traits plus gras ou plus maigres, pincement et gonflement, formes répétées.",
  "Double-click a glyph to edit it, and open Shape Effects in the right sidebar.":
    "Double-cliquez sur un glyphe pour le modifier, puis ouvrez Effets de forme dans le panneau de droite.",
  "Turn on live symmetry, and drag a point of a symmetric shape. Its mirror image moves along.":
    "Activez la symétrie en direct et déplacez un point d’une forme symétrique. Son reflet se déplace aussi.",
  "Move the Stems or Horizontals slider to make strokes thicker or thinner. The height stays the same.":
    "Déplacez le curseur Fûts ou Horizontales pour rendre les traits plus gras ou plus maigres. La hauteur ne change pas.",
  "Set the copies, distance and turn, and click “Repeat shape”.":
    "Réglez les copies, la distance et la rotation, puis cliquez sur « Répéter la forme ».",
  "Do once what would otherwise take two, four or twelve times the work.":
    "Faire une seule fois ce qui demanderait deux, quatre ou douze fois plus de travail.",
  "A first bold from a regular: the points stay compatible.":
    "Un premier gras à partir d’un romain : les points restent compatibles.",
  "Drawing an o, an A or a T from one half.":
    "Dessiner un o, un A ou un T à partir d’une moitié.",
  "Patterns, flowers and asterisks.": "Les motifs, les fleurs et les astérisques.",
  "Right sidebar → Shape Effects": "Panneau de droite → Effets de forme",
  "Draw an o with sliders instead of points.":
    "Dessinez un o avec des curseurs au lieu de points.",
  "Open Smart Shapes in the right sidebar.":
    "Ouvrez Formes intelligentes dans le panneau de droite.",
  "Choose the Bowl, and drag on the canvas from the baseline to the x-height.":
    "Choisissez la panse et glissez sur le canevas, de la ligne de base à la hauteur d’x.",
  "Move the Stem and the Thin part sliders until you like the o.":
    "Déplacez les curseurs Fût et Délié jusqu’à ce que le o vous plaise.",
  "Round letters look best when the sides are a bit thicker than the top.":
    "Les lettres rondes sont plus justes quand les côtés sont un peu plus épais que le haut.",
  "Choose the Pointer Tool and stretch the shape. Select it again: the sliders are still there.":
    "Choisissez l’outil Sélection et étirez la forme. Sélectionnez-la à nouveau : les curseurs sont toujours là.",
  "After you move a single point by hand, it is an ordinary outline. “Use settings again” brings the shape back.":
    "Dès que vous déplacez un point à la main, c’est un contour ordinaire. « Reprendre les réglages » rétablit la forme.",
  "Make bumpy curves flow, and see the difference.":
    "Rendez fluides des courbes bosselées, et voyez la différence.",
  "Open Curve Harmonizer in the right sidebar.":
    "Ouvrez Harmoniseur de courbes dans le panneau de droite.",
  "Pull a handle of a round letter too far, so that the curve gets a bump. Flow goes down.":
    "Tirez trop loin une poignée d’une lettre ronde pour créer une bosse. La fluidité baisse.",
  "Click “Harmonize Curves”. The bump is gone, and your points are where they were.":
    "Cliquez sur « Harmoniser les courbes ». La bosse a disparu et vos points n’ont pas bougé.",
  "Move the Fullness slider. The thin line shows the shape before.":
    "Déplacez le curseur Tension. La ligne fine montre la forme d’avant.",
  "Use the same fullness in all round letters, and they look like a family.":
    "Avec la même tension dans toutes les lettres rondes, elles forment une famille.",
  "Change both sides of a letter at once, and make it bolder.":
    "Modifiez les deux côtés d’une lettre à la fois, et rendez-la plus grasse.",
  "Open Shape Effects in the right sidebar.":
    "Ouvrez Effets de forme dans le panneau de droite.",
  "Turn on “Left and right” under Live symmetry. Drag a point at the side of a symmetric shape, such as an o.":
    "Activez « Gauche et droite » sous « Symétrie en direct ». Déplacez un point sur le côté d’une forme symétrique, comme un o.",
  "A dashed line shows the middle. No line? Click “Make symmetric” first.":
    "Une ligne pointillée montre le milieu. Pas de ligne ? Cliquez d’abord sous « Rendre symétrique ».",
  "Move the Stems slider to the right. The letter gets bolder, at the same height.":
    "Déplacez le curseur Fûts vers la droite. La lettre devient plus grasse, à la même hauteur.",
  "See your font on a real page, from A6 to B2, and make a page to present it: write, move and draw right on the paper.":
    "Voyez votre police sur une vraie page, de A6 à B2, et composez une page pour la présenter : écrivez, déplacez et dessinez directement sur le papier.",
  "Click something on the page to choose it, and drag it where you want. Dotted lines show when it is in line with something else. Pull the squares to resize it, and the circle to turn it.":
    "Cliquez sur un élément de la page pour le choisir, puis faites-le glisser où vous voulez. Des lignes pointillées indiquent qu’il est aligné sur un autre élément. Tirez les carrés pour le redimensionner et le cercle pour le tourner.",
  "Double-click a text to write on the page. Its size, line height, tracking, alignment and columns are in the panel at the right.":
    "Double-cliquez sur un texte pour écrire sur la page. Le corps, l’interlignage, l’interlettrage, l’alignement et les colonnes se règlent dans le panneau de droite.",
  "The bar at the bottom has more: text, glyphs, rectangles, ellipses, polygons, stars, lines and arrows. Click one, or drag it onto the page.":
    "La barre du bas permet d’ajouter des textes, des glyphes, des rectangles, des ellipses, des polygones, des étoiles, des filets et des flèches. Cliquez sur un bouton, ou faites-le glisser sur la page.",
  "Double-click a shape or a glyph to move its points. That makes a copy on the page: the glyph in the font stays as it is. Click “Edit in the Font” to change the glyph itself.":
    "Double-cliquez sur une forme ou un glyphe pour déplacer ses points. Cela crée une copie sur la page : le glyphe de la police reste tel quel. Cliquez sur « Modifier dans la police » pour modifier le glyphe lui-même.",
  "“Ready-made layouts” make a poster, the alphabet, a list of sizes or a list of masters. Everything in them can be changed.":
    "Les « mises en page prêtes à l’emploi » composent une affiche, l’alphabet, une échelle de corps ou la liste des masters. Tout y reste modifiable.",
  "Making a poster or a specimen page when your font is finished.":
    "Composer une affiche ou une page de spécimen une fois votre police terminée.",
  "Look at your font as a reader does, and make a poster to present it.":
    "Regardez votre police comme un lecteur, et composez une affiche pour la présenter.",
  "Under “Ready-made layouts”, click Poster. Then double-click the title on the page, and type the name of your font.":
    "Sous « Mises en page prêtes à l’emploi », cliquez sur Affiche. Double-cliquez ensuite sur le titre de la page et tapez le nom de votre police.",
  "Press Escape when you’re done. Ctrl+Z (⌘Z on a Mac) brings the text page back.":
    "Appuyez sur Échap quand vous avez fini. Ctrl+Z (⌘Z sur Mac) fait revenir la page de texte.",
  "Dotted lines show when something is centered, or in line with something else.":
    "Des lignes pointillées indiquent qu’un élément est centré ou aligné sur un autre.",
  "Under “Format”, choose A4, and click the percentage at the bottom right for the real size. Then click the body copy, and drag the “Size (pt)” slider to 9. Do the words still hold together?":
    "Sous « Format », choisissez A4, puis cliquez sur le pourcentage en bas à droite pour passer à la taille réelle. Cliquez ensuite sur le texte courant et réglez le curseur « Corps (pt) » sur 9. Les mots se tiennent-ils encore ?",
  "If you see holes or dark spots, look at the spacing of those letters first. “Whole page” at the bottom brings the whole page back.":
    "Si vous voyez des trous ou des taches sombres, vérifiez d’abord l’approche de ces lettres. « Page entière », en bas, réaffiche toute la page.",
  "Drag the star from the bar at the bottom onto the page, and choose a color for it. Click “Move Backward” until it is behind the large letter.":
    "Faites glisser l’étoile de la barre du bas vers la page et choisissez-lui une couleur. Cliquez sur « Reculer » jusqu’à ce qu’elle passe derrière la grande lettre.",
};
