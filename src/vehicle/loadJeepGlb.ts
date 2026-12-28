import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface JeepMaterials {
  paintMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  tailMat: THREE.MeshStandardMaterial;
  crateMat: THREE.MeshStandardMaterial;
  lampMat: THREE.MeshBasicMaterial;
  amberMat?: THREE.MeshStandardMaterial;
}

/**
 * Loads a Blender-sculpted vehicle GLB, binds its named mesh slots to our live
 * Three.js materials (mud, PBR, reflections, brake lights), and calls `onLoaded`.
 */
export function loadJeepGlb(url: string, mats: JeepMaterials, onLoaded: (group: THREE.Group) => void): void {
  const loader = new GLTFLoader();
  loader.load(
    url,
    (gltf) => {
      const root = gltf.scene;
      const matMap: Record<string, THREE.Material | undefined> = {
        JeepPaint: mats.paintMat,
        JeepTrim: mats.trimMat,
        JeepChrome: mats.chromeMat,
        JeepGlass: mats.glassMat,
        JeepTail: mats.tailMat,
        JeepCrate: mats.crateMat,
        JeepLamp: mats.lampMat,
        JeepAmber: mats.amberMat ?? mats.lampMat,
      };

      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const target = matMap[mesh.name] ?? matMap[(mesh.material as THREE.Material)?.name];
        if (target) {
          mesh.material = target;
        }
        mesh.castShadow = mesh.name !== 'JeepGlass' && mesh.name !== 'JeepLamp';
        mesh.receiveShadow = mesh.name !== 'JeepLamp';
      });
      onLoaded(root);
    },
    undefined,
    (err) => {
      console.warn('Could not load /models/jeep.glb, keeping procedural fallback:', err);
    },
  );
}
