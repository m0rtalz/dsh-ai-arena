/**
 * Preflight — the last gate before a run costs money.
 *
 * Everything here is a hard refusal or a warning; nothing starts a track.
 *
 * @module src/preflight.js
 */

import { access, constants, statfs } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { validateTracks } from './catalog.js';

const MIN_FREE_BYTES = 200 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;
const WARN_TRACK_COUNT = 12;

async function writable(path) {
  try {
    await access(path, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {*} ctx
 * @param {{ id: string, baseDir: string, tracks: any[] }} run
 * @returns {Promise<{ ok: boolean, fatal: Array, warnings: Array }>}
 */
export async function preflight(ctx, run) {
  const fatal = [];
  const warnings = [];

  if (!run.baseDir || typeof run.baseDir !== 'string') {
    fatal.push({ code: 'BASE_DIR_MISSING', message: '基准目录未指定' });
  } else {
    const exists = await writable(run.baseDir).catch(() => false);
    if (!exists) {
      // The base dir must exist; we create the run folder inside it, not the
      // base itself, so a typo does not silently create a tree somewhere odd.
      fatal.push({
        code: 'BASE_DIR_UNWRITABLE',
        message: `基准目录不存在或不可写：${run.baseDir}`,
      });
    } else {
      try {
        const sf = await statfs(run.baseDir);
        const free = Number(sf.bavail) * Number(sf.bsize);
        if (Number.isFinite(free) && free < MIN_FREE_BYTES) {
          warnings.push({
            code: 'LOW_DISK',
            message: `基准目录所在盘剩余空间不足 200 MB`,
          });
        }
      } catch {
        /* statfs is best-effort */
      }
    }
  }

  if (!Array.isArray(run.tracks) || run.tracks.length === 0) {
    fatal.push({ code: 'NO_TRACKS', message: '至少选择一条赛道' });
  }

  // Duplicate (provider, model, effort) makes the comparison meaningless.
  const seen = new Map();
  for (const t of run.tracks ?? []) {
    const key = `${t.provider}\u0000${t.model}\u0000${t.effort ?? ''}`;
    if (seen.has(key)) {
      fatal.push({
        trackId: t.id,
        code: 'DUPLICATE_TRACK',
        message: `与赛道 ${seen.get(key)} 重复：同一 provider / model / 思考强度`,
      });
    } else {
      seen.set(key, t.id);
    }
  }

  // Slugs must stay unique and short enough for Windows paths.
  const slugs = new Map();
  for (const t of run.tracks ?? []) {
    if (slugs.has(t.slug)) {
      fatal.push({
        trackId: t.id,
        code: 'DUPLICATE_SLUG',
        message: `目录名 ${t.slug} 与赛道 ${slugs.get(t.slug)} 冲突`,
      });
    } else {
      slugs.set(t.slug, t.id);
    }
  }

  if ((run.tracks ?? []).length > WARN_TRACK_COUNT) {
    warnings.push({
      code: 'MANY_TRACKS',
      message: `${run.tracks.length} 条赛道会同时发出 ${run.tracks.length} 个请求，可能触发限流`,
    });
  }

  const totalBytes = (run.task?.files ?? []).reduce((n, f) => n + (f.bytes ?? 0), 0);
  if (totalBytes > MAX_ATTACHMENT_BYTES) {
    warnings.push({
      code: 'LARGE_ATTACHMENTS',
      message: `附带文件共 ${(totalBytes / 1024 / 1024).toFixed(1)} MB，会复制 N 份`,
    });
  }

  // Authoritative model + effort check.
  const checks = await validateTracks(ctx, run.tracks ?? []);
  for (const c of checks) {
    if (!c.ok) {
      fatal.push({
        trackId: c.trackId,
        code: c.code,
        message: c.message,
        suggestion: c.suggestion,
      });
    }
  }

  return { ok: fatal.length === 0, fatal, warnings };
}
