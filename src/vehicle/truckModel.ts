import * as THREE from 'three';
import type { VehicleState } from '../core/types';
import { createWheelMesh } from './wheelMesh';
import { createWoodCrateTexture } from './cargoTextures';
import { DriverRig } from './driverRig';
import { WaterReflectionRig } from './reflectionRig';
import { UndercarriageRig } from './undercarriage';
import { loadJeepGlb } from './loadJeepGlb';
import { buildBoxyJeepBody } from './boxyJeepBody';
import { createVehiclePaintMaps } from './paintMaps';
import { VEHICLE_PROFILES } from './vehicleProfiles';
import type { CarModelId } from '../core/debugPrefs';

function countGroupTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    let p: THREE.Object3D | null = m.parent;
    while (p) {
      if (!p.visible) return;
      p = p.parent;
    }
    const geo = m.geometry;
    tris += geo.index ? geo.index.count / 3 : (geo.attributes.position?.count ?? 0) / 3;
  });
  return Math.round(tris);
}

export class TruckModel {
  public readonly root = new THREE.Group();
  public readonly body = new THREE.Group();
  public readonly reflectionRoot = new THREE.Group();
  public readonly wheelGroups: THREE.Group[] = [];
  public readonly wheelSpinners: THREE.Group[] = [];
  public readonly antennaPivot = new THREE.Group();
  private readonly driver = new DriverRig();
  private readonly undercarriage = new UndercarriageRig();
  private reflRig: WaterReflectionRig;
  private readonly boxyBody: THREE.Group;
  private readonly spareTire: THREE.Group;
  private readonly glbModels = new Map<CarModelId, THREE.Group>();
  private carModel: CarModelId = 'wrangler';
  private cachedCarTris = 0;
  private readonly headLights: THREE.SpotLight[] = [];
  private readonly headCones: THREE.Mesh[] = [];
  private readonly tailMat: THREE.MeshStandardMaterial;
  private readonly paintMat: THREE.MeshPhysicalMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly tireMat: THREE.MeshStandardMaterial;
  private readonly chromeMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly paintMaps = createVehiclePaintMaps();
  private readonly basePaint = new THREE.Color('#cf3e32');
  private readonly baseTire = new THREE.Color('#24272a');
  private readonly wetTire = new THREE.Color('#0e1012');
  private readonly paintPalette: Record<CarModelId, string> = {
    wrangler: VEHICLE_PROFILES.wrangler.paintHex,
    cherokee: VEHICLE_PROFILES.cherokee.paintHex,
    wagoneer: VEHICLE_PROFILES.wagoneer.paintHex,
    lc250: VEHICLE_PROFILES.lc250.paintHex,
    lc70: VEHICLE_PROFILES.lc70.paintHex,
    box: VEHICLE_PROFILES.box.paintHex,
  };
  private readonly labelPalette: Record<CarModelId, string> = {
    wrangler: VEHICLE_PROFILES.wrangler.label,
    cherokee: VEHICLE_PROFILES.cherokee.label,
    wagoneer: VEHICLE_PROFILES.wagoneer.label,
    lc250: VEHICLE_PROFILES.lc250.label,
    lc70: VEHICLE_PROFILES.lc70.label,
    box: VEHICLE_PROFILES.box.label,
  };
  private readonly mudPaint = new THREE.Color('#694c31');
  private reflectionsOn = true;

  constructor() {
    this.root.add(this.body);

    this.paintMat = new THREE.MeshPhysicalMaterial({
      color: this.basePaint,
      roughness: 0.34,
      metalness: 0.56,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      roughnessMap: this.paintMaps.roughnessMap,
      bumpMap: this.paintMaps.bumpMap,
      bumpScale: 0.015,
    });
    this.trimMat = new THREE.MeshStandardMaterial({ color: '#2b2e31', roughness: 0.84, metalness: 0.16 });
    this.tireMat = new THREE.MeshStandardMaterial({ color: this.baseTire, roughness: 0.88, metalness: 0.08 });
    this.chromeMat = new THREE.MeshStandardMaterial({ color: '#d4dbdc', roughness: 0.16, metalness: 0.94 });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: '#bfe0f2',
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      metalness: 0.72,
    });
    this.tailMat = new THREE.MeshStandardMaterial({
      color: '#a3231f',
      emissive: '#ff2b1c',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const crateMat = new THREE.MeshStandardMaterial({ map: createWoodCrateTexture(), roughness: 0.85 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fff3cc' });

    // Rear spare tire mounted on tailgate (hidden for closed Cherokee SUV)
    this.spareTire = createWheelMesh(this.trimMat, this.chromeMat, 0.88);
    this.spareTire.rotation.y = Math.PI / 2;
    this.spareTire.position.set(0, 1.16, -2.08);
    this.body.add(this.spareTire);

    // Whip antenna
    this.antennaPivot.position.set(0.78, 1.24, 1.06);
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.024, 1.7, 5), this.trimMat);
    whip.position.y = 0.85;
    this.antennaPivot.add(whip);
    this.body.add(this.antennaPivot);

    // Soft Fresnel-fading volumetric headlight beams cutting through misty fog
    const coneGeo = new THREE.ConeGeometry(3.8, 17.0, 18, 1, true);
    coneGeo.translate(0, -8.5, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const coneMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0.22 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormV;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormV = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        varying vec3 vNormV;
        varying vec3 vViewPos;
        void main() {
          float edge = abs(dot(normalize(vNormV), normalize(vViewPos)));
          float softEdge = edge * edge;
          float along = smoothstep(0.0, 0.14, 1.0 - vUv.y) * pow(vUv.y, 1.45);
          float mist = 0.8 + 0.2 * sin(vUv.y * 16.0 - uTime * 2.2 + vUv.x * 12.0);
          float alpha = softEdge * along * mist * uIntensity;
          gl_FragColor = vec4(1.0, 0.92, 0.72, alpha);
        }
      `,
    });
    for (const side of [-0.62, 0.62]) {
      const spot = new THREE.SpotLight('#fff0c8', 0, 38, Math.PI / 5, 0.65, 1.3);
      spot.position.set(side, 1.1, 1.98);
      spot.target.position.set(side * 1.1, 0.1, 18);
      this.body.add(spot, spot.target);
      this.headLights.push(spot);

      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(side, 1.1, 2.0);
      cone.visible = false;
      this.body.add(cone);
      this.headCones.push(cone);
    }

    // Mount live open-top cockpit driver + live solid-axle undercarriage
    this.body.add(this.driver.group);
    this.root.add(this.undercarriage.group);

    // 4 chunky treaded off-road wheels (dedicated tireMat for wet/dry rubber sheen!)
    for (let i = 0; i < 4; i++) {
      const wg = new THREE.Group();
      const spinner = createWheelMesh(this.tireMat, this.chromeMat, 1.0);
      wg.add(spinner);
      this.root.add(wg);
      this.wheelGroups.push(wg);
      this.wheelSpinners.push(spinner);
    }

    const amberMat = new THREE.MeshStandardMaterial({
      color: '#e57b14',
      emissive: '#e57b14',
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const mats = {
      paintMat: this.paintMat,
      trimMat: this.trimMat,
      chromeMat: this.chromeMat,
      glassMat: this.glassMat,
      tailMat: this.tailMat,
      crateMat,
      lampMat,
      amberMat,
    };

    // Original procedural boxy Jeep body (kept for side-by-side F3 comparison)
    this.boxyBody = buildBoxyJeepBody(mats);
    this.body.add(this.boxyBody);

    // Build initial reflection rig, then refresh as Blender GLBs finish loading
    this.reflRig = new WaterReflectionRig(this.body, this.trimMat, this.chromeMat);
    this.reflectionRoot.add(this.reflRig.root);
    this.refreshTriangleCount();

    const woodPanelMat = new THREE.MeshStandardMaterial({ color: '#7a4a2a', roughness: 0.72, metalness: 0.05 });

    const fleet: Array<[CarModelId, string, boolean]> = [
      ['wrangler', '/models/jeep.glb', false],
      ['cherokee', '/models/cherokee.glb', false],
      ['wagoneer', '/models/wagoneer.glb', true],
      ['lc250', '/models/lc250.glb', false],
      ['lc70', '/models/lc70.glb', false],
    ];
    for (const [id, url, isWoodPanel] of fleet) {
      const mSet = isWoodPanel ? { ...mats, crateMat: woodPanelMat } : mats;
      loadJeepGlb(url, mSet, (glbGroup) => {
        this.glbModels.set(id, glbGroup);
        this.body.add(glbGroup);
        this.applyModelSelection();
      });
    }
  }

  public setCarModel(model: CarModelId): void {
    this.carModel = model;
    this.applyModelSelection();
  }

  public get carTriangles(): number {
    return this.cachedCarTris;
  }

  public get activeModelLabel(): string {
    return this.carModel === 'box' || !this.glbModels.has(this.carModel)
      ? 'Procedural Box'
      : this.labelPalette[this.carModel];
  }

  private applyModelSelection(): void {
    const activeId = this.carModel !== 'box' && this.glbModels.has(this.carModel) ? this.carModel : 'box';
    for (const [id, grp] of this.glbModels.entries()) {
      grp.visible = id === activeId;
    }
    this.boxyBody.visible = activeId === 'box';

    const profile = VEHICLE_PROFILES[activeId];
    const isOpenTop = profile.isOpenTop;
    this.spareTire.visible = isOpenTop;
    this.driver.group.visible = isOpenTop;
    this.basePaint.set(this.paintPalette[activeId]);
    this.glassMat.opacity = isOpenTop ? 0.42 : 0.92;
    this.glassMat.needsUpdate = true;

    for (let i = 0; i < 4; i++) {
      this.wheelGroups[i].scale.setScalar(profile.wheelScale);
    }
    this.reflRig.setWheelScale(profile.wheelScale);

    this.reflectionRoot.remove(this.reflRig.root);
    this.reflRig = new WaterReflectionRig(this.body, this.trimMat, this.chromeMat);
    this.reflectionRoot.add(this.reflRig.root);
    this.refreshTriangleCount();
  }

  private refreshTriangleCount(): void {
    this.cachedCarTris = countGroupTriangles(this.root);
  }

  public setPbrEnabled(enabled: boolean, metalRoughnessMap: THREE.Texture): void {
    this.chromeMat.roughnessMap = enabled ? metalRoughnessMap : null;
    this.paintMat.roughnessMap = enabled ? this.paintMaps.roughnessMap : null;
    this.paintMat.bumpMap = enabled ? this.paintMaps.bumpMap : null;
    this.chromeMat.needsUpdate = this.paintMat.needsUpdate = true;
  }

  public setReflectionsEnabled(enabled: boolean, envMap: THREE.Texture): void {
    this.reflectionsOn = enabled;
    this.chromeMat.envMap = enabled ? envMap : null;
    this.chromeMat.envMapIntensity = enabled ? 1.35 : 0;
    this.glassMat.envMap = enabled ? envMap : null;
    this.glassMat.envMapIntensity = enabled ? 1.45 : 0;
    this.paintMat.envMap = enabled ? envMap : null;
    this.paintMat.envMapIntensity = enabled ? 0.88 : 0;
    this.tireMat.envMap = enabled ? envMap : null;
    this.chromeMat.needsUpdate = this.glassMat.needsUpdate = this.paintMat.needsUpdate = this.tireMat.needsUpdate = true;
  }

  public setCockpitView(active: boolean): void {
    this.driver.setCockpitView(active);
  }

  public sync(state: VehicleState, nightFactor: number, waterLevel = 0): void {
    this.root.position.set(state.x, state.y, state.z);
    this.root.rotation.order = 'YXZ';
    this.root.rotation.set(state.pitch, state.yaw, state.roll);
    this.antennaPivot.rotation.set(state.antennaPitch, 0, state.antennaRoll);
    this.driver.sync(state);
    this.undercarriage.sync(state);

    this.paintMat.color.copy(this.basePaint).lerp(this.mudPaint, state.mudLevel * 0.55);
    this.paintMat.roughness = 0.34 - state.wetness * 0.18 + state.mudLevel * 0.42;
    this.paintMat.clearcoat = Math.max(0.15, 0.72 + state.wetness * 0.28 - state.mudLevel * 0.55);

    // Wet glossy rubber straight out of water, gradually drying back to dusty matte
    this.tireMat.color
      .copy(this.baseTire)
      .lerp(this.mudPaint, state.mudLevel * 0.48)
      .lerp(this.wetTire, state.wetness * 0.75);
    this.tireMat.roughness = 0.88 - state.wetness * 0.64 + state.mudLevel * 0.08;
    this.tireMat.envMapIntensity = this.reflectionsOn ? 0.08 + state.wetness * 0.92 : 0;
    this.tailMat.emissiveIntensity = state.braking ? 1.8 : state.headlightsOn ? 0.65 : 0.2;

    for (let i = 0; i < this.headLights.length; i++) {
      this.headLights[i].intensity = state.headlightsOn ? 12 + nightFactor * 26 : 0;
      const showCone = state.headlightsOn && nightFactor > 0.08;
      this.headCones[i].visible = showCone;
      if (showCone) {
        const sm = this.headCones[i].material as THREE.ShaderMaterial;
        sm.uniforms.uTime.value = performance.now() * 0.001;
        sm.uniforms.uIntensity.value = 0.16 + nightFactor * 0.22;
      }
    }
    for (let i = 0; i < 4; i++) {
      const ws = state.wheels[i];
      this.wheelGroups[i].position.set(ws.localX, ws.hubOffsetY, ws.localZ);
      this.wheelGroups[i].rotation.y = ws.steerAngle;
      this.wheelSpinners[i].rotation.x = ws.spinAngle;
    }

    this.reflRig.sync(state, this.reflectionsOn, waterLevel);
  }
}
