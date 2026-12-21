/**
 * Ledger — every number the UI shows comes from the session log.
 *
 * The live stream (`agent/assistant-stream`) exists only to animate. When a
 * track settles, the console reconciles against the log, and the two must
 * agree; a mismatch means the animation lied, not that the log is wrong.
 *
 * The folder also records one entry per step (turn, step, timing, usage), which
 * is what the chart tooltips read: a hovered point can say "第 11 轮 · 第 67
 * 步" and show how long that step took.
 *
 * @module src/ledger.js
 */

// Upper bound on retained per-step detail. Totals stay exact regardless; only
// the chart series is truncated if a session somehow exceeds this.
const MAX_STEPS = 2000;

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

function emptyStepUsage() {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 };
}

function addUsage(target, u) {
  if (!target || !u) return;
  target.input += u.inputTokens ?? 0;
  target.output += u.outputTokens ?? 0;
  target.cacheRead += u.cacheReadTokens ?? 0;
  target.cacheWrite += u.cacheWriteTokens ?? 0;
  target.reasoning += u.reasoningTokens ?? 0;
}

/**
 * Create an incremental folder over session events.
 *
 * `apply(event)` is idempotent per seq: replaying an event that is already
 * folded is ignored, which lets a live listener be attached after the initial
 * snapshot without double counting.
 */
export function createUsageFolder() {
  const usage = emptyUsage();
  const steps = [];
  let current = null;
  let contextWindow = null;
  let peakTokens = 0;
  let lastSeq = -1;
  let lastOrdinal = 0;

  function closeCurrent(at) {
    if (current && current.endedAt == null) {
      current.endedAt = at ?? current.startedAt;
    }
    current = null;
  }

  function openStep(turn, step, at) {
    closeCurrent(at);
    lastOrdinal += 1;
    current = {
      ordinal: lastOrdinal,
      turn: turn ?? 0,
      step: step ?? 0,
      startedAt: at ?? null,
      endedAt: null,
      usage: emptyStepUsage(),
      toolCalls: 0,
      toolErrors: 0,
    };
    steps.push(current);
    if (steps.length > MAX_STEPS) steps.splice(0, steps.length - MAX_STEPS);
  }

  function apply(event) {
    if (!event || typeof event.type !== 'string') return;
    if (typeof event.seq === 'number') {
      if (event.seq <= lastSeq) return;
      lastSeq = event.seq;
    }

    const data = event.data ?? {};

    switch (event.type) {
      case 'step/start': {
        openStep(data.turn, data.step, event.time);
        break;
      }
      case 'assistant/message': {
        const u = data.usage;
        // A message always belongs to a step. If its `step/start` never arrived
        // (older log shape, or a resumed tail), open a synthetic one so the
        // series still has a point to draw.
        if (
          !current ||
          (data.turn != null &&
            data.step != null &&
            (current.turn !== data.turn || current.step !== data.step))
        ) {
          openStep(data.turn, data.step, event.time);
        }
        if (u) {
          addUsage(usage, u);
          addUsage(current.usage, u);
          const perCall = (u.inputTokens ?? 0) + (u.cacheReadTokens ?? 0);
          if (perCall > peakTokens) peakTokens = perCall;
        }
        break;
      }
      case 'step/end': {
        usage.steps += 1;
        if (current) {
          if (
            data.turn == null ||
            (current.turn === data.turn && current.step === data.step)
          ) {
            current.endedAt = event.time ?? current.endedAt;
          }
          current = null;
        }
        break;
      }
      case 'tool/result': {
        usage.toolCalls += 1;
        if (data.error) usage.toolErrors += 1;
        if (current) {
          current.toolCalls += 1;
          if (data.error) current.toolErrors += 1;
        }
        break;
      }
      case 'request/context': {
        const w = data.contextWindow;
        if (typeof w === 'number' && w > 0) contextWindow = w;
        break;
      }
      default:
        break;
    }
  }

  function applyAll(events) {
    for (const e of events ?? []) apply(e);
  }

  function result() {
    const hitLimit = !!(contextWindow && peakTokens >= contextWindow * 0.95);
    const stepsOut = steps.map((s) => ({
      ordinal: s.ordinal,
      turn: s.turn,
      step: s.step,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      ms: s.startedAt != null && s.endedAt != null ? s.endedAt - s.startedAt : null,
      usage: { ...s.usage },
      toolCalls: s.toolCalls,
      toolErrors: s.toolErrors,
    }));
    return {
      usage: { ...usage },
      context: { window: contextWindow, peakTokens, hitLimit },
      steps: stepsOut,
    };
  }

  return { apply, applyAll, result };
}

/**
 * Fold one session's events into a usage summary plus per-step detail.
 *
 * Tolerant by design: `assistant/message` may carry no `usage` at all when a
 * turn was interrupted, and a missing usage is not a zero — it is an absence,
 * so it contributes nothing rather than subtracting.
 *
 * @returns {Promise<{ usage: object, context: object, steps: Array }>}
 */
export async function reconcile(ctx, session) {
  const folder = createUsageFolder();
  folder.applyAll(session?.snapshotEvents?.() ?? []);
  return folder.result();
}

/**
 * Live deltas for the charts. Attaches to the agent's stream frames and throttles
 * them so a fast model cannot flood the browser.
 *
 * @returns {() => void} detach
 */
export function attachLiveStream(ctx, agent, onDelta, intervalMs = 250) {
  let pending = null;
  let last = 0;
  let timer = null;

  const flush = () => {
    timer = null;
    if (!pending) return;
    const payload = pending;
    pending = null;
    last = Date.now();
    try {
      onDelta(payload);
    } catch {
      /* a listener failure must not break the run */
    }
  };

  const off = ctx.on('agent/assistant-stream', ({ agent: a, frame }) => {
    if (a?.id !== agent?.id) return;
    if (frame?.type !== 'text-delta' && frame?.type !== 'reasoning-delta') return;

    pending = pending ?? { text: 0, reasoning: 0, at: Date.now() };
    if (frame.type === 'text-delta') pending.text += (frame.text ?? '').length;
    else pending.reasoning += (frame.text ?? '').length;

    if (!timer && Date.now() - last >= intervalMs) {
      flush();
    } else if (!timer) {
      timer = setTimeout(flush, intervalMs);
      if (typeof timer.unref === 'function') timer.unref();
    }
  });

  return () => {
    if (timer) clearTimeout(timer);
    off?.();
  };
}
