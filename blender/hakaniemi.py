"""Hakaniemi as a dream of itself: when the market opens, the whole place unfolds (docs/dream-brief.md, question 3).

  blender -b --python-exit-code 1 --python blender/hakaniemi.py -- [--samples 64] [--only glb,refs] [--save]

What opens as the disc goes up:
  the awning      a market stall's, striped, that opens round its pole like a hand fan. Under it the water draws back off
                  the cobbles. It opens with the disc, or stays open once you've pulled its cord
  the lantern     Ympyrätalo, the Circle House. It pulls its lit windows up out of the water
  the hall        the market hall, a fishing-tackle box. Its three trays of stalls step out over the water
  the book        a round street corner. Its two wings open like covers, with a street printed inside
  the rule        beyond the Long Bridge, Pitkäsilta, it unfolds like a carpenter's rule to the horizon

And where the space itself is wrong (docs/portals.md):
  the hall's bottom drawer opens on the hall's own roof, nine metres up
  the Long Bridge is longer on foot than from the side: walk out along it and the same 26 m come round again. A turning
                  in its side, passed on every lap, takes you back
  the shop printed at the back of the book opens out of a market stall under the awning

The station's stairs come out at the top of a landing, and the same frame leads back up them.
A tram shelter at the end of the walk leads to Senaatintori.

Axes: Y runs out along the granite walk from the doorway. Z 0 is the water.
"""
import math
import os
import sys

from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import arch, ball, bays, building, cloth, cylinder, facing, lathe, lettering, on_wall, panel, prism, rod, window, wordart  # noqa: E402
from parts import plank as box  # noqa: E402
from place import DOOR_H, FRAME, Place  # noqa: E402

p = building(Place("marketMorning"), seed=1968)   # the year the Circle House was finished


def plank(role, mat, x, y, u, v, z0, z1, yaw=0.0, base=None):
    """A box, closed underneath if it's off the ground: here a good deal of it is seen from below."""
    box(role, mat, x, y, u, v, z0, z1, yaw, base=z0 > 0.2 if base is None else base)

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

wordart("Hakaniemi", "wordSky", "cobalt", -5.6, 21.0, facing(0.3, -1), 2.2, "wave")


# ---- the market hall: a fishing-tackle box ------------------------------------------------------
X0, X1, Y0, Y1 = -23.0, -9.0, 18.0, 46.0
TOP = 9.0
ROOF = TOP + WALK            # the terrace you stand on up there
DRAWER, PAVILION = (-12.0, 16.4), (-12.0, 24.0)   # the bottom drawer's doorway, and where it comes out

prism("static", "brick", [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)], -1, TOP)
plank("static", "paleGranite", (X0 + X1) / 2, (Y0 + Y1) / 2, X1 - X0, Y1 - Y0, TOP - 0.1, ROOF)
plank("decor", "copper", (X0 + X1) / 2, (Y0 + Y1) / 2, X1 - X0 + 0.4, Y1 - Y0 + 0.4, TOP - 1.3, TOP - 0.1)
for x, y, u, v in (((X0 + X1) / 2, Y0 + 0.15, X1 - X0, 0.3), ((X0 + X1) / 2, Y1 - 0.15, X1 - X0, 0.3),
                   (X0 + 0.15, (Y0 + Y1) / 2, 0.3, Y1 - Y0), (X1 - 0.15, (Y0 + Y1) / 2, 0.3, Y1 - Y0)):
    plank("static", "copper", x, y, u, v, ROOF, ROOF + 0.95)
for x in (X0 + 0.9, X1 - 0.9):
    for y in (Y0 + 0.9, Y1 - 0.9):
        cylinder("static", "brick", x, y, 1.1, ROOF, ROOF + 2.2, n=20)
        lathe("static", "copper", x, y, [(1.3, ROOF + 2.2), (1.3, ROOF + 2.6), (0.02, ROOF + 5.4)], n=20)
        ball("decor", "rule", x, y, ROOF + 5.6, 0.25, n=16)
# Tall arched windows round the three sides that aren't a tackle box.
for a, b in (((X0, Y1), (X0, Y0)), ((X1, Y1), (X0, Y1))):
    at, n = on_wall(a, b), math.dist(a, b)
    for u in bays(n, 3.5):
        arch(at, u, 1.4, 1.7, 5.4)
lettering("KAUPPAHALLI", "rule", (X0 + X1) / 2, Y0 - 0.06, 6.1, 1.0, facing(0, -1))

# The trays: shut, only their red fronts show. Raising the disc steps them out over the water, the top one furthest.
for i in range(3):
    z = 2.0 + 2.1 * i
    tray = p.mover(f"tray{i}", pivot=(X1, 32.0, z), rise=0.5 * (i + 1), slide=(2.2 * (i + 1), 0))
    plank("decor", "darkMetal", X1 + 0.01, 32.0, 0.03, 24.2, z - 0.05, z + 1.55)    # the slot it comes out of
    plank(tray, "signRed", X1 + 0.05, 32.0, 0.2, 24.0, z, z + 1.5)
    plank(tray, "rule", X1 + 0.18, 32.0, 0.08, 1.6, z + 0.6, z + 0.9)              # its handle
    plank(tray, "corten", X1 - 2.5, 32.0, 4.9, 24.0, z, z + 0.15)
    for y in (20.1, 43.9):
        plank(tray, "signRed", X1 - 2.5, y, 4.9, 0.2, z, z + 0.7)
    for k in range(10):
        # Crates of fish and of oranges, two deep.
        y = 21.2 + 2.4 * k
        for x in (X1 - 1.2, X1 - 3.4):
            fish = (k + i + (x < X1 - 2)) % 2
            plank(tray, ("mint", "porcelain")[fish], x, y, 1.6, 1.9, z + 0.15, z + 0.55)
            for dx, dy in ((-0.4, -0.45), (0.4, 0), (-0.4, 0.45)):
                ball(tray, ("trainOrange", "chromeWall")[fish], x + dx, y + dy, z + 0.75, 0.3, n=8)

# The bottom drawer, pulled out of the near end, with a brass catch the size of a shopfront.
dx, dy = DRAWER
plank("static", "redGranite", (-15.8 - 2.5) / 2, 15.3, 13.3, 5.4, -1, WALK)        # the way to it from the walk
p.portal("hall", dx, dy, WALK, 0.0, mat="rule")
for x0, x1, z0, z1 in ((-15.8, dx - 1.55, WALK, 4.4), (dx + 1.55, -8.2, WALK, 4.4), (-15.8, -8.2, WALK + 3.05, 4.4)):
    plank("static", "signRed", (x0 + x1) / 2, dy, x1 - x0, 0.8, z0, z1)
for x in (-15.95, -8.05):
    plank("static", "signRed", x, (dy + Y0) / 2, 0.3, Y0 - dy, WALK, 4.4)
plank("static", "signRed", -12.0, (dy + Y0) / 2, 7.9, Y0 - dy, 4.1, 4.4)
plank("decor", "rule", dx, dy - 0.45, 3.8, 0.1, 3.3, 4.75)                             # the catch
lettering("1914", "darkMetal", dx, dy - 0.52, 3.75, 0.5, facing(0, -1))

# On the roof, the other side, in a little copper pavilion.
px, py = PAVILION
p.portal("hall", px, py, ROOF, math.pi, mat="rule")
for x, u in ((px - 1.85, 0.6), (px + 1.85, 0.6)):
    plank("static", "copper", x, py - 1.5, u, 3.0, ROOF, ROOF + 3.05)
plank("static", "copper", px, py - 2.85, 4.3, 0.3, ROOF, ROOF + 3.05)
plank("static", "copper", px, py - 1.3, 4.7, 3.6, ROOF + 3.05, ROOF + 3.3)
lathe("decor", "copper", px, py - 1.3, [(3.1, ROOF + 3.3), (0.02, ROOF + 5.0)], n=4)


# ---- Pitkäsilta, the Long Bridge ------------------------------------------------------------------
# Out along it, the same stretch comes round again: you go in at the far shelter and come out of the near one.
LOOP = (62.0, 88.0)
DECK = 3.3
GAP = (64.0, 66.6)           # the turning in its right-hand parapet, which takes you back
ENDS = (LOOP[0] - 1.6, LOOP[1] + 1.6)

plank("static", "greyGranite", 0, sum(ENDS) / 2, 2 * DECK, ENDS[1] - ENDS[0], -1.2, WALK)
plank("static", "greyGranite", -(DECK - 0.15), sum(ENDS) / 2, 0.3, ENDS[1] - ENDS[0], WALK, WALK + 1.0)
for y0, y1 in ((ENDS[0], GAP[0]), (GAP[1], ENDS[1])):
    plank("static", "greyGranite", DECK - 0.15, (y0 + y1) / 2, 0.3, y1 - y0, WALK, WALK + 1.0)
for y in range(int(ENDS[0]) + 4, int(ENDS[1]), 9):
    plank("decor", "greyGranite", 0, y, 2 * DECK - 0.6, 1.6, -6, -1.2)   # piers
# A carpenter's rule along both its sides, counting from the near shelter.
for side in (-1, 1):
    plank("decor", "rule", side * (DECK + 0.01), sum(ENDS) / 2, 0.02, ENDS[1] - ENDS[0], -0.9, 0.05)
    for k in range(int(ENDS[1] - LOOP[0]) + 1):
        y = LOOP[0] + k
        plank("decor", "darkMetal", side * (DECK + 0.03), y, 0.02, 0.05, (-0.35 if k % 5 else -0.6), 0.05)
        if k % 5 == 0 and k:
            lettering(str(k), "darkMetal", side * (DECK + 0.05), y + side * 0.35, -0.85, 0.34, facing(side, 0))
# Pale green lamps, and one with its glass missing.
for y, side, broken in ((66.0, -1, False), (71.0, 1, True), (75.5, -1, False), (80.0, 1, False), (84.5, -1, False)):
    x = side * (DECK - 0.15)
    rod("decor", "darkMetal", (x, y, WALK + 1.0), (x, y, WALK + 4.4), 0.06)
    rod("decor", "darkMetal", (x, y, WALK + 4.4), (x - side * 0.7, y, WALK + 4.4), 0.04)
    if broken:
        for a in range(4):
            c = (x - side * 0.7 + 0.22 * math.cos(a * math.pi / 2), y + 0.22 * math.sin(a * math.pi / 2))
            rod("decor", "darkMetal", (*c, WALK + 4.35), (*c, WALK + 3.85), 0.015)
    else:
        ball("decor", "greenLight", x - side * 0.7, y, WALK + 4.1, 0.3, n=18)

# The tram shelters at either end hold the doorway.
for y, yaw, back in ((LOOP[0], math.pi, -1), (LOOP[1], 0.0, 1)):
    p.portal("bridge", 0, y, WALK, yaw)
    for side in (-1, 1):
        plank("static", "bottleGreen", side * (1.55 + (DECK - 1.55) / 2), y + 0.5 * back, DECK - 1.55, 2.2, WALK, WALK + 3.05)
    plank("static", "bottleGreen", 0, y + 1.45 * back, 3.1, 0.3, WALK, WALK + 3.05)
    plank("static", "darkMetal", 0, y + 0.3 * back, 2 * DECK + 0.6, 2.6, WALK + 3.05, WALK + 3.35)
    for face in (-1, 1):
        # Its name over both ends.
        edge = y + 0.3 * back + face * 1.3
        plank("decor", "darkMetal", 0, edge + face * 0.05, 3.4, 0.1, WALK + 3.35, WALK + 3.95)
        lettering("Pitkäsilta  Långa bron", "signWhite", 0, edge + face * 0.11, WALK + 3.5, 0.3, facing(0, face))

# The way on and off, round the outside of the near shelter.
plank("static", "redGranite", (2.5 + DECK + 2.6) / 2, (50.0 + ENDS[0]) / 2, DECK + 2.6 - 2.5, ENDS[0] - 50.0, -1, WALK)
plank("static", "redGranite", DECK + 1.3, (ENDS[0] + GAP[1]) / 2, 2.6, GAP[1] - ENDS[0], -1, WALK)

# Beyond the far shelter, the rule, folded. Raising the disc opens it out towards the horizon, each length a step higher
# than the last, so that from the landing you see it climb into the sky over the near shelter.
RULE, BEND, CLIMB = 30.0, 0.5, 1.6
joint = (0.0, ENDS[1])
for k in range(9):
    seg = p.mover(f"rule{k}", pivot=(0, ENDS[1], 0), slide=(joint[0], joint[1] - ENDS[1]), hinge=BEND * k, rise=CLIMB * k) if k else "static"
    joint = (joint[0] - RULE * math.sin(math.radians(BEND * k)), joint[1] + RULE * math.cos(math.radians(BEND * k)))
    half, top, bottom = DECK * (1 - 0.012 * k), WALK - 0.015 * k, -1.2 + 0.015 * k
    y = ENDS[1] + RULE / 2
    plank(seg, "greyGranite", 0, y, 2 * half, RULE, bottom, top)
    for side in (-1, 1):
        plank(seg, "rule", side * (half + 0.01), y, 0.02, RULE, bottom + 0.3, top - 0.07)


# ---- the round corner: a book, with a street printed inside -----------------------------------
SPINE, GUTTER, OPEN = (-18.0, 54.0), 1.8, 38.0
COVER = (-15.6, -5.6)                # where the covers run from, at the spine, and to
TALL = 11.0
SHOP = -13.8                         # the printed shop's doorway, the one thing in the book with any depth
sx, sy = SPINE

cylinder("static", "butterPlaster", sx, sy, 2.6, -1, TALL, n=40)
lathe("static", "copper", sx, sy, [(2.8, TALL), (2.8, TALL + 0.3), (0.02, TALL + 2.6)], n=40)
plank("static", "paleGranite", (-15.4 - 2.5) / 2, sy, 15.4 - 2.5, 2 * GUTTER, -1, WALK)
p.portal("book", SHOP, sy, WALK, math.pi / 2, mat="bottleGreen")
for side in (-1, 1):
    plank("static", "bottleGreen", (SHOP + 0.4 - 15.4) / 2, sy + side * 1.675, SHOP + 0.4 + 15.4, 0.25, WALK, WALK + 3.05)
plank("static", "bottleGreen", (SHOP + 0.4 - 15.4) / 2, sy, SHOP + 0.4 + 15.4, 2 * GUTTER, WALK + 3.05, WALK + 3.7)
lettering("SIVU", "rule", SHOP + 0.47, sy, WALK + 3.18, 0.4, facing(1, 0))


def printed(role, at, length, flip):
    """A street drawn in steep perspective on a cover's inside, getting smaller towards the spine."""
    panel(at, "paper", 0, length, -0.6, TALL, 0.01, role=role)
    t_of = (lambda u: 1 - u / length) if flip else (lambda u: u / length)
    size = lambda u: 1 - 0.68 * t_of(u)
    eave = lambda u: WALK + 9.0 * size(u)
    fronts = ("creamPlaster", "mintPlaster", "butterPlaster", "candyPink")
    u, n = 0.0, 0
    while u < length - 0.05:
        w = 2.7 * size(u + 1.0 if not flip else u)
        u1 = min(u + w, length)
        quad = lambda mat, a, b, za, zb, ya, yb, d: p.add(role, mat, [at(a, za, d), at(b, zb, d), at(b, yb, d), at(a, ya, d)], [(0, 1, 2, 3)])
        quad(fronts[n % len(fronts)], u, u1, WALK, WALK, eave(u), eave(u1), 0.02)
        quad("darkMetal", u, u1, eave(u) - 0.05, eave(u1) - 0.05, eave(u) + 0.12, eave(u1) + 0.12, 0.03)
        for a, b in ((0.18, 0.42), (0.58, 0.82)):
            ua, ub = u + a * (u1 - u), u + b * (u1 - u)
            for f in (0.42, 0.62, 0.8):
                lo, hi = (lambda v: WALK + (f - 0.07) * (eave(v) - WALK)), (lambda v: WALK + (f + 0.07) * (eave(v) - WALK))
                quad("lampLight" if (n + f * 10 + a * 10) % 4 < 1 else "windowGlass", ua, ub, lo(ua), lo(ub), hi(ua), hi(ub), 0.03)
        shop = lambda v: WALK + 0.24 * (eave(v) - WALK)
        quad("windowGlass", u + 0.1 * (u1 - u), u1 - 0.1 * (u1 - u), WALK, WALK, shop(u), shop(u1), 0.03)
        quad("signRed", u + 0.06 * (u1 - u), u1 - 0.06 * (u1 - u),
             shop(u), shop(u1), shop(u) + 0.25 * size(u), shop(u1) + 0.25 * size(u1), 0.04)
        u, n = u1, n + 1


for side in (-1, 1):
    hinge = (COVER[0], sy + side * GUTTER)
    cover = p.mover(f"cover{'sn'[side > 0]}", pivot=(*hinge, 0), hinge=side * OPEN)
    length, mid = COVER[1] - COVER[0], (COVER[0] + COVER[1]) / 2
    plank(cover, "butterPlaster", mid, sy + side * (GUTTER + 0.3), length, 0.6, -0.6, TALL)
    plank(cover, "copper", mid, sy + side * (GUTTER + 0.3), length + 0.2, 0.8, TALL, TALL + 0.35)
    plank(cover, "paper", COVER[1] + 0.03, sy + side * (GUTTER + 0.3), 0.08, 0.5, -0.5, TALL - 0.1)   # the pages' edge
    outside = sy + side * (GUTTER + 0.6)
    a, b = ((COVER[0], outside), (COVER[1], outside)) if side < 0 else ((COVER[1], outside), (COVER[0], outside))
    at = on_wall(a, b)
    for u in bays(length, 1.8):
        for z in (1.2, 3.9, 6.6):
            window(at, u, z, 1.0, 1.7, role=cover)
    inside = sy + side * GUTTER
    a, b = ((COVER[1], inside), (COVER[0], inside)) if side < 0 else ((COVER[0], inside), (COVER[1], inside))
    printed(cover, on_wall(a, b), length, flip=side > 0)

# Out of the printed shop, and into the back of a market stall under the awning.
STALL = (10.2, 28.6)
tx, ty = STALL
plank("static", "greyGranite", 10.1, ty, 3.4, 4.0, -0.3, WALK)
p.portal("book", tx, ty, WALK, -math.pi / 2, mat="signWhite")
STRIPE = 0.34
for side in (-1, 1):
    for k in range(5):
        x = tx - 0.4 + (k + 0.5) * STRIPE
        plank("static", ("trainOrange", "signWhite")[k % 2], x, ty + side * 1.7, STRIPE, 0.12, WALK, WALK + 3.05)
for k in range(10):
    y = ty - 1.7 + (k + 0.5) * STRIPE
    plank("static", ("trainOrange", "signWhite")[k % 2], tx + 1.3, y, 0.12, STRIPE, WALK, WALK + 3.05)
    plank("decor", ("trainOrange", "signWhite")[k % 2], tx + 0.5, y, 2.4, STRIPE, WALK + 3.05, WALK + 3.2)
plank("decor", "paper", tx - 0.46, ty, 0.06, 2.8, WALK + 3.2, WALK + 3.62)
lettering("KIRJAT", "darkMetal", tx - 0.5, ty, WALK + 3.28, 0.3, facing(-1, 0))

# ---- a tram shelter at the end of the walk, for Senaatintori ----------------------------------------
TRAM = WALK_END - 0.8
plank("static", "redGranite", 0, WALK_END + 0.6, 2 * WALK_HALF, 1.2, -1, WALK)
p.portal("tram", 0, TRAM, WALK, 0.0, mat="bottleGreen")
for side in (-1, 1):
    plank("static", "bottleGreen", side * 1.95, TRAM + 0.5, 0.8, 2.2, WALK, WALK + 3.05)
plank("static", "bottleGreen", 0, TRAM + 1.45, 3.1, 0.3, WALK, WALK + 3.05)
plank("static", "darkMetal", 0, TRAM + 0.3, 4.6, 2.6, WALK + 3.05, WALK + 3.35)
for face in (-1, 1):
    edge = TRAM + 0.3 + face * 1.3
    plank("decor", "darkMetal", 0, edge + face * 0.05, 4.2, 0.1, WALK + 3.35, WALK + 3.95)
    lettering("7  Senaatintori  Senatstorget", "signWhite", 0, edge + face * 0.11, WALK + 3.5, 0.3, facing(0, face))

p.start = p.empty("start", "start", (0, 1.2, HIGH), 0)
p.start["reach"] = 96.0
p.finish("hakaniemi", {"stairs": "kurvi", "hall": "marketMorning", "bridge": "marketMorning", "book": "marketMorning",
                      "tram": "whiteNight"})
