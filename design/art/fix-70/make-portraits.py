#!/usr/bin/env python3
"""#70: the season hats on every portrait of Gus and Dove, and the wardrobe icons. The birds' portraits share one pose, so
each hat is rendered once from its game model (render-hats.js, run in the game's page) and laid over all of them.
    python3 design/art/fix-70/make-portraits.py [--preview out.jpg]"""
import glob, os, sys
from PIL import Image, ImageEnhance
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../../../game/assets')
# hat: size of the render, where its middle goes on Gus and on Dove, how far the bird moves down to make room (px of 512)
PLACE = {'daisy': (620, (258, 95), (256, 84), 0), 'straw': (545, (258, 92), (256, 78), 14), 'acorn': (520, (258, 88), (256, 78), 104)}
LIGHT = {'daisy': 1.05, 'straw': 1.38, 'acorn': 1.18}
def art(kind, hat): return ImageEnhance.Brightness(Image.open(f'{HERE}/{kind}-{hat}.png').convert('RGBA')).enhance(LIGHT[hat])
from concurrent.futures import ThreadPoolExecutor
def make(bird, hat):
    size, gus, dove, down = PLACE[hat]
    m = Image.open(f'{ROOT}/portraits/{bird}.webp').convert('RGBA')
    if down:   # the plain backdrop goes on up
        top = m.crop((0, 0, 512, 1)).resize((512, down)); n = Image.new('RGBA', m.size); n.paste(top, (0, 0)); n.paste(m, (0, down)); m = n
    x, y = gus if bird.startswith('gus') else dove; y += down
    a = art('art', hat).resize((size, size), Image.LANCZOS); full = Image.new('RGBA', (512, 512)); full.paste(a, (x - size // 2, y - size // 2)); m.alpha_composite(full)
    m = m.convert('RGB'); m.save(f'{ROOT}/portraits/{bird}-{hat}.webp', quality=84, method=5); return m
birds = sorted(b for b in (os.path.basename(p)[:-5] for p in glob.glob(f'{ROOT}/portraits/*.webp')) if b.split('-')[0] in ('gus', 'dove') and b.split('-')[-1] not in ('santa', *PLACE) and b != 'dove')   # (Dove is never drawn without a scarf)
with ThreadPoolExecutor(6) as ex: ims = list(ex.map(lambda t: make(*t), [(b, h) for h in PLACE for b in birds]))
for h in PLACE:
    a = art('icon', h).resize((256, 256), Image.LANCZOS); o = Image.new('RGBA', a.size, (226, 214, 196, 255)); o.alpha_composite(a); o.convert('RGB').save(f'{ROOT}/textures/hat-{h}.jpg', quality=88)
print(len(ims), 'portraits of', birds)
if '--preview' in sys.argv:
    n = len(birds); o = Image.new('RGB', (n * 128, 3 * 128 + 128)); [o.paste(m.resize((128, 128)), (i % n * 128, i // n * 128)) for i, m in enumerate(ims)]
    [o.paste(Image.open(f'{ROOT}/textures/hat-{h}.jpg').resize((128, 128)), (i * 128, 384)) for i, h in enumerate(('daisy', 'straw', 'acorn', 'santa'))]; o.save(sys.argv[sys.argv.index('--preview') + 1])
