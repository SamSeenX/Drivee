import * as THREE from 'three';
import { mulberry32 } from '../core/seed';

const PETAL_VERTEX = /* glsl */ `
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSize;
  uniform float uTime;
  varying float vFade;
  varying float vDist;
  varying float vTint;
  void main() {
    vec3 p = position;
    float fallSpan = 5.4;
    float cycle = fract(aPhase + uTime * aSpeed / fallSpan);
    p.y = position.y + (1.0 - cycle) * fallSpan;
    // Gentle swirling breeze drift as each petal flutters down
    p.x += sin(uTime * 0.9 + aPhase * 18.0 + cycle * 6.0) * (0.65 + cycle * 1.15);
    p.z += cos(uTime * 0.72 + aPhase * 13.0 + cycle * 5.0) * (0.55 + cycle * 0.95);

    vFade = smoothstep(0.0, 0.14, cycle) * (1.0 - smoothstep(0.84, 1.0, cycle));
    vTint = fract(aPhase * 19.7);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDist = -mv.z;
    gl_PointSize = clamp(aSize * (210.0 / max(1.0, -mv.z)), 2.0, 9.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const PETAL_FRAGMENT = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uLightLevel;
  varying float vFade;
  varying float vDist;
  varying float vTint;
  void main() {
    // Soft oval cherry-blossom petal shape (no blocky square sprites)
    vec2 uv = gl_PointCoord - vec2(0.5);
    uv.x *= 1.38;
    float d = dot(uv, uv);
    if (d > 0.24) discard;
    float alpha = (1.0 - smoothstep(0.11, 0.24, d)) * vFade * 0.9;

    vec3 pink = mix(vec3(0.99, 0.76, 0.83), vec3(0.98, 0.88, 0.92), vTint);
    vec3 col = pink * mix(vec3(0.22, 0.22, 0.34), vec3(1.0), clamp(uLightLevel, 0.0, 1.0));
    float fogFactor = 1.0 - exp(-(uFogDensity * uFogDensity) * vDist * vDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

export class SakuraPetals {
  public readonly points: THREE.Points;
  private readonly uniforms: {
    uTime: { value: number };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uLightLevel: { value: number };
  };

  constructor(sakuraAnchors: THREE.Vector3[], seedNum: number) {
    const rng = mulberry32(seedNum ^ 0xfa771a);
    const perTree = 16;
    const count = Math.min(900, sakuraAnchors.length * perTree);

    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);

    let idx = 0;
    for (const anchor of sakuraAnchors) {
      for (let k = 0; k < perTree && idx < count; k++) {
        const a = rng() * Math.PI * 2;
        const r = 0.4 + rng() * 2.8;
        positions[idx * 3] = anchor.x + Math.cos(a) * r;
        positions[idx * 3 + 1] = anchor.y;
        positions[idx * 3 + 2] = anchor.z + Math.sin(a) * r;
        phases[idx] = rng();
        speeds[idx] = 0.48 + rng() * 0.45;
        sizes[idx] = 0.26 + rng() * 0.24;
        idx++;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color('#cfe2df') },
      uFogDensity: { value: 0.0044 },
      uLightLevel: { value: 1.0 },
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: PETAL_VERTEX,
      fragmentShader: PETAL_FRAGMENT,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  public update(elapsed: number, fogColor: THREE.Color, fogDensity: number, lightLevel: number): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uFogColor.value.copy(fogColor);
    this.uniforms.uFogDensity.value = fogDensity;
    this.uniforms.uLightLevel.value = lightLevel;
  }
}
