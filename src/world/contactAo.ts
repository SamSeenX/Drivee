import * as THREE from 'three';
import type { VehicleState } from '../core/types';
import type { WorldSurface } from './obstacles';

function createSoftAoTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.5);
  g.addColorStop(0.0, 'rgba(18, 28, 16, 0.48)');
  g.addColorStop(0.42, 'rgba(18, 28, 16, 0.3)');
  g.addColorStop(0.72, 'rgba(18, 28, 16, 0.1)');
  g.addColorStop(1.0, 'rgba(18, 28, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/**
 * Lightweight fake Contact AO:
 * - 1 InstancedMesh for all static rock, tree trunk, and tent ground rings (1 draw call!)
 * - 1 soft chassis underbody AO pool + 4 per-tire contact AO pools aligned to terrain slope.
 */
export class ContactAo {
  public readonly group = new THREE.Group();
  private readonly texture: THREE.CanvasTexture;
  private readonly chassisAo: THREE.Mesh;
  private readonly wheelAos: THREE.Mesh[] = [];
  private readonly staticAo: THREE.InstancedMesh;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly planeGeo: THREE.PlaneGeometry;
  private readonly surface: WorldSurface;
  private readonly normalTmp = { x: 0, y: 1, z: 0 };
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly nVec = new THREE.Vector3();

  constructor(surface: WorldSurface) {
    this.surface = surface;
    this.texture = createSoftAoTexture();
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.planeGeo.rotateX(-Math.PI / 2);

    this.mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    // Build static contact AO rings for rocks, tree trunks, and starter camp tents
    const items: Array<{ x: number; y: number; z: number; sx: number; sz: number; nx: number; ny: number; nz: number }> = [];
    const n = { x: 0, y: 1, z: 0 };

    for (const r of surface.rocks) {
      surface.terrain.getNormal(r.x, r.z, n);
      items.push({
        x: r.x,
        y: surface.terrain.getHeight(r.x, r.z) + 0.03,
        z: r.z,
        sx: r.radius * 2.28,
        sz: r.radius * 2.28,
        nx: n.x,
        ny: n.y,
        nz: n.z,
      });
    }

    for (const t of surface.trunks) {
      surface.terrain.getNormal(t.x, t.z, n);
      items.push({
        x: t.x,
        y: surface.terrain.getHeight(t.x, t.z) + 0.05,
        z: t.z,
        sx: t.radius * 4.2,
        sz: t.radius * 4.2,
        nx: n.x,
        ny: n.y,
        nz: n.z,
      });
    }

    const cx = surface.terrain.campX;
    const cz = surface.terrain.campZ;
    for (const [tx, tz] of [
      [cx - 6, cz - 3],
      [cx + 5, cz - 5],
      [cx + 8, cz + 4],
    ]) {
      surface.terrain.getNormal(tx, tz, n);
      items.push({
        x: tx,
        y: surface.terrain.getHeight(tx, tz) + 0.055,
        z: tz,
        sx: 5.4,
        sz: 5.4,
        nx: n.x,
        ny: n.y,
        nz: n.z,
      });
    }

    this.staticAo = new THREE.InstancedMesh(this.planeGeo, this.mat, Math.max(1, items.length));
    const dummy = new THREE.Object3D();
    const q = new THREE.Quaternion();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      dummy.position.set(it.x, it.y, it.z);
      q.setFromUnitVectors(this.upVec, this.nVec.set(it.nx, it.ny, it.nz));
      dummy.quaternion.copy(q);
      dummy.scale.set(it.sx, 1, it.sz);
      dummy.updateMatrix();
      this.staticAo.setMatrixAt(i, dummy.matrix);
    }
    this.staticAo.instanceMatrix.needsUpdate = true;
    this.group.add(this.staticAo);

    // Dynamic Jeep chassis contact AO pool
    this.chassisAo = new THREE.Mesh(this.planeGeo, this.mat);
    this.chassisAo.scale.set(3.05, 1, 5.2);
    this.chassisAo.renderOrder = 1;
    this.group.add(this.chassisAo);

    // 4 dynamic per-tire contact AO pools
    for (let i = 0; i < 4; i++) {
      const wMesh = new THREE.Mesh(this.planeGeo, this.mat);
      wMesh.scale.set(1.18, 1, 1.48);
      wMesh.renderOrder = 2;
      this.wheelAos.push(wMesh);
      this.group.add(wMesh);
    }
  }

  public setEnabled(enabled: boolean): void {
    this.group.visible = enabled;
  }

  public update(state: VehicleState): void {
    if (!this.group.visible) return;

    const gh = this.surface.getSurfaceHeight(state.x, state.z);
    this.surface.terrain.getNormal(state.x, state.z, this.normalTmp);
    this.chassisAo.position.set(state.x, gh + 0.055, state.z);
    this.chassisAo.quaternion.setFromUnitVectors(
      this.upVec,
      this.nVec.set(this.normalTmp.x, this.normalTmp.y, this.normalTmp.z),
    );
    this.chassisAo.rotateY(state.yaw);

    for (let i = 0; i < 4; i++) {
      const w = state.wheels[i];
      const m = this.wheelAos[i];
      m.visible = w.grounded && !w.inWater;
      if (!m.visible) continue;
      const wg = this.surface.getSurfaceHeight(w.worldX, w.worldZ);
      this.surface.terrain.getNormal(w.worldX, w.worldZ, this.normalTmp);
      m.position.set(w.worldX, wg + 0.065, w.worldZ);
      m.quaternion.setFromUnitVectors(
        this.upVec,
        this.nVec.set(this.normalTmp.x, this.normalTmp.y, this.normalTmp.z),
      );
      m.rotateY(state.yaw + w.steerAngle);
    }
  }

  public dispose(): void {
    this.planeGeo.dispose();
    this.mat.dispose();
    this.texture.dispose();
  }
}
