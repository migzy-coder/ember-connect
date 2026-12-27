from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "composition" / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)
W, H = 1080, 1920
BG = (48, 51, 50)
CARD = (61, 66, 64)
CARD2 = (70, 75, 72)
INK = (245, 244, 235)
MUTED = (184, 188, 178)
SAGE = (168, 183, 154)
BLACK = (31, 35, 33)
FONT = "C:/Windows/Fonts/segoeui.ttf"
BOLD = "C:/Windows/Fonts/segoeuib.ttf"

def f(size, bold=False):
    return ImageFont.truetype(BOLD if bold else FONT, size)

def base():
    im = Image.new("RGB", (W, H), BG)
    # Quiet, localized warmth; no full-frame gradients that band in compression.
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((225, 165, 855, 930), fill=(119, 138, 106, 18))
    glow = glow.filter(__import__("PIL.ImageFilter", fromlist=["GaussianBlur"]).GaussianBlur(90))
    im = Image.alpha_composite(im.convert("RGBA"), glow).convert("RGB")
    return im

def centered(draw, y, text, font, fill, width=780, spacing=12):
    # Center a short block using Pillow's multiline metrics.
    box = draw.multiline_textbbox((0, 0), text, font=font, spacing=spacing, align="center")
    x = (W - (box[2] - box[0])) // 2
    draw.multiline_text((x, y), text, font=font, fill=fill, spacing=spacing, align="center")

def rr(draw, box, radius, fill, outline=None, width=1):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)

def screen(draw, title, subtitle=None):
    # Screen panel is a source-faithful rebuild of Ember's mobile view.
    rr(draw, (118, 484, 962, 1305), 38, (37, 42, 40), (84, 91, 85), 2)
    # small system status row
    draw.text((164, 510), "9:41", font=f(22, True), fill=INK)
    draw.ellipse((873, 520, 887, 534), fill=SAGE)
    draw.rounded_rectangle((895, 517, 923, 533), 4, outline=MUTED, width=2)
    # app header
    draw.text((164, 567), "Ember", font=f(36, True), fill=INK)
    rr(draw, (882, 560, 918, 594), 17, CARD2)
    draw.ellipse((896, 569, 903, 576), fill=MUTED)
    draw.ellipse((896, 579, 903, 586), fill=MUTED)
    if title:
        draw.text((164, 630), title, font=f(48, True), fill=INK)
    if subtitle:
        draw.text((164, 690), subtitle, font=f(26), fill=MUTED)

def button(draw, box, label, font_size=30):
    rr(draw, box, 18, (243, 241, 224))
    b = draw.textbbox((0, 0), label, font=f(font_size, True))
    draw.text(((box[0]+box[2]-(b[2]-b[0]))//2, box[1]+(box[3]-box[1]-(b[3]-b[1]))//2-4), label, font=f(font_size, True), fill=BLACK)

def export(im, name):
    im.save(ASSETS / name, optimize=True)

# 1: Hook — the home headline and main action are visible from frame zero.
im = base(); d = ImageDraw.Draw(im)
centered(d, 188, "A thought.\nA time.", f(72, True), INK, spacing=4)
screen(d, "Keep it in mind.", "A simple place for your reminders.")
button(d, (164, 790, 916, 874), "Make a catch", 32)
ImageDraw.Draw(im).line((209, 821, 209, 843), fill=BLACK, width=4)
ImageDraw.Draw(im).line((198, 832, 220, 832), fill=BLACK, width=4)
centered(d, 938, "Your catches will appear here.", f(25), MUTED)
export(im, "scene-home.png")

# 2: Catch — exact editor labels with an invented, obviously illustrative sample.
im = base(); d = ImageDraw.Draw(im)
centered(d, 188, "Catch it while\nit’s still fresh.", f(68, True), INK, spacing=4)
screen(d, "New reminder")
draw = ImageDraw.Draw(im)
draw.text((164, 724), "Call Mum on Sunday", font=f(38), fill=INK)
draw.line((164, 785, 916, 785), fill=(94, 99, 92), width=2)
draw.text((164, 821), "What should Ember remind you about?", font=f(23), fill=MUTED)
draw.line((164, 1186, 916, 1186), fill=(94, 99, 92), width=2)
draw.ellipse((177, 1221, 193, 1237), fill=SAGE)
draw.text((211, 1208), "This phone", font=f(24), fill=MUTED)
button(draw, (748, 1197, 916, 1266), "Save", 27)
export(im, "scene-catch.png")

# 3: Reminder picker — real title and controls, shown with a fictional future time.
im = base(); d = ImageDraw.Draw(im)
centered(d, 188, "Choose the\nmoment.", f(68, True), INK, spacing=4)
screen(d, "When should Ember", "remind you?")
draw = ImageDraw.Draw(im)
rr(draw, (155, 760, 925, 844), 16, CARD)
draw.text((184, 773), "Your reminder", font=f(23), fill=MUTED)
draw.text((184, 807), "Tomorrow  ·  18:00", font=f(30, True), fill=INK)
draw.text((164, 885), "Remind me on", font=f(28, True), fill=INK)
rr(draw, (155, 934, 925, 1009), 15, CARD)
draw.text((188, 952), "◉", font=f(28), fill=SAGE)
draw.text((231, 952), "This phone", font=f(26), fill=INK)
button(draw, (164, 1173, 916, 1254), "Save reminder time", 29)
export(im, "scene-time.png")

# 4: Actual saved state feedback; deliberately no OS notification or delivery claim.
im = base(); d = ImageDraw.Draw(im)
centered(d, 188, "And it’s\nwritten down.", f(68, True), INK, spacing=4)
screen(d, "New reminder")
draw = ImageDraw.Draw(im)
draw.text((164, 743), "Call Mum on Sunday", font=f(36), fill=INK)
rr(draw, (195, 838, 885, 1067), 28, (42, 47, 44), (77, 87, 77), 2)
draw.ellipse((500, 873, 580, 953), fill=SAGE)
draw.line((522, 913, 541, 932), fill=BLACK, width=8)
draw.line((541, 932, 562, 894), fill=BLACK, width=8)
centered(draw, 977, "Reminder saved.", f(31, True), INK, spacing=4)
export(im, "scene-saved.png")

# 5: Actual PWA app icon asset and tagline on Ember's dark surface.
im = base(); d = ImageDraw.Draw(im)
icon = Image.open(ROOT.parent / "public" / "icon-512.png").convert("RGB")
icon = icon.resize((276, 276), Image.Resampling.LANCZOS)
mask = Image.new("L", icon.size, 0); ImageDraw.Draw(mask).rounded_rectangle((0, 0, 275, 275), 56, fill=255)
im.paste(icon, ((W-276)//2, 492), mask)
d = ImageDraw.Draw(im)
centered(d, 816, "Ember", f(86, True), INK)
centered(d, 946, "Keep it in mind.", f(42), SAGE)
draw.line((451, 1061, 629, 1061), fill=(109, 126, 101), width=3)
export(im, "scene-ember.png")

print("Wrote five 1080x1920 source-faithful panels to", ASSETS)
