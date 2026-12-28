import * as THREE from 'three';
import type { VehicleState } from '../core/types';
import { createWheelMesh } from './wheelMesh';

/**
 * Clipped inverted fake water reflection rig (strictly clipped to y <= waterLevel).
 */
export class WaterReflectionRig {
  public readonly root = new THREE.Group();
  private readonly wheelGroups: THREE.Group[] = [];
  private readonly wheelSpinners: THREE.Group[] = [];
  private readonly syncedMats: Array<[THREE.Material, THREE.Material]> = [];

  constructor(sourceBody: THREE.Group, trimMat: THREE.Material, chromeMat: THREE.Material) {
    const waterClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.0);
    const matCache = new Map<THREE.Material, THREE.Material>();

    const mapMat = (m: THREE.Mesh): void => {
      const src = m.material as THREE.Material;
      let dst = matCache.get(src);
      if (!dst) {
        dst = src.clone();
        dst.side = THREE.DoubleSide;
        dst.clippingPlanes = [waterClipPlane];
        matCache.set(src, dst);
        this.syncedMats.push([src, dst]);
      }
      m.material = dst;
      m.castShadow = false;
      m.receiveShadow = false;
    };

    const reflBody = sourceBody.clone(true);
    reflBody.traverse((o) => {
      if ((o as THREE.Light).isLight) o.visible = false;
      if ((o as THREE.Mesh).isMesh) mapMat(o as THREE.Mesh);
    });
    this.root.add(reflBody);

    for (let i = 0; i < 4; i++) {
      const rwg = new THREE.Group();
      const rs = createWheelMesh(trimMat, chromeMat, 1.0);
      rs.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) mapMat(o as THREE.Mesh);
      });
      rwg.add(rs);
      this.root.add(rwg);
      this.wheelGroups.push(rwg);
      this.wheelSpinners.push(rs);
    }
    this.root.visible = false;
  }

  public setWheelScale(scale: number): void {
    for (let i = 0; i < 4; i++) {
      this.wheelGroups[i].scale.setScalar(scale);
    }
  }

  public sync(state: VehicleState, enabled: boolean, waterLevel = 0): void {
    const show = enabled && state.y > waterLevel - 2.0 && state.y < waterLevel + 2.2;
    this.root.visible = show;
    if (!show) return;

    // Keep cloned reflection materials synced with active vehicle color, mud & wetness!
    for (let i = 0; i < this.syncedMats.length; i++) {
      const [src, dst] = this.syncedMats[i];
      const s = src as THREE.MeshStandardMaterial;
      const d = dst as THREE.MeshStandardMaterial;
      if (s.color && d.color) d.color.copy(s.color);
      if (s.roughness !== undefined) d.roughness = s.roughness;
    }

    this.root.position.set(state.x, waterLevel * 2 - state.y, state.z);
    this.root.scale.set(1, -1, 1);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.set(-state.pitch, state.yaw, -state.roll);

    for (let i = 0; i < 4; i++) {
      const ws = state.wheels[i];
      this.wheelGroups[i].position.set(ws.localX, ws.hubOffsetY, ws.localZ);
      this.wheelGroups[i].rotation.y = ws.steerAngle;
      this.wheelSpinners[i].rotation.x = ws.spinAngle;
    }
  }
}
