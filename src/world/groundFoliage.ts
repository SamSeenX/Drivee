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
    const mushroomMats: THREE.Matrix4[] = [];
    const logMats: THREE.Matrix4[] = [];
    const leafPileMats: THREE.Matrix4[] = [];

    const push = (arr: THREE.Matrix4[], cap: number, x: number, y: number, z: number, sc: number, sy = sc, rx = 0): void => {
      if (arr.length >= cap) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(rx, rng() * Math.PI * 2, 0);
      dummy.scale.set(sc, sy, sc);
      dummy.updateMatrix();
      arr.push(dummy.matrix.clone());
    };

    for (let i = 0; i < 3200; i++) {
      const x = (rng() * 2 - 1) * (WORLD_HALF - 18);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 18);
      if (Math.hypot(x + 26, z - 28) < 8) continue;
      if (surface.isInsideRock(x, z)) continue;

      const s = terrain.sample(x, z);
      if (s.height < -0.08 && s.height > -0.78) {
        if (rng() < 0.3) push(lotusMats, 180, x, 0.02, z, 0.78 + rng() * 0.65);
        continue;
      }
      if (s.height < 0.35 || s.slope > 0.38) continue;

      const r = rng();
      const sc = 0.76 + rng() * 0.64;
      // Strict biome-matched understory foliage scatter
      if (s.biome === 'forest') {
        if (r < 0.24) push(mushroomMats, 240, x, s.height - 0.02, z, 0.85 + rng() * 0.65);
        else if (r < 0.38) push(logMats, 95, x, s.height - 0.08, z, 0.85 + rng() * 0.55);
        else if (r < 0.64) push(fernMats, 320, x, s.height - 0.04, z, sc);
        else if (r < 0.82) push(berryMats, 180, x, s.height - 0.08, z, sc);
        else push(cloverMats, 300, x, s.height - 0.02, z, sc);
      } else if (s.biome === 'autumn') {
        if (r < 0.34) push(leafPileMats, 220, x, s.height - 0.02, z, 0.9 + rng() * 0.7);
        else if (r < 0.48) push(logMats, 95, x, s.height - 0.08, z, 0.85 + rng() * 0.5);
        else if (r < 0.74) push(tuftMats, 280, x, s.height - 0.03, z, sc);
        else push(bushMats, 180, x, s.height - 0.08, z, sc);
      } else if (s.biome === 'blossom') {
        if (r < 0.26) push(floweringMats, 160, x, s.height - 0.08, z, sc);
        else if (r < 0.56) push(lavenderMats, 260, x, s.height - 0.03, z, sc);
        else if (r < 0.82) push(flowerMats, 320, x, s.height - 0.03, z, sc);
        else push(cloverMats, 300, x, s.height - 0.02, z, sc);
      } else if (s.biome === 'pine_slope') {
        if (r < 0.34) push(fernMats, 320, x, s.height - 0.04, z, sc);
        else if (r < 0.58) push(mushroomMats, 240, x, s.height - 0.02, z, 0.85 + rng() * 0.6);
        else if (r < 0.8) push(berryMats, 180, x, s.height - 0.08, z, sc);
        else push(tuftMats, 280, x, s.height - 0.03, z, sc);
      } else if (s.biome === 'riverbank') {
        if (r < 0.55) push(fernMats, 320, x, s.height - 0.04, z, sc);
        else push(tuftMats, 280, x, s.height - 0.03, z, sc);
      } else {
        // sunlit meadow
        if (r < 0.34) push(flowerMats, 320, x, s.height - 0.03, z, sc);
        else if (r < 0.60) push(lavenderMats, 260, x, s.height - 0.03, z, sc);
        else if (r < 0.82) push(cloverMats, 300, x, s.height - 0.02, z, sc);
        else push(floweringMats, 160, x, s.height - 0.08, z, sc);
      }
    }

    loadNatureGlb().then((kit) => {
      if (!kit) return;
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
      this.addInstanced(kit.bushShrub, mat, bushMats);
      this.addInstanced(kit.bushBerry, mat, berryMats);
      this.addInstanced(kit.bushFlowering, mat, floweringMats);
      this.addInstanced(kit.fernCluster, mat, fernMats);
      this.addInstanced(kit.wildflowerClump, mat, flowerMats);
      this.addInstanced(kit.lavenderClump, mat, lavenderMats);
      this.addInstanced(kit.lotusPad, mat, lotusMats);
      this.addInstanced(kit.plantClover, mat, cloverMats);
      this.addInstanced(kit.plantTuft, mat, tuftMats);
      this.addInstanced(kit.mushroomCluster, mat, mushroomMats);
      this.addInstanced(kit.fallenLog, mat, logMats);
      this.addInstanced(kit.leafPile, mat, leafPileMats);
    });
  }

  private addInstanced(geo: THREE.BufferGeometry | undefined, mat: THREE.Material, matrices: THREE.Matrix4[]): void {
    if (!geo || matrices.length === 0) return;
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
    mesh.instanceMatrix.needsUpdate = true;
    this.group.add(mesh);
  }
}
