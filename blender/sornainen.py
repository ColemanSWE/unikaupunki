"""Sörnäinen as a dream of itself: the square over the metro station, with the city taken away.

  npm run city      (once: downloads the building outlines this starts from)
  blender -b --python-exit-code 1 --python blender/sornainen.py -- [--samples 64] [--only glb,refs] [--save]

What's left is what someone would remember, and each thing does one impossible thing (CONCEPT.md):
  the square      its triangle is a polished floor, flush with a sea that has no far side
  yellow house    Kinaporinkatu 1. Its floors come apart as the disc rises, so opening the filter opens the house
  the metro       runs under the glass along its real line, comes up out of the sea, and flies the Curve, which is
                  what people call this corner, back round to where it started
  the station     its roof has nothing under it. Its stairs lead somewhere else, and so does the house's passage
  air pipes       four real ones, grown into organ pipes, each holding up a ball
  balconies       Hämeentie 54's. The building has gone
  Hämeentie 52    the tower, twice its height, with its roof hovering
  street lamps    hung from the sky
  the cup         porcelain, from the score in docs/scene-studies.md, on the horizon
  Z-market        Helsinginkatu 1, the low white supermarket. It's asleep: its roof breathes and its trolleys drift off
  Vaasankatu      the bar street. Only its fronts are left, thin as card, and they've had a few
  Helsinginkatu   a polished road out of the square. Its zebra crossing doesn't stop at the kerb, the sports hall's pool
                  stands on its end without spilling, and the amusement park's wheel turns waist-deep in the sea
  Hämeentie       meets it at the Curve. One way there's an office block hung upside down, so that it's the right way up
                  in the water, and a tall house that bowed right over the road. The other way, tram stops that waited
                  so long they grew legs
  street names    WordArt, 1997, left standing at the kerbs. Set in Anton (blender/fonts), which is free

The outlines of the house, the tower and the market are the city's, and so is the line of the track. Heights were
measured on the city's 2017 mesh before they were stretched.

Axes: X runs along Helsinginkatu toward Kulosaari and Y toward Vaasankatu, with the origin in the middle of the
square. Z 0 is the floor, the glass and the sea.
"""
import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bryce_look as BL  # noqa: E402
from place import DEPTH, DOOR_H, FRAME, LAP, Place  # noqa: E402

DATA = os.path.join(BL.ROOT, "blender", "data", "sornainen")
ORIGIN, TURN = (25497822, 6675005), math.radians(4.9)
rng = random.Random(1984)   # the year the station opened

p = Place("kurvi")


# ---- plan geometry ---------------------------------------------------------------------------
def here(e, n):
    """City coordinates to the scene's."""
    c, s = math.cos(TURN), math.sin(TURN)
    e, n = e - ORIGIN[0], n - ORIGIN[1]
    return e * c + n * s, n * c - e * s


def lerp(a, b, t):
    return tuple(i + (j - i) * t for i, j in zip(a, b))


def area(poly):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1])) / 2


def simplify(ring, eps):
    """Drops bumps smaller than eps metres, and runs counter-clockwise."""
    def part(pts):
        a, b = pts[0], pts[-1]
        n = math.dist(a, b)
        off = [abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / n if n > 1e-6 else math.dist(q, a) for q in pts]
        i = max(range(len(pts)), key=off.__getitem__)
        return part(pts[:i + 1])[:-1] + part(pts[i:]) if off[i] > eps else [a, b]
    far = max(range(len(ring)), key=lambda i: math.dist(ring[i], ring[0]))
    out = part(ring[:far + 1])[:-1] + part(ring[far:] + ring[:1])[:-1]
    return out if area(out) > 0 else out[::-1]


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


def inside(points, ring):
    """Which of many points are in a ring."""
    x, y = points[:, 0], points[:, 1]
    hit = np.zeros(len(points), bool)
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if ay != by:
            hit ^= ((ay > y) != (by > y)) & (x < (bx - ax) * (y - ay) / (by - ay) + ax)
    return hit


def from_line(x, y, a, b):
    (ux, uy), n = along(a, b)
    t = min(max((x - a[0]) * ux + (y - a[1]) * uy, 0), n)
    return math.hypot(x - a[0] - ux * t, y - a[1] - uy * t)


def facing(nx, ny):
    """The turn that points an object's front, its -Y, along (nx, ny)."""
    return math.atan2(nx, -ny)


# ---- parts -----------------------------------------------------------------------------------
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


# ---- where things are ------------------------------------------------------------------------
# The line of the real track, from Helsinginkatu up under the yellow house.
TRACK = along(here(25497790, 6674975.7), here(25497889, 6675097.8))[0]
TRACK_YAW = math.atan2(TRACK[1], TRACK[0])
GLASS_A, GLASS_LEN, GLASS_HALF = (-22.5, -14.2), 52.2, 2.1
TRENCH = 14.0                # how far the cutting goes on past either end of the glass
CANOPY = (-8.1, 7.9, -11.5, -5.3)
WELL_Y, WELL_X, STEPS, RISE, TREAD = (-9.95, -6.85), -5.5, 20, 0.17, 0.3
DOOR_X = WELL_X + STEPS * TREAD + 1.4
WELL_END = DOOR_X + 1.6
DEEP = -STEPS * RISE
DISC = (-11.4, 15.3)         # the first thing you meet
SQUARE = [(-38, -17), (34, -17), (34, 6), (11, 50), (-16, 50)]
VAASA, VAASA_END, VAASA_HALF = (-15.0, 42.6), (-80.0, 56.6), 4.6   # the part of Vaasankatu you can walk, down its middle
ROAD_HALF = 6.6
# The trams' two lines, which the roads follow: Helsinginkatu, and Hämeentie from Hakaniemi up past the Curve.
HELSINGINKATU = [(-900, -120), (-330, -44), (-140, -27), (-40, -23.5), (10, -24), (34, -30), (44, -41), (47.4, -53), (47.1, -64)]   # and into the other
HAMEENTIE = [(-30, -900), (14, -330), (34, -160), (42, -92), (51, -58), (70, -37), (98, -20), (128, 0), (170, 46), (330, 300), (640, 820)]
BAY = GLASS_LEN / 20         # the glass is in 20 bays, number 1 at the street
PANES = (19, 16, 13, 11)     # the ones that open, in the train's direction


def on_track(u, v=0.0):
    """u metres along the glass from its street end, v to the left of it."""
    return GLASS_A[0] + TRACK[0] * u - TRACK[1] * v, GLASS_A[1] + TRACK[1] * u + TRACK[0] * v


def track_box(u0, u1, v0, v1):
    return [on_track(u0, v0), on_track(u1, v0), on_track(u1, v1), on_track(u0, v1)]


def on_vaasa(s, v=0.0):
    """s metres down Vaasankatu from the square, v to the left, which is south."""
    (ex, ey), _ = along(VAASA, VAASA_END)
    return VAASA[0] + ex * s - ey * v, VAASA[1] + ey * s + ex * v


with open(os.path.join(DATA, "buildings.json"), encoding="utf-8") as fh:
    footprints = {f["properties"]["id"]: simplify([here(*q[:2]) for q in f["geometry"]["coordinates"][0][:-1]], 1.2)
                  for f in json.load(fh)["features"] if f["properties"]["id"] in (742527, 741943, 743327)}


def smooth_line(pts, step=3.5):
    """Through the points without a corner, evenly spaced. Catmull-Rom."""
    pts = np.array([2 * np.array(pts[0]) - pts[1], *pts, 2 * np.array(pts[-1]) - pts[-2]], float)
    t = np.linspace(0, 1, 60, endpoint=False)[:, None]
    fine = np.concatenate([0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)
                           for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:])])
    at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    want = np.arange(0, at[-1], step)
    return np.stack([np.interp(want, at, fine[:, k]) for k in (0, 1)], 1)


def leftward(pts):
    """The unit vector to the left of a level line, at each of its points."""
    way = np.gradient(pts, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    return np.stack([-way[:, 1], way[:, 0]], 1)


# ---- the sea, the floor and the glass --------------------------------------------------------
# One level, so one reflection serves all three.
glass = track_box(0, GLASS_LEN, -GLASS_HALF, GLASS_HALF)
well = [(WELL_X, WELL_Y[0]), (WELL_END, WELL_Y[0]), (WELL_END, WELL_Y[1]), (WELL_X, WELL_Y[1])]
street = [on_vaasa(0, -VAASA_HALF), on_vaasa(0, VAASA_HALF), on_vaasa(math.dist(VAASA, VAASA_END), VAASA_HALF),
          on_vaasa(math.dist(VAASA, VAASA_END), -VAASA_HALF)]
# The stretches of the two roads you can walk, and the pavement between the first of them and the square.
ham_line = smooth_line(HAMEENTIE)
merge = [tuple(ham_line[np.argmin(abs(ham_line[:, 1] - y) + abs(ham_line[:, 0] - 48))]) for y in (-74, -84, -95)]
hel_line = smooth_line(HELSINGINKATU + merge)
hel_walk = hel_line[(hel_line[:, 0] > -118) & (hel_line[:, 1] > -66)]
ham_walk = ham_line[(ham_line[:, 1] > -146) & (ham_line[:, 0] < 128) & (ham_line[:, 1] < 4)]
hel, ham = ([tuple(q) for q in np.concatenate([w - leftward(w) * ROAD_HALF, (w + leftward(w) * ROAD_HALF)[::-1]])] for w in (hel_walk, ham_walk))
apron = [(-38, -23), (34, -23), (34, -16.9), (-38, -16.9)]
far = [(-3000, -3000), (3000, -3000), (3000, 3000), (-3000, 3000)]
points, edges = [], []
for ring in (far, SQUARE, street, hel, ham, apron, glass, well):
    edges += [(len(points) + i, len(points) + (i + 1) % len(ring)) for i in range(len(ring))]
    points += ring
flat, _, tris, *_ = delaunay_2d_cdt([Vector(q) for q in points], edges, [], 0, 1e-3)
middles = np.array([[sum(flat[i][k] for i in t) / 3 for k in (0, 1)] for t in tris])
on_road = inside(middles, hel) | inside(middles, ham) | inside(middles, apron)
on_floor, on_glass = inside(middles, SQUARE) | inside(middles, street), inside(middles, glass)
for name, mat, hit, walk in (("sea", "water", ~on_floor & ~on_glass & ~on_road, False),
                             ("road", "tarmac", on_road & ~on_floor, True),
                             ("floor", "squareStone", on_floor & ~on_glass & ~inside(middles, well), True),
                             ("glass", "pavingGlass", on_glass, True)):
    p.sheet(name, mat, [(*v, 0.0) for v in flat], [tris[i] for i in np.flatnonzero(hit)], walk)

TRACK_FLOOR = -4.2
for i in range(21):
    plank("decor", "steel", *on_track(GLASS_LEN * i / 20), 0.09, 2 * GLASS_HALF, -0.12, 0.012, yaw=TRACK_YAW)
for v in (-GLASS_HALF, GLASS_HALF):
    plank("decor", "steel", *on_track(GLASS_LEN / 2, v), GLASS_LEN, 0.16, -0.12, 0.012, yaw=TRACK_YAW)
    plank("decor", "bottleGreen", *on_track(GLASS_LEN / 2, v * 0.945), GLASS_LEN, 0.07, -0.06, 0.008, yaw=TRACK_YAW)   # the cut edge
    a, b = on_track(-TRENCH, v), on_track(GLASS_LEN + TRENCH, v)
    side = on_wall(*((a, b) if v > 0 else (b, a)))   # facing in
    panel(side, "darkGranite", 0, GLASS_LEN + 2 * TRENCH, TRACK_FLOOR, -0.02, 0)
    for k in range(int((GLASS_LEN + 2 * TRENCH) / 3)):
        panel(side, "coldLight", 3 * k + 0.4, 3 * k + 1.9, -1.15, -1.05, 0.03)
p.add("decor", "darkMetal", [(*q, TRACK_FLOOR) for q in track_box(-TRENCH, GLASS_LEN + TRENCH, -GLASS_HALF, GLASS_HALF)], [(0, 1, 2, 3)])
for u in (-TRENCH, GLASS_LEN + TRENCH):   # the train comes through these walls; nobody is near enough to mind
    a, b = on_track(u, GLASS_HALF), on_track(u, -GLASS_HALF)
    for face in ((0, 1, 2, 3), (3, 2, 1, 0)):   # one at a time: the export drops a face that has another's corners
        p.add("decor", "darkMetal", [(*a, TRACK_FLOOR), (*b, TRACK_FLOOR), (*b, -0.02), (*a, -0.02)], [face])
for u0, u1 in ((-TRENCH, 0), (GLASS_LEN, GLASS_LEN + TRENCH)):
    p.add("decor", "darkMetal", [(*q, -0.02) for q in track_box(u0, u1, -GLASS_HALF, GLASS_HALF)], [(3, 2, 1, 0)])

# The four panes that open lie just under the glass, so their white rims show where they are. They're hinged along the
# side nearer the station, and lift the edge you arrive at.
for number, bay in enumerate(PANES):
    w, d = BAY - 0.16, 2 * GLASS_HALF - 0.24
    m = p.pane(number, (*on_track((bay - 0.5) * BAY, -d / 2), -0.02), TRACK_YAW, w, d)
    plank(m, "pavingGlass", 0, d / 2, w, d, -0.05, -0.03, base=True)
    for u in (-w / 2 + 0.05, w / 2 - 0.05):
        plank(m, "signWhite", u, d / 2, 0.1, d, -0.08, 0, base=True)
    plank(m, "signWhite", 0, d - 0.07, w, 0.14, -0.12, 0, base=True)
    plank(m, "bottleGreen", 0, d - 0.19, w - 0.2, 0.1, -0.08, 0, base=True)
    plank(m, "steel", 0, 0.04, w, 0.08, -0.08, 0, base=True)


# ---- the Curve -------------------------------------------------------------------------------
RAIL = TRACK_FLOOR + 0.14
knots = [(*on_track(u), RAIL) for u in (95, 80, 65, 50, 35, 20, 5, -10, -26)] + [
    (*on_track(-37), -2.8), (-58, -68, 9), (-38, -94, 25), (14, -108, 44), (68, -98, 54), (106, -60, 46), (118, -10, 27),
    (119, 38, 21), (110, 82, 13), (84, 104, 3), (60, 90, -2.8)]


def spline(pts, step=1.5):
    """A smooth closed line through the points, as points a fixed distance apart, and its length."""
    pts = np.array(pts, float)
    gap = np.linalg.norm(np.roll(pts, -1, 0) - pts, axis=1)
    back = np.roll(gap, 1)[:, None]
    slope = (np.roll(pts, -1, 0) - pts) / gap[:, None]
    lean = (np.roll(slope, 1, 0) * gap[:, None] + slope * back) / (gap[:, None] + back)
    fine = []
    for i, n in enumerate(gap):
        j, t = (i + 1) % len(pts), np.linspace(0, 1, 200, endpoint=False)[:, None]
        fine.append((2 * t**3 - 3 * t**2 + 1) * pts[i] + (t**3 - 2 * t**2 + t) * n * lean[i]
                    + (3 * t**2 - 2 * t**3) * pts[j] + (t**3 - t**2) * n * lean[j])
    fine = np.concatenate(fine + [pts[:1]])
    at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(fine, axis=0), axis=1))])
    want = np.linspace(0, at[-1], int(at[-1] / step), endpoint=False)
    return np.stack([np.interp(want, at, fine[:, k]) for k in range(3)], 1), at[-1]


line, around = spline(knots)
CARS, CAR, GAP = 9, 15.1, 0.56
# Under the glass it keeps to one speed, a bay each half beat, so its front window crosses the four panes in a 3+3+2
# rhythm. A carriage is three beats long, so the next ones play it again as a round. Everywhere else it makes up the time.
# FIRST and the rhythm are the same as PANES in src/audio/score.ts; src/scene/place.test.ts checks the two agree.
FIRST, SLOW = 4.0, 2 * BAY
assert abs(CAR + GAP - 3 * SLOW) < 0.01
metres = np.linspace(0, around, len(line) + 1)
on_glass_at = lambda u: float(np.interp(-u, [-((q[0] - GLASS_A[0]) * TRACK[0] + (q[1] - GLASS_A[1]) * TRACK[1]) for q in line[:90]], metres[:90]))
slow_from, slow_to = on_glass_at(PANES[0] * BAY), on_glass_at(0) + 8
ease = lambda x: (1 - np.cos(np.pi * np.clip(x, 0, 1))) / 2
hurry = ease((slow_from - metres) / 45) + ease((metres - slow_to) / 70) * ease((around + slow_from - metres) / 45)


def lap(top):
    """When the front gets to each point, in beats, if it goes this many metres a beat at its fastest."""
    rate = SLOW + (top - SLOW) * np.clip(hurry, 0, 1)
    return np.concatenate([[0], np.cumsum(np.diff(metres) / ((rate[1:] + rate[:-1]) / 2))])


low, high = SLOW, 200.0
for _ in range(60):
    low, high = ((low + high) / 2, high) if lap((low + high) / 2)[-1] > LAP else (low, (low + high) / 2)
clock = lap(high)
first = float(np.interp(on_glass_at((PANES[0] - 0.5) * BAY), metres, clock))
pace = np.interp(np.linspace(0, LAP, 4 * LAP + 1) - FIRST + first, np.concatenate([clock[:-1] - LAP, clock[:-1], clock + LAP]),
                 np.concatenate([metres[:-1] - around, metres[:-1], metres + around])) / around
print(f"the Curve: {around:.0f} m, {high:.0f} m a beat at its fastest")

n = len(line)
ahead = np.roll(line, -1, 0) - np.roll(line, 1, 0)
left = np.stack([-ahead[:, 1], ahead[:, 0], 0 * ahead[:, 0]], 1)
left /= np.linalg.norm(left, axis=1)[:, None]
airborne = [i for i in range(n) if line[i, 2] > RAIL + 0.3]
for v in (-0.72, 0.72):
    ring = [tuple(q) for i in range(n) for q in (line[i] + left[i] * (v - 0.11), line[i] + left[i] * (v + 0.11),
                                                line[i] + left[i] * (v + 0.11) - (0, 0, 0.3), line[i] + left[i] * (v - 0.11) - (0, 0, 0.3))]
    p.add("decor", "railWhite", ring, [(4 * i + k, 4 * ((i + 1) % n) + k, 4 * ((i + 1) % n) + (k + 1) % 4, 4 * i + (k + 1) % 4)
                                       for i in airborne for k in range(4)])
    plank("decor", "steel", *on_track(GLASS_LEN / 2, v), GLASS_LEN + 2 * TRENCH, 0.1, TRACK_FLOOR, RAIL, yaw=TRACK_YAW)
for i in airborne[::2]:
    yaw = math.atan2(ahead[i][1], ahead[i][0])
    plank("decor", "railWhite", *line[i][:2], 0.34, 2.5, line[i][2] - 0.45, line[i][2] - 0.28, yaw=yaw, base=True)

# Nine cars, each modelled round its own middle with its front toward +X.
SECTION = [(-1.6, 0.25), (1.6, 0.25), (1.65, 3.1), (1.3, 3.72), (0.7, 3.84), (-0.7, 3.84), (-1.3, 3.72), (-1.65, 3.1)]
p.train(line.tolist(), pace.tolist(), CAR, GAP)
k = len(SECTION)
for car in range(CARS):
    role = f"train:{car}"
    nose, tail = 0.9 * (car == 0), 0.9 * (car == CARS - 1)
    cuts = [(-CAR / 2, 0.88 if tail else 1), (-CAR / 2 + max(tail, 0.01), 1), (CAR / 2 - max(nose, 0.01), 1), (CAR / 2, 0.88 if nose else 1)]
    p.add(role, "trainOrange", [(x, v * narrow, z) for x, narrow in cuts for v, z in SECTION],
          [(r * k + i, r * k + (i + 1) % k, r * k + k + (i + 1) % k, r * k + k + i)[::-1] for r in range(3) for i in range(k)]
          + [tuple(range(k)), tuple(range(3 * k, 4 * k))[::-1]])
    for i in range(3):
        plank(role, "greyRoof", -4.2 + i * 4.2, 0, 2.2, 0.9, 3.84, 3.87)
    for v in (-0.95, 0.95):
        plank(role, "signWhite", 0, v, CAR - 2.4, 0.07, 3.74, 3.83)
    for side in (-1, 1):
        for i in range(4):
            plank(role, "windowGlass", -4.2 + i * 2.8, side * 1.6, 1.5, 0.12, 1.8, 2.75, base=True)
    for at_end, x in ((nose, CAR / 2), (tail, -CAR / 2)):
        if at_end:
            plank(role, "windowGlass", x, 0, 0.1, 2.2, 1.7, 2.9, base=True)
            for v in (-1.0, 1.0):
                plank(role, "coldLight", x, v, 0.14, 0.35, 0.8, 1.1, base=True)


# ---- the yellow house ------------------------------------------------------------------------
yellow = footprints[742527]
to_square = min(yellow, key=lambda q: math.dist(q, (9.3, 30.4))), min(yellow, key=lambda q: math.dist(q, (25.7, 7.9)))
BAYS = [(10.5, 30.2), (21.4, 13.8), (13.3, 44.0)]    # the bay windows, hung on the walls
whole = [tuple(range(len(yellow)))]

prism("static", "ochrePlaster", yellow, -1, 5.0)
prism("static", "darkGranite", outset(yellow, 0.1), -1, 1.6, cap=False)
prism("static", "whitePlaster", outset(yellow, 0.16), 4.75, 5.0)
# Each storey lifts off the one below: its floor and ceiling, and how far it rises as the disc goes all the way up.
STOREYS = [p.mover("first", rise=1.7), p.mover("second", rise=3.9), p.mover("third", rise=6.6), p.mover("fourth", rise=9.8)]
LEVELS = [(5.0, 9.0), (9.0, 12.3), (12.3, 15.9), (15.9, 19.8)]
for storey, (z0, z1) in zip(STOREYS, LEVELS):
    top = storey == STOREYS[-1]
    prism(storey, "whitePlaster" if top else "ochrePlaster", yellow, z0, z1)
    p.add(storey, "innerLight", [(*q, z0) for q in yellow], [whole[0][::-1]])   # lit from inside
    if not top:
        prism(storey, "whitePlaster", outset(yellow, 0.14), z1 - 0.22, z1)
lid = p.mover("roof", rise=14.0)
prism(lid, "redRoof", outset(yellow, 0.6), 19.8, 20.1)
p.add(lid, "innerLight", [(*q, 19.8) for q in outset(yellow, 0.6)], [whole[0][::-1]])
prism(lid, "redRoof", outset(yellow, 0.6), 20.1, 24.2, top=outset(yellow, -2.6))
for x, y in ((14, 33), (19, 25.5), (24.5, 18), (20, 44), (28, 52)):
    plank(lid, "redRoof", x, y, 1.5, 0.8, 20, 26.6, yaw=facing(-0.8, -0.6))

for c, d in zip(yellow, yellow[1:] + yellow[:1]):
    (ux, uy), length = along(c, d)
    if length < 2.4:
        continue
    at = on_wall(c, d)
    hung = [(q[0] - c[0]) * ux + (q[1] - c[1]) * uy for q in BAYS if from_line(*q, c, d) < 1.6]
    gate_u = length - 2.6 if (c, d) == to_square else None
    for u in bays(length, 3.0):
        if gate_u is None or abs(u - gate_u) > 2.4:
            arch(at, u, 2.3, 1.25, 2.0)
        if any(abs(u - v) < 2.9 for v in hung):
            continue
        for storey, z, h in zip(STOREYS, (5.9, 9.6, 12.9, 16.9), (2.0, 2.0, 2.0, 1.9)):
            window(at, u, z, 1.35, h, frame=None if z > 16 else "whitePlaster", cross=0.33, role=storey)
    for u in hung:
        plan = [at(u + v, 0, d_out)[:2] for v, d_out in ((-2.3, 0), (-1.4, 1.15), (1.4, 1.15), (2.3, 0))]
        for storey, (z0, z1), z in zip(STOREYS, LEVELS, (6.0, 9.6, 12.9)):
            prism(storey, "whitePlaster" if z > 12 else "ochrePlaster", plan, z0, z1 - (0.3 if z > 12 else 0))
            p.add(storey, "innerLight", [(*q, z0) for q in plan], [(3, 2, 1, 0)])
            for a, b in zip(plan, plan[1:]):
                wide = math.dist(a, b)
                for v in ([wide / 2] if wide < 2 else [wide * 0.27, wide * 0.73]):
                    window(on_wall(a, b), v, z, 0.75, 2.0, cross=0.33, role=storey)
        prism(STOREYS[3], "redRoof", outset(plan, 0.2), 15.9, 17.0, top=[lerp(q, at(u, 0, 0), 0.7)[:2] for q in plan])
    if gate_u:
        # The courtyard passage. The frame stands against the wall, so the wall is out of the way of whoever steps in.
        p.portal("arch", *at(gate_u, 0, DEPTH / 2 + 0.12)[:2], 0.0, facing(uy, -ux))


# ---- what's left of Hämeentie ----------------------------------------------------------------
# Number 54's two stacks of balconies, each with its door, breathing one after another.
ochre = footprints[741943]
front = min(range(len(ochre)), key=lambda i: math.dist(ochre[i], (25.7, 7.9)))
ochre_wall = ochre[front], ochre[(front + 1) % len(ochre)]
(ux, uy), _ = along(*ochre_wall)
at = on_wall(*ochre_wall)
for stack, u in enumerate((7.2, 18.8)):
    for i in range(7):
        z = 3.4 + 3.1 * i + 1.4 * stack
        m = p.mover(f"balcony{stack}{i}", pivot=(*at(u, 0, 0.6)[:2], z), bob=0.28, every=8, phase=(i + 3 * stack) / 7)
        yaw = facing(uy, -ux)
        plank(m, "whitePlaster", *at(u, 0, 0.65)[:2], 4.4, 1.3, z, z + 0.14, yaw=yaw, base=True)
        plank(m, "whitePlaster", *at(u, 0, 1.25)[:2], 4.4, 0.1, z, z + 1.1, yaw=yaw)
        for side in (-2.15, 2.15):
            plank(m, "whitePlaster", *at(u + side, 0, 0.65)[:2], 0.1, 1.3, z, z + 1.1, yaw=yaw)
        plank(m, "windowFrame", *at(u, 0, 0.05)[:2], 1.9, 0.12, z, z + 2.5, yaw=yaw, base=True)
        panel(at, "lampLight" if (i + stack) % 3 == 0 else "windowGlass", u - 0.8, u + 0.8, z + 0.25, z + 2.35, 0.14, role=m)

# Number 52: the tower, standing in the sea.
tower = simplify([here(*q) for q in ((25497840.6, 6674960.2), (25497843.2, 6674953.5), (25497860.8, 6674963.3), (25497856.7, 6674970.6))], 0.1)
TALL = 62.0
prism("static", "creamPlaster", tower, -1, TALL)
for c, d in zip(tower, tower[1:] + tower[:1]):
    at, length = on_wall(c, d), math.dist(c, d)
    for floor in range(17):
        for u in bays(length, 3.0):
            window(at, u, 2.6 + floor * 3.3, 1.3, 1.7)
    for u in bays(length, 1.9):
        window(at, u, TALL - 3.0, 1.1, 1.6)
hat = p.mover("hat", pivot=(sum(q[0] for q in tower) / 4, sum(q[1] for q in tower) / 4, TALL + 2.6), bob=0.7, every=16)
prism(hat, "greyRoof", outset(tower, 1.6), TALL + 2.6, TALL + 3.5)
p.add(hat, "innerLight", [(*q, TALL + 2.6) for q in outset(tower, 1.6)], [(3, 2, 1, 0)])


# ---- the station -----------------------------------------------------------------------------
x0, x1, y0, y1 = CANOPY
for i in range(STEPS - 1):
    plank("static", "greyGranite", WELL_X + (i + 0.5) * TREAD, sum(WELL_Y) / 2, TREAD, WELL_Y[1] - WELL_Y[0], DEEP - 0.1, -(i + 1) * RISE)
plank("static", "greyGranite", (WELL_X + WELL_END) / 2, sum(WELL_Y) / 2, WELL_END - WELL_X, WELL_Y[1] - WELL_Y[0], DEEP - 0.6, DEEP)
for y, side in ((WELL_Y[0] + 0.03, 1), (WELL_Y[1] - 0.03, -1)):   # the platform's yellow panels and red band, brought up to the stairs
    a, b = ((WELL_END, y), (WELL_X, y)) if side > 0 else ((WELL_X, y), (WELL_END, y))
    p.add("static", "metroYellow", [(*a, DEEP), (*b, DEEP), (*b, 0), (*a, 0)], [(0, 1, 2, 3)])
    inward = on_wall(b, a)
    panel(inward, "signWhite", 0, WELL_END - WELL_X, -0.72, -0.46, 0.02)
    panel(inward, "signRed", 0, WELL_END - WELL_X, -0.46, -0.02, 0.02)
plank("static", "metroYellow", WELL_END - 0.1, sum(WELL_Y) / 2, 0.2, WELL_Y[1] - WELL_Y[0], DEEP, 0)
open_to = DOOR_X - DEPTH / 2
plank("static", "greyGranite", (open_to + WELL_END) / 2, sum(WELL_Y) / 2, WELL_END - open_to, WELL_Y[1] - WELL_Y[0], DEEP + DOOR_H + FRAME, 0.0, base=True)
p.portal("stairs", DOOR_X, sum(WELL_Y) / 2, DEEP, -math.pi / 2)
for y in (WELL_Y[0] - 0.08, WELL_Y[1] + 0.08):
    plank("static", "chromeWall", (WELL_X + WELL_END) / 2, y, WELL_END - WELL_X + 0.3, 0.14, 0, 1.0)
plank("static", "chromeWall", WELL_END + 0.08, sum(WELL_Y) / 2, 0.14, WELL_Y[1] - WELL_Y[0] + 0.3, 0, 1.0)

# The roof, at its real height over its real place.
plank("decor", "darkMetal", (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0 + 0.6, y1 - y0 + 0.5, 3.55, 3.85, base=True)
for i in range(5):
    plank("decor", "coldLight", x0 + 1.6 + i * 3.2, (y0 + y1) / 2, 0.2, 4.8, 3.48, 3.54, base=True)
for x, y, wide, nx, ny in ((x0, (y0 + y1) / 2, y1 - y0, -1, 0), (x1, (y0 + y1) / 2, y1 - y0, 1, 0),
                           ((x0 + x1) / 2, y0, x1 - x0, 0, -1), ((x0 + x1) / 2, y1, x1 - x0, 0, 1)):
    yaw = facing(nx, ny)
    plank("decor", "signRed", x, y, wide + 0.16, 0.16, 3.13, 3.55, yaw=yaw, base=True)
    plank("decor", "signWhite", x, y, wide + 0.16, 0.16, 2.85, 3.13, yaw=yaw, base=True)
    lettering("Sörnäinen  Sörnäs", "signWhite", x + nx * 0.1, y + ny * 0.1, 3.24, 0.3, yaw)

# The M has come off its pole, and grown.
mx, my, size, mz = x0 - 0.6, y1 + 1.4, 2.6, 7.4
cylinder("static", "chromeWall", mx, my, 0.1, -0.2, 5.0, n=16)
m = p.mover("M", pivot=(mx, my, mz), bob=0.2, every=32, spin=1)
plank(m, "signRed", mx, my, size, size, mz - size / 2, mz + size / 2, base=True)
LETTER = [(0.17, 0), (0.3, 0), (0.3, 0.46), (0.45, 0), (0.55, 0), (0.7, 0.46), (0.7, 0), (0.83, 0), (0.83, 0.68), (0.64, 0.68), (0.5, 0.24), (0.36, 0.68), (0.17, 0.68)]
h = size / 2
corners = [(mx - h, my - h), (mx + h, my - h), (mx + h, my + h), (mx - h, my + h)]
for a, b in zip(corners, corners[1:] + corners[:1]):
    at = on_wall(a, b)
    p.add(m, "signWhite", [at(u * size, mz + (v - 0.34) * size, 0.015) for u, v in LETTER], [tuple(range(len(LETTER)))])

# The four air pipes, each with a ball riding on its breath.
for i, (high, mat) in enumerate(((7.0, "candyPink"), (10.5, "metroYellow"), (15.0, "mint"), (21.0, "chrome"))):   # orange is only for the train
    x, y = -1.6 + i * 2.1, y1 + 1.4
    cylinder("static", "chromeWall", x, y, 0.8, -0.2, high, n=40)
    cylinder("decor", "darkMetal", x, y, 0.66, high - 0.01, high + 0.01, n=40)
    ball(p.mover(f"ball{i}", pivot=(x, y, high + 2.3), bob=0.8, every=4, phase=i / 4), mat, x, y, high + 2.3, 1.05, n=40)


# ---- the rest of the square ------------------------------------------------------------------
p.add_disc(*DISC, 0.0)

# Street trees, minus the trunks.
for i, (x, y, r) in enumerate(((-6.0, 39.5, 2.5), (3.5, 42.0, 1.9), (-14.5, -13.4, 2.0))):
    cylinder("static", "corten", x, y, r * 0.8, -0.2, 0.75, n=40)
    cylinder("decor", "mint", x, y, r * 0.8 - 0.14, 0.73, 0.78, n=40)
    ball(p.mover(f"tree{i}", pivot=(x, y, 2.3 + r), bob=0.22, every=16, phase=i / 4), "mint", x, y, 2.3 + r, r, n=40)

# Street lamps, hung from the sky.
def sky_lamp(x, y, z):
    cylinder("decor", "darkMetal", x, y, 0.75, z, z + 0.3, n=32, r1=0.16)
    p.add("decor", "lampLight", [(*q, z - 0.005) for q in disc_poly(x, y, 0.62, 32)], [tuple(range(32))[::-1]])
    plank("decor", "darkMetal", x, y, 0.035, 0.035, z + 0.3, 400)


for lamp in ((15.0, -13.0, 8.0), (-9.0, 29.0, 7.0), (-31.0, -9.0, 5.4)):
    sky_lamp(*lamp)


# ---- the cup ---------------------------------------------------------------------------------
def lathe(role, mat, x, y, profile, n=72):
    """Spins a profile of (radius, height) round an upright axis. Going up it faces out."""
    verts = [(x + r * math.cos(2 * math.pi * j / n), y + r * math.sin(2 * math.pi * j / n), z) for r, z in profile for j in range(n)]
    p.add(role, mat, verts, [(i * n + j, i * n + (j + 1) % n, i * n + n + (j + 1) % n, i * n + n + j)
                             for i in range(len(profile) - 1) for j in range(n)], smooth=True)


CUP, HANDLE = (300.0, -158.0), (-0.515, -0.857)
lathe("decor", "porcelain", *CUP, [(21, 4), (22, 5), (21, 7), (26, 11), (33, 18), (38.5, 27), (41, 37), (42.5, 48)])
lathe("decor", "porcelain", *CUP, [(42.5, 48), (42.8, 48.6), (42, 49), (41, 48), (39.6, 40)])
lathe("decor", "cobalt", *CUP, [(41.35, 37.5), (42.3, 44), (42.45, 44.6)])
lathe("decor", "cobalt", *CUP, [(26.4, 11), (33.4, 18)])
lathe("decor", "porcelain", *CUP, [(20, -2), (44, 0.5), (66, 6), (72, 9), (72.5, 10), (71, 10), (64, 7.6), (42, 3.4), (1, 3)])
p.add("decor", "coffee", [(*q, 42) for q in disc_poly(*CUP, 40, 72)], [tuple(range(72))])
turns, sides = 28, 14
loop = []
for i in range(turns + 1):
    a = math.pi * (-0.62 + 1.24 * i / turns)
    for j in range(sides):
        b = 2 * math.pi * j / sides
        r, w = 13 + 2.6 * math.cos(b), 3.4 * math.sin(b)
        out = 38 + r * math.cos(a) * 1.15
        loop.append((CUP[0] + HANDLE[0] * out - HANDLE[1] * w, CUP[1] + HANDLE[1] * out + HANDLE[0] * w, 29 + r * math.sin(a)))
p.add("decor", "porcelain", loop, [(i * sides + j, i * sides + (j + 1) % sides, i * sides + sides + (j + 1) % sides, i * sides + sides + j)
                                  for i in range(turns) for j in range(sides)], smooth=True)
# The spoon, leaning on the rim.
foot, tip = Vector((CUP[0] + HANDLE[0] * 12, CUP[1] + HANDLE[1] * 12, 30)), Vector((CUP[0] - HANDLE[0] * 62, CUP[1] - HANDLE[1] * 62, 82))
across = Vector((-HANDLE[1], HANDLE[0], 0))
up = (tip - foot).cross(across).normalized()
rows = [(foot.lerp(tip, t), w) for t, w in ((0, 1.6), (0.5, 1.3), (0.8, 1.7), (0.93, 3.0), (0.98, 2.6), (1, 1.2))]
p.add("decor", "chromeWall", [tuple(c + across * w * a + up * 0.7 * b) for c, w in rows for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))],
      [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(len(rows) - 1) for j in range(4)] + [(20, 21, 22, 23)])


# ---- more parts ------------------------------------------------------------------------------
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


def ribbon(mat, pts, v, half, z0, z1):
    """A bar along a level line, v metres to the left of it."""
    pts = np.array(pts, float)
    side = leftward(pts)
    ring = [(*(q + s * k), z) for q, s in zip(pts, side) for k, z in ((v - half, z1), (v + half, z1), (v + half, z0), (v - half, z0))]
    p.add("decor", mat, ring, [(4 * i + k, 4 * i + 4 + k, 4 * i + 4 + (k + 1) % 4, 4 * i + (k + 1) % 4) for i in range(len(pts) - 1) for k in range(4)])


ANTON = bpy.data.fonts.load(os.path.join(BL.ROOT, "blender", "fonts", "Anton-Regular.ttf"))
# What WordArt could do to a line of text. u runs from -1 to 1 along it, and v from 0 to 1 up it.
WARPS = {"wave": lambda u, v: v + 0.2 * math.sin(math.pi * u), "arch": lambda u, v: v + 0.5 * (1 - u * u) - 0.1,
         "slant": lambda u, v: v * (0.95 + 0.4 * u)}


def wordart(text, face, side, x, y, yaw, size, warp, role="decor", foot=0.35):
    """Fat letters you could walk round, their fronts a gradient."""
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.align_x, curve.resolution_u, curve.font = text, size, "CENTER", 4, ANTON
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


# ---- the supermarket ---------------------------------------------------------------------------
market = footprints[743327]
EAVES, SHOP = 7.4, 3.9
prism("static", "whitePlaster", market, -1, EAVES)
prism("static", "darkGranite", outset(market, 0.08), -1, 0.5, cap=False)
p.add("decor", "innerLight", [(*q, EAVES + 0.01) for q in market], [tuple(range(len(market)))])
breath = p.mover("market", bob=0.55, every=8, casts=False)   # its slanting edge would fall ragged at the visitor's feet
LIFT = 0.8                   # so that breathing out only just shuts it
prism(breath, "greyRoof", outset(market, 0.7), EAVES + LIFT, EAVES + LIFT + 0.4)
p.add(breath, "innerLight", [(*q, EAVES + LIFT) for q in outset(market, 0.7)], [tuple(range(len(market)))[::-1]])
prism(breath, "greyRoof", outset(market, 0.7), EAVES + LIFT + 0.4, EAVES + LIFT + 2.9, top=outset(market, -4.2))
for c, d in zip(market, market[1:] + market[:1]):
    at, length = on_wall(c, d), math.dist(c, d)
    if length < 8:
        continue
    for u in bays(length, 3.4):
        window(at, u, 5.25, 2.5, 1.5, frame="windowFrame")
        panel(at, pane(), u - 1.45, u + 1.45, 0.7, 2.7, 0.06)
        # The awnings have come down like eyelids.
        a, b = [at(u + k, 2.95, 0.08) for k in (-1.5, 1.5)], [at(u + k, 1.75, 0.75) for k in (1.5, -1.5)]
        cloth("decor", "clothPink", a + b, [(0, 1, 2, 3)])
    panel(at, "clothBlue", 0.4, length - 0.4, 3.2, 4.75, 0.16, 0.16)
    nx, ny = along(c, d)[0][1], -along(c, d)[0][0]
    for u in ([length / 2] if length < 34 else [length * 0.25, length * 0.75]):
        lettering("Z-market", "signWhite", *at(u, 0, 0.19)[:2], 3.5, 1.5, facing(nx, ny))

Z = [(-0.5, 0), (0.5, 0), (0.5, 0.2), (-0.16, 0.2), (0.5, 0.82), (0.5, 1), (-0.5, 1), (-0.5, 0.8), (0.16, 0.8), (-0.5, 0.18)]
for i, (x, y, z, size) in enumerate(((-33.5, 2.0, 12.4, 2.4), (-31.0, 6.5, 16.6, 3.6), (-27.5, 12.5, 22.4, 5.4))):
    yaw = facing(0.86, -0.5)
    m = p.mover(f"z{i}", pivot=(x, y, z), bob=0.5 + 0.2 * i, every=8, phase=-0.12 * (i + 1))
    c, s = math.cos(yaw), math.sin(yaw)
    sheet = lambda d: [(x + u * size * c - d * s, y + u * size * s + d * c, z + v * size) for u, v in Z]
    k = len(Z)
    p.add(m, "clothPink", sheet(-0.12 * size) + sheet(0.12 * size),
          [tuple(range(k)), tuple(range(k, 2 * k))[::-1]] + [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(k)])

# Its trolleys, untied.
adrift = p.mover("trolleys", pivot=(0, 0, 0), bob=0.3, every=16)
for i in range(5):
    k, yaw = 1.5, 0.5 + 0.34 * i
    cx, cy, cz = -25.5 + 2.5 * i, -4.5 - 1.1 * i, 2.6 + 0.35 * i + 0.22 * i * i
    c, s = math.cos(yaw), math.sin(yaw)
    spot = lambda u, v, w: (cx + k * (u * c - v * s), cy + k * (u * s + v * c), cz + k * w)
    top = [(-0.45, -0.29), (0.52, -0.25), (0.52, 0.25), (-0.45, 0.29)]
    level = lambda t: [(u * (0.8 + 0.2 * t), v * (0.75 + 0.25 * t), 0.5 + 0.5 * t) for u, v in top]
    for t in (0, 0.33, 0.66, 1):
        for a, b in zip(level(t), level(t)[1:] + level(t)[:1]):
            rod(adrift, "chromeWall", spot(*a), spot(*b), 0.022 if t == 1 else 0.013)
    for a, b, n_bars in ((0, 1, 7), (1, 2, 4), (2, 3, 7), (3, 0, 4)):
        for j in range(n_bars):
            rod(adrift, "chromeWall", spot(*lerp(level(0)[a], level(0)[b], j / n_bars)), spot(*lerp(level(1)[a], level(1)[b], j / n_bars)), 0.013)
    for j in range(1, 5):
        rod(adrift, "chromeWall", spot(*lerp(level(0)[0], level(0)[1], j / 5)), spot(*lerp(level(0)[3], level(0)[2], j / 5)), 0.013)
    for v in (-0.22, 0.22):
        rod(adrift, "chromeWall", spot(-0.55, v, 1.05), spot(-0.4, v, 0.16), 0.022)
        rod(adrift, "chromeWall", spot(-0.4, v, 0.16), spot(0.45, v * 0.8, 0.16), 0.022)
        for u in (-0.38, 0.42):
            rod(adrift, "cobalt", spot(u, v - 0.03, 0.07), spot(u, v + 0.03, 0.07), 0.09)
    rod(adrift, "cobalt", spot(-0.56, -0.29, 1.06), spot(-0.56, 0.29, 1.06), 0.035)


# ---- Vaasankatu --------------------------------------------------------------------------------
# Opposite fronts lean as one, rocking about the middle of the street, and the lean runs down the street like a wave.
VAASA_YAW = math.atan2(VAASA_END[1] - VAASA[1], VAASA_END[0] - VAASA[0])
for i, (walls, tops, shades) in enumerate(((("whitePlaster", "creamPlaster"), (21.5, 19.0), ("clothBlue", "clothPink")),
                                           (("ochrePlaster", "whitePlaster"), (18.5, 22.0), ("clothPink", "clothBlue")),
                                           (("creamPlaster", "ochrePlaster"), (23.0, 20.0), ("clothBlue", "clothPink")),
                                           (("whitePlaster", "creamPlaster"), (20.0, 24.0), ("clothPink", "clothBlue")))):
    s0, s1 = 15 + 12.4 * i, 26 + 12.4 * i
    m = p.mover(f"vaasa{i}", pivot=(*on_vaasa((s0 + s1) / 2), 0.0), every=16, phase=-0.17 * i, sway=3.4, axis=VAASA_YAW)
    for side, wall, top, shade in zip((1, -1), walls, tops, shades):
        ends = [on_vaasa(s, side * 8.6) for s in (s0, s1)][::side]
        at, length = on_wall(*ends), 11.0
        back = [at(length, 0, -0.45)[:2], at(0, 0, -0.45)[:2]]
        prism(m, wall, ends + back, -3, top)
        panel(on_wall(*back), "innerLight", 0.25, length - 0.25, -3, top - 0.25, 0.02, role=m)
        panel(at, "whitePlaster", -0.12, length + 0.12, top - 0.5, top, 0.25, 0.25, role=m)
        for floor in range(int((top - 5.6) / 3.1)):
            for u in bays(length, 2.7, 0.4):
                window(at, u, 5.0 + 3.1 * floor, 1.35, 1.8, frame=None if wall == "whitePlaster" else "whitePlaster", role=m)
        # A bar on every ground floor, open.
        for u in (2.9, 8.1):
            panel(at, "lampLight", u - 1.9, u + 1.9, 0.9, 3.1, 0.06, role=m)
            panel(at, "darkMetal", u - 0.05, u + 0.05, 0.9, 3.1, 0.1, role=m)
            a, b = [at(u + k, 3.75, 0.08) for k in (-2.2, 2.2)], [at(u + k, 2.95, 1.5) for k in (2.2, -2.2)]
            cloth(m, shade, a + b, [(0, 1, 2, 3)])


def pint(role, x, y, z, high, n=40):
    """A pint, nearly full."""
    r = high * 0.27
    lathe(role, "metroYellow", x, y, [(r * 0.72, z), (r * 0.74, z + high * 0.05), (r * 0.82, z + high * 0.4), (r * 0.96, z + high * 0.66), (r * 0.97, z + high * 0.8)], n)
    lathe(role, "porcelain", x, y, [(r * 0.97, z + high * 0.8), (r * 1.04, z + high * 0.84), (r * 1.05, z + high * 0.93), (r * 0.9, z + high * 0.99), (r * 0.45, z + high * 1.02), (0.01, z + high * 1.03)], n)


# The terraces: tables with a pint too big for them, and parasols that don't need a pole.
for i, (s, v) in enumerate(((19, 3.0), (27.5, -3.0), (36, 3.0), (44.5, -3.0), (53, 3.0))):
    x, y = on_vaasa(s, v)
    cylinder("static", "steel", x, y, 0.06, 0, 0.85, n=12)
    cylinder("static", "steel", x, y, 0.5, 0.85, 0.92, n=32)
    pint("decor", x, y, 0.92, 1.0, 24)
    m = p.mover(f"parasols{i % 2}", bob=0.16, every=8, phase=i % 2 / 2)
    shade = "clothBlue" if i % 2 else "clothPink"
    cylinder(m, shade, x, y, 1.7, 3.1, 3.75, n=10, r1=0.05)
    p.add(m, shade, [(*q, 3.1) for q in disc_poly(x, y, 1.7, 10)], [tuple(range(10))[::-1]])
pint("decor", *on_vaasa(165), -1, 42, 72)
x, y = on_vaasa(8.5, 8.6)
wordart("Vaasankatu", "wordRainbow", "wordShade", x, y, VAASA_YAW - math.pi / 2, 1.7, "wave",
        p.mover("vaasa_name", pivot=(x, y, 0), every=16, phase=0.17, sway=3.4, axis=VAASA_YAW))


# ---- Hämeentie and Helsinginkatu ---------------------------------------------------------------
# The trams' rails run on over the water, and their wires need nothing to hold them up.
for way in (ham_line, hel_line):
    for track in (-1.7, 1.7):
        for rail in (-0.55, 0.55):
            ribbon("railWhite", way, track + rail, 0.045, -0.1, 0.03)
        ribbon("darkMetal", way, track, 0.035, 6.6, 6.67)

# Their edges, left out where one thing you can walk on meets another, and the dashes down the middle.
for way, others in ((hel_walk, (ham, apron, SQUARE)), (ham_walk, (hel,))):
    left = leftward(way)
    for v in (-ROAD_HALF + 0.2, ROAD_HALF - 0.2, 0):
        for i, (a, b) in enumerate(zip(way + left * v, (way + left * v)[1:])):
            middle = ((a + b) / 2)[None]
            if v == 0 and i % 2 or any(inside(middle, ring)[0] for ring in others):
                continue
            plank("decor", "signWhite", *middle[0], math.dist(a, b) * (0.6 if v == 0 else 1.01), 0.16, -0.05, 0.012, yaw=math.atan2(*(b - a)[::-1]))

# The zebra crossing sets off over Helsinginkatu, and nobody told it where the other side was.
ZEBRA = 6.0
for i in range(22):
    y, k = -18.6 - 1.9 * i, i - 6
    if k <= 0:
        plank("decor", "signWhite", ZEBRA, y, 4.6, 0.8, -0.05, 0.014)
    else:
        plank(p.mover(f"zebra{i % 4}", bob=0.16, every=8, phase=-(i % 4) / 4), "signWhite", ZEBRA, y, 4.6, 0.75,
              0.25 + 0.085 * k * k, 0.37 + 0.085 * k * k, base=True)
# Its lights have come off their poles, and juggle.
for x, y in ((ZEBRA - 3.6, -17.4), (ZEBRA + 3.6, -30.2)):
    cylinder("static", "darkMetal", x, y, 0.09, -0.2, 3.0, n=16)
    for i, mat in enumerate(("greenLight", "lampLight", "signRed")):
        ball(p.mover(f"light{i}", bob=0.42, every=4, phase=i / 3), mat, x, y, 3.8 + 0.95 * i, 0.36)

# The sports hall's swimming pool, at number 25, standing on its deep end.
POOL, POOL_WIDE, POOL_LONG, POOL_DEEP = (-84.0, -47.0), 12.5, 25.0, 2.4
(ux, uy), _ = along((0, 0), (-0.85, 0.53))
corner = lambda u, v: (POOL[0] + ux * u - uy * v, POOL[1] + uy * u + ux * v)   # the water's surface is at v = 0
at = on_wall(corner(-POOL_WIDE / 2, 0), corner(POOL_WIDE / 2, 0))
front = facing(uy, -ux)
for u in (-POOL_WIDE / 2 - 0.5, POOL_WIDE / 2 + 0.5):
    plank("decor", "signWhite", *corner(u, POOL_DEEP / 2 - 0.15), 1.0, POOL_DEEP + 0.5, -1, POOL_LONG + 1.2, yaw=math.atan2(uy, ux))
plank("decor", "signWhite", *corner(0, POOL_DEEP / 2 - 0.15), POOL_WIDE, POOL_DEEP + 0.5, POOL_LONG + 0.2, POOL_LONG + 1.2, yaw=math.atan2(uy, ux), base=True)
panel(at, "poolTile", 0, POOL_WIDE, -1, POOL_LONG + 0.2, -POOL_DEEP)
plank("decor", "signWhite", *corner(0, POOL_DEEP + 0.15), POOL_WIDE + 2, 0.3, -1, POOL_LONG + 1.2, yaw=math.atan2(uy, ux))
for i in range(1, 10):
    panel(at, "signWhite", 0, POOL_WIDE, 2.5 * i - 0.04, 2.5 * i + 0.04, -POOL_DEEP + 0.02)
for i in range(5):
    u = POOL_WIDE * (i + 0.5) / 5
    panel(at, "cobalt", u - 0.14, u + 0.14, 2.2, POOL_LONG - 1.8, -POOL_DEEP + 0.04)
    panel(at, "cobalt", u - 0.5, u + 0.5, POOL_LONG - 2.0, POOL_LONG - 1.72, -POOL_DEEP + 0.04)
    x, y = at(u, 0, -0.2)[:2]
    plank("decor", "cobalt", x, y, 0.7, 0.8, POOL_LONG + 1.2, POOL_LONG + 1.9, yaw=math.atan2(uy, ux))   # the starting blocks
panel(at, "poolWater", 0, POOL_WIDE, -1, POOL_LONG + 0.2, 0)
for i in range(1, 5):   # the lane ropes float on it
    u = POOL_WIDE * i / 5
    for j in range(25):
        ball("decor", "signRed" if j % 5 < 2 else "signWhite", *at(u, 0.4 + j, 0.05), 0.17, n=8)
for v in (1.1, 1.7):    # the steps, for getting out sideways
    rod("decor", "chromeWall", at(-0.4, POOL_LONG - 4 + v, 0.9), at(1.5, POOL_LONG - 4 + v, 0.9), 0.05)
    rod("decor", "chromeWall", at(1.5, POOL_LONG - 4 + v, 0.9), at(1.5, POOL_LONG - 4 + v, -1.6), 0.05)
    rod("decor", "chromeWall", at(-0.4, POOL_LONG - 4 + v, 0.9), at(-0.4, POOL_LONG - 4 + v, 0.0), 0.05)
# Somebody's rubber ring.
ring, around_ring = [], 24
for i in range(around_ring):
    a = 2 * math.pi * i / around_ring
    for j in range(10):
        b = 2 * math.pi * j / 10
        r = 0.8 + 0.28 * math.cos(b)
        ring.append(at(POOL_WIDE * 0.3 + r * math.cos(a), 11 + r * math.sin(a), 0.1 + 0.28 * math.sin(b)))
lilo = p.mover("ring", pivot=at(POOL_WIDE * 0.3, 11, 0), bob=5.5, every=32)
p.add(lilo, "candyPink", ring, [(i * 10 + j, (i + 1) % around_ring * 10 + j, (i + 1) % around_ring * 10 + (j + 1) % 10, i * 10 + (j + 1) % 10)
                                for i in range(around_ring) for j in range(10)], smooth=True)

# The amusement park's big wheel, up at the far end. The sea has come up to its middle and it hasn't noticed.
HUB, RIM, SEATS = Vector((-236, -33.5, 21)), 31, 16
(wx, wy), _ = along(HUB[:2], (-110, -26))
wheel = p.mover("wheel", pivot=tuple(HUB), every=64, roll=1, axis=math.atan2(wy, wx))
spoke = lambda i, r, d, n=SEATS: HUB + Vector((-wy, wx, 0)) * (r * math.cos(2 * math.pi * i / n)) + Vector((0, 0, r * math.sin(2 * math.pi * i / n))) + Vector((wx, wy, 0)) * d
for d in (-1.6, 1.6):
    for r, w in ((RIM, 0.3), (RIM * 0.62, 0.16)):
        for i in range(48):
            rod(wheel, "railWhite", spoke(i, r, d, 48), spoke(i + 1, r, d, 48), w)
    for i in range(SEATS):
        rod(wheel, "railWhite", spoke(i, 1.5, d * 0.5), spoke(i, RIM, d), 0.14)
for i in range(SEATS):
    rod(wheel, "railWhite", spoke(i, RIM, -1.6), spoke(i, RIM, 1.6), 0.14)
    ball(wheel, ("candyPink", "metroYellow", "mint", "cobalt")[i % 4], *spoke(i, RIM + 1.2, 0), 2.1, n=20)
ball(wheel, "candyPink", *HUB, 2.6, n=24)
for d in (-3.2, 3.2):
    for side in (-1, 1):
        foot = HUB + Vector((-wy, wx, 0)) * 15 * side + Vector((wx, wy, 0)) * d
        rod("decor", "chromeWall", (foot.x, foot.y, -1), tuple(HUB + Vector((wx, wy, 0)) * d), 0.45)
rod("decor", "chromeWall", tuple(HUB - Vector((wx, wy, 0)) * 3.2), tuple(HUB + Vector((wx, wy, 0)) * 3.2), 0.4)


def beside(way, near, v):
    """A point v metres to the left of a road, where it passes nearest to a place, and the road's direction there."""
    i = int(np.argmin(np.linalg.norm(way - near, axis=1)))
    (a, b), (sx, sy) = way[i], leftward(way)[i]
    return (a + sx * v, b + sy * v), math.atan2(-sx, sy)


# Hämeentie's tall house, which bowed right over the road until its roof was in the water on the other side.
(hx, hy), along_road = beside(ham_line, (37.5, -124), 0)
HOOP, THICK, LONG, STOREYS_UP = 14.0, 8.0, 11.0, 13
FLOOR = math.pi * HOOP / STOREYS_UP
ax, ay = math.sin(along_road), -math.cos(along_road)   # across the road; the house starts on one side and ends on the other


def bowed(a, h, b):
    """a metres out from the middle of the house's thickness, h up it and b along the road."""
    t = max(h, 0) / HOOP
    across, z = -(HOOP + a) * math.cos(t), (HOOP + a) * math.sin(t) + min(h, 0)
    return hx + ax * across - ay * b, hy + ay * across + ax * b, z


BOWED = [(lambda u, z, d: bowed(THICK / 2 + d, z, LONG / 2 - u), LONG), (lambda u, z, d: bowed(-THICK / 2 - d, z, u - LONG / 2), LONG),
         (lambda u, z, d: bowed(u - THICK / 2, z, LONG / 2 + d), THICK), (lambda u, z, d: bowed(THICK / 2 - u, z, -LONG / 2 - d), THICK)]
for at, wide in BOWED:
    panel(at, "darkGranite", -0.1, wide + 0.1, -1, 0, 0.1, role="static")
    for floor in range(STOREYS_UP):
        roof = floor == STOREYS_UP - 1
        for k in range(3):
            panel(at, "redRoof" if roof else "mintPlaster", 0, wide, (floor + k / 3) * FLOOR, (floor + (k + 1) / 3) * FLOOR, 0, role="static")
        if roof:
            panel(at, "whitePlaster", -0.3, wide + 0.3, floor * FLOOR - 0.5, floor * FLOOR, 0.3, 0.3)
            continue
        if floor % 4 == 1:
            panel(at, "whitePlaster", -0.12, wide + 0.12, floor * FLOOR - 0.15, floor * FLOOR + 0.15, 0.14, 0.14)
        for u in bays(wide, 2.6, 0.5):
            if floor:
                window(at, u, (floor + 0.28) * FLOOR, 1.25, 1.75, frame="whitePlaster", cross=0.33)
            else:
                panel(at, "lampLight", u - 0.9, u + 0.9, 0.35, 2.7, 0.06)

# Tram stops. They have waited so long that they've grown legs.
for i, (near, v, high) in enumerate((((80, -31), 10.5, 9.0), ((96, -21), -10.5, 13.0), ((115, -9), 10.0, 7.0))):
    (x, y), yaw = beside(ham_line, near, v)
    yaw += math.pi if v < 0 else 0
    m = p.mover(f"stop{i}", pivot=(x, y, 0), every=16, phase=i / 3, sway=1.3, axis=yaw)
    c, s = math.cos(yaw), math.sin(yaw)
    spot = lambda u, w, z: (x + u * c - w * s, y + u * s + w * c, z)   # w is away from the road
    for u in (-1.8, 1.8):
        for w in (-0.7, 0.7):
            rod(m, "chromeWall", spot(u * 1.25, w * 1.6, -2), spot(u * 0.92, w * 1.1, high * 0.52), 0.06)   # a knee
            rod(m, "chromeWall", spot(u * 0.92, w * 1.1, high * 0.52), spot(u, w, high), 0.06)
            ball(m, "chromeWall", *spot(u * 0.92, w * 1.1, high * 0.52), 0.15, n=10)
    plank(m, "greyGranite", *spot(0, 0, 0)[:2], 4.2, 1.8, high, high + 0.15, yaw=yaw, base=True)
    plank(m, "bottleGreen", *spot(0, 0, 0)[:2], 4.6, 2.1, high + 2.5, high + 2.68, yaw=yaw, base=True)
    plank(m, "coldLight", *spot(0, 0, 0)[:2], 3.6, 0.3, high + 2.44, high + 2.49, yaw=yaw, base=True)
    plank(m, "pavingGlass", *spot(0, 0.8, 0)[:2], 4.0, 0.06, high + 0.3, high + 2.4, yaw=yaw, base=True)
    plank(m, "trainOrange", *spot(-0.3, 0.45, 0)[:2], 2.4, 0.5, high + 0.55, high + 0.65, yaw=yaw, base=True)
    for u in (-1.95, 1.95):
        plank(m, "darkMetal", *spot(u, 0.8, 0)[:2], 0.1, 0.1, high + 0.1, high + 2.5, yaw=yaw)

# More lamps from the sky, over the middle of the roads.
for way, near, z in ((hel_line, (-58, -24), 7.4), (hel_line, (-98, -25), 7.4), (ham_line, (45, -80), 7.6), (ham_line, (72, -36), 7.6)):
    sky_lamp(*beside(way, near, 0)[0], z)

# One of its black 1960s office blocks, standing on the sky. Only its reflection is the right way up.
(ux, uy), _ = along((44, -92), (84, -66))
OFFICE, SKY = (69.0, -84.0), 39.0
corner = lambda u, v: (OFFICE[0] + ux * u - uy * v, OFFICE[1] + uy * u + ux * v)
office = [corner(-18, -8), corner(18, -8), corner(18, 8), corner(-18, 8)]
prism("decor", "darkMetal", office, 10.5, SKY - 4.4)
p.add("decor", "darkMetal", [(*q, 10.5) for q in office], [(3, 2, 1, 0)])
prism("decor", "darkMetal", outset(office, -1.4), SKY - 4.4, SKY - 0.6)
prism("decor", "darkMetal", outset(office, 1.2), SKY - 0.6, SKY)
p.add("decor", "darkMetal", [(*q, SKY - 0.6) for q in outset(office, 1.2)], [(3, 2, 1, 0)])
for c, d in zip(office, office[1:] + office[:1]):
    at, length = on_wall(c, d), math.dist(c, d)
    for floor in range(7):
        for u in bays(length, 2.0, 0.2):
            panel(at, pane(), u - 0.78, u + 0.78, 11.2 + 3.35 * floor, 13.5 + 3.35 * floor, 0.14)
    panel(at, "lampLight", 1.8, length - 1.8, SKY - 4.0, SKY - 1.2, -1.34)   # the shops, along the pavement
    for u in bays(length, 4.0, 0.2):
        panel(at, "steel", u - 0.06, u + 0.06, 10.5, SKY - 4.4, 0.25, 0.25)


def upside_down(text, mat, x, y, z, size, yaw):
    """Letters hanging from z, for reading in the water."""
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.align_x, curve.resolution_u = text, size, "CENTER", 3
    o = bpy.data.objects.new("text", curve)
    p.scene.collection.objects.link(o)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    c, s = math.cos(yaw), math.sin(yaw)
    cloth("decor", mat, [(x + v.co.x * c, y + v.co.x * s, z - v.co.y) for v in me.vertices], [tuple(q.vertices) for q in me.polygons])
    bpy.data.objects.remove(o)


upside_down("HÄMEENTIE", "signWhite", *corner(0, 8.3), 9.9, 5.6, facing(-uy, ux))
wordart("Hämeentie", "wordSunset", "redRoof", 55.0, -36.5, facing(-0.95, 0.3), 2.0, "slant")
wordart("Helsinginkatu", "wordSky", "cobalt", -21.0, -32.6, facing(0.12, 1), 1.8, "arch")


# The arrival: across the glass from the house, with the disc in the middle.
p.start = p.empty("start", "start", (-22, 20, 0), math.radians(246))
p.start["reach"] = 62.0
# On an upright phone that's a narrow slice, so stand further back and turn to the M, with three of the panes below it.
upright = p.empty("start_portrait", "start", (-17, 36, 0), math.radians(208.5))
upright["portrait"], upright["tilt"] = 1, -0.06
p.finish("sornainen", "coldNight")
