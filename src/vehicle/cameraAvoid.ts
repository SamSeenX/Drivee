import * as THREE from 'three';
import type { WorldSurface } from '../world/obstacles';

/**
 * Checks line-of-sight from the Jeep toward the desired exterior camera position.
 * Lifts above hills/boulders and smoothly shifts sideways around tree trunks so
 * the vehicle always stays clearly visible.
 */
export function resolveCameraObstruction(
  desired: THREE.Vector3,
  targetX: number,
  targetY: number,
  targetZ: number,
  surface: WorldSurface,
): void {
  const dx = desired.x - targetX;
  const dz = desired.z - targetZ;
  const rayLen = Math.hypot(dx, dz);
  if (rayLen < 0.5) return;

  const invLen = 1 / rayLen;
  const rx = dx * invLen;
  const rz = dz * invLen;
  // Perpendicular vector (to shift camera sideways around blocking trunks)
  const perpX = -rz;
  const perpZ = rx;

  // 1) Lift & slightly pull closer if terrain ridge or boulder blocks sightline
  let lift = 0;
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const px = targetX + dx * t;
    const pz = targetZ + dz * t;
    const rayY = targetY + (desired.y - targetY) * t;
    const obstacleY = surface.getSurfaceHeight(px, pz) + (i === 5 ? 1.35 : 0.75);
    if (obstacleY > rayY) {
      lift = Math.max(lift, obstacleY - rayY);
    }
  }
  if (lift > 0) {
    desired.y += lift;
    // Slight pull-in on steep back-slopes keeps framing cozy & clear
    const pull = Math.min(0.32, lift * 0.08);
    desired.x -= dx * pull;
    desired.z -= dz * pull;
  }

  // 2) Shift sideways or pull closer around tree trunks AND wide low foliage skirts
  let sideShift = 0;
  let pullIn = 0;
  for (let i = 0; i < surface.trunks.length; i++) {
    const tr = surface.trunks[i];
    const tx = tr.x - targetX;
    const tz = tr.z - targetZ;
    const along = tx * rx + tz * rz;
    if (along < 0.6 || along > rayLen + 1.8) continue;

    const side = tx * perpX + tz * perpZ;
    // Widen clearance to cover low conifer skirts / foliage, not just the bare trunk
    const foliageClearance = tr.radius + 3.1;
    if (Math.abs(side) < foliageClearance) {
      const pushDir = side >= 0 ? -1 : 1;
      const pushAmt = Math.min(4.2, (foliageClearance - Math.abs(side)) * 1.1);
      if (Math.abs(pushAmt) > Math.abs(sideShift)) {
        sideShift = pushDir * pushAmt;
      }
      // If a tree canopy sits right behind the camera, pull closer inside the clear gap
      if (along < rayLen + 0.6 && along > 2.2) {
        pullIn = Math.max(pullIn, rayLen - (along - 1.8));
      }
    }
  }

  if (pullIn > 0) {
    const clampedPull = Math.min(rayLen - 3.6, pullIn * 0.65);
    if (clampedPull > 0) {
      desired.x -= rx * clampedPull;
      desired.z -= rz * clampedPull;
    }
  }

  if (sideShift !== 0) {
    desired.x += perpX * sideShift;
    desired.z += perpZ * sideShift;
    const postGround = surface.getSurfaceHeight(desired.x, desired.z) + 1.25;
    if (desired.y < postGround) desired.y = postGround;
  }
}
