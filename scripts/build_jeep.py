"""
Generates an optimized, beveled, clean-topology open-top Wrangler Jeep in Blender
and exports both `scripts/jeep.blend` and `public/models/jeep.glb`.

Blender coordinates (facing -Y so glTF Y-up export faces +Z in Three.js):
  X = left (+X) / right (-X)
  Y = rear (+Y) / front (-Y)
  Z = up (+Z)
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_GLB = os.path.join(REPO_ROOT, "public", "models", "jeep.glb")
OUT_BLEND = os.path.join(REPO_ROOT, "scripts", "jeep.blend")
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
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.65
    return mat


def add_beveled_box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.03):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=1,
            affect="EDGES",
            clamp_overlap=True,
        )
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_fender_flare(name, side_x, center_y, mat):
    """Builds a sculpted angled trapezoid Wrangler fender flare."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    s = 1 if side_x > 0 else -1
    inner_x = side_x * 0.85
    outer_x = side_x * 1.12
    # Side profile: flat top + angled front/rear drops matching reference
    pts = [
        (center_y - 0.54, 0.94),
        (center_y - 0.36, 1.14),
        (center_y + 0.36, 1.14),
        (center_y + 0.54, 0.94),
        (center_y + 0.42, 0.94),
        (center_y + 0.28, 1.05),
        (center_y - 0.28, 1.05),
        (center_y - 0.42, 0.94),
    ]
    inner_verts = [bm.verts.new((inner_x, y, z)) for (y, z) in pts]
    outer_verts = [bm.verts.new((outer_x, y, z)) for (y, z) in pts]
    n = len(pts)
    bm.faces.new(inner_verts if s < 0 else list(reversed(inner_verts)))
    bm.faces.new(outer_verts if s > 0 else list(reversed(outer_verts)))
    for i in range(n):
        j = (i + 1) % n
        quad = [inner_verts[i], inner_verts[j], outer_verts[j], outer_verts[i]]
        bm.faces.new(quad if s < 0 else list(reversed(quad)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def add_cylinder(name, radius, depth, loc, mat, rot=(0, 0, 0), segs=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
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
    m_paint = make_mat("JeepPaint", (0.81, 0.24, 0.19), roughness=0.45, metallic=0.14)
    m_trim = make_mat("JeepTrim", (0.17, 0.18, 0.2), roughness=0.86, metallic=0.12)
    m_chrome = make_mat("JeepChrome", (0.78, 0.81, 0.82), roughness=0.22, metallic=0.88)
    m_glass = make_mat("JeepGlass", (0.75, 0.88, 0.95), roughness=0.08, metallic=0.72, alpha=0.42)
    m_crate = make_mat("JeepCrate", (0.66, 0.54, 0.31), roughness=0.85, metallic=0.02)
    m_tail = make_mat("JeepTail", (0.65, 0.12, 0.1), roughness=0.35, emission=(1.0, 0.16, 0.1))
    m_lamp = make_mat("JeepLamp", (1.0, 0.95, 0.8), roughness=0.2, emission=(1.0, 0.93, 0.72))

    paint, trim, chrome, glass, crate, tail, lamp = [], [], [], [], [], [], []

    # Chassis rails & sculpted steel bumpers + dual rear exhaust
    trim.append(add_beveled_box("frame", (1.5, 4.0, 0.24), (0, 0.0, 0.62), m_trim, bevel=0.02))
    trim.append(add_beveled_box("bumper_f", (2.06, 0.34, 0.24), (0, -2.04, 0.64), m_trim, bevel=0.04))
    trim.append(add_beveled_box("bumper_r", (1.98, 0.28, 0.22), (0, 2.02, 0.64), m_trim, bevel=0.04))
    trim.append(add_beveled_box("bump_stop_l", (0.18, 0.16, 0.18), (0.48, -2.18, 0.66), m_trim, bevel=0.02))
    trim.append(add_beveled_box("bump_stop_r", (0.18, 0.16, 0.18), (-0.48, -2.18, 0.66), m_trim, bevel=0.02))
    chrome.append(add_cylinder("exhaust_l", 0.055, 0.26, (0.16, 2.15, 0.52), m_chrome, rot=(math.pi / 2, 0, 0), segs=8))
    chrome.append(add_cylinder("exhaust_r", 0.055, 0.26, (-0.16, 2.15, 0.52), m_chrome, rot=(math.pi / 2, 0, 0), segs=8))

    # Side rock sliders
    for sx in (-1.0, 1.0):
        trim.append(add_beveled_box(f"step_{sx}", (0.24, 1.56, 0.09), (sx, -0.02, 0.58), m_trim, bevel=0.02))

    # Sculpted body: hood + raised power dome + open tub + doors + tailgate
    paint.append(add_beveled_box("hood", (1.74, 1.38, 0.56), (0, -1.24, 1.02), m_paint, bevel=0.05))
    paint.append(add_beveled_box("hood_dome", (1.16, 1.04, 0.08), (0, -1.22, 1.31), m_paint, bevel=0.03))
    paint.append(add_beveled_box("tub_floor", (1.72, 2.48, 0.18), (0, 0.68, 0.8), m_paint, bevel=0.02))
    for sx in (-0.84, 0.84):
        paint.append(add_beveled_box(f"side_{sx}", (0.14, 2.48, 0.46), (sx, 0.68, 1.08), m_paint, bevel=0.03))
    paint.append(add_beveled_box("tailgate", (1.76, 0.16, 0.54), (0, 1.9, 1.08), m_paint, bevel=0.03))

    # Angled Wrangler trapezoid fender flares
    for sx in (-1.0, 1.0):
        for cy in (-1.28, 1.22):
            trim.append(add_fender_flare(f"flare_{sx}_{cy}", sx, cy, m_trim))

    # Raked open-top windshield frame + translucent glass (negative Rx leans top backward toward +Y!)
    ws_rot = (-0.22, 0, 0)
    paint.append(add_beveled_box("ws_top", (1.72, 0.09, 0.09), (0, -0.58, 1.92), m_paint, rot=ws_rot, bevel=0.015))
    paint.append(add_beveled_box("ws_l", (0.09, 0.09, 0.68), (0.82, -0.65, 1.6), m_paint, rot=ws_rot, bevel=0.015))
    paint.append(add_beveled_box("ws_r", (0.09, 0.09, 0.68), (-0.82, -0.65, 1.6), m_paint, rot=ws_rot, bevel=0.015))
    glass.append(add_beveled_box("ws_glass", (1.56, 0.03, 0.56), (0, -0.65, 1.6), m_glass, rot=ws_rot, bevel=0.0))

    # Open-top roll bar cage (keeps driver fully visible)
    for sx in (-0.78, 0.78):
        paint.append(add_beveled_box(f"rb_post_{sx}", (0.09, 0.09, 0.68), (sx, 0.34, 1.62), m_paint, bevel=0.018))
        paint.append(add_beveled_box(f"rb_top_{sx}", (0.08, 1.06, 0.08), (sx, -0.14, 1.92), m_paint, bevel=0.018))
    paint.append(add_beveled_box("rb_cross", (1.64, 0.09, 0.09), (0, 0.34, 1.92), m_paint, bevel=0.018))

    # Side mirrors & classic vertical slatted Wrangler grille
    for sx in (-1.0, 1.0):
        trim.append(add_beveled_box(f"mirror_{sx}", (0.18, 0.12, 0.18), (sx, -0.56, 1.36), m_trim, bevel=0.02))
    for i in range(-2, 3):
        trim.append(add_beveled_box(f"grille_{i}", (0.08, 0.08, 0.38), (i * 0.18, -1.94, 1.04), m_trim, bevel=0.01))

    # 3 beveled wooden cargo crates in open rear bed
    for idx, (cx, cy, cz, rz) in enumerate([(-0.36, 1.16, 1.18, 0.08), (0.34, 1.22, 1.18, -0.06), (0.02, 0.68, 1.18, 0.04)]):
        crate.append(add_beveled_box(f"crate_{idx}", (0.54, 0.54, 0.54), (cx, cy, cz), m_crate, rot=(0, 0, rz), bevel=0.025))

    # Headlights, lower markers, taillights
    for sx in (-0.62, 0.62):
        lamp.append(add_cylinder(f"hl_{sx}", 0.12, 0.08, (sx, -1.94, 1.1), m_lamp, rot=(math.pi / 2, 0, 0), segs=12))
        lamp.append(add_beveled_box(f"mk_{sx}", (0.12, 0.06, 0.12), (sx, -1.94, 0.88), m_lamp, bevel=0.01))
    for sx in (-0.78, 0.78):
        tail.append(add_beveled_box(f"tl_{sx}", (0.18, 0.08, 0.22), (sx, 1.98, 1.12), m_tail, bevel=0.015))

    # Join by material into clean minimal draw-call meshes
    joined = join_by_material({
        "JeepPaint": paint,
        "JeepTrim": trim,
        "JeepChrome": chrome,
        "JeepGlass": glass,
        "JeepCrate": crate,
        "JeepTail": tail,
        "JeepLamp": lamp,
    })

    # Report topology stats
    total_verts = sum(len(o.data.vertices) for o in joined)
    total_polys = sum(len(o.data.polygons) for o in joined)
    print(f"[Drivee] Built {len(joined)} merged meshes: {total_verts} verts, {total_polys} polys")

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    print(f"[Drivee] Saved {OUT_BLEND} and exported {OUT_GLB}")


if __name__ == "__main__":
    main()
