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
p.start["reach"] = 70.0
p.finish("senaatintori", {"steps": "whiteNight", "tram": "marketMorning"})
