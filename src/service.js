/**
 * Arena service — the object the routes and tools talk to.
 *
 * Holds run state in memory, derives every number from session logs, and keeps
 * the file layout that a finished run leaves behind.
 *
 * @module src/service.js
 */

import { join } from 'node:path';
import { snapshot, validateTracks, displayNames } from './catalog.js';
import { preflight } from './preflight.js';
import {
  createRunTree,
  writeTaskPackage,
  distributeTask,
  captureBaseline,
  collectArtifacts,
  slugFor,
} from './workspace.js';
import { runTrack, statusOfSession } from './execute.js';

/** @typedef {'pending'|'running'|'completed'|'failed'|'timeout'|'cancelled'|'skipped'} TrackStatus */

let seq = 0;

function runId() {
  const d = new Date();
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(
    d.getMinutes(),
  )}${p(d.getSeconds())}`;
}

export function arenaService(ctx, options) {
  /** @type {Map<string, RunRecord>} */
  const runs = new Map();
  let routeCapable = false;

  const log = (level, msg, extra) => {
    const fn = ctx.logger?.[level] ?? (() => {});
    try {
      fn.call(ctx.logger, `[ai-arena] ${msg}`, extra ?? '');
    } catch {
      /* logging must never break a run */
    }
  };

  const service = {
    options,

    markRouteCapable(v) {
      routeCapable = v;
    },

    get routeCapable() {
      return routeCapable;
    },

    /** Catalog for the picker. */
    async getCatalog(force = false) {
      return snapshot(ctx, { force });
    },

    /** Validate a draft without starting anything. */
    async validateDraft(tracks) {
      return validateTracks(ctx, tracks);
    },

    listRuns() {
      return [...runs.values()]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(publicRun);
    },

    getRun(id) {
      const r = runs.get(id);
      return r ? { run: publicRun(r), tracks: r.tracks.map(publicTrack) } : null;
    },

    /**
     * Create a run and start every track at once.
     *
     * @param {{
     *   baseDir: string,
     *   prompt: string,
     *   files?: Array<{ rel: string, absPath: string }>,
     *   tracks: Array<{ id?: string, provider: string, model: string, effort?: string|null }>,
     * }} request
     */
    async startRun(request) {
      const snap = await snapshot(ctx, { force: true });
      const id = runId();

      const tracks = request.tracks.map((t, i) => {
        const names = displayNames(snap, t);
        return {
          id: t.id ?? `t${i + 1}`,
          ...t,
          effort: t.effort ?? null,
          ...names,
          slug: slugFor(t.provider, t.model),
          status: /** @type {TrackStatus} */ ('pending'),
          sessionId: null,
          usage: emptyUsage(),
          cost: null,
          startedAt: null,
          endedAt: null,
          diagnostic: null,
        };
      });

      const pre = await preflight(ctx, {
        id,
        baseDir: request.baseDir,
        tracks,
      });
      if (!pre.ok) {
        const err = new Error('preflight failed');
        err.code = 'ARENA_PREFLIGHT';
        err.details = pre;
        throw err;
      }

      const rootDir = await createRunTree(request.baseDir, id);
      const taskMeta = await writeTaskPackage(rootDir, {
        prompt: request.prompt,
        files: request.files ?? [],
      });

      const record = {
        id,
        createdAt: Date.now(),
        baseDir: request.baseDir,
        rootDir,
        status: 'running',
        agentPreset: 'arena-runner',
        catalogAt: snap.at,
        limits: {
          allStartTogether: true,
          perTrackTimeoutMs:
            typeof request.perTrackTimeoutMs === 'number' && request.perTrackTimeoutMs > 0
              ? request.perTrackTimeoutMs
              : options.perTrackTimeoutMs,
          trackMayDelegate: false,
        },
        task: taskMeta,
        tracks,
        warnings: pre.warnings,
      };
      runs.set(id, record);

      // Fire and forget: the HTTP call returns the id immediately, the browser
      // follows progress over SSE. Each track is independent.
      void (async () => {
        try {
          await distributeTask(rootDir, record);
          await captureBaseline(rootDir);
        } catch (err) {
          record.status = 'failed';
          record.diagnostic = err?.message ?? String(err);
          log('error', `run ${id} setup failed`, err);
          return;
        }

        await Promise.all(
          record.tracks.map(async (track) => {
            try {
              await runTrack(ctx, record, track, service);
            } catch (err) {
              // A crash in the bookkeeping must not erase a result the model
              // already produced. Keep whatever status the track reached; if it
              // never left 'running', that is a genuine failure.
              if (track.status === 'running' || track.status === 'pending') {
                track.status = 'failed';
              }
              track.diagnostic =
                track.diagnostic ?? `收尾失败：${err?.message ?? String(err)}`;
              track.endedAt = track.endedAt ?? Date.now();
              log('error', `track ${track.id} bookkeeping crashed`, err);
            }
          }),
        );

        const all = record.tracks.every((t) => t.status !== 'pending' && t.status !== 'running');
        record.status = all ? 'completed' : 'completed';
        record.endedAt = Date.now();
        await finishRun(ctx, record);
      })();

      return { runId: id, rootDir };
    },

    /**
     * Open one track's working directory in the host file manager.
     *
     * Uses the Host's `desktopFiles` service, which verifies the path through
     * the composed filesystem before handing it to the native opener. Never
     * throws to the route: the caller gets `{ ok, error }` so the UI can say
     * why nothing happened.
     */
    async openWorkspace(runId, trackId) {
      const record = runs.get(runId);
      if (!record) return { ok: false, error: 'run not found' };
      const track = record.tracks.find((t) => t.id === trackId);
      if (!track || !track.dir) return { ok: false, error: 'track not found' };

      const dir = join(record.rootDir, 'tracks', track.dir);
      try {
        const desktopFiles = ctx.get?.('desktopFiles');
        if (!desktopFiles?.open) {
          return { ok: false, error: 'desktop file opener unavailable', path: dir };
        }
        if (typeof desktopFiles.canOpen === 'function' && !desktopFiles.canOpen()) {
          return { ok: false, error: 'desktop opening is not available', path: dir };
        }
        const ctrl = new AbortController();
        await desktopFiles.open({ path: dir }, ctrl.signal);
        return { ok: true, path: dir };
      } catch (err) {
        log('warn', `openWorkspace failed for ${trackId}: ${err?.message ?? err}`);
        return { ok: false, error: err?.message ?? String(err), path: dir };
      }
    },

    async cancelRun(id) {
      const record = runs.get(id);
      if (!record) return { ok: false, reason: 'not-found' };
      for (const track of record.tracks) {
        if (track.status !== 'running') continue;
        const agent = track.sessionId ? ctx.agents.get(track.sessionId) : undefined;
        try {
          agent?.cancel?.({ kind: 'user' });
        } catch (err) {
          log('warn', `cancel ${track.id} failed`, err);
        }
      }
      return { ok: true };
    },

    log,
  };

  return service;
}

async function finishRun(ctx, record) {
  try {
    const { buildReportMarkdown, buildSummaryCsv } = await import('./report.js');
    const md = buildReportMarkdown(record);
    const csv = buildSummaryCsv(record);
    const { writeFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    await writeFile(join(record.rootDir, 'report.md'), md, 'utf8');
    await writeFile(join(record.rootDir, 'summary.csv'), csv, 'utf8');
    await writeFile(
      join(record.rootDir, 'run.json'),
      JSON.stringify(publicRun(record), null, 2),
      'utf8',
    );
  } catch (err) {
    record.diagnostic = `report failed: ${err?.message ?? err}`;
  }
}

function emptyUsage() {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    reasoning: 0,
    steps: 0,
    toolCalls: 0,
    toolErrors: 0,
  };
}

function publicRun(r) {
  return {
    id: r.id,
    createdAt: r.createdAt,
    endedAt: r.endedAt ?? null,
    status: r.status,
    baseDir: r.baseDir,
    rootDir: r.rootDir,
    agentPreset: r.agentPreset,
    catalogAt: r.catalogAt,
    limits: r.limits,
    task: r.task,
    warnings: r.warnings ?? [],
    tracks: r.tracks.map(publicTrack),
  };
}

function publicTrack(t) {
  return {
    id: t.id,
    dir: t.dir ?? null,
    slug: t.slug,
    provider: t.provider,
    providerName: t.providerName,
    model: t.model,
    modelName: t.modelName,
    effort: t.effort,
    effortName: t.effortName,
    status: t.status,
    sessionId: t.sessionId,
    usage: t.usage,
    cost: t.cost,
    startedAt: t.startedAt,
    endedAt: t.endedAt,
    diagnostic: t.diagnostic,
    artifacts: t.artifacts ?? null,
    context: t.context ?? null,
    inputIntegrity: t.inputIntegrity ?? null,
    steps: t.steps ?? [],
    composition: t.composition ?? null,
  };
}
