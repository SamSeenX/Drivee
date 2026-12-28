import * as THREE from 'three';
import type { VehicleState } from '../core/types';

/**
 * Animated solid-axle 4x4 undercarriage matching the reference:
 * - Center transfer case skid block
 * - Front & rear solid axles + differential pumpkins that tilt live between wheel hubs
 * - Front & rear driveshafts connecting transfer case to each moving differential
 * - 4 shock struts compressing/extending between chassis mounts and axle corners
 */
export class UndercarriageRig {
  public readonly group = new THREE.Group();
  private readonly frontAxle = new THREE.Group();
  private readonly rearAxle = new THREE.Group();
  private readonly frontShaft: THREE.Mesh;
  private readonly rearShaft: THREE.Mesh;
  private readonly shocks: THREE.Mesh[] = [];

  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly shaftQuat = new THREE.Quaternion();

  constructor() {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#7a5c38', roughness: 0.62, metalness: 0.55 });
    const alumMat = new THREE.MeshStandardMaterial({ color: '#b4bab8', roughness: 0.42, metalness: 0.72 });
    const shockMat = new THREE.MeshStandardMaterial({ color: '#c44b32', roughness: 0.48, metalness: 0.35 });

    // Center transfer case / skid plate
    const tcase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.2, 0.74), steelMat);
    tcase.position.set(0, 0.48, 0.04);
    tcase.castShadow = true;
    this.group.add(tcase);

    const skidTrim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.78), alumMat);
    skidTrim.position.set(0, 0.56, 0.04);
    this.group.add(skidTrim);

    // Build front & rear solid axles with differential pumpkins
    const buildAxle = (target: THREE.Group): void => {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 0.14), steelMat);
      tube.castShadow = true;
      target.add(tube);

      const diff = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), steelMat);
      diff.castShadow = true;
      target.add(diff);

      const diffCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.36), alumMat);
      target.add(diffCap);

      for (const sx of [-0.72, 0.72]) {
        const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.2), alumMat);
        knuckle.position.set(sx, 0, 0);
        target.add(knuckle);
      }
      this.group.add(target);
    };

    buildAxle(this.frontAxle);
    buildAxle(this.rearAxle);

    // Front & rear driveshafts (unit-length cylinders oriented/scaled each frame)
    const shaftGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 6);
    this.frontShaft = new THREE.Mesh(shaftGeo, alumMat);
    this.rearShaft = new THREE.Mesh(shaftGeo, alumMat);
    this.group.add(this.frontShaft, this.rearShaft);

    // 4 coilover shock struts connecting axle corners to chassis mounts
    const shockGeo = new THREE.CylinderGeometry(0.048, 0.048, 1, 6);
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(shockGeo, shockMat);
      this.shocks.push(s);
      this.group.add(s);
    }
  }

  private alignSegment(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
    this.tmpDir.subVectors(b, a);
    const len = this.tmpDir.length();
    if (len < 0.001) return;
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    this.shaftQuat.setFromUnitVectors(this.upVec, this.tmpDir.multiplyScalar(1 / len));
    mesh.quaternion.copy(this.shaftQuat);
    mesh.scale.set(1, len, 1);
  }

  public sync(state: VehicleState): void {
    const fl = state.wheels[0];
    const fr = state.wheels[1];
    const rl = state.wheels[2];
    const rr = state.wheels[3];

    // Front solid axle tilts live between FL and FR wheel hubs
    const fMidY = (fl.hubOffsetY + fr.hubOffsetY) * 0.5;
    const fMidZ = (fl.localZ + fr.localZ) * 0.5;
    const fRoll = Math.atan2(fl.hubOffsetY - fr.hubOffsetY, fl.localX - fr.localX);
    this.frontAxle.position.set(0, fMidY, fMidZ);
    this.frontAxle.rotation.z = fRoll;

    // Rear solid axle tilts live between RL and RR wheel hubs
    const rMidY = (rl.hubOffsetY + rr.hubOffsetY) * 0.5;
    const rMidZ = (rl.localZ + rr.localZ) * 0.5;
    const rRoll = Math.atan2(rl.hubOffsetY - rr.hubOffsetY, rl.localX - rr.localX);
    this.rearAxle.position.set(0, rMidY, rMidZ);
    this.rearAxle.rotation.z = rRoll;

    // Driveshafts dynamically span from transfer case to moving differentials
    this.tmpA.set(0, 0.48, 0.24);
    this.tmpB.set(0, fMidY, fMidZ);
    this.alignSegment(this.frontShaft, this.tmpA, this.tmpB);

    this.tmpA.set(0, 0.48, -0.16);
    this.tmpB.set(0, rMidY, rMidZ);
    this.alignSegment(this.rearShaft, this.tmpA, this.tmpB);

    // 4 coilover shocks stretch/compress between each wheel axle knuckle and chassis mount
    for (let i = 0; i < 4; i++) {
      const w = state.wheels[i];
      const side = w.localX > 0 ? 1 : -1;
      this.tmpA.set(side * 0.72, w.hubOffsetY + 0.04, w.localZ);
      this.tmpB.set(side * 0.68, 0.92, w.localZ);
      this.alignSegment(this.shocks[i], this.tmpA, this.tmpB);
    }
  }
}
