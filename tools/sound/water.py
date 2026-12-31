"""Oars and water against a hull, for the crossing. Real recordings, CC0, from the FSD50K mirror of Freesound on Hugging Face.
usage: water.py <cache folder> <folder with FSD50K dev.csv eval.csv dev.json eval.json>
Writes public/sound/{oar1..oar6,amb-hull}.mp3 and adds its own lines to SOUND-CREDITS.md. Run it after cut.py."""
import sys, os, csv, json, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
cache, meta = sys.argv[1:3]; SR = 32000; os.makedirs(cache, exist_ok=True)
OARS = '316584 316577 316598 316578 316586 316589 316580 316597'.split(); HULL = ['390287', '364694', '376796']; WANT = 6
ROW = {r['fname']: f for f in ('dev', 'eval') for r in csv.DictReader(open(f'{meta}/{f}.csv'))}
INFO = {**json.load(open(f'{meta}/dev.json')), **json.load(open(f'{meta}/eval.json'))}
def get(k):
    p = f'{cache}/{k}.wav'; assert 'publicdomain/zero' in INFO[k]['license'], k
    if not os.path.exists(p): subprocess.run(['curl', '-sfL', '--retry', '4', '-o', p, f'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{ROW[k]}/{k}.wav'], check=True)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; return k, np.frombuffer(raw, np.float32).astype(float)
with ThreadPoolExecutor(8) as ex: W = dict(ex.map(get, OARS+HULL))
def band(x, lo, hi):
    n = len(x); X = np.fft.rfft(x, n*2); f = np.fft.rfftfreq(n*2, 1/SR); return np.fft.irfft(X/np.sqrt(1+(lo/np.maximum(f, 1))**6)/np.sqrt(1+(f/hi)**8))[:n]
def env(x, ms): w = max(1, int(SR*ms/1000)); return np.sqrt(np.convolve(x*x, np.ones(w)/w, 'same'))
def save(name, x, ch=1, rate='80k'): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-map_metadata', '-1', '-b:a', rate, f'public/sound/{name}.mp3'], input=np.clip(x, -.95, .95).astype(np.float32).tobytes(), check=True)
used, got = {}, []
for k in OARS:  # one whole stroke from each: from just before the blade goes in until the drips are over
    x = band(W[k], 90, 9000); e = env(x, 60); p = int(np.argmax(e)); floor = np.percentile(e, 15); print(k, INFO[k]['title'], f'{len(x)/SR:.1f}s', f'peak at {p/SR:.2f}', f'clear by {20*np.log10(e[p]/(floor+1e-9)):.0f} dB')
    a = max(0, p-int(.45*SR)); s = x[a:a+int(1.7*SR)].copy(); q = int(.06*SR); s[:q] *= np.linspace(0, 1, q); q = min(len(s)//2, int(.7*SR)); s[-q:] *= np.cos(np.linspace(0, np.pi/2, q)); got.append((e[p]/(floor+1e-9), k, s/np.sqrt((s*s).mean())*.07))
for i, (_, k, s) in enumerate(sorted(got, key=lambda g: -g[0])[:WANT]): save(f'oar{i+1}', s); used[k] = 'an oar going into the water'
def rough(k): e = env(band(W[k], 90, 8000), 900); return e.std()/e.mean()
for k in HULL: print(k, INFO[k]['title'], f'{len(W[k])/SR:.0f}s', f'evenness {rough(k):.2f}')
k = min((h for h in HULL if len(W[h]) > 12*SR), key=rough); used[k] = 'small waves against the boat'
v = band(W[k], 90, 8000)[int(.2*SR):][:40*SR]; f = int(2*SR); t = np.linspace(0, np.pi/2, f); head = v[:f].copy(); v = v[f:].copy(); v[-f:] = v[-f:]*np.cos(t)+head*np.sin(t); v = v/np.sqrt((v*v).mean())*.1
save('amb-hull', np.stack([v, np.roll(v, len(v)*2//5)], 1)*.8+v[:, None]*.2, 2)
c = open('SOUND-CREDITS.md').read(); rows = ''.join(f"| [{INFO[k]['title']}](https://freesound.org/s/{k}/) | {INFO[k]['uploader']} | CC0 | {w} |\n" for k, w in sorted(used.items(), key=lambda q: int(q[0])) if f'/s/{k}/' not in c)
if rows: i = c.index('\n# Texture credits'); c = c[:i].rstrip('\n')+'\n'+rows+c[i:]; open('SOUND-CREDITS.md', 'w').write(c)
print(used)
