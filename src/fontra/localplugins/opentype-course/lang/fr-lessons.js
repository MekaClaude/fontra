// The French texts of the lessons in ../data, see _shared/translate.js. The terms
// are explained in docs/french-terms.md.
export const lessons = {
  "How features work": "Comment marchent les fonctions",
  "What a feature is": "Ce qu’est une fonction",
  "Understand what happens between typing a letter and seeing it.":
    "Comprenez ce qui se passe entre la frappe d’une lettre et son affichage.",
  "People type characters. Fonts contain glyphs, which are drawings. A font first finds one glyph for each character. Then its features may change that row of glyphs before anybody sees it.":
    "On saisit des caractères. Une police contient des glyphes, c’est-à-dire des dessins. Elle trouve d’abord un glyphe pour chaque caractère. Ses fonctions peuvent ensuite changer cette suite de glyphes avant que quiconque la voie.",
  "A feature is a named set of rules inside the font. Its name is a tag of four letters, such as liga for ligatures or smcp for small capitals. Applications know these tags and offer them in their menus.":
    "Une fonction est un ensemble de règles, avec un nom. Ce nom est une balise de quatre lettres, comme liga pour les ligatures ou smcp pour les petites capitales. Les logiciels connaissent ces balises et les proposent dans leurs menus.",
  "Rules do one of two things. Substitution swaps glyphs: f and i become one joined drawing. Positioning moves glyphs: V slides closer to A. The typed text stays the same either way, so searching and copying still work.":
    "Une règle fait l’une de deux choses. La substitution remplace des glyphes : f et i deviennent un seul dessin. Le positionnement en déplace : le V se rapproche du A. Le texte saisi ne change pas : on peut toujours le chercher et le copier.",
  "Some features are on from the start, such as liga, calt and kern. Others wait until the reader or designer asks, such as small capitals. You choose the tag, and the tag decides which kind you get.":
    "Certaines fonctions sont actives d’office, comme liga, calt et kern. D’autres attendent qu’on les demande, comme les petites capitales. Vous choisissez la balise, et la balise décide.",
  "Switch liga off and on. The text does not change, only the glyphs do.":
    "Désactivez et réactivez liga. Le texte ne change pas, seuls les glyphes changent.",
  "Open the Text panel in the left sidebar and look under Text shaping options. The features of your font are listed there, and a click switches each one.":
    "Ouvrez le panneau Texte, à gauche, et regardez sous « Mise en forme du texte ». Les fonctions de votre police y sont listées ; un clic active ou désactive chacune.",
  "See which features your own font already has.":
    "Voyez quelles fonctions votre police contient déjà.",
  "A reader copies the word “fig”, set with an fi ligature. What is copied?":
    "Quelqu’un copie le mot « fig », composé avec une ligature fi. Qu’est-ce qui est copié ?",
  "The letters f, i and g": "Les lettres f, i et g",
  "Right. Features change the drawings, never the typed text.":
    "Exact. Les fonctions changent les dessins, jamais le texte saisi.",
  "The ligature glyph and a g": "Le glyphe de la ligature et un g",
  "The ligature is only a drawing. The text underneath still holds three letters.":
    "La ligature n’est qu’un dessin. Le texte en dessous contient toujours trois lettres.",
  "Nothing, because ligatures cannot be copied":
    "Rien, car une ligature ne se copie pas",
  "The text is still there under the drawings, so it copies as usual.":
    "Le texte est toujours là, sous les dessins : il se copie normalement.",
  "Giving a small capital the character code of the capital letter. Alternates have no character of their own. A feature is the way to reach them.":
    "Donner à une petite capitale le code de la capitale. Les variantes n’ont pas de caractère à elles : c’est par une fonction qu’on y accède.",
  "Name glyphs so rules can find them": "Nommer les glyphes pour les règles",
  "Use glyph names that you, your code and the app all understand.":
    "Utilisez des noms de glyphes que vous, votre code et l’application comprenez.",
  "Rules speak about glyphs by name. A clear name makes the rule easy to write, and lets the app write it for you.":
    "Les règles désignent les glyphes par leur nom. Un nom clair rend la règle facile à écrire, et permet à l’application de l’écrire pour vous.",
  "An alternate keeps the name of the plain glyph and adds a dot and a suffix: a.ss01 is an alternate a, a.sc is a small capital, one.osf is an old-style one.":
    "Une variante garde le nom du glyphe de base, avec un point et un suffixe : a.ss01 est une variante du a, a.sc une petite capitale, one.osf un 1 elzévirien.",
  "A ligature joins the names of its parts with underscores: f_i, f_f_i. The app reads that as f, then i.":
    "Une ligature réunit les noms de ses parties par des tirets bas : f_i, f_f_i. L’application lit : f, puis i.",
  "Names use plain letters, figures, dots, hyphens and underscores. They cannot start with a figure, so the glyph for 1 is called one.":
    "Les noms contiennent des lettres sans accent, des chiffres, des points, des traits d’union et des tirets bas. Ils ne commencent pas par un chiffre : le glyphe du 1 s’appelle one.",
  "The rule finds a.ss01 by its name. Change the name in the code and see the message you get.":
    "La règle trouve a.ss01 par son nom. Changez ce nom dans le code et lisez le message.",
  "Type a slash and a glyph name in the Text panel to call up any glyph, even one without a character.":
    "Saisissez une barre oblique et un nom de glyphe dans le panneau Texte pour appeler n’importe quel glyphe, même sans caractère.",
  "If the glyph does not exist yet, double-click its empty place in the editor. The app offers to create it.":
    "Si le glyphe n’existe pas encore, double-cliquez sur sa place vide dans l’éditeur. L’application propose de le créer.",
  "Draw the alternate, then open the feature code and press “Generate from glyph names”. The app writes the simple rules from your suffixes and shows them before anything changes.":
    "Dessinez la variante, puis ouvrez le code des fonctions et cliquez sur « Générer d’après les noms de glyphes ». L’application écrit les règles simples d’après vos suffixes et les montre avant tout changement.",
  "This rule should swap y for its alternate, but the name is wrong. The practice font calls the glyph y.ss01.":
    "Cette règle devrait remplacer y par sa variante, mais le nom est faux. Dans la police d’exercice, le glyphe s’appelle y.ss01.",
  "Everything after “by” has to be the exact name of a glyph in the font.":
    "Ce qui suit « by » doit être le nom exact d’un glyphe de la police.",
  "Writing a.SS01 or A.ss01 for a.ss01. Capitals and lowercase are different names.":
    "Écrire a.SS01 ou A.ss01 au lieu de a.ss01. Capitales et bas de casse donnent des noms différents.",
  "Renaming a glyph and forgetting the code that uses it.":
    "Renommer un glyphe et oublier le code qui l’utilise.",
  "Write your first rule": "Écrire votre première règle",
  "Read and write a complete feature with one rule in it.":
    "Lisez et écrivez une fonction complète qui contient une règle.",
  "A feature opens with the word feature, its tag and a curly bracket. It closes with a curly bracket, the same tag again and a semicolon.":
    "Une fonction s’ouvre par le mot feature, sa balise et une accolade. Elle se ferme par une accolade, la même balise et un point-virgule.",
  "Inside are the rules. “sub a by a.ss01;” reads almost like English: substitute a by a.ss01. The semicolon ends the sentence, and leaving it out is the most common mistake of all.":
    "Les règles sont à l’intérieur. « sub a by a.ss01; » se lit presque comme une phrase : remplacer a par a.ss01. Le point-virgule la termine, et l’oublier est l’erreur la plus fréquente.",
  "Text after a # is a note for people. The compiler skips it. Use notes to say why a rule exists.":
    "Le texte après un # est une note pour les humains, ignorée par le compilateur. Dites-y pourquoi une règle existe.",
  "A feature can hold many rules. A glyph that no rule mentions passes through unchanged.":
    "Une fonction peut contenir beaucoup de règles. Un glyphe qu’aucune ne cite passe sans changement.",
  "Add a second rule under the first one: sub y by y.ss01;":
    "Ajoutez une seconde règle sous la première : sub y by y.ss01;",
  "Open the feature code of your font. It is one text for the whole font.":
    "Ouvrez le code des fonctions de votre police. C’est un seul texte pour toute la police.",
  "Type a rule for a glyph that exists. Mistakes are listed under the code as you type.":
    "Saisissez une règle pour un glyphe qui existe. Les erreurs s’affichent sous le code pendant la frappe.",
  "Go back to the editor and switch the feature on in the Text panel to see it in your text.":
    "Revenez à l’éditeur et activez la fonction dans le panneau Texte pour la voir dans votre texte.",
  "Write a feature ss02 that swaps l for l.ss02 and I for I.ss02, so that the two can no longer be confused.":
    "Écrivez une fonction ss02 qui remplace l par l.ss02 et I par I.ss02, pour qu’on ne les confonde plus.",
  "Two lines, each starting with sub and ending with a semicolon.":
    "Deux lignes, qui commencent chacune par sub et finissent par un point-virgule.",
  "Closing with a different tag from the one you opened with.":
    "Fermer avec une autre balise que celle de l’ouverture.",
  "Forgetting the semicolon. The message often points at the next word, so look one step back.":
    "Oublier le point-virgule. Le message désigne souvent le mot suivant : regardez juste avant.",
  "Classes: many glyphs, one rule": "Les classes : beaucoup de glyphes, une règle",
  "Replace twenty-six rules with one.": "Remplacez vingt-six règles par une seule.",
  "Square brackets make a class, which is a list of glyphs. “sub [a y] by [a.ss01 y.ss01];” holds two rules in one line. The first glyph becomes the first, the second becomes the second.":
    "Des crochets forment une classe, c’est-à-dire une liste de glyphes. « sub [a y] by [a.ss01 y.ss01]; » contient deux règles en une ligne. Le premier glyphe devient le premier, le deuxième devient le deuxième.",
  "Both lists must be equally long and in the same order. The order is the only thing that ties them together.":
    "Les deux listes ont la même longueur et le même ordre. Seul l’ordre les relie.",
  "A class can have a name that starts with @. Name it once at the top of the code and use it everywhere.":
    "Une classe peut porter un nom qui commence par @. Nommez-la une fois en haut du code et utilisez-la partout.",
  "A hyphen makes a range when only one letter or number changes: [a-z], [A-Z], [a.sc-z.sc]. Figures have names, not numbers, so [zero-nine] does not work. List them.":
    "Un trait d’union forme une plage quand seule une lettre ou un nombre change : [a-z], [A-Z], [a.sc-z.sc]. Les chiffres ont des noms, pas des nombres : [zero-nine] ne marche pas. Énumérez-les.",
  "One rule covers the whole alphabet. Type any lowercase word.":
    "Une règle couvre tout l’alphabet. Saisissez un mot en bas de casse.",
  "Put your classes at the top of the feature code, before the features that use them.":
    "Placez vos classes en haut du code, avant les fonctions qui les utilisent.",
  "Only use glyphs that exist. A range such as [a-z] fails when a single letter is missing, so list the letters while your font is still growing.":
    "N’utilisez que des glyphes qui existent. Une plage comme [a-z] échoue s’il manque une seule lettre : énumérez-les tant que votre police grandit.",
  "Swap zero, one, two and three for their old-style forms, with one rule and two named classes. The old-style names end in .osf.":
    "Remplacez zero, one, two et three par leurs formes elzéviriennes, avec une règle et deux classes nommées. Ces noms finissent par .osf.",
  "Add @OLDSTYLE under @LINING, with the four .osf glyphs in the same order.":
    "Ajoutez @OLDSTYLE sous @LINING, avec les quatre glyphes .osf dans le même ordre.",
  "Two classes in a different order. The code compiles, and b turns into c.":
    "Deux classes dans un ordre différent. Le code se compile, et b devient c.",
  "Using a class before the line that defines it.":
    "Utiliser une classe avant la ligne qui la définit.",
  "Lookups: steps in a row": "Les lookups : des étapes à la suite",
  "Know when a second rule can act on the result of the first.":
    "Sachez quand une seconde règle peut agir sur le résultat de la première.",
  "Rules are grouped into lookups. A lookup is one walk through the text, from start to end. At each place the first rule that fits is used, and the walk moves on.":
    "Les règles sont réunies en lookups. Un lookup est un parcours du texte, du début à la fin. À chaque endroit, la première règle qui convient s’applique, et le parcours continue.",
  "So inside one lookup a glyph is only changed once. To change the result of a change, you need a second walk, which means a second lookup.":
    "Dans un même lookup, un glyphe ne change donc qu’une fois. Pour changer le résultat d’un changement, il faut un second parcours, donc un second lookup.",
  "Write “lookup NAME { … } NAME;” to make one yourself. If you do not, the compiler groups neighbouring rules of the same kind for you.":
    "Écrivez « lookup NOM { … } NOM; » pour en créer un. Sinon, le compilateur regroupe pour vous les règles voisines de même type.",
  "Lookups run in the order in which they are written in the code. The order in which a reader switches the features on makes no difference.":
    "Les lookups s’exécutent dans l’ordre où ils sont écrits. L’ordre dans lequel le lecteur active les fonctions ne change rien.",
  "First the figure becomes old-style, then a second lookup puts the plain zero back. Delete the second lookup to see the difference.":
    "Le chiffre devient d’abord elzévirien, puis un second lookup rétablit le zéro ordinaire. Supprimez-le pour voir la différence.",
  "Give a lookup a name that says what it does, not a number.":
    "Donnez au lookup un nom qui dit ce qu’il fait, pas un numéro.",
  "In the Characters and Glyphs panel, open the Shaping debugger. It shows your text after every single lookup, which is the quickest way to find a rule that misbehaves.":
    "Dans le panneau Caractères et glyphes, ouvrez le Débogueur OpenType. Il montre votre texte après chaque lookup : c’est le moyen le plus rapide de trouver une règle qui se trompe.",
  "The code makes small capitals, then should make the small capital a an ordinary a.ss01 as a joke. Both rules sit in one lookup, so the second never fires. Give each its own lookup.":
    "Ce code fait des petites capitales, puis devrait, pour rire, changer la petite capitale a en a.ss01. Les deux règles sont dans un même lookup, et la seconde ne s’applique jamais. Donnez à chacune son lookup.",
  "Close the first lookup before the last rule, and open a new one with another name.":
    "Fermez le premier lookup avant la dernière règle, et ouvrez-en un autre sous un autre nom.",
  "Expecting the reader's order of clicks to matter. Only the order in the code counts.":
    "Croire que l’ordre des clics du lecteur compte. Seul compte l’ordre du code.",
  "Read the error messages": "Lire les messages d’erreur",
  "Repair broken code without guessing.": "Réparez un code cassé sans deviner.",
  "When code has an error, none of it works. The editor keeps showing the last version that compiled, so an old result on screen can mean new code is broken.":
    "Si le code contient une erreur, rien ne fonctionne. L’éditeur garde à l’écran la dernière version correcte : un ancien résultat peut donc cacher un nouveau code cassé.",
  "Start with the first message. One missing semicolon can cause five more messages below it, and they vanish together.":
    "Commencez par le premier message. Un point-virgule oublié peut en causer cinq autres, qui disparaissent ensemble.",
  "“Glyph not in font” means a name is misspelled, or the glyph has not been made yet. “Expected ';'” means the sentence before that place is not finished. “Expected tag” means the closing tag differs from the opening one.":
    "« Glyph not in font » : le nom est mal écrit ou le glyphe n’existe pas encore. « Expected ';' » : l’instruction précédente n’est pas terminée. « Expected tag » : la balise de fin diffère de celle du début.",
  "Code can also be free of errors and still be wrong. The message list checks the grammar. Your eyes check the meaning.":
    "Un code sans erreur peut quand même être faux. Les messages vérifient la grammaire, vos yeux vérifient le sens.",
  "Break this on purpose: remove a semicolon, misspell a glyph, change the last tag. Read what each mistake says.":
    "Cassez ce code exprès : retirez un point-virgule, écrivez mal un glyphe, changez la dernière balise. Lisez ce que dit chaque erreur.",
  "In Font Info, click a message under the code to jump to the place it is about.":
    "Dans les informations de police, cliquez sur un message sous le code pour aller à l’endroit concerné.",
  "If you are lost, put a # in front of lines until the code works again. The last line you silenced is the one to look at.":
    "Si vous êtes perdu, mettez un # devant des lignes jusqu’à ce que le code remarche. La dernière ligne ainsi neutralisée est celle à examiner.",
  "There are three mistakes in this code. Find them all.":
    "Ce code contient trois erreurs. Trouvez-les toutes.",
  "One semicolon, one glyph name, one tag.":
    "Un point-virgule, un nom de glyphe, une balise.",
  "Fixing the last message first.": "Corriger d’abord le dernier message.",
  "Letters that change": "Des lettres qui changent",
  "Standard ligatures": "Ligatures standard",
  "Repair the letter pairs that collide.":
    "Réparez les paires de lettres qui se heurtent.",
  "In many typefaces the hook of the f runs into the dot of the i. A ligature is one drawing made for the pair. It repairs a collision, so it is on from the start, under the tag liga.":
    "Dans beaucoup de caractères, le crochet du f touche le point du i. Une ligature est un dessin unique fait pour la paire. Elle répare une collision : elle est donc active d’office, sous la balise liga.",
  "First ask whether you need it. If your f is narrow and nothing touches, a ligature adds work and no beauty.":
    "Demandez-vous d’abord si elle est utile. Si votre f est étroit et que rien ne se touche, une ligature ajoute du travail, pas de la beauté.",
  "The rule lists the parts, then the result: sub f i by f_i; Longer combinations win over shorter ones, because the compiler tries the longest first.":
    "La règle cite les parties, puis le résultat : sub f i by f_i; Les combinaisons longues passent avant les courtes, car le compilateur les essaie d’abord.",
  "A ligature should have the same rhythm and the same weight as the letters around it. If readers notice it in body text, it is too special for liga.":
    "Une ligature garde le rythme et la graisse des lettres voisines. Si on la remarque dans le texte courant, elle est trop singulière pour liga.",
  "Look at “office”. Three letters become one glyph, although the rule for f f also fits.":
    "Regardez « office ». Trois lettres deviennent un glyphe, alors que la règle de f f convient aussi.",
  "Set the pairs that can collide in your own font, and look for the f that touches its neighbour.":
    "Composez les paires qui peuvent se heurter dans votre police, et cherchez le f qui touche son voisin.",
  "Create a glyph for each real collision: f_i, f_l and so on. Start from the outlines of the two letters.":
    "Créez un glyphe pour chaque vraie collision : f_i, f_l, etc. Partez des contours des deux lettres.",
  "Add the code from the example, then check the word again with the feature on and off.":
    "Ajoutez le code de l’exemple, puis regardez le mot avec et sans la fonction.",
  "Write the liga feature for f_i, f_f and f_f_i. The word “effi” must come out as e and one ligature.":
    "Écrivez la fonction liga pour f_i, f_f et f_f_i. Le mot « effi » doit donner e et une seule ligature.",
  "Three rules. The parts before “by” are separate glyphs with spaces between them.":
    "Trois règles. Les parties avant « by » sont des glyphes séparés par des espaces.",
  "Drawing an fi ligature because other fonts have one, although nothing collides in yours.":
    "Dessiner une ligature fi parce que d’autres polices en ont une, alors que rien ne se touche dans la vôtre.",
  "Putting decorative ligatures in liga. They belong in dlig.":
    "Mettre des ligatures décoratives dans liga. Leur place est dans dlig.",
  "Discretionary ligatures": "Ligatures conditionnelles",
  "Offer decoration without forcing it on anyone.":
    "Proposez un ornement sans l’imposer.",
  "The arch between c and t, or an arrow made from a hyphen and a greater-than sign, repairs nothing. It is an ornament. Its tag is dlig, and it stays off until somebody wants it.":
    "L’arc entre c et t, ou une flèche faite d’un trait d’union et d’un signe supérieur, ne répare rien. C’est un ornement. Sa balise est dlig, inactive tant qu’on ne la demande pas.",
  "The rules look exactly like those of liga. Only the tag is different, and with it the promise you make to the reader.":
    "Les règles sont exactement celles de liga. Seule la balise change, et avec elle la promesse faite au lecteur.",
  "One ornament in a headline is charming. The same ornament ten times in a paragraph is noise. That is why the choice belongs to the person who sets the text.":
    "Un ornement dans un titre a du charme. Dix fois dans un paragraphe, c’est du bruit. Le choix revient donc à la personne qui compose le texte.",
  "Switch dlig off to see how ordinary the text is without it.":
    "Désactivez dlig pour voir le texte sans ornement.",
  "Create c_t from your c and your t, and connect them above the x-height.":
    "Créez c_t avec votre c et votre t, et reliez-les au-dessus de la hauteur d’x.",
  "Test it in a word with other ascenders, where the arch can bump into them.":
    "Essayez-le dans un mot avec d’autres ascendantes, que l’arc pourrait heurter.",
  "Turn a hyphen followed by a greater-than sign into the arrow glyph hyphen_greater. It has to be off from the start.":
    "Remplacez un trait d’union suivi d’un signe supérieur par le glyphe de flèche hyphen_greater. La fonction doit être inactive au départ.",
  "The rule is fine. Think about which tag makes it optional, and change it in both places.":
    "La règle est bonne. Cherchez la balise qui la rend facultative, et changez-la aux deux endroits.",
  "Switching an ornament on for everybody by using liga or calt.":
    "Imposer un ornement à tous avec liga ou calt.",
  "Small capitals": "Petites capitales",
  "Build real small capitals and the two features that reach them.":
    "Dessinez de vraies petites capitales et écrivez les deux fonctions qui y mènent.",
  "Small capitals are drawn as their own letters. They are a little taller than the x-height, a little wider than shrunken capitals, and as dark as the lowercase. Capitals that are only scaled down look thin and pale.":
    "Les petites capitales sont dessinées pour elles-mêmes : un peu plus hautes que la hauteur d’x, un peu plus larges que des capitales réduites, et d’un gris égal au bas de casse. De simples capitales réduites paraissent maigres et pâles.",
  "smcp turns lowercase into small capitals. c2sc turns capitals into small capitals. A reader who wants a whole word small uses both.":
    "smcp change le bas de casse en petites capitales. c2sc change les capitales en petites capitales. Pour un mot entier, on active les deux.",
  "Both features lead to the same drawings: a becomes a.sc and A becomes a.sc too. You draw the set once.":
    "Les deux fonctions mènent aux mêmes dessins : a devient a.sc, et A aussi. Vous ne dessinez le jeu qu’une fois.",
  "Figures and punctuation next to small capitals look too large. Add small versions later, when the letters are right.":
    "À côté des petites capitales, les chiffres et la ponctuation paraissent trop grands. Ajoutez de petites versions plus tard, quand les lettres sont bonnes.",
  "Try smcp alone, c2sc alone, then both.":
    "Essayez smcp seule, c2sc seule, puis les deux.",
  "Begin with three: h.sc, o.sc and n.sc. Set them between lowercase letters and compare how dark they are.":
    "Commencez par trois lettres : h.sc, o.sc et n.sc. Placez-les entre des bas de casse et comparez leur gris.",
  "When the weight is right, draw the rest of the alphabet.":
    "Quand la graisse est bonne, dessinez le reste de l’alphabet.",
  "“Generate from glyph names” writes smcp from names such as a.sc. It does not write c2sc from them, so add that rule yourself.":
    "« Générer d’après les noms de glyphes » écrit smcp à partir de noms comme a.sc, mais pas c2sc. Ajoutez cette règle vous-même.",
  "smcp is ready. Add c2sc for the letters A, B and C, using the same small capitals.":
    "smcp est prête. Ajoutez c2sc pour A, B et C, avec les mêmes petites capitales.",
  "A second feature with the tag c2sc. Only the class before “by” is different.":
    "Une seconde fonction, avec la balise c2sc. Seule la classe avant « by » change.",
  "Scaling the capitals and stopping there.": "Réduire les capitales et s’arrêter là.",
  "Forgetting accented letters. A word that is half small capitals looks broken.":
    "Oublier les lettres accentuées. Un mot à moitié en petites capitales paraît cassé.",
  "Punctuation for capitals": "La ponctuation des capitales",
  "Lift hyphens and brackets to the height of capitals.":
    "Montez traits d’union et parenthèses à la hauteur des capitales.",
  "Hyphens, brackets and colons are placed to suit lowercase letters. Next to capitals they hang too low.":
    "Traits d’union, parenthèses et deux-points sont placés pour le bas de casse. À côté des capitales, ils sont trop bas.",
  "The feature case swaps them for raised versions. Many design programs switch it on when somebody chooses All Caps from the menu.":
    "La fonction case les remplace par des versions plus hautes. Beaucoup de logiciels de création l’activent quand on choisit « Tout en capitales » dans le menu.",
  "The raised glyph is usually the same drawing, moved up. That makes this the cheapest feature with a visible effect, and a good one to do first.":
    "Le glyphe surélevé est en général le même dessin, plus haut. C’est la fonction la moins coûteuse pour un effet visible : un bon début.",
  "Watch the hyphen and the brackets.": "Regardez le trait d’union et les parenthèses.",
  "Set punctuation between capitals and look at the heights.":
    "Composez de la ponctuation entre des capitales et regardez les hauteurs.",
  "Create hyphen.case with the hyphen as a component, and move the component up until it sits in the middle of the H. Do the same for the brackets.":
    "Créez hyphen.case avec le trait d’union comme composant, et montez-le jusqu’au milieu du H. Faites de même pour les parenthèses.",
  "Add the colon to this feature. Its raised form is colon.case.":
    "Ajoutez le deux-points à cette fonction. Sa forme surélevée est colon.case.",
  "One more rule, or one more glyph in a class on each side.":
    "Une règle de plus, ou un glyphe de plus dans chaque classe.",
  "Raising the comma and the full stop. They stay on the baseline.":
    "Monter la virgule et le point. Ils restent sur la ligne de base.",
  "Stylistic sets": "Jeux stylistiques",
  "Package a group of alternates, and give the group a name.":
    "Réunissez des variantes, et donnez un nom au groupe.",
  "A stylistic set is a group of alternates that belong together. There are twenty, ss01 to ss20, and you decide what each one means.":
    "Un jeu stylistique réunit des variantes qui vont ensemble. Il y en a vingt, de ss01 à ss20, et vous décidez du sens de chacun.",
  "Give one set one idea: “simpler a and y”, or “letters that cannot be confused”. A set with six unrelated changes is hard to use.":
    "Une idée par jeu : « a et y plus simples », ou « lettres qu’on ne confond pas ». Un jeu de six changements sans rapport est difficile à utiliser.",
  "A tag such as ss01 tells the reader nothing. With featureNames you can write a name into the font, and programs that support it show that name in the menu.":
    "Une balise comme ss01 ne dit rien au lecteur. Avec featureNames, vous écrivez un nom dans la police, et les logiciels qui le permettent l’affichent dans le menu.",
  "For choices about a single letter there are the character variants, cv01 to cv99. One letter, one tag.":
    "Pour choisir la forme d’une seule lettre, il y a les variantes de caractère, de cv01 à cv99. Une lettre, une balise.",
  "The name inside the feature is what a menu can show instead of “Set 1”.":
    "Le nom placé dans la fonction est ce qu’un menu peut afficher au lieu de « Jeu 1 ».",
  "Pick the letter in your font that you argued with yourself about. Its second version is your first alternate.":
    "Prenez la lettre qui vous a fait hésiter. Sa seconde version est votre première variante.",
  "Add the code, with a name in plain words. If you press “Generate from glyph names” later, keep a named set out of the generated part, or it will be there twice.":
    "Ajoutez le code, avec un nom en mots simples. Si vous cliquez ensuite sur « Générer d’après les noms de glyphes », gardez le jeu nommé hors de la partie générée, sinon il y sera deux fois.",
  "Check the set in words.": "Vérifiez le jeu dans des mots.",
  "Make ss02 with the name “Clear I and l”. It swaps I and l for I.ss02 and l.ss02.":
    "Créez ss02 avec le nom « Clear I and l ». Il remplace I et l par I.ss02 et l.ss02.",
  "The name line goes inside featureNames. The rule goes after it, still inside the feature.":
    "La ligne du nom va dans featureNames. La règle vient après, toujours dans la fonction.",
  "Changing what ss01 means in an update. Documents that use it will change with it.":
    "Changer le sens de ss01 dans une mise à jour. Les documents qui l’utilisent changeront aussi.",
  "Swashes and a choice of alternates": "Lettres ornées et choix de variantes",
  "Offer several versions of one letter behind a single tag.":
    "Proposez plusieurs versions d’une lettre derrière une seule balise.",
  "So far every rule had one answer. “sub A from [A.alt A.swsh];” gives a list, and the reader picks. Number 1 is the first in the list, number 2 the second.":
    "Jusqu’ici, chaque règle avait une réponse. « sub A from [A.alt A.swsh]; » donne une liste, et le lecteur choisit. Le numéro 1 est le premier de la liste, le 2 le deuxième.",
  "The tag salt, stylistic alternates, is the usual home for such a list. Swash letters with long strokes go in swsh.":
    "La balise salt, variantes stylistiques, accueille d’habitude cette liste. Les lettres ornées à longs traits vont dans swsh.",
  "Not every program can show a choice. Many only offer the first one, so put the best alternate first. If an alternate matters, give it a stylistic set as well.":
    "Tous les logiciels ne montrent pas le choix. Beaucoup ne proposent que le premier : placez la meilleure variante en tête. Si une variante compte, donnez-lui aussi un jeu stylistique.",
  "Press salt again and again. It steps through the list and then switches off.":
    "Cliquez plusieurs fois sur salt. La liste défile, puis la fonction se désactive.",
  "Collect the capitals that open words in your font. These are the best places for a swash.":
    "Relevez les capitales qui ouvrent des mots dans votre police. Ce sont les meilleures places pour une lettre ornée.",
  "Create the swash with the suffix .swsh, and check that its long stroke does not cross the letter before it.":
    "Créez la lettre ornée avec le suffixe .swsh, et vérifiez que son long trait ne croise pas la lettre précédente.",
  "Put the swash first and the round A second.":
    "Mettez la lettre ornée en premier et le A rond en second.",
  "The order in the square brackets is the order of the choices.":
    "L’ordre entre crochets est celui des choix.",
  "Hiding the best alternate at the end of a long list.":
    "Cacher la meilleure variante au bout d’une longue liste.",
  "Figures": "Chiffres",
  "Old-style, lining and tabular": "Elzéviriens, alignés, tabulaires",
  "Give each kind of text the figures it needs.":
    "Donnez à chaque texte les chiffres qu’il lui faut.",
  "Figures differ in two ways. Height: lining figures are as tall as capitals, and old-style figures rise and fall like lowercase. Width: proportional figures are as wide as they need to be, and tabular figures all have one width.":
    "Les chiffres diffèrent de deux façons. Hauteur : les alignés ont celle des capitales, les elzéviriens montent et descendent comme le bas de casse. Chasse : les proportionnels ont la largeur qu’il leur faut, les tabulaires ont tous la même.",
  "The tags are lnum, onum, pnum and tnum. The kind that your font shows by itself needs no glyphs with a suffix. You only draw the others.":
    "Les balises sont lnum, onum, pnum et tnum. Les chiffres que votre police montre par défaut n’ont pas besoin de suffixe. Vous ne dessinez que les autres.",
  "Tabular figures exist for columns. Every one must have exactly the same width, including the narrow 1, which often gets a foot to fill its space.":
    "Les chiffres tabulaires servent aux colonnes. Tous ont exactement la même chasse, même le 1, étroit, à qui l’on donne souvent un pied pour remplir l’espace.",
  "If a font has both choices, a reader may want old-style and tabular at once. That is a fourth set of glyphs. Decide early whether you will draw it.":
    "Si une police offre les deux choix, on peut vouloir des chiffres elzéviriens et tabulaires à la fois. C’est un quatrième jeu de glyphes. Décidez tôt si vous le dessinez.",
  "Switch tnum on and compare the space around the 1. Then try onum.":
    "Activez tnum et comparez le blanc autour du 1. Essayez ensuite onum.",
  "Look at the figures you have. Are they as tall as the capitals, and do they share one width?":
    "Regardez vos chiffres. Ont-ils la hauteur des capitales, et la même chasse ?",
  "Draw the missing kind, with the suffix .osf, .lf, .tf or .prop. The app knows these four.":
    "Dessinez ceux qui manquent, avec le suffixe .osf, .lf, .tf ou .prop. L’application connaît ces quatre-là.",
  "Set two rows of tabular figures and check that they line up.":
    "Composez deux lignes de chiffres tabulaires et vérifiez qu’ils s’alignent.",
  "Write tnum for one, two and three. Afterwards all three must be 560 units wide.":
    "Écrivez tnum pour one, two et three. Les trois doivent avoir ensuite une chasse de 560 unités.",
  "The tabular glyphs end in .tf and are already 560 wide.":
    "Les glyphes tabulaires finissent par .tf et ont déjà une chasse de 560.",
  "One tabular figure that is a few units wider. The columns drift, and nobody can see why.":
    "Un chiffre tabulaire plus large de quelques unités. Les colonnes dérivent et personne ne voit pourquoi.",
  "Kerning tabular figures. That destroys the column.":
    "Créner les chiffres tabulaires. Cela détruit la colonne.",
  "Turn 13/24 into a real fraction, whatever the numbers are.":
    "Faites de 13/24 une vraie fraction, quels que soient les nombres.",
  "You cannot draw every fraction. Draw ten small raised figures, ten small low figures and a slanted bar, and let three lookups build any fraction from them.":
    "On ne peut pas dessiner toutes les fractions. Dessinez dix petits chiffres en haut, dix en bas et une barre oblique, et laissez trois lookups construire n’importe laquelle.",
  "Step one swaps the slash for the fraction bar. Step two makes every figure a numerator. Step three walks through the text again: a figure that follows the bar, or follows another denominator, becomes a denominator.":
    "D’abord, la barre oblique devient barre de fraction. Ensuite, chaque chiffre devient numérateur. Enfin, un nouveau parcours : un chiffre qui suit la barre ou un autre dénominateur devient dénominateur.",
  "The small mark ' in the third step means “change this one”. The glyphs without it are only looked at. You will use this mark in every rule that depends on its surroundings.":
    "Dans la troisième étape, le petit signe ' veut dire « changer celui-ci ». Les glyphes sans ce signe sont seulement observés. Vous l’utiliserez dans toute règle qui dépend du contexte.",
  "Small figures need a heavier stroke than scaled ones, or the fraction looks pale beside the text.":
    "Les petits chiffres demandent un trait plus épais qu’une simple réduction, sinon la fraction paraît pâle à côté du texte.",
  "Type any fraction, such as 355/113.": "Saisissez une fraction, par exemple 355/113.",
  "Draw the numerators first, with the suffix .numr. The denominators are usually the same drawings, moved down to the baseline, so use components.":
    "Dessinez d’abord les numérateurs, avec le suffixe .numr. Les dénominateurs sont en général les mêmes dessins, descendus sur la ligne de base : utilisez des composants.",
  "The bar has negative space on both sides, so that it tucks under one figure and over the other.":
    "La barre a des approches négatives des deux côtés, pour passer sous un chiffre et au-dessus de l’autre.",
  "The generator writes a plain frac only from glyphs named .frac. For this version, add the code from the example.":
    "Le générateur n’écrit qu’une fonction frac simple, à partir de glyphes nommés .frac. Pour cette version, ajoutez le code de l’exemple.",
  "The last lookup only changes the first figure after the bar, so 1/24 goes wrong. Repair it.":
    "Le dernier lookup ne change que le premier chiffre après la barre : 1/24 est donc faux. Corrigez-le.",
  "A figure is a denominator after the bar, and also after another denominator. Put both in one class.":
    "Un chiffre est dénominateur après la barre, et aussi après un autre dénominateur. Mettez les deux dans une classe.",
  "Leaving frac on for a whole paragraph. It turns every figure into a numerator, so people should select only the fraction.":
    "Laisser frac active sur tout un paragraphe. Elle change tous les chiffres en numérateurs : on ne sélectionne que la fraction.",
  "Superiors, inferiors and ordinals": "Supérieurs, inférieurs et ordinaux",
  "Set footnotes, formulas and 1ª properly.":
    "Composez correctement appels de note, formules et 1ª.",
  "sups gives raised small figures for footnotes and powers. subs gives lowered ones for formulas such as H₂O.":
    "sups donne de petits chiffres supérieurs pour les appels de note et les puissances. subs donne des inférieurs pour les formules, comme H₂O.",
  "They are cousins of the fraction figures. Often the drawings are the same and only the height differs, so one set of outlines can serve all four.":
    "Ils sont cousins des chiffres de fraction. Souvent, le dessin est le même et seule la hauteur change : un seul jeu de contours peut servir aux quatre.",
  "ordn is for ordinals, like 1ª and 2º in Spanish, Portuguese and Italian. It should only act on a letter that follows a figure, which makes it a rule with surroundings.":
    "ordn sert aux ordinaux, comme 1ª et 2º en espagnol, portugais et italien. Elle ne doit agir que sur une lettre qui suit un chiffre : c’est donc une règle contextuelle.",
  "The a after the figure changes. The a in “casa” does not.":
    "Le a après le chiffre change. Celui de « casa » non.",
  "Make the superior figures with the suffix .sups, and .subs for the inferiors, using components of one small set.":
    "Créez les chiffres supérieurs avec le suffixe .sups et les inférieurs avec .subs, à partir de composants d’un seul petit jeu.",
  "Check a footnote number right after a word and right after a full stop.":
    "Vérifiez un appel de note juste après un mot et juste après un point.",
  "Write subs for zero, one and two. Their inferior forms end in .subs.":
    "Écrivez subs pour zero, one et two. Leurs formes inférieures finissent par .subs.",
  "Start from the empty page: feature subs { … } subs; with one rule inside.":
    "Partez de la page vide : feature subs { … } subs; avec une règle à l’intérieur.",
  "Superiors so small that they disappear at reading size.":
    "Des chiffres supérieurs si petits qu’ils disparaissent en corps de texte.",
  "Slashed zero": "Zéro barré",
  "Keep the zero apart from the O.": "Distinguez le zéro du O.",
  "In codes and passwords, 0 and O must not be confused. The feature zero swaps the plain zero for one with a slash or a dot.":
    "Dans les codes et les mots de passe, 0 et O ne doivent pas se confondre. La fonction zero remplace le zéro ordinaire par un zéro barré ou pointé.",
  "If the font has several kinds of zero, each needs its own slashed form: zero.tf, zero.osf and so on. Otherwise the slash vanishes when the reader also switches tabular figures on.":
    "Si la police a plusieurs sortes de zéro, chacune a besoin de sa forme barrée : zero.tf, zero.osf, etc. Sinon la barre disparaît quand le lecteur active aussi les chiffres tabulaires.",
  "Switch zero off, and try to tell the two shapes apart.":
    "Désactivez zero et essayez de distinguer les deux formes.",
  "Compare your O and zero side by side before anything else. The zero should be narrower.":
    "Comparez d’abord votre O et votre zéro côte à côte. Le zéro doit être plus étroit.",
  "Create zero.zero. Keep the slash inside the counter, and thinner than the outline.":
    "Créez zero.zero. Gardez la barre dans la contreforme, plus fine que le contour.",
  "This code is meant to give a slashed zero, also when old-style figures are on. The order is wrong: onum runs first and takes the zero away. Move zero before onum.":
    "Ce code devrait donner un zéro barré même avec les chiffres elzéviriens. L’ordre est faux : onum passe d’abord et prend le zéro. Placez zero avant onum.",
  "Cut the whole zero feature and paste it above onum.":
    "Coupez toute la fonction zero et collez-la au-dessus d’onum.",
  "A slash so heavy that the zero turns into an 8 at small sizes.":
    "Une barre si épaisse que le zéro devient un 8 aux petits corps.",
  "Rules that look around": "Des règles qui regardent autour d’elles",
  "Contextual alternates": "Variantes contextuelles",
  "Change a glyph only when its neighbours call for it.":
    "Ne changez un glyphe que si ses voisins le demandent.",
  "A colon between two figures, as in 10:30, sits too low. Between words it is fine. The rule has to see what stands on either side.":
    "Entre deux chiffres, comme dans 10:30, le deux-points est trop bas. Entre des mots, il est bien placé. La règle doit voir ce qu’il y a de chaque côté.",
  "Write the whole situation, and put a ' after the glyph that should change: sub @FIGURES colon' @FIGURES by colon.case; Everything without the mark is only context.":
    "Écrivez toute la situation et mettez un ' après le glyphe à changer : sub @FIGURES colon' @FIGURES by colon.case; Tout ce qui n’a pas ce signe n’est que contexte.",
  "The usual tag is calt, contextual alternates. It is on from the start, so its rules must improve every text and surprise nobody.":
    "La balise habituelle est calt, variantes contextuelles. Elle est active d’office : ses règles doivent améliorer tous les textes sans surprendre personne.",
  "Scripts that imitate handwriting use the same idea to rotate between several versions of a letter, and to connect letters well.":
    "Les scriptes utilisent la même idée pour alterner plusieurs versions d’une lettre et bien relier les lettres.",
  "Only the colon between the figures moves up.":
    "Seul le deux-points entre les chiffres monte.",
  "Look for a pair in your own font that only goes wrong in certain company.":
    "Cherchez dans votre police une paire qui ne pose problème que dans certains contextes.",
  "First write the situation as a sentence, such as “a hyphen between two capitals goes up”. Then translate it into a rule.":
    "Écrivez d’abord la situation comme une phrase : « un trait d’union entre deux capitales monte ». Traduisez-la ensuite en règle.",
  "Test the situations where nothing should happen, too.":
    "Testez aussi les situations où rien ne doit se passer.",
  "A hyphen between two capitals becomes hyphen.case. In “a-b” and “A-b” it stays as it is.":
    "Entre deux capitales, le trait d’union devient hyphen.case. Dans « a-b » et « A-b », il ne change pas.",
  "Put @CAPITALS on both sides of the hyphen, and mark the hyphen with '.":
    "Mettez @CAPITALS des deux côtés du trait d’union, et marquez-le d’un '.",
  "Forgetting the ' mark. The rule then means something else, or does not compile.":
    "Oublier le signe '. La règle a alors un autre sens, ou ne se compile pas.",
  "Putting a matter of taste in calt. It is on for everybody.":
    "Mettre une affaire de goût dans calt. Elle est active pour tout le monde.",
  "Exceptions, and the ends of words": "Exceptions et fins de mot",
  "Say where a rule should not act.": "Dites où une règle ne doit pas agir.",
  "Some letters get a long final stroke at the end of a word. There is no rule for “end of word”. You say the opposite: not when another letter follows.":
    "Certaines lettres reçoivent un long trait final en fin de mot. Il n’existe pas de règle « fin de mot ». On dit l’inverse : pas quand une autre lettre suit.",
  "“ignore sub n' @LETTERS;” means: if a letter follows this n, leave it alone. The rule after it handles every other n.":
    "« ignore sub n' @LETTERS; » veut dire : si une lettre suit ce n, n’y touche pas. La règle suivante traite tous les autres n.",
  "Exceptions come first. In a lookup the first match wins, so an exception that stands below the rule is never reached.":
    "Les exceptions viennent d’abord. Dans un lookup, la première correspondance gagne : une exception placée sous la règle n’est jamais atteinte.",
  "Class @LETTERS has to be complete. An é that is missing from it counts as the end of a word.":
    "La classe @LETTERS doit être complète. Un é qui y manque compte comme une fin de mot.",
  "The n and e at the ends of words change. Add a letter to one of them.":
    "Le n et le e en fin de mot changent. Ajoutez une lettre à l’un d’eux.",
  "Try a long final stroke on the last letter of a few words.":
    "Essayez un long trait final sur la dernière lettre de quelques mots.",
  "If the effect is decorative, do not use calt. Put it in swsh or in a stylistic set, where it waits until somebody asks. The tag fina is meant for joined scripts such as Arabic.":
    "Si l’effet est décoratif, n’utilisez pas calt. Mettez-le dans swsh ou dans un jeu stylistique, où il attend qu’on le demande. La balise fina est destinée aux écritures liées, comme l’arabe.",
  "Check a comma, a full stop and an apostrophe after the letter.":
    "Vérifiez une virgule, un point et une apostrophe après la lettre.",
  "A at the start of a word becomes A.swsh. An A that follows any letter stays plain. Put the rule in the swsh feature.":
    "En début de mot, A devient A.swsh. Un A qui suit une lettre reste ordinaire. Placez la règle dans la fonction swsh.",
  "Add one ignore line above the rule. This time the letter stands before the A.":
    "Ajoutez une ligne ignore au-dessus de la règle. Cette fois, la lettre est avant le A.",
  "Writing the exception below the rule.": "Écrire l’exception sous la règle.",
  "Languages and accents": "Langues et accents",
  "Forms for one language": "Des formes propres à une langue",
  "Show each reader the shape their language expects.":
    "Montrez à chaque lecteur la forme que sa langue attend.",
  "Some languages share a character but not its shape. Romanian wants a comma under the s, and older Romanian texts use the character that carries a cedilla. The feature locl can draw the comma for Romanian readers and keep the cedilla for Turkish ones.":
    "Certaines langues partagent un caractère, mais pas sa forme. Le roumain veut une virgule sous le s, et d’anciens textes roumains utilisent le caractère à cédille. La fonction locl peut montrer la virgule en roumain et garder la cédille en turc.",
  "Rules can be tied to a language. First announce it at the very top with languagesystem, then write script and language inside the feature, above the rules.":
    "Une règle peut dépendre d’une langue. Annoncez-la d’abord tout en haut avec languagesystem, puis écrivez script et language dans la fonction, au-dessus des règles.",
  "Language tags have three letters, such as ROM, TRK, NLD and PLK. They are not the two-letter codes used on the web.":
    "Les balises de langue ont trois lettres, comme ROM, TRK, NLD et PLK. Ce ne sont pas les codes de deux lettres du web.",
  "locl is on from the start, but it only acts when the text is marked as that language. In a web page that is the lang attribute.":
    "locl est active d’office, mais n’agit que si le texte est marqué dans cette langue. Dans une page web, c’est l’attribut lang.",
  "The text is marked as Romanian here. Change the language to None and the cedilla comes back.":
    "Ici, le texte est marqué comme roumain. Choisissez « aucune » langue et la cédille revient.",
  "List the languages you want to support, and look up which of them need their own shapes. Romanian, Turkish, Dutch, Catalan and Polish are common cases.":
    "Listez les langues que vous voulez couvrir, et cherchez lesquelles demandent leurs propres formes. Le roumain, le turc, le néerlandais, le catalan et le polonais sont des cas courants.",
  "In the Text panel, choose the language under Text shaping options to see its forms in the editor.":
    "Dans le panneau Texte, choisissez la langue sous « Mise en forme du texte » pour voir ses formes dans l’éditeur.",
  "Keep every languagesystem line at the very top of the code. This course puts them there for you when it adds code to your font.":
    "Gardez toutes les lignes languagesystem en haut du code. Ce cours les y place pour vous quand il ajoute du code à votre police.",
  "In Turkish the dot of the i carries meaning, so “fi” must not become a ligature that swallows it. In Turkish text, swap i for i.loclTRK. The ligature rule then no longer fits.":
    "En turc, le point du i a un sens : « fi » ne doit pas devenir une ligature qui l’avale. Dans un texte turc, remplacez i par i.loclTRK. La règle de ligature ne s’applique alors plus.",
  "One ordinary rule, under the line “language TRK;”.":
    "Une règle ordinaire, sous la ligne « language TRK; ».",
  "Writing language TR or RO instead of TRK and ROM.":
    "Écrire language TR ou RO au lieu de TRK et ROM.",
  "Testing without setting the language, and deciding that the feature is broken.":
    "Tester sans choisir la langue, et croire que la fonction est cassée.",
  "Prepare glyphs for accents": "Préparer les glyphes aux accents",
  "Take the dot off the i before an accent lands on it.":
    "Retirez le point du i avant qu’un accent s’y pose.",
  "ccmp, glyph composition, runs early and is always on. It gets the glyphs ready for everything that follows.":
    "ccmp, composition de glyphes, passe tôt et reste toujours active. Elle prépare les glyphes pour la suite.",
  "Its most common job in Latin: an i or a j that is followed by an accent loses its dot.":
    "Son rôle le plus courant en latin : un i ou un j suivi d’un accent perd son point.",
  "It can also take a glyph apart. “sub eacute by e acutecomb;” turns one glyph into two, so that the accent can be handled by itself.":
    "Elle peut aussi décomposer un glyphe. « sub eacute by e acutecomb; » en fait deux à partir d’un, pour traiter l’accent à part.",
  "Put ccmp near the top of your code, because other features build on its result.":
    "Placez ccmp en haut du code, car d’autres fonctions s’appuient sur son résultat.",
  "The text has an i with a loose acute after it. The accent itself is placed in the next lesson.":
    "Le texte contient un i suivi d’un accent aigu séparé. L’accent lui-même sera placé dans la leçon suivante.",
  "Make sure your font has dotlessi and dotlessj. Build the i and j from them, with the dot as a separate component.":
    "Vérifiez que votre police a dotlessi et dotlessj. Construisez-en le i et le j, avec le point comme composant à part.",
  "Create the accents as combining marks: acutecomb, gravecomb, dieresiscomb and so on.":
    "Créez les accents comme signes combinants : acutecomb, gravecomb, dieresiscomb, etc.",
  "Take eacute apart into an e and a separate acutecomb.":
    "Décomposez eacute en un e et un acutecomb séparé.",
  "This is a ligature rule the other way round: one glyph before “by”, two after it.":
    "C’est une règle de ligature à l’envers : un glyphe avant « by », deux après.",
  "An accent that collides with the dot of the i.":
    "Un accent qui heurte le point du i.",
  "Place accents with anchors": "Placer les accents avec des ancres",
  "Let one accent fit every letter.":
    "Faites convenir un seul accent à toutes les lettres.",
  "An accent must sit in a different place on every letter. Instead of drawing each combination, you give each letter an anchor, which is a point that says “accents attach here”, and give the accent a matching point.":
    "Un accent se place différemment sur chaque lettre. Au lieu de dessiner chaque combinaison, donnez à la lettre une ancre, un point qui dit « l’accent s’attache ici », et à l’accent un point qui lui correspond.",
  "The font then lays one point on the other. The feature is called mark, and it is always on. Its companion mkmk stacks one accent on another.":
    "La police superpose les deux points. Cette fonction s’appelle mark, et elle est toujours active. Sa compagne mkmk empile un accent sur un autre.",
  "In this app you rarely write that code. Name the anchor top on the letter and _top on the accent, with the underscore, and the app makes the feature from the anchors.":
    "Dans cette application, on écrit rarement ce code. Nommez l’ancre top sur la lettre et _top sur l’accent, avec le tiret bas, et l’application crée la fonction à partir des ancres.",
  "Reading the code once still helps you to understand what the anchors do. In the example, the numbers are the coordinates of the points.":
    "Lire ce code une fois aide quand même à comprendre ce que font les ancres. Dans l’exemple, les nombres sont les coordonnées des points.",
  "Change the numbers behind “base e” and watch the accent travel.":
    "Changez les nombres après « base e » et regardez l’accent se déplacer.",
  "Open the letter e, add an anchor named top above it, at the height where accents begin.":
    "Ouvrez la lettre e et ajoutez au-dessus une ancre nommée top, à la hauteur où commencent les accents.",
  "Open acutecomb and add an anchor named _top at the foot of the accent.":
    "Ouvrez acutecomb et ajoutez une ancre nommée _top au pied de l’accent.",
  "Set the letter with the accent. It moves into place at once, without any code.":
    "Composez la lettre avec l’accent. Il se place aussitôt, sans code.",
  "Give the capital E an anchor, so that the accent stands above it. The point is 290 across and 760 up.":
    "Donnez une ancre au E capitale, pour que l’accent se place au-dessus. Le point est à 290 en largeur et 760 en hauteur.",
  "Copy the line for e, and change the letter and the two numbers.":
    "Copiez la ligne du e, puis changez la lettre et les deux nombres.",
  "Naming the anchor of the accent top, without the underscore.":
    "Nommer top l’ancre de l’accent, sans le tiret bas.",
  "Accents at slightly different heights on every letter. Use one height for the whole lowercase.":
    "Des accents à des hauteurs un peu différentes selon les lettres. Gardez une seule hauteur pour tout le bas de casse.",
  "Moving glyphs": "Déplacer des glyphes",
  "Kerning, seen from inside": "Le crénage, vu de l’intérieur",
  "Understand what the Kerning Tool writes for you.":
    "Comprenez ce que l’outil Crénage écrit pour vous.",
  "Kerning is a feature like the others. A rule names two glyphs and an amount: “pos A V -80;” makes the A 80 units narrower when a V follows.":
    "Le crénage est une fonction comme les autres. Une règle nomme deux glyphes et une valeur : « pos A V -80; » resserre le A de 80 unités quand un V suit.",
  "Letters with the same side share their kerning. With classes, one rule covers A, Á, À and Â against V, W and Y.":
    "Les lettres de même côté partagent leur crénage. Avec des classes, une règle couvre A, Á, À et Â contre V, W et Y.",
  "Use the Kerning Tool for this, not code. It shows what you are doing, and it handles groups and several weights. The app writes the feature when the font is exported.":
    "Utilisez pour cela l’outil Crénage, pas le code. Il montre ce que vous faites, et gère les groupes et plusieurs graisses. L’application écrit la fonction à l’export.",
  "An exception for a single pair comes before the rule for its group. The tool also does that for you.":
    "L’exception d’une seule paire vient avant la règle de son groupe. L’outil s’en charge aussi.",
  "Change -80 to -200, then to 0.": "Remplacez -80 par -200, puis par 0.",
  "Finish the spacing first. Kerning only repairs what spacing cannot solve.":
    "Finissez d’abord l’espacement. Le crénage ne répare que ce que l’espacement ne peut pas régler.",
  "Set the classic problem pairs and choose the Kerning Tool in the toolbar.":
    "Composez les paires difficiles classiques et choisissez l’outil Crénage dans la barre d’outils.",
  "Do not also write a kern feature by hand in the same font. Two sources for one thing are hard to keep apart.":
    "N’écrivez pas en plus une fonction kern à la main dans la même police. Deux sources pour une même chose sont difficiles à démêler.",
  "Bring T closer to a, e and o by 60 units, with one rule and a class.":
    "Rapprochez le T de a, e et o de 60 unités, avec une règle et une classe.",
  "pos, the first glyph, the class in square brackets, the amount, a semicolon.":
    "pos, le premier glyphe, la classe entre crochets, la valeur, un point-virgule.",
  "Kerning before the sidebearings are finished.":
    "Créner avant d’avoir fini les approches.",
  "Space between capitals": "L’espacement des capitales",
  "Open up words in capitals with a single rule.":
    "Aérez les mots en capitales avec une seule règle.",
  "Capitals are spaced to stand in front of lowercase. In a word that is all capitals they look cramped. cpsp adds a little space around each.":
    "Les capitales sont espacées pour précéder le bas de casse. Dans un mot tout en capitales, elles paraissent serrées. cpsp ajoute un peu de blanc autour de chacune.",
  "A full positioning rule has four numbers in angle brackets: move right, move up, add width, add height. “<10 0 20 0>” moves the glyph 10 to the right and makes it 20 wider, so both sides gain 10.":
    "Une règle de positionnement complète a quatre nombres entre chevrons : vers la droite, vers le haut, chasse, hauteur. « <10 0 20 0> » décale le glyphe de 10 à droite et élargit sa chasse de 20 : chaque côté gagne 10.",
  "Like case, it is off from the start, and only a few programs switch it on by themselves. It is a small courtesy to the people who set titles.":
    "Comme case, elle est inactive au départ, et peu de logiciels l’activent d’eux-mêmes. C’est une petite attention pour ceux qui composent des titres.",
  "Exaggerate: try <60 0 120 0>.": "Exagérez : essayez <60 0 120 0>.",
  "Set a word in capitals at the size of a title and decide how much air it needs. One or two hundredths of the em is a good start.":
    "Composez un mot en capitales au corps d’un titre et décidez combien d’air il lui faut. Un ou deux centièmes de cadratin sont un bon début.",
  "Test it together with case and kern, since titles use all three.":
    "Testez-la avec case et kern, puisque les titres utilisent les trois.",
  "Add 15 units on each side of A, B and C.":
    "Ajoutez 15 unités de chaque côté de A, B et C.",
  "Moving by 15 opens the left side. The width has to grow by both sides together.":
    "Un décalage de 15 ouvre le côté gauche. La chasse doit grandir de la somme des deux côtés.",
  "Widening without moving. All the new space then lands on the right.":
    "Élargir sans décaler. Tout le blanc ajouté se retrouve à droite.",
  "Plan, test and release": "Prévoir, tester, publier",
  "Choose what your font needs": "Choisir ce qu’il faut à votre police",
  "Pick a short list of features you can finish.":
    "Choisissez une courte liste de fonctions que vous pouvez finir.",
  "Every feature is a promise. It has to work for every letter, in every weight, with every accent, for as long as people use the font.":
    "Chaque fonction est une promesse. Elle doit marcher pour chaque lettre, chaque graisse, chaque accent, aussi longtemps qu’on utilise la police.",
  "For a first text font: kerning, accents with anchors, and the ligatures that repair collisions. Then case, tabular figures and fractions, if the text calls for them.":
    "Pour une première police de texte : le crénage, les accents avec ancres, et les ligatures qui réparent des collisions. Ensuite case, les chiffres tabulaires et les fractions, si le texte en demande.",
  "For a display font: a stylistic set or two and some swashes will do more than small capitals.":
    "Pour une police de titrage, un ou deux jeux stylistiques et quelques lettres ornées serviront plus que des petites capitales.",
  "Three features that always work beat fifteen that work in the regular weight.":
    "Trois fonctions qui marchent toujours valent mieux que quinze qui ne marchent qu’en romain.",
  "A sensible starter: one repair, one help for capitals, one choice. Try each of them.":
    "Un bon départ : une réparation, une aide pour les capitales, un choix. Essayez les trois.",
  "Write down who will use the font, and for what. Then walk through the reference and mark at most five features.":
    "Écrivez qui utilisera la police, et pour quoi. Parcourez ensuite la référence et marquez cinq fonctions au plus.",
  "See what your glyph names already promise.":
    "Voyez ce que vos noms de glyphes promettent déjà.",
  "You are finishing a small text font for invoices. Which feature comes first?":
    "Vous finissez une petite police de texte pour des factures. Quelle fonction vient en premier ?",
  "Tabular figures": "Chiffres tabulaires",
  "Yes. Invoices are columns of numbers, and the numbers have to line up.":
    "Oui. Une facture est faite de colonnes de nombres, et ils doivent s’aligner.",
  "Swash capitals": "Capitales ornées",
  "Beautiful on a wine label. On an invoice nobody will look for them.":
    "Superbes sur une étiquette de vin. Sur une facture, personne ne les cherchera.",
  "Ornamental ligatures": "Ligatures ornementales",
  "They decorate headlines. An invoice needs clear figures.":
    "Elles décorent les titres. Une facture demande des chiffres clairs.",
  "Starting small capitals a week before the release.":
    "Commencer les petites capitales une semaine avant la publication.",
  "Put features in the right order": "Mettre les fonctions dans le bon ordre",
  "Stop features from getting in each other's way.":
    "Empêchez les fonctions de se gêner.",
  "Lookups run from the top of the code to the bottom, whichever features are on. So the order of the features in your code is a design decision.":
    "Les lookups s’exécutent du haut vers le bas du code, quelles que soient les fonctions actives. L’ordre des fonctions est donc un choix de conception.",
  "Here is the classic trap. If liga stands above smcp, “fi” becomes a ligature first. The small capitals then find no f and no i, and one lowercase ligature is left standing among them.":
    "Le piège classique : si liga est au-dessus de smcp, « fi » devient d’abord une ligature. Les petites capitales ne trouvent plus ni f ni i, et une ligature en bas de casse reste au milieu d’elles.",
  "An order that works for most Latin fonts: ccmp, locl, then small capitals and case, then figures and fractions, then contextual alternates, then stylistic sets, and ligatures last.":
    "Un ordre qui convient à la plupart des polices latines : ccmp, locl, petites capitales et case, chiffres et fractions, variantes contextuelles, jeux stylistiques, et les ligatures en dernier.",
  "If a combination still fails, look at the glyph names at each step. A rule can only change the glyph it names.":
    "Si une combinaison échoue encore, regardez les noms de glyphes à chaque étape. Une règle ne change que le glyphe qu’elle nomme.",
  "Both features are on, and the word breaks. Move smcp above liga and it heals.":
    "Les deux fonctions sont actives et le mot se casse. Placez smcp au-dessus de liga, et il se répare.",
  "Open your code and read only the feature names, from top to bottom.":
    "Ouvrez votre code et lisez seulement les noms des fonctions, de haut en bas.",
  "The generated part always comes last, and puts liga before the small capitals. If your font has both, write those two by hand above it, small capitals first.":
    "La partie générée vient toujours en dernier et place liga avant les petites capitales. Si votre police a les deux, écrivez-les à la main au-dessus, petites capitales d’abord.",
  "Use the Shaping debugger to see which lookup took a glyph away.":
    "Servez-vous du Débogueur OpenType pour voir quel lookup a pris un glyphe.",
  "With ss01 on, the a should become a.ss01. With small capitals on as well, small capitals should win. Change the order.":
    "Avec ss01, le a doit devenir a.ss01. Si les petites capitales sont aussi actives, elles doivent l’emporter. Changez l’ordre.",
  "The feature that should win has to reach the a first.":
    "La fonction qui doit l’emporter doit atteindre le a la première.",
  "Testing each feature alone, and never two together.":
    "Tester chaque fonction seule, jamais deux ensemble.",
  "Test features where people use them": "Tester là où l’on s’en sert",
  "Check the finished font outside the editor.":
    "Vérifiez la police finie hors de l’éditeur.",
  "The editor shapes text the way browsers do. Still, export the font and try it in at least one browser and one design program, because menus differ and some features cannot be reached everywhere.":
    "L’éditeur met le texte en forme comme les navigateurs. Exportez quand même la police et essayez-la dans au moins un navigateur et un logiciel de création : les menus diffèrent, et certaines fonctions ne sont pas accessibles partout.",
  'On the web there are readable properties for the common features, such as font-variant-caps: small-caps and font-variant-numeric: tabular-nums. For stylistic sets, font-feature-settings: "ss01" 1 works with any tag.':
    'Sur le web, des propriétés lisibles existent pour les fonctions courantes, comme font-variant-caps: small-caps et font-variant-numeric: tabular-nums. Pour les jeux stylistiques, font-feature-settings: "ss01" 1 marche avec toutes les balises.',
  'Setting font-feature-settings replaces the whole list. A second rule with only "ss02" switches the first one off again.':
    'font-feature-settings remplace toute la liste. Une seconde règle qui ne contient que "ss02" désactive donc la première.',
  "Test three things for each feature: it works alone, it works with its likely partners, and it leaves other text alone.":
    "Testez trois choses pour chaque fonction : elle marche seule, avec ses partenaires probables, et elle ne touche pas au reste du texte.",
  "Switch all three on together and look for a letter that got left behind.":
    "Activez les trois ensemble et cherchez une lettre oubliée.",
  "Export the font from the File menu, install it under a test name, and set one page with every feature on it.":
    "Exportez la police depuis le menu Fichier, installez-la sous un nom de test, et composez une page avec toutes les fonctions.",
  "Write a short list for your users: each tag, what it does and one example. A good specimen does this with pictures.":
    "Écrivez une courte liste pour vos utilisateurs : chaque balise, son effet et un exemple. Un bon spécimen le fait en images.",
  "Then go on to the release.": "Passez ensuite à la publication.",
  'A page sets font-feature-settings: "ss01" 1 for the body, and font-feature-settings: "onum" 1 for a table in it. What does the table show?':
    'Une page a font-feature-settings: "ss01" 1 pour le texte, et font-feature-settings: "onum" 1 pour un tableau. Que montre le tableau ?',
  "Old-style figures only": "Seulement les chiffres elzéviriens",
  "Right. The new list replaces the old one. Write both tags to keep both.":
    "Exact. La nouvelle liste remplace l’ancienne. Écrivez les deux balises pour garder les deux.",
  "Both features": "Les deux fonctions",
  "The lists are not added together. The table's own list replaces the one it inherited.":
    "Les listes ne s’additionnent pas. Celle du tableau remplace celle dont il hérite.",
  "The first stylistic set only": "Seulement le premier jeu stylistique",
  "The table has its own setting, and that one wins.":
    "Le tableau a son propre réglage, et c’est lui qui gagne.",
  "Testing an old copy. Programs keep fonts in memory, so change the test name with each export.":
    "Tester une ancienne copie. Les logiciels gardent les polices en mémoire : changez le nom de test à chaque export.",
  "Letters": "Lettres",
  "Joins letters that would collide, such as f and i.":
    "Réunit des lettres qui se heurteraient, comme f et i.",
  "Decorative ligatures that the reader chooses.":
    "Ligatures décoratives, au choix du lecteur.",
  "Historical ligatures": "Ligatures historiques",
  "Ligatures of older printing, for period texts.":
    "Ligatures d’imprimerie ancienne, pour les textes d’époque.",
  "Lowercase letters become small capitals.":
    "Le bas de casse devient petites capitales.",
  "Capitals to small capitals": "Capitales en petites capitales",
  "Capitals become small capitals.": "Les capitales deviennent petites capitales.",
  "Case-sensitive forms": "Formes sensibles à la casse",
  "Raises punctuation to suit capitals.":
    "Monte la ponctuation à la hauteur des capitales.",
  "Stylistic sets, ss01 to ss20": "Jeux stylistiques, ss01 à ss20",
  "A named group of alternates.": "Un groupe de variantes, avec un nom.",
  "Character variants, cv01 to cv99": "Variantes de caractère, cv01 à cv99",
  "Alternates of one single character.": "Variantes d’un seul caractère.",
  "Stylistic alternates": "Variantes stylistiques",
  "One or more alternates to choose from.": "Une ou plusieurs variantes au choix.",
  "Swashes": "Lettres ornées",
  "Letters with long decorative strokes.": "Lettres à longs traits décoratifs.",
  "Titling": "Capitales de titrage",
  "Lighter or finer capitals for very large sizes.":
    "Capitales plus légères ou plus fines pour les très grands corps.",
  "Access all alternates": "Accès à toutes les variantes",
  "Collects every alternate of a glyph, for the glyph palette of a program.":
    "Réunit toutes les variantes d’un glyphe, pour le panneau de glyphes d’un logiciel.",
  "Lining figures": "Chiffres alignés",
  "Figures as tall as the capitals.": "Chiffres à la hauteur des capitales.",
  "Old-style figures": "Chiffres elzéviriens",
  "Figures that rise and fall like lowercase.":
    "Chiffres qui montent et descendent comme le bas de casse.",
  "Figures of one width, for columns.": "Chiffres de même chasse, pour les colonnes.",
  "Proportional figures": "Chiffres proportionnels",
  "Figures with their natural widths.": "Chiffres à leur chasse naturelle.",
  "Builds a fraction from figures and a slash.":
    "Construit une fraction avec des chiffres et une barre oblique.",
  "Numerators": "Numérateurs",
  "The upper figures of a fraction, by themselves.":
    "Les chiffres du haut d’une fraction, seuls.",
  "Denominators": "Dénominateurs",
  "The lower figures of a fraction, by themselves.":
    "Les chiffres du bas d’une fraction, seuls.",
  "Superscript": "Exposants",
  "Small raised figures, for footnotes and powers.":
    "Petits chiffres supérieurs, pour les appels de note et les puissances.",
  "Subscript": "Indices",
  "Small lowered figures, for formulas.":
    "Petits chiffres inférieurs, pour les formules.",
  "Ordinals": "Ordinaux",
  "Raised letters after a figure, as in 1ª.":
    "Lettres supérieures après un chiffre, comme dans 1ª.",
  "A zero that cannot be mistaken for an O.": "Un zéro qu’on ne prend pas pour un O.",
  "Context": "Contexte",
  "Swaps a glyph because of its neighbours.": "Remplace un glyphe selon ses voisins.",
  "Contextual ligatures": "Ligatures contextuelles",
  "Ligatures that only form in certain surroundings.":
    "Ligatures qui ne se forment que dans certains contextes.",
  "Required contextual alternates": "Variantes contextuelles requises",
  "Swaps a design cannot do without. Variable fonts often use it to change a glyph at heavy weights.":
    "Substitutions dont le dessin ne peut se passer. Les polices variables s’en servent souvent pour changer un glyphe dans les fortes graisses.",
  "Required ligatures": "Ligatures requises",
  "Ligatures a script cannot do without.":
    "Ligatures dont une écriture ne peut se passer.",
  "Localised forms": "Formes localisées",
  "The shapes that one language expects.": "Les formes attendues par une langue.",
  "Glyph composition": "Composition de glyphes",
  "Joins or splits glyphs before anything else happens.":
    "Réunit ou décompose des glyphes avant tout le reste.",
  "Mark to base": "Accents sur les lettres",
  "Places accents on letters. The app makes it from anchors.":
    "Place les accents sur les lettres. L’application la crée à partir des ancres.",
  "Mark to mark": "Accents sur les accents",
  "Stacks one accent on another. The app makes it from anchors.":
    "Empile un accent sur un autre. L’application la crée à partir des ancres.",
  "Position": "Positionnement",
  "Kerning": "Crénage",
  "Adjusts the space of certain pairs. Use the Kerning Tool.":
    "Règle le blanc de certaines paires. Utilisez l’outil Crénage.",
  "Capital spacing": "Espacement des capitales",
  "Adds air between capitals.": "Ajoute de l’air entre les capitales.",
  "Joined scripts": "Écritures liées",
  "Initial forms": "Formes initiales",
  "The shape at the start of a word, in scripts such as Arabic.":
    "La forme en début de mot, dans des écritures comme l’arabe.",
  "Medial forms": "Formes médianes",
  "The shape in the middle of a word.": "La forme au milieu d’un mot.",
  "Final forms": "Formes finales",
  "The shape at the end of a word.": "La forme en fin de mot.",
  "Cursive attachment": "Liaison cursive",
  "Connects letters at entry and exit points. The app makes it from anchors.":
    "Relie les lettres par leurs points d’entrée et de sortie. L’application la crée à partir des ancres.",
  "Registered features": "Fonctions enregistrées (en anglais)",
  "The official list of tags and what each one is for.":
    "La liste officielle des balises et leur rôle.",
  "OpenType Feature File Specification":
    "Spécification des fichiers de fonctions OpenType (en anglais)",
  "The complete grammar of the code in this course.":
    "La grammaire complète du code de ce cours.",
  "A friendly, free introduction with many recipes.":
    "Une introduction accueillante et gratuite, avec beaucoup de recettes. En anglais.",
  "A free book that goes much further, also beyond Latin.":
    "Un livre gratuit qui va bien plus loin, aussi au-delà du latin. En anglais.",
  "OpenType fonts guide": "Guide des polices OpenType",
  "How web pages switch features on.": "Comment les pages web activent les fonctions.",
};
