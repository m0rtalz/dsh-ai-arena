// Static check: find identifiers that are called as bare functions in a module
// but never defined, imported, or declared as a parameter.
//
// This exists because a rewrite silently dropped writeMetrics and the only
// symptom was every track failing at runtime with "writeMetrics is not
// defined". `node --check` cannot catch it: the file is valid syntax.
//
// Usage: node check-undefined.cjs src/execute.js [more files...]

const fs = require('fs');

const BUILTINS = new Set([
  'Object', 'Array', 'String', 'Number', 'Boolean', 'JSON', 'Math', 'Date',
  'Promise', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Symbol', 'RegExp', 'Error',
  'TypeError', 'RangeError', 'SyntaxError', 'parseInt', 'parseFloat',
  'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'structuredClone',
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask',
  'require', 'module', 'exports', 'console', 'process', 'fetch', 'AbortController',
  'AbortSignal', 'URL', 'URLSearchParams', 'TextEncoder', 'TextDecoder',
  'Buffer', 'BigInt', 'Intl', 'Reflect', 'Proxy', 'globalThis', 'undefined',
  'NaN', 'Infinity', 'arguments', 'eval', 'Function', 'AggregateError',
]);

function analyze(file) {
  const src = fs.readFileSync(file, 'utf8');

  // Declared names: function declarations, const/let/var, class, imports,
  // and named exports.
  const declared = new Set();

  for (const m of src.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of src.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of src.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of src.matchAll(/\b(?:const|let|var)\s+\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      const name = part.split(':').pop().trim().split(/\s/)[0];
      if (/^[A-Za-z_$][\w$]*$/.test(name)) declared.add(name);
    }
  }
  for (const m of src.matchAll(/\b(?:const|let|var)\s+\[([^\]]+)\]/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s/)[0];
      if (/^[A-Za-z_$][\w$]*$/.test(name)) declared.add(name);
    }
  }
  for (const m of src.matchAll(/import\s+(?:([A-Za-z_$][\w$]*)|\{([^}]+)\}|[^'"]*?)\s*from/g)) {
    if (m[1]) declared.add(m[1]);
    if (m[2]) {
      for (const part of m[2].split(',')) {
        const name = part.split(/\s+as\s+/).pop().trim();
        if (/^[A-Za-z_$][\w$]*$/.test(name)) declared.add(name);
      }
    }
  }
  for (const m of src.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) {
    declared.add(m[1]);
  }

  // Parameters of every function-ish construct.
  for (const m of src.matchAll(/\(([^()]*)\)\s*=>/g)) addParams(m[1]);
  for (const m of src.matchAll(/\b([A-Za-z_$][\w$]*)\s*=>/g)) declared.add(m[1]);
  for (const m of src.matchAll(/function[^(]*\(([^()]*)\)/g)) addParams(m[1]);
  for (const m of src.matchAll(/\(([^()]*)\)\s*\{/g)) addParams(m[1]);

  function addParams(list) {
    for (const part of list.split(',')) {
      let name = part.split('=')[0].trim();
      if (name.startsWith('...')) name = name.slice(3).trim();
      if (/^[A-Za-z_$][\w$]*$/.test(name)) declared.add(name);
    }
  }

  // Bare calls: `name(` not preceded by `.` or `function` or `new`.
  //
  // Object-literal method shorthand (`markRouteCapable() {`) looks like a call
  // to a naive matcher, so a name is skipped when the same match is followed by
  // `{` on the same line without a closing paren — that is a method, not a call.
  const problems = [];
  const callRe = /(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g;
  for (const m of src.matchAll(callRe)) {
    const name = m[1];
    if (declared.has(name) || BUILTINS.has(name)) continue;
    if (/^(if|for|while|switch|catch|return|typeof|await|new|delete|void|in|of|do|else|async|function|import|export|constructor)$/.test(name)) continue;

    // Method shorthand inside an object literal: `name(args) {`
    const afterMatch = src.slice(m.index + m[0].length, m.index + m[0].length + 200);
    if (/^[^()]*\)\s*\{/.test(afterMatch)) continue;

    const line = src.slice(0, m.index).split('\n').length;
    problems.push({ name, line });
  }

  return problems;
}

let bad = 0;
for (const file of process.argv.slice(2)) {
  const problems = analyze(file);
  // Dedupe by name so one missing helper is reported once.
  const seen = new Set();
  const unique = problems.filter((p) => {
    if (seen.has(p.name)) return false;
    seen.add(p.name);
    return true;
  });

  for (const p of unique) {
    console.log(`${file}:${p.line}  undefined call: ${p.name}()`);
    bad += 1;
  }
}

if (bad > 0) {
  console.log(`\n${bad} undefined call(s) found`);
  process.exit(1);
}
console.log('no undefined calls');
