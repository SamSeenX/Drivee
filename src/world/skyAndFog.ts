import * as THREE from 'three';
import { clamp, lerp } from '../core/seed';

export class SkyAndFog {
  public readonly skyMesh: THREE.Mesh;
  public readonly starField: THREE.Points;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly fog: THREE.FogExp2;
  private readonly starMat: THREE.PointsMaterial;

  private readonly uniforms: {
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uMoonDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uTime: { value: number };
    uCloudTint: { value: THREE.Color };
    uNight: { value: number };
  };

  private readonly dayZenith = new THREE.Color('#5f9bd8');
  private readonly dayHorizon = new THREE.Color('#d7e6e4');
  private readonly sunsetZenith = new THREE.Color('#4a5f8e');
  private readonly sunsetHorizon = new THREE.Color('#f0ae76');
  private readonly nightZenith = new THREE.Color('#132238');
  private readonly nightHorizon = new THREE.Color('#22354f');
  private readonly sunPos = new THREE.Vector3();
  private readonly moonPos = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.uniforms = {
      uZenith: { value: this.dayZenith.clone() },
      uHorizon: { value: this.dayHorizon.clone() },
      uSunDir: { value: new THREE.Vector3(0.45, 0.55, 0.4).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.45, -0.55, -0.4).normalize() },
      uSunColor: { value: new THREE.Color('#fff2cf') },
      uTime: { value: 0 },
      uCloudTint: { value: new THREE.Color('#fffaf0') },
      uNight: { value: 0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uMoonDir;
        uniform vec3 uSunColor;
        uniform float uTime;
        uniform vec3 uCloudTint;
        uniform float uNight;
        varying vec3 vDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

          // Wispy painterly clouds
          if (vDir.y > 0.04) {
            vec2 uv = vDir.xz / (vDir.y + 0.16) * 1.45 + vec2(uTime * 0.006, uTime * 0.003);
            float c = vnoise(uv) * 0.58 + vnoise(uv * 2.15 + 4.3) * 0.3 + vnoise(uv * 4.4) * 0.12;
            float mask = smoothstep(0.54, 0.78, c) * smoothstep(0.04, 0.25, vDir.y);
            col = mix(col, uCloudTint, mask * 0.62);
          }

          vec3 nDir = normalize(vDir);
          float sunAmt = max(dot(nDir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunAmt, 14.0) * 0.36 * (1.0 - uNight * 0.85);
          col += uSunColor * smoothstep(0.9965, 0.999, sunAmt) * 1.25 * (1.0 - uNight * 0.95);

          // Visible crisp silver-blue Moon disc + soft halo on opposite sky arc
          float moonAmt = max(dot(nDir, normalize(uMoonDir)), 0.0);
          float moonVis = smoothstep(0.08, 0.55, uNight) * smoothstep(0.02, 0.14, nDir.y);
          col += vec3(0.55, 0.72, 0.95) * pow(moonAmt, 24.0) * 0.28 * moonVis;
          col += vec3(0.92, 0.95, 1.0) * smoothstep(0.9972, 0.9988, moonAmt) * 1.15 * moonVis;

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(480, 28, 18), skyMat);
    scene.add(this.skyMesh);

    // Random spherical starfield (1 draw call, zero grid artifacts!)
    const starCount = 420;
    const sPos = new Float32Array(starCount * 3);
    const sCol = new Float32Array(starCount * 3);
    const palette = [new THREE.Color('#ffffff'), new THREE.Color('#cfe0ff'), new THREE.Color('#fff1d4')];
    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(0.08 + v * 0.92); // Upper hemisphere only
      const r = 440;
      sPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      sPos[i * 3 + 1] = r * Math.cos(phi);
      sPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = palette[i % palette.length];
      const bright = 0.55 + Math.random() * 0.45;
      sCol[i * 3] = c.r * bright;
      sCol[i * 3 + 1] = c.g * bright;
      sCol[i * 3 + 2] = c.b * bright;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 1.8,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.starField = new THREE.Points(sGeo, this.starMat);
    scene.add(this.starField);

    this.hemiLight = new THREE.HemisphereLight('#cfe7ff', '#729448', 1.25);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff0c9', 2.05);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 190;
    const box = 44;
    this.sunLight.shadow.camera.left = -box;
    this.sunLight.shadow.camera.right = box;
    this.sunLight.shadow.camera.top = box;
    this.sunLight.shadow.camera.bottom = -box;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.fog = new THREE.FogExp2('#cfe2df', 0.0044);
    scene.fog = this.fog;
    scene.background = this.dayHorizon.clone();
  }

  private fogScale = 1.0;

  public setFogDensity(baseDayDensity: number): void {
    this.fogScale = baseDayDensity / 0.0042;
  }

  public update(elapsed: number, timeOfDay: number, focusX: number, focusY: number, focusZ: number): void {
    this.uniforms.uTime.value = elapsed;
    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const elev = Math.sin(angle);
    const azim = Math.cos(angle);

    this.sunPos.set(azim * 0.72, elev, 0.52).normalize();
    this.moonPos.copy(this.sunPos).negate();
    this.uniforms.uSunDir.value.copy(this.sunPos);
    this.uniforms.uMoonDir.value.copy(this.moonPos);

    const dayMix = clamp((elev + 0.08) / 0.42, 0, 1);
    const sunsetMix = clamp(1 - Math.abs(elev - 0.08) / 0.28, 0, 1);
    const isNightLight = elev < -0.02;

    this.uniforms.uZenith.value
      .copy(this.nightZenith)
      .lerp(this.dayZenith, dayMix)
      .lerp(this.sunsetZenith, sunsetMix * 0.65);

    this.uniforms.uHorizon.value
      .copy(this.nightHorizon)
      .lerp(this.dayHorizon, dayMix)
      .lerp(this.sunsetHorizon, sunsetMix * 0.85);

    this.uniforms.uCloudTint.value.set(dayMix > 0.3 ? (sunsetMix > 0.35 ? '#ffd6b0' : '#fffaf0') : '#2c3d59');
    this.uniforms.uSunColor.value.set(sunsetMix > 0.3 ? '#ffb56c' : '#fff2cf');
    this.uniforms.uNight.value = 1 - dayMix;

    this.fog.color.copy(this.uniforms.uHorizon.value);
    this.fog.density = lerp(0.0082, 0.0042, dayMix) * this.fogScale;

    // Align shadow-casting directional light directly with Sun by day, Moon by night!
    const lightDir = isNightLight ? this.moonPos : this.sunPos;
    this.sunLight.intensity = isNightLight ? 0.48 : lerp(0.35, 2.1, dayMix);
    this.sunLight.color.set(isNightLight ? '#9abce8' : sunsetMix > 0.3 ? '#ffba73' : '#fff0c9');
    this.hemiLight.intensity = lerp(0.36, 1.25, dayMix);

    // Snap shadow target to texel increments to prevent shimmer
    const snap = 0.5;
    const sx = Math.round(focusX / snap) * snap;
    const sz = Math.round(focusZ / snap) * snap;
    this.sunLight.target.position.set(sx, focusY, sz);
    this.sunLight.position.set(
      sx + lightDir.x * 85,
      focusY + Math.max(lightDir.y, 0.16) * 85,
      sz + lightDir.z * 85,
    );

    this.skyMesh.position.set(focusX, focusY - 20, focusZ);
    this.starField.position.set(focusX, focusY - 20, focusZ);
    this.starMat.opacity = clamp((1 - dayMix - 0.15) * 1.15, 0, 0.92);
  }
}
