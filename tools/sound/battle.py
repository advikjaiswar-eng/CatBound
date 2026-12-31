"""The music for the fight (src/duel/battle.ts plays it). usage: battle.py <out folder> [layer ...]
Four layers of one piece, 24 bars at 152 in E minor, his bell's own key. They run together, and more of them are let in as he
weakens. The tune is the lullaby again, D G E, D G E A: his, and angry."""
import sys, os, subprocess, zlib
import numpy as np
import band
from band import SR
from score import Song, low, master
L = 'mix'; WAY = 'Em Em C D Em G Am B  C D Bm Em Am C B B  Em G D A C G Am B'
def new(): return Song(152, 4, WAY, 5)
def drive():
    """What never stops: low strings, timpani, a big drum."""
    s = new()
    for i in range(24):
        r = low(s.cs[i], 36); t = i*s.bar
        for j in range(16):
            m = [r, r, r+12, r, r+7, r, r+12, r+7][j % 8]; s.note(L, 'cspic', m, t+j*.25*s.q, .22, .84 if j in (0, 3, 6, 10, 12) else .44, .005)
        for q, v in ((0, .9), (1.5, .55), (2.5, .7)): s.note(L, 'timp', low(s.cs[i], 41), t+q*s.q, 1, v)
        for q, v in ((0, .85), (1.5, .5), (3, .6)): s.hit(L, 'boom', t+q*s.q, v)
        if i % 4 == 3:
            for j in range(8): s.hit(L, 'tomH' if j % 4 < 2 else 'tomL', t+(2+j*.25)*s.q, .5+.05*j)
    s.roots(L, 'bass', 0, 24, (0, 2), .6, 1.7, 28); s.drum(L, 'frame', 0, 24, '7..5..6./7..5.565', .5, .8); return s
def heat():
    """Brass on the weight of the bar, violas hammering across it."""
    s = new()
    for i in range(24):
        t = i*s.bar; r = low(s.cs[i], 38)
        for j in range(16):
            if j % 8 in (0, 3, 6): s.note(L, 'vspic', s.v[i][j % 3], t+j*.25*s.q, .22, .74, .006)
            elif j % 2 == 0: s.note(L, 'vspic', s.v[i][0], t+j*.25*s.q, .2, .46, .006)
        if i % 2 == 0: s.hit(L, 'swell2', max(0, (i+2)*s.bar-2.1), .4, 1, 2.5)
        for q, d in ((0, 1.4), (1.5, .9), (2.5, 1.3)): s.note(L, 'trombone', r, t+q*s.q, d*s.q, .76); s.note(L, 'trombone', r+7, t+q*s.q, d*s.q, .62)
        if i % 8 == 0: s.hit(L, 'cym', t, .75)
    s.pad(L, ['vtrem', 'vtrem', 'vtrem'], 0, 24, .3, 'ctrem'); return s
def cry():
    """The tune."""
    s = new(); s.tune(L, 'horn', 'D4:6 G4:2 | E4:8 | D4:6 G4:2 | E4:3 A4:5 | G4:4 E4:4 | B4:8 | C5:6 A4:2 | B4:4 D#5:4', 0, .84); s.tune(L, 'celli', 'D4:6 G4:2 | E4:8 | D4:6 G4:2 | E4:3 A4:5 | G4:4 E4:4 | B4:8 | C5:6 A4:2 | B4:4 D#5:4', 0, .7)
    for up, v in ((0, .76), (-12, .6)): s.tune(L, 'violins', 'E5:4 G5:4 | F#5:4 A5:4 | B5:6 F#5:2 | G5:8 | A5:4 C6:4 | B5:4 G5:4 | F#5:4 D#5:4 | B4:8 | B5:6 G5:2 | D6:8 | A5:4 F#5:4 | E5:4 A5:4 | G5:6 E5:2 | D5:4 G5:4 | C6:4 A5:4 | B5:8', 8, v, up)
    s.tune(L, 'horn', 'E4:8 | G4:8 | F#4:8 | A4:8 | G4:8 | D4:8 | E4:8 | D#4:8', 16, .74); return s
def fury():
    """The end of it: bells, a running line on top, twice the drums."""
    s = new()
    for i in range(24):
        t = i*s.bar; v = s.v[i]
        for j in range(16): s.note(L, 'vspic', v[(0, 1, 2, 1)[j % 4]]+12, t+j*.25*s.q, .2, .74 if j % 4 == 0 else .48, .005)
        for j in range(8): s.hit(L, 'hand' if j % 2 else 'tomL', t+j*.5*s.q, .72 if j in (0, 3, 6) else .4)
        if i % 2 == 0: s.note(L, 'bells', low(s.cs[i], 62), t, 4, .5)
        if i % 4 == 0: s.hit(L, 'cym', t, .7)
        s.note(L, 'horn', s.v[i][1], t, s.bar*.95, .6); s.note(L, 'horn', s.v[i][2], t, s.bar*.95, .56)
    return s
P = {f.__name__: f for f in (drive, heat, cry, fury)}; LEVEL = {'drive': -21, 'heat': -23, 'cry': -21, 'fury': -23}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:] or list(P):
        band.rng = np.random.default_rng(zlib.crc32(name.encode())); s = P[name](); x = s.mix(L); n = int(round(s.len*SR)); y = x[:n].copy(); y[:len(x)-n] += x[n:]; x = master(np.concatenate([y, y[:SR//2]]), LEVEL[name])
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '80k', f'{out}/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
        print(f'{name:6s} {s.len:.4f}s peak {np.abs(x).max():.2f}', [round(float(20*np.log10(np.sqrt((x[i:i+SR*4]**2).mean())+1e-9))) for i in range(0, n, SR*4)], flush=True)
