# Changelog

## Unreleased

- Explore the 26 × 26 × 26 lattice with adjustable cross-sections, digit-sum inspection, and first-person hatch navigation.
- Preserve the overview’s proportions across viewport sizes.
- Recreate the first-person set with backlit geometric panels, centered hatches, and ladder rungs at a 14-foot room scale.
- Slow the first-person walk and lower the viewpoint so crossing the room takes about four seconds.
- Enlarge rooms to 15 feet per side and narrow the first-person vertical field of view to 70 degrees.
- Add full screen to the overview and first-person viewer, with cutaway and hatch controls still accessible.
- Render the full-screen scene edge to edge at the viewport aspect ratio, with controls overlaid.
- Add mouse capture and relative mouse look in first person, with Escape release and click-to-recapture.
- Reframe the explorer as a research console with a measured overview, cutaway envelope, world-axis marker, and room analysis panel.
- Add wireframe cutaways and an automated room presentation with calculated survey readouts.
- Add a browsable bridge motion prototype with playback, a 182-shift timeline, and separate docking and exit-latch readouts.
- Add full-lattice motion for every chamber and keep the bridge circuit on the same timeline.
- Show the outer shell and one-room air clearance in Overview and Lattice motion.
- Unify room-code decoding, synchronized lattice motion, bridge docking, and the one-exit alignment in the presentation.
- Adopt the design reference’s 15.5-foot rooms and air gaps, 403-foot lattice, and 434-foot shell throughout the explorer.
- Show the bridge docking laterally at a single side-wall exit and use Z for height throughout the explorer.
- Show decoded slots as fixed markers with signed axis changes, and label the lattice and bridge timing as simulated.
- Show the X, Y, and Z sweeps in cutaways that highlight sliding chambers and their vacant destinations.
- Upgrade the explorer, chamber interior, outer shell exo-trusses, exit portal, and research console with procedural PBR materials, HDR bloom and anamorphic post-processing, atmospheric particles, and a tactical optical-survey HUD.
- Add organic hatch code partitioning, prime-power trap detection and Overview hazard scan, physical two-room hatch climb-through animations, all four film trap mechanisms, and an orbiting trap-trigger camera with safe-room recovery.
- Reconcile the 14-foot clear chamber interior with the 15.5-foot lattice pitch via a 1.5-foot mechanical crawlspace between Door A and Door B, pausing inside the crawlspace to inspect the stamped threshold plaque before opening Door B.
- Confine full-lattice motion strictly inside `[1..26]³` (`403` ft) via 20 sparse `2 × 5` internal veins (`181` active movers returning home in a 24-hour / 90-shift cycle), move the Bridge vertically from below (`Z = 0..14` along `X = 14, Y = 27`), let First-person outer-edge hatches open onto the dark `15.5`-foot shell void (`D-022`), and update the 8-chapter tour (`#solve`, `#movement`).
