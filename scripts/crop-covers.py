#!/usr/bin/env python
"""把双主题 2x 截图裁成 310:138 的纯净封面，导出 620x276 WebP。

    python scripts/crop-covers.py
"""
from pathlib import Path
from PIL import Image

SRC = Path(r"D:/agent工作区/livewidget-sandbox/.shots/covers-raw")
DST = Path(r"D:/agent工作区/livewidget-sandbox/public/covers")
DST.mkdir(parents=True, exist_ok=True)

KEYS = ["sushi", "refraction", "cell", "syntax", "projectile", "photosynthesis", "profit", "solar", "buoyancy", "supply"]
THEMES = {"paper": "", "board": "-dark"}

# cover 模式下主白卡的固定几何（1920×1080 基准）
CARD = (168, 135, 168 + 1584, 135 + 682)

for theme, suffix in THEMES.items():
    for key in KEYS:
        src = SRC / f"{key}-{theme}.png"
        if not src.exists():
            print(f"{key}-{theme}: missing")
            continue
        im = Image.open(src).convert("RGB")
        scale = im.width / 1920
        box = tuple(int(round(v * scale)) for v in CARD)
        region = im.crop(box)
        # 适度推近：把画布自身的内边距裁掉一些，卡片上图形才占得住。
        # 双细胞对比（cell）本身横向吃满，不推近，避免切掉细胞外轮廓。
        zoom = 1.0 if key == "cell" else 1.12
        if zoom > 1.0:
            rw, rh = region.size
            nw, nh = int(rw / zoom), int(rh / zoom)
            left, top = (rw - nw) // 2, (rh - nh) // 2
            region = region.crop((left, top, left + nw, top + nh))
        # 等比缩放到卡片宽度，再居中补白：绝不裁掉卡片上下边缘（年份轴 / 细胞轮廓）
        scaled = region.resize((620, int(round(620 * region.height / region.width))), Image.LANCZOS)
        bg = (255, 255, 255) if theme == "paper" else (29, 32, 38)
        out_im = Image.new("RGB", (620, 276), bg)
        out_im.paste(scaled, (0, (276 - scaled.height) // 2))
        out = DST / f"{key}{suffix}.webp"
        out_im.save(out, "WEBP", quality=86, method=6)
        print(f"{key}{suffix}: {out.stat().st_size // 1024}KB")

print(f"\n{len(list(DST.glob('*.webp')))} files in {DST}")
