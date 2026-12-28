import { hash2D, lerp } from './seed';

export class SeededNoise {
  public readonly seed: number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
  }

  public value2D(x: number, y: number, offset = 0): number {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const s = (this.seed + Math.imul(offset, 1013904223)) >>> 0;

    const a = hash2D(s, xi, yi);
    const b = hash2D(s, xi + 1, yi);
    const c = hash2D(s, xi, yi + 1);
    const d = hash2D(s, xi + 1, yi + 1);

    return lerp(lerp(a, b, u), lerp(c, d, u), v) * 2 - 1;
  }

  public fbm2D(x: number, y: number, octaves = 4, lacunarity = 2.02, gain = 0.5, offset = 0): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.value2D(x * freq, y * freq, offset + i * 17);
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return norm > 0 ? sum / norm : 0;
  }

  public ridged2D(x: number, y: number, octaves = 3, offset = 91): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.value2D(x * freq, y * freq, offset + i * 31));
      sum += amp * n * n;
      norm += amp;
      freq *= 2.1;
      amp *= 0.5;
    }
    return norm > 0 ? sum / norm : 0;
  }
}
