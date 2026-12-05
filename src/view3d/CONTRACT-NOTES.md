# view3d contract notes

Issues found while implementing `src/view3d/` against the frozen contracts.
None of these change `src/contracts/**`; they are observations for the lead.

## `suncalc` v2 returns degrees, not radians

The task brief says "suncalc azimuth is from south, clockwise-west, in radians".
That is the **v1** API. The installed `suncalc@2.1.4` (and its shipped
`index.d.ts`) returns:

- `altitude` in **degrees**, apparent (refraction-corrected);
- `azimuth` in **degrees clockwise from north** (0 = N, 90 = E, 180 = S).

`src/view3d/sun.ts` therefore converts the v2 convention to a WORLD unit vector
`[east, north, up]`:
`x = cos(alt)·sin(az)`, `y = cos(alt)·cos(az)`, `z = sin(alt)`.
Tests cross-check against independently computed NOAA spreadsheet values for
2026-06-21 and 2026-12-21 at 12:00 Bangkok (see `sun.test.ts`). If the locked
dependency is ever downgraded to suncalc v1, `sun.ts` must be adapted again.

## Ghost buildings

`Viewer.setContext()` only receives `ContextBuilding[]` + road centrelines, not
`SiteContext.ghosts`. The viewer therefore computes the ghosts itself: context
buildings whose footprint intersects the current plot are removed from the
solid card layer and re-drawn dashed/transparent ("to be demolished"). This
works as long as the caller passes all loaded context buildings (including
those on the plot). Preset fixtures currently have `site.ghosts = []` but the
BMA context tile does contain the buildings, so the viewer finds them.

## Roads

No road-area polygons cross the `Viewer` API, so roads are flat polygons
buffered from each centreline by `width / 2` (round joins/caps). Callers should
pass the ROW width (or surface width when ROW is unknown) in metres. Road
polygons are drawn under the plot and context; they do not receive the
`measured`/`official` provenance flag — that belongs to the UI, not 3D.

## Cutaways and regime

`EngineResult.cutaways` is result-level, not per-regime. In "allowed" mode the
viewer shows the selected regime's envelope and all result cutaways, with the
`focusRule` cutaway drawn strongly (hatch + label). A focus rule that is not in
`result.cutaways` simply has nothing to highlight.

## Focus stability

The THREE frame subtracts the plot centroid (`focus`). Re-centring the whole
1.3 km context on every drag frame would be expensive, so the viewer keeps the
focus fixed while the centroid moves ≤ 40 m and only re-focuses (rebuilding
context + envelope + concepts) when a preset changes or the plot moves far.
All buffers therefore stay focus-relative; nothing is built in absolute UTM
coordinates.

## Envelope slices

Each `EnvelopeSlice` is extruded `z0 → z1` as its own closed stepped volume —
honest contour model, no smooth cap. `slice.practical` is not drawn as a second
volume; the UI can grey impractical slices in future if needed.

## Pins

Failure pins come from `CheckRow.pins` where `row.status === 'fail'`, for the
selected concept only. `pins` are WORLD `Vec3`; the viewer converts them with
the same focus transform and shows a small brick-red cone + clickable `✗` label.
Rows with no pins (e.g. `plate-width`) cannot produce a 3D pin.

## Public API / prop names

`createViewer()` matches the requested interface exactly. `Viewport3D` takes the
same inputs as separate props (`buildings`, `roads`, `plot`, `roadEdgeIndices`,
`result`, `checks`, plus the `setView` fields) and diffs them into the imperative
viewer. The renderer is created once in a mount-only effect.
