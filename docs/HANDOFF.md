# Session handoff

Last updated: 2026-12-06

## Current state

There is no active session owner. The explorer covers P1-01, P2-01, P3-01, P4-01, P4-02, and P5-01. Its directory uses the Manifold documentation structure and standard checker for P1-02. The initial room is (13, 19, 16) and the cutaway opens on Z = 16 so the example room is visible.

See [README.md](../README.md) for local use and [TESTING.md](TESTING.md) for verification. The project is local. Its scope is the starting lattice as recorded in D-001. D-014 and D-019 reconcile *The Cube design* and the screenplay with a 15.5-foot lattice pitch (403-foot lattice, 15.5-foot clearance, 434-foot shell) and a 14-foot clear chamber interior separated by a 1.5-foot mechanical crawlspace between opposing hatch doors. D-018 models prime-power traps, all four film trap mechanisms, threshold plaque inspection inside the crawlspace, and death-cam recovery.

Bridge cycle and Lattice motion share the 8-minute simulated cadence over a 24-hour (`180`-shift) cycle (`D-023`). The lone amber Bridge orbits a `162`-slot closed shell-gap circuit docking every `4` hours (`30` shifts) at each of the `6` face-center outer shell exits (`+Y`, `+X`, `+Z`, `-Y`, `-X`, `-Z`, rising vertically from `(14, 27, 0)` into `(14, 27, 14)` on shift `180`), while `20` disjoint sparse `2 × 5` internal veins—including `6` phase-aligned exit veins (`shifts 0, 30, 60, 90, 120, 150`) and `14` interior veins (`180` moving inner rooms + `20` internal vacancies; `17,557` total chambers, `181` active movers)—keep over `99%` of `[1..26]³` stationary without ever grazing the `434`-foot outer shell. First person lets boundary hatches open outward onto the dark `15.5`-foot exterior shell void (`Close Door A (Q)`). The 8-chapter presentation (`01 / 08`–`08 / 08`) uses low-profile top/bottom edge readout bars with steady zoom, transparent wireframe views for `#solve` (`05 / 08`), `#movement` (`06 / 08`), and `Exit alignment` (`08 / 08`), plus animated exit-passage chevrons when docked. D-016 gives the decoder fixed markers for the positions encoded by a room label. D-015 places the +Y exit on the side wall and makes Cube Z vertical across views.

## Verified

- The Node lattice suite checks every room's code and the reversibility and bounds of all six hatch directions.
- The documentation checker reports zero errors and warnings.
- Browser verification in Chromium confirmed zero console/WebGL errors across Overview, First person (plus hatch crossing), Bridge cycle (including alignment exit portal), Lattice motion, Presentation, and 375 px mobile layout. Other browsers and physical devices remain unverified.

## Session log

### Session 21: 2026-12-06: Film-matched chamber details, diffused lighting, shell-gap Bridge track, and 8-chapter tour

Refined hatch crossing camera clearance (`DOOR_OPEN_ANGLE = 1.72`), bolted the 3D threshold plaque flush to the crawlspace floor, rebuilt hatch doors with bronze crosses, stepped silver quadrants, and spinning straight levers, replaced freestanding ladders with recessed grout channels populated by instanced rungs, added backlit slatted crawlspace vents and clamped center seams, drafted cohesive architectural wall filigree panels, switched to a diffused 6-wall PMREM chamber environment (`createChamberEnvironmentMap`) with zero point lights, adopted a 24-hour (`180`-shift at `8` min/shift) sparse-vein + 6-exit orbital Bridge schedule (`181` active movers in `[1..26]³` + `162`-slot shell-gap circuit, `D-023`) with phase-aligned exit veins every 4 hours, added outer-edge void hatches in First person, and upgraded the 8-chapter presentation (`#solve`, `#movement`, wireframe exit veins + passage chevrons, and low-profile top/bottom edge readout bars with steady zoom).

### Session 20: 2026-12-05: Cinematic presentation upgrade

Added `src/cinema.mjs` for procedural PMREM studio reflections, brushed-metal and 3×3 pod PBR textures, per-instance HDR glow attributes, drifting atmospheric dust, and a buildless WebGL2 HDR post-processing pipeline (ACES Filmic tone mapping, bloom, anamorphic streak, vignette, and film grain). Upgraded the chamber interior (`src/chamber.mjs`) with shadow-casting lighting, machined metal hatch shrouds, normal-mapped frosted panels, hinged bulkhead doors, and cylindrical ladders; upgraded `src/outer-shell.mjs` with exterior megastructure exo-trusses and an illuminated exit portal; added `src/traps.mjs` and prime-power trap math in `src/lattice.mjs` with physical two-room hatch crossings, Overview hazard scan, and death-cam recovery (D-018); and restyled `index.html` and `site.css` as an optical telemetry console.

### Session 19: 2026-12-04: Sweep cutaways

Added X, Y, and Z cutaways with moving chambers and vacant slots drawn from the full-lattice schedule. See D-017.

### Session 18: 2026-12-04: Decoded room positions

Replaced the decoder’s interpolated triangle with fixed markers and signed X, Y, and Z changes. The motion chapters label their clock as simulated. See D-016.

### Session 17: 2026-12-04: Side-wall exit

Mapped Cube coordinates consistently across views and aligned the shared side-wall hatch with the bridge’s lateral docking position. See D-015.

### Session 16: 2026-12-04: Adopt the design scale

Applied D-014 to the shared room pitch, panel planes, shell boundary, and readouts. The tour identifies the design document as the source for the worked room code.

### Session 15: 2026-12-04: One-exit presentation

Read the supplied *The Cube design* document and added the cyclic code example to the unified presentation. The tour uses real simulation frames for the coordinated shift, locked docking, and open alignment. See P5-01 and D-013.

### Session 14: 2026-12-04: Air gap and shell

Drew the inner shell around the starting lattice and full motion view. The 15-foot air gap on each face gives a 420-foot shell interior. Checked that every scheduled motion fits inside it. See D-012.

### Session 13: 2026-12-04: Whole-lattice motion

Added exterior staging bays and staggered X, Y, and Z sweeps around the existing bridge circuit. Tests verify that all 17,577 chambers move and all slots return home at shift 182. The full and local previews share the same playback clock. See P4-02 and D-011.

### Session 12: 2026-12-04: Live bridge circuit

Implemented the local 182-shift circuit with continuous playback, discrete timeline navigation, and independent dock and exit-latch status. Unit tests verify each movement and both cycle landmarks. The explorer keeps motion isolated in Bridge cycle. See P4-01 and D-010.

See the [archive](archive/README.md) for earlier sessions.
