import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { WATER_LEVEL } from './terrainMath';

/**
 * Lightweight half-res planar water reflection plane placed just below the feathered
 * water shader mesh so trees, mountains, sky, and the Jeep reflect crisply in rivers.
 * Toggled cleanly by F3 "Reflect: ON/OFF".
 */
export class PlanarWaterReflection {
  public readonly mesh: Reflector;

  constructor() {
    const geo = new THREE.PlaneGeometry(320, 320);
    this.mesh = new Reflector(geo, {
      clipBias: 0.005,
      textureWidth: 512,
      textureHeight: 288,
      color: 0x7ca4b4,
    });
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = WATER_LEVEL - 0.02;
    this.mesh.renderOrder = -1;
    const mat = this.mesh.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    // Patch Three.js Reflector final alpha reliably (handles nested parens like blendOverlay(...))
    mat.fragmentShader = mat.fragmentShader.replace(/1\.0\s*\)\s*;/g, '0.32 );');
    mat.needsUpdate = true;
  }

  public setEnabled(enabled: boolean): void {
    this.mesh.visible = enabled;
  }

  public follow(x: number, z: number): void {
    this.mesh.position.x = x;
    this.mesh.position.z = z;
  }
}
