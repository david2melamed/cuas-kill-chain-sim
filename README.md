# C-UAS Kill-Chain Simulator

Browser-based 2D engineering workbench for layered counter-UAS perimeter defense and defense economics. The app is a Vite + React + TypeScript client with an HTML5 canvas tactical plot. It runs entirely in the browser; no backend is required.

The protected asset sits at the origin of a 2,500 m polar plot. Operators place sensors, directional EW, and kinetic interceptors, then fly a configurable threat wave through the kill chain:

**DETECT → JAM / SPOOF → INTERCEPT → LEAK**

## Kill-chain and economics model

The simulation engine in `src/sim/` is decoupled from the UI and advances on a fixed `dt = 50 ms` timestep. An optional integer seed makes detection geometry, spawn bearings, jam rolls, and intercept Pk draws reproducible.

| Layer | Role | Key parameters |
| --- | --- | --- |
| Medium-range radar | 360° cueing | 2,000 m, $250k CapEx, 0.5 s lock |
| Optical / acoustic | Low-RCS FPV cueing | 900 m, $45k CapEx, 0.3 s lock |
| Directional EW jammer | RF defeat | 1,200 m, 70° sector, $120k, $0 per engagement, 6 simultaneous tracks |
| Interceptor drone | Cheap kinetic | 1,400 m, 75 m/s, $80k CapEx, $5,000 salvo, magazine 12, Pk 0.85 |
| C-UAS turret | High-Pk kinetic | 1,800 m, 220 m/s, $600k CapEx, $35,000 salvo, magazine 6, Pk 0.92 |

Threat classes:

- **RF FPV** — 32 m/s, $800, vulnerable to EW.
- **Fiber-optic FPV** — 28 m/s, $2,200, EW-immune. These tracks force kinetic shots and dominate cost-per-kill.
- **One-way attack (Shahed-class)** — 52 m/s, $30,000, 25% jam effectiveness, higher engagement priority.

EW applies a continuous jam probability while a detected RF track remains inside the sector. Jammed drones drift off-axis and leave the fight. Fiber-optic drones are never assigned to a jammer. Kinetic launchers engage detected threats that are EW-immune or no longer held by EW, preferring cheaper in-range magazines and never double-firing a track unless a prior shot misses. The turret holds expensive shots while cheaper interceptors still have ammunition and the track is outside the last-ditch ring, except against OWA threats.

Economics are computed live:

- **Attacker spend** — unit cost of the launched wave.
- **Defender spend** — munitions only, or munitions plus 1% of deployed CapEx.
- **Exchange ratio** — defender spend : attacker spend.
- **Cost-per-kill** — munitions spend divided by EW + kinetic kills. EW kills contribute $0 marginal cost.
- **Leak rate** — leaked tracks divided by launched tracks.

Three presets boot the workbench:

1. **FOB Baseline** — mixed 18-drone wave against a balanced three-layer laydown. This is the default boot state.
2. **Saturation Swarm** — 45 drones against a thin magazine.
3. **Fiber-Optic Raid** — EW-immune raid that punishes an EW-heavy, kinetic-poor defense.

## Architecture

```
src/sim/          Deterministic engine, catalogs, economics, presets, export
src/render/       Retina canvas cartography
src/ui/           Command bar, config drawer, telemetry rail
src/App.tsx       Transport loop, placement, selection
```

The UI never mutates world state except through the `Simulation` class. Canvas drawing is a pure projection of `SimSnapshot`.

## Local setup

```bash
npm install
npm run dev
```

Then open the printed localhost URL. Useful scripts:

```bash
npm run test    # Vitest coverage of detection, EW immunity, kinetics, economics, seeded replay
npm run build   # Typecheck + production bundle
npm run preview
```

Controls: **Play / Pause**, **Step +1s**, **1× / 2× / 4×**, click a catalog item to place, **R** rotates EW, **Esc** cancels, click a node to inspect or move, **Export** writes JSON or CSV.

## License

MIT. See [LICENSE](LICENSE).
