"""
Reads artist-adjusted driver pose pivots back from `scripts/driver_poses.blend`
and prints EXACT Three.js Y-up transforms using a true 3x3 basis-change matrix
(no broken Euler component swapping!).
"""
import json
import bpy
from mathutils import Matrix

# Change-of-basis matrix: Blender (x, y, z) -> Three.js (x, z, -y)
C = Matrix((
    (1, 0, 0),
    (0, 0, 1),
    (0, -1, 0),
))
CT = C.transposed()

POSES = [
    ("Pose_01_Idle_Drive", 0.0),
    ("Pose_02_Steer_Left", 0.0),
    ("Pose_03_Steer_Right", 0.0),
    ("Pose_04_Gear_Shift", 0.0),
    ("Pose_05_Reverse_LookBack", 0.0),
]
PARTS = ["Torso", "Head", "LeftArm", "RightArm", "SteeringWheel", "GearShifter"]

result = {}
for pose_name, offset_x in POSES:
    pose_data = {}
    for part in PARTS:
        obj = bpy.data.objects.get(f"{pose_name}_{part}")
        if obj is None:
            continue
        bx, by, bz = obj.location
        r_bl = obj.rotation_euler.to_matrix()
        r_tj = C @ r_bl @ CT
        q_tj = r_tj.to_quaternion()  # (w, x, y, z) in Blender -> export [x, y, z, w] for Three.js
        pose_data[part] = {
            "pos": [round(bx - offset_x, 4), round(bz, 4), round(-by, 4)],
            "quat": [round(q_tj.x, 5), round(q_tj.y, 5), round(q_tj.z, 5), round(q_tj.w, 5)],
        }
    result[pose_name] = pose_data

print("=== DRIVEE_POSES_JSON_START ===")
print(json.dumps(result, indent=2))
print("=== DRIVEE_POSES_JSON_END ===")
