import * as THREE from 'three';
import { hashSeed, mulberry32 } from '../core/seed';
import { CHUNK_SIZE } from './terrainMath';
import type { WorldSurface } from './obstacles';
import type { TerrainMesh } from './terrainMesh';
import { loadNatureGlb, type NatureGlbKit } from './loadNatureGlb';

const VIEW_RADIUS = 1; // 3x3 grid of 96m chunks (~288m active diameter matching fog)

interface ChunkEntry {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  terrainGeo: THREE.BufferGeometry;
}

export class ChunkManager {
  public readonly group = new THREE.Group();
  private readonly chunks = new Map<string, ChunkEntry>();
  private readonly surface: WorldSurface;
  private readonly terrainMesh: TerrainMesh;
  private kit: NatureGlbKit | null = null;
  private readonly barkMat = new THREE.MeshStandardMaterial({ color: '#593f2e', roughness: 0.96 });
  private readonly birchBarkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  private readonly foliageMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  private readonly rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  private lastCenterCx = 9999;
  private lastCenterCz = 9999;

  constructor(surface: WorldSurface, terrainMesh: TerrainMesh) {
    this.surface = surface;
    this.terrainMesh = terrainMesh;
    loadNatureGlb().then((k) => {
      this.kit = k;
    });
    // Pre-build the immediate 3x3 ring synchronously so boot frame is full
    const scx = Math.floor(-26 / CHUNK_SIZE);
    const scz = Math.floor(28 / CHUNK_SIZE);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        this.buildChunk(scx + dx, scz + dz);
      }
    }
  }

  public update(truckX: number, truckZ: number): void {
    const cx = Math.floor(truckX / CHUNK_SIZE);
    const cz = Math.floor(truckZ / CHUNK_SIZE);

    if (cx !== this.lastCenterCx || cz !== this.lastCenterCz) {
      this.lastCenterCx = cx;
      this.lastCenterCz = cz;
      // Unload distant chunks cleanly
      for (const [key, entry] of this.chunks) {
        if (Math.abs(entry.cx - cx) > VIEW_RADIUS + 1 || Math.abs(entry.cz - cz) > VIEW_RADIUS + 1) {
          this.group.remove(entry.group);
          entry.terrainGeo.dispose();
          this.surface.removeChunk(key);
          this.chunks.delete(key);
        }
      }
    }

    // Stream at most 1 closest missing chunk per frame to avoid stutter
    let bestDx = 0;
    let bestDz = 0;
    let bestDist = Infinity;
    for (let dz = -VIEW_RADIUS; dz <= VIEW_RADIUS; dz++) {
      for (let dx = -VIEW_RADIUS; dx <= VIEW_RADIUS; dx++) {
        const key = `${cx + dx},${cz + dz}`;
        if (this.chunks.has(key)) continue;
        const d = dx * dx + dz * dz;
        if (d < bestDist) {
          bestDist = d;
          bestDx = dx;
          bestDz = dz;
        }
      }
    }
    if (bestDist < Infinity) this.buildChunk(cx + bestDx, cz + bestDz);
  }

  private buildChunk(cx: number, cz: number): void {
    const key = `${cx},${cz}`;
    if (this.chunks.has(key)) return;

    const grp = new THREE.Group();
    const terrainGeo = this.terrainMesh.buildChunkGeometry(cx, cz);
    const mesh = new THREE.Mesh(terrainGeo, this.terrainMesh.material);
    mesh.receiveShadow = true;
    grp.add(mesh);

    // Populate outer procedural chunks beyond the hand-dressed starter valley
    const ox = (cx + 0.5) * CHUNK_SIZE;
    const oz = (cz + 0.5) * CHUNK_SIZE;
    if (this.kit && Math.hypot(ox, oz) > 195) {
      this.populateChunkProps(cx, cz, key, grp, this.kit);
    }

    this.group.add(grp);
    this.chunks.set(key, { key, cx, cz, group: grp, terrainGeo });
  }

  private populateChunkProps(cx: number, cz: number, key: string, grp: THREE.Group, kit: NatureGlbKit): void {
    const rng = mulberry32(hashSeed(`${this.surface.terrain.seedString}:${cx}:${cz}`));
    const dummy = new THREE.Object3D();
    const lists: Record<string, THREE.Matrix4[]> = {
      pine: [], cypress: [], decid: [], sakura: [], blossom: [], maple: [], birch: [], bonsai: [], ancient: [], rock: [],
    };
    const terrain = this.surface.terrain;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    const placed: Array<[number, number]> = [];
    for (let i = 0; i < 42; i++) {
      const x = baseX + rng() * CHUNK_SIZE;
      const z = baseZ + rng() * CHUNK_SIZE;
      let tooClose = false;
      for (let j = 0; j < placed.length; j++) {
        const dx = x - placed[j][0];
        const dz = z - placed[j][1];
        if (dx * dx + dz * dz < 8.0 * 8.0) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const s = terrain.sample(x, z);
      if (s.riverFactor > 0.3 || s.height < 0.8 || s.slope > 0.36) continue;
      if (rng() > s.treeDensity + 0.16) continue;

      const isForest = s.biome === 'forest';
      const scale = isForest ? 1.0 + rng() * 0.42 : 0.88 + rng() * 0.65;
      this.surface.addTrunk(x, z, isForest ? 1.1 * scale : 0.56 * scale, key);
      placed.push([x, z]);
      dummy.position.set(x, s.height - 0.18, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(scale, isForest ? scale * 1.08 : scale, scale);
      dummy.updateMatrix();
      const m = dummy.matrix.clone();
      const p = rng();

      if (isForest) lists[p < 0.45 ? 'ancient' : p < 0.78 ? 'pine' : 'cypress'].push(m);
      else if (s.biome === 'blossom') lists[p < 0.6 ? 'sakura' : 'blossom'].push(m);
      else if (s.biome === 'autumn') lists[p < 0.56 ? 'maple' : 'birch'].push(m);
      else if (s.biome === 'pine_slope') lists[p < 0.55 ? 'cypress' : 'pine'].push(m);
      else if (s.biome === 'alpine') { if (p < 0.4) lists.cypress.push(m); }
      else lists[p < 0.5 ? 'decid' : p < 0.82 ? 'birch' : 'bonsai'].push(m);
    }

    for (let i = 0; i < 6; i++) {
      const x = baseX + rng() * CHUNK_SIZE;
      const z = baseZ + rng() * CHUNK_SIZE;
      const s = terrain.sample(x, z);
      if (s.slope > 0.42) continue;
      const r = 1.2 + rng() * 1.9;
      const h = 0.5 + rng() * 0.85;
      const baseY = s.height - 0.22;
      this.surface.addRock(x, z, baseY, r, h, key);
      dummy.position.set(x, baseY, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(r, h, r);
      dummy.updateMatrix();
      lists.rock.push(dummy.matrix.clone());
    }

    const add = (geo: THREE.BufferGeometry | undefined, mat: THREE.Material, mats: THREE.Matrix4[], shadow = false) => {
      if (!geo || mats.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      im.castShadow = shadow;
      im.receiveShadow = true;
      for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
      im.instanceMatrix.needsUpdate = true;
      grp.add(im);
    };
    add(kit.ancientTrunk, this.barkMat, lists.ancient);
    add(kit.ancientFoliage, this.foliageMat, lists.ancient);
    add(kit.pineTrunk, this.barkMat, lists.pine);
    add(kit.pineFoliage, this.foliageMat, lists.pine);
    add(kit.cypressTrunk, this.barkMat, lists.cypress);
    add(kit.cypressFoliage, this.foliageMat, lists.cypress);
    add(kit.deciduousTrunk, this.barkMat, lists.decid);
    add(kit.deciduousFoliage, this.foliageMat, lists.decid);
    add(kit.sakuraTrunk, this.barkMat, lists.sakura);
    add(kit.sakuraFoliage, this.foliageMat, lists.sakura);
    add(kit.blossomTrunk, this.barkMat, lists.blossom);
    add(kit.blossomFoliage, this.foliageMat, lists.blossom);
    add(kit.mapleTrunk, this.barkMat, lists.maple);
    add(kit.mapleFoliage, this.foliageMat, lists.maple);
    add(kit.birchTrunk, this.birchBarkMat, lists.birch);
    add(kit.birchFoliage, this.foliageMat, lists.birch);
    add(kit.bonsaiTrunk, this.barkMat, lists.bonsai);
    add(kit.bonsaiFoliage, this.foliageMat, lists.bonsai);
    add(kit.boulderA, this.rockMat, lists.rock, false);
  }
}
