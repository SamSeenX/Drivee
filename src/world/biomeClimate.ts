import type { SeededNoise } from '../core/noise';
import type { BiomeId } from '../core/types';
import { clamp } from '../core/seed';

export interface ClimateSample {
  biome: BiomeId;
  temperature: number; // -1 (cold) .. +1 (warm)
  humidity: number;    // -1 (dry)  .. +1 (wet)
  continentalness: number;
  treeDensity: number;
}

/**
 * Minecraft-inspired multi-noise climate biome selector:
 * Domain-warped temperature, humidity, and continentalness axes produce
 * massive, organically curving biome regions (~900m - 1400m across) per seed.
 */
export function sampleClimateBiome(
  noise: SeededNoise,
  x: number,
  z: number,
  height: number,
  riverFactor: number,
  slope: number,
  spawnDist: number,
  campDist: number,
): ClimateSample {
  // Subtle organic domain warp so biome borders meander naturally like continents
  const wx = x + noise.fbm2D(x * 0.0012, z * 0.0012, 2, 2.0, 0.5, 401) * 140;
  const wz = z + noise.fbm2D(x * 0.0012, z * 0.0012, 2, 2.0, 0.5, 509) * 140;

  const temperature = clamp(noise.fbm2D(wx * 0.00075, wz * 0.00075, 3, 2.0, 0.5, 613) * 1.45, -1, 1);
  const humidity = clamp(noise.fbm2D(wx * 0.0008, wz * 0.0008, 3, 2.0, 0.5, 727) * 1.45, -1, 1);
  const continentalness = clamp(noise.fbm2D(wx * 0.0006, wz * 0.0006, 3, 2.0, 0.5, 839) * 1.2, -1, 1);

  let biome: BiomeId = 'meadow';
  if (campDist < 42) biome = 'blossom';
  else if (height < 0.7 || riverFactor > 0.62) biome = 'riverbank';
  else if (height > 26 || (continentalness > 0.52 && height > 18)) biome = 'alpine';
  else if (spawnDist < 185) biome = 'forest';
  else if (temperature < -0.25) {
    biome = humidity > -0.15 ? 'pine_slope' : 'alpine';
  } else if (temperature > 0.25) {
    biome = humidity > 0.12 ? 'blossom' : 'autumn';
  } else {
    // Temperate middle band
    if (humidity > 0.22) biome = 'forest';
    else if (humidity < -0.28) biome = 'autumn';
    else biome = 'meadow';
  }

  let treeDensity = 0.24;
  if (riverFactor > 0.26 || slope > 0.36) treeDensity = 0;
  else if (biome === 'forest') treeDensity = 0.94;
  else if (biome === 'pine_slope') treeDensity = 0.72;
  else if (biome === 'blossom') treeDensity = 0.58;
  else if (biome === 'autumn') treeDensity = 0.54;
  else if (biome === 'alpine') treeDensity = 0.12;
  else treeDensity = 0.26;

  return { biome, temperature, humidity, continentalness, treeDensity };
}
