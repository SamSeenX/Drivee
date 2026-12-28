import { clamp, lerp } from '../core/seed';
import type { InputSnapshot } from '../core/input';
import type { DriveMode, VehicleState } from '../core/types';
import { WATER_LEVEL } from '../world/terrainMath';
import type { WorldSurface } from '../world/obstacles';
import {
  createInitialVehicleState,
  DRIVE_TUNING,
  MAX_HUB_Y,
  MIN_HUB_Y,
  NEUTRAL_HUB_Y,
  SUSP_DAMPING,
  SUSP_STIFFNESS,
  WHEEL_RADIUS,
} from './vehicleConfig';
import { sampleWheelContact } from './wheelContact';

export class TruckPhysics {
  public readonly state: VehicleState;
  private readonly surface: WorldSurface;
  private pitchVel = 0;
  private rollVel = 0;
  private springStiffness = SUSP_STIFFNESS;
  private springDamping = SUSP_DAMPING;
  private rideOffset = 0;
  private swayScale = 1.0;
  private gripScale = 1.0;
  private wheelScale = 1.0;

  public setWheelGeometry(trackX: number, frontZ: number, rearZ: number, wheelScale = 1.0): void {
    const w = this.state.wheels;
    w[0].localX = trackX; w[0].localZ = frontZ;
    w[1].localX = -trackX; w[1].localZ = frontZ;
    w[2].localX = trackX; w[2].localZ = rearZ;
    w[3].localX = -trackX; w[3].localZ = rearZ;
    this.wheelScale = wheelScale;
  }

  public toggleParkingBrake(): boolean {
    this.state.parkingBrake = !this.state.parkingBrake;
    return this.state.parkingBrake;
  }

  public setSuspensionTuning(stiffness: number, damping: number, springLength: number, swayScale: number, gripScale: number): void {
    this.springStiffness = stiffness;
    this.springDamping = damping;
    this.rideOffset = (springLength - 0.85) * 0.72;
    this.swayScale = swayScale;
    this.gripScale = gripScale;
  }

  constructor(surface: WorldSurface) {
    this.surface = surface;
    this.state = createInitialVehicleState(-26, surface.getSurfaceHeight(-26, 28) + 0.22, 28);
  }

  public reset(): void {
    const s = this.state;
    s.x = -26;
    s.z = 28;
    s.y = this.surface.getSurfaceHeight(s.x, s.z) + 0.22;
    s.vx = 0;
    s.vy = 0;
    s.vz = 0;
    s.yaw = 2.35;
    s.pitch = 0;
    s.roll = 0;
    s.angularVelY = 0;
    s.mudLevel = 0;
    s.wetness = 0;
    this.pitchVel = 0;
    this.rollVel = 0;
  }

  public cycleDriveMode(): DriveMode {
    const modes: DriveMode[] = ['2H', '4H', '4L'];
    const idx = (modes.indexOf(this.state.driveMode) + 1) % modes.length;
    this.state.driveMode = modes[idx];
    return this.state.driveMode;
  }

  public step(dt: number, input: InputSnapshot): void {
    const s = this.state;
    const sinY = Math.sin(s.yaw);
    const cosY = Math.cos(s.yaw);

    // Multi-ray circular tire sweep under all 4 wheels so tires climb rocks smoothly
    let avgContactGround = 0;
    let avgHubY = 0;
    let totalResistance = 0;
    let anyWater = false;

    const wheelReqHubs: number[] = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const w = s.wheels[i];
      w.worldX = s.x + w.localX * cosY + w.localZ * sinY;
      w.worldZ = s.z - w.localX * sinY + w.localZ * cosY;

      const steerSin = Math.sin(s.yaw + w.steerAngle);
      const steerCos = Math.cos(s.yaw + w.steerAngle);
      const contact = sampleWheelContact(this.surface, w.worldX, w.worldZ, steerSin, steerCos, this.wheelScale);

      w.worldY = contact.contactGroundY;
      wheelReqHubs[i] = contact.requiredHubY;
      w.inWater = contact.contactGroundY < WATER_LEVEL - 0.1;
      if (w.inWater) anyWater = true;

      avgContactGround += contact.contactGroundY;
      avgHubY += contact.requiredHubY;
      totalResistance += contact.climbResistance;
    }
    avgContactGround /= 4;
    avgHubY /= 4;

    // Soft coilover chassis vertical spring-damper riding on the average tire hub height
    const targetY = avgHubY - NEUTRAL_HUB_Y + this.rideOffset;
    const yError = targetY - s.y;
    s.vy += (yError * this.springStiffness - s.vy * this.springDamping) * dt;
    s.y += s.vy * dt;
    if (s.y < avgContactGround - 0.05) {
      s.y = avgContactGround - 0.05;
      s.vy = Math.max(s.vy, 0);
    }

    // Spring-damped pitch & roll NOW driven directly by the F3 stiffness, damping, and sway sliders!
    const frontH = (wheelReqHubs[0] + wheelReqHubs[1]) * 0.5;
    const rearH = (wheelReqHubs[2] + wheelReqHubs[3]) * 0.5;
    const leftH = (wheelReqHubs[0] + wheelReqHubs[2]) * 0.5;
    const rightH = (wheelReqHubs[1] + wheelReqHubs[3]) * 0.5;

    const wheelbase = Math.max(1.8, s.wheels[0].localZ - s.wheels[2].localZ);
    const trackWidth = Math.max(1.4, s.wheels[0].localX - s.wheels[1].localX);
    const targetPitch = clamp(Math.atan2(rearH - frontH, wheelbase) - input.throttle * 0.06 * this.swayScale, -0.86, 0.86);
    const targetRoll = clamp(Math.atan2(leftH - rightH, trackWidth) + s.angularVelY * 0.055 * this.swayScale, -0.82, 0.82);

    const rotStiff = this.springStiffness * 1.45;
    const rotDamp = this.springDamping * 1.15;
    this.pitchVel += ((targetPitch - s.pitch) * rotStiff - this.pitchVel * rotDamp) * dt;
    this.rollVel += ((targetRoll - s.roll) * (rotStiff * 0.85) - this.rollVel * rotDamp) * dt;
    s.pitch += this.pitchVel * dt;
    s.roll += this.rollVel * dt;

    // True terrain slope normal under the Jeep (prevents Spider-Man climbing on sheer cliffs!)
    const gNorm = { x: 0, y: 1, z: 0 };
    this.surface.terrain.getNormal(s.x, s.z, gNorm);
    const slopeSin = Math.hypot(gNorm.x, gNorm.z);
    const slopeAngle = Math.asin(clamp(slopeSin, 0, 1));
    // Steep banks lose tire traction progressively (riverbanks exit smoothly, sheer 52+ deg cliffs still slide)
    const maxClimbAngle = s.driveMode === '4L' ? 0.98 : s.driveMode === '4H' ? 0.88 : 0.76;
    const slopeTraction = clamp(1 - Math.max(0, (slopeAngle - 0.52) / Math.max(0.18, maxClimbAngle - 0.52)), 0.22, 1);

    // Drive dynamics by gear mode (4L conquers rock-climb resistance & steeper trails)
    const tuning = DRIVE_TUNING[s.driveMode];
    const grip = tuning.grip * this.gripScale * slopeTraction;

    let fwd = s.vx * sinY + s.vz * cosY;
    let lat = s.vx * cosY - s.vz * sinY;

    const isBrakingHard = input.handbrake || s.parkingBrake;
    const brakeHolds = isBrakingHard && slopeAngle < 0.62;
    // True 3D downhill gravity (pulls both forward/backward AND sideways across steep banks!)
    const gAccelX = gNorm.x * 7.6;
    const gAccelZ = gNorm.z * 7.6;
    const slopeFwd = brakeHolds ? 0 : gAccelX * sinY + gAccelZ * cosY;
    const slopeLat = brakeHolds ? 0 : gAccelX * cosY - gAccelZ * sinY;

    const rockDrag = (totalResistance * 1.35) / Math.max(0.35, grip);
    const driveInput = isBrakingHard ? 0 : input.throttle;
    // Extra downhill slide resistance when braking lightly on extreme cliffs
    const slipScale = brakeHolds ? 0 : slopeAngle > maxClimbAngle ? 1.55 : 1.0;

    // Only apply rock drag against actual motion (fixes getting permanently trapped on boulders!)
    const dragSign = Math.abs(fwd) > 0.08 ? Math.sign(fwd) : 0;
    const dragFactor = Math.abs(driveInput) > 0.1 ? 0.35 : 1.0;
    fwd += (driveInput * tuning.accel * grip + slopeFwd * slipScale - dragSign * rockDrag * dragFactor) * dt;
    lat += slopeLat * slipScale * dt;
    fwd = clamp(fwd, -tuning.maxSpeed * 0.5, tuning.maxSpeed);

    const drag = (isBrakingHard ? 10.5 : 1.1) + (anyWater ? 0.65 : 0);
    fwd *= Math.exp(-drag * dt);
    lat *= Math.exp(-(6.8 * Math.max(0.25, grip)) * dt);
    if (brakeHolds && Math.abs(fwd) < 0.25) fwd = 0;
    if (brakeHolds && Math.abs(lat) < 0.15) lat = 0;

    const steerTarget = input.steer * 0.54;
    const speedFactor = clamp(Math.abs(fwd) / 4.0, 0, 1);
    const turnDir = fwd >= -0.05 ? 1 : -1;
    s.angularVelY = lerp(s.angularVelY, steerTarget * 2.55 * speedFactor * turnDir, clamp(dt * 8.5, 0, 1));
    s.yaw += s.angularVelY * dt;

    const nSin = Math.sin(s.yaw);
    const nCos = Math.cos(s.yaw);
    s.vx = fwd * nSin + lat * nCos;
    s.vz = fwd * nCos - lat * nSin;

    let nextX = s.x + s.vx * dt;
    let nextZ = s.z + s.vz * dt;

    // Solid tree trunk pushback (slides cleanly around trunks)
    const col = this.surface.resolveTrunkCollision(nextX, nextZ, 1.12);
    if (col.hit) {
      nextX = col.x;
      nextZ = col.z;
      const vn = s.vx * col.nx + s.vz * col.nz;
      if (vn < 0) {
        s.vx -= col.nx * vn * 1.15;
        s.vz -= col.nz * vn * 1.15;
      }
      s.vx *= 0.85;
      s.vz *= 0.85;
    }
    s.x = nextX;
    s.z = nextZ;

    // Exact YXZ wheel-corner vertical height matching truckModel.root (zero slope drift or floating!)
    const sinP = Math.sin(s.pitch);
    const cosP = Math.cos(s.pitch);
    const sinR = Math.sin(s.roll);
    for (let i = 0; i < 4; i++) {
      const w = s.wheels[i];
      // For YXZ Euler applied to (localX, 0, localZ): y = -localZ * sinP + localX * sinR * cosP
      const baseCornerWorldY = s.y - w.localZ * sinP + w.localX * sinR * cosP;
      const desiredHubWorldY = wheelReqHubs[i];
      const rawHubY = desiredHubWorldY - baseCornerWorldY;
      const clampedHubY = clamp(rawHubY, MIN_HUB_Y, MAX_HUB_Y);
      w.hubOffsetY = lerp(w.hubOffsetY, clampedHubY, clamp(dt * 28, 0, 1));
      w.grounded = rawHubY >= MIN_HUB_Y - 0.14;
      w.compression = clamp((w.hubOffsetY - MIN_HUB_Y) / (MAX_HUB_Y - MIN_HUB_Y), 0, 1);
      w.steerAngle = i < 2 ? lerp(w.steerAngle, steerTarget, dt * 10) : 0;
      w.spinAngle += (fwd / (WHEEL_RADIUS * this.wheelScale)) * dt;
      w.slip = clamp(Math.abs(driveInput) * (w.inWater ? 0.45 : 0.25) / grip, 0, 1);
    }

    s.forwardSpeed = fwd;
    s.speedMs = Math.hypot(s.vx, s.vz);
    s.intentReverse = !input.handbrake && input.throttle < -0.1;
    s.reversing = fwd < -0.25;
    s.braking = input.braking || s.parkingBrake;
    s.rpm = lerp(s.rpm, clamp(850 + Math.abs(fwd) * 290 * tuning.gearRatio + Math.abs(driveInput) * 600, 850, 5600), dt * 6);

    // Whip antenna inertia
    const targetAntP = clamp(-input.throttle * 0.22 - s.pitch * 0.45, -0.5, 0.5);
    const targetAntR = clamp(s.angularVelY * 0.14 - s.roll * 0.4, -0.5, 0.5);
    s.antennaVelP += ((targetAntP - s.antennaPitch) * 38 - s.antennaVelP * 4.2) * dt;
    s.antennaVelR += ((targetAntR - s.antennaRoll) * 38 - s.antennaVelR * 4.2) * dt;
    s.antennaPitch += s.antennaVelP * dt;
    s.antennaRoll += s.antennaVelR * dt;

    if (anyWater && s.speedMs > 0.5) {
      s.wetness = clamp(s.wetness + dt * 0.45, 0, 1);
      s.mudLevel = clamp(s.mudLevel - dt * 0.28, 0, 1);
    } else {
      s.wetness = clamp(s.wetness - dt * 0.04, 0, 1);
      if (s.speedMs > 1.2) s.mudLevel = clamp(s.mudLevel + dt * 0.014, 0, 0.92);
    }
  }
}
