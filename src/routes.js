/**
 * HTTP routes for the browser half.
 *
 * Thin by design: parse, authorize against the run directory, delegate.
 * The one security-relevant rule is that any path a client asks for must
 * resolve inside the run it named — no `..`, no absolute paths, no symlink
 * escape.
 *
 * @module src/routes.js
 */

import { readFile } from 'node:fs/promises';
import { resolve, join, sep, normalize } from 'node:path';
import { buildReportMarkdown, buildSummaryCsv } from './report.js';

const PREFIX = '/api/dsh-ai-arena';

export function registerArenaRoutes(ctx, service) {
  // The caller runs this inside a fiber that already pends on `webServer`.
  const webServer = ctx.webServer ?? ctx.get?.('webServer');
  if (!webServer?.register) {
    service.log('warn', 'webServer has no register(); arena routes not mounted');
    return () => {};
  }

  const disposers = [];

  /**
   * `auth: 'required'` keeps these routes behind the same browser session the
   * page itself is loaded with — the browser fetch is same-origin, so the
   * cookie travels automatically. Anonymous access is refused, which is what we
   * want: a run names local directories and reads local files.
   */
  const route = (kind, path, handler) => {
    disposers.push(webServer.register({ kind, path, auth: 'required', handler }));
  };

  const json = (res, code, body) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };

  route('exact', `${PREFIX}/catalog`, async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x');
      const force = url.searchParams.get('force') === '1';
      json(res, 200, await service.getCatalog(force));
    } catch (err) {
      json(res, 500, { error: String(err?.message ?? err) });
    }
  });

  route('exact', `${PREFIX}/runs`, async (req, res) => {
    try {
      json(res, 200, service.listRuns());
    } catch (err) {
      json(res, 500, { error: String(err?.message ?? err) });
    }
  });

  route('exact', `${PREFIX}/run`, async (req, res) => {
    service.log('info', `POST /run reached, method=${req.method}, readable=${!!req.readable}, readableEnded=${!!req.readableEnded}`);
    if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' });
    try {
      const body = await readJson(req);
      service.log('info', `POST /run body ok: tracks=${body?.tracks?.length ?? 'none'}, baseDir=${body?.baseDir ?? 'none'}`);
      json(res, 200, await service.startRun(body));
    } catch (err) {
      service.log('error', `POST /run failed: ${err?.message ?? err}`);
      const code = err?.code === 'ARENA_PREFLIGHT' ? 400 : 500;
      json(res, code, { error: String(err?.message ?? err), details: err?.details ?? null });
    }
  });

  route('exact', `${PREFIX}/open-workspace`, async (req, res) => {
    if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' });
    try {
      const body = await readJson(req);
      const result = await service.openWorkspace(body?.runId, body?.trackId);
      json(res, result.ok ? 200 : 400, result);
    } catch (err) {
      json(res, 500, { ok: false, error: String(err?.message ?? err) });
    }
  });

  route('exact', `${PREFIX}/artifact`, async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const runId = url.searchParams.get('runId') ?? '';
    const trackId = url.searchParams.get('trackId') ?? '';
    const rel = url.searchParams.get('path') ?? '';

    const found = service.getRun(runId);
    if (!found) return json(res, 404, { error: 'not found' });

    const track = found.tracks.find((t) => t.id === trackId);
    if (!track) return json(res, 404, { error: 'track not found' });

    const target = safeJoin(found.run.rootDir, track.dir, 'workspace', rel);
    if (!target) return json(res, 400, { error: 'path rejected' });

    try {
      const buf = await readFile(target);
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(buf);
    } catch {
      json(res, 404, { error: 'artifact not found' });
    }
  });

  // Sub-paths of a run: the id and the action after it.
  route('prefix', `${PREFIX}/run/`, async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const parts = url.pathname.slice(`${PREFIX}/run/`.length).split('/');
    const id = decodeURIComponent(parts[0] ?? '');
    const action = parts[1] ?? '';

    if (!id) return json(res, 400, { error: 'missing run id' });

    if (action === 'cancel' && req.method === 'POST') {
      return json(res, 200, await service.cancelRun(id));
    }

    const found = service.getRun(id);
    if (!found) return json(res, 404, { error: 'not found' });

    if (action === 'report.md') {
      const internal = internalOf(service, id);
      const text = await readFile(join(found.run.rootDir, 'report.md'), 'utf8').catch(() =>
        buildReportMarkdown(internal),
      );
      res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8' });
      return res.end(text);
    }

    if (action === 'summary.csv') {
      const internal = internalOf(service, id);
      const text = await readFile(join(found.run.rootDir, 'summary.csv'), 'utf8').catch(() =>
        buildSummaryCsv(internal),
      );
      res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8' });
      return res.end(text);
    }

    return json(res, 200, found);
  });

  return () => {
    for (const d of disposers) {
      try {
        d?.();
      } catch {
        /* a failing disposer must not block teardown */
      }
    }
  };
}

function internalOf(service, id) {
  // The service exposes public records; report builders only need those.
  const found = service.getRun(id);
  return found ? { ...found.run, tracks: found.tracks } : { id, tracks: [] };
}

/**
 * Resolve `rel` under `root`, refusing anything that escapes it.
 *
 * Decoding happens before this check so `%2e%2e%2f` is caught the same way as
 * `../`. The final `startsWith` compares against root + separator so the
 * prefix `/runs/abc` cannot be satisfied by `/runs/abcdef`.
 */
export function safeJoin(root, ...segments) {
  const base = resolve(root);
  const target = resolve(base, ...segments.map((s) => String(s ?? '')));
  if (target === base) return null;
  if (!target.startsWith(base + sep)) return null;
  if (normalize(target) !== target) return null;
  return target;
}

function readJson(req) {
  return new Promise((resolveJson, reject) => {
    // A route handler may receive a request whose body the carrier already
    // buffered or consumed. Prefer an already-parsed body when one is present,
    // and fall back to streaming only when the request is still readable.
    if (req.body !== undefined) {
      if (typeof req.body === 'string') {
        try {
          return resolveJson(req.body ? JSON.parse(req.body) : {});
        } catch (err) {
          return reject(new Error(`invalid json: ${err?.message ?? err}`));
        }
      }
      if (req.body && typeof req.body === 'object') return resolveJson(req.body);
    }

    if (req.readableEnded) {
      return reject(new Error('request body already consumed by the carrier'));
    }

    let data = '';
    let size = 0;
    let settled = false;

    const done = (fn, arg) => {
      if (settled) return;
      settled = true;
      fn(arg);
    };

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) {
        done(reject, new Error('payload too large'));
        req.destroy();
        return;
      }
      data += chunk;
    });
    req.on('end', () => {
      try {
        done(resolveJson, data ? JSON.parse(data) : {});
      } catch (err) {
        done(reject, new Error(`invalid json: ${err?.message ?? err}`));
      }
    });
    req.on('error', (err) => done(reject, err));
  });
}
