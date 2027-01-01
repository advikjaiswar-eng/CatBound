"""The music for how he dies (src/duel/dirge.ts plays it). usage: dirge.py <out folder> [piece ...]
The same tune as everywhere else, D G E, D G E A, A E G D D, in three: the lullaby. His bell sounds E and B, so the vigil is in
E minor and the bell belongs to it; when he is let go it turns to G. The vigil goes round for as long as the player takes."""
import sys, os, subprocess, zlib, json
import numpy as np
import band
from band import SR
from score import Song, master
L = 'mix'; TUNE = 'D5:2 G5:1 | E5:3 | D5:1.5 G5:.5 E5:1 | A5:3 | A5:2 E5:1 | G5:2 D5:1 | D5:3'
def pen(s): return lambda who, n, t, d, v: [s.note(L, who, m, t, d, v, .012) for m in n.split()]
def lament():
    """He goes down, and gets up. It never finishes: the last blow cuts it off."""
    s = Song(60, 4, 'Em', 2, 15); N = pen(s)
    N('timp', 'E2', .02, 3, .6); N('bass', 'E1', 0, 6, .6); N('celli', 'E2 B2', .05, 5.4, .5); N('violas', 'G3 B3', .4, 4.6, .3)
    N('violin', 'B4', .5, 1.1, .5); N('violin', 'G5', 1.5, 1.3, .56); N('violin', 'F#5', 2.7, .7, .5); N('violin', 'E5', 3.3, 1.9, .5)
    N('celli', 'C3 G3', 5.2, 9, .46); N('bass', 'C2', 5.2, 9, .5); N('violas', 'E4 G4', 5.2, 9, .36); N('violin', 'D5', 5.2, .9, .5); N('violin', 'E5', 6, 1.1, .54); N('violin', 'B5', 7, 6, .5)
    N('ctrem', 'C3 G3', 5.4, 9, .3); N('vtrem', 'B4 F#5', 6.6, 8, .3); N('horn', 'E3 B3', 6.2, 7, .34); s.hit(L, 'swell', 4.6, .4, 1, 6); return s
VIGIL = 'Em7 C G D Am Em Bm7 D'
def vigil(): return Song(66, 3, VIGIL, 6)
def bed():
    s = vigil(); s.arp(L, 'piano', 0, 8, '0.2.4./0.3.4.', .5, .32, 0, 3.2, 40); s.pad(L, ['violas'], 0, 8, .2); s.roots(L, 'bass', 0, 8, (0,), .3, 3, 28)
    for b, n in ((1, 'E5'), (3, 'A4'), (5, 'G4'), (7, 'A4')): s.note(L, 'piano', n, b*s.bar+s.q, 3.4, .36)
    return s
def warm():
    s = vigil(); s.pad(L, ['violas', 'violins', 'violins'], 0, 8, .4); s.arp(L, 'harp', 0, 8, '024354', .5, .34, 0, 2.2, 43); return s
def song():
    s = vigil(); s.tune(L, 'violin', TUNE, 0, .5, 0, .24); s.tune(L, 'celli', 'B3:3 | C4:2 E4:1 | D4:3 | F#4:2 D4:1 | E4:3 | B3:2 E4:1 | D4:3 | A3:3', 0, .4, 0, .2); return s
def high():
    s = vigil(); s.tune(L, 'violins', TUNE, 0, .5, 0, .24); s.tune(L, 'violins', TUNE, 0, .4, -12, .24); s.tune(L, 'horn', 'G3:3 | G3:3 | B3:3 | A3:3 | C4:3 | B3:3 | B3:3 | A3:3', 0, .42); s.tune(L, 'glock', TUNE, 0, .16, 12); return s
def flight():
    """Two seconds of letting go, and fifteen of flying. The sun comes into sight on bar five."""
    s = Song(82, 3, 'Em C G C Em D F C G', 7, 21); N = pen(s); b = s.bar; at = lambda n, q=0: n*b+q*s.q
    N('glass', 'B5', 0, 2.4, .3); N('violas', 'G3 B3', 0, 2.3, .26); N('celli', 'E3', 0, 2.3, .3); s.hit(L, 'rise', .45, .34); [s.note(L, 'harp', m, .6+j*.13, 2, .3+.02*j) for j, m in enumerate('D3 G3 B3 D4 G4 B4 D5 G5 B5 D6'.split())]
    # Alone, and then everybody.
    s.arp(L, 'harp', 2, 8, '024576', .5, .44, 0, 2, 43); s.arp(L, 'piano', 1, 8, '0.2.4.', .5, .34, 0, 3, 42); s.pad(L, ['violas', 'violas', 'violins'], 2, 5, .36); s.roots(L, 'bass', 2, 5, (0,), .44, 3, 28)
    s.tune(L, 'violin', 'D5:2 G5:1 | E5:3', 2, .56, 0, .2); s.tune(L, 'flute', 'D5:2 G5:1 | E5:3', 2, .26, 12); N('violin', 'B4', at(1), 1.4, .4); N('violin', 'D5', at(1, 2), .8, .46)
    for who, up, v in (('violins', 0, .6), ('violin', 0, .5), ('violins', -12, .5)): s.tune(L, who, 'D5:1.5 G5:.5 E5:1 | A5:3', 4, v, up, .2)
    N('horn', 'G3 B3', at(4), b, .44); N('horn', 'A3 D4', at(5), b, .56); s.hit(L, 'swell', at(6)-4, .62, 1, 4.6); [s.note(L, 'timp', 'D3', at(5)+j*s.q/3, .5, .22+.05*j) for j in range(9)]
    # The sun.
    N('timp', 'F2', at(6), 2, .8); s.hit(L, 'cym', at(6), .6); s.hit(L, 'boom', at(6), .7); N('bells', 'A4', at(6), 6, .4); N('bells', 'G4', at(7), 6, .34); N('bells', 'D5', at(8), 7, .4)
    for who, up, v in (('violins', 12, .56), ('violins', 0, .76), ('violins', -12, .6), ('flute', 12, .4)): s.tune(L, who, 'A5:2 E5:1 | G5:2 D5:1' if up < 12 else 'A5:2 E5:1 | G5:2 D5:1', 6, v, up, .1)
    s.tune(L, 'horn', 'C4:1 F4:1 A4:1 | G4:2 E4:1 | D4:3', 6, .7); N('horn', 'G3', at(8), 3.6, .5); N('trombone', 'F2 C3', at(6), b, .5); N('trombone', 'C3 G3', at(7), b, .46); N('celli', 'F2 C3 A3', at(6), b, .66); N('celli', 'C3 G3 E3', at(7), b, .62); N('violas', 'C4 F4', at(6), b, .56); N('violas', 'C4 E4', at(7), b, .54); N('bass', 'F1', at(6), b, .66); N('bass', 'C2', at(7), b, .6)
    # And over the edge of it.
    N('bass', 'G1', at(8), 4.6, .5); N('celli', 'G2 D3', at(8), 4.4, .5); N('violas', 'B3 D4', at(8), 4.4, .42); N('violins', 'D5 G4', at(8), 4, .5); N('timp', 'G2', at(8), 3, .5); [s.note(L, 'harp', m, at(8)+j*.2, 2.6, .44-.02*j) for j, m in enumerate('G2 D3 G3 B3 D4 G4 B4 D5 G5'.split())]; N('glass', 'D6', at(8)+1, 3.4, .28); return s
def goodnight():
    """One pair of hands at a piano. Two knocks come first; then the tune, as far as the note before the last."""
    s = Song(60, 3, 'G', 5, 14.5); N = pen(s)
    for t, n, d, v in ((2.2, 'G2 D3', 3.6, .34), (2.3, 'D5', 1.5, .42), (3.9, 'G5', .9, .4), (4.7, 'C3 G3', 3.4, .32), (4.8, 'E5', 2.6, .42), (5.8, 'C4', 2, .24), (7.3, 'B2 D3', 3, .3), (7.4, 'D5', 1.2, .4), (8.6, 'G5', .5, .36), (9.1, 'E5', 1, .38), (10.1, 'D3 A3', 5, .3), (10.2, 'A5', 4, .42), (11.4, 'F#4', 3, .24)): N('piano', n, t, d, v)
    N('violas', 'D4', 4.7, 5, .12); N('violas', 'D4 F#4', 10.1, 4.4, .14); return s
def last():
    """The end of the tune, that he was waiting for."""
    s = Song(60, 3, 'G', 6, 9); N = pen(s)
    for t, n, d, v in ((.55, 'C3 G3', 3, .32), (.6, 'A4', 1.1, .42), (1.65, 'E4', .7, .36), (2.35, 'D3 B3', 2.6, .3), (2.4, 'G4', 1.3, .4), (3.7, 'D4', 1.2, .36), (4.9, 'G2 D3', 5, .34), (4.95, 'D4', 4.6, .36), (5.5, 'B4', 4, .22), (6.1, 'G5', 4, .2)): N('piano', n, t, d, v)
    N('violas', 'C4 E4', .6, 1.8, .14); N('celli', 'G2 D3', 4.9, 4.4, .24); N('violas', 'G3 B3', 4.9, 4.4, .18); N('glass', 'D6', 6.1, 3, .14); return s
def gold():
    """The light goes out over the sea, and everybody is right to be happy. It climbs for ten bars to a chord that never comes."""
    s = Song(82, 3, 'G D Em C G D C D C D', 10, 27); N = pen(s); b = s.bar; at = lambda n, q=0: n*b+q*s.q
    s.hit(L, 'swell', 0, .4, 1, 4.6); N('horn', 'D4', .1, 1, .5); N('horn', 'G4', at(0, 1.5), 1.6, .6); s.pad(L, ['violas', 'violins', 'violas'], 0, 9, .44); s.roots(L, 'bass', 0, 9, (0,), .52, 3, 28); s.roots(L, 'celli', 0, 9, (0,), .46, 3, 36)
    s.arp(L, 'harp', 0, 9, '024576', .5, .42, 0, 2, 43)
    for who, up, v in (('horn', -12, .66), ('violins', -12, .5)): s.tune(L, who, 'D5:2 G5:1 | E5:3 | D5:1.5 G5:.5 E5:1 | A5:3', 1, v, up, .1)
    for who, up, v in (('violins', 0, .7), ('violins', 12, .44), ('flute', 0, .4), ('horn', -12, .6), ('violin', 0, .4)): s.tune(L, who, 'A5:2 E5:1 | G5:2 D5:1 | E5:1 G5:1 A5:1 | B5:3 | C6:3' if up < 12 else 'A5:2 E5:1 | G5:2 D5:1 | E5:1 G5:1 A5:1 | B5:3 | C6:3', 5, v, up, .1)
    for n, k in ((0, 'G2'), (3, 'C3'), (5, 'D3'), (6, 'C3'), (7, 'D3'), (8, 'C3')): N('timp', k, at(n), 2, .6+.03*n)
    for n, k in ((5, 'D3 A3'), (6, 'C3 G3'), (7, 'D3 F#3'), (8, 'C3 G3')): N('trombone', k, at(n), b, .5)
    for n, k in ((5, 'D5'), (6, 'G5'), (7, 'A5'), (8, 'G5')): N('bells', k, at(n), 5, .32)
    s.hit(L, 'cym', at(5), .5); s.hit(L, 'boom', at(5), .5); [s.note(L, 'timp', 'D3', at(9)+j*s.q/3, .5, .3+.05*j) for j in range(9)]; s.hit(L, 'swell', at(10)-4.4, .6, 1, 4.6)
    N('violins', 'D5 A5', at(9), 5, .66); N('violins', 'D6', at(9), 5, .5); N('horn', 'D4 A4', at(9), 4.6, .6); N('trombone', 'D3 A3', at(9), 4.6, .5); N('celli', 'D3 A3', at(9), 4.8, .56); N('bass', 'D2', at(9), 4.8, .6); N('violas', 'F#4 A4', at(9), 4.8, .5); return s
def grey():
    """What is left of it: one violin that was holding the top note, and then three notes of the tune with nobody to answer."""
    s = Song(54, 3, 'Em', 8, 26); N = pen(s); N('violin', 'D6', 0, 5.4, .3); N('violin', 'B5', 5.2, 6, .22); N('glass', 'B5', 5, 6, .16); N('celli', 'E2', 2.4, 9, .26); N('bass', 'E1', 2.4, 9, .26); N('violas', 'B3', 4, 7, .14)
    for t, n, d, v in ((12.6, 'D4', 1.6, .32), (14.4, 'G4', 1.2, .3), (15.8, 'E4', 5, .32), (15.8, 'C3', 5, .22), (20.4, 'B3', 5, .2)): N('piano', n, t, d, v)
    N('celli', 'C3', 15.6, 6, .14); return s
def journey():
    """The road to Act 2, on the film's own clock (src/road/journey.ts). Nothing at all, then a piano on grey water, the lamp, what swims, the storm, nine lamps. The wave cuts it off in the middle of a note. One low breath for the Queen, and three notes for the name."""
    s = Song(60, 4, 'Em', 1, 94.5); N = pen(s)
    for t, n, d, v in ((7.2, 'E2 B2', 6, .24), (8.4, 'D4', 2, .28), (10.3, 'G4', 1.4, .26), (11.6, 'E4', 4, .28), (14.2, 'C3', 4, .2), (14.6, 'B3', 3, .22)): N('piano', n, t, d, v)
    N('violas', 'G3 B3', 9, 8, .1)
    # The lamp behind them.
    N('celli', 'G2 D3', 16.6, 5, .36); N('violas', 'B3 D4', 16.9, 4.6, .3); N('violin', 'D5', 17.4, 2, .4); N('violin', 'G5', 19.3, 1.2, .42); N('violin', 'E5', 20.5, 2.6, .44); N('celli', 'C3 G3', 20.5, 4.6, .36); N('horn', 'E3 G3', 20.7, 4, .3); N('violins', 'C5 E5', 20.6, 4, .28); N('bells', 'G4', 20.5, 6, .22); N('violin', 'B4', 23, 3.4, .26)
    # Under the boat.
    N('bass', 'E1', 25.2, 8, .5); N('ctrem', 'E2 B2', 26.4, 6, .26); s.hit(L, 'bowed', 27, .26); N('glass', 'F#5', 28.2, 4, .14); N('bass', 'F1', 29.6, 4, .4)
    # The storm.
    s.hit(L, 'swell', 30.2, .5, 1, 4.6)
    for i in range(32):
        t = 32+i*.62; N('timp', 'E2' if i % 8 < 5 else 'C2', t, 1, .2+.009*i) if i % 2 == 0 else None
    for t, c, b, v in ((32, 'E3 B3', 'E1', .34), (35, 'C3 G3', 'C2', .38), (38, 'A2 E3', 'A1', .42)): N('ctrem', c, t, 3.2, v); N('bass', b, t, 3.1, v+.1)
    N('vtrem', 'B4 E5', 34.2, 4, .26); N('vtrem', 'C5 F#5', 37.8, 3.4, .32); N('trombone', 'E2 B2', 36.9, 2, .44); N('trombone', 'A2 E3', 39.2, 2, .5); s.hit(L, 'boom', 39.2, .5)
    # Him, and the lamps. Everything stops shaking.
    N('celli', 'E3', 41.2, 2, .3); CH = ('C3 G3', 'G2 D3', 'A2 E3', 'E3 B3', 'C3 G3', 'D3 A3', 'E3 B3', 'C3 G3', 'D3 A3'); TOP = ('E5', 'D5', 'C5', 'B4', 'E5', 'F#5', 'G5', 'G5', 'A5')
    for i in range(9): t = 42.6+i*.84; N('bells', TOP[i], t, 5, .22+.014*i); N('harp', CH[i], t, 2.4, .34); N('celli', CH[i], t, 1.1, .26+.022*i); N('violins', TOP[i], t, 1, .2+.03*i) if i > 2 else None
    N('horn', 'D4 A4', 49.4, 1.4, .4); N('violin', 'B4', 50.4, 3.2, .42); N('celli', 'E2 B2', 50.4, 5, .46); N('violas', 'G3', 50.6, 4, .32); s.hit(L, 'swell', 51.9, .74, 1, 4.3); N('timp', 'E2', 52.9, 2, .7); N('ctrem', 'E2 F2', 52.6, 4, .5); N('vtrem', 'B4 C5', 53.4, 4, .46); [N('timp', 'E2', 54.2+j*.13, .5, .24+.03*j) for j in range(15)]
    # Sand.
    N('bass', 'D1', 76.5, 11, .34); N('celli', 'D2 A2', 78, 9, .24); N('violas', 'F3 A3', 80, 6.4, .18); N('glass', 'A5', 81, 6, .14); N('horn', 'D3 A3', 82.6, 3.6, .22); s.hit(L, 'gong', 83.6, .3, .7)
    for t, n, d, v in ((88.2, 'D4', 1.6, .36), (89.8, 'G4', 1.2, .34), (91.1, 'E4', 6, .38), (91.1, 'A2', 6, .26)): N('piano', n, t, d, v)
    return s
P = {f.__name__: f for f in (lament, bed, warm, song, high, flight, goodnight, last, gold, grey, journey)}; ROUND = ('bed', 'warm', 'song', 'high')
LEVEL = {'lament': -21, 'bed': -26, 'warm': -26, 'song': -24, 'high': -24, 'flight': -19, 'goodnight': -25, 'last': -25, 'gold': -18, 'grey': -27, 'journey': -23}
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for name in sys.argv[2:] or list(P):
        band.rng = np.random.default_rng(zlib.crc32(name.encode())); s = P[name](); x = s.mix(L)
        if name in ROUND:  # What is still ringing at the end rings over the beginning, and a little more than once round is kept to cut in.
            n = int(round(s.len*SR)); y = x[:n].copy(); y[:len(x)-n] += x[n:]; x = np.concatenate([y, y[:SR//2]])
        if name == 'journey':  # Under water, all of it, at once: a tenth of a second and no echo.
            a, b, c = int(56.1*SR), int(56.25*SR), int(74*SR); x[a:b] *= np.linspace(1, 0, b-a)[:, None]; x[b:c] = 0
        x = master(x, LEVEL[name]); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', f'{out}/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
        print(f'{name:10s} {s.len:.4f}s peak {np.abs(x).max():.2f}', [round(float(20*np.log10(np.sqrt((x[i:i+SR*2]**2).mean())+1e-9))) for i in range(0, len(x), SR*2)], flush=True)
