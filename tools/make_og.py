#!/usr/bin/env python3
"""ORBIT SNAP — OG 공유 카드(1200x630) 생성 스크립트."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math

W, H = 1200, 630
BG = (5, 6, 8)
CYAN = (125, 249, 255)
EMERALD = (61, 255, 178)
GOLD = (255, 209, 102)

FONT_KR = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
FONT_MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"
FONT_MONO_B = "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf"


def radial(w, h, color, cx, cy, r, power=2.0):
    img = Image.new("RGB", (w, h), (0, 0, 0))
    px = img.load()
    for y in range(h):
        for x in range(w):
            d = math.hypot(x - cx, y - cy) / r
            if d >= 1:
                continue
            v = (1 - d) ** power
            px[x, y] = (int(color[0] * v), int(color[1] * v), int(color[2] * v))
    return img


def spaced_text(draw, xy, text, font, fill, tracking=0):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + tracking
    return x - tracking - xy[0]


img = Image.new("RGB", (W, H), BG)

# 은은한 배경 글로우
glow = radial(W, H, (16, 40, 38), W * 0.34, H * 0.42, W * 0.8, 2.1)
img = Image.blend(img, glow, 0.82)
glow2 = radial(W, H, (12, 30, 44), W * 0.78, H * 0.5, W * 0.55, 2.0)
img = Image.blend(img, glow2, 0.55)

# 격자
grid = Image.new("RGB", (W, H), (0, 0, 0))
gd = ImageDraw.Draw(grid)
step = 60
for x in range(0, W + step, step):
    gd.line([(x, 0), (x, H)], fill=(11, 14, 16))
for y in range(0, H + step, step):
    gd.line([(0, y), (W, y)], fill=(11, 14, 16))
img = Image.blend(img, grid, 0.5)

draw = ImageDraw.Draw(img, "RGBA")

# 프레임
draw.rectangle([26, 26, W - 27, H - 27], outline=(255, 255, 255, 26), width=1)
tl = 34
for (cx, cy, dx, dy) in [(26, 26, 1, 1), (W - 27, 26, -1, 1), (26, H - 27, 1, -1), (W - 27, H - 27, -1, -1)]:
    draw.line([(cx, cy), (cx + dx * tl, cy)], fill=EMERALD + (160,), width=2)
    draw.line([(cx, cy), (cx, cy + dy * tl)], fill=EMERALD + (160,), width=2)

f_title = ImageFont.truetype(FONT_MONO_B, 86)
f_kor = ImageFont.truetype(FONT_KR, 27)
f_kor_s = ImageFont.truetype(FONT_KR, 23)
f_small = ImageFont.truetype(FONT_MONO, 15)
f_tag = ImageFont.truetype(FONT_MONO, 13)

LEFT = 88

# 상단 라벨
draw.ellipse([LEFT, 118, LEFT + 8, 126], fill=EMERALD + (255,))
spaced_text(draw, (LEFT + 18, 110), "RHYTHM ARCADE  ·  1 TAP SNAP", f_tag, (140, 148, 160), 3.0)

# 타이틀
y = 156
title = "ORBIT SNAP"
tracking = 4
x = LEFT
for ch in title:
    draw.text((x + 1, y + 2), ch, font=f_title, fill=(0, 0, 0, 140))
    x += draw.textlength(ch, font=f_title) + tracking
x = LEFT
for i, ch in enumerate(title):
    col = (238, 242, 246, 255) if i < 6 else (61, 255, 178, 255)
    draw.text((x, y), ch, font=f_title, fill=col)
    x += draw.textlength(ch, font=f_title) + tracking

# 구분선
draw.line([(LEFT, 282), (LEFT + 150, 282)], fill=EMERALD + (210,), width=2)
draw.line([(LEFT + 150, 282), (LEFT + 196, 282)], fill=GOLD + (210,), width=2)

# 카피
draw.text((LEFT, 308), "겹치는 순간, 한 번의 탭.", font=f_kor, fill=(232, 238, 242, 255))
draw.text((LEFT, 352), "회전하는 네온 궤도 위 펄스가 타깃 아크에 겹치는 순간 스냅하라.", font=f_kor_s,
          fill=(136, 143, 156, 255))

# 스펙 라인
draw.text((LEFT, 434), "1 TAP START", font=f_small, fill=(164, 172, 184, 255))
draw.text((LEFT + 200, 434), "60 FPS", font=f_small, fill=(164, 172, 184, 255))
draw.text((LEFT + 320, 434), "F ~ SSS+ RANK", font=f_small, fill=(164, 172, 184, 255))
draw.text((LEFT + 490, 434), "FREE", font=f_small, fill=(164, 172, 184, 255))
draw.line([(LEFT, 468), (LEFT + 560, 468)], fill=(255, 255, 255, 18), width=1)

# 주소
draw.text((LEFT, 492), "appl3juic2.github.io/orbit-snap", font=f_small, fill=(98, 106, 118, 255))

# ---- 궤도 그래픽 ----
CX, CY, R = 922, 316, 152

# 글로우 레이어
fl = Image.new("RGBA", (W, H), (0, 0, 0, 0))
fd = ImageDraw.Draw(fl)
fd.ellipse([CX - 230, CY - 230, CX + 230, CY + 230], fill=(16, 60, 48, 40))
# 아크 글로우
a0 = math.radians(-90 - 28)
a1 = math.radians(-90 + 28)
fd.arc([CX - R, CY - R, CX + R, CY + R], -118, -62, fill=EMERALD + (150,), width=44)
fl = fl.filter(ImageFilter.GaussianBlur(22))
img.paste(Image.alpha_composite(img.convert("RGBA"), fl).convert("RGB"), (0, 0))
draw = ImageDraw.Draw(img, "RGBA")

# 바깥 트랙 / 링
draw.ellipse([CX - R - 16, CY - R - 16, CX + R + 16, CY + R + 16], outline=(255, 255, 255, 12), width=26)
draw.ellipse([CX - R, CY - R, CX + R, CY + R], outline=(255, 255, 255, 40), width=2)

# 눈금
for i in range(48):
    ang = math.radians(i * 360 / 48)
    major = i % 4 == 0
    r1 = R + 22
    r2 = r1 + (15 if major else 7)
    col = (255, 255, 255, 70) if major else (255, 255, 255, 34)
    draw.line([(CX + math.cos(ang) * r1, CY + math.sin(ang) * r1),
               (CX + math.cos(ang) * r2, CY + math.sin(ang) * r2)], fill=col, width=1)

# 안쪽 점선 궤도
for i in range(0, 360, 6):
    s = math.radians(i)
    e = math.radians(i + 2.4)
    rr = R * 0.86
    draw.line([(CX + math.cos(s) * rr, CY + math.sin(s) * rr),
               (CX + math.cos(e) * rr, CY + math.sin(e) * rr)], fill=CYAN + (36,), width=1)

# 타깃 아크 (에메랄드)
draw.arc([CX - R, CY - R, CX + R, CY + R], -118, -62, fill=EMERALD + (245,), width=18)
draw.arc([CX - R, CY - R, CX + R, CY + R], -112, -68, fill=(225, 255, 244, 210), width=4)
# PERFECT 존 (골드)
draw.arc([CX - R, CY - R, CX + R, CY + R], -105.6, -74.4, fill=GOLD + (250,), width=8)
# 중앙 노치
nx, ny = CX + math.cos(math.radians(-90)), CY + math.sin(math.radians(-90))
draw.line([(nx, CY - R + 24), (nx, CY - R - 32)], fill=(255, 228, 160, 245), width=3)

# 아크 양끝 다이아몬드
for deg in (-118, -62):
    px = CX + math.cos(math.radians(deg)) * R
    py = CY + math.sin(math.radians(deg)) * R
    s = 7
    draw.polygon([(px, py - s), (px + s, py), (px, py + s), (px - s, py)], fill=(190, 255, 230, 250))

# 펄스 + 트레일 (오른쪽 아래에서 아크로 접근)
pa = math.radians(22)
for i in range(16):
    f = i / 16
    ta = pa - (i + 1) * 0.045
    al = int(90 * (1 - f) ** 2 + 8)
    rr = R
    px = CX + math.cos(ta) * rr
    py = CY + math.sin(ta) * rr
    w = int(16 * (1 - f * 0.8))
    draw.ellipse([px - w / 2, py - w / 2, px + w / 2, py + w / 2], fill=CYAN + (al,))
px = CX + math.cos(pa) * R
py = CY + math.sin(pa) * R
for rr, al in [(46, 26), (34, 44), (22, 70)]:
    draw.ellipse([px - rr, py - rr, px + rr, py + rr], fill=CYAN + (al,))
draw.ellipse([px - 19, py - 19, px + 19, py + 19], outline=CYAN + (150,), width=2)
draw.ellipse([px - 11, py - 11, px + 11, py + 11], fill=(235, 254, 255, 255))
draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(255, 255, 255, 255))

# 안쪽 진행 링 + 콤보 텍스트
rr = R * 0.58
draw.ellipse([CX - rr, CY - rr, CX + rr, CY + rr], outline=(255, 255, 255, 22), width=3)
draw.arc([CX - rr, CY - rr, CX + rr, CY + rr], -90, 20, fill=GOLD + (230,), width=4)

f_c = ImageFont.truetype(FONT_MONO_B, 42)
f_cl = ImageFont.truetype(FONT_MONO, 11)
tw = draw.textlength("12", font=f_c)
draw.text((CX - tw / 2, CY - 26), "12", font=f_c, fill=(242, 246, 251, 255))
lab = "C O M B O"
lw = draw.textlength(lab, font=f_cl)
draw.text((CX - lw / 2, CY - 64), lab, font=f_cl, fill=(138, 143, 156, 255))
mt = "×2.0"
mw = draw.textlength(mt, font=f_cl)
draw.text((CX - mw / 2, CY + 30), mt, font=f_cl, fill=GOLD + (255,))

# 아크 주변 파티클
sparks = [(-205, -150, 3), (-120, -200, 4), (30, -205, 3), (-230, -60, 2), (-190, 40, 3), (-235, 120, 2)]
for (dx, dy, sz) in sparks:
    sx, sy = CX + dx, CY + dy
    draw.ellipse([sx - sz, sy - sz, sx + sz, sy + sz], fill=(255, 224, 150, 210) if sz % 2 else (150, 255, 228, 210))

img.save("/workspace/projects/orbit-snap/og.png", "PNG", optimize=True)
print("saved", img.size)
