"""The Fluffmite: what collects under a bed. Two lost buttons have ended up where eyes would go."""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
OUT = sys.argv[-1]; rng = np.random.default_rng(4)
A, B, C = rgb(0xABA293), rgb(0x837A6E), rgb(0xCBBE9F)
m = [ell((0, .47, 0), (.36, .34, .34))]+[ell((np.sin(a)*.2, .47+h, np.cos(a)*.19), r) for a, h, r in ((.8, .13, .2), (2.2, -.1, .22), (3.6, .1, .21), (5.0, -.12, .2), (5.9, .16, .16), (1.5, .24, .12), (4.2, .25, .1))]
b = fuse(m, .02, 5, 2600); b = push(b, lambda v, n: (fbm(v, 5.5, 1)-.5)*.17+(noise(v, 17, 5)-.5)*.03)
def col(v, n): k = fbm(v, 5, 7); c = mix(A, B, sm(.4, .62, k)); return mix(c, C, sm(.6, .75, noise(v, 6, 12)))*(.72+.28*sm(.15, .6, v[:, 1]))[:, None]
P = [Part(b, col, (FUR, 1, 0, 1))]; t = BVHTree.FromPolygons(b[0].tolist(), b[1].tolist()); c0 = Vector((0, .47, 0))
def skin(d): h = t.ray_cast(c0+Vector(d)*2, -Vector(d)); return np.array(h[0]), np.array(h[1])
def loose(n, size, thick, trail=False):
    out = []
    for i in range(n):
        while True:
            d = rng.normal(size=3); d /= np.linalg.norm(d)
            if d[2] < .72 or abs(d[1]) > .5: break
        if trail: d = np.array([rng.uniform(-.5, .5), rng.uniform(-.55, -.1), -1]); d /= np.linalg.norm(d)
        p, q = skin(d); u = np.cross(q, rng.normal(size=3)); u /= np.linalg.norm(u); s = size*rng.uniform(.6, 1.5); w = np.cross(q, u)
        if trail: L = rng.uniform(.25, .55); pts = curve([p-q*.02, p+q*.07, (p[0]*1.2, .12, p[2]-L*.4), (p[0]*1.4+rng.uniform(-.1, .1), .012, p[2]-L)], 9); r = np.linspace(thick, thick*.5, 9)
        elif rng.random() < .65: pts = curve([p-q*.02, p+q*(s*.8+.05)+u*s*.3, p+q*(s*1.0+.05)+u*s*.9+w*s*.3, p+q*(s*.3+.04)+u*s*1.2, p+u*s*1.1-q*.03], 14); r = np.full(14, thick)
        else: pts = curve([p-q*.02, p+q*s*.7+w*s*.3, p+q*s*1.2+u*s*.7, p+q*s*1.1+u*s*1.3-np.array([0, s*.3, 0])], 10); r = np.linspace(thick, thick*.35, 10)
        out.append(Part(tube(pts, r, 3, 1, False), [A*1.1, B, C, C, rgb(0x5E564D), B*1.15][rng.integers(6)], (KNIT, 1, 0, .4)))
    return out
P += loose(60, .07, .0062)+loose(26, .13, .0042)+loose(4, .1, .006, True)
def button(x, y, r, col, holes, tilt, thread):
    z = t.ray_cast(Vector((x, y, 2)), Vector((0, 0, -1)))[0].z+.042; o = np.array([x, y, z]); N = 26
    prof = [(0, .010), (r*.62, .010), (r*.72, .024), (r*.9, .026), (r, .014), (r*.97, -.008), (0, -.012)]; v = []; f = []
    for pr, pz in prof: v += [(pr*np.sin(a), pr*np.cos(a), pz) for a in np.linspace(0, 2*np.pi, N, endpoint=False)]
    for i in range(len(prof)-1):
        for j in range(N): a, b_ = i*N+j, i*N+(j+1) % N; f += [[a, b_, a+N], [b_, b_+N, a+N]]
    hp = [(np.sin(a)*r*.27, np.cos(a)*r*.27) for a in np.linspace(0, 2*np.pi, holes, endpoint=False)+.5]; q = [Part((np.array(v), np.array(f)), lambda v, n: mix(col*.75, col*1.12, fbm(v, 25, 3)), (LEATHER, .4, 0, .3))]
    for hx, hy in hp: q.append(Part(ell((hx, hy, .009), (r*.13, r*.13, .005), seg=10), rgb(0x1D1916), (FUR, 1, 0, 0)))
    for i in range(holes//2): a, b_ = hp[i], hp[i+holes//2]; q.append(Part(tube(curve([(*a, .005), ((a[0]+b_[0])/2, (a[1]+b_[1])/2, .02), (*b_, .005)], 6), .0065, 5), thread, (KNIT, 1, 0, .4)))
    w = weld(q); w.v = rot(w.v, tilt)+o; w.n = rot(w.n, tilt); return w
P += [button(.14, .56, .098, rgb(0x4A3B30), 4, (-.12, .3, .2), C), button(-.13, .515, .072, rgb(0xD2C6A8), 2, (.1, -.35, -.4), rgb(0x4B423A))]
# the big button is coming loose
P.append(Part(tube(curve([(.17, .48, .37), (.185, .4, .4), (.16, .31, .41), (.18, .25, .39)], 9), .006, 4), C, (KNIT, 1, 0, .4)))
body = weld(P)
def foot(k): m = push(fuse([ell((k*.17, .055, .06), (.1, .06, .13)), ell((k*.18, .06, .0), (.08, .06, .08))], .014, 4, 380), lambda v, n: (noise(v, 20, 2)-.5)*.03); return Part(m, B*.75, (FUR, 1, 0, .6))
L, R = foot(1), foot(-1); occlude([body, L, R], .3, 24, True, .85)
glb(OUT+'/fluffmite.glb', ('fluffmite', (0, 0, 0), None, [('body', (0, 0, 0), body, []), ('footL', (.17, .05, .04), L, []), ('footR', (-.17, .05, .04), R, [])]))
