import * as THREE from 'three';

export function softenNormals(geo: THREE.BufferGeometry, biasY = 1.4): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const normals = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i) + biasY, pos.getZ(i)).normalize();
    normals[i * 3] = v.x;
    normals[i * 3 + 1] = v.y;
    normals[i * 3 + 2] = v.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

export function makeBoulderGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 14, 10);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const rockCol = new THREE.Color('#7f837e');
  const mossCol = new THREE.Color('#6f8f47');
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lump = 1 + 0.08 * Math.sin(x * 3.1 + z * 2.4) + 0.06 * Math.cos(y * 3.7 - x * 2.2);
    const py = y < 0 ? y * 0.45 : y;
    pos.setXYZ(i, x * lump, py * lump, z * lump);
    c.copy(rockCol).lerp(mossCol, Math.max(0, y) * 0.65);
    // Baked bottom-skirt crevice AO right where the boulder meets the ground
    const baseAo = 0.62 + 0.38 * Math.min(1, Math.max(0, (y + 0.08) / 0.45));
    c.multiplyScalar(baseAo);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
