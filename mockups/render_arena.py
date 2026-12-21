#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Arena result page mockup, dark + light.

Run:  python render_arena.py
Out:  shots/arena-dark.png, shots/arena-light.png
"""

import math
import os

from kit import (mix, tints, g_arena, g_chat, g_folder, g_gear, g_plus,
                 g_dl, g_file, g_chev, g_check)
from canvas import C, DARK, LIGHT

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "shots")
os.makedirs(SHOTS, exist_ok=True)

TC = [(94, 152, 246), (238, 142, 84), (118, 196, 156),
      (186, 134, 226), (232, 122, 158), (94, 196, 206)]

W, H = 1440, 900
RAIL, HDR, SUM, DETAIL = 52, 52, 214, 206
PAD = 18
CARD_H, CARD_GAP = 114, 10

DOT = "\u00b7"      # middle dot
EMD = "\u2014"      # em dash
ELL = "\u2026"      # ellipsis


TRACKS = [
    dict(name="DeepSeek V4.1 Flash", prov="DeepSeek", eff="\u4e2d", ci=0, st="done",
         outT=6104, inT=48210, cache=40120, cost="0.0142", wall="2m24s", steps=17,
         add=412, npts=17, sid="a1f3"),
    dict(name="Kimi K2", prov="Kimi", eff=EMD, ci=1, st="done",
         outT=7890, inT=51940, cache=0, cost="0.0231", wall="3m08s", steps=21,
         add=596, npts=21, sid="b7c2"),
    dict(name="GLM-4.6", prov="智谱", eff="\u9ad8", ci=2, st="done",
         outT=4310, inT=44120, cache=38200, cost="0.0089", wall="1m52s", steps=14,
         add=338, npts=14, sid="c9d1"),
    dict(name="Qwen3-Max", prov="通义", eff="\u4f4e", ci=3, st="running",
         outT=3480, inT=38120, cache=0, cost="0.0104", wall="1m06s", steps=9,
         add=187, npts=9, sid="d2e8"),
    dict(name="Claude Sonnet 4.5", prov="Anthropic", eff="\u4e2d", ci=4, st="running",
         outT=2210, inT=31240, cache=0, cost="0.0187", wall="1m06s", steps=6,
         add=94, npts=6, sid="e4f9"),
    dict(name="GPT-5.2", prov="OpenAI", eff="\u4e2d", ci=5, st="failed",
         outT=0, inT=0, cache=0, cost=None, wall="12s", steps=1, add=0, npts=0,
         sid="f6a0"),
]
STL = {"done": "已完成", "running": "运行中", "queued": "排队中", "failed": "失败"}


def series(tr):
    n, tot = tr["npts"], tr["outT"]
    if not n:
        return []
    tau = n * 0.42
    norm = 1 - math.exp(-n / tau)
    return [tot * (1 - math.exp(-(i + 1) / tau)) / norm for i in range(n)]


def kfmt(v):
    return f"{v/1000:.1f}k" if v >= 1000 else str(int(round(v)))


# ---------------------------------------------------------------- chrome
def draw_rail(c):
    t = c.t
    c.rect(0, 0, RAIL, H, fill=t["bg"])
    c.rect(RAIL - 1, 0, 1, H, fill=t["soft"])

    y = 13
    for g in (g_chat, g_folder):
        c.rect(10, y, 32, 32, r=8)
        g(c, RAIL / 2, y + 16, 17, t["faint"])
        y += 37
    c.line(15, y + 5, RAIL - 15, y + 5, t["soft"])
    y += 13
    c.rect(8, y, 36, 36, r=9, fill=t["accentBg"])
    g_arena(c, RAIL / 2, y + 18, 19, t["accent"])

    c.rect(10, H - 45, 32, 32, r=8)
    g_gear(c, RAIL / 2, H - 29, 18, t["faint"])


def draw_header(c):
    t = c.t
    c.rect(RAIL, 0, W - RAIL, HDR, fill=t["bg"])
    c.line(RAIL, HDR - .5, W, HDR - .5, t["soft"])

    x = RAIL + 18
    c.text(x, HDR / 2, "AI Arena", 14.5, t["text"], bold=True, anchor="lm")
    x += c.tw("AI Arena", 14.5, bold=True) + 13
    c.mtext(x, HDR / 2, "6 条赛道 " + DOT + " 同时出发 " + DOT + " 3 已完成", 12, t["faint"], anchor="lm")

    rx = W - 18

    bw = 100
    c.rect(rx - bw, 11, bw, 30, r=7, fill=t["accent"])
    g_plus(c, rx - bw + 18, 26, 11, (255, 255, 255))
    c.mtext(rx - bw + 30, 26, "新建 Run", 12.5, (255, 255, 255), bold=True, anchor="lm")
    rx -= bw + 8

    bw = 108
    c.rect(rx - bw, 11, bw, 30, r=7, fill=t["surface2"], outline=t["border"])
    g_dl(c, rx - bw + 18, 26, 13, t["dim"])
    c.mtext(rx - bw + 31, 26, "导出报告", 12.5, t["text"], anchor="lm")
    rx -= bw + 10

    rid = "arena-run-20261221-092406"
    pw = c.tw(rid, 12, mono=True) + 30
    c.rect(rx - pw, 11, pw, 30, r=7, fill=t["surface2"], outline=t["border"])
    c.text(rx - pw + 11, 26, rid, 12, t["dim"], mono=True, anchor="lm")
    g_chev(c, rx - 13, 26, 11, t["faint"])


def draw_summary(c):
    t = c.t
    x = RAIL
    c.rect(x, HDR, SUM, H - HDR, fill=t["bg"])
    c.line(x + SUM - .5, HDR, x + SUM - .5, H, t["soft"])

    lx, iw = x + 15, SUM - 30
    y = HDR + 17

    c.mtext(lx, y, "合计", 10.5, t["faint"], bold=True)
    y += 16
    for val, label, note in (("254.6k", "总 token", None),
                             ("$0.0566", "估算成本", "2 条无价格"),
                             ("7m 08s", "墙钟（含排队）", None)):
        c.text(lx, y, val, 19.5, t["text"], bold=True)
        y += 25
        c.mtext(lx, y, label, 11.5, t["dim"])
        if note:
            c.mtext(lx + c.mtw(label, 11.5) + 5, y, DOT + " " + note, 11, t["faint"])
        y += 20

    y += 4
    c.line(lx, y, lx + iw, y, t["soft"])
    y += 14

    c.mtext(lx, y, "状态", 10.5, t["faint"], bold=True)
    y += 17
    for lab, n, col in (("已完成", 3, t["ok"]), ("运行中", 2, t["accent"]),
                        ("失败", 1, t["err"])):
        c.circle(lx + 3.5, y + 7, 3.5, fill=col)
        c.mtext(lx + 13, y + 7, lab, 12.5, t["dim"], anchor="lm")
        c.text(lx + iw, y + 7, str(n), 12.5, t["dim"], anchor="rm")
        y += 21

    y += 6
    c.line(lx, y, lx + iw, y, t["soft"])
    y += 14

    c.mtext(lx, y, "任务包", 10.5, t["faint"], bold=True)
    y += 17
    boxh = 96
    c.rect(lx, y, iw, boxh, r=9, fill=t["surface2"], outline=t["soft"])
    by = y + 11
    c.mtext(lx + 11, by, "把 cache.js 改造成 LRU" + ELL, 12, t["text"], bold=True)
    by += 21
    for rel, size in (("spec.md", "2.0 KB"), ("legacy/cache.js", "8.0 KB")):
        g_file(c, lx + 17, by + 6, 11, t["faint"])
        c.text(lx + 25, by + 6, rel, 11.5, t["dim"], mono=True, anchor="lm")
        c.text(lx + iw - 11, by + 6, size, 10.5, t["faint"], mono=True, anchor="rm")
        by += 18
    g_check(c, lx + 17, by + 8, 11, t["ok"])
    c.mtext(lx + 25, by + 8, "6 份副本 digest 一致", 10.5, t["ok"], anchor="lm")
    y += boxh + 14

    c.line(lx, y, lx + iw, y, t["soft"])
    y += 14

    c.mtext(lx, y, "环境", 10.5, t["faint"], bold=True)
    y += 17
    c.mtext(lx, y, "preset", 11.5, t["faint"])
    c.text(lx + 44, y, "arena-runner", 11.5, t["dim"], mono=True)
    y += 19
    c.mtext(lx, y, "工具 6 项 " + DOT + " 无委派", 11.5, t["faint"])
    y += 19
    c.mtext(lx, y, "限时 不限", 11.5, t["faint"])
    y += 19
    c.mtext(lx, y, "6 个会话已归入 workspace", 11.5, t["faint"])


# ---------------------------------------------------------------- cards
def draw_card(c, tr, x, y, w, h):
    t = c.t
    st = tr["st"]
    base = TC[tr["ci"]]
    sh = tints(base, t["surface"])
    live = st in ("done", "running")

    c.card(x, y, w, h, outline=t["accent"] if st == "running" else t["soft"])
    strip = base if live else (t["err"] if st == "failed" else t["queue"])
    c.rect(x, y, 3.5, h, r=1.5, fill=strip)

    px, py = x + 16, y + 12
    cw = w - 29

    lab = STL[st]
    bw = c.mtw(lab, 10.5, bold=True) + 16
    c.mtext(px, py, tr["name"], 13, t["text"], bold=True)
    bx = x + w - 13 - bw
    fg, bg = {
        "done": (t["ok"], mix(t["ok"], t["surface"], .86)),
        "running": (t["accent"], t["accentBg"]),
        "failed": (t["err"], mix(t["err"], t["surface"], .86)),
        "queued": (t["queue"], t["surface3"]),
    }[st]
    c.badge(bx, py - 2.5, lab, fg, bg)

    py += 21
    c.mtext(px, py, tr["prov"] + " " + DOT + " 思考强度 " + tr["eff"], 11, t["faint"])

    py += 23
    if live:
        big = kfmt(tr["outT"])
        c.text(px, py, big, 17.5, t["text"], bold=True)
        c.mtext(px + c.tw(big, 17.5, bold=True) + 7, py + 5.5,
                "输出 " + DOT + " " + kfmt(tr["inT"]) + " 输入", 11, t["faint"])
    elif st == "failed":
        c.text(px, py, "401", 17.5, t["err"], bold=True)
        c.mtext(px + c.tw("401", 17.5, bold=True) + 7, py + 5.5, "API key 无效", 11, t["faint"])
    else:
        c.text(px, py, EMD, 17.5, t["faint"], bold=True)
        c.mtext(px + 20, py + 5.5, "等待并发空位 " + DOT + " 第 1 位", 11, t["faint"])

    py += 27
    if live:
        c.rect(px, py, cw, 3, r=1.5, fill=t["surface3"])
        tot = tr["inT"] + tr["outT"] + tr["cache"]
        cx = px
        for val, col in ((tr["cache"], sh[2]), (tr["inT"], sh[1]), (tr["outT"], sh[0])):
            if not val:
                continue
            sw = max(cw * val / tot, 1)
            c.rect(cx, py, sw, 3, r=1.5, fill=col)
            cx += sw
    else:
        c.line(px, py + 1, px + cw, py + 1, t["border"], 1, dash=(4, 4))

    py += 13
    if st == "done":
        items = [(f"${tr['cost']}", t["text"]), (tr["wall"], t["dim"]),
                 (f"{tr['steps']} 步", t["faint"]), (f"+{tr['add']}", t["ok"])]
    elif st == "running":
        items = [(f"${tr['cost']}", t["text"]), (tr["wall"], t["dim"]),
                 (f"{tr['steps']} 步", t["faint"]), ("进行中" + ELL, t["accent"])]
    elif st == "failed":
        items = [("重试 2/2", t["dim"]), ("12s 后放弃", t["faint"])]
    else:
        items = [("已排队 3m12s", t["faint"]), ("超时不计入", t["faint"])]

    xs = px
    for txt, col in items:
        c.mtext(xs, py, txt, 11, col)
        xs += c.mtw(txt, 11) + 15


# ---------------------------------------------------------------- charts
def panel(c, x, y, w, h, title, hint=None):
    t = c.t
    c.card(x, y, w, h)
    c.mtext(x + 13, y + 10, title, 11.5, t["dim"], bold=True)
    if hint:
        c.mtext(x + 13 + c.mtw(title, 11.5, bold=True) + 9, y + 10, hint, 10.5, t["faint"])


def chart_trend(c, x, y, w, h):
    t = c.t
    padl, padt, padb = 40, 10, 44
    ox, oy = x + padl, y + padt
    iw, ih = w - padl - 8, h - padt - padb
    gy = oy + ih
    maxv, maxs = 9000, 21

    for i in range(4):
        v = maxv * i / 3
        yy = gy - ih * i / 3
        if i:
            c.line(ox, yy, ox + iw, yy, t["grid"], 1, dash=(3, 4))
        c.text(ox - 7, yy, "0" if not v else f"{v/1000:.0f}k", 9, t["faint"],
               mono=True, anchor="rm")
    c.line(ox, oy, ox, gy, t["grid"], 1)
    c.line(ox, gy, ox + iw, gy, t["grid"], 1)
    for lab, frac in ((1, 0), (6, .25), (11, .5), (16, .75), (21, 1)):
        c.text(ox + iw * frac, gy + 9, lab, 9, t["faint"], mono=True,
               anchor="mm" if 0 < frac < 1 else ("lm" if frac == 0 else "rm"))

    for tr in TRACKS:
        src = series(tr)
        if not src:
            continue
        base = TC[tr["ci"]]
        pts = [(ox + iw * (i / (maxs - 1)), gy - ih * min(v / maxv, 1))
               for i, v in enumerate(src)]
        c.poly(pts, base, 2)
        ex, ey = pts[-1]
        if tr["st"] == "running":
            c.circle(ex, ey, 3.6, outline=base, width=1.8)
            c.circle(ex, ey, 1.6, fill=base)
        else:
            c.circle(ex, ey, 2.8, fill=base)

    ly = gy + 32
    lx = ox - 6
    for tr in TRACKS:
        if not tr["npts"]:
            continue
        c.rect(lx, ly - 3, 7, 7, r=2, fill=TC[tr["ci"]])
        c.mtext(lx + 11, ly, tr["name"], 10.5, t["faint"], anchor="lm")
        lx += c.mtw(tr["name"], 10.5) + 22


def chart_comp(c, x, y, w, h):
    t = c.t
    padl, padt, padb = 34, 10, 50
    ox, oy = x + padl, y + padt
    iw, ih = w - padl - 10, h - padt - padb
    gy = oy + ih
    maxv = 60000

    # one hue per token type, independent of track, so the legend is honest
    TYPE = ((t["queue"], "缓存读"), (TC[5], "输入"), (TC[0], "输出"))

    for i in range(3):
        v = maxv * i / 2
        yy = gy - ih * i / 2
        if i:
            c.line(ox, yy, ox + iw, yy, t["grid"], 1, dash=(3, 4))
        c.text(ox - 5, yy, "0" if not v else f"{v/1000:.0f}k", 8.5, t["faint"],
               mono=True, anchor="rm")
    c.line(ox, gy, ox + iw, gy, t["grid"], 1)

    items = [tr for tr in TRACKS if tr["npts"]]
    slot = iw / len(items)
    bw = min(34, slot * .54)
    for i, tr in enumerate(items):
        cx = ox + slot * (i + .5) - bw / 2
        cur = gy
        for (col, _), val in zip(TYPE, (tr["cache"], tr["inT"], tr["outT"])):
            if not val:
                continue
            hh = ih * val / maxv
            c.rect(cx, cur - hh, bw, hh, r=1.5, fill=col)
            cur -= hh
        c.mtext(cx + bw / 2, gy + 10, tr["prov"][:4], 9, t["faint"], anchor="mm")

    ly = gy + 32
    lx = ox
    for col, lab in TYPE:
        c.rect(lx, ly - 3.5, 7, 7, r=2, fill=col)
        c.mtext(lx + 11, ly, lab, 10, t["faint"], anchor="lm")
        lx += c.mtw(lab, 10) + 18


def chart_gantt(c, x, y, w, h):
    t = c.t
    padl, padt, padb = 78, 12, 24
    ox, oy = x + padl, y + padt
    iw, ih = w - padl - 10, h - padt - padb
    gy = oy + ih
    total = 420.0

    rows = [("DeepSeek Flash", 0, 145, TC[0], "solid"),
            ("Kimi K2", 0, 188, TC[1], "solid"),
            ("GLM-4.6", 0, 112, TC[2], "solid"),
            ("Qwen3-Max", 0, 66, TC[3], "partial"),
            ("Claude Sonnet", 0, 66, TC[4], "partial"),
            ("GPT-5.2", 0, 12, t["err"], "solid")]
    rh = ih / len(rows)
    bh = min(11, rh * .6)
    for i, (name, st, dur, col, mode) in enumerate(rows):
        yy = oy + rh * i + rh / 2
        c.text(ox - 9, yy, name, 9.5, t["dim"], mono=True, anchor="rm")
        bx = ox + iw * (st / total)
        bw_ = max(4, iw * dur / total)
        if mode == "partial":
            c.rect(bx, yy - bh / 2, bw_ * .68, bh, r=3, fill=col)
            c.rect(bx + bw_ * .68, yy - bh / 2, bw_ * .32, bh, r=3,
                   fill=mix(col, t["surface"], .6))
        else:
            c.rect(bx, yy - bh / 2, bw_, bh, r=3, fill=col)

    # all tracks start at 0 — mark the common start line
    c.line(ox, oy - 8, ox, gy, t["accent"], 1, dash=(2, 4))
    c.mtext(ox + 4, oy - 14, "同时出发", 8.5, t["accent"])

    for frac, lab in ((0, "0:00"), (.33, "2:30"), (.66, "5:00"), (1, "7:00")):
        c.text(ox + iw * frac, gy + 9, lab, 9, t["faint"], mono=True,
               anchor="mm" if 0 < frac < 1 else ("lm" if frac == 0 else "rm"))


def chart_cost(c, x, y, w, h):
    t = c.t
    padl, padt, padb = 48, 20, 28
    ox, oy = x + padl, y + padt
    iw, ih = w - padl - 10, h - padt - padb
    gy = oy + ih
    maxv = .024

    for i in range(3):
        v = maxv * i / 2
        yy = gy - ih * i / 2
        if i:
            c.line(ox, yy, ox + iw, yy, t["grid"], 1, dash=(3, 4))
        c.text(ox - 6, yy, "0" if not v else f"${v:.3f}", 8.5, t["faint"],
               mono=True, anchor="rm")
    c.line(ox, gy, ox + iw, gy, t["grid"], 1)

    priced = [tr for tr in TRACKS if tr["cost"]]
    slot = iw / len(priced)
    bw = min(28, slot * .46)
    for i, tr in enumerate(priced):
        cx = ox + slot * (i + .5) - bw / 2
        hh = ih * float(tr["cost"]) / maxv
        c.rect(cx, gy - hh, bw, hh, r=2, fill=mix(TC[tr["ci"]], t["surface"], .10))
        c.text(cx + bw / 2, gy - hh - 8, f"{float(tr['cost']):.4f}", 8.5, t["dim"],
               mono=True, anchor="mm")
        c.mtext(cx + bw / 2, gy + 10, tr["prov"][:4], 9, t["faint"], anchor="mm")

    nx = x + w - 134
    c.rect(nx, y + 2, 9, 8, r=2, outline=t["queue"], width=1)
    c.mtext(nx + 13, y + 6, "Claude / GPT 无价格", 9, t["faint"], anchor="lm")


def draw_charts(c, x0, y0, cw, ch):
    gap = 10
    rowh = (ch - gap) / 2
    lw = (cw - gap) * .58
    rw = cw - gap - lw

    panel(c, x0, y0, lw, rowh, "累计输出 token", "x = step " + DOT + " 一线一赛道")
    chart_trend(c, x0 + 13, y0 + 30, lw - 26, rowh - 36)

    panel(c, x0 + lw + gap, y0, rw, rowh, "token 构成", "堆叠")
    chart_comp(c, x0 + lw + gap + 13, y0 + 30, rw - 26, rowh - 36)

    y1 = y0 + rowh + gap
    panel(c, x0, y1, lw, rowh, "时间线", "起止与状态")
    chart_gantt(c, x0 + 13, y1 + 30, lw - 26, rowh - 36)

    panel(c, x0 + lw + gap, y1, rw, rowh, "估算成本", "无价格模型显灰")
    chart_cost(c, x0 + lw + gap + 13, y1 + 30, rw - 26, rowh - 36)


# ---------------------------------------------------------------- detail
DIFF = [
    ("hunk", "@@ -1,12 +1,58 @@  legacy/cache.js -> src/lru.ts"),
    ("ctx", ""),
    ("del", "-function get(key) {"),
    ("del", "-  return store[key];"),
    ("del", "-}"),
    ("ctx", ""),
    ("add", "+interface Entry<V> { value: V; applied: number }"),
    ("add", "+"),
    ("add", "+export class LRU<K, V> {"),
    ("add", "+  private map = new Map<K, Entry<V>>();"),
    ("add", "+  private tick = 0;"),
    ("add", "+"),
    ("add", "+  constructor(private readonly capacity: number) {"),
    ("add", "+    if (capacity <= 0) throw new RangeError('capacity');"),
    ("add", "+  }"),
    ("add", "+"),
    ("add", "+  get(key: K): V | undefined {"),
    ("add", "+    const e = this.map.get(key);"),
    ("add", "+    if (!e) return undefined;"),
    ("add", "+    e.applied = ++this.tick;   // refresh recency"),
    ("add", "+    return e.value;"),
]


def draw_detail(c, x0, y0, w, h):
    t = c.t
    c.rect(x0, y0, w, h, fill=t["surface2"])
    c.line(x0, y0 - .5, x0 + w, y0 - .5, t["soft"])

    tabs = ("产物", "Diff", "最终回答", "事件流")
    tx, ty = x0 + 14, y0 + 7
    for i, lab in enumerate(tabs):
        tw_ = c.mtw(lab, 12) + 24
        if i == 0:
            c.rect(tx, ty, tw_, 30, r=7, fill=t["surface"], outline=t["soft"])
            c.rect(tx, ty + 28, tw_, 3, fill=t["surface"])
            c.mtext(tx + tw_ / 2, ty + 15, lab, 12, t["text"], anchor="mm")
        else:
            c.mtext(tx + tw_ / 2, ty + 15, lab, 12, t["dim"], anchor="mm")
        tx += tw_ + 2

    c.mtext(x0 + w - 15, ty + 15, "当前：" + "DeepSeek V4.1 Flash", 11.5, t["faint"], anchor="rm")
    c.line(x0, ty + 30, x0 + w, ty + 30, t["soft"])

    by = ty + 31
    bh = h - (by - y0)

    treew = 214
    c.rect(x0, by, treew, bh, fill=t["surface"])
    c.line(x0 + treew - .5, by, x0 + treew - .5, by + bh, t["soft"])

    tx, tyy = x0 + 13, by + 11
    c.mtext(tx, tyy, "workspace", 11.5, t["dim"])
    c.mtext(x0 + treew - 13, tyy, "6 文件", 10.5, t["faint"], anchor="ra")
    tyy += 20
    for ind, rel, sz in ((0, "src/", "4.1 KB"), (1, "lru.ts", "2.8 KB"),
                         (1, "index.ts", "1.3 KB"), (0, "lru.test.ts", "3.4 KB"),
                         (0, "README.md", "0.9 KB"), (0, "package.json", "0.6 KB")):
        g_file(c, tx + 6 + ind * 13, tyy + 7, 10, t["faint"])
        c.text(tx + 15 + ind * 13, tyy + 7, rel, 11.5, t["text"], mono=True, anchor="lm")
        c.text(x0 + treew - 13, tyy + 7, sz, 10.5, t["faint"], mono=True, anchor="rm")
        tyy += 18

    tyy += 7
    c.line(tx, tyy, x0 + treew - 13, tyy, t["soft"])
    tyy += 10
    c.text(tx, tyy, "+412", 10.5, t["ok"], mono=True)
    c.text(tx + 30, tyy, DOT, 10.5, t["faint"])
    c.text(tx + 42, tyy, "-31", 10.5, t["err"], mono=True)

    dx, dy, lh = x0 + treew + 14, by + 9, 12.8
    right = w - treew
    for kind, line in DIFF:
        if dy > by + bh - 15:
            break
        if kind == "add":
            c.rect(x0 + treew, dy - 2, right, lh, fill=mix(t["ok"], t["surface"], .89))
            c.text(dx, dy, line, 11.5, t["ok"], mono=True)
        elif kind == "del":
            c.rect(x0 + treew, dy - 2, right, lh, fill=mix(t["err"], t["surface"], .89))
            c.text(dx, dy, line, 11.5, t["err"], mono=True)
        elif kind == "hunk":
            c.text(dx, dy, line, 11.5, t["accent"], mono=True)
        else:
            c.text(dx, dy, line, 11.5, t["faint"], mono=True)
        dy += lh


# ---------------------------------------------------------------- page
def render(name, theme):
    c = C(W, H, theme)
    t = c.t
    c.rect(0, 0, W, H, fill=t["bg"])
    draw_rail(c)
    draw_header(c)
    draw_summary(c)

    cx = RAIL + SUM
    cw = W - cx
    grid_top = HDR + 16
    colw = (cw - PAD * 2 - CARD_GAP * 2) / 3
    for i, tr in enumerate(TRACKS):
        row, col = divmod(i, 3)
        draw_card(c, tr,
                  cx + PAD + col * (colw + CARD_GAP),
                  grid_top + row * (CARD_H + CARD_GAP), colw, CARD_H)

    charts_top = grid_top + CARD_H * 2 + CARD_GAP + 14
    charts_h = (H - DETAIL) - charts_top - 10
    draw_charts(c, cx + PAD, charts_top, cw - PAD * 2, charts_h)

    draw_detail(c, cx, H - DETAIL, cw, DETAIL)
    c.save(os.path.join(SHOTS, f"arena-{name}.png"))


if __name__ == "__main__":
    render("dark", DARK)
    render("light", LIGHT)
