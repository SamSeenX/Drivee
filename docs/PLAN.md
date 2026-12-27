# Drivee: Browser Off-Road Exploration Game Plan

## Goal
Build a relaxing, painterly Three.js off-road exploration game inspired by *The Beaten Track* that loads instantly in the browser and holds a steady 60 FPS on modest laptops.

Visual references live in `vision/` (indexed in `vision/README.md`).

## Stack & Project Structure
- **Build tool**: Vite + Three.js (TypeScript recommended, or modular Vanilla JS with JSDoc)
- **Modularity**: Every code file stays under 200 lines (`src/core/`, `src/world/`, `src/vehicle/`, `src/shaders/`, `src/audio/`, `src/ui/`)
- **Persistence**: IndexedDB for persistent trail heatmaps, discovered campsites, and truck customization
- **Audio**: Procedural Web Audio API engine sound, ambient wind, water, rain, and adaptive chords

## Visual Palette (Derived from `vision/`)
- **Sunlit grass / meadow**: warm lime-gold (`#a8c448` to `#c8cf55`)
- **Cool shadows / pine depth**: muted teal-indigo (`#2b4a52`)
- **Water**: shallow clear teal (`#4fa1a6`), milky glacier blue, tea-brown bog
- **Hero truck**: matte/satin rust-orange (`#e07b32`) with dark charcoal trim
- **UI panels**: dark forest-teal (`#142a2e`) with rust-orange (`#e88a3a`) accents and cream text (`#f3ede0`)

## Core Architecture Decisions
1. **Bounded seeded island instead of infinite world**: A deterministic `1.6km x 1.6km` island driven by a string/numeric seed guarantees cohesive biome transitions, scenic sightlines, river valleys, and compact persistence.
2. **Two-layer tire track system**:
   - Rolling camera-centered `1024x1024` wear render target for crisp real-time ruts and grass flattening under the wheels.
   - Low-res persistent `Uint8Array` heatmap stored in IndexedDB so heavily driven routes permanently turn grass into dirt paths.
3. **Custom 4-wheel spring-damper controller**: Fixed-timestep (`60 Hz`) suspension math with low center of mass, soft anti-flip torque, and selectable `2WD / 4WD / Low-Range` gearing.
4. **Caves & arches as separate meshes**: Placed over carved heightmap openings rather than pretending a 2D heightmap can create overhangs.
5. **Minimal HUD**: No constant minimap or glowing waypoints. Discovery uses a toggleable fog-of-war paper map (`M`) plus an opt-in `F3` debug HUD.

## Phased Build Plan

### Phase 1: Vertical Slice (Nail Feel & Look)
- Vite + Three.js scaffold with modular folders under 200 lines per file.
- Single seeded valley (`400m x 400m`) with warm sunlight, cool hemisphere shadows, exponential horizon haze, shallow river, and fluffy painterly trees.
- Custom 4-wheel spring-damper 4x4 with Hi/Lo gearing, whip antenna sway, volumetric headlights, and chase/hood cameras.
- Instanced curved grass blades swaying in wind and flattening under the rolling wear texture.
- **F3 Debug HUD** built from day one to monitor FPS, frame time, draw calls, triangles, and vehicle telemetry.

### Phase 2: Seeded Multi-Biome Island, Water & Weather
- Expand terrain generator to the full `1.6km x 1.6km` seeded island with chunked LOD (meadow, pine forest, blossom grove, cracked desert flat, rocky coast, glacier).
- Animated river/water shader with biome colors, splash particles, and mud/dust coating that rinses off in water or rain.
- Persistent trail-wear grid in IndexedDB, compressed day-night cycle, and dynamic weather (fog, rain streaks, dust storm, snow).

### Phase 3: Exploration Loop, Winch & Audio
- Winch mechanic (auto-target nearest tree/rock with tension cable and pull force).
- Toggleable fog-of-war paper map (`M`) revealing only driven paths.
- Hidden landmarks and campsites with simple cargo hauling (planks/crates) to claim camps, spawn colorful A-frame tents, name them, and enable fast travel.
- Procedural Web Audio engine (RPM + gear load) and biome ambient beds.

### Phase 4: Home Garage, Input & Modular Caves
- Home Garage UI (`vision/09_home_garage_ui.jpg`) with multiple stylized rigs, paints, liveries, decals, and headlight tints.
- Photo Mode, Gamepad API controller support, cruise control, and optional touch controls.
- Modular cave tunnels and sea arches.

### Phase 5: Optional Shared World
- Sync persistent trail heatmaps, discovered campsite names, and async/live ghost rigs via Cloudflare Workers or Supabase with zero login wall.

## F3 Debug HUD Spec
Toggled cleanly with the `F3` key (`e.preventDefault()` to avoid browser conflicts, or fallback to backtick). Hidden by default so the screen stays pure.

Metrics displayed in a compact corner overlay:
- **Performance**: FPS (current, 1% low / min, rolling average), frame time in ms (update vs render), WebGL draw calls, triangles, active geometries/textures.
- **World & Streaming**: Current seed, active biome, player coordinates `(x, y, z)`, loaded terrain chunks / culled chunks, active instanced grass blades, particle count.
- **Vehicle Physics**: Speed (`km/h`), current gear (`2H / 4H / 4L / R`), wheel slip / grounded state (FL, FR, RL, RR), suspension compression bars, pitch/roll angle, mud/wetness %, winch state.
- **Environment**: Time of day, weather state, dynamic DPR scale.
- **Quick Debug Toggles** (dev convenience): Wireframe toggle, time-of-day scrubber, regenerate with new seed, freeze camera.
