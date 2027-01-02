// Mini tutorials for the Feature Guide: a few short steps per feature.
//
// CONVENTION: the key is the id of the feature's entry in feature-guide-data.js.
// To cover a new feature, add its guide entry there and its steps here; the
// guide page and the in-editor card pick both up. Teach how to use the
// feature. Lessons about drawing belong in the Type Design School.
//
// A tutorial:
//   minutes   rough length
//   goal      what the reader has at the end
//   inEditor  false for a feature that lives on another page (default true)
//   requires  sidebar panel the tutorial cannot do without (a plug-in's panel)
//   steps     list of steps
//
// A step:
//   text    what to do, naming the controls as they are labelled
//   tip     optional: why, or what to watch out for
//   target  optional: what to point at, { panel }, { tool } or { selector }
//   done    optional: how the editor can tell that it is done. Without it the
//           reader presses Next.
//             { panel: id }       that sidebar panel is open
//             { tool: id }        that tool is selected
//             { editing: true }   a glyph is open for editing
//             { selection: true } something in the glyph is selected
//             { edited: n }       the font was edited n times during this step
//             { layer: id }       that editor overlay is switched on
//             { changed: key }    that scene setting changed during this step
//
// `panel` may be a list: the first panel that exists is used.

const openGlyph = {
  text: "Double-click a letter on the canvas to open it for editing.",
  tip: "Is the canvas empty? Open Text Entry in the left sidebar and type a word first.",
  done: { editing: true },
};

function openPanel(panel, text, tip) {
  return { text, tip, target: { panel }, done: { panel } };
}

const TRIANGLE_PANELS = ["triangle-guardian-panel-plugin", "triangle-guardian-panel"];

export const FEATURE_TUTORIALS = {
  // Components
  "component-from-selection": {
    minutes: 2,
    goal: "Turn a shape you drew once into a part that other letters can share.",
    steps: [
      openGlyph,
      {
        text: "With the Pointer Tool, click a point on the shape you want to reuse.",
        tip: "The whole contour becomes the part, even when one point is selected.",
        target: { tool: "pointer-tools" },
        done: { selection: true },
      },
      {
        text: "Right-click the canvas and choose “Component from Selection”. Keep the suggested name, or type your own.",
        tip: "Names that start with _part., _corner. or _smart. stay out of the exported font.",
        done: { edited: 1 },
      },
      {
        text: "The shape is now a component. Add the same part to another letter with right-click, “Add Component”.",
        tip: "Edit the part once, and every letter that uses it changes.",
      },
    ],
  },

  // Editor UI
  "studio": {
    minutes: 3,
    goal: "Arrange the editor for the work you do today.",
    steps: [
      {
        text: "Click Space in the top bar, then Draw. See how the tabs and the tools change.",
        tip: "Each workspace remembers its own arrangement.",
        target: { selector: ".studio-workspaces" },
      },
      {
        text: "Click the arrow of a card to fold it, and again to unfold it.",
      },
      {
        text: "Drag a card by its title to another place in the tab, or to another tab.",
        tip: "Prefer a menu? Click the … button of the card.",
      },
      {
        text: "Click “Build your studio” and look around. Type a workspace name and save it, or click Cancel.",
        tip: "Come back to this card when you have closed that screen.",
        target: { selector: ".studio-build-button" },
      },
      {
        text: "Click the canvas and press Tab to hide everything else. Press Tab again to bring it back.",
        tip: "Lost a panel? Open “Workspace options” (…) in the top bar and choose Reset.",
      },
    ],
  },
  "font-map": {
    minutes: 2,
    goal: "Find out which letter to draw next.",
    steps: [
      {
        text: "Click Map in the top bar.",
        target: { selector: ".studio-font-map-button" },
      },
      {
        text: "Choose Lowercase, Capitals or Figures.",
        tip: "The two large letters come first. They decide the shapes of the others.",
      },
      {
        text: "Look at the families around them. Grey letters are not drawn yet.",
      },
      {
        text: "Click a letter. The map closes and the letter is on the canvas.",
        tip: "To close the map without choosing, press Escape.",
      },
    ],
  },
  "screenshots": {
    minutes: 1,
    goal: "Make a clean picture of a word.",
    steps: [
      openPanel("text-entry", "Open Text Entry and type a word."),
      {
        text: "Click the camera in the status bar, at the bottom right. Choose Preview, then “Save…”, or click beside the picture to close it.",
        tip: "Preview shows the word without points and guides. Canvas shows them.",
        target: { selector: ".studio-screenshot-button" },
      },
    ],
  },
  "smart-shapes": {
    minutes: 3,
    goal: "Draw an o with sliders instead of points.",
    steps: [
      {
        text: "Double-click a letter to open it for editing. An empty glyph is best.",
        done: { editing: true },
      },
      openPanel("smart-shapes", "Open Smart Shapes in the right sidebar."),
      {
        text: "Choose the Bowl, and drag on the canvas from the baseline to the x-height.",
        target: { panel: "smart-shapes" },
        done: { edited: 1 },
      },
      {
        text: "Move the Stem and the Thin part sliders until you like the o.",
        tip: "Round letters look best when the sides are a bit thicker than the top.",
        target: { panel: "smart-shapes" },
        done: { edited: 1 },
      },
      {
        text: "Choose the Pointer Tool and stretch the shape. Select it again: the sliders are still there.",
        tip: "After you move a single point by hand, it is an ordinary outline. “Use settings again” brings the shape back.",
        target: { tool: "pointer-tools" },
      },
    ],
  },
  "curve-harmonizer": {
    minutes: 2,
    goal: "Make bumpy curves flow, and see the difference.",
    steps: [
      openGlyph,
      openPanel("curve-harmonizer", "Open Curve Harmonizer in the right sidebar."),
      {
        text: "Pull a handle of a round letter too far, so that the curve gets a bump. Flow goes down.",
        done: { edited: 1 },
      },
      {
        text: "Click “Harmonize Curves”. The bump is gone, and your points are where they were.",
        target: { panel: "curve-harmonizer" },
        done: { edited: 1 },
      },
      {
        text: "Move the Fullness slider. The thin line shows the shape before.",
        tip: "Use the same fullness in all round letters, and they look like a family.",
        target: { panel: "curve-harmonizer" },
      },
    ],
  },
  "shape-effects": {
    minutes: 2,
    goal: "Change both sides of a letter at once, and make it bolder.",
    steps: [
      openGlyph,
      openPanel("shape-effects", "Open Shape Effects in the right sidebar."),
      {
        text: "Turn on “Left and right” under Live symmetry. Drag a point at the side of a symmetric shape, such as an o.",
        tip: "A dashed line shows the middle. No line? Click “Make symmetric” first.",
        target: { panel: "shape-effects" },
        done: { edited: 1 },
      },
      {
        text: "Move the Stems slider to the right. The letter gets bolder, at the same height.",
        target: { panel: "shape-effects" },
        done: { edited: 1 },
      },
    ],
  },
  "stroke-weight": {
    minutes: 3,
    goal: "Draw a line, make it thick, and turn it into a shape.",
    steps: [
      {
        text: "Double-click a letter to open it for editing. An empty glyph is best.",
        done: { editing: true },
      },
      {
        text: "Choose the Pen Tool and click three or four places. Leave the line open.",
        target: { tool: "pen-tool-cubic" },
        done: { edited: 2 },
      },
      {
        text: "Choose the Stroke Weight tool in the toolbar.",
        target: { tool: "stroke-weight-tool" },
        done: { tool: "stroke-weight-tool" },
      },
      {
        text: "Drag away from the line until you like the thickness.",
        done: { edited: 1 },
      },
      openPanel(
        "stroke-weight",
        "Open Stroke Weight in the right sidebar, and try other ends and corners.",
        "You can still move the points of the line with the Pointer Tool."
      ),
      {
        text: "Click “Convert Stroke to Shape”, or press Enter on the canvas.",
        tip: "You only need this to edit the outline: an exported font gets shapes by itself. Ctrl+Z (Cmd+Z on a Mac) brings the line back.",
        target: { panel: "stroke-weight" },
        done: { edited: 1 },
      },
    ],
  },
  "text-entry-panel": {
    minutes: 1,
    goal: "Put a test word on the canvas and judge letters next to each other.",
    steps: [
      openPanel("text-entry", "Open Text Entry in the left sidebar."),
      {
        text: "Type a word, such as “nonono” or “Hamburg”.",
        tip: "Type a slash and a glyph name for glyphs without a character, such as /a.alt.",
        target: { panel: "text-entry" },
        done: { changed: "text" },
      },
      {
        text: "Double-click a letter to edit it. Its neighbours stay visible.",
        done: { editing: true },
      },
    ],
  },
  "proof-sheet": {
    minutes: 2,
    goal: "Print your font at several sizes, or save the sheet as a PDF.",
    steps: [
      openPanel("text-entry", "Open Text Entry in the left sidebar."),
      {
        text: "Scroll to Proofing and click a spacing string, such as “nonon”.",
        tip: "Even rhythm in these strings means your basic spacing works.",
        target: { panel: "text-entry" },
        done: { changed: "text" },
      },
      {
        text: "Check “Waterfall sizes (pt)”. Remove the sizes you do not need.",
        target: { panel: "text-entry" },
      },
      {
        text: "Click “Print proof sheet…”. In the new window, click “Print / Save as PDF”.",
        tip: "Nothing opened? Allow pop-ups for this page and try again.",
        target: { panel: "text-entry" },
      },
    ],
  },
  "designspace-navigation": {
    minutes: 2,
    goal: "Move between the masters of a variable font and see what lies between.",
    steps: [
      openPanel(
        "designspace-navigation",
        "Open Designspace Navigation in the left sidebar.",
        "You need a font with at least one axis, such as Weight."
      ),
      {
        text: "Drag an axis slider and watch the letters change.",
        target: { panel: "designspace-navigation" },
        done: { changed: "fontLocationUser" },
      },
      openGlyph,
      {
        text: "In the list of glyph sources, click a source to jump to that master. You can edit the outline there.",
        tip: "Between masters the shape is calculated, so there is nothing to edit.",
        target: { panel: "designspace-navigation" },
      },
    ],
  },
  "transformation-panel": {
    minutes: 2,
    goal: "Move, scale or align a shape by exact numbers.",
    steps: [
      openGlyph,
      {
        text: "Select part of the letter with the Pointer Tool.",
        target: { tool: "pointer-tools" },
        done: { selection: true },
      },
      openPanel(
        "selection-transformation",
        "Open Selection Transformation in the right sidebar."
      ),
      {
        text: "Choose the origin, type a value under Move, Scale, Rotate or Skew, then click the button beside it.",
        tip: "The origin is the point that stays put when you scale or rotate.",
        target: { panel: "selection-transformation" },
        done: { edited: 1 },
      },
      { text: "Not what you wanted? Press Ctrl+Z (Cmd+Z on a Mac) to undo." },
    ],
  },
  "speedpunk": {
    minutes: 2,
    goal: "See where a curve bends gently and where it turns sharply.",
    steps: [
      openGlyph,
      openPanel("speedpunk-panel", "Open Speed Punk in the right sidebar."),
      {
        text: "Click the red OFF button so that it says ON. If it is green, it is on already.",
        target: { panel: "speedpunk-panel" },
        done: { layer: "fontra.speedpunk" },
      },
      {
        text: "Look for the colored lines on the outside of the curves. Drag “Comb length” if you want them longer or shorter.",
        target: { panel: "speedpunk-panel" },
      },
      {
        text: "Read the colors: purple and blue are gentle, red and orange are sharp. Drag a handle and watch them change.",
        target: { panel: "speedpunk-panel" },
      },
    ],
  },
  "curve-trajectory": {
    minutes: 2,
    goal: "Compare your curves with a reference and repair the ones that are off.",
    steps: [
      openGlyph,
      {
        text: "Choose the Curve Trajectory tool in the toolbar.",
        target: { tool: "curve-trajectory" },
        done: { tool: "curve-trajectory" },
      },
      openPanel(
        "curve-trajectory-panel",
        "Open the Curve Trajectory panel in the right sidebar."
      ),
      {
        text: "Look at Findings. Green is on the trajectory, orange is close, red is off.",
        tip: "The reference is a guide. A curve you shaped on purpose may differ.",
        target: { panel: "curve-trajectory-panel" },
      },
      {
        text: "Select a curve and click “Fix selected”. Compare before and after with Ctrl+Z.",
        target: { panel: "curve-trajectory-panel" },
        done: { edited: 1 },
      },
    ],
  },
  "brush-tool": {
    minutes: 3,
    goal: "Draw a stroke by hand and get an outline you can edit.",
    steps: [
      openGlyph,
      {
        text: "Choose the brush in the toolbar. Point at the button to see all brushes.",
        target: { tool: "brush-tool-advanced" },
        done: {
          tool: ["brush-tool-calligraphic", "brush-tool-straight"],
        },
      },
      {
        text: "Drag across the canvas to draw a stroke.",
        done: { edited: 1 },
      },
      openPanel("brush-settings", "Open Brush Settings in the right sidebar."),
      {
        text: "Change Size or the Contrast Range and draw again to compare.",
        tip: "Settings apply to the next stroke, not to the ones already drawn.",
        target: { panel: "brush-settings" },
        done: { edited: 1 },
      },
    ],
  },
  "puppet-stroke": {
    minutes: 3,
    goal: "Build a letter from a line of dots, and change its thickness dot by dot.",
    steps: [
      {
        text: "Open an empty glyph: double-click a letter that has no drawing yet.",
        tip: "Puppet Stroke replaces the outline of the glyph, so do not practise on a finished letter.",
        done: { editing: true },
      },
      {
        text: "Hold the brush button in the toolbar and choose Puppet Stroke.",
        target: { tool: "brush-tool-puppet" },
        done: { tool: "brush-tool-puppet" },
      },
      {
        text: "Click three or four places along the line of your letter. The outline appears around the dots.",
        done: { edited: 3 },
      },
      {
        text: "Drag a dot to bend the line.",
        done: { edited: 1 },
      },
      {
        text: "Hold Alt and drag a dot upwards to make the stroke thicker there, or downwards to make it thinner.",
        tip: "The dots are saved with the glyph, so you can come back to them later.",
        done: { edited: 1 },
      },
    ],
  },
  "quick-menu": {
    minutes: 1,
    goal: "Reach common commands without leaving the canvas.",
    steps: [
      openGlyph,
      {
        text: "Point at the canvas and press Q. A round menu opens at the pointer.",
        tip: "Nothing happens? Click the canvas first, so that it receives your keys.",
      },
      {
        text: "Click a command. Dimmed commands need something else to be selected.",
        tip: "Press Escape to close the menu without choosing.",
      },
    ],
  },
  "image-crop": {
    minutes: 3,
    goal: "Get a letter from a scan or a photo into a glyph, ready to draw over.",
    inEditor: false,
    steps: [
      {
        text: "Choose Font › Images, and click “Add image…”.",
        tip: "PNG, JPEG and WebP work. The original is kept in the font.",
      },
      {
        text: "Is the text not level? Press L and drag along the baseline, from the first letter to the last.",
        tip: "Brightness, contrast and black and white are on the right. You can always go back.",
      },
      {
        text: "Press R and drag a rectangle around one letter. Leave some space on all sides.",
        tip: "Do neighbors get in the way? Press P and click around the letter with the pen instead.",
      },
      {
        text: "Type the letter, and press Enter. It is placed in its glyph, from the baseline up to the right height.",
        tip: "The next letters of the same image get the same scale, so they keep their proportions.",
      },
      {
        text: "Click the name of the glyph under “Used in” to open it, and draw over the image.",
      },
      {
        text: "Back on the Images page, drag a side of the crop, and click “Update in glyphs”. The crop changes, and the letter stays in its place.",
      },
    ],
  },
  "test-page": {
    minutes: 5,
    goal: "Look at your font as a reader does, and make a poster to present it.",
    inEditor: false,
    steps: [
      {
        text: "Choose Font › Test Page.",
        tip: "Letters that are not in the font yet show as empty frames. Click “Only use letters in the font” at the bottom for a text without them.",
      },
      {
        text: "Under “Format”, choose A4, and click the percentage at the bottom right for the real size. Then click the body copy, and drag the “Size (pt)” slider to 9. Do the words still hold together?",
        tip: "If you see holes or dark spots, look at the spacing of those letters first. “Whole page” at the bottom brings the whole page back.",
      },
      {
        text: "Under “Colors”, click white on black. Do the letters look bolder now?",
        tip: "That is normal: light shapes seem to grow on a dark background. Press X to swap the colors and compare.",
      },
      {
        text: "Under “Ready-made layouts”, click Poster. Then double-click the title on the page, and type the name of your font.",
        tip: "Press Escape when you’re done. Ctrl+Z (⌘Z on a Mac) brings the text page back.",
      },
      {
        text: "Drag the star from the bar at the bottom onto the page, and choose a color for it. Click “Move Backward” until it is behind the large letter.",
        tip: "Dotted lines show when something is centered, or in line with something else.",
      },
      {
        text: "Click “Save as PDF…”, and print the page at 100%. Paper shows things that a screen hides.",
      },
    ],
  },
  "outline-checks": {
    minutes: 2,
    goal: "Find outline mistakes before they cause trouble in the exported font.",
    steps: [
      openGlyph,
      openPanel("settings", "Open Settings in the left sidebar."),
      {
        text: "Under “Type Design appearance”, switch on “Outline Checks”.",
        target: { panel: "settings" },
        done: { layer: "fontra.outline.check" },
      },
      {
        text: "Look at the marks on the letter: orange is a missing extreme point, a red arrow is a wrong direction, purple is a tiny segment, blue is an open contour.",
        tip: "No marks means that nothing was found in this glyph.",
      },
      {
        text: "To repair several glyphs at once, open Font › Font overview, select them, and use “Add Extremes”, “Correct Path Direction” or “Remove Tiny Segments” in the Edit menu.",
      },
    ],
  },
  "compatibility-badges": {
    minutes: 2,
    goal: "Find out why a glyph does not interpolate between masters.",
    inEditor: false,
    steps: [
      {
        text: "In the editor, choose Font › Font overview.",
        tip: "You need a font with more than one master.",
      },
      {
        text: "Set View to List and look for glyphs with a compatibility warning.",
      },
      {
        text: "Rest the pointer on the warning to read what differs, such as the point count or the start point.",
      },
      {
        text: "Open the glyph in the editor. The contours that do not match are outlined in red.",
        tip: "The highlight is “Interpolation compatibility highlight” in the Settings panel. It is on unless you switched it off.",
      },
      {
        text: "Give each master the same contours, with the same number of points in the same order. The red outline goes away.",
      },
    ],
  },
  "metrics-keys": {
    minutes: 2,
    goal: "Let one letter follow the spacing of another.",
    steps: [
      {
        text: "Double-click the letter that should follow, such as h.",
        done: { editing: true },
      },
      openPanel("selection-info", "Open Selection Info in the right sidebar."),
      {
        text: "Find “Sidebearing keys”, two rows below Sidebearings. In the left field type =n and press Enter.",
        tip: "It means: use the left sidebearing of n. Use the glyph's exact name. You can calculate too, such as =n+10.",
        target: { panel: "selection-info" },
        done: { edited: 1 },
      },
      {
        text: "The link is stored, but the spacing has not moved yet. Open Font › Font overview, select the letter, and choose Edit › Update Metrics.",
        tip: "Do the same whenever you change the n. You can select many letters at once.",
      },
    ],
  },
  "kerning-manager": {
    minutes: 2,
    goal: "Find your way through the kerning groups and pairs of a font.",
    steps: [
      openPanel(
        "kerning-manager",
        "Open Kerning Manager in the right sidebar.",
        "Is it empty? Make a few pairs with the Kerning Tool first."
      ),
      {
        text: "Type a glyph name, such as A, in “Filter pairs and groups”.",
        target: { panel: "kerning-manager" },
      },
      {
        text: "Read the groups. Letters in one group share their kerning, so one pair can cover many letters.",
        tip: "Drag a glyph to another group to move it. This changes the font.",
        target: { panel: "kerning-manager" },
      },
      {
        text: "Tick “Exceptions only” to see the pairs that differ from their group.",
        tip: "Exceptions are easy to forget. Check them again after you change a group.",
        target: { panel: "kerning-manager" },
      },
    ],
  },
  "reference-font": {
    minutes: 2,
    goal: "Compare your letter with the same letter in another font.",
    steps: [
      openPanel("reference-font", "Open Reference Font in the left sidebar."),
      {
        text: "Drop a .ttf, .otf, .woff or .woff2 file on the list, and click it.",
        tip: "Use a font to learn from it. Copying its outlines may break its license.",
        target: { panel: "reference-font" },
      },
      {
        text: "Open the letter you want to compare. The reference appears behind it.",
        done: { editing: true },
      },
      {
        text: "To see a different letter behind yours, type it in “Custom character”.",
        target: { panel: "reference-font" },
      },
    ],
  },

  // Automation & export
  "auto-features": {
    minutes: 2,
    goal: "Get OpenType features, such as ligatures and small caps, from your glyph names.",
    inEditor: false,
    steps: [
      {
        text: "Name your extra glyphs with a suffix, such as a.ss01 for a stylistic set, a.smcp for a small cap or f_i for a ligature.",
      },
      { text: "In the editor, choose Font › OpenType Features." },
      { text: "Click “Generate from glyph names”." },
      {
        text: "Read the preview, then click Apply.",
        tip: "Code above “# Automatic Code” is kept. Everything below that line is replaced, so write your own code above it.",
      },
    ],
  },
  "feature-builder": {
    minutes: 3,
    goal: "Add your first OpenType feature, without writing code.",
    steps: [
      openPanel(
        "feature-builder",
        "Open Features.",
        "The Features workspace at the top of the editor has everything together."
      ),
      {
        text: "Click “Ligatures” and look at the example.",
        tip: "“Before” is what people type. “After” is what they see.",
        target: { panel: "feature-builder" },
      },
      {
        text: "Is a glyph missing in your font? Click “Make it” for a first version.",
        tip: "It is a new glyph. The letters it comes from do not change.",
        target: { panel: "feature-builder" },
      },
      {
        text: "Click “Add to my font”, and see the ligature on the canvas.",
        tip: "Undo in the message takes it back.",
        target: { panel: "feature-builder" },
      },
      {
        text: "Open “See the code” to read what the app wrote for you.",
        target: { panel: "feature-builder" },
      },
    ],
  },
  "feature-code": {
    minutes: 3,
    goal: "Put a snippet in the code and read what it does.",
    steps: [
      openPanel("feature-code", "Open Feature Code."),
      {
        text: "Click “Snippets” and insert “Swap one letter”.",
        tip: "The names are examples. The snippet tells which of them your font doesn't have.",
        target: { panel: "feature-code" },
      },
      {
        text: "Press Tab to go to the next name, and type the glyph you want.",
        target: { panel: "feature-code" },
      },
      {
        text: "Read under the code what the line does. Is there a message? Click it to go to the mistake.",
        tip: "Ctrl+Z (Cmd+Z on a Mac) in the code takes your changes back.",
        target: { panel: "feature-code" },
      },
    ],
  },

  // Learning & help
  "sketch-to-release": {
    minutes: 1,
    goal: "Start the twelve-stage path that carries your own font to a release.",
    requires: "sketch-to-release",
    steps: [
      openPanel("sketch-to-release", "Open Sketch to Release in the right sidebar."),
      {
        text: "Open the first stage and write your brief. It is saved for this font.",
        target: { panel: "sketch-to-release" },
      },
      {
        text: "Look at the checks in each stage. They read your font and never change it.",
        tip: "“Look” is advice. Only “To do” holds a stage back.",
        target: { panel: "sketch-to-release" },
      },
    ],
  },
  "opentype-course": {
    minutes: 3,
    goal: "Change a line of feature code and see what it does.",
    requires: "opentype-course",
    steps: [
      openPanel("opentype-course", "Open OpenType Features."),
      {
        text: "On Course, open the first lesson and read it.",
        target: { panel: "opentype-course" },
      },
      {
        text: "Under “Try it”, change the text or the code and watch the result.",
        tip: "This is a practice font. Your own font does not change.",
        target: { panel: "opentype-course" },
      },
      {
        text: "Click “My font” at the top of the panel to see which features your font has.",
        target: { panel: "opentype-course" },
      },
    ],
  },
  "variable-components-course": {
    minutes: 3,
    goal: "Shape a letter with sliders instead of points.",
    requires: "variable-components",
    steps: [
      openPanel("variable-components", "Open Variable Components."),
      {
        text: "On Course, open the first lesson and read it.",
        target: { panel: "variable-components" },
      },
      {
        text: "Click Workshop and choose a letter, such as o.",
        target: { panel: "variable-components" },
      },
      {
        text: "Move the sliders. Click “Show the example” to compare.",
        tip: "Nothing changes in your font until you click “Put this letter in my font”.",
        target: { panel: "variable-components" },
      },
    ],
  },
  "type-revival": {
    minutes: 3,
    goal: "Put an 18th-century letter behind your own.",
    requires: "type-revival",
    steps: [
      openPanel("type-revival", "Open Type Revival."),
      {
        text: "Click Light table. The page with the first alphabet is ready to use.",
        target: { panel: "type-revival" },
      },
      {
        text: "Next to “Choose”, click None. Then click the n.",
        target: { panel: "type-revival" },
      },
      {
        text: "Click “Place n behind my glyph”.",
        tip: "Your outline does not change. Undo is in the message at the top of the panel.",
        target: { panel: "type-revival" },
      },
      {
        text: "Double-click the n in the editor. The old letter is behind it, on the same baseline.",
      },
    ],
  },

  // Plugins
  "control-grid": {
    minutes: 2,
    goal: "Put a construction grid behind a letter.",
    requires: "control-grid-plugin",
    steps: [
      {
        text: "Click a letter on the canvas to select it.",
        tip: "The grid belongs to the selected glyph.",
      },
      openPanel("control-grid-plugin", "Open Control Grid in the right sidebar."),
      {
        text: "Check that “Show grid” is ticked, then choose a preset such as “Thirds”.",
        tip: "Ctrl+Shift+G (Cmd+Shift+G on a Mac) shows or hides the grid.",
        target: { panel: "control-grid-plugin" },
      },
      {
        text: "Tick “Snap to metrics” to line the grid up with the font's own lines, such as the baseline and x-height.",
        target: { panel: "control-grid-plugin" },
      },
      {
        text: "Happy with it? Type a name and click Save to keep your own preset.",
        target: { panel: "control-grid-plugin" },
      },
    ],
  },
  "sketch-layer": {
    minutes: 2,
    goal: "Sketch over a letter without touching its outline.",
    requires: "sketch-layer-plugin",
    steps: [
      openPanel("sketch-layer-plugin", "Open Sketch Layer in the right sidebar."),
      {
        text: "Click the canvas and press S to start drawing. Draw a few strokes on a letter.",
        tip: "The outline is safe: sketches are kept apart from the font and are never exported.",
        target: { panel: "sketch-layer-plugin" },
      },
      {
        text: "Press E to switch to the eraser, and E again for the pen. Ctrl+Z undoes a stroke.",
        target: { panel: "sketch-layer-plugin" },
      },
      {
        text: "Press Escape to stop drawing. Lower the opacity and trace your sketch with the Pen Tool.",
        target: { tool: "pen-tool" },
      },
      {
        text: "Sketches are kept in this browser. Click “Export…” to save them to a file.",
        target: { panel: "sketch-layer-plugin" },
      },
    ],
  },
  "triangle-guardian": {
    minutes: 2,
    goal: "Find handles that are too long, and shorten them.",
    requires: TRIANGLE_PANELS,
    steps: [
      openGlyph,
      openPanel(TRIANGLE_PANELS, "Open Triangle Guardian in the right sidebar."),
      {
        text: "Tick “Show all segments” to see the triangle that belongs to each curve.",
        tip: "A handle that stays inside its triangle gives a calmer curve.",
        target: { panel: TRIANGLE_PANELS },
      },
      {
        text: "Click a row under “This glyph” to select that curve.",
        tip: "“No violations” means that this letter is fine. Try an o or an s.",
        target: { panel: TRIANGLE_PANELS },
      },
      {
        text: "Drag the handle shorter, or click “Fix all handles”. That is one undo step.",
        target: { panel: TRIANGLE_PANELS },
      },
    ],
  },
  "commonform": {
    minutes: 3,
    goal: "Find copies of one shape across the font, and see which ones drifted.",
    requires: "commonform-panel-plugin",
    steps: [
      {
        text: "Double-click a letter with a shape that repeats, such as the bowl of b.",
        done: { editing: true },
      },
      {
        text: "Select a point on that shape.",
        tip: "The whole contour is compared, not only the point.",
        target: { tool: "pointer-tools" },
        done: { selection: true },
      },
      openPanel("commonform-panel-plugin", "Open Commonform in the right sidebar."),
      {
        text: "Click “Find in font” and wait for the table.",
        tip: "Tick “Allow mirrored” to find the bowl of d from the bowl of b.",
        target: { panel: "commonform-panel-plugin" },
      },
      {
        text: "Click a glyph in the results to open it with the matching shape selected. Repair the copies that drifted most.",
        target: { panel: "commonform-panel-plugin" },
      },
    ],
  },
  "cadence-spacer": {
    minutes: 3,
    goal: "Give the whole font a first, even spacing.",
    requires: "cadence-spacer-panel-plugin",
    steps: [
      {
        text: "Draw the n first, then double-click it. Its stems set the rhythm.",
        done: { editing: true },
      },
      openPanel(
        "cadence-spacer-panel-plugin",
        "Open Cadence Spacer in the right sidebar."
      ),
      {
        text: "Click “Beam from glyph”. The beam should cross the stems and nothing else.",
        target: { panel: "cadence-spacer-panel-plugin" },
      },
      {
        text: "Click “Preview (dry run)” and read the table. Nothing has changed yet.",
        target: { panel: "cadence-spacer-panel-plugin" },
      },
      {
        text: "Click “Apply spacing”, then look at a word on the canvas.",
        tip: "“Revert last run” takes the whole run back.",
        target: { panel: "cadence-spacer-panel-plugin" },
        done: { edited: 1 },
      },
    ],
  },
};

export function getTutorial(featureId) {
  return Object.hasOwn(FEATURE_TUTORIALS, featureId)
    ? FEATURE_TUTORIALS[featureId]
    : undefined;
}

export function runsInEditor(tutorial) {
  return tutorial.inEditor !== false;
}

// ---------------------------------------------------------------------
// Progress, shared by the guide page and the editor through localStorage
// ---------------------------------------------------------------------

export const TUTORIAL_PROGRESS_KEY = "fontra.mini-tutorials.v1";

export function readTutorialProgress(storage = localStorage) {
  try {
    const progress = JSON.parse(storage.getItem(TUTORIAL_PROGRESS_KEY));
    return progress && typeof progress === "object" && !Array.isArray(progress)
      ? progress
      : {};
  } catch (e) {
    return {};
  }
}

export function writeTutorialProgress(featureId, change, storage = localStorage) {
  const progress = readTutorialProgress(storage);
  progress[featureId] = { ...progress[featureId], ...change };
  try {
    storage.setItem(TUTORIAL_PROGRESS_KEY, JSON.stringify(progress));
  } catch (e) {
    console.warn("Could not store the tutorial progress.", e);
  }
  return progress;
}

// The step to resume at: a finished tutorial starts over.
export function resumeStep(featureId, storage = localStorage) {
  const { step, done } = readTutorialProgress(storage)[featureId] || {};
  const last = (getTutorial(featureId)?.steps.length || 1) - 1;
  return !done && Number.isInteger(step) && step > 0 && step <= last ? step : 0;
}

// ---------------------------------------------------------------------
// Starting a tutorial from the guide page, which is another window
// ---------------------------------------------------------------------

export const TUTORIAL_CHANNEL = "fontra.mini-tutorials";
const PENDING_KEY = "fontra.mini-tutorials.pending";
const PENDING_MAX_AGE = 30 * 60 * 1000;

// No editor is open: leave a note for the next one that opens.
export function setPendingTutorial(
  featureId,
  storage = localStorage,
  now = Date.now()
) {
  storage.setItem(PENDING_KEY, JSON.stringify({ id: featureId, time: now }));
}

export function takePendingTutorial(storage = localStorage, now = Date.now()) {
  let pending;
  try {
    pending = JSON.parse(storage.getItem(PENDING_KEY));
  } catch (e) {
    // Not ours, or damaged: drop it below
  }
  storage.removeItem(PENDING_KEY);
  return pending && now - pending.time < PENDING_MAX_AGE && getTutorial(pending.id)
    ? pending.id
    : undefined;
}
