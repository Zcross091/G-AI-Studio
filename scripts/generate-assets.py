"""Render G AI Studio banner + feature artwork with Pillow.

AI image generation is unavailable (provider balance gate), so these assets
are drawn programmatically in the app's design system: #0B0D11 canvas,
#12151B surfaces, #232834 hairlines, #4F8BFF accent, diamond logo motif
from public/icon.svg. Output: public/images/{banner.png,feature-*.jpg}.
"""

import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "images")
os.makedirs(OUT, exist_ok=True)

CANVAS = (11, 13, 17)
SURFACE = (18, 21, 27)
ELEVATED = (24, 28, 36)
HAIRLINE = (35, 40, 50)
TEXT = (241, 245, 249)
TEXT2 = (203, 213, 225)
MUTED = (148, 163, 184)
FAINT = (100, 116, 139)
ACCENT = (79, 139, 255)
ACCENT_LT = (107, 160, 255)
ACCENT_DK = (59, 118, 246)

FONT_CANDIDATES_BOLD = [
    r"C:\Windows\Fonts\seguisb.ttf",
    r"C:\Windows\Fonts\segoeuib.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
]
FONT_CANDIDATES_REG = [
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\arial.ttf",
]


def font(size, bold=False):
    for path in FONT_CANDIDATES_BOLD if bold else FONT_CANDIDATES_REG:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, top, bottom):
    """Vertical gradient base image."""
    w, h = size
    img = Image.new("RGB", size, top)
    d = ImageDraw.Draw(img)
    for y in range(h):
        d.line([(0, y), (w, y)], fill=lerp(top, bottom, y / max(h - 1, 1)))
    return img


def glow(base, center, radius, color, strength=90):
    """Composite a soft radial glow onto base (in place)."""
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x, y = center
    d.ellipse([x - radius, y - radius, x + radius, y + radius], fill=color + (strength,))
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.55))
    base.paste(Image.alpha_composite(base.convert("RGBA"), layer).convert("RGB"), (0, 0))
    return base


def panel(draw, box, fill=SURFACE, outline=HAIRLINE, radius=18, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def text_lines(draw, x, y, widths, gap=12, height=10, color=(71, 85, 105)):
    for w in widths:
        draw.rounded_rectangle([x, y, x + w, y + height], radius=height // 2, fill=color)
        y += gap + height
    return y


def diamond(draw, cx, cy, size, color=ACCENT_LT, wd=7):
    pts = [(cx, cy - size), (cx + size * 0.75, cy), (cx, cy + size), (cx - size * 0.75, cy)]
    draw.line(pts + [pts[0]], fill=color, width=wd, joint="curve")
    r = max(4, size // 9)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=TEXT)


def window_chrome(draw, box, title):
    """Top bar with traffic dots + title for a window panel."""
    panel(draw, box)
    x0, y0, x1, _ = box
    for i, c in enumerate([(248, 81, 73), (254, 188, 45), (40, 199, 84)]):
        cx = x0 + 26 + i * 20
        draw.ellipse([cx - 6, y0 + 20, cx + 6, y0 + 32], fill=c)
    draw.text((x0 + 92, y0 + 14), title, font=font(17, bold=True), fill=TEXT2)
    draw.line([(x0 + 2, y0 + 44), (x1 - 2, y0 + 44)], fill=HAIRLINE, width=2)


def shadowed(base, box, radius=18, blur=26, offset=(0, 14), alpha=120):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = box
    d.rounded_rectangle(
        [x0 + offset[0], y0 + offset[1], x1 + offset[0], y1 + offset[1]],
        radius=radius,
        fill=(0, 0, 0, alpha),
    )
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    base.paste(Image.alpha_composite(base.convert("RGBA"), layer).convert("RGB"), (0, 0))


# ---------------------------------------------------------------- banner
def make_banner():
    W, H = 1600, 800
    img = gradient((W, H), (13, 16, 22), (8, 10, 14))
    glow(img, (1290, 330), 380, ACCENT_DK, 110)
    glow(img, (240, 700), 300, (30, 58, 120), 80)
    d = ImageDraw.Draw(img, "RGBA")

    # dotted grid, right side only
    for gx in range(880, W - 30, 44):
        for gy in range(60, H - 60, 44):
            d.ellipse([gx, gy, gx + 4, gy + 4], fill=(70, 90, 130, 90))

    # floating mini panels (right): workbench card + image card + workspace card
    def mini_panel(box, title, accent=True):
        shadowed(img, box, radius=16)
        dd = ImageDraw.Draw(img, "RGBA")
        panel(dd, box, radius=16)
        x0, y0, x1, y1 = box
        dd.text((x0 + 20, y0 + 16), title, font=font(19, bold=True), fill=TEXT)
        dd.line([(x0 + 16, y0 + 48), (x1 - 16, y0 + 48)], fill=HAIRLINE, width=2)
        return dd, box

    dd, b = mini_panel([905, 105, 1425, 395], "Gemini Workbench")
    text_lines(dd, b[0] + 24, b[1] + 72, [330, 420, 250], gap=10)
    dd.rounded_rectangle([b[0] + 24, b[1] + 168, b[0] + 300, b[1] + 196], radius=8, fill=ELEVATED)
    dd.text((b[0] + 40, b[1] + 174), "gemini-4-carbon · high thinking", font=font(16), fill=ACCENT_LT)
    text_lines(dd, b[0] + 24, b[1] + 216, [440, 380], gap=10, color=(90, 110, 140))

    dd, b = mini_panel([1015, 425, 1485, 665], "Image Studio · 4K")
    # mini landscape inside
    clip = [b[0] + 20, b[1] + 66, b[2] - 20, b[3] - 20]
    for i in range(clip[3] - clip[1]):
        t = i / max(clip[3] - clip[1] - 1, 1)
        c = lerp((124, 58, 237), (249, 115, 22), t) if t < 0.6 else lerp((249, 115, 22), (30, 27, 75), (t - 0.6) / 0.4)
        dd.line([(clip[0], clip[1] + i), (clip[2], clip[1] + i)], fill=c)
    sx, sy = clip[0] + 300, clip[1] + 52
    dd.ellipse([sx - 26, sy - 26, sx + 26, sy + 26], fill=(254, 243, 199))
    dd.polygon([(clip[0], clip[3]), (clip[0] + 150, clip[1] + 80), (clip[0] + 290, clip[3])], fill=(24, 20, 48))
    dd.polygon([(clip[0] + 220, clip[3]), (clip[0] + 360, clip[1] + 95), (clip[2], clip[3])], fill=(17, 14, 38))

    # connecting glow line between panels
    d = ImageDraw.Draw(img, "RGBA")
    d.line([(1160, 395), (1240, 425)], fill=ACCENT_LT + (160,), width=3)

    # left: logo + title + tagline + pills
    d = ImageDraw.Draw(img, "RGBA")
    diamond(d, 128, 268, 44)
    d.text((196, 222), "G AI Studio", font=font(96, bold=True), fill=TEXT)
    d.text(
        (130, 352),
        "Desktop & macOS companion for Google AI Studio",
        font=font(33),
        fill=MUTED,
    )
    d.text(
        (130, 402),
        "Gemini workbench · 4K image studio · Workspace drawer · Global shortcuts",
        font=font(25),
        fill=FAINT,
    )
    pills = ["Gemini 4", "Image Studio", "Workspace", "macOS · Windows · Linux"]
    px = 130
    for label in pills:
        f = font(20, bold=True)
        tw = d.textlength(label, font=f)
        d.rounded_rectangle([px, 476, px + tw + 36, 518], radius=21, outline=(52, 64, 92), width=2)
        d.text((px + 18, 487), label, font=f, fill=TEXT2)
        px += tw + 52
    d.line([(130, 726), (W - 130, 726)], fill=HAIRLINE, width=2)
    d.text((130, 742), "Web PWA  ·  Electron desktop apps  ·  MIT License", font=font(21), fill=FAINT)

    img.save(os.path.join(OUT, "banner.png"), optimize=True)
    print("banner.png", img.size)


# -------------------------------------------------------------- workbench
def make_workbench():
    W, H = 1280, 800
    img = gradient((W, H), (13, 16, 22), (9, 11, 15))
    glow(img, (640, 400), 520, (24, 44, 92), 90)
    box = [80, 64, 1200, 736]
    shadowed(img, box, radius=20)
    d = ImageDraw.Draw(img, "RGBA")
    window_chrome(d, box, "G AI Studio — Workbench")

    # sidebar
    d.rounded_rectangle([96, 128, 330, 720], radius=14, fill=(16, 19, 25), outline=HAIRLINE, width=2)
    d.text((118, 146), "SESSIONS", font=font(15, bold=True), fill=FAINT)
    rows = [(150, True), (118, False), (176, False), (104, False), (196, False)]
    y = 182
    for w, active in rows:
        fill = (29, 36, 51) if active else (16, 19, 25)
        d.rounded_rectangle([112, y, 314, y + 44], radius=10, fill=fill)
        d.rounded_rectangle([126, y + 17, 126 + w * 0.62, y + 27], radius=5,
                            fill=ACCENT_LT if active else (71, 85, 105))
        y += 58
    d.rounded_rectangle([112, 640, 314, 684], radius=10, fill=ACCENT_DK)
    d.text((132, 654), "+ New Prompt Session", font=font(16, bold=True), fill=(255, 255, 255))

    # main chat area
    # user bubble (right)
    d.rounded_rectangle([700, 150, 1136, 238], radius=16, fill=(29, 36, 51), outline=HAIRLINE, width=2)
    text_lines(d, 726, 172, [360, 290], gap=10, color=(148, 163, 184))
    # assistant panel
    panel(d, [368, 262, 1136, 540], fill=(16, 19, 25))
    d.text((392, 282), "gemini-4-carbon", font=font(18, bold=True), fill=ACCENT_LT)
    d.rounded_rectangle([560, 282, 736, 312], radius=15, outline=(52, 64, 92), width=2)
    d.text((576, 288), "high thinking", font=font(15), fill=MUTED)
    text_lines(d, 392, 332, [640, 690, 560, 610, 300], gap=12, height=11, color=(100, 116, 139))
    # grounding chips
    cx = 392
    for label in ["scheduled-tasks", "docs.google.com", "search results"]:
        f = font(15)
        tw = d.textlength(label, font=f)
        d.rounded_rectangle([cx, 478, cx + tw + 28, 510], radius=16, fill=ELEVATED)
        d.text((cx + 14, 486), label, font=f, fill=TEXT2)
        cx += tw + 42
    # composer
    panel(d, [368, 576, 1136, 720], fill=(16, 19, 25))
    d.text((392, 598), "Message Gemini…  attach Workspace context with @", font=font(19), fill=FAINT)
    d.rounded_rectangle([392, 650, 620, 692], radius=21, outline=(52, 64, 92), width=2)
    d.text((412, 662), "gemini-4-hydrogen", font=font(17), fill=TEXT2)
    d.line([(574, 666), (582, 675), (590, 666)], fill=MUTED, width=3)
    d.ellipse([1052, 646, 1104, 698], fill=ACCENT_DK)
    d.polygon([(1070, 660), (1092, 672), (1070, 684), (1078, 672)], fill=(255, 255, 255))

    img.save(os.path.join(OUT, "feature-workbench.jpg"), quality=88)
    print("feature-workbench.jpg", img.size)


# ------------------------------------------------------------ image studio
def make_image_studio():
    W, H = 1280, 800
    img = gradient((W, H), (13, 16, 22), (9, 11, 15))
    glow(img, (430, 400), 480, (52, 34, 96), 80)
    box = [80, 64, 1200, 736]
    shadowed(img, box, radius=20)
    d = ImageDraw.Draw(img, "RGBA")
    window_chrome(d, box, "G AI Studio — Image Studio")

    # canvas with generated landscape (rendered offscreen, clipped to rounded rect)
    cx0, cy0, cx1, cy1 = 104, 128, 796, 620
    cw, ch = cx1 - cx0, cy1 - cy0
    scene = Image.new("RGB", (cw, ch))
    sd = ImageDraw.Draw(scene)
    for i in range(ch):
        t = i / max(ch - 1, 1)
        c = lerp((76, 29, 149), (249, 115, 22), t * 1.4) if t < 0.72 else lerp((249, 115, 22), (254, 215, 170), (t - 0.72) / 0.28)
        sd.line([(0, i), (cw, i)], fill=c)
    sd.polygon([(0, ch), (200, 230), (380, ch)], fill=(49, 46, 129))
    sd.polygon([(300, 300), (470, 170), (620, ch), (380, ch)], fill=(30, 27, 75))
    sd.polygon([(0, ch), (692, ch - 130), (cw, ch - 60), (cw, ch)], fill=(17, 14, 38))
    sx, sy = 430, 150
    sd.ellipse([sx - 42, sy - 42, sx + 42, sy + 42], fill=(254, 243, 199))
    sd.ellipse([sx - 42, sy - 42, sx + 42, sy + 42], outline=(253, 224, 171), width=3)
    for (bx, by, bw) in [(120, 120, 130), (520, 90, 100), (250, 210, 80)]:
        sd.rounded_rectangle([bx, by, bx + bw, by + 16], radius=8, fill=(255, 237, 213, 160))
    mask = Image.new("L", (cw, ch), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, cw - 1, ch - 1], radius=14, fill=255)
    img.paste(scene, (cx0, cy0), mask)
    d = ImageDraw.Draw(img, "RGBA")
    d.rounded_rectangle([cx0, cy0, cx1, cy1], radius=14, outline=HAIRLINE, width=3)
    d.rounded_rectangle([cx0 + 16, cy1 - 52, cx0 + 196, cy1 - 16], radius=18, fill=(11, 13, 17))
    d.text((cx0 + 34, cy1 - 44), "gemini-nano-banana-3", font=font(15, bold=True), fill=TEXT2)

    # right rail: thumbnails, sliders, aspect tiles, generate button
    rx0, rx1 = 824, 1176
    d.text((rx0, 132), "VARIATIONS", font=font(15, bold=True), fill=FAINT)
    tiles = [(88, 34, 76), (12, 74, 110), (190, 24, 93), (234, 179, 8), (13, 148, 136), (220, 38, 38)]
    pos = [(rx0, 164), (rx0 + 180, 164), (rx0, 286), (rx0 + 180, 286), (rx0, 408), (rx0 + 180, 408)]
    for (tx, ty), col in zip(pos, tiles):
        d.rounded_rectangle([tx, ty, tx + 164, ty + 106], radius=12, fill=col, outline=HAIRLINE, width=2)
        d.polygon([(tx, ty + 106), (tx + 70, ty + 48), (tx + 130, ty + 106)], fill=(17, 14, 38))
    labels = ["1:1", "16:9", "9:16", "4:3"]
    ax = rx0
    for i, lab in enumerate(labels):
        fill = ELEVATED if i == 1 else (16, 19, 25)
        d.rounded_rectangle([ax, 540, ax + 78, 580], radius=10, fill=fill,
                            outline=ACCENT if i == 1 else HAIRLINE, width=2)
        f = font(17, bold=True)
        tw = d.textlength(lab, font=f)
        d.text((ax + (78 - tw) / 2, 551), lab, font=f, fill=TEXT if i == 1 else MUTED)
        ax += 90
    # slider
    d.line([(rx0, 616), (rx1, 616)], fill=(51, 65, 85), width=6)
    d.line([(rx0, 616), (rx0 + 240, 616)], fill=ACCENT, width=6)
    d.ellipse([rx0 + 228, 604, rx0 + 252, 628], fill=TEXT)
    d.text((rx0, 592), "Steps", font=font(15), fill=MUTED)
    d.rounded_rectangle([rx0, 648, rx1, 700], radius=14, fill=ACCENT_DK)
    d.text((rx0 + 118, 664), "Generate 4K", font=font(20, bold=True), fill=(255, 255, 255))

    img.save(os.path.join(OUT, "feature-image-studio.jpg"), quality=88)
    print("feature-image-studio.jpg", img.size)


# --------------------------------------------------------------- workspace
def make_workspace():
    W, H = 1280, 800
    img = gradient((W, H), (13, 16, 22), (9, 11, 15))
    glow(img, (640, 380), 520, (24, 44, 92), 90)
    box = [80, 64, 1200, 736]
    shadowed(img, box, radius=20)
    d = ImageDraw.Draw(img, "RGBA")
    window_chrome(d, box, "G AI Studio — Workspace Drawer")

    # service rail
    services = [
        ("Docs", ACCENT_LT), ("Gmail", (248, 113, 113)), ("Drive", (74, 222, 128)),
        ("Sheets", (45, 212, 191)), ("Calendar", (251, 191, 36)), ("Tasks", (167, 139, 250)),
    ]
    x = 108
    for label, col in services:
        active = label == "Docs"
        d.rounded_rectangle([x, 128, x + 150, 216], radius=14,
                            fill=ELEVATED if active else (16, 19, 25),
                            outline=ACCENT if active else HAIRLINE, width=2)
        d.rounded_rectangle([x + 18, 144, x + 52, 178], radius=8, fill=col)
        d.text((x + 62, 154), label, font=font(17, bold=True), fill=TEXT if active else MUTED)
        x += 166

    # document preview card
    panel(d, [108, 244, 760, 616], fill=(16, 19, 25))
    d.rounded_rectangle([136, 272, 196, 332], radius=10, fill=ACCENT_DK)
    d.text((154, 290), "Doc", font=font(19, bold=True), fill=(255, 255, 255))
    d.text((216, 280), "Launch plan — Q1 roadmap", font=font(24, bold=True), fill=TEXT)
    d.text((216, 312), "Edited 2h ago · Drive", font=font(16), fill=FAINT)
    d.line([(136, 356), (732, 356)], fill=HAIRLINE, width=2)
    text_lines(d, 136, 382, [560, 596, 430, 570, 250], gap=13, height=11, color=(100, 116, 139))
    d.rounded_rectangle([136, 540, 330, 584], radius=10, fill=ELEVATED)
    d.text((156, 552), "Attach to prompt  +", font=font(17, bold=True), fill=ACCENT_LT)

    # side column: calendar mini + tasks
    panel(d, [788, 244, 1172, 420], fill=(16, 19, 25))
    d.text((812, 264), "Calendar", font=font(19, bold=True), fill=TEXT)
    gx, gy = 812, 302
    for r in range(3):
        for c in range(7):
            fill = ACCENT_DK if (r == 1 and c == 3) else ELEVATED
            d.rounded_rectangle([gx + c * 46, gy + r * 34, gx + c * 46 + 36, gy + r * 34 + 24], radius=6, fill=fill)
    panel(d, [788, 444, 1172, 616], fill=(16, 19, 25))
    d.text((812, 464), "Tasks", font=font(19, bold=True), fill=TEXT)
    ty = 506
    for done in (True, True, False):
        d.rounded_rectangle([812, ty, 838, ty + 26], radius=7,
                            outline=ACCENT if done else (71, 85, 105), width=2,
                            fill=ACCENT_DK if done else None)
        if done:
            d.line([(819, ty + 13), (825, ty + 20), (833, ty + 6)], fill=(255, 255, 255), width=3)
        d.rounded_rectangle([852, ty + 8, 852 + (150 if done else 210), ty + 18], radius=5, fill=(100, 116, 139))
        ty += 38

    # attachment chips + composer strip
    chips = ["@docs/Launch plan", "@gmail/Client reply", "@calendar/Design review"]
    cx = 108
    for label in chips:
        f = font(16)
        tw = d.textlength(label, font=f)
        d.rounded_rectangle([cx, 644, cx + tw + 32, 684], radius=20, fill=ELEVATED, outline=(52, 64, 92), width=2)
        d.text((cx + 16, 655), label, font=f, fill=ACCENT_LT)
        cx += tw + 48

    img.save(os.path.join(OUT, "feature-workspace.jpg"), quality=88)
    print("feature-workspace.jpg", img.size)


# ----------------------------------------------------------------- desktop
def make_desktop():
    W, H = 1280, 800
    img = gradient((W, H), (15, 17, 23), (8, 10, 14))
    glow(img, (880, 300), 420, (30, 58, 120), 100)

    # background editor window (left, dimmed)
    d = ImageDraw.Draw(img, "RGBA")
    panel(d, [48, 70, 760, 560], fill=(14, 16, 21), radius=16)
    d.rounded_rectangle([48, 70, 760, 112], radius=16, fill=(18, 21, 27))
    d.text((76, 82), "main.tsx — editor", font=font(16), fill=MUTED)
    code_colors = [ACCENT_LT, (167, 139, 250), (74, 222, 128), (251, 191, 36), MUTED]
    y = 140
    for i in range(11):
        x = 84 + (i % 3) * 36
        for j in range(3):
            wln = 90 + ((i * 67 + j * 131) % 150)
            d.rounded_rectangle([x, y, x + wln, y + 12], radius=6, fill=code_colors[(i + j) % len(code_colors)])
            x += wln + 26
            if x > 620:
                break
        y += 34

    # 3D viewport panel (right background)
    panel(d, [820, 70, 1232, 400], fill=(14, 16, 21), radius=16)
    d.rounded_rectangle([820, 70, 1232, 112], radius=16, fill=(18, 21, 27))
    d.text((848, 82), "viewport — scene.blend", font=font(16), fill=MUTED)
    cx, cy = 1026, 256
    for r in (58, 92, 126):
        d.ellipse([cx - r, cy - r * 0.62, cx + r, cy + r * 0.62], outline=(71, 85, 105), width=2)
    # cube
    top = [(cx, cy - 74), (cx + 64, cy - 38), (cx, cy - 4), (cx - 64, cy - 38)]
    d.polygon(top, fill=(59, 130, 246))
    d.polygon([(cx - 64, cy - 38), (cx, cy - 4), (cx, cy + 62), (cx - 64, cy + 28)], fill=(37, 99, 235))
    d.polygon([(cx + 64, cy - 38), (cx, cy - 4), (cx, cy + 62), (cx + 64, cy + 28)], fill=(29, 78, 216))
    d.line([(cx - 64, cy - 38), (cx, cy - 4), (cx + 64, cy - 38)], fill=(191, 219, 254), width=2)

    # foreground summoned G AI Studio window
    box = [430, 300, 1090, 700]
    shadowed(img, box, radius=20, blur=30, offset=(0, 18), alpha=150)
    d = ImageDraw.Draw(img, "RGBA")
    panel(d, box, fill=(17, 20, 26), outline=ACCENT, radius=20, width=3)
    diamond(d, 496, 352, 26, wd=5)
    d.text((538, 332), "G AI Studio", font=font(30, bold=True), fill=TEXT)
    d.text((538, 370), "Quick-summon HUD", font=font(18), fill=MUTED)
    d.line([(460, 410), (1060, 410)], fill=HAIRLINE, width=2)
    text_lines(d, 460, 434, [520, 560, 380], gap=12, height=11, color=(100, 116, 139))
    d.rounded_rectangle([460, 556, 760, 606], radius=12, fill=ACCENT_DK)
    d.text((484, 570), "Ask Gemini anything…", font=font(19), fill=(255, 255, 255))
    d.rounded_rectangle([784, 556, 1060, 606], radius=12, outline=(52, 64, 92), width=2)
    d.text((806, 570), "Attach Workspace  +", font=font(19), fill=TEXT2)
    d.rounded_rectangle([460, 626, 680, 664], radius=19, fill=ELEVATED)
    d.text((478, 636), "gemini-4-carbon · thinking", font=font(16), fill=ACCENT_LT)

    # keycaps row (bottom-left)
    keys = [("Ctrl", 76), ("K", 52), ("Space", 110)]
    kx = 60
    for label, kw in keys:
        d.rounded_rectangle([kx, 640, kx + kw, 700], radius=14, fill=(24, 28, 36), outline=(52, 64, 92), width=2)
        f = font(20, bold=True)
        tw = d.textlength(label, font=f)
        d.text((kx + (kw - tw) / 2, 658), label, font=f, fill=TEXT2)
        kx += kw + 16
    d.text((60, 712), "Global summon shortcut", font=font(16), fill=FAINT)

    img.save(os.path.join(OUT, "feature-desktop.jpg"), quality=88)
    print("feature-desktop.jpg", img.size)


if __name__ == "__main__":
    make_banner()
    make_workbench()
    make_image_studio()
    make_workspace()
    make_desktop()
    print("done ->", OUT)
