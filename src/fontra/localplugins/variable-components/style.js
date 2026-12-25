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
button, input[type="number"] { font: inherit; font-size: .88em; color: inherit;
  border-radius: 5px; padding: .3em .6em;
  border: 1px solid var(--horizontal-rule-color, #aaa6);
  background: var(--ui-element-background-color, transparent); }
button { cursor: pointer; }
button:hover { border-color: currentColor; }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible, a:focus-visible, input:focus-visible {
  outline: 2px solid #f11759; outline-offset: 1px; }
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
.stage svg { display: block; width: 100%; max-height: 22em; border-radius: 5px;
  background: #8881; }
.guide { stroke: currentColor; opacity: .25; vector-effect: non-scaling-stroke; }
.target { fill: currentColor; opacity: .28; }
.part { fill-opacity: .72; }
.part.pickable { cursor: pointer; }
.part.picked { fill-opacity: .9; stroke: currentColor; stroke-width: 1.5;
  vector-effect: non-scaling-stroke; }
.c0 { fill: #f11759; } .c1 { fill: #2b8fd9; } .c2 { fill: #e09a20; } .bar-shape { fill: #888; }
.point { fill: var(--ui-element-background-color, #fff); stroke: currentColor;
  stroke-width: 1.2; vector-effect: non-scaling-stroke; }
.point.handle { opacity: .5; }
.slider { display: grid; grid-template-columns: 6.6em 1fr 4.6em; gap: .5em;
  align-items: center; margin: .35em 0; font-size: .9em; }
.slider input { width: 100%; box-sizing: border-box; margin: 0; }
.slider input[type="range"] { accent-color: #c9104a; }
.exercise { border-top: 1px solid var(--horizontal-rule-color, #aaa4); margin-top: 1.6em; }
.verdict { font-size: .92em; margin: .5em 0; }
.verdict p::before { content: ""; display: inline-block; width: .6em; height: .6em;
  margin-right: .5em; border-radius: 50%; background: #e09a20; }
.verdict p.pass::before { background: #2fae66; }
.problem { border-left: 3px solid #f11759; padding-left: .7em; margin: .4em 0 0; font-size: .92em; }
.problem.look { border-color: #e09a20; }
.problem.fine { border-color: #2fae66; }
.glyph { margin-bottom: 1.1em; font-size: .95em; }
.notice { position: sticky; top: .5em; z-index: 1; border: 1px solid #f11759; border-radius: 5px;
  background: var(--ui-element-background-color, #fff); padding: .5em .7em; font-size: .9em; }
.notice { margin-bottom: 1em; }
.notice .row { margin: .4em 0 0; }
.item { margin-bottom: .8em; font-size: .92em; }
`;
