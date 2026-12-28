import type { DriveMode, VehicleState, WheelState } from '../core/types';

export const WHEEL_RADIUS = 0.54;
export const REST_LENGTH = 0.85;
export const SUSP_STIFFNESS = 14.5;
export const SUSP_DAMPING = 3.8;
export const NEUTRAL_HUB_Y = 0.34;
export const MIN_HUB_Y = -0.18;
export const MAX_HUB_Y = 0.56;

export const DRIVE_TUNING: Record<DriveMode, { accel: number; maxSpeed: number; grip: number; gearRatio: number }> = {
  '2H': { accel: 9.2, maxSpeed: 16.5, grip: 0.78, gearRatio: 0.9 },
  '4H': { accel: 11.4, maxSpeed: 14.5, grip: 1.0, gearRatio: 1.15 },
  '4L': { accel: 9.6, maxSpeed: 7.5, grip: 1.28, gearRatio: 1.9 },
};

export function makeWheel(id: WheelState['id'], lx: number, lz: number): WheelState {
  return {
    id,
    localX: lx,
    localZ: lz,
    compression: 0.45,
    hubOffsetY: NEUTRAL_HUB_Y,
    grounded: true,
    slip: 0,
    spinAngle: 0,
    steerAngle: 0,
    worldX: 0,
    worldY: 0,
    worldZ: 0,
    inWater: false,
  };
}

export function createInitialVehicleState(spawnX: number, spawnY: number, spawnZ: number): VehicleState {
  return {
    x: spawnX,
    y: spawnY,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 2.35,
    pitch: 0,
    roll: 0,
    angularVelY: 0,
    speedMs: 0,
    forwardSpeed: 0,
    rpm: 900,
    driveMode: '4H',
    reversing: false,
    intentReverse: false,
    headlightsOn: false,
    braking: false,
    parkingBrake: false,
    antennaPitch: 0,
    antennaRoll: 0,
    antennaVelP: 0,
    antennaVelR: 0,
    mudLevel: 0.08,
    wetness: 0,
    wheels: [
      makeWheel('FL', 0.96, 1.38),
      makeWheel('FR', -0.96, 1.38),
      makeWheel('RL', 0.96, -1.28),
      makeWheel('RR', -0.96, -1.28),
    ],
  };
}
