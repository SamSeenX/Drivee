import type { CarModelId } from '../core/debugPrefs';

export interface VehicleProfile {
  label: string;
  paintHex: string;
  trackX: number;
  frontZ: number;
  rearZ: number;
  wheelScale: number;
  springLength: number;
  stiffness: number;
  damping: number;
  sway: number;
  grip: number;
  isOpenTop: boolean;
}

export const VEHICLE_PROFILES: Record<CarModelId, VehicleProfile> = {
  wrangler: {
    label: 'Wrangler GLB',
    paintHex: '#cf3e32',
    trackX: 0.98,
    frontZ: 1.34,
    rearZ: -1.24,
    wheelScale: 1.0,
    springLength: 0.85,
    stiffness: 14.5,
    damping: 3.8,
    sway: 1.05,
    grip: 1.0,
    isOpenTop: true,
  },
  cherokee: {
    label: 'Cherokee GLB',
    paintHex: '#2b998b',
    trackX: 0.99,
    frontZ: 1.36,
    rearZ: -1.26,
    wheelScale: 1.04,
    springLength: 0.98,
    stiffness: 12.5,
    damping: 3.3,
    sway: 1.25,
    grip: 1.08,
    isOpenTop: false,
  },
  wagoneer: {
    label: 'Wagoneer GLB',
    paintHex: '#4c4e4c',
    trackX: 0.98,
    frontZ: 1.44,
    rearZ: -1.36,
    wheelScale: 0.84,
    springLength: 0.44,
    stiffness: 19.0,
    damping: 5.0,
    sway: 0.78,
    grip: 0.96,
    isOpenTop: false,
  },
  lc250: {
    label: 'Land Cruiser 250',
    paintHex: '#3f76d2',
    trackX: 1.02,
    frontZ: 1.42,
    rearZ: -1.36,
    wheelScale: 1.02,
    springLength: 0.9,
    stiffness: 18.5,
    damping: 5.2,
    sway: 0.88,
    grip: 1.12,
    isOpenTop: false,
  },
  lc70: {
    label: 'Land Cruiser 70',
    paintHex: '#c2ba8f',
    trackX: 1.0,
    frontZ: 1.4,
    rearZ: -1.32,
    wheelScale: 1.1,
    springLength: 1.04,
    stiffness: 15.5,
    damping: 4.2,
    sway: 1.1,
    grip: 1.16,
    isOpenTop: false,
  },
  box: {
    label: 'Procedural Box',
    paintHex: '#cf3e32',
    trackX: 0.96,
    frontZ: 1.38,
    rearZ: -1.28,
    wheelScale: 1.0,
    springLength: 0.85,
    stiffness: 14.5,
    damping: 3.8,
    sway: 1.0,
    grip: 1.0,
    isOpenTop: true,
  },
};
