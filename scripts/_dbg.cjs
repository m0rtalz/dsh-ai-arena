const fs = require('fs');
const vm = require('vm');

let src = fs.readFileSync('scripts/check-undefined.cjs', 'utf8');
// Expose internals for debugging.
src = src.replace(
  /let bad = 0;[\s\S]*$/,
  'module.exports = { analyze, strip, collectParams };\n',
);
src = src.replace(
  'const seen = new Set();',
  'if (globalThis.DBG) console.log("declared has h:", declared.has("h"), "count:", declared.size);\n  const seen = new Set();',
);

const mod = { exports: {} };
const sandbox = { module: mod, require, console, process, globalThis: { DBG: true } };
vm.createContext(sandbox);
vm.runInContext(src, sandbox, { filename: 'check-undefined.cjs' });

const { strip, collectParams } = mod.exports;

const raw = fs.readFileSync('client.js', 'utf8');
const stripped = strip(raw);
const i = stripped.indexOf('createElement');
console.log('stripped around createElement:');
console.log(JSON.stringify(stripped.slice(Math.max(0, i - 30), i + 90)));

const set = new Set();
const m = stripped.match(/\b(?:const|let|var)\s+([{[][\s\S]*?[}\]])\s*=/);
console.log('decl match:', m ? JSON.stringify(m[1].slice(0, 100)) : 'NONE');
if (m) {
  collectParams(m[1].slice(1, -1), set);
  console.log('collected:', [...set].join(', '));
}
