"""
Generates `scripts/driver_poses.blend` with 5 side-by-side cockpit + driver pose stations,
each inside its own toggleable Blender Collection so the artist can adjust poses visually
in Blender, save the file, and let us extract the exact transforms straight back into Three.js.

Coordinate convention matches Three.js driverRig.ts (facing -Y in Blender -> +Z in Three.js):
  Three.js (x, y, z) -> Blender (x, -z, y)
"""
import math
import os
import bpy
import bmesh

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_BLEND = os.path.join(REPO_ROOT, "scripts", "driver_poses.blend")


def tj_pos(x, y, z, offset_x=0.0):
    return (x + offset_x, -z, y)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.75):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def make_box(name, size_xyz_tj, loc_tj, mat, col, offset_x=0.0, rot=(0, 0, 0), parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size_xyz_tj
    bmesh.ops.scale(bm, vec=(sx, sz, sy), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    if parent is None:
        obj.location = tj_pos(*loc_tj, offset_x=offset_x)
    else:
        obj.parent = parent
        obj.location = (loc_tj[0], -loc_tj[2], loc_tj[1])
    obj.rotation_euler = rot
    col.objects.link(obj)
    return obj


def make_pivot(name, loc_tj, col, offset_x=0.0, rot=(0, 0, 0)):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "ARROWS"
    empty.empty_display_size = 0.22
    empty.location = tj_pos(*loc_tj, offset_x=offset_x)
    empty.rotation_euler = rot
    col.objects.link(empty)
    return empty


def build_pose_station(pose_name, offset_x, mats, pose):
    col = bpy.data.collections.new(pose_name)
    bpy.context.scene.collection.children.link(col)

    # Reference cockpit (static)
    make_box(f"{pose_name}_Floor", (1.74, 0.14, 1.8), (0, 0.8, 0.0), mats["paint"], col, offset_x)
    make_box(f"{pose_name}_Dash", (1.54, 0.34, 0.34), (0, 1.16, 0.66), mats["dash"], col, offset_x)
    make_box(f"{pose_name}_Console", (0.24, 0.24, 0.88), (0, 0.96, 0.14), mats["dash"], col, offset_x)

    for label, sx in (("DriverSeat", 0.42), ("PassSeat", -0.42)):
        make_box(f"{pose_name}_{label}_Base", (0.48, 0.14, 0.46), (sx, 0.96, 0.04), mats["seat"], col, offset_x)
        make_box(f"{pose_name}_{label}_Back", (0.48, 0.56, 0.12), (sx, 1.24, -0.18), mats["seat"], col, offset_x, rot=(0.14, 0, 0))
        make_box(f"{pose_name}_{label}_Head", (0.28, 0.18, 0.1), (sx, 1.58, -0.22), mats["seat"], col, offset_x)

    # Steering wheel (tilted pivot)
    sw_piv = make_pivot(f"{pose_name}_SteeringWheel", (0.42, 1.22, 0.46), col, offset_x, rot=(-0.42, pose["wheel_z"], 0))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.18, minor_radius=0.028, major_segments=14, minor_segments=6)
    rim = bpy.context.active_object
    rim.name = f"{pose_name}_WheelRim"
    rim.rotation_euler = (math.pi / 2, 0, 0)
    rim.data.materials.append(mats["dash"])
    for c in list(rim.users_collection):
        c.objects.unlink(rim)
    col.objects.link(rim)
    rim.parent = sw_piv
    make_box(f"{pose_name}_WheelSpoke", (0.32, 0.04, 0.03), (0, 0, 0), mats["dash"], col, parent=sw_piv)

    # Gear shifter pivot
    sh_piv = make_pivot(f"{pose_name}_GearShifter", (0.0, 1.08, 0.34), col, offset_x, rot=(pose["shifter_x"], 0, pose["shifter_z"]))
    make_box(f"{pose_name}_ShifterStalk", (0.032, 0.34, 0.032), (0, 0.17, 0), mats["dash"], col, parent=sh_piv)
    make_box(f"{pose_name}_ShifterKnob", (0.085, 0.085, 0.085), (0, 0.34, 0), mats["cap"], col, parent=sh_piv)

    # Articulated Driver Hierarchy (edit these pivots directly in Blender!)
    torso = make_pivot(f"{pose_name}_Torso", pose["torso_pos"], col, offset_x, rot=pose["torso_rot"])
    make_box(f"{pose_name}_TorsoMesh", (0.36, 0.46, 0.24), (0, 0, 0), mats["jacket"], col, parent=torso)

    head = make_pivot(f"{pose_name}_Head", pose["head_pos"], col, offset_x, rot=pose["head_rot"])
    make_box(f"{pose_name}_HeadMesh", (0.24, 0.24, 0.24), (0, 0, 0), mats["skin"], col, parent=head)
    make_box(f"{pose_name}_CapCrown", (0.25, 0.09, 0.26), (0, 0.11, 0), mats["cap"], col, parent=head)
    make_box(f"{pose_name}_CapBrim", (0.23, 0.035, 0.12), (0, 0.07, 0.16), mats["cap"], col, parent=head)
    make_box(f"{pose_name}_Hair", (0.25, 0.09, 0.08), (0, -0.02, -0.1), mats["hair"], col, parent=head)

    l_arm = make_pivot(f"{pose_name}_LeftArm", pose["l_arm_pos"], col, offset_x, rot=pose["l_arm_rot"])
    make_box(f"{pose_name}_LeftSleeve", (0.11, 0.11, 0.44), (0, -0.08, 0.22), mats["jacket"], col, parent=l_arm)
    make_box(f"{pose_name}_LeftHand", (0.09, 0.09, 0.1), (0, -0.1, 0.45), mats["skin"], col, parent=l_arm)

    r_arm = make_pivot(f"{pose_name}_RightArm", pose["r_arm_pos"], col, offset_x, rot=pose["r_arm_rot"])
    make_box(f"{pose_name}_RightSleeve", (0.11, 0.11, 0.44), (0, -0.08, 0.22), mats["jacket"], col, parent=r_arm)
    make_box(f"{pose_name}_RightHand", (0.09, 0.09, 0.1), (0, -0.1, 0.45), mats["skin"], col, parent=r_arm)


def main():
    clear_scene()
    mats = {
        "paint": make_mat("CockpitPaint", (0.81, 0.24, 0.19), 0.5),
        "dash": make_mat("CockpitDash", (0.15, 0.17, 0.19), 0.85),
        "seat": make_mat("CockpitSeat", (0.2, 0.22, 0.24), 0.9),
        "jacket": make_mat("DriverJacket", (0.17, 0.36, 0.39), 0.8),
        "skin": make_mat("DriverSkin", (0.9, 0.7, 0.54), 0.7),
        "cap": make_mat("DriverCap", (0.85, 0.5, 0.2), 0.75),
        "hair": make_mat("DriverHair", (0.23, 0.16, 0.11), 0.9),
    }

    poses = [
        ("Pose_01_Idle_Drive", 0.0, {
            "wheel_z": 0.0, "shifter_x": 0.0, "shifter_z": 0.0,
            "torso_pos": (0.42, 1.28, -0.02), "torso_rot": (0, 0, 0),
            "head_pos": (0.42, 1.62, -0.01), "head_rot": (0, 0, 0),
            "l_arm_pos": (0.62, 1.44, 0.02), "l_arm_rot": (-0.34, 0, -0.12),
            "r_arm_pos": (0.22, 1.44, 0.02), "r_arm_rot": (-0.34, 0, 0.12),
        }),
        ("Pose_02_Steer_Left", 0.0, {
            "wheel_z": -0.95, "shifter_x": 0.0, "shifter_z": 0.0,
            "torso_pos": (0.42, 1.28, -0.02), "torso_rot": (0, 0.08, 0.0),
            "head_pos": (0.42, 1.62, -0.01), "head_rot": (0, 0, 0.24),
            "l_arm_pos": (0.62, 1.44, 0.02), "l_arm_rot": (-0.18, 0.18, -0.05),
            "r_arm_pos": (0.22, 1.44, 0.02), "r_arm_rot": (-0.48, -0.18, 0.18),
        }),
        ("Pose_03_Steer_Right", 0.0, {
            "wheel_z": 0.95, "shifter_x": 0.0, "shifter_z": 0.0,
            "torso_pos": (0.42, 1.28, -0.02), "torso_rot": (0, -0.08, 0.0),
            "head_pos": (0.42, 1.62, -0.01), "head_rot": (0, 0, -0.24),
            "l_arm_pos": (0.62, 1.44, 0.02), "l_arm_rot": (-0.48, -0.18, -0.18),
            "r_arm_pos": (0.22, 1.44, 0.02), "r_arm_rot": (-0.18, 0.18, 0.05),
        }),
        ("Pose_04_Gear_Shift", 0.0, {
            "wheel_z": 0.0, "shifter_x": -0.28, "shifter_z": -0.18,
            "torso_pos": (0.42, 1.28, -0.02), "torso_rot": (-0.08, 0, -0.12),
            "head_pos": (0.42, 1.62, -0.01), "head_rot": (-0.2, 0, -0.25),
            "l_arm_pos": (0.62, 1.44, 0.02), "l_arm_rot": (-0.34, 0, -0.12),
            "r_arm_pos": (0.22, 1.44, 0.02), "r_arm_rot": (-0.16, 0, -0.62),
        }),
        ("Pose_05_Reverse_LookBack", 0.0, {
            "wheel_z": 0.0, "shifter_x": -0.32, "shifter_z": -0.22,
            "torso_pos": (0.24, 1.28, -0.02), "torso_rot": (0, 0.14, -0.78),
            "head_pos": (0.2, 1.62, -0.01), "head_rot": (-0.08, 0, -2.35),
            "l_arm_pos": (0.44, 1.44, 0.02), "l_arm_rot": (-0.34, 0, -0.02),
            "r_arm_pos": (0.06, 1.44, 0.02), "r_arm_rot": (0.22, 0.28, -1.55),
        }),
    ]

    for idx, (name, ox, cfg) in enumerate(poses):
        build_pose_station(name, ox, mats, cfg)
        col = bpy.data.collections.get(name)
        if col:
            col.hide_viewport = False
        # Use View Layer checkbox (exclude) so toggling in the Outliner works cleanly!
        vl_col = bpy.context.view_layer.layer_collection.children.get(name)
        if vl_col and idx > 0:
            vl_col.exclude = True

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    print(f"[Drivee] Saved {len(poses)} pose stations to {OUT_BLEND}")


if __name__ == "__main__":
    main()
