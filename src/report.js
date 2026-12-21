/**
 * Run report — Markdown for humans, CSV for spreadsheets.
 *
 * Both are pure functions of the run record, so a regenerated report never
 * disagrees with the one written at run end.
 *
 * @module src/report.js
 */

const STATUS_LABEL = {
  pending: '待运行',
  running: '运行中',
  completed: '已完成',
  failed: '失败',
  timeout: '超时',
  cancelled: '已取消',
  skipped: '已跳过',
};

function k(n) {
  if (n === null || n === undefined) return '—';
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function costOf(track) {
  const c = track.cost;
  if (!c || c.amount === null || c.amount === undefined) return '—';
  return `$${Number(c.amount).toFixed(4)}`;
}

function ms(v) {
  if (!v) return '—';
  const s = Math.round(v / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

export function buildReportMarkdown(record) {
  const lines = [];
  const t = record.task ?? {};
  const priced = record.tracks.filter((x) => x.cost?.amount !== null && x.cost?.amount !== undefined);
  const unpriced = record.tracks.length - priced.length;
  const totalCost = priced.reduce((n, x) => n + Number(x.cost.amount), 0);
  const totalTokens = record.tracks.reduce((n, x) => {
    const u = x.usage ?? {};
    return n + (u.input ?? 0) + (u.output ?? 0);
  }, 0);

  lines.push(`# AI Arena — ${record.id}`, '');
  lines.push(`- 任务提示词：\`${t.promptFile ?? 'task/prompt.md'}\``);
  lines.push(`- 提示词摘要：\`${t.promptDigest ?? '—'}\``);
  lines.push(`- 附带文件：${(t.files ?? []).length} 个`);
  lines.push(`- 赛道数：${record.tracks.length}`);
  lines.push(`- 总 token：${k(totalTokens)}`);
  lines.push(
    `- 估算成本：$${totalCost.toFixed(4)}${unpriced > 0 ? ` （${unpriced} 条无价格数据）` : ''}`,
  );
  lines.push(`- 限时：${record.limits?.perTrackTimeoutMs ? `${record.limits.perTrackTimeoutMs / 1000}s` : '不限'}`);
  lines.push('');

  lines.push('## 赛道', '');
  lines.push('| 赛道 | provider | 模型 | 思考强度 | 状态 | 输出 | 输入 | 成本 | 耗时 | 产物 |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const x of record.tracks) {
    const u = x.usage ?? {};
    const wall = x.endedAt && x.startedAt ? x.endedAt - x.startedAt : null;
    lines.push(
      `| ${x.id} | ${x.providerName ?? x.provider} | ${x.modelName ?? x.model} | ${
        x.effortName ?? '—'
      } | ${STATUS_LABEL[x.status] ?? x.status} | ${k(u.output)} | ${k(u.input)} | ${costOf(
        x,
      )} | ${ms(wall)} | ${x.artifacts?.addedLines ?? 0} 行 |`,
    );
  }
  lines.push('');

  const notes = record.tracks.filter((x) => x.diagnostic);
  if (notes.length) {
    lines.push('## 诊断', '');
    for (const x of notes) lines.push(`- **${x.id}**：${x.diagnostic}`);
    lines.push('');
  }

  lines.push('## 口径', '');
  lines.push('- token 与耗时取自各赛道会话日志（`assistant/message.usage`、`turn/end`）。');
  lines.push('- 成本为**估算**，价格表为社区参考价，非厂商官方报价。');
  lines.push('- 无价格数据的模型显示「—」，不以 0 代替。');
  lines.push('- 本报告不构成排名；各赛道产出需结合任务目标自行判断。');
  lines.push('');

  return lines.join('\n');
}

const CSV_COLUMNS = [
  'track_id',
  'provider',
  'provider_name',
  'model',
  'model_name',
  'effort',
  'effort_name',
  'status',
  'wall_ms',
  'steps',
  'tool_calls',
  'tool_errors',
  'input_tokens',
  'output_tokens',
  'cache_read_tokens',
  'cache_write_tokens',
  'reasoning_tokens',
  'cost_amount',
  'cost_basis',
  'artifacts_files',
  'added_lines',
  'context_window',
  'peak_tokens',
  'hit_limit',
  'input_files_match',
];

function csvCell(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildSummaryCsv(record) {
  const rows = [CSV_COLUMNS.join(',')];

  for (const x of record.tracks) {
    const u = x.usage ?? {};
    const c = x.context ?? {};
    const wall = x.endedAt && x.startedAt ? x.endedAt - x.startedAt : null;
    const row = [
      x.id,
      x.provider,
      x.providerName ?? x.provider,
      x.model,
      x.modelName ?? x.model,
      x.effort ?? '',
      x.effortName ?? '',
      x.status,
      wall ?? '',
      u.steps ?? 0,
      u.toolCalls ?? 0,
      u.toolErrors ?? 0,
      u.input ?? 0,
      u.output ?? 0,
      u.cacheRead ?? 0,
      u.cacheWrite ?? 0,
      u.reasoning ?? 0,
      x.cost?.amount ?? '',
      x.cost?.basis ?? '',
      x.artifacts?.files ?? 0,
      x.artifacts?.addedLines ?? 0,
      c.window ?? '',
      c.peakTokens ?? '',
      c.hitLimit ? 'true' : 'false',
      x.inputIntegrity ? String(x.inputIntegrity.filesMatch) : '',
    ];
    rows.push(row.map(csvCell).join(','));
  }

  return `${rows.join('\n')}\n`;
}
