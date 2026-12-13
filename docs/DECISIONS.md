# Decisions

## D-001 Use the original lattice (2026-12-03, status: accepted)

The [screenplay](https://imsdb.com/scripts/Cube.html) gives the estimated dimensions, the digit-sum rule, a label example, and a description of moving rooms and the bridge. The project models all 17,576 positions as traversable in the original arrangement. The labels outside the example are generated to obey the digit-sum rule. The complete trajectories and physical timing are unspecified. Revisit this decision if a future scope explicitly includes a documented illustrative movement model.

The prototype used normalized units. D-003 established the first physical scale. D-014 records the current scale. Leaven measures a room at 14 feet per side in the screenplay. In a [1998 interview](https://www.zetaminor.com/dvd/dvdreviews/cube.htm), Natali describes the physical set as one and a half 14-foot-square rooms. The [Canadian Society of Cinematographers](https://csc.ca/wp-content/uploads/2020/01/IssueWeb199905.pdf#page=21) reports a 15 × 15 ft structure. The sources leave the measurement convention unresolved. [Natali’s archive](https://www.vincenzo-natali.com/cube) includes production stills, concept art, storyboards, and script drafts.

## D-002 Serve a buildless, local explorer (2026-12-03, status: accepted)

The app uses static HTML, CSS, JavaScript modules, and a pinned Three.js distribution. Vendoring keeps the local experience independent of a CDN and requires retaining the upstream license and deliberately updating the version.

## D-003 Make the clear interior fourteen feet per side (2026-12-03, status: superseded by D-005)

The maintainer chooses the screenplay's 14-foot measurement for the reconstructed room. One world unit is one foot in both scenes. The overview represents 26 rooms at 14-foot pitch, yielding a 364-foot span on each axis under tight packing. That figure describes the model's lattice envelope. It leaves the fictional outer shell and space for movement outside the reconstruction.

The chamber combines geometrically patterned, backlit panels and six center hatches, based on the [production stills](https://www.vincenzo-natali.com/cube-bts-stills) and the [cinematographer's production account](https://csc.ca/wp-content/uploads/2020/01/IssueWeb199905.pdf#page=21). The hatch is modelled as a 3.25-foot square. Hatch dimensions, panel pattern, trim, ladder geometry, and color placement are reconstruction estimates.

## D-004 Use a slower first-person walking pace (2026-12-03, status: accepted)

The maintainer reports that the 14-foot room feels too small in first person. Set the eye 5 feet 3 inches above the floor and walk at 3 feet per second. A one-foot setback from each opposing panel leaves 12 walkable feet and a nominal four-second crossing. The setback leaves room in front of the ladder rungs. Tune the camera and pace against player feedback. D-005 updates the room span and crossing time.

## D-005 Use fifteen-foot rooms and a seventy-degree field of view (2026-12-03, status: scale superseded by D-014)

The maintainer chooses 15 feet between opposing panels and a slightly narrower view. Set the first-person vertical field of view to 70 degrees. A 15-foot pitch makes the packed lattice 390 feet per axis. With the walking pace and one-foot wall setback in D-004, the 13-foot walkable span takes about 4.3 seconds to cross.

## D-006 Expand the viewer with its controls (2026-12-03, status: accepted)

Request native full screen on the viewer, which contains the canvas and camera, cutaway, and hatch controls. Keep the selected coordinates in the expanded toolbar. Use a viewport-sized viewer when the native request is unavailable or denied, with the same exit action. Both presentations put the controls over the canvas so the scene uses the full available width and height.

## D-007 Capture the mouse for first-person play (2026-12-03, status: accepted)

Request pointer lock from a first-person entry or scene click. Moving the captured mouse steers the camera, and clicking targets the hatch at the crosshair. Escape releases the pointer until the next scene click. Window blur releases capture and clears movement keys. If capture was active when focus was lost, try restoring it on focus return. A browser may require a fresh click. Drag and keyboard look remain available without capture.

## D-008 Present the reconstruction as a research console (2026-12-03, status: accepted)

Use the fictional outside research team’s viewpoint for the interface. Viewport readouts show the selected cut, full lattice envelope, physical scale, and world axes. Room analysis shows the hatch code and decoded starting coordinate. Keep the film sources and reconstruction assumptions in collapsible model notes.

## D-009 Present geometry through a looping survey (2026-12-03, status: accepted)

Wireframe renders the cut lattice as shared grid lines so neighboring rooms share edges. The presentation surveys the full lattice and samples a different room on each consecutive pass. It uses a cutaway to expose the selected room, then shows its interior and reads out the room code, depth from the closest outer face in room steps, number of traversable hatches, and Euclidean offset of the room center from the lattice center. The presentation has no player input or pointer capture and restores the paused exploration view on exit. Reduced motion replaces camera travel with still views.

## D-010 Prototype the bridge circuit on a sixteen-minute shift cadence (2026-12-04, status: proposed)

The [screenplay](https://imsdb.com/scripts/Cube.html#:~:text=It%20must%20take%20days%20to%20complete%20a%20full%20cycle) estimates a cycle in days and says the lock opens at the starting alignment. It gives the bridge coordinate (14, 27, 14) and describes the room at (14, 26, 14) as one move from the bridge. Its digit-difference clue describes room displacement. The sources establish no interval or whole-lattice choreography.

For the first motion prototype, hold every chamber outside the bridge circuit fixed. In the Z = 14 plane, order the 14 rail positions by descending Y from 27 to 21 at X = 14, then by ascending Y from 21 to 27 at X = 15. The bridge begins at (14, 27, 14) and leaves an assumed exterior service slot (15, 27, 14) empty. At each tick, slide the next chamber on the ordered loop into the vacancy. The vacancy returns every 14 shifts and the 13 chambers rotate by one position per lap. The complete state repeats after 182 shifts.

Use 16 simulated minutes per shift, yielding a 48-hour, 32-minute full cycle. Prototype the bridge docking state separately from the exit latch. A scratch enumeration verifies that the bridge moves from (14, 26, 14) to its dock at shift 170 and that the starting alignment repeats at shift 182. In the prototype, open the exit only at full alignment, with the chambers stationary.

Keep chamber identity and hatch codes attached to the moving chamber. Resolve hatch neighbors from occupied slots, lock the moving chamber and its affected hatch connections during the slide, and carry a first-person occupant with the chamber. Provide an accelerated or stepped preview. The rail layout and timing are simulation assumptions.


The explorer now demonstrates the local circuit in a dedicated Bridge cycle view. Playback uses three seconds per modeled shift and interpolates one chamber's slide at the end of each shift. The timeline can step directly to docking or full alignment. The main explorer retains its starting-layout hatches pending a motion model shared with first person.

## D-011 Extend the preview to all chambers with exterior service bays (2026-12-04, status: accepted)

D-010 describes the local bridge circuit. The full-lattice preview keeps its 182-shift cadence and bridge docking at shift 170. Assign the original 17,576 grid chambers and the bridge persistent IDs. Run staggered X, Y, and Z sweeps, then reverse each lane within its sweep. Exterior bays provide temporary vacancies. Omit lanes that intersect the bridge circuit, and move the segments at lower Y along the two bridge runs into bays at the opposite end.

Exterior bays, sweep order, and phase offsets are reconstruction assumptions. The screenplay establishes moving rooms and digit-difference displacement clues. The preview derives its routes from the rail model. The ordinary cutaway and first-person exploration still use starting-layout adjacency.


## D-012 Enclose the lattice with one room of air clearance (2026-12-04, status: scale superseded by D-014)

Allow one 15-foot room of clearance from each face of the 390-foot starting lattice. This gives a 420-foot span between the inner faces of the shell. The air gap houses the motion preview’s staging bays. The overview and motion view draw the inner faces as a translucent outline so the air gap and moving rooms remain visible.

The [screenplay](https://imsdb.com/scripts/Cube.html#:~:text=The%20inner%20cube%20cannot%20be%20flushed) establishes a gap and has Leaven suggest one cube. The model uses the maintainer’s one-room clearance and the 15-foot room scale. Worth gives a 434-foot figure for the shell. This reconstruction defines the cavity dimensions and leaves the exterior dimensions and wall thickness unspecified.

## D-013 Present the one-exit reconstruction as a single tour (2026-12-04, status: accepted)

Worth identifies one door in the [screenplay](https://imsdb.com/scripts/Cube.html#:~:text=There%27s%20one%20door). The screenplay describes shifting chambers and a lock that opens at full alignment. The synchronized 16-minute cycle in D-010 and D-011 is the reconstruction's timetable.

The supplied *The Cube design* document describes successive cyclic digit differences and a 15.5-foot design slot. Its 26-room run and two clearance slots total 434 feet. The presentation keeps the 15-foot scale in D-005 and the 420-foot cavity in D-012. It illustrates the document's code example `517 478 565` with the successive signed increments and a returning path. That path is a worked code example. The whole-lattice display uses the collision-checked rail schedule in D-011.

The tour shows the shell, code example, room inspection, synchronized shifts, bridge docking at 170, and full alignment at 182. The motion chapters read existing frames and can start from either manual motion view without changing its saved timeline.

## D-014 Follow The Cube design for the fictional structure (2026-12-04, status: accepted)

Use the maintainer-supplied *The Cube design*, which credits mathematician David W. Pravica, as the source of truth for the fictional design. Where it conflicts with the screenplay or earlier project choices, use the document. It gives 26 slots per axis, 15.5-foot rooms, 15.5-foot clearance on each face, and a 434-foot shell. Model the 403-foot lattice and both clearance slots inside a shell boundary drawn as a surface. The document assigns 14 feet to the physical filming set. The room interior uses the fictional scale. At three feet per second with one foot of setback at each wall, the 13.5-foot walkable span takes 4.5 seconds.

Use the document’s digit sums and cyclic differences for the worked room route. The document leaves the vacancy count open and supplies no complete label list or shift timing. Keep the packed grid, generated codes, and rail schedule as explicit reconstruction choices. Use the screenplay for compatible details the document leaves open, including the single shell exit. This decision updates the dimensions in D-005, D-012, and D-013.

## D-015 Dock the bridge against a side wall (2026-12-04, status: accepted)

The [film’s ending](https://www.youtube.com/watch?v=MhrY-IU4kWc) shows Kazan exiting through a vertical hatch. Keep the screenplay’s bridge starting coordinate (14, 27, 14) from D-010. Use Cube Z for height and Cube +Y for the side wall. This is the model’s axis convention and maps Cube [X, Y, Z] to Three.js [Y, Z, X]. At docking, the hatch sits on the shell, directly in line with the bridge’s outward wall. The overview, cutaways, motion, and first-person floor and ceiling use that same orientation.

## D-016 Display decoded slots as fixed positions (2026-12-04, status: accepted)

The design document applies the three cyclic digit differences to each axis in succession. They telescope to zero, so the fourth listed position repeats the first. The document gives one sample label and leaves travel between slots, occupancy during travel, and shift timing unspecified. Use fixed markers for its three distinct positions, highlight each in order including the return, and show the signed coordinate change on each axis. The earlier interpolation in D-013 made the figure look like a physical triangular track. The separate motion chapters use the simulation in D-011 and label their time accordingly.

## D-017 Show the simulated sweeps in cross-section (2026-12-04, status: accepted)

After the whole-lattice view, sample the X, Y, and Z sweeps from the same collision-checked schedule in D-011. Show the first two in a Z = 13 plane and the third in a Y = 13 plane. Those planes keep the featured slides in the cutaway. Cyan chambers slide into the amber vacancy outlines, one lattice pitch along one axis. The cutaways read the existing positions and destinations and leave the manual timeline untouched. The simulation chapter can begin directly at `#movement`.

## D-018 Model canonical prime-power traps and physical hatch crossings (2026-12-05, status: accepted)

In the [screenplay](https://imsdb.com/scripts/Cube.html), Leaven establishes that a room is trapped when any of its three hatch numbers is a power of a prime ($p^k$ for prime $p$ and $k \ge 1$), while composite numbers with multiple distinct prime factors (such as the reference room `517 / 478 / 565`) are safe. Generate organic non-reference room codes by deterministically hashing `[X, Y, Z, axis]` over valid three-digit digit-sum partitions so prime-power hazards distribute throughout the 26³ lattice rather than along flat coordinate slices.

Model all four on-screen film trap mechanisms—razor-wire grid, flamethrower jets, acid spray, and retractable spike array—as deterministic chamber rigs in `src/traps.mjs`. Start players safely in `(13, 19, 16)` (and on the safe threshold when entering any trapped room directly from Overview). Stepping off the threshold inside a trapped room triggers the trap and orbits the camera around a fallen explorer figure until returning to the last safe room.

## D-019 Model 14-foot chamber interiors with a 1.5-foot crawlspace between doors (2026-12-05, status: accepted)

The screenplay has Leaven measure the room interior at 14 feet per side and depicts a mechanical crawlspace between two separate hatch doors separating adjacent rooms, whereas *The Cube design* specifies a 15.5-foot lattice pitch (403-foot lattice, 434-foot shell). Reconcile both sources by keeping `ROOM_SIZE_FEET = 15.5` for the lattice pitch and outer shell while setting `INTERIOR_SIZE_FEET = 14` (`±7.0` ft panel planes, updating the interior scale in D-014). Each chamber wall hull spans `0.75` feet (`7.0` to `7.75` ft), forming a real `1.5`-foot (`18`-inch) mechanical crawlspace at the exact `15.5`-foot pitch boundary between Door A and Door B.

During hatch traversal, opening Door A reveals the 1.5-foot crawlspace, the engraved metal threshold plaque at the midpoint sill, and Door B closed on the far side of the crawlspace (`D-018` traversal update). Choosing to enter unlatches and swings open Door B into the destination chamber before advancing onto the next room's threshold; closing the hatch shuts Door A without exposing the adjacent room.

## D-020 Glide the lone Bridge laterally through the Y = 27 exterior shell clearance gap (2026-12-05, status: superseded by D-021)

In the film, rooms—including the bridge—translate laterally inside the empty 15.5-foot void between the 26³ inner cube and the 434-foot outer shell, which causes a character crossing an open hatch to be sheared in half when the bridge slides away past the stationary inner cube's face. Supersede the interior-loop bridge track in D-010 and D-011 while preserving the 182-shift cadence: model the Bridge as a lone room gliding exclusively through a 26-slot closed track in the `Y = 27` shell clearance gap (`X = 8..20`, `Z = 14..15`), approaching `(14, 27, 14)` laterally from `(13, 27, 14)` past stationary inner-cube room `(14, 26, 14)` (docking at shift 156 and restoring final exit alignment at shift 182) and shearing laterally away to `(15, 27, 14)`. In `src/lattice-motion.mjs`, route the intersecting `Y` sweeps (`X = 8..20`, `Z = 14..15`) into the opposite exterior bay (`Y = 0`) so all 17,576 inner-cube chambers complete their cycle collision-free while leaving the `Y = 27` bridge corridor open.

## D-021 Confine inner shifts inside [1..26]³ and move the Bridge vertically from below (2026-12-06, status: superseded by D-022)

In *Cube* (1997), the outer bridge rises from below the cube to dock with the interior target chamber `(14, 26, 14)` and descends back down below the cube afterward, while the inner cube's chambers remain inside the `403`-foot envelope so exterior hatch wheels/handles never strike the `434`-foot outer shell. Supersede the exterior-protrusion inner sweeps of D-011 and the horizontal bridge track of D-020:
- Model the lone Bridge on a 15-slot vertical elevator shaft along `X = 14, Y = 27` (`Z = 0..14`), holding parked below the cube (`Z = 0`) between drops (`shifts 1..14`, `157..169`) and ascents (`shifts 143..156`, `170..182`) so it rises from below to dock at `156` and drops downward past `(14, 26, 14)` on `157` before final `48h 32m` (`182`-shift) alignment.
- Partition the `[1..26]³` inner cube exclusively into disjoint internal `2 × 6` and `2 × 7` sliding loops (`16,120` inner chambers + `1,456` internal vacancies), keeping every inner chamber strictly within `[1..26]³` (`403` feet) on all 182 shifts while cycling the `Z = 14` target room `(14, 26, 14)` home every 48 hours (`182` shifts).

## D-022 Use a 24-hour sparse internal vein cycle and allow outer-edge void hatches (2026-12-06, status: accepted)

To avoid having nearly every room in the cube permanently shifting and to match a 24-hour reconfiguration cadence (`90` shifts at `16` simulated minutes each = `24h 00m`), refine D-021:
- Keep over `99%` of the `[1..26]³` cube stationary while activating `20` disjoint sparse `2 × 5` (`10`-slot, `90`-shift) internal sliding veins—including the exit-room vein `[13..14, 22..26, 14]` starting occupied at `(14, 26, 14)`—for `180` moving inner rooms + `20` internal vacancies (`17,557` total chambers, `181` active movers). Update the vertical `Z = 0..14` Bridge timetable to match (`76` intermediate dock, `77` downward departure, `90` final `24h 00m` alignment).

## D-023 Rotate the lone Bridge between 6 face-center shell exits every 4 hours (2026-12-06, status: accepted)

To illustrate a symmetric shell-gap patrol in which one exterior Bridge services exits centered on every face of the `434`-foot shell every `4` hours over a `24`-hour day (`180` shifts at `8` simulated minutes per shift; modeling choice beyond the film's single confirmed exit), update D-022:
- Place `6` shell exits centered on the outer faces (`+Y`, `+X`, `+Z`, `-Y`, `-X`, `-Z`), lighting each portal when docked.
- Route the lone amber Bridge over a `162`-slot closed Hamiltonian circuit in the `15.5`-foot shell clearance gap (`shifts 0, 30, 60, 90, 120, 150, 180`, finishing with a vertical ascent from `(14, 27, 0)` into `(14, 27, 14)` at shift `180`).
- Pace each `90`-step internal `2 × 5` vein across `180` shifts (two shifts per step, interleaved even/odd phases) and phase-align all `6` face-center exit veins (`shifts 0, 30, 60, 90, 120, 150`) so each exit room docks directly inside its corresponding shell exit every `4` hours and all `181` active chambers restore simultaneously at `shift 180` (`24h 00m`).
- In First person, keep boundary hatch controls active so opening an outer-edge hatch opens Door A onto the dark `15.5`-foot exterior shell void (`NO ADJACENT ROOM`, close-only).

## D-024 Present the explorer as a 1987 NTSC / colony-terminal CRT monitor with selectable phosphor and audio bed (2026-12-06, status: accepted)

To unify the research console and WebGL viewport under a cohesive 1987 colony-computer aesthetic:
- Add CRT raster optics (subtle barrel curvature, horizontal scanlines, RGB convergence offset, slow 60 Hz hum bar, and brief sync-tear/static glitches on chapter cuts and traps) inside the WebGL2 composite shader (`src/cinema.mjs`) paired with a lightweight DOM scanline overlay (`site.css`), disabled automatically under `prefers-reduced-motion`.
- Support live-switchable P31 Green (default), P3 Amber, and P11 Blue phosphor palettes (`[data-phosphor]` + `GRN` / `AMB` / `BLU` bezel selector, persisted in `localStorage`) grading both HTML telemetry and WebGL output uniformly.
- Add a buildless, mute-by-default Web Audio synthesizer (`src/audio.mjs`, toggled via `Audio: Off / On`) generating a 60 Hz CRT hum, subtle tape hiss, step chirps, chapter-cut static bursts, mechanical hatch latches, docking chimes, and hazard alarms.

## D-025 Make all six face-center exits mathematically decipherable and traversable in First person (2026-12-06, status: accepted)

To ensure the 6-exit Cube can be genuinely solved from inside rather than relying only on overview omniscience:
- Assign strictly composite 3-digit codes (`EXIT_DOCK_CODES` in `src/lattice.mjs`) to all six inner face-center exit docks (`(14, 26, 14)`, `(26, 14, 14)`, `(14, 14, 26)`, `(14, 1, 14)`, `(1, 14, 14)`, `(14, 14, 1)`) so none of the six docks is trapped, each has a trap-free path from `(13, 19, 16)`, and each room's first cyclic digit difference decodes directly into its adjacent shell-gap Bridge slot (`0` or `27`).
- Display each room's decoded cyclic trajectory and Bridge-contact warning inside the Room analysis modal (`[data-decoded-path]`, `[data-exit-clue]`).
- When opening the outward hatch of a Bridge exit dock in First person, stage the docked amber Bridge chamber and outer-shell exit portal (`stageBridgeExit` in `src/chamber.mjs`) with an exit action (`[data-escape-overlay]`).

## D-026 Resolve film single-exit canon vs. 6-exit patrol with a runtime toggle (2026-12-12, status: accepted)

To satisfy both film accuracy (`D-001`, `D-013`) and symmetric exploration (`D-023`, `D-025`) without splitting codebases, resolving held tension `T-001`:
- Keep `'patrol'` (6-Exit Patrol across all six face centers every 4 simulated hours) as the default `activeExitMode` in `src/lattice.mjs`, and add `EXIT_MODES`, `normalizeExitMode`, `getExitMode`, `setExitMode`, and `isActiveExitDock`.
- Provide a **Canon 1-Exit / 6-Exit Patrol** toggle (`[data-exit-mode-toggle]`) in Settings → Challenge Modes (`index.html`, `src/explorer.mjs`) backed across `src/bridge-cycle.mjs` (`getActiveShellExits`, `dockedExitAtShift`), `src/first-person/survival.mjs` (`computeLiveShiftState`), `src/outer-shell.mjs`, `src/overview-scene.mjs`, `src/motion-scene.mjs`, and `src/bridge-view.mjs`: in `'canon'` mode, only `+Y` `(14, 26, 14)` acts as an exit dock (docking once per 24h cycle on shift `0`/`180`), while the other five face-center rooms remain safe boundary rooms without forced shell-exit codes.

## Held tensions

### T-001 Film single-exit canon vs. symmetric 6-exit patrol model (resolved by D-026)

- **Truth A:** The screenplay confirms only one exit (`There's one door`, `D-001`, `D-013`) where the outer Bridge docks at `(14, 27, 14)`.
- **Truth B:** `D-023` and `D-025` place `6` face-center shell exits serviced every `4` hours by a `162`-slot orbital Bridge so every face of the cube is symmetrically explorable and decipherable from within.
- **Status:** Resolved by `D-026` (`P19-02`) with a runtime **Canon 1-Exit / 6-Exit Patrol** toggle in Settings.
