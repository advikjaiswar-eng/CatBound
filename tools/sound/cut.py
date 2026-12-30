"""Cuts the game's sounds from real recordings. Nothing here is generated.
Sources: CC0 clips from Freesound, taken from the FSD50K mirror on Hugging Face.
Bells, drums and the menu's plucked note come from the VCSL instrument library, also CC0.
usage: cut.py <cache folder> <folder with FSD50K dev.csv eval.csv dev.json eval.json> <VCSL folder>
Writes src/audio/rec/{sprite.mp3, sprite.json, *.mp3}, public/sound/amb-*.mp3 and SOUND-CREDITS.md"""
import sys, os, csv, json, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
cache, meta, vcsl = sys.argv[1:4]; SR = 32000; OUT = 'src/audio/rec'; os.makedirs(cache, exist_ok=True); os.makedirs(OUT, exist_ok=True); os.makedirs('public/sound', exist_ok=True)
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
 'fire': ('fire catching', '267887 249809 182119', 6, .7, (80, 11000), .7),
 'frost': ('ice cracking', '177214 119452', 6, .42, (250, 13000), .2),
 'glass': ('something frozen, breaking', '203368 203372 203373 203374', 5, .8, (300, 13000), .8),
 'bolt': ('a thunderclap', '74892 17057 21733', 3, 1.5, (45, 10000), 2),
 'gust': ('one gust of wind', '352421 60002 395264', 4, 1.1, (120, 8000), 1),
 'boom': ('a soft, large explosion', '67475 67477 67479 67480', 4, 1.0, (32, 5000), 2),
 'buzz': ('wings: a real bee', '117145 94920 103046', 5, .5, (140, 8000), .5),
 'cup': ('crockery', '214186 214188', 6, .3, (400, 12000), .25),
 'clang': ('a blow stopped by metal', '164561 164562 319529 164573 202010', 6, .5, (160, 11000), .6),
 'crack': ('dry wood giving way', '183451 183453 109359 183450', 6, .36, (120, 11000), .3),
 'pop': ('a cork', '353241 347353', 3, .22, (200, 11000), .2),
 'splat': ('something wet', '360942 361030', 2, .36, (90, 9000), .5),
 'stones': ('earth and small stones', '164764', 5, .55, (70, 8000), .5),
 'wings': ('wings', '153277 164475 120107 389170', 6, .42, (120, 9000), .4),
 'mew': ('kittens, speaking up', '64005 64007 64009 64011 64013 64015 64017', 7, .42, (300, 12000), .5),
 'meow': ('grown cats, speaking up', '66510 66512 66513 66514 66515 66517 66518', 7, .5, (220, 11000), .6),
 'paper': ('an old page', '211246', 3, .5, (300, 12000), .5),
 'gull': ('gulls', '263786 318092', 3, 1.4, (500, 9000), 1.2),
 'owl': ('an owl', '72718', 2, 2.2, (200, 5000), 2.2),
 'drip': ('water, far inside something', '166950 166951 166952', 5, .4, (300, 9000), .3),
 'creak': ('a hull against a quay', '73257', 4, 1.5, (90, 5000), 1.5),
}
# Struck instruments, whole. (what, [file, semitones to move it], seconds)
H = {
 'ring': ('the four harbour bells, tuned D E G A', [('Idiophones/Struck Idiophones/Tubular Bells 1/chimes_D3_ff_rr1.wav', 0), ('Idiophones/Struck Idiophones/Tubular Bells 1/chimes_E3_ff_rr2.wav', 0), ('Idiophones/Struck Idiophones/Tubular Bells 1/chimes_G#3_ff_rr1.wav', -1), ('Idiophones/Struck Idiophones/Tubular Bells 1/chimes_A#3_ff_rr1.wav', -1)], 3.2),
 'drum': ('a concert bass drum', [(f'Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_{v}_Sum.wav', 0) for v in ('v3_rr1', 'v3_rr2', 'v5_rr1', 'v5_rr2')], 1.1),
 'pluck': ('menus: one tine of a kalimba', [('Idiophones/Plucked Idiophones/Kalimba, Kenya/Mbira6_Normal_MainSpirit_%s_vl3_rr2.wav' % n, k) for n, k in (('B3_k3', -1), ('D#4_k13', -1), ('F#3_k10', 1))], .5),
 'chime': ('hand chimes', [(f'Idiophones/Struck Idiophones/Hand Chimes/sus_{n}_r01_main.wav', k) for n, k in (('D4', 0), ('G#4', -1), ('E4', 0), ('A#5', -1))], 1.6),
}
BED = {'amb-meadow': ('birds over the meadow', '182500'), 'amb-leaves': ('wind in dry leaves', '336652'), 'amb-crickets': ('crickets after dark', '202749'), 'amb-sea': ('the sea', '164911')}
LOOP = {'wind': ('wind over the rise', '244296', 26), 'boil': ('the kettle, barely simmering', '180935', 9), 'purr': ('purr', '118959', 6)}
IR = ('ir', 'the echo: how a real mountain valley answers one loud bang', '160791', 1.5)
SNAP = {'soil', 'grass', 'strap', 'cut', 'thud', 'lid', 'ember', 'land'}  # contacts: the attack is the first thing you hear
ROW = {r['fname']: f for f in ('dev', 'eval') for r in csv.DictReader(open(f'{meta}/{f}.csv'))}
INFO = {**json.load(open(f'{meta}/dev.json')), **json.load(open(f'{meta}/eval.json'))}
used = {}
def get(k):
    p = f'{cache}/{k}.wav'; assert 'publicdomain/zero' in INFO[k]['license'], k
    if not os.path.exists(p): subprocess.run(['curl', '-sfL', '--retry', '5', '--retry-all-errors', '-o', p, f'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/{ROW[k]}/{k}.wav'], check=True)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; return k, np.frombuffer(raw, np.float32).astype(float)
ids = {k for v in R.values() for k in v[1].split()} | {k for v in LOOP.values() for k in v[1].split()} | {v[1] for v in BED.values()} | {IR[2]}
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
def raw(p, ch=1, rate=1.):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-af', f'aresample={SR*2},asetrate={int(SR*2*rate)},aresample={SR}', '-ac', str(ch), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; return np.frombuffer(r, np.float32).astype(float)
for name, (_, files, sec) in H.items():
    index[name] = []
    for f, k in files:
        s = raw(f'{vcsl}/{f}', 1, 2**(k/12)); a = max(0, int(np.argmax(np.abs(s) > np.abs(s).max()*.05))-20); s = s[a:a+int(sec*SR)]; q = int(len(s)*.5); s[-q:] *= np.cos(np.linspace(0, np.pi/2, q))**1.4; s = s/np.abs(s).max()*.62
        index[name].append([round(pos/SR, 5), round(len(s)/SR, 4)]); sprite += [s, np.zeros(int(.02*SR))]; pos += len(s)+int(.02*SR)
# Browsers disagree about the silence MP3 adds at the front, so the first thing in the file is a click at a known time.
MARK = np.zeros(int(.1*SR)); MARK[int(.05*SR):int(.05*SR)+3] = .9; sprite.insert(0, MARK); index = {n: [[round(a+.1, 5), b] for a, b in v] for n, v in index.items()}
x = np.concatenate(sprite); pcm = (np.clip(x, -1, 1)*32767).astype('<i2').tobytes()
import wave
with wave.open(f'{cache}/sprite.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{cache}/sprite.wav', '-map_metadata', '-1', '-b:a', '112k', f'{OUT}/sprite.mp3'], check=True)
for name, (_, k) in BED.items():  # stereo, by letting the right ear hear the same place a while later
    v = band(W[k], 70, 11000); f = min(int(2*SR), len(v)//5); t = np.linspace(0, np.pi/2, f); v = v[int(.2*SR):len(v)-int(.2*SR)]; e = env(v, 700); v = v*np.minimum(1.6, (e.mean()/(e+1e-9)))**.6; head = v[:f].copy(); v = v[f:].copy(); v[-f:] = v[-f:]*np.cos(t)+head*np.sin(t)
    v = np.clip(v/np.sqrt((v*v).mean())*.1, -.95, .95); st = np.stack([v, np.roll(v, len(v)*2//5)], 1)*.8+v[:, None]*.2; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '80k', f'public/sound/{name}.mp3'], input=st.astype(np.float32).tobytes(), check=True); used.setdefault(k, set()).add(name)
ir = W[IR[2]]; p = int(np.argmax(np.abs(ir))); ir = ir[p:p+int(IR[3]*SR)].copy(); ir[:int(.03*SR)] *= 0; ir = band(ir, 120, 7000)*np.exp(-np.arange(len(ir))/SR*2.2)*np.linspace(1, 0, len(ir)); ir /= np.sqrt((ir**2).sum()); used.setdefault(IR[2], set()).add('ir')
with wave.open(f'{OUT}/ir.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(ir/np.abs(ir).max(), -1, 1)*32767).astype('<i2').tobytes())
for name, (_, k, sec) in LOOP.items():
    v = band(W[k], 60, 9000); n = min(len(v), int(sec*SR)); e = env(v, 400); best = min(range(0, max(1, len(v)-n), SR//2), key=lambda a: e[a:a+n].std()/(e[a:a+n].mean()+1e-9)); s = v[best:best+n].copy()
    f = min(int(1.5*SR), n//4); head = s[:f].copy(); s = s[f:]; t = np.linspace(0, np.pi/2, f); s[-f:] = s[-f:]*np.cos(t)+head*np.sin(t)  # the end runs into the beginning
    s = s/np.sqrt((s*s).mean())*.1; s = np.clip(s, -.98, .98); used.setdefault(k, set()).add(name)
    with wave.open(f'{cache}/{name}_loop.wav', 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((s*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{cache}/{name}_loop.wav', '-b:a', '72k', f'{OUT}/{name}.mp3'], check=True)
json.dump(index, open(f'{OUT}/sprite.json', 'w'), separators=(',', ':'))
what = {**{k: v[0] for k, v in R.items()}, **{k: v[0] for k, v in LOOP.items()}, **{k: v[0] for k, v in BED.items()}, 'ir': IR[1]}
with open('SOUND-CREDITS.md', 'w') as f:
    f.write('# Sound credits\n\nEvery file below is a real recording from Freesound, released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Downloaded from the FSD50K mirror on Hugging Face; author, title and licence are from its metadata. Cut by `tools/sound/cut.py`: trimmed, band-limited, levelled.\n\n## Music, bells and drums\n\nThe score is written for this game in `tools/sound/score.py` and played on recordings of real instruments from two libraries by [Versilian Studios](https://versilian-studios.com), both CC0 1.0:\n\n- [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE): strings, woodwind, brass, timpani\n- [VCSL](https://github.com/sgossner/VCSL): piano, harp, bells, chimes, wine glasses, psaltery, recorder, harmonica, kalimba, drums and cymbals; also '+'; '.join(v[0] for v in H.values())+' among the effects\n\nThe reverb around the music is computed. Every note is a recording.\n\n## Effects\n\n| Freesound file | Author | Licence | Used for |\n| --- | --- | --- | --- |\n')
    for k in sorted(used, key=int): f.write(f"| [{INFO[k]['title'].replace('|', '/')}](https://freesound.org/s/{k}/) | {INFO[k]['uploader']} | CC0 | {'; '.join(what[u] for u in sorted(used[k]))} |\n")
    f.write('\n# Texture credits\n\nThe surface grain in `src/assets/craft/detail.jpg` is packed from these [Poly Haven](https://polyhaven.com) scans, all CC0:\n\n'+''.join(f'- [{n}](https://polyhaven.com/a/{n})\n' for n in 'curly_teddy_natural rough_linen knitted_fleece fabric_leather_02 oak_wood_planks rock_face_03 park_dirt bark_brown_02 rusty_metal_02'.split()))
for n in index: print(n, len(index[n]), [r[1:] for r in rep if r[0] == n])
