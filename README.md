# 4seasons — The Retrofit Atlas

A map-first architectural workspace for exploring existing-building upgrades. Full-screen NYC building geometry, floating translucent controls, and a selected-building inspection model with selectable components.

The [four-slide project presentation](docs/4seasons.pptx), by Subhradeep Acharjee and Tanmay Sahu, introduces the problem, sourced cost estimates and the 4seasons solution.

## Run

Node 22.12+ (tested with Node 24).

```sh
npm ci
npm run dev
```

The building atlas works without an API key. Its 44,503-building Manhattan-focused snapshot is served locally from `public/data/nyc-buildings.geojson` (18.8 MB uncompressed). MapLibre processes it in a bundled web worker. OpenStreetMap base tiles load as the map is explored; they are not bulk-downloaded or packaged.

## Explore

- Click an extruded building or search a NYC address to focus on its components inside the same 3D map. The map canvas stays mounted, the camera flies to the footprint, and the surrounding city remains visible. Search uses prefix autocomplete with full-address fallback, supports Enter, arrow keys, clickable results, and a submit button, and shows empty/error/retry states. Valid locations without an available footprint move the map instead of opening a generic building.
- The geographically anchored model follows that record's real footprint, orientation, courtyard holes, and recorded roof height. It is no longer a shared generic box.
- Select individual facade segments, windows, roof, entry, foundation, and assumed systems. Single selection, multi-select, groups, expanded envelope, camera orbit/reset, and illustrative heat-loss colors are available.
- Adjust inferred facade appearance, component condition, climate and energy tariffs. Compare three intervention strategies and combined whole-building estimates.
- Save scenarios on the device or export the selected building, source geometry, assumptions, and calculated results as JSON.
- With a configured key, Google 3D opens and loads automatically. Its renderer stays mounted while switching to the atlas or inspecting a building, retaining the map session and camera. Without a key, the building atlas is the opening view. Google 3D keeps its photorealistic surroundings visible during component inspection. A core glTF model and interactive 3D component polygons are registered at the selected footprint; MapLibre draws the corresponding mesh directly into its own canvas. Google imagery can occlude parts of the inferred model where source height or facade details differ. A click resolves the actual NYC footprint under the clicked point; points in roads or courtyards do not silently substitute a generic building.

## Geometry versus inference

The atlas uses the NYC DOITT building-footprint snapshot published by [The Skyline Project](https://the-skyline-project.vercel.app/nyc.html), sourced from [NYC Open Data](https://data.cityofnewyork.us/d/5zhs-2jue). The source snapshot contains rounded geographic coordinates, height in feet, BIN, and a recorded year. Feet convert to meters for both map and model. Google roof clicks use a 1.5 m boundary tolerance for the rounded source coordinates, while courtyard interiors stay excluded. Recorded year can reflect source inconsistencies or renovations; it is not independently verified construction history.

Real geometry: selected footprint and its holes, orientation, and recorded single roof height. Areas are computed in local metric coordinates.

Inferred: floors (3.3 m per floor), facade materials, windows, condition, entrances, system types, and rooftop equipment. Roof equipment is placed on an interior roof point rather than in courtyard holes. Very large buildings use sampled window columns for responsive picking, while preserving the estimated floor rows. Appearance controls change visualization only. Detailed setbacks, ornate facades, textures of the actual property, and internal BIM are unavailable in the footprint snapshot. This is a footprint-matched approximation, not a surveyed or photo-reconstructed digital twin.

## Google Maps

The default Google renderer uses the Maps JavaScript API `maps3d` library, compatible with [Google Maps demo keys](https://developers.google.com/maps/demo-key). Map settings supports replacing a key in memory without persisting it. For a configured build:

```sh
cp .env.example .env.local
# Set VITE_GOOGLE_MAPS_API_KEY, then restart/rebuild.
```

`.env.local` and compiled `dist/` are ignored by Git. Browser keys are visible to browsers by design and should be restricted to the app's domain. Demo keys have quotas and are for prototyping. The optional Direct 3D Tiles renderer requires separate Map Tiles API access and billing.

Each Maps JavaScript runtime lives in a same-origin iframe, with origin/source validation on messages. Keys are not placed in the iframe URL or local storage. Google's own renderer retains provider attribution.

The original direct tile-loading and gesture helpers are adapted from [7dracoder/BlindSpotNYC](https://github.com/7dracoder/BlindSpotNYC). Its risk, voice, finance, and backend features are excluded. The Atlas interface and selectable building model are newly authored, inspired by the requested Skyline reference. MapLibre and OpenStreetMap attribution remains visible.

## Calculations

`src/simulation.ts` recalculates combined envelope UA and annual degree-day heating/cooling loads. Selected-building floor area scales internal gains, infiltration and plant size; roof area scales assumed PV. Equipment efficiencies/COP, tariffs and operational-carbon factors are explicit assumptions. Non-energy resilience work has no fabricated utility savings or energy payback.

Essential selects the cheapest offered intervention; Climate fit follows condition/exposure rules; Deep retrofit selects higher-performance options. Prices are indicative assumptions, not contractor bids or market-wide optimization. Payback excludes finance, maintenance, incentives, inflation and embodied carbon. No hourly weather, CFD, flood-loss, moisture, structural or engineering validation is performed. Source data, editable conditions, and simulation estimates remain distinct.

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Tests cover geometry identity and height conversion, courtyard preservation, roof-equipment placement, changing component quantities, geometry-scaled energy estimates, combined upgrades, Google key scoping/errors/replacement, real map canvas picking, real component picking, translucent full-screen layout, scenario save/reload/export, climate sensitivity and mobile overflow.

For live Google verification against a running preview with a configured key: `node tests/live-map-focus.mjs`. It makes real Google requests and saves a screenshot; deterministic Google tests use a stub SDK. Build output is `dist/` for static hosting, and `.openai/hosting.json` retains the private Sites project identity. GitHub source runs independently of Sites.
