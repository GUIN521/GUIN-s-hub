# -*- coding: utf-8 -*-
from pathlib import Path
from shutil import copyfile
from PIL import Image, ImageOps, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'docs/design/assets/light-left-source.png'
UPLOAD = Path(r'C:\Users\32376\.dsh\attachments\v1\objects\b6\b6c11583b7a0c748f5e4f4d98d231adf79771123dc625d331c36894b93c10bc1')
OUT = ROOT / 'public/assets'
OUT.mkdir(parents=True, exist_ok=True)
if not SOURCE.exists():
    copyfile(UPLOAD, SOURCE)

INK = (38, 62, 78)

def crop_to_ink(image, margin=20):
    alpha = image.getchannel('A').point(lambda v: 255 if v > 5 else 0)
    box = alpha.getbbox()
    if not box:
        return image
    left = max(0, box[0] - margin)
    top = max(0, box[1] - margin)
    right = min(image.width, box[2] + margin)
    bottom = min(image.height, box[3] + margin)
    return image.crop((left, top, right, bottom))

def from_white_line_art(source):
    gray = ImageOps.grayscale(source)
    alpha = gray.point(lambda v: 0 if v >= 250 else min(255, int((250 - v) * 2.4)))
    out = Image.new('RGBA', gray.size, INK + (0,))
    out.putalpha(alpha)
    return crop_to_ink(out)

def extract_manga_lines(source):
    gray = ImageOps.grayscale(source)
    smooth = gray.filter(ImageFilter.GaussianBlur(0.45))
    local = gray.filter(ImageFilter.GaussianBlur(2.1))
    difference = ImageChops.subtract(local, smooth)
    edges = difference.point(lambda v: min(230, max(0, (v - 2) * 12)))
    shade = gray.point(lambda v: min(32, max(0, int((205 - v) * 0.12))))
    alpha = ImageChops.lighter(edges, shade)
    out = Image.new('RGBA', gray.size, INK + (0,))
    out.putalpha(alpha)
    return crop_to_ink(out, margin=8)

left = from_white_line_art(Image.open(SOURCE).convert('RGB'))
eri = extract_manga_lines(Image.open(ROOT / 'docs/design/assets/eri-source.webp').convert('RGB'))
left.save(OUT / 'light-left-lines.png', optimize=True)
eri.save(OUT / 'eri-lines.png', optimize=True)
silver_eri = Image.new('RGBA', eri.size, (205, 210, 216, 0))
silver_eri.putalpha(eri.getchannel('A'))
silver_eri.save(OUT / 'eri-lines-silver.png', optimize=True)

def fit(image, max_width, max_height):
    scale = min(max_width / image.width, max_height / image.height)
    return image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)

paper = Image.new('RGBA', (1400, 900), (247, 244, 238, 255))
left_preview = fit(left, 500, 800)
eri_preview = fit(eri, 650, 830)
paper.alpha_composite(left_preview, (70, 850 - left_preview.height))
paper.alpha_composite(eri_preview, (1390 - eri_preview.width, 860 - eri_preview.height))
paper.convert('RGB').save(ROOT / 'docs/design/line-art-preview.png', optimize=True)
dark_preview = Image.new('RGBA', (800, 950), (22, 24, 28, 255))
silver_preview = fit(silver_eri, 650, 900)
silver_preview.putalpha(silver_preview.getchannel('A').point(lambda v: int(v * .42)))
dark_preview.alpha_composite(silver_preview, (790 - silver_preview.width, 930 - silver_preview.height))
dark_preview.convert('RGB').save(ROOT / 'docs/design/about-eri-preview.png', optimize=True)
print('left source:', Image.open(SOURCE).size, 'processed:', left.size)
print('eri processed:', eri.size)
print('saved light-left-lines.png, eri-lines.png and eri-lines-silver.png')
