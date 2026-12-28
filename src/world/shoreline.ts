import * as THREE from 'three';
import { mulberry32 } from '../core/seed';
import { WORLD_HALF } from './terrainMath';
import type { WorldSurface } from './obstacles';
import { makeBoulderGeo } from './propGeo';
import { loadNatureGlb } from './loadNatureGlb';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const REED_VERTEX = /* glsl */ `
  uniform float uTime;
  varying float vTip;
  varying vec3 vWorldPos;
  void main() {
    vec3 p = position;
    vTip = clamp(p.y / 1.15, 0.0, 1.0);
    vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float phase = instPos.x * 0.43 + instPos.z * 0.37;
    float sway = sin(uTime * 1.65 + phase) * 0.12 + sin(uTime * 0.9 + phase * 1.7) * 0.05;
    p.x += sway * vTip * vTip;
    p.z += sway * 0.55 * vTip * vTip;
    vec4 wp = instanceMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const REED_FRAGMENT = /* glsl */ `
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uLightLevel;
  varying float vTip;
  varying vec3 vWorldPos;
  void main() {
    vec3 baseCol = vec3(0.18, 0.28, 0.14);
    vec3 tipCol = vec3(0.56, 0.58, 0.30);
    vec3 col = mix(baseCol, tipCol, vTip);
    // Match night-time cool moonlight dimming
    col *= mix(vec3(0.16, 0.2, 0.32), vec3(1.0, 1.0, 1.0), uLightLevel);
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = 1.0 - exp(-(uFogDensity * uFogDensity) * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

function makeReedClumpGeo(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const bladeCount = 5;
  for (let i = 0; i < bladeCount; i++) {
    const angle = (i / bladeCount) * Math.PI * 2 + (i % 2) * 0.28;
    const h = 0.72 + (i % 3) * 0.22;
    const w = 0.065;
    const lean = 0.14 + (i % 2) * 0.09;
    const g = new THREE.BufferGeometry();
    const verts = new Float32Array([
      -w, 0, 0,
      w, 0, 0,
      -w * 0.55, h * 0.52, lean * 0.32,
      w * 0.55, h * 0.52, lean * 0.32,
      0, h, lean,
    ]);
    g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    g.rotateY(angle);
    g.translate(Math.cos(angle) * 0.08, 0, Math.sin(angle) * 0.08);
    g.computeVertexNormals();
    blades.push(g);
  }
  const merged = mergeGeometries(blades, false);
  for (const b of blades) b.dispose();
  if (!merged) throw new Error('Failed to merge reed clump geometry');
  return merged;
}

function makeCattailGeo(): THREE.BufferGeometry {
  const stalk = new THREE.CylinderGeometry(0.018, 0.026, 1.28, 5);
  stalk.translate(0, 0.64, 0);
  const head = new THREE.CylinderGeometry(0.052, 0.05, 0.28, 6);
  head.translate(0, 1.06, 0);
  const sCol = new Float32Array(stalk.attributes.position.count * 3);
  const hCol = new Float32Array(head.attributes.position.count * 3);
  for (let i = 0; i < stalk.attributes.position.count; i++) {
    sCol[i * 3] = 0.26; sCol[i * 3 + 1] = 0.38; sCol[i * 3 + 2] = 0.16;
  }
  for (let i = 0; i < head.attributes.position.count; i++) {
    hCol[i * 3] = 0.29; hCol[i * 3 + 1] = 0.17; hCol[i * 3 + 2] = 0.09;
  }
  stalk.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  head.setAttribute('color', new THREE.BufferAttribute(hCol, 3));
  const merged = mergeGeometries([stalk, head], false);
  stalk.dispose();
  head.dispose();
  if (!merged) throw new Error('Failed to merge cattail geometry');
  return merged;
}

export class ShorelineDetails {
  public readonly group = new THREE.Group();
  private readonly reedUniforms: {
    uTime: { value: number };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uLightLevel: { value: number };
  };

  constructor(surface: WorldSurface) {
    const terrain = surface.terrain;
    const rng = mulberry32(terrain.seedNum ^ 0x51a7b3c9);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const rubblePos: THREE.Matrix4[] = [];
    const rubbleCol: THREE.Color[] = [];
    const reedPos: THREE.Matrix4[] = [];
    const cattailPos: THREE.Matrix4[] = [];

    const step = 3.2;
    const bound = WORLD_HALF - 18;
    for (let z = -bound; z <= bound; z += step) {
      for (let x = -bound; x <= bound; x += step) {
        const jx = x + (rng() - 0.5) * step * 0.9;
        const jz = z + (rng() - 0.5) * step * 0.9;
        const h = terrain.getHeight(jx, jz);
        if (h < -0.26 || h > 0.44) continue;
        if (surface.isInsideRock(jx, jz)) continue;

        // Organic clusters of wet pebbles & rubble right along the water's edge
        if (rubblePos.length < 950 && rng() < 0.62) {
          const cluster = 1 + Math.floor(rng() * 3);
          for (let c = 0; c < cluster && rubblePos.length < 950; c++) {
            const px = jx + (rng() - 0.5) * 1.4;
            const pz = jz + (rng() - 0.5) * 1.4;
            const ph = terrain.getHeight(px, pz);
            if (ph < -0.32 || ph > 0.48) continue;
            const sx = 0.22 + rng() * 0.46;
            const sy = 0.14 + rng() * 0.24;
            const sz = 0.2 + rng() * 0.44;
            dummy.position.set(px, ph - sy * 0.28, pz);
            dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
            dummy.scale.set(sx, sy, sz);
            dummy.updateMatrix();
            rubblePos.push(dummy.matrix.clone());
            const tone = 0.52 + rng() * 0.34;
            color.setRGB(tone * 0.95, tone * 0.93, tone * 0.88);
            rubbleCol.push(color.clone());
          }
        }

        // Clumps of swaying shoreline reeds & occasional cattails
        if (reedPos.length < 620 && h > -0.14 && h < 0.4 && rng() < 0.46) {
          const sc = 0.72 + rng() * 0.62;
          dummy.position.set(jx, h - 0.06, jz);
          dummy.rotation.set(0, rng() * Math.PI * 2, 0);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          reedPos.push(dummy.matrix.clone());

          if (cattailPos.length < 180 && rng() < 0.34) {
            const cs = 0.82 + rng() * 0.38;
            dummy.position.set(jx + (rng() - 0.5) * 0.32, h - 0.05, jz + (rng() - 0.5) * 0.32);
            dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
            dummy.scale.set(cs, cs, cs);
            dummy.updateMatrix();
            cattailPos.push(dummy.matrix.clone());
          }
        }
      }
    }

    if (rubblePos.length > 0) {
      const rockGeo = makeBoulderGeo();
      const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.06 });
      const rubbleMesh = new THREE.InstancedMesh(rockGeo, rockMat, rubblePos.length);
      rubbleMesh.receiveShadow = true;
      for (let i = 0; i < rubblePos.length; i++) {
        rubbleMesh.setMatrixAt(i, rubblePos[i]);
        rubbleMesh.setColorAt(i, rubbleCol[i]);
      }
      rubbleMesh.instanceMatrix.needsUpdate = true;
      if (rubbleMesh.instanceColor) rubbleMesh.instanceColor.needsUpdate = true;
      this.group.add(rubbleMesh);
      loadNatureGlb().then((kit) => {
        if (kit?.pebble) {
          rubbleMesh.geometry.dispose();
          rubbleMesh.geometry = kit.pebble;
        }
      });
    }

    this.reedUniforms = {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color('#cfe2df') },
      uFogDensity: { value: 0.0044 },
      uLightLevel: { value: 1.0 },
    };

    if (reedPos.length > 0) {
      const reedGeo = makeReedClumpGeo();
      const reedMat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: this.reedUniforms,
        vertexShader: REED_VERTEX,
        fragmentShader: REED_FRAGMENT,
      });
      const reedMesh = new THREE.InstancedMesh(reedGeo, reedMat, reedPos.length);
      for (let i = 0; i < reedPos.length; i++) reedMesh.setMatrixAt(i, reedPos[i]);
      reedMesh.instanceMatrix.needsUpdate = true;
      this.group.add(reedMesh);
    }

    if (cattailPos.length > 0) {
      const ctGeo = makeCattailGeo();
      const ctMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
      const ctMesh = new THREE.InstancedMesh(ctGeo, ctMat, cattailPos.length);
      ctMesh.receiveShadow = true;
      for (let i = 0; i < cattailPos.length; i++) ctMesh.setMatrixAt(i, cattailPos[i]);
      ctMesh.instanceMatrix.needsUpdate = true;
      this.group.add(ctMesh);
    }
  }

  public update(elapsed: number, fogColor: THREE.Color, fogDensity: number, lightLevel: number): void {
    this.reedUniforms.uTime.value = elapsed;
    this.reedUniforms.uFogColor.value.copy(fogColor);
    this.reedUniforms.uFogDensity.value = fogDensity;
    this.reedUniforms.uLightLevel.value = lightLevel;
  }
}
