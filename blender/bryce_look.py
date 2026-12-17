"""A Bryce 3D look for Cycles, built from how Bryce shades rather than physically.

Per surface: diffuse (sun only, hard shadows) + a flat ambient colour (no bounce light) + a highlight +
sharp mirror reflection, then unlit distance haze. The sky is a colour gradient with a perspective cloud
plane, a bright haze band at the horizon and a sun disc; it lights nothing diffusely.

Ported from absolution-engine/scripts/bryce_look.py, which was calibrated on 2026-12-09 against frames
from the real Bryce 3D 3.0. Values live in look/bryce.json, which the browser reads too
(src/look/): change a number there, not here. Anything changed in a node graph below has to be
changed in src/look/sky.ts or src/look/material.ts as well; scripts/compare.mjs measures the two apart.
"""
import json
import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
with open(os.path.join(ROOT, "look", "bryce.json"), encoding="utf-8") as fh:
    LOOK = json.load(fh)


# ---- node helpers ----------------------------------------------------------------------------
def _n(nt, kind, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        setattr(n, k, v)
    return n


def _plug(nt, sock, v):
    if isinstance(v, bpy.types.NodeSocket):
        nt.links.new(v, sock)
    elif isinstance(v, (int, float)):
        sock.default_value = v
    elif sock.type == "RGBA" and len(v) == 3:
        sock.default_value = (*v, 1.0)
    else:
        sock.default_value = v


def _math(nt, op, a, b=None, clamp=False):
    n = _n(nt, "ShaderNodeMath", operation=op, use_clamp=clamp)
    _plug(nt, n.inputs[0], a)
    if b is not None:
        _plug(nt, n.inputs[1], b)
    return n.outputs[0]


def _vmath(nt, op, a, b=None):
    n = _n(nt, "ShaderNodeVectorMath", operation=op)
    _plug(nt, n.inputs[0], a)
    if b is not None:
        _plug(nt, n.inputs[1], b)
    return n


def _mix(nt, fac, a, b, blend="MIX"):
    n = _n(nt, "ShaderNodeMix", data_type="RGBA", clamp_factor=True, blend_type=blend)
    _plug(nt, n.inputs[0], fac)
    _plug(nt, n.inputs[6], a)
    _plug(nt, n.inputs[7], b)
    return n.outputs[2]


def _range(nt, v, lo, hi):
    n = _n(nt, "ShaderNodeMapRange")
    _plug(nt, n.inputs["Value"], v)
    n.inputs["From Min"].default_value = lo
    n.inputs["From Max"].default_value = hi
    return n.outputs[0]


def _noise(nt, vec, scale=1.0, detail=4.0, roughness=0.5, distortion=0.0):
    n = _n(nt, "ShaderNodeTexNoise", noise_dimensions="3D")
    nt.links.new(vec, n.inputs["Vector"])
    for k, v in (("Scale", scale), ("Detail", detail), ("Roughness", roughness), ("Distortion", distortion)):
        n.inputs[k].default_value = v
    return n.outputs["Fac"]


def _scaled(c, k):
    return tuple(x * k for x in c)


# ---- render ----------------------------------------------------------------------------------
def setup(scene, width=None, height=None, samples=None):
    """The switches that stop Cycles looking modern: no bounce light, no denoise, no AgX, a narrow filter."""
    r = LOOK["render"]
    scene.render.engine = "CYCLES"
    c = scene.cycles
    c.samples = samples or r["samples"]
    c.use_denoising = False
    c.use_adaptive_sampling = False
    c.max_bounces = r["maxBounces"]
    c.diffuse_bounces = r["diffuseBounces"]
    c.glossy_bounces = r["glossyBounces"]
    c.transmission_bounces = r["transmissionBounces"]
    c.transparent_max_bounces = r["transparentMaxBounces"]
    c.volume_bounces = 0
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.blur_glossy = 0.0
    c.filter_width = r["filterWidth"]
    scene.render.resolution_x = width or r["width"]
    scene.render.resolution_y = height or r["height"]
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.dither_intensity = r["ditherIntensity"]
    scene.display_settings.display_device = "sRGB"
    scene.view_settings.view_transform = r["viewTransform"]
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0
    scene.view_settings.gamma = 1
    use_gpu(scene)


def use_gpu(scene):
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue   # not a backend of this build
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            return kind
    scene.cycles.device = "CPU"
    return "CPU"


# ---- sky --------------------------------------------------------------------------------------
def sky(scene, name):
    """World = the sky as a function of view direction, plus a matching sun lamp. Mirrored in src/look/sky.ts."""
    p = LOOK["skies"][name]
    w = bpy.data.worlds.new("BryceSky")
    scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    d = _vmath(nt, "NORMALIZE", _n(nt, "ShaderNodeTexCoord").outputs["Generated"]).outputs[0]
    sep = _n(nt, "ShaderNodeSeparateXYZ")
    nt.links.new(d, sep.inputs[0])
    elev = sep.outputs["Z"]
    e_pos = _math(nt, "MAXIMUM", elev, 0.0)
    base = _mix(nt, _math(nt, "POWER", e_pos, 0.45), p["horizon"], p["zenith"])

    # Cloud plane: the ray meets a plane above the camera at d.xy / d.z.
    sc = _vmath(nt, "SCALE", d)
    nt.links.new(_math(nt, "DIVIDE", 1.0, _math(nt, "MAXIMUM", elev, 0.035)), sc.inputs["Scale"])
    st = _vmath(nt, "MULTIPLY", sc.outputs[0], (p["cloudScale"] / p["stretch"], p["cloudScale"], 0.0))
    at = _vmath(nt, "ADD", st.outputs[0], (0.0, 0.0, 0.3)).outputs[0]
    sd = Vector(p["sunDir"]).normalized()
    toward = _vmath(nt, "ADD", at, (sd.x * 0.06, sd.y * 0.06, 0.0)).outputs[0]
    n1 = _noise(nt, at, 1.0, 4.0, 0.62, 0.15)
    n2 = _noise(nt, toward, 1.0, 4.0, 0.62, 0.15)      # brighter where the cloud thins toward the sun
    dens = _range(nt, n1, 1.0 - p["cover"] - 0.08, 1.0 - p["cover"] + 0.22)
    lit = _range(nt, _math(nt, "SUBTRACT", n1, n2), -0.04, 0.06)
    cfade = _math(nt, "POWER", _math(nt, "MINIMUM", _math(nt, "MULTIPLY", e_pos, 6.0), 1.0), 0.8)
    # Toward the horizon the deck is seen edge on: it closes up and goes to its shaded colour.
    ccol = _mix(nt, cfade, p["cloudShade"], _mix(nt, lit, p["cloudShade"], p["cloud"]))
    cmask = _math(nt, "MAXIMUM", dens, _math(nt, "SUBTRACT", 1.0, cfade))
    col = _mix(nt, cmask, base, ccol)
    band = _math(nt, "EXPONENT", _math(nt, "MULTIPLY", _math(nt, "ABSOLUTE", elev), -p["hazeBand"]))
    col = _mix(nt, band, col, p["haze"])

    dsun = _vmath(nt, "DOT_PRODUCT", d, tuple(sd)).outputs["Value"]
    disc = _range(nt, dsun, p["sunSize"], p["sunSize"] + 0.0002)
    glow = _math(nt, "MULTIPLY", _math(nt, "POWER", _range(nt, dsun, 0.97, 1.0), 3.0), 0.35)
    col = _mix(nt, _math(nt, "MAXIMUM", disc, glow), col, p["sunCol"])
    bg = _n(nt, "ShaderNodeBackground")
    out = _n(nt, "ShaderNodeOutputWorld")
    nt.links.new(col, bg.inputs["Color"])
    nt.links.new(bg.outputs[0], out.inputs[0])
    w.cycles_visibility.diffuse = False
    w.cycles_visibility.scatter = False

    sun = bpy.data.objects.new("BryceSun", bpy.data.lights.new("BryceSun", "SUN"))
    scene.collection.objects.link(sun)
    sun.data.angle = math.radians(LOOK["sun"]["angleDeg"])
    sun.data.energy = LOOK["sun"]["energy"]
    sun.data.color = p["sunCol"]
    sun.rotation_euler = sd.to_track_quat("Z", "Y").to_euler()
    return sun


# ---- materials -------------------------------------------------------------------------------
def material(preset, sky_name):
    """A Bryce material from look/bryce.json. Its preset name goes out with the glTF (material extras),
    and the browser builds the same material from it. Mirrored in src/look/material.ts."""
    p = LOOK["materials"][preset]
    s = LOOK["skies"][sky_name]
    m = bpy.data.materials.new(preset)
    m["bryce"] = preset
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    obj = _n(nt, "ShaderNodeTexCoord").outputs["Object"]

    col = p["diffuse"]
    if "speckle" in p:
        sp = p["speckle"]
        ramp = _n(nt, "ShaderNodeValToRGB")
        els = ramp.color_ramp.elements
        while len(els) < len(sp["stops"]):
            els.new(1.0)
        for e, (pos, c) in zip(els, sp["stops"]):
            e.position = pos
            e.color = (*c, 1.0)
        nt.links.new(_noise(nt, obj, sp["scale"], sp["detail"], sp["roughness"]), ramp.inputs["Fac"])
        col = _mix(nt, 1.0, ramp.outputs["Color"], p["diffuse"], "MULTIPLY")

    if "ramp" in p:
        rp = p["ramp"]
        height = _n(nt, "ShaderNodeSeparateXYZ")
        nt.links.new(obj, height.inputs[0])
        ramp = _n(nt, "ShaderNodeValToRGB")
        els = ramp.color_ramp.elements
        while len(els) < len(rp["stops"]):
            els.new(1.0)
        for e, (pos, c) in zip(els, rp["stops"]):
            e.position = pos
            e.color = (*c, 1.0)
        share = _math(nt, "DIVIDE", _math(nt, "SUBTRACT", height.outputs["Z"], rp["from"]), rp["to"] - rp["from"])
        nt.links.new(share, ramp.inputs["Fac"])
        col = _mix(nt, 1.0, ramp.outputs["Color"], col, "MULTIPLY")

    if "checker" in p:
        ck = p["checker"]
        # Tiles seen from above, whatever the slope. Half a tile up, so rounding can't flip the colours.
        at = _vmath(nt, "ADD", _vmath(nt, "MULTIPLY", obj, (1.0, 1.0, 0.0)).outputs[0], (0.0, 0.0, ck["size"] / 2)).outputs[0]
        n = _n(nt, "ShaderNodeTexChecker")
        nt.links.new(at, n.inputs["Vector"])
        n.inputs["Scale"].default_value = 1.0 / ck["size"]
        _plug(nt, n.inputs["Color1"], ck["a"])
        _plug(nt, n.inputs["Color2"], ck["b"])
        col = _mix(nt, 1.0, n.outputs["Color"], col, "MULTIPLY")

    nrm = None
    if "ripple" in p:
        rp = p["ripple"]
        at = _vmath(nt, "MULTIPLY", obj, tuple(rp["scale"])).outputs[0]
        b = _n(nt, "ShaderNodeBump")
        b.inputs["Strength"].default_value = 1.0
        b.inputs["Distance"].default_value = 1.0   # heights are metres; Blender 5 defaults this to 0.001
        nt.links.new(_math(nt, "MULTIPLY", _noise(nt, at, 1.0, rp["detail"], 0.55), rp["strength"]), b.inputs["Height"])
        nrm = b.outputs[0]

    dif = _n(nt, "ShaderNodeBsdfDiffuse")
    _plug(nt, dif.inputs["Color"], _mix(nt, 1.0, col, (p["diffuseAmt"],) * 3, "MULTIPLY"))
    amb = _n(nt, "ShaderNodeEmission")
    _plug(nt, amb.inputs["Color"], _mix(nt, 1.0, col, p["ambient"], "MULTIPLY"))
    amb.inputs["Strength"].default_value = p["ambientAmt"]
    mir = _n(nt, "ShaderNodeBsdfGlossy", distribution="GGX")
    mir.inputs["Roughness"].default_value = 0.0
    _plug(nt, mir.inputs["Color"], p["reflectCol"])
    hl = _n(nt, "ShaderNodeBsdfGlossy", distribution="GGX")
    hl.inputs["Roughness"].default_value = p["specSize"]
    _plug(nt, hl.inputs["Color"], _scaled(p["spec"], p["specAmt"]))
    if nrm is not None:
        for n in (dif, mir, hl):
            nt.links.new(nrm, n.inputs["Normal"])

    body = _n(nt, "ShaderNodeAddShader")
    nt.links.new(dif.outputs[0], body.inputs[0])
    nt.links.new(amb.outputs[0], body.inputs[1])
    refl = _n(nt, "ShaderNodeMixShader")
    refl.inputs[0].default_value = p["reflect"]
    nt.links.new(body.outputs[0], refl.inputs[1])
    nt.links.new(mir.outputs[0], refl.inputs[2])
    total = _n(nt, "ShaderNodeAddShader")
    nt.links.new(refl.outputs[0], total.inputs[0])
    nt.links.new(hl.outputs[0], total.inputs[1])

    if "opacity" in p:
        # Clear glass: what's behind it shows through unbent, and the sun passes as if it weren't there.
        clear = _n(nt, "ShaderNodeMixShader")
        shadow = _n(nt, "ShaderNodeLightPath").outputs["Is Shadow Ray"]
        _plug(nt, clear.inputs[0], _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 1.0, shadow), p["opacity"]))
        nt.links.new(_n(nt, "ShaderNodeBsdfTransparent").outputs[0], clear.inputs[1])
        nt.links.new(total.outputs[0], clear.inputs[2])
        total = clear

    # Distance haze: unlit, and only on what the camera sees directly.
    hz = s["distanceHaze"]
    f = _math(nt, "EXPONENT", _math(nt, "MULTIPLY", _n(nt, "ShaderNodeCameraData").outputs["View Distance"], -1.0 / hz["dist"]))
    f = _math(nt, "MULTIPLY", _math(nt, "SUBTRACT", 1.0, f), hz["amount"])
    f = _math(nt, "MULTIPLY", f, _n(nt, "ShaderNodeLightPath").outputs["Is Camera Ray"])
    he = _n(nt, "ShaderNodeEmission")
    _plug(nt, he.inputs["Color"], s["haze"])
    final = _n(nt, "ShaderNodeMixShader")
    nt.links.new(f, final.inputs[0])
    nt.links.new(total.outputs[0], final.inputs[1])
    nt.links.new(he.outputs[0], final.inputs[2])
    out = _n(nt, "ShaderNodeOutputMaterial")
    nt.links.new(final.outputs[0], out.inputs["Surface"])
    return m


def flat(name, color):
    """An unlit colour. Stands in for a portal, which Cycles can't draw."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    e = _n(nt, "ShaderNodeEmission")
    _plug(nt, e.inputs["Color"], color)
    out = _n(nt, "ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], out.inputs["Surface"])
    return m
