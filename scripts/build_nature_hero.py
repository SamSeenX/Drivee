import math
import random
import bmesh
from mathutils import Vector, Matrix


def _add_branch_seg(bm, p0, p1, r0, r1, segs=7):
    d = p1 - p0
    length = d.length
    if length < 0.01:
        return
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    m = Matrix.Translation((p0 + p1) * 0.5) @ q.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r0, radius2=r1, depth=length, matrix=m)


def _add_curved_trunk(bm, pts, radii, segs=8):
    rings = []
    for i, (pt, rad) in enumerate(zip(pts, radii)):
        tangent = (pts[i + 1] - pt).normalized() if i < len(pts) - 1 else (pt - pts[i - 1]).normalized()
        rot = Vector((0, 0, 1)).rotation_difference(tangent).to_matrix()
        ring = []
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            local = rot @ Vector((math.cos(a) * rad, math.sin(a) * rad, 0.0))
            ring.append(bm.verts.new(pt + local))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][ns], rings[i + 1][ns], rings[i + 1][s]))
    bm.faces.new(rings[-1])


def _add_cushion_pad(bm, center, rx, ry, rz, seed, subdiv=2):
    # Softly sculpted flat-bottomed volumetric foliage pad (never sparse paper shards)
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in ret["verts"]:
        p = v.co.copy()
        bump = (
            1.0
            + 0.14 * math.sin(p.x * 3.1 + seed)
            + 0.12 * math.cos(p.y * 2.9 - seed * 0.7)
            + 0.08 * math.sin(p.z * 3.6 + p.x * 2.0)
        )
        pz = p.z * (0.58 if p.z < 0.0 else 1.0)
        v.co = Vector((center[0] + p.x * rx * bump, center[1] + p.y * ry * bump, center[2] + pz * rz * bump))


def build_hero_sakura(add_obj, set_vcol, bark_mat, foliage_mat, loc):
    # Lush layered low-poly sakura cushions inspired by Images 1 & 2 (soft volumetric pads!)
    bm_t = bmesh.new()
    trunk_pts = [
        Vector((0.0, 0.0, -0.15)),
        Vector((-0.12, 0.04, 1.05)),
        Vector((0.18, -0.06, 2.25)),
        Vector((0.32, 0.02, 3.25)),
    ]
    _add_curved_trunk(bm_t, trunk_pts, [0.38, 0.28, 0.22, 0.14])
    boughs = [
        (Vector((0.18, -0.04, 2.3)), Vector((1.75, 0.35, 3.45)), 0.14),
        (Vector((0.14, 0.02, 2.5)), Vector((-1.55, 0.55, 3.85)), 0.14),
        (Vector((0.24, -0.04, 2.7)), Vector((1.2, -1.25, 3.85)), 0.11),
        (Vector((0.28, 0.0, 2.95)), Vector((-0.75, -1.1, 4.1)), 0.10),
    ]
    for p0, p1, r in boughs:
        _add_branch_seg(bm_t, p0, p1, r, r * 0.48)
    trunk = add_obj("Sakura_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    bm_f = bmesh.new()
    pads = [
        ((0.2, 0.05, 4.65), 1.75, 1.65, 1.05, 1.1),
        ((1.85, 0.35, 3.68), 1.48, 1.38, 0.88, 2.3),
        ((-1.65, 0.58, 4.02), 1.45, 1.32, 0.92, 3.5),
        ((1.15, -1.22, 4.05), 1.32, 1.25, 0.82, 4.7),
        ((-0.82, -1.12, 4.25), 1.22, 1.18, 0.80, 5.9),
        ((0.25, 1.32, 4.18), 1.26, 1.16, 0.78, 7.1),
        ((-0.45, 0.18, 5.15), 1.18, 1.12, 0.75, 8.3),
    ]
    for ctr, rx, ry, rz, sd in pads:
        _add_cushion_pad(bm_f, ctr, rx, ry, rz, sd, subdiv=2)

    foliage = add_obj("Sakura_Foliage", bm_f, foliage_mat, loc=loc, smooth=True)
    set_vcol(
        foliage.data,
        lambda co, norm: (
            0.84 + 0.16 * max(0.0, min(1.0, (co.z - 3.2) / 2.2)),
            0.48 + 0.32 * max(0.0, min(1.0, (co.z - 3.2) / 2.2)) * (0.85 + 0.15 * max(0.0, norm.z)),
            0.60 + 0.26 * max(0.0, min(1.0, (co.z - 3.2) / 2.2)),
            1.0,
        ),
    )
    return trunk, foliage


def build_hero_maple(add_obj, set_vcol, bark_mat, foliage_mat, loc):
    # Warm crimson-to-amber layered autumn cushions on a windswept twin trunk
    bm_t = bmesh.new()
    main = [Vector((0.0, 0.0, -0.15)), Vector((0.35, 0.0, 1.1)), Vector((0.88, 0.08, 2.25)), Vector((1.15, -0.04, 3.25))]
    _add_curved_trunk(bm_t, main, [0.34, 0.24, 0.18, 0.12])
    _add_branch_seg(bm_t, Vector((0.88, 0.08, 2.25)), Vector((-0.65, 0.32, 3.55)), 0.12, 0.06)
    _add_branch_seg(bm_t, Vector((1.15, -0.04, 3.25)), Vector((2.15, -0.25, 3.55)), 0.11, 0.05)
    trunk = add_obj("Maple_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    bm_f = bmesh.new()
    pads = [
        ((0.95, 0.0, 4.25), 1.55, 1.48, 0.98, 1.4),
        ((-0.68, 0.32, 3.85), 1.28, 1.22, 0.85, 2.6),
        ((2.05, -0.22, 3.78), 1.32, 1.24, 0.84, 3.8),
        ((0.65, -0.98, 4.18), 1.18, 1.12, 0.78, 5.1),
        ((0.45, 0.98, 4.35), 1.14, 1.08, 0.76, 6.2),
    ]
    for ctr, rx, ry, rz, sd in pads:
        _add_cushion_pad(bm_f, ctr, rx, ry, rz, sd, subdiv=2)

    foliage = add_obj("Maple_Foliage", bm_f, foliage_mat, loc=loc, smooth=True)
    set_vcol(
        foliage.data,
        lambda co, norm: (
            0.82 + 0.16 * max(0.0, min(1.0, (co.z - 3.2) / 1.8)),
            0.22 + 0.42 * max(0.0, min(1.0, (co.z - 3.2) / 1.8)) * (0.8 + 0.2 * max(0.0, norm.z)),
            0.08 + 0.08 * max(0.0, min(1.0, (co.z - 3.4) / 1.6)),
            1.0,
        ),
    )
    return trunk, foliage


def build_hero_cypress(add_obj, set_vcol, bark_mat, foliage_mat, loc):
    # Full, lush 7-tier sculpted evergreen column (no bare telephone-pole stick!)
    bm_t = bmesh.new()
    _add_branch_seg(bm_t, Vector((0, 0, -0.15)), Vector((0, 0, 7.2)), 0.30, 0.06, segs=7)
    trunk = add_obj("Cypress_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    bm_f = bmesh.new()
    tiers = [
        (0.95, 1.62, 1.75, 9),
        (1.95, 1.48, 1.72, 9),
        (2.95, 1.32, 1.68, 9),
        (3.92, 1.14, 1.62, 8),
        (4.85, 0.94, 1.56, 8),
        (5.72, 0.72, 1.48, 7),
        (6.52, 0.48, 1.42, 7),
    ]
    for idx, (bz, rad, h, segs) in enumerate(tiers):
        rb = []
        rm = []
        top = bm_f.verts.new((0.0, 0.0, bz + h))
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0 + idx * 0.44
            notch = 0.86 if s % 2 == 0 else 1.08
            droop = -0.14 if s % 2 == 1 else 0.06
            rb.append(bm_f.verts.new((math.cos(a) * rad * notch, math.sin(a) * rad * notch, bz + droop)))
            rm.append(bm_f.verts.new((math.cos(a) * rad * 0.62, math.sin(a) * rad * 0.62, bz + h * 0.48)))
        for s in range(segs):
            ns = (s + 1) % segs
            bm_f.faces.new((rb[s], rb[ns], rm[ns], rm[s]))
            bm_f.faces.new((rm[s], rm[ns], top))
        bm_f.faces.new(list(reversed(rb)))

    foliage = add_obj("Cypress_Foliage", bm_f, foliage_mat, loc=loc, smooth=False)
    set_vcol(
        foliage.data,
        lambda co, _n: (
            0.14 + 0.12 * min(1.0, max(0.0, co.z / 7.8)),
            0.34 + 0.22 * min(1.0, max(0.0, co.z / 7.8)),
            0.16 + 0.10 * min(1.0, max(0.0, co.z / 7.8)),
            1.0,
        ),
    )
    return trunk, foliage


def build_birch_tree(add_obj, set_vcol, bark_mat, foliage_mat, loc):
    # Crisp white birch trunk with dark horizontal lenticels + golden layered canopy cushions
    bm_t = bmesh.new()
    pts = [Vector((0, 0, -0.15)), Vector((0.08, 0.04, 1.8)), Vector((-0.06, -0.04, 3.6)), Vector((0.05, 0.02, 5.4))]
    _add_curved_trunk(bm_t, pts, [0.24, 0.19, 0.14, 0.08], segs=7)
    trunk = add_obj("Birch_Trunk", bm_t, bark_mat, loc=loc, smooth=False)
    set_vcol(
        trunk.data,
        lambda co, _n: (0.18, 0.16, 0.14, 1.0) if (math.sin(co.z * 9.5 + co.x * 6.0) > 0.72) else (0.92, 0.90, 0.86, 1.0),
    )

    bm_f = bmesh.new()
    pads = [
        ((0.0, 0.0, 5.25), 1.35, 1.28, 1.15, 2.2),
        ((0.88, 0.42, 4.15), 1.08, 1.02, 0.92, 3.4),
        ((-0.82, -0.35, 4.35), 1.12, 1.06, 0.95, 4.6),
        ((0.25, -0.78, 3.65), 0.96, 0.92, 0.82, 5.8),
        ((-0.28, 0.75, 4.85), 0.98, 0.92, 0.86, 7.0),
    ]
    for ctr, rx, ry, rz, sd in pads:
        _add_cushion_pad(bm_f, ctr, rx, ry, rz, sd, subdiv=2)
    foliage = add_obj("Birch_Foliage", bm_f, foliage_mat, loc=loc, smooth=True)
    set_vcol(
        foliage.data,
        lambda co, norm: (
            0.88 + 0.10 * max(0.0, norm.z),
            0.58 + 0.28 * max(0.0, min(1.0, (co.z - 3.2) / 2.8)),
            0.14 + 0.08 * max(0.0, norm.z),
            1.0,
        ),
    )
    return trunk, foliage


def build_bonsai_tree(add_obj, set_vcol, bark_mat, foliage_mat, loc):
    # Clean exposed branching arms holding flat beveled green foliage pads (Image 5)
    bm_t = bmesh.new()
    _add_branch_seg(bm_t, Vector((0, 0, -0.15)), Vector((0.1, 0.0, 4.6)), 0.32, 0.10, segs=7)
    pads = [
        (Vector((0.1, 0.0, 4.9)), 1.12, 0.44),
        (Vector((-1.45, 0.35, 3.85)), 1.18, 0.42),
        (Vector((1.55, -0.25, 3.55)), 1.28, 0.44),
        (Vector((-0.9, -1.1, 2.75)), 1.08, 0.40),
        (Vector((1.15, 1.05, 2.45)), 1.02, 0.38),
    ]
    for p, _r, _h in pads:
        anchor = Vector((0.08, 0.0, max(1.6, p.z - 0.85)))
        _add_branch_seg(bm_t, anchor, p - Vector((0, 0, 0.18)), 0.12, 0.06, segs=5)
    trunk = add_obj("Bonsai_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    bm_f = bmesh.new()
    for p, r, h in pads:
        m = Matrix.Translation(p) @ Matrix.Diagonal((r, r * 0.92, h, 1.0))
        bmesh.ops.create_icosphere(bm_f, subdivisions=1, radius=1.0, matrix=m)
    foliage = add_obj("Bonsai_Foliage", bm_f, foliage_mat, loc=loc, smooth=False)
    set_vcol(
        foliage.data,
        lambda _co, norm: (
            0.30 + 0.24 * max(0.0, norm.z),
            0.54 + 0.26 * max(0.0, norm.z),
            0.16 + 0.08 * max(0.0, norm.z),
            1.0,
        ),
    )
    return trunk, foliage


def build_lotus_pad(add_obj, set_vcol, foliage_mat, loc):
    bm = bmesh.new()
    m_pad = Matrix.Translation((0.0, 0.0, 0.03)) @ Matrix.Diagonal((0.46, 0.46, 0.03, 1.0))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=1.0, radius2=1.0, depth=1.0, matrix=m_pad)
    for i in range(7):
        a = (i / 7) * math.pi * 2.0
        m_pet = (
            Matrix.Translation((math.cos(a) * 0.14, math.sin(a) * 0.14, 0.12))
            @ Matrix.Rotation(a, 4, "Z")
            @ Matrix.Rotation(0.55, 4, "Y")
            @ Matrix.Diagonal((0.12, 0.06, 0.18, 1.0))
        )
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=m_pet)
    obj = add_obj("Lotus_Pad", bm, foliage_mat, loc=loc, smooth=True)
    set_vcol(obj.data, lambda co, _n: (0.20, 0.48, 0.24, 1.0) if co.z < 0.06 else (0.98, 0.66, 0.78, 1.0))
    return obj


def build_lavender_clump(add_obj, set_vcol, foliage_mat, loc):
    # Soft tapered purple flower spikes (not boxy lollipops!)
    bm = bmesh.new()
    offsets = [(0, 0, 0.56), (0.14, 0.10, 0.46), (-0.14, 0.12, 0.49), (0.12, -0.14, 0.44), (-0.13, -0.12, 0.52)]
    for ox, oy, h in offsets:
        _add_branch_seg(bm, Vector((ox * 0.35, oy * 0.35, 0.0)), Vector((ox, oy, h)), 0.018, 0.012, segs=5)
        m_sp = Matrix.Translation((ox, oy, h + 0.06)) @ Matrix.Diagonal((0.045, 0.045, 0.16, 1.0))
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=m_sp)
    obj = add_obj("Lavender_Clump", bm, foliage_mat, loc=loc, smooth=True)
    set_vcol(obj.data, lambda co, _n: (0.24, 0.46, 0.18, 1.0) if co.z < 0.32 else (0.64, 0.52, 0.94, 1.0))
    return obj


def build_ancient_giant(add_obj, set_vcol, bark_mat, foliage_mat, loc):
    # Cathedral-scale giant forest tree (20m tall) with flared buttress roots & high arching canopy
    bm_t = bmesh.new()
    trunk_pts = [
        Vector((0.0, 0.0, -0.35)),
        Vector((0.18, 0.10, 3.8)),
        Vector((-0.14, -0.08, 8.2)),
        Vector((0.22, 0.12, 12.6)),
        Vector((0.05, 0.0, 16.0)),
    ]
    _add_curved_trunk(bm_t, trunk_pts, [1.55, 1.08, 0.88, 0.72, 0.42], segs=9)

    # 5 dramatic flared buttress roots gripping the mossy forest floor
    for i in range(5):
        a = (i / 5) * math.pi * 2.0 + 0.25
        root_pts = [
            Vector((math.cos(a) * 0.72, math.sin(a) * 0.72, 2.85)),
            Vector((math.cos(a) * 1.95, math.sin(a) * 1.95, 0.95)),
            Vector((math.cos(a) * 3.35, math.sin(a) * 3.35, -0.25)),
        ]
        _add_curved_trunk(bm_t, root_pts, [0.46, 0.34, 0.16], segs=6)

    # High sweeping arching limbs starting above 10m so the Jeep drives right underneath!
    limbs = [
        (Vector((0.08, 0.04, 11.2)), Vector((5.8, 1.8, 15.6)), 0.46, 0.18),
        (Vector((-0.05, 0.0, 11.6)), Vector((-5.6, 2.2, 16.0)), 0.44, 0.18),
        (Vector((0.12, -0.06, 12.2)), Vector((4.2, -5.0, 16.4)), 0.42, 0.16),
        (Vector((-0.08, -0.05, 12.8)), Vector((-4.0, -4.8, 16.8)), 0.40, 0.16),
        (Vector((0.05, 0.04, 13.8)), Vector((0.8, 5.4, 17.6)), 0.38, 0.15),
    ]
    for p0, p1, r0, r1 in limbs:
        mid = (p0 + p1) * 0.5 + Vector((0, 0, 1.35))
        _add_branch_seg(bm_t, p0, mid, r0, (r0 + r1) * 0.5, segs=6)
        _add_branch_seg(bm_t, mid, p1, (r0 + r1) * 0.5, r1, segs=6)

    trunk = add_obj("Ancient_Trunk", bm_t, bark_mat, loc=loc, smooth=False)

    # Massive wide interlocking overhead canopy (22m+ wide) so spaced trunks still close out the sky
    bm_f = bmesh.new()
    pads = [
        ((0.0, 0.0, 19.2), 7.8, 7.2, 3.0, 1.3),
        ((7.8, 2.4, 16.4), 6.8, 6.2, 2.7, 2.5),
        ((-7.6, 2.8, 16.8), 6.6, 6.0, 2.6, 3.7),
        ((5.6, -6.5, 17.2), 6.4, 5.9, 2.5, 4.9),
        ((-5.4, -6.2, 17.6), 6.2, 5.8, 2.5, 6.1),
        ((1.2, 7.0, 18.0), 6.5, 6.0, 2.6, 7.3),
    ]
    for ctr, rx, ry, rz, sd in pads:
        _add_cushion_pad(bm_f, ctr, rx, ry, rz, sd, subdiv=1)

    foliage = add_obj("Ancient_Foliage", bm_f, foliage_mat, loc=loc, smooth=True)
    set_vcol(
        foliage.data,
        lambda co, norm: (
            0.14 + 0.16 * max(0.0, min(1.0, (co.z - 14.5) / 6.0)),
            0.30 + 0.28 * max(0.0, min(1.0, (co.z - 14.5) / 6.0)) * (0.8 + 0.2 * max(0.0, norm.z)),
            0.12 + 0.10 * max(0.0, min(1.0, (co.z - 14.5) / 6.0)),
            1.0,
        ),
    )
    return trunk, foliage
