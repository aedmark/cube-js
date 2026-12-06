# CUBE Research

An interactive Three.js study of the coordinate puzzle in Vincenzo Natali’s *Cube* (1997). The fictional research console lets you survey the estimated 26 × 26 × 26 room lattice, cut along any axis, decode a hatch label, and enter the selected room. The cutaway shows the full lattice envelope and an overview scale that follows the camera zoom.

## Run locally

Serve the repository root from a terminal using Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local explorer](http://127.0.0.1:8000/) in a browser with WebGL 2. Three.js ships with the project, so the explorer runs offline without a build step or package installation.

In **Overview**, drag to orbit, scroll to zoom, and click a room to inspect its coordinates. Choose an axis and slide the layer count to expose the interior. In **First person**, move the captured mouse to look and use WASD to walk. Aim at a hatch and click or press E. Press **Esc** to release the mouse and click the scene to capture it again. Drag-to-look, arrow keys, and the labeled hatch buttons are available with the pointer free. Up and Down cross the ceiling and floor along the Cube’s Z axis. Choose **Full screen** in either view for an edge-to-edge scene with controls overlaid. Press **Esc** or choose **Exit full screen** to return.

The explorer reconciles *The Cube design* and the screenplay for the fictional structure. Each slot on the 26-slot lattice uses a 15.5-foot pitch (403 feet per axis, and 434 feet across the shell with a 15.5-foot air gap on each face), while each chamber interior measures 14 × 14 × 14 feet between opposing panel faces—leaving 0.75 feet of structural wall per room and a 1.5-foot mechanical crawlspace between adjacent hatch doors. The design document’s example 517 / 478 / 565 decodes to (13, 19, 16). The explorer generates the remaining labels. See [D-014](docs/DECISIONS.md#d-014-follow-the-cube-design-for-the-fictional-structure-2026-12-04-status-accepted) and [D-019](docs/DECISIONS.md#d-019-model-14-foot-chamber-interiors-with-a-15-foot-crawlspace-between-doors-2026-12-05-status-accepted).

In Overview, **Wireframe** shows the grid lines through the retained layers. **Play presentation** orbits the full lattice and highlights the successive slots encoded on the reference room’s hatch. It inspects a sampled chamber, then shows a coordinated shift, X/Y/Z cutaways, the bridge docking, and the single exit opening at full alignment. Cyan rooms slide into outlined vacancies in each cutaway. Open `#presentation` to begin the full tour or `#movement` to start at the motion chapters. **Stop presentation** or **Esc** restores the previous exploration view. The presentation uses still views when reduced motion is enabled.

Choose **Bridge cycle** or append `#bridge` to the local URL to watch thirteen chambers move around a fourteen-slot rail. Scrub or step through the 182 shifts. **Jump to docking** shows the bridge against the +Y side wall at shift 170 with the exit latch still locked. **Jump to alignment** shows the fully restored layout at shift 182. The prototype uses 16 simulated minutes per shift and about three seconds per shift during playback.

Choose **Lattice motion** or append `#motion` to the local URL for motion across all 17,576 chambers plus the bridge. Service bays in the one-room air gap provide clearance for the three staggered sweeps. The timeline stays synchronized with **Bridge cycle**.

## Verify

```sh
node --test tests/*.test.mjs
python3 tools/check_docs.py
```

The repository uses [The Manifold](https://github.com/aedmark/the-manifold) for project memory and documentation checks. Start a session with the [handoff](docs/HANDOFF.md). The Manifold template’s MIT notice is in [LICENSE](LICENSE). The vendored library includes its own [license](vendor/three.LICENSE).
