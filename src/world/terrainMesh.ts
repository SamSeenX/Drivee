import * as THREE from 'three';
import { clamp } from '../core/seed';
import { CHUNK_SIZE, ValleyTerrain, WATER_LEVEL, WORLD_SIZE } from './terrainMath';
import type { WearMap } from './wearMap';
import type { ProceduralPbrMaps } from './pbrMaps';
import { WATER_FRAGMENT_SHADER, WATER_VERTEX_SHADER } from '../shaders/waterShader';

function makePainterlyGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1.5 + Math.random() * 5.5;
    const shade = 195 + Math.floor((Math.random() - 0.5) * 65);
    ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade - 8}, 0.24)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  return tex;
}

export class TerrainMesh {
  public readonly mesh: THREE.Mesh;
  public readonly waterMesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
  private readonly pbrMaps: ProceduralPbrMaps;
  private readonly terrain: ValleyTerrain;
  private readonly hRes = 96;
  private readonly hData: Float32Array;
  private readonly heightTex: THREE.DataTexture;
  private lastWaterSnapX = 9999;
  private lastWaterSnapZ = 9999;
  private readonly waterUniforms: {
    uTime: { value: number };
    uFogColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uTruckPos: { value: THREE.Vector3 };
    uNoiseTex: { value: THREE.Texture };
    uHeightTex: { value: THREE.DataTexture };
    uHeightOrigin: { value: THREE.Vector2 };
    uWorldSize: { value: number };
    uReflections: { value: number };
  };

  constructor(terrain: ValleyTerrain, wearMap: WearMap, pbrMaps: ProceduralPbrMaps) {
    this.terrain = terrain;
    this.pbrMaps = pbrMaps;
    const segs = 192;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const cMeadow = new THREE.Color('#8ec33c');
    const cMeadowWarm = new THREE.Color('#c2d34e');
    const cForest = new THREE.Color('#3b6232');
    const cAutumn = new THREE.Color('#9ea438');
    const cBank = new THREE.Color('#877451');
    const cPine = new THREE.Color('#477940');
    const cAlpine = new THREE.Color('#8d938c');
    const cBlossom = new THREE.Color('#6db84b');
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const s = terrain.sample(x, z);
      pos.setY(i, s.height);

      cTmp.copy(cMeadow).lerp(cMeadowWarm, clamp(Math.sin(x * 0.045 + z * 0.032) * 0.5 + 0.5, 0, 1));
      if (s.biome === 'forest') cTmp.lerp(cForest, 0.65);
      if (s.biome === 'autumn') cTmp.lerp(cAutumn, 0.58);
      if (s.biome === 'pine_slope') cTmp.lerp(cPine, 0.58);
      if (s.biome === 'alpine') cTmp.lerp(cAlpine, clamp((s.height - 22) / 14, 0.3, 0.92));
      if (s.biome === 'blossom') cTmp.lerp(cBlossom, 0.5);
      if (s.riverFactor > 0.15 || s.height < 0.7) {
        cTmp.lerp(cBank, clamp(s.riverFactor * 0.85 + (0.7 - s.height) * 0.25, 0, 0.92));
      }
      if (s.slope > 0.22) {
        cTmp.lerp(cBank, clamp((s.slope - 0.22) * 2.2, 0, 0.65));
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: makePainterlyGrainTexture(),
      roughnessMap: pbrMaps.terrainRoughness,
      bumpMap: pbrMaps.terrainBump,
      bumpScale: 0.12,
      normalMap: pbrMaps.terrainNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.92,
      metalness: 0.05,
    });

    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uWearTex = { value: wearMap.texture };
      shader.uniforms.uWearOrigin = { value: wearMap.origin };
      shader.uniforms.uWearSpan = { value: wearMap.worldSpan };
      shader.uniforms.uDetailTex = { value: pbrMaps.terrainBump };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uWearTex;
           uniform vec2 uWearOrigin;
           uniform float uWearSpan;
           varying vec3 vWorldPos;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec3 wpBase = (modelMatrix * vec4(transformed, 1.0)).xyz;
           vec2 vwUv = (wpBase.xz - uWearOrigin) / uWearSpan + 0.5;
           if (vwUv.x >= 0.0 && vwUv.x <= 1.0 && vwUv.y >= 0.0 && vwUv.y <= 1.0) {
             float vWear = texture2D(uWearTex, vwUv).r;
             transformed.y -= vWear * 0.16;
           }`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uWearTex;
           uniform sampler2D uDetailTex;
           uniform vec2 uWearOrigin;
           uniform float uWearSpan;
           varying vec3 vWorldPos;
           float vWetFactor = 0.0;
           float vRutDepth = 0.0;
           vec2 vWearUv = vec2(-1.0);`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           // 3-scale rotated noise breakup (macro + mid + micro) to eliminate tiling
           mat2 rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
           mat2 rotM23 = mat2(0.9205, 0.3907, -0.3907, 0.9205);
           float nMacro = texture2D(uDetailTex, vWorldPos.xz * 0.017).r;
           float nMid = texture2D(uDetailTex, rot37 * vWorldPos.xz * 0.083).r;
           float nMicro = texture2D(uDetailTex, rotM23 * vWorldPos.xz * 0.37).r;
           float naturalMix = mix(nMacro, nMid, 0.48) * mix(0.88, 1.14, nMicro);
           diffuseColor.rgb *= mix(0.82, 1.18, naturalMix);

           vec2 wUv = (vWorldPos.xz - uWearOrigin) / uWearSpan + 0.5;
           vWearUv = wUv;
           float wear = 0.0;
           float wetTrack = 0.0;
           if (wUv.x >= 0.0 && wUv.x <= 1.0 && wUv.y >= 0.0 && wUv.y <= 1.0) {
             vec2 wSample = texture2D(uWearTex, wUv).rg;
             wear = wSample.r;
             wetTrack = wSample.g;
             vRutDepth = wear;
             vec3 dryRut = vec3(0.35, 0.25, 0.15) * mix(0.86, 1.14, nMicro);
             vec3 wetRut = vec3(0.18, 0.12, 0.07);
             vec3 rutCol = mix(dryRut, wetRut, clamp(wetTrack * 1.15, 0.0, 1.0));
             diffuseColor.rgb = mix(diffuseColor.rgb, rutCol, clamp(wear * 0.95, 0.0, 0.85));
             // Inner trough AO darkening so ruts visibly recess below the grass line
             diffuseColor.rgb *= 1.0 - wear * 0.34;
           }
           // Damp muddy/gravel collar around puddles and riverbanks (noise-broken so it feels organic)
           float shoreH = vWorldPos.y + (nMacro - 0.5) * 0.28 + (nMid - 0.5) * 0.14;
           float shoreBand = 1.0 - smoothstep(0.02, 0.62, shoreH);
           vec3 shoreMud = mix(vec3(0.36, 0.3, 0.22), vec3(0.24, 0.21, 0.16), nMicro);
           diffuseColor.rgb = mix(diffuseColor.rgb, shoreMud, shoreBand * 0.72);
           float bankWet = 1.0 - smoothstep(0.0, 0.85, shoreH);
           vWetFactor = clamp(max(bankWet * 0.9, wetTrack * wear * 1.35), 0.0, 1.0);
           diffuseColor.rgb *= mix(1.0, 0.7, vWetFactor);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
           // Tilt normal inward along rut walls so light catches the raised dirt lip & shades the trough
           if (vRutDepth > 0.02 && vWearUv.x > 0.01 && vWearUv.x < 0.99 && vWearUv.y > 0.01 && vWearUv.y < 0.99) {
             float e = 1.0 / 512.0;
             float hL = texture2D(uWearTex, vWearUv - vec2(e, 0.0)).r;
             float hR = texture2D(uWearTex, vWearUv + vec2(e, 0.0)).r;
             float hD = texture2D(uWearTex, vWearUv - vec2(0.0, e)).r;
             float hU = texture2D(uWearTex, vWearUv + vec2(0.0, e)).r;
             vec3 rutPerturb = normalize(vec3((hL - hR) * 4.5, (hD - hU) * 4.5, 1.0));
             normal = normalize(mix(normal, normalize(normal + vec3(rutPerturb.x, 0.0, rutPerturb.y) * 0.85), clamp(vRutDepth * 1.2, 0.0, 0.9)));
           }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float rMacro = texture2D(uDetailTex, vWorldPos.xz * 0.023).r;
           roughnessFactor = clamp(roughnessFactor * mix(0.78, 1.18, rMacro), 0.08, 1.0);
           roughnessFactor = mix(roughnessFactor, 0.12, vWetFactor);
           roughnessFactor = mix(roughnessFactor, 0.78, vRutDepth * (1.0 - vWetFactor) * 0.5);`,
        );
    };

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.receiveShadow = true;

    // Rolling 96x96 float heightmap texture centered around the Jeep for infinite water edges & caustics
    this.hData = new Float32Array(this.hRes * this.hRes);
    this.heightTex = new THREE.DataTexture(this.hData, this.hRes, this.hRes, THREE.RedFormat, THREE.FloatType);
    this.heightTex.minFilter = THREE.LinearFilter;
    this.heightTex.magFilter = THREE.LinearFilter;
    this.heightTex.wrapS = THREE.ClampToEdgeWrapping;
    this.heightTex.wrapT = THREE.ClampToEdgeWrapping;

    this.waterUniforms = {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color('#cfe2df') },
      uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
      uTruckPos: { value: new THREE.Vector3(-26, 4, 28) },
      uNoiseTex: { value: pbrMaps.terrainBump },
      uHeightTex: { value: this.heightTex },
      uHeightOrigin: { value: new THREE.Vector2(-26, 28) },
      uWorldSize: { value: WORLD_SIZE },
      uReflections: { value: 1.0 },
    };
    this.rebakeWaterHeight(-26, 28);

    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.waterUniforms,
      vertexShader: WATER_VERTEX_SHADER,
      fragmentShader: WATER_FRAGMENT_SHADER,
    });

    const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 24, 24);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = WATER_LEVEL;
    this.waterMesh.renderOrder = 2;
  }

  private rebakeWaterHeight(cx: number, cz: number): void {
    this.lastWaterSnapX = cx;
    this.lastWaterSnapZ = cz;
    this.waterUniforms.uHeightOrigin.value.set(cx, cz);
    const half = WORLD_SIZE * 0.5;
    for (let z = 0; z < this.hRes; z++) {
      const wz = cz - half + (z / (this.hRes - 1)) * WORLD_SIZE;
      for (let x = 0; x < this.hRes; x++) {
        const wx = cx - half + (x / (this.hRes - 1)) * WORLD_SIZE;
        this.hData[z * this.hRes + x] = this.terrain.getHeight(wx, wz);
      }
    }
    this.heightTex.needsUpdate = true;
  }

  public update(elapsed: number, fogColor: THREE.Color, sunDir: THREE.Vector3, truckX: number, truckY: number, truckZ: number): void {
    this.waterUniforms.uTime.value = elapsed;
    this.waterUniforms.uFogColor.value.copy(fogColor);
    this.waterUniforms.uSunDir.value.copy(sunDir);
    this.waterUniforms.uTruckPos.value.set(truckX, truckY, truckZ);
    if (Math.hypot(truckX - this.lastWaterSnapX, truckZ - this.lastWaterSnapZ) > 22) {
      this.waterMesh.position.set(truckX, WATER_LEVEL, truckZ);
      this.rebakeWaterHeight(truckX, truckZ);
    }
  }

  public buildChunkGeometry(cx: number, cz: number): THREE.PlaneGeometry {
    const segs = 28;
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const ox = (cx + 0.5) * CHUNK_SIZE;
    const oz = (cz + 0.5) * CHUNK_SIZE;
    geo.translate(ox, 0, oz);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cMeadow = new THREE.Color('#8ec33c');
    const cMeadowWarm = new THREE.Color('#c2d34e');
    const cForest = new THREE.Color('#3b6232');
    const cAutumn = new THREE.Color('#9ea438');
    const cBank = new THREE.Color('#877451');
    const cPine = new THREE.Color('#477940');
    const cAlpine = new THREE.Color('#8d938c');
    const cBlossom = new THREE.Color('#6db84b');
    const cTmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const s = this.terrain.sample(x, z);
      pos.setY(i, s.height);
      cTmp.copy(cMeadow).lerp(cMeadowWarm, clamp(Math.sin(x * 0.045 + z * 0.032) * 0.5 + 0.5, 0, 1));
      if (s.biome === 'forest') cTmp.lerp(cForest, 0.65);
      if (s.biome === 'autumn') cTmp.lerp(cAutumn, 0.58);
      if (s.biome === 'pine_slope') cTmp.lerp(cPine, 0.58);
      if (s.biome === 'alpine') cTmp.lerp(cAlpine, clamp((s.height - 22) / 14, 0.3, 0.92));
      if (s.biome === 'blossom') cTmp.lerp(cBlossom, 0.5);
      if (s.riverFactor > 0.15 || s.height < 0.7) {
        cTmp.lerp(cBank, clamp(s.riverFactor * 0.85 + (0.7 - s.height) * 0.25, 0, 0.92));
      }
      if (s.slope > 0.22) cTmp.lerp(cBank, clamp((s.slope - 0.22) * 2.2, 0, 0.65));
      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  public setPbrEnabled(enabled: boolean): void {
    this.material.roughnessMap = enabled ? this.pbrMaps.terrainRoughness : null;
    this.material.bumpMap = enabled ? this.pbrMaps.terrainBump : null;
    this.material.normalMap = enabled ? this.pbrMaps.terrainNormal : null;
    this.material.needsUpdate = true;
  }

  public setReflectionsEnabled(enabled: boolean): void {
    this.waterUniforms.uReflections.value = enabled ? 1.0 : 0.0;
  }

  public setWireframe(enabled: boolean): void {
    this.material.wireframe = enabled;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
    this.waterMesh.geometry.dispose();
    (this.waterMesh.material as THREE.Material).dispose();
  }
}
