"""The shapes the places are made of: walls, balls, windows, letters. They go into whichever place is being built.

  p = building(Place("kurvi"))

A `role` is one of place.py's, and `mat` a material in look/bryce.json. Angles are in radians and lengths in metres.
"""
import math
import os
import random

import bpy
from mathutils import Vector

import bryce_look as BL

rng = random.Random()
p = None


def building(place, seed):
    """Says which place the shapes below go into. seed settles which windows are lit."""
    global p
    p = place
    rng.seed(seed)
    return place


def lerp(a, b, t):
    return tuple(i + (j - i) * t for i, j in zip(a, b))


def outset(poly, d):
    """Moves every side out by d metres, or in if it's negative."""
    out = []
    for a, b, c in zip(poly[-1:] + poly[:-1], poly, poly[1:] + poly[:1]):
        (ux, uy), (vx, vy) = along(a, b)[0], along(b, c)[0]
        k = d / max(1 + ux * vx + uy * vy, 0.35)
        out.append((b[0] + k * (uy + vy), b[1] - k * (ux + vx)))
    return out


def along(a, b):
    n = math.dist(a, b)
    return ((b[0] - a[0]) / n, (b[1] - a[1]) / n), n


def facing(nx, ny):
    """The turn that points an object's front, its -Y, along (nx, ny)."""
    return math.atan2(nx, -ny)


def prism(role, mat, poly, z0, z1, cap=True, top=None):
    """Walls round a counter-clockwise plan. top is the plan at z1, if it's a different size."""
    n, top = len(poly), top or poly
    p.add(role, mat, [(*q, z0) for q in poly] + [(*q, z1) for q in top],
          [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + ([tuple(range(n, 2 * n))] if cap else []))


def plank(role, mat, x, y, u, v, z0, z1, yaw=0.0, base=False):
    """A box u by v, turned by yaw."""
    c, s = math.cos(yaw), math.sin(yaw)
    poly = [(x + a * c - b * s, y + a * s + b * c) for a, b in ((-u / 2, -v / 2), (u / 2, -v / 2), (u / 2, v / 2), (-u / 2, v / 2))]
    prism(role, mat, poly, z0, z1)
    if base:
        p.add(role, mat, [(*q, z0) for q in poly], [(3, 2, 1, 0)])


def disc_poly(x, y, r, n):
    return [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def cylinder(role, mat, x, y, r, z0, z1, n=24, r1=None):
    low, high = disc_poly(x, y, r, n), disc_poly(x, y, r if r1 is None else r1, n)
    p.add(role, mat, [(*q, z0) for q in low] + [(*q, z1) for q in high],
          [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], smooth=True)
    p.add(role, mat, [(*q, z1) for q in high], [tuple(range(n))])


def ball(role, mat, x, y, z, r, squash=1.0, n=26):
    rows = n // 2
    verts = [(x + r * math.sin(math.pi * i / rows) * math.cos(2 * math.pi * j / n),
              y + r * math.sin(math.pi * i / rows) * math.sin(2 * math.pi * j / n),
              z + r * squash * math.cos(math.pi * i / rows)) for i in range(rows + 1) for j in range(n)]
    p.add(role, mat, verts, [(i * n + j, i * n + n + j, i * n + n + (j + 1) % n, i * n + (j + 1) % n)
                             for i in range(rows) for j in range(n)], smooth=True)


def lathe(role, mat, x, y, profile, n=72):
    """Spins a profile of (radius, height) round an upright axis. Going up it faces out."""
    verts = [(x + r * math.cos(2 * math.pi * j / n), y + r * math.sin(2 * math.pi * j / n), z) for r, z in profile for j in range(n)]
    p.add(role, mat, verts, [(i * n + j, i * n + (j + 1) % n, i * n + n + (j + 1) % n, i * n + n + j)
                             for i in range(len(profile) - 1) for j in range(n)], smooth=True)


def rod(role, mat, a, b, r):
    """A thin square bar between two points."""
    a, b = Vector(a), Vector(b)
    way = (b - a).normalized()
    u = way.cross(Vector((0, 0, 1)) if abs(way.z) < 0.9 else Vector((1, 0, 0))).normalized() * r
    v = way.cross(u).normalized() * r
    ring = (u + v, v - u, -u - v, u - v)
    p.add(role, mat, [tuple(a + q) for q in ring] + [tuple(b + q) for q in ring],
          [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(3, 2, 1, 0), (4, 5, 6, 7)])


def cloth(role, mat, verts, faces):
    """Seen from both sides. The export drops a face that shares all its corners with another, so each side has its own."""
    p.add(role, mat, verts, faces)
    p.add(role, mat, verts, [tuple(f)[::-1] for f in faces])


def lettering(text, mat, x, y, z, size, yaw, role="decor"):
    """Text standing up, read from its front. z is the baseline; x and y its middle."""
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.align_x, curve.resolution_u = text, size, "CENTER", 3
    o = bpy.data.objects.new("text", curve)
    p.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    c, s = math.cos(yaw), math.sin(yaw)
    p.add(role, mat, [(x + v.co.x * c, y + v.co.x * s, z + v.co.y) for v in me.vertices],
          [tuple(f.vertices) for f in me.polygons])
    bpy.data.objects.remove(o)


def on_wall(a, b):
    """A function from u along a wall, z up and d out of it, to the scene."""
    (ux, uy), _ = along(a, b)
    return lambda u, z, d: (a[0] + ux * u + uy * d, a[1] + uy * u - ux * d, z)


def panel(at, mat, u0, u1, z0, z1, d, deep=0.0, role="decor"):
    """A sheet on a wall, d out from it, with sides if it's deep."""
    v = [at(u0, z0, d), at(u1, z0, d), at(u1, z1, d), at(u0, z1, d)]
    f = [(0, 1, 2, 3)]
    if deep:
        v += [at(u0, z0, d - deep), at(u1, z0, d - deep), at(u1, z1, d - deep), at(u0, z1, d - deep)]
        f += [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)]
    p.add(role, mat, v, f)


def pane():
    """About one in ten is lit, mostly butter yellow."""
    lit = rng.random()
    return "lampLight" if lit < 0.08 else "greenLight" if lit < 0.1 else "windowGlass"


def window(at, u, z, w, h, frame="windowFrame", cross=0.0, role="decor"):
    """u is its middle and z its sill. cross is where the bar sits, as a share of its height from the top."""
    if frame:
        panel(at, frame, u - w / 2 - 0.07, u + w / 2 + 0.07, z - 0.07, z + h + 0.07, 0.06, 0.06, role)
    mat, bar = pane(), 0.035
    for u0, u1 in ((u - w / 2, u - bar), (u + bar, u + w / 2)):
        if cross:
            panel(at, mat, u0, u1, z, z + h * (1 - cross) - bar, 0.08, role=role)
            panel(at, mat, u0, u1, z + h * (1 - cross) + bar, z + h, 0.08, role=role)
        else:
            panel(at, mat, u0, u1, z, z + h, 0.08, role=role)


def arch(at, u, z, w, h):
    """A round-headed window."""
    rim = lambda r: [(u - r, z), (u + r, z)] + [(u + r * math.cos(i * math.pi / 12), z + h - w / 2 + r * math.sin(i * math.pi / 12)) for i in range(13)]
    for mat, r, d in (("whitePlaster", w / 2 + 0.12, 0.05), (pane(), w / 2, 0.08)):
        pts = rim(r)
        p.add("decor", mat, [at(a, b, d) for a, b in pts], [tuple(range(len(pts)))])
    panel(at, "whitePlaster", u - 0.04, u + 0.04, z, z + h, 0.1)
    panel(at, "whitePlaster", u - w / 2, u + w / 2, z + h - w / 2 - 0.04, z + h - w / 2 + 0.04, 0.1)


def bays(n, bay, margin=0.8):
    count = max(int((n - 2 * margin) / bay), 1)
    return [(i + 0.5) * n / count for i in range(count)]


ANTON = os.path.join(BL.ROOT, "blender", "fonts", "Anton-Regular.ttf")
# What WordArt could do to a line of text. u runs from -1 to 1 along it, and v from 0 to 1 up it.
WARPS = {"wave": lambda u, v: v + 0.2 * math.sin(math.pi * u), "arch": lambda u, v: v + 0.5 * (1 - u * u) - 0.1,
         "slant": lambda u, v: v * (0.95 + 0.4 * u)}


def wordart(text, face, side, x, y, yaw, size, warp, role="decor", foot=0.35):
    """Fat letters you could walk round, their fronts a gradient."""
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.align_x, curve.resolution_u, curve.font = text, size, "CENTER", 4, bpy.data.fonts.load(ANTON, check_existing=True)
    curve.extrude, curve.space_character = 0.2 * size, 1.06
    o = bpy.data.objects.new("text", curve)
    p.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    half, high = max(abs(v.co.x) for v in me.vertices), max(v.co.y for v in me.vertices)
    c, s = math.cos(yaw), math.sin(yaw)
    verts = [(x + v.co.x * c + v.co.z * s, y + v.co.x * s - v.co.z * c, foot + high * WARPS[warp](v.co.x / half, v.co.y / high)) for v in me.vertices]
    for mat, flat_side in ((face, True), (side, False)):
        p.add(role, mat, verts, [tuple(q.vertices) for q in me.polygons if (abs(q.normal.z) > 0.5) == flat_side])
    print(f"{text}: {2 * half:.1f} m wide, {min(v[2] for v in verts):.2f} to {max(v[2] for v in verts):.2f} m up")
    bpy.data.objects.remove(o)
