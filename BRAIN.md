# BRAIN

## Architectural Philosophy
- Relaxing off-road driving with a soft painterly look (warm sunlight, cool teal shadows, exponential haze) and zero noisy HUD clutter.
- Every code file targets under 200 lines in cleanly separated directories (`core/`, `world/`, `vehicle/`, `ui/`).
- Deterministic seed-based generation (`Mulberry32` + domain-warped noise) drives terrain, river splines, biomes, and instanced props.

## Current Phase
- **Phase 1 (Vertical Slice)**: Single `440m x 440m` seeded valley, winding shallow river, starter blossom camp clearing, GPU-driven instanced grass with rolling wear texture ruts, custom 4-wheel spring-damper 4x4, volumetric headlights, pooled particles, minimal HUD, and `F3` telemetry overlay.
