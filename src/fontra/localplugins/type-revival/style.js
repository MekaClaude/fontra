// style.js — the look of the panel. Same colours and shapes as the other
// learning panels, OpenType Features and Sketch to Release.

export const STYLE = `
:host { display: block; height: 100%; overflow: auto; box-sizing: border-box;
  font-family: fontra-ui-regular, -apple-system, sans-serif; line-height: 1.45;
  color: var(--ui-element-foreground-color, inherit); }
.wrap { padding: 1em; }
h2 { font-size: 1.15em; margin: 0 0 .3em; }
h3 { font-size: .95em; margin: 1.5em 0 .4em; }
p { margin: 0 0 .6em; }
a { color: inherit; font-weight: 600; }
.soft { opacity: .75; font-size: .9em; }
.tabs, .row { display: flex; flex-wrap: wrap; gap: .4em; align-items: center; }
.tabs { margin-bottom: 1em; }
.row { margin: .5em 0; }
button, input, textarea { font: inherit; font-size: .88em; color: inherit;
  border-radius: var(--ui-radius-m); padding: .3em .6em;
  border: 1px solid var(--ui-border-color);
  background: var(--ui-element-background-color, transparent); }
button { cursor: pointer; }
button:hover { border-color: currentColor; }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible, a:focus-visible, input:focus-visible,
textarea:focus-visible, [tabindex]:focus-visible {
  outline: 2px solid var(--accent-color); outline-offset: 1px; }
button[aria-pressed="true"], button.primary { background: var(--accent-color); border-color: transparent;
  color: var(--accent-foreground-color); font-weight: 600; }
.lesson { display: flex; gap: .7em; width: 100%; text-align: left; padding: .5em .4em;
  border: 0; background: none; font-size: 1em; }
.lesson:hover { background: var(--ui-hover-color); }
.lesson .n { flex: 0 0 1.4em; text-align: center; opacity: .7; }
.lesson small { display: block; opacity: .75; }
.bar { height: 5px; border-radius: 3px; background: var(--ui-field-color); overflow: hidden; margin: .4em 0; }
.bar i { display: block; height: 100%; background: var(--accent-color); }
ol, ul { margin: 0; padding-left: 1.3em; }
li { margin-bottom: .6em; }
li .row { margin: .3em 0 0; }
/* A scan is paper with ink on it, in every theme. */
canvas { display: block; max-width: 100%; border-radius: var(--ui-radius-s); }
.scene { margin: .6em 0; }
.sheet { overflow: auto; border-radius: var(--ui-radius-m); max-height: 22em; }
.sheet canvas { width: 100%; }
.sheet.large canvas { max-width: none; }
.ink { background: currentColor; mask-repeat: no-repeat; mask-size: 100% 100%; }
.ink.accent { background: var(--accent-color); }
.ink.half { opacity: .7; }
.pair { display: flex; gap: 1em; align-items: flex-end; }
figure { margin: 0; flex: 1 1 0; min-width: 0; }
figure canvas { width: 100%; }
figcaption { font-size: .82em; opacity: .75; margin-top: .4em; min-height: 2.9em; }
.stack { display: grid; }
.stack > * { grid-area: 1 / 1; }
.scene > .stack { max-width: 12em; margin: .8em 0; }
.print { padding: .25em; text-align: center; }
.print canvas { width: 2.9em; }
.word { display: flex; justify-content: center; padding: 1.2em .5em; margin-bottom: .8em;
  border-radius: var(--ui-radius-m); background: var(--ui-field-color); }
.word .ink { flex: none; }
/* One pixel of the page: three on the screen, or fewer in a narrow panel. */
.exercise { container-type: inline-size; }
.exercise .scene { --px: min(3px, .6cqw); }
table { border-collapse: collapse; font-size: .92em; }
th { text-align: left; font-weight: normal; }
th, td { padding: .25em 1.2em .25em 0; border-bottom: 1px solid var(--ui-border-color); }
td { text-align: right; font-variant-numeric: tabular-nums; }
/* Room for the longest text, so that the page does not move between two clicks. */
.help { min-height: 4.35em; }
.viewport { overflow: auto; max-height: 24em; border: 1px solid var(--ui-border-color);
  border-radius: var(--ui-radius-m); }
.table { position: relative; cursor: crosshair; touch-action: none; }
.table canvas { width: 100%; max-width: none; border-radius: 0; }
.table svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.table svg * { fill: none; stroke: var(--accent-color); stroke-width: 1.5;
  vector-effect: non-scaling-stroke; }
.table svg .box { opacity: .35; }
.table svg .chosen { opacity: 1; stroke-width: 2; fill: var(--accent-color); fill-opacity: .18; }
.table svg .new { opacity: 1; stroke-width: 2.5; stroke-dasharray: 5 3; }
.table svg .dashed { stroke-dasharray: 6 4; }
.table svg .cross { stroke-width: 2.5; }
.chars { display: flex; flex-wrap: wrap; gap: .3em; margin: .5em 0; }
button.char { min-width: 2.1em; }
input.char { width: 3em; text-align: center; }
.field { display: block; margin-bottom: .8em; font-size: .92em; }
.field input, .field textarea { display: block; width: 100%; box-sizing: border-box; margin-top: .25em; }
textarea { resize: vertical; min-height: 4.2em; }
.check { display: grid; grid-template-columns: 1.4em 1fr; margin: .55em 0; font-size: .92em; }
.check b { display: block; }
.check .mark { font-weight: 700; }
.check.pass .mark { color: var(--ui-ok-color); }
.check.todo .mark { opacity: .6; }
.check.look .mark { color: var(--ui-warning-color); }
.slider { display: grid; grid-template-columns: 5em 1fr 3em; gap: .5em;
  align-items: center; margin: .35em 0; font-size: .9em; }
.slider input { width: 100%; box-sizing: border-box; margin: 0; }
.slider output { text-align: right; font-variant-numeric: tabular-nums; }
.slider input[type="range"] { accent-color: var(--accent-color); }
.exercise { border-top: 1px solid var(--ui-border-color); margin-top: 1.6em; }
.verdict { font-size: .92em; margin: .5em 0; }
.verdict p::before { content: ""; display: inline-block; width: .6em; height: .6em;
  margin-right: .5em; border-radius: 50%; background: var(--ui-warning-color); }
.verdict p.pass::before { background: var(--ui-ok-color); }
.problem { border-left: 3px solid var(--ui-error-color); padding-left: .7em; margin: .4em 0 0; font-size: .92em; }
.problem.look { border-color: var(--ui-warning-color); }
.problem.fine { border-color: var(--ui-ok-color); }
.notice { position: sticky; top: .5em; z-index: 1; border: 1px solid var(--accent-color); border-radius: var(--ui-radius-m);
  background: var(--ui-element-background-color); padding: .5em .7em; font-size: .9em; }
.notice { margin-bottom: 1em; }
.notice .row { margin: .4em 0 0; }
.item { margin-bottom: .8em; font-size: .92em; }
`;
