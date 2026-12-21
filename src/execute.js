/**
 * One track = one ordinary Session.
 *
 * Deliberately not a subagent: a subagent folds under its parent's catalog and
 * needs its own view opened to see the work, and it is bounded by
 * SubagentCapacity. An ordinary Session sits in the sidebar next to everyday
 * conversations, renders reasoning and tool calls through the standard view,
 * and — the reason that matters most here — its log IS the ledger, so the live
 * numbers and the final numbers come from the same source.
 *
 * The handle is never disposed. Disposing removes the Session, and then the
 * user can no longer open the track to read what the model actually did.
 *
 * @module src/execute.js
 */

import { join } from 'node:path';
import { writeFile, readFile } from 'node:fs/promises';
import { reconcile, createUsageFolder } from './ledger.js';
import { computeCost } from './pricing.js';
import { collectArtifacts } from './workspace.js';

const CANCEL_GRACE_MS = 10_000;

/**
 * Build the message a track receives.
 *
 * The prompt body is read from the track's own copy of `task/prompt.md` rather
 * than from memory: the file is what the digest covers, so reading it here is
 * what makes the integrity check meaningful. The run record keeps no copy of
 * the text after this point.
 */
export async function buildPrompt(record, track) {
  const abs = join(record.rootDir, 'tracks', track.dir);
  const promptPath = join(abs, 'task', 'prompt.md');

  let body = '';
  try {
    body = await readFile(promptPath, 'utf8');
  } catch {
    body = '';
  }

  return [
    body.trimEnd(),
    '',
    '---',
    `你的工作目录：${abs}${sep()}workspace`,
    `任务文件：${abs}${sep()}task${sep()}files${sep()}（提示词原文在 ${promptPath}）`,
    '请把产出全部写在 workspace 内。',
  ].join('\n');
}

function sep() {
  return process.platform === 'win32' ? '\\' : '/';
}

/**
 * Run one track to completion. Resolves when the agent is idle; never throws
 * for a track-level failure — the track object carries the outcome.
 */
export async function runTrack(ctx, record, track, service) {
  const startedAt = Date.now();
  track.startedAt = startedAt;
  track.status = 'running';

  const trackAbs = join(record.rootDir, 'tracks', track.dir);
  const cwd = join(trackAbs, 'workspace');

  let handle;
  let timer;
  let detachLive = null;

  try {
    handle = await ctx.agents.create({
      sessionId: sessionIdFor(record.id, track.slug),
      meta: {
        cwd,
        agentPreset: record.agentPreset,
        origin: undefined,
      },
      agentOptions: {
        provider: track.provider,
        model: track.model,
        reasoningEffort: track.effort ?? undefined,
      },
    });

    const agent = handle.agent;
    track.sessionId = agent.id;

    // Live fold while the track is still running, so the chart tooltips have
    // per-step data before the turn ends. Replaced by the authoritative
    // reconcile() below once the track settles.
    try {
      const live = createUsageFolder();
      live.applyAll(resolveSession(ctx, agent.id)?.snapshotEvents?.() ?? []);
      detachLive = ctx.on('session/event', (session, event) => {
        if (session?.id !== agent.id) return;
        live.apply(event);
        const r = live.result();
        track.usage = r.usage;
        track.context = r.context;
        track.steps = r.steps;
        track.composition = r.composition;
      });
    } catch (err) {
      service?.log?.('warn', `live fold unavailable for ${track.id}: ${err?.message ?? err}`);
    }

    agent.followup({
      content: [{ type: 'text', text: await buildPrompt(record, track) }],
      source: { kind: 'user' },
    });

    const timeoutMs = record.limits?.perTrackTimeoutMs;
    if (typeof timeoutMs === 'number' && timeoutMs > 0) {
      timer = setTimeout(() => {
        try {
          agent.cancel({ kind: 'user' });
        } catch {
          /* the loop may already be closing */
        }
        track.timedOut = true;
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
    }

    await agent.whenIdle();
  } catch (err) {
    track.status = 'failed';
    track.diagnostic = err?.message ?? String(err);
  } finally {
    if (timer) clearTimeout(timer);
    if (typeof detachLive === 'function') {
      try {
        detachLive();
      } catch {
        /* a listener failure must not break the run */
      }
    }
  }

  track.endedAt = Date.now();

  // Numbers come from the log, not from anything held in memory.
  if (track.sessionId) {
    const session = resolveSession(ctx, track.sessionId);
    if (session) {
      const folded = await reconcile(ctx, session);
      track.usage = folded.usage;
      track.context = folded.context;
      // Per-step series (turn, step, timing, usage) drives the chart tooltips.
      track.steps = folded.steps ?? [];
      // Token composition: system prompt, tool defs, user, inject, skill,
      // tool calls, thinking, answers — what the tokens were spent on.
      track.composition = folded.composition ?? null;
      const reason = statusOfSession(session);
      // Only overwrite a status we know: `unknown` means the log could not be
      // read, which is not evidence that the track failed.
      if (track.status !== 'failed' && reason !== 'unknown') {
        track.status = track.timedOut ? 'timeout' : reason;
      }
      const errText = lastTurnError(session);
      if (errText && !track.diagnostic) track.diagnostic = errText;
      // Final answer for the report; the Session itself remains the source.
      try {
        const final = lastAssistantText(session);
        if (final) await writeFile(join(trackAbs, 'final.md'), final, 'utf8');
      } catch {
        /* a missing final.md is not a run failure */
      }
    } else {
      service?.log?.('warn', `session ${track.sessionId} not readable; numbers left empty`);
    }

    track.cost = computeCost(service?.options?.pricingEnabled ?? true, track);
  }

  try {
    track.artifacts = await collectArtifacts(trackAbs);
  } catch (err) {
    track.artifacts = { files: 0, addedLines: 0, removedLines: 0, error: String(err) };
  }

  // A metrics write must never decide the track's fate: the numbers are
  // already on the object, the file is a convenience.
  try {
    await writeMetrics(trackAbs, track);
  } catch (err) {
    service?.log?.('warn', `metrics write failed for ${track.id}: ${err?.message ?? err}`);
  }
  return track;
}

/**
 * Persist one track's numbers next to its workspace.
 *
 * Written for humans and for later tooling, so it carries the identifiers a
 * reader needs to find the source: the session id and the two display names
 * that make a historical report reproducible after a model is renamed.
 */
async function writeMetrics(trackAbs, track) {
  const payload = {
    schema: 1,
    trackId: track.id,
    slug: track.slug,
    provider: track.provider,
    providerName: track.providerName,
    model: track.model,
    modelName: track.modelName,
    effort: track.effort,
    effortName: track.effortName,
    status: track.status,
    sessionId: track.sessionId,
    startedAt: track.startedAt,
    endedAt: track.endedAt,
    wallMs:
      track.startedAt && track.endedAt ? track.endedAt - track.startedAt : null,
    usage: track.usage,
    cost: track.cost,
    context: track.context,
    steps: track.steps ?? [],
    composition: track.composition ?? null,
    artifacts: track.artifacts
      ? {
          files: track.artifacts.files,
          addedLines: track.artifacts.addedLines,
          removedLines: track.artifacts.removedLines,
        }
      : null,
    inputIntegrity: track.inputIntegrity ?? null,
    diagnostic: track.diagnostic ?? null,
  };

  await writeFile(
    join(trackAbs, 'metrics.json'),
    JSON.stringify(payload, null, 2),
    'utf8',
  );
}

function sessionIdFor(runId, slug) {
  return `arena-${runId}-${slug}`;
}

/**
 * Look up a live session by id across the two shapes the service may take.
 *
 * `ctx.sessions` is the injected service on this Host; `ctx.get('sessions')` is
 * the fallback for a composition that provides it later. Both are tried because
 * a missing read silently zeroes every number on the card.
 */
function resolveSession(ctx, sessionId) {
  try {
    const direct = ctx.sessions?.get?.(sessionId);
    if (direct) return direct;
  } catch {
    /* fall through to the optional lookup */
  }
  try {
    return ctx.get?.('sessions')?.get?.(sessionId) ?? null;
  } catch {
    return null;
  }
}

/**
 * Read the outcome from the log's last `turn/end`, which is the same signal the
 * rest of the Harness uses.
 */
/**
 * Read the outcome from the session log.
 *
 * Uses the *last assistant message that produced content* as the signal rather
 * than only the final `turn/end`: a completed answer followed by a user-aborted
 * extra turn is still a track that did its job, and marking it failed throws
 * away a perfectly good result.
 *
 * Returns `unknown` — never `failed` — when the log cannot be read. A missing
 * reading is not evidence of failure.
 */
export function statusOfSession(session) {
  const events = session?.snapshotEvents?.() ?? [];
  if (events.length === 0) return 'unknown';

  const ends = [];
  for (const e of events) {
    if (e.type === 'turn/end') ends.push(e.data?.reason?.kind ?? 'completed');
  }

  // A track that produced at least one completed turn did its work. Later
  // aborts or errors are recorded in the diagnostic, not as a failed track.
  if (ends.includes('completed')) return 'completed';

  if (ends.length === 0) return 'unknown';

  const last = ends[ends.length - 1];
  if (last === 'max-tokens') return 'failed';
  if (last === 'error' || last === 'blocked') return 'failed';
  if (last === 'aborted') return 'cancelled';
  if (last === 'interrupted' || last === 'forked') return 'completed';
  return 'unknown';
}

export function lastTurnError(session) {
  const events = session?.snapshotEvents?.() ?? [];
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i];
    if (e.type === 'turn/end') {
      const reason = e.data?.reason;
      if (reason?.kind === 'error') {
        const err = reason.error;
        return [err?.message, err?.code ? `(${err.code})` : null].filter(Boolean).join(' ');
      }
    }
  }
  return null;
}

export function lastAssistantText(session) {
  const events = session.snapshotEvents?.() ?? [];
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i];
    if (e.type !== 'assistant/message') continue;
    const blocks = e.data?.message?.content ?? [];
    const text = blocks
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('\n')
      .trim();
    if (text) return text;
  }
  return null;
}
