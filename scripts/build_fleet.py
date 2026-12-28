"""
Builds 3 clean-topology SUVs in Blender 5.3+ and exports each as both
`scripts/<id>.blend` (editable) and `public/models/<id>.glb` (runtime GLB):
  1. wagoneer - 1991 Jeep Grand Wagoneer (charcoal + woodgrain panels)
  2. lc250    - 2025 Toyota Land Cruiser 250 (heritage blue + white roof)
  3. lc70     - Toyota Land Cruiser 70 Series (sandy tan + snorkel)
"""
import math
import os
import bpy
import bmesh

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB_DIR = os.path.join(REPO_ROOT, "public", "models")
BLEND_DIR = os.path.join(REPO_ROOT, "scripts")
os.makedirs(GLB_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.1, emission=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 0.65
    return mat


def box(name, size, loc, mat, rot=(0, 0, 0), bevel=0.025):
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


def cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), segs=10):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def flare(name, side_x, cy, mat):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    s = 1 if side_x > 0 else -1
    ix, ox = side_x * 0.88, side_x * 1.09
    pts = [
        (cy - 0.54, 0.88), (cy - 0.36, 1.18), (cy + 0.36, 1.18), (cy + 0.54, 0.88),
        (cy + 0.43, 0.88), (cy + 0.28, 1.07), (cy - 0.28, 1.07), (cy - 0.43, 0.88),
    ]
    iv = [bm.verts.new((ix, y, z)) for (y, z) in pts]
    ov = [bm.verts.new((ox, y, z)) for (y, z) in pts]
    bm.faces.new(iv if s < 0 else list(reversed(iv)))
    bm.faces.new(ov if s > 0 else list(reversed(ov)))
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        q = [iv[i], iv[j], ov[j], ov[i]]
        bm.faces.new(q if s < 0 else list(reversed(q)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def greenhouse(name, y_fb, y_rb, y_ft, y_rt, x_b, x_t, z_b, z_t, mat):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    b = [bm.verts.new(v) for v in ((-x_b, y_fb, z_b), (x_b, y_fb, z_b), (x_b, y_rb, z_b), (-x_b, y_rb, z_b))]
    t = [bm.verts.new(v) for v in ((-x_t, y_ft, z_t), (x_t, y_ft, z_t), (x_t, y_rt, z_t), (-x_t, y_rt, z_t))]
    bm.faces.new([b[3], b[2], b[1], b[0]])
    bm.faces.new([t[0], t[1], t[2], t[3]])
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new([b[i], b[j], t[j], t[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def finalize_export(vid, groups):
    for mat_name, objs in groups.items():
        if not objs:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        j = bpy.context.active_object
        j.name = mat_name
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    blend_path = os.path.join(BLEND_DIR, f"{vid}.blend")
    glb_path = os.path.join(GLB_DIR, f"{vid}.glb")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_yup=True, export_apply=True)
    print(f"[Drivee] Exported {vid}: {blend_path} & {glb_path}")


def build_wagoneer():
    clear_scene()
    m_paint = make_mat("JeepPaint", (0.29, 0.3, 0.29), 0.42, 0.18)
    m_trim = make_mat("JeepTrim", (0.14, 0.15, 0.16), 0.85, 0.12)
    m_chrome = make_mat("JeepChrome", (0.82, 0.84, 0.85), 0.18, 0.92)
    m_glass = make_mat("JeepGlass", (0.12, 0.19, 0.21), 0.08, 0.78)
    m_wood = make_mat("JeepCrate", (0.48, 0.29, 0.16), 0.72, 0.05)
    m_amber = make_mat("JeepAmber", (0.95, 0.65, 0.12), 0.3, emission=(1.0, 0.68, 0.12))
    m_tail = make_mat("JeepTail", (0.72, 0.12, 0.09), 0.35, emission=(1.0, 0.15, 0.1))
    m_lamp = make_mat("JeepLamp", (1.0, 0.96, 0.84), 0.2, emission=(1.0, 0.94, 0.78))

    g = {"JeepPaint": [], "JeepTrim": [], "JeepChrome": [], "JeepGlass": [], "JeepCrate": [], "JeepAmber": [], "JeepTail": [], "JeepLamp": []}
    g["JeepPaint"].append(box("lower", (1.82, 4.3, 0.66), (0, 0.0, 1.05), m_paint, bevel=0.05))
    g["JeepPaint"].append(greenhouse("cab", -0.68, 2.08, -0.34, 1.88, 0.88, 0.8, 1.36, 1.96, m_paint))
    # Iconic woodgrain side panels
    for sx in (-0.915, 0.915):
        g["JeepCrate"].append(box(f"wood_{sx}", (0.04, 3.65, 0.34), (sx, 0.08, 1.06), m_wood, bevel=0.01))
        g["JeepChrome"].append(box(f"wtrim_t_{sx}", (0.05, 3.7, 0.04), (sx, 0.08, 1.24), m_chrome, bevel=0.005))
        g["JeepChrome"].append(box(f"wtrim_b_{sx}", (0.05, 3.7, 0.04), (sx, 0.08, 0.88), m_chrome, bevel=0.005))
        g["JeepChrome"].append(box(f"mir_{sx}", (0.18, 0.1, 0.14), (sx * 1.06, -0.58, 1.42), m_chrome, bevel=0.015))
    # Chrome bumpers & guards + grille + roof rack
    for cy in (-2.2, 2.2):
        g["JeepChrome"].append(box(f"bmp_{cy}", (1.86, 0.24, 0.2), (0, cy, 0.72), m_chrome, bevel=0.03))
        for gx in (-0.48, 0.48):
            g["JeepTrim"].append(box(f"bg_{cy}_{gx}", (0.12, 0.28, 0.28), (gx, cy, 0.76), m_trim, bevel=0.015))
    g["JeepChrome"].append(box("grille_frame", (1.42, 0.08, 0.34), (0, -2.14, 1.08), m_chrome, bevel=0.02))
    for gz in (0.99, 1.08, 1.17):
        g["JeepTrim"].append(box(f"gbar_{gz}", (1.28, 0.1, 0.05), (0, -2.15, gz), m_trim, bevel=0.005))
    for sx in (-0.64, 0.64):
        g["JeepChrome"].append(box(f"rr_{sx}", (0.06, 1.95, 0.05), (sx, 0.72, 2.08), m_chrome, bevel=0.01))
        g["JeepLamp"].append(box(f"hl_{sx}", (0.2, 0.08, 0.18), (sx * 1.16, -2.15, 1.1), m_lamp, bevel=0.01))
        g["JeepAmber"].append(box(f"fog_{sx}", (0.22, 0.08, 0.09), (sx * 1.16, -2.15, 0.9), m_amber, bevel=0.01))
        g["JeepTail"].append(box(f"tl_{sx}", (0.12, 0.1, 0.24), (sx * 1.32, 2.14, 1.06), m_tail, bevel=0.01))
    # Windows (negative Rx leans windshield back; positive Rx leans rear hatch forward)
    g["JeepGlass"].append(box("ws", (1.48, 0.04, 0.56), (0, -0.52, 1.65), m_glass, rot=(-0.52, 0, 0), bevel=0))
    g["JeepGlass"].append(box("rg", (1.46, 0.04, 0.48), (0, 1.99, 1.65), m_glass, rot=(0.32, 0, 0), bevel=0))
    for sx in (-0.855, 0.855):
        rs = (0, 0.13 if sx < 0 else -0.13, 0)
        g["JeepGlass"].append(box(f"wf_{sx}", (0.04, 0.72, 0.44), (sx, -0.1, 1.65), m_glass, rot=rs, bevel=0))
        g["JeepGlass"].append(box(f"wm_{sx}", (0.04, 0.68, 0.44), (sx, 0.68, 1.65), m_glass, rot=rs, bevel=0))
        g["JeepGlass"].append(box(f"wr_{sx}", (0.04, 0.76, 0.44), (sx, 1.48, 1.65), m_glass, rot=rs, bevel=0))
    finalize_export("wagoneer", g)


def build_lc250():
    clear_scene()
    m_paint = make_mat("JeepPaint", (0.24, 0.46, 0.82), 0.4, 0.2)  # Heritage blue
    m_roof = make_mat("JeepChrome", (0.92, 0.93, 0.94), 0.45, 0.08)  # Contrasting white roof
    m_trim = make_mat("JeepTrim", (0.12, 0.13, 0.14), 0.82, 0.12)
    m_glass = make_mat("JeepGlass", (0.1, 0.13, 0.15), 0.06, 0.82)
    m_tail = make_mat("JeepTail", (0.76, 0.12, 0.09), 0.35, emission=(1.0, 0.15, 0.1))
    m_lamp = make_mat("JeepLamp", (1.0, 0.97, 0.9), 0.2, emission=(1.0, 0.96, 0.86))

    g = {"JeepPaint": [], "JeepChrome": [], "JeepTrim": [], "JeepGlass": [], "JeepTail": [], "JeepLamp": []}
    g["JeepPaint"].append(box("lower", (1.88, 4.22, 0.72), (0, 0.0, 1.08), m_paint, bevel=0.06))
    g["JeepPaint"].append(greenhouse("cab", -0.62, 2.02, -0.34, 1.9, 0.9, 0.82, 1.4, 1.96, m_paint))
    g["JeepChrome"].append(box("roof", (1.68, 2.28, 0.1), (0, 0.78, 2.0), m_roof, bevel=0.03))
    g["JeepChrome"].append(box("skid_f", (1.16, 0.28, 0.24), (0, -2.06, 0.68), m_roof, bevel=0.03))
    g["JeepChrome"].append(box("skid_r", (1.16, 0.26, 0.22), (0, 2.06, 0.68), m_roof, bevel=0.03))
    # Wide black bumpers, cladding, flares & roof rails
    for cy in (-2.12, 2.12):
        g["JeepTrim"].append(box(f"bmp_{cy}", (1.92, 0.26, 0.28), (0, cy, 0.78), m_trim, bevel=0.04))
    for sx in (-1.0, 1.0):
        g["JeepTrim"].append(box(f"clad_{sx}", (0.14, 1.72, 0.14), (sx * 0.96, 0.0, 0.72), m_trim, bevel=0.02))
        for cy in (-1.3, 1.28):
            g["JeepTrim"].append(flare(f"fl_{sx}_{cy}", sx, cy, m_trim))
        g["JeepTrim"].append(box(f"rr_{sx}", (0.08, 1.92, 0.09), (sx * 0.66, 0.78, 2.09), m_trim, bevel=0.015))
        g["JeepTrim"].append(box(f"mir_{sx}", (0.2, 0.14, 0.18), (sx * 0.99, -0.56, 1.46), m_trim, bevel=0.02))
    g["JeepTrim"].append(box("grille", (1.28, 0.1, 0.28), (0, -2.11, 1.24), m_trim, bevel=0.02))
    g["JeepGlass"].append(box("sunroof", (0.98, 0.95, 0.04), (0, 0.68, 2.055), m_glass, bevel=0))
    g["JeepGlass"].append(box("ws", (1.52, 0.04, 0.56), (0, -0.49, 1.68), m_glass, rot=(-0.48, 0, 0), bevel=0))
    g["JeepGlass"].append(box("rg", (1.46, 0.04, 0.48), (0, 1.97, 1.68), m_glass, rot=(0.22, 0, 0), bevel=0))
    for sx in (-0.875, 0.875):
        rs = (0, 0.13 if sx < 0 else -0.13, 0)
        g["JeepGlass"].append(box(f"wf_{sx}", (0.04, 0.68, 0.44), (sx, -0.08, 1.68), m_glass, rot=rs, bevel=0))
        g["JeepGlass"].append(box(f"wm_{sx}", (0.04, 0.64, 0.44), (sx, 0.68, 1.68), m_glass, rot=rs, bevel=0))
        g["JeepGlass"].append(box(f"wr_{sx}", (0.04, 0.72, 0.44), (sx, 1.48, 1.68), m_glass, rot=rs, bevel=0))
    for sx in (-0.76, 0.76):
        g["JeepLamp"].append(box(f"hl_{sx}", (0.28, 0.1, 0.16), (sx, -2.11, 1.24), m_lamp, bevel=0.015))
        g["JeepTail"].append(box(f"tl_{sx}", (0.22, 0.12, 0.28), (sx * 1.06, 2.1, 1.22), m_tail, bevel=0.02))
    finalize_export("lc250", g)


def build_lc70():
    clear_scene()
    m_paint = make_mat("JeepPaint", (0.76, 0.73, 0.56), 0.46, 0.12)  # Desert sandy beige
    m_trim = make_mat("JeepTrim", (0.15, 0.16, 0.17), 0.84, 0.16)
    m_chrome = make_mat("JeepChrome", (0.72, 0.74, 0.75), 0.28, 0.78)
    m_glass = make_mat("JeepGlass", (0.1, 0.12, 0.14), 0.08, 0.78)
    m_amber = make_mat("JeepAmber", (0.92, 0.48, 0.08), 0.35, emission=(1.0, 0.5, 0.08))
    m_tail = make_mat("JeepTail", (0.72, 0.12, 0.09), 0.35, emission=(1.0, 0.15, 0.1))
    m_lamp = make_mat("JeepLamp", (1.0, 0.96, 0.86), 0.2, emission=(1.0, 0.95, 0.82))

    g = {"JeepPaint": [], "JeepTrim": [], "JeepChrome": [], "JeepGlass": [], "JeepAmber": [], "JeepTail": [], "JeepLamp": []}
    g["JeepPaint"].append(box("lower", (1.82, 4.18, 0.68), (0, 0.0, 1.06), m_paint, bevel=0.04))
    g["JeepPaint"].append(box("hood_ridge", (1.08, 1.22, 0.07), (0, -1.32, 1.41), m_paint, bevel=0.025))
    g["JeepPaint"].append(greenhouse("cab", -0.64, 2.06, -0.44, 1.98, 0.88, 0.82, 1.38, 2.0, m_paint))
    # Iconic LC70 snorkel on right fender (-X)
    g["JeepTrim"].append(box("snork_side", (0.12, 1.1, 0.12), (-0.94, -1.16, 1.28), m_trim, bevel=0.02))
    g["JeepTrim"].append(box("snork_up", (0.12, 0.12, 0.82), (-0.92, -0.64, 1.66), m_trim, rot=(-0.24, 0, 0), bevel=0.02))
    g["JeepTrim"].append(cyl("snork_top", 0.11, 0.16, (-0.92, -0.54, 2.1), m_trim, segs=10))
    # Heavy bumpers, flares, steps & heritage grille
    for cy in (-2.12, 2.12):
        g["JeepTrim"].append(box(f"bmp_{cy}", (1.92, 0.28, 0.26), (0, cy, 0.74), m_trim, bevel=0.03))
        g["JeepChrome"].append(box(f"bctr_{cy}", (1.08, 0.3, 0.2), (0, cy, 0.74), m_chrome, bevel=0.02))
    for sx in (-1.0, 1.0):
        g["JeepTrim"].append(box(f"step_{sx}", (0.2, 1.66, 0.08), (sx * 0.96, 0.04, 0.68), m_trim, bevel=0.015))
        for cy in (-1.28, 1.26):
            g["JeepTrim"].append(flare(f"fl_{sx}_{cy}", sx, cy, m_trim))
        g["JeepTrim"].append(box(f"mir_{sx}", (0.18, 0.14, 0.2), (sx * 0.99, -0.56, 1.48), m_trim, bevel=0.02))
    g["JeepTrim"].append(box("grille", (1.36, 0.1, 0.36), (0, -2.09, 1.16), m_trim, bevel=0.02))
    # Round heritage headlights + amber corner markers + vertical taillights
    for sx in (-0.54, 0.54):
        g["JeepLamp"].append(cyl(f"hl_{sx}", 0.13, 0.08, (sx, -2.11, 1.16), m_lamp, rot=(math.pi / 2, 0, 0), segs=12))
    for sx in (-0.82, 0.82):
        g["JeepAmber"].append(box(f"mk_{sx}", (0.14, 0.1, 0.16), (sx, -2.08, 1.16), m_amber, bevel=0.01))
        g["JeepTail"].append(box(f"tl_{sx}", (0.14, 0.1, 0.28), (sx * 1.04, 2.08, 1.16), m_tail, bevel=0.015))
    # Windows (barn-door rear split feel)
    g["JeepGlass"].append(box("ws", (1.52, 0.04, 0.56), (0, -0.55, 1.7), m_glass, rot=(-0.31, 0, 0), bevel=0))
    for sx in (-0.38, 0.38):
        g["JeepGlass"].append(box(f"rg_{sx}", (0.64, 0.04, 0.5), (sx, 2.02, 1.7), m_glass, rot=(0.12, 0, 0), bevel=0))
    for sx in (-0.86, 0.86):
        rs = (0, 0.1 if sx < 0 else -0.1, 0)
        g["JeepGlass"].append(box(f"wf_{sx}", (0.04, 0.72, 0.48), (sx, -0.06, 1.7), m_glass, rot=rs, bevel=0))
        g["JeepGlass"].append(box(f"wm_{sx}", (0.04, 0.68, 0.48), (sx, 0.72, 1.7), m_glass, rot=rs, bevel=0))
        g["JeepGlass"].append(box(f"wr_{sx}", (0.04, 0.78, 0.48), (sx, 1.54, 1.7), m_glass, rot=rs, bevel=0))
    finalize_export("lc70", g)


if __name__ == "__main__":
    build_wagoneer()
    build_lc250()
    build_lc70()
