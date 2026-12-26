# Making the font editor easier for beginners

24 December 2026

## What to build first

Your app already contains more teaching material than any editor in this comparison, but a new user never sees it. The two learning plug-ins are switched off on a fresh install. So the first job is to connect and reveal what exists, not to write more lessons.

Effort is my estimate for one developer: S is days, M is one to three weeks, L is a month or more. Nothing here removes a feature; advanced tools are tucked away until wanted.

| Rank | Upgrade                                               | Why it helps a beginner                                     | Effort |
| ---- | ----------------------------------------------------- | ----------------------------------------------------------- | ------ |
| 1    | Turn on the course and tutorials for new users        | They exist today and are hidden                             | S      |
| 2    | Start screen with starter fonts                       | "New Font" now opens a save dialog, then an empty font      | M      |
| 3    | Beginner workspace with a one-click switch to Full    | 10 tools and 14 panels are registered at once today         | M      |
| 4    | "Check my letter" in plain words, with fix buttons    | Your checks exist but are off, and only draw coloured marks | M      |
| 5    | "Try my font" button                                  | A usable font in hand is the reward that keeps people going | S      |
| 6    | Real words from the letters drawn so far              | Shows rhythm early, when it is cheap to fix                 | S      |
| 7    | Letter path: draw n, then build h, m, u and r from it | Answers "which letter do I draw next?"                      | L      |
| 8    | Spacing practice that explains the answer             | Spacing is a separate skill nobody expects                  | M      |
| 9    | Hints and plain-language term cards in context        | Help arrives at the moment of need                          | M      |
| 10   | Photo of a sketch to editable outline                 | Lets people start on paper                                  | L      |

Ranks 1, 5 and 6 are small enough to ship together as a first release.

## What your app already does

This comes from reading the code at commit `42c83a04b` plus your uncommitted changes. I did not run the app.

| Already there                                                                      | What stops a beginner from benefiting                                                                                |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Type Design School: 10 phases, 32 lessons, 44 glossary terms                       | A plug-in, and the default plug-in list is empty (`application-settings.js`)                                         |
| Tutorials, including a 20-minute "Your first font" lesson that waits for each step | Same: off until someone finds it in Application Settings. The welcome tour only offers itself once the plug-in is on |
| Glyph advice panel: tips and common mistakes for 52 glyphs                         | Shows fixed text. It does not look at what the person drew                                                           |
| Outline checks: missing extremes, wrong direction, tiny segments, open contours    | The layer is off by default and draws coloured marks                                                                 |
| `glyph_analysis.py`: measures stems, bowls and overshoot                           | Used by the AI-agent server (`fontra-mcp`), not by any editor panel                                                  |
| Guided Studio: preset to export in five steps                                      | The automation, QA and export steps ask the user to copy a config file and a terminal command                        |
| Cadence auto-spacing, Sketch Layer, Control Grid                                   | Also plug-ins that start switched off                                                                                |

Two details to fix along the way:

- Some tutorial steps name the Mac key ⌘, which a Windows user does not have. That plug-in is by U+Type, so suggest the fix to them rather than editing it.
- Your outline check expects outer contours to run clockwise. Glyphs' [path tutorial](https://glyphsapp.com/learn/drawing-good-paths) teaches counter-clockwise. Confirm which one you want, because beginners will follow both.

## How the major editors treat a beginner

The easy tools hide font complexity and hit a ceiling. The professional tools have no ceiling and leave teaching to websites. No editor here clearly does both, and that is your opening.

| Editor                                                               | Runs on                | Price                                                                                                                                   | What helps a beginner                                                                                                                                                                  | What gets in the way                                                                                                                      |
| -------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [Glyphs 4](https://glyphsapp.com/buy)                                | Mac                    | €319, students €159                                                                                                                     | [Ordered "Getting Started" tutorials](https://glyphsapp.com/learn); [toolbar regrouped with key tools on top](https://glyphsapp.com/news/glyphs-4-create-love-the-process)             | Teaching lives on the website                                                                                                             |
| [Glyphs Mini 2](https://glyphsapp.com/buy)                           | Mac                    | €49                                                                                                                                     | A small set of features; Thomas Phinney calls it ["probably the easiest of the lot"](https://typedrawers.com/discussion/5606/type-design-apps-software-for-young-people) for Mac users | [One master, no plug-ins](https://type-design-class.squarespace.com/resources/glyphs-3-or-glyphs-mini)                                    |
| [FontLab 9](https://fontlab.com/VI)                                  | Mac, Windows           | $499 (on sale at $399), or $139 for 4 months                                                                                            | FontAudit finds and fixes outline problems; one-click spacing; autotrace; F1 help on hover                                                                                             | Large professional feature set                                                                                                            |
| [RoboFont 4.6](https://www.robofont.com/announcements/RoboFont-4.6/) | Mac                    | [€400](https://doc.robofont.com/licensing/), [free one-year student licence](https://education.robofont.com/page/educational-licenses/) | Clearer point types; invites you to install its extension manager on first launch                                                                                                      | Built around extensions and scripting                                                                                                     |
| [Fontself](https://www.fontself.com/maker)                           | Illustrator, Photoshop | [One-time fee](https://www.fontself.com/store)                                                                                          | Drag a shape onto a slot and it is a letter                                                                                                                                            | Needs Adobe apps; called ["very limited"](https://typedrawers.com/discussion/5606/type-design-apps-software-for-young-people) technically |
| [Glyphr Studio](https://www.glyphrstudio.com/)                       | Browser                | Free                                                                                                                                    | No install and no sign-up; made for beginners                                                                                                                                          | Not aimed at professional work                                                                                                            |
| [Calligraphr](https://www.calligraphr.com/en/pricing/)               | Browser                | Free to 75 characters, Pro $10 a month                                                                                                  | [Print, write, scan, download](https://www.podfeet.com/blog/2022/06/calligrapher/)                                                                                                     | Handwriting, not drawing letters                                                                                                          |
| [FontForge](https://typedrawers.com/discussion/comment/69727)        | Windows, Mac, Linux    | Free                                                                                                                                    | Free [companion book](https://github.com/fontforge/designwithfontforge.com/blob/gh-pages/en-US/Creating_o_and_n.md) that teaches o and n first                                         | Interface widely called dated and complicated                                                                                             |

FontLab 9 is newer than the FontLab 8 your 15 December comparison used, so parts of that table need a refresh.

## Where beginners get stuck

This rests on type designers' forum advice, tutorials and usability guidance. It is not a study of your own users.

- **Which letter comes first.** A returning designer on TypeDrawers was [stuck on exactly this](https://typedrawers.com/discussion/comment/12884/). Experts differ on details, but [most start with n, o, H and O](https://typedrawers.com/discussion/comment/19760). Glyphs' own guide says [start with n, not a](https://glyphsapp.com/learn/sketching).
- **Drawing everything before testing anything.** Ray Larabie's warning is ["just don't plow ahead and draw the alphabet in one shot"](https://typedrawers.com/discussion/comment/12884/). James Puckett suggests filling out the word "adhesion", then proofing and revising.
- **Curves.** Glyphs' tutorial lists [over a dozen rules for good paths](https://glyphsapp.com/learn/drawing-good-paths). Phinney's advice is to [teach an easy Bézier tool first](https://typedrawers.com/discussion/5606/type-design-apps-software-for-young-people), then move to a font editor.
- **Spacing.** John Hudson says to get the upright letters ["designed and spaced first"](https://typedrawers.com/discussion/comment/12884/), using "nihilim" as a test word.
- **Cluttered screens and hard setup.** Teachers in the same thread value free, no-install tools with simple interfaces.
- **Tours alone do not fix this.** Nielsen Norman Group reports that people [often skip tutorials and forget them quickly](https://www.nngroup.com/articles/onboarding-tutorials/). It recommends help that appears when a person's action calls for it.

## The ideas in detail

### 1. Turn on the course and tutorials for new users

Enable both plug-ins when no plug-in list has been saved yet, and leave existing users' choices alone. Show one "Learn" entry instead of separate School, Tutorials, Studio and advice panels.

### 2. Start screen with starter fonts

Offer three choices: _Learn by doing_, _Start from a template_, _Open a font_. A template sets the baseline, x-height and cap height, creates empty slots for the first letters, and fills the preview text. Include one finished sample font that is safe to take apart. Your `G-quick-start-templates.md` note already sketches this.

### 3. Beginner workspace

Start with five tools: select, pen, shapes, spacing and hand. Start with three panels: preview text, letter info and Learn. A visible switch opens the Full workspace, and each lesson can reveal the tool it teaches. Glyphs Mini shows the appeal of a small tool; the switch avoids its ceiling.

### 4. "Check my letter"

One button lists problems as sentences with a **Show me** and a **Fix** action. For example: "The top of your o stops exactly at the x-height, so it will look short. Raise it slightly." Use `outline-checks.js` for path problems, and connect `glyph_analysis.py` for stems and overshoot. Label optical advice as a suggestion, since a designer may break the rule on purpose. FontLab's FontAudit is the model, with plainer words.

### 5. "Try my font"

One button exports the font and opens a page where the person types with it, with an Install option. In Guided Studio, the same button replaces the copied terminal command.

### 6. Real words from the letters drawn so far

Keep a preview visible that uses only finished letters: "nihilim" and "onion" early, "adhesion" later. It updates while they draw. This extends the existing text panel and its spacing strings.

### 7. The letter path

Show the alphabet as a map of families. Finishing n unlocks "build h, m, u and r from this", which places the n's parts as a starting point. Finishing o leads to b, d, p, q, c and e. Your seven design phases and the Component from Selection feature supply most of the logic. People can always ignore the path and draw any letter.

### 8. Spacing practice

Let people drag letters in a word, then compare with a well-spaced version. The [Kern Type game](https://www.fastcompany.com/1665176/would-you-play-a-video-game-about-kerning) scores you this way, but a reviewer faulted it for never explaining why. Add the reason: "Two round sides need less space than two straight ones." Then apply the same exercise to the person's own font.

### 9. Hints and term cards in context

Show one short hint the first time a situation occurs, such as drawing a curve with no point at its extreme. Hovering over "sidebearing" or "overshoot" shows a small picture and one sentence. Hints are easy to dismiss and stay findable in Learn.

### 10. Sketch to outline

Take a phone photo, straighten it, place it behind the letter, and offer an automatic trace. Tell people the trace is a draft, because traced curves usually need fewer, better-placed points. FontLab and Calligraphr both start from scans.

## How this fits the Glyphs and Figma direction

An infinite canvas suits beginners if it opens arranged, not blank. Place the letter path on it: n in the centre, its relatives around it, and the live test word below. Selecting a letter opens focused, Glyphs-style editing. The beginner workspace should be built as a preset of the new layout, so it is not designed twice.

## How to know it works

Ask five people who have never made a font to try it. Measure how many minutes pass before they type a word in their own font, and note where each one stops. Do this once before the changes and once after.

## Sources and limits

Every link above was opened on 24 December 2026, some as recently cached copies. Prices exclude tax and may change. Fontself's store page shows several prices without saying which is current, so none is quoted. The feature lists for paid editors come from vendor pages, not hands-on testing.
