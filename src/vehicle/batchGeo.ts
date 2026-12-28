import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merges static child meshes sharing the same material inside a group
 * into 1 draw call per material while skipping excluded dynamic subtrees.
 */
export function batchGroupByMaterial(root: THREE.Group, exclude: Set<THREE.Object3D> = new Set()): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; castShadow: boolean; receiveShadow: boolean }>();
  const toRemove: THREE.Mesh[] = [];

  const isExcluded = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (exclude.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || isExcluded(mesh)) return;
    const mat = mesh.material as THREE.Material;
    if (Array.isArray(mat)) return;

    const geo = mesh.geometry.clone();
    const relMat = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
    geo.applyMatrix4(relMat);
    // Normalize non-indexed so mergeGeometries never rejects mixed indexed/non-indexed buffers
    const finalGeo = geo.index ? geo.toNonIndexed() : geo;
    if (geo.index) geo.dispose();

    // Ensure matching attribute set (keep position, normal, uv)
    for (const key of Object.keys(finalGeo.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        finalGeo.deleteAttribute(key);
      }
    }

    let bucket = buckets.get(mat);
    if (!bucket) {
      bucket = { geos: [], castShadow: false, receiveShadow: false };
      buckets.set(mat, bucket);
    }
    bucket.geos.push(finalGeo);
    if (mesh.castShadow) bucket.castShadow = true;
    if (mesh.receiveShadow) bucket.receiveShadow = true;
    toRemove.push(mesh);
  });

  // Remove old tiny meshes (do not dispose originals in case geometries are shared/cached)
  for (const m of toRemove) {
    m.parent?.remove(m);
  }

  for (const [mat, bucket] of buckets.entries()) {
    const merged = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!merged) continue;
    const mergedMesh = new THREE.Mesh(merged, mat);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    root.add(mergedMesh);
  }
}
