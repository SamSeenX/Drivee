import * as THREE from 'three';
import { mulberry32 } from '../core/seed';
import type { WorldSurface } from './obstacles';
import type { WearMap } from './wearMap';
import { makeTuftGeometry } from './grassGeo';
import { createGrassVertexShader, GRASS_FRAGMENT_SHADER } from '../shaders/grassShader';

const FAR_SPAN = 180;
const FAR_COUNT = 3800;
const TALL_SPAN = 112;
const TALL_COUNT = 6000;
const SHORT_SPAN = 64;
const SHORT_COUNT = 8500;

interface GrassLayer {
  mesh: THREE.InstancedMesh;
  span: number;
  forwardShift: number;
  count: number;
  offsets: Float32Array;
  offsetAttr: THREE.InstancedBufferAttribute;
  uniforms: {
    uTime: { value: number };
    uFocus: { value: THREE.Vector2 };
    uCamPosXZ: { value: THREE.Vector2 };
    uCamFwdXZ: { value: THREE.Vector2 };
    uTruckPos: { value: THREE.Vector3 };
    uTruckFwd: { value: THREE.Vector2 };
    uWearTex: { value: THREE.Texture };
    uWearOrigin: { value: THREE.Vector2 };
    uWearSpan: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uLightLevel: { value: number };
  };
}

export class GrassField {
  public readonly group = new THREE.Group();
  public readonly count = FAR_COUNT + TALL_COUNT + SHORT_COUNT;
  private readonly surface: WorldSurface;
  private readonly layers: GrassLayer[] = [];
  private lastSnapX = 9999;
  private lastSnapZ = 9999;
  private lastCfX = 0;
  private lastCfZ = 1;

  constructor(surface: WorldSurface, wearMap: WearMap) {
    this.surface = surface;
    const far = this.createLayer(FAR_SPAN, FAR_COUNT, 58, 1.25, 2.35, 0x1a9c5b21, wearMap);
    const tall = this.createLayer(TALL_SPAN, TALL_COUNT, 36, 1.12, 1.32, 0x45d9f3b, wearMap);
    const short = this.createLayer(SHORT_SPAN, SHORT_COUNT, 20, 0.92, 1.18, 0x7f4a7c13, wearMap);
    this.layers.push(far, tall, short);
    this.group.add(far.mesh, tall.mesh, short.mesh);
  }

  private createLayer(
    span: number,
    count: number,
    forwardShift: number,
    heightScale: number,
    widthScale: number,
    seedXor: number,
    wearMap: WearMap,
  ): GrassLayer {
    const geo = makeTuftGeometry(heightScale, widthScale);
    const uniforms = {
      uTime: { value: 0 },
      uFocus: { value: new THREE.Vector2(-26, 28) },
      uCamPosXZ: { value: new THREE.Vector2(-26, 28) },
      uCamFwdXZ: { value: new THREE.Vector2(0, 1) },
      uTruckPos: { value: new THREE.Vector3(-26, 4, 28) },
      uTruckFwd: { value: new THREE.Vector2(0, 1) },
      uWearTex: { value: wearMap.texture },
      uWearOrigin: { value: wearMap.origin },
      uWearSpan: { value: wearMap.worldSpan },
      uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
      uFogColor: { value: new THREE.Color('#cfe2df') },
      uFogDensity: { value: 0.0044 },
      uLightLevel: { value: 1.0 },
    };

    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms,
      vertexShader: createGrassVertexShader(span),
      fragmentShader: GRASS_FRAGMENT_SHADER,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;

    const offsets = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const rots = new Float32Array(count);
    const rng = mulberry32(this.surface.terrain.seedNum ^ seedXor);

    for (let i = 0; i < count; i++) {
      const ox = (rng() - 0.5) * span;
      const oz = (rng() - 0.5) * span;
      offsets[i * 3] = ox;
      offsets[i * 3 + 1] = -40;
      offsets[i * 3 + 2] = oz;
      scales[i] = 0.78 + rng() * 0.68;
      rots[i] = rng() * Math.PI * 2;
    }

    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
    geo.setAttribute('aRot', new THREE.InstancedBufferAttribute(rots, 1));

    return {
      mesh,
      span,
      forwardShift,
      count,
      offsets,
      offsetAttr: geo.getAttribute('aOffset') as THREE.InstancedBufferAttribute,
      uniforms,
    };
  }

  public update(
    elapsed: number,
    focusX: number,
    focusY: number,
    focusZ: number,
    yaw: number,
    camPos: THREE.Vector3,
    camDir: THREE.Vector3,
    sunDir: THREE.Vector3,
    fogColor: THREE.Color,
    fogDensity: number,
    lightLevel: number,
  ): void {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const cdLen = Math.hypot(camDir.x, camDir.z) || 1;
    const cfX = camDir.x / cdLen;
    const cfZ = camDir.z / cdLen;

    const camTurned = cfX * this.lastCfX + cfZ * this.lastCfZ < 0.992;
    const carMoved = Math.hypot(focusX - this.lastSnapX, focusZ - this.lastSnapZ) > 1.5;
    const resnap = carMoved || camTurned;
    if (resnap) {
      this.lastSnapX = focusX;
      this.lastSnapZ = focusZ;
      this.lastCfX = cfX;
      this.lastCfZ = cfZ;
    }

    for (const layer of this.layers) {
      // Lock uFocus to the exact snapped grid center so wrapped blades NEVER inherit stale heights
      const fx = this.lastSnapX + this.lastCfX * layer.forwardShift;
      const fz = this.lastSnapZ + this.lastCfZ * layer.forwardShift;
      const u = layer.uniforms;
      u.uTime.value = elapsed;
      u.uFocus.value.set(fx, fz);
      u.uCamPosXZ.value.set(camPos.x, camPos.z);
      u.uCamFwdXZ.value.set(cfX, cfZ);
      u.uTruckPos.value.set(focusX, focusY, focusZ);
      u.uTruckFwd.value.set(fwdX, fwdZ);
      u.uSunDir.value.copy(sunDir);
      u.uFogColor.value.copy(fogColor);
      u.uFogDensity.value = fogDensity;
      u.uLightLevel.value = lightLevel;

      if (resnap) {
        const half = layer.span * 0.5;
        const terrain = this.surface.terrain;
        for (let i = 0; i < layer.count; i++) {
          const ox = layer.offsets[i * 3];
          const oz = layer.offsets[i * 3 + 2];
          const wx = fx + ((((ox - fx + half) % layer.span) + layer.span) % layer.span - half);
          const wz = fz + ((((oz - fz + half) % layer.span) + layer.span) % layer.span - half);
          if (this.surface.isInsideRock(wx, wz)) {
            layer.offsets[i * 3 + 1] = -40;
            continue;
          }
          const h = terrain.getHeight(wx, wz);
          layer.offsets[i * 3 + 1] = h < 0.28 ? -40 : h - 0.04;
        }
        layer.offsetAttr.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    for (const layer of this.layers) {
      layer.mesh.geometry.dispose();
      (layer.mesh.material as THREE.Material).dispose();
    }
  }
}
