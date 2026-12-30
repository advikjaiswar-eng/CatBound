"""The score. usage: score.py <out folder> [piece ...]   (see band.py for the players)
One tune runs through all of it: the four-bell harbour call, D G E, D G E A, A E G D D, which the moths know as a lullaby.
Each region harmonises it its own way, so by the time somebody says what it is, the player has been hearing it for hours."""
import sys, os, subprocess, json
import numpy as np
from itertools import product
from band import Take, midi, SR, NN
Q = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), '6': (0, 4, 7, 9), '9': (0, 4, 7, 2), 'm9': (0, 3, 7, 2), 'sus': (0, 5, 7), 'sus2': (0, 2, 7), '#4': (0, 4, 7, 6), 'm6': (0, 3, 7, 9), 'dim': (0, 3, 6)}
def chord(c):
    b = c.split('/'); r = b[0][:2] if b[0][1:2] in ('#', 'b') else b[0][:1]; n = lambda s: (NN[s[0]]+{'#': 1, 'b': -1}.get(s[1:2], 0)) % 12
    return n(b[1]) if len(b) > 1 else n(r), [(n(r)+q) % 12 for q in Q[b[0][len(r):]]]
def voices(cs, lo=55, hi=74, n=3):
    """Three upper parts that move as little as they can, and never leap together."""
    out, was = [], None
    for c in cs:
        b, pcs = chord(c); pool = [m for m in range(lo, hi+1) if m % 12 in pcs]; best = None
        for v in product(pool, repeat=n):
            if any(v[i+1]-v[i] < 3 or v[i+1]-v[i] > 10 for i in range(n-1)): continue
            miss = len(set(pcs[:3])-{m % 12 for m in v}-{b}); cost = miss*7+(sum(abs(a-z) for a, z in zip(v, was)) if was else abs(v[1]-64)*2)
            if len(pcs) > 3 and pcs[3] not in {m % 12 for m in v}: cost += 4
            if best is None or cost < best[0]: best = (cost, v)
        was = best[1]; out.append(was)
    return out
def low(c, a=36): b = chord(c)[0]; return a+(b-a) % 12
class Song(Take):
    def __init__(s, bpm, beats, chords, tail=5., seconds=None):
        s.cs = chords.replace('|', ' ').split(); s.q = 60/bpm; s.beats = beats; s.bar = beats*s.q; super().__init__(seconds or len(s.cs)*s.bar, tail); s.v = voices(s.cs)
    def tune(s, layer, who, text, bar, vel, up=0, shape=.16, legato=1.04, lag=0.):
        """'D5:2 G5:1' is a note and its beats, 'r' is a rest. Phrases rise and fall over four bars."""
        t = bar*s.bar; tot = 0
        for w in text.replace('|', ' ').split():
            n, _, b = w.partition(':'); b = float(b or 1)
            if n != 'r': arc = 1+shape*np.sin(np.pi*((tot/s.beats) % 4)/4); s.note(layer, who, midi(n)+up, t+lag+tot*s.q, b*s.q*legato, vel*arc, .014)
            tot += b
    def pad(s, layer, who, a, b, vel, bass='celli', swell=.18):
        """Held strings. A note two chords share is held through, the way a section would."""
        names = [bass]+list(who)
        lines = [[low(s.cs[i], 43 if bass == 'celli' else 36) for i in range(a, b)]]+[[s.v[i][k] for i in range(a, b)] for k in range(3)]
        for k, L in enumerate(lines):
            i = 0
            while i < len(L):
                j = i+1
                while j < len(L) and L[j] == L[i] and j-i < 3: j += 1
                x = (a+i-a)/max(1, b-a); s.note(layer, names[min(k, len(names)-1)], L[i], (a+i)*s.bar-.05, (j-i)*s.bar+.12, vel*(1+swell*np.sin(np.pi*x))*(1.1 if k == 0 else 1-.06*k), .03); i = j
    def arp(s, layer, who, a, b, pat, step, vel, up=0, long=1.6, base=48):
        """Broken chords. Digits count up the chord from its root; '.' rests."""
        for i in range(a, b):
            root, pcs = chord(s.cs[i]); seq = [base+(root-base) % 12]; m = seq[0]
            while len(seq) < 10:
                m += 1
                if m % 12 in pcs: seq.append(m)
            P = pat.split('/')[(i-a) % len(pat.split('/'))]
            for k, ch in enumerate(P):
                if ch != '.': s.note(layer, who, seq[int(ch)]+up, i*s.bar+k*step*s.q, long*s.q, vel*(1.12 if k == 0 else .92+.08*((k*7) % 3)/2), .011)
    def roots(s, layer, who, a, b, at, vel, long=1., base=36, fifth=()):
        for i in range(a, b):
            for k, x in enumerate(at): s.note(layer, who, low(s.cs[i], base)+(7 if k in fifth else 0), i*s.bar+x*s.q, long*s.q, vel*(1 if k == 0 else .85), .012)
    def drum(s, layer, who, a, b, pat, step, vel, rate=1.):
        for i in range(a, b):
            P = pat.split('/')[(i-a) % len(pat.split('/'))]
            for k, ch in enumerate(P):
                if ch != '.': s.hit(layer, who, i*s.bar+k*step*s.q, vel*int(ch)/9, rate)
CALL = 'D5:2 G5:1 | E5:3 | D5:2 G5:1 | E5:1 A5:2 | A5:2 E5:1 | G5:3 | D5:2 D5:1 | D5:3'
def fight(s, bars, k=1., ost='cspic', dark=False):
    """The same bars again with the blood up: everything here fits over the quiet layers at any moment."""
    L = 'fight'; step = .5; n = int(s.beats/step)
    for i in range(bars):
        r = low(s.cs[i], 36); f = r+7; o = r+12; acc = [0, 3, 6, 8, 10] if n == 12 else [0, 3] if n == 6 else [0, 3, 6]
        for j in range(n*2):  # sixteenths: a low section digging in, with the weight moving about
            m = r if j % 2 == 0 else (o if j % 6 == 5 else f if j % 4 == 3 else r); s.note(L, ost, m, i*s.bar+j*step/2*s.q, .3, k*(.74 if j in (0, 6, 8) else .4), .006)
        if i % 2: [s.note(L, 'vspic', s.v[i][x % 3], i*s.bar+q*s.q, .3, .52*k, .008) for x, q in enumerate((.5, 1.5, 2., 2.5)[:int(s.beats)+1])]
        s.note(L, 'timp', low(s.cs[i], 41), i*s.bar, 1.6, .66*k); s.hit(L, 'boom', i*s.bar, .62*k)
        if i % 4 == 3: [s.hit(L, 'tomL' if q < 2 else 'tomH', i*s.bar+q*s.q, (.5+.1*q)*k) for q in np.arange(1, s.beats, .5)]
    s.drum(L, 'frame', 0, bars, '7..4.5' if s.beats == 3 else '7..4..5.', .5, .8*k); s.drum(L, 'shaker', 0, bars, '3121'*3 if s.beats == 3 else '31213121', .25 if s.beats == 3 else .5, .3*k)
    for a in range(0, bars, 8):
        for i in range(a, min(a+8, bars), 2): s.note(L, 'horn', (s.v[i][0]-12 if s.v[i][0] > 60 else s.v[i][0]), i*s.bar, s.bar*1.9, .55*k); s.note(L, 'trombone', low(s.cs[i], 40), i*s.bar, s.bar*1.7, .5*k)
        if a+8 <= bars: s.hit(L, 'swell2', (a+8)*s.bar-2.1, .34*k, 1, 2.6)
def meadow():
    A = 'G C G/B Fmaj7 Fmaj7 C G/D G '; s = Song(76, 3, A+'Em7 Bm7 C G Am7 Em7 C9 D '+A+'G9 C9 G C9 Em7 C Am7 Dsus')
    s.arp('bed', 'harp', 0, 32, '024354/013243', .5, .42, 0, 2.2, 43); s.pad('bed', ['violas', 'violas', 'violins'], 0, 8, .2); s.pad('bed', ['violas', 'violins', 'violins'], 8, 24, .27); s.pad('bed', ['violas'], 24, 32, .16); s.roots('bed', 'cpizz', 8, 24, (0, 2), .34, 1.4)
    s.tune('lead', 'flute', CALL, 0, .4); s.tune('lead', 'oboe', 'G4:1 B4:1 D5:1 | D5:2 B4:1 | E5:2 D5:1 | B4:3 | C5:2 B4:1 | G4:2 B4:1 | A4:2 G4:1 | A4:3', 8, .36)
    s.tune('lead', 'violin', CALL, 16, .42, 0, .22); s.tune('lead', 'flute', 'r:3 | r:1 C6:1 B5:1 | G5:3 | r:3 | r:1 E5:1 C5:1 | G5:3 | r:3 | D5:3', 16, .2)
    for b, n in ((0, 'D6'), (3, 'A6'), (16, 'D6'), (20, 'A6'), (24, 'G6'), (27, 'E6'), (30, 'D6')): s.note('bed', 'glock', n, b*s.bar, 3, .16)
    fight(s, 32); return s
def amberwood():
    A = 'Em7 A Em7 A A6 Em D Bm7 '; s = Song(108, 3, A+'G D Em7 Bm7 C G A Bm7 '+A+'G D Em7 Bm7 C Em A Bsus'+' Em7 A Em7 A Em7 A Bm7 Bm7')
    s.arp('bed', 'kalimba', 0, 40, '0.2341/03.2.4', .5, .46, 0, 2., 59); s.roots('bed', 'cpizz', 0, 40, (0, 2), .5, 1.2, 40, (1,)); s.arp('bed', 'vpizz', 8, 32, '.3.4..', .5, .3, 0, 1., 55); s.arp('bed', 'harp', 16, 40, '0.2.4.', .5, .3, 0, 2.4, 52); s.pad('bed', ['violas', 'violas', 'violins'], 8, 32, .2)
    s.drum('bed', 'block', 0, 40, '3..2../3...21', .5, .17); s.drum('bed', 'hand', 0, 32, '4..2../4.2..1', .5, .24)
    s.tune('lead', 'recorder', CALL, 0, .42, 0, .12, .96); s.tune('lead', 'clarinet', 'B4:1 D5:1 E5:1 | D5:2 A4:1 | G4:1 A4:1 B4:1 | F#4:3 | E4:1 G4:1 C5:1 | B4:2 D5:1 | C#5:1 B4:1 A4:1 | B4:3', 8, .38)
    s.tune('lead', 'recorder', CALL, 16, .42, 0, .12, .96); s.tune('lead', 'clarinet', 'B4:3 | C#5:3 | B4:3 | C#5:3 | C#5:3 | B4:3 | A4:3 | F#4:3', 16, .28); s.tune('lead', 'violin', 'D5:1 E5:1 B4:1 | A4:3 | G4:1 A4:1 B4:1 | F#4:3 | E4:1 G4:1 C5:1 | B4:3 | A4:1 B4:1 C#5:1 | B4:3', 24, .34)
    fight(s, 40, .95); return s
def hollows():
    s = Song(52, 3, 'Dm9 Dm9 Dm Gm/D Bb#4 Am7 Fmaj7 Fmaj7 Gm9 Bb Dm Dm9 Dm9 Bb#4 Dm Am7 Fmaj7 C Bb Gm6 Dm9 Dm9')
    for b in range(0, 22, 2): s.note('bed', 'bass', 'D2', b*s.bar, s.bar*2.1, .3, .05)
    for b, n in ((0, 'A5'), (2, 'D6'), (4, 'E6'), (6, 'A5'), (8, 'D6'), (11, 'E6'), (13, 'D6'), (16, 'A5'), (18, 'D6'), (20, 'E6')): s.note('bed', 'glass', n, b*s.bar+.4, s.bar*1.6, .26, .05)
    s.pad('bed', ['violas'], 3, 11, .15); s.pad('bed', ['violas', 'violas', 'violins'], 13, 21, .19)
    for b, n in ((1, 'A4 D5'), (5, 'E4 C5'), (9, 'F4 D5'), (12, 'A3 E5'), (15, 'C5 E5'), (19, 'G4 Bb4'), (21, 'A4 D5')): [s.note('bed', 'harp', m, b*s.bar+(j*.75+.5)*s.q, 4, .34) for j, m in enumerate(n.split())]
    s.hit('bed', 'bowed', 7*s.bar, .3); s.hit('bed', 'bowed', 17.5*s.bar, .26, .84); s.hit('bed', 'gong', 11*s.bar, .3, .8)
    for b, w in ((3, 'psaltery'), (13, 'psaltery')): s.tune('lead', w, 'D5:2 G5:1 | E5:3 | r:3 | D5:2 G5:1 | E5:1 A5:2 | r:3' if b == 3 else 'A5:2 E5:1 | G5:3 | r:3 | A5:1 E5:1 G5:1 | D5:2 D5:1 | D5:3', b, .3, 0, .1)
    s.tune('lead', 'chimes', 'r:1 D5:2 | r:3 | r:1 A5:2 | E5:3', 8, .3); s.tune('lead', 'celli', 'D4:2 G4:1 | E4:3 | D4:2 G4:1 | E4:1 A4:2', 13, .24, 0, .2, 1.05, s.bar*.5)
    t = Song(104, 3, ' '.join(c+' '+c for c in s.cs)); fight(t, 44, .92); s.dry['fight'] = np.pad(t.dry['fight'], ((0, max(0, s.n-t.n)), (0, 0)))[:s.n]; s.wet['fight'] = np.pad(t.wet['fight'], ((0, max(0, s.n-t.n)), (0, 0)))[:s.n]; return s
def lowtide():
    A = 'F9 C G/D Am7 Fmaj7 Em7 Dm7 G '; s = Song(72, 3, A+'C F C/E F Am7 F G C '+A+'Fmaj7 G Am7 Em7 F C Gsus G')
    s.arp('bed', 'harp', 0, 32, '012345654321', .25, .32, 0, 1.8, 41); s.pad('bed', ['violas', 'violas', 'violins'], 0, 32, .2); s.roots('bed', 'bass', 0, 32, (0,), .3, 3, 28)
    s.tune('lead', 'harmonica', CALL, 0, .34, -12, .22); s.tune('lead', 'celli', 'G3:2 A3:1 | C4:3 | E4:2 D4:1 | C4:3 | E4:2 F4:1 | A4:2 F4:1 | D4:2 B3:1 | C4:3', 8, .4)
    s.tune('lead', 'harmonica', CALL, 16, .36, -12, .22); s.tune('lead', 'violin', CALL, 16, .26); s.tune('lead', 'clarinet', 'A4:2 C5:1 | B4:2 G4:1 | C5:1 B4:1 A4:1 | G4:3 | A4:2 F4:1 | E4:2 G4:1 | C5:3 | B4:3', 24, .34)
    fight(s, 32, .95); return s
def harbour():
    A = 'G A G/B A F#m7 Em Bm7 D '; s = Song(69, 3, A+'G D Em7 A G D/F# A Bm7 '+A+'G D/F# Em7 F#m7 G A D D')
    s.arp('bed', 'piano', 0, 16, '0.2.4.', .5, .36, 0, 2.6, 42); s.arp('bed', 'harp', 8, 32, '024354', .5, .32, 0, 2.2, 43); s.pad('bed', ['violas'], 0, 8, .18); s.pad('bed', ['violas', 'violins', 'violins'], 8, 32, .28); s.roots('bed', 'bass', 8, 32, (0,), .32, 3, 28)
    s.tune('lead', 'celli', CALL, 0, .42, -12, .24); s.tune('lead', 'oboe', 'B4:2 A4:1 | F#4:1 A4:1 D5:1 | G4:2 B4:1 | A4:3 | B4:1 D5:1 G5:1 | F#5:2 D5:1 | E5:2 C#5:1 | D5:3', 8, .36)
    s.tune('lead', 'violins', CALL, 16, .42, 0, .26); s.tune('lead', 'horn', 'B3:3 | C#4:3 | D4:3 | C#4:3 | C#4:3 | B3:3 | A3:3 | A3:3', 16, .3); s.tune('lead', 'flute', 'B4:2 D5:1 | F#5:2 A5:1 | G5:2 E5:1 | C#5:3 | B4:1 D5:1 G5:1 | E5:2 C#5:1 | D5:3 | r:3', 24, .36)
    fight(s, 32, 1.05); return s
def boss():
    P = 'Dm Dm Bb C Dm Dm Gm A '; s = Song(148, 4, P+P+'Bb C Dm F Gm Dm A A '+P); L = 'mix'
    for i in range(32):
        r = low(s.cs[i], 36); full = i >= 8; k = 1 if full else .82
        for j in range(16):
            m = [r, r, r+12, r, r+7, r, r+12, r+7][j % 8]; s.note(L, 'cspic', m, i*s.bar+j*.25*s.q, .24, k*(.78 if j in (0, 3, 6, 10, 12) else .42), .005)
            if full and j % 2 == 0 and j in (4, 6, 10, 14): s.note(L, 'vspic', s.v[i][j % 3], i*s.bar+j*.25*s.q, .24, .6, .006)
        s.note(L, 'timp', low(s.cs[i], 41), i*s.bar, 1.4, .85); s.note(L, 'timp', low(s.cs[i], 41), i*s.bar+2.5*s.q, 1, .6); s.hit(L, 'boom', i*s.bar, .8); s.hit(L, 'boom', i*s.bar+1.5*s.q, .5)
        if i % 4 == 3: [s.hit(L, 'tomH' if j % 4 < 2 else 'tomL', i*s.bar+(2+j*.25)*s.q, .5+.05*j) for j in range(8)]
        if i % 8 == 0: s.hit(L, 'cym', i*s.bar, .75); s.hit(L, 'swell2', max(0, i*s.bar-2.1), .5, 1, 2.6)
        if i % 2 == 0: s.note(L, 'trombone', low(s.cs[i], 38), i*s.bar, s.bar*1.8, .74); s.note(L, 'trombone', low(s.cs[i], 38)+7, i*s.bar, s.bar*1.8, .6)
    s.drum(L, 'frame', 0, 32, '7..5..6./7..5.565', .5, .8); s.pad(L, ['vtrem', 'vtrem', 'vtrem'], 8, 32, .34, 'ctrem')
    # The lullaby, wide awake and frightened.
    s.tune(L, 'horn', 'D4:6 G4:2 | E4:8 | D4:6 G4:2 | E4:3 A4:5', 8, .8); s.tune(L, 'horn', 'A4:6 F4:2 | G4:8 | D4:6 D4:2 | E4:8', 16, .82); s.tune(L, 'violins', 'D5:4 F5:4 | E5:4 G5:4 | A5:6 F5:2 | C6:4 A5:4 | Bb5:6 G5:2 | A5:8 | G5:4 E5:4 | C#5:8', 16, .7); s.tune(L, 'violins', 'A5:6 F5:2 | D5:8 | F5:4 D5:4 | E5:8 | A5:6 F5:2 | D6:8 | Bb5:4 G5:4 | A5:8', 24, .72); s.tune(L, 'horn', 'D4:8 | A4:8 | F4:8 | G4:8 | A4:8 | D4:8 | G4:8 | E4:8', 24, .72); return s
def menu():
    A = 'G C G/B Fmaj7 Fmaj7 C G/D G '; s = Song(63, 3, A+'Em7 Bm7 C G Am7 Em7 C9 Dsus '+A); L = 'mix'
    s.arp(L, 'piano', 0, 8, '0.2.4.', .5, .3, 0, 3, 43); s.arp(L, 'piano', 8, 24, '024354', .5, .28, 0, 3, 43); s.tune(L, 'piano', CALL, 0, .5, 0, .2, 1.4); s.pad(L, ['violas', 'violas', 'violins'], 8, 24, .24); s.tune(L, 'violin', 'G4:1 B4:1 D5:1 | D5:2 B4:1 | E5:2 D5:1 | B4:3 | C5:2 B4:1 | G4:2 B4:1 | A4:2 G4:1 | A4:3', 8, .32); s.tune(L, 'piano', CALL, 16, .46, 0, .2, 1.4); s.tune(L, 'celli', 'B3:3 | C4:3 | D4:3 | C4:3 | C4:3 | E4:3 | D4:3 | B3:3', 16, .28); return s
def rest():
    """For sitting down. One piano, a long way from anybody."""
    A = 'G C G/B Fmaj7 Fmaj7 C G/D G '; s = Song(56, 3, A+'Em7 C G D C G Am7 G'); L = 'mix'
    s.arp(L, 'piano', 0, 16, '0.2.../0..2..', .5, .28, 0, 4, 43); s.tune(L, 'piano', CALL, 0, .42, 0, .2, 1.6); s.tune(L, 'chimes', 'r:3 | r:1 G5:2 | r:3 | r:1 A5:2 | r:3 | r:1 D5:2 | r:3 | r:3', 8, .26); s.pad(L, ['violas'], 8, 16, .13); return s
def tender():
    s = Song(60, 3, 'D G/D D G Bm7 G Em7 Asus D/F# G D/A G Em7 G A D'); L = 'mix'
    s.arp(L, 'piano', 0, 16, '0.2.4.', .5, .3, 0, 3, 42); s.tune(L, 'piano', 'A4:2 D5:1 | B4:3 | A4:2 D5:1 | B4:1 E5:2 | D5:2 B4:1 | G4:3 | F#4:2 G4:1 | A4:3', 0, .42, 0, .2, 1.4); s.pad(L, ['violas', 'violas', 'violins'], 4, 16, .22); s.tune(L, 'celli', 'A3:2 D4:1 | B3:3 | A3:2 F#4:1 | D4:3 | E4:2 D4:1 | B3:2 D4:1 | C#4:3 | D4:3', 8, .4, 0, .24); return s
def sorrow():
    s = Song(50, 3, 'Bm9 G Em7 F#m Bm G Asus A Em7 Bm G D/F# Em7 G F#sus Bm'); L = 'mix'
    s.pad(L, ['violas', 'violas', 'violins'], 0, 16, .24); s.tune(L, 'violin', 'r:3 | D5:2 G5:1 | E5:3 | C#5:2 A4:1 | D5:3 | D5:2 G5:1 | E5:1 A5:2 | E5:3', 0, .4, 0, .24); s.tune(L, 'celli', 'G4:2 E4:1 | D4:3 | B3:2 D4:1 | F#4:3 | E4:2 G4:1 | D4:2 B3:1 | C#4:3 | D4:3', 8, .42, 0, .24)
    for b, n in ((0, 'F#4'), (3, 'C#5'), (6, 'E5'), (9, 'F#5'), (12, 'G4'), (15, 'B4')): s.note(L, 'piano', n, b*s.bar+s.q, 4, .34)
    return s
def unease():
    s = Song(50, 3, 'Dm Dm Bb#4 Bb#4 Gm6 Gm6 A A Dm Dm Bb#4 Gm6'); L = 'mix'
    for b in range(0, 12, 2): s.note(L, 'bass', low(s.cs[b], 31), b*s.bar, s.bar*2.05, .4, .04); s.note(L, 'glass', ['A5', 'E6', 'Bb5', 'C#6', 'A5', 'E6'][b//2], b*s.bar+1, s.bar*1.6, .24, .05)
    s.pad(L, ['vtrem'], 2, 12, .15, 'ctrem'); s.tune(L, 'bassoon', 'r:3 | r:3 | D3:2 G3:1 | E3:3 | r:3 | D3:2 G3:1 | E3:1 A3:2 | r:3', 0, .34); [s.hit(L, 'boom', b*s.bar, .3) for b in (0, 4, 8)]; s.hit(L, 'bowed', 6*s.bar, .3); return s
def wonder():
    s = Song(66, 3, 'D9 A/C# Bm7 G D9 Em7 G Asus D9 A/C# Bm7 G Em7 G A D'); L = 'mix'
    s.arp(L, 'harp', 0, 16, '012345654321', .25, .28, 0, 2, 50); s.pad(L, ['violas', 'violins', 'violins'], 0, 16, .24); s.tune(L, 'flute', 'D5:2 G5:1 | E5:3 | D5:2 G5:1 | E5:1 A5:2 | A5:2 E5:1 | G5:3 | D5:2 D5:1 | E5:3', 0, .36, 0, .2); s.tune(L, 'horn', 'F#4:3 | E4:3 | D4:2 F#4:1 | B3:3 | G4:2 E4:1 | D4:3 | C#4:3 | D4:3', 8, .3)
    for b in range(0, 16, 2): s.note(L, 'chimes', ['A5', 'F#5', 'A5', 'E5', 'A5', 'F#5', 'G5', 'D5'][b//2], b*s.bar+s.q*2, 3, .24)
    return s
def end():
    """The last scene of the act: everybody, at last, playing it straight through."""
    s = Song(63, 3, 'D A/C# G/B D G D/F# Em7 A  G A G/B A F#m7 Em Bm7 D  G D Em7 A G A D D', 7); L = 'mix'
    s.arp(L, 'piano', 0, 8, '0.2.4.', .5, .32, 0, 3, 42); s.tune(L, 'piano', 'A4:2 D5:1 | C#5:3 | B4:2 D5:1 | A4:3 | B4:2 D5:1 | A4:3 | G4:2 B4:1 | A4:3', 0, .4, 0, .2, 1.4); s.pad(L, ['violas'], 2, 8, .2); s.hit(L, 'swell', 8*s.bar-4, .5, 1, 5.2)
    s.arp(L, 'harp', 8, 22, '024354', .5, .42, 0, 2.2, 43); s.pad(L, ['violas', 'violins', 'violins'], 8, 24, .44); s.roots(L, 'bass', 8, 24, (0,), .46, 3, 28); s.tune(L, 'violins', CALL, 8, .64, 0, .26); s.tune(L, 'flute', CALL, 8, .34, 12); s.tune(L, 'horn', 'B3:3 | C#4:3 | D4:3 | C#4:3 | C#4:3 | B3:3 | A3:3 | A3:3', 8, .48); [s.note(L, 'timp', low(s.cs[b], 41), b*s.bar, 2, .5) for b in (8, 12, 16, 20, 22)]; [s.note(L, 'bells', n, b*s.bar, 5, .3) for b, n in ((8, 'D5'), (12, 'A4'), (16, 'D5'))]
    s.tune(L, 'violin', 'B4:2 A4:1 | F#5:3 | G5:2 E5:1 | C#5:3 | D5:2 B4:1 | E5:2 C#5:1 | D5:3 | D5:3', 16, .42); s.tune(L, 'chimes', 'r:3 | r:3 | D5:2 G5:1 | E5:3', 20, .34); return s
def film():
    s = Song(75, 3, ' '.join(['G']*25), 5, 60.5); L = 'mix'; N = lambda who, n, t, d, v: [s.note(L, who, m, t, d, v, .01) for m in n.split()]
    # Snow. A tune with no harm in it.
    for i, c in enumerate(('G2 D3 B3 D4 G4 D4', 'C3 G3 E4 G4 C5 G4', 'G2 D3 B3 D4 G4 B4')): [s.note(L, 'harp', m, i*2.4+j*.4, 2, .4) for j, m in enumerate(c.split())]
    s.tune(L, 'flute', 'D5:2 G5:1 | E5:3 | D5:2 G5:1', 0, .4); N('violas', 'B3 D4', 0, 2.5, .16); N('violas', 'C4 E4', 2.4, 2.5, .18); N('violas', 'B3 D4', 4.8, 2.6, .22)
    # Up to the light. It is beautiful, and something in it is wrong.
    s.hit(L, 'swell', 4.4, .4, 1, 5); N('celli', 'C3 G3', 7.2, 3.8, .44); N('violins', 'E4 G4 C5', 7.2, 3.8, .42); N('violins', 'E5', 7.2, 1.4, .5); N('violins', 'A5', 8.5, 2.4, .56); N('celli', 'A2 E3', 10.9, 3.8, .42); N('violins', 'C4 E4 G4', 10.9, 3.8, .38); N('violins', 'A5', 10.9, 1.4, .5); N('violins', 'E5', 12.2, 2.4, .42)
    for i in range(18): s.note(L, 'glock', ['G5', 'E6', 'D6', 'A5', 'C6', 'G6'][i % 6], 7.3+i*.37, 2, .16+.05*(i % 3 == 0))
    N('glass', 'F#6', 11.6, 3, .3); N('glass', 'D6', 12.2, 2.6, .24); s.hit(L, 'bowed', 12.2, .22)
    # What is left on a paw.
    N('piano', 'A2 E3', 14.9, 4, .34); N('piano', 'D5', 15.2, 3, .4); N('piano', 'G5', 16.6, 3, .38); N('piano', 'E5', 17.5, 4, .34); N('violas', 'C4', 16.2, 3.6, .14)
    # Somebody very large, being gentle.
    N('bass', 'D2', 19.5, 4.2, .5); N('ctrem', 'D3 A3', 20.2, 4, .24); N('horn', 'D3', 21, 2.2, .42); N('horn', 'G3', 23.1, 1.1, .42); s.hit(L, 'boom', 23.2, .5); N('horn', 'E3', 24.2, 3, .46); N('bass', 'C2', 23.7, 4, .5); N('celli', 'G3 E4', 23.8, 3.9, .3); N('violin', 'B4', 25.2, 2.3, .28)
    N('bass', 'A1', 27.7, 3.4, .34); N('piano', 'E4', 28.6, 3, .3); N('piano', 'D4', 30, 2.6, .26)
    # Kettles.
    for i, (t, m) in enumerate(((31.6, 'D3'), (32.4, 'F3'), (33.2, 'E3'), (34, 'G#3'), (34.8, 'D3'), (35.2, 'F3'), (35.6, 'G#3'), (36.0, 'B3'))): N('cpizz', m, t, 1, .5+.03*i); N('bassoonS', m, t, .3, .4+.03*i)
    N('vtrem', 'B4', 34.8, 1.6, .2); s.hit(L, 'log', 33.6, .5); s.hit(L, 'log', 35.5, .6); s.hit(L, 'frame', 36.7, .7)
    for i in range(20): s.note(L, 'cspic', ['D2', 'D2', 'A2', 'D2', 'G#2', 'A2'][i % 6], 36.8+i*.17, .2, .5+.012*i); 
    N('vtrem', 'D4 G#4', 37.4, 2.9, .3); N('timp', 'D3', 40.1, 1.2, .7)
    # A cat, asleep in a lamp.
    for t, m in ((41.3, 'D5'), (42.5, 'G5'), (43.1, 'E5'), (44.9, 'D5'), (46.1, 'G5'), (46.7, 'E5'), (47.3, 'A5')): N('piano', m, t, 3, .4)
    N('piano', 'G2 D3 B3', 41.3, 3, .26); N('piano', 'C3 G3', 43.1, 3, .24); N('piano', 'G2 D3 B3', 44.9, 3, .28); N('violas', 'G3 D4', 44.7, 2.4, .2); N('violins', 'C4 E4 A4', 46.9, 1.7, .34); s.hit(L, 'swell2', 46.2, .55, 1, 2.3)
    # Out.
    [s.note(L, 'harp', m, 48.42+j*.045, 1.4, .5, .003) for j, m in enumerate((55, 59, 62, 64, 67, 71, 74, 76, 79, 83, 86))]; N('horn', 'D4 A4', 48.5, 1.2, .6); N('violins', 'D5 A5', 48.5, 1.2, .5); s.hit(L, 'boom', 49.9, .8); N('timp', 'G2', 49.9, 1.5, .6)
    N('cpizz', 'G2', 52.4, .8, .5); N('cpizz', 'D3', 53.0, .8, .5); N('bassoonS', 'B2', 53.7, .3, .45); s.hit(L, 'swell2', 53.1, .6, 1, 2.6)
    # And the name of the game.
    N('bass', 'G1', 55.2, 5, .6); N('celli', 'G2 D3', 55.2, 2.5, .6); N('violas', 'B3 D4', 55.2, 2.5, .5); N('horn', 'G3 D4', 55.2, 2.4, .56); N('timp', 'G2', 55.2, 2, .8); s.hit(L, 'cym', 55.2, .5); N('bells', 'D5', 55.2, 5, .4); s.hit(L, 'rise', 55.0, .3)
    N('violins', 'A5 A4', 55.2, 1.15, .66); N('violins', 'E5 E4', 56.3, .65, .6); N('violins', 'G5 G4', 56.9, 1.7, .66); N('celli', 'C3 G3', 56.9, 1.8, .55); N('violas', 'E4', 56.9, 1.8, .5); N('violins', 'D5 D4', 58.6, 1.15, .52); N('violins', 'D5 B4', 59.7, 3.4, .46); N('celli', 'G2 D3', 58.6, 4.4, .5); N('violas', 'B3 G4', 58.6, 4.4, .42); N('bells', 'G5', 58.6, 5, .3); N('harp', 'G2 D3 B3 D4 G4', 59.7, 3, .4); return s
def sting(sec, f, tail=5.):
    def go():
        s = Song(60, 4, 'G', tail, sec); f(s, lambda who, n, t, d, v: [s.note('mix', who, m, t, d, v, .008) for m in n.split()], lambda who, t, v, rate=1., cut=None: s.hit('mix', who, t, v, rate, cut)); return s
    return go
def gliss(s, who, notes, t, step, v): [s.note('mix', who, m, t+j*step, 2.4, v*(.7+.3*j/len(notes)), .004) for j, m in enumerate(notes.split())]
# --- arriving somewhere: one breath, one low note, the first three notes of the call in the voice of that place
def a_meadow(s, N, H): H('swell', 0, .42, 1, 5.2); N('bass', 'G1', .2, 7, .5); N('celli', 'G2 D3', .6, 7, .4); N('violins', 'B3 D4 G4', 2, 6, .44); gliss(s, 'harp', 'G3 B3 D4 G4 B4 D5 G5', 2.9, .11, .44); N('flute', 'D5', 4, 1.3, .5); N('flute', 'G5', 5.2, .7, .5); N('flute', 'E5', 5.9, 3.2, .52); N('violas', 'C4 E4', 5.9, 3.6, .4); N('glock', 'E6', 5.95, 3, .22); H('boom', 4, .42)
def a_amberwood(s, N, H): H('bowed', 0, .2); N('bass', 'E2', .2, 7, .46); N('celli', 'B2 E3', .8, 6.6, .36); gliss(s, 'kalimba', 'E4 B4 D5 E5 F#5 B5', 1.6, .2, .5); N('violas', 'G3 B3 D4', 2.2, 5.4, .36); N('recorder', 'D5', 4, 1.2, .5); N('recorder', 'G5', 5.1, .65, .5); N('recorder', 'E5', 5.75, 3, .52); N('violas', 'C#4 E4', 5.75, 3.4, .36); N('harp', 'A2 E3 A3 C#4', 5.75, 3, .4); H('frame', 4, .5)
def a_hollows(s, N, H): H('gong', 0, .44, .72); N('bass', 'D1', .2, 9, .6); N('glass', 'D6', 1.2, 6, .32); N('glass', 'A5', 2.4, 6, .3); N('ctrem', 'D3 A3', 2, 6.4, .2); H('bowed', 3, .3, .8); N('psaltery', 'D5', 4.2, 1.7, .42); N('psaltery', 'G5', 5.8, .9, .42); N('psaltery', 'E5', 6.7, 3.6, .44); N('violas', 'Bb3 D4', 6.7, 3.6, .28); H('boom', 4.2, .5, .8)
def a_lowtide(s, N, H): H('sea', 0, .42, 1, 7); N('bass', 'F1', .4, 7.6, .5); N('celli', 'C3 F3', 1, 6.6, .4); gliss(s, 'harp', 'F2 C3 F3 A3 C4 E4 G4 C5', 2.4, .13, .44); N('violins', 'A3 C4 E4', 2.6, 5.4, .36); N('harmonica', 'D4', 4.2, 1.5, .46); N('harmonica', 'G4', 5.6, .75, .46); N('harmonica', 'E4', 6.35, 3.2, .48); N('violas', 'G3 C4', 6.35, 3.4, .34); H('boom', 4.2, .36)
def a_harbour(s, N, H): H('swell', .2, .46, 1, 5.2); N('bells', 'D5', .1, 6, .4); N('bass', 'D2', .3, 7.4, .5); N('horn', 'D3 A3', 1.4, 3, .42); N('celli', 'D3 A3', 1, 6.6, .42); N('violins', 'F#4 A4 D5', 2.6, 3.4, .4); N('celli', 'D4', 4.2, 1.4, .54); N('celli', 'G4', 5.5, .8, .54); N('violins', 'D4 G4 B4', 4.2, 2.2, .44); N('celli', 'E4', 6.3, 3.4, .56); N('violins', 'C#4 E4 A4', 6.3, 3.6, .46); N('bells', 'A4', 6.3, 6, .3); H('boom', 4.2, .5); N('timp', 'G2', 4.2, 2, .5)
def s_place(s, N, H): N('harp', 'D3 A3', 0, 3, .42); N('chimes', 'D5', .35, 3, .34); N('chimes', 'G5', 1.0, 2, .3); N('chimes', 'E5', 1.5, 3, .32); N('violas', 'G3 B3', .2, 3.2, .2)
def s_lit(s, N, H):
    H('swell2', 0, .6, 1, 2.7); gliss(s, 'harp', 'G2 D3 G3 B3 D4 G4 B4 D5 G5 B5', 1.2, .08, .5); N('timp', 'G2', 2.1, 3, .85); H('cym', 2.1, .6); H('boom', 2.1, .8); N('bass', 'G1', 2.1, 7, .7); N('celli', 'G2 D3', 2.1, 3, .7); N('horn', 'G3 B3 D4', 2.1, 3, .66); N('violins', 'D5 G4', 2.1, 1.4, .74); N('bells', 'D5', 2.1, 6, .5)
    N('violins', 'G5 B4', 3.5, .75, .74); N('violins', 'E5 C5', 4.25, 1.5, .76); N('celli', 'C3 G3', 4.25, 2.2, .66); N('horn', 'C4 E4', 4.25, 2, .62); N('violins', 'A5 C5', 5.75, 1, .74); N('violins', 'G5 B4 D5', 6.75, 4, .66); N('celli', 'G2 D3', 6.6, 4.2, .6); N('horn', 'G3 D4', 6.75, 4, .56); N('bells', 'G5', 6.75, 6, .36); N('timp', 'G2', 6.75, 3, .5)
def s_blaze(s, N, H): H('swell2', 0, .7, 1, 2.6); N('timp', 'D3', 2, 2, .9); N('horn', 'D4 A4', 2, 3.6, .84); N('trombone', 'D3 A3', 2, 3.6, .7); N('violins', 'D5 F#5 A5', 2, 3.8, .7); N('celli', 'D2 A2', 2, 3.8, .7); H('cym', 2, .7); N('bells', 'D5', 2, 5, .5); N('glass', 'C#6', 4.2, 3, .2)
def s_ember(s, N, H): N('harp', 'G2 D3 B3', .4, 4, .42); N('piano', 'D5', .9, 3, .42); N('piano', 'G5', 2.2, 2, .38); N('piano', 'E5', 2.9, 4, .4); N('violas', 'C4 E4', 2.9, 4, .24); N('celli', 'C3', 2.9, 4, .26); N('violin', 'G4', 3.4, 3.6, .24)
def s_clear(s, N, H): N('cpizz', 'G2 D3', 0, 1.2, .5); N('harp', 'G3 B3 D4', .02, 3, .5); N('horn', 'G3 D4', .1, 2.2, .36); N('violas', 'B3 D4', .1, 3, .34); N('harp', 'G4', .5, 2, .44); N('harp', 'D5', .75, 3, .44); H('boom', 0, .4)
def s_find(s, N, H): N('harp', 'D4', 0, 2, .46); N('harp', 'G4', .16, 2, .46); N('harp', 'E5', .32, 3, .5); N('chimes', 'A5', .5, 3, .28)
def s_done(s, N, H): N('harp', 'D3 A3', 0, 2.4, .44); N('clarinet', 'D4', 0, .5, .4); N('clarinet', 'G4', .42, .4, .4); N('clarinet', 'E4', .8, .4, .4); N('clarinet', 'A4', 1.15, 1.6, .44); N('violas', 'E3 C#4', 1.15, 1.8, .3)
def s_death(s, N, H): N('piano', 'D2 A2', 0, 4, .5); H('boom', 0, .4, .8); N('celli', 'F3', .4, 1.6, .4); N('celli', 'E3', 1.9, 1.4, .36); N('celli', 'D3', 3.2, 3, .36); N('violas', 'A3', .6, 5, .2); N('piano', 'D4', 3.4, 3, .3)
def s_wake(s, N, H): N('harp', 'G3 D4', .1, 2, .36); N('flute', 'D5', .3, .8, .34); N('flute', 'G5', 1.0, 1.8, .34); N('violas', 'B3 D4', .2, 2.8, .2)
def s_warn(s, N, H): N('ctrem', 'D3 G#3', 0, 1.7, .46); H('boom', 0, .7); N('trombone', 'D2', .05, 1.7, .6); H('swell2', 0, .4, 1.2, 2)
def s_win(s, N, H): N('timp', 'D3', 0, 2, .85); H('cym', 0, .6); N('celli', 'D2 A2', 0, 2.6, .66); N('horn', 'D4 F#4', 0, 2.5, .66); N('violins', 'A4 D5', 0, 2.5, .6); N('violins', 'G5', 2.4, .8, .5); N('violins', 'E5', 3.1, 1, .48); N('violins', 'D5 A4', 4, 3.4, .42); N('celli', 'D3 A3', 2.5, 5, .4); N('violas', 'B3', 2.5, 1.5, .4); N('violas', 'F#4', 4, 3.4, .36); N('harp', 'D3 A3 D4 F#4', 4, 3, .4)
def s_shade(s, N, H): N('glass', 'D6', 0, 3, .32); N('glass', 'A5', .5, 3, .26); H('bowed', .1, .26); N('psaltery', 'E5', .8, 2.6, .24)
P = {f.__name__: f for f in (meadow, amberwood, hollows, lowtide, harbour, boss, menu, rest, tender, sorrow, unease, wonder, end, film)}
for k, sec in dict(a_meadow=9.5, a_amberwood=9, a_hollows=10.5, a_lowtide=9.8, a_harbour=10, s_place=3.6, s_lit=11, s_blaze=6.2, s_ember=7, s_clear=3.2, s_find=2.2, s_done=3, s_death=6.4, s_wake=3, s_warn=2, s_win=7.6, s_shade=3.6).items(): P[k] = sting(sec, globals()[k], 3.2)
STEM = {'bed': -27.5, 'lead': -27.5, 'fight': -22.5}; ONE = {'boss': -19, 'film': -21, 'end': -21, 'menu': -25, 'rest': -27, 'tender': -26, 'sorrow': -26, 'unease': -27, 'wonder': -26, 's_lit': -19, 's_blaze': -19, 's_win': -20, 's_place': -27, 's_find': -26, 's_done': -25, 's_wake': -27}
def level(x):
    """How loud it feels: energy above the rumble, in the louder half of its half-seconds."""
    from scipy.signal import butter, sosfilt
    y = sosfilt(butter(2, 150, 'high', fs=SR, output='sos'), x, axis=0); n = SR//2; e = (y[:len(y)//n*n]**2).mean(1).reshape(-1, n).mean(1); return 10*np.log10(np.sort(e)[len(e)//2:].mean()+1e-12)
def master(x, want):
    x = x*10**((want-level(x))/20); from scipy.ndimage import maximum_filter1d, uniform_filter1d
    pk = maximum_filter1d(np.abs(x).max(1), 441); g = uniform_filter1d(np.minimum(1, .84/np.maximum(pk, 1e-6)), 441); return x*g[:, None]
if __name__ == '__main__':
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); what = sys.argv[2:] or list(P); info = {}
    for name in what:
        import zlib, band
        band.rng = np.random.default_rng(zlib.crc32(name.encode())); s = P[name]()
        for l in s.dry:
            x = master(s.mix(l), STEM.get(l) or ONE.get(name, -23)); f = name if l == 'mix' else f'{name}-{l}'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', f'{out}/{f}.mp3'], input=x.astype(np.float32).tobytes(), check=True); info[f] = round(s.len, 4); print(f"{f:16s} {s.len:6.1f}s level {level(x):6.1f} peak {np.abs(x).max():.2f}", flush=True)
        json.dump({k: v for k, v in info.items()}, open(f'{out}/.{name}.json', 'w'))
