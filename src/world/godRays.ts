import * as THREE from 'three';
import { mulberry32 } from '../core/seed';
import type { ValleyTerrain } from './terrainMath';

const RAY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewPos;
  varying float vFade;
  attribute float aPhase;
  varying float vPhase;
  void main() {
    vUv = uv;
    vPhase = aPhase;
    vec4 wp = instanceMatrix * vec4(position, 1.0);
    vec4 mv = viewMatrix * wp;
    vViewPos = -mv.xyz;
    vNormalV = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vFade = smoothstep(0.0, 0.25, uv.y) * (1.0 - smoothstep(0.75, 1.0, uv.y));
    gl_Position = projectionMatrix * mv;
  }
`;

const RAY_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewPos;
  varying float vFade;
  varying float vPhase;
  void main() {
    // Soft Fresnel edge fade so beams never show harsh cylinder edges
    float ndv = abs(dot(normalize(vNormalV), normalize(vViewPos)));
    float edge = pow(ndv, 1.85);
    float shimmer = 0.72 + 0.28 * sin(uTime * 0.45 + vPhase * 12.0 + vUv.y * 5.0);
    float streak = 0.65 + 0.35 * sin(vUv.x * 18.84 + vPhase * 8.0 + uTime * 0.12);
    float topBoost = 0.45 + 0.75 * vUv.y;
    float alpha = edge * vFade * shimmer * streak * topBoost * uOpacity;
    gl_FragColor = vec4(uColor * alpha, alpha);
  }
`;

export class GodRays {
  public readonly mesh: THREE.InstancedMesh;
  private readonly basePositions: THREE.Vector3[] = [];
  private readonly scales: Array<[number, number]> = [];
  private readonly dummy = new THREE.Object3D();
  private readonly quat = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly uniforms: {
    uTime: { value: number };
    uColor: { value: THREE.Color };
    uOpacity: { value: number };
  };

  constructor(terrain: ValleyTerrain, centerX = -26, centerZ = 28) {
    const rng = mulberry32(terrain.seedNum ^ 0x90d8a75);
    const count = 12;

    // Open-ended tapered light shaft (wider near forest floor, narrower at canopy gap)
    const geo = new THREE.CylinderGeometry(1.45, 4.65, 32, 8, 1, true);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) phases[i] = rng();
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#ffe29d') },
      uOpacity: { value: 0.20 },
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      vertexShader: RAY_VERTEX,
      fragmentShader: RAY_FRAGMENT,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const r = i < 8 ? 5.0 + rng() * 14.0 : 14.0 + rng() * 34.0;
      const x = centerX + Math.cos(a) * r;
      const z = centerZ + Math.sin(a) * r;
      const y = terrain.getHeight(x, z) + 13.5;
      this.basePositions.push(new THREE.Vector3(x, y, z));
      this.scales.push([0.95 + rng() * 0.85, 0.95 + rng() * 0.25]);
    }
  }

  public update(elapsed: number, sunDir: THREE.Vector3, nightFactor: number): void {
    this.uniforms.uTime.value = elapsed;
    const isNight = nightFactor > 0.5;
    if (isNight) {
      this.uniforms.uColor.value.set('#8ab4f8');
      this.uniforms.uOpacity.value = 0.14;
    } else {
      this.uniforms.uColor.value.set('#ffe49c');
      this.uniforms.uOpacity.value = 0.42 * (1 - nightFactor * 0.55);
    }

    // Align every volumetric light shaft cleanly with the sun/moon direction
    this.quat.setFromUnitVectors(this.up, sunDir);
    for (let i = 0; i < this.basePositions.length; i++) {
      const [sx, sy] = this.scales[i];
      this.dummy.position.copy(this.basePositions[i]);
      this.dummy.quaternion.copy(this.quat);
      this.dummy.scale.set(sx, sy, sx);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
