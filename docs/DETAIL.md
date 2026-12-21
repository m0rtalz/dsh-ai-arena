# AI Arena

在同一 preset、同一工具集、同一任务下让多个模型同时跑，然后并列查看每条赛道的思考过程、产出与消耗。

## 它做什么

点侧栏的 Arena 图标，进入全屏页。点「新建 Run」：

1. 填任务提示词，可附带文件（会按赛道各复制一份）
2. 选基准目录（会在其下建 `arena-run-<时间戳>/`）
3. 限时留空即不限时
4. 勾选参与对比的模型 —— 选项直接来自 DSH 已接入的模型目录
5. 开始对比，所有赛道同时出发

每条赛道是一个**普通会话**，在侧栏可以点开，看到完整的 reasoning 块、每次工具调用、流式输出。

## 为什么用普通会话而不是子代理

| | 普通会话 | 子代理 |
|---|---|---|
| 侧栏位置 | 和日常对话平级 | 折叠在父会话下，要点两层 |
| 思考过程 | 标准界面完整渲染 | 需专门打开轨迹视图 |
| 计量 | 会话日志就是账本 | token 散在父子 session，要归并 |
| 并发上限 | 无 | 受 `SubagentCapacity`（默认 8）限制 |

其中「计量同源」最关键：界面上的数字直接从会话日志折叠，不跨 session 求和，所以「实时值与终值差额为 0」这条校验才有意义。

## 目录结构

```
<基准目录>/arena-run-<runId>/
├─ run.json            # 任务、赛道快照、限时配置
├─ report.md           # 汇总报告
├─ summary.csv         # 表格导出
├─ task/               # 分发源（只读）
│  ├─ prompt.md
│  └─ files/
├─ .baseline/          # diff 基线，放在 workspace 外
└─ tracks/
   └─ 01-<provider>-<model>/
      ├─ task/         # 该赛道专属副本
      ├─ workspace/    # agent cwd
      ├─ final.md
      ├─ diff.patch
      ├─ files.json
      ├─ metrics.json
      └─ prompt-audit.json
```

## 已知限制

- **「同一提示词」只到 preset 级**：工具 schema 与 section 相同，但各 adapter 会各自声明 `systemPromptUpdate`，不同厂商最终 system prompt 字节不完全一致。插件记录实际下发的 section 与工具清单供审计，不宣称 100% 相同。
- **成本是估算**：DSH 没有通用计价服务，价格表是社区参考价。缺失价格的模型显示「—」，不用 0 代替。
- **同 provider 多赛道会撞 429**：同时出发是实验条件，为规避限流而串行化会让对照失效，所以只在请求层按 provider 退避。
- **不做排名**：只并列展示，谁更好要结合任务目标自己判断。

## 配置

`cordis.patch.yml` 里可调：

```yaml
- id: ai-arena
  name: 'dsh-ai-arena'
  config:
    pricingEnabled: true       # false 则只展示 token 不折算成本
    perTrackTimeoutMs: null    # null = 不限时
```

## 许可

MIT
