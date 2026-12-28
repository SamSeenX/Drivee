import * as THREE from 'three';
import type { JeepMaterials } from './loadJeepGlb';
import { batchGroupByMaterial } from './batchGeo';

/**
 * Original procedural boxy Wrangler body (batched by material),
 * kept alongside the Blender GLB so F3 can toggle and compare poly counts live.
 */
export function buildBoxyJeepBody(mats: JeepMaterials): THREE.Group {
  const group = new THREE.Group();
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    shadow: boolean,
    parent: THREE.Object3D = group,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // Frame, bumpers, dual exhaust & side steps
  box(1.52, 0.26, 4.02, 0, 0.62, 0, mats.trimMat, true);
  box(2.04, 0.24, 0.34, 0, 0.64, 2.04, mats.trimMat, true);
  box(1.96, 0.22, 0.28, 0, 0.64, -2.02, mats.trimMat, true);
  box(0.12, 0.1, 0.22, 0.16, 0.52, -2.14, mats.trimMat, false);
  box(0.12, 0.1, 0.22, -0.16, 0.52, -2.14, mats.trimMat, false);
  box(0.24, 0.1, 1.56, 1.0, 0.58, 0.02, mats.trimMat, true);
  box(0.24, 0.1, 1.56, -1.0, 0.58, 0.02, mats.trimMat, true);

  // Hood, tub floor, side walls, tailgate
  box(1.74, 0.56, 1.38, 0, 1.02, 1.24, mats.paintMat, true);
  box(1.74, 0.18, 2.48, 0, 0.8, -0.68, mats.paintMat, true);
  box(0.14, 0.46, 2.48, 0.84, 1.08, -0.68, mats.paintMat, true);
  box(0.14, 0.46, 2.48, -0.84, 1.08, -0.68, mats.paintMat, true);
  box(1.76, 0.54, 0.16, 0, 1.08, -1.9, mats.paintMat, true);

  // Fender flares
  for (const sx of [-0.94, 0.94]) {
    for (const sz of [-1.22, 1.28]) {
      box(0.28, 0.16, 1.08, sx, 1.12, sz, mats.trimMat, true);
    }
  }

  // Windshield frame + translucent glass
  const ws = new THREE.Group();
  ws.position.set(0, 1.3, 0.72);
  ws.rotation.x = -0.22;
  box(1.72, 0.09, 0.09, 0, 0.64, 0, mats.paintMat, true, ws);
  box(0.09, 0.68, 0.09, 0.82, 0.32, 0, mats.paintMat, true, ws);
  box(0.09, 0.68, 0.09, -0.82, 0.32, 0, mats.paintMat, true, ws);
  box(1.56, 0.56, 0.03, 0, 0.32, 0, mats.glassMat, false, ws);
  group.add(ws);

  // Roll bars, mirrors & grille
  for (const sx of [-0.78, 0.78]) {
    box(0.09, 0.68, 0.09, sx, 1.62, -0.34, mats.paintMat, true);
    box(0.08, 0.08, 1.08, sx, 1.93, 0.14, mats.paintMat, true);
  }
  box(1.64, 0.09, 0.09, 0, 1.93, -0.34, mats.paintMat, true);
  box(0.18, 0.18, 0.12, 1.0, 1.36, 0.56, mats.trimMat, true);
  box(0.18, 0.18, 0.12, -1.0, 1.36, 0.56, mats.trimMat, true);
  for (let i = -2; i <= 2; i++) box(0.08, 0.38, 0.08, i * 0.18, 1.04, 1.94, mats.trimMat, false);

  // Cargo crates & lamps
  for (const [cx, cy, cz, ry] of [
    [-0.36, 1.18, -1.16, 0.08],
    [0.34, 1.18, -1.22, -0.06],
    [0.02, 1.18, -0.68, 0.04],
  ]) {
    box(0.54, 0.54, 0.54, cx, cy, cz, mats.crateMat, true).rotation.y = ry;
  }
  for (const side of [-0.62, 0.62]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 10), mats.lampMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(side, 1.1, 1.94);
    group.add(lamp);
    box(0.12, 0.12, 0.06, side, 0.88, 1.94, mats.lampMat, false);
  }
  box(0.18, 0.22, 0.08, -0.78, 1.12, -1.98, mats.tailMat, false);
  box(0.18, 0.22, 0.08, 0.78, 1.12, -1.98, mats.tailMat, false);

  batchGroupByMaterial(group);
  return group;
}
