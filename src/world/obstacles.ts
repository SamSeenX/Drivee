import { smoothstep } from '../core/seed';
import type { ValleyTerrain } from './terrainMath';

export interface RockObstacle {
  x: number;
  z: number;
  baseY: number;
  radius: number;
  height: number;
  chunkKey?: string;
}

export interface TreeTrunkCollider {
  x: number;
  z: number;
  radius: number;
  chunkKey?: string;
}

/**
 * Single source of truth for ground + climbable obstacle heights
 * and solid trunk collision pushback.
 */
export class WorldSurface {
  public readonly terrain: ValleyTerrain;
  public readonly rocks: RockObstacle[] = [];
  public readonly trunks: TreeTrunkCollider[] = [];

  constructor(terrain: ValleyTerrain) {
    this.terrain = terrain;
  }

  public addRock(x: number, z: number, baseY: number, radius: number, height: number, chunkKey?: string): void {
    this.rocks.push({ x, z, baseY, radius, height, chunkKey });
  }

  public addTrunk(x: number, z: number, radius = 0.72, chunkKey?: string): void {
    this.trunks.push({ x, z, radius, chunkKey });
  }

  public removeChunk(chunkKey: string): void {
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      if (this.rocks[i].chunkKey === chunkKey) this.rocks.splice(i, 1);
    }
    for (let i = this.trunks.length - 1; i >= 0; i--) {
      if (this.trunks[i].chunkKey === chunkKey) this.trunks.splice(i, 1);
    }
  }

  public getSurfaceHeight(x: number, z: number): number {
    let h = this.terrain.getHeight(x, z);

    // Check climbable rocks/boulders with smooth dome profile so tires crawl smoothly over them
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const maxR = r.radius * 1.12;
      if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;

      const distSq = dx * dx + dz * dz;
      if (distSq >= maxR * maxR) continue;

      const t = Math.sqrt(distSq) / maxR;
      // Rounded boulder cap (smooth ramp edges so jeep climbs instead of clipping)
      const dome = Math.sqrt(Math.max(0, 1 - t * t));
      const ramp = smoothstep(1.0, 0.12, t);
      const topY = r.baseY + r.height * (dome * 0.72 + ramp * 0.28);
      if (topY > h) h = topY;
    }

    return h;
  }

  public isInsideRock(x: number, z: number, margin = 0.08): boolean {
    for (let i = 0; i < this.rocks.length; i++) {
      const r = this.rocks[i];
      const maxR = r.radius * 0.98 + margin;
      const dx = x - r.x;
      const dz = z - r.z;
      if (Math.abs(dx) > maxR || Math.abs(dz) > maxR) continue;
      if (dx * dx + dz * dz < maxR * maxR) return true;
    }
    return false;
  }

  public resolveTrunkCollision(
    x: number,
    z: number,
    vehicleRadius = 1.15,
  ): { x: number; z: number; hit: boolean; nx: number; nz: number } {
    let outX = x;
    let outZ = z;
    let hit = false;
    let lastNx = 0;
    let lastNz = 0;

    for (let i = 0; i < this.trunks.length; i++) {
      const t = this.trunks[i];
      const minDist = t.radius + vehicleRadius;
      const dx = outX - t.x;
      const dz = outZ - t.z;
      if (Math.abs(dx) > minDist || Math.abs(dz) > minDist) continue;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minDist * minDist || dSq < 1e-6) continue;

      const d = Math.sqrt(dSq);
      const nx = dx / d;
      const nz = dz / d;
      const push = minDist - d;
      outX += nx * push;
      outZ += nz * push;
      lastNx = nx;
      lastNz = nz;
      hit = true;
    }

    return {
      x: outX,
      z: outZ,
      hit,
      nx: lastNx,
      nz: lastNz,
    };
  }
}
