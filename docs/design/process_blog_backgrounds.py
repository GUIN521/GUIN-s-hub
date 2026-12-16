# -*- coding: utf-8 -*-
from pathlib import Path
from shutil import copyfile
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'docs/design/assets'
OUT = ROOT / 'public/assets'
OUT.mkdir(parents=True, exist_ok=True)
sources = [
    (Path(r'C:\Users\32376\.dsh\attachments\v1\objects\86\86eb428d8aa54f867495ac9da5b09c64e12db6159259c5d2dc90c54faff975cf'), ASSETS / 'blog-light-source.webp', OUT / 'blog-light.webp'),
    (Path(r'C:\Users\32376\.dsh\attachments\v1\objects\de\de37c6d4c077ffcf62b4d6702c8d4a1c9c4d458fe03cc765c8a512760f97c3b3'), ASSETS / 'blog-dark-source.png', OUT / 'blog-dark.webp'),
]
for uploaded, original, output in sources:
    if not original.exists():
        copyfile(uploaded, original)
    image = Image.open(original).convert('RGB')
    image.save(output, 'WEBP', quality=88, method=6)
    print(original.name, image.size, '->', output.name, output.stat().st_size, 'bytes')