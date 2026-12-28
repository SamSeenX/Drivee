import * as THREE from 'three';

/**
 * Generates a crisp procedural wooden cargo crate texture matching the reference Jeep bed.
 */
export function createWoodCrateTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Base warm wood planks
  ctx.fillStyle = '#a88950';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? '#9c7d46' : '#b3955a';
    ctx.fillRect(0, y, size, 7);
    ctx.fillStyle = '#6f552b';
    ctx.fillRect(0, y + 7, size, 1);
  }

  // Diagonal cross brace
  ctx.strokeStyle = '#8d6e3a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.lineTo(size - 6, size - 6);
  ctx.stroke();

  // Outer frame border
  ctx.strokeStyle = '#755a2e';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  // Corner nail dots
  ctx.fillStyle = '#3f3018';
  for (const [nx, ny] of [
    [6, 6],
    [size - 6, 6],
    [6, size - 6],
    [size - 6, size - 6],
  ]) {
    ctx.fillRect(nx - 1.5, ny - 1.5, 3, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}
