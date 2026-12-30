"""
Paints the sheets the fight's effects are cut from. Grain, streaks, spatter and water rings are CC0 scans from ambientCG,
listed in ART-CREDITS.md. Outlines (the crack, the splash, the smoke, the cut of light) are drawn by this script.

  python3 -I tools/fx/paint.py <folder of unzipped ambientCG downloads> <folder holding PIL and numpy, or -> src/duel/paint

marks.webp: 4 x 2 cells of 512. slash, crack, scorch, splash / ring, puff, puff, cut
strokes.webp: two tiling squares of 512. dry streaks, then curved brushwork
"""
import glob, math, os, sys
src, lib, out = sys.argv[1:4]
if lib != '-': sys.path.insert(0, lib)
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
S = 512; rng = np.random.default_rng(7)
def scan(name, part, size, box=None):
    im = Image.open(sorted(glob.glob(os.path.join(src, name, f'*{part}.jpg')))[0]).convert('L')
    if box: im = im.crop(box)
    return np.asarray(im.resize((size, size), Image.LANCZOS), dtype=np.float32) / 255
def blur(a, r): return np.asarray(Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
Y, X = np.mgrid[0:S, 0:S].astype(np.float32); U, V = (X + .5) / S * 2 - 1, (Y + .5) / S * 2 - 1; R, A = np.hypot(U, V), np.arctan2(V, U)
def noise(cell, seed):
    g = np.random.default_rng(seed).random((cell, cell)); g = np.pad(g, 2, 'wrap'); k = S // cell
    im = Image.fromarray(np.uint8(g * 255)).resize(((cell + 4) * k,) * 2, Image.BICUBIC); return np.asarray(im, dtype=np.float32)[2 * k:2 * k + S, 2 * k:2 * k + S] / 255
def fbm(seed, base=4): return sum(noise(base * 2 ** i, seed + i) * .5 ** (i + 1) for i in range(5)) / .97
def polar(tex, turns, depth, twist=0.):
    n = tex.shape[0]; return tex[(((A / math.tau + .5 + twist * R) * turns * n).astype(int)) % n, ((R * depth * n).astype(int)) % n]
dry, brush, blot, rings = scan('Smear006', 'Opacity', S), scan('Smear007', 'Opacity', S), scan('SurfaceImperfections002', 'Opacity', S), Image.open(glob.glob(os.path.join(src, 'SI004_2K', '*Opacity.jpg'))[0]).convert('L')

def slash():
    """A long scrape: a few real scraped strokes, held inside one thin blade shape."""
    s = scan('Smear005', 'Opacity', 1024)[500:760, 40:980]; s = np.asarray(Image.fromarray(np.uint8(s * 255)).resize((S, 150), Image.LANCZOS), dtype=np.float32) / 255
    a = np.zeros((S, S), np.float32); a[181:331] = s; bend = .05 * (1 - U * U); w = .055 * np.clip(1 - np.abs(U) ** 2.2, 0, 1) * (1 + .5 * (fbm(3, 8) - .5)); core = 1 - step(.55, 1, np.abs(V + bend - .03) / np.maximum(w, 1e-3))
    return np.clip(np.maximum(core * (.62 + .38 * dry), a * .8 * step(1, .8, np.abs(U))), 0, 1)

def crack():
    """Struck stone: arms that wander outwards and split, and short pieces joining them near the middle."""
    K = 2; im = Image.new('L', (S * K, S * K), 0); d = ImageDraw.Draw(im); arms = []
    def run(x, y, a, w, n, depth):
        pts = [(x, y)]; home = a
        for i in range(n):
            a += rng.normal(0, .24) + (home - a) * .25; l = rng.uniform(15, 34) * K; nx, ny = x + math.cos(a) * l, y + math.sin(a) * l; q = max(w * (1 - i / n) ** .8, .9) * K
            p = (-math.sin(a), math.cos(a)); q2 = max(w * (1 - (i + 1) / n) ** .8, .7) * K; j = rng.uniform(.6, 1.25)
            d.polygon([(x + p[0] * q * j, y + p[1] * q * j), (nx + p[0] * q2, ny + p[1] * q2), (nx - p[0] * q2, ny - p[1] * q2), (x - p[0] * q, y - p[1] * q)], fill=255)
            if depth and i > 1 and rng.random() < .22: run(nx, ny, a + rng.choice([-1, 1]) * rng.uniform(.5, .9), w * .6 * (1 - i / n), rng.integers(2, 4), 0)
            x, y = nx, ny; pts.append((x, y))
        return pts
    c = S * K / 2
    for i in range(9): arms.append(run(c + rng.normal(0, 5), c + rng.normal(0, 5), i / 9 * math.tau + rng.normal(0, .15), rng.uniform(3.6, 7.6), int(rng.integers(5, 11)), 1))
    for ring in (1, 2, 3):
        for i in range(9):
            if rng.random() < .74 - ring * .13 and len(arms[i]) > ring and len(arms[(i + 1) % 9]) > ring:
                a, b = arms[i][ring], arms[(i + 1) % 9][ring]; m = ((a[0] + b[0]) / 2 * 1.02 + rng.normal(0, 9), (a[1] + b[1]) / 2 * 1.02 + rng.normal(0, 9)); d.line([a, m, b], fill=255, width=int(rng.uniform(2.0, 4.4) * K))
    a = np.asarray(im.resize((S, S), Image.LANCZOS), dtype=np.float32) / 255
    # Stone never breaks to a clean line. A little of the ground round the middle has sunk too.
    a = step(.30, .62, a + (fbm(21, 32) - .5) * .55 * step(.02, .3, blur(a, 2))); sunk = step(.34, .05, R + (fbm(5, 8) - .5) * .22) * .34 * (.6 + .4 * blot)
    return np.clip(np.maximum(a, sunk), 0, 1) * step(1, .84, R)

def scorch():
    """A burn: heaviest off to one side, thrown outwards in a few licks, and eaten into by the grain of the stone."""
    global U, V; u, v = U + .16, V - .08; r = np.hypot(u, v) * (1 + .30 * np.cos(np.arctan2(v, u) * 2 + .7)); ray = blur(polar(dry, 1, .30, .15), 2.5); r = r + (fbm(9, 4) - .5) * .85 - (ray - .5) * .34
    return np.clip(step(.74, .05, r) * step(.10, .62, blot * .6 + fbm(17, 8) * .55) * 1.15, 0, 1) * step(1, .84, R)

def splash():
    """Thrown wax, as thickness: a pool, tongues that ran out of it, and what landed further on."""
    h = np.zeros((S, S), np.float32); add = lambda x, y, r, k=1.: np.exp(-((U - x) ** 2 + (V - y) ** 2) / (r * r)) * k
    h += add(0, 0, .25, 1.25) + add(.08, -.05, .18, .6) + add(-.12, .06, .14, .55)
    for i in range(13):
        a = i / 13 * math.tau + rng.normal(0, .2); far = rng.uniform(.34, .82); w = rng.uniform(.036, .062)
        for t in np.linspace(.18, 1, 9): h += add(math.cos(a) * far * t, math.sin(a) * far * t, w * (1.25 - .75 * t), .74 * (1 - .35 * t))
        h += add(math.cos(a) * far, math.sin(a) * far, w * rng.uniform(1., 1.5), 1.)
        if rng.random() < .6: q = far + rng.uniform(.07, .14); h += add(math.cos(a) * q, math.sin(a) * q, w * .75, 1.)
    h += (fbm(31, 8) - .5) * .20; return np.clip(step(.40, 1.25, h) * .55 + step(.40, .50, h) * .45, 0, 1) * step(1, .9, R)

def ring():
    n = rings.size[0]; q = n / 1024; cx, cy, h = 691 * q, 485 * q, 112 * q  # one of the six real rings on the scan
    a = np.asarray(rings.crop((int(cx - h), int(cy - h), int(cx + h), int(cy + h))).resize((S, S), Image.LANCZOS), dtype=np.float32) / 255
    return np.clip(a * 1.25, 0, 1) * step(1, .93, R)

def puff(seed):
    """Smoke as a painter does it: a few overlapping round masses, dragged about by the brush."""
    g = np.random.default_rng(seed); h = np.zeros((S, S), np.float32); wu, wv = U + (fbm(seed, 4) - .5) * .75 + (brush - .5) * .06, V + (fbm(seed + 9, 4) - .5) * .75
    for i in range(9): a, r, w = i * 2.4 + g.normal(0, .4), .52 * math.sqrt(i / 9), g.uniform(.30, .50); h = np.maximum(h, np.clip(1 - ((wu - math.cos(a) * r) ** 2 + (wv - math.sin(a) * r) ** 2) / (w * w), 0, 1) * g.uniform(.70, 1.))
    return np.clip(blur(h * (.55 + .75 * fbm(seed + 3, 8)), 7) * 1.12 * (.90 + .14 * brush) * step(.97, .70, R), 0, 1)

def cut():
    """The shape light makes where two edges meet: one long bent sliver, and splinters all thrown the same way off it."""
    a = np.zeros((S, S), np.float32); V0 = V - .30
    def thorn(x, y, ang, l, w, bend=0., butt=.06):
        nonlocal a; c, s = math.cos(ang), math.sin(ang); p, q = (U - x) * c + (V0 - y) * s, -(U - x) * s + (V0 - y) * c; k = np.clip(p / l, 0, 1); prof = np.minimum(k / butt, 1) ** .6 * (1 - k) ** 1.15 + 1e-4; a = np.maximum(a, step(1.12, .6, np.abs(q - bend * k * k) / (w * prof)) * (p > 0) * (p < l))
    thorn(-.10, 0, .05, 1.02, .15, -.09, .16); thorn(.10, .012, math.pi - .05, 1.04, .14, .07, .16)
    for x, g, l, w, b in [(.16, -.80, .74, .050, .05), (.04, -1.24, .42, .040, .03), (.34, -.46, .46, .030, .02), (-.16, -1.62, .22, .034, -.02)]: thorn(x, -.03, g, l, w, b)
    return np.clip(a * (.88 + .12 * dry) - (1 - dry) * .34 * step(.20, .8, np.hypot(U, V0)), 0, 1)

cells = [slash(), crack(), scorch(), splash(), ring(), puff(40), puff(77), cut()]
sheet = np.concatenate([np.concatenate(cells[:4], 1), np.concatenate(cells[4:], 1)], 0)
os.makedirs(out, exist_ok=True)
Image.fromarray(np.uint8(sheet * 255)).save(os.path.join(out, 'marks.webp'), quality=82, method=6)
Image.fromarray(np.uint8(np.concatenate([dry, brush], 0) * 255)).save(os.path.join(out, 'strokes.webp'), quality=74, method=6)
print({f: os.path.getsize(os.path.join(out, f)) for f in ('marks.webp', 'strokes.webp')})
