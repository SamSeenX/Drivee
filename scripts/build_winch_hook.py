import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
BLEND_PATH = os.path.join(SCRIPT_DIR, "winch_hook.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "winch_hook.glb")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, metallic=0.82, roughness=0.34):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    mat.diffuse_color = rgba
    return mat


def add_curved_tube(bm, pts, radii, segs=8):
    rings = []
    for i, (pt, rad) in enumerate(zip(pts, radii)):
        tangent = (pts[i + 1] - pts[i]).normalized() if i < len(pts) - 1 else (pts[i] - pts[i - 1]).normalized()
        rot = Vector((0, 0, 1)).rotation_difference(tangent).to_matrix()
        ring = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            ring.append(bm.verts.new(pt + (rot @ Vector((math.cos(a) * rad, math.sin(a) * rad, 0.0)))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][ns], rings[i + 1][ns], rings[i + 1][s]))
    bm.faces.new(rings[-1])


def make_obj(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def main():
    clear_scene()
    steel_mat = make_mat("ForgedSteel", (0.52, 0.56, 0.60, 1.0), metallic=0.88, roughness=0.30)
    dark_iron_mat = make_mat("DarkIron", (0.20, 0.22, 0.25, 1.0), metallic=0.80, roughness=0.44)
    amber_mat = make_mat("SafetyAmber", (0.94, 0.50, 0.14, 1.0), metallic=0.25, roughness=0.38)

    # Cable points toward +Y, hook points forward along -Y (Three.js +Z)
    # 1) Rear forged shackle eyelet ring centered at (0, 0, 0)
    bm_eye = bmesh.new()
    eye_pts = []
    eye_rads = []
    segs = 14
    for i in range(segs + 1):
        a = (i / segs) * math.pi * 2.0
        eye_pts.append(Vector((math.cos(a) * 0.075, math.sin(a) * 0.075 - 0.02, 0.0)))
        eye_rads.append(0.026)
    add_curved_tube(bm_eye, eye_pts, eye_rads, segs=7)
    make_obj("Hook_Eyelet", bm_eye, steel_mat)

    # 2) Central forged iron shank + tapered nose spike
    bm_shank = bmesh.new()
    shank_pts = [
        Vector((0.0, -0.07, 0.0)),
        Vector((0.0, -0.22, 0.0)),
        Vector((0.0, -0.38, 0.0)),
        Vector((0.0, -0.54, 0.0)),
        Vector((0.0, -0.66, 0.0)),
    ]
    shank_rads = [0.048, 0.056, 0.068, 0.044, 0.012]
    add_curved_tube(bm_shank, shank_pts, shank_rads, segs=10)
    make_obj("Hook_Shank", bm_shank, dark_iron_mat)

    # 3) Safety-amber recovery collar sleeve for clear visual readability in grass/mud
    bm_col = bmesh.new()
    m_col = Matrix.Translation((0.0, -0.20, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "X")
    bmesh.ops.create_cone(bm_col, cap_ends=True, segments=12, radius1=0.072, radius2=0.066, depth=0.14, matrix=m_col)
    make_obj("Hook_Collar", bm_col, amber_mat)

    # 4) 4 smoothly curved forged grappling flukes / prongs radiating outward & hooking back
    bm_prongs = bmesh.new()
    for i in range(4):
        ang = (i / 4) * math.pi * 2.0 + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            Vector((ca * 0.04, -0.44, sa * 0.04)),
            Vector((ca * 0.14, -0.42, sa * 0.14)),
            Vector((ca * 0.24, -0.33, sa * 0.24)),
            Vector((ca * 0.27, -0.20, sa * 0.27)),
            Vector((ca * 0.23, -0.10, sa * 0.23)),
        ]
        rads = [0.042, 0.036, 0.028, 0.018, 0.005]
        add_curved_tube(bm_prongs, pts, rads, segs=7)
    make_obj("Hook_Prongs", bm_prongs, steel_mat)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print(f"Saved {BLEND_PATH} and exported {GLB_PATH}")


if __name__ == "__main__":
    main()
