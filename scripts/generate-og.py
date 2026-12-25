"""生成默认社交分享图 public/og.png（1200 × 630）。

用法（需要 Pillow）：
    python scripts/generate-og.py

想换标题或配色，改下面的常量即可。字体优先使用 Windows 自带的
Noto Serif SC / Noto Sans SC；没有的话会退回系统常见字体。
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "og.png"
FONT_DIR = Path("C:/Windows/Fonts")

WIDTH, HEIGHT = 1200, 630
PAPER = "#f6f0e4"
INK = "#2a241e"
MUTED = "#786b5c"
ACCENT = "#b34f31"
ACCENT_SOFT = "#f2dbcd"
SAGE = "#4f6a58"
SAGE_SOFT = "#dfe7db"


def pick_font(candidates: list[str], size: int, fallback: str) -> ImageFont.FreeTypeFont:
    for name in candidates:
        path = FONT_DIR / name
        if path.exists():
            try:
                return ImageFont.truetype(str(path), size=size)
            except OSError:
                continue
    fallback_path = FONT_DIR / fallback
    if fallback_path.exists():
        return ImageFont.truetype(str(fallback_path), size=size)
    return ImageFont.load_default()


def main() -> None:
    image = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    draw = ImageDraw.Draw(image, "RGBA")

    serif = pick_font(["NotoSerifSC-VF.ttf", "STSONG.TTF", "simsun.ttc"], 190, "simsun.ttc")
    serif_small = pick_font(["NotoSerifSC-VF.ttf", "STSONG.TTF", "simsun.ttc"], 42, "simsun.ttc")
    sans = pick_font(["NotoSansSC-VF.ttf", "msyh.ttc", "simhei.ttf"], 30, "msyh.ttc")
    sans_bold = pick_font(["NotoSansSC-VF.ttf", "msyhbd.ttc", "simhei.ttf"], 22, "msyhbd.ttc")
    latin = pick_font(["georgia.ttf", "NotoSansSC-VF.ttf"], 21, "georgia.ttf")

    # 右上角的月亮与圆环
    draw.ellipse((760, 84, 1190, 514), outline=(42, 36, 30, 38), width=2)
    draw.ellipse((835, 150, 1105, 420), fill=ACCENT)
    draw.ellipse((893, 120, 1133, 360), fill=PAPER)
    draw.ellipse((716, 430, 780, 494), fill=SAGE)
    draw.ellipse((1104, 462, 1120, 478), fill=ACCENT)
    draw.ellipse((820, 90, 832, 102), fill=ACCENT)

    # 文字
    draw.text((84, 72), "A SMALL CORNER ON THE INTERNET", font=sans_bold, fill=ACCENT)
    draw.text((74, 142), "茴香地", font=serif, fill=INK)
    draw.text((86, 394), "留存我来过的痕迹。", font=serif_small, fill=INK)

    # 底部细线与小字
    draw.line((86, 526, 1114, 526), fill=(42, 36, 30, 45), width=1)
    draw.text((86, 552), "LIFE  ·  STORIES  ·  FANFIC", font=latin, fill=MUTED)
    draw.text((928, 552), "fennel", font=latin, fill=MUTED)

    image.save(OUT, optimize=True)
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
