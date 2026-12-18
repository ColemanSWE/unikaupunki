"""What every place's script builds with: geometry by role, doorways, the glTF and the Cycles frames.

Out, for a place called `name`: public/scenes/rooms/<name>.glb, and for scripts/compare.mjs
blender/out/rooms/<name>_<pct>.png (the arrival view, with the disc at that height). Portals are flat colour there.

Options, after `--`: [--samples 64] [--only glb,refs] [--save]

Objects carry a `role` the browser reads:
  static   stands still, and is what you walk on and bump into
  decor    stands still and is only looked at: windows, wires, the sea
  mirror   the place's reflecting surfaces: water, glass, a floor (`walk` 1 if you can stand on it). All at one level,
           because one picture serves them all
  disc     the playable disc, with its `travel` in metres
  mover    moves by itself, round its origin. Parts with the same `group` move as one. `rise` is how far it goes up as
           the disc does. It goes `bob` metres up and down, round `spin` times, and over by `sway` degrees either way
           about a level line pointing along `axis`, or over and over it `roll` times, every `every` beats, starting `phase` of the way in.
           With `casts` 0 it has no shadow. Four that only some have: `fan` is how many degrees it swings round its
           origin as the awning opens, `fold` how tall it is with the disc at the bottom, as a share of its full
           height, like a paper lantern, `hinge` how many degrees it turns round its origin as the disc goes up, and
           `slide` how far it moves level, as (x, y), as the disc goes up
  cord     the awning's cord. E on it, round its origin, holds the awning open
  pane     part of playable pane number `pane`, flat and shut, with its hinge along its own X and its free edge toward
           +Y. `width` is along the hinge and `depth` across it
  train    part of a car, `car` counting back from the front, modelled round the car's middle with +X forward
  line     an empty with the train's closed `points`, evenly spaced, as one flat list; its `pace`, how far round it is
           at even steps of a lap; and its cars' `length` and `gap`
  portal   an empty at the middle of a threshold, its local -Y facing whoever is about to go in
  start    an empty where the visitor arrives, its local +Y the way they face. One with `portrait` 1 is for an upright
           phone, where the first one's view wouldn't fit. `tilt` is in radians. `reach` is how far from the middle
           shadows are drawn, in metres, for a place with buildings beyond where anyone can walk
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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
STILL_BEAT, LAP = 28.0, 32    # the beat a still shows, and the beats in the train's lap; the same as in src/scene/line.ts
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
        self.soup = {}
        self.line = None
        self.movers = {}
        self.panes = {}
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

    def sheet(self, name, mat, verts, faces, walk):
        """A reflecting surface of any outline."""
        used = {v: i for i, v in enumerate(sorted({v for f in faces for v in f}))}
        me = bpy.data.meshes.new(name)
        me.from_pydata([verts[v] for v in used], [], [tuple(used[v] for v in f) for f in faces])
        me.materials.append(self.mat(mat))
        o = bpy.data.objects.new(name, me)
        o["role"], o["walk"] = "mirror", int(walk)
        self.scene.collection.objects.link(o)

    def mover(self, group, pivot=(0, 0, 0), rise=0.0, bob=0.0, every=32, phase=0.0, spin=0, sway=0.0, axis=0.0, roll=0, casts=True, fan=0.0, fold=1.0,
              hinge=0.0, slide=(0.0, 0.0)):
        """Returns a role for add(): whatever gets it moves as one. Model it where it stands at rest."""
        self.movers[f"mover:{group}"] = dict(group=group, pivot=pivot, rise=rise, bob=bob, every=every, phase=phase, spin=spin, sway=sway, axis=axis, roll=roll, casts=int(casts),
                                             **({"fan": fan} if fan else {}), **({"fold": fold} if fold < 1 else {}),
                                             **({"hinge": hinge} if hinge else {}), **({"slide": list(slide)} if any(slide) else {}))
        return f"mover:{group}"

    def pane(self, number, hinge, yaw, width, depth):
        """Returns a role for add(), for a pane modelled round the middle of its hinge."""
        self.panes[f"pane:{number}"] = dict(pane=number, hinge=hinge, yaw=yaw, width=width, depth=depth)
        return f"pane:{number}"

    def cord(self, at):
        """Returns the role for add() of the awning's cord, with its handle at a point."""
        self.movers["cord"] = dict(pivot=at, casts=False)
        return "cord"

    def train(self, points, pace, length, gap):
        """The line the train runs round. Its parts go in with the roles train:0, train:1 and so on."""
        self.line = dict(points=np.array(points), pace=pace, length=length, gap=gap)
        o = self.empty("line", "line", (0, 0, 0), 0)
        o["points"], o["pace"] = [c for q in points for c in q], list(pace)
        o["length"], o["gap"] = length, gap

    def car_at(self, car, beat):
        """Where a car is at a beat. The same as Line.place in src/scene/line.ts."""
        points, pace, length, gap = (self.line[k] for k in ("points", "pace", "length", "gap"))
        n = len(points)
        around = n * np.linalg.norm(points[1] - points[0])
        front = np.interp(beat / LAP % 1 * (len(pace) - 1), range(len(pace)), pace) * around

        def on(s):
            i = s / around * n
            a = math.floor(i)
            return Vector(points[a % n] + (points[(a + 1) % n] - points[a % n]) * (i - a))
        middle = front - length / 2 - car * (length + gap)
        fore, aft = on(middle + 0.35 * length), on(middle - 0.35 * length)
        x = (fore - aft).normalized()
        y = Vector((0, 0, 1)).cross(x).normalized()
        return Matrix.Translation((fore + aft) / 2) @ Matrix((x, y, x.cross(y))).transposed().to_4x4()

    def pose(self, disc):
        """Puts everything that moves where it is at STILL_BEAT, with the disc this far up."""
        for o in self.scene.objects:
            if o.get("role") == "mover":
                turn = 2 * math.pi * (STILL_BEAT / o["every"] + o["phase"])
                lift = o["rise"] * disc + o["bob"] * math.sin(turn)
                sx, sy = o.get("slide", (0, 0))
                o.location = Vector(self.movers[f"mover:{o['group']}"]["pivot"]) + Vector((sx * disc, sy * disc, lift))
                o.rotation_euler.z = turn * o["spin"] + math.radians(o.get("fan", 0) + o.get("hinge", 0)) * disc
                o.scale.z = o.get("fold", 1) + (1 - o.get("fold", 1)) * disc
                if o["sway"] or o["roll"]:
                    along = Vector((math.cos(o["axis"]), math.sin(o["axis"]), 0))
                    o.rotation_euler = Matrix.Rotation(math.radians(o["sway"]) * math.sin(turn) + o["roll"] * turn, 3, along).to_euler()
            elif o.get("role") == "train":
                o.matrix_world = self.car_at(o["car"], STILL_BEAT)

    def add_disc(self, x, y, ground):
        # Taller than STEP in src/scene/player.ts, or you could climb up into the disc.
        bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=1.5, depth=0.65, location=(x, y, ground + 0.325))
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

    def portal(self, pair, x, y, z, yaw, mat="cobalt"):
        """The threshold and its frame. yaw 0 faces -Y: you go in walking +Y."""
        o = self.empty(f"portal_{pair}", "portal", (x, y, z), yaw)
        o["pair"], o["width"], o["height"] = pair, DOOR_W, DOOR_H
        self.portals.append(o)
        half = DOOR_W / 2
        for name, u, w in (("left", (-half - FRAME, -half), (0, DOOR_H)), ("right", (half, half + FRAME), (0, DOOR_H)),
                           ("lintel", (-half - FRAME, half + FRAME), (DOOR_H, DOOR_H + FRAME))):
            at = sum(u) / 2
            bpy.ops.mesh.primitive_cube_add(
                size=1, location=(x + at * math.cos(yaw), y + at * math.sin(yaw), z + sum(w) / 2),
                rotation=(0, 0, yaw), scale=(u[1] - u[0], DEPTH, w[1] - w[0]))
            self.keep(f"{pair}_{name}", mat, "static", bevel=0.02)

    def add(self, role, mat, verts, faces, smooth=False):
        """Adds to the one mesh that holds everything of this role and material. For scenes with thousands of parts."""
        vs, fs = self.soup.setdefault((role, mat, smooth), ([], []))
        fs.extend(tuple(i + len(vs) for i in f) for f in faces)
        vs.extend(verts)

    def settle(self):
        """Turns what add() collected into objects."""
        for (role, mat, smooth), (verts, faces) in self.soup.items():
            moves = self.movers.get(role)
            if moves:
                verts = [tuple(a - b for a, b in zip(v, moves["pivot"])) for v in verts]
            me = bpy.data.meshes.new(f"{role}_{mat}")
            me.from_pydata(verts, [], faces)
            me.materials.append(self.mat(mat))
            if smooth:
                me.shade_smooth()
            o = bpy.data.objects.new(me.name, me)
            o["role"], _, which = role.partition(":")
            if moves:
                o.location = moves["pivot"]
                for k in moves.keys() - {"pivot"}:
                    o[k] = moves[k]
                o.visible_shadow = bool(moves["casts"])
            elif role in self.panes:
                pane = self.panes[role]
                o.location, o.rotation_euler = pane["hinge"], (0, 0, pane["yaw"])
                for k in ("pane", "width", "depth"):
                    o[k] = pane[k]
            elif which:
                o["car"] = int(which)
            self.scene.collection.objects.link(o)
        self.soup.clear()

    def finish(self, name, beyond):
        """Exports the place, then renders its arrival view for comparison. beyond is the sky each doorway's pair
        leads to, by pair name, since the browser fills a doorway with the haze of the place on the other side."""
        os.makedirs(PUBLIC, exist_ok=True)
        os.makedirs(OUT, exist_ok=True)
        self.settle()
        if "glb" in ONLY:
            bpy.ops.export_scene.gltf(filepath=os.path.join(PUBLIC, f"{name}.glb"), export_format="GLB",
                                      export_yup=True, export_extras=True, export_cameras=False, export_lights=False,
                                      export_animations=False, export_texcoords=False)
        if "refs" not in ONLY:
            return
        BL.setup(self.scene, samples=SAMPLES)
        BL.sky(self.scene, self.sky)
        for p in self.portals:
            sky = beyond[p["pair"]]
            fill = bpy.data.materials.get(f"beyond_{sky}") or BL.flat(f"beyond_{sky}", BL.LOOK["skies"][sky]["haze"])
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
        self.pose(0.3)
        if "--save" in ARGV:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f"{name}.blend"))
        lo, hi = self.disc["travel"]
        for pct in (30, 100):
            self.disc.location.z = lo + (hi - lo) * pct / 100
            self.pose(pct / 100)
            self.scene.render.image_settings.file_format = "PNG"
            self.scene.render.image_settings.color_mode = "RGB"
            self.scene.render.filepath = os.path.join(OUT, f"{name}_{pct}.png")
            bpy.ops.render.render(write_still=True)
