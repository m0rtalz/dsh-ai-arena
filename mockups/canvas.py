#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Shared canvas + theme for the Arena mockups."""

import math
from PIL import Image, ImageDraw

from kit import F, M, SS

DARK = dict(
    bg=(23, 23, 26), surface=(31, 31, 35), surface2=(38, 38, 43), surface3=(45, 45, 51),
    border=(56, 56, 63), soft=(45, 45, 51),
    text=(237, 237, 240), dim=(160, 160, 169), faint=(108, 108, 118),
    accent=(94, 152, 246), accentBg=(37, 57, 95),
    ok=(74, 191, 133), warn=(222, 165, 74), err=(218, 108, 108), queue=(122, 122, 134),
    grid=(45, 45, 52), rowAlt=(36, 36, 41),
)
LIGHT = dict(
    bg=(249, 249, 250), surface=(255, 255, 255), surface2=(245, 245, 247), surface3=(236, 236, 240),
    border=(219, 219, 224), soft=(231, 231, 235),
    text=(25, 25, 29), dim=(106, 106, 116), faint=(148, 148, 158),
    accent=(37, 99, 214), accentBg=(225, 235, 253),
    ok=(30, 152, 98), warn=(174, 118, 22), err=(198, 60, 60), queue=(148, 148, 158),
    grid=(229, 229, 233), rowAlt=(248, 248, 250),
)


def _runs(s):
    """Split into [(is_ascii, text)] runs so CJK never hits the mono font."""
    out, buf, mode = [], "", None
    for ch in str(s):
        a = ord(ch) < 128
        if mode is None or a == mode:
            buf += ch
            mode = a
        else:
            out.append((mode, buf))
            buf, mode = ch, a
    if buf:
        out.append((mode, buf))
    return out


class C:
    """Canvas with CSS-like logical coordinates."""

    def __init__(self, w, h, t):
        self.w, self.h, self.t = w, h, t
        self.img = Image.new("RGB", (w * SS, h * SS), t["bg"])
        self.d = ImageDraw.Draw(self.img)

    # geometry
    def rect(self, x, y, w, h, fill=None, outline=None, r=0, width=1):
        if w <= 0 or h <= 0:
            return
        box = [x * SS, y * SS, (x + w) * SS - 1, (y + h) * SS - 1]
        if r:
            self.d.rounded_rectangle(box, radius=max(1, int(r * SS)), fill=fill,
                                     outline=outline, width=max(1, int(width * SS)))
        else:
            self.d.rectangle(box, fill=fill, outline=outline, width=max(1, int(width * SS)))

    def line(self, x1, y1, x2, y2, color, width=1, dash=None):
        if not dash:
            self.d.line([x1 * SS, y1 * SS, x2 * SS, y2 * SS], fill=color,
                        width=max(1, int(width * SS)))
            return
        total = math.hypot(x2 - x1, y2 - y1)
        if total <= 0:
            return
        ux, uy = (x2 - x1) / total, (y2 - y1) / total
        on, off = dash
        pos = 0.0
        while pos < total:
            e = min(pos + on, total)
            self.d.line([(x1 + ux * pos) * SS, (y1 + uy * pos) * SS,
                         (x1 + ux * e) * SS, (y1 + uy * e) * SS],
                        fill=color, width=max(1, int(width * SS)))
            pos += on + off

    def poly(self, pts, color, width=2):
        if len(pts) < 2:
            return
        self.d.line([(x * SS, y * SS) for x, y in pts], fill=color,
                    width=max(1, int(width * SS)), joint="curve")

    def circle(self, cx, cy, r, fill=None, outline=None, width=1):
        self.d.ellipse([(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS],
                       fill=fill, outline=outline, width=max(1, int(width * SS)))

    # measurement
    def tw(self, s, size=13, bold=False, mono=False):
        f = M(size, bold) if mono else F(size, bold)
        return self.d.textlength(str(s), font=f) / SS

    def mtw(self, s, size=13, bold=False):
        return sum(self.d.textlength(t, font=(M if a else F)(size, bold)) / SS
                   for a, t in _runs(s))

    # text
    def text(self, x, y, s, size=13, color=None, bold=False, mono=False,
             anchor="la", maxw=None):
        f = M(size, bold) if mono else F(size, bold)
        s = str(s)
        if maxw and self.d.textlength(s, font=f) / SS > maxw:
            while s and self.d.textlength(s + "...", font=f) / SS > maxw:
                s = s[:-1]
            s += "..."
        self.d.text((x * SS, y * SS), s, font=f, fill=color or self.t["text"], anchor=anchor)

    def mtext(self, x, y, s, size=13, color=None, bold=False, anchor="la"):
        """Mixed ASCII/CJK text: ASCII runs use Consolas, CJK runs use YaHei."""
        color = color or self.t["text"]
        runs = _runs(s)
        widths = [self.d.textlength(t, font=(M if a else F)(size, bold)) / SS
                  for a, t in runs]
        total = sum(widths)
        if anchor[0] == "r":
            cx = x - total
        elif anchor[0] == "m":
            cx = x - total / 2
        else:
            cx = x
        va = "l" + (anchor[1] if len(anchor) > 1 else "a")
        for (is_ascii, txt), w in zip(runs, widths):
            f = M(size, bold) if is_ascii else F(size, bold)
            self.d.text((cx * SS, y * SS), txt, font=f, fill=color, anchor=va)
            cx += w
        return total

    # composite
    def card(self, x, y, w, h, fill=None, outline=None, r=11):
        self.rect(x, y, w, h, fill=fill or self.t["surface"],
                  outline=outline or self.t["soft"], r=r)

    def badge(self, x, y, label, fg, bg, size=10.5, padx=8, h=19):
        w = self.mtw(label, size, bold=True) + padx * 2
        self.rect(x, y, w, h, fill=bg, r=h / 2)
        self.mtext(x + w / 2, y + h / 2, label, size, fg, bold=True, anchor="mm")
        return w

    def save(self, path):
        img = self.img.resize((self.img.width // SS, self.img.height // SS), Image.LANCZOS)
        img.save(path)
        print("wrote", path, img.size)
