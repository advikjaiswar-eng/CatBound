"""Packs nine scanned surfaces (Poly Haven, CC0) into one grey strip. Colour comes from the palette, not from the scans.
usage: detail.py <folder of 1k diffuse jpgs> <out.jpg>"""
import sys, numpy as np
from PIL import Image, ImageFilter, ImageOps
src, out = sys.argv[1:3]; S = 512
# order matches the layer numbers in lib.py and craft.ts
L = [('curly_teddy_natural', None, 0), ('rough_linen', (0, 0, 512, 512), 0), ('knitted_fleece', (0, 0, 256, 256), 0), ('fabric_leather_02', (0, 0, 700, 700), 0), ('oak_wood_planks', None, 0),
     ('rock_face_03', None, 0), ('park_dirt', None, 0), ('bark_brown_02', None, 0), ('rusty_metal_02', None, 0)]
strip = Image.new('L', (S, S*(len(L)+1)))
for i, (n, crop, turn) in enumerate(L):
    im = Image.open(f'{src}/{n}.jpg').convert('L')
    if turn: im = im.rotate(turn)
    if crop:  # crops are mirrored so they still repeat
        im = im.crop(crop); w, h = im.size; q = Image.new('L', (w*2, h*2)); q.paste(im, (0, 0)); q.paste(ImageOps.mirror(im), (w, 0)); f = ImageOps.flip(q.crop((0, 0, w*2, h))); q.paste(f, (0, h)); im = q
    im = im.resize((S, S), Image.LANCZOS); a = np.asarray(im, float)
    big = Image.fromarray(np.tile(a, (3, 3)).astype('u1')).filter(ImageFilter.GaussianBlur(70)); a = a-np.asarray(big, float)[S:2*S, S:2*S]
    a = np.clip(128+a/a.std()*30, 0, 255); strip.paste(Image.fromarray(a.astype('u1')), (0, i*S))
# last layer: strand heights for fur and lint
rng = np.random.default_rng(3); yy, xx = np.mgrid[0:S, 0:S]; h = np.zeros((S, S)); C = 9; G = S//C
for i in range(G*G):
    cx, cy = (i % G+rng.uniform(.1, .9))*S/G, (i//G+rng.uniform(.1, .9))*S/G; r = 6.2; x0, y0 = int(cx)-7, int(cy)-7; X, Y = np.meshgrid(np.arange(x0, x0+15), np.arange(y0, y0+15))
    v = np.clip(1-np.hypot(X-cx, Y-cy)/r, 0, 1)**.7*rng.uniform(.55, 1); h[Y % S, X % S] = np.maximum(h[Y % S, X % S], v)
strip.paste(Image.fromarray((h*255).astype('u1')), (0, len(L)*S))
strip.save(out, quality=82); print(out, strip.size)
