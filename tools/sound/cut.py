"""Cuts the game's sounds from real recordings. Nothing here is generated.
Sources: CC0 clips from Freesound, taken from the FSD50K mirror on Hugging Face.
usage: cut.py <cache folder> <folder with FSD50K dev.csv eval.csv dev.json eval.json>
Writes src/audio/rec/{sprite.wav, sprite.json, *.mp3} and SOUND-CREDITS.md"""
import sys, os, csv, json, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
cache, meta = sys.argv[1:3]; SR = 32000; OUT = 'src/audio/rec'; os.makedirs(cache, exist_ok=True); os.makedirs(OUT, exist_ok=True)
# name: (what it is, sources, how many, seconds, band-pass, minimum gap between cuts)
R = {
 'soil': ('paw on trodden soil', '386007 278925 278927 278926', 10, .17, (70, 9000), .2),
 'grass': ('paw on turf', '335176 274679 48248 362249 155920', 10, .2, (160, 11000), .2),
 'cloth': ('gambeson and scarf moving', '97167 396429 371717', 8, .24, (150, 9000), .2),
 'strap': ('belt, buckle and shoulder plate', '119933 127555 138043', 8, .16, (200, 7500), .18),
 'swing': ('blade through air', '59990 59992 59994 59995 60001 60004 60005 60007 60013', 9, .3, (150, 12000), 9),
 'heave': ('slow heavy swing', '60002 60003 60009 395264 395265 395266', 6, .5, (90, 11000), 9),
 'cut': ('cloth parting: the sharp contact', '378915 389805 398406 426268', 8, .11, (700, 14000), .12),
 'thud': ('soft weight: the body of a hit', '405705 389665 346695 346693 187136 346694 346692', 7, .24, (50, 4500), .3),
 'lint': ('loose stuff settling: the tail', '106130 411070 389805', 7, .5, (500, 9000), .4),
 'land': ('landing', '346692 346693 346694 346695 187136 203086', 6, .34, (45, 7000), .4),
 'roll': ('rolling through grass', '155920 395564 106130', 6, .42, (180, 9000), .45),
 'yowl': ('the hero, hurt', '262312 262313 262314 262308', 5, .5, (250, 11000), .5),
 'twist': ('rope pulled tight: a Fluffmite about to strike', '330247 95264', 5, .34, (180, 9000), .14),
 'rustle': ('a Fluffmite noticing', '396429 97167 411070', 5, .32, (300, 10000), .3),
 'lid': ('kettle lid', '33919 33921 33922 33923 33925 33926', 6, .4, (250, 11000), .4),
 'ember': ('embers', '422742 422741 422850 422851', 9, .12, (400, 12000), .15),
 'steel': ('blade ready', '429148 336982 336983', 3, .4, (900, 12000), .4),
 'crow': ('crows on the cliff', '391841 414320', 4, 1.3, (400, 9000), 1.2),
 'sheep': ('sheep, a long way off', '414541', 3, 1.5, (180, 5000), 1.0),
}
LOOP = {'wind': ('wind over the rise', '244296', 26), 'boil': ('the kettle, barely simmering', '180935', 9), 'purr': ('purr', '118959', 6)}
IR = ('ir', 'the echo: how a real mountain valley answers one loud bang', '160791', 1.5)
SNAP = {'soil', 'grass', 'strap', 'cut', 'thud', 'lid', 'ember', 'land'}  # contacts: the attack is the first thing you hear
ROW = {r['fname']: f for f in ('dev', 'eval') for r in csv.DictReader(open(f'{meta}/{f}.csv'))}
INFO = {**json.load(open(f'{meta}/dev.json')), **json.load(open(f'{meta}/eval.json'))}
used = {}
def get(k):
    p = f'{cache}/{k}.wav'; assert 'publicdomain/zero' in INFO[k]['license'], k
    if not os.path.exists(p): subprocess.run(['curl', '-sfL', '-o', p, f'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{ROW[k]}/{k}.wav'], check=True)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; return k, np.frombuffer(raw, np.float32).astype(float)
ids = {k for v in R.values() for k in v[1].split()} | {k for v in LOOP.values() for k in v[1].split()} | {IR[2]}
with ThreadPoolExecutor(12) as ex: W = dict(ex.map(get, ids))
def band(x, lo, hi):
    n = len(x); X = np.fft.rfft(x, n*2); f = np.fft.rfftfreq(n*2, 1/SR); return np.fft.irfft(X/np.sqrt(1+(lo/np.maximum(f, 1))**6)/np.sqrt(1+(f/hi)**8))[:n]
def env(x, ms=4): w = max(1, int(SR*ms/1000)); return np.sqrt(np.convolve(x*x, np.ones(w)/w, 'same'))
def cuts(x, n, sec, gap, reach):
    """Loudest separate events, each starting on its attack."""
    e = env(x); L = int(sec*SR); G = int(gap*SR); m = e.copy(); out = []
    while len(out) < n:
        p = int(np.argmax(m)); pk = e[p]
        if pk <= 0 or (out and pk < out[0][1]*.12): break
        a = p; floor = pk*.12; back = max(0, p-int(reach*SR))
        while a > back and e[a] > floor: a -= 1
        a = max(0, a-int(.001*SR)); s = x[a:a+L].copy()
        if len(s) > L*.4:
            s[:32] *= np.linspace(0, 1, 32); q = int(len(s)*.45); s[-q:] *= np.cos(np.linspace(0, np.pi/2, q))**1.5; out.append((s, pk))
        m[max(0, p-G):p+G] = 0
        if not m.any(): break
    return [s for s, _ in out]
sprite, index, pos = [], {}, 0; rep = []
for name, (_, src, n, sec, bp, gap) in R.items():
    pools = []
    for k in src.split():
        c = cuts(band(W[k], *bp), n, sec, gap, .014 if name in SNAP else .09)
        if c: pools.append([(k, s) for s in c])
    pick = []
    while len(pick) < n and any(pools):
        for p in pools:
            if p and len(pick) < n: pick.append(p.pop(0))
    index[name] = []
    for k, s in pick:
        s = s/np.sqrt(np.sort(s*s)[-max(1, int(len(s)*.3)):].mean())*.16; pk = np.abs(s).max(); s = s*min(1, .92/pk); s = np.tanh(s*1.0) if pk > .92 else s
        index[name].append([round(pos/SR, 5), round(len(s)/SR, 4)]); sprite += [s, np.zeros(int(.02*SR))]; pos += len(s)+int(.02*SR); used.setdefault(k, set()).add(name)
        X = np.abs(np.fft.rfft(s))**2; f = np.fft.rfftfreq(len(s), 1/SR); at = np.argmax(env(s))/SR*1000
        rep.append((name, k, round(at), round((X*f).sum()/X.sum()), round(float(np.abs(s).max()), 2)))
x = np.concatenate(sprite); pcm = (np.clip(x, -1, 1)*32767).astype('<i2').tobytes()
import wave
with wave.open(f'{OUT}/sprite.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)
ir = W[IR[2]]; p = int(np.argmax(np.abs(ir))); ir = ir[p:p+int(IR[3]*SR)].copy(); ir[:int(.03*SR)] *= 0; ir = band(ir, 120, 7000)*np.exp(-np.arange(len(ir))/SR*2.2)*np.linspace(1, 0, len(ir)); ir /= np.sqrt((ir**2).sum()); used.setdefault(IR[2], set()).add('ir')
with wave.open(f'{OUT}/ir.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(ir/np.abs(ir).max(), -1, 1)*32767).astype('<i2').tobytes())
for name, (_, k, sec) in LOOP.items():
    v = band(W[k], 60, 9000); n = min(len(v), int(sec*SR)); e = env(v, 400); best = min(range(0, max(1, len(v)-n), SR//2), key=lambda a: e[a:a+n].std()/(e[a:a+n].mean()+1e-9)); s = v[best:best+n].copy()
    f = min(int(1.5*SR), n//4); head = s[:f].copy(); s = s[f:]; t = np.linspace(0, np.pi/2, f); s[-f:] = s[-f:]*np.cos(t)+head*np.sin(t)  # the end runs into the beginning
    s = s/np.sqrt((s*s).mean())*.1; s = np.clip(s, -.98, .98); used.setdefault(k, set()).add(name)
    with wave.open(f'{cache}/{name}_loop.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((s*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{cache}/{name}_loop.wav', '-b:a', '72k', f'{OUT}/{name}.mp3'], check=True)
json.dump(index, open(f'{OUT}/sprite.json', 'w'), separators=(',', ':'))
what = {**{k: v[0] for k, v in R.items()}, **{k: v[0] for k, v in LOOP.items()}, 'ir': IR[1]}
with open('SOUND-CREDITS.md', 'w') as f:
    f.write('# Sound credits\n\nEvery file below is a real recording from Freesound, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Downloaded from the FSD50K mirror on Hugging Face; author, title and licence are from its metadata. Cut by `tools/sound/cut.py`: trimmed, band-limited, levelled.\n\n| Freesound file | Author | Licence | Used for |\n| --- | --- | --- | --- |\n')
    for k in sorted(used, key=int): f.write(f"| [{INFO[k]['title'].replace('|', '/')}](https://freesound.org/s/{k}/) | {INFO[k]['uploader']} | CC0 | {'; '.join(what[u] for u in sorted(used[k]))} |\n")
    f.write('\n# Texture credits\n\nThe surface grain in `src/assets/craft/detail.jpg` is packed from these [Poly Haven](https://polyhaven.com) scans, all CC0:\n\n'+''.join(f'- [{n}](https://polyhaven.com/a/{n})\n' for n in 'curly_teddy_natural rough_linen knitted_fleece fabric_leather_02 oak_wood_planks rock_face_03 park_dirt bark_brown_02 rusty_metal_02'.split()))
for n in index: print(n, len(index[n]), [r[1:] for r in rep if r[0] == n])
