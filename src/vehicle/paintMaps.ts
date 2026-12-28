import * as THREE from 'three';

export interface VehiclePaintMaps {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates subtle procedural satin-metallic paint weathering maps:
 * slight edge-wear roughness variation + micro orange-peel/dust grain.
 * Zero asset downloads, negligible GPU cost.
 */
export function createVehiclePaintMaps(): VehiclePaintMaps {
  const size = 256;
  let seed = 8813;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#5c5c5c'; // Sleek satin-metallic base
  rCtx.fillRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Fine metallic flake / light dust speckles
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 3.2;
    const rv = 70 + Math.floor(rand() * 85);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.22)`;
    rCtx.beginPath();
    rCtx.arc(x, y, r, 0, Math.PI * 2);
    rCtx.fill();

    const bv = 112 + Math.floor(rand() * 32);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Subtle rustic/matte worn border vignette for panel seam character
  const edge = rCtx.createRadialGradient(size / 2, size / 2, size * 0.25, size / 2, size / 2, size * 0.7);
  edge.addColorStop(0.0, 'rgba(70, 70, 70, 0.0)');
  edge.addColorStop(1.0, 'rgba(205, 190, 170, 0.45)');
  rCtx.fillStyle = edge;
  rCtx.fillRect(0, 0, size, size);

  const wrap = (t: THREE.CanvasTexture): THREE.CanvasTexture => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  };

  const roughnessMap = wrap(new THREE.CanvasTexture(rCanvas));
  const bumpMap = wrap(new THREE.CanvasTexture(bCanvas));

  return {
    roughnessMap,
    bumpMap,
    dispose: () => {
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}
