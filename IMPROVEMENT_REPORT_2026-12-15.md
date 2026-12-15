# Fontra fork: improvement report, 15 December 2026

Branch `code-review-feedback-42427` of `MekaClaude/fontra`, worked on locally in
`/Users/claudius/Documents/FONTRA`. **Nothing has been pushed to GitHub yet.**

| | |
|---|---|
| Commits added | 8 (a merge and 7 changes), plus 1 in `fontra-pak` |
| Tests | 710 Python, 1,294 core JS and 251 plug-in tests pass |
| macOS app | `dist/FontraPak-MacOS-arm64-v2026.12.15.17.dmg`, built and smoke-tested |
| Windows app | build workflow written; needs a push to run on GitHub |

---

## 1. Syncing the branch

The local branch and GitHub had **diverged**: 6 local commits (QA gate, fontmake
export, the learning spine, server hardening) were not on GitHub. GitHub had 56
commits that were not local, including an upstream Fontra merge and the
Puppet Stroke tool.

| Action | Detail |
|---|---|
| Saved your uncommitted work | `studio.js`, its test, the `panel.js` edit and two research notes were committed to a new local branch, `wip/local-studio-spine-2026-12-15`, before anything else. |
| Merged `origin/code-review-feedback-42427` | Commit `cf9a3880e`. There were 13 conflicts. |
| Server conflicts (`server.py`, `projectmanager.py`) | Kept the local versions, which are stricter: session token, `validateProjectIdentifier`, `ensurePathContained`, and blocking of backslashes, colons and null bytes in static paths. |
| `fonthandler.py` | Kept **both** guards: the local image-identifier and image-type validation, and the remote read-only check. |
| `requirements-dev.txt` | Kept `fontbakery` and `fontmake` from the local side and took the newer `glyphsLib==6.17.2` from the remote side. |
| Client bundle (HTML, CSS, JS) | Regenerated with `npm run bundle` instead of choosing a side. |
| Follow-up fix `77ade8a2b` | The merged order let the read-only check return before validation, so a bad image name was silently accepted in read-only mode. Validation now runs first. The test fixture was updated for the new read-only guard. |
| `fontra-pak/` | The folder was empty (it is a gitlink with no `.gitmodules`). I cloned `MekaClaude/fontra-pak` into it at the pinned commit `0e227fd`. |

---

## 2. Dead code and repository cleanup (commits `920eb2a1f`, `41c2706d0`, `32ded9d92`)

### Unused functions removed

These are exported functions and constants that nothing imports. I checked
across `src`, `src-js`, `fontra-coach/src` and `fontra-mcp`, including the
tests. The imports they left unused were removed as well.

| File | Removed |
|---|---|
| `fontra-umarks/rules.js` | `RULE_SOURCES`, `rulesForGlyphSet`, `suggestableGlyphNames`, `importRulesJSON` |
| `fontra-umarks/compose.js` | `findAnchor`, `syncState` |
| `fontra-umarks/suggest.js` | `suggestRules`, and the now-unused `isManual` import |
| `fontra-umarks/make.js` | `computeStates`, and the now-unused `syncDetails` import |
| `fontra-umarks/anchors.js` | `X_SPECS`, `Y_SPECS` (duplicates of `ANCHOR_X_VALUES`/`ANCHOR_Y_VALUES`) |
| `fontra-umarks/ui.js` | `textInput`, `setAccordionItemOpen` |
| `fontra-umarks/view-model.js` | `ruleSummary`, `PRESET_FIELDS` |
| `fontra-umarks/font-adapter.js` | `glyphsNeededByRules` |
| `fontra-umarks/target.js` | `problemText` |
| `sketch-layer/sketch-store.js` | `glyphsFor` |
| `_shared/progress.js` | `withCoachDismissed` |
| `type-design-course/course.js` | `LEGACY_STORAGE_KEY`, and the `LEGACY_KEYS` import |
| `type-design-course/panel.js` | unused `allLessons` import |
| `fontra-tutorials/tour.js` | unused `KEY` constant |
| `core/design_guide.py` | `get_layout()` alias (nothing calls it) |
| `workflow/actions/composition.py` | unused `Optional`, `field` and `GlyphSource` imports |
| `fontra-mcp/server.py`, `service.py` | unused `FontServiceError` and `WritableFontBackend` imports |

In total, about 175 lines were removed from the plug-ins.

### Repository cleanup

| Action | Effect |
|---|---|
| Stopped tracking `fontra-coach/node_modules/` | 7,736 files (about 650,000 lines) were committed although `.gitignore` already listed `node_modules/`. `npm ci` restores them from `package-lock.json`. |
| Stopped tracking `build/` and `dist/` | These are the PyInstaller work folder and an old `.exe`. They were already in `.gitignore`. |
| Repaired `.gitignore` | The file was wrapped in Markdown code fences and ended with a stray `node_modules nul` line. |

The files stay on disk: they are only removed from version control.

---

## 3. Speed and efficiency

### 3.1 Common Form search: about 6× faster (commit `41c2706d0`)

**Problem.** For every candidate contour, every search built three new mirrored
copies of that candidate's signature (mirrored, flipped and rotated). It then
compared all 64 rays of each copy, even when the candidate was already out of
range.

**Changes in `commonform/commonform-engine.js`:**

1. **Mirror the query once, not every candidate.** Each orientation is a
   self-inverse reordering of the rays, so comparing the query turned one way
   with the candidate as drawn gives exactly the same numbers as the opposite.
   The query's 4 variants are now made once per search.
2. **Early exit.** `compareSignatures` takes a `limit`. An orientation stops as
   soon as its worst difference can neither beat the best orientation so far
   nor reach the "near" tolerance.
3. **Cached ray directions.** The `cos` and `sin` of the 64 ray angles are
   computed once per ray count, not once per contour.

```js
// commonform-engine.js
export function compareSignatures(a, b, { scaleInvariant = true } = {}, limit = Infinity) {
  ...
    if (absolute > max) {
      max = absolute;
      if (max > limit) {
        return { rms: Infinity, max };
      }
    }
  ...
}

export function findMatches(query, candidates, options = defaultSearchOptions()) {
  const matches = [];
  const queryVariants = queryOrientationVariants(query, options); // once per search
  for (const entry of candidates) {
    ...
    const result = comparePrepared(query, candidate, options, queryVariants);
```

**Measured** on 3,000 candidate contours, 20 searches each:

| | Old | New |
|---|---|---|
| `findMatches` ×20 | 76.9 ms | **11.5 ms** |
| Matches found | 341 | 341, same distances and orientations |
| `prepareContour` ×3000 | 38.1 ms | 33.9 ms |

All 91 Common Form tests pass without changes.

### 3.2 Cadence spacer: parallel glyph loading (commit `0b85a600a`)

**Problem.** Auto-spacing and the tabular pass awaited each glyph one by one
over the WebSocket.

**Change.** Before the loop reaches them, the spacer asks Fontra's font
controller to load the next 200 glyphs, and the components they use, in
parallel. Batches stay well under the controller's 2,000-glyph cache, so a
large font does not evict glyphs it is about to plan. The order and the results
of a run are unchanged.

```js
// cadence-engine.js
export const PREFETCH_BATCH = 200;

export async function prefetchGlyphs(fontController, glyphNames, start) {
  if (start % PREFETCH_BATCH !== 0 || typeof fontController.loadGlyphs !== "function") {
    return;
  }
  const batch = glyphNames
    .slice(start, start + PREFETCH_BATCH)
    .filter((glyphName) => fontController.hasGlyph(glyphName));
  if (batch.length) {
    await fontController.loadGlyphs(batch);
  }
}
```

There is a new test file, `cadence-spacer/tests/prefetch.test.mjs`, with 3 tests.

---

## 4. Improved feature: the export builds the automated font (commit `197cbddc8`)

### Bug 1: the automation filters never reached the binaries

The `fontmake-build` workflow step always rebuilt from a `.designspace` on disk.
In a workflow such as

```
fontra-read → suggest-components → auto-position-diacritics → smart-compose-glyphs → fontmake-build
```

the three filters ran, but their result was thrown away.

**Fix.** `source` is now optional. When it is left out, the step writes the
workflow's own input (the font as the filters left it) to
`<destination>-source/<Family>.designspace`, and fontmake builds that.

```python
# workflow/actions/export.py
source: str | None = None
...
sourcePath = (
    self.sourcePath
    if self.source is not None
    else await self._writeInputAsDesignspace(outputPath, continueOnError=continueOnError)
)
```

### Bug 2: `familyName` made every export fail

`buildFontBundle` passed `--family-name` to fontmake, and fontmake refuses that
option for a designspace source. Designspaces are the only kind of source the
step accepts, so any export with `familyName` failed. Now:

- **Without `source`:** `familyName` is written into the font info before the
  build, so it really renames the family.
- **With `source`:** the step returns a clear error message instead of running
  fontmake.

**New tests** in `test-py/test_workflow_export.py`:
- `test_export_output_action_builds_the_filtered_input` runs a `set-font-info`
  filter and checks that the built variable font carries the value it set.
- `test_export_reports_family_name_for_designspace` checks the error message.

---

## 5. New feature: Guided Studio (commit `6f37911d2`)

This finishes the work you had started in `studio.js`.

**Where:** Type Design School panel → **Guided studio (n/5)** at the bottom of
the overview.

**What it does:**

- It walks the **Latin text family** preset in 5 steps: choose the preset;
  draw o, n and the DNA letters; run the automation; pass the QA gate; export
  the family.
- **A checkbox on each step.** Ticks are stored in the shared learning-progress
  document (`fontra.learning.progress.v1`) under the step's spine stage, so the
  coach and the tutorials see the same state. They do not overwrite the
  course's own lesson ticks (checked in the browser).
- A progress bar and a "Next: …" line.
- **Lesson links** on each step:

  | Step | Lessons |
  |---|---|
  | Preset | Sources and instances; Choosing your sweet spot |
  | Design | n and o: the two foundations; The agbdpq group |
  | Automation | Designing for interpolation |
  | QA gate | What a proof is for; What goes in a proof |
  | Export | What production actually means; Releasing, and knowing when to stop |

- **Copy workflow.json** and **Copy command** on the automation, QA and export
  steps. If the clipboard is refused, the text is shown in the panel instead.
- A **Font source** field to set the path the command uses.

**What I changed in `studio.js`:**

- The workflow config now takes its filters from the preset data instead of a
  hard-coded list.
- The export step has no `source`, so it builds the automated font (see
  section 4).
- An optional `familyName` was added.
- `workflowCommand()` shell-quotes paths, so `My Font.fontra` works. The
  unused designspace substitution was dropped.
- New helpers: `automationFilters()`, `workflowConfigText()` and
  `lessonIdsForStep()`. Steps can name their own lessons; otherwise they use
  their spine stage's lessons.

**Generated workflow.json:**

```json
{
  "steps": [
    { "input": "fontra-read", "source": "{source}" },
    { "filter": "suggest-components" },
    { "filter": "auto-position-diacritics", "use_anchors": true },
    { "filter": "smart-compose-glyphs" },
    { "output": "fontmake-build", "destination": "bundle", "includeSource": true },
    { "output": "qa-check",
      "files": ["bundle/static/*.ttf", "bundle/static/*.otf",
                "bundle/variable/*.ttf", "bundle/woff2/*.woff2"],
      "reportDir": "qa-reports" }
  ]
}
```

**Tests:** `type-design-course/tests/studio.test.mjs` has 9 tests, including one
that every linked lesson exists in `course.json`.

**Checked by hand:**

- In the running editor, the panel draws all 5 steps, and a tick persists and
  updates the progress line.
- The generated `workflow.json`, run with `fontra-workflow` on the DemoAvar2
  test font, wrote the automated designspace and built the static fonts and
  the variable font with fontmake.
- The QA gate then stopped it on "missing GSUB". That is expected: the
  fixture has no OpenType features, and the gate requires them by default.

---

## 6. Builds

### macOS: done

| | |
|---|---|
| File | `dist/FontraPak-MacOS-arm64-v2026.12.15.17.dmg` (49 MB) |
| Version | `2026.12.15.17` (Europe/Paris time convention) |
| Architecture | arm64 (Apple Silicon). The GitHub workflow builds universal2. |
| Contents | The fork's committed client bundle and all local plug-ins, including `studio.js`. `FONTRA_BUILD_INFO.txt` records the commits it was built from. |
| Signing | Ad-hoc signed (`codesign --verify --deep --strict` passes), not notarized: open it the first time with right-click → Open. |
| Smoke test | I launched the app. Its server answered 200 for `fontoverview.html`, `editor.html` and the Studio plug-in. |

Steps used: a fresh Python 3.13 environment; `pip install` of the fork (in
place of upstream fontra) with fontra-compile, fontra-rcjk and fontra-glyphs;
version stamp; PyInstaller on `FontraPak.spec` with `target_arch=None`; copy of
the committed client; ad-hoc re-sign; `macos/build_dmg.py`.

### Windows: ready, waiting for a push

PyInstaller cannot build a Windows `.exe` on a Mac. I added
`.github/workflows/build-windows-fork.yml` to the fontra-pak fork, on local
branch `windows-fork-workflow` (commit `8f597d1`). It mirrors the macOS
workflow:

1. builds the fork's own `code-review-feedback-42427` branch on `windows-latest`;
2. stamps the version;
3. ships the committed client bundle;
4. runs PyInstaller;
5. zips `Fontra Pak.exe` with a provenance file;
6. publishes a GitHub release.

The `.exe` is unsigned, so Windows SmartScreen will warn on the first launch.

**This needs your OK:** push `code-review-feedback-42427` to `MekaClaude/fontra`
and `windows-fork-workflow` to `MekaClaude/fontra-pak`, then start the workflow.

---

## 7. Known issues not fixed

- **MutatorSans sample.** `test-common/fonts/MutatorSans.fontra` cannot be built
  as a variable font by fontmake, even without any filters. Its rules reference
  `I`/`S` glyphs that are missing from the italic sources. This is a problem in
  the sample data, not in the workflow.
- **fontra-mcp tests.** 4 tests fail locally because the `mcp` package is not
  installed in `.venv`. They failed the same way before these changes.
- **Formatting.** About 70 files already fail `prettier --check`, and `black`
  would reformat much of `fontra-mcp`. I only reformatted files I changed, to
  keep the diffs readable.
- **Old Windows build.** `dist/Fontra Pak.exe` is the build from 3 December. It
  is no longer tracked, but it is still on disk.
- **Research notes.** `RESEARCH_2026-12-03-*.md` and `RESEARCH_2026-12-08-*.md`
  are left untracked in the repo root as you had them.

## Commit list (oldest first)

| Commit | Change |
|---|---|
| `cf9a3880e` | Merge `origin/code-review-feedback-42427` into the local workflow commits |
| `77ade8a2b` | Validate background-image arguments before the read-only guard |
| `920eb2a1f` | Remove dead plug-in exports and untrack build outputs |
| `41c2706d0` | Speed up Common Form search about 6×; drop unused design-guide alias |
| `0b85a600a` | Cadence spacer: load glyphs in parallel batches ahead of a run |
| `197cbddc8` | Let the export step build what the workflow's filters produced |
| `32ded9d92` | Drop unused imports flagged by flake8 |
| `6f37911d2` | Add the Guided Studio to the Type Design School panel |
| `8f597d1` (fontra-pak) | Add an unsigned Windows build workflow for the fork |
