import * as THREE from 'three';
import { mulberry32 } from '../core/seed';
import { WORLD_HALF } from './terrainMath';
import type { WorldSurface } from './obstacles';
import { loadNatureGlb } from './loadNatureGlb';

export class GroundFoliage {
  public readonly group = new THREE.Group();

  constructor(surface: WorldSurface) {
    const terrain = surface.terrain;
    const rng = mulberry32(terrain.seedNum ^ 0x2c1b3c6d);
    const dummy = new THREE.Object3D();

    const bushMats: THREE.Matrix4[] = [];
    const berryMats: THREE.Matrix4[] = [];
    const floweringMats: THREE.Matrix4[] = [];
    const fernMats: THREE.Matrix4[] = [];
    const flowerMats: THREE.Matrix4[] = [];
    const lavenderMats: THREE.Matrix4[] = [];
    const lotusMats: THREE.Matrix4[] = [];
    const cloverMats: THREE.Matrix4[] = [];
    const tuftMats: THREE.Matrix4[] = [];

    for (let i = 0; i < 2800; i++) {
      const x = (rng() * 2 - 1) * (WORLD_HALF - 18);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 18);
      if (Math.hypot(x + 26, z - 28) < 8) continue;
      if (surface.isInsideRock(x, z)) continue;

      const s = terrain.sample(x, z);
      // Floating pink lotus lily pads on calm shallow water!
      if (s.height < -0.08 && s.height > -0.78) {
        if (lotusMats.length < 180 && rng() < 0.28) {
          const sc = 0.78 + rng() * 0.65;
          dummy.position.set(x, 0.02, z);
          dummy.rotation.set(0, rng() * Math.PI * 2, 0);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          lotusMats.push(dummy.matrix.clone());
        }
        continue;
      }
      if (s.height < 0.35 || s.slope > 0.38) continue;

      const roll = rng();
      if (s.riverFactor < 0.28 && roll < 0.16) {
        const sc = 0.72 + rng() * 0.68;
        dummy.position.set(x, s.height - 0.08, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc * (0.85 + rng() * 0.3), sc);
        dummy.updateMatrix();
        const m = dummy.matrix.clone();
        const bPick = rng();
        if (bPick < 0.38 && bushMats.length < 180) bushMats.push(m);
        else if (bPick < 0.72 && berryMats.length < 160) berryMats.push(m);
        else if (floweringMats.length < 150) floweringMats.push(m);
      } else if (fernMats.length < 300 && (s.riverFactor > 0.12 || s.biome === 'pine_slope') && roll < 0.38) {
        const sc = 0.75 + rng() * 0.65;
        dummy.position.set(x, s.height - 0.04, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        fernMats.push(dummy.matrix.clone());
      } else if (cloverMats.length < 320 && roll < 0.56) {
        const sc = 0.8 + rng() * 0.7;
        dummy.position.set(x, s.height - 0.02, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        cloverMats.push(dummy.matrix.clone());
      } else if (tuftMats.length < 320 && roll < 0.74) {
        const sc = 0.75 + rng() * 0.65;
        dummy.position.set(x, s.height - 0.03, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        tuftMats.push(dummy.matrix.clone());
      } else if (flowerMats.length < 340 && s.biome === 'meadow' && s.riverFactor < 0.18 && roll < 0.88) {
        const sc = 0.85 + rng() * 0.55;
        dummy.position.set(x, s.height - 0.03, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        flowerMats.push(dummy.matrix.clone());
      } else if (lavenderMats.length < 280 && s.slope < 0.32) {
        const sc = 0.82 + rng() * 0.58;
        dummy.position.set(x, s.height - 0.03, z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        lavenderMats.push(dummy.matrix.clone());
      }
    }

    loadNatureGlb().then((kit) => {
      if (!kit) return;
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
      this.addInstanced(kit.bushShrub, mat, bushMats, false);
      this.addInstanced(kit.bushBerry, mat, berryMats, false);
      this.addInstanced(kit.bushFlowering, mat, floweringMats, false);
      this.addInstanced(kit.fernCluster, mat, fernMats, false);
      this.addInstanced(kit.wildflowerClump, mat, flowerMats, false);
      this.addInstanced(kit.lavenderClump, mat, lavenderMats, false);
      this.addInstanced(kit.lotusPad, mat, lotusMats, false);
      this.addInstanced(kit.plantClover, mat, cloverMats, false);
      this.addInstanced(kit.plantTuft, mat, tuftMats, false);
    });
  }

  private addInstanced(
    geo: THREE.BufferGeometry | undefined,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    castShadow: boolean,
  ): void {
    if (!geo || matrices.length === 0) return;
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
    mesh.instanceMatrix.needsUpdate = true;
    this.group.add(mesh);
  }
}
