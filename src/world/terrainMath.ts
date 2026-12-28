import { SeededNoise } from '../core/noise';
import { clamp, hashSeed, lerp, smoothstep } from '../core/seed';
import type { TerrainSample } from '../core/types';
import { sampleClimateBiome } from './biomeClimate';

export const WORLD_SIZE = 440;
export const WORLD_HALF = WORLD_SIZE / 2;
export const CHUNK_SIZE = 96;
export const WATER_LEVEL = 0.0;

const CHUNK_RES = 33;

export class ValleyTerrain {
  public readonly seedString: string;
  public readonly seedNum: number;
  private readonly noise: SeededNoise;
  private readonly riverPhase: number;
  private readonly chunkGrids = new Map<string, Float32Array>();
  public readonly campX = 52;
  public readonly campZ = -62;

  constructor(seedString = 'pine-valley-42') {
    this.seedString = seedString;
    this.seedNum = hashSeed(seedString);
    this.noise = new SeededNoise(this.seedNum);
    this.riverPhase = ((this.seedNum % 1000) / 1000) * Math.PI * 2;
  }

  private getOrBakeChunk(cx: number, cz: number): Float32Array {
    const key = `${cx},${cz}`;
    const cached = this.chunkGrids.get(key);
    if (cached) return cached;

    if (this.chunkGrids.size > 96) {
      const oldest = this.chunkGrids.keys().next().value;
      if (oldest !== undefined) this.chunkGrids.delete(oldest);
    }

    const grid = new Float32Array(CHUNK_RES * CHUNK_RES);
    const ox = cx * CHUNK_SIZE;
    const oz = cz * CHUNK_SIZE;
    const step = CHUNK_SIZE / (CHUNK_RES - 1);
    for (let gz = 0; gz < CHUNK_RES; gz++) {
      const z = oz + gz * step;
      for (let gx = 0; gx < CHUNK_RES; gx++) {
        const x = ox + gx * step;
        grid[gz * CHUNK_RES + gx] = this.computeHeightRaw(x, z);
      }
    }
    this.chunkGrids.set(key, grid);
    return grid;
  }

  public getHeight(x: number, z: number): number {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const grid = this.getOrBakeChunk(cx, cz);
    const u = clamp(((x - cx * CHUNK_SIZE) / CHUNK_SIZE) * (CHUNK_RES - 1), 0, CHUNK_RES - 1.001);
    const v = clamp(((z - cz * CHUNK_SIZE) / CHUNK_SIZE) * (CHUNK_RES - 1), 0, CHUNK_RES - 1.001);
    const ix = Math.floor(u);
    const iz = Math.floor(v);
    const fx = u - ix;
    const fz = v - iz;
    const row0 = iz * CHUNK_RES;
    const row1 = row0 + CHUNK_RES;
    const h00 = grid[row0 + ix];
    const h10 = grid[row0 + ix + 1];
    const h01 = grid[row1 + ix];
    const h11 = grid[row1 + ix + 1];
    return lerp(lerp(h00, h10, fx), lerp(h01, h11, fx), fz);
  }

  public getRiverCenterX(z: number): number {
    return (
      Math.sin(z * 0.018 + this.riverPhase) * 34 +
      Math.sin(z * 0.008 - this.riverPhase * 0.6) * 20
    );
  }

  public getRiverWidth(z: number): number {
    return 11.5 + Math.sin(z * 0.031 + this.riverPhase) * 2.5;
  }

  private computeHeightRaw(x: number, z: number): number {
    // Domain warp for soft painterly rolling hills
    const wx = x + this.noise.fbm2D(x * 0.006, z * 0.006, 2, 2.0, 0.5, 11) * 26;
    const wz = z + this.noise.fbm2D(x * 0.006, z * 0.006, 2, 2.0, 0.5, 47) * 26;

    const baseHills = this.noise.fbm2D(wx * 0.0085, wz * 0.0085, 4, 2.05, 0.48, 3) * 16;
    const ridges = this.noise.ridged2D(wx * 0.0055, wz * 0.0055, 3, 73) * 12;
    const micro = this.noise.fbm2D(x * 0.045, z * 0.045, 2, 2.0, 0.5, 129) * 0.7;

    // Infinite rolling hills & mountain ranges (no fixed bowl rim!)
    const macroElev = this.noise.fbm2D(wx * 0.0028, wz * 0.0028, 3, 2.0, 0.5, 59);
    const hillMask = smoothstep(-0.1, 0.65, macroElev);
    let h = 3.2 + baseHills * 0.72 + ridges * hillMask * 0.95 + micro + Math.max(0, macroElev) * 18.0;

    // Carve winding river channel down the valley
    const rcx = this.getRiverCenterX(z);
    const rDist = Math.abs(x - rcx);
    const rw = this.getRiverWidth(z);
    const riverCarve = 1 - smoothstep(rw * 0.42, rw * 2.15, rDist);
    const bankFloor = lerp(h, -1.65, smoothstep(rw * 0.4, rw * 1.55, rDist) === 0 ? 1 : 0);
    h = lerp(h, Math.min(bankFloor, -1.35), riverCarve);

    // Flatten a calm blossom clearing for the starter landmark
    const campDist = Math.hypot(x - this.campX, z - this.campZ);
    const campMask = 1 - smoothstep(14, 34, campDist);
    h = lerp(h, 5.2, campMask);

    // Flatten spawn meadow slightly so the opening sightline is welcoming
    const spawnDist = Math.hypot(x + 26, z - 28);
    const spawnMask = 1 - smoothstep(10, 26, spawnDist);
    h = lerp(h, 4.1, spawnMask);

    return h;
  }

  public getNormal(x: number, z: number, out: { x: number; y: number; z: number }): void {
    const e = 0.6;
    const hL = this.getHeight(x - e, z);
    const hR = this.getHeight(x + e, z);
    const hD = this.getHeight(x, z - e);
    const hU = this.getHeight(x, z + e);
    const nx = hL - hR;
    const ny = 2 * e;
    const nz = hD - hU;
    const len = Math.hypot(nx, ny, nz) || 1;
    out.x = nx / len;
    out.y = ny / len;
    out.z = nz / len;
  }

  public sample(x: number, z: number): TerrainSample {
    const height = this.getHeight(x, z);
    const n = { x: 0, y: 1, z: 0 };
    this.getNormal(x, z, n);
    const slope = 1 - clamp(n.y, 0, 1);

    const rcx = this.getRiverCenterX(z);
    const rw = this.getRiverWidth(z);
    const riverFactor = 1 - smoothstep(rw * 0.45, rw * 1.45, Math.abs(x - rcx));

    const campDist = Math.hypot(x - this.campX, z - this.campZ);
    const spawnDist = Math.hypot(x + 26, z - 28);
    const climate = sampleClimateBiome(this.noise, x, z, height, riverFactor, slope, spawnDist, campDist);

    return {
      height,
      riverFactor,
      waterHeight: WATER_LEVEL,
      slope,
      biome: climate.biome,
      treeDensity: climate.treeDensity,
    };
  }
}
