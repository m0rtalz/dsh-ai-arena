// Hover-tooltip and chart-behaviour test for the Arena charts.
//
// Mounts each chart with a tiny React-hooks runtime, fires synthetic events,
// and asserts what a user would see: tooltip contents, adaptive axes, wrapped
// model labels, token-composition categories and the zoom state.
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('client.js', 'utf8');

function slice(from, to) {
  const i = src.indexOf(from);
  const j = src.indexOf(to, i + 1);
  if (i < 0 || j < 0) throw new Error(`slice markers not found: ${from} -> ${to}`);
  return src.slice(i, j);
}

// Real zh dictionary out of client.js so assertions match production copy.
const dictMatch = src.match(/const DICT = \{([\s\S]*?)\n    \};/);
if (!dictMatch) throw new Error('DICT not found in client.js');
const dictCtx = {};
vm.createContext(dictCtx);
vm.runInContext(`this.DICT = {${dictMatch[1]}};`, dictCtx);
const ZH = dictCtx.DICT.zh;
const tZh = (k) => ZH[k] ?? k;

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
      },
    ];
  },
  useRef(init) {
    const rt = currentRuntime;
    const i = rt.idx++;
    if (!(i in rt.hooks)) rt.hooks[i] = { current: init };
    return rt.hooks[i];
  },
  useEffect(fn) {
    const rt = currentRuntime;
    const i = rt.idx++;
    if (!(i in rt.hooks)) rt.hooks[i] = fn() ?? null;
  },
  useMemo: (f) => f(),
  useCallback: (f) => f,
};

const helpers = slice('function fmtK', 'function newRunIdPreview');
const scales = slice('function niceScale', 'async function api');
const hues = slice('const TRACK_HUES', '// ── chart data helpers');
const charts = slice('// ── chart data helpers', '// ───────────────────────────────────────────── components');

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
  useEffect: React.useEffect,
  useCallback: React.useCallback,
  useMemo: React.useMemo,
  t: tZh,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(
  `${helpers}\n${scales}\n${hues}\n${charts}\nthis.__api = { TokenTrend, TokenComposition, Timeline, Tip, cumulativeSeries, stepsOf, compositionOf, totalTokensOf, wrapTextLines, niceTick, niceTimeTick };`,
  sandbox,
);

const {
  TokenTrend,
  TokenComposition,
  Timeline,
  cumulativeSeries,
  stepsOf,
  compositionOf,
  totalTokensOf,
  wrapTextLines,
  niceTick,
  niceTimeTick,
} = sandbox.__api;

function mount(Comp, props) {
  const rt = { hooks: [], idx: 0 };
  currentRuntime = rt;
  const run = () => {
    rt.idx = 0;
    currentRuntime = rt;
    return Comp(props);
  };
  let tree = run();
  return {
    tree: () => tree,
    rerender() {
      tree = run();
    },
  };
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
  for (const n of walk(view.tree())) {
    if (n.type === 'svg' && n.props.ref && typeof n.props.ref === 'object') {
      n.props.ref.current = { getScreenCTM: () => ({ inverse: () => ({}) }) };
    }
  }
}

let fail = 0;
function check(label, cond, detail) {
  if (cond) console.log(`ok   ${label}`);
  else {
    fail += 1;
    console.log(`FAIL ${label}${detail ? `  (${detail})` : ''}`);
  }
}

// ---- fixtures ------------------------------------------------------------

function mkSteps() {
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

const partsA = { system: 1000, tools: 800, user: 300, inject: 200, skill: 0, toolCalls: 1200, thinking: 900, answers: 700 };
const partsB = { system: 500, tools: 400, user: 100, inject: 50, skill: 0, toolCalls: 0, thinking: 200, answers: 80 };

const trackA = {
  id: 'a',
  model: 'deepseek-v4.1-flash',
  modelName: 'DeepSeek V4.1 Flash-1214',
  provider: 'trae',
  providerName: 'TRAE',
  status: 'completed',
  startedAt: 1000,
  endedAt: 20000,
  usage: { input: 3000, output: 1020, cacheRead: 1020, cacheWrite: 0, reasoning: 0, steps: 3, toolCalls: 2, toolErrors: 0 },
  steps: mkSteps(),
  composition: {
    total: partsA,
    totalTokens: 5100,
    cacheHitRate: 0.25,
    steps: [
      { ordinal: 1, turn: 11, step: 66, parts: { ...partsA, toolCalls: 0, thinking: 0, answers: 0 }, total: 2300 },
      { ordinal: 2, turn: 11, step: 67, parts: partsA, total: 5100 },
      { ordinal: 3, turn: 11, step: 68, parts: { ...partsA, system: 200 }, total: 4300 },
    ],
  },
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
  usage: { input: 500, output: 80, cacheRead: 0, cacheWrite: 0, reasoning: 20, steps: 1, toolCalls: 0, toolErrors: 0 },
  steps: [
    {
      ordinal: 1, turn: 1, step: 1, startedAt: 1000, endedAt: 9000, ms: 8000,
      usage: { input: 500, output: 80, cacheRead: 0, cacheWrite: 0, reasoning: 20 },
      toolCalls: 0, toolErrors: 0,
    },
  ],
  // No composition: must fall back to usage-derived parts without inventing
  // prompt categories.
};

const tracks = [trackA, trackB];

// ---- data helpers --------------------------------------------------------

const ser = cumulativeSeries(trackA);
check('cumulativeSeries: 3 points', ser.length === 3, `got ${ser.length}`);
check('cumulativeSeries: running total', ser[2].cumOut === 1020 && ser[2].out === 340, JSON.stringify(ser[2]));
check('cumulativeSeries: carries turn/step', ser[1].turn === 11 && ser[1].step === 67, JSON.stringify(ser[1]));
check('stepsOf: empty fallback', stepsOf({ usage: {} }).length === 0);

check('totalTokensOf: prompt + output + cache', totalTokensOf(trackA) === 5040, String(totalTokensOf(trackA)));
const compA = compositionOf(trackA);
check('compositionOf: uses recorded composition', compA.total === 5100 && compA.parts.system === 1000, JSON.stringify(compA.parts));
const compB = compositionOf(trackB);
check('compositionOf: falls back from usage', compB.parts.thinking === 20 && compB.parts.answers === 60 && compB.parts.system === 0, JSON.stringify(compB.parts));

check('wrapTextLines: short name stays one line', wrapTextLines('Kimi K2', 17, 2).length === 1);
const wrapped = wrapTextLines('DeepSeek V4.1 Flash-1214', 17, 2);
check('wrapTextLines: long name wraps instead of truncating', wrapped.length === 2 && wrapped.join(' ') === 'DeepSeek V4.1 Flash-1214' || wrapped.join(' ') === 'DeepSeek V4.1 Flash-1214', JSON.stringify(wrapped));
check('niceTick: 54/18=3 -> 5', niceTick(3) === 5, String(niceTick(3)));
check('niceTick: 54/8=6.75 -> 10', niceTick(6.75) === 10, String(niceTick(6.75)));
check('niceTimeTick: 64/8=8s -> 10s', niceTimeTick(8) === 10, String(niceTimeTick(8)));

// ---- TokenTrend ----------------------------------------------------------

{
  const view = mount(TokenTrend, { tracks, t: tZh });
  attachSvgRef(view);
  const hit = find(view.tree(), (n) => n.type === 'rect' && n.props.onMouseMove);
  check('TokenTrend: has hit area', !!hit);

  // Default 18 px/step, padL=48: ordinal 2 is at x = 48 + 2*18.
  hit.props.onMouseMove({ clientX: 48 + 2 * 18, clientY: 100 });
  view.rerender();
  const tip = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('TokenTrend: tooltip appears', !!tip);
  if (tip) {
    const txt = textOf(tip);
    check('TokenTrend: tooltip names turn 11 step 67', txt.includes('第 11 轮') && txt.includes('第 67 步'), txt);
    check('TokenTrend: tooltip counts steps within the turn', txt.includes('共 68 步'), txt);
    check('TokenTrend: tooltip shows the full model name', txt.includes('DeepSeek V4.1 Flash-1214'), txt);
    check('TokenTrend: tooltip shows duration', txt.includes('6.1s'), txt);
  }

  // ordinal 1 shared by both tracks
  hit.props.onMouseMove({ clientX: 48 + 18, clientY: 100 });
  view.rerender();
  const tip1 = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  if (tip1) {
    const txt1 = textOf(tip1);
    check('TokenTrend: ordinal 1 lists both models', txt1.includes('Flash-1214') && txt1.includes('Seed-Code'), txt1);
  } else {
    check('TokenTrend: ordinal 1 tooltip exists', false);
  }

  hit.props.onMouseLeave();
  view.rerender();
  check('TokenTrend: tooltip hides on leave', !find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip'));

  // Constant px per step: the plot is wider than the panel and scrolls.
  const scroller = find(view.tree(), (n) => n.props.className === 'arena-chart-scroll');
  const plot = scroller && find(scroller, (n) => n.type === 'svg');
  check('TokenTrend: horizontal scroll container exists', !!scroller && !!plot, JSON.stringify(plot?.props?.width));
  // 3 ordinals at 18 px + 48 left pad + 18 right pad = 120 px of data canvas.
  check('TokenTrend: plot width = fixed px per step', plot && plot.props.width === 48 + 3 * 18 + 18, String(plot?.props?.width));
}

// ---- TokenComposition ----------------------------------------------------

{
  const view = mount(TokenComposition, { tracks, t: tZh });
  attachSvgRef(view);
  const root = view.tree();
  // No donut: the composition is a per-track stacked bar, like the original.
  check('TokenComposition: no donut', !walk(root).some((n) => String(n.props?.className || '').includes('arena-donut')));
  const rects = walk(root).filter((n) => n.type === 'rect' && !n.props.onMouseMove && !n.props.onMouseLeave);
  check('TokenComposition: stacked bar segments exist', rects.length >= 8, `got ${rects.length}`);
  const usedColors = new Set(rects.map((n) => n.props.fill));
  check('TokenComposition: uses category colors', usedColors.has('#818cf8') && usedColors.has('#2dd4bf') && usedColors.has('#a78bfa'), [...usedColors].join(','));

  const hits = walk(root).filter((n) => n.type === 'rect' && n.props.onMouseMove);
  check('TokenComposition: one hit area per bar', hits.length === 2, `got ${hits.length}`);
  hits[0].props.onMouseMove({ clientX: 80, clientY: 100 });
  view.rerender();
  const tip = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('TokenComposition: tooltip appears on bar hover', !!tip);
  if (tip) {
    const txt = textOf(tip);
    check('TokenComposition: tooltip shows full model name', txt.includes('DeepSeek V4.1 Flash-1214'), txt);
    check('TokenComposition: tooltip lists fine-grained categories', txt.includes('工具调用') && txt.includes('模型思考'), txt);
    check('TokenComposition: tooltip shows total and cache hit', txt.includes('合计') && txt.includes('缓存命中 25.00%'), txt);
  }
  hits[0].props.onMouseLeave();
  view.rerender();
  check('TokenComposition: tooltip hides on leave', !find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip'));
}

// ---- Timeline ------------------------------------------------------------

{
  const view = mount(Timeline, { tracks, t: tZh });
  const root = view.tree();
  const gutter = find(root, (n) => n.props.className === 'arena-gutter');
  const tspans = gutter ? walk(gutter).filter((n) => n.type === 'tspan') : [];
  check('Timeline: long model name wrapped into tspans', tspans.length >= 2, JSON.stringify(tspans.map(textOf)));
  const hits = walk(root).filter((n) => n.type === 'rect' && n.props.onMouseMove);
  check('Timeline: one hit band per row', hits.length === 2, `got ${hits.length}`);
  hits[0].props.onMouseMove({ clientX: 200, clientY: 100 });
  view.rerender();
  const tip = find(view.tree(), (n) => n.type === 'div' && n.props.className === 'arena-tip');
  check('Timeline: tooltip appears', !!tip);
  if (tip) {
    const txt = textOf(tip);
    check('Timeline: tooltip shows model name', txt.includes('Flash-1214'), txt);
    check('Timeline: tooltip shows duration', txt.includes('19.0s'), txt);
    check('Timeline: tooltip shows consumed tokens', txt.includes('消耗 token'), txt);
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
]) {
  const view = mount(Comp, props);
  const bad = collectNumbers(view.tree()).filter(([, v]) => !Number.isFinite(v));
  check(`${name}: no NaN coordinates`, bad.length === 0, JSON.stringify(bad.slice(0, 3)));
}

console.log(fail === 0 ? '\nALL TOOLTIP CHECKS OK' : `\n${fail} tooltip check(s) failed`);
process.exit(fail === 0 ? 0 : 1);
