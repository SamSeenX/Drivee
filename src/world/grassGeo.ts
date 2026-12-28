import * as THREE from 'three';

/**
 * Pure crisp geometry: 4 slender, tall, gracefully curved grass blades per tuft.
 * Zero alphaTest, zero mipmap black halos, razor-sharp at any distance or camera angle.
 */
export function makeTuftGeometry(heightScale = 1.0, widthScale = 1.0): THREE.BufferGeometry {
  const verts: number[] = [];
  const heights: number[] = [];
  const indices: number[] = [];

  // [offsetX, offsetZ, yaw, heightMult, leanCurve]
  const specs: Array<[number, number, number, number, number]> = [
    [-0.18, 0.06, 0.12, 1.0, 0.22],
    [0.17, -0.07, 1.85, 0.9, 0.2],
    [-0.05, -0.18, -1.65, 1.08, 0.24],
    [0.1, 0.17, 2.85, 0.82, 0.18],
  ];

  const baseHW = 0.052 * widthScale;
  const fullH = 0.62 * heightScale;
  let baseIdx = 0;

  for (const [ox, oz, yaw, hm, lean] of specs) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const h = fullH * hm;
    const l = lean * heightScale;

    // 2 curved vertical segments + sharp tip (3 tris/blade, 40% fewer GPU triangles!)
    const profile: Array<[number, number, number, number]> = [
      [baseHW, 0.0, 0.0, 0.0],
      [baseHW * 0.68, h * 0.5, l * 0.35, 0.5],
      [0.0, h, l, 1.0],
    ];

    for (let k = 0; k < 2; k++) {
      const [hw, y, z, t] = profile[k];
      verts.push(ox - hw * c - z * s, y, oz - hw * s + z * c);
      heights.push(t);
      verts.push(ox + hw * c - z * s, y, oz + hw * s + z * c);
      heights.push(t);
    }
    const [, ty, tz, tt] = profile[2];
    verts.push(ox - tz * s, ty, oz + tz * c);
    heights.push(tt);

    indices.push(
      baseIdx, baseIdx + 1, baseIdx + 2,
      baseIdx + 1, baseIdx + 3, baseIdx + 2,
      baseIdx + 2, baseIdx + 3, baseIdx + 4,
    );
    baseIdx += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('aHeight', new THREE.Float32BufferAttribute(heights, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
