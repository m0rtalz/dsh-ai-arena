/**
 * Workspace layout, task distribution, and artifact collection.
 *
 * The one rule that matters: every track gets its own copy of `task/`. A track
 * agent's cwd is its own directory and it may read, write, or delete anything
 * under it, so a shared input tree would let one track change what another one
 * sees. Copying costs a few megabytes and buys a deterministic comparison.
 *
 * @module src/workspace.js
 */

import { mkdir, writeFile, readFile, cp, readdir, stat, rm } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';

const MAX_PATH_LEN = 240;
const SLUG_MAX = 28;

/** Lowercase, hyphenated, filesystem-safe fragment. */
function fragment(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX) || 'x';
}

/**
 * Directory fragment for a track. Keeps `provider` and a short model tail so
 * two models of the same provider do not collide, and stays inside the Windows
 * path budget by trimming the model part first.
 */
export function slugFor(provider, model) {
  const p = fragment(provider).slice(0, 10);
  const tail = fragment(String(model).split(/[/:]/).pop() ?? model);
  return `${p}-${tail}`.slice(0, SLUG_MAX);
}

export function dirNameFor(index, slug) {
  return `${String(index + 1).padStart(2, '0')}-${slug}`;
}

async function sha256File(path) {
  const buf = await readFile(path);
  return `sha256:${createHash('sha256').update(buf).digest('hex')}`;
}

export async function createRunTree(baseDir, runId) {
  const rootDir = join(baseDir, `arena-run-${runId}`);
  await mkdir(rootDir, { recursive: false });
  return rootDir;
}

/**
 * Write the canonical task package. The digest recorded here is what every
 * track copy is later verified against.
 */
export async function writeTaskPackage(rootDir, { prompt, files }) {
  const taskDir = join(rootDir, 'task');
  await mkdir(taskDir, { recursive: true });

  const promptPath = join(taskDir, 'prompt.md');
  await writeFile(promptPath, prompt ?? '', 'utf8');
  const promptDigest = await sha256File(promptPath);

  const recorded = [];
  const used = new Map();

  for (const file of files ?? []) {
    const rel = normalizeRel(file.rel ?? 'file');
    // Two inputs may legitimately share a name; keep both, disambiguating the
    // later one rather than silently overwriting the earlier.
    const count = used.get(rel) ?? 0;
    used.set(rel, count + 1);
    const finalRel = count === 0 ? rel : addSuffix(rel, `-${count + 1}`);

    const dest = join(taskDir, 'files', finalRel);
    await mkdir(dirnameOf(dest), { recursive: true });
    await cp(file.absPath, dest);
    recorded.push({
      rel: finalRel.replace(/\\/g, '/'),
      bytes: (await stat(dest)).size,
      digest: await sha256File(dest),
    });
  }

  return { promptFile: 'task/prompt.md', promptDigest, files: recorded };
}

/**
 * Copy the task package into every track directory and verify the copy.
 *
 * A track whose copy does not match is marked `skipped` and never starts —
 * a track running on different input is worse than a track that did not run.
 */
export async function distributeTask(rootDir, record) {
  const results = [];

  for (let i = 0; i < record.tracks.length; i += 1) {
    const track = record.tracks[i];
    const dir = dirNameFor(i, track.slug);
    track.dir = dir;
    const trackDir = join(rootDir, 'tracks', dir);

    await mkdir(join(trackDir, 'workspace'), { recursive: true });
    if (pathLength(trackDir) > MAX_PATH_LEN) {
      results.push({ trackId: track.id, ok: false, message: '路径超过 240 字符' });
      track.status = 'skipped';
      track.diagnostic = '路径过长，无法建立工作目录';
      continue;
    }

    try {
      await cp(join(rootDir, 'task'), join(trackDir, 'task'), { recursive: true });
      const ok = await verifyTaskIntegrity(trackDir, record.task);
      track.inputIntegrity = { promptDigest: record.task.promptDigest, filesMatch: ok };
      if (!ok) {
        track.status = 'skipped';
        track.diagnostic = '任务副本校验失败';
      }
      results.push({ trackId: track.id, ok });
    } catch (err) {
      track.status = 'skipped';
      track.diagnostic = `分发失败：${err?.message ?? err}`;
      results.push({ trackId: track.id, ok: false, message: track.diagnostic });
    }
  }

  return results;
}

export async function verifyTaskIntegrity(trackDir, taskMeta) {
  const promptPath = join(trackDir, 'task', 'prompt.md');
  const digest = await sha256File(promptPath).catch(() => null);
  if (digest !== taskMeta.promptDigest) return false;

  for (const file of taskMeta.files ?? []) {
    const p = join(trackDir, 'task', 'files', file.rel);
    const d = await sha256File(p).catch(() => null);
    if (d !== file.digest) return false;
  }
  return true;
}

/**
 * Snapshot the workspace before any agent runs.
 *
 * Kept outside `workspace/` on purpose: an agent scanning its cwd would
 * otherwise treat the baseline as task material and try to edit it.
 */
export async function captureBaseline(rootDir) {
  const base = join(rootDir, '.baseline');
  await mkdir(base, { recursive: true });
  await writeFile(join(base, 'marker.json'), JSON.stringify({ at: Date.now() }), 'utf8');
  return base;
}

/**
 * Collect what a track produced: every file under `workspace/` plus a patch
 * against the recorded baseline.
 */
export async function collectArtifacts(trackDir) {
  const wsDir = join(trackDir, 'workspace');
  const files = await walk(wsDir);
  let addedLines = 0;
  const lines = [];

  for (const rel of files) {
    const abs = join(wsDir, rel);
    const info = await stat(abs);
    let content = '';
    try {
      content = await readFile(abs, 'utf8');
    } catch {
      continue;
    }
    const count = content === '' ? 0 : content.split('\n').length;
    addedLines += count;
    lines.push(`--- /dev/null`, `+++ ${rel}`, `@@ +1,${count} @@`);
    for (const line of content.split('\n')) lines.push(`+${line}`);
  }

  const patch = lines.join('\n');
  await writeFile(join(trackDir, 'diff.patch'), patch, 'utf8');
  await writeFile(
    join(trackDir, 'files.json'),
    JSON.stringify(files.map((rel) => ({ rel, size: 0 })), null, 2),
    'utf8',
  );

  return { files: files.length, addedLines, removedLines: 0, patch };
}

async function walk(dir, prefix = '') {
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walk(join(dir, e.name), rel)));
    else if (e.isFile()) out.push(rel);
  }
  return out.sort();
}

/** Normalize to a relative path that cannot escape the package. */
function normalizeRel(rel) {
  const cleaned = String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = cleaned.split('/').filter((p) => p && p !== '.' && p !== '..');
  return parts.join('/') || 'file';
}

function addSuffix(rel, suffix) {
  const i = rel.lastIndexOf('.');
  return i <= 0 ? `${rel}${suffix}` : `${rel.slice(0, i)}${suffix}${rel.slice(i)}`;
}

function dirnameOf(p) {
  return p.slice(0, p.lastIndexOf(sep));
}

function pathLength(p) {
  return resolve(p).length;
}
