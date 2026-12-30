// The French texts of the lessons in ../data, see _shared/translate.js. The terms
// are explained in docs/french-terms.md.
export const lessons = {
  "The idea": "L’idée",
  "One stroke, a whole word": "Un trait, un mot entier",
  "See how a single drawing can become six different letters.":
    "Voyez comment un seul dessin peut donner six lettres différentes.",
  "Copperplate writing repeats a few movements: a thick stroke down, a hairline up, a turn between them. The letters differ in how long, how wide and how heavy each movement is.":
    "L’anglaise répète quelques mouvements : un plein qui descend, un délié qui monte, une courbe entre les deux. Les lettres diffèrent par la longueur, la largeur et l’épaisseur de chaque mouvement.",
  "So you can draw that movement once, as a glyph with sliders of its own. Then you place it several times in a letter and give each copy different slider settings.":
    "Vous pouvez donc dessiner ce mouvement une fois, comme un glyphe doté de ses propres curseurs. Vous le placez ensuite plusieurs fois dans une lettre, avec d’autres réglages pour chaque copie.",
  "A glyph with its own sliders is called a variable component. The sliders are its glyph axes. They belong to that one glyph and never show up in the finished font's menu.":
    "Un glyphe qui a ses propres curseurs s’appelle un composant variable. Ces curseurs sont ses axes de glyphe. Ils n’appartiennent qu’à lui et n’apparaissent jamais dans le menu de la police finie.",
  "The gain comes later. Improve the one stroke, and every letter built from it improves too.":
    "Le bénéfice vient plus tard. Améliorez ce seul trait, et toutes les lettres construites avec lui s’améliorent.",
  "Each colour is one copy of the same stroke. Only the two crossbars are drawn separately.":
    "Chaque couleur est une copie du même trait. Seules les deux traverses sont dessinées à part.",
  "Look at a letter you have drawn already. Count the movements that come back in other letters.":
    "Regardez une lettre déjà dessinée. Comptez les mouvements qui reviennent dans d’autres lettres.",
  "Open the workshop and take the letter o apart. It is two copies of the stroke.":
    "Ouvrez l’atelier et démontez la lettre o. Ce sont deux copies du trait.",
  "You make the stroke a little rounder. What happens to the word?":
    "Vous arrondissez un peu le trait. Que devient le mot ?",
  "Every letter built from it becomes rounder":
    "Toutes les lettres construites avec lui s’arrondissent",
  "Right. The letters hold a reference to the stroke and settings for it, not a copy of its outline.":
    "Exact. Les lettres contiennent un renvoi vers le trait et ses réglages, pas une copie de son contour.",
  "Nothing, until you update each letter":
    "Rien, tant que vous n’actualisez pas chaque lettre",
  "There is nothing to update. The letters look at the stroke each time they are drawn.":
    "Il n’y a rien à actualiser. Les lettres relisent le trait chaque fois qu’on les affiche.",
  "Only the letter you are editing changes":
    "Seule la lettre en cours de modification change",
  "All letters that use the stroke look at the same drawing, so they change together.":
    "Toutes les lettres qui utilisent le trait lisent le même dessin : elles changent ensemble.",
  "Building a part before you know the style. Sketch a few letters first, and let them show you which movement repeats.":
    "Construire un composant avant de connaître le style. Esquissez d’abord quelques lettres, et laissez-les montrer quel mouvement se répète.",
  "Each copy has its own settings": "Chaque copie a ses réglages",
  "Know the difference between a normal component and a variable one.":
    "Distinguez un composant ordinaire d’un composant variable.",
  "A normal component is a stamp. You can move, turn and scale it, but scaling also changes the thickness, and that spoils the stroke.":
    "Un composant ordinaire est un tampon. On peut le déplacer, le pivoter et le redimensionner, mais changer sa taille change aussi l’épaisseur, et le trait est gâché.",
  "A variable component changes shape instead. You make it narrower or taller with an axis, and the thickness stays as you drew it.":
    "Un composant variable change de forme. Un axe le rend plus étroit ou plus haut, et l’épaisseur reste celle du dessin.",
  "The settings are saved with each copy. Two copies in the same letter can look quite different.":
    "Les réglages sont enregistrés avec chaque copie. Deux copies d’une même lettre peuvent être très différentes.",
  "Click one half of the o and change its weight. The other half stays as it is.":
    "Cliquez sur une moitié du o et changez son épaisseur. L’autre moitié ne bouge pas.",
  "In a letter, right-click the canvas and choose Add Component. Pick the glyph with the axes.":
    "Dans une lettre, faites un clic droit sur le canevas et choisissez « Ajouter un composant ». Prenez le glyphe qui a des axes.",
  "Select the component. Its sliders are in the Selection Info panel, under Location.":
    "Sélectionnez le composant. Ses curseurs sont dans le panneau Infos de la sélection, sous la position.",
  "The n needs a narrower arch with the same thickness. What do you do?":
    "Le n demande une arche plus étroite, de même épaisseur. Que faites-vous ?",
  "Scale the component to 80% horizontally": "Réduire le composant à 80 % en largeur",
  "That also makes the thick stroke 20% thinner, so it no longer matches the other letters.":
    "Le plein devient aussi 20 % plus fin et ne s’accorde plus aux autres lettres.",
  "Use a width axis of the component": "Utiliser un axe de largeur du composant",
  "Right. The width axis moves the sides together and leaves the thickness alone.":
    "Exact. L’axe de largeur rapproche les côtés sans toucher à l’épaisseur.",
  "Draw a second, narrower stroke": "Dessiner un second trait, plus étroit",
  "It works, but now there are two drawings to keep alike.":
    "Cela marche, mais il y a maintenant deux dessins à garder semblables.",
  "Scaling a component to make it fit. Turning and mirroring are safe. Scaling changes the weight.":
    "Redimensionner un composant pour qu’il rentre. Pivoter et retourner ne risquent rien ; redimensionner change l’épaisseur.",
  "Make the stroke": "Dessiner le trait",
  "Draw it thin and simple": "Dessiner fin et simple",
  "Draw the lower half of an oval as a closed, hairline shape.":
    "Dessinez la moitié basse d’un ovale : une forme fermée, fine comme un délié.",
  "Start with the thinnest version. It is the default, and every slider will add something to it.":
    "Partez de la version la plus fine. C’est la valeur par défaut, et chaque curseur y ajoutera quelque chose.",
  "Half an oval has very few points: both ends and the bottom, outside and inside. Few points make the later steps easy, because you will move the same points again and again.":
    "Un demi-ovale a très peu de points : les deux bouts et le bas, à l’extérieur et à l’intérieur. C’est plus simple pour la suite, car vous déplacerez souvent ces mêmes points.",
  "The shape must be closed. An open line has no inside, so it cannot get heavier.":
    "La forme doit être fermée. Une ligne ouverte n’a pas d’intérieur et ne peut pas s’épaissir.",
  "The practice stroke with its points. It is slanted already, which the lesson after next explains.":
    "Le trait d’exercice et ses points. Il est déjà incliné ; la leçon sur l’inclinaison l’explique.",
  "Create a glyph for the part. A name without a character is best, such as compo. Type /compo in the text, then double-click the empty glyph to create it.":
    "Créez un glyphe pour le composant. Un nom sans caractère convient mieux, par exemple compo. Saisissez /compo dans le texte, puis double-cliquez sur le glyphe vide pour le créer.",
  "Draw an ellipse with the shape tool. Select the points at its left and right ends, right-click and choose Break Contour. Delete the upper half.":
    "Dessinez une ellipse avec l’outil de formes. Sélectionnez les points de gauche et de droite, faites un clic droit et choisissez « Rompre les contours ». Supprimez la moitié haute.",
  "Copy the curve and paste it. Move the copy up by 10 units. That is your hairline.":
    "Copiez la courbe et collez-la. Montez la copie de 10 unités. Voilà votre délié.",
  "Select the two loose points at one end, right-click and close the contour. Do the same at the other end.":
    "Sélectionnez les deux points libres d’un bout, faites un clic droit et fermez le contour. Recommencez à l’autre bout.",
  "Short of time? Put the practice stroke in your font and use that one.":
    "Pas le temps ? Mettez le trait d’exercice dans votre police et utilisez-le.",
  "Why begin with the thin version?": "Pourquoi commencer par la version fine ?",
  "Thin shapes load faster": "Les formes fines se chargent plus vite",
  "The number of points matters for that, not how thin the shape is.":
    "C’est le nombre de points qui compte, pas la finesse de la forme.",
  "It is the plain starting point that each axis adds to":
    "C’est le point de départ simple auquel chaque axe ajoute quelque chose",
  "Right. With everything at its lowest, each slider has one clear job.":
    "Exact. Quand tout est au minimum, chaque curseur a un rôle clair.",
  "Fontra only accepts a thin default":
    "Fontra n’accepte qu’une version fine par défaut",
  "Any drawing can be the default. Thin is simply practical here.":
    "N’importe quel dessin peut servir de valeur par défaut. Le fin est simplement pratique ici.",
  "Leaving the ends open. The shape then disappears as soon as it is filled.":
    "Laisser les bouts ouverts. La forme disparaît dès qu’on la remplit.",
  "Adding points you do not need. Each one has to be moved in every source.":
    "Ajouter des points inutiles. Chacun devra être déplacé dans chaque source.",
  "Add a slider for each side": "Un curseur pour chaque côté",
  "Make a glyph axis and give it a source, so that the slider does something.":
    "Créez un axe de glyphe et donnez-lui une source, pour que le curseur agisse.",
  "An axis is only a range with a name: weight_left, from 10 to 100. By itself it changes nothing.":
    "Un axe n’est qu’une plage avec un nom : weight_left, de 10 à 100. Seul, il ne change rien.",
  "A source gives it meaning. At weight_left 100 you draw what the stroke looks like there. Fontra works out everything in between.":
    "Une source lui donne un sens. À weight_left 100, vous dessinez l’aspect du trait. Fontra calcule tout ce qui se trouve entre les deux.",
  "One axis for the left end and one for the right gives you a stroke that is heavy on one side and thin on the other. That contrast is what makes copperplate.":
    "Un axe pour le bout gauche et un pour le droit donnent un trait épais d’un côté et fin de l’autre. Ce contraste fait l’anglaise.",
  "Let the numbers mean something. When 70 on the slider is 70 units on the canvas, you can copy a value from one letter to the next without guessing.":
    "Donnez un sens aux nombres. Si 70 sur le curseur vaut 70 unités sur le canevas, vous reportez une valeur d’une lettre à l’autre sans deviner.",
  "Move both sliders. Watch which points move, and which stay.":
    "Bougez les deux curseurs. Regardez quels points se déplacent et lesquels restent.",
  "Open Designspace Navigation. Next to Glyph axes, open Edit glyph axes. Add weight_left and weight_right: minimum 10, default 10, maximum 100.":
    "Ouvrez Designspace. À côté d’« Axes du glyphe », ouvrez « Modifier les axes du glyphe ». Ajoutez weight_left et weight_right : minimum 10, défaut 10, maximum 100.",
  "Under Glyph sources, press + and set weight_left to 100. Leave the other axis at 10.":
    "Sous « Sources du glyphe », cliquez sur + et mettez weight_left à 100. Laissez l’autre axe à 10.",
  "In that new source, move the inner points of the left end until the end is 100 units wide. Then do the same for weight_right.":
    "Dans cette nouvelle source, déplacez les points intérieurs du bout gauche jusqu’à ce qu’il fasse 100 unités de large. Faites ensuite de même pour weight_right.",
  "Check whether every axis has a source.": "Vérifiez que chaque axe a une source.",
  "Make the stroke match the grey shape: heavy on the left, a hairline on the right.":
    "Accordez le trait à la forme grise : plein à gauche, délié à droite.",
  "Only one of the two sliders has to move.": "Un seul des deux curseurs doit bouger.",
  "Editing the wrong source. Look at the pencil in the list of glyph sources before you move a point.":
    "Modifier la mauvaise source. Regardez le crayon dans la liste des sources du glyphe avant de déplacer un point.",
  "Changing both ends in one source. Keep one job for each source, and the sliders stay independent.":
    "Changer les deux bouts dans une seule source. Gardez un rôle par source, et les curseurs restent indépendants.",
  "Slant everything at once": "Tout incliner d’un coup",
  "Slant the stroke in all of its sources with one action.":
    "Inclinez le trait dans toutes ses sources en une seule action.",
  "Copperplate leans far to the right. The video uses 30 degrees, and so does the practice stroke.":
    "L’anglaise penche beaucoup vers la droite. La vidéo utilise 30 degrés, le trait d’exercice aussi.",
  "Slant the part itself, not every letter. Then each copy leans the same way.":
    "Inclinez le composant, pas chaque lettre. Toutes les copies penchent alors de la même façon.",
  "All sources must be slanted together. If one stays upright, its slider will also straighten the stroke.":
    "Toutes les sources doivent être inclinées ensemble. Si l’une reste droite, son curseur redressera aussi le trait.",
  "A half turn of 180 degrees keeps the slant. That is why the upper half of the o can be the same stroke turned around. A mirror image would lean the wrong way.":
    "Un demi-tour de 180 degrés garde l’inclinaison. C’est pourquoi le haut du o peut être le même trait retourné. Un simple miroir pencherait du mauvais côté.",
  "Both halves lean the same way, although one is turned upside down.":
    "Les deux moitiés penchent du même côté, bien que l’une soit tête en bas.",
  "In the list of glyph sources, click the pencil at the top of the column. Your next edit now goes to all compatible sources.":
    "Dans la liste des sources du glyphe, cliquez sur le crayon en haut de la colonne. La prochaine modification touchera toutes les sources compatibles.",
  "Select the whole contour. In the Transformation panel, choose the bottom as origin and skew by 30 degrees.":
    "Sélectionnez tout le contour. Dans le panneau Transformation, choisissez le bas comme origine et inclinez de 30 degrés.",
  "Look at the curve afterwards. Slanting often leaves one side too flat or too tight. Correct it while all sources are still being edited.":
    "Regardez ensuite la courbe. L’inclinaison laisse souvent un côté trop plat ou trop serré. Corrigez-le tant que toutes les sources sont en cours de modification.",
  "Switch the extra pencils off again.": "Désactivez ensuite les crayons en trop.",
  "You need the upper half of a slanted o. How do you place the copy?":
    "Il vous faut la moitié haute d’un o incliné. Comment placez-vous la copie ?",
  "Flip it vertically only": "La retourner verticalement, et c’est tout",
  "One flip reverses the slant. The upper half would lean to the left.":
    "Un seul retournement inverse l’inclinaison. Le haut pencherait à gauche.",
  "Turn it by 180 degrees": "La pivoter de 180 degrés",
  "Right. A half turn, or two flips, keeps the slant.":
    "Exact. Un demi-tour, ou deux retournements, garde l’inclinaison.",
  "Rotate it by 30 degrees": "La pivoter de 30 degrés",
  "That tips the shape over, and it still curves the wrong way.":
    "La forme bascule, et sa courbe est toujours du mauvais côté.",
  "Forgetting that several sources are still being edited. The next small correction then goes everywhere.":
    "Oublier que plusieurs sources sont encore en cours de modification. La petite correction suivante va alors partout.",
  "Shorten either end": "Raccourcir un bout",
  "Add height axes, so that a stroke can stop early.":
    "Ajoutez des axes de hauteur, pour qu’un trait puisse s’arrêter plus tôt.",
  "A connecting stroke does not climb to the full height. It leaves the letter and stops about halfway, where the next letter takes over.":
    "Un trait de liaison ne monte pas jusqu’en haut. Il quitte la lettre et s’arrête vers le milieu, où la suivante prend le relais.",
  "Here the default is the largest value, not the smallest. Lowering the slider takes something away.":
    "Ici, la valeur par défaut est la plus grande, pas la plus petite. Baisser le curseur enlève quelque chose.",
  "Decide where strokes meet and use that height everywhere. A guideline halfway up the x-height helps you find it again.":
    "Décidez où les traits se rejoignent et gardez partout cette hauteur. Un repère à mi-hauteur d’x aide à la retrouver.",
  "The curve becomes flatter as the end comes down. Below about 100 it looks squashed, so do not go that low without a reason.":
    "La courbe s’aplatit quand le bout descend. Sous 100 environ, elle paraît écrasée : n’allez pas si bas sans raison.",
  "Add height_left and height_right. Use the height of your drawing as default and maximum, and a small number as minimum.":
    "Ajoutez height_left et height_right. Prenez la hauteur du dessin comme défaut et comme maximum, et un petit nombre comme minimum.",
  "Make a source at the minimum of each axis, and move the points of that end down, along the slant.":
    "Créez une source au minimum de chaque axe, et descendez les points de ce bout en suivant l’inclinaison.",
  "Return to your letter. The new sliders are in Selection Info already.":
    "Revenez à votre lettre. Les nouveaux curseurs sont déjà dans Infos de la sélection.",
  "Turn the stroke into a connection: heavy on the left, with a thin, shorter end on the right.":
    "Faites du trait une liaison : plein à gauche, bout fin et plus court à droite.",
  "The thick end stays at full height. The thin end comes down to 150.":
    "Le bout épais reste à pleine hauteur. Le bout fin descend à 150.",
  "Moving the end straight down. In a slanted stroke it has to move along the slant, or the end shifts sideways.":
    "Descendre le bout à la verticale. Dans un trait incliné, il doit suivre l’inclinaison, sinon il se décale sur le côté.",
  "Hide a stem in the stroke": "Cacher un fût dans le trait",
  "Add points that do nothing, until a slider pulls them into a stem.":
    "Ajoutez des points qui ne font rien, jusqu’à ce qu’un curseur les étire en fût.",
  "The a, n and t need a straight stem. It can live inside the same stroke, folded away.":
    "Le a, le n et le t ont besoin d’un fût droit. Il peut se trouver dans le même trait, replié.",
  "Add two extra points at each end and put them exactly on top of the corner points. You cannot see them. In the stem source you pull them up, and a straight stem appears.":
    "Ajoutez deux points à chaque bout et posez-les exactement sur les points d’angle. On ne les voit pas. Dans la source du fût, vous les tirez vers le haut et un fût droit apparaît.",
  "Every source needs the same points in the same order. So add the points while all sources are being edited. If one source lacks them, the glyph cannot change smoothly any more.":
    "Chaque source a besoin des mêmes points, dans le même ordre. Ajoutez-les donc pendant que toutes les sources sont en cours de modification. S’il en manque dans une seule, le glyphe ne s’interpole plus.",
  "Pull the stem along the slant. At 30 degrees the line runs at 60 degrees from the baseline.":
    "Tirez le fût en suivant l’inclinaison. À 30 degrés, la ligne fait 60 degrés avec la ligne de base.",
  "At 0 the extra points hide under the corners. Raise stem_left to see them appear.":
    "À 0, les points ajoutés se cachent sous les angles. Montez stem_left pour les voir apparaître.",
  "Switch on the pencils of all glyph sources. With the pen tool, add two points on each side of the stroke, near the end.":
    "Activez les crayons de toutes les sources du glyphe. Avec l’outil Plume, ajoutez deux points de chaque côté du trait, près du bout.",
  "Move the new points onto the corners. In the weight sources the corner sits elsewhere, so do those one at a time.":
    "Déplacez ces points sur les angles. Dans les sources d’épaisseur, l’angle est ailleurs : faites-les une par une.",
  "Add the axes stem_left and stem_right, starting at 0. Make a source for each and pull the end points up along the slant. A guideline at 60 degrees keeps the line straight.":
    "Ajoutez les axes stem_left et stem_right, à partir de 0. Créez une source pour chacun et tirez les points du bout en suivant l’inclinaison. Un repère à 60 degrés garde la ligne droite.",
  "Check that all sources still match.":
    "Vérifiez que toutes les sources sont encore compatibles.",
  "Make the main stroke of a t: a tall, heavy stem on the left and a short hairline on the right.":
    "Faites le trait principal d’un t : un fût haut et épais à gauche, un délié court à droite.",
  "Set the weight first. Then raise stem_left to 420, and lower height_right to 150.":
    "Réglez d’abord l’épaisseur. Montez ensuite stem_left à 420 et baissez height_right à 150.",
  "Adding the points in one source only. Fontra then marks the glyph as incompatible.":
    "Ajouter les points dans une seule source. Fontra signale alors le glyphe comme incompatible.",
  "Leaving the hidden points a few units off. That gives a small bump in every letter.":
    "Laisser les points cachés à quelques unités de leur place. Cela fait une petite bosse dans chaque lettre.",
  "Make it narrower, not thinner": "Plus étroit, pas plus fin",
  "Add width axes when the letters ask for them.":
    "Ajoutez des axes de largeur quand les lettres le demandent.",
  "In the video this axis comes late, when the arches of the n turn out too wide. That is a good way to work: add an axis when a letter needs it, not in advance.":
    "Dans la vidéo, cet axe vient tard, quand les arches du n se révèlent trop larges. C’est une bonne méthode : ajoutez un axe quand une lettre en a besoin, pas à l’avance.",
  "Adding an axis later is safe. Existing letters keep their look, because the new slider starts at its default.":
    "Ajouter un axe plus tard ne risque rien. Les lettres existantes gardent leur aspect, car le nouveau curseur part de sa valeur par défaut.",
  "Curves and their handles have to move together. Otherwise the round part becomes pointed when it gets narrower.":
    "Les courbes et leurs poignées doivent bouger ensemble. Sinon l’arrondi devient pointu quand il se resserre.",
  "Click a stroke of the n and make it narrower. The thickness stays the same.":
    "Cliquez sur un trait du n et rendez-le plus étroit. L’épaisseur ne change pas.",
  "Add width_left and width_right with a source for each.":
    "Ajoutez width_left et width_right, avec une source pour chacun.",
  "Use the Pointer Tool (scaling) in the toolbar to move the side of the stroke. It moves the handles in proportion, so the curve stays round.":
    "Déplacez le côté du trait avec l’outil Sélection en mode mise à l’échelle, dans la barre d’outils. Les poignées suivent en proportion et la courbe reste ronde.",
  "You add a width axis after six letters are finished. What do they do?":
    "Vous ajoutez un axe de largeur après avoir fini six lettres. Que deviennent-elles ?",
  "They stay exactly as they were": "Elles restent exactement comme avant",
  "Right. Each letter uses the default of the new axis until you change it.":
    "Exact. Chaque lettre garde la valeur par défaut du nouvel axe tant que vous ne la changez pas.",
  "They all become narrower": "Elles deviennent toutes plus étroites",
  "Only if the default itself is narrower than before. A new axis does not change the default.":
    "Seulement si la forme par défaut a changé. Un nouvel axe ne la change pas.",
  "They have to be built again": "Il faut les reconstruire",
  "No. They keep their reference to the stroke and all settings you gave them.":
    "Non. Elles gardent leur renvoi vers le trait et tous leurs réglages.",
  "Making ten axes on the first day. Each one is another source to keep correct.":
    "Créer dix axes le premier jour. Chacun est une source de plus à garder juste.",
  "Build the letters": "Construire les lettres",
  "The o: make two halves meet": "Le o : raccorder deux moitiés",
  "Join two copies without a step in the outline.":
    "Joignez deux copies sans marche dans le contour.",
  "The o is the stroke, and the same stroke turned around. Where the halves meet, both ends must have the same thickness.":
    "Le o est le trait, et le même trait retourné. Là où les moitiés se rejoignent, les deux bouts doivent avoir la même épaisseur.",
  "Turning swaps left and right. The left end of the lower half meets the right end of the upper half. So weight_left of the one belongs with weight_right of the other.":
    "Le demi-tour échange la gauche et la droite. Le bout gauche de la moitié basse rejoint le bout droit de la moitié haute : weight_left de l’une va avec weight_right de l’autre.",
  "Check each join zoomed in. A step of three units is easy to miss at normal size, and shows as soon as the letter is set large.":
    "Vérifiez chaque raccord en zoomant. Une marche de trois unités passe inaperçue à taille normale et se voit dès qu’on compose en grand.",
  "Change a weight in one half and see the step appear where they meet.":
    "Changez l’épaisseur d’une moitié et regardez la marche apparaître au raccord.",
  "Add the component to your o. Copy and paste it, then turn the copy with Flip Horizontally and Flip Vertically in the Transformation panel.":
    "Ajoutez le composant à votre o. Copiez-le, collez-le, puis retournez la copie horizontalement et verticalement dans le panneau Transformation.",
  "Move the copy until the ends touch. Use the same numbers on both sides of each join.":
    "Déplacez la copie jusqu’à ce que les bouts se touchent. Mettez les mêmes nombres des deux côtés de chaque raccord.",
  "The upper half has the wrong weights. Click it, and make both joins fit. The thick side stays thick.":
    "La moitié haute a de mauvaises épaisseurs. Cliquez dessus et ajustez les deux raccords. Le plein reste plein.",
  "In the turned half, weight_right is on the left side of the letter.":
    "Dans la moitié retournée, weight_right est du côté gauche de la lettre.",
  "Setting weight_left on both halves. In the turned copy that is the other side of the letter.":
    "Régler weight_left sur les deux moitiés. Dans la copie retournée, c’est l’autre côté de la lettre.",
  "From o to a to n": "Du o au a, puis au n",
  "Make a new letter by copying the last one.":
    "Faites une nouvelle lettre en copiant la précédente.",
  "Do not start each letter from nothing. The a is the o with a stem on the right. The n uses strokes you have set already, in another order.":
    "Ne partez pas de rien à chaque lettre. Le a est le o avec un fût à droite. Le n reprend des traits déjà réglés, dans un autre ordre.",
  "Copying brings the weights, the slant and the joins with it. You only change what makes this letter different.":
    "La copie apporte les épaisseurs, l’inclinaison et les raccords. Vous ne changez que ce qui rend cette lettre différente.",
  "The n here has three strokes: a stem that begins with a hairline, an arch that comes out of it, and a last turn that leads to the next letter.":
    "Le n a ici trois traits : un fût qui commence par un délié, une arche qui en sort, et une dernière courbe qui mène à la lettre suivante.",
  "The arch should leave the stem low, at about halfway. An arch that starts at the top looks stuck on.":
    "L’arche quitte le fût assez bas, vers le milieu. Si elle part du haut, elle paraît collée.",
  "The third stroke makes the a. Click it and lower stem_left to see how close the a is to an o.":
    "Le troisième trait fait le a. Cliquez dessus et baissez stem_left pour voir combien le a est proche du o.",
  "Select everything in your o, copy it, and paste it in the empty a. Add one more component for the stem and the connection.":
    "Sélectionnez tout dans votre o, copiez et collez dans le a vide. Ajoutez un composant pour le fût et la liaison.",
  "Copy the a into the n. Turn, remove and move strokes until the n is there.":
    "Copiez le a dans le n. Pivotez, supprimez et déplacez des traits jusqu’à obtenir le n.",
  "Set the spacing of each letter straight away, so that you judge them as a word.":
    "Réglez tout de suite l’espacement de chaque lettre, pour les juger comme un mot.",
  "Finish the n. The first stroke has no stem, and the last one has the wrong weight. Match the grey shape.":
    "Finissez le n. Le premier trait n’a pas de fût et le dernier a une mauvaise épaisseur. Accordez-les à la forme grise.",
  "The stem runs from half the x-height down to the baseline, which is 250 units. The heavy weight is 70 everywhere.":
    "Le fût va de la mi-hauteur d’x à la ligne de base, soit 250 unités. Le plein vaut 70 partout.",
  "Judging a letter alone. Put it between an n and an o, where wrong weight and spacing show up.":
    "Juger une lettre seule. Placez-la entre un n et un o : une mauvaise épaisseur ou un mauvais espacement s’y voient.",
  "The r, t and f": "Le r, le t et le f",
  "Use the extremes of your sliders, and know when to draw something new.":
    "Allez au bout de vos curseurs, et sachez quand dessiner autre chose.",
  "The r is an n that stops early. Its last stroke becomes a short, heavy end. The t is the last part of the a with a taller stem.":
    "Le r est un n qui s’arrête tôt. Son dernier trait devient un bout court et épais. Le t est la dernière partie du a, avec un fût plus haut.",
  "The f is the stroke turned around, with a very long stem that goes below the baseline.":
    "Le f est le trait retourné, avec un très long fût qui descend sous la ligne de base.",
  "The crossbars are plain rectangles. A shape that is used twice and never changes does not need axes.":
    "Les traverses sont de simples rectangles. Une forme utilisée deux fois et qui ne change jamais n’a pas besoin d’axes.",
  "When a letter needs a value outside the range, widen the range of the part. Do not repair it in the letter.":
    "Si une lettre demande une valeur hors de la plage, élargissez la plage du composant. Ne bricolez pas dans la lettre.",
  "One stroke makes the whole f, apart from the bar.":
    "Un seul trait fait tout le f, sauf la traverse.",
  "Copy the n into the r and shorten the last stroke with its height and width sliders.":
    "Copiez le n dans le r et raccourcissez le dernier trait avec ses curseurs de hauteur et de largeur.",
  "Build the t and the f. Draw the bar with the rectangle tool, a hairline thick.":
    "Construisez le t et le f. Dessinez la traverse avec l’outil Rectangle, à l’épaisseur d’un délié.",
  "Try all six in the workshop first, without touching your font.":
    "Essayez d’abord les six dans l’atelier, sans toucher à votre police.",
  "This f is still an n arch. Give it its long stem and its short, thin hook.":
    "Ce f est encore une arche de n. Donnez-lui son long fût et son crochet court et fin.",
  "The stem is 750 long. The hook has height_left 120 and width_left 100.":
    "Le fût fait 750 de long. Le crochet a height_left à 120 et width_left à 100.",
  "Forcing every shape into the one stroke. If it takes five odd settings, draw it as an outline.":
    "Vouloir faire entrer toutes les formes dans un seul trait. S’il faut cinq réglages étranges, dessinez un contour.",
  "Make it a font": "En faire une police",
  "A weight for the whole word": "Une graisse pour tout le mot",
  "Connect the sliders of the parts to one Weight axis of the font.":
    "Reliez les curseurs des composants à un seul axe de graisse de la police.",
  "Glyph axes are your private tools. A reader needs one slider called Weight. That is a font axis.":
    "Les axes de glyphe sont vos outils privés. Le lecteur n’a besoin que d’un curseur, la graisse. C’est un axe de la police.",
  "Each letter gets a second source at the heavy end of that axis. In it you do not redraw anything. You select the strokes and give them heavier values.":
    "Chaque lettre reçoit une seconde source au bout gras de cet axe. Vous n’y redessinez rien : vous sélectionnez les traits et leur donnez de plus fortes valeurs.",
  "Stay consistent. If the heavy o uses 100, the heavy n uses 100. Write such numbers down.":
    "Restez cohérent. Si le o gras utilise 100, le n gras aussi. Notez ces nombres.",
  "Heavier strokes can lose their joins. In the n two thick ends meet back to back, and they grow in opposite directions. So one of them has to move in the heavy source.":
    "Des traits plus épais peuvent perdre leurs raccords. Dans le n, deux bouts épais se rejoignent dos à dos et grossissent en sens contraire : l’un des deux doit bouger dans la source grasse.",
  "Drag the slider. Every letter has two sources, and Fontra's interpolation does the rest.":
    "Faites glisser le curseur. Chaque lettre a deux sources, et l’interpolation de Fontra fait le reste.",
  "Add a Weight axis in the font info.":
    "Ajoutez un axe de graisse dans les informations de police.",
  "In a letter, move Weight to its maximum and press + under Glyph sources.":
    "Dans une lettre, mettez la graisse au maximum et cliquez sur + sous « Sources du glyphe ».",
  "Select each component and set its heavier weights in Selection Info. Then check the joins and the spacing.":
    "Sélectionnez chaque composant et donnez-lui ses épaisseurs grasses dans Infos de la sélection. Vérifiez ensuite les raccords et l’espacement.",
  "Which slider does somebody see who uses your finished font?":
    "Quel curseur voit la personne qui utilise votre police finie ?",
  "Weight, the font axis": "La graisse, l’axe de la police",
  "Right. Glyph axes stay inside, as tools for you.":
    "Exact. Les axes de glyphe restent à l’intérieur : ce sont vos outils.",
  "weight_left and weight_right": "weight_left et weight_right",
  "Those belong to the part. The letters have already chosen values for them.":
    "Ils appartiennent au composant. Les lettres ont déjà choisi leurs valeurs.",
  "All of them": "Tous",
  "Only font axes are offered to the reader.":
    "Seuls les axes de la police sont proposés au lecteur.",
  "Adding a heavy source to some letters and forgetting others. Those stay light while the rest gets heavier.":
    "Ajouter une source grasse à certaines lettres et en oublier d’autres. Celles-là restent maigres quand le reste s’épaissit.",
  "Keeping the light spacing. Heavier letters need their side spaces checked again.":
    "Garder l’espacement du maigre. Les approches des lettres grasses sont à revoir.",
  "Break the rules at the end": "Enfreindre les règles à la fin",
  "Know when to turn components into outlines, and what to test before you export.":
    "Sachez quand convertir les composants en contours, et quoi tester avant l’export.",
  "Some joins need a correction by hand, such as a dark spot where an arch meets a stem. You can decompose the components of one letter. They become outlines that you can edit.":
    "Certains raccords demandent une correction à la main, par exemple une tache là où l’arche rejoint le fût. Vous pouvez décomposer les composants d’une lettre : ils deviennent des contours modifiables.",
  "Do it late and only where needed. A decomposed letter no longer follows the stroke.":
    "Faites-le tard, et seulement si nécessaire. Une lettre décomposée ne suit plus le trait.",
  "Do it in all sources of the letter together, or the sources no longer match.":
    "Faites-le dans toutes les sources de la lettre à la fois, sinon elles ne sont plus compatibles.",
  "Keep the version with components: save a copy of the font first. Files for readers are usually outlines anyway. A newer format can store the adjustable parts themselves, but not every program reads it yet. So test the exported font where it will be used.":
    "Gardez la version avec composants : enregistrez d’abord une copie de la police. Les fichiers livrés contiennent en général des contours. Un format plus récent sait garder les composants réglables, mais tous les programmes ne le lisent pas encore. Testez donc la police exportée là où elle servira.",
  "Look where the arch leaves the stem. That overlap is a typical place for a last correction.":
    "Regardez l’endroit où l’arche quitte le fût. Ce chevauchement est un cas typique de dernière correction.",
  "Switch on the pencils of all sources in the letter. Select the components, right-click and choose Decompose Components.":
    "Activez les crayons de toutes les sources de la lettre. Sélectionnez les composants, faites un clic droit et choisissez « Décomposer ».",
  "Use Remove overlaps in the Transformation panel. Then check that all sources still match.":
    "Fusionnez les superpositions dans le panneau Transformation. Vérifiez ensuite que toutes les sources sont encore compatibles.",
  "When is it a good moment to decompose the n?":
    "Quel est le bon moment pour décomposer le n ?",
  "At the start, so that you can edit freely": "Au début, pour modifier librement",
  "Then the n misses every improvement you make to the stroke afterwards.":
    "Le n manque alors toutes les améliorations que vous apportez ensuite au trait.",
  "When the stroke is final and the n needs a correction of its own":
    "Quand le trait est définitif et que le n demande sa propre correction",
  "Right. Until then the link with the stroke is worth more than the freedom.":
    "Exact. Jusque-là, le lien avec le trait vaut plus que la liberté.",
  "Never": "Jamais",
  "Good letters come first. A few exceptions at the end are normal.":
    "Les bonnes lettres d’abord. Quelques exceptions à la fin sont normales.",
  "Decomposing the light source only. The heavy source then has other contents, and the weight axis stops working for that letter.":
    "Décomposer seulement la source maigre. La source grasse a alors un autre contenu, et l’axe de graisse ne fonctionne plus pour cette lettre.",
  "Designing with variable components (Fontra documentation)":
    "Dessiner avec des composants variables (documentation de Fontra)",
  "The steps of the video as a short list.":
    "Les étapes de la vidéo, en liste courte. En anglais.",
  "Building VARC fonts, by Simon Cozens": "Building VARC fonts, par Simon Cozens",
  "How a finished font file can store such parts. Technical, for later.":
    "Comment un fichier de police peut enregistrer ces composants. Technique, pour plus tard. En anglais.",
};
