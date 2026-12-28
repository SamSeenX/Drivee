export type DriveMode = '2H' | '4H' | '4L';

export type CameraMode = 'chase' | 'rear3q' | 'side' | 'hood' | 'backseat' | 'cinematic';

export type BiomeId = 'forest' | 'meadow' | 'riverbank' | 'pine_slope' | 'autumn' | 'alpine' | 'blossom';

export interface WheelState {
  id: 'FL' | 'FR' | 'RL' | 'RR';
  localX: number;
  localZ: number;
  compression: number;
  hubOffsetY: number;
  grounded: boolean;
  slip: number;
  spinAngle: number;
  steerAngle: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  inWater: boolean;
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  angularVelY: number;
  speedMs: number;
  forwardSpeed: number;
  rpm: number;
  driveMode: DriveMode;
  reversing: boolean;
  intentReverse: boolean;
  headlightsOn: boolean;
  braking: boolean;
  parkingBrake: boolean;
  antennaPitch: number;
  antennaRoll: number;
  antennaVelP: number;
  antennaVelR: number;
  mudLevel: number;
  wetness: number;
  wheels: [WheelState, WheelState, WheelState, WheelState];
}

export interface TerrainSample {
  height: number;
  riverFactor: number;
  waterHeight: number;
  slope: number;
  biome: BiomeId;
  treeDensity: number;
}

export interface DebugTelemetry {
  fps: number;
  avgFps: number;
  low1Fps: number;
  updateMs: number;
  renderMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  dpr: number;
  seed: string;
  biome: BiomeId;
  grassCount: number;
  particleCount: number;
  carTriangles: number;
  carModelLabel: string;
  timeOfDay: number;
  vehicle: VehicleState;
}
