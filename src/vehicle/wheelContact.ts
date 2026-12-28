import type { WorldSurface } from '../world/obstacles';
import { WHEEL_RADIUS } from './vehicleConfig';

// 12 radial spokes fanning from axle center, denser toward the front face (+1.84 rad = ~105 deg)
// so the leading edge of the tire detects steep rocks and riverbanks early!
export const RADIAL_ANGLES = [-1.40, -1.02, -0.64, -0.32, 0.0, 0.28, 0.56, 0.84, 1.12, 1.38, 1.62, 1.84];

export interface WheelContactResult {
  requiredHubY: number;
  contactGroundY: number;
  contactOffset: number;
  climbResistance: number;
}

/**
 * Radial raycast sweep fanning from the wheel's axle center across the lower arc.
 * Computes exact ground height along each spoke (scaled by wheelScale) so round
 * tires sit flush on steep slopes and climb obstacles smoothly without floating.
 */
export function sampleWheelContact(
  surface: WorldSurface,
  wx: number,
  wz: number,
  fwdX: number,
  fwdZ: number,
  wheelScale = 1.0,
): WheelContactResult {
  const r = WHEEL_RADIUS * wheelScale;
  let bestHubY = -Infinity;
  let bestGroundY = -Infinity;
  let bestAngle = 0;

  for (let i = 0; i < RADIAL_ANGLES.length; i++) {
    const a = RADIAL_ANGLES[i];
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const sx = wx + fwdX * (sinA * r);
    const sz = wz + fwdZ * (sinA * r);
    const groundY = surface.getSurfaceHeight(sx, sz);
    const reqHubY = groundY + cosA * r;
    if (reqHubY > bestHubY) {
      bestHubY = reqHubY;
      bestGroundY = groundY;
      bestAngle = a;
    }
  }

  const centerGround = surface.getSurfaceHeight(wx, wz);
  const faceHeight = Math.max(0, bestGroundY - centerGround);
  const sinBest = Math.sin(bestAngle);
  const climbResistance = sinBest > 0.14 ? Math.min(1, faceHeight * 1.35) * sinBest : 0;

  return {
    requiredHubY: bestHubY,
    contactGroundY: bestGroundY,
    contactOffset: sinBest,
    climbResistance,
  };
}
