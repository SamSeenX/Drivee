import math
import os
import random
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
from build_nature_hero import (
    build_hero_sakura,
    build_hero_maple,
    build_hero_cypress,
    build_birch_tree,
    build_bonsai_tree,
    build_lotus_pad,
    build_lavender_clump,
    build_ancient_giant,
)
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
BLEND_PATH = os.path.join(SCRIPT_DIR, "nature.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "nature.glb")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.88, metallic=0.0, use_vcol=False):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if use_vcol:
        vcol = nt.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = "Color"
        nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    mat.diffuse_color = rgba
    return mat


def add_mesh_obj(name, bm, mat, loc=(0, 0, 0), smooth=False):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def set_vertex_colors(mesh, color_fn):
    ca = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    verts = mesh.vertices
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            v = verts[mesh.loops[li].vertex_index]
            ca.data[li].color = color_fn(v.co, v.normal)


def build_boulder(name, seed, mat, loc, flatten_top=False, angular=False):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    # Sculpted stratified rock silhouette (unit radius ~1.0, height ~1.0, skirt slightly below 0)
    planes = []
    for _ in range(5):
        n = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.1, 0.9))).normalized()
        planes.append((n, rng.uniform(0.68, 0.96)))

    for v in bm.verts:
        p = v.co.copy()
        n_wave = (
            math.sin(p.x * 3.2 + seed) * 0.11
            + math.cos(p.y * 2.9 - seed * 0.7) * 0.11
            + math.sin(p.z * 3.8 + p.x * 2.1) * 0.08
        )
        p *= 1.0 + n_wave
        if angular:
            for pn, dist in planes:
                d = p.dot(pn)
                if d > dist:
                    p -= pn * (d - dist) * 0.78
        if flatten_top and p.z > 0.58:
            p.z = 0.58 + (p.z - 0.58) * 0.35
        # Flat grounded underside
        if p.z < 0.0:
            p.z *= 0.28
        else:
            p.z *= 0.92
        p.z += 0.12
        v.co = p

    obj = add_mesh_obj(name, bm, mat, loc=loc, smooth=not angular)

    def rock_color(co, norm):
        up = max(0.0, norm.z)
        moss = max(0.0, min(1.0, (up - 0.52) * 2.4))
        ao = 0.52 + 0.48 * max(0.0, min(1.0, co.z / 0.52))
        if angular:
            r = (0.48 * (1 - moss) + 0.34 * moss) * ao
            g = (0.47 * (1 - moss) + 0.44 * moss) * ao
            b = (0.45 * (1 - moss) + 0.25 * moss) * ao
        else:
            r = (0.50 * (1 - moss) + 0.38 * moss) * ao
            g = (0.52 * (1 - moss) + 0.52 * moss) * ao
            b = (0.49 * (1 - moss) + 0.24 * moss) * ao
        return (r, g, b, 1.0)

    set_vertex_colors(obj.data, rock_color)
    return obj


def build_pebble(name, seed, mat, loc):
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        p = v.co.copy()
        wobble = 1.0 + 0.14 * math.sin(p.x * 2.7 + seed) + 0.1 * math.cos(p.y * 3.1)
        p.x *= wobble * 1.15
        p.y *= wobble * 0.95
        p.z *= 0.58 * wobble
        if p.z < 0.0:
            p.z *= 0.45
        p.z += 0.16
        v.co = p
    obj = add_mesh_obj(name, bm, mat, loc=loc, smooth=True)
    tint = rng.uniform(0.45, 0.62)
    set_vertex_colors(
        obj.data,
        lambda co, _n: (
            tint * (0.62 + 0.38 * min(1.0, max(0.0, co.z / 0.45))),
            tint * 0.98 * (0.62 + 0.38 * min(1.0, max(0.0, co.z / 0.45))),
            tint * 0.92 * (0.62 + 0.38 * min(1.0, max(0.0, co.z / 0.45))),
            1.0,
        ),
    )
    return obj


def add_tapered_trunk(bm, height, r_bot, r_top, segs=7, curve_x=0.0):
    rings = 4
    ring_verts = []
    for i in range(rings + 1):
        t = i / rings
        z = t * height - 0.12
        r = r_bot + (r_top - r_bot) * (t ** 0.85)
        ox = curve_x * (t * t)
        verts = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            flare = 1.24 if i == 0 else 1.0
            verts.append(bm.verts.new((ox + math.cos(a) * r * flare, math.sin(a) * r * flare, z)))
        ring_verts.append(verts)
    for i in range(rings):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((ring_verts[i][s], ring_verts[i][ns], ring_verts[i + 1][ns], ring_verts[i + 1][s]))
    bm.faces.new(ring_verts[-1])


def build_pine(bark_mat, foliage_mat, loc):
    # Trunk
    bm_t = bmesh.new()
    add_tapered_trunk(bm_t, 5.8, 0.42, 0.12, segs=7, curve_x=0.08)
    trunk = add_mesh_obj("Pine_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    # 4 notched, slightly drooping conifer skirts
    bm_f = bmesh.new()
    tiers = [
        (1.65, 2.55, 2.5, 9),
        (3.05, 2.1, 2.35, 9),
        (4.35, 1.62, 2.15, 8),
        (5.55, 1.08, 1.85, 7),
    ]
    for idx, (base_z, rad, h, segs) in enumerate(tiers):
        ring_b = []
        ring_m = []
        top = bm_f.verts.new((0.05 * (idx % 2), -0.04, base_z + h))
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0 + idx * 0.42
            notch = 0.84 if s % 2 == 0 else 1.08
            droop = -0.18 if s % 2 == 1 else 0.08
            ring_b.append(bm_f.verts.new((math.cos(a) * rad * notch, math.sin(a) * rad * notch, base_z + droop)))
            ring_m.append(bm_f.verts.new((math.cos(a) * rad * 0.56, math.sin(a) * rad * 0.56, base_z + h * 0.48)))
        for s in range(segs):
            ns = (s + 1) % segs
            bm_f.faces.new((ring_b[s], ring_b[ns], ring_m[ns], ring_m[s]))
            bm_f.faces.new((ring_m[s], ring_m[ns], top))
        bm_f.faces.new(list(reversed(ring_b)))

    foliage = add_mesh_obj("Pine_Foliage", bm_f, foliage_mat, loc=loc, smooth=False)
    set_vertex_colors(
        foliage.data,
        lambda co, _n: (
            0.16 + 0.08 * min(1.0, max(0.0, co.z / 7.5)),
            0.35 + 0.16 * min(1.0, max(0.0, co.z / 7.5)),
            0.24 + 0.09 * min(1.0, max(0.0, co.z / 7.5)),
            1.0,
        ),
    )
    return trunk, foliage


def build_broadleaf(prefix, bark_mat, foliage_mat, loc, base_rgb, tip_rgb, seed):
    rng = random.Random(seed)
    bm_t = bmesh.new()
    add_tapered_trunk(bm_t, 4.1, 0.40, 0.16, segs=7, curve_x=0.22 if prefix == "Blossom" else -0.14)
    trunk = add_mesh_obj(f"{prefix}_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    bm_f = bmesh.new()
    lobes = [
        (0.0, 0.0, 4.65, 2.05, 1.48),
        (-1.25, 0.55, 3.95, 1.45, 1.12),
        (1.2, -0.5, 4.05, 1.52, 1.18),
        (0.32, 0.85, 5.25, 1.32, 1.05),
        (-0.55, -0.88, 3.88, 1.22, 0.96),
    ]
    for lx, ly, lz, rx, rz in lobes:
        ret = bmesh.ops.create_icosphere(bm_f, subdivisions=2, radius=1.0)
        for v in ret["verts"]:
            p = v.co.copy()
            puff = 1.0 + 0.08 * math.sin(p.x * 3.4 + seed) + 0.07 * math.cos(p.y * 3.1)
            v.co = Vector((lx + p.x * rx * puff, ly + p.y * rx * puff, lz + p.z * rz * puff))

    foliage = add_mesh_obj(f"{prefix}_Foliage", bm_f, foliage_mat, loc=loc, smooth=True)

    def canopy_col(co, norm):
        t = max(0.0, min(1.0, (co.z - 3.0) / 3.2))
        shade = 0.78 + 0.24 * max(0.0, norm.z)
        return (
            (base_rgb[0] + (tip_rgb[0] - base_rgb[0]) * t) * shade,
            (base_rgb[1] + (tip_rgb[1] - base_rgb[1]) * t) * shade,
            (base_rgb[2] + (tip_rgb[2] - base_rgb[2]) * t) * shade,
            1.0,
        )

    set_vertex_colors(foliage.data, canopy_col)
    return trunk, foliage


def add_leaf_card(bm, center, yaw, pitch, roll, rx, ry):
    # Slightly arched 6-vertex diamond/leaf spray card so light catches distinct airy petals
    rot = (
        Matrix.Rotation(yaw, 4, "Z")
        @ Matrix.Rotation(pitch, 4, "X")
        @ Matrix.Rotation(roll, 4, "Y")
    )
    local_pts = [
        Vector((0.0, -ry, 0.04)),
        Vector((rx * 0.72, -ry * 0.32, 0.10)),
        Vector((rx, 0.0, 0.0)),
        Vector((rx * 0.58, ry * 0.55, -0.06)),
        Vector((0.0, ry, -0.14)),
        Vector((-rx * 0.58, ry * 0.55, -0.06)),
        Vector((-rx, 0.0, 0.0)),
        Vector((-rx * 0.72, -ry * 0.32, 0.10)),
    ]
    mid = bm.verts.new(center + Vector((0.0, 0.0, 0.08)))
    ring = [bm.verts.new(center + (rot @ p)) for p in local_pts]
    n = len(ring)
    for i in range(n):
        bm.faces.new((ring[i], ring[(i + 1) % n], mid))


def build_sakura(bark_mat, foliage_mat, loc):
    rng = random.Random(303)
    # Gnarled main trunk + 4 reaching secondary branches so the leafy canopy feels airy & real
    bm_t = bmesh.new()
    add_tapered_trunk(bm_t, 3.6, 0.44, 0.18, segs=8, curve_x=0.48)
    branches = [
        (Vector((0.28, 0.0, 2.35)), Vector((1.95, 0.45, 3.85)), 0.15),
        (Vector((0.22, 0.0, 2.55)), Vector((-1.65, 0.75, 4.05)), 0.14),
        (Vector((0.36, 0.0, 2.75)), Vector((1.25, -1.45, 4.15)), 0.13),
        (Vector((0.40, 0.0, 3.05)), Vector((-0.55, -1.25, 4.65)), 0.12),
    ]
    for p0, p1, rad in branches:
        d = p1 - p0
        length = d.length
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        m = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_t, cap_ends=True, segments=6, radius1=rad, radius2=rad * 0.45, depth=length, matrix=m)
    trunk = add_mesh_obj("Sakura_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    # Bushy layered blossom-leaf sprays (no boulder-like round spheres!)
    bm_f = bmesh.new()
    clusters = [
        (0.55, 0.10, 4.55, 1.35, 10),
        (1.85, 0.48, 3.92, 1.15, 9),
        (-1.55, 0.72, 4.10, 1.15, 9),
        (1.22, -1.35, 4.18, 1.05, 8),
        (-0.55, -1.18, 4.62, 1.02, 8),
        (0.35, 1.25, 4.25, 0.95, 7),
        (2.35, -0.25, 3.45, 0.85, 6),
    ]
    for cx, cy, cz, spread, cnt in clusters:
        for _ in range(cnt):
            ang = rng.uniform(0, math.pi * 2)
            dist = rng.uniform(0.05, spread * 0.78)
            pos = Vector((cx + math.cos(ang) * dist, cy + math.sin(ang) * dist, cz + rng.uniform(-0.42, 0.48)))
            add_leaf_card(
                bm_f,
                pos,
                rng.uniform(0, math.pi * 2),
                rng.uniform(-0.52, 0.45),
                rng.uniform(-0.42, 0.42),
                rng.uniform(0.46, 0.82),
                rng.uniform(0.55, 0.95),
            )

    foliage = add_mesh_obj("Sakura_Foliage", bm_f, foliage_mat, loc=loc, smooth=False)
    set_vertex_colors(
        foliage.data,
        lambda co, norm: (
            (0.92 + 0.08 * max(0.0, norm.z)) * (0.86 + 0.14 * max(0.0, min(1.0, (co.z - 3.0) / 2.2))),
            (0.52 + 0.28 * max(0.0, min(1.0, (co.z - 3.0) / 2.2))) * (0.84 + 0.16 * max(0.0, norm.z)),
            (0.64 + 0.24 * max(0.0, min(1.0, (co.z - 3.0) / 2.2))) * (0.84 + 0.16 * max(0.0, norm.z)),
            1.0,
        ),
    )
    return trunk, foliage


def build_cypress(bark_mat, foliage_mat, loc):
    bm_t = bmesh.new()
    add_tapered_trunk(bm_t, 6.2, 0.34, 0.08, segs=7, curve_x=0.04)
    trunk = add_mesh_obj("Cypress_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    bm_f = bmesh.new()
    tiers = [
        (1.3, 1.35, 2.3, 8),
        (2.8, 1.18, 2.2, 8),
        (4.2, 0.96, 2.1, 7),
        (5.55, 0.72, 1.95, 7),
        (6.75, 0.45, 1.75, 6),
    ]
    for idx, (bz, rad, h, segs) in enumerate(tiers):
        rb = []
        top = bm_f.verts.new((0.0, 0.0, bz + h))
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0 + idx * 0.35
            n = 0.88 if s % 2 == 0 else 1.08
            rb.append(bm_f.verts.new((math.cos(a) * rad * n, math.sin(a) * rad * n, bz)))
        for s in range(segs):
            ns = (s + 1) % segs
            bm_f.faces.new((rb[s], rb[ns], top))
        bm_f.faces.new(list(reversed(rb)))

    foliage = add_mesh_obj("Cypress_Foliage", bm_f, foliage_mat, loc=loc, smooth=False)
    set_vertex_colors(
        foliage.data,
        lambda co, _n: (
            0.12 + 0.07 * min(1.0, max(0.0, co.z / 8.0)),
            0.28 + 0.16 * min(1.0, max(0.0, co.z / 8.0)),
            0.20 + 0.08 * min(1.0, max(0.0, co.z / 8.0)),
            1.0,
        ),
    )
    return trunk, foliage


def build_bush(foliage_mat, loc):
    bm = bmesh.new()
    lobes = [
        (0.0, 0.0, 0.52, 0.82, 0.58),
        (-0.56, 0.28, 0.38, 0.58, 0.44),
        (0.54, -0.26, 0.40, 0.62, 0.46),
        (0.18, 0.48, 0.44, 0.50, 0.42),
    ]
    for lx, ly, lz, rx, rz in lobes:
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in ret["verts"]:
            p = v.co.copy()
            puff = 1.0 + 0.12 * math.sin(p.x * 3.1 + p.y * 2.5)
            v.co = Vector((lx + p.x * rx * puff, ly + p.y * rx * puff, max(0.0, lz + p.z * rz * puff)))
    obj = add_mesh_obj("Bush_Shrub", bm, foliage_mat, loc=loc, smooth=True)
    set_vertex_colors(
        obj.data,
        lambda co, norm: (
            (0.20 + 0.18 * max(0.0, co.z)) * (0.72 + 0.28 * max(0.0, norm.z)),
            (0.36 + 0.26 * max(0.0, co.z)) * (0.72 + 0.28 * max(0.0, norm.z)),
            (0.12 + 0.10 * max(0.0, co.z)) * (0.72 + 0.28 * max(0.0, norm.z)),
            1.0,
        ),
    )
    return obj


def build_fern(foliage_mat, loc):
    bm = bmesh.new()
    fronds = 7
    for i in range(fronds):
        a = (i / fronds) * math.pi * 2.0 + (i % 2) * 0.2
        length = 0.82 + (i % 3) * 0.14
        w = 0.20
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa, ca
        v0 = bm.verts.new((px * w * 0.35, py * w * 0.35, 0.02))
        v1 = bm.verts.new((-px * w * 0.35, -py * w * 0.35, 0.02))
        v2 = bm.verts.new((ca * length * 0.45 + px * w, sa * length * 0.45 + py * w, 0.36))
        v3 = bm.verts.new((ca * length * 0.45 - px * w, sa * length * 0.45 - py * w, 0.36))
        v4 = bm.verts.new((ca * length * 0.82 + px * w * 0.52, sa * length * 0.82 + py * w * 0.52, 0.42))
        v5 = bm.verts.new((ca * length * 0.82 - px * w * 0.52, sa * length * 0.82 - py * w * 0.52, 0.42))
        v6 = bm.verts.new((ca * length, sa * length, 0.24))
        bm.faces.new((v0, v1, v3, v2))
        bm.faces.new((v2, v3, v5, v4))
        bm.faces.new((v4, v5, v6))
    obj = add_mesh_obj("Fern_Cluster", bm, foliage_mat, loc=loc, smooth=False)
    set_vertex_colors(
        obj.data,
        lambda co, _n: (
            0.22 + 0.24 * min(1.0, math.hypot(co.x, co.y) / 0.9),
            0.44 + 0.28 * min(1.0, math.hypot(co.x, co.y) / 0.9),
            0.14 + 0.12 * min(1.0, math.hypot(co.x, co.y) / 0.9),
            1.0,
        ),
    )
    return obj


def build_wildflower(foliage_mat, loc):
    bm = bmesh.new()
    stems = [
        (0.0, 0.0, 0.46, (0.98, 0.86, 0.36)),
        (0.22, 0.16, 0.38, (0.98, 0.96, 0.88)),
        (-0.20, 0.14, 0.42, (0.86, 0.66, 0.94)),
        (0.12, -0.22, 0.36, (0.98, 0.72, 0.76)),
        (-0.18, -0.16, 0.40, (0.96, 0.88, 0.42)),
    ]
    bloom_lookup = []
    for sx, sy, sh, col in stems:
        m = Matrix.Translation((sx, sy, sh * 0.5)) @ Matrix.Diagonal((0.028, 0.028, sh, 1.0))
        ret_s = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
        for v in ret_s["verts"]:
            bloom_lookup.append((v, (0.24, 0.46, 0.16, 1.0)))
        ret_b = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.095)
        for v in ret_b["verts"]:
            v.co += Vector((sx, sy, sh))
            bloom_lookup.append((v, (col[0], col[1], col[2], 1.0)))
    cmap = {v: c for v, c in bloom_lookup}
    obj = add_mesh_obj("Wildflower_Clump", bm, foliage_mat, loc=loc, smooth=False)
    ca = obj.data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    verts = obj.data.vertices
    # Map by z height since bmesh vertices were freed on to_mesh
    for poly in obj.data.polygons:
        for li in poly.loop_indices:
            co = verts[obj.data.loops[li].vertex_index].co
            if co.z < 0.30:
                ca.data[li].color = (0.24, 0.46, 0.16, 1.0)
            elif co.x > 0.14 and co.y > 0.08:
                ca.data[li].color = (0.98, 0.96, 0.88, 1.0)
            elif co.x < -0.10 and co.y > 0.05:
                ca.data[li].color = (0.86, 0.64, 0.94, 1.0)
            elif co.x > 0.05 and co.y < -0.10:
                ca.data[li].color = (0.98, 0.68, 0.74, 1.0)
            else:
                ca.data[li].color = (0.98, 0.86, 0.34, 1.0)
    return obj


def build_boulder_c(mat, loc):
    # Tall jagged granite crag rock
    obj = build_boulder("Boulder_C", 59, mat, loc, flatten_top=False, angular=True)
    for v in obj.data.vertices:
        v.co.x *= 0.84
        v.co.y *= 0.78
        if v.co.z > 0.15:
            v.co.z *= 1.48
    return obj


def build_boulder_d(mat, loc):
    # Wide flat climbable stepping-slab rock
    obj = build_boulder("Boulder_D", 83, mat, loc, flatten_top=True, angular=False)
    for v in obj.data.vertices:
        v.co.x *= 1.32
        v.co.y *= 1.18
        v.co.z *= 0.62
    return obj


def build_bush_berry(foliage_mat, loc):
    rng = random.Random(409)
    bm = bmesh.new()
    # Keep berry faces strictly separated by polygon area / small radius
    for lx, ly, lz, rx, rz in [(0, 0, 0.42, 0.65, 0.46), (-0.42, 0.22, 0.32, 0.46, 0.36), (0.4, -0.2, 0.34, 0.48, 0.38)]:
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in ret["verts"]:
            p = v.co.copy()
            v.co = Vector((lx + p.x * rx, ly + p.y * rx, max(0.0, lz + p.z * rz)))
    berry_verts = set()
    for _ in range(9):
        a = rng.uniform(0, math.pi * 2)
        d = rng.uniform(0.32, 0.56)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.065)
        for v in ret["verts"]:
            v.co += Vector((math.cos(a) * d, math.sin(a) * d, rng.uniform(0.28, 0.64)))
            berry_verts.add(v)
    berry_faces = {f.index for f in (bm.faces.ensure_lookup_table() or bm.faces) if all(v in berry_verts for v in f.verts)}
    obj = add_mesh_obj("Bush_Berry", bm, foliage_mat, loc=loc, smooth=True)
    ca = obj.data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    verts = obj.data.vertices
    for poly in obj.data.polygons:
        is_berry = poly.index in berry_faces
        for li in poly.loop_indices:
            co = verts[obj.data.loops[li].vertex_index].co
            if is_berry:
                ca.data[li].color = (0.86, 0.22, 0.18, 1.0)
            else:
                t = max(0.0, min(1.0, co.z / 0.7))
                ca.data[li].color = (0.18 + 0.16 * t, 0.36 + 0.24 * t, 0.12 + 0.08 * t, 1.0)
    return obj


def build_bush_flowering(foliage_mat, loc):
    rng = random.Random(521)
    bm = bmesh.new()
    for lx, ly, lz, rx, rz in [(0, 0, 0.44, 0.68, 0.48), (-0.44, -0.18, 0.34, 0.48, 0.36), (0.42, 0.22, 0.35, 0.46, 0.36)]:
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in ret["verts"]:
            p = v.co.copy()
            v.co = Vector((lx + p.x * rx, ly + p.y * rx, max(0.0, lz + p.z * rz)))
    bloom_verts = set()
    for _ in range(8):
        a = rng.uniform(0, math.pi * 2)
        d = rng.uniform(0.24, 0.56)
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.075)
        for v in ret["verts"]:
            v.co += Vector((math.cos(a) * d, math.sin(a) * d, rng.uniform(0.36, 0.72)))
            bloom_verts.add(v)
    bloom_faces = {f.index for f in (bm.faces.ensure_lookup_table() or bm.faces) if all(v in bloom_verts for v in f.verts)}
    obj = add_mesh_obj("Bush_Flowering", bm, foliage_mat, loc=loc, smooth=True)
    ca = obj.data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    verts = obj.data.vertices
    for poly in obj.data.polygons:
        is_bloom = poly.index in bloom_faces
        for li in poly.loop_indices:
            co = verts[obj.data.loops[li].vertex_index].co
            if is_bloom:
                ca.data[li].color = (0.96, 0.88, 0.74, 1.0)
            else:
                t = max(0.0, min(1.0, co.z / 0.75))
                ca.data[li].color = (0.20 + 0.18 * t, 0.38 + 0.24 * t, 0.14 + 0.08 * t, 1.0)
    return obj


def build_plant_clover(foliage_mat, loc):
    bm = bmesh.new()
    for i in range(6):
        a = (i / 6) * math.pi * 2.0 + 0.2
        r = 0.24 + (i % 2) * 0.12
        pos = Vector((math.cos(a) * r, math.sin(a) * r, 0.14 + (i % 2) * 0.06))
        add_leaf_card(bm, pos, a, -0.35, 0.0, 0.22, 0.26)
    obj = add_mesh_obj("Plant_Clover", bm, foliage_mat, loc=loc, smooth=False)
    set_vertex_colors(obj.data, lambda co, _n: (0.24 + 0.2 * co.z, 0.52 + 0.3 * co.z, 0.14, 1.0))
    return obj


def build_plant_tuft(foliage_mat, loc):
    bm = bmesh.new()
    blades = 9
    for i in range(blades):
        a = (i / blades) * math.pi * 2.0
        h = 0.42 + (i % 3) * 0.16
        lean = 0.26 + (i % 2) * 0.14
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa, ca
        w = 0.068
        v0 = bm.verts.new((px * w, py * w, 0.0))
        v1 = bm.verts.new((-px * w, -py * w, 0.0))
        v2 = bm.verts.new((ca * lean * 0.5 + px * w * 0.55, sa * lean * 0.5 + py * w * 0.55, h * 0.58))
        v3 = bm.verts.new((ca * lean * 0.5 - px * w * 0.55, sa * lean * 0.5 - py * w * 0.55, h * 0.58))
        v4 = bm.verts.new((ca * lean, sa * lean, h))
        bm.faces.new((v0, v1, v3, v2))
        bm.faces.new((v2, v3, v4))
    obj = add_mesh_obj("Plant_Tuft", bm, foliage_mat, loc=loc, smooth=False)
    set_vertex_colors(
        obj.data,
        lambda co, _n: (
            0.22 + 0.26 * min(1.0, co.z / 0.65),
            0.46 + 0.28 * min(1.0, co.z / 0.65),
            0.16 + 0.10 * min(1.0, co.z / 0.65),
            1.0,
        ),
    )
    return obj


def build_mushroom_cluster(foliage_mat, loc):
    bm = bmesh.new()
    caps = [(0.0, 0.0, 0.24, 0.14), (0.16, 0.10, 0.18, 0.10), (-0.14, 0.12, 0.14, 0.085)]
    cap_verts = set()
    for mx, my, mh, mr in caps:
        m_st = Matrix.Translation((mx, my, mh * 0.5)) @ Matrix.Diagonal((mr * 0.34, mr * 0.34, mh, 1.0))
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=1.0, radius2=0.72, depth=1.0, matrix=m_st)
        m_cp = Matrix.Translation((mx, my, mh)) @ Matrix.Diagonal((mr, mr, mr * 0.58, 1.0))
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=m_cp)
        for v in ret["verts"]:
            if v.co.z < mh - 0.01:
                v.co.z = mh - 0.01
            cap_verts.add(v)
    cap_faces = {f.index for f in (bm.faces.ensure_lookup_table() or bm.faces) if all(v in cap_verts for v in f.verts)}
    obj = add_mesh_obj("Mushroom_Cluster", bm, foliage_mat, loc=loc, smooth=True)
    ca = obj.data.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
    for poly in obj.data.polygons:
        is_cap = poly.index in cap_faces
        for li in poly.loop_indices:
            ca.data[li].color = (0.86, 0.22, 0.18, 1.0) if is_cap else (0.94, 0.90, 0.80, 1.0)
    return obj


def build_fallen_log(bark_mat, loc):
    bm = bmesh.new()
    m = Matrix.Translation((0.0, 0.18, 0.0)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y")
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.28, radius2=0.22, depth=2.6, matrix=m)
    obj = add_mesh_obj("Fallen_Log", bm, bark_mat, loc=loc, smooth=True)
    set_vertex_colors(
        obj.data,
        lambda _co, norm: (0.28, 0.44, 0.18, 1.0) if norm.z > 0.55 else (0.34, 0.24, 0.16, 1.0),
    )
    return obj


def build_leaf_pile(foliage_mat, loc):
    bm = bmesh.new()
    for lx, ly, lz, rx, rz in [(0, 0, 0.06, 0.95, 0.24), (0.42, 0.22, 0.04, 0.62, 0.18), (-0.38, -0.24, 0.04, 0.58, 0.16)]:
        m = Matrix.Translation((lx, ly, lz)) @ Matrix.Diagonal((rx, rx * 0.88, rz, 1.0))
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=m)
        for v in ret["verts"]:
            if v.co.z < 0.0:
                v.co.z = 0.0
    obj = add_mesh_obj("Leaf_Pile", bm, foliage_mat, loc=loc, smooth=True)
    set_vertex_colors(
        obj.data,
        lambda co, _n: (
            0.78 + 0.18 * math.sin(co.x * 3.0),
            0.34 + 0.26 * math.cos(co.y * 3.2),
            0.09,
            1.0,
        ),
    )
    return obj


def build_camp_tent(canvas_mat, trim_mat, loc):
    bm = bmesh.new()
    # Expedition A-frame ridge tent with overhanging roof and slight base flare
    w, l, h, peak_w = 1.65, 2.25, 2.05, 0.28
    v = [
        bm.verts.new((-w, -l, 0.0)),
        bm.verts.new((w, -l, 0.0)),
        bm.verts.new((w, l, 0.0)),
        bm.verts.new((-w, l, 0.0)),
        bm.verts.new((-peak_w, -l * 0.94, h)),
        bm.verts.new((peak_w, -l * 0.94, h)),
        bm.verts.new((peak_w, l * 0.94, h)),
        bm.verts.new((-peak_w, l * 0.94, h)),
    ]
    bm.faces.new((v[0], v[1], v[5], v[4]))  # front flap
    bm.faces.new((v[2], v[3], v[7], v[6]))  # back
    bm.faces.new((v[1], v[2], v[6], v[5]))  # right wall
    bm.faces.new((v[3], v[0], v[4], v[7]))  # left wall
    bm.faces.new((v[4], v[5], v[6], v[7]))  # ridge cap
    tent = add_mesh_obj("Camp_Tent", bm, canvas_mat, loc=loc, smooth=False)

    # Dark doorway opening + wooden ridge poles
    bm_d = bmesh.new()
    m_door = Matrix.Translation((0.0, -l * 0.985, 0.65)) @ Matrix.Diagonal((0.58, 0.08, 1.25, 1.0))
    bmesh.ops.create_cube(bm_d, size=1.0, matrix=m_door)
    for sx in (-1, 1):
        m_pole = Matrix.Translation((sx * 0.0, -l * 0.99, h * 0.5)) @ Matrix.Diagonal((0.06, 0.06, h * 1.05, 1.0))
        bmesh.ops.create_cube(bm_d, size=1.0, matrix=m_pole)
    trim = add_mesh_obj("Camp_Tent_Trim", bm_d, trim_mat, loc=loc, smooth=False)
    return tent, trim


def main():
    clear_scene()
    rock_mat = make_mat("NatureRock", (0.55, 0.56, 0.52, 1.0), roughness=0.9, use_vcol=True)
    pebble_mat = make_mat("NaturePebble", (0.5, 0.49, 0.46, 1.0), roughness=0.38, use_vcol=True)
    bark_mat = make_mat("NatureBark", (0.34, 0.24, 0.17, 1.0), roughness=0.96)
    foliage_mat = make_mat("NatureFoliage", (0.45, 0.65, 0.35, 1.0), roughness=0.86, use_vcol=True)
    canvas_mat = make_mat("TentCanvas", (0.94, 0.88, 0.72, 1.0), roughness=0.88)
    trim_mat = make_mat("TentTrim", (0.18, 0.14, 0.11, 1.0), roughness=0.92)

    birch_bark_mat = make_mat("NatureBirchBark", (0.9, 0.88, 0.84, 1.0), roughness=0.92, use_vcol=True)

    # Arrange neatly along X so opening scripts/nature.blend looks like a clean asset kit!
    build_boulder("Boulder_A", 11, rock_mat, (-14.0, 0.0, 0.0), flatten_top=True, angular=False)
    build_boulder("Boulder_B", 29, rock_mat, (-10.0, 0.0, 0.0), flatten_top=False, angular=True)
    build_boulder_c(rock_mat, (-18.0, 0.0, 0.0))
    build_boulder_d(rock_mat, (-22.5, 0.0, 0.0))
    build_pebble("Pebble_Rubble", 47, pebble_mat, (-6.5, 0.0, 0.0))
    build_pine(bark_mat, foliage_mat, (-2.0, 0.0, 0.0))
    build_broadleaf("Deciduous", bark_mat, foliage_mat, (5.0, 0.0, 0.0), (0.28, 0.50, 0.16), (0.58, 0.74, 0.22), 71)
    build_broadleaf("Blossom", bark_mat, foliage_mat, (12.5, 0.0, 0.0), (0.86, 0.52, 0.58), (0.98, 0.78, 0.78), 93)
    build_hero_sakura(add_mesh_obj, set_vertex_colors, bark_mat, foliage_mat, (20.0, 0.0, 0.0))
    build_hero_maple(add_mesh_obj, set_vertex_colors, bark_mat, foliage_mat, (27.5, 0.0, 0.0))
    build_hero_cypress(add_mesh_obj, set_vertex_colors, bark_mat, foliage_mat, (33.5, 0.0, 0.0))
    build_birch_tree(add_mesh_obj, set_vertex_colors, birch_bark_mat, foliage_mat, (38.5, 0.0, 0.0))
    build_bonsai_tree(add_mesh_obj, set_vertex_colors, bark_mat, foliage_mat, (44.0, 0.0, 0.0))
    build_bush(foliage_mat, (48.5, 0.0, 0.0))
    build_bush_berry(foliage_mat, (51.0, 0.0, 0.0))
    build_bush_flowering(foliage_mat, (53.5, 0.0, 0.0))
    build_fern(foliage_mat, (56.0, 0.0, 0.0))
    build_wildflower(foliage_mat, (58.5, 0.0, 0.0))
    build_lavender_clump(add_mesh_obj, set_vertex_colors, foliage_mat, (61.0, 0.0, 0.0))
    build_lotus_pad(add_mesh_obj, set_vertex_colors, foliage_mat, (63.2, 0.0, 0.0))
    build_plant_clover(foliage_mat, (65.2, 0.0, 0.0))
    build_plant_tuft(foliage_mat, (67.4, 0.0, 0.0))
    build_mushroom_cluster(foliage_mat, (70.0, 0.0, 0.0))
    build_fallen_log(foliage_mat, (73.0, 0.0, 0.0))
    build_leaf_pile(foliage_mat, (76.5, 0.0, 0.0))
    build_ancient_giant(add_mesh_obj, set_vertex_colors, bark_mat, foliage_mat, (84.0, 0.0, 0.0))
    build_camp_tent(canvas_mat, trim_mat, (98.0, 0.0, 0.0))

    # Save editable Blender file with showcase layout
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

    # Export GLB with every object temporarily moved to (0,0,0) so Three.js instancing is centered!
    saved_locs = {}
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            saved_locs[obj.name] = obj.location.copy()
            obj.location = (0.0, 0.0, 0.0)

    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )

    # Restore showcase layout in memory (already saved above)
    for name, loc in saved_locs.items():
        bpy.data.objects[name].location = loc

    print(f"Saved {BLEND_PATH} and exported {GLB_PATH}")


if __name__ == "__main__":
    main()
