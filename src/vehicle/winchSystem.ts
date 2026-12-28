import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { VehicleState } from '../core/types';
import type { WorldSurface } from '../world/obstacles';

const MAX_WINCH_RANGE = 36;
const DEFAULT_GROUND_RANGE = 24;
const RELEASE_DIST = 3.4;
const FLIGHT_DURATION = 0.28;
const RETRACT_SPEED_MS = 6.5; // Realistic steady steel-cable reel speed (longer line takes longer to wind back)
const ROPE_SEGMENTS = 14;

export class WinchSystem {
  public readonly group = new THREE.Group();
  public active = false;
  private shooting = false;
  private retracting = false;
  private flightT = 0;
  private readonly anchor = new THREE.Vector3();
  private readonly bumper = new THREE.Vector3();
  private readonly ropePositions = new Float32Array((ROPE_SEGMENTS + 1) * 3);
  private readonly ropeGeo: THREE.BufferGeometry;
  private readonly ropeLine: THREE.Line;
  private readonly hookMesh: THREE.Group;

  constructor() {
    this.ropeGeo = new THREE.BufferGeometry();
    this.ropeGeo.setAttribute('position', new THREE.BufferAttribute(this.ropePositions, 3));
    const ropeMat = new THREE.LineBasicMaterial({ color: '#d8dee4', linewidth: 2 });
    this.ropeLine = new THREE.Line(this.ropeGeo, ropeMat);
    this.ropeLine.frustumCulled = false;

    // Bright orange/steel grappling hook so the anchor point pops clearly
    this.hookMesh = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 0.42, 6),
      new THREE.MeshStandardMaterial({ color: '#f08c28', metalness: 0.45, roughness: 0.4 }),
    );
    body.rotation.x = Math.PI * 0.5;
    this.hookMesh.add(body);
    const prongMat = new THREE.MeshStandardMaterial({ color: '#b4bcc4', metalness: 0.78, roughness: 0.3 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 5), prongMat);
      prong.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, -0.14);
      prong.rotation.z = -a + Math.PI * 0.5;
      prong.rotation.x = 0.55;
      this.hookMesh.add(prong);
    }

    this.group.add(this.ropeLine, this.hookMesh);
    this.group.visible = false;

    // Swap in the sculpted Blender grappling hook GLB seamlessly once loaded
    new GLTFLoader()
      .loadAsync('/models/winch_hook.glb?v=1')
      .then((gltf) => {
        this.hookMesh.clear();
        const model = gltf.scene;
        model.scale.setScalar(0.55);
        this.hookMesh.add(model);
      })
      .catch(() => {
        // Keep lightweight procedural fallback if GLB is unavailable
      });
  }

  public toggle(state: VehicleState, surface: WorldSurface): boolean {
    if (this.active && !this.retracting) {
      this.startRetract();
      return false;
    }
    if (this.retracting) return false;
    this.fire(state, surface);
    return this.active;
  }

  public startRetract(): void {
    this.shooting = false;
    this.retracting = true;
  }

  public release(): void {
    this.active = false;
    this.shooting = false;
    this.retracting = false;
    this.flightT = 0;
    this.group.visible = false;
  }

  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  private updateBumper(state: VehicleState): void {
    // Exact YXZ chassis rotation matching truckModel.root so the cable connects flush to the bumper
    this.tmpEuler.set(state.pitch, state.yaw, state.roll, 'YXZ');
    this.bumper.set(0, 0.72, 1.98).applyEuler(this.tmpEuler);
    this.bumper.x += state.x;
    this.bumper.y += state.y;
    this.bumper.z += state.z;
  }

  private fire(state: VehicleState, surface: WorldSurface): void {
    this.updateBumper(state);
    const fwdX = Math.sin(state.yaw);
    const fwdZ = Math.cos(state.yaw);

    // 1) Look for the best tree trunk or boulder inside a generous forward cone (6m..36m)
    let bestScore = Infinity;
    let found = false;
    const target = new THREE.Vector3();

    const tryCandidate = (cx: number, cz: number, cy: number): void => {
      const dx = cx - this.bumper.x;
      const dz = cz - this.bumper.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 6.0 || dist > MAX_WINCH_RANGE) return;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      if (dot < 0.68) return; // ~47 deg cone ahead of the nose
      const score = dist * (1.35 - dot);
      if (score < bestScore) {
        bestScore = score;
        target.set(cx, cy, cz);
        found = true;
      }
    };

    for (let i = 0; i < surface.trunks.length; i++) {
      const t = surface.trunks[i];
      tryCandidate(t.x, t.z, surface.terrain.getHeight(t.x, t.z) + 1.0);
    }
    for (let i = 0; i < surface.rocks.length; i++) {
      const r = surface.rocks[i];
      tryCandidate(r.x, r.z, r.baseY + r.height * 0.65);
    }

    // 2) Fallback: fire the hook straight into the riverbank/ground ahead so you are NEVER stuck!
    if (!found) {
      const gx = this.bumper.x + fwdX * DEFAULT_GROUND_RANGE;
      const gz = this.bumper.z + fwdZ * DEFAULT_GROUND_RANGE;
      target.set(gx, surface.getSurfaceHeight(gx, gz) + 0.18, gz);
    }

    this.anchor.copy(target);
    this.active = true;
    this.shooting = true;
    this.flightT = 0;
    this.group.visible = true;
  }

  public step(dt: number, state: VehicleState, surface: WorldSurface, throttle: number): void {
    if (!this.active) return;
    this.updateBumper(state);

    if (this.retracting) {
      // Realistic constant-speed steel cable retraction (proportional to line length!)
      const lineDist = Math.max(1.5, this.bumper.distanceTo(this.anchor));
      const rate = RETRACT_SPEED_MS / lineDist;
      this.flightT = Math.max(0, this.flightT - dt * rate);
      if (this.flightT <= 0.001) {
        this.release();
        return;
      }
    } else if (this.shooting) {
      this.flightT = Math.min(1, this.flightT + dt / FLIGHT_DURATION);
      if (this.flightT >= 1) this.shooting = false;
    } else {
      const dx = this.anchor.x - this.bumper.x;
      const dz = this.anchor.z - this.bumper.z;
      const dist = Math.hypot(dx, dz);

      // Auto-disengage once fully reeled in
      if (dist <= RELEASE_DIST) {
        this.release();
        return;
      }

      const inv = 1 / Math.max(0.01, dist);
      const dirX = dx * inv;
      const dirZ = dz * inv;
      const alongSpeed = state.vx * dirX + state.vz * dirZ;

      if (throttle > 0.05 && !state.parkingBrake) {
        // Manual throttle-driven winch winding: overpowers steep riverbanks at a weighty ~2.8 m/s crawl!
        const targetSpeed = 2.8 * throttle;
        if (alongSpeed < targetSpeed) {
          const pull = 16.5 * throttle;
          state.vx += dirX * pull * dt;
          state.vz += dirZ * pull * dt;
        }
        // Gently weather-vane the front nose toward the winch line
        const desiredYaw = Math.atan2(dirX, dirZ);
        let diff = desiredYaw - state.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        state.yaw += diff * Math.min(1, dt * 0.85);
      } else if (throttle >= -0.05 && alongSpeed < 0) {
        // Ratchet hold! Cable stays taut and stops the Jeep from sliding backward when off throttle
        state.vx -= dirX * alongSpeed;
        state.vz -= dirZ * alongSpeed;
      }
    }

    // Update rope curve & hook mesh position (clamp every segment above ground so cable NEVER clips!)
    const arcLift = this.shooting ? Math.sin(this.flightT * Math.PI) * 1.8 : 0;
    const tipX = THREE.MathUtils.lerp(this.bumper.x, this.anchor.x, this.flightT);
    const tipZ = THREE.MathUtils.lerp(this.bumper.z, this.anchor.z, this.flightT);
    let tipY = THREE.MathUtils.lerp(this.bumper.y, this.anchor.y, this.flightT) + arcLift;
    if (this.retracting) {
      // Drag the heavy hook along the ground/mud as it reels back, lifting cleanly into the bumper at the end
      const groundY = surface.getSurfaceHeight(tipX, tipZ) + 0.14;
      const bumperLift = 1 - Math.min(1, Math.hypot(tipX - this.bumper.x, tipZ - this.bumper.z) / 2.6);
      tipY = THREE.MathUtils.lerp(groundY, this.bumper.y, bumperLift * bumperLift);
    }
    this.hookMesh.position.set(tipX, tipY, tipZ);
    this.hookMesh.lookAt(this.anchor.x, this.anchor.y, this.anchor.z);

    const sag = this.shooting ? 0.55 : this.retracting ? 0.18 * this.flightT : 0.14;
    for (let i = 0; i <= ROPE_SEGMENTS; i++) {
      const t = i / ROPE_SEGMENTS;
      const px = THREE.MathUtils.lerp(this.bumper.x, tipX, t);
      const pz = THREE.MathUtils.lerp(this.bumper.z, tipZ, t);
      let py = THREE.MathUtils.lerp(this.bumper.y, tipY, t) - Math.sin(t * Math.PI) * sag;
      const floorY = surface.getSurfaceHeight(px, pz) + 0.14;
      if (py < floorY) py = floorY;
      this.ropePositions[i * 3] = px;
      this.ropePositions[i * 3 + 1] = py;
      this.ropePositions[i * 3 + 2] = pz;
    }
    (this.ropeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
