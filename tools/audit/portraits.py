"""Packs the pictures from portraits.cjs: one sheet of faces, one picture of Wick for each weapon. Seen on black and on white, so what shows through is known exactly."""
import sys, json
from pathlib import Path
from PIL import Image, ImageChops
src, out = Path(sys.argv[1]), Path(__file__).resolve().parents[2] / 'src/ui/pics'; out.mkdir(exist_ok=True)
def cut(n):
    k, w = (Image.open(src / f'{n}-{i}.png').convert('RGB') for i in (0, 1)); d = ImageChops.subtract(w, k).convert('L'); a = d.point(lambda v: max(0, min(255, round((255 - v - 24) * 255 / 222))))
    px = k.load(); al = a.load(); W, H = k.size
    for y in range(H):
        for x in range(W):
            q = al[x, y]
            if 0 < q < 250: px[x, y] = tuple(min(255, int(c * 255 / max(q, 30))) for c in px[x, y])
    k.putalpha(a); return k
faces = sorted({p.name[:-6] for p in src.glob('*-0.png')} - {f'wick-{w}' for w in ('sword', 'claws', 'hammer', 'staff')}); N, C = 168, 8
sheet = Image.new('RGBA', (N * C, N * -(-len(faces) // C)))
for i, f in enumerate(faces): sheet.paste(cut(f).resize((N, N), Image.LANCZOS), (i % C * N, i // C * N))
if len(faces) > 20: sheet.save(out / 'faces.webp', quality=84, method=6); (out / 'faces.json').write_text(json.dumps(faces) + '\n')
for w in ('sword', 'claws', 'hammer', 'staff'):
    if (src / f'wick-{w}-0.png').exists(): cut(f'wick-{w}').resize((440, 440), Image.LANCZOS).save(out / f'wick-{w}.webp', quality=86, method=6)
print({p.name: p.stat().st_size for p in out.iterdir()})
