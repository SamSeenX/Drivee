import * as THREE from 'three';
import type { BiomeId } from '../core/types';

const PARTICLE_COUNT = 260;
const SPAN_XZ = 52;
const SPAN_Y = 14;

const BIOME_COLORS: Record<BiomeId, string> = {
  forest: '#b8f09c',     // drifting sunlit forest spores
  meadow: '#fff0b8',     // warm golden pollen
  riverbank: '#d8f4f2',  // gentle cool river mist motes
  pine_slope: '#d6efbd', // pine needle pollen
  autumn: '#f48c36',     // falling amber/orange autumn leaves
  blossom: '#ffb8cc',    // fluttering pink sakura petals
  alpine: '#eef6ff',     // crisp alpine snow flurries
};

function createGlowSprite(): THREE.CanvasTexture {
  const s = 32;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

/**
 * Single-draw-call ambient mote cloud wrapped around the Jeep:
 * - Daytime: warm floating pollen/dust motes
 * - Nighttime: blinking warm lime-gold fireflies bobbing over the grass
 */
export class AtmosphereParticles {
  public readonly points: THREE.Points;
  private readonly sprite: THREE.CanvasTexture;
  private readonly uniforms: {
    uTime: { value: number };
    uFocus: { value: THREE.Vector3 };
    uNight: { value: number };
    uDayColor: { value: THREE.Color };
    uFallSpeed: { value: number };
    uMap: { value: THREE.Texture };
  };

  constructor() {
    this.sprite = createGlowSprite();
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const phases = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * SPAN_XZ;
      positions[i * 3 + 1] = Math.random() * SPAN_Y;
      positions[i * 3 + 2] = (Math.random() - 0.5) * SPAN_XZ;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uFocus: { value: new THREE.Vector3(0, 4, 0) },
      uNight: { value: 0 },
      uDayColor: { value: new THREE.Color('#fff0b8') },
      uFallSpeed: { value: 0.0 },
      uMap: { value: this.sprite },
    };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform vec3 uFocus;
        uniform float uNight;
        uniform float uFallSpeed;
        varying float vPulse;
        varying float vNight;

        void main() {
          vec3 p = position;
          // Gentle lazy drift + biome-driven falling speed (autumn leaves, sakura, alpine snow)
          p.x += sin(uTime * 0.45 + aPhase) * 1.6 + uTime * uFallSpeed * 0.35;
          p.y += sin(uTime * 0.8 + aPhase * 1.7) * 0.55 - uTime * uFallSpeed;
          p.z += cos(uTime * 0.38 + aPhase * 1.3) * 1.6;

          vec3 wrapped;
          wrapped.x = mod(p.x - uFocus.x + ${(SPAN_XZ * 0.5).toFixed(1)}, ${SPAN_XZ.toFixed(1)}) - ${(SPAN_XZ * 0.5).toFixed(1)} + uFocus.x;
          wrapped.y = uFocus.y - 0.5 + mod(p.y, ${SPAN_Y.toFixed(1)});
          wrapped.z = mod(p.z - uFocus.z + ${(SPAN_XZ * 0.5).toFixed(1)}, ${SPAN_XZ.toFixed(1)}) - ${(SPAN_XZ * 0.5).toFixed(1)} + uFocus.z;

          vec4 mv = modelViewMatrix * vec4(wrapped, 1.0);
          float pulse = mix(
            0.55 + 0.35 * sin(uTime * 0.9 + aPhase),
            smoothstep(0.15, 0.95, sin(uTime * 2.1 + aPhase * 3.1) * 0.5 + 0.5),
            uNight
          );
          vPulse = pulse;
          vNight = uNight;
          float baseSize = mix(5.0, 8.0, uNight) * (0.65 + 0.55 * pulse);
          gl_PointSize = clamp(baseSize * (14.0 / max(-mv.z, 2.0)), 1.2, 4.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uDayColor;
        varying float vPulse;
        varying float vNight;
        void main() {
          float a = texture2D(uMap, gl_PointCoord).a;
          vec3 fireflyCol = vec3(0.96, 0.9, 0.38);
          vec3 col = mix(uDayColor, fireflyCol, vNight);
          float alpha = a * vPulse * mix(0.42, 0.78, vNight);
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
  }

  private readonly tmpCol = new THREE.Color();

  public update(elapsed: number, x: number, y: number, z: number, nightFactor: number, biome: BiomeId = 'meadow'): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uFocus.value.set(x, y, z);
    this.uniforms.uNight.value = nightFactor;
    this.tmpCol.set(BIOME_COLORS[biome]);
    this.uniforms.uDayColor.value.lerp(this.tmpCol, 0.04);
    const targetFall = biome === 'alpine' ? 1.85 : biome === 'autumn' || biome === 'blossom' ? 1.15 : -0.18;
    this.uniforms.uFallSpeed.value += (targetFall - this.uniforms.uFallSpeed.value) * 0.04;
  }

  public dispose(): void {
    this.sprite.dispose();
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
