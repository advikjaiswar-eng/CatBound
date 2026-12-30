"""How clearly each fighter and weapon stands out, in greyscale at thumbnail size.
   python3 tools/audit/readable.py <folder from views.cjs> [more folders]
For every point on an outline: the brightness just inside against just outside (0-255). A point counts as clear at 16 or more."""
import glob, os, sys
import numpy as np
from PIL import Image
W, PARTS = 320, {'Wick': (255, 0, 0), 'sword': (255, 255, 0), 'keeper': (0, 255, 0), 'snuffer': (0, 0, 255)}
def grow(m):
    o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; return o
def near(g, m):
    s, n = np.zeros(g.shape), np.zeros(g.shape); h = np.where(m, g, 0.0)
    for dy in range(-2, 3):
        for dx in range(-2, 3): s += np.roll(np.roll(h, dy, 0), dx, 1); n += np.roll(np.roll(m, dy, 0), dx, 1)
    return s / np.maximum(n, 1), n
for d in sys.argv[1:]:
    print(d)
    for f in sorted(glob.glob(os.path.join(d, '*.png'))):
        mp = os.path.join(d, 'mask', os.path.basename(f))
        if not os.path.exists(mp): continue
        im = Image.open(f).convert('L'); size = (W, round(im.height * W / im.width)); g = np.asarray(im.resize(size, Image.LANCZOS), float); k = np.asarray(Image.open(mp).convert('RGB').resize(size, Image.BOX), float); out = []
        for name, c in PARTS.items():
            m = np.abs(k - c).max(2) < 128
            if m.sum() < 12: out.append(f'{name} hidden'); continue
            ring = grow(m) & ~m; a, na = near(g, m); b, nb = near(g, ~grow(m)); ok = ring & (na > 0) & (nb > 0); diff = np.abs(a - b)[ok]; out.append(f'{name} {np.median(diff):3.0f} / {100 * (diff >= 16).mean():3.0f}%')
        print(f'  {os.path.basename(f)[:-4]:24}', '   '.join(out))
