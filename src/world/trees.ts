import * as THREE from 'three';
import { mulberry32 } from '../core/seed';
import { ValleyTerrain, WORLD_HALF } from './terrainMath';
import type { WorldSurface } from './obstacles';
import { makeBoulderGeo, softenNormals } from './propGeo';
import { loadNatureGlb, type NatureGlbKit } from './loadNatureGlb';

export class WorldProps {
  public readonly group = new THREE.Group();
  public readonly anchorPoints: THREE.Vector3[] = [];
  public readonly sakuraAnchors: THREE.Vector3[] = [];
  private readonly fallbackGroup = new THREE.Group();
  private readonly blenderGroup = new THREE.Group();
  private readonly sunDirUniform = { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() };

  public updateSun(sunDir: THREE.Vector3): void {
    this.sunDirUniform.value.copy(sunDir);
  }

  constructor(surface: WorldSurface) {
    const terrain = surface.terrain;
    const rng = mulberry32(terrain.seedNum ^ 0x9e3779b9);
    const dummy = new THREE.Object3D();

    const pineMats: THREE.Matrix4[] = [];
    const decidMats: THREE.Matrix4[] = [];
    const blossomMats: THREE.Matrix4[] = [];
    const sakuraMats: THREE.Matrix4[] = [];
    const mapleMats: THREE.Matrix4[] = [];
    const cypressMats: THREE.Matrix4[] = [];
    const birchMats: THREE.Matrix4[] = [];
    const bonsaiMats: THREE.Matrix4[] = [];
    const ancientMats: THREE.Matrix4[] = [];
    const rockAMats: THREE.Matrix4[] = [];
    const rockBMats: THREE.Matrix4[] = [];
    const rockCMats: THREE.Matrix4[] = [];
    const rockDMats: THREE.Matrix4[] = [];

    // Minimum trunk spacing so the Jeep always has generous room to weave between towering trees
    const placedTrees: Array<[number, number]> = [];
    const hasRoom = (x: number, z: number, minGap: number): boolean => {
      const sq = minGap * minGap;
      for (let i = 0; i < placedTrees.length; i++) {
        const dx = x - placedTrees[i][0];
        const dz = z - placedTrees[i][1];
        if (dx * dx + dz * dz < sq) return false;
      }
      return true;
    };

    // Expansive cathedral forest of Ancient Giants spreading across ~170m around spawn with drivable spacing
    for (let i = 0; i < 72; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = i < 24 ? 11.5 + rng() * 26.0 : 34.0 + rng() * 130.0;
      const gx = -26 + Math.cos(ang) * rad;
      const gz = 28 + Math.sin(ang) * rad;
      if (Math.hypot(gx + 26, gz - 28) < 10.0) continue;
      if (gx > -24.0 && gx < -14.5 && gz > 13.0 && gz < 26.5) continue;
      if (!hasRoom(gx, gz, 9.2)) continue;
      const s = terrain.sample(gx, gz);
      if (s.riverFactor > 0.42 || s.height < 0.5 || s.slope > 0.38) continue;
      const scale = 0.98 + rng() * 0.44;
      surface.addTrunk(gx, gz, 1.28 * scale);
      placedTrees.push([gx, gz]);
      dummy.position.set(gx, s.height - 0.25, gz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(scale * 1.15, scale * (1.02 + rng() * 0.22), scale * 1.15);
      dummy.updateMatrix();
      ancientMats.push(dummy.matrix.clone());
    }

    // Lush spaced understory conifers framing the deeper forest layers
    for (let i = 0; i < 64; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 16.0 + rng() * 125.0;
      const fx = -26 + Math.cos(ang) * rad;
      const fz = 28 + Math.sin(ang) * rad;
      if (fx > -24.0 && fx < -14.5 && fz > 13.0 && fz < 26.5) continue;
      if (!hasRoom(fx, fz, 6.2)) continue;
      const s = terrain.sample(fx, fz);
      if (s.riverFactor > 0.32 || s.height < 0.6 || s.slope > 0.38) continue;
      const scale = 1.44 + rng() * 0.72;
      surface.addTrunk(fx, fz, 0.52 * scale);
      placedTrees.push([fx, fz]);
      this.anchorPoints.push(new THREE.Vector3(fx, s.height + 1.5, fz));
      dummy.position.set(fx, s.height - 0.18, fz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale * 1.12, scale);
      dummy.updateMatrix();
      const mat = dummy.matrix.clone();
      const pick = rng();
      if (pick < 0.45) pineMats.push(mat);
      else if (pick < 0.80) cypressMats.push(mat);
      else decidMats.push(mat);
    }

    // Strict biome-matched valley tree scatter (zero random cross-biome mixing)
    for (let i = 0; i < 480; i++) {
      const x = (rng() * 2 - 1) * (WORLD_HALF - 18);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 18);
      if (Math.hypot(x + 26, z - 28) < 18) continue;

      const s = terrain.sample(x, z);
      if (s.riverFactor > 0.34 || s.height < 0.85 || s.slope > 0.35) continue;
      if (rng() > s.treeDensity + 0.14) continue;

      const isForest = s.biome === 'forest';
      const scale = isForest ? 1.42 + rng() * 0.78 : 0.88 + rng() * 0.68;
      surface.addTrunk(x, z, 0.56 * scale);
      this.anchorPoints.push(new THREE.Vector3(x, s.height + 1.5, z));

      dummy.position.set(x, s.height - 0.16, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(scale, isForest ? scale * 1.1 : scale, scale);
      dummy.updateMatrix();
      const mat = dummy.matrix.clone();

      const pick = rng();
      if (s.biome === 'forest') {
        if (pick < 0.44) pineMats.push(mat);
        else if (pick < 0.78) cypressMats.push(mat);
        else decidMats.push(mat);
      } else if (s.biome === 'blossom') {
        if (pick < 0.62) {
          sakuraMats.push(mat);
          this.sakuraAnchors.push(new THREE.Vector3(x, s.height + 0.35, z));
        } else {
          blossomMats.push(mat);
        }
      } else if (s.biome === 'autumn') {
        if (pick < 0.58) mapleMats.push(mat);
        else birchMats.push(mat);
      } else if (s.biome === 'pine_slope') {
        if (pick < 0.54) cypressMats.push(mat);
        else pineMats.push(mat);
      } else if (s.biome === 'alpine') {
        if (pick < 0.35) cypressMats.push(mat);
      } else if (s.biome === 'riverbank') {
        if (pick < 0.25) bonsaiMats.push(mat);
        else if (pick < 0.42) birchMats.push(mat);
      } else {
        // sunlit open meadow
        if (pick < 0.50) decidMats.push(mat);
        else if (pick < 0.80) birchMats.push(mat);
        else bonsaiMats.push(mat);
      }
    }

    const addClimbRock = (x: number, z: number, radius: number, height: number, variant: number): void => {
      const baseY = terrain.getHeight(x, z) - 0.22;
      surface.addRock(x, z, baseY, radius, height);
      dummy.position.set(x, baseY, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(radius, height, radius);
      dummy.updateMatrix();
      const target = variant === 0 ? rockAMats : variant === 1 ? rockBMats : variant === 2 ? rockCMats : rockDMats;
      target.push(dummy.matrix.clone());
    };

    // Starter rock-crawl garden right ahead of spawn (all 4 sculpted Blender boulder variants!)
    addClimbRock(-20.5, 22.0, 2.2, 0.88, 0);
    addClimbRock(-17.8, 18.2, 2.6, 1.05, 1);
    addClimbRock(-22.2, 16.5, 1.9, 0.72, 2);
    addClimbRock(-14.2, 14.5, 2.4, 0.92, 3);

    for (let i = 0; i < 95; i++) {
      const x = (rng() * 2 - 1) * (WORLD_HALF - 18);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 18);
      if (Math.hypot(x + 26, z - 28) < 12) continue;
      const s = terrain.sample(x, z);
      if (s.slope > 0.42) continue;
      const radius = 1.2 + rng() * 1.95;
      const height = 0.48 + rng() * 0.85;
      addClimbRock(x, z, radius, height, Math.floor(rng() * 4));
    }

    this.buildFallback(terrain, pineMats, decidMats, blossomMats, [...rockAMats, ...rockBMats, ...rockCMats, ...rockDMats]);
    this.group.add(this.fallbackGroup);
    this.group.add(this.blenderGroup);

    loadNatureGlb().then((kit) => {
      if (!kit) return;
      this.buildFromBlenderKit(
        kit, terrain, pineMats, decidMats, blossomMats, sakuraMats, mapleMats, cypressMats, birchMats, bonsaiMats, ancientMats,
        rockAMats, rockBMats, rockCMats, rockDMats,
      );
      this.fallbackGroup.visible = false;
    });
  }

  private buildFallback(
    terrain: ValleyTerrain,
    pineMats: THREE.Matrix4[],
    decidMats: THREE.Matrix4[],
    blossomMats: THREE.Matrix4[],
    allRocks: THREE.Matrix4[],
  ): void {
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 4.1, 8);
    trunkGeo.translate(0, 2.0, 0);
    this.addInstanced(this.fallbackGroup, trunkGeo, new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.96 }), [
      ...pineMats, ...decidMats, ...blossomMats,
    ]);

    const pineGeo = new THREE.ConeGeometry(2.15, 5.4, 7);
    pineGeo.translate(0, 4.1, 0);
    softenNormals(pineGeo, 1.2);
    this.addInstanced(this.fallbackGroup, pineGeo, new THREE.MeshStandardMaterial({ color: '#31654c', roughness: 0.9 }), pineMats);

    const puffGeo = new THREE.SphereGeometry(2.15, 7, 5);
    puffGeo.translate(0, 4.4, 0);
    softenNormals(puffGeo, 1.6);
    this.addInstanced(this.fallbackGroup, puffGeo, new THREE.MeshStandardMaterial({ color: '#6fa83a', roughness: 0.86 }), decidMats);
    this.addInstanced(this.fallbackGroup, puffGeo, new THREE.MeshStandardMaterial({ color: '#f4a6ab', roughness: 0.84 }), blossomMats);

    this.addInstanced(this.fallbackGroup, makeBoulderGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), allRocks);
    this.addFallbackTents(terrain);
  }

  private buildFromBlenderKit(
    kit: NatureGlbKit,
    terrain: ValleyTerrain,
    pineMats: THREE.Matrix4[],
    decidMats: THREE.Matrix4[],
    blossomMats: THREE.Matrix4[],
    sakuraMats: THREE.Matrix4[],
    mapleMats: THREE.Matrix4[],
    cypressMats: THREE.Matrix4[],
    birchMats: THREE.Matrix4[],
    bonsaiMats: THREE.Matrix4[],
    ancientMats: THREE.Matrix4[],
    rockAMats: THREE.Matrix4[],
    rockBMats: THREE.Matrix4[],
    rockCMats: THREE.Matrix4[],
    rockDMats: THREE.Matrix4[],
  ): void {
    const barkMat = new THREE.MeshStandardMaterial({ color: '#593f2e', roughness: 0.96 });
    const birchBarkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    const foliageMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
    // Lightweight backlit subsurface scattering (SSS) so canopies glow warmly against the sun
    const sunUniform = this.sunDirUniform;
    foliageMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = sunUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSssWorldPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSssWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nvarying vec3 vSssWorldPos;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           vec3 sssView = normalize(vSssWorldPos - cameraPosition);
           float sssBack = max(dot(sssView, uSunDir), 0.0);
           float sssGlow = sssBack * sssBack * sssBack * 0.42;
           totalEmissiveRadiance += diffuseColor.rgb * vec3(1.15, 1.08, 0.72) * sssGlow;`,
        );
    };
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });

    if (kit.pineTrunk) this.addInstanced(this.blenderGroup, kit.pineTrunk, barkMat, pineMats);
    if (kit.pineFoliage) this.addInstanced(this.blenderGroup, kit.pineFoliage, foliageMat, pineMats);
    if (kit.deciduousTrunk) this.addInstanced(this.blenderGroup, kit.deciduousTrunk, barkMat, decidMats);
    if (kit.deciduousFoliage) this.addInstanced(this.blenderGroup, kit.deciduousFoliage, foliageMat, decidMats);
    if (kit.blossomTrunk) this.addInstanced(this.blenderGroup, kit.blossomTrunk, barkMat, blossomMats);
    if (kit.blossomFoliage) this.addInstanced(this.blenderGroup, kit.blossomFoliage, foliageMat, blossomMats);
    if (kit.sakuraTrunk) this.addInstanced(this.blenderGroup, kit.sakuraTrunk, barkMat, sakuraMats);
    if (kit.sakuraFoliage) this.addInstanced(this.blenderGroup, kit.sakuraFoliage, foliageMat, sakuraMats);
    if (kit.mapleTrunk) this.addInstanced(this.blenderGroup, kit.mapleTrunk, barkMat, mapleMats);
    if (kit.mapleFoliage) this.addInstanced(this.blenderGroup, kit.mapleFoliage, foliageMat, mapleMats);
    if (kit.cypressTrunk) this.addInstanced(this.blenderGroup, kit.cypressTrunk, barkMat, cypressMats);
    if (kit.cypressFoliage) this.addInstanced(this.blenderGroup, kit.cypressFoliage, foliageMat, cypressMats);
    if (kit.birchTrunk) this.addInstanced(this.blenderGroup, kit.birchTrunk, birchBarkMat, birchMats);
    if (kit.birchFoliage) this.addInstanced(this.blenderGroup, kit.birchFoliage, foliageMat, birchMats);
    if (kit.bonsaiTrunk) this.addInstanced(this.blenderGroup, kit.bonsaiTrunk, barkMat, bonsaiMats);
    if (kit.bonsaiFoliage) this.addInstanced(this.blenderGroup, kit.bonsaiFoliage, foliageMat, bonsaiMats);
    if (kit.ancientTrunk) this.addInstanced(this.blenderGroup, kit.ancientTrunk, barkMat, ancientMats);
    if (kit.ancientFoliage) this.addInstanced(this.blenderGroup, kit.ancientFoliage, foliageMat, ancientMats, false);
    if (kit.boulderA) this.addInstanced(this.blenderGroup, kit.boulderA, rockMat, rockAMats);
    if (kit.boulderB) this.addInstanced(this.blenderGroup, kit.boulderB, rockMat, rockBMats);
    if (kit.boulderC) this.addInstanced(this.blenderGroup, kit.boulderC, rockMat, rockCMats);
    if (kit.boulderD) this.addInstanced(this.blenderGroup, kit.boulderD, rockMat, rockDMats);

    const cx = terrain.campX;
    const cz = terrain.campZ;
    const tents: Array<[number, number, string, number]> = [
      [cx - 6, cz - 3, '#e8be3a', 0.4],
      [cx + 5, cz - 5, '#4da3cf', -0.6],
      [cx + 8, cz + 4, '#e06c38', 1.2],
    ];
    if (kit.campTent) {
      const trimMat = new THREE.MeshStandardMaterial({ color: '#2b221a', roughness: 0.92 });
      for (const [tx, tz, col, rot] of tents) {
        const y = terrain.getHeight(tx, tz) - 0.08;
        const m = new THREE.Mesh(kit.campTent, new THREE.MeshStandardMaterial({ color: col, roughness: 0.88 }));
        m.position.set(tx, y, tz);
        m.rotation.y = rot;
        m.castShadow = true;
        m.receiveShadow = true;
        this.blenderGroup.add(m);
        if (kit.campTentTrim) {
          const trim = new THREE.Mesh(kit.campTentTrim, trimMat);
          trim.position.set(tx, y, tz);
          trim.rotation.y = rot;
          this.blenderGroup.add(trim);
        }
      }
    }
  }

  private addInstanced(
    parent: THREE.Group,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    castShadow = true,
  ): void {
    if (matrices.length === 0) return;
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
    mesh.instanceMatrix.needsUpdate = true;
    parent.add(mesh);
  }

  private addFallbackTents(terrain: ValleyTerrain): void {
    const cx = terrain.campX;
    const cz = terrain.campZ;
    const tentGeo = new THREE.ConeGeometry(2.2, 2.5, 4);
    tentGeo.rotateY(Math.PI / 4);
    const tents: Array<[number, number, string, number]> = [
      [cx - 6, cz - 3, '#e8be3a', 0.4],
      [cx + 5, cz - 5, '#4da3cf', -0.6],
      [cx + 8, cz + 4, '#e06c38', 1.2],
    ];
    for (const [tx, tz, col, rot] of tents) {
      const m = new THREE.Mesh(tentGeo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.88 }));
      m.position.set(tx, terrain.getHeight(tx, tz) + 1.05, tz);
      m.rotation.y = rot;
      this.fallbackGroup.add(m);
    }
  }
}
