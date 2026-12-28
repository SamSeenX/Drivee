import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WHEEL_RADIUS } from './vehicleConfig';

const cachedGeos = new Map<number, { tire: THREE.BufferGeometry; rim: THREE.BufferGeometry }>();

function norm(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (g.index) g.dispose();
  return out;
}

function getWheelGeos(scale: number): { tire: THREE.BufferGeometry; rim: THREE.BufferGeometry } {
  const existing = cachedGeos.get(scale);
  if (existing) return existing;

  const r = WHEEL_RADIUS * scale;
  const w = 0.44 * scale;

  // 1. Merged tire + 12 chunky off-road tread lugs
  const tireParts: THREE.BufferGeometry[] = [];
  const mainTire = new THREE.CylinderGeometry(r, r, w, 18);
  mainTire.rotateZ(Math.PI / 2);
  tireParts.push(norm(mainTire));

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const lug = new THREE.BoxGeometry(w * 1.04, 0.08 * scale, 0.13 * scale);
    lug.rotateX(-a);
    lug.translate(0, Math.sin(a) * r, Math.cos(a) * r);
    tireParts.push(norm(lug));
  }
  const mergedTire = mergeGeometries(tireParts, false)!;
  for (const p of tireParts) p.dispose();

  // 2. Merged procedural 5-spoke alloy wheel rim (lip ring + 5 spokes + hubcap + 5 lug nuts)
  const rimParts: THREE.BufferGeometry[] = [];
  const rimR = r * 0.56;
  const faceX = w * 0.49;

  for (const side of [-1, 1]) {
    // Outer alloy barrel lip ring
    const lip = new THREE.TorusGeometry(rimR * 0.94, 0.036 * scale, 6, 16);
    lip.rotateY(Math.PI / 2);
    lip.translate(side * faceX, 0, 0);
    rimParts.push(norm(lip));

    // Center raised hubcap
    const cap = new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.34, 0.07 * scale, 10);
    cap.rotateZ(Math.PI / 2);
    cap.translate(side * (faceX + 0.015 * scale), 0, 0);
    rimParts.push(norm(cap));

    // 5 chunky radial alloy spokes + 5 lug nuts
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spoke = new THREE.BoxGeometry(0.045 * scale, rimR * 0.72, 0.085 * scale);
      spoke.rotateX(a);
      spoke.translate(side * (faceX - 0.01 * scale), Math.cos(a) * rimR * 0.54, Math.sin(a) * rimR * 0.54);
      rimParts.push(norm(spoke));

      const lug = new THREE.CylinderGeometry(0.024 * scale, 0.024 * scale, 0.05 * scale, 6);
      lug.rotateZ(Math.PI / 2);
      lug.translate(side * (faceX + 0.01 * scale), Math.cos(a) * rimR * 0.22, Math.sin(a) * rimR * 0.22);
      rimParts.push(norm(lug));
    }
  }

  // Inner recessed barrel connecting left & right rim faces
  const barrel = new THREE.CylinderGeometry(rimR * 0.82, rimR * 0.82, w * 0.92, 12);
  barrel.rotateZ(Math.PI / 2);
  rimParts.push(norm(barrel));

  const mergedRim = mergeGeometries(rimParts, false)!;
  for (const p of rimParts) p.dispose();

  const pair = { tire: mergedTire, rim: mergedRim };
  cachedGeos.set(scale, pair);
  return pair;
}

/**
 * Returns a 2-draw-call off-road wheel with merged 12-lug tire & 5-spoke alloy rim.
 */
export function createWheelMesh(tireMat: THREE.Material, rimMat: THREE.Material, scale = 1.0): THREE.Group {
  const { tire, rim } = getWheelGeos(scale);
  const g = new THREE.Group();
  const tireMesh = new THREE.Mesh(tire, tireMat);
  tireMesh.castShadow = true;
  g.add(tireMesh);
  g.add(new THREE.Mesh(rim, rimMat));
  return g;
}
