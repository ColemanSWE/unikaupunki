"""The bench: a placeholder scene that tests the look, the plate pipeline and the disc, not a location.

Builds a master scene from code, renders reference frames and the clean plate, and exports the glTF.

  blender -b --python blender/bench.py -- [--sky whiteNight] [--samples 64] [--only refs,plate,glb] [--save]

Out: public/scenes/bench/{scene.glb,plate.webp,poster.webp}, and for scripts/compare.mjs
blender/out/bench/full_{0,50,100}.png (the disc at the bottom, middle and top of its travel).

Every object carries a `role`: static (in the plate), live (moves in the browser) or water. A live object
also carries its `travel` in metres.
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import bryce_look as BL  # noqa: E402

ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def arg(name, default):
    return ARGV[ARGV.index(name) + 1] if name in ARGV else default


SKY = arg("--sky", "whiteNight")
SAMPLES = int(arg("--samples", 0)) or None
ONLY = arg("--only", "refs,plate,glb").split(",")
PUBLIC = os.path.join(BL.ROOT, "public", "scenes", "bench")
OUT = os.path.join(BL.ROOT, "blender", "out", "bench")
TRAVEL = (1.35, 4.6)


def place(name, mat, role, smooth=False, bevel=0.0):
    o = bpy.context.active_object
    o.name = o.data.name = name
    o["role"] = role
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel:
        mod = o.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier="Bevel")
    o.data.materials.append(mat)
    if smooth:
        bpy.ops.object.shade_smooth()
    return o


def build(scene):
    red = BL.material("redGranite", SKY)
    grey = BL.material("greyGranite", SKY)
    chrome = BL.material("chrome", SKY)
    water = BL.material("water", SKY)

    bpy.ops.mesh.primitive_plane_add(size=6000)
    place("water", water, "water")
    for i in range(5):
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * 5.2, i * 9.0, 3.0), scale=(1.5, 1.5, 8.0))
            place(f"pylon_{'LR'[side > 0]}{i}", red, "static", bevel=0.05)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=2.1, depth=1.0, location=(0, 0, -0.1))
    place("plinth", grey, "static", bevel=0.05)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=1.0, location=(0, 0, sum(TRAVEL) / 2),
                                         scale=(1.15, 1.15, 0.42))
    disc = place("disc", chrome, "live", smooth=True)
    disc["travel"] = TRAVEL

    cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    cam.data.lens = 30
    cam.data.sensor_width = 36
    cam.data.clip_start = 0.1
    cam.data.clip_end = 5000
    cam.location = (0, -13.5, 2.6)
    cam.rotation_euler = (1.5707963, 0, 0)      # dead level: the horizon is a straight line
    scene.collection.objects.link(cam)
    scene.camera = cam
    return disc


def render(scene, path, fmt="PNG", quality=95):
    s = scene.render.image_settings
    s.file_format = fmt
    s.color_mode = "RGB"
    if fmt == "WEBP":
        s.quality = quality
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    os.makedirs(PUBLIC, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    BL.setup(scene, samples=SAMPLES)   # before the export: the camera's field of view depends on the frame's shape
    disc = build(scene)
    if "glb" in ONLY:
        bpy.ops.export_scene.gltf(filepath=os.path.join(PUBLIC, "scene.glb"), export_format="GLB", export_yup=True,
                                  export_extras=True, export_cameras=True, export_lights=False, export_animations=False,
                                  export_texcoords=False)
    BL.sky(scene, SKY)
    if "refs" in ONLY:
        for pct in (0, 50, 100):
            disc.location.z = TRAVEL[0] + (TRAVEL[1] - TRAVEL[0]) * pct / 100
            render(scene, os.path.join(OUT, f"full_{pct}.png"))
    disc.location.z = sum(TRAVEL) / 2
    if "--save" in ARGV:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "bench.blend"))
    if "plate" in ONLY:
        render(scene, os.path.join(PUBLIC, "poster.webp"), "WEBP", 80)
        disc.hide_render = True
        render(scene, os.path.join(PUBLIC, "plate.webp"), "WEBP", 95)


main()
