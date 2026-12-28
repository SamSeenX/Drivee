"""
Generates a clean-topology teal Jeep Cherokee XJ SUV in Blender
and exports both `scripts/cherokee.blend` and `public/models/cherokee.glb`.

Blender coordinates (facing -Y so glTF Y-up export faces +Z in Three.js):
  X = left (+X) / right (-X)
  Y = rear (+Y) / front (-Y)
  Z = up (+Z)
"""
import math
import os
import bpy
import bmesh

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "cherokee.glb")
OUT_BLEND = os.path.join(REPO_ROOT, "scripts", "cherokee.blend")
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.1, emission=None, alpha=1.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.65
    return mat


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.025):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_fender_flare(name, side_x, center_y, mat):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    s = 1 if side_x > 0 else -1
    inner_x = side_x * 0.87
    outer_x = side_x * 1.1
    pts = [
        (center_y - 0.54, 0.88),
        (center_y - 0.36, 1.16),
        (center_y + 0.36, 1.16),
        (center_y + 0.54, 0.88),
        (center_y + 0.43, 0.88),
        (center_y + 0.28, 1.06),
        (center_y - 0.28, 1.06),
        (center_y - 0.43, 0.88),
    ]
    iv = [bm.verts.new((inner_x, y, z)) for (y, z) in pts]
    ov = [bm.verts.new((outer_x, y, z)) for (y, z) in pts]
    n = len(pts)
    bm.faces.new(iv if s < 0 else list(reversed(iv)))
    bm.faces.new(ov if s > 0 else list(reversed(ov)))
    for i in range(n):
        j = (i + 1) % n
        q = [iv[i], iv[j], ov[j], ov[i]]
        bm.faces.new(q if s < 0 else list(reversed(q)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_cherokee_cabin(name, mat):
    """Builds the iconic boxy sloped Cherokee XJ upper greenhouse."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    # Bottom ring (sits on beltline z=1.34)
    y_fb, y_rb = -0.68, 2.02
    x_b = 0.86
    # Top ring (narrower slightly & raked windshield + rear hatch)
    y_ft, y_rt = -0.24, 1.84
    x_t = 0.77
    z_b, z_t = 1.32, 1.94

    b0 = bm.verts.new((-x_b, y_fb, z_b))
    b1 = bm.verts.new((x_b, y_fb, z_b))
    b2 = bm.verts.new((x_b, y_rb, z_b))
    b3 = bm.verts.new((-x_b, y_rb, z_b))
    t0 = bm.verts.new((-x_t, y_ft, z_t))
    t1 = bm.verts.new((x_t, y_ft, z_t))
    t2 = bm.verts.new((x_t, y_rt, z_t))
    t3 = bm.verts.new((-x_t, y_rt, z_t))

    bm.faces.new([b3, b2, b1, b0])
    bm.faces.new([t0, t1, t2, t3])
    bm.faces.new([b0, b1, t1, t0])
    bm.faces.new([b1, b2, t2, t1])
    bm.faces.new([b2, b3, t3, t2])
    bm.faces.new([b3, b0, t0, t3])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def join_by_material(groups):
    out = []
    for mat_name, objs in groups.items():
        if not objs:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        joined = bpy.context.active_object
        joined.name = mat_name
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        out.append(joined)
    return out


def main():
    clear_scene()
    m_paint = make_mat("JeepPaint", (0.17, 0.6, 0.55), roughness=0.44, metallic=0.14)  # Classic XJ teal
    m_trim = make_mat("JeepTrim", (0.14, 0.16, 0.17), roughness=0.86, metallic=0.12)
    m_chrome = make_mat("JeepChrome", (0.8, 0.83, 0.84), roughness=0.2, metallic=0.9)
    m_glass = make_mat("JeepGlass", (0.11, 0.15, 0.17), roughness=0.08, metallic=0.78)
    m_tail = make_mat("JeepTail", (0.72, 0.12, 0.09), roughness=0.35, emission=(1.0, 0.15, 0.1))
    m_amber = make_mat("JeepAmber", (0.9, 0.48, 0.08), roughness=0.35, emission=(1.0, 0.52, 0.08))
    m_lamp = make_mat("JeepLamp", (1.0, 0.96, 0.85), roughness=0.2, emission=(1.0, 0.94, 0.78))

    paint, trim, chrome, glass, tail, amber, lamp = [], [], [], [], [], [], []

    # Lower body tub + sculpted XJ cabin greenhouse
    paint.append(add_box("lower_body", (1.76, 4.02, 0.62), (0, 0.0, 1.04), m_paint, bevel=0.04))
    paint.append(add_cherokee_cabin("cabin", m_paint))

    # Chrome bumpers with dark end-caps & bumper guards (iconic XJ detail!)
    for cy in (-2.06, 2.06):
        chrome.append(add_box(f"bumper_{cy}", (1.58, 0.24, 0.22), (0, cy, 0.74), m_chrome, bevel=0.02))
        for sx in (-0.84, 0.84):
            trim.append(add_box(f"bcap_{cy}_{sx}", (0.24, 0.28, 0.24), (sx, cy + (0.04 if cy < 0 else -0.04), 0.74), m_trim, bevel=0.02))
        for gx in (-0.42, 0.42):
            trim.append(add_box(f"bguard_{cy}_{gx}", (0.12, 0.29, 0.28), (gx, cy, 0.75), m_trim, bevel=0.015))

    # Side rock sliders, fender flares, mirrors, door handles & hood pins
    for sx in (-0.98, 0.98):
        trim.append(add_box(f"step_{sx}", (0.22, 1.62, 0.09), (sx, 0.04, 0.66), m_trim, bevel=0.015))
    for sx in (-1.0, 1.0):
        for cy in (-1.28, 1.24):
            trim.append(add_fender_flare(f"flare_{sx}_{cy}", sx, cy, m_trim))
        trim.append(add_box(f"mirror_{sx}", (0.18, 0.12, 0.14), (sx * 0.97, -0.58, 1.38), m_trim, bevel=0.015))
        for dy in (-0.12, 0.62):
            trim.append(add_box(f"handle_{sx}_{dy}", (0.04, 0.18, 0.05), (sx * 0.9, dy, 1.24), m_trim, bevel=0.008))
    for hx in (-0.44, 0.44):
        trim.append(add_box(f"hpin_{hx}", (0.08, 0.08, 0.04), (hx, -1.56, 1.36), m_trim, bevel=0.01))

    # Classic 7-slot dark grille
    trim.append(add_box("grille_bg", (1.28, 0.08, 0.34), (0, -1.99, 1.08), m_trim, bevel=0.01))
    for i in range(-3, 4):
        paint.append(add_box(f"gslot_{i}", (0.04, 0.1, 0.32), (i * 0.16, -2.0, 1.08), m_paint, bevel=0.005))

    # Roof rack crossbars
    for ry in (0.18, 1.32):
        trim.append(add_box(f"rack_{ry}", (1.38, 0.09, 0.08), (0, ry, 2.02), m_trim, bevel=0.015))
        for rx in (-0.64, 0.64):
            trim.append(add_box(f"rfoot_{ry}_{rx}", (0.09, 0.16, 0.1), (rx, ry, 1.96), m_trim, bevel=0.01))

    # Windows: negative Rx leans windshield top backward (+Y); positive Rx leans rear hatch top forward (-Y)
    glass.append(add_box("ws_glass", (1.42, 0.04, 0.56), (0, -0.47, 1.62), m_glass, rot=(-0.62, 0, 0), bevel=0.0))
    glass.append(add_box("rear_glass", (1.38, 0.04, 0.48), (0, 1.94, 1.62), m_glass, rot=(0.28, 0, 0), bevel=0.0))
    for sx in (-1.0, 1.0):
        rot_s = (0, sx * -0.14, 0)
        glass.append(add_box(f"win_f_{sx}", (0.04, 0.68, 0.44), (sx * 0.825, -0.08, 1.62), m_glass, rot=rot_s, bevel=0.0))
        glass.append(add_box(f"win_m_{sx}", (0.04, 0.62, 0.44), (sx * 0.825, 0.68, 1.62), m_glass, rot=rot_s, bevel=0.0))
        glass.append(add_box(f"win_r_{sx}", (0.04, 0.72, 0.44), (sx * 0.825, 1.48, 1.62), m_glass, rot=rot_s, bevel=0.0))

    # Square headlights + amber turn markers + tall XJ vertical taillights
    for sx in (-0.72, 0.72):
        lamp.append(add_box(f"hl_{sx}", (0.2, 0.08, 0.16), (sx, -2.0, 1.12), m_lamp, bevel=0.01))
        amber.append(add_box(f"ts_{sx}", (0.2, 0.08, 0.09), (sx, -2.0, 0.96), m_amber, bevel=0.01))
        tail.append(add_box(f"tl_r_{sx}", (0.14, 0.1, 0.22), (sx * 1.14, 2.0, 1.18), m_tail, bevel=0.01))
        amber.append(add_box(f"tl_a_{sx}", (0.14, 0.1, 0.22), (sx * 1.14, 2.0, 0.96), m_amber, bevel=0.01))

    joined = join_by_material({
        "JeepPaint": paint,
        "JeepTrim": trim,
        "JeepChrome": chrome,
        "JeepGlass": glass,
        "JeepTail": tail,
        "JeepAmber": amber,
        "JeepLamp": lamp,
    })

    total_verts = sum(len(o.data.vertices) for o in joined)
    total_polys = sum(len(o.data.polygons) for o in joined)
    print(f"[Drivee] Built Cherokee XJ ({len(joined)} meshes): {total_verts} verts, {total_polys} polys")

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", export_yup=True, export_apply=True)
    print(f"[Drivee] Saved {OUT_BLEND} and exported {OUT_GLB}")


if __name__ == "__main__":
    main()
