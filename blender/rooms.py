"""The placeholder hall: where Sörnäinen's doorways lead until the next real location is built.

  blender -b --python-exit-code 1 --python blender/rooms.py -- [--samples 64] [--only glb,refs] [--save]

It stands above the clouds. The station's stairs come out on its floor, and the arch at its far end leads back up
to the square, on the level, so going down and walking on brings you back where you started.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from place import Place  # noqa: E402


def hall():
    p = Place("coldNight")
    half = 13.0
    p.mirror("floor", "checkerFloor", [(-half, half, -half, half)], 0.0, walk=True)
    p.box("slab", "greyGranite", (-half, half), (-half, half), (-1.2, -0.02))
    for i in range(6):
        for j in range(6):
            if i in (0, 5) or j in (0, 5):
                x, y = -12.25 + i * 4.9, -12.25 + j * 4.9
                p.box(f"pillar_{i}{j}", "redGranite", (x - 0.5, x + 0.5), (y - 0.5, y + 0.5), (-0.6, 6.5), bevel=0.04)
    for n, (x, y) in enumerate((((-half, half), (-13, -11.5)), ((-half, half), (11.5, 13)),
                                ((-13, -11.5), (-11.5, 11.5)), ((11.5, 13), (-11.5, 11.5)))):
        p.box(f"beam_{n}", "greyGranite", x, y, (6.5, 7.4))
    p.portal("stairs", -6.5, -7.0, 0, math.pi)
    p.portal("arch", 6.5, 7.5, 0, 0)
    p.add_disc(0, 0, 0)
    p.start = p.empty("start", "start", (0, -10, 0), 0)
    p.finish("hall", "kurvi")


hall()
