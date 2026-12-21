// Hover-tooltip test for the four chart components.
//
// Mounts each chart with a tiny React-hooks runtime, fires a synthetic
// mousemove over a hit area, and asserts the tooltip appears with the right
// turn/step/timing text. Catches: hover handlers that never fire, tooltips
// wired to the wrong point, NaN in the series, or a missing translation key.
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('client.js', 'utf8');

// Pull the real zh dictionary out of client.js so tooltip assertions match the
// production copy rather than a test-only stub.
const dictMatch = src.match(/const DICT = \{([\s\S]*?)\n    \};/);
if (!dictMatch) throw new Error('DICT not found in client.js');
const dictCtx = {};
vm.createContext(dictCtx);
vm.runInContext(`this.DICT = {${dictMatch[1]}};`, dictCtx);
const ZH = dictCtx.DICT.zh;
const tZh = (k) => ZH[k] ?? k;

function slice(from, to) {
  const i = src.indexOf(from);
  const j = src.indexOf(to, i + 1);
  if (i < 0 || j < 0) throw new Error(`slice markers not found: ${from} -> ${to}`);
  return src.slice(i, j);
}

const helpers = slice('function fmtK', 'function newRunIdPreview');
const scales = slice('function niceScale', 'async function api');
const hues = slice('const TRACK_HUES', '// ── chart data helpers');
const charts = slice('// ── chart data helpers', '// ───────────────────────────────────────────── components');

// Minimal hooks runtime: one current runtime at a time; state setters mutate
// the slot and the test re-invokes the component.
let currentRuntime = null;

const React = {
  Fragment: 'Fragment',
  createElement: (type, props, ...kids) => {
    if (typeof type === 'function') return type({ ...(props || {}), children: kids });
    return {
      type,
      props: props || {},
      kids: kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false),
    };
  },
  useState(init) {
    const rt = currentRuntime;
    const i = rt.idx++;
    if (!(i in rt.hooks)) rt.hooks[i] = typeof init === 'function' ? init() : init;
    return [
      rt.hooks[i],
      (v) => {
        rt.hooks[i] = typeof v === 'function' ? v(rt.hooks[i]) : v;
        rt.dirty = true;
      },
    ];
  },
  useRef(init) {
    const rt = currentRuntime;
    const i = rt.idx++;
    if (!(i in rt.hooks)) rt.hooks[i] = { current: init };
    return rt.hooks[i];
  },
  useEffect() {},
  useMemo: (f) => f(),
  useCallback: (f) => f,
};

const sandbox = {
  console,
  Math,
  Number,
  String,
  Array,
  Object,
  JSON,
  Date,
  DOMPoint: class {
    constructor(x, y) {
      this.x = x;
      this.y = y;
    }
    matrixTransform() {
      return { x: this.x, y: this.y };
    }
  },
  h: React.createElement,
  Fragment: React.Fragment,
  useState: React.useState,
  useRef: React.useRef,
  t: tZh,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(
  `${helpers}\n${scales}\n${hues}\n${charts}\nthis.__api = { TokenTrend, TokenComposition, Timeline, CostBars, Tip, cumulativeSeries, stepsOf };`,
  sandbox,
);

const { TokenTrend, TokenComposition, Timeline, CostBars, cumulativeSeries, stepsOf } = sandbox.__api;

function mount(Comp, props) {
  const rt = { hooks: [], idx: 0, dirty: false };
  currentRuntime = rt;
  let tree = Comp(props);
  const view = {
    tree: () => tree,
    rerender() {
      rt.idx = 0;
      currentRuntime = rt;
      tree = Comp(props);
    },
  };
  return view;
}

function walk(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  out.push(node);
  for (const k of node.kids || []) walk(k, out);
  return out;
}

function textOf(node) {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  return (node.kids || []).map(textOf).join('');
}

function find(node, pred) {
  return walk(node).find(pred);
}

function attachSvgRef(view) {
  const svg = find(view.tree(), (n) => n.type === 'svg');
  if (svg && svg.props.ref && typeof svg.props.ref === 'object') {
    svg.props.ref.current = { getScreenCTM: () => ({ inverse: () => ({}) }) };
  }
}

let fail = 0;
function check(label, cond, detail) {
  if (cond) {
    console.log(`ok   ${label}`);
  } else {
    fail += 1;
    console.log(`FAIL ${label}${detail ? `  (${detail})` : ''}`);
  }
}

// ---- fixtures ------------------------------------------------------------

function mkSteps() {
  // Mirrors the shape the host produces: turn 11 has steps 66..68, so a hover
  // on ordinal 67 must read "turn 11, step 67, 3 steps total".
  const out = [];
  let ordinal = 0;
  for (const [turn, step] of [[11, 66], [11, 67], [11, 68]]) {
    ordinal += 1;
    out.push({
      ordinal,
      turn,
      step,
      startedAt: 1000 + ordinal * 100,
      endedAt: 1000 + ordinal * 100 + 6100,
      ms: 6100,
      usage: { input: 1000, output: 340, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
      toolCalls: 0,
      toolErrors: 0,
    });
  }
  return out;
}

const trackA = {
  id: 'a',
  model: 'deepseek-v4.1-flash',
  modelName: 'DeepSeek V4.1 Flash-1214',
  provider: 'trae',
  providerName: 'TRAE',
  status: 'completed',
  startedAt: 1000,
  endedAt: 20000,
  usage: { input: 3000, output: 1020, cacheRead: 0, cacheWrite: 0, reasoning: 0, steps: 3, toolCalls: 2, toolErrors: 0 },
  cost: { currency: 'USD', amount: 0.00042, basis: 'estimated' },
  steps: mkSteps(),
};

const trackB = {
  id: 'b',
  model: 'seed-code',
  modelName: 'Seed-Code',
  provider: 'trae',
  providerName: 'TRAE',
  status: 'completed',
  startedAt: 1000,
  endedAt: 9000,
  usage: { input: 500, output: 80, cacheRead: 0, cacheWrite: 0, reasoning: 0, steps: 1, toolCalls: 0, toolErrors: 0 },
  cost: { currency: 'USD', amount: 0.0001, basis: 'estimated' },
  steps: [
    {
      ordinal: 1, turn: 1, step: 1, startedAt: 1000, endedAt: 9000, ms: 8000,
      usage: { input: 500, output: 80, cacheRead: 0, cacheWrite: 0, reasoning: 0 },
      toolCalls: 0, toolErrors: 0,
    },
  ],
};

const tracks = [trackA, trackB];

// ---- cumulative series ---------------------------------------------------

const ser = cumulativeSeries(trackA);
check('cumulativeSeries: 3 points', ser.length === 3, `got ${ser.length}`);
check('cumulativeSeries: running total', ser[2].cumOut === 1020 && ser[2].out === 340, JSON.stringify(ser[2]));
check('cumulativeSeries: carries turn/step', ser[1].turn === 11 && ser[1].step === 67, JSON.stringify(ser[1]));
check('stepsOf: empty fallback', stepsOf({ usage: {} }).length === 0);

// ---- TokenTrend tooltip --------------------------------------------------

{
  const view = mount(TokenTrend, { tracks, t: tZh });
  attachSvgRef(view);
  const hit = find(view.tree(), (n) => n.type === 'rect' && n.props.onMouseMove);
  check('TokenTrend: has hit area', !!hit);

  // ordinal 2 of 3 on a 0..3 axis: padL=44, iw=548 -> x = 44 + 548*2/3
  const x = 44 + (548 * 2) / 3;
  hit.props.onMouseMove({ clientX: x, clientY: 100 });
  view.rerender();
  const tip = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('TokenTrend: tooltip appears', !!tip);
  if (tip) {
    const txt = textOf(tip);
    check('TokenTrend: tooltip names turn 11 step 67', txt.includes('第 11 轮') && txt.includes('第 67 步'), txt);
    check('TokenTrend: tooltip counts steps within the turn', txt.includes('共 68 步'), txt);
    check(
      'TokenTrend: tooltip shows only the model that reached step 67',
      txt.includes('Flash-1214') && !txt.includes('Seed-Code'),
      txt,
    );
    check('TokenTrend: tooltip shows duration', txt.includes('6.1s'), txt);
  }

  // Ordinal 1 is shared by both tracks, so both must be listed there.
  const x1 = 44 + 548 / 3;
  hit.props.onMouseMove({ clientX: x1, clientY: 100 });
  view.rerender();
  const tip1 = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('TokenTrend: ordinal 1 tooltip exists', !!tip1);
  if (tip1) {
    const txt1 = textOf(tip1);
    check(
      'TokenTrend: ordinal 1 lists both models',
      txt1.includes('Flash-1214') && txt1.includes('Seed-Code'),
      txt1,
    );
  }

  // move off -> tooltip disappears
  hit.props.onMouseLeave();
  view.rerender();
  const gone = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('TokenTrend: tooltip hides on leave', !gone);
}

// ---- TokenComposition tooltip -------------------------------------------

{
  const view = mount(TokenComposition, { tracks, t: tZh });
  const hits = walk(view.tree()).filter((n) => n.type === 'rect' && n.props.onMouseMove);
  check('TokenComposition: one hit area per bar', hits.length === 2, `got ${hits.length}`);
  hits[0].props.onMouseMove({ clientX: 80, clientY: 100 });
  view.rerender();
  const tip = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('TokenComposition: tooltip appears', !!tip);
  if (tip) {
    const txt = textOf(tip);
    check('TokenComposition: tooltip shows model name', txt.includes('Flash-1214'), txt);
    check(
      'TokenComposition: tooltip breaks down tokens',
      txt.includes(ZH.input) && txt.includes(ZH.output),
      txt,
    );
  }
}

// ---- Timeline tooltip ---------------------------------------------------

{
  const view = mount(Timeline, { tracks, t: tZh });
  const hits = walk(view.tree()).filter((n) => n.type === 'rect' && n.props.onMouseMove);
  check('Timeline: one hit band per row', hits.length === 2, `got ${hits.length}`);
  hits[0].props.onMouseMove({ clientX: 200, clientY: 100 });
  view.rerender();
  const tip = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('Timeline: tooltip appears', !!tip);
  if (tip) {
    const txt = textOf(tip);
    check('Timeline: tooltip shows model name', txt.includes('Flash-1214'), txt);
    check('Timeline: tooltip shows duration', txt.includes('19.0s'), txt);
  }
}

// ---- CostBars tooltip ---------------------------------------------------

{
  const view = mount(CostBars, { tracks, t: tZh });
  const hits = walk(view.tree()).filter((n) => n.type === 'rect' && n.props.onMouseMove);
  check('CostBars: one hit area per priced bar', hits.length === 2, `got ${hits.length}`);
  hits[0].props.onMouseMove({ clientX: 80, clientY: 100 });
  view.rerender();
  const tip = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('CostBars: tooltip appears', !!tip);
  if (tip) {
    const txt = textOf(tip);
    check('CostBars: tooltip shows cost', txt.includes('$0.0004') || txt.includes('0.0004'), txt);
    check('CostBars: tooltip shows token split', txt.includes('3.0k') && txt.includes('1.0k'), txt);
  }
}

// ---- no NaN in any rendered coordinate -----------------------------------

function collectNumbers(node, out = []) {
  for (const [k, v] of Object.entries(node.props || {})) {
    if (typeof v === 'number') out.push([k, v]);
  }
  for (const k of node.kids || []) if (k && typeof k === 'object') collectNumbers(k, out);
  return out;
}

for (const [name, Comp, props] of [
  ['TokenTrend', TokenTrend, { tracks, t: tZh }],
  ['TokenComposition', TokenComposition, { tracks, t: tZh }],
  ['Timeline', Timeline, { tracks, t: tZh }],
  ['CostBars', CostBars, { tracks, t: tZh }],
]) {
  const view = mount(Comp, props);
  const bad = collectNumbers(view.tree()).filter(([, v]) => !Number.isFinite(v));
  check(`${name}: no NaN coordinates`, bad.length === 0, JSON.stringify(bad.slice(0, 3)));
}

console.log(fail === 0 ? '\nALL TOOLTIP CHECKS OK' : `\n${fail} tooltip check(s) failed`);
process.exit(fail === 0 ? 0 : 1);
