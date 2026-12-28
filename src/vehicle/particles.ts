import * as THREE from 'three';
import type { VehicleState } from '../core/types';

const MAX_PARTICLES = 180;

interface Particle {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  rot: number;
}

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  public activeCount = 0;
  private readonly particles: Particle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly cDirt = new THREE.Color('#6b4f34');
  private readonly cSplash = new THREE.Color('#bfe3e6');
  private readonly cDust = new THREE.Color('#c8b68c');
  private cursor = 0;
  private spawnTimer = 0;

  constructor() {
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0,
        rot: 0,
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.cDirt);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.Color, size: number): void {
    const p = this.particles[this.cursor];
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    p.active = true;
    p.life = 0;
    p.maxLife = 0.45 + Math.random() * 0.45;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.rot = Math.random() * Math.PI * 2;
    this.mesh.setColorAt(idx, color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number, state: VehicleState): void {
    if (state.speedMs > 1.4) {
      this.spawnTimer += dt * (state.speedMs * 2.2);
      while (this.spawnTimer >= 1) {
        this.spawnTimer -= 1;
        const w = state.wheels[Math.random() < 0.5 ? 2 : 3];
        const col = w.inWater ? this.cSplash : Math.random() < 0.55 ? this.cDirt : this.cDust;
        this.emit(
          w.worldX + (Math.random() - 0.5) * 0.3,
          w.worldY + 0.16,
          w.worldZ + (Math.random() - 0.5) * 0.3,
          -state.vx * 0.25 + (Math.random() - 0.5) * 1.4,
          1.2 + Math.random() * (w.inWater ? 2.4 : 1.6),
          -state.vz * 0.25 + (Math.random() - 0.5) * 1.4,
          col,
          w.inWater ? 0.95 : 0.6 + Math.random() * 0.75,
        );
      }
    }

    let count = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.position.set(0, -50, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      count++;
      p.vy -= 8.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += dt * 4.5;

      const t = 1 - p.life / p.maxLife;
      const sc = p.size * t;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rot, p.rot * 0.7, 0);
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.activeCount = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
