# UI contract notes (Worktree 4)

These are the places where `src/ui/` is working around a contract or store gap.
They are recorded here instead of editing files owned by other workers.

## 1. The store does not expose `SiteContext`

`AppState` has no `site`, so the UI cannot read:

- `site.zone.zoneId` (the Y.10 sub-zone, e.g. Y10-7),
- `site.provenance` (the data-source line shown in the Reference drawer),
- `site.edges` (edge tags; road chips use `result.roadEdges`, which is enough),
- `site.nearestStation` / special areas (not required by this milestone).

For the fixture milestone, `src/ui/site.ts` reads those three fields from the
matching fixture (`FIXTURES[...].input.site`). It is the only fixture coupling in
the UI besides the preset names. **Proposed fix:** add `site: SiteContext | null`
to `AppState`, or add `site` to `EngineResult`. Then `siteMetaFor()` can be
deleted and the panel/Reference drawer read the store directly.

## 2. `EngineResult` carries no zone or site provenance

Ideally `EngineResult` would include at least the resolved `zoneId` and the
provenance string. That would make the real-engine path independent of fixtures
as well as removing the workaround above. Until then a custom (drawn) plot shows
the generic `Y.10` zone chip and the fixed BMA/OSM source line.

## 3. `result.farCap` is a snapshot

In fixture mode the store does not re-run the engine when `setSettings` changes
`rainBonusPct`, floor heights or plate width. The UI therefore:

- shows the slider's live value and the law helper `rainTankM3(setting, plot)`,
- shows `result.farCap` as the last solve,
- prints “Engine re-solve pending” in ochre when
  `result.farCap.bonusPct !== settings.rainBonusPct`.

No law is recomputed in the UI. Once the worker is wired, this note can drop.

## 4. `setPlot(plot, {commit})` ignores `commit`

The UI calls `setPlot(ring, { commit: true })` after the 2D draw, as asked.
The store currently ignores the option; it only bumps `rev` and sets
`presetId: 'custom'`. If `commit` is meant to trigger an immediate solve or
suppress intermediate edits, the store needs to implement it.

## 5. `setPreset('custom')` keeps the previous plot

“Draw my own…” calls `setPreset('custom')` then `setView('map')`. This keeps the
current plot as the starting outline and clears overrides, which is what the UI
wants, but it is an implicit behaviour. A dedicated `startCustomPlot()` action
would make the intent explicit.

## 6. Concept `id` values are fixed to the five contract ids

The compare table and cards are generated from `result.concepts`, so new
concept ids need only a contract/engine change. The UI does not hard-code a
concept list. It does assume the contract's `unitsLabel` is display-ready.

## 7. Optional map data

`src/ui/map/MapView.tsx` fetches `${BASE_URL}data/zones.json` and fails silently
when it is absent. The parser accepts WORLD-frame rings or already-lon/lat
GeoJSON coordinates. Nothing is written under `public/` or `data/` by this
worktree.

## 8. Checks may arrive before concepts

`EngineResult.concepts` can be `null`; the UI shows the envelope and rules while
waiting and says concepts are still solving. `AppState.checks` may contain
checks for the previous building type until the worker replaces them; the
Concepts panel always joins by `conceptId`, so it ignores extras.

## 9. `RuleApplication.value` is preformatted

The rule list prints `value` as the worker wrote it, because the contract has no
numeric fields. Several values contain `m²` or metre strings, so they do **not**
follow the global unit toggle (every other area in the UI does). Two options:

- keep it as authoritative engine prose and accept that rule values are always
  metric, or
- add a small `valueParts` / numeric breakdown to `RuleApplication` so the UI
  can format the numbers itself.

I did not string-rewrite engine prose in the UI; that would guess at what the
number means.

## 10. Preformatted checklist text

`CheckRow.text` is kept as the engine/checker's sentence (also useful for screen
readers), while `measured`, `limit`, `unit` and `op` are formatted by the UI and
follow the unit toggle. If the checker starts putting numbers inside `text`, the
UI will show them twice; text is currently treated as prose only.
