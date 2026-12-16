# -*- coding: utf-8 -*-
from pathlib import Path
from shutil import copyfile
from PIL import Image, ImageOps, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'docs/design/assets'
OUT = ROOT / 'public/assets'
OUT.mkdir(parents=True, exist_ok=True)
LIGHT_SOURCE = ASSETS / 'works-light-source-v2.webp'
DARK_SOURCE = ASSETS / 'works-dark-source.png'
if not LIGHT_SOURCE.exists(): copyfile(Path(r'C:\Users\32376\.dsh\attachments\v1\objects\c6\c6b66c1f29df7d6423a076e61e3c6dc1435304f6b98bd06e961fc84f552f003d'), LIGHT_SOURCE)
if not DARK_SOURCE.exists(): copyfile(Path(r'C:\Users\32376\.dsh\attachments\v1\objects\a5\a5e167797a21f7b521e1369f415a9d6152219e0b85d8bd0e160b558d53d67c45'), DARK_SOURCE)

def line_alpha(gray, threshold, blur=2.2):
    smooth = gray.filter(ImageFilter.GaussianBlur(0.5))
    local = gray.filter(ImageFilter.GaussianBlur(blur))
    difference = ImageChops.subtract(local, smooth)
    return difference.point(lambda v: min(225, max(0, (v - threshold) * 12)))

def rgba_from_alpha(alpha, color):
    image = Image.new('RGBA', alpha.size, color + (0,))
    image.putalpha(alpha)
    return image

def fit(image, width, height):
    scale = min(width / image.width, height / image.height)
    return image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)

light_gray = ImageOps.grayscale(Image.open(LIGHT_SOURCE).convert('RGB'))
light_alpha = line_alpha(light_gray, threshold=8, blur=3.0).filter(ImageFilter.MedianFilter(3))
light = rgba_from_alpha(light_alpha, (38, 62, 78))
light.save(OUT / 'works-light-lines.png', optimize=True)

dark_gray = ImageOps.grayscale(Image.open(DARK_SOURCE).convert('RGB'))
dark_alpha = line_alpha(dark_gray, threshold=3, blur=2.0)
dark = rgba_from_alpha(dark_alpha, (205, 210, 216))
dark.save(OUT / 'works-dark-lines-silver.png', optimize=True)
dark_on_light = rgba_from_alpha(dark_alpha, (38, 62, 78))
dark_on_light.save(OUT / 'works-dark-lines.png', optimize=True)

preview = Image.new('RGBA', (1400, 900), (247, 244, 238, 255))
preview.paste((22, 24, 28, 255), (700, 0, 1400, 900))
light_preview = fit(light, 610, 840)
dark_preview = fit(dark, 650, 700)
light_preview.putalpha(light_preview.getchannel('A').point(lambda v: int(v * .75)))
dark_preview.putalpha(dark_preview.getchannel('A').point(lambda v: int(v * .75)))
preview.alpha_composite(light_preview, (690 - light_preview.width, 870 - light_preview.height))
preview.alpha_composite(dark_preview, (730, 140))
preview.convert('RGB').save(ROOT / 'docs/design/works-line-art-preview.png', optimize=True)
print('saved works line-art assets:', light.size, dark.size)
