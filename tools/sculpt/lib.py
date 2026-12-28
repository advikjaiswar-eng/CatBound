"""Small sculpting kit. Y is up, +Z is forward, units are metres, as in the game.
Shapes are fused by voxel remesh, coloured per vertex, shaded by baked occlusion and written as GLB."""
import bpy, numpy as np, json, struct
from mathutils import Euler, Vector
from mathutils.bvhtree import BVHTree

FUR, LINEN, KNIT, LEATHER, WOOD, ROCK, SOIL, BARK, METAL = range(9)
rgb = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
lin = lambda c: np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * np.asarray(t)[..., None]
rng = np.random.default_rng(9)

def noise(p, s=1.0, seed=0):
    """Value noise in 0..1."""
    p = np.asarray(p) * s + seed * 17.3; i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f)
    def h(o):
        q = i + o; n = (q[..., 0] * 374761393 + q[..., 1] * 668265263 + q[..., 2] * 2147483647 + seed * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.0
    x, y, z = f[..., 0], f[..., 1], f[..., 2]; l = lambda a, b, t: a + (b - a) * t
    c = lambda a, b, d: h(np.array([a, b, d]))
    return l(l(l(c(0,0,0), c(1,0,0), x), l(c(0,1,0), c(1,1,0), x), y), l(l(c(0,0,1), c(1,0,1), x), l(c(0,1,1), c(1,1,1), x), y), z)
fbm = lambda p, s=1.0, seed=0: noise(p, s, seed) * .55 + noise(p, s * 2.1, seed + 1) * .3 + noise(p, s * 4.3, seed + 2) * .15

def rot(v, r): return np.asarray(v) @ np.array(Euler(r).to_matrix()).T
def join(ms):
    vs, fs, n = [], [], 0
    for v, f in ms: vs.append(v); fs.append(np.asarray(f) + n); n += len(v)
    return np.vstack(vs), np.vstack(fs)
def ell(c, r, ro=(0, 0, 0), seg=20):
    """Ellipsoid."""
    a = seg; b = max(6, seg // 2); r = np.broadcast_to(np.asarray(r, float), 3)
    v = [[0, 1, 0]] + [[np.sin(np.pi*i/b)*np.sin(2*np.pi*j/a), np.cos(np.pi*i/b), np.sin(np.pi*i/b)*np.cos(2*np.pi*j/a)] for i in range(1, b) for j in range(a)] + [[0, -1, 0]]
    f = [[0, 1+j, 1+(j+1) % a] for j in range(a)]; L = len(v)-1
    for i in range(b-2):
        for j in range(a):
            p, q = 1+i*a+j, 1+i*a+(j+1) % a; f += [[p, p+a, q], [q, p+a, q+a]]
    f += [[L, L-a+(j+1) % a, L-a+j] for j in range(a)]
    return rot(np.array(v) * r, ro) + np.asarray(c), np.array(f)
def tube(pts, rad, seg=10, flat=1.0, caps=True):
    """Tapered tube along a polyline. `flat` squashes it across its second axis."""
    pts = np.asarray(pts, float); rad = np.broadcast_to(np.asarray(rad, float), len(pts)); n = len(pts)
    t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    u = np.cross(t[0], [0, 1, 0] if abs(t[0][1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); v, f = [], []
    for i in range(n):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u) + 1e-9; w = np.cross(t[i], u)
        for j in range(seg): a = 2*np.pi*j/seg; v.append(pts[i] + rad[i]*(np.cos(a)*u + flat*np.sin(a)*w))
    for i in range(n-1):
        for j in range(seg):
            p, q = i*seg+j, i*seg+(j+1) % seg; f += [[p, q, p+seg], [q, q+seg, p+seg]]
    if caps:
        a, b = len(v), len(v)+1; v += [pts[0], pts[-1]]
        for j in range(seg): f += [[a, (j+1) % seg, j], [b, (n-1)*seg+j, (n-1)*seg+(j+1) % seg]]
    return np.array(v), np.array(f)
def curve(ps, n=16):
    """Smooth line through control points."""
    ps = np.asarray(ps, float); q = np.vstack([2*ps[0]-ps[1], ps, 2*ps[-1]-ps[-2]]); out = []
    for t in np.linspace(0, len(ps)-1-1e-6, n):
        i = int(t); u = t-i; a, b, c, d = q[i:i+4]; out.append(.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u**3))
    return np.array(out)
def box(c, s, ro=(0, 0, 0)):
    s = np.asarray(s, float)/2; v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)])*s
    f = [[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]]
    return rot(v, ro)+np.asarray(c), np.array(f)

def sheet(fn, nu=16, nv=16, thick=.012, taper=True):
    """A bent sheet with two sides. fn(u, v) with u, v in 0..1 returns points; thickness thins at the rim."""
    U, V = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv)); P = np.asarray(fn(U.ravel(), V.ravel()), float)
    f = []
    for i in range(nv-1):
        for j in range(nu-1): a = i*nu+j; f += [[a, a+1, a+nu], [a+1, a+nu+1, a+nu]]
    f = np.array(f); n = normals(P, f); e = np.minimum(np.minimum(U, 1-U), np.minimum(V, 1-V)).ravel(); t = (thick/2*(sm(0, .12, e)*.75+.25) if taper else np.full(len(P), thick/2))[:, None]
    A, B = P+n*t, P-n*t; k = len(P); rim = [j for j in range(nu)]+[i*nu+nu-1 for i in range(1, nv)]+[(nv-1)*nu+j for j in range(nu-2, -1, -1)]+[i*nu for i in range(nv-2, 0, -1)]
    g = [f, f[:, ::-1]+k]+[np.array([[a, a+k, b], [b, a+k, b+k]]) for a, b in zip(rim, rim[1:]+rim[:1])]
    return np.vstack([A, B]), np.vstack(g)

def _obj(m, name='o'):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(m[0]).tolist(), [], np.asarray(m[1]).tolist()); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def _read(o):
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
    v = np.empty(len(me.vertices)*3); me.vertices.foreach_get('co', v); f = np.empty(len(me.loop_triangles)*3, np.int32); me.loop_triangles.foreach_get('vertices', f)
    return v.reshape(-1, 3), f.reshape(-1, 3)
def fuse(ms, voxel=.012, smooth=6, tris=None, cut=None):
    """Weld overlapping shapes into one skin. `cut` shapes are carved away first."""
    o = _obj(join(ms)); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    for i, c in enumerate(cut or []):
        k = _obj(c); k.hide_render = True; b = o.modifiers.new(f'b{i}', 'BOOLEAN'); b.operation = 'DIFFERENCE'; b.object = k
    if cut: m2 = o.modifiers.new('r2', 'REMESH'); m2.mode = 'VOXEL'; m2.voxel_size = voxel
    if smooth: s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = smooth
    v, f = _read(o)
    if tris and len(f) > tris: v, f = thin((v, f), tris)
    return v, f
def thin(m, tris):
    o = _obj(m); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris/len(m[1])); return _read(o)
def normals(v, f):
    n = np.zeros_like(v); c = np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]])
    for i in range(3): np.add.at(n, f[:, i], c)
    return n/(np.linalg.norm(n, axis=1)[:, None]+1e-12)
def push(m, fn):
    """Move every vertex along its normal by fn(v, n)."""
    v, f = m; n = normals(v, f); return v+n*np.asarray(fn(v, n))[:, None], f

class Part:
    """A named, coloured piece. `v` is in model space; `pivot` is where its node sits."""
    def __init__(s, m, color, surf, pivot=(0, 0, 0)):
        s.v, s.f = m; s.n = normals(s.v, s.f); s.pivot = np.asarray(pivot, float)
        c = color(s.v, s.n) if callable(color) else color
        s.c = np.array(np.broadcast_to(rgb(c) if isinstance(c, int) else c, s.v.shape), float)
        # surf: layer, roughness, metalness, relief
        q = surf(s.v, s.n) if callable(surf) else surf
        s.s = np.array(np.broadcast_to(np.asarray(q, float), (len(s.v), 4)), float)
def weld(ps, pivot=(0, 0, 0)):
    q = ps[0]; o = Part.__new__(Part); o.pivot = np.asarray(pivot, float); n = 0; F = []
    for p in ps: F.append(p.f+n); n += len(p.v)
    o.v, o.n, o.c, o.s = (np.vstack([getattr(p, k) for p in ps]) for k in 'vncs'); o.f = np.vstack(F); return o

def occlude(parts, reach=.5, rays=28, floor=True, strength=1.0, blockers=None):
    """Bake soft contact shading into the vertex colours."""
    V, F = join([(p.v, p.f) for p in (blockers or parts)])
    if floor: V, F = join([(V, F), (np.array([[-50, -.002, -50], [50, -.002, -50], [50, -.002, 50], [-50, -.002, 50]]), np.array([[0, 2, 1], [0, 3, 2]]))])
    t = BVHTree.FromPolygons(V.tolist(), F.tolist()); i = np.arange(rays)+.5
    ph, z = np.pi*(1+5**.5)*i, np.sqrt(1-i/rays); r = np.sqrt(1-z*z); D = np.stack([r*np.cos(ph), r*np.sin(ph), z], 1)
    for p in parts:
        a = np.empty(len(p.v))
        for k, (v, n) in enumerate(zip(p.v, p.n)):
            u = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u)+1e-9; w = np.cross(n, u); o = Vector(v+n*reach*.01); s = 0.
            for d in D:
                h = t.ray_cast(o, Vector(d[0]*u+d[1]*w+d[2]*n), reach)[3]
                if h is not None: s += 1-h/reach
            a[k] = 1-s/rays
        p.c = p.c*(1-strength*(1-np.clip(a*1.08, 0, 1)**1.3))[:, None]

def glb(path, tree):
    """tree: nested (name, pivot, Part|None, [children]). Pivots are in model space."""
    nodes, meshes, acc, views, buf = [], [], [], [], bytearray()
    def add(a, comp, typ, target, norm=False):
        while len(buf) % 4: buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, 'target': target}); buf.extend(a.tobytes())
        e = {'bufferView': len(views)-1, 'componentType': comp, 'count': len(a) if a.ndim > 1 else a.size, 'type': typ}
        if norm: e['normalized'] = True
        if typ == 'VEC3' and comp == 5126: e['min'] = a.min(0).tolist(); e['max'] = a.max(0).tolist()
        acc.append(e); return len(acc)-1
    def walk(t, up):
        name, piv, part, kids = t; i = len(nodes); nodes.append({'name': name, 'translation': (np.asarray(piv, float)-up).tolist()})
        if part is not None:
            v = (part.v-np.asarray(piv)).astype('<f4'); u8 = lambda a: np.round(np.clip(a, 0, 1)*255).astype('u1')
            col = np.concatenate([lin(np.clip(part.c, 0, 1)), np.ones((len(v), 1))], 1); s = part.s.copy(); s[:, 0] /= 16
            at = {'POSITION': add(v, 5126, 'VEC3', 34962), 'NORMAL': add(np.round(np.concatenate([part.n, np.zeros((len(v), 1))], 1)*127).astype('i1')[:, :4], 5120, 'VEC4', 34962, True) if False else add(part.n.astype('<f4'), 5126, 'VEC3', 34962),
                  'COLOR_0': add(np.round(col*65535).astype('<u2'), 5123, 'VEC4', 34962, True), '_SURF': add(u8(s), 5121, 'VEC4', 34962, True)}
            idx = part.f.reshape(-1); idx = idx.astype('<u2') if len(v) < 65536 else idx.astype('<u4')
            meshes.append({'primitives': [{'attributes': at, 'indices': add(idx, 5123 if idx.dtype == '<u2' else 5125, 'SCALAR', 34963)}]}); nodes[i]['mesh'] = len(meshes)-1
        c = [walk(k, np.asarray(piv, float)) for k in kids]
        if c: nodes[i]['children'] = c
        return i
    root = walk(tree, np.zeros(3))
    while len(buf) % 4: buf.append(0)
    j = json.dumps({'asset': {'version': '2.0', 'generator': 'whiskerbound sculpt'}, 'scene': 0, 'scenes': [{'nodes': [root]}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}, separators=(',', ':')).encode()
    j += b' '*(-len(j) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(j)+len(buf))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(buf), b'BIN\0')+bytes(buf))
    print(path, sum(len(m['primitives']) for m in meshes), 'parts', sum(acc[m['primitives'][0]['indices']]['count'] for m in meshes)//3, 'tris', round((28+len(j)+len(buf))/1024), 'KB')
