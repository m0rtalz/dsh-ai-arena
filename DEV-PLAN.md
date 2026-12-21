# DSH AI Arena — 开发计划书（Agent 执行版）

> 本文是**交给实现 agent 的工作依据**，不是给用户看的方案摘要。
> 决策记录见 `PLAN.md`；本文只写「要做什么、怎么做、怎么算做完」。
>
> 版本锚点：DSH `0.3.0-rc.3` · profile `desktop`
> 最后更新：2026-12-21

---

## 0. 阅读顺序

| 你是 | 先读 | 再读 |
|---|---|---|
| 接到某张任务卡的 agent | §1 环境事实 → §2 硬约束 → §3 待验证清单 | §4 你的文件 → §5 模块契约 → §10 任务卡 |
| 负责集成验收的 agent | §2 硬约束 → §11 验收 | §12 反模式 |
| 只改 UI 的 agent | §8 UI 契约 | §3 待验证（slot 部分） |

**开工前必须先把 §3 的 5 个未知项实测掉。** 本文明示哪些是已验证、哪些是推断；推断项不得当成既定事实写进代码。

---

## 1. 环境事实（可直接写死）

```
工作区            D:\Projects\Github\dsh-ai-arena
DSH 版本          0.3.0-rc.3
profile           desktop
DSH_PROFILE_DIR   C:\Users\m0rtal\.dsh\profiles\desktop
Web GUI           http://127.0.0.1:58379
DSH 检出          D:\Program Files\DSH NEXT\resources\app.asar
```

包管理器注意：**profile 目录下不要跑 pnpm**，安装走 `plugin_manager.install_bundle`。

### 1.1 已实测确认的 API（可直接依赖）

```js
// —— 模型目录（赛道选择器的唯一数据源）——
ctx.modelController.catalog(): Promise<ModelCatalog>

interface ModelCatalog {
  default: { provider: string; model: string; reasoningEffort?: string };
  routableProviders: readonly string[];
  groups: readonly ModelProviderGroup[];
  failures: readonly { id: string; name: string; message: string }[];
}
interface ModelProviderGroup { id: string; name: string; models: readonly ModelCatalogModel[] }
interface ModelCatalogModel {
  id: string; name: string; description?: string;
  reasoning?: { efforts: readonly { id: string; name: string; description?: string }[];
                defaultEffort?: string };
  badge?: { text: string | { en: string; [k: string]: string };
            tone: 'neutral' | 'info' | 'success' | 'warning' };
}
```

```js
// —— 模型校核 ——
ctx.llm.isModelInCatalog(provider: string, model: string): Promise<boolean>
ctx.llm.resolveModelInfo(provider, model, signal?): Promise<LlmResolvedModelInfo>
ctx.llm.resolveCallConfig(config: LlmCallConfig, signal?): Promise<LlmCallConfig>
//   config = { provider, model, reasoningEffort?, temperature?, maxTokens?, stop? }
//   不支持的 effort 会 reject，不 clamp、不 alias —— 这是我们的 preflight 依据
ctx.llm.listProviders(): LlmProviderInfo[]
ctx.llm.listConfigurableProviders(): LlmConfigurableProvider[]
```

```js
// —— 赛道执行：普通会话，不是 subagent ——
const ws = await ctx.workspaceRegistry.create(rootDir, `Arena ${runId}`);
const handle = await ctx.agents.create({
  sessionId: `arena-${runId}-${slug}` as SessionId,
  meta: { cwd: trackWorkspaceDir, agentPreset: 'arena-runner' },
  agentOptions: { provider, model, reasoningEffort? },
});
handle.agent.followup({ content: [{ type: 'text', text }], source: { kind: 'user' } });
await handle.agent.whenIdle();
// 不要 dispose()：dispose 会移除会话，用户就看不到过程了

interface AgentHandle { agent: Agent; dispose(): Promise<void> }
interface Agent { readonly id: SessionId; readonly inbox; readonly model; readonly ctx;
                  followup(input): void; steer(input): void; inject(input): void;
                  cancel(cause, opts?): void; whenIdle(): Promise<void> }
```

```js
// —— workspace 归属 ——
ctx.workspaceRegistry.create(path: string, title?: string): Promise<Workspace>
ctx.workspaceRegistry.resolveByPath(path): Promise<Workspace | undefined>
interface Workspace { id; path; title; sessionIds: readonly SessionId[];
                      attachSession(id): Promise<void>;
                      detachSession(id): Promise<void>;
                      status(): Promise<'ok'|'missing-dir'> }
```

```js
// —— 计量：会话日志是唯一真相 ——
// assistant/message.data.usage: TokenUsage
interface TokenUsage {
  inputTokens: number; outputTokens: number; totalTokens?: number;
  cacheReadTokens?: number; cacheWriteTokens?: number; reasoningTokens?: number;
}
// 其他需要折叠的事件：
//   'step/start' / 'step/end'{ turn, step }
//   'turn/start' / 'turn/end'{ turn, reason }   reason.kind: completed|aborted|blocked|error|max-tokens|interrupted|forked
//   'tool/call'{ callId, name, arguments }  /  'tool/result'{ message, error? }
ctx.sessionProjections.register(definition): Promise<ProjectionHandle>
```

```js
// —— 观测（实时数字，仅动画用）——
ctx.on('agent/assistant-stream', ({ agent, frame }) => {})
ctx.on('turn/end', ...) / ctx.on('assistant/message', ...) / ctx.on('tool/result', ...)
```

```js
// —— HTTP ——
ctx.webServer.register(route: WebRoute | WebResourceRoute): () => void
ctx.webServer.registerUpgrade(route: WebUpgradeRoute): () => void
```

```js
// —— 配置读写（P3 用）——
ctx.configEditor.entries(): Entry[]
ctx.configEditor.configuration(): Array<{ entry, inherited, override, inserted }>
ctx.configEditor.insert(row: { id: string; name: string; config: Record<string, unknown> }): Promise<void>
ctx.configEditor.edit(entry: Entry, change: (cur, inher) => Record<string, unknown>): Promise<void>
```

```js
// —— Client 侧 ——
ctx.slots.inject(key, cb): () => void
ctx.slots.register({ name, id, order?, ... }, Component): () => void
ctx.layout.selectPanel(panelId: MainPanelId | null): void
ctx.locale.bind(ns) / ctx.locale.register(ns, { zh, en })
ctx.theme.getTheme() / ctx.theme.subscribe? (见 §3)
```

```js
// —— 工具注册 ——
ctx.tools.register(tool: ToolDefinition): () => void
ctx.tools.restrict(filter: ToolRestriction): () => void   // 只能移除，不能添加
```

### 1.2 已确认的 Slot

| Slot | kind | scope | 用途 | 注册参数 |
|---|---|---|---|---|
| `sidebar.panellist` | list | root | 侧栏面板图标 | `id` / `order?` / `label?` |
| `main` | keyed | root | 中央面板，key = 侧栏条目 id | `key` |
| `sidebar.panellist.trailing` | list | root | 面板行尾非交互内容（如计数） | `id` / `order?` |

`main` 的 keyDomain 是开放字符串，已被占用：`conversation`。我们使用 `ai-arena`。

### 1.3 主题与样式约束

- 只用 `--dsw-alias-*` 系列 token，**禁止字面色值**（字面色值仅限 `icon.svg` 等美术资源）
- **禁止** `require('@deepseek-ai/dsh-client-ui-primitives')` 或任何 Harness Client 模块
- 控件手写；需要按钮/开关/下拉的视觉时，参考宿主页面的 markup 与 spacing，类名加 `arena-` 前缀
- 图表**自绘 SVG**，不引任何图表库
- 组件崩溃会导致整个 slot 条目空白 → 每个组件外包 error boundary

---

## 2. 硬约束（违反即重做）

这些是产品决策，不是实现偏好。遇到与本文冲突的"更优方案"，先提出来，不要直接改。

### C1 · 一赛道一线，禁止委派，用普通会话

- 每条赛道 = **一个普通会话 + 一个独立 agent**，通过 `ctx.agents.create` 创建
- **不得**用 `ctx.subagents.startActivation` 执行赛道：子代理折叠在父会话下，用户看不到完整思考过程；且受 `SubagentCapacity`（默认 8）限制
- `arena-runner` preset **不得包含** `dsh-tool-subagent`、`dsh-tool-workflow`、`dsh-tool-agent-team`
- 不得在赛道内调用 `ctx.subagents` 创建下级
- **不得**在赛道结束后 `handle.dispose()`：会移除会话，用户再也点不进去
- 理由：①可见性是产品要求；②子 agent 可被 `selectModel` 改建模选择，污染"这条赛道是谁跑的"；③token 会散落在多个 session，账对不上

### C1b · 所有赛道同时出发

- `Promise.all` 一次性起全部赛道，**没有并发闸、没有排队**
- 不得为了规避 429 把赛道整体串行化 —— 那会让"同时出发"这个对照条件失效
- 限流应对只能做**请求级**退避：在 `llm/stream` waterfall 上按 provider 退避，不影响其他 provider 的赛道

### C1c · 限时不填即不限时

- 表单留空 → `perTrackTimeoutMs: null` → 不设 deadline，跑到 `whenIdle()` 自然返回
- 填了数字 → 从该赛道**自身启动时刻**起算（所有赛道同时出发，起算点一致），到点 `agent.cancel()`
- 不得给"不限时"设一个隐藏的默认值

### C2 · 赛道模型只从 catalog 来

- 禁止在插件内维护任何 provider / model / effort 清单
- 禁止写死 `deepseek`、`kimi`、`gpt-*` 等字符串作为选项
- 选择器数据源唯一：`ctx.modelController.catalog()`
- 唯一允许的硬编码是默认勾选规则：`groups` 中 `id === 'deepseek'` 的首个模型 + 其 `defaultEffort`；找不到则退到 `catalog.default`

### C3 · 不做排名

- 不计算综合分、不排序、不出榜单
- 只展示各赛道产出与消耗，并列呈现
- 图表只做趋势与构成，不做"谁更好"的暗示

### C4 · 每赛道独立任务副本

- `task/` 必须为每条赛道各复制一份
- 禁止所有赛道共享同一个 `task/files/`
- 开跑前必须验 digest，不匹配就拒绝启动该赛道

### C5 · 数字来自日志，不来自内存

- 最终指标一律从 `sessionProjections` 折叠得出
- 实时数字只做动画，run 结束必须被投影值覆盖
- 同一 run 的实时末值与投影终值差额必须为 0

### C6 · 成本必须标估算

- 无价格 → `cost.amount = null`，UI 显「—」
- **禁止**用 0 代替未知
- 所有金额带 `basis: 'estimated' | 'free-lane'`

### C7 · 一个 bundle，Host + Client 双半身

- 单个 package，`dsh.bundle.patch` + `dsh.client`
- Client 入口必须是 `window.__ModuleLoader__.load({ id, factory })` 形式
- `factory` 内禁止副作用；所有注册放 `apply(ctx)` 并用 `ctx.effect` / `ctx.on` 收尾

### C8 · 不写会话日志的新事件类型

- 不得 `session.append()` 新 `type`
- 插件自有状态放 `ctx.storage.domain` 或文件，不得混进 session 日志

---

## 3. 待验证清单（P0 必须先做掉）

以下 8 项中，V1–V4 已在 P0 实测确认（✅），V5–V8 仍未验证。剩余项任何人不得基于推测写代码；每项验证后把结论回写到本文 §1。

| # | 未知项 | 验证方式 | 影响 |
|---|---|---|---|
| V1 | ~~`sidebar.panellist` 是否需要先占用 `sidebar.panel.icon` factory~~ | **已确认：不需要**。直接 `ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name, id, order, label }, Icon))` 即可，`dsh-purge-community` 与本插件均实测生效 | ✅ |
| V2 | `ctx.layout.selectPanel('ai-arena')` 是否接受任意字符串 | **实测：不需要调用**。点侧栏条目时 sidebar owner 自行 dispatch `main` 的 key，插件无需主动 selectPanel | ✅ |
| V3 | `main` slot 注册后是否自带面板外框（标题栏、padding） | 已能看到页面，但外框细节仍需按实际观感微调 | 部分确认 |
| V4 | `ctx.tools.register` 的 `ToolDefinition` 完整字段 | **已确认必须含 `output: { schema, render, presentationMeta? }`**，否则 `TypeError: tool "x" must declare output`。P0 已移除工具注册，P3 再按此格式接 | ✅ |
| V5 | `sessionProjections.register` 的 `wire` 必填形态与 Client 读取方式 | 读 `dsh-session-projection` 源码；找一个已注册 `wire.view` 的官方包对照 | 实时数字实现路径 |
| V6 | `ctx.agents.create()` 的会话在 `meta.cwd` 落在已注册 workspace 目录下时，是否自动进入该 workspace 的 `sessionIds` | 建一个 workspace，再在该目录下 create 一个 agent，读 `ws.sessionIds` | 侧栏归组方式：自动则什么都不用做，否则要显式 `attachSession` |
| V7 | 同一 provider 多条赛道同时出发时的 429 表现，以及 `llm/stream` 上能否拿到 provider 维度做退避 | 并发起 3 条同 provider 赛道，观察错误码与重试次数 | C1b 的限流对策是否成立 |
| V8 | 赛道跑完后 agent 常驻内存的开销；多 run 累积后是否要主动 dispose 旧 run 的 handle | 连续跑 3 个 run（各 6 条赛道），看内存与 `ctx.agents.list().length` | 生命周期策略 |

**V1/V2 若都不成立**：备选方案是把全屏页挂到 `plugins.tab`（已在生产使用的稳定位置），侧栏入口改为 `sidebar.footer.action` 打开。届时回写本文，不要自行决定。

**V6 若为「不自动」**：编排侧在 `ctx.agents.create()` 之后立刻调 `ws.attachSession(handle.agent.id)`，这一步要包在 try 里，失败只 warn 不影响赛道执行。

---

## 4. 仓库结构与文件归属

每个文件**只允许一个 agent 写**。并行时按此表分配写作用域，避免互相覆盖。

```
dsh-ai-arena/
├─ package.json                     [S1]
├─ cordis.patch.yml                 [S1]
├─ index.js                         [S1]
├─ client.js                        [S2]
├─ src/
│  ├─ catalog.js                    [S3]
│  ├─ preflight.js                  [S3]
│  ├─ workspace.js                  [S3]
│  ├─ runner.js                     [S4]
│  ├─ execute.js                    [S4]
│  ├─ ledger.js                     [S4]
│  ├─ pricing.js                    [S5]
│  ├─ report.js                     [S5]
│  └─ routes.js                     [S4]
├─ presets/arena-runner.patch.yml   [S1]
├─ locale/zh.json  locale/en.json   [S1]
├─ icon.svg                         [S1]
├─ docs/DETAIL.md  docs/preview.svg [S1]
└─ tests/                           [S6]
```

写作用域编号（S1–S6）用于任务卡分配。跨域改动必须由集成 agent 统一做。

### 4.1 文件职责

| 文件 | 只做这件事 | 明确不做 |
|---|---|---|
| `index.js` | `apply(ctx, config)`：串联所有模块，注册工具与路由，收尾清理 | 不含业务逻辑 |
| `src/catalog.js` | 包装 `catalog()`，缓存与失效、失效模型检测 | 不做 UI 决策 |
| `src/preflight.js` | 提交前逐赛道校验 `isModelInCatalog` + `resolveCallConfig` | 不写文件 |
| `src/workspace.js` | 建目录树、复制 `task/`、算 digest、收产物、生成 diff | 不跑 agent |
| `src/runner.js` | run 生命周期：队列、一赛道一线调度、超时、取消、汇总 | 不直接调 llm |
| `src/execute.js` | 单赛道：`agents.create` → `followup` → `whenIdle` → 落 metrics | 不管调度 |
| `src/ledger.js` | 投影定义 + 实时帧节流 | 不做格式化 |
| `src/pricing.js` | 价格表读写、成本计算 | 不做展示文案 |
| `src/report.js` | `report.md` / `summary.csv` 生成 | 不读写 run 状态 |
| `src/routes.js` | `/api/dsh-ai-arena/*` JSON + SSE | 不含业务判断 |
| `client.js` | 侧栏入口 + 全屏页 + 图表 + 表单 | 不直接读文件系统 |
| `presets/arena-runner.patch.yml` | 竞技 preset 声明 | 不含代码 |

---

## 5. 模块契约

签名即约定。改签名要先改本文并通知集成 agent。

### 5.1 `src/catalog.js`

```js
/** 取一份快照；带 TTL 缓存，llm/adapters-updated 或 llm/models-updated 时失效 */
export async function snapshot(ctx, { force = false } = {}): Promise<CatalogSnapshot>

/** CatalogSnapshot = {
 *    at: number,
 *    default: { provider, model, reasoningEffort? },
 *    groups: Array<{ id, name, models: Array<{ id, name, description?,
 *      reasoning?: { efforts: Array<{id,name,description?}>, defaultEffort? },
 *      badge? }> }>,
 *    failures: Array<{ id, name, message }>,
 *    routableProviders: string[],
 *  }   —— 深拷贝，不得把 ctx 内部对象暴露出去
 */

/** 首次打开时的默认勾选；找不到 deepseek 则退 catalog.default */
export function defaultTrackSelection(snapshot): { provider, model, effort } | null

/** 校验一批赛道配置，返回每条的问题 */
export async function validateTracks(ctx, tracks): Promise<Array<
  { trackId: string, ok: true } |
  { trackId: string, ok: false, code: 'MODEL_GONE'|'EFFORT_UNSUPPORTED'|'PROVIDER_FAILED',
    message: string, suggestion?: { effort?: string } }
>>
```

要求：
- `snapshot` 对同一 `at` 返回同一引用（供 Client 侧比较）
- 缓存 TTL 默认 30s；收到 `llm/adapters-updated` / `llm/models-updated` 立即失效
- `validateTracks` 对 `catalog.failures` 里的 provider 返回 `PROVIDER_FAILED`，不当成"模型不存在"

### 5.2 `src/preflight.js`

```js
/** 提交前总检；任一 fatal 则不启动 run */
export async function preflight(ctx, run): Promise<{
  ok: boolean,
  fatal: Array<{ trackId?: string, code: string, message: string }>,
  warnings: Array<{ trackId?: string, code: string, message: string }>,
}>
```

必查项：
1. `baseDir` 存在且可写
2. `rootDir` 不冲突（同名 run 目录已存在则 fatal）
3. 每条赛道 `isModelInCatalog` → 否则 `MODEL_GONE`
4. 每条赛道 `resolveCallConfig`（带 effort）→ 否则 `EFFORT_UNSUPPORTED`，若 `resolveModelInfo` 能给出合法 efforts 则填 `suggestion`
5. 附件总量 > 50 MB → warning
6. 赛道数 > 12 → warning（提示会同时起大量请求，可能触发限流；不阻塞）
7. `baseDir` 所在盘可用空间 < 200 MB → warning

### 5.3 `src/workspace.js`

```js
export async function createRunTree(baseDir, runId): Promise<{ rootDir: string }>
export async function writeTaskPackage(rootDir, { prompt, files }): Promise<{
  promptDigest: string,
  files: Array<{ rel: string, bytes: number, digest: string }>
}>   // files: Array<{ rel: string, absPath: string }>
export async function distributeTask(rootDir, trackDirs): Promise<Array<{
  trackId: string, ok: boolean, message?: string
}>>
export async function verifyTaskIntegrity(trackDir, expected): Promise<boolean>
export async function collectArtifacts(trackDir): Promise<{
  files: Array<{ rel, bytes, lines }>,
  addedLines: number, removedLines: number, patch: string
}>
```

规则：
- 目录名 `<两位序号>-<provider短名>-<model短名>`，短名只留 `[a-z0-9-]`，冲突加 `-2`
- 单个路径总长（含 rootDir）不超过 240 字符，超限则裁剪 model 短名
- digest 用 `sha256`，逐文件
- `collectArtifacts` 的 diff 基线是 `workspace/` **初始状态**（开跑前抓一次快照存 `.baseline/`，不放进 workspace 以免被 agent 改）
- `task/` 对 agent 只读提示、不强制（不额外加 ACL，靠文档约定 + digest 事后校验）

### 5.4 `src/execute.js`

```js
export async function runTrack(ctx, run, track, { onEvent }): Promise<TrackResult>

/** TrackResult = {
 *    trackId, status: 'completed'|'failed'|'timeout'|'cancelled'|'skipped',
 *    stopReason, sessionId, childId,
 *    startedAt, endedAt, wallMs,
 *    usage, cost, steps, tool: { calls, errors },
 *    artifacts, context: { window, peakTokens, hitLimit },
 *    inputIntegrity: { promptDigest, filesMatch },
 *    diagnostic?: string,
 *  }
 */
```

执行体：

```js
const prompt = [
  { type: 'text', text: [
      run.task.prompt,
      '',
      '---',
      `你的工作目录：${trackAbs}/workspace`,
      `任务文件：${trackAbs}/task/files/（提示词原文在 ${trackAbs}/task/prompt.md）`,
      '请把产出全部写在 workspace 内。',
    ].join('\n') },
];

// 1) 普通会话，不是 subagent
const handle = await ctx.agents.create({
  sessionId: `arena-${run.id}-${track.slug}`,
  meta: {
    cwd: `${trackAbs}/workspace`,
    agentPreset: 'arena-runner',
  },
  agentOptions: {
    provider: track.provider,
    model: track.model,
    reasoningEffort: track.effort ?? undefined,
  },
});

// 2) 归入 run 的 workspace（V6 若证明自动归组则跳过）
try { await run.workspace.attachSession(handle.agent.id); }
catch (e) { log.warn('attachSession failed', e); }

// 3) 投递任务并等它跑完
handle.agent.followup({ content: prompt, source: { kind: 'user' } });
await handle.agent.whenIdle();

// 4) 不 dispose —— 保留了用户点进去看过程的能力
```

要求：
- **不 dispose**。`handle.dispose()` 会移除会话，用户就看不到这条赛道的过程了
- 超时可选：`perTrackTimeoutMs == null` 时**不设 deadline**，直接 `whenIdle()`；填了则用 `ctx.timeout(ms)` 包一层，到点 `handle.agent.cancel({ kind: 'user' })`
- 取消后 `whenIdle()` 会返回；状态记 `cancelled`（用户手动停止）或 `timeout`（超时）
- 终态判定：`whenIdle()` 返回后读会话日志最后一个 `turn/end.reason.kind`；`completed`→completed，`max-tokens`→failed（带 diagnostic），`aborted`→cancelled，`error`→failed
- 必须落 `final.md`：取 `session.deriveMessages()` 里最后一条 assistant 消息的 text 块拼接
- **不得**调用任何 subagent 工具
- run 整体结束时**不得**批量 dispose：会话要留着。若要回收内存，只 `cancel()` 已在跑的，或在用户显式归档时处理

### 5.5 `src/runner.js`

```js
export async function startRun(ctx, { task, tracks, baseDir, options }): Promise<{ runId }>
export async function cancelRun(ctx, runId): Promise<void>
export function listRuns(ctx): Promise<Array<RunSummary>>
export function runState(ctx, runId): RunState | null
```

调度规则：
- **所有赛道同时出发**：`await Promise.all(tracks.map(runTrack))`，一次起全部，没有队列、没有并发闸
- 不得按 provider 或数量做批量串行化；限流只在请求层退避（见 C1b）
- 单赛道失败不影响其他赛道（`Promise.allSettled` 或每条赛道内部 try）
- run 全部赛道进入终态（completed/failed/timeout/cancelled/skipped）才算结束
- run 结束必须生成 `run.json` 终态 + `report.md` + `summary.csv`
- run 结束后**不 dispose 任何赛道 handle**，会话保留
- 同名 run 目录冲突由 preflight 拦，runner 不重复判断

### 5.6 `src/ledger.js`

```js
/** 投影定义，key 固定 'arenaUsage' */
export const arenaUsageProjection = {
  key: 'arenaUsage',
  stateVersion: 1,
  initial: () => ({ input:0, output:0, cacheRead:0, cacheWrite:0, reasoning:0,
                    steps:0, toolCalls:0, toolErrors:0, lastAt:0 }),
  apply(state, event) { /* 未变化必须 return state（原引用） */ },
  view: (state) => state,   /* 值不变时返回原引用 */
  wire: { view: true },     // 具体形态见 V5
};

/** 实时帧 → 增量数字，节流 250ms */
export function attachLiveStream(ctx, run, { onDelta }): () => void

/** 从 session 日志重算，用于终值校验 */
export async function reconcile(ctx, sessionId): Promise<TrackUsage>
```

**硬要求**：`apply` 对不关心的事件必须 `return state`（同一引用），否则每次事件都会触发下游重算。

### 5.7 `src/pricing.js`

```js
export type PriceEntry = {
  provider: string, model: string, currency: string,
  in: number, out: number, cacheRead?: number, cacheWrite?: number,
  source: string, capturedAt: number,
};
export function loadPriceTable(ctx): Promise<PriceEntry[]>
export function savePriceTable(ctx, entries): Promise<void>
export function priceOf(table, provider, model): PriceEntry | null
export function computeCost(table, provider, model, usage): {
  currency: string, amount: number | null, basis: 'estimated' | 'free-lane' | 'unknown'
}
```

规则：命中不到 → `{ amount: null, basis: 'unknown' }`。`run.json` 存价格快照，改价不回改历史。

### 5.8 `src/report.js`

```js
export function buildReportMarkdown(run, tracks): string
export function buildSummaryCsv(run, tracks): string
```

`report.md` 必含：任务摘要、每条赛道一行（模型 / 思考强度 / 状态 / token / 成本 / 耗时 / 产物行数）、价格来源与抓取日期、口径说明（成本为估算）。

`summary.csv` 列固定：

```
track_id,provider,provider_name,model,model_name,effort,effort_name,
status,stop_reason,wall_ms,steps,tool_calls,tool_errors,
input_tokens,output_tokens,cache_read_tokens,cache_write_tokens,reasoning_tokens,
cost_amount,cost_basis,artifacts_files,added_lines,removed_lines,
context_window,peak_tokens,hit_limit,input_files_match
```

### 5.9 `src/routes.js`

```
GET  /api/dsh-ai-arena/catalog          → CatalogSnapshot
GET  /api/dsh-ai-arena/runs             → RunSummary[]
GET  /api/dsh-ai-arena/run/:id          → { run, tracks }
GET  /api/dsh-ai-arena/run/:id/events   → SSE，帧类型见下
POST /api/dsh-ai-arena/run              → { runId }（体内：task/tracks/baseDir/options）
POST /api/dsh-ai-arena/run/:id/cancel   → { ok }
GET  /api/dsh-ai-arena/artifact         ?runId&trackId&path=…  → 文本或流
GET  /api/dsh-ai-arena/run/:id/report.md → text/markdown
GET  /api/dsh-ai-arena/run/:id/summary.csv → text/csv
```

SSE 帧：

```json
{ "t": "track-delta", "trackId": "...", "usage": {...}, "steps": 3, "at": 1766... }
{ "t": "track-status","trackId": "...", "status": "running", "at": ... }
{ "t": "run-status",  "status": "running", "at": ... }
{ "t": "done", "runId": "..." }
```

约束：路由只做参数校验 + 调 service，业务在 `runner/workspace/report`。附件读取必须限制在 run 目录内（防路径穿越）。

---

## 6. 数据结构

### 6.1 目录树

```
<baseDir>/
└─ arena-run-<runId>/
   ├─ run.json
   ├─ report.md
   ├─ summary.csv
   ├─ task/                      ← 分发源（只读）
   │  ├─ prompt.md
   │  └─ files/…
   ├─ .baseline/                 ← 开跑前 workspace 快照，用于 diff
   └─ tracks/
      └─ NN-<slug>/
         ├─ task/                ← 完整副本（prompt.md + files/）
         ├─ workspace/           ← agent cwd
         ├─ .session.json        ← { sessionId, childId }
         ├─ final.md
         ├─ diff.patch
         ├─ files.json
         ├─ metrics.json
         └─ prompt-audit.json
```

### 6.2 `run.json`

```json
{
  "schema": 1,
  "id": "20261221-092406",
  "createdAt": 1766201046000,
  "updatedAt": 1766201200000,
  "baseDir": "D:\\对比实验\\2026-12",
  "rootDir": "D:\\对比实验\\2026-12\\arena-run-20261221-092406",
  "status": "running",
  "agentPreset": "arena-runner",
  "catalogSnapshotAt": 1766201046000,
  "workspaceId": "ws-…",
  "limits": {
    "allStartTogether": true,        // 所有赛道同时出发，无并发闸
    "perTrackTimeoutMs": null,       // null = 不限时；数字则从该赛道启动时刻起算
    "maxSteps": null,                // null = 不限步数
    "trackMayDelegate": false        // 一赛道一线，preset 未挂委派工具
  },
  "task": {
    "promptFile": "task/prompt.md",
    "promptDigest": "sha256:…",
    "files": [{ "rel": "spec.md", "bytes": 2048, "digest": "sha256:…" }]
  },
  "priceSnapshot": [{ "provider": "deepseek", "model": "deepseek-v4.1-flash",
                      "currency": "USD", "in": 0.28, "out": 0.42,
                      "source": "…", "capturedAt": 1766201046000 }],
  "tracks": [{
    "id": "deepseek-flash", "dir": "01-deepseek-flash",
    "provider": "deepseek", "providerName": "DeepSeek",
    "model": "deepseek-v4.1-flash", "modelName": "DeepSeek V4.1 Flash",
    "effort": "medium", "effortName": "中"
  }]
}
```

`providerName` / `modelName` / `effortName` 是**展示名快照**，来自 catalog。模型改名或下架后历史报告仍能复现当时文字。

### 6.3 `metrics.json`

```json
{
  "schema": 1,
  "trackId": "deepseek-flash",
  "status": "completed",
  "stopReason": "completed",
  "startedAt": 1766201047000,
  "endedAt": 1766201190820,
  "wallMs": 143820,
  "queuedMs": 0,
  "sessionId": "sess-…",
  "usage": { "input": 48210, "output": 6104, "cacheRead": 40120,
             "cacheWrite": 0, "reasoning": 1802 },
  "cost": { "currency": "USD", "amount": 0.0142, "basis": "estimated" },
  "steps": 17,
  "tool": { "calls": 23, "errors": 1 },
  "artifacts": { "files": 6, "addedLines": 412, "removedLines": 31 },
  "context": { "window": 200000, "peakTokens": 61300, "hitLimit": false },
  "inputIntegrity": { "promptDigest": "sha256:…", "filesMatch": true },
  "diagnostic": null
}
```

### 6.4 `prompt-audit.json`

```json
{
  "agentPreset": "arena-runner",
  "provider": "deepseek",
  "model": "deepseek-v4.1-flash",
  "reasoningEffort": "medium",
  "systemPromptSections": ["persona", "agent-instructions", "…"],
  "systemPromptDigest": "sha256:…",
  "toolNames": ["read", "write", "edit", "glob", "grep", "pwsh"],
  "toolDigest": "sha256:…",
  "note": "各 adapter 可声明 systemPromptUpdate/toolUpdate，不同厂商最终 prompt 字节不保证一致"
}
```

来源：`system-prompt/assemble` 监听或 `agent.requestHeader()`；工具清单取 `ctx.tools.getAll(agent 的 scope)`。

---

## 7. `arena-runner` Preset

`presets/arena-runner.patch.yml`，由 `cordis.patch.yml` 插入。

```yaml
- insert:
    - id: preset-arena-runner
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: arena-runner
        name: AI Arena Runner
        description: 竞技场统一赛道环境：固定工具集，无委派能力。
        order: 90
        plugins:
          - id: persona
            name: '@deepseek-ai/dsh-persona'
            config:
              prefix: >-
                你是一个执行任务的工程 agent。全部产出写入工作目录内的 workspace。
                不要调用任何委派或编排能力（本环境未提供）。
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
          - id: tool-fs-search
            name: '@deepseek-ai/dsh-tool-fs-search'
          - id: tool-pwsh
            name: '@deepseek-ai/dsh-tool-pwsh'
          # 明确不挂：
          #   dsh-tool-subagent / dsh-tool-subagent-control
          #   dsh-tool-workflow / dsh-workflow-ptc
          #   dsh-tool-agent-team
          #   dsh-tool-todo / dsh-timeline（会引入额外 tool，破坏工具集一致性）
```

要求：
- 挂载的工具清单**冻结**，改动需要重新跑全部历史对比，因此不再增删
- 不挂任何会产生额外 LLM 请求的工具（标题生成、翻译等）
- `pwsh` 为保证跨平台一致可换 `dsh-tool-bash`；本机是 Windows，默认 `pwsh`

---

## 8. UI 契约

### 8.1 挂载

```js
// client.js apply(ctx)
ctx.slots.inject('sidebar.panellist', () => ctx.slots.register(
  { name: 'sidebar.panellist', id: 'ai-arena', order: 60, label: () => t('nav') },
  ArenaNavIcon
));

ctx.slots.inject('main', () => ctx.slots.register(
  { name: 'main', key: 'ai-arena' },
  ArenaPage
));
```

（V1/V2 若证伪，按 §3 备选方案改，并回写本节。）

### 8.2 组件树

```
ArenaPage
├─ ArenaHeader          [新建 Run] [Run 选择器] [导出]
├─ ArenaContent
│  ├─ ArenaSidebar      汇总计数条（总 token / 总成本 / 总耗时 / 完成数·失败数）
│  ├─ ArenaMain
│  │  ├─ TrackGrid      赛道卡片：modelName / providerName·effortName / 状态点 / token / 成本
│  │  ├─ ChartPanel
│  │  │  ├─ TokenTrendChart    累计输出 token 折线（x = step）
│  │  │  ├─ TokenCompositionChart  input/output/cacheRead/cacheWrite 堆叠柱
│  │  │  ├─ TrackGantt         起止 + 状态色
│  │  │  └─ CostBarChart       有价格才画，缺失显灰
│  │  └─ TrackDetail
│  │     ├─ ArtifactTree · DiffView · FinalAnswer · EventStream
└─ NewRunDialog
   ├─ TaskPromptEditor
   ├─ AttachmentList      添加 / 拖入 / 选目录
   ├─ TrackPicker         provider ▾ → model ▾ → effort ▾（catalog 驱动）
   └─ BaseDirPicker
```

### 8.3 交互规则

- 首次打开：`groups` 中 `id === 'deepseek'` 的首个模型默认勾选，effort 取 `defaultEffort`。之后记住上次勾选（`ctx.storage` 或 localStorage 走宿主偏好）
- 未声明 `reasoning` 的模型：thinking 下拉**整列隐藏**，该格显示 `—`
- 声明了 `reasoning` 但 `efforts` 为空：显示但禁用
- 同一 `(provider, model, effort)` 不可重复勾选，重复行自动禁用并提示
- 所有赛道同时出发，底部只显示「已选 N 条 · N 条同时出发」，不涉及上限或排队
- 不存在「排队中」状态与灰色排队态卡片
- 赛道配置失效（模型下架）：行上显示「模型已不可用」并自动取消勾选
- `catalog.failures` 的 provider：一行灰色告警 + 原因 + 重试
- 提交后 preflight 有 fatal：定位到具体赛道行标红，不启动
- 所有组件外包 error boundary，单块崩溃不空白整页

### 8.4 图表实现约定

- 纯 SVG，`viewBox` 自适应，容器 `width: 100%`
- 颜色全部来自 CSS 变量（`--dsw-alias-*`），每条赛道分配一个稳定的色相（按 index 取模，避免同名换色）
- 无数据时画空坐标系 + 居中说明，不渲染空白 `div`
- 缺价格的成本：柱子灰色虚线描边 + 图例注明「无价格数据」，不画 0 高度

---

## 9. 时序

```
用户提交
  └─ POST /api/dsh-ai-arena/run
       ├─ catalog.snapshot() → 展示名解析
       ├─ preflight(ctx, run)              任一 fatal → 400，不再继续
       ├─ workspace.createRunTree()        建 rootDir
       ├─ workspace.writeTaskPackage()     写 task/ + 算 digest
       ├─ workspace.distributeTask()       逐赛道复制 task/
       ├─ workspace.captureBaseline()      抓 .baseline/
       ├─ ctx.workspaceRegistry.create(rootDir, "Arena <runId>")
       └─ runner.startRun()
            └─ Promise.all(tracks.map(runTrack))   全部同时出发，无队列
                 ├─ verifyTaskIntegrity()   不匹配 → status=skipped
                 ├─ execute.runTrack()
                 │    ├─ ctx.agents.create({ sessionId, meta:{cwd, agentPreset},
                 │    │                      agentOptions:{provider,model,effort} })
                 │    ├─ ws.attachSession(agent.id)      V6 若需显式
                 │    ├─ agent.followup(prompt)
                 │    ├─ attachLiveStream() → SSE track-delta
                 │    └─ await agent.whenIdle()          （有超时才加 deadline）
                 ├─ workspace.collectArtifacts()  → diff.patch / files.json
                 ├─ ledger.reconcile(sessionId)   → 终值
                 ├─ pricing.computeCost()
                 └─ 写 metrics.json / .session.json
       ├─ runner 汇总 → 写 run.json 终态（不 dispose 任何 handle）
       └─ report.build* → report.md / summary.csv → SSE done
```

---

## 10. 任务卡

每张卡可直接复制给一个 subagent。**写明写作用域，越界改动要退回。**

### T1 · bundle 骨架与可安装性（P0）

- 写作用域：S1（`package.json` / `cordis.patch.yml` / `index.js` / `presets/*` / `locale/*` / `icon.svg` / `docs/*`）
- 交付：
  1. `package.json`：`dsh.bundle.patch` + `dsh.client{platform:'web',immediately:true,inject:['@deepseek-ai/dsh-client-ui-layout']}`，`exports` 含 `.` / `./client` / `./locale/*.json` / `./icon`，`files` 齐全
  2. `cordis.patch.yml`：insert `ai-arena`（Host）、`preset-arena-runner`
  3. `index.js`：`export const inject = [...]`；`export function apply(ctx, config)`；只装配不实现
  4. `client.js`：先放最小占位组件，能分别在 `sidebar.panellist` 与 `main` 注册成功
  5. `locale/{zh,en}.json`：`meta.title` / `meta.description` / `meta.detail`
  6. `icon.svg`：原创，≤256 KiB
  7. `docs/DETAIL.md`
- 完成判据：`plugin_manager.install_bundle` 返回 `application: applied`；`cordis_inspect` 看到 `ai-arena` 行 `schema`；侧栏出现图标；点开出现占位页
- 同时完成：§3 的 V1 / V2 / V3 验证并回写 §1

### T2 · catalog + preflight（P0/P1）

- 写作用域：S3 的 `catalog.js` / `preflight.js`
- 依赖：T1 已装通
- 交付：§5.1 / §5.2 全部导出；`GET /api/dsh-ai-arena/catalog` 能返回真实快照
- 完成判据：本机 profile 里每个 provider 都出现在 `groups`；`failures` 为空或每条都有明确 message；对一个已知不支持的 effort 调用 `resolveCallConfig` 会 reject 且被 `validateTracks` 标为 `EFFORT_UNSUPPORTED`

### T3 · 工作区与任务分发（P1）

- 写作用域：S3 的 `workspace.js`
- 交付：§5.3 全部导出
- 完成判据：
  - 建树后 3 条赛道的 `task/` 三份独立且 digest 全等
  - 故意改掉一条赛道的 `task/files/x` 后 `verifyTaskIntegrity` 返回 false
  - `collectArtifacts` 能产出非空 `diff.patch` 与行数统计
  - 240 字符路径裁剪生效（造一个长 model id 测）

### T4 · 单赛道执行 + 调度（P1）

- 写作用域：S4 的 `execute.js` / `runner.js` / `routes.js`
- 交付：§5.4 / §5.5 / §5.9
- 完成判据：
  - 2 条不同模型的赛道同时出发并跑完同一任务，各自 `workspace/` 互不可见
  - **这两条赛道在侧栏各自是一个独立会话，点开能看到 reasoning 块与工具调用树**
  - 填了限时且故意让它超时：状态为 `timeout`，另一条正常 `completed`
  - 留空限时：跑完自然结束，`perTrackTimeoutMs === null` 且没有 deadline 被设
  - 12 条赛道时 12 条全部同时 `running`，**没有任何一条处于排队态**
  - run 结束后 `ctx.agents.get(track.sessionId)` 仍返回 agent（未被 dispose）
  - 路由拒绝 `?path=../../` 穿越

### T5 · 计量与账本（P1）

- 写作用域：S4 的 `ledger.js`
- 交付：§5.6
- 完成判据：
  - 同一 session：实时末值 vs `reconcile()` 差额为 0
  - 冷启动（重启 DSH 后）读历史 run，`metrics.json` 能被投影重算出同值
  - `apply` 对无关事件返回同一引用（打点验证引用相等）

### T6 · 价格与报告（P1/P3）

- 写作用域：S5
- 交付：§5.7 / §5.8
- 完成判据：无价格模型 `cost.amount === null` 且 CSV 空白而非 0；`report.md` 含价格来源与时间戳

### T7 · 全屏页与表单（P2）

- 写作用域：S2
- 依赖：T2（catalog 接口）、T4（run 接口）
- 交付：§8.1 / §8.2 / §8.3，NewRunDialog 三联动下拉真实可用
- 完成判据：
  - 下拉内容 = `catalog()` 返回值，无硬编码
  - 首次打开 DeepSeek 已勾选
  - 无 reasoning 的模型不显示 effort 列
  - 提交非法 effort 被拦在 UI

### T8 · 图表（P2）

- 写作用域：S2 内的 `ChartPanel` 子模块
- 交付：4 张 SVG 图
- 完成判据：0/1/多赛道三种数据量都不报错；明暗切换颜色正确；无价格时成本图显灰不显 0

### T9 · 导出与端点自助（P3）

- 写作用域：S5 `report.js` + S2 导出按钮 + S4 一个新路由
- 交付：`report.md` / `summary.csv` 下载；UI 内新增 OpenAI 兼容端点走 `configEditor.insert`
- 完成判据：新端点注册后出现在 `catalog().groups` 与选择器

### T10 · 集成验收

- 写作用域：无（只读 + 只改测试）
- 责任：跑完 §11 全部检查项，输出一份验收报告

**并行建议**：T2/T3 可同开（不同文件）；T7 依赖 T2 完成后开；T8 可与 T7 同开但只有 T7 能改 `client.js` 顶层结构。

---

## 11. 验收

### 11.1 功能

| # | 检查 | 通过标准 |
|---|---|---|
| A1 | 安装 | `install_bundle` → `application: applied`，无 warning |
| A2 | 侧栏入口 | 重启 Web 后图标存在，点击进入全屏页 |
| A3 | catalog 完整性 | 对比 `list_plugins` 里已注册 provider 与 `groups`，无遗漏 |
| A4 | 默认勾选 | 首次打开仅 DeepSeek 一条被勾选，effort = `defaultEffort` |
| A5 | 三联动 | 换 provider 后 model 列表随之变；换 model 后 effort 列表随之变或隐藏 |
| A6 | 任务分发 | N 赛道 → N 份 `task/`，digest 全等；`inputIntegrity.filesMatch` 全 true |
| A7 | 隔离 | 赛道 A 的 `workspace/` 在赛道 B 的 agent 里不可见、不可达 |
| A8 | 一赛道一线 | `prompt-audit.json` 的 `toolNames` 不含任何委派工具；该 run 只有 N 个 session |
| A9 | 计量一致 | 每条赛道 实时末值 == 投影终值，差额 0 |
| A10 | 上报 | `run.json` 终态、`report.md`、`summary.csv` 齐全且自洽 |
| A11 | 失败隔离 | 1 条赛道失败，其余照常完成，run 整体仍能出报告 |
| A12 | 限时（填了） | 超时赛道状态 `timeout`，其 `metrics.json` 保留已有部分指标 |
| A12b | 限时（留空） | `perTrackTimeoutMs === null`，无 deadline，赛道跑到自然结束 |
| A17 | 会话可见性 | 每条赛道在侧栏是独立会话，点开能看到 reasoning 块、每次工具调用、流式输出 |
| A18 | 同时出发 | N 条赛道全部同时 `running`，无任何排队态；起跑时间差 < 2s |
| A19 | 不 dispose | run 结束后 `ctx.agents.get(track.sessionId)` 仍返回 agent |
| A13 | 无价格 | 成本显示「—」，CSV 空白，`basis: unknown` |
| A14 | 路径安全 | `path=../`、`path=C:\Windows\...`、URL 编码穿越均被拒 |
| A15 | 主题 | 明/暗切换无字面色块残留，无对比度问题 |
| A16 | 崩溃隔离 | 人为让 `ChartPanel` throw，页面其余部分可用 |

### 11.2 命令

```powershell
# 1. 安装（需审批）
plugin_manager  action=install_bundle  target="D:\Projects\Github\dsh-ai-arena"

# 2. 确认行状态
cordis_inspect   platform=host provider=Config method=listConfigs input={name:"dsh-ai-arena"}

# 3. 确认 slot
cordis_inspect   platform=client provider=Slots method=listSubTree input={root:"main"}

# 4. 接口冒烟
curl.exe -s http://127.0.0.1:58379/api/dsh-ai-arena/catalog

# 5. 语法与清单自检（装之前）
node --check index.js
node --check client.js
```

### 11.3 必须报告的"未验证"项

安装成功不等于用户看得见。以下必须在验收报告里明确写出结论或"未验证"：

- 图标与标题在 Plugins 页的实际渲染
- 全屏页在窄窗口（<900px）下的排版
- 图表在 0 / 1 / 12 条赛道时的观感
- 外部 provider 的网络可达性（本机没有的 key 无法验证）

---

## 12. 反模式（看到就退回）

| 反模式 | 为什么不行 |
|---|---|
| 在插件里维护 provider/model 清单 | 与 C2 冲突，必然与 DSH 真实状态漂移 |
| preset 里挂了 `dsh-tool-subagent` | 破坏 C1，计量与对照同时失效 |
| 所有赛道共享一个 `task/` | 破坏 C4，对照不可复现 |
| 用内存计数器出最终数字 | 破坏 C5，重启即丢，无法重放 |
| `cost.amount = 0` 表示未知 | 破坏 C6，误导 |
| `require('@deepseek-ai/dsh-client-ui-primitives')` | 宿主明确禁止，版本变动会让 slot 崩溃 |
| 在 `client.js` 的 `factory` 里注册东西 | 副作用进 factory，卸载不回收 |
| `apply` 里返回的清理函数漏掉 | 资源泄漏，HMR 后重复注册 |
| `session.append()` 新事件类型 | 破封，session 重开失败 |
| 抽一个"通用 LLM 调用"绕过会话 | 拿不到 session 日志，计量断链 |
| 用 `ctx.subagents.startActivation` 跑赛道 | 子代理折叠、受 8 条容量限制、用户看不到过程 |
| 赛道跑完 `handle.dispose()` | 会话被移除，用户再也点不进去 |
| 为了"公平"给每条赛道单独设 temperature | 引入新变量，违反单一变量原则 |
| 图表引入 echarts/d3 | 体积与依赖风险，且样式无法跟随主题 |

---

## 13. 已知陷阱

1. **`apply` 必须返回原引用**。`sessionProjections` 的 `apply`/`view` 返回新对象会持续触发下游，长跑后会卡。
2. **`ctx.agents.create` 的 `meta.cwd` 必须在调用前就存在**。目录没建好会在创建阶段就失败，先 `createRunTree` 再 create agent。
3. **不要 dispose 赛道 handle**。`dispose()` 会移除会话并 unwind scope，用户看不到过程；run 结束时只把状态写成终态。
4. **`whenIdle()` 不等单次 follow-up**。多个输入可以共享一个 running 区间；对"任务跑完了"的判定要再看会话日志的 `turn/end`。
5. **`resolveCallConfig` 不 clamp effort**。传 `xhigh` 给只支持到 `high` 的模型会 reject，这是 preflight 的正确行为，别在外面 catch 掉。
6. **`catalog()` 会因某 provider 凭证失效而把错误放进 `failures`**。不要 retry 到死，也不要静默隐藏。
7. **Windows 路径长度**。240 字符上限，超过时优先裁剪 model 短名而不是序号。
8. **`diff` 基线要放 workspace 之外**（`.baseline/`），否则 agent 会把它当成任务文件读或改。
9. **Agent 的 cwd 是 `workspace/`，但 `task/` 在它上级**。提示词里必须给绝对路径，别指望相对路径能上跳（沙箱可能拦）。
10. **`assistant/message` 可能没有 `usage`**（中断、错误）。折叠时要容错，不要把 undefined 当 0 累加。
11. **同 provider 多赛道会撞 429**。"同时出发"是产品约束，不能为了避坑全局串行；只在 `llm/stream` 上按 provider 做请求级退避。
12. **不限时是真的不限**。`perTrackTimeoutMs: null` 时不要偷偷套一个默认 deadline，否则长任务会被莫名切断。
13. **`icon.svg` 只需 256 KiB 内**，但必须在 package 内、不能是符号链接外指。

### 首次实现实测到的三个坑（P0 踩过，别再踩）

这三个都是「读了 API 表面，但没读够上下文」造成的，都会让插件**静默失效**——不报错、不崩溃，只是什么都不发生。

14. **`export const Config` 必须是 schemastery schema，不能是普通对象**

    ```js
    // ❌ 报 TypeError: Cannot read properties of undefined (reading 'validate')
    export const Config = { pricingEnabled: { type: 'boolean', default: true } };
    ```

    用普通对象会在激活期炸掉整行。而且 `@deepseek-ai/schemastery` **不在 profile 里**，其他插件是把它当真实依赖装的。若不想多一个包依赖，就别导出 `Config`，把行配置当普通对象防御性读取。

15. **`webServer` 必须走嵌套 `ctx.inject`，不能在 `apply` 里一次性 `ctx.get`**

    ```js
    // ❌ 插件加载早于 webServer 被提供，读到 undefined，注册函数静默空转
    const webServer = ctx.get('webServer');
    if (!webServer) return () => {};

    // ✅ 嵌套 fiber 会挂起等待，服务替换时还会重跑
    ctx.inject(['webServer'], (scoped) => {
      scoped.effect(() => registerRoutes(scoped, service), 'routes');
    });
    ```

    症状：所有 HTTP 路由 404，日志里只有一行 `webServer unavailable`。注意 DSH 的默认认证层会先返回 401，很容易被误读成「路由已注册」。

    路由注册本身要带 `kind` 与 `auth`：`{ kind: 'exact' | 'prefix', path, auth: 'required', handler }`。

16. **`ctx.locale.bind(ns)` 返回的是翻译函数，不是键值对象**

    ```js
    const t = ctx.locale.bind(ns);
    t('title')   // ✅ 返回字符串
    t.title      // ❌ undefined
    ```

    写成属性访问不会报错，只会让每个文案都是 `undefined`——页面成功挂载、成功渲染，然后一片空白。

    另外字典的值**必须是字符串**。把带插值的文案写成函数（`filesCount: (n) => ...`）会在取值后拿到函数对象，调用时报 `is not a function`：

    ```
    TypeError: t.filesCount is not a function
    slot.crashed {"slot":"main","abdicated":true}
    ```

    正确做法是拆成「前缀 key + 尾串 key」，在调用点拼接。

17. **`ctx.slots.register` 的 slot 崩溃会让整个面板放弃渲染**

    日志里 `slot.crashed ... abdicated: true` 表示该 slot 主动让位，页面显示为空白或占位错误。任何组件异常都该在组件内包 error boundary，否则单块崩溃会让整页消失。

---

## 14. 交付定义

一个阶段算"完成"，需要同时满足：

1. §11 对应检查项通过
2. 本文件相应章节已按实际实现回写（尤其 §3 待验证项）
3. 新增的 API 或数据结构已同步进 §5 / §6
4. 验收报告里明确列出"未验证"部分

不允许"我实现完了"但没有 §11 的证据。
