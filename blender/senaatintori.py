"""Senaatintori as a dream of itself: the steps go down through the sea, and you can still see the bottom one
(Codex's line, docs/dream-brief.md, question 7).

  blender -b --python-exit-code 1 --python blender/senaatintori.py -- [--samples 64] [--only glb,refs] [--save]

The square has gone under the sea. What's left: the white cathedral on its terrace, its great steps, the emperor on his
pedestal, and the two long yellow buildings either side, standing in the water.

The steps don't stop at the sea. Down the middle they go on through it, between walls of water, to a last step and a door
at the bottom. That door opens out of the cathedral's own door at the top, so whoever goes down comes out at the top
of the steps again, going down. Looking down from the top you see the steps start again through the door at the bottom.

What the disc does: the sea stands up higher either side of the steps, the cathedral's domes lift off and float, and the
emperor turns round to watch the steps.

A jetty from the foot of the steps goes out over the water to Kauppatori, the market square. Its stalls are moored
along the quay on rafts, and the disc sends them drifting out to sea. Havis Amanda has left her fountain to the sea
lions and swims round the harbour once a lap; the big wheel turns once a lap; Uspenski stands on its rock across the
water. The Old Market Hall is small outside and five times as long inside.

A tram shelter on the terrace leads to Hakaniemi, to the end of its walk.

Axes: Y runs up the steps, towards the cathedral. Z 0 is the sea.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import ball, building, cloth, cylinder, facing, lathe, lettering, on_wall, outset, prism, rod, window  # noqa: E402
from parts import plank as box  # noqa: E402
from place import DOOR_H, FRAME, Place  # noqa: E402

p = building(Place("whiteNight"), seed=1852)   # the year the cathedral was finished


def plank(role, mat, x, y, u, v, z0, z1, yaw=0.0, base=None):
    """A box, closed underneath if it's off the ground."""
    box(role, mat, x, y, u, v, z0, z1, yaw, base=z0 > 0.2 if base is None else base)


RISE, TREAD = 0.17, 0.4
UP = 44                      # steps from the sea to the terrace
DOWN = 60                    # and on down through it
TERRACE = UP * RISE          # the terrace's height
FOOT = 20.0 - UP * TREAD     # where the steps reach the sea
WIDE, NARROW = 18.0, 4.0     # half the width of the steps, and of the way on down
DEEP = -DOWN * RISE          # the last step's height
BOTTOM = FOOT - DOWN * TREAD  # where the last flight ends
LAST = (BOTTOM - 4.6, BOTTOM)  # the last step, a landing, which the door is at the far end of
SEA_WALL = 1.2               # how far the water walls stand above the sea, before the disc lifts them
CHURCH = (-14.0, 14.0, 27.0, 55.0)   # the cathedral's body
DOME = (0.0, 41.0)
TOWERS = [(-10.0, 31.0), (10.0, 31.0), (-10.0, 51.0), (10.0, 51.0)]
ROOF = TERRACE + 15.0


# ---- the sea --------------------------------------------------------------------------------
# Everywhere, except under the terrace and the steps, and where the way down goes through it.
p.mirror("sea", "water", [(-3000, 3000, -3000, LAST[0] - 0.6), (-3000, 3000, 60.0, 3000),
                          (-3000, -WIDE - 4, 20.0, 60.0), (WIDE + 4, 3000, 20.0, 60.0),
                          (-3000, -NARROW - 0.6, LAST[0] - 0.6, FOOT), (NARROW + 0.6, 3000, LAST[0] - 0.6, FOOT),
                          (-3000, -WIDE, FOOT, 20.0), (WIDE, 3000, FOOT, 20.0)], 0.0, walk=False)


# ---- the steps, the terrace and the way down -------------------------------------------------
def riser(y, half, top):
    """The face of a step in darker stone, so that from above you can count them."""
    p.add("decor", "greyGranite", [(-half, y - 0.005, top - RISE), (half, y - 0.005, top - RISE), (half, y - 0.005, top - 0.015),
                                   (-half, y - 0.005, top - 0.015)], [(0, 1, 2, 3)])   # one face: a top would catch the sun


plank("static", "paleGranite", 0, 40.0, 2 * (WIDE + 4), 40.0, -1.5, TERRACE)   # the terrace, y 20 to 60
for i in range(UP):
    y = 20.0 - (i + 0.5) * TREAD
    plank("static", "paleGranite", 0, y, 2 * WIDE, TREAD, -1.5, TERRACE - (i + 1) * RISE)
    riser(y - TREAD / 2, WIDE, TERRACE - (i + 1) * RISE)
for j in range(DOWN):
    y = FOOT - (j + 0.5) * TREAD
    plank("static", "paleGranite", 0, y, 2 * NARROW, TREAD, DEEP - 1.5, -(j + 1) * RISE)
    riser(y - TREAD / 2, NARROW, -(j + 1) * RISE)
plank("static", "paleGranite", 0, sum(LAST) / 2, 2 * NARROW, LAST[1] - LAST[0], DEEP - 1.5, DEEP)
for x in (-NARROW + 0.12, NARROW - 0.12):   # light along the last step's edge, so you can see it from the top
    plank("decor", "coldLight", x, sum(LAST) / 2, 0.08, LAST[1] - LAST[0], DEEP, DEEP + 0.02)
plank("decor", "coldLight", 0, LAST[1] - 0.06, 2 * NARROW, 0.08, DEEP, DEEP + 0.02)

# The sea stands either side of the way down, like walls, and at its end.
for side in (-1, 1):
    plank("static", "poolWater", side * (NARROW + 0.3), (LAST[0] - 0.6 + FOOT) / 2, 0.6, FOOT - LAST[0] + 0.6,
          DEEP - 1.5, SEA_WALL)
plank("static", "poolWater", 0, LAST[0] - 0.3, 2 * NARROW + 1.2, 0.6, DEEP - 1.5, SEA_WALL)
# Above the sea, the walls' tops, which the disc lifts higher.
crest = p.mover("crest", rise=4.5, casts=False)
for side in (-1, 1):
    plank(crest, "poolWater", side * (NARROW + 0.3), (LAST[0] - 0.6 + FOOT) / 2, 0.6, FOOT - LAST[0] + 0.6,
          SEA_WALL - 0.4, SEA_WALL, base=True)
    plank(crest, "porcelain", side * (NARROW + 0.3), (LAST[0] - 0.6 + FOOT) / 2, 0.64, FOOT - LAST[0] + 0.6,
          SEA_WALL, SEA_WALL + 0.12, base=True)   # foam
plank(crest, "poolWater", 0, LAST[0] - 0.3, 2 * NARROW + 1.2, 0.6, SEA_WALL - 0.4, SEA_WALL, base=True)
plank(crest, "porcelain", 0, LAST[0] - 0.3, 2 * NARROW + 1.24, 0.64, SEA_WALL, SEA_WALL + 0.12, base=True)
# Below the crest, water fills in up to it, so the wall stays whole as it rises. Modelled at its full height.
fill = p.mover("fill", pivot=(0, 0, SEA_WALL - 1.0), fold=0.6 / 5.1, casts=False)
for side in (-1, 1):
    plank(fill, "poolWater", side * (NARROW + 0.3), (LAST[0] - 0.6 + FOOT) / 2, 0.58, FOOT - LAST[0] + 0.58,
          SEA_WALL - 1.0, SEA_WALL + 4.1, base=True)
plank(fill, "poolWater", 0, LAST[0] - 0.3, 2 * NARROW + 1.18, 0.58, SEA_WALL - 1.0, SEA_WALL + 4.1, base=True)

# Lamps down the way, on the water walls.
for j in range(4, DOWN, 9):
    y = FOOT - j * TREAD
    for side in (-1, 1):
        x = side * (NARROW - 0.05)
        z = -(j + 1) * RISE + 2.6
        rod("decor", "darkMetal", (x, y, z), (x - side * 0.5, y, z), 0.03)
        ball("decor", "greenLight", x - side * 0.5, y, z - 0.25, 0.2, n=14)

# The door at the bottom.
p.portal("steps", 0, LAST[0] + 0.7, DEEP, math.pi, mat="paleGranite")


# ---- the cathedral ---------------------------------------------------------------------------
x0, x1, y0, y1 = CHURCH
body = [(x0, y0 + 4), (-8, y0 + 4), (-8, y0), (8, y0), (8, y0 + 4), (x1, y0 + 4), (x1, y1 - 4), (8, y1 - 4), (8, y1),
        (-8, y1), (-8, y1 - 4), (x0, y1 - 4)]
prism("static", "railWhite", body, TERRACE, ROOF)
for a, b in zip(body, body[1:] + body[:1]):
    at = on_wall(a, b)
    length = math.dist(a, b)
    for u in [length * (k + 0.5) / max(1, round(length / 4.5)) for k in range(max(1, round(length / 4.5)))]:
        if abs((a[0] + b[0]) / 2) < 1 and a[1] == y0 and abs(u - length / 2) < 2.5:
            continue   # the door
        window(at, u, TERRACE + 7.5, 1.3, 3.2, frame="whitePlaster", cross=0.3)
prism("decor", "whitePlaster", outset(body, 0.2), ROOF - 1.2, ROOF - 0.6)
# The portico: six columns and a pediment, and the door behind it.
for k in range(6):
    x = -7.5 + 3.0 * k
    cylinder("static", "railWhite", x, y0 - 4.6, 0.65, TERRACE, ROOF - 1.6, n=20)
    plank("decor", "whitePlaster", x, y0 - 4.6, 1.6, 1.6, ROOF - 1.6, ROOF - 1.2)
plank("decor", "railWhite", 0, y0 - 2.6, 17.4, 5.6, ROOF - 1.2, ROOF)
p.add("decor", "railWhite", [(-8.7, y0 - 5.4, ROOF), (8.7, y0 - 5.4, ROOF), (0, y0 - 5.4, ROOF + 4.2),
                             (-8.7, y0, ROOF), (8.7, y0, ROOF), (0, y0, ROOF + 4.2)],
      [(0, 1, 2), (4, 3, 5), (1, 4, 5, 2), (3, 0, 2, 5)])
plank("decor", "darkMetal", 0, y0 - 0.04, 4.4, 0.08, TERRACE, TERRACE + DOOR_H + FRAME + 1.2)   # the great door's shadow
p.portal("steps", 0, y0 - 0.52, TERRACE, 0.0, mat="whitePlaster")


def dome(role, x, y, z, r, lantern):
    """A drum, a green dome on it and a lantern with a gold ball."""
    lathe(role, "copper", x, y, [(r * math.cos(math.radians(a)), z + r * 1.1 * math.sin(math.radians(a))) for a in range(0, 91, 6)], n=40)
    cylinder(role, "railWhite", x, y, lantern, z + 1.1 * r - 0.2, z + 1.1 * r + 2.2 * lantern, n=16)
    lathe(role, "copper", x, y, [(lantern * 1.2, z + 1.1 * r + 2.2 * lantern), (0.01, z + 1.1 * r + 3.4 * lantern)], n=16)
    ball(role, "rule", x, y, z + 1.1 * r + 3.7 * lantern, 0.32 * lantern + 0.1, n=14)
    # Lit underneath, for when it's floating.
    p.add(role, "lampLight", [(x + r * math.cos(a * math.pi / 20), y + r * math.sin(a * math.pi / 20), z) for a in range(40)], [tuple(range(39, -1, -1))])


# Drums stay; the domes lift off them as the disc goes up, the big one highest, and the lit inside shows.
cylinder("static", "railWhite", *DOME, 7.0, ROOF, ROOF + 6.5, n=48)
p.add("decor", "lampLight", [(DOME[0] + 6.9 * math.cos(a * math.pi / 24), DOME[1] + 6.9 * math.sin(a * math.pi / 24), ROOF + 6.52) for a in range(48)], [tuple(range(48))])
for k in range(16):
    a = 2 * math.pi * (k + 0.5) / 16
    at = lambda u, z, d, a=a: (DOME[0] + (7.0 + d) * math.cos(a) - u * math.sin(a), DOME[1] + (7.0 + d) * math.sin(a) + u * math.cos(a), z)
    window(at, 0, ROOF + 1.6, 1.0, 3.2, frame=None)
big = p.mover("dome", pivot=(*DOME, 0), rise=16.0)
dome(big, *DOME, ROOF + 6.5, 7.2, 1.2)
for n, (x, y) in enumerate(TOWERS):
    cylinder("static", "railWhite", x, y, 2.4, ROOF, ROOF + 4.0, n=24)
    p.add("decor", "lampLight", [(x + 2.3 * math.cos(a * math.pi / 12), y + 2.3 * math.sin(a * math.pi / 12), ROOF + 4.02) for a in range(24)], [tuple(range(24))])
    small = p.mover(f"tower{n}", pivot=(x, y, 0), rise=7.0 + 2.5 * n)
    dome(small, x, y, ROOF + 4.0, 2.5, 0.55)


# ---- the emperor, in the sea where the square was --------------------------------------------
EMPEROR = (-12.5, -6.0)
ex, ey = EMPEROR
plank("decor", "darkGranite", ex, ey, 6.5, 6.5, -1, 1.4)
plank("decor", "redGranite", ex, ey, 3.6, 3.6, 1.4, 5.0)
plank("decor", "darkGranite", ex, ey, 4.2, 4.2, 5.0, 5.5)
emperor = p.mover("emperor", pivot=(ex, ey, 0), hinge=87.0)   # from looking out to sea, to pointing up the steps
cylinder(emperor, "darkMetal", ex, ey, 1.5, 5.5, 9.0, n=16, r1=0.75)        # his greatcoat, twice life size
cylinder(emperor, "darkMetal", ex, ey, 0.7, 9.0, 10.3, n=16, r1=0.6)
ball(emperor, "darkMetal", ex, ey, 10.85, 0.52, n=14)
rod(emperor, "darkMetal", (ex + 0.5, ey - 0.2, 9.5), (ex + 1.3, ey - 1.0, 8.5), 0.16)   # a hand out


# ---- the two long yellow buildings, standing in the water --------------------------------------
for side in (-1, 1):
    inner, outer = side * 30.0, side * 44.0
    plan = [(min(inner, outer), -24.0), (max(inner, outer), -24.0), (max(inner, outer), 52.0), (min(inner, outer), 52.0)]
    prism("decor", "butterPlaster", plan, -2.0, 15.0)
    prism("decor", "whitePlaster", outset(plan, 0.15), 14.4, 15.0)
    prism("decor", "greyRoof", plan, 15.0, 18.0, top=outset(plan, -2.5))
    face = ((inner, 52.0), (inner, -24.0)) if side > 0 else ((inner, -24.0), (inner, 52.0))
    at = on_wall(*face)
    for u in [1.5 + 2.6 * k for k in range(29)]:
        for z in (0.9, 5.2, 9.7):
            if abs(u - 38.0) > 7.5 or z < 1:
                window(at, u, z, 1.15, 2.6, frame="whitePlaster", cross=0.3)
    # A portico in the middle of each, its columns standing in the sea.
    for k in range(4):
        u = 38.0 - 4.5 + 3.0 * k
        x, y, _ = at(u, 0, 1.6)
        cylinder("decor", "railWhite", x, y, 0.5, -1.0, 12.6, n=16)
    cloth("decor", "railWhite", [at(32.4, 12.6, 0), at(43.6, 12.6, 0), at(38.0, 15.8, 0), at(32.4, 12.6, 2.4), at(43.6, 12.6, 2.4), at(38.0, 15.8, 2.4)],
          [(3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)])


# ---- down to the water: a jetty to Kauppatori, the market square ------------------------------------
QUAY = 0.12                  # the jetty's and the market's height, one low step up from the sea
JETTY = (9.5, 14.5)          # from the foot of the steps, out over the sea
MARKET = (0.0, 70.0, -95.0, -40.0)
mx0, mx1, my0, my1 = MARKET
plank("static", "greyGranite", sum(JETTY) / 2, (FOOT + my1) / 2, JETTY[1] - JETTY[0], FOOT - my1, -1, QUAY)
plank("static", "paleGranite", (mx0 + mx1) / 2, (my0 + my1) / 2, mx1 - mx0, my1 - my0, -1, QUAY)
for x0, x1, y0, y1 in ((mx0, mx1, my0 - 0.25, my0), (mx0, mx1, my1, my1 + 0.25), (mx0 - 0.25, mx0, my0, my1), (mx1, mx1 + 0.25, my0, my1)):
    if y1 > my1 and x0 < JETTY[1] and x1 > JETTY[0]:
        for a, b in ((x0, JETTY[0]), (JETTY[1], x1)):   # the kerb, open where the jetty comes in
            plank("decor", "greyGranite", (a + b) / 2, (y0 + y1) / 2, b - a, y1 - y0, -0.6, QUAY + 0.06)
    else:
        plank("decor", "greyGranite", (x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, -0.6, QUAY + 0.06)


def lamp(x, y, z, side=1.0):
    rod("decor", "darkMetal", (x, y, z), (x, y, z + 4.2), 0.06)
    ball("decor", "lampLight", x, y, z + 4.45, 0.3, n=16)


for y in (-6.0, -18.0, -30.0):
    for x in JETTY:
        lamp(x - 0.2 * (1 if x > 12 else -1), y, QUAY)
for x, y in ((8, -45), (30, -45), (52, -45), (66, -60), (66, -80), (40, -92)):
    lamp(x, y, QUAY)

# The stalls, orange tents on rafts, moored along the quay. Raising the disc sends them drifting out to sea.
for i in range(9):
    x = 6.0 + 7.5 * i
    stall = p.mover(f"stall{i}", pivot=(x, my0 - 3.2, 0), slide=((x - 36.0) * 0.7, -24.0 - 11.0 * (i % 3)),
                    hinge=(i * 37) % 50 - 25.0)
    plank(stall, "coffee", x, my0 - 3.2, 5.0, 4.0, -0.35, 0.18, base=True)                 # the raft
    plank(stall, "railWhite", x, my0 - 1.9, 3.8, 0.9, 0.18, 1.15, base=True)               # the counter, facing the quay
    for dx in (-1.9, 1.9):
        for dy in (-1.4, 1.4):
            rod(stall, "darkMetal", (x + dx, my0 - 3.2 + dy, 0.18), (x + dx, my0 - 3.2 + dy, 2.5), 0.04)
    prism(stall, "metroYellow", [(x - 2.4, my0 - 5.4), (x + 2.4, my0 - 5.4), (x + 2.4, my0 - 1.0), (x - 2.4, my0 - 1.0)], 2.4, 3.7,
          top=[(x - 0.2, my0 - 3.4), (x + 0.2, my0 - 3.4), (x + 0.2, my0 - 3.0), (x - 0.2, my0 - 3.0)])
    p.add(stall, "metroYellow", [(x - 2.4, my0 - 1.0, 2.4), (x + 2.4, my0 - 1.0, 2.4), (x + 2.4, my0 - 5.4, 2.4), (x - 2.4, my0 - 5.4, 2.4)], [(0, 1, 2, 3)])
    for k, (dx, colour) in enumerate(((-1.0, "trainOrange"), (0.0, "mint"), (1.0, "candyPink"))):   # what's for sale
        ball(stall, colour, x + dx, my0 - 1.9, 1.32, 0.18 + 0.03 * k, n=12)

# Havis Amanda has left her fountain. The sea lions are still there, round the empty top, and she swims round the
# harbour once a lap.
FOUNTAIN = (40.0, -62.0)
fx, fy = FOUNTAIN
lathe("static", "paleGranite", fx, fy, [(4.6, QUAY), (4.6, 0.85), (4.2, 0.85), (4.2, 0.5)], n=48)
p.add("decor", "poolWater", [(fx + 4.2 * math.cos(a * math.pi / 24), fy + 4.2 * math.sin(a * math.pi / 24), 0.5) for a in range(48)], [tuple(range(48))])
cylinder("static", "redGranite", fx, fy, 1.2, 0.5, 2.6, n=24)
cylinder("decor", "redGranite", fx, fy, 0.75, 2.6, 4.6, n=24, r1=0.55)
lathe("decor", "copper", fx, fy, [(0.9, 4.6), (1.0, 4.75), (0.5, 4.85)], n=24)   # the seaweed she stood on
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2
    lx, ly = fx + 1.75 * math.cos(a), fy + 1.75 * math.sin(a)
    ball("decor", "darkMetal", lx, ly, 0.95, 0.5, squash=0.8, n=16)
    ball("decor", "darkMetal", lx + 0.4 * math.cos(a), ly + 0.4 * math.sin(a), 1.45, 0.28, n=12)   # looking out
HARBOUR, SWIM = (97.0, -64.0), 15.0
amanda = p.mover("amanda", pivot=(*HARBOUR, 0), spin=1, casts=False)
ax, ay = HARBOUR[0] + SWIM, HARBOUR[1]
K = 2.5                      # far bigger than her statue, so you can see her from the quay
for k, (dy, r, z) in enumerate(((1.45, 0.32, 0.45), (0.85, 0.42, 0.25), (0.2, 0.46, 0.12), (-0.5, 0.4, 0.05), (-1.2, 0.3, 0.0), (-1.8, 0.2, 0.0))):
    ball(amanda, "copper", ax, ay + K * dy, K * z, K * r, squash=0.8, n=16)   # head first, round the circle
for side in (-1, 1):
    rod(amanda, "copper", (ax + K * side * 0.35, ay + K * 0.9, K * 0.35), (ax + K * side * 1.0, ay + K * 1.7, K * 0.6), K * 0.09)   # arms out
plank(amanda, "copper", ax, ay - K * 2.35, K * 1.1, K * 0.5, -0.1, K * 0.08, base=True)   # the tail's fin

# The big wheel at the market's far end, turning once a lap.
WHEEL, RIM = (84.0, -30.0, 22.0), 18.0
wx, wy, wz = WHEEL
for side in (-1, 1):
    plank("decor", "greyGranite", wx + side * 3.5, wy, 2.5, 22.0, -1, 0.6)
    for end in (-1, 1):
        rod("decor", "railWhite", (wx + side * 3.5, wy + end * 10.0, 0.6), (wx + side * 1.2, wy, wz), 0.25)
rod("decor", "railWhite", (wx - 1.2, wy, wz), (wx + 1.2, wy, wz), 0.5)
wheel = p.mover("wheel", pivot=WHEEL, roll=1, axis=0.0, casts=False)
SPOKES = 24
rim = [(wx, wy + RIM * math.cos(2 * math.pi * k / SPOKES), wz + RIM * math.sin(2 * math.pi * k / SPOKES)) for k in range(SPOKES)]
for k, q in enumerate(rim):
    rod(wheel, "railWhite", q, rim[(k + 1) % SPOKES], 0.18)
    rod(wheel, "railWhite", (wx, wy, wz), q, 0.07)
    ball(wheel, "lampLight" if k % 3 else "clothPink", q[0], q[1], q[2], 1.0, n=14)

# Uspenski, across the water on its rock, red brick under gold onions.
USPENSKI = (160.0, -45.0)
ux, uy = USPENSKI
for k, (dx, dy, r) in enumerate(((0, 0, 14), (-9, 6, 9), (8, -7, 10), (11, 8, 8), (-6, -9, 8))):
    ball("decor", "darkGranite", ux + dx, uy + dy, -2.0, r, squash=0.45, n=20)
prism("decor", "brick", [(ux - 9, uy - 6), (ux + 9, uy - 6), (ux + 9, uy + 6), (ux - 9, uy + 6)], 3.5, 18.0)
prism("decor", "greyRoof", [(ux - 9, uy - 6), (ux + 9, uy - 6), (ux + 9, uy + 6), (ux - 9, uy + 6)], 18.0, 20.0,
      top=[(ux - 6, uy - 3), (ux + 6, uy - 3), (ux + 6, uy + 3), (ux - 6, uy + 3)])


def onion(x, y, z, r):
    profile = [(r * f, z + r * h) for f, h in ((1.0, 0), (1.25, 0.5), (1.2, 1.0), (0.8, 1.6), (0.3, 2.1), (0.05, 2.5))]
    lathe("decor", "rule", x, y, profile, n=24)
    rod("decor", "rule", (x, y, z + 2.5 * r), (x, y, z + 3.4 * r), 0.05 * r)


cylinder("decor", "brick", ux, uy, 3.2, 18.0, 27.0, n=24)
onion(ux, uy, 27.0, 3.0)
for dx, dy in ((-6, -3.5), (6, -3.5), (-6, 3.5), (6, 3.5)):
    cylinder("decor", "brick", ux + dx, uy + dy, 1.4, 18.0, 22.0, n=16)
    onion(ux + dx, uy + dy, 22.0, 1.3)
cylinder("decor", "brick", ux - 12, uy, 2.2, 3.5, 26.0, n=16)   # the bell tower
onion(ux - 12, uy, 26.0, 1.8)


# ---- the Old Market Hall: small outside, and a long way inside ----------------------------------------
OLD = (2.0, 16.0, -90.0, -82.0)
ox0, ox1, oy0, oy1 = OLD
DOOR = ((ox0 + ox1) / 2, oy1 + 0.52)
hall = [(ox0, oy0), (ox1, oy0), (ox1, oy1), (ox0, oy1)]
prism("static", "brick", hall, QUAY, 6.0)
for z in (0.9, 3.4, 5.6):
    prism("decor", "whitePlaster", outset(hall, 0.06), QUAY + z, QUAY + z + 0.3, cap=False)
prism("decor", "greyRoof", outset(hall, 0.4), 6.0, 8.6, top=[(ox0 + 4, (oy0 + oy1) / 2 - 0.05), (ox1 - 4, (oy0 + oy1) / 2 - 0.05),
                                                           (ox1 - 4, (oy0 + oy1) / 2 + 0.05), (ox0 + 4, (oy0 + oy1) / 2 + 0.05)])
cloth("decor", "brick", [(DOOR[0] - 3, oy1 + 0.01, 6.0), (DOOR[0] + 3, oy1 + 0.01, 6.0), (DOOR[0], oy1 + 0.01, 8.4)], [(0, 1, 2)])   # the gable
for a, b in zip(hall, hall[1:] + hall[:1]):
    at = on_wall(a, b)
    length = math.dist(a, b)
    for u in [length * (k + 0.5) / max(1, round(length / 2.4)) for k in range(max(1, round(length / 2.4)))]:
        if b[1] == oy1 and abs(a[0] + (b[0] - a[0]) * u / length - DOOR[0]) < 2.2:
            continue
        window(at, u, QUAY + 1.6, 0.9, 1.7, frame="whitePlaster", cross=0.3)
lettering("VANHA KAUPPAHALLI", "railWhite", DOOR[0], oy1 + 0.08, QUAY + DOOR_H + FRAME + 0.45, 0.42, facing(0, 1))
p.portal("oldhall", *DOOR, QUAY, math.pi, mat="coffee")

# Inside, under the sea where nobody can see it from outside: the same width, five times as long.
IN = (-150.0, -200.0, -40.0)
ix, iy, iz = IN
LONG, HALF, HIGH = 62.0, 7.0, 9.0
plank("static", "redGranite", ix, iy - LONG / 2 + 0.75, 2 * HALF, LONG + 1.5, iz - 1, iz)
for side in (-1, 1):
    plank("static", "whitePlaster", ix + side * (HALF + 0.15), iy - LONG / 2 + 0.75, 0.3, LONG + 1.5, iz, iz + HIGH)
plank("static", "whitePlaster", ix, iy - LONG - 0.15, 2 * HALF + 0.6, 0.3, iz, iz + HIGH)
plank("static", "whitePlaster", ix, iy + 0.67, 2 * HALF + 0.6, 0.3, iz, iz + HIGH)
plank("static", "coffee", ix, iy - LONG / 2 + 0.75, 2 * HALF + 0.6, LONG + 1.8, iz + HIGH, iz + HIGH + 0.4, base=True)
plank("decor", "coldLight", ix, iy - LONG / 2, 2.4, LONG - 2, iz + HIGH - 0.02, iz + HIGH)   # the skylight
p.add("decor", "lampLight", [(ix - 3.5, iy - LONG + 0.02, iz + 2), (ix + 3.5, iy - LONG + 0.02, iz + 2), (ix + 3.5, iy - LONG + 0.02, iz + 6.5),
                             (ix, iy - LONG + 0.02, iz + 8.2), (ix - 3.5, iy - LONG + 0.02, iz + 6.5)], [(0, 1, 2, 3, 4)])   # a bright window at the end
WARES = ["KALA", "LEIPÄ", "JUUSTO", "KAHVI", "LIHA", "MARJAT", "SIENET", "HUNAJA"]
for k in range(8):
    y = iy - 6.0 - 7.0 * k
    for side in (-1, 1):
        x = ix + side * 4.6
        plank("static", "coffee", x, y, 2.4, 4.2, iz, iz + 1.0)
        plank("decor", "railWhite", x, y, 2.5, 4.3, iz + 1.0, iz + 1.06)
        plank("decor", "coffee", ix + side * 6.3, y, 0.8, 4.2, iz, iz + 3.0)                  # shelves at the back
        for dz in (1.2, 2.1):
            for dy in (-1.2, 0, 1.2):
                ball("decor", ("trainOrange", "mint", "candyPink", "butterPlaster")[(k + int(dz) + int(dy + 2)) % 4], ix + side * 6.0, y + dy, iz + dz, 0.22, n=10)
        word = WARES[(k * 2 + (side > 0)) % len(WARES)]
        plank("decor", "railWhite", ix + side * 3.35, y, 0.08, 2.6, iz + 3.4, iz + 4.0)
        lettering(word, "darkMetal", ix + side * 3.3, y, iz + 3.52, 0.36, facing(-side, 0))
        ball("decor", "lampLight", ix + side * 3.6, y, iz + 5.2, 0.3, n=14)
        rod("decor", "darkMetal", (ix + side * 3.6, y, iz + 5.5), (ix + side * 3.6, y, iz + HIGH), 0.02)
    for side in (-1, 1):
        plank("decor", "coffee", ix + side * (HALF - 0.2), y + 3.5, 0.4, 0.4, iz, iz + HIGH)   # pillars
p.portal("oldhall", ix, iy, iz, 0.0, mat="coffee")


# ---- the tram shelter, on the terrace --------------------------------------------------------
# Turned so that whoever comes out of it looks down the steps to the sea.
SHELTER, AWAY = (18.8, 23.6), facing(-0.8, -0.6)
c, s = math.cos(AWAY), math.sin(AWAY)
local = lambda u, v: (SHELTER[0] + u * c - v * s, SHELTER[1] + u * s + v * c)   # u across its door, v back into it
p.portal("tram", *SHELTER, TERRACE, AWAY, mat="bottleGreen")
for side in (-1, 1):
    plank("static", "bottleGreen", *local(side * 1.95, 0.5), 0.8, 2.2, TERRACE, TERRACE + 3.05, yaw=AWAY)
plank("static", "bottleGreen", *local(0, 1.45), 3.1, 0.3, TERRACE, TERRACE + 3.05, yaw=AWAY)
plank("static", "darkMetal", *local(0, 0.3), 4.6, 2.6, TERRACE + 3.05, TERRACE + 3.35, yaw=AWAY)
for face in (-1, 1):
    edge = 0.3 + face * 1.3
    plank("decor", "darkMetal", *local(0, edge + face * 0.05), 4.2, 0.1, TERRACE + 3.35, TERRACE + 3.95, yaw=AWAY)
    lettering("7  Hakaniemi  Hagnäs", "signWhite", *local(0, edge + face * 0.11), TERRACE + 3.5, 0.3, AWAY + (math.pi if face > 0 else 0))

p.add_disc(12.0, 22.6, TERRACE)

p.start = p.empty("start", "start", (*local(0, -1.0), TERRACE), math.atan2(0.8, -0.6))
p.start["reach"] = 120.0
p.finish("senaatintori", {"steps": "whiteNight", "tram": "marketMorning"})
