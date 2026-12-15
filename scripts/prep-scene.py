# -*- coding: utf-8 -*-
# Preprocess Eren source into mirrored silver line-art with transparency (keep colored pixels).
import os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(ROOT, 'docs', 'design', 'assets', 'eren-source.png')
out_dir = os.path.join(ROOT, 'public', 'assets')
os.makedirs(out_dir, exist_ok=True)
im = Image.open(src).convert('RGB').crop((740, 280, 1440, 960))
im = im.transpose(Image.FLIP_LEFT_RIGHT).resize((420, 408), Image.LANCZOS)
out = Image.new('RGBA', im.size, (0, 0, 0, 0))
s = im.load(); d = out.load()
for y in range(im.height):
    for x in range(im.width):
        r, g, b = s[x, y]
        lum = (r + g + b) // 3
        a = max(0, 255 - lum - 10)
        if a <= 0: continue
        if max(r, g, b) - min(r, g, b) > 40: d[x, y] = (r, g, b, a)
        else: d[x, y] = (205, 210, 216, a)
out.save(os.path.join(out_dir, 'eren-lines.png'))
print('saved eren-lines.png', out.size)