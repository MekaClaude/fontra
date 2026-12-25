// style.js — the look of the panel. Same colours and shapes as the other
// learning panel, Sketch to Release, so that the two feel like one.

export const STYLE = `
:host { display: block; height: 100%; overflow: auto; box-sizing: border-box;
  font-family: fontra-ui-regular, -apple-system, sans-serif; line-height: 1.45;
  color: var(--ui-element-foreground-color, inherit); }
.wrap { padding: 1em; }
h2 { font-size: 1.15em; margin: 0 0 .3em; }
h3 { font-size: .95em; margin: 1.5em 0 .4em; }
p { margin: 0 0 .6em; }
.soft { opacity: .75; font-size: .9em; }
.tabs, .row { display: flex; flex-wrap: wrap; gap: .4em; align-items: center; }
.tabs { margin-bottom: 1em; }
.row { margin: .5em 0; }
button, select, input[type="search"], input[type="text"], textarea { font: inherit;
  font-size: .88em; color: inherit; border-radius: 5px; padding: .3em .6em;
  border: 1px solid var(--horizontal-rule-color, #aaa6);
  background: var(--ui-element-background-color, transparent); }
button { cursor: pointer; }
button:hover { border-color: currentColor; }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible, a:focus-visible, input:focus-visible, textarea:focus-visible,
select:focus-visible { outline: 2px solid #f11759; outline-offset: 1px; }
button[aria-pressed="true"], button.primary { background: #c9104a; border-color: #c9104a;
  color: #fff; }
.lesson { display: flex; gap: .7em; width: 100%; text-align: left; padding: .5em .4em;
  border: 0; background: none; font-size: 1em; }
.lesson:hover { background: #8882; }
.lesson .n { flex: 0 0 1.4em; text-align: center; opacity: .7; }
.lesson small { display: block; opacity: .75; }
.bar { height: 5px; border-radius: 3px; background: #8884; overflow: hidden; margin: .4em 0; }
.bar i { display: block; height: 100%; background: #f11759; }
ol, ul { margin: 0; padding-left: 1.3em; }
li { margin-bottom: .6em; }
li .row { margin: .3em 0 0; }
code, textarea.code { font-family: "Cascadia Mono", Consolas, Menlo, "DejaVu Sans Mono",
  "Courier New", monospace; }
textarea { width: 100%; box-sizing: border-box; resize: vertical; }
textarea.code { font-size: .82em; line-height: 1.5; padding: .7em; white-space: pre;
  overflow-x: auto; tab-size: 2; }
.sample { width: 100%; box-sizing: border-box; }
.output.stale { opacity: .4; }
.result { margin: .6em 0 0; }
.result small { opacity: .7; }
.result svg { display: block; width: 100%; height: 4.6em; }
.line { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; }
.fill { fill: currentColor; }
.line.swapped { stroke: #f11759; }
.fill.swapped { fill: #f11759; }
.glyphs { display: flex; flex-wrap: wrap; gap: .3em; margin-top: .4em; }
.glyphs code { font-size: .76em; padding: .1em .4em; border-radius: 4px; background: #8882; }
.glyphs code.changed { box-shadow: inset 0 0 0 1px #f11759; }
.problem { border-left: 3px solid #f11759; padding-left: .7em; margin: .6em 0 0; font-size: .88em; }
.problem.warning { border-color: #e09a20; }
.exercise { border-top: 1px solid var(--horizontal-rule-color, #aaa4); margin-top: 1.6em; }
.verdict { font-size: .92em; margin: .5em 0; }
.verdict p::before { content: ""; display: inline-block; width: .6em; height: .6em;
  margin-right: .5em; border-radius: 50%; background: #e09a20; }
.verdict p.pass::before { background: #2fae66; }
.notice { position: sticky; top: .5em; z-index: 1; border: 1px solid #f11759; border-radius: 5px;
  background: var(--ui-element-background-color, #fff); padding: .5em .7em; font-size: .9em; }
.notice .row { margin: .4em 0 0; }
.feature { margin-bottom: 1.1em; font-size: .92em; }
.feature b code { color: #f11759; }
.feature pre { white-space: pre-wrap; overflow-wrap: anywhere; margin: .3em 0; padding: .4em .6em; background: #8881; border-radius: 4px;
  overflow-x: auto; font-size: .9em; }
.feature a { color: inherit; font-weight: 600; }
`;
