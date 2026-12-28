"""The hero: a grey tabby in a mended gambeson. One steel shoulder, on the sword arm, held on by one strap."""
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
OUT = sys.argv[-1]
DARK, STRIPE, CREAM = rgb(0x5E6C9C), rgb(0x2C3460), rgb(0xF6E3C6)
WOOL, HEM, HIDE, STEEL, IRON = rgb(0x2F9C8C), rgb(0x1D6B6C), rgb(0x8E5230), rgb(0xE3AC40), rgb(0x8C6428)
Pf, Pl, Ph, Ps = (FUR, .95, 0, .8), (LINEN, .95, 0, .9), (LEATHER, .6, 0, .7), (METAL, .4, .25, .6)
H = np.array([0, .98, .02])  # head node

# --- head: one skin
s2 = (1, -1)
parts = [ell((0, .02, -.02), (.255, .215, .235)), ell((0, -.06, .05), (.235, .15, .2)), tube([(0, .085, .12), (0, .03, .17), (0, -.035, .235)], [.06, .056, .046])]
for k in s2:
    parts += [ell((k*.15, -.075, .06), (.13, .108, .14)), ell((k*.05, -.088, .235), (.064, .05, .052)), ell((k*.1, .085, .15), (.075, .035, .05), (0, 0, k*-.15))]
    for a, l in ((-.25, .075), (-.65, .085)): parts.append(tube([(k*.2, -.1, .02), (k*(.235+l*np.cos(a)), -.1+l*np.sin(a), -.03)], [.075, .012], 8))
parts.append(ell((0, -.135, .2), (.055, .035, .055)))
head = fuse(parts, .0105, 6, 5600)
head = push(head, lambda v, n: (fbm(v, 18, 3)-.5)*.008)
def headcol(v, n):
    x, y, z = v.T; w = (noise(v, 9, 5)-.5); ax = np.abs(x)
    c = mix(DARK, DARK*.86, fbm(v, 12, 2))
    m = sm(.2, .75, np.cos((ax+w*.018)*70))*sm(.095, .15, y)*sm(-.02, .06, z)            # forehead M
    b = sm(.2, .7, np.sin(z*40+ax*8+w*3))*sm(.0, -.07, z)*sm(-.12, 0, y)*sm(-.2, -.13, z)
    b = np.maximum(b, np.maximum(sm(.05, .025, ax+w*.03), sm(.3, .8, np.sin((y+ax*.35+w*.05)*44))*sm(.05, .09, ax))*sm(-.12, -.18, z)*sm(-.16, -.05, y))                   # bands behind it
    k = sm(.35, .8, np.sin((y+ax*.6+w*.04)*56))*sm(.14, .19, ax)*sm(.0, .05, z)*sm(.02, -.03, y)  # cheek bars
    c = mix(c, STRIPE, np.clip(np.maximum(np.maximum(m, b), k), 0, 1)*.8)
    muz = 1-sm(.8, 1.1, np.sqrt((x/.125)**2+((y+.1)/.07)**2+((z-.24)/.15)**2)+w*.25); c = mix(c, CREAM, muz)
    c = mix(c, CREAM, sm(-.115, -.15, y+w*.03)*sm(-.06, .05, z))
    c = mix(c, CREAM, sm(1.75, 1.2, np.sqrt(((ax-.105)/.058)**2+((y-.012)/.062)**2))*sm(.1, .14, z)*.95)    # pale round the eyes
    c = mix(c, rgb(0x7A5F86), sm(.03, .018, ax)*sm(-.055, -.03, y)*sm(.07, .03, y)*sm(.18, .22, z)*.45)     # bridge of the nose
    d = np.abs(y+.106+((ax-.045)/.045)**2*-.016)
    c = mix(c, STRIPE*.8, sm(.0085, .004, d)*sm(.088, .07, ax)*sm(.2, .23, z)*.95)
    return mix(c, STRIPE*.8, sm(.0075, .003, ax)*sm(-.112, -.1, y)*sm(-.05, -.07, y)*sm(.22, .25, z)*.9)
def headfur(v, n):
    x, y, z = v.T; short = np.clip(1-sm(.9, 1.7, np.sqrt((x/.13)**2+((y+.09)/.08)**2+((z-.25)/.16)**2)), 0, 1); eye = sm(1.5, 1.05, np.sqrt(((np.abs(x)-.105)/.058)**2+((y-.012)/.062)**2))*(z > .08)
    o = np.zeros((len(v), 4)); o[:, 0] = FUR; o[:, 1] = .95; o[:, 3] = np.clip(.35+.55*sm(.16, -.04, z)+.4*sm(.17, .24, np.abs(x)), 0, 1)*(1-.75*short)*(1-eye); return o
skull = Part(head, headcol, headfur)
bvh = BVHTree.FromPolygons(head[0].tolist(), head[1].tolist())
face = lambda x, y: bvh.ray_cast(Vector((x, y, 1)), Vector((0, 0, -1)))[0].z
nz = face(0, -.05); nose = Part(fuse([ell((0, -.045, nz), (.03, .015, .016)), ell((0, -.058, nz-.002), (.014, .014, .012))], .004, 3), rgb(0xE8757C), (FUR, .4, 0, 0))
wh = []
for k in s2:
    for a, y, l in ((.2, -.075, .18), (.0, -.088, .2), (-.2, -.1, .16)):
        r = rng.uniform(.9, 1.1); wh.append(tube(curve([(k*.085, y, .262), (k*(.085+l*.5*r), y+a*l*.5+.012, .25), (k*(.085+l*r), y+a*l-.02, .19)], 9), np.linspace(.0032, .0006, 9), 4))
wh = Part(join(wh), CREAM*.95, (FUR, .8, 0, 0))
skull = weld([skull, nose, wh]); skull.v += H
eyes = []; E0 = H+np.array([0, .012, .2])
for k in s2:
    x, y = k*.105, .012; z = face(x, y); m = ell((0, 0, 0), (.057, .06, .036), (0, k*.38, 0), 32); m = (m[0]+np.array([x, y, z-.008]), m[1])
    def ec(v, n, x=x, y=y, k=k):
        q = np.sqrt(((v[:, 0]-x)/.055)**2+((v[:, 1]-y)/.058)**2); c = mix(rgb(0xFFE07A), rgb(0xD9A23A), sm(.25, .9, q))
        c = mix(c, rgb(0x14110F), sm(1.08, .86, np.sqrt(((v[:, 0]-x+k*.006)/.023)**2+((v[:, 1]-y)/.044)**2))); return mix(c, rgb(0x1B1613), np.maximum(sm(.78, .88, q), sm(.036, .046, v[:, 1]-y+np.abs(v[:, 0]-x)*.06)))
    ec0 = ec
    def ec(v, n, x=x, y=y, k=k, ec0=ec0): return mix(ec0(v, n), rgb(0xF1EEE4), sm(1.15, .8, np.sqrt(((v[:, 0]-x+.017)/.0125)**2+((v[:, 1]-y-.02)/.0145)**2)))   # the sky, in both eyes on the same side
    eyes.append(Part(m, ec, (METAL, .1, 0, 0)))
eyes = weld(eyes); eyes.v += H
def ear(k, torn):
    b = H+np.array([k*.148, .15, -.03])
    def fn(u, v):
        a = (u*2-1); w = .098*(1-v)**.62*(1+.18*v)+.004
        if torn: w = w-(.05*np.exp(-((v-.62)/.085)**2)+.02*np.exp(-((v-.82)/.04)**2))*(a*k > 0)
        return np.stack([k*(.03+v*.055)+a*w, -.045+v*.255-.012*a*a, -.03*v-(1-a*a)*.06*(1-v*.8)+.02], 1)
    m = sheet(fn, 22, 20, .02)
    front = np.arange(len(m[0])) < len(m[0])//2
    def c(v, n): f = sm(.1, .5, n[:, 2])*sm(.2, .12, v[:, 1]); return mix(mix(DARK*.9, STRIPE, sm(.09, .19, v[:, 1])), rgb(0xF29A98), f)
    p = Part(m, c, lambda v, n: np.stack([np.zeros(len(v)), np.full(len(v), .95), np.zeros(len(v)), np.where(n[:, 2] > .2, .05, .35)], 1)); p.v = p.v+b; return p, b
earL, bL = ear(1, True); earR, bR = ear(-1, False)

# --- body: gambeson, quilted in channels, weight in the hips
T = np.array([0, .55, 0])
b = fuse([ell((0, .125, -.005), (.2, .11, .135)), ell((0, .0, 0), (.185, .19, .155)), ell((0, -.14, -.01), (.215, .11, .185)), tube([(0, -.13, -.005), (0, -.235, -.005)], [.2, .238], 26, .86)], .0085, 6, 9000, [box((0, -.315, 0), (.8, .16, .8)), box((.0, -.25, .22), (.03, .12, .2), (0, 0, .12))])
th = lambda v: np.arctan2(v[:, 0], v[:, 2])
chan = lambda v: np.abs(((th(v)+.03*np.sin(v[:, 1]*26))*18/(2*np.pi)+.5) % 1-.5)*2
cross = lambda v: np.minimum(np.abs(v[:, 1]-.045), 9)
puff = lambda v: sm(.0, .5, chan(v))
b = push(b, lambda v, n: (puff(v)-1)*.016*sm(.2, .13, v[:, 1])*np.sqrt(np.clip(1-n[:, 1]**2, 0, 1))+(fbm(v, 7, 4)-.5)*.022)
def bcol(v, n):
    y = v[:, 1]; c = mix(WOOL, WOOL*.84, fbm(v, 7, 6)); c = mix(c, HEM, sm(-.1, -.235, y+(noise(v, 11, 8)-.5)*.12)*.8); c = c*(1-.42*sm(.3, .0, chan(v))*sm(.2, .13, y))[:, None]
    p = np.maximum(np.abs(v[:, 0]-.105)/.05, np.abs(y+.185+(v[:, 0]-.105)*.15)/.04); f = v[:, 2] > 0  # a patch, nearly the right colour
    c = mix(c, rgb(0xF0BE4E), (p < 1)*f*.95); return mix(c, rgb(0xF6E3C6), ((p > .98)*(p < 1.14)*f)*(np.sin((v[:, 0]+y)*380) > -.2)*.85)
body = [Part(b, bcol, Pl)]
skin = BVHTree.FromPolygons(b[0].tolist(), b[1].tolist())
def lay(ps, off=.006):
    out = []
    for q in ps: d = Vector((q[0], 0, q[2])).normalized(); h = skin.ray_cast(Vector((d.x*.6, q[1], d.z*.6)), -d); out.append(np.array(h[0])+np.array(d)*off if h[0] else q)
    out = np.array(out); return out
ring = lambda y, r, n=40, sx=1.0, sz=.87, tilt=0: np.array([(np.sin(a)*r*sx, y+tilt*np.sin(a), np.cos(a)*r*sz) for a in np.linspace(0, 2*np.pi, n)])
belt = tube(lay(ring(-.09, .207, tilt=-.012)), .031, 10, .4, False); body.append(Part((belt[0], belt[1]), lambda v, n: mix(HIDE, HIDE*1.35, sm(.1, .19, v[:, 2])*.5), Ph))
fz = float(skin.ray_cast(Vector((0, -.106, 1)), Vector((0, 0, -1)))[0].z)+.016
body.append(Part(fuse([tube([(-.03, -.13, fz), (-.03, -.082, fz+.002), (.026, -.082, fz+.002), (.026, -.13, fz), (-.03, -.13, fz)], .0065, 7), tube([(-.03, -.106, fz+.006), (.024, -.106, fz+.004)], .0045, 6)], .003, 2), IRON*1.3, Ps))
body.append(Part(tube(curve([(.03, -.11, fz+.004), (.075, -.125, fz-.006), (.092, -.175, fz-.02), (.094, -.205, fz-.018)], 10), .015, 7, .3), HIDE, Ph))  # belt tail, too long, tucked and hanging
body.append(Part(fuse([ell((.2, -.165, .06), (.045, .055, .05)), box((.215, -.135, .062), (.05, .045, .085), (0, 0, -.15))], .006, 5, 900), lambda v, n: mix(HIDE*.8, HIDE*1.25, fbm(v, 20, 3)), Ph))
strap = curve([(-.185, .13, .02), (-.12, .125, .118), (-.02, .06, .166), (.1, -.03, .162), (.18, -.085, .11)], 18); back = curve([(-.185, .13, .0), (-.1, .12, -.135), (.02, .03, -.175), (.13, -.05, -.155), (.19, -.085, -.08)], 18)
for q in (strap, back): body.append(Part(tube(lay(q), .021, 8, .35), HIDE*1.1, Ph))
def lame(i):  # three overlapping plates; the lowest has been stepped on
    def fn(u, v):
        a = (u-.5)*(2.7-.1*i); q = .1+i*.4+v*.55; r = .148+.007*i+.02*v+(i == 2)*.012*np.exp(-((u-.7)/.12)**2)
        return np.stack([-.165-np.sin(q)*r*np.cos(a*.75), .085+np.cos(q)*r*.95, np.sin(a)*r*(.72+.28*np.sin(q))], 1)
    return sheet(fn, 26, 10, .012)
pl = join([lame(i) for i in (2, 1, 0)])
def stc(v, n): d = fbm(v, 26, 9); return mix(mix(STEEL, STEEL*.72, sm(.45, .7, d)), rgb(0x6A4E3A), sm(.66, .8, noise(v, 38, 3))*.65)
body.append(Part(pl, stc, Ps))
body += [Part(ell((-.165-np.sin(q)*.17*np.cos(a*.75), .085+np.cos(q)*.163, np.sin(a)*.17*(.72+.28*np.sin(q))), .0095, seg=10), IRON*1.5, Ps) for q, a in ((.62, .85), (1.05, .85), (.62, -.85), (1.05, -.85))]
# the scarf: madder wool, wound twice by somebody who was in a hurry
wr = push(fuse([tube([(np.sin(a)*r, y+t*np.sin(a+o), np.cos(a)*r*.92+.012) for a in np.linspace(0, 2*np.pi, 34)], .056+.01*np.sin(np.linspace(0, 2*np.pi, 34)*2+o), 10, .85, False) for y, r, t, o in ((.17, .19, .016, .4), (.225, .172, .02, 2.4))]+[ell((.1, .165, .175), (.065, .06, .05))], .012, 4, 1600), lambda v, n: (noise(v, 13, 6)-.5)*.026+.004*np.sin(np.arctan2(v[:, 0], v[:, 2])*40+v[:, 1]*60))
body.append(Part(wr, lambda v, n: mix(rgb(0xF0822E), rgb(0xD0601F), np.clip(fbm(v, 9, 3)*.8+sm(.12, .02, v[:, 1]-.12)*.4, 0, 1)), (KNIT, 1, 0, 1)))
torso = weld(body); torso.v += T

def paw(piv, foot, wrap, k):
    if foot: m = [ell((0, .045, .02), (.078, .05, .1)), tube([(0, .05, -.02), (0, .16, -.03)], [.066, .058])]+[ell((x, .034, .108-abs(x)*.35), (.026, .03, .034)) for x in (-.047, -.016, .016, .047)]; toe = lambda v: sm(.05, .12, v[:, 2])
    else: m = [ell((0, 0, .008), (.07, .062, .07)), tube([(0, 0, 0), (0, .09, -.03)], [.058, .05])]+[ell((x, -.022, .058-abs(x)*.3), (.024, .026, .028)) for x in (-.042, -.014, .014, .042)]; toe = lambda v: sm(.03, .06, v[:, 2])+sm(.0, -.04, v[:, 1])
    m = fuse(m, .008, 4, 900); m = push(m, lambda v, n: (fbm(v, 30, 2)-.5)*.006)
    def c(v, n):
        c = mix(DARK, STRIPE, sm(.3, .7, np.sin(v[:, 1]*75+noise(v, 14, 1)*3))*.8); cr = np.clip(toe(v)+sm(.05, .03, v[:, 1]) if foot else toe(v)+.55, 0, 1); return mix(c, CREAM*.95, cr)*(1-.35*sm(.03, .0, v[:, 1])*foot)[:, None]
    ps = [Part(m, c, Pf)]
    if wrap:
        for i in range(4): y = (.1 if foot else .035)+i*.018; ps.append(Part(tube([(np.sin(a)*(.06 if foot else .053), y+.008*np.sin(a+i*2), np.cos(a)*(.06 if foot else .053)-.026) for a in np.linspace(0, 2*np.pi, 16)], .0125, 6, .55, False), rgb(0xEBD3A2)*rng.uniform(.8, 1), Pl))
    p = weld(ps); p.v += np.asarray(piv); return p
P = {'handL': (.33, .5, .1), 'handR': (-.33, .5, .1), 'footL': (.13, 0, 0), 'footR': (-.13, 0, 0)}
paws = {n: paw(p, n[0] == 'f', n in ('handR', 'footL'), 1) for n, p in P.items()}
occlude([skull, eyes, earL, earR, torso], .22, 26, False, .75); occlude(list(paws.values()), .16, 20, False, .8, list(paws.values()))
glb(OUT+'/hero.glb', ('hero', (0, 0, 0), None, [('body', (0, 0, 0), None, [('torso', T, torso, []), ('head', H, None, [('skull', H, skull, []), ('eyes', E0, eyes, []), ('earL', bL, earL, []), ('earR', bR, earR, [])])])]+[(n, p, paws[n], []) for n, p in P.items()]))

# --- the sword: too big, bent once and hammered straight, one bite out of the edge
from mathutils.geometry import tessellate_polygon
L = np.array([(-.125, .2), (-.14, .55), (-.158, 1.0), (-.15, 1.2), (-.06, 1.38), (.03, 1.5), (.12, 1.3), (.155, 1.12), (.145, .82), (.112, .775), (.142, .72), (.132, .5), (.12, .2)])
N = 90; ys = np.linspace(.2, 1.5, N); lo = np.array([np.interp(y, L[:6, 1], L[:6, 0]) for y in ys]); hi = np.array([np.interp(y, L[5:][::-1, 1], L[5:][::-1, 0]) for y in ys]); W = 15; v = []
for i, y in enumerate(ys):
    for sd in (1, -1):
        for j in range(W):
            u = j/(W-1); x = lo[i]+(hi[i]-lo[i])*u; e = min(u, 1-u)*2; t = .021*sm(0, .55, e)-.007*np.exp(-((u-.5)/.12)**2)*sm(1.15, 1.0, y); v.append((x, y, sd*t+.006*np.sin(y*4)))
f = []
for i in range(N-1):
    for q, fl in ((0, 1), (W, 0)):
        for j in range(W-1): a, b_ = i*2*W+q+j, i*2*W+q+j+1; c_, d_ = a+2*W, b_+2*W; f += [[a, b_, c_], [b_, d_, c_]] if fl else [[a, c_, b_], [b_, c_, d_]]
bl = push((np.array(v), np.array(f)), lambda v, n: (noise(v, 22, 4)-.5)*.004)
def swc(v, n): e = np.minimum(1, np.abs(v[:, 2])/.012); c = mix(rgb(0xE6EDF4), rgb(0xAEBCCB), e*.8+.2*fbm(v, 12, 2)); return mix(c, rgb(0x8A7A78), sm(.66, .84, fbm(v, 16, 7))*sm(.75, .3, v[:, 1])*.8)
sw = [Part(bl, swc, (METAL, .58, .5, .5)), Part(fuse([tube(curve([(-.235, .15, 0), (-.1, .175, 0), (.1, .175, 0), (.225, .19, 0)], 10), [.03]+[.036]*8+[.026], 10, .8)], .008, 3), stc, Ps), Part(push(tube([(0, y, 0) for y in np.linspace(-.18, .15, 60)], .034, 12), lambda v, n: .005*np.sin(v[:, 1]*230+np.arctan2(v[:, 0], v[:, 2]))), lambda v, n: mix(HIDE*.8, HIDE*1.5, sm(.4, .8, noise(v, 30, 2))), Ph), Part(fuse([ell((0, -.2, 0), (.05, .042, .05))], .008, 2), IRON*1.2, Ps)]
sw = weld(sw); occlude([sw], .12, 18, False, .8)
glb(OUT+'/sword.glb', ('sword', (0, 0, 0), None, [('blade', (0, 0, 0), sw, []), ('tip', (0, 1.5, 0), None, []), ('base', (0, .35, 0), None, [])]))
