#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Glyph + font helpers for the Arena mockups."""

import os
import math
from PIL import ImageFont

FONTS = r"C:\Windows\Fonts"
SS = 3

_fc = {}


def F(size, bold=False):
    k = ("f", size, bold)
    if k not in _fc:
        name = "msyhbd.ttc" if bold else "msyh.ttc"
        _fc[k] = ImageFont.truetype(os.path.join(FONTS, name), int(size * SS))
    return _fc[k]


def M(size, bold=False):
    k = ("m", size, bold)
    if k not in _fc:
        name = "consolab.ttf" if bold else "consola.ttf"
        _fc[k] = ImageFont.truetype(os.path.join(FONTS, name), int(size * SS))
    return _fc[k]


def mix(a, b, t):
    return tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))


def tints(base, bg):
    return [base, mix(base, bg, .34), mix(base, bg, .66)]


# ───────────────────────────────────────── glyphs (centred on cx,cy)
def g_arena(c, cx, cy, s, col):
    r = s * .52
    w = max(1, int(1.7 * SS))
    c.d.arc([(cx - r) * SS, (cy - r * .8) * SS, (cx + r) * SS, (cy + r * .8) * SS],
            start=197, end=343, fill=col, width=w)
    c.d.arc([(cx - r) * SS, (cy - r * .8) * SS, (cx + r) * SS, (cy + r * .8) * SS],
            start=17, end=163, fill=col, width=w)
    c.circle(cx, cy, s * .15, fill=col)


def g_chat(c, cx, cy, s, col):
    w = max(1, int(1.6 * SS))
    for dy, xr in ((-s * .30, .40), (0, .40), (s * .30, .20)):
        c.d.line([(cx - s * xr) * SS, (cy + dy) * SS,
                  (cx + s * xr) * SS, (cy + dy) * SS], fill=col, width=w)


def g_folder(c, cx, cy, s, col):
    w = max(1, int(1.4 * SS))
    h = s * .78
    c.d.line([(cx - h) * SS, (cy - h * .55) * SS, (cx - h) * SS, (cy + h * .5) * SS,
              (cx + h) * SS, (cy + h * .5) * SS, (cx + h) * SS, (cy - h * .12) * SS,
              (cx - h * .1) * SS, (cy - h * .12) * SS,
              (cx - h * .34) * SS, (cy - h * .55) * SS, (cx - h) * SS, (cy - h * .55) * SS],
             fill=col, width=w, joint="curve")


def g_gear(c, cx, cy, s, col):
    c.circle(cx, cy, s * .27, outline=col, width=max(1, int(1.4 * SS)))
    for a in range(0, 360, 45):
        ra = math.radians(a)
        c.d.line([(cx + math.cos(ra) * s * .40) * SS, (cy + math.sin(ra) * s * .40) * SS,
                  (cx + math.cos(ra) * s * .56) * SS, (cy + math.sin(ra) * s * .56) * SS],
                 fill=col, width=max(1, int(1.4 * SS)))


def g_plus(c, cx, cy, s, col, w=1.9):
    ww = max(1, int(w * SS))
    c.d.line([(cx - s / 2) * SS, cy * SS, (cx + s / 2) * SS, cy * SS], fill=col, width=ww)
    c.d.line([cx * SS, (cy - s / 2) * SS, cx * SS, (cy + s / 2) * SS], fill=col, width=ww)


def g_dl(c, cx, cy, s, col):
    w = max(1, int(1.6 * SS))
    c.d.line([cx * SS, (cy - s * .42) * SS, cx * SS, (cy + s * .14) * SS], fill=col, width=w)
    c.d.line([(cx - s * .32) * SS, (cy - s * .08) * SS, cx * SS, (cy + s * .26) * SS],
             fill=col, width=w)
    c.d.line([(cx + s * .32) * SS, (cy - s * .08) * SS, cx * SS, (cy + s * .26) * SS],
             fill=col, width=w)
    c.d.line([(cx - s / 2) * SS, (cy + s * .46) * SS, (cx + s / 2) * SS, (cy + s * .46) * SS],
             fill=col, width=w)


def g_file(c, cx, cy, s, col):
    h, w = s * .62, s * .5
    c.d.line([(cx - w / 2) * SS, (cy - h / 2) * SS, (cx + w * .1) * SS, (cy - h / 2) * SS,
              (cx + w / 2) * SS, (cy - h * .18) * SS, (cx + w / 2) * SS, (cy + h / 2) * SS,
              (cx - w / 2) * SS, (cy + h / 2) * SS, (cx - w / 2) * SS, (cy - h / 2) * SS],
             fill=col, width=max(1, int(1.15 * SS)), joint="curve")


def g_chev(c, cx, cy, s, col):
    w = max(1, int(1.5 * SS))
    c.d.line([(cx - s * .3) * SS, (cy - s * .14) * SS, cx * SS, (cy + s * .14) * SS],
             fill=col, width=w)
    c.d.line([(cx + s * .3) * SS, (cy - s * .14) * SS, cx * SS, (cy + s * .14) * SS],
             fill=col, width=w)


def g_check(c, cx, cy, s, col):
    w = max(1, int(1.7 * SS))
    c.d.line([(cx - s * .32) * SS, cy * SS, (cx - s * .06) * SS, (cy + s * .26) * SS],
             fill=col, width=w)
    c.d.line([(cx - s * .06) * SS, (cy + s * .26) * SS, (cx + s * .34) * SS, (cy - s * .26) * SS],
             fill=col, width=w)


def g_close(c, cx, cy, s, col):
    w = max(1, int(1.4 * SS))
    c.d.line([(cx - s * .26) * SS, (cy - s * .26) * SS, (cx + s * .26) * SS, (cy + s * .26) * SS],
             fill=col, width=w)
    c.d.line([(cx + s * .26) * SS, (cy - s * .26) * SS, (cx - s * .26) * SS, (cy + s * .26) * SS],
             fill=col, width=w)


def g_doc(c, cx, cy, s, col):
    g_file(c, cx, cy, s, col)
