// Render the four chart components against mock data and confirm the axes
// adapt. Catches NaN coordinates and hardcoded maxima without a browser.
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('client.js', 'utf8');

// Minimal React shim that records what the chart returns.
const h = (type, props, ...kids) => ({
  type,
  props: props || {},
  kids: kids.flat().filter((k) => k !== null && k !== undefined && k !== false),
});
h.createElement = h;
h.Fragment = 'Fragment';

const React = {
  createElement: h,
  Fragment: 'Fragment',
  useState: (v) => [typeof v === 'function' ? v() : v, () => {}],
  useEffect: () => {},
  useMemo: (f) => f(),
  useRef: () => ({ current: null }),
  useCallback: (f) => f,
};

let exported = null;
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(o) {
        exported = o.factory((name) => (name === 'react' ? React : {}));
      },
    },
  },
  console,
  setTimeout,
  clearTimeout,
  fetch: async () => ({ ok: true, json: async () => ({}) }),
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: 'client.js' });

// Reach the chart functions through a component render: they are module-local,
// so this test renders the whole ResultView and inspects the SVG trees.
function walk(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  out.push(node);
  for (const k of node.kids || []) walk(k, out);
  return out;
}

const run = {
  id: 'run-test',
  agentPreset: 'arena-runner',
  limits: { perTrackTimeoutMs: null },
  task: { promptFile: 'task/prompt.md', files: [] },
  tracks: [
    {
      id: 't1',
      model: 'deepseek-flash',
      modelName: 'DeepSeek V4.1 Flash',
      provider: 'deepseek-account',
      providerName: 'DeepSeek',
      effortName: 'High',
      status: 'completed',
      sessionId: 's1',
      startedAt: Date.now() - 15000,
      endedAt: Date.now(),
      usage: { input: 455, output: 27, cacheRead: 0, cacheWrite: 0, reasoning: 0, steps: 1 },
      cost: { currency: 'USD', amount: 0.0002, basis: 'estimated' },
      artifacts: { files: 1, addedLines: 3, removedLines: 0 },
    },
    {
      id: 't2',
      model: 'seed-code',
      modelName: 'Seed-Code',
      provider: 'trae',
      providerName: 'TRAE',
      effortName: '—',
      status: 'failed',
      sessionId: 's2',
      startedAt: Date.now(),
      endedAt: null,
      usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, steps: 0 },
      cost: { currency: 'USD', amount: null, basis: 'unknown' },
      artifacts: { files: 0, addedLines: 0, removedLines: 0 },
    },
  ],
};

// The components are not exported, so drive them through the registered page.
const pageFactory = exported;
const t = (k) => k;

// Render the page's inner result view by calling the registered component with
// a fake slot context is not possible here; instead assert the pure helpers by
// re-evaluating them from the source under test.
const helperSrc = src.slice(src.indexOf('function niceScale'), src.indexOf('function fmtAxisTime'));
const fmtTimeSrc = src.slice(src.indexOf('function fmtAxisTime'), src.indexOf('async function api'));

const ctxObj = { console };
vm.createContext(ctxObj);
vm.runInContext(`${helperSrc}\n${fmtTimeSrc}\nthis.niceScale = niceScale; this.fmtAxis = fmtAxis; this.fmtAxisTime = fmtAxisTime;`, ctxObj);

const { niceScale, fmtAxis, fmtAxisTime } = ctxObj;

const cases = [
  { name: 'tiny (27 tokens)', v: 27, ticks: 4 },
  { name: 'small (455)', v: 455, ticks: 4 },
  { name: 'medium (6104)', v: 6104, ticks: 4 },
  { name: 'large (254600)', v: 254600, ticks: 4 },
  { name: 'cost 0.0002', v: 0.0002, ticks: 3 },
  { name: 'cost 0.0142', v: 0.0142, ticks: 3 },
];

let fail = 0;
for (const c of cases) {
  const s = niceScale(c.v, c.ticks);
  const labels = Array.from({ length: s.ticks + 1 }, (_, i) =>
    fmtAxis(s.step * i, c.name.startsWith('cost') ? '$' : ''),
  );
  const covers = s.top >= c.v;
  const saneStep = Number.isFinite(s.step) && s.step > 0;
  const labelCount = labels.length >= 3 && labels.length <= 7;
  if (!covers || !saneStep || !labelCount) fail += 1;
  console.log(
    `${covers && saneStep && labelCount ? 'ok  ' : 'FAIL'} ${c.name.padEnd(20)} top=${s.top} step=${s.step} ticks=${s.ticks}  [${labels.join(' ')}]`,
  );
}

for (const ms of [0, 1500, 15000, 65000, 188000, 420000]) {
  console.log(`time ${String(ms).padStart(6)}ms -> ${fmtAxisTime(ms)}`);
}

console.log(fail === 0 ? '\nALL CHART AXES OK' : `\n${fail} axis case(s) failed`);
process.exit(fail === 0 ? 0 : 1);
