"""Kettle Rise: the things nine cats left behind when supper was interrupted."""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
OUT = sys.argv[-1]; rng = np.random.default_rng(12); pi = np.pi
LIME, TURF, SOOT, WOOLC, MADDER = rgb(0xB9A8C4), rgb(0x62A83C), rgb(0x40333C), rgb(0xE6CFA0), rgb(0xF07A2C)
OAK, COPPER, IRON = rgb(0xAE7A4C), rgb(0xD07A45), rgb(0x57506A)
W, R, M, K, Bk = (WOOD, .85, 0, .9), (ROCK, .95, 0, .9), (METAL, .5, .25, .6), (KNIT, 1, 0, .8), (BARK, .95, 0, 1)

def stone(s, seed=0, cuts=11, rough=.05, tris=420):
    """A limestone block: split along flat beds, corners knocked off."""
    g = np.random.default_rng(seed); s = np.asarray(s, float); m = ell((0, 0, 0), s*.72, seg=36); v = m[0]
    v = np.sign(v)*np.abs(v/(s*.72))**.4*s*.5
    for _ in range(cuts):
        d = g.normal(size=3); d[1] *= .5; d /= np.linalg.norm(d); h = np.abs(d*s*.5).sum()*g.uniform(.62, .84); o = v@d-h; v = v-np.outer(np.maximum(o, 0), d)
    v = v+normals(v, m[1])*((fbm(v/s.mean(), 3, seed)-.5)*rough*2*s.mean())[:, None]
    return thin((v, m[1]), tris)
def limecol(v, n, dirt=.0, moss=.5):
    c = mix(LIME*1.05, LIME*.78, fbm(v, 2.2, 4)); c = mix(c, rgb(0x9484A8), sm(.55, .75, noise(v, 6, 8))*.6)
    c = mix(c, SOOT*1.3, sm(.12, -.05, v[:, 1])*.5); return mix(c, TURF*.95, sm(.55, .95, n[:, 1])*sm(.5, .68, fbm(v, 4, 21))*moss)
def plank(L, w, t, seed, col=OAK, broken=False):
    """Hand-sawn board along x, edges worn, one end maybe snapped."""
    g = np.random.default_rng(seed); nx, nz = 26, 7; X, Z = np.meshgrid(np.linspace(-L/2, L/2, nx), np.linspace(-w/2, w/2, nz)); X = X.ravel().copy(); Z = Z.ravel()
    if broken: X += np.where(X > L*.25, (noise(np.stack([Z*0, Z*0, Z], 1), 40/w*.1+18, seed)-.6)*.28*(X-L*.25)/(L*.25), 0)
    def fn(u, vv): return np.stack([X, .012*np.sin(X*2+seed)+(fbm(np.stack([X, X*0, Z], 1), 3, seed)-.5)*.012, Z*(1+.05*np.sin(X*3+seed))], 1)
    m = sheet(lambda u, v: fn(u, v), nx, nz, t, False)
    def c(v, n):
        x = v[:, 0]; k = mix(col, col*.72, fbm(v*[.6, 1, 5], 5, seed)); e = np.maximum(np.abs(x)-L/2+.08, 0)/.08; k = mix(k, col*.55, np.clip(e, 0, 1)*.6); return mix(k, col*1.25, sm(.8, 1, np.abs(v[:, 2])/(w/2))*.5)
    return Part(m, c, W)
def move(p, at=(0, 0, 0), ro=(0, 0, 0)): p.v = rot(p.v, ro)+np.asarray(at); p.n = rot(p.n, ro); return p
def pole(a, b, r, col=OAK, seed=0, wob=.02, surf=Bk, n=12):
    a, b = np.asarray(a, float), np.asarray(b, float); t = np.linspace(0, 1, n)[:, None]; q = a+(b-a)*t+np.random.default_rng(seed).normal(size=(n, 3))*wob*np.sin(t*pi); m = push(tube(q, np.linspace(r, r*.8, n), 9), lambda v, n: (noise(v, 14, seed)-.5)*r*.3)
    def c(v, n): k = mix(col, col*.7, fbm(v, 6, seed)); return k*(1-.45*sm(.25, .0, v[:, 1]-min(a[1], b[1])))[:, None]
    return Part(m, c, surf)
def rope(pts, r, n=60, col=WOOLC): m = tube(curve(pts, n), r, 7); return Part(m, lambda v, n: mix(col*.8, col*1.05, fbm(v, 14, 2))*(.8+.2*np.sin((v[:, 0]+v[:, 1]+v[:, 2])*90))[:, None], K)
def lathe(prof, seg=36, wob=0):
    v, f = [], []
    for r, y in prof:
        for a in np.linspace(0, 2*pi, seg, endpoint=False): v.append((np.sin(a)*r, y, np.cos(a)*r))
    for i in range(len(prof)-1):
        for j in range(seg): a, b = i*seg+j, i*seg+(j+1) % seg; f += [[a, b, a+seg], [b, b+seg, a+seg]]
    v = np.array(v); return (v+(fbm(v, 3, 5)-.5)[:, None]*v*wob, np.array(f))

things = {}
# --- hearth: a ring of cliff stones, sooted inside, one kicked out; ash, two logs, embers
P = []
for i in range(10):
    a = i/10*2*pi+rng.normal()*.09; far = .28 if i == 7 else 0; s = rng.uniform([.36, .24, .26], [.52, .36, .36]); r = .84+far
    q = Part(stone(s, 30+i), lambda v, n: limecol(v, n, moss=.2), R); inn = -(q.v*[0, 0, 1]).sum(1)
    q.c = mix(q.c, SOOT*.7, sm(-.05, .13, inn)*(0 if far else .85)); P.append(move(q, (np.sin(a)*r, s[1]*.36, np.cos(a)*r), (rng.normal()*.12, a, rng.normal()*.12)))
ash = lathe([(0, .1), (.2, .09), (.42, .07), (.6, .05), (.78, .015), (.95, -.03)], 40, .1); ash = push((ash[0], ash[1]), lambda v, n: (fbm(v, 9, 2)-.5)*.05)
if normals(*ash)[:, 1].mean() < 0: ash = (ash[0], ash[1][:, ::-1])
P.append(Part(ash, lambda v, n: mix(mix(rgb(0x8B857B), rgb(0x5B554D), fbm(v, 8, 3)), SOOT*.8, sm(.45, .85, np.hypot(v[:, 0], v[:, 2])+(noise(v, 7, 1)-.5)*.3)), (SOIL, 1, 0, .8)))
for i, (a, L, y) in enumerate(((.5, .85, .15), (2.4, .7, .17), (1.4, .5, .22))): d = np.array([np.sin(a), 0, np.cos(a)])*L/2; q = pole(np.array([0, y, 0])-d, np.array([0, y+.03, 0])+d, .062, SOOT*1.1, i, .01); q.c = mix(q.c, OAK*.9, sm(.55, 1, np.abs(q.v@(d/(L/2)))/(L/2))); P.append(q)
hearth = weld(P); things['hearth'] = [hearth]
emb = [Part(m, lambda v, n: mix(MADDER*.55, MADDER*1.25, noise(v, 26, 3)), (SOIL, 1, 0, .5)) for m in [stone(rng.uniform(.05, .1, 3), 80+i, tris=60) for i in range(16)]]
for q in emb: a = rng.uniform(0, 2*pi); r = rng.uniform(0, .27); move(q, (np.sin(a)*r, .115, np.cos(a)*r), rng.uniform(0, 3, 3))
things['embers'] = [weld(emb)]
# --- tripod: three ash poles tied at the top, one planted in a dug-out hole
top = np.array([0, 2.75, 0]); P = []
for i, a in enumerate((.35, 2.35, 4.55)): foot = np.array([np.sin(a)*1.32, -.08, np.cos(a)*1.32]); P.append(pole(foot, top+(top-foot)*.12+[0, 0, .03*i], .052, OAK*.95, 5+i, .025, n=16))
P.append(rope([(np.sin(t*1.9)*(.1+.012*np.sin(t)), 2.62+t*.0085, np.cos(t*1.9)*.1) for t in range(22)], .014, 90))
links = [tube([(np.sin(a)*.03*(i % 2 == 0), y+np.cos(a)*.045, np.sin(a)*.03*(i % 2)) for a in np.linspace(0, 2*pi, 10)], .0085, 5, 1, False) for i, y in enumerate(np.arange(1.62, 2.66, .074))]
P.append(Part(join(links), IRON, M)); things['tripod'] = [weld(P)]
# --- the kettle. Hangs from its own node so it can sway. Copper, black below, bright where nine cats have held it
prof = [(0, -.36), (.2, -.352), (.34, -.31), (.43, -.21), (.455, -.08), (.43, .06), (.36, .17), (.27, .235), (.255, .25), (.262, .262), (.24, .27)]
body = lathe(curve([(r, y, 0) for r, y in prof], 34)[:, :2], 48, .03)
dent = lambda v, n: -.045*np.exp(-((v-np.array([.33, -.02, .3]))**2).sum(1)/.009)-.02*np.exp(-((v-np.array([-.38, .02, -.18]))**2).sum(1)/.006)
def cop(v, n):
    c = mix(COPPER, COPPER*.72, fbm(v, 4, 2)); c = mix(c, rgb(0xA85E3C), sm(.6, .75, fbm(v, 7, 11))*.4); c = mix(c, SOOT*.7, sm(.04, -.2, v[:, 1]+(fbm(v, 5, 9)-.5)*.3)*.95); d = np.minimum(np.linalg.norm(v-[0, .33, 0], axis=1), 9); return mix(c, rgb(0xF2B06A), sm(.1, .05, d)*.8)
CP = lambda v, n: np.stack([np.full(len(v), METAL), .36+.5*sm(.0, -.22, v[:, 1]), .35*(1-sm(.0, -.2, v[:, 1])), np.full(len(v), .5)], 1)
P = [Part(push(body, dent), cop, CP)]
lid = lathe(curve([(.272, .262, 0), (.25, .285, 0), (.16, .315, 0), (.05, .33, 0), (0, .332, 0)], 14)[:, :2], 40); P.append(Part(lid, cop, CP)); P.append(Part(join([ell((0, .365, 0), (.036, .03, .036)), tube([(0, .32, 0), (0, .35, 0)], .015, 8)]), rgb(0xF2B06A), (METAL, .28, .35, .3)))
sp = tube(curve([(.38, -.12, 0), (.52, -.05, 0), (.58, .1, 0), (.7, .2, 0)], 16), np.linspace(.085, .036, 16), 14); P.append(Part(sp, cop, CP))
band = tube([(np.sin(a)*.44, .035, np.cos(a)*.44) for a in np.linspace(0, 2*pi, 40)], .011, 6, 1, False); P.append(Part(band, COPPER*.8, CP))
bail = tube(curve([(0, .1, .43), (0, .32, .47), (0, .6, .3), (0, .7, 0), (0, .6, -.3), (0, .32, -.47), (0, .1, -.43)], 30), .0145, 8); P.append(Part(bail, IRON, M)); P.append(Part(tube([(0, .698, .1), (0, .705, 0), (0, .698, -.1)], .03, 10), OAK*.8, W))
kettle = weld(P, (0, 1.6, 0)); kettle.v += [0, .92, 0]; things['kettle'] = [kettle]
# --- trestle table, 60 cm high, one leg sunk; supper for nine, stopped in the middle
P = [move(plank(2.7, .27, .045, 40+i, OAK*(1+.06*(i-1))), (.03*i, .6, -.29+.29*i)) for i in range(3)]
for x in (-.95, .95):
    P.append(move(plank(.85, .1, .05, 50+int(x*10), OAK*.8), (x, .55, 0), (0, pi/2, 0)))
    for z in (-1, 1): P += [pole((x-.05, -.06, z*.4), (x+.05, .55, z*.1), .035, OAK*.85, 7, .004), pole((x+.05, -.06, z*.4), (x-.05, .55, z*.1), .033, OAK*.8, 8, .004)]
P.append(pole((-.95, .2, 0), (.95, .22, 0), .026, OAK*.8, 9, .004))
def bowl(x, z, r=.095, col=0xA08E72, y=.625, tip=0):
    m = lathe(curve([(0, 0, 0), (r*.55, .004, 0), (r*.9, r*.35, 0), (r, r*.7, 0), (r*.93, r*.68, 0), (r*.7, r*.3, 0), (0, r*.2, 0)], 16)[:, :2], 22)
    return move(Part(m, lambda v, n: mix(rgb(col), rgb(col)*.6, fbm(v, 12, int(x*10)+9))*(1-.35*(np.hypot(v[:, 0], v[:, 2]) < r*.6))[:, None], (LINEN, .7, 0, .35)), (x, y, z), (tip, x*7, 0))
def cup(x, z, tip=False, col=0x8C7E68):
    m = lathe([(0, 0), (.038, 0), (.043, .02), (.045, .08), (.04, .08), (.036, .02), (0, .015)], 16); return move(Part(m, lambda v, n: mix(rgb(col), rgb(col)*.6, fbm(v, 14, 3)), (WOOD, .75, 0, .6)), (x, .668 if tip else .625, z), (pi/2, x*5, 0) if tip else (0, x*9, 0))
for i, (x, z) in enumerate(((-1.05, -.27), (-.5, -.3), (.12, -.26), (.75, -.31), (-1.1, .26), (-.35, .29), (.3, .25), (.95, .28))): P.append(bowl(x, z, rng.uniform(.085, .11), [0xA08E72, 0x8B7D68, 0xB3A184][i % 3])); P.append(cup(x+.17, z*.62, i == 5))
P.append(bowl(-.72, .0, .055, 0xC6B596)); P.append(cup(-.61, .03, False, 0xA08E72))  # the ninth place is a kitten's
lf = push(ell((.35, .675, -.02), (.17, .075, .1)), lambda v, n: (fbm(v, 16, 1)-.5)*.02); lf[0][:, 0] = np.where(lf[0][:, 0] > .42, .42+(noise(lf[0], 30, 2)-.5)*.02, lf[0][:, 0]); P.append(Part(lf, lambda v, n: mix(rgb(0x8A6A43), rgb(0xD3BE93), sm(.5, .9, n[:, 0])), (SOIL, 1, 0, .6)))
fish = [tube([(-.09, 0, 0), (.075, 0, 0)], .0045, 5), ell((.09, 0, 0), (.028, .012, .022), seg=10)]+[tube([(x, 0, -h), (x-.01, 0, 0), (x, 0, h)], .0028, 4) for x, h in zip(np.linspace(-.05, .055, 7), (.014, .02, .026, .03, .032, .03, .026))]+[tube([(-.09, 0, 0), (-.12, 0, s*.03)], .004, 4) for s in (1, -1)]
P.append(move(Part(join(fish), rgb(0xD8CDB2), (LINEN, .8, 0, .2)), (.985, .66, .27), (0, .7, 0)))
things['table'] = [move(weld(P), (0, 0, 0), (0, 0, -.035))]
# --- one bench kicked over by whoever left first; one still standing with a folded blanket for someone short
def bench(L):
    q = [move(plank(L, .26, .05, int(L*10), OAK*.95), (0, .34, 0))]
    for x in (-L*.38, L*.38):
        for z in (-1, 1): q.append(pole((x*1.06, -.03, z*.13), (x, .33, z*.07), .028, OAK*.8, 3, .003))
    return q
bl = []
for i in range(4): bl.append(Part(push(ell((-.6, .385+i*.038, .0), (.17-.006*i, .024, .125), (0, .06*i, 0)), lambda v, n: (fbm(v, 9, 3)-.5)*.02), [rgb(0x3BA89C), rgb(0xF6E3C6)][i % 2], K))
things['bench'] = [weld(bench(2.2)+bl)]; things['fallen'] = [move(weld(bench(2.0)), (0, .16, 0), (1.62, 0, .02))]
# --- barricade: a door, planks and rope across the path. Something came through it
P = [pole((-1.5, -.5, 0), (-1.62, 1.35, .05), .075, OAK*.9, 11, .02), pole((-.42, -.5, .06), (-.3, 1.15, -.08), .07, OAK*.9, 12, .02), pole((1.45, -.4, 0), (1.95, .8, .35), .072, OAK*.9, 13, .02)]
P += [move(plank(1.7, .19, .04, 61, OAK), (-.95, .82, .1), (pi/2, 0, .1)), move(plank(1.6, .17, .04, 62, OAK*.9), (-.9, .42, .11), (pi/2, 0, -.08)), move(plank(1.5, .18, .04, 63, OAK*1.05, True), (-.72, 1.14, .1), (pi/2, 0, -.03))]
P += [move(plank(1.5, .18, .04, 64, OAK*.95, True), (.85, .05, -.75), (.05, .7, .02)), move(plank(1.1, .16, .04, 65, OAK, True), (1.5, .07, -1.1), (.04, -.5, .05)), move(plank(.7, .17, .04, 66, OAK*.9, True), (1.72, .5, .2), (pi/2, .3, -.32))]
P += [rope([(-1.62, .95, .12), (-1.5, .9, .16), (-1.45, .98, -.1), (-1.68, .92, -.08), (-1.7, .84, .12), (-1.46, .82, .15), (-1.2, .5, .22), (-1.0, .2, .3), (-.7, .02, .45), (-.3, .015, .5), (.0, .015, .3), (.35, .015, .38)], .017, 110)]
things['barricade'] = [weld(P)]
# --- scratching post, the kind every village has; worn on the side facing the path, one coil hanging
P = [pole((0, -.6, 0), (0, 1.85, 0), .125, OAK, 21, .008, n=20)]; h = np.linspace(.32, 1.3, 260); a = np.linspace(0, 2*pi*17, 260)
P.append(Part(tube(np.stack([np.sin(a)*.138, h, np.cos(a)*.138], 1), .0285, 6), lambda v, n: mix(WOOLC*.72, WOOLC*.92, fbm(v, 9, 4))*(1-.35*sm(.4, 1, n[:, 2])*sm(.3, .6, noise(v, 5, 2)))[:, None], K))
P.append(rope([(.1, 1.3, .1), (.2, 1.28, .12), (.3, 1.05, .16), (.26, .7, .2), (.34, .3, .25), (.42, .03, .3), (.62, .02, .42), (.7, .02, .2), (.5, .02, .12)], .026, 60, WOOLC*.85))
P.append(Part(lathe(curve([(.15, 1.84, 0), (.165, 1.89, 0), (.12, 1.94, 0), (0, 1.96, 0)], 10)[:, :2], 20), OAK*.75, W))
for i, y in enumerate((.42, .55, .61, .78, .9, 1.02, 1.13, 1.41, 1.62)): P.append(Part(box((-.118, y+.0, .03), (.012, .006, .055), (.0, 0, .1)), SOOT, W))  # a height mark for each cat, dated by claw
things['post'] = [weld(P)]
# --- limestone from the cliff
for n, s, sd in (('rockA', (1.9, 1.15, 1.4), 3), ('rockB', (1.1, .7, .95), 8), ('rockC', (.52, .36, .44), 15)): q = Part(stone(s, sd, 14, .045, 1300 if n == 'rockA' else 600), limecol, R); q.v += [0, s[1]*.3, 0]; things[n] = [q]
# --- hawthorns in blossom, combed one way by the wind off the cliff
def thorn(seed, H, lean, bloom):
    g = np.random.default_rng(seed); wind = np.array([lean, .12, .12]); segs = []; tips = []
    def grow(p, d, r, L, k):
        n = 6 if k < 2 else 4; pts = [p]; rad = [r]
        for i in range(n): d = d+g.normal(size=3)*(.2 if k else .15)+wind*(.05+.05*k)+[0, .05, 0]; d = d/np.linalg.norm(d); p = p+d*L/n; pts.append(p); rad.append(max(.004, r*(1-.42*(i+1)/n)))
        segs.append(tube(curve(pts, n*2 if k < 2 else n+1), np.interp(np.linspace(0, 1, n*2 if k < 2 else n+1), np.linspace(0, 1, n+1), rad), [10, 8, 5, 4, 3][k], 1, k == 0))
        if k >= 2: tips.append(p)
        if k == 4: return
        for i in range([4, 4, 4, 4][k]):
            t = g.integers(max(1, n//2-(k > 0)), n+1); u = np.cross(d, g.normal(size=3)); u /= np.linalg.norm(u); e = d*.55+u*.8+[0, .18, 0]; grow(pts[t], e/np.linalg.norm(e), rad[t]*.72, L*g.uniform(.55, .8), k+1)
    grow(np.array([0, -.25, 0]), np.array([-lean*.35, 1, 0]), .17*H/3.4, H*.5, 0)
    for a in g.uniform(0, 2*pi, 5): segs.append(tube(curve([(0, .22, 0), (np.sin(a)*.17, .06, np.cos(a)*.17), (np.sin(a)*.48, -.12, np.cos(a)*.48)], 7), np.linspace(.1, .02, 7)*H/3.4, 7))
    m = join(segs); m = push(m, lambda v, n: (noise(v, 13, seed)-.5)*.035*sm(1.6, .3, v[:, 1]))
    def c(v, n): q = mix(rgb(0x9A6844), rgb(0x6E4632), fbm(v, 5, seed)); q = mix(q, TURF*.85, sm(.1, .7, -n[:, 0]*np.sign(lean)+n[:, 1]*.3)*sm(1.9, .3, v[:, 1])*sm(.4, .6, fbm(v, 5, 30))*.8); return mix(q, rgb(0xA87850), sm(1.6, 2.6, v[:, 1])*.4)
    # blossom, in clumps along the lee side
    T = np.array(tips); T = T[T[:, 1] > H*.42]; pick = [T[g.integers(len(T))]]
    while len(pick) < 26: d = np.min([np.linalg.norm(T-q, axis=1) for q in pick], 0); pick.append(T[int(np.argmax(d))])
    cl = fuse([ell(q+[0, .06, 0], g.uniform(.36, .56)*np.array([1.15, .82, 1.1]), seg=14) for q in pick], .07, 3, 3600); cl = push(cl, lambda v, n: (noise(v, 4.5, seed)-.5)*.2+(noise(v, 13, seed)-.5)*.13); lo, hi = bloom
    return weld([Part(m, c, Bk), Part(cl, lambda v, n: mix(mix(lo, hi, sm(-.5, .7, n[:, 1])), hi*1.06, sm(.6, .8, noise(v, 22, 3))), (FUR, 1, 0, 1))])
things['thornA'] = [thorn(3, 3.9, .9, (rgb(0xE0709E), rgb(0xFFB3D0)))]; things['thornB'] = [thorn(11, 3.1, 1.1, (rgb(0xE8932E), rgb(0xFFCB5A)))]; things['thornC'] = [thorn(24, 4.4, .7, (rgb(0x4C9A3C), rgb(0x92D054)))]
# --- a ball of wool that rolled away under the table
bw = push(ell((0, .13, 0), .13, seg=30), lambda v, n: .006*np.sin(np.arctan2(v[:, 0], v[:, 2]-.0)*2+v[:, 1]*160)); P = [Part(bw, lambda v, n: mix(rgb(0xD94E7E), rgb(0xF47FA6), fbm(v, 12, 2)), K), rope([(.1, .03, .05), (.25, .012, .1), (.4, .012, -.12), (.7, .012, -.05), (.9, .012, .25), (1.25, .012, .2)], .0075, 50, rgb(0xF47FA6))]; things['wool'] = [weld(P)]

for k, ps in things.items(): occlude(ps, .55 if k[:4] != 'rock' else .6, 14 if k[:5] == 'thorn' else 22, k != 'kettle', .85) if k not in ('embers',) else None
glb(OUT+'/room.glb', ('room', (0, 0, 0), None, [(k, ps[0].pivot, ps[0], []) for k, ps in things.items()]))
