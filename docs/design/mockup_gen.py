# -*- coding: utf-8 -*-
# P1 设计示意图生成脚本（可重复运行再生成）
import os, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

OUT = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(OUT, 'assets')
FD = os.path.join(os.environ.get('WINDIR', r'C:\Windows'), 'Fonts')
_cache = {}
def font(name, size):
    key = (name, size)
    if key not in _cache:
        files = {'sans': 'msyh.ttc', 'bold': 'msyhbd.ttc', 'serif': 'simsun.ttc', 'mono': 'consolas.ttf', 'monob': 'consolab.ttf'}
        p = os.path.join(FD, files[name])
        if not os.path.exists(p): p = os.path.join(FD, 'arial.ttf')
        _cache[key] = ImageFont.truetype(p, size)
    return _cache[key]

DARK = dict(bg_top=(30,33,38), bg_bot=(12,13,15), card=(36,40,46), text=(242,237,228),
            sub=(168,176,184), gold=(232,180,90), coral=(255,126,103), link=(143,182,201),
            border=(58,64,70), code=(20,23,26), star=True, glow=(230,232,235), glowpos=(1290,150))
LIGHT = dict(bg_top=(247,244,238), bg_bot=(242,238,229), card=(255,255,255), text=(22,40,60),
             sub=(90,113,134), gold=(138,90,22), coral=(183,71,50), link=(46,111,158),
             border=(214,208,196), code=(240,236,226), star=False, glow=(232,180,90), glowpos=(880,140))

W, H = 1440, 1080

def base(p, h=H):
    img = Image.new('RGB', (W, h), p['bg_bot'])
    d = ImageDraw.Draw(img)
    mid = (22, 24, 28)
    for y in range(h):
        t = y / h
        if p['star']:
            if t < 0.55:
                u = t / 0.55
                c = tuple(int(p['bg_top'][i] + (mid[i] - p['bg_top'][i]) * u) for i in range(3))
            else:
                u = (t - 0.55) / 0.45
                c = tuple(int(mid[i] + (p['bg_bot'][i] - mid[i]) * u) for i in range(3))
        else:
            c = tuple(int(p['bg_top'][i] + (p['bg_bot'][i] - p['bg_top'][i]) * t) for i in range(3))
        d.line([(0, y), (W, y)], fill=c)
    ov = Image.new('RGBA', (W, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    if p['star']:
        random.seed(7)
        for _ in range(110):
            x, y = random.randint(0, W), random.randint(0, 540)
            a = random.randint(22, 70)
            od.ellipse([x-1, y-1, x+1, y+1], fill=(242, 237, 228, a))
    gx, gy = p['glowpos']
    for r in range(160, 0, -4):
        a = int(10 * (1 - r / 160))
        od.ellipse([gx-r, gy-r, gx+r, gy+r], fill=p['glow'] + (a,))
    cx, cy = W / 2, h * 0.42
    for r in range(980, 60, -10):
        a = int(38 * (r / 980) ** 2)
        od.ellipse([cx - r * 1.3, cy - r, cx + r * 1.3, cy + r], outline=(0, 0, 0, a), width=12)
    img = Image.alpha_composite(img.convert('RGBA'), ov).convert('RGB')
    return img, ImageDraw.Draw(img)

def nav(d, p, active):
    d.text((80, 26), 'Guinsoo', font=font('serif', 26), fill=p['gold'])
    items = ['首页', '关于我', '项目', '博客', '友链']
    x = 980
    for it in items:
        f = font('bold' if it == active else 'sans', 16)
        c = p['gold'] if it == active else p['sub']
        d.text((x, 30), it, font=f, fill=c)
        w = d.textlength(it, font=f)
        if it == active:
            d.line([(x, 56), (x + w, 56)], fill=p['gold'], width=2)
        x += w + 30
    d.rounded_rectangle([1306, 24, 1366, 52], radius=14, outline=p['sub'], width=2)
    if p['star']:
        d.ellipse([1310, 28, 1330, 48], fill=p['gold'])
        d.ellipse([1343, 33, 1353, 43], outline=p['sub'], width=1)
    else:
        d.ellipse([1342, 28, 1362, 48], fill=p['gold'])
        d.ellipse([1315, 31, 1329, 45], fill=p['sub'])
        d.ellipse([1319, 29, 1333, 43], fill=p['bg_top'])

def chip(d, p, x, y, text, size=14, active=False):
    f = font('sans', size)
    tw = d.textlength(text, font=f)
    h = size + 14
    d.rounded_rectangle([x, y, x + tw + 28, y + h], radius=h // 2,
                        outline=p['gold'] if active else p['border'], width=1)
    d.text((x + 14, y + 6), text, font=f, fill=p['gold'] if active else p['sub'])
    return tw + 28

def social(d, p, cx, cy, label, r=24):
    d.ellipse([cx-r, cy-r, cx+r, cy+r], outline=p['sub'], width=2)
    f = font('monob', 15)
    tw = d.textlength(label, font=f)
    d.text((cx - tw / 2, cy - 9), label, font=f, fill=p['sub'])

def sea(img, d, p, y, h, mx):
    night = p['star']
    horizon_c = (52, 57, 63) if night else (214, 224, 228)
    for yy in range(y, min(y + 170, h)):
        t = (yy - y) / 170
        c = tuple(int(horizon_c[i] + (p['bg_bot'][i] - horizon_c[i]) * t) for i in range(3))
        d.line([(0, yy), (W, yy)], fill=c)
    bands = [(14, (42, 46, 52)), (40, (36, 40, 45)), (70, (30, 33, 38)), (104, (24, 27, 31))] if night else [(14, (220, 228, 230)), (40, (205, 216, 220)), (70, (188, 203, 209)), (104, (170, 188, 196))]
    for dy, col in bands:
        pts = [(x, y + dy + 4 * math.sin(x / 90 + dy)) for x in range(0, W + 1, 12)]
        pts += [(W, y + 170), (0, y + 170)]
        d.polygon(pts, fill=col)
    region = img.crop((0, y, W, min(y + 170, h))).filter(ImageFilter.GaussianBlur(2))
    img.paste(region, (0, y))
    ov = Image.new('RGBA', (W, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.rectangle([0, y - 5, W, y + 9], fill=(96, 102, 110, 46) if night else (255, 255, 255, 60))
    random.seed(3)
    gc = (230, 232, 235) if night else (232, 180, 90)
    for yy in range(y + 8, y + 150, 6):
        wdt = 12 + (yy - y) * 0.55
        a = int(120 * (1 - (yy - y) / 150)) + 30
        for _ in range(3):
            cx = mx + random.uniform(-wdt / 2, wdt / 2)
            ln = random.uniform(4, 14)
            od.line([(cx - ln / 2, yy), (cx + ln / 2, yy)], fill=gc + (a,), width=2)
    lx = 1345
    # A separate soft layer avoids a hard triangular beam edge.
    beam = Image.new('RGBA', (W, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(beam)
    bd.polygon([(lx, y - 20), (lx - 120, y - 38), (lx - 120, y - 2)], fill=p['gold'] + (12,))
    beam = beam.filter(ImageFilter.GaussianBlur(10))
    img.paste(Image.alpha_composite(img.convert('RGBA'), beam).convert('RGB'))
    d = ImageDraw.Draw(img)
    for yy in range(y + 70, min(y + 170, h)):
        a = int(120 * ((yy - y - 70) / 100) ** 1.5)
        od.line([(0, yy), (W, yy)], fill=(0, 0, 0, a) if night else p['bg_bot'] + (a,))
    ov = ov.filter(ImageFilter.GaussianBlur(0.8))
    img.paste(Image.alpha_composite(img.convert('RGBA'), ov).convert('RGB'))
    d = ImageDraw.Draw(img)
    d.line([(0, y), (W, y)], fill=p['link'], width=1)
    d.polygon([(lx - 5, y), (lx + 5, y), (lx + 3, y - 18), (lx - 3, y - 18)], fill=p['border'])
    d.ellipse([lx - 2, y - 22, lx + 2, y - 18], fill=p['gold'])
    bx, by = 960, y + 52
    hull = (8, 9, 10) if night else (60, 80, 95)
    d.polygon([(bx - 14, by), (bx + 14, by), (bx + 9, by + 6), (bx - 9, by + 6)], fill=hull)
    d.line([(bx, by), (bx, by - 14)], fill=hull, width=2)
    d.ellipse([bx + 4, by - 5, bx + 8, by - 1], fill=p['gold'])
    for dy in (14, 40, 70):
        pts = [(x, y + dy + 4 * math.sin(x / 90 + dy)) for x in range(0, W + 1, 12)]
        d.line(pts, fill=(58, 63, 70) if night else (250, 250, 250), width=1)
    ov2 = Image.new('RGBA', (W, h), (0, 0, 0, 0))
    od2 = ImageDraw.Draw(ov2)
    od2.ellipse([260, y + 30, 540, y + 52], fill=(96, 102, 110, 22) if night else (255, 255, 255, 50))
    od2.ellipse([700, y + 70, 1020, y + 96], fill=(96, 102, 110, 18) if night else (255, 255, 255, 40))
    if night:
        for sx in (300, 620):
            od2.ellipse([sx - 2, y - 4, sx + 2, y], fill=(232, 180, 90, 220))
            for k in range(3):
                od2.line([(sx - 3 + k, y + 6 + k * 5), (sx + 3 - k, y + 6 + k * 5)], fill=(232, 180, 90, 90 - 25 * k), width=1)
    ov2 = ov2.filter(ImageFilter.GaussianBlur(1.5))
    img.paste(Image.alpha_composite(img.convert('RGBA'), ov2).convert('RGB'))
    d = ImageDraw.Draw(img)
    for i, lab in enumerate(['0m', '-20m', '-40m']):
        yy = y + i * 56
        d.line([(40, yy), (48, yy)], fill=p['sub'], width=1)
        d.text((52, yy - 7), lab, font=font('mono', 11), fill=p['sub'])
    return d

def footer(d, p, y=990):
    d.line([(80, y), (1360, y)], fill=p['border'], width=1)
    d.text((80, y + 24), '© 2026 Guinsoo · 保留所有权利', font=font('sans', 13), fill=p['sub'])
    d.text((620, y + 24), '备案号位（空则隐藏）', font=font('sans', 13), fill=p['border'])
    social(d, p, 1290, y + 34, 'GH', r=16)
    social(d, p, 1334, y + 34, '@', r=16)

def wrap(d, text, f, maxw):
    lines, cur = [], ''
    for ch in text:
        if d.textlength(cur + ch, font=f) > maxw and ch not in '。，、；：！？）》」』':
            lines.append(cur); cur = ch
        else:
            cur += ch
    if cur: lines.append(cur)
    return lines

def eren_lines():
    im = Image.open(os.path.join(ASSETS, 'eren-source.png')).convert('RGB').crop((740, 280, 1440, 960))
    im = im.resize((340, 330), Image.LANCZOS)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    src = im.load(); dst = out.load()
    for yy in range(im.height):
        for xx in range(im.width):
            r, g, b = src[xx, yy]
            lum = (r + g + b) // 3
            a = max(0, 255 - lum - 10)
            if a <= 0: continue
            if max(r, g, b) - min(r, g, b) > 40:
                dst[xx, yy] = (r, g, b, a)
            else:
                dst[xx, yy] = (205, 210, 216, a)
    return out

def home(p, name):
    HH = 1240
    img, d = base(p, HH)
    nav(d, p, '首页')
    mx, my = p['glowpos']
    ov = Image.new('RGBA', (W, HH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for r in range(140, 0, -4):
        od.ellipse([mx - r, my - r, mx + r, my + r], fill=p['glow'] + (int(14 * (1 - r / 140)),))
    if p['star']:
        con = [(250, 120), (300, 150), (360, 140), (410, 180), (470, 170)]
        for i in range(len(con) - 1):
            od.line([con[i], con[i + 1]], fill=(242, 237, 228, 34), width=1)
        for (px, py) in con:
            od.ellipse([px - 2, py - 2, px + 2, py + 2], fill=(242, 237, 228, 110))
    od.ellipse([mx - 80, my + 6, mx + 80, my + 24], fill=(70, 74, 80, 60) if p['star'] else (255, 255, 255, 140))
    od.ellipse([mx - 50, my + 10, mx + 60, my + 22], fill=(80, 84, 90, 50) if p['star'] else (255, 255, 255, 110))
    img.paste(Image.alpha_composite(img.convert('RGBA'), ov).convert('RGB'))
    d = ImageDraw.Draw(img)
    d.ellipse([mx - 20, my - 20, mx + 20, my + 20], fill=p['glow'])
    cx = 720
    d.ellipse([cx-66, 144, cx+66, 276], outline=p['gold'], width=1)
    d.ellipse([cx-56, 154, cx+56, 266], fill=p['card'], outline=p['gold'], width=3)
    f = font('serif', 46)
    tw = d.textlength('G', font=f)
    d.text((cx - tw / 2, 182), 'G', font=f, fill=p['gold'])
    f = font('serif', 56)
    tw = d.textlength('Guinsoo', font=f)
    d.text((cx - tw / 2, 296), 'Guinsoo', font=f, fill=p['text'])
    f = font('serif', 30)
    s = '海的那边是什么'
    tw = d.textlength(s, font=f)
    d.text((cx - tw / 2, 372), s, font=f, fill=p['text'])
    chips = ['物联网工程 · 大一', '网络安全学习者', '江西财经大学']
    widths = [d.textlength(c, font=font('sans', 14)) + 28 for c in chips]
    total = sum(widths) + 24 * (len(chips) - 1)
    x = cx - total / 2
    for c, w in zip(chips, widths):
        chip(d, p, x, 432, c); x += w + 24
    social(d, p, cx - 34, 512, 'GH')
    social(d, p, cx + 34, 512, '@')
    d = sea(img, d, p, 560, HH, mx)
    if p['star']:
        ovw = Image.new('RGBA', (W, HH), (0, 0, 0, 0))
        odw = ImageDraw.Draw(ovw)
        odw.line([(180, 300), (300, 260), (430, 280), (560, 230)], fill=(242, 237, 228, 26), width=1)
        odw.line([(620, 200), (760, 170), (900, 190)], fill=(242, 237, 228, 20), width=1)
        img.paste(Image.alpha_composite(img.convert('RGBA'), ovw).convert('RGB'))
        d = ImageDraw.Draw(img)
        er = eren_lines().transpose(Image.FLIP_LEFT_RIGHT)
        img.paste(er, (40, 230), er)
    else:
        d.rectangle([80, 735, 1360, 753], fill=(40, 42, 46))
        for x in range(88, 1352, 24):
            d.rectangle([x, 739, x + 10, 749], fill=p['bg_top'])
        d.text((80, 712), 'TAKE 01', font=font('mono', 11), fill=p['sub'])
        for (bx0, by0, sx, sy) in [(612, 146, 1, 1), (828, 146, -1, 1), (612, 274, 1, -1), (828, 274, -1, -1)]:
            d.line([(bx0, by0), (bx0 + 14 * sx, by0)], fill=p['gold'], width=2)
            d.line([(bx0, by0), (bx0, by0 + 14 * sy)], fill=p['gold'], width=2)
        eri = Image.open(os.path.join(ASSETS, 'eri-source.webp')).convert('RGB').resize((423, 630), Image.LANCZOS)
        backdrop = img.crop((1017, 90, 1017 + eri.width, 90 + eri.height))
        m = Image.new('L', eri.size, 235)
        md = ImageDraw.Draw(m)
        for i in range(40):
            v = int(235 * i / 40)
            md.rectangle([i, i, eri.width - 1 - i, eri.height - 1 - i], outline=v)
        for j in range(120):
            v = int(235 * j / 120)
            md.line([(0, eri.height - 1 - j), (eri.width - 1, eri.height - 1 - j)], fill=v)
        img.paste(ImageChops.multiply(eri, backdrop), (1017, 90), m)
    d.text((100, 646), 'N28°41′ E115°49′ ·', font=font('mono', 12), fill=p['sub'])
    d.text((100 + d.textlength('N28°41′ E115°49′ ·', font=font('mono', 12)) + 6, 646), '夜航日志', font=font('sans', 12), fill=p['sub'])
    d.text((80, 780), '最新日志', font=font('bold', 26), fill=p['text'])
    d.text((1270, 788), '查看全部 →', font=font('sans', 14), fill=p['link'])
    cards = [
        ('安全 · CTF', 'ISCTF 2026 参赛记录', '一道 Web 题的完整思路：从信息收集到拿旗，以及踩过的坑。', '2026-11-30 · 约 2300 字 · 8 分钟'),
        ('编程笔记', 'Python 学习笔记：装饰器', '用「给函数穿衣服」的比喻理解装饰器，附三个实用例子。', '2026-11-22 · 约 1800 字 · 6 分钟'),
        ('随笔', '海的那边是什么', '关于好奇心、深夜和一台旧笔记本的碎碎念。', '2026-11-15 · 约 900 字 · 3 分钟'),
    ]
    cw = 410
    for i, (cat, title, ex, meta) in enumerate(cards):
        x = 80 + i * (cw + 25)
        y = 820
        d.rounded_rectangle([x, y, x + cw, y + 230], radius=12, fill=p['card'], outline=p['border'], width=1)
        chip(d, p, x + 20, y + 20, cat, size=12)
        d.text((x + 20, y + 66), title, font=font('bold', 19), fill=p['text'])
        yy = y + 104
        for ln in wrap(d, ex, font('sans', 14), cw - 40)[:2]:
            d.text((x + 20, yy), ln, font=font('sans', 14), fill=p['sub']); yy += 24
        d.text((x + 20, y + 186), meta, font=font('sans', 13), fill=p['sub'])
    footer(d, p, 1150)
    img.save(os.path.join(OUT, name))
    print('saved', name)

def article(p, name):
    img, d = base(p)
    nav(d, p, '博客')
    d.text((80, 104), '博客 / 安全 · CTF', font=font('sans', 13), fill=p['sub'])
    d.text((80, 136), 'ISCTF 2026 参赛记录：一道 Web 题的完整思路', font=font('bold', 32), fill=p['text'])
    chip(d, p, 80, 196, '安全 · CTF', size=12, active=True)
    d.text((200, 202), '2026-11-30 · 约 2300 字 · 预计 8 分钟', font=font('sans', 14), fill=p['sub'])
    d.rounded_rectangle([960, 260, 1360, 470], radius=12, fill=p['card'], outline=p['border'], width=1)
    d.text((984, 282), '目录', font=font('bold', 16), fill=p['text'])
    toc = ['0x01 信息收集', '0x02 漏洞定位', '0x03 利用与拿旗', '0x04 复盘']
    for i, t in enumerate(toc):
        yy = 320 + i * 34
        c = p['gold'] if i == 0 else p['sub']
        if i == 0: d.rectangle([960, yy, 963, yy + 20], fill=p['gold'])
        d.text((984, yy), t, font=font('sans', 14), fill=c)
    body = '这是一道典型的反序列化入口题。开局只有一个登录框，扫目录时发现了 /backup 路径，里面躺着一份源码压缩包。下载、审计、定位触发点，整个流程比想象中顺利，但利用链构造卡了整整两个小时。'
    f = font('sans', 16)
    yy = 268
    for ln in wrap(d, body, f, 800):
        d.text((80, yy), ln, font=f, fill=p['text']); yy += 30
    yy += 22
    d.rectangle([80, yy + 3, 84, yy + 25], fill=p['gold'])
    d.text((96, yy), '0x01 信息收集', font=font('bold', 22), fill=p['text'])
    yy += 44
    body2 = '先用目录扫描确认备份文件存在，再核对框架版本。源码里有一处 unserialize 调用没有做签名校验，这就是入口。'
    for ln in wrap(d, body2, f, 800):
        d.text((80, yy), ln, font=f, fill=p['text']); yy += 30
    yy += 18
    d.rounded_rectangle([80, yy, 880, yy + 168], radius=8, fill=p['code'], outline=p['border'], width=1)
    d.text((100, yy + 12), 'python', font=font('mono', 12), fill=p['sub'])
    d.text((820, yy + 12), '复制', font=font('sans', 12), fill=p['sub'])
    code = [
        [('import ', p['coral']), ('requests', p['text'])],
        [('url = ', p['text']), ('"http://target/login"', p['gold'])],
        [('payload = {', p['text']), ("'user'", p['gold']), (': ', p['text']), ("'admin'", p['gold']), ('}', p['text'])],
        [('r = requests.post(url, data=payload)  ', p['text']), ('# 发送探测请求', p['sub'])],
    ]
    cy = yy + 42
    for segs in code:
        x = 100
        for txt, c in segs:
            fnt = font('sans', 13) if txt.startswith('#') else font('mono', 14)
            d.text((x, cy), txt, font=fnt, fill=c)
            x += d.textlength(txt, font=fnt)
        cy += 28
    yy += 168 + 26
    d.rectangle([80, yy, 83, yy + 52], fill=p['gold'])
    d.text((100, yy + 4), '拿到旗子的那一刻，之前所有的弯路都值了。', font=font('sans', 15), fill=p['sub'])
    d.text((100, yy + 30), '—— 赛后复盘笔记', font=font('sans', 13), fill=p['sub'])
    yy += 86
    x = 80
    for t in ['CTF', 'Web', '反序列化']:
        x += chip(d, p, x, yy, '#' + t, size=12) + 12
    d.text((80, yy + 56), '← 上一篇：新生 CTF 小结', font=font('sans', 14), fill=p['link'])
    d.text((600, yy + 56), '下一篇：Python 装饰器 →', font=font('sans', 14), fill=p['link'])
    footer(d, p)
    img.save(os.path.join(OUT, name))
    print('saved', name)

home(DARK, 'home-dark.png')
home(LIGHT, 'home-light.png')
article(DARK, 'article-dark.png')
