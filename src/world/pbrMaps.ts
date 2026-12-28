import * as THREE from 'three';

export interface ProceduralPbrMaps {
  terrainRoughness: THREE.CanvasTexture;
  terrainBump: THREE.CanvasTexture;
  terrainNormal: THREE.DataTexture;
  metalRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates detailed 256x256 procedural PBR maps (roughness, bump, tangent-space normal)
 * plus brushed satin metal roughness at boot. Zero asset downloads, minimal GPU cost.
 */
export function createProceduralPbrMaps(): ProceduralPbrMaps {
  const size = 256;
  let seed = 4201;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Multi-scale height field for crisp soil grain, tiny pebbles & organic clumping
  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) height[i] = 0.5 + (rand() - 0.5) * 0.22;

  const paintSplat = (cx: number, cy: number, r: number, amp: number): void => {
    const rInt = Math.ceil(r);
    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > r) continue;
        const x = ((Math.floor(cx) + dx) % size + size) % size;
        const y = ((Math.floor(cy) + dy) % size + size) % size;
        const fall = 1 - d / r;
        height[y * size + x] += amp * fall * fall;
      }
    }
  };

  for (let i = 0; i < 650; i++) paintSplat(rand() * size, rand() * size, 3 + rand() * 8, (rand() - 0.45) * 0.36);
  for (let i = 0; i < 1400; i++) paintSplat(rand() * size, rand() * size, 1.2 + rand() * 2.5, (rand() - 0.3) * 0.45);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(size, size);

  const nData = new Uint8Array(size * size * 4);
  const strength = 2.6;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;
      const h = Math.max(0, Math.min(1, height[idx]));

      // Bump grayscale
      const bv = Math.round(h * 255);
      const p4 = idx * 4;
      bImg.data[p4] = bImg.data[p4 + 1] = bImg.data[p4 + 2] = bv;
      bImg.data[p4 + 3] = 255;

      // Roughness: pebbles slightly smoother than dusty hollows
      const rv = Math.round(Math.max(155, Math.min(250, 238 - (h - 0.5) * 85)));
      rImg.data[p4] = rImg.data[p4 + 1] = rImg.data[p4 + 2] = rv;
      rImg.data[p4 + 3] = 255;

      // Sobel tangent-space normal map from height
      const hL = height[y * size + xm];
      const hR = height[y * size + xp];
      const hD = height[ym * size + x];
      const hU = height[yp * size + x];
      const nx = (hL - hR) * strength;
      const ny = (hD - hU) * strength;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nData[p4] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      nData[p4 + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      nData[p4 + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      nData[p4 + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const mCanvas = document.createElement('canvas');
  mCanvas.width = 128;
  mCanvas.height = 128;
  const mCtx = mCanvas.getContext('2d')!;
  mCtx.fillStyle = '#585858';
  mCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const v = 55 + Math.floor(rand() * 75);
    mCtx.fillStyle = `rgba(${v},${v},${v},0.48)`;
    mCtx.fillRect(0, y, 128, 1);
  }

  const wrap = <T extends THREE.Texture>(t: T, rep: number): T => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };

  const terrainRoughness = wrap(new THREE.CanvasTexture(rCanvas), 42);
  const terrainBump = wrap(new THREE.CanvasTexture(bCanvas), 42);
  const terrainNormal = wrap(new THREE.DataTexture(nData, size, size, THREE.RGBAFormat), 42);
  const metalRoughness = wrap(new THREE.CanvasTexture(mCanvas), 2);

  return {
    terrainRoughness,
    terrainBump,
    terrainNormal,
    metalRoughness,
    dispose: () => {
      terrainRoughness.dispose();
      terrainBump.dispose();
      terrainNormal.dispose();
      metalRoughness.dispose();
    },
  };
}

export function createFakeSkyEnvMap(renderer: THREE.WebGLRenderer): { texture: THREE.Texture; dispose: () => void } {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#2a66b5');
  grad.addColorStop(0.38, '#7ab0e0');
  grad.addColorStop(0.49, '#d8e9ec');
  grad.addColorStop(0.51, '#5d7c46');
  grad.addColorStop(0.7, '#3c5934');
  grad.addColorStop(1.0, '#1f2e1f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255, 252, 245, 0.72)';
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.ellipse((i / 14) * w + 18, h * (0.18 + (i % 3) * 0.08), 34 + (i % 4) * 12, 8 + (i % 3) * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const sun = ctx.createRadialGradient(w * 0.65, h * 0.22, 1, w * 0.65, h * 0.22, 18);
  sun.addColorStop(0.0, 'rgba(255, 250, 225, 1.0)');
  sun.addColorStop(0.4, 'rgba(255, 238, 190, 0.5)');
  sun.addColorStop(1.0, 'rgba(255, 238, 190, 0.0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  const src = new THREE.CanvasTexture(c);
  src.mapping = THREE.EquirectangularReflectionMapping;
  const envRT = pmrem.fromEquirectangular(src);
  src.dispose();
  pmrem.dispose();
  return { texture: envRT.texture, dispose: () => envRT.dispose() };
}
