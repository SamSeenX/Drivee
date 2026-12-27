# Seeded Procedural Landscape & 60 FPS Performance Plan

## 1. Deterministic Seed-Based Landscape Generation
Every piece of the world derives from a single seed (for example `"pine-valley-42"` or a 32-bit integer) using a fast PRNG (`Mulberry32` or `SFC32`) plus seeded 2D Simplex/OpenSimplex noise.

The exact same seed always generates the same terrain, rivers, biomes, trees, rocks, and hidden campsites. Sharing a seed lets players explore or compare the exact same island with zero server storage.

### Layered Height & Biome Pipeline
1. **Macro Island Mask**
   - Radial falloff curve ensures a natural coastline surrounded by water/fog, keeping players inside a crafted `1.6km x 1.6km` boundary without invisible walls.
2. **Domain-Warped Elevation**
   - Low-frequency FBM noise warps coordinates before sampling ridge/valley noise so hills flow organically like painted landscapes instead of repetitive grid bumps.
3. **Biome Climate Maps**
   - Two low-frequency seeded noise fields: **temperature** and **moisture**, combined with **elevation** and **slope**.
   - Maps smoothly into:
     - *Meadow*: gentle low slopes, moderate moisture, tall golden-lime grass.
     - *Pine Forest*: cool slopes, mid elevation, dense conifer clusters, needle dirt.
     - *Blossom Grove*: sheltered flat clearings seeded near campsites.
     - *Cracked Desert Flat*: hot, dry basins with low relief (`vision/08_desert_dust_storm.jpg`).
     - *Glacier / Alpine*: high cold peaks with snow and rocky ridges.
     - *Rocky Coast / Bog*: near-sea-level sand, wet pebbles, tea-brown water pockets.
4. **Carved River Network**
   - Run short downhill flow paths from high peaks to the sea on the macro grid.
   - Smoothly lower terrain along each river spline so rivers sit naturally in valleys with driveable shallow crossings and gentle banks.
5. **Deterministic Prop & Landmark Placement**
   - **Poisson-disc or jittered grid scatter** per chunk (seeded by `hash(seed, chunkX, chunkZ)`) so trees and rocks never overlap awkwardly.
   - Clearance checks prevent props from spawning inside river channels, campsite clearings, or ultra-steep cliffs.
   - Landmarks (giant tree, stone circle, blossom clearing, outpost pad) are placed first in flat, high-visibility basins with natural sightlines from nearby ridges.

### Why a Web Worker Helps
- Chunk heightmaps and scatter matrices compute off the main thread in a Web Worker using transferable `Float32Array` buffers.
- The main thread only uploads finished buffers to Three.js, eliminating frame hitches when driving across chunk borders.

---

## 2. Targeting a Locked 60 FPS in the Browser

### Budget Targets (16.6 ms per frame)
- **JS Simulation & Physics**: `< 2.5 ms`
- **CPU Draw-Call Prep**: `< 3.0 ms`
- **GPU Rendering**: `< 9.0 ms` (leaves headroom for integrated GPUs)
- **Draw Calls**: target `<= 80` per frame (hard ceiling `120`)
- **Triangles**: target `<= 350k` visible (hard ceiling `600k`)

### Key Optimizations
1. **Chunked Terrain with 2 to 3 LOD Rings**
   - Divide the island into `64m x 64m` or `128m x 128m` chunks.
   - Near chunks use full vertex density (`65x65`), mid chunks drop to `33x33`, far hills drop to `17x17`.
   - Use **frustum culling** plus exponential aerial fog so distant chunks fade out cleanly instead of popping.
2. **GPU-Driven Instanced Grass**
   - Never create individual grass meshes or update thousands of matrices on the CPU every frame.
   - Use 1 to 2 `InstancedMesh` patches locked in a grid around the camera (`wrap/snap` in vertex shader).
   - Compute height, wind sway, sunlight translucency, and tire flattening (via the rolling wear texture) entirely in GLSL.
   - Fade blade height smoothly to zero at the grass radius edge (`55m to 85m`) so there is no hard ring line.
3. **Instanced Low-Poly Nature & Custom Normals**
   - Batch trees, pine needles, rocks, wildflowers, and pebbles with `InstancedMesh` per biome/type (1 draw call per species per chunk).
   - Share single low-poly geometries across the entire world and vary scale/rotation/tint via instance matrices and `setColorAt`.
4. **Adaptive Pixel Ratio (Dynamic Resolution)**
   - Cap DPR at `1.5` initially (`Math.min(window.devicePixelRatio, 1.5)`).
   - If rolling FPS drops below `52` for 2 seconds, gently step DPR down toward `1.0` (and optionally shorten grass distance). Step back up when headroom returns above `58`.
5. **Shadow Map Discipline**
   - Single `DirectionalLight` shadow map (`1024x1024` or `2048x2048` PCFSoft) centered in a tight box (`~70m`) around the truck, snapped to texel increments to prevent shimmering.
   - Disable shadows on grass blades and small pebbles. Only the truck, trees, rocks, and tents cast shadows.
6. **Particle Pooling**
   - Pre-allocate fixed `InstancedMesh` pools for dirt clods, dust puffs, water splashes, and rain streaks. Zero garbage collection spikes during driving.
7. **Memory & Disposal Hygiene**
   - Unload chunks outside the outer radius and call `.dispose()` on geometries/materials/textures not cached in the shared pool.
   - Reuse temporary `THREE.Vector3`, `Quaternion`, and `Matrix4` objects inside the `60 Hz` update loop to avoid GC pauses.
8. **Zero Heavy Texture Downloads**
   - Use vertex colors, procedural noise/canvas textures generated at boot, and flat-to-satin painterly shaders. Total initial load stays tiny and fast.
