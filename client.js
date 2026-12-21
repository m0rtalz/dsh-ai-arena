// dsh-ai-arena — browser half.
//
// Contributes two things to the web shell:
//   1. a sidebar panel entry (`sidebar.panellist`, id `ai-arena`);
//   2. the full-screen arena page (`main`, key `ai-arena`) it opens.
//
// Data comes from the plugin's own same-origin `/api/dsh-ai-arena/*` routes,
// because the host process serves them on every kernel line this plugin
// targets. Colours come from `--dsw-alias-*` tokens so the page survives a
// scheme switch.
//
// Generated as a plain ModuleLoader bundle: the only runtime dependency is the
// `react` the shell already provides.

window.__ModuleLoader__.load({
  id: 'dsh-ai-arena',
  factory(require) {
    const module = { exports: {} };
    const exports = module.exports;
    const React = require('react');
    const { createElement: h, useState, useEffect, useMemo, useRef, useCallback } = React;
    const { Fragment } = React;

    const NS = 'arena';
    const API = '/api/dsh-ai-arena';

    // Navigation service captured at activation; the page uses it to open a
    // track's session. Held here because the slot component is registered once
    // and must read the current value on every press.
    let uiWorkspaceRef = null;

    // ───────────────────────────────────────────── i18n
    const DICT = {
      zh: {
        nav: 'AI Arena',
        title: 'AI Arena',
        subtitle: '同一 preset · 同一工具集 · 只换模型',
        newRun: '新建 Run',
        exportReport: '导出报告',
        total: '合计',
        totalTokens: '总 token',
        wall: '墙钟',
        status: '状态',
        completed: '已完成',
        running: '运行中',
        failed: '失败',
        pending: '待运行',
        timeout: '超时',
        cancelled: '已取消',
        skipped: '已跳过',
        taskPackage: '任务包',
        env: '环境',
        preset: 'preset',
        toolsNoDelegate: '无委派能力',
        noLimit: '限时 不限',
        sessionsInWorkspace: '个会话已归入 workspace',
        cumulativeOutput: '累计输出 token',
        tokenComposition: 'token 构成',
        timeline: '时间线',
        allStart: '同时出发',
        startAll: '开始对比',
        cancel: '取消',
        promptLabel: '任务提示词',
        promptHint: '文本与文件都会按赛道各复制一份',
        filesLabel: '附带文件',
        filesHint: '拖入 / 选择文件 / 选择整个目录',
        filesCount: '共',
        filesCountTail: '个文件 · 提交后复制到每条赛道的 task/files/',
        baseDir: '基准目录',
        willCreate: '将在其下创建',
        choose: '选择',
        limitLabel: '限时（留空不限）',
        minutes: '分钟',
        tracks: '赛道',
        tracksHint: 'provider · model · 思考强度，选项来自 DSH 已接入的模型目录',
        noEfforts: '无思考档位',
        effortPrefix: '思考 ',
        selected: '已选',
        selectedTail: '条赛道 · 全部同时出发',
        starting: '正在创建…',
        errNoBaseDir: '请先填写基准目录',
        errNoPrompt: '请先填写任务提示词',
        errNoTracks: '至少勾选一条赛道',
        errTimeout: '请求超时，未收到服务端响应',
        openSession: '打开会话',
        noRuns: '还没有 Run。点「新建 Run」开始第一次对比。',
        loading: '加载中…',
        loadFailed: '无法连接插件后端',
        retry: '重试',
        axisStep: 'step',
        axisElapsed: '已用时间',
        artifacts: '产物',
        diff: 'Diff',
        finalAnswer: '最终回答',
        events: '事件流',
        current: '当前',
        waiting: '等待并发空位',
        modelGone: '模型已不可用',
        providerFailed: '列表失败',
        attach_perfect: '副本 digest 一致',
        provider: 'provider',
        model: 'model',
        tipTitle: '第 {turn} 轮 · 第 {step} 步（共 {total} 步）',
        tipCum: '累计',
        tipReasoning: '推理',
        tipSum: '合计',
        tipSteps: '步数',
        tipDur: '耗时',
        tipStart: '开始',
        tipEnd: '结束',
        stepsUnit: '步',
        tokenConsumed: '消耗 token',
        openWorkspace: '打开工作区',
        openWorkspaceFailed: '无法打开工作区',
        zoomHint: 'Ctrl+滚轮缩放',
        compHint: '消耗构成',
        noTokenData: '暂无 token 数据',
        tokenUsageLabel: 'Token 用量',
        cacheHit: '缓存命中',
        cat_system: '系统提示词',
        cat_tools: '工具定义',
        cat_user: '用户消息',
        cat_inject: '注入内容',
        cat_skill: '技能注入',
        cat_toolCalls: '工具调用',
        cat_thinking: '模型思考',
        cat_answers: '模型回复',
      },
      en: {
        nav: 'AI Arena',
        title: 'AI Arena',
        subtitle: 'Same preset · same toolset · only the model changes',
        newRun: 'New run',
        exportReport: 'Export report',
        total: 'Total',
        totalTokens: 'Tokens',
        wall: 'Wall clock',
        status: 'Status',
        completed: 'Completed',
        running: 'Running',
        failed: 'Failed',
        pending: 'Pending',
        timeout: 'Timed out',
        cancelled: 'Cancelled',
        skipped: 'Skipped',
        taskPackage: 'Task package',
        env: 'Environment',
        preset: 'preset',
        toolsNoDelegate: 'no delegation',
        noLimit: 'No time limit',
        sessionsInWorkspace: 'sessions grouped in a workspace',
        cumulativeOutput: 'Cumulative output tokens',
        tokenComposition: 'Token composition',
        timeline: 'Timeline',
        allStart: 'All start together',
        startAll: 'Start comparison',
        cancel: 'Cancel',
        promptLabel: 'Task prompt',
        promptHint: 'Text and files are copied per track',
        filesLabel: 'Attachments',
        filesHint: 'Drop / choose files / choose a folder',
        filesCount: '',
        filesCountTail: 'files · copied into each track',
        baseDir: 'Base directory',
        willCreate: 'Creates inside it:',
        choose: 'Choose',
        limitLabel: 'Time limit (blank = none)',
        minutes: 'min',
        tracks: 'Tracks',
        tracksHint: 'provider · model · reasoning effort, read from the DSH model catalog',
        noEfforts: 'no efforts',
        effortPrefix: 'Effort ',
        selected: 'Selected',
        selectedTail: 'tracks · all start together',
        starting: 'Creating…',
        errNoBaseDir: 'Fill in a base directory first',
        errNoPrompt: 'Fill in a task prompt first',
        errNoTracks: 'Pick at least one track',
        errTimeout: 'Request timed out with no server response',
        openSession: 'Open session',
        noRuns: 'No runs yet. Use "New run" to start the first comparison.',
        loading: 'Loading…',
        loadFailed: 'Cannot reach the plugin backend',
        retry: 'Retry',
        axisStep: 'step',
        axisElapsed: 'elapsed',
        artifacts: 'Artifacts',
        diff: 'Diff',
        finalAnswer: 'Final answer',
        events: 'Events',
        current: 'Showing',
        waiting: 'Waiting for a slot',
        modelGone: 'Model unavailable',
        providerFailed: 'listing failed',
        attach_perfect: 'copies match',
        provider: 'provider',
        model: 'model',
        tipTitle: 'Turn {turn} · step {step} of {total}',
        tipCum: 'cum',
        tipReasoning: 'reasoning',
        tipSum: 'total',
        tipSteps: 'steps',
        tipDur: 'duration',
        tipStart: 'start',
        tipEnd: 'end',
        stepsUnit: 'steps',
        tokenConsumed: 'tokens used',
        openWorkspace: 'Open workspace',
        openWorkspaceFailed: 'Could not open workspace',
        zoomHint: 'Ctrl+wheel to zoom',
        compHint: 'what tokens were spent on',
        noTokenData: 'No token data yet',
        tokenUsageLabel: 'Token usage',
        cacheHit: 'Cache hit',
        cat_system: 'System prompt',
        cat_tools: 'Tool definitions',
        cat_user: 'User messages',
        cat_inject: 'Injected context',
        cat_skill: 'Skill injection',
        cat_toolCalls: 'Tool calls',
        cat_thinking: 'Model thinking',
        cat_answers: 'Model answers',
      },
    };

    // ───────────────────────────────────────────── theme
    const CSS = `
      .arena-root{display:flex;flex-direction:column;height:100%;min-height:0;
        background:var(--dsw-alias-bg-base,#18181b);color:var(--dsw-alias-text-primary,#ededf0);
        font:13px/1.5 "Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif}
      .arena-hdr{display:flex;align-items:center;gap:12px;height:52px;flex:0 0 52px;
        padding:0 18px;border-bottom:1px solid var(--dsw-alias-border-subtle,#2d2d33)}
      .arena-hdr h1{font-size:14.5px;font-weight:600;margin:0}
      .arena-hdr .sub{color:var(--dsw-alias-text-tertiary,#6e6e78);font-size:12px}
      .arena-spacer{flex:1}
      .arena-btn{height:30px;padding:0 12px;border-radius:7px;font-size:12.5px;font-weight:500;
        border:1px solid var(--dsw-alias-border-default,#3a3a41);
        background:var(--dsw-alias-bg-raised,#202024);color:inherit;
        display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}
      .arena-btn:hover{background:var(--dsw-alias-bg-overlay,#27272c)}
      .arena-btn.primary{background:var(--dsw-alias-accent,#5e98f6);border-color:transparent;color:#fff}
      .arena-btn.primary:hover{filter:brightness(1.08)}
      .arena-btn:disabled{opacity:.5;cursor:default}
      .arena-body{flex:1;display:flex;min-height:0}
      .arena-sum{width:214px;flex:0 0 214px;padding:16px 15px;overflow:auto;
        border-right:1px solid var(--dsw-alias-border-subtle,#2d2d33)}
      .arena-lab{font-size:10.5px;font-weight:600;letter-spacing:.5px;text-transform:uppercase;
        color:var(--dsw-alias-text-tertiary,#6e6e78);margin:0 0 10px}
      .arena-kpi{margin-bottom:12px}
      .arena-kpi .v{font-size:19.5px;font-weight:600;letter-spacing:-.2px;font-variant-numeric:tabular-nums}
      .arena-kpi .l{font-size:11.5px;color:var(--dsw-alias-text-secondary,#a1a1aa)}
      .arena-kpi .l small{color:var(--dsw-alias-text-tertiary,#6e6e78)}
      .arena-sep{height:1px;background:var(--dsw-alias-border-subtle,#2d2d33);margin:14px 0}
      .arena-srow{display:flex;align-items:center;gap:8px;padding:3px 0;font-size:12.5px;
        color:var(--dsw-alias-text-secondary,#a1a1aa)}
      .arena-srow .n{margin-left:auto;font-variant-numeric:tabular-nums}
      .arena-dot{width:7px;height:7px;border-radius:50%;flex:0 0 7px}
      .arena-box{background:var(--dsw-alias-bg-raised,#202024);border:1px solid var(--dsw-alias-border-subtle,#2d2d33);
        border-radius:9px;padding:11px;font-size:11.5px}
      .arena-filerow{display:flex;align-items:center;gap:6px;padding:2px 0;
        color:var(--dsw-alias-text-tertiary,#6e6e78);font-family:Consolas,monospace}
      .arena-filerow .sz{margin-left:auto}
      .arena-main{flex:1;min-width:0;display:flex;flex-direction:column;overflow:hidden}
      .arena-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(258px,1fr));
        gap:10px;padding:16px 18px 0}
      .arena-card{background:var(--dsw-alias-bg-raised,#202024);
        border:1px solid var(--dsw-alias-border-subtle,#2d2d33);border-radius:11px;
        padding:12px 13px 12px 16px;position:relative;overflow:hidden}
      .arena-card.live{border-color:var(--dsw-alias-accent,#5e98f6)}
      .arena-card .strip{position:absolute;left:0;top:0;bottom:0;width:3.5px}
      .arena-card .top{display:flex;align-items:flex-start;gap:8px}
      .arena-card .mn{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;
        text-overflow:ellipsis;flex:1;min-width:0}
      .arena-badge{font-size:10px;font-weight:600;padding:2px 8px;border-radius:20px;white-space:nowrap;flex:0 0 auto}
      .arena-meta{font-size:11px;color:var(--dsw-alias-text-tertiary,#6e6e78);margin:3px 0 10px;
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .arena-nums{display:flex;align-items:baseline;gap:6px;margin-bottom:9px}
      .arena-nums .big{font-size:17.5px;font-weight:600;letter-spacing:-.3px;
        font-variant-numeric:tabular-nums}
      .arena-nums .u{font-size:11px;color:var(--dsw-alias-text-tertiary,#6e6e78)}
      .arena-bar{height:3px;border-radius:2px;display:flex;overflow:hidden;margin-bottom:9px;
        background:var(--dsw-alias-bg-overlay,#27272c)}
      .arena-bar i{display:block;height:100%}
      .arena-mini{display:flex;gap:14px;font-size:11px;color:var(--dsw-alias-text-tertiary,#6e6e78);
        font-variant-numeric:tabular-nums;flex-wrap:wrap}
      .arena-mini b{font-weight:500;color:var(--dsw-alias-text-secondary,#a1a1aa)}
      .arena-linkbtn{
        margin-left:auto;font:inherit;font-size:11px;padding:1px 7px;border-radius:5px;
        background:var(--dsw-alias-bg-overlay,#27272c);
        border:1px solid var(--dsw-alias-border-default,#3a3a41);
        color:var(--dsw-alias-accent,#5e98f6);cursor:pointer;white-space:nowrap}
      .arena-linkbtn:hover{background:var(--dsw-alias-accent-soft,#263a60);color:inherit}
      .arena-charts{flex:1;min-height:0;display:grid;gap:10px;padding:14px 18px;overflow:auto;
        grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}
      .arena-charts-3{grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(230px,auto)}
      .arena-panel{background:var(--dsw-alias-bg-raised,#202024);
        border:1px solid var(--dsw-alias-border-subtle,#2d2d33);border-radius:11px;
        padding:11px 13px;display:flex;flex-direction:column;min-height:190px}
      .arena-panel h3{font-size:11.5px;font-weight:600;margin:0 0 8px;
        color:var(--dsw-alias-text-secondary,#a1a1aa);display:flex;gap:8px;align-items:baseline}
      .arena-panel h3 .hint{font-weight:400;font-size:10.5px;
        color:var(--dsw-alias-text-tertiary,#6e6e78);margin-left:auto}
      .arena-chart{position:relative;flex:1;min-height:0;display:flex}
      .arena-chart > svg{display:block;width:100%;height:100%}
      .arena-gutter{flex:0 0 auto;overflow:hidden}
      .arena-chart-scroll{flex:1;min-width:0;overflow-x:auto;overflow-y:hidden}
      .arena-zoomhint{position:absolute;right:8px;top:-2px;font-size:9.5px;
        color:var(--dsw-alias-text-tertiary,#6e6e78);pointer-events:none}
      .arena-comp-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}
      .arena-comp-main{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
      .arena-donut{position:relative;flex:0 0 auto}
      .arena-donut svg{display:block}
      .arena-donut-center{position:absolute;inset:0;display:flex;flex-direction:column;
        align-items:center;justify-content:center;pointer-events:none;text-align:center}
      .arena-donut-center .dv{font-size:15px;font-weight:600;letter-spacing:-.2px;
        font-variant-numeric:tabular-nums;line-height:1.2}
      .arena-donut-center .dl{font-size:9.5px;color:var(--dsw-alias-text-tertiary,#6e6e78);margin-top:2px}
      .arena-cats{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));
        gap:6px 18px;flex:1;min-width:0}
      .arena-cat{display:flex;align-items:flex-start;gap:8px;padding:3px 4px;border-radius:6px;cursor:default}
      .arena-cat:hover{background:var(--dsw-alias-bg-overlay,#27272c)}
      .arena-cat .sw{width:8px;height:8px;border-radius:2px;margin-top:4px;flex:0 0 8px}
      .arena-cat .body{display:flex;flex-direction:column;min-width:0;flex:1}
      .arena-cat .row1{display:flex;align-items:baseline;gap:6px}
      .arena-cat .nm{font-size:11px;color:var(--dsw-alias-text-secondary,#a1a1aa);white-space:nowrap}
      .arena-cat .pct{margin-left:auto;font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums}
      .arena-cat .val{font-size:10px;color:var(--dsw-alias-text-tertiary,#6e6e78);font-variant-numeric:tabular-nums}
      .arena-tabs{display:flex;flex-wrap:wrap;gap:4px}
      .arena-tab{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:6px;
        font:inherit;font-size:11px;border:1px solid var(--dsw-alias-border-subtle,#2d2d33);
        background:transparent;color:var(--dsw-alias-text-tertiary,#6e6e78);cursor:pointer;max-width:220px}
      .arena-tab .sw{width:7px;height:7px;border-radius:2px;flex:0 0 7px}
      .arena-tab .tname{white-space:normal;word-break:break-word;line-height:1.35;text-align:left}
      .arena-tab.on{background:var(--dsw-alias-bg-overlay,#27272c);color:var(--dsw-alias-text-primary,#ededf0);
        border-color:var(--dsw-alias-border-default,#3a3a41)}
      .arena-cachehit{margin-left:auto;font-size:10.5px;color:var(--dsw-alias-text-tertiary,#6e6e78);
        font-variant-numeric:tabular-nums;white-space:nowrap}
      .arena-strip-scroll{margin-top:8px;padding-top:4px;border-top:1px solid var(--dsw-alias-border-subtle,#2d2d33)}
      .arena-empty-mini{display:flex;align-items:center;justify-content:center;flex:1;
        color:var(--dsw-alias-text-tertiary,#6e6e78);font-size:11.5px;min-height:120px}
      .arena-openbtn{margin-left:auto;font:inherit;font-size:11px;padding:1px 7px;border-radius:5px;
        background:var(--dsw-alias-bg-overlay,#27272c);
        border:1px solid var(--dsw-alias-border-default,#3a3a41);
        color:var(--dsw-alias-text-secondary,#a1a1aa);cursor:pointer;white-space:nowrap}
      .arena-openbtn:hover{color:var(--dsw-alias-accent,#5e98f6);
        border-color:var(--dsw-alias-accent,#5e98f6)}
      .arena-tip{position:absolute;z-index:8;pointer-events:none;min-width:120px;max-width:340px;
        background:var(--dsw-alias-bg-overlay,#27272c);
        border:1px solid var(--dsw-alias-border-default,#3a3a41);border-radius:8px;
        padding:7px 10px;font-size:11px;line-height:1.65;
        box-shadow:0 6px 22px rgba(0,0,0,.38);color:var(--dsw-alias-text-primary,#ededf0)}
      .arena-tip .tt{font-weight:600;margin-bottom:2px;white-space:nowrap}
      .arena-tip .tl{display:flex;align-items:center;gap:6px;white-space:nowrap}
      .arena-tip .tl .dot{width:7px;height:7px;border-radius:50%;flex:0 0 7px}
      .arena-tip .tl .nm{color:var(--dsw-alias-text-secondary,#a1a1aa);margin-right:2px}
      .arena-tip .tl .kv{font-variant-numeric:tabular-nums}
      .arena-tip .tl .k{color:var(--dsw-alias-text-tertiary,#6e6e78)}
      .arena-tip .tl .v{font-variant-numeric:tabular-nums}
      .arena-legend{display:flex;flex-wrap:wrap;gap:10px;font-size:10.5px;margin-top:6px;
        color:var(--dsw-alias-text-tertiary,#6e6e78)}
      .arena-legend span{display:inline-flex;align-items:center;gap:4px}
      .arena-legend i{width:7px;height:7px;border-radius:2px;display:block}
      .arena-empty{display:flex;align-items:center;justify-content:center;flex:1;
        color:var(--dsw-alias-text-tertiary,#6e6e78);font-size:13px;padding:40px;text-align:center}
      .arena-err{color:var(--dsw-alias-danger,#da6c6c)}
      .arena-notice{margin:8px 18px 0;padding:7px 11px;border-radius:8px;font-size:11.5px;
        color:var(--dsw-alias-danger,#da6c6c);
        background:color-mix(in srgb,var(--dsw-alias-danger,#da6c6c) 12%,transparent);
        border:1px solid color-mix(in srgb,var(--dsw-alias-danger,#da6c6c) 32%,transparent)}
      .arena-ovl{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;
        align-items:center;justify-content:center;z-index:60;padding:24px}
      .arena-modal{background:var(--dsw-alias-bg-base,#18181b);border-radius:14px;
        border:1px solid var(--dsw-alias-border-default,#3a3a41);width:720px;max-width:100%;
        max-height:100%;display:flex;flex-direction:column;overflow:hidden}
      .arena-modal h2{font-size:15px;font-weight:600;margin:0;padding:20px 20px 0}
      .arena-modal .hint{font-size:11.5px;color:var(--dsw-alias-text-tertiary,#6e6e78);
        padding:4px 20px 14px;border-bottom:1px solid var(--dsw-alias-border-subtle,#2d2d33)}
      .arena-form{padding:16px 20px;overflow:auto;flex:1;min-height:0}
      .arena-field{margin-bottom:16px}
      .arena-field > label{display:block;font-size:11.5px;font-weight:600;margin-bottom:7px;
        color:var(--dsw-alias-text-secondary,#a1a1aa)}
      .arena-field > label .h{font-weight:400;color:var(--dsw-alias-text-tertiary,#6e6e78);margin-left:8px}
      .arena-input,.arena-ta{width:100%;box-sizing:border-box;border-radius:9px;padding:10px 12px;
        background:var(--dsw-alias-bg-raised,#202024);color:inherit;font:inherit;
        border:1px solid var(--dsw-alias-border-default,#3a3a41);outline:none;resize:vertical}
      .arena-ta{min-height:90px;line-height:1.55}
      .arena-input:focus,.arena-ta:focus{border-color:var(--dsw-alias-accent,#5e98f6)}
      .arena-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}
      .arena-hint{font-size:10.5px;color:var(--dsw-alias-text-tertiary,#6e6e78);margin-top:5px}
      .arena-track{display:flex;align-items:center;gap:9px;padding:9px 11px;border-radius:8px;
        background:var(--dsw-alias-bg-raised,#202024);
        border:1px solid var(--dsw-alias-border-subtle,#2d2d33);margin-bottom:6px}
      .arena-track.off{background:transparent;opacity:.78}
      .arena-track input[type=checkbox]{width:15px;height:15px;accent-color:var(--dsw-alias-accent,#5e98f6);
        margin:0;flex:0 0 auto;cursor:pointer}
      .arena-chip{font-size:11px;padding:2px 8px;border-radius:5px;white-space:nowrap;
        background:var(--dsw-alias-bg-overlay,#27272c);color:var(--dsw-alias-text-secondary,#a1a1aa)}
      .arena-tname{font-size:12px;flex:1;min-width:0;white-space:nowrap;overflow:hidden;
        text-overflow:ellipsis}
      .arena-sel{font-size:11px;padding:4px 8px;border-radius:6px;background:var(--dsw-alias-bg-overlay,#27272c);
        border:1px solid var(--dsw-alias-border-default,#3a3a41);color:inherit;outline:none;cursor:pointer}
      .arena-modal-foot{display:flex;align-items:center;gap:10px;padding:12px 20px;
        border-top:1px solid var(--dsw-alias-border-subtle,#2d2d33)}
      .arena-modal-foot .info{font-size:11.5px;color:var(--dsw-alias-text-tertiary,#6e6e78)}
      .arena-toggle{display:flex;align-items:center;gap:6px;padding:7px 11px;border-radius:7px;
        cursor:pointer;font-size:12px;color:var(--dsw-alias-text-secondary,#a1a1aa)}
      .arena-toggle:hover{background:var(--dsw-alias-bg-overlay,#27272c)}
      .arena-toggle.on{color:var(--dsw-alias-text-primary,#ededf0);
        background:var(--dsw-alias-bg-overlay,#27272c)}
    `;

    // ───────────────────────────────────────────── helpers
    const STATUS_TONE = {
      completed: 'ok',
      running: 'accent',
      failed: 'err',
      timeout: 'warn',
      cancelled: 'warn',
      skipped: 'muted',
      pending: 'muted',
    };

    function toneColor(t, tone) {
      const map = {
        ok: 'var(--dsw-alias-success,#4abf85)',
        accent: 'var(--dsw-alias-accent,#5e98f6)',
        err: 'var(--dsw-alias-danger,#da6c6c)',
        warn: 'var(--dsw-alias-warning,#dea54a)',
        muted: 'var(--dsw-alias-text-tertiary,#6e6e78)',
      };
      if (!tone) return map.muted;
      void t;
      return map[tone] ?? map.muted;
    }

    function fmtK(n) {
      if (n === null || n === undefined) return '—';
      return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
    }

    function fmtMs(ms) {
      if (!ms || ms < 0) return '—';
      const s = Math.round(ms / 1000);
      const m = Math.floor(s / 60);
      return m > 0 ? `${m}m${String(s % 60).padStart(2, '0')}s` : `${s}s`;
    }

    function fmtBytes(n) {
      if (!n) return '0 B';
      if (n < 1024) return `${n} B`;
      if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
      return `${(n / 1024 / 1024).toFixed(1)} MB`;
    }

    function newRunIdPreview() {
      const d = new Date();
      const p = (x) => String(x).padStart(2, '0');
      return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(
        d.getMinutes(),
      )}${p(d.getSeconds())}`;
    }

    /**
     * Pick a "nice" axis maximum and step for a set of values.
     *
     * Hardcoded maxima were wrong in both directions: a 27-token run sat on a
     * 3k axis, and a 0.0001 cost sat on an axis labelled in dollars to three
     * decimals. This walks 1/2/5 x 10^n and returns the smallest step that
     * covers the data in at most `ticks` intervals, so every chart adapts to
     * whatever it is actually showing.
     */
    function niceScale(maxValue, ticks = 4) {
      const safe = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 1;
      const rough = safe / ticks;
      const mag = Math.pow(10, Math.floor(Math.log10(rough)));
      const norm = rough / mag;
      const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
      const top = Math.ceil(safe / step) * step;
      return { step, top: top === 0 ? step : top, ticks: Math.round(top / step) };
    }

    /** Format an axis value compactly, with sub-unit precision when needed. */
    function fmtAxis(v, unit = '') {
      if (v === 0) return '0';
      const abs = Math.abs(v);
      if (unit === '$') {
        if (abs >= 1) return `$${v.toFixed(2)}`;
        if (abs >= 0.01) return `$${v.toFixed(3)}`;
        return `$${v.toFixed(4)}`;
      }
      if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
      if (abs >= 1000) return `${(v / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
      if (abs >= 1) return String(Math.round(v));
      return v.toFixed(2);
    }

    /**
     * Short label for a bar or axis tick.
     *
     * Charts label per-model, never per-provider: two tracks can share a
     * provider (two TRAE models, two DeepSeek routes), and a provider label
     * then renders twice with no way to tell them apart.
     *
     * Truncation keeps the tail, not the head. Model names in one run usually
     * share a prefix (`DeepSeek V4.1 Flash-1214`, `DeepSeek V4.1 Flash-0915`),
     * so a head-first cut produces identical labels; the distinguishing part is
     * at the end.
     */
    function shortLabel(name, maxChars = 10) {
      const s = String(name ?? '').trim();
      if (!s) return '—';
      if (s.length <= maxChars) return s;

      // Drop trailing version segments before shortening: `Seed-Code · v0.12 ·
      // v0.06` should read as `Seed-Code`, not as a roll of numbers.
      const stripped = s
        .replace(/[\s·/]+[vV]?[\d][\d.]*\s*$/g, '')
        .replace(/[\s·/]+[vV]?[\d][\d.]*$/g, '')
        .trim();
      const base = stripped.length >= 3 ? stripped : s;
      if (base.length <= maxChars) return base;

      // Prefer the last identifying segment (`Flash-1214`) when it fits, since
      // sibling models often share a prefix.
      const parts = base.split(/[\s·/]+/).filter(Boolean);
      if (parts.length > 1) {
        const tail = parts[parts.length - 1];
        if (tail.length <= maxChars) {
          const room = maxChars - tail.length - 2;
          if (room >= 2) return `${base.slice(0, room)}…${tail}`;
          return tail.slice(0, maxChars);
        }
      }

      const keep = Math.max(1, maxChars - 1);
      const tailChars = Math.min(Math.floor(keep / 3), 4);
      const headChars = keep - tailChars;
      return `${base.slice(0, headChars)}…${base.slice(-tailChars)}`;
    }

    /** Human-readable elapsed time for an axis tick. */
    function fmtAxisTime(ms) {
      const s = Math.round(ms / 1000);
      if (s < 60) return `${s}s`;
      const m = Math.floor(s / 60);
      const rest = s % 60;
      return rest === 0 ? `${m}m` : `${m}m${String(rest).padStart(2, '0')}`;
    }

    async function api(path, options) {
      const res = await fetch(`${API}${path}`, {
        headers: { 'content-type': 'application/json' },
        ...options,
      });
      if (!res.ok) {
        let detail = null;
        try {
          detail = await res.json();
        } catch {
          /* non-json error body */
        }
        const err = new Error(detail?.error ?? `HTTP ${res.status}`);
        err.details = detail?.details;
        throw err;
      }
      return res.json();
    }

    // ───────────────────────────────────────────── icons
    function ArenaGlyph({ size = 19, color = 'currentColor' }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 20 20',
          fill: 'none',
          stroke: color,
          strokeWidth: 1.6,
          'aria-hidden': 'true',
        },
        h('path', { d: 'M4.2 13.2a6.6 6.6 0 0111.6 0', strokeLinecap: 'round' }),
        h('path', { d: 'M15.8 6.8a6.6 6.6 0 01-11.6 0', strokeLinecap: 'round' }),
        h('circle', { cx: 10, cy: 10, r: 1.7, fill: color, stroke: 'none' }),
      );
    }

    function PlusGlyph({ size = 11, color = 'currentColor' }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 14 14', fill: 'none', stroke: color, strokeWidth: 1.9 },
        h('path', { d: 'M7 3v8M3 7h8', strokeLinecap: 'round' }),
      );
    }

    function DownloadGlyph({ size = 13, color = 'currentColor' }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 14 14', fill: 'none', stroke: color, strokeWidth: 1.6 },
        h('path', {
          d: 'M7 2v6M4.5 6L7 8.5L9.5 6M2.5 11h9',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      );
    }

    function FileGlyph({ size = 11, color = 'currentColor' }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', fill: 'none', stroke: color, strokeWidth: 1.3 },
        h('path', { d: 'M2.5 1.8h4L9 4.3v6H2.5z' }),
      );
    }

    function CheckGlyph({ size = 11, color = 'currentColor' }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', fill: 'none', stroke: color, strokeWidth: 1.7 },
        h('path', { d: 'M2 6l2.4 2.4L10 3', strokeLinecap: 'round', strokeLinejoin: 'round' }),
      );
    }

    function CloseGlyph({ size = 10, color = 'currentColor' }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 12 12', fill: 'none', stroke: color, strokeWidth: 1.5 },
        h('path', { d: 'M3 3l6 6M9 3l-6 6', strokeLinecap: 'round' }),
      );
    }

const TRACK_HUES = ['#5e98f6', '#ee8e54', '#76c49c', '#ba86e2', '#e87a9e', '#5ec4ce'];

    function hueFor(i) {
      return TRACK_HUES[i % TRACK_HUES.length];
    }

        // ── chart data helpers ───────────────────────────────────────────

    const CATEGORY_ORDER = ['system', 'tools', 'user', 'inject', 'skill', 'toolCalls', 'thinking', 'answers'];
    const CATEGORY_COLORS = {
      system: '#818cf8',
      tools: '#f59e0b',
      user: '#22c55e',
      inject: '#a855f7',
      skill: '#fb923c',
      toolCalls: '#2dd4bf',
      thinking: '#a78bfa',
      answers: '#f472b6',
    };

    function clampNum(v, lo, hi) {
      return Math.max(lo, Math.min(hi, v));
    }

    /** Smallest 1/2/5 x 10^n step that is >= min. */
    function niceTick(min) {
      const safe = Math.max(1e-9, Number(min) || 1);
      const p = Math.pow(10, Math.floor(Math.log10(safe)));
      const n = safe / p;
      return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
    }

    const TIME_TICKS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600, 7200];

    function niceTimeTick(minSec) {
      for (const v of TIME_TICKS) if (v >= minSec) return v;
      return 14400;
    }

    /** Total tokens a track consumed: prompt + output + cache read + write. */
    function totalTokensOf(track) {
      const u = track?.usage || {};
      return (u.input ?? 0) + (u.output ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0);
    }

    /**
     * Token composition for one track, normalized to a fixed shape.
     *
     * Runs recorded before the composition fold existed fall back to what the
     * plain usage can say: output is split into thinking (reasoning tokens) and
     * answers, and nothing is invented for prompt categories.
     */
    function compositionOf(track) {
      const c = track?.composition;
      if (c && c.total && c.totalTokens > 0) {
        return {
          parts: { ...c.total },
          total: c.totalTokens,
          cacheHitRate: c.cacheHitRate ?? 0,
          steps: Array.isArray(c.steps) ? c.steps : [],
        };
      }
      const u = track?.usage || {};
      const total = totalTokensOf(track);
      const parts = { system: 0, tools: 0, user: 0, inject: 0, skill: 0, toolCalls: 0, thinking: u.reasoning ?? 0, answers: 0 };
      parts.answers = Math.max(0, (u.output ?? 0) - (u.reasoning ?? 0));
      const cacheHitRate = (u.input ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0) > 0
        ? (u.cacheRead ?? 0) / ((u.input ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0))
        : 0;
      return { parts, total, cacheHitRate, steps: [] };
    }

    /** Per-step series for a track, falling back to one synthetic point. */
    function stepsOf(track) {
      const list = Array.isArray(track.steps) ? track.steps : [];
      if (list.length) return list;
      const u = track.usage || {};
      if ((u.output ?? 0) > 0 || (u.input ?? 0) > 0) {
        const ms = track.startedAt && track.endedAt ? track.endedAt - track.startedAt : null;
        return [
          {
            ordinal: 1,
            turn: 1,
            step: 1,
            startedAt: track.startedAt,
            endedAt: track.endedAt,
            ms,
            usage: {
              input: u.input ?? 0,
              output: u.output ?? 0,
              cacheRead: u.cacheRead ?? 0,
              cacheWrite: u.cacheWrite ?? 0,
              reasoning: u.reasoning ?? 0,
            },
            toolCalls: u.toolCalls ?? 0,
            toolErrors: u.toolErrors ?? 0,
          },
        ];
      }
      return [];
    }

    /** Running output total at each step, plus the step's own output. */
    function cumulativeSeries(track) {
      let cumOut = 0;
      return stepsOf(track).map((s) => {
        const out = s.usage?.output ?? 0;
        cumOut += out;
        return {
          ordinal: s.ordinal,
          turn: s.turn,
          step: s.step,
          ms: s.ms,
          out,
          cumOut,
        };
      });
    }

    function fmtDur(ms) {
      if (ms === null || ms === undefined) return '—';
      if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
      if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
      const m = Math.floor(ms / 60000);
      const s = Math.round((ms % 60000) / 1000);
      return `${m}m${String(s).padStart(2, '0')}s`;
    }

    /**
     * Tooltip title: "第 11 轮 · 第 67 步（共 82 步）".
     *
     * `total` is the highest step number reached in that same turn, which is
     * what the reader is counting along — not the run's total step count,
     * which would include other turns.
     */
    function tipTitle(t, turn, step, total) {
      return t('tipTitle')
        .replace('{turn}', String(turn))
        .replace('{step}', String(step))
        .replace('{total}', String(total));
    }

    /** Highest step number in one turn, from a list of {turn, step} points. */
    function turnMaxStep(pts, turn) {
      let m = 0;
      for (const p of pts) if (p.turn === turn && p.step > m) m = p.step;
      return m;
    }

    /** Place a tooltip beside the pointer, flipping when near an edge. */
    function tipStyle(tip) {
      const flipX = tip.x > (tip.cw ?? 0) * 0.58;
      const flipY = tip.y > (tip.ch ?? 0) * 0.55;
      return {
        left: tip.x,
        top: tip.y,
        transform: `translate(${flipX ? 'calc(-100% - 14px)' : '14px'}, ${
          flipY ? 'calc(-100% - 14px)' : '14px'
        })`,
      };
    }

    function pointerPos(e, wrapRef) {
      const r = wrapRef.current ? wrapRef.current.getBoundingClientRect() : null;
      return {
        x: e.clientX - (r ? r.left : 0),
        y: e.clientY - (r ? r.top : 0),
        cw: r ? r.width : 0,
        ch: r ? r.height : 0,
      };
    }

    /** Map a pointer event to the SVG's own viewBox coordinates. */
    function svgPoint(svg, clientX, clientY) {
      try {
        const m = svg.getScreenCTM();
        if (!m) return null;
        const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
        return { x: p.x, y: p.y };
      } catch {
        return null;
      }
    }

    /** Ctrl+wheel zoom on an element; calls `factor(direction)` on each notch. */
    function useCtrlWheelZoom(ref, onZoom) {
      useEffect(() => {
        const el = ref.current;
        if (!el || typeof el.addEventListener !== 'function') return undefined;
        const handler = (e) => {
          if (!e.ctrlKey) return;
          e.preventDefault();
          onZoom(e.deltaY < 0 ? 1.2 : 1 / 1.2);
        };
        el.addEventListener('wheel', handler, { passive: false });
        return () => el.removeEventListener('wheel', handler);
      }, [ref, onZoom]);
    }

    /**
     * Observe an element's content width so a short plot can still fill the
     * panel. Fixed pixels-per-step decides how wide the data is; this only
     * says how much empty canvas surrounds it, never rescaling the axis.
     */
    function useElementWidth(ref) {
      const [width, setWidth] = useState(0);
      useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        const measure = () => {
          const w = el.clientWidth;
          if (typeof w === 'number' && w > 0) setWidth(w);
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
      }, [ref]);
      return width;
    }

    /** Split a label into up to `maxLines` wrapped lines. */
    function wrapTextLines(text, maxChars, maxLines = 2) {
      const s = String(text ?? '').trim();
      if (!s) return ['—'];
      const words = s.split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      const push = (v) => {
        if (v) lines.push(v);
      };
      for (const w of words) {
        if (!cur) {
          if (w.length <= maxChars) cur = w;
          else {
            let rest = w;
            while (rest.length > maxChars) {
              push(rest.slice(0, maxChars));
              rest = rest.slice(maxChars);
            }
            cur = rest;
          }
        } else if ((cur + ' ' + w).length <= maxChars) {
          cur += ' ' + w;
        } else {
          push(cur);
          cur = w.length <= maxChars ? w : w.slice(0, maxChars);
        }
      }
      push(cur);
      if (lines.length > maxLines) {
        const kept = lines.slice(0, maxLines);
        const last = kept[maxLines - 1];
        kept[maxLines - 1] = last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
        return kept;
      }
      return lines.length ? lines : ['—'];
    }

    function Tip({ tip }) {
      if (!tip) return null;
      return h(
        'div',
        { className: 'arena-tip', style: tipStyle(tip) },
        tip.title ? h('div', { className: 'tt' }, tip.title) : null,
        (tip.rows || []).map((r, i) =>
          h(
            'div',
            { className: 'tl', key: i },
            r.color ? h('span', { className: 'dot', style: { background: r.color } }) : null,
            h('span', { className: 'kv' }, r.text),
          ),
        ),
      );
    }

    // ───────────────────────────────────────────── charts (hand-rolled SVG)

    /**
     * Cumulative output token trend.
     *
     * X ticks sit at a fixed pixel distance (px per step); the plot scrolls
     * horizontally instead of squeezing more steps into the same width, and
     * Ctrl+wheel zooms the distance. Y scale adapts to the data.
     */
    function TokenTrend({ tracks, t }) {
      const [hover, setHover] = useState(null);
      const [px, setPx] = useState(18);
      const wrapRef = useRef(null);
      const svgRef = useRef(null);
      const scrollRef = useRef(null);
      const availW = useElementWidth(scrollRef);
      useCtrlWheelZoom(wrapRef, (f) => setPx((p) => clampNum(p * f, 5, 120)));

      const series = tracks
        .map((x, i) => ({ track: x, color: hueFor(i), pts: cumulativeSeries(x) }))
        .filter((s) => s.pts.length > 0);

      const H = 200;
      const padL = 48;
      const padR = 18;
      const padT = 10;
      const padB = 46;
      const ih = H - padT - padB;

      const maxOrd = Math.max(...series.map((s) => s.pts[s.pts.length - 1].ordinal), 0) || 1;
      const dataW = padL + maxOrd * px + padR;
      const W = Math.max(dataW, availW || 0);

      const maxCum = Math.max(...series.map((s) => s.pts[s.pts.length - 1].cumOut), 0);
      const scale = niceScale(maxCum, 4);
      const { step, top } = scale;

      const xOf = (ord) => padL + ord * px;
      const yOf = (v) => padT + ih - ih * Math.min(v / top, 1);

      const hitsAt = (k) =>
        series
          .map((s) => ({ color: s.color, track: s.track, pts: s.pts, point: s.pts.find((p) => p.ordinal === k) }))
          .filter((s) => s.point);

      let tip = null;
      if (hover) {
        const hits = hitsAt(hover.k);
        const first = hits[0];
        if (first) {
          tip = {
            ...hover,
            title: tipTitle(t, first.point.turn, first.point.step, turnMaxStep(first.pts, first.point.turn)),
            rows: hits.map((s) => ({
              color: s.color,
              text: `${s.track.modelName ?? s.track.model} · ${t('tipCum')} ${fmtK(s.point.cumOut)} · ${fmtDur(s.point.ms)}`,
            })),
          };
        }
      }

      const yLabels = [];
      for (let i = 0; i <= scale.ticks; i += 1) {
        const y = padT + ih - (ih * i) / scale.ticks;
        yLabels.push(
          h(
            'text',
            {
              key: `yl${i}`,
              x: padL - 8,
              y,
              textAnchor: 'end',
              fontSize: 9,
              fill: 'var(--dsw-alias-text-tertiary,#6e6e78)',
              fontFamily: 'Consolas,monospace',
            },
            fmtAxis(step * i),
          ),
        );
      }

      const children = [];

      for (let i = 0; i <= scale.ticks; i += 1) {
        const y = padT + ih - (ih * i) / scale.ticks;
        if (i > 0) {
          children.push(
            h('line', {
              key: `gy${i}`,
              x1: padL,
              y1: y,
              x2: W - padR,
              y2: y,
              stroke: 'var(--dsw-alias-border-subtle,#2d2d33)',
              strokeDasharray: '3 4',
            }),
          );
        }
      }

      children.push(
        h('line', { key: 'axisY', x1: padL, y1: padT, x2: padL, y2: padT + ih, stroke: 'var(--dsw-alias-border-subtle,#2d2d33)' }),
      );
      children.push(
        h('line', { key: 'axisX', x1: padL, y1: padT + ih, x2: W - padR, y2: padT + ih, stroke: 'var(--dsw-alias-border-subtle,#2d2d33)' }),
      );

      // X ticks: constant pixel distance per step; label every N steps so the
      // labels never collide, regardless of zoom.
      const tickEvery = niceTick(54 / px);
      for (let ord = 0; ord <= maxOrd; ord += tickEvery) {
        const v = Math.round(ord);
        children.push(
          h('line', {
            key: `gx${v}`,
            x1: xOf(ord),
            y1: padT,
            x2: xOf(ord),
            y2: padT + ih,
            stroke: 'var(--dsw-alias-border-subtle,#2d2d33)',
            strokeDasharray: '3 4',
            opacity: 0.6,
          }),
        );
        children.push(
          h(
            'text',
            {
              key: `xl${v}`,
              x: xOf(ord),
              y: padT + ih + 12,
              textAnchor: 'middle',
              fontSize: 9,
              fill: 'var(--dsw-alias-text-tertiary,#6e6e78)',
              fontFamily: 'Consolas,monospace',
            },
            fmtAxis(v),
          ),
        );
      }

      for (const s of series) {
        const pts = [[xOf(0), yOf(0)]];
        for (const p of s.pts) pts.push([xOf(p.ordinal), yOf(p.cumOut)]);
        const last = pts[pts.length - 1];
        children.push(
          h('polyline', {
            key: `line-${s.track.id}`,
            points: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
            fill: 'none',
            stroke: s.color,
            strokeWidth: 2,
            strokeLinejoin: 'round',
            strokeLinecap: 'round',
          }),
        );
        children.push(h('circle', { key: `end-${s.track.id}`, cx: last[0], cy: last[1], r: 2.8, fill: s.color }));
      }

      if (hover) {
        const hits = hitsAt(hover.k);
        children.push(
          h('line', {
            key: 'crosshair',
            x1: xOf(hover.k),
            y1: padT,
            x2: xOf(hover.k),
            y2: padT + ih,
            stroke: 'var(--dsw-alias-text-secondary,#a1a1aa)',
            strokeDasharray: '2 3',
            opacity: 0.75,
          }),
        );
        for (const s of hits) {
          children.push(
            h('circle', {
              key: `hp-${s.track.id}`,
              cx: xOf(hover.k),
              cy: yOf(s.point.cumOut),
              r: 3.4,
              fill: s.color,
              stroke: 'var(--dsw-alias-bg-raised,#202024)',
              strokeWidth: 1.5,
            }),
          );
        }
      }

      children.push(
        h(
          'rect',
          {
            key: 'hit',
            x: padL,
            y: padT,
            width: W - padL - padR,
            height: ih,
            fill: 'transparent',
            pointerEvents: 'all',
            style: { cursor: 'crosshair' },
            onMouseMove: (e) => {
              const svg = svgRef.current;
              if (!svg) return;
              const p = svgPoint(svg, e.clientX, e.clientY);
              if (!p) return;
              const ord = Math.round((p.x - padL) / px);
              const k = clampNum(ord, 1, maxOrd);
              if (!hitsAt(k).length) return;
              setHover({ k, ...pointerPos(e, wrapRef) });
            },
            onMouseLeave: () => setHover(null),
          },
        ),
      );

      return h(
        'div',
        { className: 'arena-chart', ref: wrapRef },
        h(
          'div',
          { className: 'arena-gutter', style: { width: padL, height: H } },
          h('svg', { width: padL, height: H, viewBox: `0 0 ${padL} ${H}`, style: { display: 'block' } }, yLabels),
        ),
        h(
          'div',
          { className: 'arena-chart-scroll', ref: scrollRef },
          h(
            'svg',
            { width: W, height: H, viewBox: `0 0 ${W} ${H}`, ref: svgRef, style: { display: 'block', flex: '0 0 auto' } },
            children,
          ),
        ),
        h('div', { className: 'arena-zoomhint' }, `${t('zoomHint')} · ${t('axisStep')}`),
        h(Tip, { tip }),
      );
    }

    /**
     * Token composition — what the consumed tokens were spent on.
     *
     * Donut + legend for the chosen track (system prompt, tool definitions,
     * user messages, injected context, skill injection, tool calls, model
     * thinking, model answers), the cache hit rate, and a per-step stacked
     * strip along the bottom that zooms with Ctrl+wheel.
     */
    function TokenComposition({ tracks, t }) {
      const [sel, setSel] = useState(0);
      const [px, setPx] = useState(8);
      const [hover, setHover] = useState(null);
      const wrapRef = useRef(null);
      const stripRef = useRef(null);
      useCtrlWheelZoom(wrapRef, (f) => setPx((p) => clampNum(p * f, 3, 80)));

      const items = tracks.filter((x) => totalTokensOf(x) > 0 || (x.composition && x.composition.totalTokens > 0));
      if (items.length === 0) {
        return h('div', { className: 'arena-empty-mini' }, t('noTokenData'));
      }
      const idx = clampNum(sel, 0, items.length - 1);
      const track = items[idx];
      const comp = compositionOf(track);
      const parts = comp.parts;
      const total = comp.total || 1;
      const steps = comp.steps || [];

      // ── donut
      const R = 46;
      const SW = 13;
      const C = R + SW + 2;
      const SIZE = C * 2;
      const circ = 2 * Math.PI * R;
      let acc = 0;
      const arcs = [];
      for (const k of CATEGORY_ORDER) {
        const v = parts[k] ?? 0;
        if (v <= 0) continue;
        const len = (v / total) * circ;
        arcs.push(
          h('circle', {
            key: k,
            cx: C,
            cy: C,
            r: R,
            fill: 'none',
            stroke: CATEGORY_COLORS[k],
            strokeWidth: SW,
            strokeDasharray: `${len} ${circ - len}`,
            strokeDashoffset: -acc,
            transform: `rotate(-90 ${C} ${C})`,
            opacity: hover === k ? 1 : 0.92,
          }),
        );
        acc += len;
      }

      const donut = h(
        'div',
        { className: 'arena-donut', style: { width: SIZE, height: SIZE } },
        h('svg', { width: SIZE, height: SIZE, viewBox: `0 0 ${SIZE} ${SIZE}` }, arcs),
        h(
          'div',
          { className: 'arena-donut-center' },
          h('div', { className: 'dv' }, fmtK(comp.total)),
          h('div', { className: 'dl' }, t('tokenUsageLabel')),
        ),
      );

      // ── legend
      const legend = h(
        'div',
        { className: 'arena-cats' },
        CATEGORY_ORDER.map((k) => {
          const v = parts[k] ?? 0;
          const pct = total > 0 ? (v / total) * 100 : 0;
          return h(
            'div',
            {
              className: 'arena-cat',
              key: k,
              onMouseEnter: () => setHover(k),
              onMouseLeave: () => setHover(null),
            },
            h('span', { className: 'sw', style: { background: CATEGORY_COLORS[k] } }),
            h(
              'span',
              { className: 'body' },
              h('span', { className: 'row1' }, h('span', { className: 'nm' }, t('cat_' + k)), h('span', { className: 'pct' }, `${pct.toFixed(1)}%`)),
              h('span', { className: 'val' }, `≈ ${fmtK(v)}`),
            ),
          );
        }),
      );

      // ── per-step strip
      const stripH = 42;
      const axisH = 20;
      const stripPad = 4;
      const SH = stripH + axisH + 6;
      const n = steps.length;
      const maxStepTotal = Math.max(...steps.map((s) => s.total), 1);
      const SWIDTH = Math.max(n * px + stripPad * 2, 80);
      const cum = [];
      let running = 0;
      for (const s of steps) {
        running += s.total;
        cum.push(running);
      }

      let stripTip = null;
      if (hover && typeof hover === 'object' && hover.stepIndex != null) {
        const s = steps[hover.stepIndex];
        if (s) {
          const rows = [];
          for (const k of CATEGORY_ORDER) {
            const v = s.parts?.[k] ?? 0;
            if (v > 0) rows.push({ color: CATEGORY_COLORS[k], text: `${t('cat_' + k)} ${fmtK(v)}` });
          }
          rows.push({ color: null, text: `${t('tipSum')} ${fmtK(s.total)}` });
          stripTip = {
            ...hover,
            title: tipTitle(t, s.turn, s.step, turnMaxStep(steps, s.turn)),
            rows,
          };
        }
      }

      const stripChildren = [];
      if (n > 0) {
        stripChildren.push(
          h('line', {
            key: 'sbase',
            x1: stripPad,
            y1: stripPad + stripH,
            x2: SWIDTH - stripPad,
            y2: stripPad + stripH,
            stroke: 'var(--dsw-alias-border-subtle,#2d2d33)',
          }),
        );
        steps.forEach((s, i) => {
          const x = stripPad + i * px;
          const w = Math.max(1, px - (px >= 4 ? 0.5 : 0));
          let yCursor = stripPad + stripH;
          for (const k of CATEGORY_ORDER) {
            const v = s.parts?.[k] ?? 0;
            if (v <= 0) continue;
            const hh = (v / maxStepTotal) * stripH;
            const y = yCursor - hh;
            stripChildren.push(h('rect', { key: `${i}-${k}`, x, y, width: w, height: Math.max(hh, 0.5), fill: CATEGORY_COLORS[k] }));
            yCursor = y;
          }
        });
        // cumulative token axis labels at four positions
        for (let j = 0; j <= 4; j += 1) {
          const f = j / 4;
          const i = Math.round(f * (n - 1));
          const x = stripPad + i * px + px / 2;
          const label = j === 0 ? '0' : fmtAxis(cum[i] ?? 0);
          stripChildren.push(
            h(
              'text',
              {
                key: `sa${j}`,
                x,
                y: stripPad + stripH + 14,
                textAnchor: j === 0 ? 'start' : j === 4 ? 'end' : 'middle',
                fontSize: 8.5,
                fill: 'var(--dsw-alias-text-tertiary,#6e6e78)',
                fontFamily: 'Consolas,monospace',
              },
              label,
            ),
          );
        }
        stripChildren.push(
          h('rect', {
            key: 'shit',
            x: 0,
            y: 0,
            width: SWIDTH,
            height: SH,
            fill: 'transparent',
            pointerEvents: 'all',
            onMouseMove: (e) => {
              const svg = stripRef.current;
              if (!svg) return;
              const p = svgPoint(svg, e.clientX, e.clientY);
              if (!p) return;
              const stepIndex = clampNum(Math.round((p.x - stripPad - px / 2) / px), 0, n - 1);
              setHover({ stepIndex, ...pointerPos(e, wrapRef) });
            },
            onMouseLeave: () => setHover(null),
          }),
        );
      }

      const tabs =
        items.length > 1
          ? h(
              'div',
              { className: 'arena-tabs' },
              items.map((x, i) =>
                h(
                  'button',
                  {
                    key: x.id,
                    className: `arena-tab${i === idx ? ' on' : ''}`,
                    onClick: () => {
                      setSel(i);
                      setHover(null);
                    },
                  },
                  h('span', { className: 'sw', style: { background: hueFor(tracks.indexOf(x)) } }),
                  h('span', { className: 'tname' }, x.modelName ?? x.model),
                ),
              ),
            )
          : null;

      return h(
        'div',
        { className: 'arena-chart arena-comp', ref: wrapRef },
        h(
          'div',
          { className: 'arena-comp-top' },
          tabs,
          h('span', { className: 'arena-cachehit' }, `${t('cacheHit')} ${(comp.cacheHitRate * 100).toFixed(2)}%`),
        ),
        h('div', { className: 'arena-comp-main' }, donut, legend),
        n > 0 &&
          h(
            'div',
            { className: 'arena-chart-scroll arena-strip-scroll' },
            h(
              'svg',
              { width: SWIDTH, height: SH, viewBox: `0 0 ${SWIDTH} ${SH}`, ref: stripRef, style: { display: 'block', flex: '0 0 auto' } },
              stripChildren,
            ),
          ),
        h(Tip, { tip: stripTip }),
      );
    }

    /**
     * Timeline — one row per track, bar length is elapsed time.
     *
     * The x axis keeps a fixed pixel distance per second and scrolls
     * horizontally; Ctrl+wheel zooms. Model names wrap in the left gutter
     * instead of being cut off.
     */
    function Timeline({ tracks, t }) {
      const [hover, setHover] = useState(null);
      const started = tracks.filter((x) => x.startedAt);
      const t0 = started.length ? Math.min(...started.map((x) => x.startedAt)) : Date.now();
      const t1 = started.length
        ? Math.max(...started.map((x) => x.endedAt ?? Date.now()), t0 + 1)
        : t0 + 1000;
      const span = Math.max(1, t1 - t0);
      const spanSec = span / 1000;
      const [pxPerSec, setPxPerSec] = useState(14);
      const wrapRef = useRef(null);
      const plotRef = useRef(null);
      const scrollRef = useRef(null);
      const availW = useElementWidth(scrollRef);
      useCtrlWheelZoom(wrapRef, (f) => setPxPerSec((p) => clampNum(p * f, 2, 400)));

      const rowH = 36;
      const padT = 10;
      const padB = 28;
      const labelW = 168;
      const padR = 16;
      const H = padT + tracks.length * rowH + padB;
      const dataW = Math.max(120, spanSec * pxPerSec);
      const iw = Math.max(dataW, (availW || 0) - padR);
      const W = iw + padR;

      const xOf = (ms) => ((ms - t0) / 1000) * pxPerSec;

      let tip = null;
      if (hover) {
        const x = tracks[hover.i];
        if (x) {
          const wallMs = x.startedAt ? (x.endedAt ?? Date.now()) - x.startedAt : null;
          const rows = [
            { color: hueFor(hover.i), text: `${t(x.status) ?? x.status}` },
            { color: null, text: `${t('tipDur')} ${fmtDur(wallMs)}` },
          ];
          if (x.startedAt) rows.push({ color: null, text: `${t('tipStart')} +${fmtDur(x.startedAt - t0)}` });
          if (x.endedAt) rows.push({ color: null, text: `${t('tipEnd')} +${fmtDur(x.endedAt - t0)}` });
          rows.push({ color: null, text: `${t('tipSteps')} ${x.usage?.steps ?? 0} · ${t('tokenConsumed')} ${fmtK(totalTokensOf(x))}` });
          tip = { ...hover, title: x.modelName ?? x.model, rows };
        }
      }

      // left gutter: wrapped model names
      const gutter = [];
      tracks.forEach((x, i) => {
        const cy = padT + rowH * i + rowH / 2;
        const lines = wrapTextLines(x.modelName ?? x.model, 17, 2);
        const startY = cy - ((lines.length - 1) * 11) / 2 + 3.2;
        gutter.push(
          h(
            'text',
            {
              key: `tn${x.id}`,
              x: labelW - 10,
              y: startY,
              textAnchor: 'end',
              fontSize: 9.5,
              fill: hover && hover.i === i ? 'var(--dsw-alias-text-primary,#ededf0)' : 'var(--dsw-alias-text-secondary,#a1a1aa)',
              fontFamily: 'Consolas,monospace',
            },
            lines.map((line, li) => h('tspan', { key: li, x: labelW - 10, dy: li === 0 ? 0 : 11 }, line)),
          ),
        );
      });

      const children = [];
      // x ticks: fixed px per second, label interval chosen so labels stay readable
      const tickSec = niceTimeTick(64 / pxPerSec);
      for (let sec = 0; sec <= spanSec + 0.0001; sec += tickSec) {
        const x = sec * pxPerSec;
        if (x > iw + 0.5) break;
        if (sec > 0) {
          children.push(
            h('line', {
              key: `tg${sec}`,
              x1: x,
              y1: padT,
              x2: x,
              y2: padT + tracks.length * rowH,
              stroke: 'var(--dsw-alias-border-subtle,#2d2d33)',
              strokeDasharray: '3 4',
            }),
          );
        }
        children.push(
          h(
            'text',
            {
              key: `tt${sec}`,
              x,
              y: padT + tracks.length * rowH + 14,
              textAnchor: 'middle',
              fontSize: 9,
              fill: 'var(--dsw-alias-text-tertiary,#6e6e78)',
              fontFamily: 'Consolas,monospace',
            },
            fmtAxisTime(sec * 1000),
          ),
        );
      }
      children.push(
        h('line', {
          key: 'taxis',
          x1: 0,
          y1: padT + tracks.length * rowH,
          x2: iw,
          y2: padT + tracks.length * rowH,
          stroke: 'var(--dsw-alias-border-subtle,#2d2d33)',
        }),
      );

      tracks.forEach((x, i) => {
        const cy = padT + rowH * i + rowH / 2;
        const color = hueFor(i);
        const sx = x.startedAt ? xOf(x.startedAt) : 0;
        const ex = x.startedAt ? xOf(x.endedAt ?? Date.now()) : 0;
        const bw = Math.max(3, ex - sx);
        const wallMs = x.startedAt ? (x.endedAt ?? Date.now()) - x.startedAt : null;
        const dim = hover && hover.i !== i;
        children.push(
          h('rect', {
            key: `tb${x.id}`,
            x: sx,
            y: cy - 6,
            width: bw,
            height: 12,
            rx: 3,
            fill: color,
            opacity: dim ? 0.35 : x.status === 'running' ? 0.55 : 0.9,
          }),
        );
        if (wallMs !== null) {
          const atEnd = sx + bw + 6 > iw - 2;
          children.push(
            h(
              'text',
              {
                key: `tw${x.id}`,
                x: atEnd ? Math.max(0, sx - 6) : sx + bw + 6,
                y: cy + 3.2,
                textAnchor: atEnd ? 'end' : 'start',
                fontSize: 8.5,
                fill: 'var(--dsw-alias-text-tertiary,#6e6e78)',
                fontFamily: 'Consolas,monospace',
              },
              fmtAxisTime(wallMs),
            ),
          );
        }
      });

      // row hit bands
      tracks.forEach((x, i) => {
        children.push(
          h('rect', {
            key: `th-${x.id}`,
            x: 0,
            y: padT + rowH * i,
            width: iw,
            height: rowH,
            fill: 'transparent',
            pointerEvents: 'all',
            style: { cursor: 'pointer' },
            onMouseMove: (e) => setHover({ i, ...pointerPos(e, wrapRef) }),
            onMouseLeave: () => setHover(null),
          }),
        );
      });

      return h(
        'div',
        { className: 'arena-chart', ref: wrapRef },
        h(
          'div',
          { className: 'arena-gutter', style: { width: labelW, height: H } },
          h('svg', { width: labelW, height: H, viewBox: `0 0 ${labelW} ${H}`, style: { display: 'block' } }, gutter),
        ),
        h(
          'div',
          { className: 'arena-chart-scroll', ref: scrollRef },
          h(
            'svg',
            { width: W, height: H, viewBox: `0 0 ${W} ${H}`, ref: plotRef, style: { display: 'block', flex: '0 0 auto' } },
            children,
          ),
        ),
        h('div', { className: 'arena-zoomhint' }, `${t('zoomHint')} · ${t('axisElapsed')}`),
        h(Tip, { tip }),
      );
    }

    // ───────────────────────────────────────────── components
    function TrackCard({ track, index, t, onOpen, onOpenWorkspace }) {
      const tone = STATUS_TONE[track.status] ?? 'muted';
      const live = track.status === 'running' || track.status === 'completed';
      const color = hueFor(index);
      const u = track.usage ?? {};
      const totalT = totalTokensOf(track);
      const wall = track.startedAt ? (track.endedAt ?? Date.now()) - track.startedAt : 0;

      return h(
        'div',
        {
          className: `arena-card${track.status === 'running' ? ' live' : ''}`,
          style: { position: 'relative' },
        },
        h('i', { className: 'strip', style: { background: color } }),
        h(
          'div',
          { className: 'top' },
          h('div', { className: 'mn', title: track.modelName ?? track.model }, track.modelName ?? track.model),
          h(
            'span',
            {
              className: 'arena-badge',
              style: {
                color: toneColor(t, tone),
                background: `color-mix(in srgb, ${toneColor(t, tone)} 16%, transparent)`,
              },
            },
            t(track.status) ?? track.status,
          ),
        ),
        h(
          'div',
          { className: 'arena-meta' },
          `${track.providerName ?? track.provider} · ${t('effortPrefix')}${track.effortName ?? '—'}`,
        ),
        // Only the total tokens consumed: the input/output split is gone, as
        // requested — the detailed breakdown lives in the composition chart.
        h(
          'div',
          { className: 'arena-nums' },
          h('span', { className: 'big' }, live ? fmtK(totalT) : '—'),
          h('span', { className: 'u' }, live ? t('tokenConsumed') : track.diagnostic ?? ''),
        ),
        h(
          'div',
          { className: 'arena-bar' },
          totalT > 0 &&
            h(
              Fragment,
              null,
              h('i', {
                style: { width: `${((u.cacheRead ?? 0) / totalT) * 100}%`, background: 'var(--dsw-alias-text-tertiary,#6e6e78)' },
              }),
              h('i', {
                style: { width: `${((u.input ?? 0) / totalT) * 100}%`, background: '#5ec4ce' },
              }),
              h('i', {
                style: { width: `${((u.output ?? 0) / totalT) * 100}%`, background: color },
              }),
            ),
        ),
        h(
          'div',
          { className: 'arena-mini' },
          h('span', null, fmtMs(wall)),
          h('span', null, `${u.steps ?? 0} ${t('stepsUnit')}`),
          track.artifacts ? h('span', { style: { color: 'var(--dsw-alias-success,#4abf85)' } }, `+${track.artifacts.addedLines ?? 0}`) : null,
          track.sessionId && onOpen
            ? h(
                'button',
                {
                  className: 'arena-linkbtn',
                  title: track.sessionId,
                  onClick: () => onOpen(track.sessionId),
                },
                t('openSession'),
              )
            : null,
          onOpenWorkspace
            ? h(
                'button',
                {
                  className: 'arena-openbtn',
                  title: track.dir,
                  onClick: onOpenWorkspace,
                },
                t('openWorkspace'),
              )
            : null,
        ),
      );
    }

    function SummaryRail({ run, t }) {
      const tracks = run.tracks ?? [];
      const totalTokens = tracks.reduce((n, x) => n + totalTokensOf(x), 0);
      const started = tracks.filter((x) => x.startedAt);
      const t0 = Math.min(...started.map((x) => x.startedAt), Date.now());
      const t1 = Math.max(...started.map((x) => x.endedAt ?? Date.now()), t0);
      const counts = {};
      for (const x of tracks) counts[x.status] = (counts[x.status] ?? 0) + 1;

      return h(
        'div',
        { className: 'arena-sum' },
        h('div', { className: 'arena-lab' }, t('total')),
        h(
          'div',
          { className: 'arena-kpi' },
          h('div', { className: 'v' }, fmtK(totalTokens)),
          h('div', { className: 'l' }, t('totalTokens')),
        ),
        h('div', { className: 'arena-kpi' }, h('div', { className: 'v' }, fmtMs(t1 - t0)), h('div', { className: 'l' }, t('wall'))),
        h('div', { className: 'arena-sep' }),
        h('div', { className: 'arena-lab' }, t('status')),
        ['completed', 'running', 'failed', 'timeout', 'skipped'].map((k) =>
          counts[k]
            ? h(
                'div',
                { className: 'arena-srow', key: k },
                h('span', { className: 'arena-dot', style: { background: toneColor(t, STATUS_TONE[k]) } }),
                h('span', null, t(k) ?? k),
                h('span', { className: 'n' }, counts[k]),
              )
            : null,
        ),
        h('div', { className: 'arena-sep' }),
        h('div', { className: 'arena-lab' }, t('taskPackage')),
        h(
          'div',
          { className: 'arena-box' },
          h('div', { style: { marginBottom: 7, fontWeight: 600 } }, (run.task?.promptFile ?? 'task/prompt.md')),
          (run.task?.files ?? []).slice(0, 4).map((f, i) =>
            h(
              'div',
              { className: 'arena-filerow', key: i },
              h(FileGlyph, { color: 'currentColor' }),
              h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis' } }, f.rel),
              h('span', { className: 'sz' }, fmtBytes(f.bytes)),
            ),
          ),
          (run.task?.files ?? []).length === 0 &&
            h('div', { style: { color: 'var(--dsw-alias-text-tertiary,#6e6e78)' } }, '—'),
          h(
            'div',
            { style: { marginTop: 8, display: 'flex', gap: 5, alignItems: 'center', color: 'var(--dsw-alias-success,#4abf85)' } },
            h(CheckGlyph, { color: 'currentColor' }),
            h('span', null, `${tracks.length} ${t('attach_perfect')}`),
          ),
        ),
        h('div', { className: 'arena-sep' }),
        h('div', { className: 'arena-lab' }, t('env')),
        h(
          'div',
          { style: { fontSize: 11.5, lineHeight: 1.85, color: 'var(--dsw-alias-text-tertiary,#6e6e78)' } },
          h('div', null, `${t('preset')} `, h('code', null, run.agentPreset ?? 'arena-runner')),
          h('div', null, t('toolsNoDelegate')),
          h('div', null, run.limits?.perTrackTimeoutMs ? `${(run.limits.perTrackTimeoutMs / 1000).toFixed(0)}s` : t('noLimit')),
        ),
      );
    }

    function ResultView({ run, t, onOpen, onOpenWorkspace }) {
      const tracks = run.tracks ?? [];
      return h(
        'div',
        { className: 'arena-body' },
        h(SummaryRail, { run, t }),
        h(
          'div',
          { className: 'arena-main' },
          h(
            'div',
            { className: 'arena-grid' },
            tracks.map((x, i) =>
              h(TrackCard, {
                key: x.id,
                track: x,
                index: i,
                t,
                onOpen,
                onOpenWorkspace: onOpenWorkspace ? () => onOpenWorkspace(x) : null,
              }),
            ),
          ),
          h(
            'div',
            { className: 'arena-charts arena-charts-3' },
            h(
              'div',
              { className: 'arena-panel' },
              h('h3', null, t('cumulativeOutput'), h('span', { className: 'hint' }, 'x = step')),
              h(TokenTrend, { tracks, t }),
            ),
            h(
              'div',
              { className: 'arena-panel' },
              h('h3', null, t('tokenComposition'), h('span', { className: 'hint' }, t('compHint'))),
              h(TokenComposition, { tracks, t }),
            ),
            h(
              'div',
              { className: 'arena-panel' },
              h('h3', null, t('timeline'), h('span', { className: 'hint' }, t('allStart'))),
              h(Timeline, { tracks, t }),
            ),
          ),
        ),
      );
    }

    // ───────────────────────────────────────────── new run dialog
    function NewRunDialog({ catalog, t, onClose, onCreated }) {
      const [prompt, setPrompt] = useState('');
      const [files, setFiles] = useState([]);
      const [baseDir, setBaseDir] = useState('');
      const [limit, setLimit] = useState('');
      const [picked, setPicked] = useState(() => {
        // First open: DeepSeek's first model, exactly as the plan specifies.
        const g = catalog?.groups?.find((x) => x.id === 'deepseek') ?? catalog?.groups?.[0];
        if (!g || !g.models?.length) return [];
        const m = g.models[0];
        return [{ provider: g.id, model: m.id, effort: m.reasoning?.defaultEffort ?? null }];
      });
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState(null);
      const [hint, setHint] = useState(null);

      const rows = useMemo(() => {
        const out = [];
        for (const g of catalog?.groups ?? []) {
          for (const m of g.models ?? []) out.push({ group: g, model: m });
        }
        return out;
      }, [catalog]);

      const isPicked = (provider, model) =>
        picked.some((p) => p.provider === provider && p.model === model);

      const toggle = (group, model) => {
        const exists = picked.find((p) => p.provider === group.id && p.model === model.id);
        if (exists) {
          setPicked(picked.filter((p) => p !== exists));
        } else {
          setPicked([
            ...picked,
            {
              provider: group.id,
              model: model.id,
              effort: model.reasoning?.defaultEffort ?? null,
            },
          ]);
        }
      };

      const setEffort = (provider, model, effort) => {
        setPicked(
          picked.map((p) => (p.provider === provider && p.model === model ? { ...p, effort } : p)),
        );
      };

      const addFiles = (list) => {
        const next = [...files];
        for (const f of list) {
          if (!next.some((x) => x.rel === f.rel)) next.push(f);
        }
        setFiles(next);
      };

      const submit = async () => {
        // Validate locally first: a silent no-op is the worst possible answer.
        if (!baseDir.trim()) {
          setError(t('errNoBaseDir'));
          return;
        }
        if (!prompt.trim()) {
          setError(t('errNoPrompt'));
          return;
        }
        if (picked.length === 0) {
          setError(t('errNoTracks'));
          return;
        }

        setBusy(true);
        setError(null);
        setHint(t('starting'));
        try {
          const mins = Number(limit);
          const body = {
            baseDir: baseDir.trim(),
            prompt,
            files: files.map((f) => ({ rel: f.rel, absPath: f.absPath })),
            tracks: picked,
            perTrackTimeoutMs: Number.isFinite(mins) && mins > 0 ? mins * 60_000 : null,
          };

          // A hung request must surface as an error, not as a dead button.
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 120_000);
          let res;
          try {
            res = await api('/run', {
              method: 'POST',
              body: JSON.stringify(body),
              signal: ctrl.signal,
            });
          } finally {
            clearTimeout(timer);
          }

          setHint(null);
          onCreated(res.runId);
        } catch (e) {
          setHint(null);
          const fatal = e.details?.fatal;
          setError(
            fatal
              ? fatal.map((x) => `${x.trackId ? `[${x.trackId}] ` : ''}${x.message}`).join('\n')
              : e.name === 'AbortError'
                ? t('errTimeout')
                : e.message,
          );
        } finally {
          setBusy(false);
        }
      };

      return h(
        'div',
        { className: 'arena-ovl', onMouseDown: (e) => e.target === e.currentTarget && onClose() },
        h(
          'div',
          { className: 'arena-modal' },
          h('h2', null, t('newRun')),
          h('div', { className: 'hint' }, t('subtitle')),
          // Errors sit directly under the title and stay pinned while the form
          // scrolls: with many models the list is long, and a failure rendered
          // after it would never be seen.
          error &&
            h(
              'div',
              {
                className: 'arena-err arena-err-top',
                style: {
                  fontSize: 11.5,
                  whiteSpace: 'pre-wrap',
                  margin: '0 20px 10px',
                  padding: '9px 11px',
                  borderRadius: 8,
                  lineHeight: 1.6,
                  background: 'color-mix(in srgb, var(--dsw-alias-danger,#da6c6c) 13%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--dsw-alias-danger,#da6c6c) 34%, transparent)',
                },
              },
              error,
            ),
          h(
            'div',
            { className: 'arena-form' },
            h(
              'div',
              { className: 'arena-field' },
              h('label', null, t('promptLabel'), h('span', { className: 'h' }, t('promptHint'))),
              h('textarea', {
                className: 'arena-ta',
                value: prompt,
                placeholder: '描述任务…',
                onChange: (e) => setPrompt(e.target.value),
              }),
            ),
            h(
              'div',
              { className: 'arena-field' },
              h('label', null, t('filesLabel'), h('span', { className: 'h' }, t('filesHint'))),
              h(
                'div',
                { className: 'arena-box' },
                files.length === 0
                  ? h(
                      'div',
                      { style: { color: 'var(--dsw-alias-text-tertiary,#6e6e78)', padding: '6px 0' } },
                      t('filesHint'),
                    )
                  : files.map((f) => h('div', { className: 'arena-filerow', key: f.rel }, f.rel)),
                h('input', {
                  type: 'file',
                  multiple: true,
                  style: { marginTop: 8, fontSize: 11 },
                  onChange: (e) => {
                    const list = [...(e.target.files ?? [])].map((f) => ({
                      rel: f.webkitRelativePath || f.name,
                      absPath: f.path || f.name,
                      size: f.size,
                    }));
                    addFiles(list);
                  },
                }),
                h(
                  'div',
                  { className: 'arena-hint' },
                  `${t('filesCount')} ${files.length} ${t('filesCountTail')}`,
                ),
              ),
            ),
            h(
              'div',
              { className: 'arena-row' },
              h(
                'div',
                { className: 'arena-field' },
                h('label', null, t('baseDir')),
                h('input', {
                  className: 'arena-input',
                  value: baseDir,
                  placeholder: 'D:\\arena-runs',
                  onChange: (e) => setBaseDir(e.target.value),
                }),
                h('div', { className: 'arena-hint' }, `${t('willCreate')} arena-run-${newRunIdPreview()}/`),
              ),
              h(
                'div',
                { className: 'arena-field' },
                h('label', null, t('limitLabel')),
                h('input', {
                  className: 'arena-input',
                  value: limit,
                  placeholder: t('noLimit'),
                  inputMode: 'numeric',
                  onChange: (e) => setLimit(e.target.value),
                }),
                h('div', { className: 'arena-hint' }, t('minutes')),
              ),
            ),
            h(
              'div',
              { className: 'arena-field' },
              h('label', null, t('tracks'), h('span', { className: 'h' }, t('tracksHint'))),
              rows.map(({ group, model }) => {
                const on = isPicked(group.id, model.id);
                const chosen = picked.find((p) => p.provider === group.id && p.model === model.id);
                const efforts = model.reasoning?.efforts ?? [];
                return h(
                  'div',
                  { className: `arena-track${on ? '' : ' off'}`, key: `${group.id}:${model.id}` },
                  h('input', {
                    type: 'checkbox',
                    checked: on,
                    onChange: () => toggle(group, model),
                  }),
                  h('span', { className: 'arena-chip' }, group.name),
                  h('span', { className: 'arena-tname' }, model.name),
                  efforts.length > 0
                    ? h(
                        'select',
                        {
                          className: 'arena-sel',
                          value: chosen?.effort ?? '',
                          disabled: !on,
                          onChange: (e) => setEffort(group.id, model.id, e.target.value || null),
                        },
                        efforts.map((e) => h('option', { key: e.id, value: e.id }, `${t('effortPrefix')}${e.name}`)),
                      )
                    : h('span', { className: 'arena-chip', style: { opacity: 0.7 } }, t('noEfforts')),
                );
              }),
              (catalog?.failures ?? []).map((f) =>
                h(
                  'div',
                  { key: f.id, className: 'arena-hint', style: { color: 'var(--dsw-alias-danger,#da6c6c)' } },
                  `⚠ ${f.name}: ${f.message}`,
                ),
              ),
            ),
          ),
          h(
            'div',
            { className: 'arena-modal-foot' },
            h('span', { className: 'info' }, `${t('selected')} ${picked.length} ${t('selectedTail')}`),
            h('div', { className: 'arena-spacer' }),
            hint && h('span', { className: 'info' }, hint),
            h('button', { className: 'arena-btn', onClick: onClose }, t('cancel')),
            h(
              'button',
              {
                className: 'arena-btn primary',
                disabled: busy || picked.length === 0 || !prompt.trim(),
                onClick: submit,
              },
              busy ? t('starting') : t('startAll'),
            ),
          ),
        ),
      );
    }

    // ───────────────────────────────────────────── page
    function ArenaPage({ t }) {
      const [catalog, setCatalog] = useState(null);
      const [runs, setRuns] = useState([]);
      const [selected, setSelected] = useState(null);
      const [detail, setDetail] = useState(null);
      const [phase, setPhase] = useState('loading');
      const [error, setError] = useState(null);
      const [dialog, setDialog] = useState(false);
      const timer = useRef(null);

      // Jumping to a track's session is the only reliable way to read its
      // reasoning and tool calls: a Workspace cannot own these sessions,
      // because a session joins a project only when its cwd IS that project's
      // directory and every track must run in its own subdirectory.
      //
      // `ctx.uiWorkspace.openSession(sessionId)` is the action; it is resolved
      // from the plugin ctx captured in apply(), not from a slot prop.
      const openSession = useCallback((sessionId) => {
        try {
          if (uiWorkspaceRef?.openSession) uiWorkspaceRef.openSession(sessionId);
        } catch {
          /* a missing navigation face must not break the page */
        }
      }, []);

      // Open a track's working directory in the host file manager. The Host
      // verifies the path and hands it to the native opener; a refusal comes
      // back as a message we surface on the button itself.
      const [notice, setNotice] = useState(null);
      const openWorkspace = useCallback(async (runId, track) => {
        try {
          await api('/open-workspace', {
            method: 'POST',
            body: JSON.stringify({ runId, trackId: track.id }),
          });
          setNotice(null);
        } catch (e) {
          setNotice(`${t('openWorkspaceFailed')}: ${e.message}`);
        }
      }, [t]);

      const load = useCallback(async () => {
        try {
          const [cat, list] = await Promise.all([api('/catalog'), api('/runs')]);
          setCatalog(cat);
          setRuns(list);
          setSelected((cur) => cur ?? list[0]?.id ?? null);
          setPhase('ready');
          setError(null);
        } catch (e) {
          setPhase('error');
          setError(e.message);
        }
      }, []);

      useEffect(() => {
        load();
      }, [load]);

      // Poll while a run is in flight; the log is the source of truth, so a
      // dropped frame costs nothing permanent.
      useEffect(() => {
        const active = runs.some((r) => r.status === 'running');
        if (!active) {
          if (timer.current) {
            clearInterval(timer.current);
            timer.current = null;
          }
          return undefined;
        }
        if (timer.current) return undefined;
        timer.current = setInterval(async () => {
          try {
            const list = await api('/runs');
            setRuns(list);
            const cur = selected ?? list[0]?.id;
            if (cur) setDetail(await api(`/run/${encodeURIComponent(cur)}`));
          } catch {
            /* transient; next tick retries */
          }
        }, 1500);
        return undefined;
      }, [runs, selected]);

      useEffect(
        () => () => {
          if (timer.current) clearInterval(timer.current);
        },
        [],
      );

      useEffect(() => {
        if (!selected) {
          setDetail(null);
          return;
        }
        api(`/run/${encodeURIComponent(selected)}`).then(setDetail).catch(() => setDetail(null));
      }, [selected, runs.length]);

      const run = detail?.run ?? runs.find((r) => r.id === selected) ?? null;

      if (phase === 'loading') {
        return h('div', { className: 'arena-root' }, h('div', { className: 'arena-empty' }, t('loading')));
      }

      if (phase === 'error') {
        return h(
          'div',
          { className: 'arena-root' },
          h(
            'div',
            { className: 'arena-empty' },
            h('div', null, h('div', { className: 'arena-err' }, t('loadFailed')), h('div', { className: 'arena-hint' }, error)),
            h('button', { className: 'arena-btn', onClick: load, style: { marginTop: 12 } }, t('retry')),
          ),
        );
      }

      return h(
        'div',
        { className: 'arena-root' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'arena-hdr' },
          h('h1', null, t('title')),
          h('span', { className: 'sub' }, t('subtitle')),
          h('div', { className: 'arena-spacer' }),
          runs.length > 1 &&
            h(
              'select',
              {
                className: 'arena-sel',
                value: selected ?? '',
                onChange: (e) => setSelected(e.target.value),
              },
              runs.map((r) => h('option', { key: r.id, value: r.id }, r.id)),
            ),
          run &&
            h(
              'a',
              {
                className: 'arena-btn',
                href: `${API}/run/${encodeURIComponent(run.id)}/report.md`,
                download: `arena-${run.id}.md`,
              },
              h(DownloadGlyph, null),
              t('exportReport'),
            ),
          h(
            'button',
            { className: 'arena-btn primary', onClick: () => setDialog(true) },
            h(PlusGlyph, null),
            t('newRun'),
          ),
        ),
        notice && h('div', { className: 'arena-notice' }, notice),
        run
          ? h(ResultView, {
              run,
              t,
              onOpen: openSession,
              onOpenWorkspace: (track) => openWorkspace(run.id, track),
            })
          : h('div', { className: 'arena-empty' }, t('noRuns')),
        dialog &&
          h(NewRunDialog, {
            catalog,
            t,
            onClose: () => setDialog(false),
            onCreated: async (id) => {
              setDialog(false);
              await load();
              setSelected(id);
            },
          }),
      );
    }

    // ───────────────────────────────────────────── plugin entry
    return {
      inject: ['slots', 'locale'],

      apply(ctx) {
        const offLocale = ctx.locale.register(NS, DICT);
        const t = ctx.locale.bind(NS);

        // `uiWorkspace` may not be provided when this plugin activates, so it
        // is captured through a pending fiber rather than read once. The page
        // reads the shared ref when the user presses a track's open button.
        ctx.inject(['uiWorkspace'], (scoped) => {
          uiWorkspaceRef = scoped.uiWorkspace ?? null;
          scoped.effect(() => () => {
            uiWorkspaceRef = null;
          }, 'arena navigation ref');
        });

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: 'ai-arena',
              order: 60,
              label: () => t('nav'),
              inject: () => ({ t }),
            },
            function ArenaNavIcon() {
              return h(ArenaGlyph, { color: 'currentColor' });
            },
          ),
        );

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: 'ai-arena',
              inject: () => ({ t }),
            },
            ArenaPage,
          ),
        );

        ctx.effect(() => offLocale, 'arena locale');
      },
    };
  },
});
