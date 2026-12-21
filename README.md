# DSH AI Arena

A [DeepSeek Harness](https://github.com/deepseek-ai) plugin for comparing AI models side by side.

Every model runs the same task, in the same harness, with the same preset and the same toolset — the only variable is the model itself. Each track opens its own conversation, so the whole run is inspectable: reasoning blocks, tool calls, and output, live.

> 状态：设计阶段。本文档描述的是**已确定的方案**，代码尚未开始写。
> 开发依据见 [DEV-PLAN.md](./DEV-PLAN.md)，需求决策见 [PLAN.md](./PLAN.md)。

---

## 它做什么

一次 **Run** = 一个任务 × N 条赛道。每条赛道是一个 `(provider, model, reasoningEffort)` 三元组。

- **模型下拉直接读 DSH 已接入的模型目录** — 你配了什么 provider、加了什么模型、支持哪些思考档位，竞技场里立刻能选，插件不维护第二份清单
- **每条赛道开一个真实会话** — 侧栏可点开，看到完整思考过程、每次工具调用、流式输出
- **所有赛道同时出发** — 没有并发闸、没有排队
- **每赛道独立工作目录** — 任务提示词与文件各复制一份，开跑前用 sha256 校验分发一致性
- **实时 token 图表** — 数字从会话日志折叠而来，可重放、可冷启动重建；三张图：累计输出 token 趋势、token 消耗构成（系统提示词/工具定义/用户消息/注入内容/技能注入/工具调用/模型思考/模型回复）、赛道时间线。全部支持 Ctrl+滚轮缩放与悬停读数
- **打开工作区** — 每张赛道卡片有一个按钮，在系统文件管理器里打开该赛道的工作目录
- **不做排名** — 只并列展示各赛道的产出与消耗

## 设计要点

| 决定 | 原因 |
|---|---|
| 用 `ctx.agents.create` 普通会话，不用 subagent | 子代理折叠在父会话下看不到过程，且受 `SubagentCapacity`（默认 8）限制。更关键的是：普通会话的**日志就是账本**，不需要跨 session 求和，实时值与终值才可能严格相等 |
| 模型清单只从 `modelController.catalog()` 来 | 避免插件内的清单与 DSH 真实状态漂移，杜绝"竞技场能选、实际跑不通" |
| `Promise.all` 全部同时出发 | "同时出发"是实验条件。为规避 429 而整体串行化会让对照失效；限流只在 `llm/stream` 上按 provider 做请求级退避 |
| 限时不填即不限 | `perTrackTimeoutMs: null` 时**不设 deadline**，跑到自然结束。长任务不会被莫名切断 |
| 不展示估算成本 | 早期版本带过成本折算，现已移除：计价依赖外部价格表，展示出来容易被当成真实账单 |
| 图表按固定像素分度、可滚动 | 每步/每秒的像素距离不随数据量变化，Ctrl+滚轮缩放；而不是把更多数据压进同样宽度 |
| token 构成按用途拆分类 | 系统提示词、工具定义、用户消息、注入内容、技能注入、工具调用、模型思考、模型回复 —— 沿用 DSH context 插件的估算规则并按真实 usage 缩放 |
| 赛道跑完不 `dispose()` | dispose 会移除会话，用户就再也点不进去看过程了 |

## 已知限制

1. **"同一提示词"只到 preset 级**。工具 schema 与 section 相同，但各 adapter 会各自声明 `systemPromptUpdate`，不同厂商最终 system prompt 字节不完全一致。插件记录实际下发的 section 与工具清单（`prompt-audit.json`）供审计，不宣称 100% 相同。
2. **token 构成是估算值**。各类别按字符数估算后再缩放到真实 input/output 总量；推理 token 来自 provider 上报。没有上报 usage 的中断请求不参与构成统计。
3. **同 provider 多赛道会撞 429**。同时出发是产品约束，不在赛道层做串行化。

## 界面预览

结果页 — 6 条赛道同时出发，3 条已完成、2 条进行中、1 条失败：

![结果页（深色）](./mockups/shots/arena-dark.png)

![结果页（浅色）](./mockups/shots/arena-light.png)

新建 Run — 三联动下拉（provider → model → 思考强度），限时留空即不限：

![新建 Run（深色）](./mockups/shots/newrun-dark.png)

![新建 Run（浅色）](./mockups/shots/newrun-light.png)

> 上图是用 `mockups/*.py` 渲染的设计稿，不是实现后的截图。

## 目录结构（规划）

```
dsh-ai-arena/
├─ package.json            # dsh.bundle.patch + dsh.client
├─ cordis.patch.yml        # Host / Client 两条 insert
├─ index.js                # Host 半身 apply()
├─ client.js               # 浏览器半身（侧栏入口 + 全屏页）
├─ src/
│  ├─ catalog.js           # 包装 modelController.catalog()
│  ├─ preflight.js         # 提交前逐赛道校验
│  ├─ workspace.js         # 建目录树、任务分发、digest、产物收集
│  ├─ runner.js            # run 生命周期
│  ├─ execute.js           # 单赛道：create → followup → whenIdle
│  ├─ ledger.js            # usage 投影 + 实时帧
│  ├─ pricing.js           # 价格表
│  ├─ report.js            # report.md / summary.csv
│  └─ routes.js            # /api/dsh-ai-arena/*
├─ presets/arena-runner.patch.yml
├─ locale/  icon.svg  docs/
└─ tests/
```

## 开发状态

| 阶段 | 内容 | 状态 |
|---|---|---|
| 设计 | 可行性验证、架构、UI 稿 | 完成 |
| P0 | bundle 骨架、可安装、catalog 下拉可用 | 未开始 |
| P1 | 任务分发 + 2 条赛道跑通 | 未开始 |
| P2 | 全屏页 + 4 张图 | 未开始 |
| P3 | 导出 + 端点自助注册 | 未开始 |
| P4 | 价格表编辑、历史对比 | 未开始 |

## 运行要求

- DeepSeek Harness `0.3.0-rc.3` 或兼容版本
- Windows / macOS / Linux（本轮开发在 Windows 上验证）

## 许可

待定。
