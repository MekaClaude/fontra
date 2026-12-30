// The French texts of the Glyph Advisor, see src/translate-text.js. The terms are explained in
// docs/french-terms.md.
export const texts = {
  "lowercase n: The Foundation": "n bas de casse : la fondation",
  "Draw n before almost everything else. Its stem weight, arch shape, and counter proportions are the DNA for h, m, u, and r — and indirectly for nearly every other lowercase letter.":
    "Dessinez le n avant presque tout le reste. Son fût, son arche et sa contreforme fixent ceux de h, m, u et r, et indirectement ceux de presque tout le bas de casse.",
  "Start with a rectangle to establish stem width. This exact width flows unchanged into h, m, u, b, d, p, q, r, and i.":
    "Commencez par un rectangle pour fixer la largeur du fût. Elle se retrouve telle quelle dans h, m, u, b, d, p, q, r et i.",
  "Draw the arch (shoulder) as a separate overlapping shape on top of the left stem — not as a continuous path. This lets you adjust the arch angle independently without touching the stem.":
    "Dessinez l’arche (l’épaule) comme une forme à part, superposée au fût gauche, et non d’un seul tracé. Vous pourrez régler son angle sans toucher au fût.",
  "The arch transition (where the curve leaves the stem) defines the personality of your entire font. A high arch exit feels more geometric; a low arch exit feels more humanist.":
    "Le départ de l’arche, là où la courbe quitte le fût, fait le caractère de toute la police. Haut, il paraît plus géométrique ; bas, plus humaniste.",
  "The second stem and its foot are their own separate component. Duplicate the first stem exactly — do not redraw it — to guarantee identical weight.":
    "Le second fût et son pied sont un élément à part. Dupliquez exactement le premier fût au lieu de le redessiner : la graisse sera identique.",
  "The counter (interior negative space) should be actively designed. Its shape and openness affect readability at text sizes.":
    "La contreforme se dessine autant que le noir. Sa forme et son ouverture jouent sur la lisibilité en corps de texte.",
  "Side bearings rule of thumb: measure the inner counter width, divide by 4, use that value on both sides. For n, this typically yields consistent rhythm with h and m.":
    "Règle simple pour les approches : mesurez la largeur de la contreforme, divisez par 4 et mettez cette valeur des deux côtés. Pour le n, le rythme s’accorde en général avec h et m.",
  "Second stem not duplicated from first":
    "Second fût non dupliqué à partir du premier",
  "Arch transition too high/low": "Départ de l’arche trop haut ou trop bas",
  "Counter not actively designed": "Contreforme laissée au hasard",
  "Duplicate components instead of redrawing to guarantee identical weight.":
    "Dupliquez les éléments au lieu de les redessiner : la graisse sera identique.",
  "Design the counter as an active shape, not leftover space.":
    "Dessinez la contreforme comme une vraie forme, pas comme un reste.",
  "lowercase o: The Curve Master": "o bas de casse : le modèle des courbes",
  "The lowercase o is the curve master of the alphabet. Its bowl, stress axis, and stroke weights are directly reused in c, e, b, d, p, q, and g. Get o right before drawing any of those.":
    "Le o est le modèle des courbes de l’alphabet. Sa panse, son axe et ses épaisseurs reviennent dans c, e, b, d, p, q et g. Réussissez le o avant de les dessiner.",
  "Copy the capital O and scale it down to x-height — but do not just shrink it. Scaling reduces stroke width proportionally, so you must manually compensate by expanding the outer shape or tightening the counter.":
    "Copiez le O capitale et réduisez-le à la hauteur d’x, mais ne vous arrêtez pas là. La réduction amincit aussi les traits : compensez à la main en élargissant le contour extérieur ou en resserrant la contreforme.",
  "The o must have overshoot: its top curve extends above the x-height and its bottom extends below the baseline. Without this, o will appear shorter than n in text.":
    "Le o a besoin de dépassement : il monte au-dessus de la hauteur d’x et descend sous la ligne de base. Sinon il paraît plus petit que le n dans le texte.",
  "The stress axis (the angle through the thinnest points) must be decided here and held consistent through all curved letters. Vertical axis = sans/geometric; tilted ~10–15° = humanist/oldstyle.":
    "L’axe, c’est-à-dire l’angle qui passe par les points les plus fins, se décide ici et reste le même dans toutes les lettres rondes. Axe vertical : linéale ou géométrique. Incliné de 10 à 15° : humaniste ou garalde.",
  "Use your measuring stick component to verify that the curve stroke widths agree with the stem of n. In a low-contrast design they should be nearly the same.":
    "Vérifiez avec votre gabarit de mesure que les courbes s’accordent au fût du n : dans un caractère peu contrasté, les épaisseurs sont presque égales.",
  "The counter of o should feel open and breathing — if it starts to look like a closed pill, the counter is too small.":
    "La contreforme du o doit respirer. Si elle ressemble à une gélule, elle est trop petite.",
  "Side bearings for o: use ~20% of the outer width (slightly less than n's 25%) because the curves of o provide visual padding.":
    "Approches du o : environ 20 % de la largeur du contour, un peu moins que les 25 % du n, car les courbes apportent déjà du blanc.",
  "Forgetting overshoot on round forms": "Dépassement oublié sur les formes rondes",
  "Bowl too geometric/circular": "Panse trop géométrique, trop circulaire",
  "Counter too small for text sizes": "Contreforme trop petite pour le texte",
  "lowercase h: Extension from n": "h bas de casse : le n prolongé",
  "h = n with the left stem extended to the ascender line. If n is finished, h takes about 30 seconds.":
    "h = n dont le fût gauche monte jusqu’aux ascendantes. Une fois le n fini, le h prend une trentaine de secondes.",
  "Copy the complete n and paste it into h. Simply pull the left stem up to the ascender line — that is literally the only change.":
    "Copiez le n entier dans le h, puis étirez le fût gauche jusqu’à la ligne des ascendantes. C’est la seule modification.",
  "The arch of h must begin at exactly the same position as in n so that h and n feel like they belong to the same family.":
    "L’arche du h part exactement au même endroit que celle du n, pour que les deux lettres soient de la même famille.",
  "Serif treatment at the top of the ascender is a key design detail. The foot shape here should match your l and b ascenders.":
    "L’empattement en haut de l’ascendante est un détail important. Il doit être le même que sur l et b.",
  "Side bearings: copy directly from n — same inner space, same spacing rhythm.":
    "Approches : reprenez celles du n. Même blanc intérieur, même rythme.",
  "Check that the ascender height of h matches your l exactly. These should be identical in a well-made font.":
    "Vérifiez que l’ascendante du h a exactement la hauteur de celle du l.",
  "In serif fonts, the ascender serif (at the top of the left stem) is usually lighter than the foot serif — this is classical proportion.":
    "Dans un caractère à empattements, celui du haut du fût gauche est en général plus léger que celui du pied : c’est la proportion classique.",
  "lowercase m: Doubled Rhythm": "m bas de casse : le rythme doublé",
  "m = n doubled. Copy the arch and second leg from n, duplicate it, attach it to the right — done.":
    "m = n doublé. Copiez l’arche et le second fût du n, dupliquez-les et raccordez-les à droite.",
  "Copy the n and paste into m. Select the arch and right leg portion, hold Option and drag to duplicate it rightward.":
    "Copiez le n dans le m. Sélectionnez l’arche et le fût droit, puis faites-les glisser vers la droite avec Option (Alt) pour les dupliquer.",
  "The three stems of m must be identical in weight — measure them. Even a 1-unit difference reads as unevenness in text.":
    "Les trois fûts du m doivent avoir la même épaisseur : mesurez-les. Même une unité d’écart se voit dans le texte.",
  "The two counters inside m should have the same visual area as the single counter in n — if m's counters feel pinched compared to n, widen the letter.":
    "Les deux contreformes du m doivent paraître aussi grandes que celle du n. Si elles semblent serrées, élargissez la lettre.",
  "In narrow typefaces, the second arch of m may be drawn slightly shallower to avoid crowding. But do this carefully — it can make m feel inconsistent with n.":
    "Dans un caractère étroit, la seconde arche du m peut être un peu plus basse pour éviter l’encombrement. Avec prudence : le m peut alors s’éloigner du n.",
  "Preview at small sizes early: m is the first place where spacing errors compound and become visible.":
    "Regardez tôt aux petits corps : c’est dans le m que les erreurs d’espacement s’additionnent d’abord.",
  "Side bearings: tighter than n because the additional counter space provides visual padding.":
    "Approches : plus serrées que celles du n, car les contreformes apportent déjà du blanc.",
  "lowercase u: The Light Catcher": "u bas de casse : le piège à lumière",
  "u is not a mirror of n. The open top catches more light, making u appear wider. Make it slightly narrower than n to achieve optical balance.":
    "Le u n’est pas un n retourné. Ouvert en haut, il prend plus de lumière et paraît plus large. Dessinez-le un peu plus étroit que le n.",
  "Copy n, flip vertically, move to baseline — but this is only the starting point, not the finished letter.":
    "Copiez le n, retournez-le et posez-le sur la ligne de base. Ce n’est que le point de départ.",
  "Reduce the bowl width by approximately 5–8 units compared to n. The 'cup' shape of u collects light and makes the interior look larger, requiring compensation.":
    "Réduisez la largeur d’environ 5 à 8 unités par rapport au n. La forme en coupe du u prend la lumière et agrandit le blanc intérieur.",
  "The curve at the bottom needs overshoot — it should extend just below the baseline, exactly like o.":
    "La courbe du bas a besoin de dépassement : elle descend juste sous la ligne de base, comme le o.",
  "The exit stroke at the top right should match the style and angle of the arch exit in n — they are the same stroke, one ascending and one descending.":
    "Le raccord en bas à droite reprend le style et l’angle du départ de l’arche du n : c’est le même geste, l’un montant, l’autre descendant.",
  "Check side bearings match n when placed in text — run 'nun' and 'unu' to compare rhythm.":
    "Vérifiez que les approches s’accordent avec celles du n : comparez le rythme de « nun » et « unu ».",
  "The transition from the straight stem into the curved bottom must be smooth — no corners or flat tangent points.":
    "Le passage du fût droit à la courbe du bas doit être lisse, sans angle ni méplat.",
  "lowercase l: The Standard Stem": "l bas de casse : le fût de référence",
  "l is your pure stem. Its width, weight, and serif treatment define the DNA for i, j, b, d, h, k, p — everything that has a vertical stroke.":
    "Le l est le fût à l’état pur. Sa largeur, sa graisse et ses empattements fixent ceux de i, j, b, d, h, k et p, et de tout ce qui porte une verticale.",
  "Draw l before n if you prefer to establish your stem weight first. It is the simplest possible shape.":
    "Dessinez le l avant le n si vous préférez fixer d’abord l’épaisseur du fût. C’est la forme la plus simple.",
  "The ascender height of l sets the benchmark for all other ascending letters (b, d, f, h, k). Make sure they all match.":
    "La hauteur du l sert de référence à toutes les ascendantes (b, d, f, h, k). Vérifiez qu’elles s’accordent.",
  "The foot serif or exit treatment at the bottom must be identical across i, j, l, r, b, d, h, and all other letters that share this stem.":
    "Le pied, avec ou sans empattement, doit être identique sur i, j, l, r, b, d, h et toutes les lettres qui partagent ce fût.",
  "In sans-serif, l may have a slight curve at the top (curved entry stroke) or a flat top — decide this style now as it affects all ascending letters.":
    "Dans une linéale, le haut du l peut être légèrement courbe ou plat. Décidez-le maintenant : toutes les ascendantes en dépendent.",
  "Side bearings should be set here first. The l spacing becomes the reference for the width of the vertical strokes in other letters.":
    "Réglez d’abord les approches ici. L’espacement du l sert de référence aux verticales des autres lettres.",
  "The stem weight of l is the single most important measurement in your font — everything else is calibrated against it.":
    "L’épaisseur du fût du l est la mesure la plus importante de votre police : tout le reste se règle sur elle.",
  "Inconsistent stroke weight": "Épaisseurs de trait irrégulières",
  "Poor side bearing balance": "Approches mal équilibrées",
  "lowercase i: Stem and Tittle": "i bas de casse : un fût et un point",
  "i = l (stem) + tittle. Simple, but the tittle size requires careful optical calibration.":
    "i = fût du l + point. C’est simple, mais la taille du point demande un réglage optique soigné.",
  "Copy the stem from l. The i stem is identical to l — do not redraw it.":
    "Copiez le fût du l. Celui du i est identique : ne le redessinez pas.",
  "The tittle (dot) appears small in isolation because it is surrounded by white space. Make it larger than feels right — check at small sizes in text to confirm.":
    "Isolé dans le blanc, le point paraît petit. Faites-le plus grand que ce qui semble juste, et vérifiez dans un texte aux petits corps.",
  "Tittle shape: round, square, or diamond? This choice should match the style of your period, colon, and other punctuation dots.":
    "Point rond, carré ou en losange ? Accordez-le au point final, au deux-points et aux autres points de la ponctuation.",
  "Vertical position: center the tittle between the x-height line and the ascender line — slightly above x-height midpoint.":
    "Position : centrez le point entre la hauteur d’x et les ascendantes, légèrement au-dessus du milieu.",
  "The tittle needs its own overshoot logic — if it is round, make it slightly taller than its width to appear circular at text sizes.":
    "Le point a sa propre correction optique : s’il est rond, faites-le un peu plus haut que large pour qu’il paraisse circulaire en corps de texte.",
  "In sans-serif, the i stem may need a 2–3 unit optical width increase because single isolated strokes appear thinner than the same stroke in a letter like n.":
    "Dans une linéale, élargissez au besoin le fût du i de 2 à 3 unités : isolé, un trait paraît plus fin que dans un n.",
  "lowercase j: Descending Hook": "j bas de casse : le crochet descendant",
  "j = i + descending hook. The hook style should match your f, r, and c terminal vocabulary.":
    "j = i + crochet descendant. Le crochet s’accorde aux terminaisons de f, r et c.",
  "Start from i (stem + tittle) and add a curved descender hook at the bottom.":
    "Partez du i (fût et point) et ajoutez un crochet courbe en bas.",
  "The hook direction and curvature should match your curved terminal vocabulary — same arc radius as your c terminal or f hook.":
    "Le sens et la courbure du crochet suivent vos autres terminaisons courbes : même rayon que celle du c ou le crochet du f.",
  "The hook tip must reach the descender line, with a slight overshoot beyond it.":
    "L’extrémité du crochet atteint la ligne des descendantes et la dépasse légèrement.",
  "In serif fonts, the hook end can terminate with a ball, teardrop, or slight serif — match your r terminal.":
    "Dans un caractère à empattements, le crochet peut finir en boule, en goutte ou par un léger empattement, comme la terminaison du r.",
  "The width of j is very narrow — side bearings are tight and the letter should feel slender.":
    "Le j est très étroit : approches serrées, allure élancée.",
  "Test j alongside i in text — they should feel consistent in rhythm and visual weight.":
    "Essayez le j à côté du i dans un texte : même rythme, même gris.",
  "lowercase b: Stem and Bowl": "b bas de casse : un fût et une panse",
  "b is NOT a mirror of d. Build b from h's left stem + o's bowl. The construction is different even though the final form may look similar.":
    "Le b n’est PAS un d retourné. Construisez-le avec le fût gauche du h et la panse du o. La construction diffère, même si le résultat se ressemble.",
  "Borrow the stem from h (or l) for the left upright, then borrow the o bowl for the right side.":
    "Prenez le fût du h (ou du l) à gauche, puis la panse du o à droite.",
  "Bring the o bowl in and make it slightly narrower than the standalone o — about the same width as the n counter.":
    "Resserrez un peu la panse par rapport au o seul : à peu près la largeur de la contreforme du n.",
  "The junction where the bowl meets the stem at the top and bottom must be smooth — no flat tangent points or kinks.":
    "Les raccords de la panse au fût, en haut et en bas, doivent être lisses, sans méplat ni cassure.",
  "The bowl of b should touch the baseline with overshoot, just as o does.":
    "La panse du b touche la ligne de base avec du dépassement, comme le o.",
  "The bowl attachment at x-height (top) requires care — the transition from stem to curve must feel natural.":
    "Soignez le raccord de la panse à la hauteur d’x : le passage du fût à la courbe doit sembler naturel.",
  "Compare b and d often: they should look like siblings. Their bowls use the same shape but are attached to the stem differently.":
    "Comparez souvent b et d : ce sont des sœurs. La panse est la même, le raccord au fût est différent.",
  "Bowl not aligned to stem": "Panse mal raccordée au fût",
  "Counter shape not matching family": "Contreforme étrangère à la famille",
  "lowercase d: Ascender and Bowl": "d bas de casse : une ascendante et une panse",
  "d = o bowl + ascending stem on the right. The ascender is the same height as h and l — keep all three consistent.":
    "d = panse du o + fût montant à droite. L’ascendante a la même hauteur que h et l : gardez les trois égales.",
  "Use the o bowl directly as the left half, then attach an ascending stem on the right side.":
    "Prenez la panse du o comme moitié gauche et raccordez un fût montant à droite.",
  "The ascender of d should be exactly the same height as l and h. These three define the ascender line.":
    "L’ascendante du d a exactement la hauteur de l et h. Ces trois lettres fixent la ligne des ascendantes.",
  "The bowl attachment at the top of the stem (where bowl exits into ascender) needs a smooth transition.":
    "Le raccord entre la panse et le haut du fût demande un passage lisse.",
  "At the baseline, the bowl should touch with overshoot — same as o.":
    "Sur la ligne de base, la panse a du dépassement, comme le o.",
  "The exit at the top of the ascender should match your h and l ascender terminus style.":
    "Le haut de l’ascendante se termine comme celui de h et l.",
  "d is the source shape for a — the bowl of d is directly used when constructing the single-story a.":
    "Le d donne sa forme au a : sa panse sert directement au a sans crosse.",
  "lowercase p: Descender and Bowl": "p bas de casse : une descendante et une panse",
  "p = b bowl + descending stem from q. The bowl sits at x-height, and the stem descends below the baseline.":
    "p = panse du b + fût descendant du q. La panse occupe la hauteur d’x et le fût descend sous la ligne de base.",
  "Borrow the b bowl (or the d bowl flipped) for the right side, and the descending stem from q for the left.":
    "Prenez la panse du b (ou celle du d retournée) à droite, et le fût descendant du q à gauche.",
  "The bowl sits between the baseline and x-height — same construction as b but positioned below the midpoint.":
    "La panse tient entre la ligne de base et la hauteur d’x : même construction que le b, avec un fût qui descend au lieu de monter.",
  "The descender should match the length of your other descenders (g, j, q, y).":
    "La descendante a la longueur des autres (g, j, q, y).",
  "The junction at the top of the bowl and stem (at x-height) should be clean and smooth.":
    "Le raccord de la panse au fût, à la hauteur d’x, doit être net et lisse.",
  "This is a good moment to confirm your ascender-to-descender ratios — p shows all three major zones (x-height, bowl at x-height, descender below baseline).":
    "C’est le bon moment pour vérifier le rapport entre ascendantes et descendantes : le p montre la hauteur d’x, la panse et la descendante.",
  "Compare p, b, d, q side by side — they all use the same bowl shape. Rotating them should reveal any inconsistency.":
    "Comparez p, b, d et q côte à côte : ils ont la même panse. Faites-les pivoter pour révéler les écarts.",
  "lowercase q: The Tail Signature": "q bas de casse : une descendante de caractère",
  "q = o bowl + descending stem on the right. The tail style should be consistent with your other descenders.":
    "q = panse du o + fût descendant à droite. La descendante s’accorde aux autres.",
  "Start from the o bowl for the left half, attach a descending stem on the right side.":
    "Partez de la panse du o à gauche et raccordez un fût descendant à droite.",
  "Bowl attachment at top-right should match the d construction — same inner shape and weight.":
    "Le raccord en haut à droite suit la construction du d : même forme intérieure, même graisse.",
  "The tail of q can have a serif, angled cut, or curved terminal — decide early and match to j and g descender style.":
    "La descendante du q peut finir par un empattement, une coupe oblique ou une courbe. Décidez tôt et accordez-la à j et g.",
  "The descender length must match your other descenders (g, j, p, y).":
    "La descendante a la longueur des autres (g, j, p, y).",
  "The transition from bowl to stem at x-height top-right should be smooth.":
    "Le passage de la panse au fût, en haut à droite, doit être lisse.",
  "Some designs feature a distinctive q tail that adds personality — this is acceptable as long as it feels intentional and consistent.":
    "Certains caractères donnent au q une queue singulière. C’est très bien si elle paraît voulue et cohérente.",
  "lowercase c: Opening the Circle": "c bas de casse : le cercle ouvert",
  "c = o opened on the right side. Terminal style defines the personality of your font and must be consistent with e, f, and r.":
    "c = o ouvert à droite. Ses terminaisons font le caractère de votre police et se retrouvent dans e, f et r.",
  "Copy the o and delete the right-side portion — c is simply an open o.":
    "Copiez le o et supprimez une partie du côté droit : le c est un o ouvert.",
  "Terminal style is the biggest design decision in c: flat horizontal cut (grotesque), angled cut (transitional), round ball (humanist). This choice must be applied consistently to e, f, and r.":
    "La terminaison est le grand choix du c : coupe horizontale (grotesque), coupe oblique (réale), boule (humaniste). Appliquez le même choix à e, f et r.",
  "The aperture (opening width) is a design characteristic of your typeface: wider opening = more legible at small sizes and more open/friendly; narrower = more refined/formal.":
    "L’ouverture fait partie du style : large, elle est plus lisible aux petits corps et plus accueillante ; étroite, elle est plus formelle.",
  "Stroke weights must match o exactly — c is structurally the same shape.":
    "Les épaisseurs sont exactement celles du o : c’est la même forme.",
  "Top and bottom terminals should be at corresponding heights or angles — they create visual balance across the opening.":
    "Les terminaisons du haut et du bas se répondent en hauteur ou en angle : elles équilibrent l’ouverture.",
  "After drawing c, the e requires only a crossbar addition, and c provides the top half of s.":
    "Après le c, il ne manque au e qu’une traverse, et le c donne la moitié haute du s.",
  "lowercase e: Crossbar Stability": "e bas de casse : la traverse",
  "e = c + crossbar. The crossbar sits slightly below vertical center — this is intentional, not a mistake.":
    "e = c + traverse. Vous pouvez la placer un peu sous le milieu : c’est un choix optique, pas une erreur.",
  "Copy c into e, then add the crossbar horizontally.":
    "Copiez le c dans le e, puis ajoutez la traverse.",
  "The crossbar sits below the mathematical center of the x-height. This optical adjustment makes the lower counter feel larger (more stable) than the upper counter.":
    "Ici, la traverse est sous le milieu mathématique de la hauteur d’x. Cette correction optique règle l’équilibre entre le blanc du haut et celui du bas.",
  "Crossbar length determines aperture: shorter = more closed, elegant; longer = more open, legible. Design this as a stylistic choice.":
    "La longueur de la traverse joue sur l’ouverture : courte, la lettre est plus fermée et élégante ; longue, plus ouverte et lisible. C’est un choix de style.",
  "The upper bowl of e is smaller than the lower because the crossbar 'cuts into' the interior space — adjust accordingly.":
    "La traverse entame le blanc intérieur : la partie haute du e est plus petite que la partie basse. Ajustez en conséquence.",
  "The top terminal of e must match c's top terminal exactly — they are the same form.":
    "La terminaison du haut est exactement celle du c : c’est la même forme.",
  "Preview c and e side by side constantly during drawing — they must read as sisters.":
    "Regardez toujours c et e côte à côte : ils doivent se lire comme des sœurs.",
  "lowercase s: The Devil": "s bas de casse : la lettre du diable",
  "Copy c into s, mirror the bottom half to get the skeleton, then connect them. The spine (diagonal) must carry the same visual weight as your other thick strokes.":
    "Copiez le c dans le s, retournez la moitié basse pour obtenir le squelette, puis reliez-les. L’épine (la diagonale) a le même poids que les autres pleins.",
  "Start by copying c. This gives you the top lobe. Mirror the bottom half of c to create the bottom lobe — you now have the skeleton of s.":
    "Copiez d’abord le c : c’est la boucle du haut. Retournez sa moitié basse pour faire la boucle du bas. Vous avez le squelette du s.",
  "Use two o shapes as components (one above, one below, overlapping in the middle) to mark the exact center of s. The spine should pass through their overlap point.":
    "Placez deux o en composants, l’un au-dessus de l’autre, qui se chevauchent au milieu : ils marquent le centre du s. L’épine passe par ce chevauchement.",
  "The spine is the hardest part. It must carry the same visual weight as your other thick strokes — measure it carefully.":
    "L’épine est le plus difficile. Elle doit avoir le même poids que les autres pleins : mesurez avec soin.",
  "Spine angle: a steeper diagonal feels modern and aggressive; a flatter spine feels rounded and soft. Choose based on the character of your typeface.":
    "Angle de l’épine : raide, il paraît moderne et tendu ; plus plat, rond et doux. Choisissez selon le caractère de votre police.",
  "Top and bottom terminals must be balanced — they should be at corresponding angles and heights even though s is asymmetric.":
    "Les terminaisons du haut et du bas s’équilibrent en angle et en hauteur, même si le s est asymétrique.",
  "Iterate many times. s is often the most revised letter in any font project. Expect to draw it three to five times before it is right.":
    "Recommencez souvent. Le s est la lettre la plus retouchée d’une police. Comptez trois à cinq essais.",
  "lowercase a: Double Story Devil": "a bas de casse : le a à crosse",
  "For the double-story a: mirror your finished s vertically to get the body curve. The s provides most of the DNA. For single-story a: combine the d bowl + q stem.":
    "Pour un a à crosse, retournez votre s fini : il en donne presque toute la courbe. Pour un a sans crosse, combinez la panse du d et le fût du q.",
  "Double-story a: copy the completed s, mirror it vertically. You will immediately see the rough shape of the a body. The s provides the top curve, bowl, and spine.":
    "a à crosse : copiez le s fini et retournez-le. La silhouette du a apparaît aussitôt. Le s donne la courbe du haut, la panse et l’épine.",
  "The overhang at the top (the roof of a) is the most distinctive and difficult part. Its angle, curve, and how it terminates defines the character of your a.":
    "La crosse, en haut, est la partie la plus singulière et la plus difficile. Son angle, sa courbe et sa terminaison font le caractère du a.",
  "The bowl uses the same curve logic as your d and q bowl — they are the same shape.":
    "La panse suit la même logique de courbe que celles de d et q.",
  "The junction where bowl meets stem at the baseline is critical: no flat tangent, no corner. It must be a smooth curve.":
    "Le raccord de la panse au fût sur la ligne de base est décisif : ni méplat ni angle, une courbe lisse.",
  "The ear (small terminal at top-right, if present) should echo your r arm terminal or c terminal family.":
    "La terminaison du haut rappelle celle du r ou du c.",
  "Single-story a is much easier: take the d bowl, remove the ascender, add the stem from q. Same proportions, far simpler construction.":
    "Le a sans crosse est bien plus simple : la panse du d sans ascendante, avec le fût du q. Mêmes proportions.",
  "lowercase g: Loop Specialist": "g bas de casse : la boucle",
  "Choose your style early: single-story g (easier, from q + s curves) or double-story g (harder, from o + s). The double-story g is one of the most complex glyphs in the alphabet.":
    "Choisissez tôt : g à une panse (plus simple, à partir de q et s) ou g à lunettes (plus difficile, à partir de o et s). Le g à lunettes est l’un des glyphes les plus complexes de l’alphabet.",
  "Single-story g: Start from q (bowl + descender stem), then add a spur on the right from the c or s terminal vocabulary.":
    "g à une panse : partez du q (panse et fût descendant), puis donnez-lui une terminaison dans l’esprit du c ou du s.",
  "Double-story g: Start from the o bowl for the upper half, borrow curves from s for the lower loop, add an ear at top-right.":
    "g à lunettes : partez de la panse du o en haut, empruntez les courbes du s pour la boucle du bas, ajoutez une oreille en haut à droite.",
  "The ear of g (top-right terminal) should use the same vocabulary as your r arm and c terminal — it is the same visual family.":
    "L’oreille du g suit le même vocabulaire que le bras du r et la terminaison du c.",
  "The link (the stroke connecting the upper bowl to the lower loop in double-story) must be carefully balanced. It sits near the baseline, between the bowl and the loop.":
    "Le lien entre la panse et la boucle du g à lunettes demande un équilibre soigné. Il se place près de la ligne de base.",
  "The descender loop should have similar proportional depth to your other descenders (p, q, j, y).":
    "La boucle descend à peu près autant que les autres descendantes (p, q, j, y).",
  "The hardest part of double-story g is the junction between the link and both bowls — both must be smooth, invisible connections.":
    "Le plus difficile dans le g à lunettes est le raccord du lien avec la panse et la boucle : les deux doivent être lisses et invisibles.",
  "lowercase r: Arm and Terminal": "r bas de casse : le bras et sa terminaison",
  "r = n without the second leg. What remains is the left stem and a truncated arch whose terminal defines much of your font's personality.":
    "r = n sans le second fût. Il reste le fût gauche et une arche coupée, dont la terminaison fait beaucoup du caractère de la police.",
  "Copy n, delete the second leg and foot. You have the r skeleton — now focus entirely on the terminal.":
    "Copiez le n, supprimez le second fût et son pied. Vous avez le squelette du r : concentrez-vous sur la terminaison.",
  "Terminal options: round teardrop (humanist), flat cut (grotesque), angled cut (transitional). This choice must match your c and f terminals — they form a vocabulary.":
    "Terminaison : goutte ronde (humaniste), coupe droite (grotesque), coupe oblique (réale). Elle s’accorde à celles du c et du f : c’est un même vocabulaire.",
  "The arm of r should have enough weight at its tip to feel present — not a wispy ending — but not so heavy that it competes with the stem.":
    "Le bout du bras a assez de poids pour exister, sans s’effilocher, mais pas au point de rivaliser avec le fût.",
  "The transition from stem to arm at the shoulder should use the same arch angle as n.":
    "Le passage du fût au bras, à l’épaule, reprend l’angle de l’arche du n.",
  "The negative space under the arm (the counter) is significant in r — keep it open and visually balanced.":
    "Le blanc sous le bras compte beaucoup dans le r : gardez-le ouvert et équilibré.",
  "r is very narrow. It has some of the tightest side bearings in the lowercase.":
    "Le r est très étroit. Ses approches sont parmi les plus serrées du bas de casse.",
  "lowercase f: Hook and Crossbar": "f bas de casse : le crochet et la traverse",
  "f = j reversed + crossbar. The crossbar height must align with t and e crossbars when these letters appear together in text.":
    "f = j retourné + traverse. La hauteur de sa traverse s’accorde à celles de t et e dans le texte.",
  "Start from j's arc shape (reversed direction) for the hooked top, attach the stem, then add the crossbar.":
    "Partez de la courbe du j, retournée, pour le crochet du haut, raccordez le fût, puis ajoutez la traverse.",
  "The crossbar sits slightly below the x-height — optically lower than it looks right, because horizontal strokes appear heavier than they are.":
    "La traverse se place un peu sous la hauteur d’x, plus bas que ce qui semble juste, car les horizontales paraissent plus lourdes qu’elles ne le sont.",
  "Crossbar height must match the t crossbar and align visually with the e crossbar in text. Test 'fe', 'ft', 'et' combinations to verify.":
    "La traverse a la même hauteur que celle du t et s’accorde à celle du e. Vérifiez avec « fe », « ft » et « et ».",
  "The top arc terminal matches your r, j, and c terminal vocabulary.":
    "La terminaison du haut suit celles de r, j et c.",
  "f is narrow — the crossbar may extend slightly more to the right than the left, or be centered. Decide based on your overall proportions.":
    "Le f est étroit. La traverse peut dépasser un peu plus à droite, ou être centrée. Décidez selon vos proportions.",
  "In serif fonts, the crossbar often has a subtle serif treatment — match your other crossbars.":
    "Dans un caractère à empattements, la traverse a souvent une finition discrète : accordez-la aux autres.",
  "Terminals inconsistent across family":
    "Terminaisons différentes dans la même famille",
  "Terminal weight too heavy": "Terminaison trop lourde",
  "lowercase t: The Short Ascender": "t bas de casse : la petite ascendante",
  "t = l with a crossbar. The crossbar is slightly below x-height, and the stem is shorter than an ascender letter. The top often hooks left.":
    "t = l avec une traverse. La traverse est un peu sous la hauteur d’x et le fût est plus court qu’une ascendante. Le haut forme souvent un crochet à gauche.",
  "Start from l (or i stem) and add a crossbar. The t stem typically reaches just above the x-height — shorter than b, d, h, l ascenders.":
    "Partez du l (ou du fût du i) et ajoutez une traverse. Le fût du t dépasse à peine la hauteur d’x : il est plus court que b, d, h et l.",
  "Crossbar sits slightly below the x-height — same optical logic as f and e crossbars.":
    "La traverse se place un peu sous la hauteur d’x : même logique optique que pour f et e.",
  "The crossbar overhangs more to the right than the left in many designs — test both and choose.":
    "Dans beaucoup de caractères, la traverse dépasse plus à droite qu’à gauche. Essayez les deux et choisissez.",
  "Top of t: a leftward curve or hook is traditional and references calligraphic writing. A flat top is more geometric.":
    "Haut du t : une courbe ou un crochet à gauche est traditionnel et rappelle la calligraphie. Un haut plat est plus géométrique.",
  "Bottom of t: the foot can be a slight curved tail, a flat cut, or a serif. This must harmonize with your other letter feet.":
    "Bas du t : une petite queue courbe, une coupe droite ou un empattement. Accordez-le aux pieds des autres lettres.",
  "Compare f and t side by side — their crossbars should appear to sit at the same height when placed in text.":
    "Comparez f et t côte à côte : dans le texte, leurs traverses doivent sembler à la même hauteur.",
  "lowercase k: Counter Balance": "k bas de casse : l’équilibre des blancs",
  "k = l (ascender stem) + two diagonals from z. The upper diagonal is thin, the lower leg is thick — consistent with calligraphic logic.":
    "k = fût du l + deux diagonales du z. La diagonale du haut est un délié, la jambe est un plein, selon la logique calligraphique.",
  "Borrow the left stem from h or l, then use the diagonal stroke from z to construct the two arms.":
    "Prenez le fût gauche du h ou du l, puis construisez les deux branches avec la diagonale du z.",
  "The upper arm is thin (upstroke direction), the lower leg is thick (downstroke direction) — this is calligraphic stroke logic.":
    "Le bras du haut est fin (trait montant), la jambe est épaisse (trait descendant) : c’est la logique de la calligraphie.",
  "The junction at the stem: open junction (no touching, modern look) or touching junction (traditional) is a key design decision. Both are valid.":
    "Le raccord au fût peut être ouvert (sans contact, plus moderne) ou fermé (plus traditionnel). C’est un choix de dessin important, et les deux sont valables.",
  "The three white counter spaces around the junction should feel visually equal in area — this is the hardest optical balance to achieve in k.":
    "Les trois blancs autour du raccord doivent paraître égaux : c’est l’équilibre le plus difficile du k.",
  "The lower leg is the thick stroke, but keep it slightly thinner than the stem: a diagonal looks heavier than a vertical of the same width. Check at small sizes.":
    "La jambe est le plein, mais un peu plus fine que le fût : à largeur égale, une diagonale paraît plus lourde qu’une verticale. Vérifiez aux petits corps.",
  "Diagonal angles must match your z, v, and x family for consistency across the font.":
    "Les angles des diagonales s’accordent à ceux de z, v et x.",
  "Diagonal not thinned vs verticals":
    "Diagonale non corrigée par rapport aux verticales",
  "Crossing point not offset": "Croisement non décalé",
  "Diagonal angle inconsistent": "Angles de diagonales différents",
  "lowercase v: Diagonal Foundation": "v bas de casse : la diagonale de référence",
  "v establishes the diagonal angle for your entire font. w, y, and x all follow from v. Heavy left stroke, thin right stroke — calligraphic logic.":
    "Le v fixe l’angle des diagonales de toute la police : w, y et x en découlent. Trait gauche épais, trait droit fin : la logique calligraphique.",
  "Borrow the diagonal stroke from z (rotate and mirror) to start constructing v.":
    "Partez de la diagonale du z, pivotée et retournée, pour construire le v.",
  "The heavy stroke is on the left (downstroke direction), the thin on the right (upstroke direction) — this is consistent across all diagonal letters.":
    "Le plein est à gauche (trait descendant), le délié à droite (trait montant). C’est la règle de cette famille de diagonales.",
  "The apex (bottom point): can be a sharp point or a flat bottom — a key personality decision. Flat bottoms feel more contemporary; sharp points more classical.":
    "La pointe du bas peut être aiguë ou plate. C’est un choix de caractère : plate, elle est plus contemporaine ; aiguë, plus classique.",
  "Negative space: the v creates three visual triangles (left of stem, center counter, right of stem). These should feel balanced.":
    "Le v crée trois triangles de blanc : à gauche, au centre et à droite. Ils doivent s’équilibrer.",
  "The diagonal angle of v is the reference for all other diagonal letters — w, y, x, k, and uppercase V, W, X, Y, K, N, M.":
    "L’angle du v sert de référence à toutes les autres diagonales : w, y, x, k et les capitales V, W, X, Y, K, N, M.",
  "Side bearings: the triangular counters on either side of v create visual space — adjust bearings accordingly.":
    "Approches : les triangles de blanc de chaque côté du v espacent déjà la lettre. Ajustez en conséquence.",
  "lowercase w: Doubled v": "w bas de casse : le v doublé",
  "w = doubled v. The center junction (peak or valley) is the key design decision. Manage width carefully: with m, w is one of the widest lowercase letters.":
    "w = v doublé. Le raccord central, en pointe ou en creux, est le grand choix. Surveillez la largeur : avec le m, c’est la lettre la plus large du bas de casse.",
  "Duplicate v and join them — the simplest approach to building w.":
    "Dupliquez le v et joignez les deux : c’est la façon la plus simple de construire le w.",
  "Center junction: raised peak between two Vs (more geometric) or overlapping V shapes creating a valley (more traditional). Decide early.":
    "Raccord central : une pointe entre deux V (plus géométrique) ou deux V croisés (plus traditionnel). Décidez tôt.",
  "Width must be controlled: w is already very wide. Narrowing the center slightly is acceptable.":
    "Maîtrisez la largeur : le w est déjà très large. Resserrer un peu le centre est acceptable.",
  "The two inner strokes may merge into a single shared thin stroke in some designs — a space-saving and elegant solution.":
    "Dans certains caractères, les deux traits intérieurs se rejoignent en un seul délié : solution élégante et compacte.",
  "Outer strokes must use the same angle as your v. All five strokes should feel visually balanced.":
    "Les traits extérieurs ont le même angle que ceux du v. Tous les traits doivent s’équilibrer.",
  "Preview in text: w can feel heavy or dominant if not carefully weighted.":
    "Regardez-le dans un texte : le w peut faire une tache s’il est mal équilibré.",
  "lowercase x: Optical Crossing": "x bas de casse : le croisement optique",
  "Two diagonals crossing: the crossing point sits slightly ABOVE vertical center for optical balance. The thick stroke runs top-left to bottom-right.":
    "Deux diagonales qui se croisent, un peu AU-DESSUS du milieu pour l’équilibre optique. Le plein va d’en haut à gauche à en bas à droite.",
  "Borrow diagonal shapes from v and z — x is constructed from those two diagonal vocabularies.":
    "Empruntez les diagonales du v et du z : le x se construit avec elles.",
  "The crossing point must be slightly above the mathematical center of the x-height. If it sits at center, it will read as too low.":
    "Le croisement est un peu au-dessus du milieu mathématique de la hauteur d’x. Au milieu, il paraîtrait trop bas.",
  "At the crossing zone, strokes thin slightly — this is intentional optical correction to prevent a heavy ink buildup appearance.":
    "Au croisement, les traits s’amincissent légèrement : c’est une correction optique voulue, qui évite une tache.",
  "The top-left to bottom-right stroke is thick (downstroke in calligraphic logic); the other one, top-right to bottom-left, is thin.":
    "Le trait d’en haut à gauche à en bas à droite est le plein (trait descendant de la calligraphie) ; l’autre est le délié.",
  "Consider ink traps at the crossing — small notches cut into the junction to prevent fill at small sizes.":
    "Pensez aux pièges à encre au croisement : de petites encoches qui l’empêchent de se boucher aux petits corps.",
  "Four counters around the center must feel visually balanced. Check all four — not just the two obvious ones.":
    "Les quatre blancs autour du centre doivent s’équilibrer. Vérifiez-les tous, pas seulement les deux plus visibles.",
  "lowercase y: Diagonal Loop": "y bas de casse : une diagonale qui descend",
  "y = v (top) + descending tail. The tail style should echo your j, g, and p descenders.":
    "y = v en haut + queue descendante. La queue rappelle les descendantes de j, g et p.",
  "Copy v for the top half. The crotch of y is where the tail begins its descent.":
    "Copiez le v pour la moitié haute. La queue commence à la fourche du y.",
  "The tail curves downward and to the left — its curve should echo your r teardrop terminal or j hook.":
    "La queue descend en courbe vers la gauche et rappelle la goutte du r ou le crochet du j.",
  "The tail ends at the descender line with a slight overshoot — match g, j, and p descender depth.":
    "La queue finit à la ligne des descendantes avec un léger dépassement, comme g, j et p.",
  "The junction where the right arm of v transitions into the tail should be smooth — no visible kink.":
    "Le passage du bras droit du v à la queue doit être lisse, sans cassure visible.",
  "The left arm is heavy (downstroke), the right arm is thin (upstroke) — same as v.":
    "Le bras gauche est un plein (descendant), le droit un délié (montant), comme dans le v.",
  "The negative space created by the two arms and the tail transition is a key visual detail — keep it open.":
    "Le blanc entre les deux bras et la queue est un détail important : gardez-le ouvert.",
  "lowercase z: Diagonal Thinning": "z bas de casse : la diagonale corrigée",
  "z provides the diagonal angle DNA for k, v, x, and all uppercase diagonal letters. Draw z before drawing k and v.":
    "Le z donne l’angle des diagonales à k, v, x et à toutes les capitales obliques. Dessinez-le avant k et v.",
  "Three strokes: top horizontal, diagonal, bottom horizontal. The diagonal is the thick stroke (downstroke direction).":
    "Trois traits : une horizontale en haut, une diagonale, une horizontale en bas. La diagonale est le plein.",
  "Keep the diagonal slightly thinner than your vertical stems: at the same width it looks heavier. Check at small sizes.":
    "Gardez la diagonale un peu plus fine que vos fûts : à largeur égale, elle paraît plus lourde. Vérifiez aux petits corps.",
  "Terminal style at the corners (where diagonal meets horizontals) should match your C and S terminal family.":
    "Les terminaisons des angles s’accordent à celles de C et S.",
  "The three white spaces (above-left, the diagonal counter, below-right) should feel balanced in visual area.":
    "Les trois blancs (en haut à gauche, autour de la diagonale, en bas à droite) doivent s’équilibrer.",
  "Consider ink traps at the diagonal/horizontal junctions — these corners accumulate ink and can fill at small sizes.":
    "Pensez aux pièges à encre là où la diagonale rencontre les horizontales : ces angles se bouchent aux petits corps.",
  "The horizontal strokes of z typically have consistent terminal treatment — flat, angled, or serif.":
    "Les horizontales du z ont en général la même finition : droite, oblique ou à empattement.",
  "uppercase H: Capital Anchor": "H capitale : l’ancre des capitales",
  "H is the first uppercase letter to draw. Its two uprights and crossbar define the vertical stroke weight, horizontal stroke weight, and spacing rhythm for ~75% of the uppercase alphabet.":
    "Le H est la première capitale à dessiner. Ses deux fûts et sa traverse fixent l’épaisseur des verticales et des horizontales, et le rythme d’environ 75 % des capitales.",
  "Draw H as three separate overlapping rectangles (two uprights + one crossbar) — not as a single continuous path.":
    "Dessinez le H avec trois rectangles superposés, deux fûts et une traverse, et non d’un seul tracé.",
  "The crossbar sits slightly above optical center of the cap height — not mathematical center. Test by eye.":
    "La traverse se place un peu au-dessus du milieu mathématique de la hauteur des capitales. Jugez à l’œil.",
  "The crossbar is lighter than the uprights — horizontal strokes appear heavier optically, so they must be measured thinner.":
    "La traverse est plus fine que les fûts : les horizontales paraissent plus lourdes, il faut donc les amincir.",
  "Both uprights must be exactly equal in weight. Any discrepancy is immediately visible.":
    "Les deux fûts ont exactement la même épaisseur. Le moindre écart se voit.",
  "The side bearing of H becomes the reference for all upright uppercase letters: I, L, T, E, F, B, D, K, M, N, P, R.":
    "L’approche du H sert de référence à toutes les capitales droites : I, L, T, E, F, B, D, K, M, N, P, R.",
  "The serif treatment (or lack thereof) on H defines the style of the entire uppercase family.":
    "Les empattements du H, ou leur absence, donnent le style de toutes les capitales.",
  "uppercase O: Curve Anchor": "O capitale : l’ancre des courbes",
  "O is the second foundation letter. All curves in the uppercase come from this shape. The stress axis, bowl weight, and proportions of O flow into C, G, Q, D, B, P, R, S.":
    "Le O est la seconde lettre de base. Toutes les courbes des capitales en viennent. Son axe, son épaisseur et ses proportions passent à C, G, Q, D, B, P, R et S.",
  "Overshoot is essential: O extends above cap-height and below baseline. Without overshoot, O looks shorter than H.":
    "Le dépassement est essentiel : le O dépasse la hauteur des capitales et la ligne de base. Sinon il paraît plus petit que le H.",
  "The stress axis must match your lowercase o — they should share the same angle.":
    "Son axe est le même que celui du o bas de casse.",
  "O is noticeably wider than H — this is correct, not an error. Width ratio is a fundamental design decision.":
    "Le O est nettement plus large que le H : c’est normal. Ce rapport de largeur est un choix de dessin essentiel.",
  "Use a measuring tool to verify that the sides of the curve agree with the stems of H, and its thin top and bottom with the crossbar of H.":
    "Vérifiez avec un outil de mesure que les côtés de la courbe s’accordent aux fûts du H, et le haut et le bas, plus fins, à sa traverse.",
  "The counter of O should feel generous — if it starts to look like a closed pill, the counter is too tight.":
    "La contreforme du O doit être généreuse. Si elle ressemble à une gélule, elle est trop serrée.",
  "Copy O directly when constructing C, G, Q — do not redraw the bowl from scratch.":
    "Copiez le O pour construire C, G et Q : ne redessinez pas la courbe.",
  "uppercase I: The Cap Stem": "I capitale : le fût des capitales",
  "I = single stem from H. In sans-serif, consider crossbar serifs for disambiguation from lowercase l.":
    "I = un seul fût du H. Dans une linéale, pensez à des barres horizontales pour le distinguer du l bas de casse.",
  "Copy the single upright from H — identical width and weight.":
    "Copiez un fût du H : même largeur, même graisse.",
  "In sans-serif typefaces, a bare I can be confused with lowercase l or the number 1. Adding horizontal bars (crossbar serifs) at top and bottom is common.":
    "Dans une linéale, un I nu se confond avec le l bas de casse ou le chiffre 1. On ajoute souvent des barres horizontales en haut et en bas.",
  "Side bearings need special care — I must not feel squeezed but also not float.":
    "Soignez les approches : le I ne doit être ni coincé ni flottant.",
  "The serif treatment at top and bottom defines the character of your capitals.":
    "Les empattements du haut et du bas donnent le caractère de vos capitales.",
  "A slightly wider stem than lowercase l can help distinguish them.":
    "Un fût un peu plus large que celui du l aide à les distinguer.",
  "Check I alongside l in mixed-case text to ensure legibility.":
    "Vérifiez I à côté de l dans un texte pour la lisibilité.",
  "uppercase L: The Cap Foot": "L capitale : le pied des capitales",
  "L = I + horizontal foot at baseline. The foot length determines the white space pocket at top-right.":
    "L = I + pied horizontal sur la ligne de base. La longueur du pied fixe le blanc en haut à droite.",
  "Copy the I upright, add a horizontal stroke at the baseline.":
    "Copiez le fût du I et ajoutez un trait horizontal sur la ligne de base.",
  "The foot should not extend to the full H width — it would create too much negative space at top-right.":
    "Le pied ne va pas jusqu’à la largeur du H : il laisserait trop de blanc en haut à droite.",
  "The foot terminal must match T and E crossbar ends — they are the same form.":
    "La terminaison du pied est celle des barres de T et E : c’est la même forme.",
  "The proportion of L's foot (short vs long) is a visible stylistic decision.":
    "La longueur du pied du L est un choix de style bien visible.",
  "L provides the base structure for E and F — just add crossbars.":
    "Le L donne la base de E et F : il suffit d’ajouter des barres.",
  "Side bearings: left = same as H. Right = depends on foot length.":
    "Approches : à gauche, celle du H. À droite, selon la longueur du pied.",
  "uppercase T: The Cap Crossbar": "T capitale : la barre des capitales",
  "T = I + crossbar at the top. Crossbar overhang and terminal style should match L's foot.":
    "T = I + barre en haut. Sa longueur et ses terminaisons s’accordent au pied du L.",
  "Copy the I upright, add a crossbar at cap-height.":
    "Copiez le fût du I et ajoutez une barre à la hauteur des capitales.",
  "Crossbar overhang: equal on both sides or slightly more to the right — test both visually.":
    "La barre dépasse également des deux côtés, ou un peu plus à droite : essayez les deux.",
  "Terminal treatment on crossbar ends should match your L foot ends exactly.":
    "Les terminaisons de la barre sont exactement celles du pied du L.",
  "The crossbar is lighter than the upright — horizontal stroke contrast logic.":
    "La barre est plus fine que le fût : c’est la logique du contraste.",
  "Width of the crossbar determines the overall proportion of T.":
    "La largeur de la barre fait la proportion du T.",
  "Compare T, E, F crossbar heights — they should be consistent.":
    "Comparez les barres de T, E et F : elles doivent s’accorder.",
  "uppercase E: Balanced Arms": "E capitale : l’équilibre des bras",
  "E = L + two additional crossbars. The middle arm is slightly shorter than top and bottom, and positioned slightly above vertical center.":
    "E = L + deux bras. Celui du milieu est un peu plus court que les autres et placé un peu au-dessus du milieu.",
  "Start from L, add top arm at cap-height and middle arm slightly above center.":
    "Partez du L, ajoutez un bras à la hauteur des capitales et un autre un peu au-dessus du milieu.",
  "The middle arm is shorter than the top and bottom — this creates optical balance.":
    "Le bras du milieu est plus court que ceux du haut et du bas : c’est un équilibre optique.",
  "Middle arm position: slightly above mathematical center for visual stability.":
    "Position du bras du milieu : un peu au-dessus du milieu mathématique, pour la stabilité.",
  "The aperture (opening to the right) should feel proportionate — not too wide, not too tight.":
    "L’ouverture à droite doit être bien proportionnée, ni trop large ni trop étroite.",
  "All three horizontal strokes are lighter than the upright.":
    "Les trois horizontales sont plus fines que le fût.",
  "Serif on the middle arm (if serif font) is usually lighter than the top/bottom serifs.":
    "Avec des empattements, celui du bras du milieu est en général plus léger que les autres.",
  "uppercase F: High Point": "F capitale : le poids en haut",
  "F = E minus the bottom arm. But the middle arm position may shift slightly downward after removing the bottom for visual balance.":
    "F = E sans le bras du bas. Sans lui, le bras du milieu peut descendre un peu pour l’équilibre.",
  "Remove the bottom arm from E — that is the starting point.":
    "Retirez le bras du bas du E : c’est le point de départ.",
  "The middle arm may need to move slightly after the bottom is gone — the open space below changes the visual balance.":
    "Le bras du milieu doit parfois bouger un peu : le blanc du bas change l’équilibre.",
  "Check F does not look top-heavy after removing the bottom arm.":
    "Vérifiez que le F ne paraît pas trop lourd du haut sans le bras du bas.",
  "The foot of the upright (where E's bottom arm was) needs a clean terminal or serif.":
    "Le pied du fût, où se trouvait le bras du E, demande une terminaison nette ou un empattement.",
  "Middle arm terminal should match E and L foot terminals.":
    "La terminaison du bras du milieu s’accorde à celles du E et du pied du L.",
  "Compare E and F side by side constantly during adjustment.":
    "Comparez sans cesse E et F pendant l’ajustement.",
  "uppercase C: Open Cap Bowl": "C capitale : la courbe ouverte",
  "C = O with the right side opened. Terminal style here flows through G and S.":
    "C = O ouvert à droite. Ses terminaisons se retrouvent dans G et S.",
  "Copy O and remove the right-side portion.":
    "Copiez le O et retirez une partie du côté droit.",
  "Cap C aperture should be wider than lowercase c — it is operating at cap scale.":
    "L’ouverture du C capitale est plus large que celle du c : elle est à l’échelle des capitales.",
  "Terminal options: flat horizontal (grotesque), angled (transitional), round ball (humanist).":
    "Terminaisons : coupe horizontale (grotesque), oblique (réale), boule (humaniste).",
  "The stroke weights must be identical to O.":
    "Les épaisseurs sont identiques à celles du O.",
  "After C, G requires only the addition of a spur.":
    "Après le C, il suffit d’ajouter un éperon pour obtenir le G.",
  "Terminal angles on both top and bottom must be balanced.":
    "Les angles des terminaisons du haut et du bas s’équilibrent.",
  "uppercase G: The Bar": "G capitale : l’éperon",
  "G = C + horizontal spur. The spur height is the critical design decision — it determines the character of G.":
    "G = C + éperon horizontal. La hauteur de l’éperon est le choix décisif : elle fait le caractère du G.",
  "Start from C and add the spur on the right interior.":
    "Partez du C et ajoutez l’éperon à l’intérieur, à droite.",
  "Spur height: at or slightly below cap-height midpoint. Too high = cramped; too low = weak.":
    "Hauteur de l’éperon : au milieu de la hauteur des capitales ou un peu en dessous. Trop haut, le G est serré ; trop bas, il est faible.",
  "The spur terminal should match your C terminal family.":
    "La terminaison de l’éperon s’accorde à celles du C.",
  "The inner counter of G is asymmetric because of the spur — this is normal.":
    "La contreforme du G est asymétrique à cause de l’éperon : c’est normal.",
  "The outer shape of G must be identical to C — the spur is the only addition.":
    "Le contour extérieur du G est identique à celui du C : seul l’éperon s’ajoute.",
  "Compare C and G constantly — everything except the spur should be identical.":
    "Comparez sans cesse C et G : tout est identique sauf l’éperon.",
  "uppercase D: Cap Bowl Stability": "D capitale : la stabilité de la panse",
  "D = H left stem + right half of O. The bowl is slightly flatter than a perfect half-circle.":
    "D = fût gauche du H + moitié droite du O. La panse est un peu plus plate qu’un demi-cercle.",
  "Take the H left stem and attach a bowl from the O on the right.":
    "Prenez le fût gauche du H et raccordez à droite une panse tirée du O.",
  "The bowl of D is not a perfect half-O — it is slightly flatter to account for the flat left edge.":
    "La panse du D n’est pas un demi-O parfait : elle est un peu plus plate, à cause du bord gauche droit.",
  "Top and bottom bowl junctions to the stem must be smooth — no bumps at cap-height or baseline.":
    "Les raccords de la panse au fût, en haut et en bas, doivent être lisses, sans bosse.",
  "Compare width with H — D is often slightly wider.":
    "Comparez sa largeur à celle du H : le D est souvent un peu plus large.",
  "No overshoot needed at top/bottom since the straight stem anchors those points.":
    "Pas besoin de dépassement en haut et en bas : le fût droit ancre ces points.",
  "D provides bowl logic for B, P, R.":
    "Le D donne la logique des panses de B, P et R.",
  "uppercase B: Visual Centers": "B capitale : deux panses",
  "B has two bowls — the bottom is intentionally LARGER than the top. This classical proportion creates visual stability.":
    "Le B a deux panses, celle du bas volontairement plus GRANDE. Cette proportion classique donne sa stabilité à la lettre.",
  "H left stem + two bowls (upper from P, lower from D). Upper bowl is smaller than lower.":
    "Fût gauche du H + deux panses (celle du haut vient du P, celle du bas du D). Celle du haut est plus petite.",
  "Bottom bowl larger than top is not a mistake — it is classical type design proportioning that creates visual stability.":
    "Une panse du bas plus grande n’est pas une erreur : c’est la proportion classique, qui stabilise la lettre.",
  "The middle junction bar sits slightly above cap-height center — same logic as E middle arm.":
    "La barre du milieu est un peu au-dessus du milieu des capitales : même logique que le bras du E.",
  "Bottom bowl width: slightly wider than top bowl.":
    "La panse du bas est un peu plus large que celle du haut.",
  "The junction between both bowls at the middle bar must be smooth.":
    "Le raccord des deux panses, au milieu, doit être lisse.",
  "Compare B, P, D, R constantly — they all use the same stem and bowl vocabulary.":
    "Comparez sans cesse B, P, D et R : ils partagent le même fût et les mêmes panses.",
  "uppercase P: Upper Bowl": "P capitale : la panse du haut",
  "P = H left stem + top bowl only (like B but without the lower loop). The open space below the bowl must breathe.":
    "P = fût gauche du H + panse du haut (un B sans la panse du bas). Le blanc sous la panse doit respirer.",
  "H left stem + bowl connecting from cap-height down to midpoint.":
    "Fût gauche du H + panse qui va de la hauteur des capitales au milieu.",
  "The bowl of P is often slightly larger than the top bowl of B.":
    "La panse du P est souvent un peu plus grande que celle du haut du B.",
  "The white space below the bowl (inside P) defines legibility — keep it open.":
    "Le blanc sous la panse compte pour la lisibilité : gardez-le ouvert.",
  "Bowl width: slightly narrower than D since it occupies only the upper half.":
    "Largeur de la panse : un peu moins que le D, puisqu’elle n’occupe que la moitié haute.",
  "After P, R requires only the addition of a diagonal leg.":
    "Après le P, il suffit d’ajouter une jambe pour obtenir le R.",
  "Arm exit at bottom: clean terminal or subtle serif.":
    "Bas du fût : une terminaison nette ou un empattement discret.",
  "uppercase R: Diagonal Leg": "R capitale : la jambe",
  "R = P + diagonal leg. The leg style (straight, curved, or swept) is a major personality statement in your typeface.":
    "R = P + jambe diagonale. Droite, courbe ou élancée, la jambe en dit long sur le caractère de votre police.",
  "Start from P, then add a diagonal leg extending from the lower-right of the bowl.":
    "Partez du P et ajoutez une jambe diagonale depuis le bas de la panse, à droite.",
  "Leg options: straight (modern), slightly curved (classical), swept outward (dynamic). Each changes the character significantly.":
    "Jambe : droite (moderne), légèrement courbe (classique), élancée vers l’extérieur (dynamique). Chacune change nettement le caractère.",
  "The junction of leg and bowl must be smooth — no visible angle change.":
    "Le raccord de la jambe et de la panse doit être lisse, sans changement d’angle visible.",
  "A kicked or curved leg mirrors the calligraphic diagonal vocabulary from K and N.":
    "Une jambe courbe ou relevée rappelle les diagonales calligraphiques de K et N.",
  "The bowl of R may be slightly smaller than P to give the leg visual room.":
    "La panse du R peut être un peu plus petite que celle du P pour laisser de la place à la jambe.",
  "The leg angle and curve are some of the most personality-defining details in the uppercase.":
    "L’angle et la courbe de la jambe comptent parmi les détails les plus expressifs des capitales.",
  "uppercase S: Visual Stability": "S capitale : la stabilité",
  "Uppercase S follows the same construction logic as lowercase s, but at cap height. Spine weight, terminal balance, and stress axis are all critical.":
    "Le S capitale suit la même construction que le s bas de casse, à la hauteur des capitales. Le poids de l’épine, l’équilibre des terminaisons et l’axe sont décisifs.",
  "Reference C bowl for the top lobe construction.":
    "Partez de la courbe du C pour la boucle du haut.",
  "The spine must carry the same visual weight as other thick strokes.":
    "L’épine a le même poids que les autres pleins.",
  "Top lobe is slightly smaller than bottom lobe — classical proportion for visual stability.":
    "La boucle du haut est un peu plus petite que celle du bas : la proportion classique, plus stable.",
  "Terminal style should match C terminals.":
    "Les terminaisons s’accordent à celles du C.",
  "Iterate many times — S is typically the most revised uppercase letter.":
    "Recommencez souvent : le S est la capitale la plus retouchée.",
  "The stress axis through the spine should be consistent with your overall design axis.":
    "L’axe de l’épine s’accorde à l’axe général de votre caractère.",
  "uppercase N: The Diagonal Connector": "N capitale : la diagonale",
  "N = two H uprights + diagonal running from top-left to bottom-right. The diagonal is the thick stroke.":
    "N = deux fûts du H + diagonale d’en haut à gauche à en bas à droite. La diagonale est le plein.",
  "Two H-width uprights + diagonal connecting top-left corner to bottom-right corner.":
    "Deux fûts écartés comme ceux du H, reliés par une diagonale d’en haut à gauche à en bas à droite.",
  "The diagonal is the thick stroke (downstroke direction in calligraphic logic).":
    "La diagonale est le plein (trait descendant de la calligraphie).",
  "The diagonal begins at the top of the left stem and ends at the bottom of the right.":
    "La diagonale part du haut du fût gauche et finit en bas du droit.",
  "The serif or terminal where the diagonal meets the uprights creates dense ink areas — consider ink traps.":
    "Là où la diagonale rencontre les fûts, le noir s’accumule : pensez aux pièges à encre.",
  "Width approximately equal to H.": "Largeur à peu près égale à celle du H.",
  "Some N designs have the diagonal beginning inside the stem face rather than at the outer edge — a delicate classical detail.":
    "Dans certains N, la diagonale part de l’intérieur du fût et non du bord extérieur : un détail classique et délicat.",
  "uppercase M: Double V": "M capitale : le double V",
  "M = two H uprights + two diagonals meeting at a center point. Typically one of the widest uppercase letters, with W.":
    "M = deux fûts du H + deux diagonales qui se rejoignent au centre. C’est en général l’une des capitales les plus larges.",
  "Four strokes: two outer uprights + two inner diagonals meeting at the center.":
    "Quatre traits : deux fûts extérieurs et deux diagonales qui se rejoignent au centre.",
  "Center valley can be deep (pointing to baseline) or shallow (stopping partway) — two very different personalities.":
    "La pointe centrale peut descendre jusqu’à la ligne de base ou s’arrêter à mi-hauteur : deux caractères très différents.",
  "M is often one of the widest letters. Manage its width so it does not feel out of proportion.":
    "Le M est souvent l’une des lettres les plus larges : maîtrisez sa largeur pour qu’il reste en proportion.",
  "Thick and thin follow the pen: the left stem is thin, the first diagonal thick, the second diagonal thin and the right stem thick.":
    "Pleins et déliés suivent la plume : fût gauche fin, première diagonale épaisse, seconde diagonale fine, fût droit épais.",
  "All four foot serifs must be consistent — M has the most serif detail of any simple uppercase letter.":
    "Tous les empattements du pied doivent être identiques : le M est l’une des capitales qui en ont le plus.",
  "The center apex or valley depth defines the counter proportions — check all three counters.":
    "La profondeur de la pointe centrale fixe les contreformes : vérifiez les trois.",
  "uppercase K: Cap Diagonals": "K capitale : les diagonales",
  "K = H left stem + two diagonals. The junction (open or closed) is a key design decision. The three white spaces must be visually balanced.":
    "K = fût gauche du H + deux diagonales. Le raccord, ouvert ou fermé, est un choix décisif. Les trois blancs doivent s’équilibrer.",
  "H left stem + upper thin arm + lower thick leg meeting near the stem center.":
    "Fût gauche du H + bras fin en haut + jambe épaisse en bas, qui se rejoignent près du milieu du fût.",
  "Open junction (not touching stem) = modern; closed junction (touching) = classical. Major personality decision.":
    "Raccord ouvert (sans toucher le fût) : moderne. Raccord fermé : classique. C’est un grand choix de caractère.",
  "Three white counter spaces must feel visually equal in area — hardest optical balance in K.":
    "Les trois blancs doivent paraître égaux : c’est l’équilibre le plus difficile du K.",
  "The lower leg is the thick stroke, but keep it slightly thinner than the stem: a diagonal looks heavier than a vertical of the same width.":
    "La jambe est le plein, mais un peu plus fine que le fût : à largeur égale, une diagonale paraît plus lourde qu’une verticale.",
  "Diagonal angles must match your N, V, and Z diagonal family.":
    "Les angles des diagonales s’accordent à ceux de N, V et Z.",
  "The junction height (where both diagonals meet) should be slightly above cap-height midpoint.":
    "Le point de rencontre des diagonales est un peu au-dessus du milieu de la hauteur des capitales.",
  "uppercase Q: The Tail Signature": "Q capitale : la queue, une signature",
  "Q = O + tail. The tail is the most distinctive and expressive element in the uppercase — a design signature opportunity.":
    "Q = O + queue. La queue est l’élément le plus singulier et le plus expressif des capitales : l’occasion d’une signature.",
  "Copy O, add a tail — the simplest description, but the tail style demands care.":
    "Copiez le O et ajoutez une queue. C’est simple à dire, mais la queue demande du soin.",
  "Tail can be internal (starts inside the counter) or external (sprouts from the bowl exterior).":
    "La queue peut partir de l’intérieur de la contreforme ou de l’extérieur du contour.",
  "Tail style is a major personality statement: straight, curved, swept, kicked. Choose to match your overall character.":
    "Droite, courbe, élancée ou relevée, la queue exprime un caractère. Choisissez-la selon l’ensemble.",
  "The junction of tail and bowl should be either seamlessly merged or deliberately detached — not ambiguous.":
    "La queue est soit parfaitement fondue dans la courbe, soit franchement détachée. Pas d’entre-deux.",
  "Q is often the most memorable letter in a custom typeface — the tail is your design signature.":
    "Le Q est souvent la lettre la plus mémorable d’un caractère : sa queue est votre signature.",
  "Test Q in words ('quality', 'quick') to ensure the tail does not create spacing problems.":
    "Essayez le Q dans des mots (« Quand », « Québec ») : la queue ne doit pas gêner l’espacement.",
  "uppercase U: Straight to Curve": "U capitale : de la droite à la courbe",
  "U = two H uprights connected by an O-style curve at the bottom. The transition from straight to curved is the key detail.":
    "U = deux fûts du H reliés en bas par une courbe tirée du O. Le passage de la droite à la courbe est le détail essentiel.",
  "Two uprights (same as H) connected by a curve derived from the bottom of O.":
    "Deux fûts, ceux du H, reliés par une courbe tirée du bas du O.",
  "Overshoot below baseline — the curve must extend past the baseline just like O.":
    "Dépassement sous la ligne de base : la courbe descend un peu plus bas, comme le O.",
  "In serif fonts, the transition from the straight upright into the curve has a subtle flare — handle carefully.":
    "Dans un caractère à empattements, le passage du fût à la courbe s’évase légèrement : à traiter avec soin.",
  "The curve weight at the bottom should match O at the same angular position.":
    "En bas, l’épaisseur de la courbe est celle du O au même endroit.",
  "Width approximately equal to H or slightly narrower.":
    "Largeur à peu près égale à celle du H, ou un peu moins.",
  "The transition point from straight stem to curve on each side must be smooth and at the same height.":
    "De chaque côté, le passage du fût à la courbe est lisse et à la même hauteur.",
  "uppercase V: Cap Diagonal Pivot": "V capitale : la diagonale de référence",
  "V establishes the diagonal angle for W, Y, K, and uppercase A. Heavy left arm, thin right arm — calligraphic logic.":
    "Le V fixe l’angle des diagonales de W, Y, K et A. Bras gauche épais, bras droit fin : la logique calligraphique.",
  "Heavy left arm (downstroke), thin right arm (upstroke) — same logic as lowercase v.":
    "Bras gauche épais (descendant), bras droit fin (montant) : comme le v bas de casse.",
  "The crotch (bottom point) can be sharp, flat, or rounded — determines V's personality.":
    "La pointe du bas peut être aiguë, plate ou arrondie : elle fait le caractère du V.",
  "V creates three visual triangle spaces — balance them.":
    "Le V crée trois triangles de blanc : équilibrez-les.",
  "Diagonal angle established here applies to W, Y, K, N, M, A, and Z.":
    "L’angle fixé ici sert à W, Y, K, N, M, A et Z.",
  "Width of V must create a visually harmonious negative space triangle in the center.":
    "La largeur du V doit donner un triangle de blanc harmonieux au centre.",
  "Side bearings: the tapering creates visual space — bearings should account for this.":
    "Approches : la forme en pointe crée déjà du blanc, tenez-en compte.",
  "uppercase W: Double V": "W capitale : le V doublé",
  "W = doubled V. Typically the widest uppercase letter. The center junction design is the key decision.":
    "W = V doublé. C’est en général la capitale la plus large. Le raccord central est le choix décisif.",
  "Duplicate V and join — the center junction is where the design decision lives.":
    "Dupliquez le V et joignez les deux : tout se joue au raccord central.",
  "Center junction: raised peak (two Vs pointing up) or depressed valley — very different looks.":
    "Raccord central : une pointe qui monte ou un creux. L’allure change beaucoup.",
  "W is typically the widest uppercase letter — manage this width carefully.":
    "Le W est en général la capitale la plus large : maîtrisez sa largeur.",
  "Outer strokes must use exactly the same angle as V.":
    "Les traits extérieurs ont exactement l’angle du V.",
  "The middle two inner strokes may share a thin stroke — space-efficient and elegant.":
    "Les deux traits intérieurs peuvent partager un délié : compact et élégant.",
  "Preview W in text — it can dominate if not carefully proportioned.":
    "Regardez le W dans un texte : mal proportionné, il domine.",
  "uppercase X: Optical Crossing": "X capitale : le croisement optique",
  "X = two crossing diagonals. The crossing point sits slightly ABOVE cap-height center. Optical thinning at the crossing zone is essential.":
    "X = deux diagonales croisées, un peu AU-DESSUS du milieu des capitales. L’amincissement au croisement est essentiel.",
  "Heavy stroke: top-left to bottom-right (downstroke direction).":
    "Plein : d’en haut à gauche à en bas à droite (trait descendant).",
  "The crossing point must be above mathematical center — if centered, it reads too low.":
    "Le croisement est au-dessus du milieu mathématique : centré, il paraît trop bas.",
  "The crossing zone thins out — this is deliberate to prevent heavy ink buildup appearance.":
    "Les traits s’amincissent au croisement : c’est voulu, pour éviter une tache.",
  "Consider ink traps at the crossing.": "Pensez aux pièges à encre au croisement.",
  "Four counters around the center must be balanced in visual weight.":
    "Les quatre blancs autour du centre doivent s’équilibrer.",
  "Match diagonal angles to V and K family.": "Accordez les angles à ceux de V et K.",
  "uppercase Y: Triple Junction": "Y capitale : la triple jonction",
  "Y = V top + vertical stem from the crotch down. The crotch must be clean; stem weight matches H upright.":
    "Y = haut du V + fût vertical sous la fourche. La fourche doit être nette et le fût a l’épaisseur de celui du H.",
  "Copy V for the top half, add a vertical stem from the crotch to the baseline.":
    "Copiez le V pour la moitié haute et ajoutez un fût de la fourche à la ligne de base.",
  "Crotch: where V meets the stem — must be clean with no awkward thickening.":
    "La fourche, où le V rejoint le fût, doit être nette, sans épaississement maladroit.",
  "Stem weight must match your H upright stem exactly.":
    "L’épaisseur du fût est exactement celle du H.",
  "The stem descends from approximately the midpoint of cap height.":
    "Le fût commence à peu près au milieu de la hauteur des capitales.",
  "In some designs, the right arm of Y curves slightly at the top — match your V style.":
    "Dans certains caractères, le bras droit du Y s’incurve un peu en haut : suivez le style du V.",
  "Negative space above the crotch (two V counters) should be balanced left and right.":
    "Les blancs de part et d’autre de la fourche s’équilibrent à gauche et à droite.",
  "uppercase Z: Diagonal Thinning": "Z capitale : la diagonale corrigée",
  "Z = same three-stroke construction as lowercase z, at cap height. The diagonal is the thick stroke, slightly thinner than a stem.":
    "Z = la même construction en trois traits que le z bas de casse, à la hauteur des capitales. La diagonale est le plein, un peu plus fin qu’un fût.",
  "Three strokes: top horizontal (at cap height), diagonal, bottom horizontal (at baseline).":
    "Trois traits : une horizontale à la hauteur des capitales, une diagonale, une horizontale sur la ligne de base.",
  "The diagonal is the thick stroke — same downstroke logic as N diagonal.":
    "La diagonale est le plein, comme celle du N.",
  "Terminal style at corners should match C and S terminal family.":
    "Les terminaisons des angles s’accordent à celles de C et S.",
  "Three white spaces must be balanced in visual area.":
    "Les trois blancs doivent s’équilibrer.",
  "Consider ink traps at diagonal/horizontal corners — these accumulate ink.":
    "Pensez aux pièges à encre dans les angles de la diagonale et des horizontales : le noir s’y accumule.",
  "uppercase A: Apex and Crossbar": "A capitale : le sommet et la traverse",
  "A = inverted V + crossbar. Apex treatment (sharp, flat, rounded) and crossbar position are the key design decisions.":
    "A = V renversé + traverse. Le sommet (aigu, plat ou arrondi) et la position de la traverse sont les grands choix.",
  "Borrow V (inverted) for the two diagonal strokes.":
    "Renversez le V pour obtenir les deux diagonales.",
  "The left stroke is thin (upstroke), the right is thick (downstroke): calligraphic logic, the reverse of V.":
    "Le trait gauche est le délié (montant), le droit est le plein (descendant) : la logique calligraphique.",
  "Crossbar sits slightly below vertical center, to balance the small triangle above it. This is the opposite of H and E, whose middle bars sit slightly above center.":
    "La traverse est un peu sous le milieu, pour équilibrer le petit triangle du haut.",
  "The apex at the top can be pointed, flat (truncated), or rounded — a major personality choice.":
    "Le sommet peut être pointu, plat ou arrondi : un grand choix de caractère.",
  "The crossbar creates two white spaces, one closed above and one open below. They should feel visually balanced.":
    "La traverse crée deux blancs, l’un fermé, l’autre ouvert : ils doivent s’équilibrer.",
  "Serifs at the feet carry significant character — match your V feet.":
    "Les empattements du pied comptent beaucoup : accordez-les à ceux du V.",
  "uppercase J: The Descender": "J capitale : la descendante",
  "J = I + downward hook. Decide early whether J has a descender below baseline or sits entirely on the baseline.":
    "J = I + crochet vers le bas. Décidez tôt s’il descend sous la ligne de base ou s’il reste dessus.",
  "I upright + hook at bottom right — matching your lowercase j and C terminal style.":
    "Fût du I + crochet en bas, dans le style du j bas de casse et des terminaisons du C.",
  "Design decision: does J descend below the baseline? Some typefaces keep it on the baseline; some give it a full descender.":
    "Choix de dessin : le J descend-il sous la ligne de base ? Certains caractères le gardent dessus, d’autres lui donnent une vraie descendante.",
  "The hook arc radius should match O's curve at the same position.":
    "Le rayon du crochet s’accorde à la courbe du O au même endroit.",
  "Hook terminus: ball, flat, angled, or serif — match your C and lowercase j.":
    "Bout du crochet : boule, coupe droite, oblique ou empattement, comme C et j.",
  "J is often narrower than other capitals — side bearings should reflect this.":
    "Le J est souvent plus étroit que les autres capitales : ses approches en tiennent compte.",
  "In text, J rarely appears as a capital followed by a lowercase — test it in context.":
    "Essayez le J en contexte, suivi de bas de casse.",
  "Horizontal Bar Weight": "Épaisseur des horizontales",
  "Horizontal strokes appear heavier than verticals of identical width due to how the eye scans text. Horizontal bars must be thinned to look equal.":
    "À largeur égale, les horizontales paraissent plus lourdes que les verticales. Il faut les amincir pour qu’elles semblent égales.",
  "Overshoot Missing on Round Glyphs": "Dépassement absent sur les glyphes ronds",
  "Round and pointed glyphs must extend slightly beyond the baseline and x-height to appear optically aligned with flat-topped/bottomed glyphs.":
    "Les glyphes ronds ou pointus dépassent légèrement la ligne de base et la hauteur d’x pour sembler alignés avec les glyphes plats.",
  "Diagonal Stroke Compensation": "Correction des diagonales",
  "Diagonal strokes appear heavier than verticals of the same mathematical width and require thinning.":
    "À largeur mathématique égale, les diagonales paraissent plus lourdes que les verticales : il faut les amincir.",
  "Crossing Diagonal Alignment": "Alignement des diagonales croisées",
  "When two diagonals cross, they appear misaligned unless offset. A geometric center crossing looks wrong.":
    "Deux diagonales qui se croisent paraissent décalées si on ne les corrige pas. Un croisement au centre géométrique semble faux.",
  "Overshoot Inconsistency": "Dépassement irrégulier",
  "All round glyphs in a font should share a consistent overshoot value. Mixed overshoot values create visual inconsistency.":
    "Tous les glyphes ronds d’une police partagent la même valeur de dépassement. Des valeurs mélangées se voient.",
  "Lowercase Foundation": "Fondations du bas de casse",
  "Build n, o first - they define the DNA for ~80% of lowercase letters":
    "Dessinez d’abord n et o : ils fixent environ 80 % du bas de casse",
  "Lowercase Extensions": "Suite du bas de casse",
  "Extend from foundation letters to build h, m, u, r, and bowl letters":
    "À partir de ces lettres, construisez h, m, u, r et les lettres à panse",
  "The Devil Letters": "Les lettres difficiles",
  "Complex curves: s, a, g - the most challenging lowercase":
    "Courbes complexes : s, a, g, les plus exigeantes du bas de casse",
  "Diagonals": "Diagonales",
  "v, w, x, y, z - establish diagonal angles":
    "v, w, x, y, z : elles fixent l’angle des diagonales",
  "Uppercase Foundation": "Fondations des capitales",
  "H and O define the uppercase DNA": "H et O fixent la forme des capitales",
  "Uppercase Extensions": "Suite des capitales",
  "Build remaining capitals from H and O":
    "Construisez les autres capitales à partir de H et O",
  "Numerals & Symbols": "Chiffres et symboles",
  "Final details": "Derniers détails",
  "Side bearings rule of thumb: measure the inner counter width, divide by 4, use that value on both sides.":
    "Règle simple pour les approches : mesurez la largeur de la contreforme, divisez par 4 et mettez cette valeur des deux côtés.",
  "Curved letters need less side bearing than straight stems because curves provide visual padding.":
    "Les lettres rondes demandent moins d’approche que les fûts droits : leurs courbes apportent déjà du blanc.",
  "Test spacing with reference strings such as nnn, ooo, non, ono, HHH, HOH at text sizes.":
    "Essayez l’espacement avec des textes comme nnn, ooo, non, ono, HHH, HOH en corps de texte.",
  "Match left and right side bearings for symmetric letters.":
    "Donnez les mêmes approches à gauche et à droite aux lettres symétriques.",
  "Keep the rhythm of stems even across h, m, u, n.":
    "Gardez un rythme de fûts régulier dans h, m, u et n.",
  "Small extension beyond baseline/cap-height for optical balance. Curved letters must extend past metric lines to appear optically aligned with straight letters.":
    "Léger débord au-delà de la ligne de base ou de la hauteur des capitales. Les lettres rondes en ont besoin pour sembler alignées avec les lettres droites.",
  "Enclosed or partially enclosed negative space within a letterform. Active counter design affects readability.":
    "Blanc fermé ou en partie fermé à l’intérieur d’une lettre. Son dessin joue sur la lisibilité.",
  "Main vertical stroke in a letter. The stem weight is the primary measurement that all other strokes are calibrated against.":
    "Trait vertical principal d’une lettre. Son épaisseur est la mesure de référence de tous les autres traits.",
  "Curved stroke that encloses a counter. Found in b, d, p, q, o, and uppercase B, D, P, R.":
    "Trait courbe qui entoure une contreforme, dans b, d, p, q, o et les capitales B, D, P, R.",
  "Part of lowercase letter extending above x-height (b, d, f, h, k, l, t).":
    "Partie d’un bas de casse qui monte au-dessus de la hauteur d’x (b, d, f, h, k, l, t).",
  "Part of lowercase letter extending below baseline (g, j, p, q, y).":
    "Partie d’un bas de casse qui descend sous la ligne de base (g, j, p, q, y).",
  "Horizontal stroke connecting two stems or crossing a stem. Found in A, H, f, t, e.":
    "Trait horizontal qui relie deux fûts ou en croise un, dans A, H, f, t, e.",
  "End of a stroke without a serif. Terminal style (round, flat, angled) is a key personality signature.":
    "Fin d’un trait sans empattement. Ronde, droite ou oblique, elle signe le caractère.",
  "Small stroke at the end of a main stroke. Serif treatment defines typeface classification.":
    "Petit trait au bout d’un trait principal. Sa forme sert à classer les caractères.",
  "Height of lowercase letters without ascenders/descenders (n, o, x). Critically important for text readability.":
    "Hauteur des bas de casse sans ascendante ni descendante (n, o, x). Essentielle pour la lisibilité.",
  "Horizontal line on which most letters sit. The fundamental reference for all vertical measurements.":
    "Ligne horizontale sur laquelle reposent la plupart des lettres. La référence de toutes les mesures verticales.",
  "Height of uppercase letters. Usually references the flat-topped H.":
    "Hauteur des capitales. On la mesure en général sur le H, plat en haut.",
  "Space between glyph outline and advance width edges. Controls spacing rhythm.":
    "Blanc entre le contour du glyphe et les bords de sa chasse. Règle le rythme de l’espacement.",
  "Opening of a partially enclosed letter (c, e, s). Wider aperture = more legible at small sizes.":
    "Ouverture d’une lettre en partie fermée (c, e, s). Plus elle est large, plus la lettre est lisible aux petits corps.",
  "Angle through the thinnest points of curved strokes. Vertical = geometric; tilted = humanist.":
    "Angle qui passe par les points les plus fins des courbes. Vertical : géométrique ; incliné : humaniste.",
  "Negative space cut into tight junctions to prevent ink fill and improve legibility at small sizes.":
    "Blanc creusé dans les raccords serrés pour qu’ils ne se bouchent pas et restent lisibles aux petits corps.",
  "Diagonal stroke in s that carries the same visual weight as thick strokes.":
    "Trait diagonal du s, du même poids que les pleins.",
  "The dot on i and j. Requires careful sizing - make it larger than feels right.":
    "Le point du i et du j. À régler avec soin : plus grand que ce qui semble juste.",
  "Top point where two strokes meet (A, V, W). Can be sharp, flat, or rounded - a key personality decision.":
    "Sommet où deux traits se rejoignent (A, M). Aigu, plat ou arrondi, il exprime un caractère.",
  "Bottom point where strokes meet (V, W, Y, v, w, y).":
    "Point du bas où les traits se rejoignent (V, W, Y, v, w, y).",
  "Test at text sizes early; optical corrections only matter in context.":
    "Essayez tôt en corps de texte : une correction optique ne se juge qu’en contexte.",
  "Use a consistent overshoot value across all round glyphs.":
    "Gardez la même valeur de dépassement pour tous les glyphes ronds.",
  "Keep side bearings proportional to counter width (counter/4 rule).":
    "Gardez des approches proportionnelles à la contreforme (règle du quart).",
  "Duplicate components instead of redrawing.":
    "Dupliquez les éléments au lieu de les redessiner.",
  "Test spacing with nnn/ooo/non/ono.":
    "Essayez l’espacement avec nnn, ooo, non et ono.",
  "Keep overshoot consistent.": "Gardez un dépassement régulier.",
  "Component focus: arch, counter, stem.": "À travailler : arche, contreforme, fût.",
  "Apply components: arch, counter, stem":
    "Éléments à reprendre : arche, contreforme, fût",
  "Component focus: bowl, counter, overshoot.":
    "À travailler : panse, contreforme, dépassement.",
  "Apply components: bowl, counter, overshoot":
    "Éléments à reprendre : panse, contreforme, dépassement",
  "Check optical rule OPT-002": "Voir la correction optique OPT-002",
  "Component focus: ascender, stem.": "À travailler : ascendante, fût.",
  "Apply components: ascender, stem": "Éléments à reprendre : ascendante, fût",
  "Component focus: ascender, stem, tittle.": "À travailler : ascendante, fût, point.",
  "Apply components: ascender, stem, tittle":
    "Éléments à reprendre : ascendante, fût, point",
  "Component focus: bowl, counter, overshoot, stem.":
    "À travailler : panse, contreforme, dépassement, fût.",
  "Apply components: bowl, counter, overshoot, stem":
    "Éléments à reprendre : panse, contreforme, dépassement, fût",
  "Component focus: aperture, bowl, counter, terminal.":
    "À travailler : ouverture, panse, contreforme, terminaison.",
  "Apply components: aperture, bowl, counter, terminal":
    "Éléments à reprendre : ouverture, panse, contreforme, terminaison",
  "Component focus: counter, spine, terminal.":
    "À travailler : contreforme, épine, terminaison.",
  "Apply components: counter, spine, terminal":
    "Éléments à reprendre : contreforme, épine, terminaison",
  "Component focus: bowl, counter, ear, loop.":
    "À travailler : panse, contreforme, oreille, boucle.",
  "Apply components: bowl, counter, ear, loop":
    "Éléments à reprendre : panse, contreforme, oreille, boucle",
  "Component focus: ascender, crossbar, stem.":
    "À travailler : ascendante, traverse, fût.",
  "Apply components: ascender, crossbar, stem":
    "Éléments à reprendre : ascendante, traverse, fût",
  "Check optical rule OPT-001": "Voir la correction optique OPT-001",
  "Component focus: ascender, crossbar, stem, terminal.":
    "À travailler : ascendante, traverse, fût, terminaison.",
  "Apply components: ascender, crossbar, stem, terminal":
    "Éléments à reprendre : ascendante, traverse, fût, terminaison",
  "Component focus: diagonal, stem.": "À travailler : diagonale, fût.",
  "Apply components: diagonal, stem": "Éléments à reprendre : diagonale, fût",
  "Check optical rule OPT-003": "Voir la correction optique OPT-003",
  "Check optical rule OPT-004": "Voir la correction optique OPT-004",
  "Component focus: diagonal, stem, terminal.":
    "À travailler : diagonale, fût, terminaison.",
  "Apply components: diagonal, stem, terminal":
    "Éléments à reprendre : diagonale, fût, terminaison",
  "Component focus: diagonal, terminal.": "À travailler : diagonale, terminaison.",
  "Apply components: diagonal, terminal":
    "Éléments à reprendre : diagonale, terminaison",
  "Component focus: diagonal, horizontal, terminal.":
    "À travailler : diagonale, horizontale, terminaison.",
  "Apply components: diagonal, horizontal, terminal":
    "Éléments à reprendre : diagonale, horizontale, terminaison",
  "Component focus: arch, counter, crossbar, stem.":
    "À travailler : arche, contreforme, traverse, fût.",
  "Apply components: arch, counter, crossbar, stem":
    "Éléments à reprendre : arche, contreforme, traverse, fût",
  "Component focus: aperture, bowl, counter, crossbar, stem, terminal.":
    "À travailler : ouverture, panse, contreforme, traverse, fût, terminaison.",
  "Apply components: aperture, bowl, counter, crossbar, stem, terminal":
    "Éléments à reprendre : ouverture, panse, contreforme, traverse, fût, terminaison",
  "Component focus: bowl, counter, ear, loop, terminal.":
    "À travailler : panse, contreforme, oreille, boucle, terminaison.",
  "Apply components: bowl, counter, ear, loop, terminal":
    "Éléments à reprendre : panse, contreforme, oreille, boucle, terminaison",
  "Component focus: arch, bowl, counter, stem.":
    "À travailler : arche, panse, contreforme, fût.",
  "Apply components: arch, bowl, counter, stem":
    "Éléments à reprendre : arche, panse, contreforme, fût",
  "Component focus: bowl, counter, spine, terminal.":
    "À travailler : panse, contreforme, épine, terminaison.",
  "Apply components: bowl, counter, spine, terminal":
    "Éléments à reprendre : panse, contreforme, épine, terminaison",
  "Component focus: arch, counter, diagonal, stem.":
    "À travailler : arche, contreforme, diagonale, fût.",
  "Apply components: arch, counter, diagonal, stem":
    "Éléments à reprendre : arche, contreforme, diagonale, fût",
  "Component focus: bowl, counter, overshoot, stem, terminal.":
    "À travailler : panse, contreforme, dépassement, fût, terminaison.",
  "Apply components: bowl, counter, overshoot, stem, terminal":
    "Éléments à reprendre : panse, contreforme, dépassement, fût, terminaison",
  "Component focus: aperture, bowl, counter, crossbar, diagonal, stem, terminal.":
    "À travailler : ouverture, panse, contreforme, traverse, diagonale, fût, terminaison.",
  "Apply components: aperture, bowl, counter, crossbar, diagonal, stem, terminal":
    "Éléments à reprendre : ouverture, panse, contreforme, traverse, diagonale, fût, terminaison",
  "Stem": "Fût",
  "Arch": "Arche",
  "Bowl": "Panse",
  "Counter": "Contreforme",
  "Overshoot": "Dépassement",
  "Diagonal": "Diagonale",
  "Terminal": "Terminaison",
  "Crossbar": "Traverse",
  "Ascender": "Ascendante",
  "Tittle": "Point",
  "Spine": "Épine",
  "Loop": "Boucle",
  "Ear": "Oreille",
  "Aperture": "Ouverture",
  "Horizontal": "Horizontale",
  "Main vertical stroke; defines weight for the whole font.":
    "Trait vertical principal. Il fixe la graisse de toute la police.",
  "Shoulder connecting stems; carries personality.":
    "Épaule qui relie les fûts. Elle porte le caractère.",
  "Curved stroke enclosing a counter.": "Trait courbe qui entoure une contreforme.",
  "Interior negative space; drives readability.":
    "Blanc intérieur. Il fait la lisibilité.",
  "Extension beyond metrics for optical alignment.":
    "Débord au-delà des lignes, pour l’alignement optique.",
  "Angled stroke needing thinning compensation.":
    "Trait oblique, dont l’épaisseur se corrige à l’œil.",
  "Stroke ending; key personality signature.":
    "Fin d’un trait. Elle signe le caractère.",
  "Horizontal connecting stroke.": "Trait horizontal de liaison.",
  "Extension above x-height.": "Partie au-dessus de la hauteur d’x.",
  "Dot on i/j.": "Point du i et du j.",
  "Diagonal stroke in s.": "Trait diagonal du s.",
  "Closed counter in g.": "Contreforme fermée du g.",
  "Small stroke on g.": "Petit trait du g.",
  "Opening in c/e/s.": "Ouverture de c, e et s.",
  "Space controlling rhythm.": "Blanc qui règle le rythme.",
};
