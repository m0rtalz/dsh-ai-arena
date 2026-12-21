/**
 * Ledger — every number the UI shows comes from the session log.
 *
 * The live stream (`agent/assistant-stream`) exists only to animate. When a
 * track settles, the console reconciles against the log, and the two must
 * agree; a mismatch means the animation lied, not that the log is wrong.
 *
 * @module src/ledger.js
 */

/**
 * Fold one session's events into a usage summary.
 *
 * Tolerant by design: `assistant/message` may carry no `usage` at all when a
 * turn was interrupted, and a missing usage is not a zero — it is an absence,
 * so it contributes nothing rather than subtracting.
 *
 * @returns {Promise<{ usage: object, context: object }>}
 */
export async function reconcile(ctx, session) {
  const usage = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    reasoning: 0,
    steps: 0,
    toolCalls: 0,
    toolErrors: 0,
  };

  let contextWindow = null;
  let peakTokens = 0;
  let hitLimit = false;

  for (const event of session.snapshotEvents?.() ?? []) {
    switch (event.type) {
      case 'assistant/message': {
        const u = event.data?.usage;
        if (u) {
          usage.input += u.inputTokens ?? 0;
          usage.output += u.outputTokens ?? 0;
          usage.cacheRead += u.cacheReadTokens ?? 0;
          usage.cacheWrite += u.cacheWriteTokens ?? 0;
          usage.reasoning += u.reasoningTokens ?? 0;

          const perCall = (u.inputTokens ?? 0) + (u.cacheReadTokens ?? 0);
          if (perCall > peakTokens) peakTokens = perCall;
        }
        break;
      }
      case 'step/end':
        usage.steps += 1;
        break;
      case 'tool/result':
        usage.toolCalls += 1;
        if (event.data?.error) usage.toolErrors += 1;
        break;
      case 'request/context': {
        const w = event.data?.contextWindow;
        if (typeof w === 'number' && w > 0) contextWindow = w;
        break;
      }
      default:
        break;
    }
  }

  if (contextWindow && peakTokens >= contextWindow * 0.95) hitLimit = true;

  return {
    usage,
    context: {
      window: contextWindow,
      peakTokens,
      hitLimit,
    },
  };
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
