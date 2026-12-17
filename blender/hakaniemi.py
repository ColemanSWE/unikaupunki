"""Hakaniemi as a dream of itself: when the market opens, the whole place unfolds (docs/dream-brief.md, question 3).

  blender -b --python-exit-code 1 --python blender/hakaniemi.py -- [--samples 64] [--only glb,refs] [--save]

A first version, with two of its five folds:
  the awning      a market stall's, striped, that opens round its pole like a hand fan. Under it the water draws back off
                  the cobbles. It opens with the disc, or stays open once you've pulled its cord
  the lantern     Ympyrätalo, the Circle House. It pulls its lit windows up out of the water as the disc rises
The market hall, the street corner and the bridge, Pitkäsilta, are still to come. The hall goes on the left.

The station's stairs come out at the top of a landing, and the same frame leads back up them.

Axes: Y runs out along the granite walk from the doorway. Z 0 is the water.
"""
import math
import os
import sys

from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import building, cloth, cylinder, ball, facing, lathe, lettering, plank, prism, rod, wordart  # noqa: E402
from place import DOOR_H, FRAME, Place  # noqa: E402

p = building(Place("marketMorning"), seed=1968)   # the year the Circle House was finished

RISE, TREAD, STEPS = 0.17, 0.34, 9
WALK = 0.12                  # the walk's height: one low step out of the water
HIGH = WALK + STEPS * RISE   # the landing's
LANDING = 8.5
WALK_HALF, WALK_END = 2.5, 56.0
POLE = (3.3, 30.0)
BLADES, STEP, FIRST = 10, 15.0, -95.0   # the fan: how many, degrees each, and which way the first one points
CLOTH, COBBLES, KERB = 7.6, 8.8, 9.4    # how far from the pole each one goes
HUB, RIM = 9.6, 4.1                     # the awning's height at the pole and at its edge
LANTERN, ROUND, FLOORS, FLOOR = (15.2, 45.2), 11.0, 7, 2.9
FOLDED = 0.14                           # how tall the lantern is when shut, as a share of its height

around = lambda c, r, deg: (c[0] + r * math.cos(math.radians(deg)), c[1] + r * math.sin(math.radians(deg)))


# ---- the water, and the part of it that's shallow enough to walk in ---------------------------
shallows = [around(POLE, KERB, a) for a in range(-100, 31, 5)] + [(2.4, 38.5)]
far = [(-3000, -3000), (3000, -3000), (3000, 3000), (-3000, 3000)]
points, edges = [], []
for ring in (far, shallows):
    edges += [(len(points) + i, len(points) + (i + 1) % len(ring)) for i in range(len(ring))]
    points += ring
flat, _, tris, *_ = delaunay_2d_cdt([Vector(q) for q in points], edges, [], 0, 1e-3)


def is_shallow(tri):
    x, y = (sum(flat[i][k] for i in tri) / 3 for k in (0, 1))
    hit = False
    for (ax, ay), (bx, by) in zip(shallows, shallows[1:] + shallows[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            hit = not hit
    return hit


for name, want in (("sea", False), ("shallows", True)):
    p.sheet(name, "water", [(*v, 0.0) for v in flat], [t for t in tris if is_shallow(t) == want], want)
for a, b in zip(shallows, shallows[1:]):   # the kerb, so you can see where the shallows end
    plank("static", "greyGranite", (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.dist(a, b) + 0.02, 0.22, -0.6, 0.1,
          yaw=math.atan2(b[1] - a[1], b[0] - a[0]))


# ---- the landing, the steps and the walk ------------------------------------------------------
plank("static", "greyGranite", 0, (LANDING - 1.8) / 2, 9.0, LANDING + 1.8, -1, HIGH)
for i in range(STEPS - 1):
    plank("static", "greyGranite", 0, LANDING + (i + 0.5) * TREAD, 7.0, TREAD, -1, HIGH - (i + 1) * RISE)
plank("static", "redGranite", 0, (LANDING + WALK_END) / 2, 2 * WALK_HALF, WALK_END - LANDING, -1, WALK)

p.portal("stairs", 0, 0, HIGH, math.pi)
# The station's sign, with nothing under it here either.
top = HIGH + DOOR_H + FRAME + 0.5
plank("decor", "darkMetal", 0, 0, 5.4, 2.3, top + 0.7, top + 0.95, base=True)
for side in (-1, 1):
    yaw = facing(0, side)
    plank("decor", "signRed", 0, side * 1.0, 5.2, 0.16, top + 0.28, top + 0.7, yaw=yaw, base=True)
    plank("decor", "signWhite", 0, side * 1.0, 5.2, 0.16, top, top + 0.28, yaw=yaw, base=True)
    lettering("Hakaniemi  Hagnäs", "signWhite", 0, side * 1.1, top + 0.39, 0.3, yaw)

p.add_disc(-1.7, 5.8, HIGH)


# ---- the awning -------------------------------------------------------------------------------
cylinder("static", "chromeWall", *POLE, 0.13, -1, HUB + 0.2, n=24)
ball("decor", "metroYellow", *POLE, HUB + 0.5, 0.42, n=28)
cylinder("static", "greyGranite", *POLE, 0.55, -1, 0.34, n=40)
for i in range(BLADES):
    # Each lies on the one before, so shut they're one stripe. A little wider than a step, so open there's no gap.
    blade = p.mover(f"blade{i}", pivot=(*POLE, 0), fan=i * STEP)
    half, up = STEP / 2 + 0.4, 0.03 * i
    angles = [FIRST - half + 2 * half * k / 8 for k in range(9)]
    stripe = "signWhite" if i % 2 else "trainOrange"   # otherwise kept for the train: this stripe is where it went
    slope = [(*around(POLE, 0.14, a), HUB + up) for a in angles] + [(*around(POLE, CLOTH, a), RIM + up) for a in angles]
    cloth(blade, stripe, slope, [(k, 9 + k, 10 + k, 1 + k) for k in range(8)])
    # The scallops along its edge, two to a stripe.
    out = CLOTH + 0.012 * i
    for s in range(2):
        low = [(FIRST - half + half * (s + k / 10), 0.32 + 0.42 * math.sin(math.pi * k / 10)) for k in range(11)]
        edge = [(*around(POLE, out, a), RIM + up) for a, _ in low] + [(*around(POLE, out, a), RIM + up - d) for a, d in low]
        cloth(blade, stripe, edge, [(k, 11 + k, 12 + k, 1 + k) for k in range(10)])
    # And the same stripe of the square, dry.
    z = 0.02 + 0.008 * i
    wedge = [(*around(POLE, r, a), z) for r in (0.3, COBBLES) for a in angles]
    p.add(blade, "darkGranite", wedge, [(k, 9 + k, 10 + k, 1 + k) for k in range(8)])
    for row in range(15):
        r0 = 0.66 + 0.54 * row
        count = max(round(math.radians(2 * half) * r0 / 0.5), 1)
        for c in range(count):
            a0, a1 = (FIRST - half + 2 * half * (c + e) / count for e in (0, 1))
            gap = math.degrees(0.03 / r0)
            stone = [(*around(POLE, r, a), z + 0.004) for r, a in ((r0 + 0.03, a0 + gap), (r0 + 0.51, a0 + gap), (r0 + 0.51, a1 - gap), (r0 + 0.03, a1 - gap))]
            p.add(blade, "paleGranite" if (row + c + i) % 4 else "redGranite", stone, [(0, 1, 2, 3)])

# The cord, on the side you come from.
handle = (2.75, 29.2, 1.62)
m = p.cord(handle)
rod("decor", "chromeWall", (*POLE, 3.4), (*handle[:2], 3.4), 0.035)
rod(m, "signWhite", (*handle[:2], 3.75), handle, 0.018)
ball(m, "metroYellow", *handle, 0.13, n=24)


# ---- the lantern ------------------------------------------------------------------------------
paper = p.mover("lantern", pivot=(*LANTERN, 0), fold=FOLDED)
SIDES = 64
tall = FLOORS * FLOOR
for half_floor in range(2 * FLOORS):
    # Every floor bulges in the middle, so that it folds up on itself.
    (r0, r1) = (ROUND - 1, ROUND) if half_floor % 2 == 0 else (ROUND, ROUND - 1)
    z0, z1 = half_floor * FLOOR / 2, (half_floor + 1) * FLOOR / 2
    ring = [(*around(LANTERN, r, 360 * i / SIDES), z) for r, z in ((r0, z0), (r1, z1)) for i in range(SIDES)]
    p.add(paper, "whitePlaster", ring, [(i, (i + 1) % SIDES, SIDES + (i + 1) % SIDES, SIDES + i) for i in range(SIDES)])
for floor in range(FLOORS):
    middle = (floor + 0.5) * FLOOR
    for w in range(SIDES // 2):
        # A honeycomb: six-sided windows, every other floor half a window along.
        at = 360 * (w + floor % 2 / 2) / (SIDES // 2) + 180 / SIDES
        lit = "windowGlass" if (w * 5 + floor * 7) % 11 < 2 else "lampLight"
        wide, high = 4.3, 0.4 * FLOOR
        rows = [(middle - high, wide / 2), (middle, wide), (middle + high, wide / 2)]
        pts = [(*around(LANTERN, ROUND - abs(z - middle) / (FLOOR / 2) + 0.09, at + a), z) for z, b in rows for a in (-b, b)]
        p.add(paper, lit, pts, [(0, 1, 3, 2), (2, 3, 5, 4)])
lathe("decor", "cobalt", *LANTERN, [(ROUND - 0.7, -0.5), (ROUND - 0.7, 0.3), (ROUND - 1.2, 0.3)], n=SIDES)
shut = tall * FOLDED
lid = p.mover("lid", pivot=(*LANTERN, shut), rise=tall - shut)
lathe(lid, "cobalt", *LANTERN, [(0.1, shut), (ROUND - 1, shut), (ROUND + 0.4, shut + 0.1), (ROUND + 0.4, shut + 0.75)], n=SIDES)
lathe(lid, "cobalt", *LANTERN, [(ROUND + 0.4, shut + 0.75), (ROUND * 0.55, shut + 2.3), (1.2, shut + 2.9), (0.01, shut + 3.0)], n=SIDES)
ball(lid, "metroYellow", *LANTERN, shut + 3.6, 0.8, n=28)
plank(lid, "darkMetal", *LANTERN, 0.09, 0.09, shut + 4, 400)   # hung from the sky, like the lamps in Sörnäinen

wordart("Hakaniemi", "wordSky", "cobalt", -8.5, 25.0, facing(0.3, -1), 2.2, "wave")

p.start = p.empty("start", "start", (0, 1.2, HIGH), 0)
p.start["reach"] = 64.0
p.finish("hakaniemi", "kurvi")
