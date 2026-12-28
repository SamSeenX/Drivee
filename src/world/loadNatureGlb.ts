import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface NatureGlbKit {
  boulderA?: THREE.BufferGeometry;
  boulderB?: THREE.BufferGeometry;
  boulderC?: THREE.BufferGeometry;
  boulderD?: THREE.BufferGeometry;
  pebble?: THREE.BufferGeometry;
  pineTrunk?: THREE.BufferGeometry;
  pineFoliage?: THREE.BufferGeometry;
  deciduousTrunk?: THREE.BufferGeometry;
  deciduousFoliage?: THREE.BufferGeometry;
  blossomTrunk?: THREE.BufferGeometry;
  blossomFoliage?: THREE.BufferGeometry;
  sakuraTrunk?: THREE.BufferGeometry;
  sakuraFoliage?: THREE.BufferGeometry;
  mapleTrunk?: THREE.BufferGeometry;
  mapleFoliage?: THREE.BufferGeometry;
  cypressTrunk?: THREE.BufferGeometry;
  cypressFoliage?: THREE.BufferGeometry;
  birchTrunk?: THREE.BufferGeometry;
  birchFoliage?: THREE.BufferGeometry;
  bonsaiTrunk?: THREE.BufferGeometry;
  bonsaiFoliage?: THREE.BufferGeometry;
  ancientTrunk?: THREE.BufferGeometry;
  ancientFoliage?: THREE.BufferGeometry;
  bushShrub?: THREE.BufferGeometry;
  bushBerry?: THREE.BufferGeometry;
  bushFlowering?: THREE.BufferGeometry;
  fernCluster?: THREE.BufferGeometry;
  wildflowerClump?: THREE.BufferGeometry;
  lavenderClump?: THREE.BufferGeometry;
  lotusPad?: THREE.BufferGeometry;
  plantClover?: THREE.BufferGeometry;
  plantTuft?: THREE.BufferGeometry;
  mushroomCluster?: THREE.BufferGeometry;
  fallenLog?: THREE.BufferGeometry;
  leafPile?: THREE.BufferGeometry;
  campTent?: THREE.BufferGeometry;
  campTentTrim?: THREE.BufferGeometry;
}

const KEY_MAP: Record<string, keyof NatureGlbKit> = {
  Boulder_A: 'boulderA',
  Boulder_B: 'boulderB',
  Boulder_C: 'boulderC',
  Boulder_D: 'boulderD',
  Pebble_Rubble: 'pebble',
  Pine_Trunk: 'pineTrunk',
  Pine_Foliage: 'pineFoliage',
  Deciduous_Trunk: 'deciduousTrunk',
  Deciduous_Foliage: 'deciduousFoliage',
  Blossom_Trunk: 'blossomTrunk',
  Blossom_Foliage: 'blossomFoliage',
  Sakura_Trunk: 'sakuraTrunk',
  Sakura_Foliage: 'sakuraFoliage',
  Maple_Trunk: 'mapleTrunk',
  Maple_Foliage: 'mapleFoliage',
  Cypress_Trunk: 'cypressTrunk',
  Cypress_Foliage: 'cypressFoliage',
  Birch_Trunk: 'birchTrunk',
  Birch_Foliage: 'birchFoliage',
  Bonsai_Trunk: 'bonsaiTrunk',
  Bonsai_Foliage: 'bonsaiFoliage',
  Ancient_Trunk: 'ancientTrunk',
  Ancient_Foliage: 'ancientFoliage',
  Bush_Shrub: 'bushShrub',
  Bush_Berry: 'bushBerry',
  Bush_Flowering: 'bushFlowering',
  Fern_Cluster: 'fernCluster',
  Wildflower_Clump: 'wildflowerClump',
  Lavender_Clump: 'lavenderClump',
  Lotus_Pad: 'lotusPad',
  Plant_Clover: 'plantClover',
  Plant_Tuft: 'plantTuft',
  Mushroom_Cluster: 'mushroomCluster',
  Fallen_Log: 'fallenLog',
  Leaf_Pile: 'leafPile',
  Camp_Tent: 'campTent',
  Camp_Tent_Trim: 'campTentTrim',
};

const SOFT_NORMAL_KEYS = new Set<keyof NatureGlbKit>([
  'pineFoliage',
  'deciduousFoliage',
  'blossomFoliage',
  'sakuraFoliage',
  'mapleFoliage',
  'cypressFoliage',
  'birchFoliage',
  'bonsaiFoliage',
  'ancientFoliage',
  'bushShrub',
  'bushBerry',
  'bushFlowering',
]);

function softenFoliageNormals(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const normals = new Float32Array(pos.count * 3);
  geo.computeBoundingBox();
  const c = new THREE.Vector3();
  geo.boundingBox?.getCenter(c);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    // Classic painterly canopy trick: bias normals outward & upward from crown center (zero black undersides!)
    v.set(pos.getX(i) - c.x, (pos.getY(i) - c.y) + 1.85, pos.getZ(i) - c.z).normalize();
    normals[i * 3] = v.x;
    normals[i * 3 + 1] = v.y;
    normals[i * 3 + 2] = v.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

let cachedPromise: Promise<NatureGlbKit | null> | null = null;

export function loadNatureGlb(): Promise<NatureGlbKit | null> {
  if (cachedPromise) return cachedPromise;
  const loader = new GLTFLoader();
  cachedPromise = loader
    .loadAsync('/models/nature.glb?v=8')
    .then((gltf) => {
      const kit: NatureGlbKit = {};
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const key = KEY_MAP[obj.name];
        if (!key) return;
        const geo = obj.geometry.clone();
        if (SOFT_NORMAL_KEYS.has(key)) softenFoliageNormals(geo);
        geo.computeBoundingSphere();
        kit[key] = geo;
      });
      return kit;
    })
    .catch((err) => {
      console.warn('Could not load /models/nature.glb, keeping procedural fallback:', err);
      return null;
    });
  return cachedPromise;
}
