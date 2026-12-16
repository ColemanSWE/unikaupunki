"""Two placeholder rooms that can't be joined the way they are: the test of walking through a portal.

  blender -b --python-exit-code 1 --python blender/rooms.py -- [--samples 64] [--only glb,refs] [--save]

The shore is a granite quay in still water. Its stairs go down below the sea and come out in the hall, which
stands above the clouds. An arch at the far end of the hall leads back up to the quay, on the level, so going
down and walking on brings you back where you started.

Out: public/scenes/rooms/{shore,hall}.glb, and for scripts/compare.mjs blender/out/rooms/<place>_<pct>.png
(the arrival view, with the disc at that height). Portals are flat colour in those.

Objects carry a `role` the browser reads:
  static   stands still, and is what you walk on and bump into
  mirror   the place's one reflecting plane: water, or a polished floor (`walk` 1 if you can stand on it)
  disc     the playable disc, with its `travel` in metres
  portal   an empty at the middle of a threshold, its local -Y facing whoever is about to go in
  start    an empty where the visitor arrives, its local +Y the way they face
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bryce_look as BL  # noqa: E402

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default):
    return ARGV[ARGV.index(name) + 1] if name in ARGV else default


SAMPLES = int(arg("--samples", 0)) or None
ONLY = arg("--only", "glb,refs").split(",")
PUBLIC = os.path.join(BL.ROOT, "public", "scenes", "rooms")
OUT = os.path.join(BL.ROOT, "blender", "out", "rooms")

DOOR_W, DOOR_H = 2.4, 2.7     # every portal's opening; both ends of a pair have to match
FRAME, DEPTH = 0.35, 0.8      # the portal sits halfway through the frame's depth
EYE = 1.6                     # the same as EYE_HEIGHT in src/scene/player.ts
FOV = math.radians(55)        # vertical; the same as in src/scene/view.ts


class Place:
    def __init__(self, sky):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.sky = sky
        self.mats = {}
        self.portals = []
        self.disc = None
        self.start = None

    def mat(self, name):
        if name not in self.mats:
            self.mats[name] = BL.material(name, self.sky)
        return self.mats[name]

    def keep(self, name, mat, role, bevel=0.0, smooth=False, at_origin=True):
        """Applies the last primitive's transform. At the origin, textures run on from one object to the next."""
        o = bpy.context.active_object
        o.name = o.data.name = name
        o["role"] = role
        bpy.ops.object.transform_apply(location=at_origin, rotation=True, scale=True)
        if bevel:
            mod = o.modifiers.new("Bevel", "BEVEL")
            mod.width = bevel
            mod.segments = 2
            bpy.ops.object.modifier_apply(modifier="Bevel")
        o.data.materials.append(self.mat(mat))
        if smooth:
            bpy.ops.object.shade_smooth()
        return o

    def box(self, name, mat, x, y, z, bevel=0.0):
        size = (x[1] - x[0], y[1] - y[0], z[1] - z[0])
        bpy.ops.mesh.primitive_cube_add(size=1, location=(sum(x) / 2, sum(y) / 2, sum(z) / 2), scale=size)
        return self.keep(name, mat, "static", bevel)

    def mirror(self, name, mat, rects, z, walk):
        """One mesh from several rectangles (x0, x1, y0, y1), so it can have a hole."""
        verts = [(x, y, z) for x0, x1, y0, y1 in rects for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], [tuple(range(i, i + 4)) for i in range(0, len(verts), 4)])
        me.materials.append(self.mat(mat))
        o = bpy.data.objects.new(name, me)
        o["role"] = "mirror"
        o["walk"] = int(walk)
        self.scene.collection.objects.link(o)

    def add_disc(self, x, y, ground):
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=1.5, depth=0.5, location=(x, y, ground + 0.25))
        self.keep("plinth", "greyGranite", "static", bevel=0.04)
        travel = (ground + 1.1, ground + 3.7)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1, location=(x, y, travel[0]),
                                             scale=(0.95, 0.95, 0.35))
        self.disc = self.keep("disc", "chrome", "disc", smooth=True, at_origin=False)
        self.disc["travel"] = travel

    def empty(self, name, role, loc, yaw):
        o = bpy.data.objects.new(name, None)
        o["role"] = role
        o.location = loc
        o.rotation_euler = (0, 0, yaw)
        self.scene.collection.objects.link(o)
        return o

    def portal(self, pair, x, y, z, yaw):
        """The threshold and its frame. yaw 0 faces -Y: you go in walking +Y. Only quarter turns."""
        o = self.empty(f"portal_{pair}", "portal", (x, y, z), yaw)
        o["pair"], o["width"], o["height"] = pair, DOOR_W, DOOR_H
        self.portals.append(o)
        c, s = round(math.cos(yaw)), round(math.sin(yaw))

        def part(name, u, w):   # u across the opening, w up
            v = (-DEPTH / 2, DEPTH / 2)
            xs = sorted((x + u[i] * c - v[i] * s for i in (0, 1)))
            ys = sorted((y + u[i] * s + v[i] * c for i in (0, 1)))
            self.box(f"{pair}_{name}", "metroOrange", xs, ys, (z + w[0], z + w[1]), bevel=0.02)

        half = DOOR_W / 2
        part("left", (-half - FRAME, -half), (0, DOOR_H))
        part("right", (half, half + FRAME), (0, DOOR_H))
        part("lintel", (-half - FRAME, half + FRAME), (DOOR_H, DOOR_H + FRAME))

    def finish(self, name, sky_beyond):
        """Exports the place, then renders its arrival view for comparison."""
        os.makedirs(PUBLIC, exist_ok=True)
        os.makedirs(OUT, exist_ok=True)
        if "glb" in ONLY:
            bpy.ops.export_scene.gltf(filepath=os.path.join(PUBLIC, f"{name}.glb"), export_format="GLB",
                                      export_yup=True, export_extras=True, export_cameras=False, export_lights=False,
                                      export_animations=False, export_texcoords=False)
        if "refs" not in ONLY:
            return
        BL.setup(self.scene, samples=SAMPLES)
        BL.sky(self.scene, self.sky)
        fill = BL.flat("beyond", BL.LOOK["skies"][sky_beyond]["haze"])
        for p in self.portals:
            h = DOOR_H / 2
            me = bpy.data.meshes.new("fill")
            me.from_pydata([(-DOOR_W / 2, 0, 0), (DOOR_W / 2, 0, 0), (DOOR_W / 2, 0, 2 * h), (-DOOR_W / 2, 0, 2 * h)],
                           [], [(0, 1, 2, 3)])
            me.materials.append(fill)
            o = bpy.data.objects.new("fill", me)
            o.matrix_world = p.matrix_world.copy()
            o.location, o.rotation_euler = p.location, p.rotation_euler
            self.scene.collection.objects.link(o)
        cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
        cam.data.sensor_fit = "VERTICAL"
        cam.data.angle = FOV
        cam.data.clip_start, cam.data.clip_end = 0.03, 4000
        cam.location = self.start.location
        cam.location.z += EYE
        cam.rotation_euler = (math.pi / 2, 0, self.start.rotation_euler.z)
        self.scene.collection.objects.link(cam)
        self.scene.camera = cam
        if "--save" in ARGV:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f"{name}.blend"))
        lo, hi = self.disc["travel"]
        for pct in (30, 100):
            self.disc.location.z = lo + (hi - lo) * pct / 100
            self.scene.render.image_settings.file_format = "PNG"
            self.scene.render.image_settings.color_mode = "RGB"
            self.scene.render.filepath = os.path.join(OUT, f"{name}_{pct}.png")
            bpy.ops.render.render(write_still=True)


def shore():
    p = Place("whiteNight")
    top, half, deep = 0.8, 14.0, -3.4
    # The stairwell: a slot in the quay, from its mouth at y0 down to a threshold at y1.
    x0, x1, y0 = 4.2, 7.3, -4.0
    steps, rise, tread = 20, 0.17, 0.3
    low = top - steps * rise
    door_y = y0 + steps * tread + 1.4
    open_to = door_y - DEPTH / 2
    end = door_y + 1.6
    z = (deep, top)
    p.box("quay_w", "paleGranite", (-half, x0), (-half, half), z)
    p.box("quay_e", "paleGranite", (x1, half), (-half, half), z)
    p.box("quay_s", "paleGranite", (x0, x1), (-half, y0), z)
    p.box("quay_n", "paleGranite", (x0, x1), (end, half), z)
    p.box("landing", "paleGranite", (x0, x1), (y0, end), (deep, low))
    p.box("bridge", "paleGranite", (x0, x1), (open_to, end), (low + DOOR_H + FRAME, top))
    for i in range(steps - 1):
        p.box(f"step_{i}", "paleGranite", (x0, x1), (y0 + i * tread, y0 + (i + 1) * tread), (low - 0.1, top - (i + 1) * rise))
    for name, x, y in (("w", (x0 - 0.3, x0), (y0, open_to + 0.3)), ("e", (x1, x1 + 0.3), (y0, open_to + 0.3)),
                       ("n", (x0, x1), (open_to, open_to + 0.3))):
        p.box(f"parapet_{name}", "redGranite", x, y, (top, top + 0.95), bevel=0.03)
    p.portal("stairs", (x0 + x1) / 2, door_y, low, 0)
    # Side on to the quay, so coming back through it you face the disc and the stairs you went down.
    p.portal("arch", -9.0, 1.0, top, math.pi / 2)
    p.add_disc(0, 3, top)
    for i in range(5):
        for side in (-1, 1):
            x = side * 19.0
            p.box(f"pylon_{'WE'[side > 0]}{i}", "redGranite", (x - 1.2, x + 1.2), (-6.2 + i * 10, -3.8 + i * 10), (-1, 9), bevel=0.05)
    far, inner = 3000, half - 0.05
    p.mirror("water", "water", [(-far, far, -far, -inner), (-far, far, inner, far), (-far, -inner, -inner, inner),
                                (inner, far, -inner, inner)], 0.0, walk=False)
    p.start = p.empty("start", "start", (0, -11, top), 0)
    p.finish("shore", "coldNight")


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
    p.finish("hall", "whiteNight")


shore()
hall()
