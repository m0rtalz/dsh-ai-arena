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
import { writeFile } from 'node:fs/promises';
import { reconcile } from './ledger.js';
import { computeCost } from './pricing.js';
import { collectArtifacts } from './workspace.js';

const CANCEL_GRACE_MS = 10_000;

export function buildPrompt(record, track) {
  const abs = join(record.rootDir, 'tracks', track.dir);
  return [
    record.taskPrompt ?? '',
    '',
    '---',
    `你的工作目录：${abs}${sep()}workspace`,
    `任务文件：${abs}${sep()}task${sep()}files${sep()}（提示词原文在 ${abs}${sep()}task${sep()}prompt.md）`,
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

    // Group the session under the run's workspace so the sidebar does not
    // scatter N conversations. Best-effort: a failure here costs organization,
    // not the run.
    try {
      const ws = ctx.get?.('workspaceRegistry');
      if (ws?.get) {
        const owned = ctx.workspaceRegistry
          .list?.()
          .find((w) => resolve(w.path) === resolve(record.rootDir));
        if (owned) await owned.attachSession(agent.id);
      }
    } catch (err) {
      service?.log?.('warn', `attachSession failed for ${track.id}`, err);
    }

    agent.followup({
      content: [{ type: 'text', text: buildPrompt(record, track) }],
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
  }

  track.endedAt = Date.now();

  // Numbers come from the log, not from anything held in memory.
  if (track.sessionId) {
    const session = ctx.get?.('sessions')?.get?.(track.sessionId);
    if (session) {
      const folded = await reconcile(ctx, session);
      track.usage = folded.usage;
      track.context = folded.context;
      const reason = statusOfSession(session);
      if (track.status !== 'failed') {
        track.status = track.timedOut ? 'timeout' : reason;
      }
      if (reason === 'failed' && !track.diagnostic) {
        track.diagnostic = lastTurnError(session);
      }
      // Final answer for the report; the Session itself remains the source.
      try {
        const final = lastAssistantText(session);
        if (final) await writeFile(join(trackAbs, 'final.md'), final, 'utf8');
      } catch {
        /* a missing final.md is not a run failure */
      }
    }

    track.cost = computeCost(service?.options?.pricingEnabled ?? true, track);
  }

  try {
    track.artifacts = await collectArtifacts(trackAbs);
  } catch (err) {
    track.artifacts = { files: 0, addedLines: 0, removedLines: 0, error: String(err) };
  }

  writeMetrics(trackAbs, track).catch(() => {});
  return track;
}

function sessionIdFor(runId, slug) {
  return `arena-${runId}-${slug}`;
}

/**
 * Read the outcome from the log's last `turn/end`, which is the same signal the
 * rest of the Harness uses.
 */
export function statusOfSession(session) {
  const events = session.snapshotEvents?.() ?? [];
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i];
    if (e.type !== 'turn/end') continue;
    const kind = e.data?.reason?.kind;
    if (kind === 'completed') return 'completed';
    if (kind === 'max-tokens') return 'failed';
    if (kind === 'aborted') return 'cancelled';
    if (kind === 'error' || kind === 'blocked') return 'failed';
    return 'completed';
  }
  return 'failed';
}

function lastTurnError(session) {
  const events = session.snapshotEvents?.() ?? [];
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i];
    if (e.type === 'turn/end' && e.data?.reason?.kind === 'error') {
      return e.data.reason.error?.message ?? 'model request failed';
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
