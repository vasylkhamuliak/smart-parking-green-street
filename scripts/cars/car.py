# Procedural cars for Blender. No real make is copied. Length runs along X (front = +X), Z is up.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector

def interp(keys, x):
    """Smooth monotone curve through (x, value) keys."""
    ks = sorted(keys); xs = np.array([k[0] for k in ks]); ys = np.array([k[1] for k in ks])
    if x <= xs[0]: return float(ys[0])
    if x >= xs[-1]: return float(ys[-1])
    i = int(np.searchsorted(xs, x)) - 1; h = np.diff(xs); d = np.diff(ys) / h
    m = np.zeros(len(xs)); m[0], m[-1] = d[0], d[-1]
    for k in range(1, len(xs) - 1):
        m[k] = 0 if d[k-1] * d[k] <= 0 else 2 * d[k-1] * d[k] / (d[k-1] + d[k])
    t = (x - xs[i]) / h[i]; t2, t3 = t * t, t * t * t
    return float((2*t3-3*t2+1)*ys[i] + (t3-2*t2+t)*h[i]*m[i] + (-2*t3+3*t2)*ys[i+1] + (t3-t2)*h[i]*m[i+1])

# Side profiles: L length, W half width, top = centre line, belt = shoulder line, dlo = window polygon.
SPECS = {
 'sedan': dict(L=4.62, W=.915, R=.335, wb=(-1.36, 1.40),
   top=[(-2.31,.80),(-2.24,.955),(-2.0,1.015),(-1.72,1.04),(-1.15,1.27),(-.62,1.415),(-.1,1.455),(.3,1.425),(.62,1.31),(1.18,1.0),(1.5,.945),(1.95,.85),(2.2,.80),(2.31,.70)],
   belt=[(-2.31,.78),(-2.1,.90),(-1.5,.945),(0,.915),(1.0,.885),(1.6,.84),(2.1,.80),(2.31,.68)],
   dlo=[(-1.52,1.0),(-1.05,1.235),(-.62,1.335),(-.1,1.37),(.28,1.34),(.60,1.225),(1.0,.955),(.6,.95),(-.9,.985)], pillars=[-.28,-1.06], doors=[(-.28),(-1.12),(.86)]),
 'hatch': dict(L=4.22, W=.90, R=.33, wb=(-1.27, 1.33),
   top=[(-2.11,.84),(-2.07,1.0),(-1.92,1.20),(-1.62,1.40),(-1.1,1.475),(-.4,1.50),(.12,1.475),(.5,1.35),(1.10,1.03),(1.45,.96),(1.85,.86),(2.05,.80),(2.11,.70)],
   belt=[(-2.11,.82),(-1.95,.94),(-1.4,.965),(0,.925),(.9,.90),(1.5,.85),(1.95,.80),(2.11,.68)],
   dlo=[(-1.62,1.09),(-1.42,1.30),(-1.0,1.385),(-.4,1.41),(.08,1.385),(.44,1.265),(.90,.975),(.5,.965),(-.9,1.0)], pillars=[-.30,-1.08], doors=[(-.30),(-1.08),(.78)]),
 'suv': dict(L=4.50, W=.935, R=.365, wb=(-1.33, 1.38),
   top=[(-2.25,.95),(-2.2,1.13),(-2.02,1.38),(-1.75,1.57),(-1.2,1.645),(-.5,1.67),(.15,1.645),(.56,1.50),(1.10,1.17),(1.5,1.10),(1.95,1.0),(2.18,.93),(2.25,.82)],
   belt=[(-2.25,.92),(-2.05,1.06),(-1.4,1.09),(0,1.05),(.95,1.02),(1.55,.98),(2.05,.92),(2.25,.80)],
   dlo=[(-1.80,1.18),(-1.60,1.43),(-1.1,1.54),(-.5,1.57),(.1,1.545),(.48,1.41),(.90,1.11),(.5,1.095),(-.9,1.125)], pillars=[-.30,-1.12], doors=[(-.30),(-1.14),(.80)]),
 'estate': dict(L=4.66, W=.915, R=.335, wb=(-1.38, 1.42),
   top=[(-2.33,.86),(-2.29,1.0),(-2.16,1.17),(-1.92,1.365),(-1.4,1.455),(-.5,1.485),(.1,1.465),(.56,1.33),(1.18,1.0),(1.52,.945),(1.97,.85),(2.22,.80),(2.33,.70)],
   belt=[(-2.33,.84),(-2.12,.93),(-1.5,.955),(0,.92),(1.0,.885),(1.6,.84),(2.12,.80),(2.33,.68)],
   dlo=[(-1.98,1.06),(-1.78,1.28),(-1.35,1.365),(-.5,1.395),(.06,1.375),(.52,1.245),(.98,.96),(.6,.955),(-.9,.99)], pillars=[-.28,-1.10], doors=[(-.28),(-1.14),(.86)]),
}

def mesh_obj(name, bm, col):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); col.objects.link(o); return o

def shell(name, S, col, inset=0.0):
    L, W = S['L'], S['W']; h = L / 2; bot = .17 if S['R'] < .35 else .215
    st = [-h, -h+.05, -h+.14] + list(np.linspace(-h+.30, h-.30, 25)) + [h-.14, h-.05, h]
    rings = []
    for x in st:
        e = abs(x) / h; zs = interp(S['belt'], x); zc = max(interp(S['top'], x), zs + .012)
        w = W * (1 - .035 * e**2 - .055 * e**7)
        for c in S['wb']: w += .012 * math.exp(-((x - c) / .42)**2)
        hh = zc - zs; cabin = min(1, max(0, (hh - .05) / .25))
        zb = bot + .10 * max(0, (e - .80) / .20)**1.6
        cap = .86 if e > .999 else (.95 if e > .97 else 1); w *= cap
        wr = (.90 * w) - .50 * hh * cabin; wr = max(wr, .40)
        hz = zs - zb
        half = [(0, zb), (.62*w, zb), (.93*w, zb+.02), (.985*w, zb+.11), (.975*w, zb+.30*hz), (w, zb+.58*hz), (.995*w, zs-.10), (.968*w, zs-.018), (.915*w, zs+.012)]
        gx = lambda t: .905*w + (wr - .905*w) * t
        half += [(gx(.45), zs+.012+(hh-.012)*.42), (gx(.93), zs+.012+(hh-.012)*(.80 if cabin > .2 else .55)), (wr*(.86 if cabin > .2 else .72), zc-.022*cabin-.004), (wr*.45, zc-.006*cabin), (0, zc)]
        rings.append([(x, y, z) for y, z in half] + [(x, -y, z) for y, z in half[-2:0:-1]])
    bm = bmesh.new(); vs = []
    for r in rings:
        row = []
        for x, y, z in r:
            e = abs(x) / h; s = 1 if x > 0 else -1; k = max(0, (e - .55) / .45)
            bow = (.20 if s > 0 else .13) * k**1.6 * (abs(y) / W)**2.4
            zz = interp(S['top'], x); lean = .10 * k**2 * max(0, (z - .52) / .5)**1.3 + .05 * k**2 * max(0, (.42 - z) / .3)
            row.append(bm.verts.new((x - s * (bow + (lean if e > .93 else lean * .4)), y, z)))
        vs.append(row)
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n): bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    for row, rev in ((vs[0], True), (vs[-1], False)):
        half = (n + 2) // 2; right = row[:half]; left = [row[0]] + row[:half-2:-1]
        left = [row[0]] + [row[n - i] for i in range(1, half - 1)] + [row[half-1]]
        for i in range(half - 1):
            q = [right[i], right[i+1], left[i+1], left[i]]; q = list(dict.fromkeys(q))
            if len(q) > 2: bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    o = mesh_obj(name, bm, col); m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = S.get('sub', 3); apply(o)
    if inset:
        me = o.data; co = np.empty(len(me.vertices)*3); no = np.empty(len(me.vertices)*3)
        me.vertices.foreach_get('co', co); me.vertex_normals.foreach_get('vector', no); me.vertices.foreach_set('co', co - no * inset); me.update()
    return o

def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me

def prism(name, pts, axis, a, b, col):
    """Extrude a 2D polygon along an axis between a and b."""
    bm = bmesh.new(); f = {'y': lambda p, t: (p[0], t, p[1]), 'z': lambda p, t: (p[0], p[1], t), 'x': lambda p, t: (t, p[0], p[1])}[axis]
    A = [bm.verts.new(f(p, a)) for p in pts]; B = [bm.verts.new(f(p, b)) for p in pts]; n = len(pts)
    bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(n): bm.faces.new((A[i], B[i], B[(i+1) % n], A[(i+1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return mesh_obj(name, bm, col)

def smooth_poly(pts, r=.06, seg=5):
    out = []; n = len(pts); P = [np.array(p, float) for p in pts]
    for i in range(n):
        p, a, b = P[i], P[i-1], P[(i+1) % n]; u, v = a - p, b - p; lu, lv = np.linalg.norm(u), np.linalg.norm(v); d = min(r, lu*.45, lv*.45)
        s, e = p + u/lu*d, p + v/lv*d
        for k in range(seg + 1): t = k/seg; out.append(tuple((1-t)**2*s + 2*t*(1-t)*p + t*t*e))
    return out

def stroke(pts, w):
    P = [np.array(p, float) for p in pts]; L, R = [], []
    for i, p in enumerate(P):
        d = P[min(i+1, len(P)-1)] - P[max(i-1, 0)]; d /= np.linalg.norm(d); q = np.array((-d[1], d[0])) * w / 2; L.append(tuple(p+q)); R.append(tuple(p-q))
    return L + R[::-1]

def boolean(o, cutters, op='DIFFERENCE'):
    for c in cutters:
        m = o.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.solver = 'MANIFOLD'; m.object = c
    bpy.context.view_layer.update(); apply(o)

def lathe(name, prof, seg, col, mat):
    bm = bmesh.new(); rows = [[bm.verts.new((r*math.cos(2*math.pi*k/seg), y, r*math.sin(2*math.pi*k/seg))) for r, y in prof] for k in range(seg)]
    for k in range(seg):
        a, b = rows[k], rows[(k+1) % seg]
        for i in range(len(prof)-1): bm.faces.new((a[i], a[i+1], b[i+1], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = mesh_obj(name, bm, col); o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o

def wheel(R, col, M, spokes=5, seg=48):
    r = R * .735; w = .105
    tyre = lathe('tyre', [(r-.01,-w*.92),(r+.02,-w),(R-.035,-w*1.02),(R-.008,-w*.80),(R,-w*.45),(R,w*.45),(R-.008,w*.80),(R-.035,w*1.02),(r+.02,w),(r-.01,w*.92)], seg, col, M['tyre'])
    rim = lathe('rim', [(r+.004,w*.95),(r-.012,w*.93),(r-.03,w*.55),(r-.035,-w*.9)], seg, col, M['rim'])
    disc = lathe('disc', [(0.001,.012),(r*.62,.012),(r*.62,-.01),(0.001,-.01)], 32, col, M['disc']); back = lathe('back', [(0.001,-.05),(r,-.05)], 32, col, M['black'])
    hub = lathe('hub', [(0.001,w*.74),(.05,w*.74),(.066,w*.60),(.066,.02)], 24, col, M['rim']); parts = [tyre, rim, disc, back, hub]
    for k in range(spokes):
        for d in (-.13, .13):
            a = 2*math.pi*k/spokes; bm = bmesh.new(); vs = []
            for rr, aw, y0, y1 in ((.045, .020, w*.62, w*.30), (r*.55, .021, w*.70, w*.36), (r-.015, .026, w*.88, w*.52)):
                ang = a + d * (rr / r)**1.0; c, s = math.cos(ang), math.sin(ang)
                for off, y in ((-aw, y1), (-aw*.75, y0), (aw*.75, y0), (aw, y1)): vs.append(bm.verts.new((rr*c - off*s, y, rr*s + off*c)))
            for i in range(2):
                for j in range(3): bm.faces.new((vs[i*4+j], vs[i*4+j+1], vs[i*4+j+5], vs[i*4+j+4]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            if sum(f.normal.y for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
            o = mesh_obj('spoke', bm, col); o.data.materials.append(M['rim']); parts.append(o)
    return join(parts, 'wheel')

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); objs[0].name = name; return objs[0]

def smooth(o, deg=32):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))

def setmat(o, m):
    o.data.materials.clear(); o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', [0]*len(o.data.polygons)); return o

def build(kind, M, col, lod=0):
    """Return one joined car object standing on z=0. Materials: paint, glass, black, trim, lamp, tail, tyre, rim, disc, plate."""
    S = dict(SPECS[kind]); S['sub'] = 3 if lod == 0 else 2
    h, W, R = S['L']/2, S['W'], S['R']; top = lambda x: interp(S['top'], x); belt = lambda x: interp(S['belt'], x)
    tmp, cut = [], []
    P = lambda *a: (tmp.append(setmat(prism('p', *a, col), M['black'])) or tmp[-1])
    body = shell('body', S, col); gap = .007 if lod == 0 else .012
    # windows on the sides, split by pillars
    dlo = smooth_poly(S['dlo'], .05); win = [P(dlo, 'y', .28, 1.2), P(dlo, 'y', -1.2, -.28)]
    xs = [p[0] for p in S['dlo']]; crest = [p for p in S['top'] if p[1] > max(q[1] for q in S['top']) - .16]
    front = [p for p in S['top'] if p[0] > 0]; hi = max(p[1] for p in S['top'])
    # windscreen and rear window as plan-view shapes cut from above
    xa = next(x for x in np.arange(0, h, .01) if top(x) < hi - .085); xb = next(x for x in np.arange(xa, h, .01) if top(x) - belt(x) < .10)
    wt, wb = W*.55, W*.735
    ws = smooth_poly([(xa, -wt), (xb-.07, -wb), (xb+.015, -wb*.55), (xb+.03, 0), (xb+.015, wb*.55), (xb-.07, wb), (xa, wt), (xa+.02, 0)], .05); win.append(P(ws, 'z', belt(xb)+.0, 2))
    ra = next(x for x in np.arange(0, -h, -.01) if top(x) < hi - (.07 if kind == 'sedan' else .15)); rb = next((x for x in np.arange(ra, -h, -.01) if top(x) - belt(x) < (.12 if kind == 'sedan' else .20)), -h+.1)
    rw = smooth_poly([(ra, -wt*.98), (rb+.03, -wb*.90), (rb-.01, 0), (rb+.03, wb*.90), (ra, wt*.98), (ra-.02, 0)], .05); win.append(P(rw, 'z', belt(rb)+.03, 2))
    cut += win
    # shut lines
    lines = []
    for x in S['doors']:
        pts = [(x, .30), (x, belt(x)*.72), (x-.015, belt(x)-.02), (x-.02, belt(x)+.05)]
        if x == S['doors'][2]: pts = [(x-.05, .30), (x, .5), (x+.03, belt(x)*.8), (x-.02, belt(x)+.03)]
        lines.append(P(stroke(pts, gap), 'y', -1.3, 1.3))
    lines.append(P(stroke([(S['doors'][1], .30), (S['doors'][2]-.05, .30)], gap), 'y', -1.3, 1.3))
    bx = h-.17; lines.append(P(stroke([(xb+.03, -W*.80), (h*.6, -W*.80), (bx-.10, -W*.66), (bx-.02, -W*.3), (bx, 0), (bx-.02, W*.3), (bx-.10, W*.66), (h*.6, W*.80), (xb+.03, W*.80)], gap), 'z', .5, 2))
    cut += lines
    # lamps, grille, lower intake, plate recess
    zf = belt(h*.93); zr = belt(-h*.95)
    lampF = [P([(s*W*.50, zf-.055), (s*W*.72, zf-.02), (s*W*1.2, zf+.03), (s*W*1.2, zf-.085), (s*W*.70, zf-.115), (s*W*.50, zf-.10)][::s], 'x', h*.72, h+.2) for s in (1, -1)]
    lampR = [P([(s*W*.42, zr-.045), (s*W*1.2, zr-.005), (s*W*1.2, zr-.13), (s*W*.72, zr-.125), (s*W*.42, zr-.09)][::s], 'x', -h-.2, -h*.84) for s in (1, -1)]
    grille = [P(smooth_poly([(-W*.42, zf-.10), (W*.42, zf-.10), (W*.36, zf-.20), (-W*.36, zf-.20)], .03), 'x', h*.8, h+.2), P(smooth_poly([(-W*.62, .36), (W*.62, .36), (W*.72, .245), (-W*.72, .245)], .03), 'x', h*.8, h+.2)]
    cut += lampF + lampR + grille
    arches = []
    for c in S['wb']:
        circ = [(c + (R+.028)*math.cos(a), R + (R+.028)*math.sin(a)) for a in np.linspace(0, 2*math.pi, 48, endpoint=False)]
        for s in (1, -1): arches.append(P(circ, 'y', *(sorted((s*.60, s*1.3)))))
    for c in arches: setmat(c, M['black'])
    setmat(body, M['paint']); body.data.materials.append(M['black']); boolean(body, cut + arches); smooth(body)
    inner = setmat(shell('inner', S, col, .013), M['black']); boolean(inner, arches)
    glass = setmat(shell('glass', S, col, .009), M['glass'])
    keep = P([(-h, .5), (h, .5), (h, 2), (-h, 2)], 'y', -2, 2); g_parts = []
    for i, w_ in enumerate(win):
        g = glass.copy(); g.data = glass.data.copy(); col.objects.link(g); boolean(g, [w_], 'INTERSECT'); smooth(g); g_parts.append(g)
    bpy.data.objects.remove(glass)
    extra = []
    for prs, mt in ((lampF, 'lamp'), (lampR, 'tail')):
        for p_ in prs:
            s0 = setmat(shell('l', S, col, .006), M[mt]); boolean(s0, [p_], 'INTERSECT'); smooth(s0); extra.append(s0)
    # black B and C pillars over the glass
    for x in S['pillars']:
        t = top(x)-.06; b = belt(x)
        s0 = setmat(shell('pil', S, col, .004), M['black']); boolean(s0, [P([(x-.035, b), (x+.035, b), (x+.03, t), (x-.03, t)], 'y', -1.3, 1.3)], 'INTERSECT'); boolean(s0, [P([(-3, -W*.55), (3, -W*.55), (3, W*.55), (-3, W*.55)], 'z', 0, 3)]); smooth(s0); extra.append(s0)
    # mirrors
    mx = S['dlo'][6][0]-.16; mz = belt(mx)+.085
    for s in (1, -1):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1)
        for v in bm.verts:
            x, y, z = (abs(c)**.72*(1 if c > 0 else -1) for c in v.co); v.co = (mx + x*.062 - .03*abs(y), s*(W+.012) + y*.10, mz + z*.066)
        o = mesh_obj('mir', bm, col); o.data.materials.append(M['paint']); smooth(o, 60); extra.append(o)
    # plates, blank on purpose
    for s in (1, -1):
        x = s*(h+.004) if s > 0 else -h-.004; z = .43 if s > 0 else .58
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = (x + v.co.x*.018, v.co.y*.50, z + v.co.z*.105)
        o = mesh_obj('plate', bm, col); o.data.materials.append(M['plate']); extra.append(o)
    wh = wheel(R, col, M, 5, 48 if lod == 0 else 28); wheels = []
    for c in S['wb']:
        for s in (1, -1):
            w_ = wh.copy(); w_.data = wh.data.copy(); col.objects.link(w_); w_.location = (c, s*(W-.125), R); w_.rotation_euler = (0, .3*c, 0 if s > 0 else math.pi); wheels.append(w_)
    bpy.data.objects.remove(wh)
    for o in tmp: bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    car = join([body, inner] + g_parts + extra + wheels, kind)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return car

def principled(name, color, rough=.5, metal=0, coat=0, emit=None, spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .03; b.inputs['Specular IOR Level'].default_value = spec
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    return m

def materials(paint=(.02, .03, .05)):
    return dict(paint=principled('paint', paint, .32, .55, 1), glass=principled('glass', (.012, .016, .018), .04, 0, 0, spec=.8), black=principled('black', (.008, .008, .009), .5),
      lamp=principled('lamp', (.30, .32, .34), .06, .85, 1), tail=principled('tail', (.25, .008, .01), .12, 0, 1), tyre=principled('tyre', (.012, .012, .013), .75),
      rim=principled('rim', (.42, .43, .45), .28, 1), disc=principled('disc', (.12, .12, .13), .4, 1), plate=principled('plate', (.72, .73, .72), .4))
