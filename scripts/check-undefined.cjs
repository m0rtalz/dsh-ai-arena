// Static check: find identifiers called as bare functions that are never
// defined, imported, or bound as a parameter.
//
// This exists because a rewrite silently dropped `writeMetrics` while its call
// site stayed. `node --check` cannot see it — the file is valid syntax — and in
// a codebase with no type checker the only symptom is a runtime crash after the
// model already answered.
//
// The scanner strips comments, string literals and template literals first, so
// CSS (`var(--x)`, `rgba(...)`) and prose never produce false positives, and it
// understands destructured function parameters.
//
// Usage: node check-undefined.cjs <file...>

const fs = require('fs');

const BUILTINS = new Set([
  'Object', 'Array', 'String', 'Number', 'Boolean', 'JSON', 'Math', 'Date',
  'Promise', 'Map', 'Set', 'WeakMap', 'WeakSet', 'Symbol', 'RegExp', 'Error',
  'TypeError', 'RangeError', 'SyntaxError', 'EvalError', 'URIError',
  'parseInt', 'parseFloat', 'isNaN', 'isFinite',
  'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI',
  'structuredClone', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'require', 'module', 'exports', 'console', 'process', 'fetch',
  'AbortController', 'AbortSignal', 'URL', 'URLSearchParams',
  'TextEncoder', 'TextDecoder', 'Buffer', 'BigInt', 'Intl',
  'Reflect', 'Proxy', 'globalThis', 'undefined', 'NaN', 'Infinity',
  'arguments', 'eval', 'Function', 'AggregateError', 'WeakRef', 'FinalizationRegistry',
  'DOMPoint', 'DOMRect', 'Element', 'Node', 'Event', 'CustomEvent', 'Image',
  'ResizeObserver', 'MutationObserver', 'IntersectionObserver',
]);

// CSS functions can appear inside template-literal holes (inline styles), where
// the scanner sees them as code. They are not JavaScript calls.
const CSS_FUNCS = new Set([
  'calc', 'var', 'rgba', 'rgb', 'hsl', 'hsla', 'min', 'max', 'clamp',
  'translate', 'translateX', 'translateY', 'scale', 'rotate', 'minmax', 'repeat',
  'brightness', 'color-mix', 'linear-gradient', 'radial-gradient', 'cubic-bezier',
]);

// Language keywords that are followed by `(` but are not calls.
const KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'return', 'typeof', 'await', 'new',
  'delete', 'void', 'in', 'of', 'do', 'else', 'async', 'function', 'import',
  'export', 'constructor', 'super', 'yield', 'with', 'case', 'throw',
]);

/** Replace comment, string and template bodies with spaces, preserving offsets. */
function strip(src) {
  let out = '';
  let i = 0;
  const n = src.length;

  while (i < n) {
    const c = src[i];
    const next = src[i + 1];

    if (c === '/' && next === '/') {
      while (i < n && src[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }

    if (c === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }

    if (c === "'" || c === '"') {
      const quote = c;
      out += quote;
      i += 1;
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\') {
          out += '  ';
          i += 2;
          continue;
        }
        out += src[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += quote;
        i += 1;
      }
      continue;
    }

    if (c === '`') {
      out += '`';
      i += 1;
      let depth = 0;
      while (i < n) {
        if (src[i] === '\\') {
          out += '  ';
          i += 2;
          continue;
        }
        // A `${ }` hole carries real code, so copy it through.
        if (src[i] === '$' && src[i + 1] === '{') {
          out += '${';
          i += 2;
          depth = 1;
          while (i < n && depth > 0) {
            if (src[i] === '{') depth += 1;
            if (src[i] === '}') depth -= 1;
            if (depth === 0) break;
            out += src[i];
            i += 1;
          }
          if (i < n) {
            out += '}';
            i += 1;
          }
          continue;
        }
        if (src[i] === '`') {
          out += '`';
          i += 1;
          break;
        }
        out += src[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      continue;
    }

    out += c;
    i += 1;
  }

  return out;
}

function collectParams(list, into) {
  // Split on top-level commas only, so nested destructuring survives.
  let depth = 0;
  let buf = '';
  const parts = [];
  for (const ch of list) {
    if ('{[(<'.includes(ch)) depth += 1;
    if ('}])>'.includes(ch)) depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(buf);
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) parts.push(buf);

  for (const raw of parts) {
    let part = raw.trim();
    if (!part) continue;
    if (part.startsWith('...')) part = part.slice(3).trim();

    // The `= default` strip must come AFTER the destructuring branch, because
    // `{ createElement: h }` has no `=`, and trimming on `=` first would leave
    // the whole pattern intact but a nested `{ a = 1 }` broken.
    if (part.startsWith('{') || part.startsWith('[')) {
      // Destructured pattern. `{ a, b: c }` binds the LOCAL name after the
      // colon, and `{ a: { b } }` recurses; both matter for
      // `const { createElement: h } = React`.
      const inner = part.slice(1, -1);
      let d = 0;
      let seg = '';
      const segs = [];
      for (const ch of inner) {
        if ('{['.includes(ch)) d += 1;
        if ('}]'.includes(ch)) d -= 1;
        if (ch === ',' && d === 0) {
          segs.push(seg);
          seg = '';
        } else {
          seg += ch;
        }
      }
      if (seg.trim()) segs.push(seg);

      for (const s of segs) {
        const item = s.trim();
        if (!item) continue;
        const afterColon = item.includes(':') ? item.split(':').slice(1).join(':').trim() : item;
        if (afterColon.startsWith('{') || afterColon.startsWith('[')) {
          collectParams(afterColon.slice(1, -1), into);
        } else {
          // Strip any CR/LF: a Windows-checked-out file puts `\r` inside the
          // pattern, which then fails the identifier test.
          const local = afterColon
            .split('=')[0]
            .replace(/[\r\n\t ]/g, '')
            .replace(/^\.\.\./, '');
          if (/^[A-Za-z_$][\w$]*$/.test(local)) into.add(local);
        }
      }
      continue;
    }

    // Plain binding, possibly with a default or an alias:
    // `name`, `name = 1`, or `{ a: local }` split into its `a: local` member.
    let bare = part;
    if (bare.includes(':')) bare = bare.split(':').slice(1).join(':');
    bare = bare.split('=')[0].replace(/[\r\n\t ]/g, '').replace(/^\.\.\./, '');
    if (/^[A-Za-z_$][\w$]*$/.test(bare)) into.add(bare);
  }
}

function analyze(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const src = strip(raw);
  const declared = new Set();

  for (const m of src.matchAll(/\bfunction\s*\*?\s*([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of src.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of src.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of src.matchAll(/\b(?:const|let|var)\s+([{[][\s\S]*?[}\]])\s*=/g)) {
    // Destructured declaration: `const { a, b: c } = ...`
    collectParams(m[1].slice(1, -1), declared);
  }

  // Imports.
  for (const m of src.matchAll(/import\s+([\s\S]*?)\s+from\s/g)) {
    const clause = m[1];
    for (const id of clause.matchAll(/([A-Za-z_$][\w$]*)/g)) declared.add(id[1]);
  }

  // Function-ish parameter lists, including destructured ones.
  for (const m of src.matchAll(/function\s*\*?\s*[A-Za-z_$][\w$]*\s*\(([\s\S]*?)\)\s*\{/g)) {
    collectParams(m[1], declared);
  }
  for (const m of src.matchAll(/\(([^()]*)\)\s*=>/g)) collectParams(m[1], declared);
  for (const m of src.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*=>/g)) declared.add(m[1]);

  // Object-literal method shorthand and callbacks with a single destructured
  // parameter: `name({ a, b }) {` and `foo(({ a }) => ...)`.
  for (const m of src.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(\s*\{([\s\S]*?)\}\s*\)\s*(?:=>|\{)/g)) {
    declared.add(m[1]);
    collectParams(m[2], declared);
  }

  const problems = [];
  for (const m of src.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
    const name = m[1];
    if (declared.has(name) || BUILTINS.has(name) || KEYWORDS.has(name) || CSS_FUNCS.has(name)) continue;

    // Method shorthand: `name(args) {` defines rather than calls.
    const after = src.slice(m.index + m[0].length, m.index + m[0].length + 300);
    if (/^[^()]*\)\s*\{/.test(after)) continue;

    const line = src.slice(0, m.index).split('\n').length;
    problems.push({ name, line });
  }

  const seen = new Set();
  return problems.filter((p) => {
    if (seen.has(p.name)) return false;
    seen.add(p.name);
    return true;
  });
}

let bad = 0;
for (const file of process.argv.slice(2)) {
  for (const p of analyze(file)) {
    console.log(`${file}:${p.line}  undefined call: ${p.name}()`);
    bad += 1;
  }
}

if (bad > 0) {
  console.log(`\n${bad} undefined call(s) found`);
  process.exit(1);
}
console.log('no undefined calls');
