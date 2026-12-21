/**
 * Ledger — every number the UI shows comes from the session log.
 *
 * The live stream (`agent/assistant-stream`) exists only to animate. When a
 * track settles, the console reconciles against the log, and the two must
 * agree; a mismatch means the animation lied, not that the log is wrong.
 *
 * The folder records three things per track:
 *   - usage totals (input/output/cache/reasoning tokens, steps, tool calls);
 *   - one entry per step (turn, step, timing, usage) for chart tooltips;
 *   - a token composition broken down by what the tokens were spent on:
 *     system prompt, tool definitions, user messages, injected context, skill
 *     injection, tool calls, model thinking and model answers.
 *
 * The composition mirrors the DSH context plugin's estimator: message content
 * is estimated from character counts (~4 chars/token), then scaled so each
 * category sums to the real `usage` figures reported by the provider.
 *
 * @module src/ledger.js
 */

// Upper bound on retained per-step detail. Totals stay exact regardless; only
// the chart series is truncated if a session somehow exceeds this.
const MAX_STEPS = 2000;

export const COMPOSITION_KEYS = [
  'system',
  'tools',
  'user',
  'inject',
  'skill',
  'toolCalls',
  'thinking',
  'answers',
];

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

function emptyParts() {
  const p = {};
  for (const k of COMPOSITION_KEYS) p[k] = 0;
  return p;
}

function sumParts(parts) {
  let n = 0;
  for (const k of COMPOSITION_KEYS) n += parts?.[k] ?? 0;
  return n;
}

function addUsage(target, u) {
  if (!target || !u) return;
  target.input += u.inputTokens ?? 0;
  target.output += u.outputTokens ?? 0;
  target.cacheRead += u.cacheReadTokens ?? 0;
  target.cacheWrite += u.cacheWriteTokens ?? 0;
  target.reasoning += u.reasoningTokens ?? 0;
}

// ── token estimation (same heuristics as the DSH context plugin) ──────────

function estText(text) {
  const s = typeof text === 'string' ? text : '';
  return Math.ceil(s.length / 4) + 4;
}

function estToolCall(block) {
  const name = typeof block?.name === 'string' ? block.name : '';
  const args = typeof block?.arguments === 'string' ? block.arguments : '';
  return Math.ceil(name.length / 4) + Math.ceil(args.length / 4) + 4;
}

/** Estimated tokens for a content-block array. */
function estBlocks(content) {
  if (!Array.isArray(content)) return 0;
  let total = 0;
  for (const block of content) {
    if (!block || typeof block !== 'object') {
      total += 4;
      continue;
    }
    switch (block.type) {
      case 'text':
      case 'reasoning':
        total += estText(block.text ?? '');
        break;
      case 'tool-call':
        total += estToolCall(block);
        break;
      case 'image':
        // Image token accounting needs the attachment dimensions; a flat
        // estimate keeps the category meaningful without pretending precision.
        total += 512;
        break;
      default: {
        let raw = '';
        try {
          raw = JSON.stringify(block) ?? '';
        } catch {
          raw = '';
        }
        total += 4 + Math.ceil(raw.length / 4);
      }
    }
  }
  return total;
}

/** Estimated tokens for a message, matching the plugin's `Se(message, flag)`. */
function estMessageTokens(message, isAssistantOrDeveloper = false) {
  const content = message?.content;
  const empty = message == null || !Array.isArray(content) || content.length === 0;
  if (isAssistantOrDeveloper && empty) return 0;
  return estBlocks(content) + 4;
}

/** System prompt text is estimated from its concatenated text lengths. */
function estSystemTokens(content) {
  if (!Array.isArray(content)) return 0;
  let total = 0;
  for (const block of content) {
    if (!block || typeof block !== 'object') {
      let raw = '';
      try {
        raw = JSON.stringify(block) ?? '';
      } catch {
        raw = '';
      }
      if (raw) {
        if (total > 0) total += 2;
        total += raw.length;
      }
      continue;
    }
    let len;
    if (block.type === 'text' && typeof block.text === 'string') {
      len = block.text.trim().length;
    } else {
      try {
        len = (JSON.stringify(block) ?? '').length;
      } catch {
        len = 0;
      }
    }
    if (len > 0) {
      if (total > 0) total += 2;
      total += len;
    }
  }
  return total === 0 ? 0 : Math.ceil(total / 4) + 4;
}

/** Tool definition schemas are estimated from their serialized size. */
function estToolsTokens(tools) {
  if (!Array.isArray(tools) || tools.length === 0) return 0;
  let raw = '';
  try {
    raw = JSON.stringify(tools) ?? '';
  } catch {
    raw = '';
  }
  return Math.ceil(raw.length / 4) + 4;
}

/**
 * Split one request's prompt + output into the nine composition categories.
 *
 * `snapshot` carries the estimated surface sums at the moment of the request;
 * `usage` is the provider's real token report. Raw estimates are scaled so the
 * prompt categories add up to the real input (uncached + cache read + cache
 * write), and the assistant/output portion is divided between thinking,
 * answers and tool calls using the reasoning-token report and block counts.
 */
function splitComposition(snapshot, usage) {
  const input =
    (usage?.inputTokens ?? 0) + (usage?.cacheReadTokens ?? 0) + (usage?.cacheWriteTokens ?? 0);
  const output = usage?.outputTokens ?? 0;

  const raw = [
    ['system', snapshot.systemTokens],
    ['tools', snapshot.toolsTokens],
    ['user', snapshot.user],
    ['inject', snapshot.inject],
    ['skill', snapshot.skill],
    ['assistant', snapshot.assistant],
    ['tool', snapshot.tool],
  ];

  const rawSum = raw.reduce((n, [, v]) => n + v, 0);
  const scaled = raw.map(([key, v]) => ({
    key,
    value: input > 0 && rawSum > 0 ? Math.round((v * input) / rawSum) : 0,
  }));

  // Split the assistant prompt portion into thinking / answers / tool calls.
  const c = snapshot.assistant;
  const l = Math.min(snapshot.assistantReasoning, c);
  const u = Math.min(snapshot.assistantAnswer, c - l);
  const d = Math.min(snapshot.assistantCall, c - l - u);
  const f = l + u + d;

  const out = emptyParts();
  let promptThinking = 0;
  let promptAnswers = 0;
  let promptCalls = 0;
  let promptTool = 0;

  for (const p of scaled) {
    if (p.key === 'assistant') {
      if (f > 0) {
        promptThinking = Math.round((p.value * l) / f);
        const answersAndCalls = Math.round((p.value * (l + u)) / f);
        promptAnswers = answersAndCalls - promptThinking;
        promptCalls = Math.max(0, p.value - answersAndCalls);
      } else {
        promptCalls = p.value;
      }
    } else if (p.key === 'tool') {
      promptTool = p.value;
    } else {
      out[p.key] = p.value;
    }
  }

  const reasoning = usage?.reasoningTokens ?? 0;
  const answersCount = snapshot.answerBlocks;
  const callsCount = snapshot.callBlocks;
  const x = Math.min(reasoning, output);
  const remaining = output - x;
  const totalCount = answersCount + callsCount;
  let outThinking = x;
  let outAnswers = 0;
  let outCalls = 0;
  if (totalCount > 0) {
    outAnswers = Math.round((remaining * answersCount) / totalCount);
    outCalls = remaining - outAnswers;
  } else if (x > 0) {
    outThinking = output;
  } else {
    outCalls = remaining;
  }

  out.toolCalls = promptTool + promptCalls + outCalls;
  out.thinking = promptThinking + outThinking;
  out.answers = promptAnswers + outAnswers;
  return out;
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

  // Composition state.
  const compositionTotal = emptyParts();
  let compositionInput = 0;
  let compositionCacheRead = 0;
  /** Active system-prompt nodes: { seq, tokens }. */
  const systemNodes = [];
  let toolsTokens = 0;
  const sums = {
    user: 0,
    inject: 0,
    skill: 0,
    assistant: 0,
    assistantReasoning: 0,
    assistantAnswer: 0,
    assistantCall: 0,
    tool: 0,
    answerBlocks: 0,
    callBlocks: 0,
  };

  function systemTotal() {
    let n = 0;
    for (const node of systemNodes) n += node.tokens;
    return n;
  }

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
      parts: emptyParts(),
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
      case 'system/message': {
        const content = data.message?.content ?? [];
        const tokens = estSystemTokens(content);
        const op = event.surfaceOp;
        if (op && typeof op === 'object' && op.op === 'replace') {
          const start = op.startSeq;
          const end = op.endSeq;
          for (let i = systemNodes.length - 1; i >= 0; i -= 1) {
            const seq = systemNodes[i].seq;
            if (seq >= start && seq <= end) systemNodes.splice(i, 1);
          }
        }
        systemNodes.push({ seq: event.seq ?? 0, tokens });
        break;
      }
      case 'request/header': {
        toolsTokens = estToolsTokens(data.header?.tools ?? []);
        break;
      }
      case 'user/message': {
        const source = data.source;
        const kind = typeof source?.kind === 'string' ? source.kind : '';
        const tokens = estMessageTokens(data, false);
        if (kind === 'skill-invocation' || kind === 'skill-catalog') {
          sums.skill += tokens;
        } else if (
          (kind !== '' && kind !== 'user') ||
          typeof source?.form === 'string'
        ) {
          sums.inject += tokens;
        } else {
          sums.user += tokens;
        }
        break;
      }
      case 'developer/message': {
        sums.inject += estMessageTokens(data.message, false);
        break;
      }
      case 'tool/result': {
        sums.tool += estMessageTokens(data.message, false);
        usage.toolCalls += 1;
        if (data.error) usage.toolErrors += 1;
        if (current) {
          current.toolCalls += 1;
          if (data.error) current.toolErrors += 1;
        }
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

        const content = data.message?.content ?? [];
        const tokens = estMessageTokens(data.message, true);
        let reasoning = 0;
        let answers = 0;
        let calls = 0;
        let answerBlocks = 0;
        let callBlocks = 0;
        if (Array.isArray(content)) {
          for (const block of content) {
            if (!block || typeof block !== 'object') continue;
            if (block.type === 'reasoning') reasoning += estText(block.text ?? '');
            else if (block.type === 'text') {
              answers += estText(block.text ?? '');
              answerBlocks += 1;
            } else if (block.type === 'tool-call') {
              calls += estToolCall(block);
              callBlocks += 1;
            }
          }
        }
        sums.assistant += tokens;
        sums.assistantReasoning += reasoning;
        sums.assistantAnswer += answers;
        sums.assistantCall += calls;
        sums.answerBlocks += answerBlocks;
        sums.callBlocks += callBlocks;

        if (u) {
          addUsage(usage, u);
          addUsage(current.usage, u);
          const perCall = (u.inputTokens ?? 0) + (u.cacheReadTokens ?? 0);
          if (perCall > peakTokens) peakTokens = perCall;

          const parts = splitComposition(
            {
              systemTokens: systemTotal(),
              toolsTokens,
              user: sums.user,
              inject: sums.inject,
              skill: sums.skill,
              assistant: sums.assistant,
              assistantReasoning: sums.assistantReasoning,
              assistantAnswer: sums.assistantAnswer,
              assistantCall: sums.assistantCall,
              tool: sums.tool,
              answerBlocks: sums.answerBlocks,
              callBlocks: sums.callBlocks,
            },
            u,
          );
          for (const k of COMPOSITION_KEYS) {
            compositionTotal[k] += parts[k];
            current.parts[k] += parts[k];
          }
          compositionInput +=
            (u.inputTokens ?? 0) + (u.cacheReadTokens ?? 0) + (u.cacheWriteTokens ?? 0);
          compositionCacheRead += u.cacheReadTokens ?? 0;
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
      parts: { ...s.parts },
    }));
    return {
      usage: { ...usage },
      context: { window: contextWindow, peakTokens, hitLimit },
      steps: stepsOut,
      composition: {
        total: { ...compositionTotal },
        totalTokens: sumParts(compositionTotal),
        cacheRead: compositionCacheRead,
        inputTotal: compositionInput,
        cacheHitRate: compositionInput > 0 ? compositionCacheRead / compositionInput : 0,
        steps: stepsOut
          .filter((s) => sumParts(s.parts) > 0)
          .map((s) => ({
            ordinal: s.ordinal,
            turn: s.turn,
            step: s.step,
            parts: { ...s.parts },
            total: sumParts(s.parts),
          })),
      },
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
 * @returns {Promise<{ usage: object, context: object, steps: Array, composition: object }>}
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
