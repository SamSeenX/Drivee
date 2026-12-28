import './ui/styles.css';
import * as THREE from 'three';
import { InputManager } from './core/input';
import { PerfMonitor } from './core/perfMonitor';
import { loadDebugPrefs, saveDebugPrefs } from './core/debugPrefs';
import { ValleyTerrain } from './world/terrainMath';
import { WorldSurface } from './world/obstacles';
import { WearMap } from './world/wearMap';
import { createFakeSkyEnvMap, createProceduralPbrMaps } from './world/pbrMaps';
import { SkyAndFog } from './world/skyAndFog';
import { AtmosphereParticles } from './world/atmosphereParticles';
import { TerrainMesh } from './world/terrainMesh';
import { PlanarWaterReflection } from './world/planarWater';
import { ChunkManager } from './world/chunkManager';
import { WorldProps } from './world/trees';
import { GodRays } from './world/godRays';
import { GroundFoliage } from './world/groundFoliage';
import { SakuraPetals } from './world/sakuraPetals';
import { ShorelineDetails } from './world/shoreline';
import { ContactAo } from './world/contactAo';
import { GrassField } from './world/grass';
import { TruckModel } from './vehicle/truckModel';
import { TruckPhysics } from './vehicle/truckPhysics';
import { PhysicsDebugDraw } from './vehicle/debugDraw';
import { WinchSystem } from './vehicle/winchSystem';
import { VEHICLE_PROFILES } from './vehicle/vehicleProfiles';
import { CameraRig } from './vehicle/cameraRig';
import { ParticlePool } from './vehicle/particles';
import { MinimalHud } from './ui/hud';
import { DebugHud } from './ui/debugHud';

function showErrorToast(message: string): void {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}
window.onerror = (msg) => showErrorToast(`Runtime error: ${String(msg)}`);
window.onunhandledrejection = (e) => showErrorToast(`Async error: ${String(e.reason)}`);

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const perfMonitor = new PerfMonitor(Math.min(window.devicePixelRatio, 1.5));
renderer.setPixelRatio(perfMonitor.currentDpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.25, 650);

const terrain = new ValleyTerrain('pine-valley-42');
const surface = new WorldSurface(terrain);
const wearMap = new WearMap();
const pbrMaps = createProceduralPbrMaps();
const skyEnv = createFakeSkyEnvMap(renderer);
const sky = new SkyAndFog(scene);
const terrainMesh = new TerrainMesh(terrain, wearMap, pbrMaps);
const planarWater = new PlanarWaterReflection();
const chunks = new ChunkManager(surface, terrainMesh);
scene.add(chunks.group, planarWater.mesh, terrainMesh.waterMesh);

const props = new WorldProps(surface);
scene.add(props.group);
const godRays = new GodRays(terrain, -26, 28);
scene.add(godRays.mesh);
const groundFoliage = new GroundFoliage(surface);
scene.add(groundFoliage.group);
const sakuraPetals = new SakuraPetals(props.sakuraAnchors, terrain.seedNum);
scene.add(sakuraPetals.points);
const shoreline = new ShorelineDetails(surface);
scene.add(shoreline.group);
const contactAo = new ContactAo(surface);
scene.add(contactAo.group);
const grass = new GrassField(surface, wearMap);
scene.add(grass.group);
const truckPhysics = new TruckPhysics(surface);
const debugDraw = new PhysicsDebugDraw();
const winch = new WinchSystem();
const truckModel = new TruckModel();
scene.add(truckModel.root, truckModel.reflectionRoot, winch.group, debugDraw.group);
const particles = new ParticlePool();
scene.add(particles.mesh);
const atmosphere = new AtmosphereParticles();
scene.add(atmosphere.points);
const cameraRig = new CameraRig();
cameraRig.snapTo(truckPhysics.state);

const prefs = loadDebugPrefs();
let elapsed = 0;

function applyVisualPrefs(): void {
  terrainMesh.setWireframe(prefs.wireframe);
  terrainMesh.setPbrEnabled(prefs.pbrEnabled);
  terrainMesh.setReflectionsEnabled(prefs.reflectionsEnabled);
  planarWater.setEnabled(prefs.reflectionsEnabled);
  truckModel.setPbrEnabled(prefs.pbrEnabled, pbrMaps.metalRoughness);
  truckModel.setReflectionsEnabled(prefs.reflectionsEnabled, skyEnv.texture);
  truckModel.setCarModel(prefs.carModel);
  const vp = VEHICLE_PROFILES[prefs.carModel];
  truckPhysics.setWheelGeometry(vp.trackX, vp.frontZ, vp.rearZ, vp.wheelScale);
  truckPhysics.setSuspensionTuning(
    prefs.springStiffness,
    prefs.springDamping,
    prefs.springLength,
    prefs.swayScale,
    prefs.tireGrip,
  );
  sky.setFogDensity(prefs.fogDensity);
  contactAo.setEnabled(prefs.aoEnabled);
  debugDraw.setEnabled(prefs.debugDraw);
  scene.environment = null;
  debugHud.syncToggleStates(
    prefs.aoEnabled,
    prefs.wireframe,
    prefs.pbrEnabled,
    prefs.reflectionsEnabled,
    prefs.debugDraw,
    prefs.carModel,
    {
      stiffness: prefs.springStiffness,
      damping: prefs.springDamping,
      length: prefs.springLength,
      sway: prefs.swayScale,
      grip: prefs.tireGrip,
      fog: prefs.fogDensity,
    },
  );
  saveDebugPrefs(prefs);
}

const hud = new MinimalHud(app);
const debugHud = new DebugHud(app, {
  onToggleWireframe: () => { prefs.wireframe = !prefs.wireframe; applyVisualPrefs(); },
  onToggleAo: () => { prefs.aoEnabled = !prefs.aoEnabled; applyVisualPrefs(); },
  onTogglePbr: () => { prefs.pbrEnabled = !prefs.pbrEnabled; applyVisualPrefs(); },
  onToggleReflections: () => { prefs.reflectionsEnabled = !prefs.reflectionsEnabled; applyVisualPrefs(); },
  onToggleDebugDraw: () => { prefs.debugDraw = !prefs.debugDraw; applyVisualPrefs(); },
  onSelectModel: (model) => {
    prefs.carModel = model;
    const p = VEHICLE_PROFILES[model];
    prefs.springStiffness = p.stiffness;
    prefs.springDamping = p.damping;
    prefs.springLength = p.springLength;
    prefs.swayScale = p.sway;
    prefs.tireGrip = p.grip;
    applyVisualPrefs();
  },
  onTuningChange: (vals) => {
    prefs.springStiffness = vals.stiffness;
    prefs.springDamping = vals.damping;
    prefs.springLength = vals.length;
    prefs.swayScale = vals.sway;
    prefs.tireGrip = vals.grip;
    prefs.fogDensity = vals.fog;
    truckPhysics.setSuspensionTuning(vals.stiffness, vals.damping, vals.length, vals.sway, vals.grip);
    sky.setFogDensity(vals.fog);
    saveDebugPrefs(prefs);
  },
  onResetTruck: resetTruck,
  onTimeChange: (v) => { prefs.timeOfDay = v; saveDebugPrefs(prefs); },
});
debugHud.setVisible(prefs.debugOpen);
applyVisualPrefs();

function resetTruck(): void {
  winch.release();
  truckPhysics.reset();
  wearMap.clear();
  cameraRig.snapTo(truckPhysics.state);
}

const input = new InputManager({
  onToggleDebug: () => { prefs.debugOpen = debugHud.toggle(); saveDebugPrefs(prefs); },
  onCycleCamera: () => cameraRig.cycleMode(),
  onCycleDriveMode: () => truckPhysics.cycleDriveMode(),
  onToggleHeadlights: () => { truckPhysics.state.headlightsOn = !truckPhysics.state.headlightsOn; },
  onToggleParkingBrake: () => { truckPhysics.toggleParkingBrake(); },
  onToggleWinch: () => { winch.toggle(truckPhysics.state, surface); },
  onResetTruck: resetTruck,
  onToggleWireframe: () => { prefs.wireframe = !prefs.wireframe; applyVisualPrefs(); },
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let lastTime = performance.now();
let accumulator = 0;
let wearTimer = 0;
let debugTimer = 0;
let stuckTimer = 0;
const FIXED_DT = 1 / 60;
const sunDirTmp = new THREE.Vector3();
const camDirTmp = new THREE.Vector3();

function tick(now: number): void {
  requestAnimationFrame(tick);
  const rawDt = Math.min((now - lastTime) / 1000, 0.08);
  lastTime = now;
  elapsed += rawDt;

  const t0 = performance.now();
  const snap = input.sample();
  accumulator += rawDt;
  while (accumulator >= FIXED_DT) {
    truckPhysics.step(FIXED_DT, snap);
    winch.step(FIXED_DT, truckPhysics.state, surface, snap.throttle);
    accumulator -= FIXED_DT;
  }

  const s = truckPhysics.state;
  chunks.update(s.x, s.z);
  wearMap.recenter(s.x, s.z);
  wearTimer += rawDt;
  if (s.speedMs > 0.3 && wearTimer >= 0.065) {
    wearTimer = 0;
    for (const w of s.wheels) {
      if (w.grounded && !w.inWater) {
        wearMap.stampWheel(w.worldX, w.worldZ, s.yaw + w.steerAngle, 0.62, s.wetness, 0.62);
      }
    }
  }

  prefs.timeOfDay = (prefs.timeOfDay + rawDt / 1200) % 1;
  const nightFactor = Math.max(0, Math.min(1, 1 - Math.sin((prefs.timeOfDay - 0.25) * Math.PI * 2) * 2.2 - 0.1));

  sky.update(elapsed, prefs.timeOfDay, s.x, s.y, s.z);
  sunDirTmp.copy(sky.sunLight.position).sub(sky.sunLight.target.position).normalize();
  props.updateSun(sunDirTmp);
  planarWater.follow(s.x, s.z);
  terrainMesh.update(elapsed, sky.fog.color, sunDirTmp, s.x, s.y, s.z);
  cameraRig.update(rawDt, camera, s, surface);
  camera.getWorldDirection(camDirTmp);
  const lightLevel = Math.max(0, Math.min(1, 1 - nightFactor));
  grass.update(elapsed, s.x, s.y, s.z, s.yaw, camera.position, camDirTmp, sunDirTmp, sky.fog.color, sky.fog.density, lightLevel);
  shoreline.update(elapsed, sky.fog.color, sky.fog.density, lightLevel);
  sakuraPetals.update(elapsed, sky.fog.color, sky.fog.density, lightLevel);
  godRays.update(elapsed, sunDirTmp, nightFactor);
  truckModel.setCockpitView(cameraRig.mode === 'hood');
  truckModel.sync(s, nightFactor, 0.0);
  contactAo.update(s);
  debugDraw.update(s, surface, VEHICLE_PROFILES[prefs.carModel].wheelScale);
  particles.update(rawDt, s);
  const currentBiome = terrain.sample(s.x, s.z).biome;
  atmosphere.update(elapsed, s.x, s.y, s.z, nightFactor, currentBiome);
  hud.update(s, cameraRig.mode, winch.active);
  const slopeAngle = Math.max(Math.abs(s.pitch), Math.abs(s.roll));
  const tryingHard = Math.abs(snap.throttle) > 0.35 && !s.parkingBrake && !winch.active && s.speedMs < 0.85 && slopeAngle > 0.36;
  if (tryingHard) {
    stuckTimer = Math.min(3, stuckTimer + rawDt);
  } else if (winch.active || s.speedMs > 1.6) {
    stuckTimer = 0;
  } else {
    stuckTimer = Math.max(0, stuckTimer - rawDt * 0.8);
  }
  hud.setWinchPrompt(stuckTimer >= 1.5);

  const updateMs = performance.now() - t0;
  const t1 = performance.now();
  renderer.render(scene, camera);
  const renderMs = performance.now() - t1;

  const perf = perfMonitor.record(rawDt, (nextDpr) => renderer.setPixelRatio(nextDpr));
  debugTimer += rawDt;
  if (debugHud.isVisible() && debugTimer > 0.1) {
    debugTimer = 0;
    debugHud.update({
      fps: perf.fps, avgFps: perf.avgFps, low1Fps: perf.low1Fps,
      updateMs, renderMs,
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
      dpr: perfMonitor.currentDpr, seed: terrain.seedString,
      biome: terrain.sample(s.x, s.z).biome, grassCount: grass.count,
      particleCount: particles.activeCount,
      carTriangles: truckModel.carTriangles,
      carModelLabel: truckModel.activeModelLabel,
      timeOfDay: prefs.timeOfDay, vehicle: s,
    });
  }
}

requestAnimationFrame(tick);
