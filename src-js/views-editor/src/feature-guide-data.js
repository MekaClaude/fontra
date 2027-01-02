// The Fontra feature guide: one entry per user-facing feature.
//
// CONVENTION: when you add a feature, add an entry here (and bump
// FEATURE_GUIDE_VERSION). Status is one of:
//   "new"    - recently added in this fork; shown in the What's New section
//   "beta"   - usable, but still changing
//   "stable" - settled behaviour
//
// Each entry answers: what it is (summary), how to use it (howToUse), why it
// exists (intention) and what it is good for (usefulFor), plus where it lives
// in the UI / CLI / MCP (where) and which entries to read next (related).
//
// An entry can have a mini tutorial: see feature-tutorials.js.

export const FEATURE_GUIDE_VERSION = "2027-01-02";

export const FEATURE_GUIDE = [
  // ------------------------------------------------------------------
  // Components (the Part Foundry)
  // ------------------------------------------------------------------
  {
    id: "component-from-selection",
    title: "Component from Selection",
    category: "Components",
    status: "new",
    since: "2026-12-04",
    summary:
      "Turn selected contours into a reusable part glyph and leave a component in their place.",
    howToUse: [
      "Select one or more contours in Type Design (click a contour with the pointer tool).",
      "Right-click and choose “Component from Selection”.",
      "Name the part (default: _part.<glyph>); the prefix _part., _corner. or _smart. keeps it non-exporting.",
      "The contours move verbatim into the new part and a component referencing it appears in the glyph.",
    ],
    intention:
      "Stop redrawing the same shape in every glyph. One source of truth means one edit updates the whole family.",
    usefulFor: [
      "Keeping stem, bowl and arch weights identical across a family.",
      "Building a part library as you draw the first glyphs.",
      "Producing variable parts: with no layer selected, the extraction runs on every layer that has the contours.",
    ],
    where: [
      "Type Design → right-click menu",
      "MCP tool component_from_selection",
      "CLI: fontra-cli glyph component-from-selection <font> <glyph> 0,2 --part-name _part.shoulder --write",
    ],
    related: ["part-library", "part-health", "align-component"],
  },
  {
    id: "part-library",
    title: "Part Library",
    category: "Components",
    status: "new",
    since: "2026-12-04",
    summary:
      "A read-only inventory of the font's parts: kind, masters, connection anchors, dependents and orphans.",
    howToUse: [
      "Call part_library (MCP) or fontra-cli font parts <font>.",
      "Read each part's usedBy list to see which glyphs share it.",
      "An orphan part (usedBy empty) is dead weight: delete it or reuse it.",
    ],
    intention:
      "Make the component library visible, so reuse is proven rather than assumed.",
    usefulFor: [
      "Auditing which shapes are really shared.",
      "Cleaning up unused parts before shipping.",
      "Finding a part's connection anchors when building the next glyph.",
    ],
    where: ["MCP tool part_library", "CLI: fontra-cli font parts <font>"],
    related: ["component-from-selection", "part-health"],
  },
  {
    id: "part-health",
    title: "Part Health Report",
    category: "Components",
    status: "new",
    since: "2026-12-05",
    summary:
      "A read-only health check for the component graph, before interpolation or export fails.",
    howToUse: [
      "Call part_health (MCP) or fontra-cli font health <font>.",
      "Fix errors first (they break interpolation or export), then warnings.",
      "Each issue names its check, severity, glyph and a message.",
    ],
    intention:
      "Surface the problems that otherwise appear as a cryptic build error much later.",
    usefulFor: [
      "Catching component mismatches across masters (the InterpolationError condition).",
      "Spotting mixed path+component layers that a TTF build will decompose.",
      "Finding deep nesting, missing components, cycles and missing connection anchors.",
    ],
    where: ["MCP tool part_health", "CLI: fontra-cli font health <font>"],
    related: ["part-library", "plan-recipe"],
  },
  {
    id: "plan-recipe",
    title: "Recipe Planner",
    category: "Components",
    status: "new",
    since: "2026-12-05",
    summary:
      "Turns the glyph-DNA build records into an ordered, suggest-only component plan for one glyph.",
    howToUse: [
      "Call plan_recipe (MCP) or fontra-cli workflow recipe <font> <glyph>.",
      "Read the steps: copy_glyph, add_component (with anchor-snapped transforms), set_anchors, set_glyph_layer.",
      "Apply a step with the real tool, dry_run=True first. The planner never writes.",
    ],
    intention:
      "Make the knowledge base (“m is built from n's arch”) executable advice instead of prose.",
    usefulFor: [
      "Knowing which glyph to start from and which parts to place.",
      "Seeing which DNA parts have no matching part glyph yet (missingParts).",
      "Diffing the proposal against the glyph's current components.",
    ],
    where: [
      "MCP tool plan_recipe",
      "CLI: fontra-cli workflow recipe <font> <glyph>",
    ],
    related: ["part-library", "part-health", "align-component"],
  },
  {
    id: "align-component",
    title: "Align Component to Anchor",
    category: "Components",
    status: "new",
    since: "2026-12-05",
    summary:
      "Snaps an already placed component so its _anchor lands exactly on the base glyph's anchor.",
    howToUse: [
      "Give the part an anchor like _connect and the base a matching connect anchor.",
      "Call align_component (MCP) or fontra-cli glyph align-component <font> <glyph> <component> --anchor connect --write.",
      "Omit the anchor to auto-pick the first matching _X / X pair.",
    ],
    intention:
      "Anchor-linked parts stay attached when the base moves; alignment should be a command, not manual nudging.",
    usefulFor: [
      "Joining shoulders to stems, tails to bowls, serifs to corners.",
      "Keeping rotation, scale and skew while fixing the translation.",
    ],
    where: [
      "MCP tool align_component",
      "CLI: fontra-cli glyph align-component ...",
    ],
    related: ["component-from-selection", "plan-recipe"],
  },
  {
    id: "part-badges",
    title: "Part Badges",
    category: "Components",
    status: "new",
    since: "2026-12-04",
    summary:
      "Glyphs named _part.*, _corner.* or _smart.* show a coloured PART, CORNER or SMART badge in the glyph grid and glyph search.",
    howToUse: [
      "Just name a glyph with one of the part prefixes.",
      "Look for the badge next to its name in the font overview and the glyph search list.",
    ],
    intention:
      "Make non-exporting helper glyphs obvious at a glance, so they are not mistaken for real letters.",
    usefulFor: [
      "Navigating a growing part library.",
      "Understanding why a glyph does not appear in the exported font (leading underscore = non-exporting).",
    ],
    where: ["Font overview", "Glyph search"],
    related: ["part-library"],
  },
  {
    id: "variable-components",
    title: "Variable Components",
    category: "Components",
    status: "stable",
    summary:
      "A component can carry its own designspace location, so one part serves many masters or parameters.",
    howToUse: [
      "Select a component in the editor.",
      "Edit the Location values in the Selection Info panel: each axis of the component glyph gets a slider.",
      "Use the checkbox on a global axis to inherit the current font location, or the reset button to clear.",
    ],
    intention:
      "Reuse one shape across weights, widths and local parameters (the standards-based form of a “smart component”).",
    usefulFor: [
      "Smart parts: narrow vs wide shoulders from one part.",
      "Keeping a component in sync when the base glyph changes.",
    ],
    where: ["Selection Info panel → component Location section"],
    related: ["component-from-selection", "varc-export"],
  },
  {
    id: "varc-export",
    title: "VARC Export (variable composites)",
    category: "Automation & export",
    status: "new",
    since: "2026-12-05",
    summary:
      "Writes composite glyphs as VARC records (ISO Open Font Format 5) instead of flattening them into outlines.",
    howToUse: [
      "Have a compiled TrueType font (.ttf with glyf outlines).",
      "Preview: fontra-cli font export-varc <font>.ttf --destination out.ttf",
      "Write: add --write (requires FONTRA_MCP_ALLOW_WRITES=1).",
      "Optionally limit with --glyphs Aacute,colon.",
    ],
    intention:
      "Keep components as components in the binary: smaller files and preserved reuse, per the VARC specification.",
    usefulFor: [
      "CJK and large families where composite data matters.",
      "Moving component translation variations from gvar into the VARC variation store.",
      "Inspection: the exported table round-trips through fontTools and Fontra.",
    ],
    where: [
      "MCP tool export_varc",
      "CLI: fontra-cli font export-varc ...",
      "Core API: fontra.core.varc.convertCompositesToVARC",
    ],
    related: ["variable-components", "part-health"],
  },

  // ------------------------------------------------------------------
  // Editor UI
  // ------------------------------------------------------------------
  {
    id: "image-crop",
    title: "Images: crop scans and sketches",
    category: "Editor UI",
    status: "new",
    since: "2026-12-30",
    summary:
      "Keep scans, photos and sketches in the font, crop letters from them with a shape, and place the crops in glyphs to draw over.",
    howToUse: [
      "Choose Font › Images, and add an image, drop one on the page, or paste one.",
      "Straighten it: drag with the Straighten tool (L) along a line that should be level. Adjust brightness and contrast, or make it black and white.",
      "Draw a crop around a letter with the rectangle (R), the ellipse (O) or the pen (P).",
      "Type the letter and press Enter. The crop becomes the background image of that glyph, at the height of the letter.",
      "Change the crop or the image at any time, and click “Update in glyphs”. The letter stays where you put it.",
      "To paste a crop yourself, copy it here, and paste it in a glyph.",
    ],
    intention:
      "Preparing drawings used to need another application. The original is never changed: a crop is only a shape on top of it.",
    usefulFor: [
      "Reviving a typeface from an old specimen, with all letters at the same scale.",
      "Drawing over your own sketches on paper.",
      "Cropping an image that is in a glyph already: right-click it and choose “Crop Image…”.",
    ],
    where: ["Font › Images", "Type Design → right-click menu → Crop Image…"],
    related: ["sketch-layer", "sketch-to-release"],
  },
  {
    id: "test-page",
    title: "Test Page: your font on paper",
    category: "Editor UI",
    status: "new",
    since: "2026-12-30",
    summary:
      "See your font on a real page, from A6 to B2, and make a page to present it: write, move and draw right on the paper.",
    howToUse: [
      "Choose Font › Test Page. The page starts with a sample text, so there is something to look at right away.",
      "Choose a format, such as A4 or B2, and set the margins.",
      "Click something on the page to choose it, and drag it where you want. Dotted lines show when it is in line with something else. Pull the squares to resize it, and the circle to turn it.",
      "Double-click a text to write on the page. Its size, line height, tracking, alignment and columns are in the panel at the right.",
      "The bar at the bottom has more: text, glyphs, rectangles, ellipses, polygons, stars, lines and arrows. Click one, or drag it onto the page.",
      "Double-click a shape or a glyph to move its points. That makes a copy on the page: the glyph in the font stays as it is. Click “Edit in the Font” to change the glyph itself.",
      "“Ready-made layouts” make a poster, the alphabet, a list of sizes or a list of masters. Everything in them can be changed.",
      "Click a color pair, or choose your own colors for the text and the background. The contrast tells you if the text is easy to read. Press X to swap the colors.",
      "Choose a master, or move the axis sliders, to test another weight of the font.",
      "Click “Save as PDF…” to print the page, or “Save as Picture…” to show it to somebody.",
    ],
    intention:
      "Letters that look right one by one can still make a restless page. You find that out in a real text, at a real size.",
    usefulFor: [
      "Checking spacing and color of the text at 9 or 10 points.",
      "Testing white letters on black, or on a colored background.",
      "Seeing which letters are still missing for a real text.",
      "Making a poster or a specimen page when your font is finished.",
    ],
    where: ["Font › Test Page"],
    related: ["image-crop"],
  },
  {
    id: "studio",
    title: "Studio: Workspaces and Tabs",
    category: "Editor UI",
    status: "new",
    since: "2026-12-26",
    summary:
      "Arrange the editor around your work: workspaces for each task, tabs at both sides, and panels as cards that you can move.",
    howToUse: [
      "Click Draw, Space, Learn or Focus in the bar at the top. Each workspace has its own tabs and tools.",
      "Click a tab to see its cards. Click the arrow of a card to fold or unfold it.",
      "Drag a card to another place or another tab. The … button of a card has more choices, such as Detach.",
      "Click + beside the tabs for a new tab, or “Add a module” at the bottom of a tab for another card.",
      "Click “Build your studio” to choose the tools, tabs and modules on one screen. Type a name and save it as your own workspace.",
      "Press Tab to hide everything around the canvas, and Tab again to bring it back.",
    ],
    intention:
      "Drawing, spacing and learning need different tools. Show what you need now, and keep the rest out of the way.",
    usefulFor: [
      "Giving the canvas more room on a small screen.",
      "Keeping your spacing panels together in one tab.",
      "Going back to a clean start: open “Workspace options” (…) and choose Reset.",
    ],
    where: [
      "Top bar → Draw, Space, Learn, Focus",
      "Top bar → Workspace options (…)",
      "Top bar → Build your studio",
    ],
    related: ["font-map", "screenshots", "settings-panel"],
  },
  {
    id: "font-map",
    title: "Font Map",
    category: "Editor UI",
    status: "new",
    since: "2026-12-26",
    summary:
      "See your letters as families that grow from a few key letters, with what is drawn and what comes next.",
    howToUse: [
      "Click Map in the top bar.",
      "Choose Lowercase, Capitals or Figures.",
      "Start with the two large letters, such as n and o. The lines show which letters grow from them.",
      "Grey letters are not drawn yet. Click “Next: draw …” to open the letter that the map suggests.",
      "Click any letter to open it on the canvas. Drag to move around, and scroll to zoom.",
      "Press Escape, or click “Back to the canvas”, to close the map.",
    ],
    intention:
      "Letters share parts. Draw the ones that decide the shapes first, and the others follow more easily.",
    usefulFor: [
      "Knowing which letter to draw next.",
      "Seeing how far you are, such as “12 of 26 drawn”.",
      "Finding the letters to check after you change the n.",
    ],
    where: ["Top bar → Map", "View menu → The font as one map"],
    related: ["studio", "sketch-to-release", "related-glyphs"],
  },
  {
    id: "screenshots",
    title: "Screenshots",
    category: "Editor UI",
    status: "new",
    since: "2026-12-26",
    summary: "Take a picture of your letters, look at it, then save or copy it.",
    howToUse: [
      "Click the camera in the status bar, at the bottom right.",
      "Choose what to show: Window (in the desktop app), Canvas, or Preview for only the text.",
      "Click “Save…” to keep the picture as a file, or Copy to paste it somewhere else.",
      "Click beside the picture, or press Escape, to close it.",
    ],
    intention: "Show your work, or keep a picture of today to compare with later.",
    usefulFor: [
      "Asking somebody for feedback.",
      "Keeping a record of how a letter changed.",
      "A clean picture of a word, without points and guides.",
    ],
    where: ["Status bar → camera", "View menu → Take a Screenshot"],
    related: ["studio", "proof-sheet"],
  },
  {
    id: "sidebar-rail",
    title: "Sidebar Rail: Scrolling and Grouping",
    category: "Editor UI",
    status: "new",
    since: "2026-12-05",
    summary:
      "The vertical tab rail now scrolls when crowded, uses denser tabs, and separates core panels from extension panels.",
    howToUse: [
      "Click a tab to open its panel; the rail scrolls the selected tab into view.",
      "A thin divider separates the core Fontra panels from plugin/extension panels.",
      "Scroll the rail with the wheel or trackpad when there are many panels.",
    ],
    intention:
      "Many plugins mean many tabs; the rail should stay usable instead of running off the screen.",
    usefulFor: [
      "Small screens with a full plugin load-out.",
      "Finding the panel you just opened in a long list.",
    ],
    where: ["Left and right sidebar tab rails"],
    related: ["settings-panel"],
  },
  {
    id: "toolbar-position",
    title: "Tools Toolbar Position",
    category: "Editor UI",
    status: "stable",
    summary:
      "The drawing-tools toolbar can sit at the top or the bottom of the editor, anchored to the visible viewport.",
    howToUse: [
      "Open the Settings panel (gear tab).",
      "Under Toolbar, toggle “Toolbar at Bottom”.",
      "“Show All Tools” flattens every subtool into the toolbar.",
    ],
    intention:
      "Give the hand a comfortable place for the tools and never hide them behind the window edge.",
    usefulFor: [
      "Tablet-style drawing with the toolbar near the bottom.",
      "Narrow windows: the toolbar wraps and stays in view instead of overflowing.",
    ],
    where: ["Settings panel → Toolbar"],
    related: ["settings-panel", "sidebar-rail"],
  },
  {
    id: "settings-panel",
    title: "Settings Panel",
    category: "Editor UI",
    status: "stable",
    summary:
      "One place for the theme, toolbar options, editor appearance layers and application behaviours.",
    howToUse: [
      "Click the gear tab in the left sidebar.",
      "Pick a theme, move the toolbar, toggle visualization layers or behaviour checkboxes.",
    ],
    intention: "Keep per-user preferences together and immediately applied.",
    usefulFor: [
      "Switching between light, dark, Figma, deep-dark and clean-light themes.",
      "Turning editor overlays on and off.",
    ],
    where: ["Left sidebar → gear tab"],
    related: ["toolbar-position", "sidebar-rail"],
  },
  {
    id: "font-versions",
    title: "Versions and Duplicate",
    category: "Editor UI",
    status: "new",
    since: "2026-12-30",
    summary:
      "Save versions of a font, see which glyphs changed, and go back with the whole font or with single glyphs.",
    howToUse: [
      "Choose File → “Save version…” (Ctrl+S, or Cmd+S on a Mac) and give it a name.",
      "Choose File → “Version history…” and click a version: the glyphs that changed since then are shown with both outlines.",
      "Click “Restore whole font”, or select some of the glyphs to restore only those. What you had before is saved in the list first.",
      "Choose “Open as a copy…” to compare a version with the font, or File → “Duplicate font…” for a copy of the font as it is now.",
    ],
    intention: "Try something bold without fear, and without folders full of “final-2” copies.",
    usefulFor: [
      "Trying other serifs or proportions, and keeping only the glyphs that got better.",
      "Finding out what you changed since last week.",
      "Starting a new family from an existing font.",
    ],
    where: [
      "File menu, in Type Design, the font overview and font info",
      "The versions are in the folder “Versions”, next to the font: keep it with the font when you move it",
    ],
    related: ["font-map"],
  },
  {
    id: "text-entry-panel",
    title: "Text Entry",
    category: "Editor UI",
    status: "stable",
    summary: "Type sample text and edit its glyphs in the canvas.",
    howToUse: [
      "Open the text-entry tab in the left sidebar.",
      "Type a string; the glyphs appear on the canvas, spaced with the font's metrics.",
      "Select a glyph on the canvas to edit it.",
    ],
    intention: "Design in context: judge rhythm and spacing on real strings, not isolated glyphs.",
    usefulFor: ["Testing spacing with “Hamburgefonstiv” or “nonn”.", "Editing while seeing neighbours."],
    where: ["Left sidebar → text-entry tab"],
    related: ["glyph-search-panel", "selection-info"],
  },
  {
    id: "glyph-search-panel",
    title: "Glyph Search",
    category: "Editor UI",
    status: "stable",
    summary: "Find a glyph by name or character and open it.",
    howToUse: [
      "Open the glyph-search tab in the left sidebar.",
      "Type a glyph name or paste a character.",
      "Click a result to select it.",
    ],
    intention: "Fast navigation in a large glyph set.",
    usefulFor: ["Jumping to a glyph without the overview.", "Checking whether a glyph already exists."],
    where: ["Left sidebar → glyph-search tab", "Font overview search"],
    related: ["text-entry-panel"],
  },
  {
    id: "designspace-navigation",
    title: "Designspace Navigation",
    category: "Editor UI",
    status: "stable",
    summary: "Move between masters, sources and axis locations of a variable font.",
    howToUse: [
      "Open the designspace-navigation tab in the left sidebar.",
      "Pick a source or drag the axis sliders.",
      "The canvas shows the interpolated instance at the current location.",
    ],
    intention: "Design at masters but judge at any point of the designspace.",
    usefulFor: ["Checking interpolation between masters.", "Editing a specific source layer."],
    where: ["Left sidebar → designspace-navigation tab"],
    related: ["selection-info", "variable-components"],
  },
  {
    id: "selection-info",
    title: "Selection Info",
    category: "Editor UI",
    status: "stable",
    summary:
      "Details and editable values for the current selection: points, components (including their location parameters), anchors, dimensions.",
    howToUse: [
      "Select something on the canvas.",
      "Open the selection-info tab in the right sidebar.",
      "Edit the numeric fields; the canvas updates live.",
    ],
    intention: "Numeric precision next to the drawing.",
    usefulFor: [
      "Setting component axis values for variable parts.",
      "Reading coordinates, bounds and transformations.",
    ],
    where: ["Right sidebar → selection-info tab"],
    related: ["variable-components", "transformation-panel"],
  },
  {
    id: "transformation-panel",
    title: "Transformation",
    category: "Editor UI",
    status: "stable",
    summary: "Move, scale, rotate and skew the selection numerically or with the buttons.",
    howToUse: [
      "Select contours, components or anchors.",
      "Open the transformation tab in the right sidebar.",
      "Enter values or use the transform buttons.",
    ],
    intention: "Exact transforms when dragging is not precise enough.",
    usefulFor: ["Mirroring a part.", "Scaling a component by an exact factor."],
    where: ["Right sidebar → transformation tab"],
    related: ["selection-info"],
  },
  {
    id: "glyph-note",
    title: "Glyph Note",
    category: "Editor UI",
    status: "stable",
    summary: "A per-glyph note stored with the font.",
    howToUse: [
      "Open the glyph-note tab in the right sidebar.",
      "Type a note; it is saved with the glyph's data.",
    ],
    intention: "Keep design decisions next to the glyph they concern.",
    usefulFor: ["Remembering “tighten this junction” between sessions.", "Handing a project to someone else."],
    where: ["Right sidebar → glyph-note tab"],
    related: ["related-glyphs"],
  },
  {
    id: "related-glyphs",
    title: "Related Glyphs",
    category: "Editor UI",
    status: "stable",
    summary: "Glyphs to compare with the one you are editing.",
    howToUse: [
      "Open the related-glyphs tab in the right sidebar.",
      "Click a related glyph to inspect it next to the current one.",
    ],
    intention: "Consistency is relative: compare a glyph with its neighbours.",
    usefulFor: ["Checking n against h, m and u.", "Spotting a stem that drifted."],
    where: ["Right sidebar → related-glyphs tab"],
    related: ["glyph-note"],
  },
  {
    id: "characters-glyphs-panel",
    title: "Characters & Glyphs",
    category: "Editor UI",
    status: "stable",
    summary: "Browse encoded characters and their glyphs.",
    howToUse: [
      "Open the characters-glyphs tab in the right sidebar.",
      "Pick a character to select its glyph.",
    ],
    intention: "Bridge Unicode text and glyph names.",
    usefulFor: ["Finding the glyph for a character.", "Checking encoding coverage."],
    where: ["Right sidebar → characters-glyphs tab"],
    related: ["glyph-search-panel"],
  },
  {
    id: "shape-coach",
    title: "Shape Coach and snapping",
    category: "Editor UI",
    status: "stable",
    summary: "Shows which lines, curves and handles can be better, and explains how.",
    howToUse: [
      "Open the Shape Coach tab in the right sidebar and edit a glyph.",
      "Green lines sit on the baseline or another line; orange ones miss it.",
      "Select a marked point to read a short tip, or press Fix it for me.",
      "Points and handles snap while you drag. Hold Ctrl or Cmd to move freely.",
    ],
    intention: "Learn to see small drawing mistakes while you draw.",
    usefulFor: ["Getting stems onto the baseline.", "Learning where handles belong."],
    where: ["Right sidebar → Shape Coach tab"],
    related: ["speedpunk"],
  },
  {
    id: "speedpunk",
    title: "Speed Punk (curvature)",
    category: "Editor UI",
    status: "stable",
    summary: "Curvature visualization for curve quality.",
    howToUse: [
      "Open the speedpunk tab in the right sidebar.",
      "Select a glyph with curves; the curvature comb shows on the canvas.",
    ],
    intention: "Make curvature continuity visible.",
    usefulFor: ["Fixing kinks at curve joins.", "Balancing contrast in a bowl."],
    where: ["Right sidebar → speedpunk tab"],
    related: ["curve-trajectory"],
  },
  {
    id: "brush-tool",
    title: "Brush Tool",
    category: "Editor UI",
    status: "stable",
    summary: "Free-hand drawing with brush settings.",
    howToUse: [
      "Pick the brush tool in the toolbar.",
      "Draw on the canvas; tune the brush in the brush panel.",
    ],
    intention: "Sketch shapes quickly, then refine them with the point tools.",
    usefulFor: ["Roughing a new letter.", "Sketching calligraphic shapes."],
    where: ["Tools toolbar", "Right sidebar → brush panel"],
    related: ["sketch-layer"],
  },
  {
    id: "shape-builder",
    title: "Shape Builder Tool",
    category: "Editor UI",
    status: "new",
    since: "2026-12-25",
    summary:
      "Merge or cut away the pieces of overlapping shapes by dragging across them, right on the glyph.",
    howToUse: [
      "Double-click a glyph to edit it, then pick the Shape Builder tool in the toolbar, or press Shift+M.",
      "Point at overlapping shapes: the piece under the pointer lights up.",
      "Drag across pieces to merge them into one shape. Drag across a counter to fill it.",
      "Hold Alt and click or drag to erase pieces instead. The highlight turns red.",
      "Press Escape while dragging to cancel. Undo works as usual.",
    ],
    intention:
      "Build letters from simple shapes, without having to think about which path operation to use.",
    usefulFor: [
      "Joining a stem and a bowl.",
      "Trimming the bits that stick out where strokes cross.",
      "Building geometric letters from circles and rectangles.",
    ],
    where: ["Tools toolbar", "Shift+M"],
    related: ["transformation-panel", "brush-tool"],
  },
  {
    id: "smart-shapes",
    title: "Smart Shapes",
    category: "Editor UI",
    status: "new",
    since: "2027-01-02",
    summary:
      "Draw circles, stars, bowls, arches and stems, and keep changing them with sliders afterwards.",
    howToUse: [
      "Double-click a glyph to edit it, and open Smart Shapes in the right sidebar.",
      "Choose a shape, and drag on the canvas to draw it. Hold Shift for the same width and height.",
      "Move the sliders. The shape changes while you look at it.",
      "Move or stretch the shape as usual. Select it later to get its sliders back, also after saving.",
      "Combine shapes with the Shape Builder to make a letter.",
    ],
    intention:
      "Get from nothing to the first letters in minutes, with parts that fit together.",
    usefulFor: [
      "The first n and o of a new font.",
      "Trying how thick a stem should be.",
      "Dots, stars and other symbols.",
    ],
    where: ["Right sidebar → Smart Shapes", "Tools toolbar"],
    related: ["shape-builder", "curve-harmonizer", "shape-effects"],
  },
  {
    id: "curve-harmonizer",
    title: "Curve Harmonizer",
    category: "Editor UI",
    status: "new",
    since: "2027-01-02",
    summary:
      "Make the curves of a letter flow with one click, and set how round or square they are.",
    howToUse: [
      "Double-click a glyph to edit it, and open Curve Harmonizer in the right sidebar.",
      "Click “Harmonize Curves”, or press Shift+H. Flow shows how well the curves run into each other.",
      "Choose a curve, from soft to square, or move the Fullness slider.",
      "Select some points first to change only their curves.",
      "Type a letter at “Same curves as” to give this letter the curves of that one.",
    ],
    intention:
      "Smooth curves take years of practice. Get them now, and see what makes them smooth.",
    usefulFor: [
      "Cleaning up a traced or a quickly drawn letter.",
      "Giving all round letters the same character.",
      "Turning a geometric font into a squarer one.",
    ],
    where: [
      "Right sidebar → Curve Harmonizer",
      "Shift+H",
      "Type Design → right-click menu",
    ],
    related: ["speedpunk", "shape-coach", "smart-shapes"],
  },
  {
    id: "shape-effects",
    title: "Shape Effects",
    category: "Editor UI",
    status: "new",
    since: "2027-01-02",
    summary:
      "Live symmetry, thicker or thinner strokes, pucker and bloat, and repeated shapes.",
    howToUse: [
      "Double-click a glyph to edit it, and open Shape Effects in the right sidebar.",
      "Turn on live symmetry, and drag a point of a symmetric shape. Its mirror image moves along.",
      "Move the Stems or Horizontals slider to make strokes thicker or thinner. The height stays the same.",
      "Set the copies, distance and turn, and click “Repeat shape”.",
    ],
    intention: "Do once what would otherwise take two, four or twelve times the work.",
    usefulFor: [
      "A first bold from a regular: the points stay compatible.",
      "Drawing an o, an A or a T from one half.",
      "Patterns, flowers and asterisks.",
    ],
    where: ["Right sidebar → Shape Effects"],
    related: ["smart-shapes", "stroke-weight"],
  },
  {
    id: "stroke-weight",
    title: "Stroke Weight Tool",
    category: "Editor UI",
    status: "new",
    since: "2026-12-25",
    summary:
      "Draw a single line, give it a weight, and keep editing the line until the letter looks right.",
    howToUse: [
      "Double-click a glyph to edit it, and draw an open line with the Pen Tool.",
      "Pick the Stroke Weight tool in the toolbar, or press Shift+W.",
      "Click the line to give it a weight, or drag away from it to make it thicker.",
      "Use the up and down arrow keys for small steps. Hold Shift for steps of 10.",
      "Choose the ends and corners in the Stroke Weight panel.",
      "Move the points of the line as usual. The weight follows.",
      "Export the font whenever you like. The exported font gets shapes, and your own font keeps the lines.",
      "Press Enter if you want to turn the line into a shape yourself, for example to edit its outline.",
    ],
    intention:
      "Think about the skeleton of a letter first, and about its thickness second.",
    usefulFor: [
      "Letters with one even thickness.",
      "Trying several weights before you draw outlines.",
      "Learning how a letter is built.",
    ],
    where: ["Tools toolbar", "Right sidebar → Stroke Weight"],
    related: ["puppet-stroke", "brush-tool", "shape-builder"],
  },
  {
    id: "curve-trajectory",
    title: "Curve Trajectory",
    category: "Editor UI",
    status: "stable",
    summary: "Shape a curve by editing its trajectory rather than individual points.",
    howToUse: [
      "Select a curve segment.",
      "Adjust the trajectory with the curve-trajectory tool.",
    ],
    intention: "Think in curves, not in control points.",
    usefulFor: ["Smoothing a segment while keeping its endpoints.", "Refining a bowl quickly."],
    where: ["Tools toolbar", "Right sidebar → curve-trajectory panel"],
    related: ["speedpunk"],
  },
  {
    id: "cjk-design-frame",
    title: "CJK Design Frame",
    category: "Editor UI",
    status: "stable",
    summary: "Design frames and guides for CJK glyphs.",
    howToUse: [
      "Open a CJK glyph.",
      "Use the design frame to position the glyph inside its em box.",
    ],
    intention: "CJK glyphs need their own proportion system (the em square, not Latin x-height).",
    usefulFor: ["Centering a Han character.", "Checking the em-box proportions."],
    where: ["Type Design overlay"],
    related: ["designspace-navigation"],
  },
  {
    id: "kerning-manager",
    title: "Kerning Manager",
    category: "Editor UI",
    status: "new",
    since: "2026-12-16",
    summary:
      "One panel for the kerning of the whole font: groups, pairs and exceptions.",
    howToUse: [
      "Open the Kerning Manager tab in the right sidebar.",
      "Filter by glyph or group name.",
      "Drag a glyph to another group to move it, or delete a pair.",
      "Click Compress to fold glyph pairs into group pairs where the values do not conflict.",
    ],
    intention:
      "Kerning is easier to keep consistent when you can see all of it at once.",
    usefulFor: [
      "Finding exceptions you forgot about.",
      "Moving a glyph to the right group.",
      "Making a long list of pairs shorter.",
    ],
    where: [
      "Right sidebar → Kerning Manager",
    ],
    related: [
      "proof-sheet",
      "metrics-keys",
    ],
  },
  {
    id: "metrics-keys",
    title: "Metrics Keys",
    category: "Editor UI",
    status: "new",
    since: "2026-12-16",
    summary:
      "Link the spacing of one glyph to another, such as the left side of h to n.",
    howToUse: [
      "Open a glyph, then open Selection Info in the right sidebar.",
      "Type an expression such as =n or =n+10 under “Sidebearing keys” or “Width key”.",
      "To apply the link, now or after the source glyph changes, select the linked glyphs in the font overview and choose Edit → Update Metrics.",
    ],
    intention:
      "Letters with the same side should have the same space, without typing the number twice.",
    usefulFor: [
      "Spacing h, m and r like n.",
      "Giving accented letters the spacing of their base.",
    ],
    where: [
      "Right sidebar → Selection Info",
      "Font overview → Edit → Update Metrics",
    ],
    related: [
      "selection-info",
      "cadence-spacer",
      "kerning-manager",
    ],
  },
  {
    id: "outline-checks",
    title: "Outline Checks",
    category: "Editor UI",
    status: "new",
    since: "2026-12-16",
    summary:
      "Marks common outline mistakes on the glyph: missing extremes, wrong direction, tiny segments and open contours.",
    howToUse: [
      "Open Settings in the left sidebar and switch on “Outline Checks”.",
      "Open a glyph and look at the marks.",
      "Repair many glyphs at once from the Edit menu of the font overview.",
    ],
    intention:
      "Find mistakes while you draw, not after the export.",
    usefulFor: [
      "Checking a glyph before you call it finished.",
      "Cleaning up traced or imported outlines.",
    ],
    where: [
      "Left sidebar → Settings → Type Design appearance",
      "Font overview → list view",
      "Font overview → Edit menu",
    ],
    related: [
      "compatibility-badges",
      "triangle-guardian",
    ],
  },
  {
    id: "compatibility-badges",
    title: "Interpolation Compatibility",
    category: "Editor UI",
    status: "new",
    since: "2026-12-16",
    summary:
      "Shows which glyphs do not interpolate between masters, and what differs.",
    howToUse: [
      "Set the font overview to its list view and look for warnings.",
      "Rest the pointer on a warning to read what differs.",
      "Open the glyph: contours that do not match are outlined in red.",
    ],
    intention:
      "An incompatible glyph breaks a variable font. It should be easy to find and to understand.",
    usefulFor: [
      "Checking a second master before you draw more of it.",
      "Finding a contour with a missing point.",
    ],
    where: [
      "Font overview → list view",
      "Type Design overlay",
    ],
    related: [
      "designspace-navigation",
      "outline-checks",
    ],
  },
  {
    id: "proof-sheet",
    title: "Proof Sheet",
    category: "Editor UI",
    status: "new",
    since: "2026-12-16",
    summary:
      "A printable sheet with your text at several sizes, spacing strings and kerning samples.",
    howToUse: [
      "Open Text Entry in the left sidebar and scroll to Proofing.",
      "Pick a spacing or kerning string, or type your own text.",
      "Click “Print proof sheet…” and print it or save it as a PDF.",
    ],
    intention:
      "Problems that hide on the screen show up on paper.",
    usefulFor: [
      "Judging spacing at small sizes.",
      "Sharing a sample with somebody.",
    ],
    where: [
      "Left sidebar → Text Entry → Proofing",
    ],
    related: [
      "text-entry-panel",
      "kerning-manager",
    ],
  },
  {
    id: "puppet-stroke",
    title: "Puppet Stroke",
    category: "Editor UI",
    status: "new",
    since: "2026-12-09",
    summary:
      "Draw a letter as a line of dots. The outline follows the dots, and each dot has its own thickness.",
    howToUse: [
      "Open an empty glyph and choose Puppet Stroke among the brushes.",
      "Click to place dots along the line of the letter.",
      "Drag a dot to move it. Hold Alt and drag it to change the thickness.",
      "An existing outline is replaced, so start with an empty glyph.",
    ],
    intention:
      "Try out the skeleton of a letter before you worry about its outline.",
    usefulFor: [
      "Exploring proportions quickly.",
      "Rounded and hand-drawn styles.",
    ],
    where: [
      "Tools toolbar → brushes → Puppet Stroke",
      "Right sidebar → Brush Settings",
    ],
    related: [
      "brush-tool",
      "sketch-layer",
    ],
  },
  {
    id: "quick-menu",
    title: "Quick Menu",
    category: "Editor UI",
    status: "stable",
    summary:
      "A round menu that opens at the pointer, with common editing commands.",
    howToUse: [
      "Point at the canvas and press Q.",
      "Click a command, or press Escape to close the menu.",
    ],
    intention:
      "Keep your eyes on the letter instead of travelling to a menu.",
    usefulFor: [
      "Cut, copy, paste and delete.",
      "Adding anchors and components while drawing.",
    ],
    where: [
      "Type Design → Q",
    ],
    related: [
      "toolbar-position",
    ],
  },
  {
    id: "reference-font",
    title: "Reference Font",
    category: "Editor UI",
    status: "stable",
    summary:
      "Shows a letter of another font behind the one you are drawing.",
    howToUse: [
      "Open Reference Font in the left sidebar.",
      "Drop a .ttf, .otf, .woff or .woff2 file on the list and click it.",
      "Open a glyph. The same letter of the reference appears behind it.",
    ],
    intention:
      "Learn proportions by comparing, letter by letter.",
    usefulFor: [
      "Checking the width of a letter.",
      "Studying how a classic solves a detail.",
    ],
    where: [
      "Left sidebar → Reference Font",
    ],
    related: [
      "related-glyphs",
      "sketch-layer",
    ],
  },

  // ------------------------------------------------------------------
  // Automation & export
  // ------------------------------------------------------------------
  {
    id: "workflow-cli",
    title: "fontra-workflow (automation pipeline)",
    category: "Automation & export",
    status: "stable",
    summary:
      "A YAML/JSON pipeline: read a font, run filter actions, write outputs. The same actions are available programmatically.",
    howToUse: [
      "Write a YAML file with steps: an input (fontra-read), filters (e.g. convert-to-quadratics) and an output.",
      "Run: fontra-workflow myfont.yaml --output-dir out/",
      "See docs/workflow-actions.md for every action.",
    ],
    intention: "Repeatable, scriptable font processing without a GUI.",
    usefulFor: [
      "Batch processing many fonts.",
      "Chaining the same steps the editor offers (composition, features, subsetting, axes).",
    ],
    where: ["CLI: fontra-workflow", "Docs: docs/workflow-actions.md"],
    related: ["mcp-server", "varc-export"],
  },
  {
    id: "mcp-server",
    title: "Fontra MCP server",
    category: "Automation & export",
    status: "stable",
    summary:
      "Exposes a Fontra font to AI agents over the Model Context Protocol: read fonts and glyphs, analyze them, and (gated) write.",
    howToUse: [
      "Start: python -m fontra_mcp.server --root <fonts-dir>",
      "Writes are off unless FONTRA_MCP_ALLOW_WRITES=1; every write tool is dry-run by default.",
      "Use the tools from an MCP client (e.g. OpenCode).",
    ],
    intention: "Let an agent inspect and edit a font through the same backend the editor uses.",
    usefulFor: [
      "Agent-assisted design and audits.",
      "Scriptable inspection from an AI client.",
    ],
    where: ["fontra-mcp/", "CLI: fontra-cli"],
    related: ["workflow-cli", "part-library"],
  },
  {
    id: "export-as",
    title: "Export As",
    category: "Automation & export",
    status: "stable",
    summary:
      "Export the project to other formats (designspace + UFO, Fontra, Glyphs, OTF, TTF, WOFF2, ...) from the File menu or project manager.",
    howToUse: [
      "File → Export As, or the project manager's export action.",
      "Pick the target format.",
    ],
    intention: "Your data is yours: get it out in the format the next tool needs.",
    usefulFor: ["Handing off to fontmake or Glyphs.", "Shipping web fonts (WOFF2)."],
    where: ["File menu", "Project manager"],
    related: ["varc-export", "workflow-cli"],
  },
  {
    id: "auto-features",
    title: "Automatic OpenType Features",
    category: "Automation & export",
    status: "new",
    since: "2026-12-16",
    summary:
      "Writes feature code, such as ligatures, small caps and stylistic sets, from the names of your glyphs.",
    howToUse: [
      "Name glyphs with a suffix, such as a.ss01 or a.smcp.",
      "Choose Font → OpenType Features and click “Generate from glyph names”.",
      "Review the changes and click Apply. Code above “# Automatic Code” is kept.",
    ],
    intention:
      "You should not have to learn feature code to ship an alternate letter.",
    usefulFor: [
      "Stylistic sets and small caps.",
      "Ligatures such as f_i.",
    ],
    where: [
      "Font menu → OpenType Features",
    ],
    related: [
      "feature-builder",
      "export-as",
    ],
  },
  {
    id: "feature-builder",
    title: "Feature Builder",
    category: "Automation & export",
    status: "new",
    since: "2026-12-30",
    summary:
      "Adds ligatures, small capitals, fractions and other OpenType features without code. You see each one on your own letters first.",
    howToUse: [
      "Choose the Features workspace at the top of the editor.",
      "Pick a feature. The example shows what it does, and “On your own letters” shows it in your font.",
      "Is a glyph missing? Click “Make it” and the app makes a first version for you to draw over.",
      "Click “Add to my font”. The result appears on the canvas, and Undo takes it back.",
      "Open “See the code” to read what the app wrote, line by line.",
    ],
    intention:
      "A first feature should take a minute. You see the result, and the code comes after that.",
    usefulFor: [
      "Your first ligature or stylistic set.",
      "Finding out which features your font is ready for.",
      "Learning feature code from your own letters.",
    ],
    where: ["Features workspace → Features"],
    related: ["feature-code", "auto-features", "opentype-course"],
  },
  {
    id: "feature-code",
    title: "Feature Code beside the canvas",
    category: "Automation & export",
    status: "new",
    since: "2026-12-30",
    summary:
      "The OpenType code of the font next to your letters, with snippets, an explanation of each line and help with mistakes.",
    howToUse: [
      "Choose the Features workspace. The code is on the right.",
      "Click “Snippets” and pick one. It says so when your font doesn't have the glyphs of the example yet.",
      "Press Tab to go from one part of the snippet to the next.",
      "Click a line to read what it does, under the code.",
      "Click a message to go to the mistake.",
    ],
    intention:
      "Code is easier to learn when every line says what it does and the letters are next to it.",
    usefulFor: [
      "Writing rules that the Feature Builder doesn't have.",
      "Repairing a mistake that stops all features.",
    ],
    where: ["Features workspace → Code", "Font menu → OpenType Features (larger)"],
    related: ["feature-builder", "auto-features", "opentype-course"],
  },

  // ------------------------------------------------------------------
  // Learning & help
  // ------------------------------------------------------------------
  {
    id: "feature-guide",
    title: "Feature Guide",
    category: "Learning & help",
    status: "new",
    since: "2026-12-05",
    summary:
      "This searchable page: every Fontra feature with how to use it, why it exists and what it is good for.",
    howToUse: [
      "Help → Feature Guide (opens in its own window).",
      "Search by name, description or UI location.",
      "Filter by status (New / Beta / Stable) or category.",
      "Click a related feature to jump to it.",
      "Start a mini tutorial to follow the steps in the editor.",
    ],
    intention:
      "One maintained inventory of what Fontra can do, so new work is explained and nothing gets built twice.",
    usefulFor: [
      "Discovering features you did not know existed.",
      "Checking a feature's status before relying on it.",
      "Contributors: add an entry whenever a feature is added.",
    ],
    where: ["Help menu", "/featureguide.html"],
    related: ["type-design-school", "fontra-tutorials"],
  },
  {
    id: "type-design-school",
    title: "Type Design School",
    category: "Learning & help",
    status: "stable",
    summary:
      "A ten-phase course in type design, in the right sidebar: from seeing a typeface to shipping a family.",
    howToUse: [
      "Open the course tab in the right sidebar.",
      "Read the phase, do the practice, tick the checklist.",
      "Progress is saved in the browser (localStorage).",
    ],
    intention: "A structured path for a solo learner, inside the tool where you practise.",
    usefulFor: ["Learning the full process.", "Working through one milestone at a time."],
    where: ["Right sidebar → Type Design School", "Plugin: type-design-course"],
    related: ["fontra-tutorials", "feature-guide"],
  },
  {
    id: "fontra-tutorials",
    title: "Fontra Tutorials",
    category: "Learning & help",
    status: "stable",
    summary:
      "Interactive tours that point at the real UI: Type Design, font info and font overview.",
    howToUse: [
      "Open the tutorials tab in the right sidebar.",
      "Pick a tour; the bubbles point at the controls as you go.",
    ],
    intention: "Learn the interface by using it, not by reading a manual.",
    usefulFor: ["First run.", "Coming from Glyphs or RoboFont (dedicated tours)."],
    where: ["Right sidebar → Tutorials", "Plugin: fontra-tutorials"],
    related: ["type-design-school", "feature-guide"],
  },
  {
    id: "pro-advice",
    title: "Pro Advice (coach)",
    category: "Learning & help",
    status: "stable",
    summary:
      "Contextual design advice from the fontra-coach knowledge base: tips, optical corrections, common mistakes, glyph DNA.",
    howToUse: [
      "Open the pro-advice tab in the right sidebar.",
      "Read the phase, tips and mistakes for the current glyph.",
      "In MCP, call get_glyph_tips, get_pro_advice or get_glyph_dna.",
    ],
    intention: "A coach beside you that explains the *why* of each decision.",
    usefulFor: ["Avoiding known mistakes.", "Understanding a glyph's role in the family."],
    where: ["Right sidebar → pro-advice tab", "MCP tools / CLI guide commands"],
    related: ["type-design-school", "plan-recipe"],
  },
  {
    id: "sketch-to-release",
    title: "Sketch to Release",
    category: "Learning & help",
    status: "new",
    since: "2026-12-25",
    summary:
      "Twelve stages that carry your own font from the first sketch to a release, with checks that read the open font.",
    howToUse: [
      "Open Sketch to Release in the right sidebar.",
      "Write the brief, then follow the stages in order.",
      "Use the checks to see what is still to do.",
    ],
    intention:
      "The School teaches the subject. This is the plan for the font you are making.",
    usefulFor: [
      "Knowing what to do next.",
      "Having a working eight-letter font early.",
    ],
    where: [
      "Right sidebar → Sketch to Release",
      "Plugin: sketch-to-release",
    ],
    related: [
      "type-design-school",
      "fontra-tutorials",
    ],
  },

  {
    id: "opentype-course",
    title: "OpenType Features Course",
    category: "Learning & help",
    status: "new",
    since: "2026-12-25",
    summary:
      "26 short lessons about ligatures, small capitals, alternates, fractions and kerning, with code that you can run and change.",
    howToUse: [
      "Open OpenType Features in the Learn tab.",
      "On Course, click the first lesson. Change the code and watch the result.",
      "Do the exercise and click “Check my code”. Ask for a hint when you are stuck.",
      "Use Reference to look up a feature.",
      "Use “My font” to see which features work in the open font.",
    ],
    intention:
      "Features look like programming, but most are a few lines. Practise on a small font that comes with the course, so your own font is safe.",
    usefulFor: [
      "Writing your first ligature.",
      "Finding out why a feature does nothing.",
      "Understanding the code that “Generate from glyph names” writes.",
    ],
    where: ["Learn tab → OpenType Features", "Plugin: opentype-course"],
    related: [
      "feature-builder",
      "auto-features",
      "type-design-school",
      "variable-components-course",
    ],
  },
  {
    id: "variable-components-course",
    title: "Variable Components Course",
    category: "Learning & help",
    status: "new",
    since: "2026-12-25",
    summary:
      "13 short lessons and a workshop: draw one stroke that you can adjust, and build a whole word from it.",
    howToUse: [
      "Open the Variable Components panel.",
      "On Course, click the first lesson. Move the sliders and watch the letter change.",
      "Do the exercise and click Check.",
      "On Workshop, choose a letter and set its strokes yourself.",
      "Click “Put this letter in my font” to add it as new glyphs. Your own letters stay as they are.",
    ],
    intention:
      "One adjustable stroke in many letters keeps them alike, and one change reaches them all.",
    usefulFor: [
      "Understanding variable components before you use them in your font.",
      "Script letters that repeat the same stroke.",
    ],
    where: ["Panel → Variable Components", "Plugin: variable-components"],
    related: ["variable-components", "component-from-selection", "opentype-course"],
  },
  {
    id: "type-revival",
    title: "Type Revival",
    category: "Learning & help",
    status: "new",
    since: "2026-12-30",
    summary:
      "A course about bringing an old typeface back, from finding a source to releasing the font, in English and French. Its light table puts the letters of a scanned page behind your own.",
    howToUse: [
      "Open the Type Revival panel.",
      "On Course, click the first lesson. Each ends with a question or an exercise.",
      "On Light table, choose one of the two old alphabets, or click “Open a scan…” and measure your own page.",
      "Choose letters and click “Place … letters behind my glyphs”. They get the right size and stand on the baseline.",
      "On Revival file, note where the letters come from. The checks below it show what is still missing.",
    ],
    intention:
      "Most of the work in a revival happens before the first point: choosing a source, measuring it and deciding what must survive.",
    usefulFor: [
      "Drawing a font after an old book or specimen.",
      "Putting a whole scanned alphabet behind your glyphs at one scale.",
      "Learning to see what belongs to the type and what to the printing.",
    ],
    where: ["Learn tab → Type Revival", "Plugin: type-revival"],
    related: [
      "image-crop",
      "type-design-school",
      "opentype-course",
      "variable-components-course",
    ],
  },

  // ------------------------------------------------------------------
  // Plugins
  // ------------------------------------------------------------------
  {
    id: "control-grid",
    title: "Control Grid",
    category: "Plugins",
    status: "new",
    since: "2026-12-24",
    summary:
      "A construction grid behind a glyph, with presets, metric lines, colors and opacity.",
    howToUse: [
      "Open Control Grid in the right sidebar and tick “Show grid”.",
      "Pick a preset, or set the number of columns and rows.",
      "Tick “Snap to metrics” to follow the font's own lines.",
      "Save your settings as a preset.",
    ],
    intention:
      "Construct letters on a system you can see.",
    usefulFor: [
      "Geometric letters and logos.",
      "Keeping proportions equal between letters.",
    ],
    where: [
      "Right sidebar → Control Grid",
      "Ctrl+Shift+G",
      "Plugin: control-grid",
    ],
    related: [
      "sketch-layer",
      "triangle-guardian",
    ],
  },
  {
    id: "cadence-spacer",
    title: "Cadence Spacer",
    category: "Plugins",
    status: "stable",
    summary:
      "Auto-spacing: applies a Cadence Unit Spacing Table (CUST) to sidebearings, measured against the stem rhythm of a reference lowercase at a beam height.",
    howToUse: [
      "Open the Cadence panel in the right sidebar.",
      "Pick or load a CUST table and a beam height.",
      "Preview the per-glyph result, then apply.",
      "“Revert last run” takes a whole run back.",
    ],
    intention: "Fast, consistent base spacing before kerning.",
    usefulFor: ["Setting a first rhythm.", "Re-spacing after a design change."],
    where: ["Right sidebar → Cadence", "Plugin: cadence-spacer"],
    related: ["commonform", "pro-advice"],
  },
  {
    id: "commonform",
    title: "Commonform",
    category: "Plugins",
    status: "stable",
    summary:
      "Finds the shapes a typeface reuses (the common forms) across the whole font and reports how far the copies have drifted apart.",
    howToUse: [
      "Open the Commonform panel in the right sidebar.",
      "Search for a shape or pick a glyph.",
      "Review the matches and their drift; fix the outliers.",
    ],
    intention: "Consistency is a property of the whole font, not one glyph.",
    usefulFor: ["Finding a bowl that drifted.", "Proving two glyphs really match."],
    where: ["Right sidebar → Commonform", "Plugin: commonform"],
    related: ["cadence-spacer", "part-health"],
  },
  {
    id: "umarks",
    title: "U+Marks",
    category: "Plugins",
    status: "stable",
    summary: "A mark and anchor placement assistant for the edited glyph.",
    howToUse: [
      "Open the U+Marks panel in the right sidebar.",
      "Work through the mark/anchor placements it proposes.",
    ],
    intention: "Diacritics and marks need consistent anchors; the assistant keeps them so.",
    usefulFor: ["Building accented glyphs.", "Checking anchor names and positions."],
    where: ["Right sidebar → U+Marks", "Plugin: fontra-umarks"],
    related: ["pro-advice"],
  },
  {
    id: "sketch-layer",
    title: "Sketch Layer",
    category: "Plugins",
    status: "stable",
    summary:
      "Draw free-hand sketches on top of glyphs; strokes live in glyph coordinates and are saved in the font.",
    howToUse: [
      "Press S to toggle drawing mode.",
      "Sketch over the glyph; strokes follow it when you edit or move it.",
      "Press E for the eraser, Ctrl+Z to undo a stroke and Escape to stop.",
      "Use Export… in the panel to save your sketches to a file.",
    ],
    intention: "Sketch and outline in the same space.",
    usefulFor: ["Tracing a reference.", "Planning a shape before drawing it."],
    where: ["Type Design overlay", "Plugin: sketch-layer"],
    related: ["brush-tool"],
  },
  {
    id: "triangle-guardian",
    title: "Triangle Guardian",
    category: "Plugins",
    status: "stable",
    summary:
      "Visualizes the Adobe control-point triangle guideline on cubic Bézier segments, flagging handles outside the recommended boundary.",
    howToUse: [
      "Open the Triangle Guardian panel in the right sidebar.",
      "Select a glyph with cubic curves; out-of-bound handles are flagged.",
      "Click a row to select its curve, or click “Fix all handles”.",
      "Click “Check all glyphs” to go through the whole font.",
    ],
    intention: "Catch awkward handles early, when they are cheap to fix.",
    usefulFor: ["Improving curve quality.", "Learning where handles belong."],
    where: ["Right sidebar → Triangle Guardian", "Plugin: triangle-guardian"],
    related: ["speedpunk"],
  },
];

export const FEATURE_CATEGORIES = [
  "Components",
  "Editor UI",
  "Automation & export",
  "Learning & help",
  "Plugins",
];
