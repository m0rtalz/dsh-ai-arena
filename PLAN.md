# DSH AI Arena — 多 AI 横向对比插件开发方案

- 目标 DSH 版本：`0.3.0-rc.3`（profile `desktop`，Web GUI `http://127.0.0.1:58379`）
- 插件形态：单个 bundle（Host 半身 + Client 半身）
- 赛道范围：**仅 DSH 内模型**（同一 harness，只换 provider/model）
- 文档状态：范围已收窄，待确认开工细节

---

## 1. 可行性结论

**可行，且范围收窄后更强。** 排除外部 agent 产品之后，所有赛道都跑在同一个 DSH 实例、同一个 preset、同一套工具下，这是做横评最好的条件——唯一变量就是模型本身。

下面每一条都是在本机运行实例上实测确认的扩展点，不是设计推测。

| 需求 | 运行时依据（已确认） | 结论 |
|---|---|---|
| **读取已接入的模型与思考强度**（关键发现） | `ctx.modelController.catalog(): Promise<ModelCatalog>` 返回 `{ default, routableProviders, groups: ModelProviderGroup[], failures }`，每个 `ModelCatalogModel` 带 `{ id, name, description?, reasoning?: { efforts: {id,name,description?}[], defaultEffort? }, badge? }` | **赛道选择器完全由 catalog 驱动**，不写死任何厂商 |
| 接入多家模型 | `ctx.llm.registerAdapter(providers[], adapter)` / `registerConfigurableProviders()`；`llm/stream` 为全局 waterfall | 可用 |
| **零代码接入厂商** | 现成 `@deepseek-ai/dsh-llm-pi-ai` 行已支持 `providers.<id>.{ api, baseURL, apiKeyEnv, models[] }`，`api` 枚举含 `openai-completions` / `openai-responses` / `anthropic-messages` / `google-generative-ai` | **不必自己写 adapter**，配置即接入 |
| 动态增删厂商 | `ctx.configEditor.entries()` / `insert({id,name,config})` / `edit(entry, change)` | 插件可在 UI 里自助配置 |
| 模型有效性校验 | `ctx.llm.isModelInCatalog(provider, model)` / `resolveModelInfo()` / `resolveCallConfig()`（校验 reasoningEffort 是否被该模型支持，不支持则拒绝） | 开跑前逐赛道预检 |
| 同一提示词 / 工具集 | `ctx.agents.create({ meta:{ cwd, agentPreset }, agentOptions:{ provider, model } })`；工具从 `ctx.tools` 全局注册表取 | 可用 |
| 多赛道并行 | `ctx.agents.create({ sessionId, meta:{ cwd, agentPreset }, agentOptions })` + `followup()` + `whenIdle()`；不走 subagent，无 8 条容量上限 | 可用 |
| 过程可见 | 每条赛道是普通会话，Web 界面标准渲染 reasoning 块、tool call 树、流式输出 | 可用 |
| token 计量 | 会话事件 `assistant/message.data.usage: TokenUsage{ inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens }`；实时帧 `agent/assistant-stream` | 可用且**可重放** |
| 花费 | 只有 `llm.imageRequestPricing()`，**没有通用计价服务** | 需自建价格表，标注为估算 |
| 历史/重放 | `ctx.sessionProjections.register({ ... wire })` → 投影值直达 Client | 可用，账本从日志派生而非内存 |
| 产物隔离 | `agent` 的 `cwd` 逐赛道指定；`ctx.workspaceChanges.summary/diff` 提供逐轮 diff | 可用 |
| 全屏页 + 侧栏入口 | Client `sidebar.panellist`（id/order/label）→ `main`（keyed，key = 侧栏条目 id）；`sidebar.panel.icon` 工厂供图标 | 可用 |

### 必须诚实说明的三个限制

1. **"同一提示词"只到 preset 级**。工具 schema 与 section 相同，但各 adapter 会各自声明 `systemPromptUpdate` / `toolUpdate`，不同厂商最终 system prompt 字节不完全一致。插件要记录**实际 prompt 的 section 名 + 工具清单 + 摘要哈希**做审计，而不是宣称 100% 相同。
2. **成本一定是估算**。免费通道和部分国产通道无官方价目，只能按公开价目表折算，UI 上标「估」。
3. **一赛道一线，无子 agent**：每条赛道一个**普通会话 + 独立 agent**，preset 里不挂 subagent / workflow / agent-team 工具，结构上无法委派。所有赛道同时出发，不排队。

---

## 2. 已确认的需求边界

| 维度 | 确认结果 |
|---|---|
| 赛道范围 | **仅 DSH 内模型**：同一 harness、同一 preset、同一工具集，只换 provider/model。不含 Claude Code / Codex 等外部 agent 产品 |
| 模型选择方式 | **读取 DSH 已接入的提供商**，通过选单配置 `provider → model → 思考强度`。插件不维护第二份模型清单 |
| 厂商覆盖 | 你在 DSH 里已经配好的全部 provider（DeepSeek / 国产厂商 / 任意 OpenAI·Anthropic·Gemini 兼容端点） |
| 模型来源 | 复用 DSH 现有凭据（`credentials` 服务）+ 插件内可自助新增端点（P3） |
| 产物隔离 | **在给定工作目录下新建子文件夹** 作为各赛道工作目录 |
| 评分 | **不做排名**，只展示各赛道产出与消耗 |
| 界面 | 新建全屏页面 + 侧栏入口 |

范围收窄带来的实质收益：
- 所有赛道共用同一 preset 与工具集 → **唯一变量是模型本身**，对照关系干净
- 模型清单直接读 `modelController.catalog()` → **零维护**，你在 DSH 里加了什么模型，竞技场里立刻就能选
- 不需要 `@agents-anywhere/dsh-agent-bridge`（当前 18 个内建 agent 全部 `disabled`），也不用处理"工具集由对方决定"的不公平标注
- 工期省约 1 天（原 P3 的端到端适配整块消失）

---

## 3. 架构

### 3.1 赛道（Track）

一条 **赛道 = `(provider, model, reasoningEffort)`**。一次 **Run** = 一个任务 × N 条赛道，全部并行在同一个 DSH 进程内。

**赛道不是手填的，是从 DSH 已有模型目录里选的**：

```js
const catalog = await ctx.modelController.catalog();
// {
//   default: { provider, model, reasoningEffort },
//   routableProviders: ['deepseek', 'trae', 'ofm', 'arena:kimi', ...],
//   groups: [
//     { id: 'deepseek', name: 'DeepSeek',
//       models: [
//         { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash',
//           reasoning: { efforts: [{id:'off',name:'关闭'}, ...], defaultEffort: 'medium' } },
//         ...
//       ] },
//     ...
//   ],
//   failures: [ { id, name, message } ]   // 某个 provider 列不出来时的隔离错误
// }
```

选择器的行为：

1. **provider 下拉** ← `catalog.groups`（只列真的能路由的，`failures` 里的单独置灰显示原因）
2. **model 下拉** ← 选中的 group 的 `models`
3. **思考强度下拉** ← 选中 model 的 `reasoning.efforts`；未声明 `reasoning` 的模型整个下拉隐藏（不是显示空）
4. 默认值取 `reasoning.defaultEffort`
5. 开跑前每条赛道再过一遍 `llm.resolveCallConfig({ provider, model, reasoningEffort })`，不支持的档位在 UI 上直接标红，不允许提交

这样任何**你已经在 DSH 里配好的** provider / 模型 / 思考档位都会自动出现在竞技场里，插件不维护第二份模型清单，也不会出现"竞技场里能选、实际跑不通"的情况。


### 3.2 组件

```
dsh-ai-arena/
├─ package.json            # dsh.bundle.patch + dsh.client
├─ cordis.patch.yml        # insert: ai-arena (Host) / ai-arena-client (Client)
├─ index.js                # Host apply()
├─ client.js               # Client ModuleLoader bundle（侧栏入口 + 全屏页）
├─ src/
│  ├─ catalog.js           # 包装 ctx.modelController.catalog()，缓存 + 失效监听
│  ├─ registry.js          # 赛道定义 CRUD（只存 provider/model/effort 三元组）
│  ├─ preflight.js         # 逐赛道 isValidModel / resolveCallConfig 预检
│  ├─ runner.js            # run 编排：赛道队列、一赛道一线、超时、取消、重试
│  ├─ execute.js           # 单赛道执行（ctx.agents.create + followup + whenIdle）
│  ├─ ledger.js            # usage 折叠；sessionProjections 投影定义
│  ├─ pricing.js           # 价格表 + 成本换算
│  ├─ workspace.js         # 赛道子目录创建、种子复制、diff、产物收集
│  ├─ report.js            # report.md / CSV 导出
│  └─ routes.js            # /api/dsh-ai-arena/*（JSON + SSE）
├─ presets/arena-runner.patch.yml   # 竞技专用 preset
├─ locale/{en,zh}.json
├─ icon.svg
└─ docs/DETAIL.md, docs/preview.svg
```

### 3.3 执行器：一次赛道运行 = 一个真实会话

**每条赛道创建一个普通会话，不是 subagent。** 这是让工作过程可见的关键。

```js
// 1) run 根目录注册成 workspace，赛道会话才出现在侧栏
const ws = await ctx.workspaceRegistry.create(run.rootDir, `Arena ${run.id}`);

// 2) 每赛道一个普通 agent（普通会话，不是子代理）
const handle = await ctx.agents.create({
  sessionId: `arena-${run.id}-${track.slug}`,        // 唯一即可
  meta: {
    cwd: `${run.root}/tracks/${track.dir}/workspace`, // 独占工作目录
    agentPreset: 'arena-runner',                      // 统一工具集与提示词
  },
  agentOptions: {
    provider: track.provider,
    model: track.model,
    reasoningEffort: track.effort ?? undefined,
  },
});

// 3) 投递任务（user 角色消息，走正常对话流）
handle.agent.followup({
  content: [{ type: 'text', text: buildPrompt(run, track) }],
  source: { kind: 'user' },
});

// 4) 等它自己跑完
await handle.agent.whenIdle();
```

**为什么不用 subagent**：见 §3.4 的对比。

**run 结束后不 dispose handle**。`handle.dispose()` 会移除会话，用户就再也点不进去看了。赛道跑完后 agent 处于 idle，会话保留在侧栏，随时可以打开查看完整的思考过程、每次工具调用、最终输出。

### 3.4 可见性：为什么用普通会话而不是 subagent

你要求"用户能看到模型的思考过程和输出"。两条路的差别很大：

| | 普通会话（`ctx.agents.create`） | 子代理（`ctx.subagents.startActivation`） |
|---|---|---|
| 侧栏位置 | 和普通对话平级，直接可见 | 折叠在父会话的 subagent 目录下，要多点两层 |
| 思考过程 | 标准对话界面完整渲染 `reasoning` 块 | 需要专门点开子代理的轨迹视图 |
| 工具调用树 | 标准 tool call 渲染 | 同上，且部分视图不展开 |
| 实时流 | Web 界面直接订阅 `agent/assistant-stream` | 需父级转发 |
| 中途介入 | 用户可直接在被打开的会话里追加消息 / steer / 停止 | 只能通过父代理的 control 工具 |
| 计量与展示 | 会话日志就是账本，**同源** | token 分散在父子 session，需要归并 |
| 并发上限 | 无 subagent capacity 限制 | 受 `SubagentCapacity` 限制（默认 8） |

结论：**普通会话胜出**。除了可见性，"计量与展示同源"这一条也很重要 —— 界面上看到的数字就是会话日志里折叠出来的数字，不需要跨 session 求和，§3.7 的差额为 0 校验才有意义。

代价也要说清楚：N 条赛道 = N 个真实会话 + N 个并行 agent 常驻。会话多了侧栏会长，建议给这些会话所在的 workspace 一个明确标题（`Arena <runId>`），跑完可以整体归档。

**必须验证的事**（已列入 `DEV-PLAN.md` §3 的 V6）：`ctx.agents.create()` 建的会话，在 `meta.cwd` 落在已注册 workspace 目录下时，是否会被 `workspaceRegistry` 的 canonical-cwd header index 自动收进该 workspace 的 `sessionIds`。若不会，则用 `ws.attachSession(handle.agent.id)` 显式挂上。

### 3.5 并发模型：一赛道一线，全部同时出发

**所有赛道同时出发，不排队。** 每条赛道一个独立 agent，每个 agent 只跑一条线，不派生下级 subagent。

这条约束落在三个地方：

1. **preset 侧**：`arena-runner` 不挂 `dsh-tool-subagent`、`dsh-tool-workflow`、`dsh-tool-agent-team`。赛道 agent 在结构上就没有委派能力 —— 不是"要求它别委派"，而是**工具不存在**，它连调用入口都没有。
2. **编排侧**：一次 run 的赛道数 = 并发 agent 数，一一对应。不存在一个赛道内再扇出 N 个子 agent 的情况。
3. **调度侧**：`Promise.all` 同时起全部赛道，**没有并发闸、没有排队**。用 `ctx.agents.create` 而非 subagent 正是为了绕开 `SubagentCapacity` 的 8 条限制。

这样带来两个直接好处：

- **计量不会串**。全部 token 都落在该赛道的 session 日志里，不需要把子 agent 的用量往上归并，`metrics.json` 读到什么就是什么。
- **对照不会被污染**。子 agent 会继承/覆盖模型选择（`subagents.selectModel`），一旦发生，赛道内就有两个模型的产物混在一起，"这条赛道是谁跑的"就说不清了。

**同时出发的代价**：N 条赛道会在同一瞬间打 N 个模型请求。同 provider 的赛道撞 429 的概率显著上升。处理方式是**按 provider 做请求级退避**，而不是把赛道整体串行化 —— 串行化会让"同时出发"这个对照条件失效。见 §9 风险表。

如果确实需要「模型 A 当主控、模型 B 做子任务」这类编排对比，那是另一个功能，不进 v1。

### 3.6 限时：不填即不限时

超时是**可选**项：

- 不填 → `perTrackTimeoutMs: null` → 不设 `deadline`，赛道跑到自然结束（`whenIdle()` 返回）
- 填了 → 从该赛道**自身启动时刻**起算，到点 `agent.cancel({ kind: 'user', reason: 'arena-timeout' })`，状态记 `timeout`，已产生的指标保留

因为所有赛道同时出发，这里不再有"排队时间不计入"的问题 —— 起算点就是 run 起点，全部一致。

### 3.7 计量：投影而非内存

```js
ctx.sessionProjections.register({
  key: 'arenaUsage',
  stateVersion: 1,
  initial: () => ({ input:0, output:0, cacheRead:0, cacheWrite:0,
                    reasoning:0, steps:0, toolCalls:0, toolErrors:0,
                    lastAt: 0 }),
  apply(state, event) {
    if (event.type === 'assistant/message' && event.data.usage) { /* 累加 */ }
    if (event.type === 'tool/result') { /* 计数 / 失败 */ }
    if (event.type === 'step/end') { /* step 数 + 时间点 */ }
    else return state;   // 未变化必须返回原引用
  },
  view: (state) => state,          // 相同则返回原引用，抑制推送
  wire: { view: true },            // 值直达 Client，不重放日志
});
```

- **最终数字**来自投影（可冷启动重建、可重放）。
- **实时数字**来自 `agent/assistant-stream` 节流推送 + SSE，仅用于动画；run 结束后以投影为准覆盖。
- 验收时要求两者差额为 0。

---

## 4. 数据模型与目录

### 4.1 目录布局

**基准目录由用户每次选择**（无固定默认，记住上次选择）。选定后在它下面建本次 run 的目录树：

```
<用户选择的基准目录>/
└─ arena-run-<runId>/                     # 本次对比的根
   ├─ run.json                            # 任务、赛道快照、起止、目录选择
   ├─ task/                               # ← 任务包（分发源，只读）
   │  ├─ prompt.md                        # 任务提示词原文
   │  └─ files/                           # 用户附带的文件原件
   │     ├─ spec.md
   │     └─ legacy/cache.js
   ├─ report.md                           # 汇总报告
   ├─ summary.csv
   └─ tracks/
      ├─ 01-deepseek-flash/               # ← 赛道工作目录（独立）
      │  ├─ task/                         # ← 任务包副本（每赛道一份，互不共享）
      │  │  ├─ prompt.md
      │  │  └─ files/…
      │  ├─ workspace/                    # ← agent 的 cwd，独占
      │  ├─ final.md                      # 赛道最终回答
      │  ├─ diff.patch                    # workspace 相对初始状态的改动
      │  ├─ files.json                    # 产物文件清单 + 行数
      │  ├─ metrics.json                  # token / 成本 / 耗时 / step / 工具统计
      │  └─ prompt-audit.json             # section 名、工具清单、摘要哈希
      └─ 02-kimi-k2/
         └─ …（同构）
```

**为什么任务包要复制 N 份而不是共享一份**：
- 赛道 agent 的 `cwd` 就是它自己的赛道目录，它可能读、改、删任何东西
- 共享一份 `task/files/` 意味着 A 赛道改一个文件，B 赛道看到的输入就变了 —— 对照直接失效
- 复制成本可忽略（任务包通常几 MB），换来的是**确定性隔离**

**分发规则**：
1. 用户提交时，提示词写入 `task/prompt.md`
2. 附带的每个文件按原相对路径复制进 `task/files/`
3. 开跑前把整个 `task/` 递归复制到每个 `tracks/<n>-<id>/task/`
4. 每个赛道的 agent 收到同一条提示词，末尾追加一段固定的分发说明：

```
你的工作目录是 <trackAbs>/workspace。
本次任务的文件已放在 <trackAbs>/task/files/，提示词原文在 <trackAbs>/task/prompt.md。
请把产出写到 workspace 内。
```

这样每个赛道看到的**任务输入字节完全相同**，而工作结果互不可见。

### 4.2 赛道目录命名

`<两位序号>-<provider短名>-<model短名>`，例如 `01-deepseek-flash`、`02-kimi-k2`。

- 序号保证目录排序稳定，与勾选顺序一致
- 短名从 `provider` / `model` 的 id 生成，只保留 `[a-z0-9-]`，冲突时追加 `-2`
- 重名 / 非法字符在创建前就修正，避免 Windows 路径问题

### 4.3 `run.json`

```json
{
  "id": "20261221-092406",
  "createdAt": 1766201046000,
  "baseDir": "D:\\对比实验\\2026-12",
  "rootDir": "D:\\对比实验\\2026-12\\arena-run-20261221-092406",
  "agentPreset": "arena-runner",
  "workspaceId": "ws-…",       // run 根目录注册成的 workspace
  "limits": {
    "allStartTogether": true,      // 所有赛道同时出发，无并发闸、无排队
    "perTrackTimeoutMs": null,     // null = 不限时；填数字则从该赛道启动时刻起算
    "maxSteps": null,              // null = 不限步数
    "trackMayDelegate": false      // 一赛道一线，preset 未挂委派工具
  },
  "catalogSnapshotAt": 1766201046000,
  "task": {
    "promptFile": "task/prompt.md",
    "promptDigest": "sha256:…",
    "files": [
      { "rel": "spec.md", "bytes": 2048, "digest": "sha256:…" },
      { "rel": "legacy/cache.js", "bytes": 8192, "digest": "sha256:…" }
    ]
  },
  "tracks": [
    { "id": "deepseek-flash", "dir": "01-deepseek-flash",
      "sessionId": "arena-20261221-092406-deepseek-flash",
      "provider": "deepseek", "providerName": "DeepSeek",
      "model": "deepseek-v4.1-flash", "modelName": "DeepSeek V4.1 Flash",
      "effort": "medium", "effortName": "中" },
    { "id": "kimi-k2", "dir": "02-kimi-k2",
      "sessionId": "arena-20261221-092406-kimi-k2",
      "provider": "arena:kimi", "providerName": "Kimi",
      "model": "kimi-k2-0905", "modelName": "Kimi K2",
      "effort": null }
  ]
}
```

`task.promptDigest` 与每个 `task.files[].digest` 是**分发一致性证据**：每条赛道开跑前重新算一遍，与 `run.json` 比对，不等则拒绝启动该赛道。这比"我以为我复制对了"可靠。

`providerName` / `modelName` / `effortName` 是展示名快照，取自 catalog，保证模型改名/下架后历史报告仍能原样复现当时的文字。

### 4.4 `metrics.json`

```json
{
  "status": "completed",
  "stopReason": "completed",
  "wallMs": 143820,
  "usage": { "input": 48210, "output": 6104, "cacheRead": 40120,
             "cacheWrite": 0, "reasoning": 1802 },
  "cost": { "currency": "USD", "amount": 0.0142, "basis": "estimated" },
  "steps": 17,
  "tool": { "calls": 23, "errors": 1 },
  "artifacts": { "files": 6, "addedLines": 412, "removedLines": 31 },
  "context": { "window": 200000, "peakTokens": 61300, "hitLimit": false },
  "sessionId": "sess-…",
  "inputIntegrity": { "promptDigest": "sha256:…", "filesMatch": true }
}
```

---

## 5. 成本模型

价格表由插件自持（`ctx.storage.domain` 或 JSON 后端），UI 可编辑，预置一批厂商公开价作为初始值，全部标注「社区参考价，非官方」。

```
cost = input/1e6·P_in + output/1e6·P_out
     + cacheRead/1e6·P_cacheRead + cacheWrite/1e6·P_cacheWrite
```

规则：
- 缺失价格 → `cost.amount = null`，UI 显示「—」，**不用 0 冒充**。
- 订阅制/免费通道 → `basis: "free-lane"`，成本显示「免费通道」，但仍展示 token。
- 所有金额标注 `estimated`，报告页脚写明价格来源与抓取日期。
- 价格表变更**不回改历史 run**（run.json 存快照价格）。

---

## 6. 指标清单（v1，只展示不排名）

**单赛道**
状态 · 结束原因 · 墙钟 · step 数 · 工具调用/失败 · input/output/cacheRead/cacheWrite/reasoning token · 估算成本 · 上下文峰值/上限/是否触顶 · 产物文件数 · 新增/删除行数 · 最终回答长度

**汇总（run 级）**
赛道数/完成数/失败数 · 总 token · 总成本 · 最长赛道墙钟 · 并发峰值

**图表（全部 SVG 自绘，零第三方图库）**
1. 累计输出 token 折线（x = step，一线一赛道）
2. token 构成堆叠柱（input/output/cacheRead/cacheWrite）
3. 赛道时间线甘特（起止 + 状态色）
4. 成本条形（仅在有价格时渲染，缺失显灰）

---

## 7. 界面

挂载：
- 侧栏入口：`sidebar.panel.icon` 工厂 → `sidebar.panellist`（`id: 'ai-arena'`）
- 全屏页：`main`（keyed，`key: 'ai-arena'`）

### 7.1 新建 Run 表单（核心交互）

```
┌─ 新建 Run ─────────────────────────────────────────────────┐
│ 任务提示词                                                 │
│ ┌────────────────────────────────────────────────────────┐ │
│ │ 把这个 cache.js 改造成带 LRU 淘汰的实现，并补单测…      │ │
│ └────────────────────────────────────────────────────────┘ │
│                                                            │
│ 📎 附带文件（会分发到每条赛道的 task/files/）              │
│ ┌────────────────────────────────────────────────────────┐ │
│ │ spec.md            2.0 KB   ✕                          │ │
│ │ legacy/cache.js    8.0 KB   ✕                          │ │
│ │ ＋ 添加文件 / 拖进来 / 选择整个目录                      │ │
│ └────────────────────────────────────────────────────────┘ │
│                                                            │
│ 基准目录  D:\对比实验\2026-12                    [选择…]   │
│           → 将在其下创建 arena-run-20261221-092406/        │
│ 限时      [        ] 分钟   留空 = 不限时                  │
│                                                            │
│ 赛道（勾选参与对比的模型）                                 │
│ ┌────────────────────────────────────────────────────────┐ │
│ │ ☑ DeepSeek › DeepSeek V4.1 Flash    思考强度 [中 ▾]    │ │
│ │ ☐ Kimi     › Kimi K2                思考强度  —        │ │
│ │ ☐ GLM      › GLM-4.6                思考强度 [高 ▾]    │ │
│ │ ☐ Qwen     › Qwen3-Max              思考强度 [低 ▾]    │ │
│ │ ⚠ 某 provider 列表失败：<原因>                         │ │
│ └────────────────────────────────────────────────────────┘ │
│ 已选 1 条赛道 ·                   [取消]  [开始对比]        │
└────────────────────────────────────────────────────────────┘
```

**并发提示**：所有已选赛道同时出发，宁多不排。底部只显示「已选 12 条 · 12 条同时出发」，不涉及上限或排队。

**首次打开默认勾选 DeepSeek 官方**：取 `catalog.groups` 中 `id === 'deepseek'` 的第一条模型（若无则取 `catalog.default`），思考强度取 `reasoning.defaultEffort`。仅首次生效，之后记住上次勾选。

**赛道行就是一个三联动下拉**，数据源全是 `modelController.catalog()`：

```
provider ▾  →  model ▾  →  思考强度 ▾
   ↑              ↑             ↑
groups[]      group.models   model.reasoning.efforts
                              （无 reasoning 则整列隐藏并显示「—」）
```

**文件输入的三种方式**：
- 点「添加文件」走系统文件对话框
- 拖进来（`dsh-client-ui-file-upload` 提供草稿附件能力）
- 选择整个目录 → 递归展开，保留相对路径

文件在提交时被复制到 `task/files/<原相对路径>`；重名冲突按「后到的加 `-2` 后缀」处理并在 UI 上提示。

配套规则：
- 同一 `(provider, model, effort)` 不允许重复勾选，重复项自动禁用并提示
- 所有赛道同时出发，「开始对比」不做排队提示；不存在排队态
- `catalog.failures` 里的 provider 显示为一行灰色告警，不进入选择
- 模型改名 / 下架后，赛道配置里存的是 id，重新打开时若 id 失效则在行上显示「模型已不可用」并取消勾选

### 7.2 结果页

```
┌─ AI Arena ────────────────────────────────────────────────┐
│ [+ 新建 Run]   Runs: ▾ run-20261221-0902   [导出报告]      │
├──────────┬────────────────────────────────────────────────┤
│ 计数条   │ 赛道卡片网格                                    │
│ 总 token │ ┌──────────┐┌──────────┐┌──────────┐            │
│ 总成本   │ │DeepSeek  ││Kimi K2   ││GLM-4.6   │            │
│ 总耗时   │ │Flash     ││          ││          │            │
│          │ │23.4k/3.1k││…         ││…         │            │
│ ─────    │ │$0.0142   ││          ││          │            │
│ 已完成 3 │ └──────────┘└──────────┘└──────────┘            │
│ 失败   0 │ ┌─ 图表 ─────────────────────────────────┐      │
│          │ │ 累计 token 折线 / 构成柱 / 甘特 / 成本 │      │
│          │ └────────────────────────────────────────┘      │
│          ├────────────────────────────────────────────────┤
│          │ 选中赛道：产物树 │ diff │ 最终回答 │ 事件流     │
└──────────┴────────────────────────────────────────────────┘
```

赛道卡片标题显示 `modelName`，副标题小字显示 `providerName · effortName`，都取自 run.json 的快照。

交互：实时状态点 + 数字滚动 → 结束后可展开每条赛道 → 导出 `report.md` + `summary.csv`。

样式只用 `--dsw-alias-*` 主题 token，明暗自适应；不引 `dsh-client-ui-primitives` 模块，控件手写。


---

## 8. 分期与验收

| 阶段 | 交付 | 验收标准 |
|---|---|---|
| **P0** 骨架 | bundle 可装；侧栏出现入口；点开是全屏页，**新建表单能真实列出 catalog 里的 provider/model/思考强度，且默认勾选 DeepSeek** | `cordis_inspect` 确认 `ai-arena` 行 `schema`；`sidebar.panellist` 与 `main` 两个 key 均已注册；你现有的每个 provider 都出现在下拉里；未声明 reasoning 的模型整列隐藏；首次打开 DeepSeek 已勾选 |
| **P1** 任务分发 + 跑通 | 提示词与文件按赛道分发；2 条赛道跑完；目录隔离；metrics.json 生成 | 两赛道 `task/` 与 `workspace/` 均互不污染；每条赛道 `inputIntegrity.filesMatch === true`；投影 usage 与日志逐条核对差额为 0 |
| **P2** 页面 + 图表 | 全屏页接真数据；4 张图；实时数字 | 刷新后数字回落到投影值；明暗自适应；空态/失败态有明确文案 |
| **P3** 导出 + 端点配置 | 报告与 CSV 导出；UI 内自助注册 OpenAI 兼容端点（走 `configEditor`） | 新端点注册后出现在 catalog 与赛道选择器；导出文件含价格来源与时间戳 |
| **P4** 打磨 | 价格表编辑；历史 run 对比 | 价格变更不回改历史 run |

工作量粗估：P0 半天，P1 1.5–2 天（含任务分发与完整性校验），P2 1.5–2 天，P3 1 天，P4 1 天。

---

## 9. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| `modelController.catalog()` 里某 provider 列表失败 | 下拉里缺该厂商 | `catalog.failures` 单独渲染成告警行显示原因；重试按钮；不静默隐藏 |
| 模型不支持所选思考档位 | 开跑即报错 | 提交前逐赛道 `llm.resolveCallConfig()` 预检，红线拦住 |
| 模型下架 / provider 改名 | 历史赛道配置失效 | 赛道存 id，打开时校验；失效行显示「模型已不可用」并取消勾选；报告用 run.json 里的 name 快照 |
| 任务文件被某赛道改坏并影响其他赛道 | 对照失效 | 每赛道独立复制 `task/`；开跑前逐赛道校验 `promptDigest` 与文件 digest，不等则拒绝启动该赛道 |
| 用户选的基准目录不可写 / 路径过长 | run 起不来 | 提交前探测可写；路径长度超限（Windows 260）时提示换目录；所有赛道目录名做长度裁剪 |
| 文件重名（两个同名 `spec.md`） | 覆盖丢输入 | 提交时检测冲突，后到的加 `-2` 后缀并在 UI 提示 |
| 免费通道 / provider 抖动 | 赛道随机失败 | 每 provider 串行队列 + 指数退避；失败重试 2 次后置 `failed` 并保留部分指标 |
| 同时出发撞 429 | 某 provider 的多条赛道集体失败 | 一赛道一线，无扇出；**不做全局串行**（会让"同时出发"失效）；按 provider 做**请求级**退避与限速，其余 provider 的赛道不受影响 |
| 多会话陡增 | 侧栏变长 | run 根目录注册为独立 workspace（标题 `Arena <runId>`），赛道会话归在其中，跑完可整体归档 |
| 上下文触顶导致结果截断 | 对比失真 | 记录 `context.window` 与 `hitLimit`，卡片上标警示 |
| 部分 adapter 不支持某些 tool schema | 工具静默降级 | `prompt-audit.json` 记录实际下发的工具清单，报告里标黄 |
| 成本估算偏差 | 误导 | 全量标 `estimated`，缺失显「—」，页脚写明口径 |
| 动态 provider 污染全局模型选择器 | 影响日常会话 | 统一用 `arena:` 前缀命名空间；P4 可加隐藏开关 |

---

## 10. 待确认

**无。** 所有决策已定，可以开工。

- 每条赛道是一个**普通会话**（`ctx.agents.create`），不是 subagent —— 工作过程在侧栏可以直接点开看。
- **所有赛道同时出发**，无并发闸、无排队。不走 subagent 也顺便绕开了 `SubagentCapacity` 的 8 条上限。
- **限时不填就不限时**（`perTrackTimeoutMs: null`），赛道跑到自然结束。填了则从该赛道启动时刻起算。
- 若某个 provider 的限流比预期紧，只对它做**请求级**退避，不把赛道整体串行化（否则"同时出发"这个对照条件就没了）。

---

## 11. 下一步

你点头后我按这个顺序动手：

1. **P0**：建 bundle 骨架 → 装进 profile → 确认侧栏入口出现、全屏页能列出 catalog 全部 provider、首次打开 DeepSeek 已勾选
2. **P1**：写 `arena-runner` preset + `src/catalog.js` + `src/preflight.js` + `src/workspace.js`（任务分发与 digest 校验）+ `runner.js` + `ledger.js`，跑通 2 条赛道的真实对比
3. **P2**：全屏页接真数据 + 4 张图

安装 bundle 会执行 Host 侧代码，届时 `plugin_manager.install_bundle` 会走一次审批。

---

## 附：确认项汇总

| 问题 | 你的答复 | 落地方式 |
|---|---|---|
| 基准目录 | 用户自行选择 | 每次手选，记住上次；在其下建 `arena-run-<runId>/` |
| 产物隔离 | 每赛道各自新建子工作目录，任务提示词/文件打包分发 | 每赛道一份 `task/`（prompt + files 副本）+ 独立 `workspace/`，开跑前 digest 校验 |
| 任务输入 | 支持文件和文本 | 文本框 + 附件区（添加/拖入/整目录），提交时复制进 `task/files/` 并保留相对路径 |
| 默认勾选 | DeepSeek 官方 | 首次打开取 `catalog.groups` 中 `id === 'deepseek'` 的首个模型 + `defaultEffort` |
| 模型选择 | 读取 DSH 已接入的提供商，选单配置模型/思考强度 | `modelController.catalog()` 驱动的 provider→model→effort 三联动 |
| 赛道范围 | 仅 DSH 内模型 | 单一赛道层，全部跑在 `arena-runner` preset 下 |
| 赛道执行方式 | 以新建会话方式展开，过程可见 | `ctx.agents.create` 普通会话（非 subagent），侧栏可点开看思考与输出 |
| 出发时机 | 所有赛道同时出发 | `Promise.all` 同时起全部，无并发闸、无排队 |
| 限时 | 不填默认不限时 | `perTrackTimeoutMs: null`；填了则从该赛道启动时刻起算 |
| 评分 | 不做排名 | 只展示产出与消耗 |
| 界面 | 全屏页 + 侧栏入口 | `sidebar.panellist` + `main` 两个 slot |
