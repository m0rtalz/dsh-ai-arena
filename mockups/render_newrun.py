#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""New Run dialog mockup, dark + light.

Run:  python render_newrun.py
Out:  shots/newrun-dark.png, shots/newrun-light.png
"""

import os

from kit import (mix, g_arena, g_chat, g_folder, g_gear, g_plus, g_file,
                 g_chev, g_check, g_close)
from canvas import C, DARK, LIGHT

HERE = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(HERE, "shots")
os.makedirs(SHOTS, exist_ok=True)

W, H = 1180, 820
RAIL = 52
DOT = "\u00b7"
EMD = "\u2014"

# mirrors ModelCatalog: provider -> models -> efforts
CATALOG = [
    dict(id="deepseek", name="DeepSeek", models=[
        dict(id="deepseek-v4.1-flash", name="DeepSeek V4.1 Flash",
             efforts=[("off", "关闭"), ("low", "低"), ("medium", "中"), ("high", "高")],
             dflt="medium"),
        dict(id="deepseek-v4.1-pro", name="DeepSeek V4.1 Pro",
             efforts=[("low", "低"), ("medium", "中"), ("high", "高")], dflt="high"),
    ]),
    dict(id="kimi", name="Kimi", models=[
        dict(id="kimi-k2-0905", name="Kimi K2", efforts=None, dflt=None),
        dict(id="kimi-k2-thinking", name="Kimi K2 Thinking",
             efforts=[("low", "低"), ("medium", "中")], dflt="medium"),
    ]),
    dict(id="zhipu", name="智谱", models=[
        dict(id="glm-4.6", name="GLM-4.6",
             efforts=[("off", "关闭"), ("low", "低"), ("medium", "中"), ("high", "高")],
             dflt="high"),
    ]),
]

PICKED = [("deepseek", "deepseek-v4.1-flash", "medium"),
          ("kimi", "kimi-k2-0905", None)]


def prov_name(pid):
    for g in CATALOG:
        if g["id"] == pid:
            return g["name"]
    return pid


def model_info(pid, mid):
    for g in CATALOG:
        if g["id"] == pid:
            for m in g["models"]:
                if m["id"] == mid:
                    return m
    return None


def eff_name(pid, mid, eid):
    m = model_info(pid, mid)
    if not m or not m["efforts"] or not eid:
        return EMD
    for k, n in m["efforts"]:
        if k == eid:
            return n
    return EMD


# ---------------------------------------------------------------- shell
def draw_shell(c):
    t = c.t
    c.rect(0, 0, W, H, fill=t["bg"])

    # left rail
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


def draw_dialog(c, x, y, w, h):
    t = c.t
    for i in range(14, 0, -2):
        c.rect(x - i, y - i + 3, w + i * 2, h + i * 2, r=16,
               fill=mix(t["bg"], (0, 0, 0) if c.t is DARK else (120, 120, 130), .10))

    c.rect(x, y, w, h, r=14, fill=t["surface"], outline=t["border"])
    c.line(x + 14, y + 47, x + w - 14, y + 47, t["soft"])

    c.mtext(x + 20, y + 22, "新建 Run", 15, t["text"], bold=True, anchor="lm")
    c.mtext(x + 20 + c.mtw("新建 Run", 15, bold=True) + 12, y + 22,
            "同一 preset " + DOT + " 同一工具集 " + DOT + " 每赛道各建一个会话",
            11.5, t["faint"], anchor="lm")
    g_close(c, x + w - 24, y + 22, 13, t["faint"])
    return y + 48


# ---------------------------------------------------------------- form
def draw_form(c, x, y, w, h):
    t = c.t
    px = x + 20
    fw = w - 40
    cy = y + 16

    # --- prompt
    c.mtext(px, cy, "任务提示词", 11.5, t["dim"], bold=True)
    c.mtext(px + c.mtw("任务提示词", 11.5, bold=True) + 8, cy + 1,
            "文本与文件都会按赛道各复制一份", 10.5, t["faint"])
    cy += 20
    boxh = 86
    c.rect(px, cy, fw, boxh, r=9, fill=t["surface2"], outline=t["border"])
    lines = [
        "把 cache.js 改造成带 LRU 淘汰的实现，键值类型保持 generic，",
        "补单元测试覆盖：命中刷新、容量淘汰、并发 get/set。",
        "",
        "文件在 task/files/ 下，产出写到 workspace/。",
    ]
    ly = cy + 12
    for i, s in enumerate(lines):
        c.mtext(px + 13, ly, s, 12, t["text"] if i < 2 else t["faint"])
        ly += 18
    c.rect(px + 13, ly + 1, 1.5, 13, fill=t["accent"])
    cy += boxh + 14

    # --- attachments
    c.mtext(px, cy, "附带文件", 11.5, t["dim"], bold=True)
    c.mtext(px + c.mtw("附带文件", 11.5, bold=True) + 8, cy + 1,
            "拖入 / 选择文件 / 选择整个目录", 10.5, t["faint"])
    cy += 19
    chip_h = 58
    c.rect(px, cy, fw, chip_h, r=9, fill=t["surface2"], outline=t["border"])
    chx = px + 8
    for name in ("spec.md", "legacy/cache.js"):
        cw = c.mtw(name, 11) + 44
        c.rect(chx, cy + 7, cw, 21, r=6, fill=t["surface3"])
        g_file(c, chx + 10, cy + 17.5, 10, t["dim"])
        c.mtext(chx + 19, cy + 17.5, name, 11, t["text"], anchor="lm")
        g_close(c, chx + cw - 10, cy + 17.5, 9, t["faint"])
        chx += cw + 6
    c.mtext(px + 12, cy + 43,
            "共 2 个文件 " + DOT + " 10.0 KB " + DOT + " 提交后复制到每条赛道的 task/files/",
            10.5, t["faint"])
    cy += chip_h + 14

    # --- base dir + timeout
    half = (fw - 14) / 2
    c.mtext(px, cy, "基准目录", 11.5, t["dim"], bold=True)
    c.mtext(px + half + 14, cy, "限时（留空不限）", 11.5, t["dim"], bold=True)
    cy += 20
    c.rect(px, cy, half, 34, r=8, fill=t["surface2"], outline=t["border"])
    g_folder(c, px + 15, cy + 17, 13, t["dim"])
    c.mtext(px + 27, cy + 17, "D:\\对比实验\\2026-12", 12, t["text"], anchor="lm")
    c.mtext(px + half - 30, cy + 17, "选择", 11.5, t["accent"], anchor="rm")

    c.rect(px + half + 14, cy, half, 34, r=8, fill=t["surface2"], outline=t["border"])
    c.mtext(px + half + 28, cy + 17, "不限时", 12, t["faint"], anchor="lm")
    c.mtext(px + half + 14 + half - 14, cy + 17, "分钟", 11, t["faint"], anchor="rm")

    c.mtext(px + 2, cy + 44, "将在其下创建 arena-run-20261221-092406/", 10.5, t["faint"])
    c.mtext(px + half + 16, cy + 44, "填数字则从该赛道启动时刻起算", 10.5, t["faint"])
    cy += 62

    # --- track picker
    c.line(px, cy, px + fw, cy, t["soft"])
    cy += 14
    c.mtext(px, cy, "赛道", 11.5, t["dim"], bold=True)
    c.mtext(px + c.mtw("赛道", 11.5, bold=True) + 8, cy + 1,
            "provider " + DOT + " model " + DOT + " 思考强度，选项来自 DSH 已接入的模型目录",
            10.5, t["faint"])
    cy += 20

    for pid, mid, eid in PICKED:
        c.rect(px, cy, fw, 38, r=8, fill=t["surface2"], outline=t["soft"])
        c.rect(px + 12, cy + 12, 15, 15, r=4, fill=t["accent"])
        g_check(c, px + 19.5, cy + 19.5, 11, (255, 255, 255))
        pn = prov_name(pid)
        pw = c.mtw(pn, 11) + 18
        c.rect(px + 36, cy + 11, pw, 17, r=5, fill=t["surface3"])
        c.mtext(px + 36 + pw / 2, cy + 19.5, pn, 11, t["text"], anchor="mm")
        c.mtext(px + 36 + pw + 10, cy + 19.5, model_info(pid, mid)["name"], 12,
                t["text"], anchor="lm")
        en = eff_name(pid, mid, eid)
        has = model_info(pid, mid)["efforts"] is not None
        sw = 78
        sx = px + fw - sw - 12
        if has:
            c.rect(sx, cy + 9, sw, 20, r=6, fill=t["surface3"])
            c.mtext(sx + 9, cy + 19.5, "思考 " + en, 10.5, t["text"], anchor="lm")
            g_chev(c, sx + sw - 11, cy + 19.5, 10, t["faint"])
        else:
            c.mtext(sx + sw / 2, cy + 19.5, "无思考档位", 10.5, t["faint"], anchor="mm")
        cy += 44

    for pid, mid in (("zhipu", "glm-4.6"), ("kimi", "kimi-k2-thinking")):
        c.rect(px, cy, fw, 38, r=8, fill=t["surface"])
        c.rect(px + 12, cy + 12, 15, 15, r=4, outline=t["border"], width=1.4)
        pn = prov_name(pid)
        pw = c.mtw(pn, 11) + 18
        c.rect(px + 36, cy + 11, pw, 17, r=5, fill=t["surface3"])
        c.mtext(px + 36 + pw / 2, cy + 19.5, pn, 11, t["dim"], anchor="mm")
        c.mtext(px + 36 + pw + 10, cy + 19.5, model_info(pid, mid)["name"], 12,
                t["dim"], anchor="lm")
        m = model_info(pid, mid)
        en = eff_name(pid, mid, m["dflt"])
        sw = 78
        sx = px + fw - sw - 12
        c.rect(sx, cy + 9, sw, 20, r=6, fill=t["surface2"])
        c.mtext(sx + 9, cy + 19.5, "思考 " + en, 10.5, t["faint"], anchor="lm")
        g_chev(c, sx + sw - 11, cy + 19.5, 10, t["faint"])
        cy += 44

    return cy


def draw_footer(c, x, y, w):
    t = c.t
    c.line(x + 14, y - 1, x + w - 14, y - 1, t["soft"])

    c.mtext(x + 20, y + 17,
            "已选 2 条赛道 " + DOT + " 2 条同时出发 " + DOT + " 不限时",
            11.5, t["faint"], anchor="lm")

    bx = x + w - 20
    bw = 88
    c.rect(bx - bw, y + 8, bw, 32, r=8, fill=t["accent"])
    c.mtext(bx - bw / 2, y + 24, "开始对比", 12.5, (255, 255, 255), bold=True, anchor="mm")
    bx -= bw + 8

    bw = 68
    c.rect(bx - bw, y + 8, bw, 32, r=8, fill=t["surface2"], outline=t["border"])
    c.mtext(bx - bw / 2, y + 24, "取消", 12.5, t["text"], anchor="mm")


# ---------------------------------------------------------------- page
def render(name, theme):
    c = C(W, H, theme)
    draw_shell(c)

    dw, dh = 720, 700
    dx, dy = (W - RAIL - dw) / 2 + RAIL, (H - dh) / 2
    body_top = draw_dialog(c, dx, dy, dw, dh)

    footer_h = 50
    draw_form(c, dx, body_top, dw, dh - (body_top - dy) - footer_h)
    draw_footer(c, dx, dy + dh - footer_h, dw)

    c.save(os.path.join(SHOTS, f"newrun-{name}.png"))


if __name__ == "__main__":
    render("dark", DARK)
    render("light", LIGHT)
