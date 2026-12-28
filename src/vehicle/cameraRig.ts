import * as THREE from 'three';
import { clamp, lerp } from '../core/seed';
import type { CameraMode, VehicleState } from '../core/types';
import type { WorldSurface } from '../world/obstacles';
import { resolveCameraObstruction } from './cameraAvoid';

export class CameraRig {
  public mode: CameraMode = 'chase';
  private readonly currentPos = new THREE.Vector3(-18, 12, 38);
  private readonly currentLook = new THREE.Vector3(-26, 4.5, 28);
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly truckEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly localOff = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly desiredUp = new THREE.Vector3(0, 1, 0);
  private cinematicAngle = 0;

  // Click-and-drag manual orbit offsets (smoothly return to 0 while driving)
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private orbitYaw = 0;
  private orbitPitch = 0;
  private returnDelay = 0;
  private cabinZ = -1.02;
  private cabinY = 1.92;
  private cabinX = 0.08;

  constructor() {
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.closest('.debug-hud') || target.closest('button') || target.closest('input'))) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.returnDelay = 1.4;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.orbitYaw -= dx * 0.0065;
    this.orbitPitch = clamp(this.orbitPitch + dy * 0.0045, -0.35, 0.85);
    this.returnDelay = 1.4;
  };

  private onPointerUp = (): void => {
    this.dragging = false;
  };

  public cycleMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'rear3q', 'side', 'hood', 'backseat', 'cinematic'];
    this.mode = order[(order.indexOf(this.mode) + 1) % order.length];
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    return this.mode;
  }

  public snapTo(state: VehicleState): void {
    const sinY = Math.sin(state.yaw);
    const cosY = Math.cos(state.yaw);
    this.currentPos.set(state.x - sinY * 8.6, state.y + 4.0, state.z - cosY * 8.6);
    this.currentLook.set(state.x + sinY * 3.5, state.y + 1.35, state.z + cosY * 3.5);
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    state: VehicleState,
    surface: WorldSurface,
  ): void {
    const terrain = surface.terrain;
    // Gently snap manual orbit back to default camera angle while driving
    if (!this.dragging) {
      if (state.speedMs > 0.7) {
        this.returnDelay = Math.max(0, this.returnDelay - dt);
        if (this.returnDelay <= 0) {
          this.orbitYaw = lerp(this.orbitYaw, 0, clamp(dt * 1.45, 0, 1));
          this.orbitPitch = lerp(this.orbitPitch, 0, clamp(dt * 1.45, 0, 1));
        }
      }
    }

    const baseYaw = state.yaw + this.orbitYaw;
    const sinY = Math.sin(baseYaw);
    const cosY = Math.cos(baseYaw);
    const rawSin = Math.sin(state.yaw);
    const rawCos = Math.cos(state.yaw);
    const pitchLift = this.orbitPitch * 5.2;

    if (this.mode === 'hood' || this.mode === 'backseat') {
      const isHood = this.mode === 'hood';
      // Constrain manual head look inside the cabin so floating arm bases never show
      const clampedYaw = clamp(this.orbitYaw, isHood ? -0.52 : -0.75, isHood ? 0.52 : 0.75);
      const clampedPitch = clamp(this.orbitPitch, isHood ? -0.16 : -0.22, isHood ? 0.24 : 0.35);

      // Smooth camera offset in LOCAL Jeep space so reversing NEVER lags camera out over the hood!
      const revBack = !isHood && state.intentReverse ? 1 : 0;
      const targetX = isHood ? 0.38 : 0.08;
      const targetY = isHood ? 1.66 : 1.92 + revBack * 0.14;
      const targetZ = isHood ? 0.02 : -1.06 - revBack * 0.62;
      const localAlpha = 1 - Math.exp(-5.8 * dt);
      this.cabinX = lerp(this.cabinX, targetX, localAlpha);
      this.cabinY = lerp(this.cabinY, targetY, localAlpha);
      this.cabinZ = lerp(this.cabinZ, targetZ, localAlpha);

      // Compute exact world position directly from Jeep frame (zero longitudinal lag!)
      this.truckEuler.set(state.pitch, state.yaw, state.roll);
      this.localOff.set(this.cabinX, this.cabinY, this.cabinZ).applyEuler(this.truckEuler);
      this.currentPos.set(state.x + this.localOff.x, state.y + this.localOff.y, state.z + this.localOff.z);

      const turnPan = clamp(state.angularVelY * 0.12, -0.18, 0.18);
      this.localOff
        .set(
          (isHood ? 0.22 : 0.28) + Math.sin(clampedYaw + turnPan) * 10.0,
          (isHood ? 1.1 : 1.38) - clampedPitch * 4.5,
          isHood ? 8.5 : 8.0,
        )
        .applyEuler(this.truckEuler);
      this.desiredLook.set(state.x + this.localOff.x, state.y + this.localOff.y, state.z + this.localOff.z);

      // Calm exponential easing only on look & roll up-vector
      const lookAlpha = 1 - Math.exp(-9.0 * dt);
      const upAlpha = 1 - Math.exp(-6.5 * dt);
      this.desiredUp.set(0, 1, 0).applyEuler(this.truckEuler.set(state.pitch * 0.68, state.yaw, state.roll * 0.68)).normalize();
      camera.up.lerp(this.desiredUp, upAlpha).normalize();

      this.currentLook.lerp(this.desiredLook, lookAlpha);
      camera.fov = lerp(camera.fov, isHood ? 64 : revBack ? 74 : 66, 1 - Math.exp(-4.5 * dt));
    } else if (this.mode === 'rear3q') {
      camera.up.lerp(this.worldUp, clamp(dt * 8, 0, 1)).normalize();
      const leftX = cosY;
      const leftZ = -sinY;
      const cx = state.x - sinY * 6.4 + leftX * 4.8;
      const cz = state.z - cosY * 6.4 + leftZ * 4.8;
      const ground = terrain.getHeight(cx, cz);
      this.desiredPos.set(cx, Math.max(state.y + 3.0 + pitchLift, ground + 1.4), cz);
      resolveCameraObstruction(this.desiredPos, state.x, state.y + 1.4, state.z, surface);
      this.desiredLook.set(state.x + rawSin * 1.0, state.y + 1.15, state.z + rawCos * 1.0);
      this.currentPos.lerp(this.desiredPos, clamp(dt * (this.dragging ? 12 : 5.8), 0, 1));
      this.currentLook.lerp(this.desiredLook, clamp(dt * 8.0, 0, 1));
      camera.fov = lerp(camera.fov, 50, dt * 4);
    } else if (this.mode === 'side') {
      camera.up.lerp(this.worldUp, clamp(dt * 8, 0, 1)).normalize();
      const leftX = cosY;
      const leftZ = -sinY;
      const cx = state.x + leftX * 7.6;
      const cz = state.z + leftZ * 7.6;
      const ground = terrain.getHeight(cx, cz);
      this.desiredPos.set(cx, Math.max(state.y + 1.65 + pitchLift, ground + 1.15), cz);
      resolveCameraObstruction(this.desiredPos, state.x, state.y + 1.25, state.z, surface);
      this.desiredLook.set(state.x + rawSin * 0.4, state.y + 0.95, state.z + rawCos * 0.4);
      this.currentPos.lerp(this.desiredPos, clamp(dt * (this.dragging ? 12 : 6.5), 0, 1));
      this.currentLook.lerp(this.desiredLook, clamp(dt * 9.0, 0, 1));
      camera.fov = lerp(camera.fov, 48, dt * 4);
    } else if (this.mode === 'cinematic') {
      camera.up.lerp(this.worldUp, clamp(dt * 8, 0, 1)).normalize();
      this.cinematicAngle += dt * (this.dragging ? 0 : 0.24);
      const dist = 11.5;
      const cx = state.x + Math.sin(baseYaw + this.cinematicAngle) * dist;
      const cz = state.z + Math.cos(baseYaw + this.cinematicAngle) * dist;
      const ground = terrain.getHeight(cx, cz);
      this.desiredPos.set(cx, Math.max(state.y + 3.2 + pitchLift, ground + 2.0), cz);
      resolveCameraObstruction(this.desiredPos, state.x, state.y + 1.4, state.z, surface);
      this.desiredLook.set(state.x, state.y + 1.3, state.z);
      this.currentPos.lerp(this.desiredPos, clamp(dt * (this.dragging ? 10 : 3.2), 0, 1));
      this.currentLook.lerp(this.desiredLook, clamp(dt * 5.0, 0, 1));
      camera.fov = lerp(camera.fov, 46, dt * 4);
    } else {
      camera.up.lerp(this.worldUp, clamp(dt * 8, 0, 1)).normalize();
      const dist = 8.4 + clamp(state.speedMs * 0.14, 0, 1.8);
      const cx = state.x - sinY * dist;
      const cz = state.z - cosY * dist;
      const ground = terrain.getHeight(cx, cz);
      this.desiredPos.set(cx, Math.max(state.y + 3.7 + pitchLift, ground + 1.45), cz);
      resolveCameraObstruction(this.desiredPos, state.x, state.y + 1.45, state.z, surface);
      const lookWeight = 1 - clamp(Math.abs(this.orbitYaw) * 0.7, 0, 1);
      this.desiredLook.set(state.x + rawSin * 3.6 * lookWeight, state.y + 1.3, state.z + rawCos * 3.6 * lookWeight);
      this.currentPos.lerp(this.desiredPos, clamp(dt * (this.dragging ? 12 : 5.5), 0, 1));
      this.currentLook.lerp(this.desiredLook, clamp(dt * 8.0, 0, 1));
      camera.fov = lerp(camera.fov, 54 + clamp(state.speedMs * 0.45, 0, 6), dt * 4);
    }

    camera.updateProjectionMatrix();
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }
}
