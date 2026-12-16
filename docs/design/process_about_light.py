# -*- coding: utf-8 -*-
from pathlib import Path
from shutil import copyfile
from PIL import Image, ImageOps, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'docs/design/assets/about-light-source.png'
OUT = ROOT / 'public/assets'
OUT.mkdir(parents=True, exist_ok=True)
if not SOURCE.exists():
    copyfile(Path(r'C:\Users\32376\.dsh\attachments\v1\objects\e4\e4a586a711de02ef571c8489c2c4b93a52bc989f71a6a8a18e18dfcc66ace85f'), SOURCE)

gray = ImageOps.grayscale(Image.open(SOURCE).convert('RGB'))
smooth = gray.filter(ImageFilter.GaussianBlur(0.45))
local = gray.filter(ImageFilter.GaussianBlur(2.0))
difference = ImageChops.subtract(local, smooth)
alpha = difference.point(lambda v: min(220, max(0, (v - 3) * 13)))
alpha = alpha.filter(ImageFilter.MedianFilter(3))
out = Image.new('RGBA', gray.size, (38, 62, 78, 0))
out.putalpha(alpha)
out.save(OUT / 'about-light-lines.png', optimize=True)

scale = min(620 / out.width, 820 / out.height)
preview_image = out.resize((round(out.width * scale), round(out.height * scale)), Image.Resampling.LANCZOS)
preview_image.putalpha(preview_image.getchannel('A').point(lambda v: int(v * .72)))
preview = Image.new('RGBA', (800, 900), (247, 244, 238, 255))
preview.alpha_composite(preview_image, (770 - preview_image.width, 870 - preview_image.height))
preview.convert('RGB').save(ROOT / 'docs/design/about-light-preview.png', optimize=True)
print('saved about-light-lines.png', out.size)