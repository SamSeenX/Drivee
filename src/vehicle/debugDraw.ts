import * as THREE from 'three';
import type { VehicleState } from '../core/types';
import type { WorldSurface } from '../world/obstacles';
import { WHEEL_RADIUS } from './vehicleConfig';
import { RADIAL_ANGLES } from './wheelContact';

const MAX_SEGS = 520;

export class PhysicsDebugDraw {
  public readonly group = new THREE.Group();
  public enabled = false;
  private readonly positions = new Float32Array(MAX_SEGS * 6);
  private readonly colors = new Float32Array(MAX_SEGS * 6);
  private readonly geo: THREE.BufferGeometry;
  private readonly lines: THREE.LineSegments;
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly vA = new THREE.Vector3();
  private readonly vB = new THREE.Vector3();
  private segIdx = 0;

  constructor() {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.92 });
    this.lines = new THREE.LineSegments(this.geo, mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 999;
    this.group.add(this.lines);
    this.group.visible = false;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    this.group.visible = on;
  }

  private pushSeg(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, g: number, b: number): void {
    if (this.segIdx >= MAX_SEGS) return;
    const o = this.segIdx * 6;
    this.positions[o] = ax; this.positions[o + 1] = ay; this.positions[o + 2] = az;
    this.positions[o + 3] = bx; this.positions[o + 4] = by; this.positions[o + 5] = bz;
    this.colors[o] = r; this.colors[o + 1] = g; this.colors[o + 2] = b;
    this.colors[o + 3] = r; this.colors[o + 4] = g; this.colors[o + 5] = b;
    this.segIdx++;
  }

  private drawRing(cx: number, cy: number, cz: number, radius: number, segs: number, r: number, g: number, b: number): void {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      this.pushSeg(
        cx + Math.cos(a0) * radius, cy, cz + Math.sin(a0) * radius,
        cx + Math.cos(a1) * radius, cy, cz + Math.sin(a1) * radius,
        r, g, b,
      );
    }
  }

  public update(state: VehicleState, surface: WorldSurface, wheelScale: number): void {
    if (!this.enabled) return;
    this.segIdx = 0;

    // 1) Cyan chassis oriented bounding box
    this.tmpEuler.set(state.pitch, state.yaw, state.roll, 'YXZ');
    const corners: Array<[number, number, number]> = [
      [-1.02, 0.48, -2.0], [1.02, 0.48, -2.0], [1.02, 0.48, 2.02], [-1.02, 0.48, 2.02],
      [-1.02, 1.92, -2.0], [1.02, 1.92, -2.0], [1.02, 1.92, 2.02], [-1.02, 1.92, 2.02],
    ];
    const wc = corners.map(([lx, ly, lz]) => {
      this.vA.set(lx, ly, lz).applyEuler(this.tmpEuler);
      return [state.x + this.vA.x, state.y + this.vA.y, state.z + this.vA.z] as [number, number, number];
    });
    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [i, j] of edges) {
      this.pushSeg(wc[i][0], wc[i][1], wc[i][2], wc[j][0], wc[j][1], wc[j][2], 0.1, 0.95, 1.0);
    }

    // 2) Yellow/green radial wheel raycast spokes from each axle center
    const r = WHEEL_RADIUS * wheelScale;
    for (let wi = 0; wi < 4; wi++) {
      const w = state.wheels[wi];
      this.vB.set(w.localX, w.hubOffsetY, w.localZ).applyEuler(this.tmpEuler);
      const hx = state.x + this.vB.x;
      const hy = state.y + this.vB.y;
      const hz = state.z + this.vB.z;
      const sYaw = Math.sin(state.yaw + w.steerAngle);
      const cYaw = Math.cos(state.yaw + w.steerAngle);

      for (let i = 0; i < RADIAL_ANGLES.length; i++) {
        const a = RADIAL_ANGLES[i];
        const sx = hx + sYaw * (Math.sin(a) * r);
        const sz = hz + cYaw * (Math.sin(a) * r);
        const gy = surface.getSurfaceHeight(sx, sz);
        const hit = gy >= hy - Math.cos(a) * r - 0.06;
        this.pushSeg(hx, hy, hz, sx, gy, sz, hit ? 1.0 : 0.2, hit ? 0.25 : 0.95, hit ? 0.2 : 0.35);
      }
      // Small wheel-center vertical marker
      this.pushSeg(hx, hy - 0.12, hz, hx, hy + 0.12, hz, 1.0, 0.92, 0.2);
    }

    // 3) Nearby tree trunk collider rings (orange)
    for (let i = 0; i < surface.trunks.length; i++) {
      const t = surface.trunks[i];
      if (Math.hypot(t.x - state.x, t.z - state.z) > 28) continue;
      const y = surface.terrain.getHeight(t.x, t.z) + 0.6;
      this.drawRing(t.x, y, t.z, t.radius, 12, 1.0, 0.55, 0.12);
    }

    // 4) Nearby climbable boulder collider rings (magenta)
    for (let i = 0; i < surface.rocks.length; i++) {
      const rk = surface.rocks[i];
      if (Math.hypot(rk.x - state.x, rk.z - state.z) > 28) continue;
      this.drawRing(rk.x, rk.baseY + rk.height * 0.45, rk.z, rk.radius * 1.12, 12, 0.95, 0.28, 0.95);
    }

    this.geo.setDrawRange(0, this.segIdx * 2);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}
