# Sightline: build plan (skeleton)

Clock: ~41 h left at 2026-12-04 22:00 UTC; deadline **2026-12-06 14:44 UTC**. Keep the last **~6 h for Angad** (write-up, transcripts, submit). Deploy from hour 1, then keep deploying.

| # | Phase | Output | Done when |
|---|---|---|---|
| 0 | Scaffold | Vite + TS + React + three.js; static deploy (Cloudflare/GitHub Pages); public repo | Blank 3D page live at a public URL |
| 1 | Data bake | Python script: CPUD layers + OSM gap-fill → 250 m binary tiles for ย.10 + 300 m; 4 preset plots | Files in `public/data`, size logged, provenance + date in manifest |
| 2 | Engine (worker) | Plot guard, edge→road (official ROW / measured / override), envelope slices, two regimes, FAR/OSR/parking, zone + special-area + planned-road checks | Golden Soi 22 numbers pass; fuzz harness green |
| 3 | Checker | Independent remeasure of final geometry → checklist | Matches the engine on all goldens + fuzz cases |
| 4 | 3D view | Model-style context tiles, envelope + red cutaways, drag handles, sun bar with real shadows | 60 fps dragging on a laptop iGPU; shadows match NOAA sun angles |
| 5 | UI | Top bar, 2 modes, rule list + waterfall, interpretation switches, reference drawer, phone bottom sheet, 2D MapLibre toggle | Usable at 390 px and 1440 px wide |
| 6 | Concepts | Tower → low-rise cluster → shophouse → mall → hotel/office/mixed | Each preset shows ≥ 2 passing concepts; checker agrees |
| 7 | Harden | Break-it session (weird plots, rapid drags, mobile), perf pass, copy pass, attribution | No crash, no NaN, no stale panel |
| 8 | Handoff | README (stack, data, calls), final deploy, links checked signed-out | Angad has the live link + repo; time left ≥ 6 h |

Cut order if late: mall → mixed → hotel/office variants → 2D map toggle (presets + 3D drawing still work).
