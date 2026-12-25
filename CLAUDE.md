# Bloxorz — project notes

First game of the classic mobile 3D chapter (sibling series: the PalmOS
ports Summing … Alchemy). Keep the bright series look, `logic.js` + tests,
vanilla JS UI, localStorage keys prefixed `bloxorz-`, Apps Script
leaderboard, PWA, GitHub Pages via Actions. Rendering is three.js r160
vendored as `three.min.js` (UMD build, deprecation warn stripped, MIT
header kept) — no CDN, so the PWA works offline.

Rules that must not drift:

- Classic Bloxorz v1: plain tiles + goal hole only (no fragile tiles,
  switches, split block yet). Normal = 6x8 board, par 8-14; Hard = 9x11,
  par 16-26. One move = one roll, including a falling roll. Falling
  resets the block to the start tile; moves and timer keep running.
  Records rank by moves ascending, then seconds ascending, per mode.
  Rules are stated in README and How to Play; keep in sync.
- Fair levels: self-avoiding random walk carves the corridor (rolls
  touching the existing path are penalised x0.18 per touch, reverse
  x0.05), branch tiles sprinkled (normal 0.14, hard 0.10), then BFS
  verifies the optimum is in the mode band. A per-level target is drawn
  uniformly from the band; the closest in-band candidate is kept.
  Simulation (seed 20261225, 1,000 levels/mode): Normal optimal
  min/p25/med/p75/max 8/9/11/12/14, tiles median 33; Hard 16/18/20/23/26,
  tiles median 62. Generation ~1-5 ms per level. Do not weaken the test
  bands without re-running the simulation.
- Block state {x,y,o}: o=0 standing, o=1 lying along x covering
  (x,y),(x+1,y), o=2 lying along y covering (x,y),(x,y+1). Board y grows
  downwards. The mesh is a unit cube scaled to the orientation (top face
  always +y); roll animation rotates a pivot group around the bottom
  edge. Logical state applies immediately; the animation queue catches
  up and never blocks input.
- Saved game (`bloxorz-save`, version 1) restores level, block, counters
  and elapsedMs; validated by `isValidSavedGame`, which re-solves the
  level and checks the claimed optimum. E2E seeds that exact format,
  reloads, clears via the BFS hint sequence, and saves a record.
- Shell changes bump `sw.js` CACHE (`bloxorz-v1`) and the e2e cache
  expectation in the same patch. `three.min.js` is part of the shell and
  of the pages.yml copy list.
