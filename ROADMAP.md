# Roadmap

IDs are permanent. Keep the evidence with each finished item.

## Phase 1: Starting lattice

- [x] P1-01 Present the full 26³ lattice with cutaways, digit-sum inspection, and first-person hatch traversal. Acceptance evidence lives in the [handoff](docs/HANDOFF.md).
- [x] P1-02 Adopt the Manifold documentation structure and run its checker in standard mode. See [verification](docs/TESTING.md).

## Phase 2: Physical room scale

- [x] P2-01 Model the set at 14 ft per side using the film and production references. Verify the opposing panel planes, full lattice span, and hatch traversal. See the [handoff](docs/HANDOFF.md).

## Phase 3: Automated survey

- [x] P3-01 Add wireframe cutaways and a looping presentation with randomly sampled rooms and derived grid statistics. See the [handoff](docs/HANDOFF.md).

## Phase 4: Motion prototype

- [x] P4-01 Animate the bridge-only circuit with playback, stepping, scrubbing, and separate docking and latch signals. See the [handoff](docs/HANDOFF.md).
- [x] P4-02 Add a whole-lattice preview in which every chamber moves and the starting state returns at shift 182. See D-011 and the [handoff](docs/HANDOFF.md).

## Phase 5: Unified presentation

- [x] P5-01 Tell the one-exit reconstruction in a single tour, with decoded room positions, simulated lattice shifts and sweep cutaways, bridge docking, and final exit alignment. See D-013 and the [handoff](docs/HANDOFF.md).

## Phase 6: Verification, CI, and documentation hardening

- [x] P6-01 Add syntax and static ES-module import integrity tests (`tests/syntax.test.mjs`, `tests/imports.test.mjs`) covering every `.mjs` file in `src/` and `tests/`. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P6-02 Add `package.json` (`npm test` fast set) and GitHub Actions CI (`.github/workflows/ci.yml`) running the Node test suites and `python3 tools/check_docs.py` on push and pull request. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P6-03 Upgrade Manifold documentation parity: reconcile `docs/ARCHITECTURE.md` and `docs/TESTING.md` with the 180-shift / 6-exit model (`D-023`–`D-025`), add a change-to-check matrix and known pitfalls to `docs/TESTING.md`, record held tensions (`T-NNN`) in `docs/DECISIONS.md`, and extend `tools/check_docs.py` to validate `src/` and `tests/` paths mentioned in docs. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P6-04 Add a headless Playwright WebGL smoke test (`tests/smoke.test.mjs`) with optional performance baseline logging exercising Overview, First person (plus hatch crossing), Bridge cycle, Lattice motion, Presentation chapters (`01 / 07`–`07 / 07`), and 375 px mobile layout with zero console/WebGL errors. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).

## Phase 7: Modularity, diagnostics, and static packaging

- [x] P7-01 Decompose `src/explorer.mjs` behind a thin coordinator facade into focused modules (`src/overview-scene.mjs`, `src/first-person.mjs`, `src/presentation.mjs`, `src/console-ui.mjs`) while preserving all public behavior and tests. See [architecture](docs/ARCHITECTURE.md) and the [handoff](docs/HANDOFF.md).
- [x] P7-02 Audit per-frame hot paths (`src/first-person.mjs`, `src/presentation.mjs`, `src/overview-scene.mjs`, `src/chamber.mjs`, `src/motion-scene.mjs`) to use preallocated scratch `Vector3` / `Object3D` / `Color` objects and enforce zero per-frame allocations via `tests/hot-path.test.mjs`. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P7-03 Add a toggleable in-app Debug HUD (`` ` `` key) reporting FPS, draw calls, triangles, active shader passes, mode, room coordinate, and shift tick (`createDebugHud` in `src/console-ui.mjs`). See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P7-04 Add a static release packager (`tools/build_static.mjs`) that copies shippable files into `build/` (excluding local `.mp4` captures and dev files) and injects `<link rel="modulepreload">` tags for `src/*.mjs`. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).

## Phase 8: First-person acoustics, physicality, and shareable routes

- [x] P8-01 Upgrade `src/audio.mjs` with procedural convolution reverb (`buildImpulseResponseSamples` + dual cross-fading `ConvolverNode`s) for tight metallic chamber acoustics vs. hollow shell-void acoustics, plus metallic footsteps and hatch clanks. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P8-02 Enhance first-person somatic input with frame-buffered mouse deltas, hatch-threshold peek/lean, crouch/crawl posture for threshold plaque inspection, and optional gamepad support (`src/first-person.mjs`, `tests/first-person.test.mjs`). See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P8-03 Add pure, sanitized URL deep-linking (`src/url-state.mjs` + `tests/url-state.test.mjs`) and a "Copy link" control to share any room, axis cut, shift tick, or presentation chapter. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P8-04 Add a pure-function route/ghost codec (`src/route-codec.mjs` + `tests/route-codec.test.mjs`) to record, export, and replay explorer paths through the lattice, with overview trail rendering and `?route=` URL sharing. See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).

## Phase 9: Immersion, survival, and release polish

- [x] P9-01 Add boot-throw trap probing (`F`) in `src/first-person.mjs`, `src/traps.mjs`, `src/chamber.mjs`, and `src/audio.mjs` with ballistic bounces, void drops, hatch clangs, and live adjacent-room trap triggering (`adjacent.traps`). See [testing](docs/TESTING.md) and the [handoff](docs/HANDOFF.md).
- [x] P9-02 Add manual vertical hatch climbing and descent for Floor (`4`) and Ceiling (`5`) hatches in First person.
- [x] P9-03 Add a live Cube shift countdown in First person tied to the 24-hour / 8-minute shift schedule with distant hydraulic rumble, vein-shift jolts, and a docked-Bridge escape objective.
- [x] P9-04 Add a Route / Ghost replay UI to import/export JSON routes via `src/route-codec.mjs` and scrub or replay recorded runs in Overview and First person.
- [x] P9-05 Expand trap aftermath visuals (scorched glow, acid floor pools, wire slicing glints) and subtle pre-trigger diegetic acoustic tells inside trapped rooms.
- [x] P9-06 Run full Manifold doc sync (`AGENTS.md`, `docs/HANDOFF.md`, `docs/ARCHITECTURE.md`) and verify the clean static release bundle via `npm run build`.
- [x] P9-07 Add a real First-person Bridge escape sequence gated on live shift docking status, gliding the camera through the open Bridge hatch into blinding white outer-shell light instead of snapping the hatch shut.

## Phase 10: Expanded trap repertoire and sensor triggers

- [x] P10-01 Add trap sensor types (`motion`, `sound`, `thermal`) in `src/lattice.mjs` (`TRAP_SENSORS`, `roomHazard().sensorType`) and wire sensor-aware boot-throw probing in `src/first-person.mjs` (cold leather boot triggers `motion` and loud-impact `sound` traps, but does not trigger `thermal` traps), with regression tests in `tests/lattice.test.mjs` and `tests/first-person.test.mjs`.
- [x] P10-02 Add the Laser / Plasma Grid trap (`laser-grid`, `thermal` sensor) in `src/traps.mjs`, `src/audio.mjs`, `src/lattice.mjs`, and `src/first-person.mjs`: flush wall emitters, capacitor whine and aiming scan, two-pass horizontal/vertical sweeping beams with glowing wall heat-scars, and clean cauterized 14-piece separation; generalize `TRAP_LAYOUT` coloring in `src/lattice.mjs` for variable `TRAP_TYPES.length`.
- [x] P10-03 Add the Cryo-Nitrogen Purge trap (`cryo-vent`, `thermal` sensor) in `src/traps.mjs`, `src/audio.mjs`, `src/lattice.mjs`, and `src/first-person.mjs`: hissing ceiling/floor louvers, cyan light shift, pooling cryogenic fog, growing ice crystals, and stiff frozen tip-over that shatters into translucent shards.
- [x] P10-04 Add the Gravity Inversion / Crusher trap (`gravity-well`, `motion` sensor) in `src/traps.mjs`, `src/audio.mjs`, `src/lattice.mjs`, and `src/first-person.mjs`: sub-bass hum and rising floor dust, `3×` G upward ceiling slam on the Verlet ragdoll, groaning ceiling hold, and drop back to the floor.
- [x] P10-05 Add the Arc-Flash Tesla Coils trap (`tesla-arc`, `motion` sensor) in `src/traps.mjs`, `src/audio.mjs`, `src/lattice.mjs`, and `src/first-person.mjs`: four telescoping wall electrodes with ozone crackle, 30 Hz procedural lightning arcs converging on the explorer with chamber strobing, and ragdoll convulsion with joint arc trails.
- [x] P10-06 Add the Acoustic Resonance Chamber trap (`sonic-shatter`, `sound` sensor) in `src/traps.mjs`, `src/audio.mjs`, `src/lattice.mjs`, and `src/first-person.mjs`: pulsing backlit wall panels, rising resonant sweep with camera micro-vibration, concentric standing-wave shells, and panel-shatter glass debris.
- [x] P10-07 Add the Piston / Wall Press trap (`wall-press`, `motion` sensor) in `src/traps.mjs`, `src/audio.mjs`, `src/lattice.mjs`, and `src/first-person.mjs`: hydraulic lock release, two massive ribbed steel bulkheads slamming inward with floor-track friction sparks, and slow groaning retraction.

## Phase 11: Survival / Hardcore puzzle mode

- [x] P11-01 Add a toggleable Survival / Hardcore mode (`index.html`, `site.css`, `src/explorer.mjs`, `src/first-person.mjs`) that hides automatic trap spoilers on `thresholdWarning`, disables Overview hazard scan and room-inspector prime-power hints, and locks exploration to First person. See [testing](docs/TESTING.md).
- [x] P11-02 Add an in-world prime-factoring scratchpad drawer (`src/console-ui.mjs`, `index.html`, `site.css`) to test 3-digit threshold codes manually without auto-revealing room safety.
- [x] P11-03 Track Survival run telemetry (elapsed time, rooms traversed, boot probes, traps survived) and display a shareable `?route=` escape summary card (`src/explorer.mjs`, `src/first-person.mjs`, `src/route-codec.mjs`, `tests/first-person.test.mjs`).
- [x] P11-04 Add an optional Ironman / permadeath toggle resetting to `(13, 19, 16)` or a randomized safe room on trap death or outer-shell void fall (`src/first-person.mjs`, `tests/first-person.test.mjs`).

## Phase 12: Live vein shifting and hatch-shear hazards in First person

- [x] P12-01 Wire First person's live shift schedule (`src/first-person.mjs`) to `src/lattice-motion.mjs` so each chamber knows its vein membership and live shifted coordinate (`tests/lattice-motion.test.mjs`, `tests/first-person.test.mjs`).
- [x] P12-02 Translate the explorer's occupied room coordinate when their vein shifts (refreshing adjacent codes, traps, exit docking, and route tracking) with directional inertial lurch and sustained rail rumble (`src/first-person.mjs`, `src/audio.mjs`, `src/explorer.mjs`).
- [x] P12-03 Implement the film's hatch-shear hazard when lingering inside an open crawlspace between a stationary room and a shifting vein or departing Bridge as the countdown reaches `0` (`src/first-person.mjs`, `src/chamber.mjs`, `src/traps.mjs`, `src/audio.mjs`).
- [x] P12-04 Add 8-second pre-shift visual tells inside moving vein rooms (seam vibration, amber status LED pulse, crawlspace warning) in `src/chamber.mjs` and `src/first-person.mjs`.

## Phase 13: Finite boots, retrieval, and bulkhead chalk marks

- [x] P13-01 Replace infinite throws with a 2-boot inventory (`left` / `right`) in `src/first-person.mjs` with a subtle HUD indicator (`index.html`, `site.css`) and floor pickup when a thrown boot lands safely (`tests/first-person.test.mjs`).
- [x] P13-02 Lose boots permanently for the run if dropped into the outer-shell void or destroyed by thermal/caustic/slicing traps (`flamethrower`, `acid-spray`, `laser-grid`, `razor-wire`), plus barefoot movement acoustics (`src/first-person.mjs`, `src/chamber.mjs`, `src/audio.mjs`, `tests/first-person.test.mjs`).
- [x] P13-03 Add bulkhead hatch chalk/scratch marks (`M` key cycling `SAFE`, `TRAP`, `VOID`, `CLEAR`) rendered procedurally on hatch surrounds in `src/chamber.mjs` and tracked per `[X, Y, Z, faceIndex]` (`src/first-person.mjs`, `src/explorer.mjs`).
- [x] P13-04 Persist hatch chalk marks in exported/imported route JSON (`src/route-codec.mjs`, `tests/route-codec.test.mjs`).

## Phase 14: Directional 3D spatial audio and dynamic chamber lighting

- [x] P14-01 Upgrade `src/audio.mjs` with Web Audio `AudioListener` pose sync and pooled HRTF `PannerNode` emitters driven by First-person camera orientation (`src/first-person.mjs`, `tests/audio.test.mjs`).
- [x] P14-02 Spatialize `trapTell`, `bootImpact`, `hatch`, and `trapSequence` cues in 3D chamber space so pre-trigger acoustic tells leak directionally from the specific hatch facing a trapped room (`src/audio.mjs`, `src/first-person.mjs`).
- [x] P14-03 Spatialize `shiftRumble` as a sweeping directional wave across the megastructure frame and add shaft/void acoustic coloration (`src/audio.mjs`).
- [x] P14-04 Add dynamic chamber backlit panel flicker, shift-triggered brownout dips, and subtle emergency lighting shifts in `src/chamber.mjs` and `src/cinema.mjs` (respecting `reducedMotion`).

## Phase 15: In-room 3D Ghost explorer for First-person route replay

- [x] P15-01 Build a translucent holographic 3D Ghost explorer mesh in `src/chamber.mjs` with walk, crouch, climb, and hatch-traversal pose interpolation.
- [x] P15-02 Add a pure timestamp-aware ghost timeline sampler in `src/route-codec.mjs` (`tests/route-codec.test.mjs`) mapping playback time to room, local position, facing yaw, and posture.
- [x] P15-03 Render the 3D Ghost inside `src/chamber.mjs` whenever the ghost occupies the player's current room or visible adjacent room through an open hatch (`src/explorer.mjs`, `src/first-person.mjs`).
- [x] P15-04 Add a `Ghost: Follow / Race` mode selector and live split-time delta (`+/- s`) in the Route panel (`index.html`, `site.css`, `src/explorer.mjs`) plus final Manifold doc sync (`python3 tools/check_docs.py`).

## Phase 16: Multiplayer and Twitch integration

- [ ] P16-01 Design a pure, strictly validated multiplayer sync protocol (peer join/leave, room coordinate, local pose, posture, Door A/B hatch states, boot throws, and chalk marks) and an opt-in room-code relay connector (`index.html`, `site.css`, `src/explorer.mjs`, `src/first-person.mjs`, `tests/first-person.test.mjs`), keeping zero network requests unless explicitly enabled.
- [ ] P16-02 Render live co-op peer explorers inside `src/chamber.mjs` when peers occupy the current or visible adjacent room (with per-peer color badges and nametags) and display live peer markers on the Overview lattice (`src/overview-scene.mjs`, `src/explorer.mjs`).
- [ ] P16-03 Synchronize shared Cube session state across peers — unified live shift countdown (`computeLiveShiftState`), shared trap trigger/aftermath states, and shared Bridge docking/escape notifications (`src/first-person.mjs`, `src/traps.mjs`, `src/explorer.mjs`).
- [ ] P16-04 Add an opt-in read-only Twitch chat WebSocket client with strict input sanitization, per-command cooldowns, and viewer interaction commands (`!shift`, `!flicker`, `!hint`, `!vote`) surfaced in a collapsible Twitch control drawer (`index.html`, `site.css`, `src/console-ui.mjs`, `src/explorer.mjs`).
- [ ] P16-05 Add Streamer / Spectator overlay controls (live poll ticker, safe-mode anti-grief filter, trigger cooldown HUD) and update `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, and `docs/TESTING.md` with the opt-in network trust boundaries (`python3 tools/check_docs.py`).

## Phase 17: Unified trap theatrics and sandbox preview

- [x] P17-01 Unify theatrical first-person → third-person death choreography across all 11 traps (`computeFirstPersonTrapBeat` in `src/first-person.mjs`) and route `setTargetPose` alignment to center-directed traps (`flamethrower`, `acid-spray`, `tesla-arc`, `razor-wire`) in `src/traps.mjs`.
- [x] P17-02 Add a Trap Sandbox / Preview launcher inside the Settings modal (disabled in Survival and Ironman modes) to inspect and trigger any of the 11 traps on demand.

## Phase 18: Module decomposition and release hygiene

- [x] P18-01 Split `src/traps.mjs` into `src/traps/` submodules and decompose `src/first-person.mjs` into movement/climbing, boot-probing, and death-cam/escape modules while preserving zero per-frame allocations (`tests/hot-path.test.mjs`).
- [x] P18-02 Expand `tests/smoke.test.mjs` to exercise `Enter room`, `Survival`/`Ironman`, and a live trap trigger, verify `npm run build` static packaging, and cut clean milestone commits.

## Phase 19: Replayability, canon mode, and persistent runs

- [x] P19-01 Add Seeded / Daily Cube Challenge Mode (`?seed=`) permuting non-reference room codes, trap assignments, and safe spawn rooms while keeping `FILM_ROOM` and `EXIT_DOCK_CODES` intact.
- [x] P19-02 Resolve held tension `T-001` with a **Canon 1-Exit vs. 6-Exit Patrol** toggle in the Settings modal (`src/lattice.mjs`, `src/bridge-cycle.mjs`, `src/first-person.mjs`).
- [x] P19-03 Persist triggered trap aftermath visuals and fallen explorer silhouettes per room coordinate for the duration of a non-Ironman run (`src/chamber.mjs`, `src/first-person.mjs`).

## Phase 20: Thermal diegetic tells and mobile First-person controls

- [x] P20-01 Add diegetic crawlspace visual tells for thermal traps (heat shimmer, frost condensation on Door B) and a limited warm probe option (`src/chamber.mjs`, `src/first-person.mjs`).
- [x] P20-02 Add opt-in touch/mobile First-person controls (virtual thumbstick + tap-to-interact/crouch/throw) under `(pointer: coarse)` (`src/first-person.mjs`, `index.html`, `site.css`).

## Phase 21: Stealth and acoustic mechanics

- [x] P21-01 Add player noise emission model (sprint, walk, crouch, crawl, barefoot vs. booted, and hatch slam/creak) gating `sound`-sensor traps so slow crouch/crawl or barefoot movement can sneak past acoustic triggers (`src/first-person/movement.mjs`, `src/first-person.mjs`).
- [x] P21-02 Add quiet-latch hatch opening (hold `C` + `E` to slowly unseal Door A/B with reduced acoustic signature) vs. loud fast-crank opening that can alert adjacent `sound`-sensor traps (`src/first-person.mjs`, `src/audio.mjs`).
- [x] P21-03 Add diegetic acoustic HUD & somatic feedback (subtle noise-floor meter on `[data-boot-hud]` / console bezel, breath-hold steadiness on `Shift` while crouching, and audible heartbeat/breathing intensity when inside an armed chamber) (`src/audio.mjs`, `src/first-person.mjs`, `index.html`, `site.css`).
- [x] P21-04 Add acoustic decoy/echo interactions: thrown boots and metallic wall knocks (`K` or knock action) propagate sound waves that test or bait `sound`-sensor traps and reveal hollow vs. void faces by echo decay (`src/first-person/boot-probe.mjs`, `src/audio.mjs`).

## Phase 22: Acoustic, thermal, and mechanical trap expansion (Batch 1)

- [x] P22-01 Implement `pendulum-scythes` ("Counterweighted pendulum blades", `sound` sensor) with overhead track drop/bisecting arcs in `src/traps/rig-acoustic.mjs`, `src/lattice.mjs`, `src/ragdoll.mjs`, and `src/audio.mjs`.
- [x] P22-02 Implement `shrapnel-vortex` ("Centrifugal glass tornado", `sound` sensor) with floor louvers, swirling glass shard ribbon, and floor scatter aftermath.
- [x] P22-03 Implement `needle-loom` ("Acoustic tension harp wires", `sound` sensor) with sympathetic piano-wire grid constriction and clean slice aftermath.
- [x] P22-04 Implement `steam-autoclave` ("Superheated steam autoclave", `thermal` sensor) with Door B condensation tell, manifold steam fill, blistering collapse, and relief wisps.
- [x] P22-05 Implement `induction-furnace` ("Infrared induction kiln", `thermal` sensor) with Door B heat shimmer tell, glowing wall coils, 120 Hz transformer hum, and char aftermath.
- [x] P22-06 Implement `floor-maw` ("Iris pit & counter-auger", `motion` sensor) with collapsing 3×3 floor diaphragm plates, counter-rotating teeth sparks, and resealing pit aftermath.

## Phase 23: Cinema-homage and spectacle trap expansion (Batch 2)

- [x] P23-01 Implement `flood-chamber` ("Submersion flood lock", `motion` sensor) with rising caustic water plane, underwater low-pass audio sweep, floating/sinking ragdoll, and drain sheen in `src/traps/rig-cinema.mjs`, `src/ragdoll.mjs`, and `src/audio.mjs`.
- [x] P23-02 Implement `sentinel-sphere` ("Silver sentinel drill sphere", `sound` sensor, *Phantasm* homage) with flying chrome sphere figure-eights, twin-prong forehead drill impact, and arterial exhaust jet.
- [x] P23-03 Implement `gamma-pulse` ("Cherenkov radiation purge", `thermal` sensor) with lead shutter reveal, Cherenkov-blue core glow, Geiger roar, and blistered collapse.
- [x] P23-04 Implement `abyss-drop` ("Bottomless shaft drop", `motion` sensor) with four-corner floor bolt shear, endless vertical megastructure plunge, overhead tumbling ragdoll view, and slab reseal.
- [x] P23-05 Implement `sentry-turrets` ("Automated .50-cal turrets", `motion` sensor) with ceiling corner pods, dual laser rangefinder lock-on, muzzle-flash tracers, and brass casing scatter.
- [x] P23-06 Implement `hemorrhage-dart` ("Hyperbaric bloat dart", `thermal` sensor, *The Boys* homage) with pinhole bio-dart strike, third-person limb/torso inflation, and bursting crimson splatter.

## Phase 24: Horror cinema traps (Batch 3)

- [x] P24-01 Implement `vacuum-breach` ("Hull-breach vacuum grate", `motion` sensor, *Alien: Resurrection / Total Recall* homage) with iris shutter grate, hurricane intake streaks, and crimson extrusion ribbons in `src/traps/rig-horror.mjs`.
- [x] P24-02 Implement `iron-maiden` ("Pneumatic iron maiden", `motion` sensor, *Sleepy Hollow* homage) with rising spiked clamshell halves, hollow iron slam, seam blood drips, and face-down flop aftermath.
- [x] P24-03 Implement `locust-swarm` ("Flesh-eating micro-swarm", `sound` sensor, *The Mummy* homage) with 320 metallic micro-scarabs erupting from corner vents, vortex flesh-strip to clean skeleton, and vent retreat.
- [x] P24-04 Implement `mangle-rollers` ("The mangle rollers", `motion` sensor, *The Mangler / Final Destination* homage) with counter-rotating spiked floor crushing drums and spark/mist spray.
- [x] P24-05 Implement `kinetic-railgun` ("Electromagnetic railgun", `thermal` sensor, *Eraser / The Expanse* homage) with charging twin-rail barrel, hypersonic tungsten slug, torso hole, and molten crater.
- [x] P24-06 Implement `centrifuge-room` ("High-G centrifuge room", `sound` sensor, *Event Horizon / Cube Zero* homage) with violent chamber spin blur, wall-pin shear, and dead-stop peel-off.
