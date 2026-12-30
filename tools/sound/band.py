"""The orchestra. Every note is a recording of a real instrument from two public domain (CC0) libraries by
Versilian Studios: VSCO 2 Community Edition and VCSL. This file finds them, tunes them and plays them.
Only the hall they stand in is computed."""
import os, re, glob, json, subprocess, hashlib
import numpy as np
from scipy.signal import oaconvolve, butter, sosfilt
SR = 44100
LIB = os.environ.get('LIBS', '/home/user/sgossner')
CACHE = os.environ.get('BAND_CACHE', '/tmp/band'); os.makedirs(CACHE, exist_ok=True)
NN = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(s):
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', s); return NN[m[1]]+{'#': 1, 'b': -1, '': 0}[m[2]]+12*(int(m[3])+1)
V, C = 'vsco-2-ce/', 'vcsl/'
# folder, soft files, loud files, kind (s: held, p: struck or plucked), pan, reverb send, trim dB, seconds to speak, seconds to let go, octave the file names are off by
I = {
 'violins': (V+'Strings/Violin Section/susVib/', '_v1', '_v2', 's', -.38, .42, 0, .2, .55),
 'violas': (V+'Strings/Viola Section/susvib/', '_v1', '_v2', 's', .16, .42, 0, .2, .55),
 'celli': (V+'Strings/Cello Section/susvib/', '_v1', '_v3', 's', .36, .4, 0, .18, .55),
 'bass': (V+'Strings/Solo Contrabass/SusVib/', '_v1', '_v3', 's', .46, .34, 0, .16, .5),
 'violin': (V+'Strings/Solo Violin/Arco Vib/', '_p.', '_f.', 's', -.2, .46, 0, .1, .4),
 'timp': (V+'Percussion/Timpani/', '_v1', '_v3', 'p', .1, .42, 0, 0, 1.6),
 'cspic': (V+'Strings/Cello Section/spic/', '_v1', '_v2', 'p', .34, .24, 0, 0, .2),
 'vspic': (V+'Strings/Viola Section/spic/', '_v1', '_v2', 'p', -.2, .26, 0, 0, .2),
 'vtrem': (V+'Strings/Violin Section/Trem/', '_v1', '_v2', 's', -.4, .46, 0, .3, .5),
 'ctrem': (V+'Strings/Cello Section/trem/', '_v1', '_v2', 's', .36, .4, 0, .3, .5),
 'cpizz': (V+'Strings/Cello Section/pizzT/', '_v1', '_v2', 'p', .3, .3, 0, 0, .5),
 'vpizz': (V+'Strings/Violin Section/Pizz/', '_v1', '_v2', 'p', -.34, .32, 0, 0, .5),
 'flute': (V+'Woodwinds/Flute/susvib/', '_v1', '_v1', 's', -.1, .46, 0, .06, .3),
 'clarinet': (V+'Woodwinds/Clarinet/susLong/', '_v1', '_v2', 's', .12, .4, 0, .06, .3),
 'oboe': (V+'Woodwinds/Oboe/Vib/', '_v1', '_v3', 's', .06, .42, 0, .05, .3),
 'bassoon': (V+'Woodwinds/Bassoon/vib/', '_v1', '_v2', 's', .2, .36, 0, .05, .3),
 'bassoonS': (V+'Woodwinds/Bassoon/stac/', '_v1', '_v2', 'p', .2, .3, 0, 0, .2),
 'horn': (V+'Brass/F Horn/sus/', '_v1', '_v3', 's', -.3, .5, 0, .09, .4),
 'trombone': (V+'Brass/Tenor Trombone/sus/', '_v1', '_v2', 's', .3, .4, 0, .06, .3),
 'harp': (C+'Chordophones/Composite Chordophones/Concert Harp/', '_mf|_p', '_f', 'p', -.26, .38, 0, 0, 1.2),
 'piano': (C+'Chordophones/Zithers/Grand Piano, Steinway B/Sus/', 'vl1|vl2', 'vl3', 'p', 0, .34, 0, 0, .9),
 'kalimba': (C+'Idiophones/Plucked Idiophones/Kalimba, Kenya/', '.', '.', 'p', .1, .3, 0, 0, .8),
 'chimes': (C+'Idiophones/Struck Idiophones/Hand Chimes/', 'main', 'main', 'p', -.1, .5, 0, 0, 1.5),
 'bells': (C+'Idiophones/Struck Idiophones/Tubular Bells 1/', '_pp|_p', '_f|_ff', 'p', .22, .5, 0, 0, 2.5),
 'glock': (C+'Idiophones/Struck Idiophones/Glockenspiel/', 'soft', 'medium', 'p', -.3, .5, 0, 0, 1.2),
 'glass': (C+'Idiophones/Friction Idiophones/Wine Glasses/Sustains/', 'Slow', 'Slow', 's', .05, .55, 0, .5, 1.2),
 'psaltery': (C+'Chordophones/Zithers/Psaltery, Bowed and Plucked/LongBow/', '.', '.', 's', -.12, .55, 0, .1, .8),
 'recorder': (C+'Aerophones/Edge-blown Aerophones/Baroque Tenor Recorder/SusVib/', '.', '.', 's', -.08, .4, 0, .05, .25),
 'ocarina': (C+'Aerophones/Edge-blown Aerophones/Ocarina, Typical/Sustains/', '.', '.', 's', .1, .5, 0, .06, .3),
 'harmonica': (C+'Aerophones/Free Aerophones/Harmonica-Hohner-Super64/Sustains/', '.', '.', 's', .08, .4, 0, .06, .3),
 'organ': (C+"Aerophones/Edge-blown Aerophones/Renaissance Organ/8'/", '.', '.', 's', 0, .5, 0, .08, .5),
}
S = 'vcsl/Idiophones/Struck Idiophones/'; M = 'vcsl/Membranophones/Struck Membranophones/'
# Without a pitch: soft to loud.
D = {
 'frame': ([M+'Frame Drum/HDrumL_Hit_v2*', M+'Frame Drum/HDrumL_Hit_v3*'], -.1, .32), 'hand': ([M+'Frame Drum/HDrumS_Hand*', M+'Frame Drum/HDrumS_HitM*v2*', M+'Frame Drum/HDrumS_HitM*v3*'], .2, .28),
 'boom': ([M+'Bass Drum 1/*_v2_*', M+'Bass Drum 1/*_v3_*', M+'Bass Drum 1/*_v5_*'], .05, .4), 'tomH': ([M+'Tom 1/Mallet/*HitM_v2*', M+'Tom 1/Mallet/*HitM_v3*', M+'Tom 1/Mallet/*HitM_v4*'], -.3, .3), 'tomL': ([M+'Tom 2/Mallet/*HitM_v2*', M+'Tom 2/Mallet/*HitM_v3*', M+'Tom 2/Mallet/*HitM_v4*'], .3, .3),
 'swell': ([S+'Suspended Cymbal 1/susCymb1_cresc_4s*'], -.2, .3), 'swell2': ([S+'Suspended Cymbal 1/susCymb1_cresc_2s*'], -.2, .3), 'cym': ([S+'Suspended Cymbal 1/susCymb1_hit_pp1*', S+'Suspended Cymbal 1/susCymb1_hit_mp1*', S+'Suspended Cymbal 1/susCymb1_hit_f1*'], -.24, .36),
 'bowed': ([S+'Suspended Cymbal 1/susCymb1_bow_13*', S+'Suspended Cymbal 1/susCymb1_bow_20*'], .3, .5), 'gong': ([S+'Gong 1/gong_p.*', S+'Gong 1/gong_mf.*'], .1, .4), 'stars': ([S+'Mark Trees/Legacy/windchimes_slowDesc1*'], -.2, .45), 'rise': ([S+'Mark Trees/Legacy/windchimes_slowAsc1*'], .2, .45),
 'shaker': ([S+'Shaker, Small/Mid_ShakerLowFaster*', S+'Shaker, Small/Mid_ShakerHighFaster*'], .4, .2), 'block': ([S+'Slit Drum/*Hi*_v1*', S+'Slit Drum/*Hi*_v2*'], .3, .25), 'log': ([S+'Slit Drum/*Lo*_v1*', S+'Slit Drum/*Lo*_v2*'], -.3, .25), 'sea': (['vcsl/Membranophones/Other Membranophones/Ocean Drum/*Sus_1*', 'vcsl/Membranophones/Other Membranophones/Ocean Drum/*Sus_2*'], 0, .2),
}
def load(p):
    q = f'{CACHE}/{hashlib.md5(p.encode()).hexdigest()}.npy'
    if os.path.exists(q): return np.load(q)
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{LIB}/{p}', '-ac', '2', '-ar', str(SR), '-t', '16', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(r, np.float32).reshape(-1, 2).copy(); t = q+f'.{os.getpid()}.npy'; np.save(t, x); os.replace(t, q); return x
def find(p): return sorted(os.path.relpath(f, LIB) for f in glob.glob(f'{LIB}/{p}'))
def near(x, m0, lo=-.5, hi=.5):
    """The note a recording really sounds, near the one its name promises."""
    m = np.abs(x).max(1); a = int(np.argmax(m > m.max()*.2)); s = x[a+2500:a+2500+40000].mean(1)
    n = 1 << 18; X = np.abs(np.fft.rfft(s*np.hanning(len(s)), n)); best = (-1, m0)
    for k in np.arange(m0+lo, m0+hi+.001, .02):
        h = 440*2**((k-69)/12); v = sum(X[int(round(h*j/SR*n))] ** .5*.8**j for j in range(1, 7) if h*j < 15000)
        if v > best[0]: best = (v, k)
    return best[1], X
OCT = {}
def bank(name):
    """[(midi, file, onset, level)] for soft and loud."""
    q = f'{CACHE}/bank-{name}.json'
    if os.path.exists(q): return json.load(open(q))
    folder, soft, loud = I[name][:3]; files = [os.path.relpath(f, LIB) for f in glob.glob(f'{LIB}/{glob.escape(folder)}**/*.wav', recursive=True)]; rows = []
    for f in sorted(files):
        m = re.findall(r'(?:_|^)([A-G]#?-?\d)(?=_|\.)', os.path.basename(f))
        if m and '_rel' not in f.lower().replace('_rel_', '_') and 'decay' not in f.lower(): rows.append((f, midi(m[0] if 'Mbira' in f else m[-1])))
    if name == 'timp':  # no names to go by: the drum's own ring says what it is tuned to
        out = [[], []]
        for f in find(folder+'*Hit*'):
            x = load(f); a = int(np.argmax(np.abs(x).max(1) > np.abs(x).max()*.08)); s = x[a+4000:a+64000].mean(1); n = 1 << 19; X = np.abs(np.fft.rfft(s*np.hanning(len(s)), n)); lo, hi = int(66/SR*n), int(200/SR*n); h = (lo+int(np.argmax(X[lo:hi])))/n*SR
            for j, pat in enumerate((soft, loud)):
                if pat in f: out[j].append((float(69+12*np.log2(h/440)), f, max(0, a-90), float(np.sqrt((x[a+500:a+6500]**2).mean())+1e-6)))
        for j in (0, 1): out[j].sort()
        json.dump(out, open(q, 'w')); print('timp', [round(r[0], 1) for r in out[0]+out[1]]); return out
    votes = []
    for f, m in rows[::max(1, len(rows)//9)]:
        x = load(f); sc = []
        for o in (-12, 0, 12, 24):
            h = 440*2**((m+o-69)/12); a = int(np.argmax(np.abs(x).max(1) > np.abs(x).max()*.2)); s = x[a+2500:a+42500].mean(1); n = 1 << 17; X = np.abs(np.fft.rfft(s*np.hanning(len(s)), n)); pk = lambda k: X[max(0, int(h*k/SR*n*.985)):int(h*k/SR*n*1.015)+2].max() if h*k < 16000 else 0
            # The true note has its own first harmonic and odd ones too; one below it has neither.
            sc.append((pk(1)**.5+pk(3)**.5*.8+pk(2)**.5*.6+pk(5)**.5*.5)*(1 if pk(1) > X.max()*.03 else .5)*(.9 if o == 24 else 1))
        votes.append((-12, 0, 12, 24)[int(np.argmax(sc))])
    off = 12 if name in ('horn', 'bells') else max(set(votes), key=votes.count); out = [[], []]
    for f, m in rows:
        x = load(f); pk = np.abs(x).max()
        if len(x) < 3000 or pk < 1e-4: continue
        a = int(np.argmax(np.abs(x).max(1) > pk*(.08 if I[name][3] == 'p' else .05))); k, _ = near(x, m+off); s = x[a+2000:a+2000+(22050 if I[name][3] == 's' else 6000)]; row = (float(k), f, max(0, a-90), float(np.sqrt((s**2).mean())+1e-6))
        for j, pat in enumerate((soft, loud)):
            if re.search(pat.replace('.', '.') if pat == '.' else pat.replace('_p.', r'_p\.').replace('_f.', r'_f\.'), os.path.basename(f)): out[j].append(row)
    for j in (0, 1): out[j].sort()
    if not out[1]: out[1] = out[0]
    json.dump(out, open(q, 'w')); print(f"{name:10s} octave {off:+d} votes {votes} notes {[round(r[0]) for r in out[0]]}", flush=True); return out
_B = {}; _RR = {}; rng = np.random.default_rng(7)
def resample(x, r):
    if abs(r-1) < 1e-4: return x
    n = int((len(x)-3)/r); t = np.arange(n)*r+1; i = t.astype(int); f = (t-i)[:, None]; a, b, c, d = x[i-1], x[i], x[i+1], x[np.minimum(i+2, len(x)-1)]
    return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
def note(name, m, dur, vel):
    """One note, level 1 at vel 1 for every instrument, so the score can be balanced on paper."""
    if name not in _B: _B[name] = bank(name)
    _, _, _, kind, _, _, _, att, rel = I[name]; L = _B[name][1 if vel > .62 else 0]; d = min(abs(r[0]-m) for r in L); c = [r for r in L if abs(r[0]-m) < d+.6]
    k = _RR[name] = _RR.get(name, 0)+1; k0, f, a, lev = c[k % len(c)]; x = load(f)[a:]; r = 2**((m-k0)/12); need = int((dur+rel+.1)*SR); y = resample(x[:int((need*r)+SR*2)], r)
    if kind == 's':
        e = np.abs(y).max(1); body = len(y)
        if body < need:  # the player breathes in: overlap the held part with itself
            lo, hi = int(body*.38), int(body*.8); seg = hi-lo; xf = min(int(.35*SR), seg//3); z = y[:hi].copy()
            while len(z) < need:
                s = y[lo-xf:hi].copy(); w = np.linspace(0, np.pi/2, xf)[:, None]; z[-xf:] = z[-xf:]*np.cos(w)+s[:xf]*np.sin(w); z = np.concatenate([z, s[xf:]])
            y = z
    y = y[:need].copy(); n = len(y); t = np.arange(n)/SR; env = np.ones(n)
    if att: env *= np.clip(t/att, 0, 1)**.8
    env *= np.where(t > dur, np.cos(np.clip((t-dur)/rel, 0, 1)*np.pi/2)**1.6, 1)
    if kind == 's' and dur > 1.2: env *= .8+.2*np.sin(np.pi*np.clip(t/dur, 0, 1))**.8  # a held note is never flat
    return y*env[:, None]*(.09/lev)*vel**1.35
def place(x, pan):
    a = (pan+1)*np.pi/4; m = x.mean(1, keepdims=True); w = x*.65+m*.35; return w*np.array([np.cos(a), np.sin(a)])*1.2
def hall(seconds=2.9, seed=3):
    g = np.random.default_rng(seed); n = int(seconds*1.25*SR); t = np.arange(n)/SR; out = np.zeros((n, 2))
    for lo, hi, rt in ((90, 500, 1.05), (500, 2200, 1.), (2200, 5200, .66), (5200, 9000, .36)):
        out += sosfilt(butter(2, (lo, hi), 'band', fs=SR, output='sos'), g.standard_normal((n, 2)), axis=0)*np.exp(-6.9*t/(seconds*rt))[:, None]
    pre = int(.024*SR); out *= np.clip(t/.03, 0, 1)[:, None]
    for d, k in ((.011, .5), (.019, .4), (.027, .42), (.041, .3)): out[int(d*SR), 0] += k*3; out[int((d+.004)*SR), 1] += k*3
    out = np.concatenate([np.zeros((pre, 2)), out]); return out/np.sqrt((out**2).sum()/2)
HALL = hall()
class Take:
    """A stretch of tape with named layers."""
    def __init__(s, seconds, tail=5.): s.n = int((seconds+tail)*SR); s.len = seconds; s.dry = {}; s.wet = {}
    def put(s, layer, x, t, wet):
        for d, k in ((s.dry, 1), (s.wet, wet)):
            b = d.setdefault(layer, np.zeros((s.n, 2))); i = int(t*SR); e = min(s.n, i+len(x))
            if i >= 0 and e > i: b[i:e] += x[:e-i]*k
    def note(s, layer, name, m, t, dur, vel, loose=.012):
        m = midi(m) if isinstance(m, str) else m; t = max(0, t+rng.normal(0, loose)); vel = float(np.clip(vel*(1+rng.normal(0, .05)), .02, 1.4)); s.put(layer, place(note(name, m, dur, vel), I[name][4]), t, I[name][5])
    def hit(s, layer, name, t, vel, rate=1., cut=None):
        g, pan, wet = D[name]; fs = find(g[min(len(g)-1, int(vel*len(g)))]); assert fs, name; k = _RR[name] = _RR.get(name, 0)+1; x = load(fs[k % len(fs)]); pk = np.abs(x).max()
        if name not in ('swell', 'swell2', 'stars', 'rise', 'bowed', 'sea'): x = x[max(0, int(np.argmax(np.abs(x).max(1) > pk*.06))-60):]
        x = resample(x, rate)*(.42/pk)*vel**1.3
        if cut: n = int(cut*SR); x = x[:n].copy(); q = min(n//2, int(.6*SR)); x[-q:] *= np.cos(np.linspace(0, np.pi/2, q))[:, None]
        s.put(layer, place(x, pan), max(0, t+rng.normal(0, .006)), wet)
    def mix(s, layer, hp=32):
        x = s.dry[layer]+oaconvolve(s.wet[layer], HALL, axes=0)[:s.n]*.9; x = sosfilt(butter(2, hp, 'high', fs=SR, output='sos'), x, axis=0); q = int(1.2*SR); x[-q:] *= np.cos(np.linspace(0, np.pi/2, q))[:, None]; return x
