import * as THREE from 'three';
import { clamp, lerp } from '../core/seed';
import type { DriveMode, VehicleState } from '../core/types';

/**
 * Open-top cockpit interior + stylized driver whose hands visibly turn the
 * steering wheel and reach over to shift the center gear lever on mode/reverse changes.
 */
export class DriverRig {
  public readonly group = new THREE.Group();
  private readonly steeringPivot = new THREE.Group();
  private readonly shifterPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly torsoGroup = new THREE.Group();
  private readonly cockpitHideParts: THREE.Object3D[] = [];
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();

  private lastGearKey = '4H';
  private shiftAnimTimer = 0;
  private wheelAngle = 0;
  private shiftProgress = 0;
  private reverseProgress = 0;
  private shifterTiltX = 0;
  private shifterTiltZ = 0;
  private lastTickMs = performance.now();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpE = new THREE.Euler(0, 0, 0, 'XYZ');
  private readonly revTorsoQ = new THREE.Quaternion(0.07915, -0.40199, 0.05803, 0.91037);
  private readonly revHeadQ = new THREE.Quaternion(-0.01542, -0.92195, -0.0369, 0.38523);
  private readonly revRightArmQ = new THREE.Quaternion(0.03985, -0.79276, -0.15812, 0.58732);

  constructor() {
    const seatMat = new THREE.MeshStandardMaterial({ color: '#2b3034', roughness: 0.9 });
    const dashMat = new THREE.MeshStandardMaterial({ color: '#222629', roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e5b28a', roughness: 0.72 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#2c5c63', roughness: 0.82 });
    const capMat = new THREE.MeshStandardMaterial({ color: '#d87f32', roughness: 0.78 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.9 });

    // Dashboard & center console
    this.box(this.group, 1.54, 0.34, 0.34, 0, 1.16, 0.66, dashMat);
    this.box(this.group, 0.24, 0.24, 0.88, 0, 0.96, 0.14, dashMat);

    // Driver (+X = left) and Passenger (-X = right) seats (hidden in cockpit cam so nothing clips)
    for (const sx of [0.42, -0.42]) {
      const base = this.box(this.group, 0.48, 0.14, 0.46, sx, 0.96, 0.04, seatMat);
      const back = this.box(this.group, 0.48, 0.56, 0.12, sx, 1.24, -0.18, seatMat);
      back.rotation.x = -0.14;
      const headRest = this.box(this.group, 0.28, 0.18, 0.1, sx, 1.58, -0.22, seatMat);
      this.cockpitHideParts.push(base, back, headRest);
    }

    // Steering column & wheel
    this.steeringPivot.position.set(0.42, 1.22, 0.46);
    this.steeringPivot.rotation.x = 0.42;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.34, 6), dashMat);
    col.rotation.x = Math.PI / 2;
    col.position.z = 0.14;
    this.steeringPivot.add(col);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 6, 14), dashMat);
    this.steeringPivot.add(rim);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.03), dashMat);
    this.steeringPivot.add(spoke);
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.05), capMat);
    this.steeringPivot.add(hub);
    this.group.add(this.steeringPivot);

    // Center gear shifter lever
    this.shifterPivot.position.set(0.0, 1.08, 0.34);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.075, 0.08, 6), dashMat);
    this.shifterPivot.add(boot);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 6), dashMat);
    stalk.position.y = 0.17;
    this.shifterPivot.add(stalk);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), capMat);
    knob.position.y = 0.34;
    this.shifterPivot.add(knob);
    this.group.add(this.shifterPivot);

    // Driver torso seated in left seat (+X = 0.42) — hidden in cockpit cam
    this.torsoGroup.position.set(0.42, 1.28, -0.02);
    this.box(this.torsoGroup, 0.36, 0.46, 0.24, 0, 0, 0, jacketMat);
    this.group.add(this.torsoGroup);
    this.cockpitHideParts.push(this.torsoGroup, this.headGroup);

    // Head + explorer cap (turns slightly into steering!)
    this.headGroup.position.set(0.42, 1.62, -0.01);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), skinMat);
    this.headGroup.add(head);
    this.box(this.headGroup, 0.25, 0.09, 0.26, 0, 0.11, 0, capMat); // Cap crown
    this.box(this.headGroup, 0.23, 0.035, 0.12, 0, 0.07, 0.16, capMat); // Cap brim
    this.box(this.headGroup, 0.25, 0.09, 0.08, 0, -0.02, -0.1, hairMat);
    this.group.add(this.headGroup);

    // Left arm (reaches forward to steering wheel)
    this.leftArmPivot.position.set(0.62, 1.44, 0.02);
    this.box(this.leftArmPivot, 0.11, 0.11, 0.44, 0, -0.08, 0.22, jacketMat);
    this.box(this.leftArmPivot, 0.09, 0.09, 0.1, 0, -0.1, 0.45, skinMat);
    this.group.add(this.leftArmPivot);

    // Right arm (steers wheel, or reaches toward center gear shifter during shifts!)
    this.rightArmPivot.position.set(0.22, 1.44, 0.02);
    this.box(this.rightArmPivot, 0.11, 0.11, 0.44, 0, -0.08, 0.22, jacketMat);
    this.box(this.rightArmPivot, 0.09, 0.09, 0.1, 0, -0.1, 0.45, skinMat);
    this.group.add(this.rightArmPivot);
  }

  private box(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  public setCockpitView(active: boolean): void {
    for (let i = 0; i < this.cockpitHideParts.length; i++) {
      this.cockpitHideParts[i].visible = !active;
    }
  }

  public sync(state: VehicleState): void {
    const now = performance.now();
    const dt = clamp((now - this.lastTickMs) / 1000, 0.001, 0.08);
    this.lastTickMs = now;

    // Only intentional reverse (holding S / reverse) shifts into R and looks back
    const gearKey = state.intentReverse ? 'R' : state.driveMode;
    if (gearKey !== this.lastGearKey) {
      this.lastGearKey = gearKey;
      this.shiftAnimTimer = 0.36;
    }
    this.shiftAnimTimer = Math.max(0, this.shiftAnimTimer - dt);
    const shiftTarget = this.shiftAnimTimer > 0 ? 1 : 0;
    this.shiftProgress = lerp(this.shiftProgress, shiftTarget, clamp(dt * 24, 0, 1));
    // Crisp quick shift flick, then smoothly lean over to look back
    const readyToLookBack = state.intentReverse && this.shiftAnimTimer < 0.08;
    this.reverseProgress = lerp(this.reverseProgress, readyToLookBack ? 1 : 0, clamp(dt * 6.5, 0, 1));
    const rev = this.reverseProgress;
    const shiftBlend = this.shiftProgress;

    // Steering wheel rotates opposite sign around local Z (visually matches turn direction!)
    const targetWheel = -state.wheels[0].steerAngle * 2.15;
    this.wheelAngle = lerp(this.wheelAngle, targetWheel, clamp(dt * 10, 0, 1));
    this.steeringPivot.rotation.z = this.wheelAngle;

    // Distinct, unmistakable gear shifter throw for each mode
    const leverMap: Record<DriveMode | 'R', [number, number]> = {
      '2H': [-0.24, 0.18],
      '4H': [0.0, 0.0],
      '4L': [0.24, -0.18],
      R: [-0.32, -0.22],
    };
    const [tx, tz] = leverMap[gearKey as DriveMode | 'R'];
    this.shifterTiltX = lerp(this.shifterTiltX, tx, clamp(dt * 12, 0, 1));
    this.shifterTiltZ = lerp(this.shifterTiltZ, tz, clamp(dt * 12, 0, 1));
    this.shifterPivot.rotation.x = this.shifterTiltX;
    this.shifterPivot.rotation.z = this.shifterTiltZ;

    // Reverse pose via exact basis-transformed Quaternions from scripts/driver_poses.blend!
    this.torsoGroup.position.set(
      lerp(0.42, 0.2718, rev),
      lerp(1.28, 1.2487, rev),
      lerp(-0.02, 0.0063, rev),
    );
    this.torsoGroup.quaternion.identity().slerp(this.revTorsoQ, rev);

    this.headGroup.position.x = lerp(0.42, 0.2, rev);
    const fwdHeadYaw = state.wheels[0].steerAngle * 0.45 - shiftBlend * 0.25;
    this.tmpQ.setFromEuler(this.tmpE.set(shiftBlend * 0.2, fwdHeadYaw, 0));
    this.headGroup.quaternion.copy(this.tmpQ).slerp(this.revHeadQ, rev);

    // Left hand tracks the steering wheel rim (stays steering one-handed while reversing!)
    const sinW = Math.sin(this.wheelAngle);
    this.leftArmPivot.position.x = lerp(0.62, 0.44, rev);
    this.leftArmPivot.rotation.x = 0.34 - sinW * 0.18;
    this.leftArmPivot.rotation.y = lerp(-0.12, -0.02, rev);
    this.leftArmPivot.rotation.z = this.wheelAngle * 0.22;

    // Right arm blends: wheel -> orange shifter knob -> exact Blender-matched reverse quaternion!
    const steerRotX = 0.34 + sinW * 0.18;
    const steerRotY = 0.12;
    const shiftRotX = 0.16 + this.shifterTiltX * 0.4;
    const shiftRotY = -0.62;
    const baseRightX = lerp(steerRotX, shiftRotX, shiftBlend);
    const baseRightY = lerp(steerRotY, shiftRotY, shiftBlend);
    const baseRightZ = this.wheelAngle * 0.22 * (1 - shiftBlend);
    this.tmpQ.setFromEuler(this.tmpE.set(baseRightX, baseRightY, baseRightZ));
    this.rightArmPivot.position.set(
      lerp(0.22, 0.223, rev),
      lerp(1.44, 1.4827, rev),
      lerp(0.02, -0.0648, rev),
    );
    this.rightArmPivot.quaternion.copy(this.tmpQ).slerp(this.revRightArmQ, rev);
  }
}
