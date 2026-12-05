# Forma — Climate Retrofit Studio

An interactive architectural workspace for exploring existing-building retrofits. Built for the 4seasons project with React, TypeScript, Three.js, and deck.gl.

## Run

Requires Node 22.12+ (tested with Node 24).

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. No backend or API key is required for the concept workspace.

## Experience

- Explore the neighborhood, click the building to isolate it, and orbit/zoom the camera.
- Select individual windows, facade elevations, roof, boiler, cooling, doors, and foundation. Use Multi-select or Shift/Ctrl-click to combine components. Sidebar groups select all components of that type.
- Expand the building envelope with Exploded view. Heat loss colors are illustrative categories, not a thermal-camera measurement.
- Edit condition and age, change climate presets and energy prices, and compare Essential, Climate fit, and Deep retrofit packages.
- Simulate the combined package, preview selected upgrades, save scenarios locally, and export complete assumptions/results as JSON.
- Responsive mobile workspace, with the component navigation accessible through the sidebar toggle.

## Google Maps and demo keys

The default renderer uses Google's **Maps JavaScript API / maps3d**, supported by [Google Maps demo keys](https://developers.google.com/maps/demo-key). Click Map settings to paste or replace a browser key for the current session. Pasted keys remain in memory and are never written to local storage. Alternatively:

```sh
cp .env.example .env.local
# Set VITE_GOOGLE_MAPS_API_KEY in .env.local, then restart Vite.
```

For the default renderer, use a Maps demo key or a standard key with **Maps JavaScript API** enabled. Demo keys have daily quotas and are intended for prototyping; upgrade the Google project for production use. The optional **Direct 3D Tiles** renderer retains the BlindSpotNYC integration and requires **Map Tiles API** access with billing. These are separate services: a valid demo key can render JavaScript 3D while returning 403 for direct tile requests. Frontend keys are visible to browsers by design; restrict them to your app. Production environment variables are read at build time. The local `.env.local` and compiled `dist/` are ignored by Git.

Google photorealistic 3D maps provide geographic context. Clicking a map location links it to the concept inspection model. It does **not** extract the photographed building's BIM, construction materials, component conditions, or internal systems. Those require survey/BIM and energy data. Google's own renderer displays provider attribution and controls. Each JavaScript map runs in a same-origin iframe so replacing a key starts a clean Google runtime. Messages validate both frame source and origin; the key is not included in the iframe URL.

## Source attribution

Reuses only the map/rendering foundation from [7dracoder/BlindSpotNYC](https://github.com/7dracoder/BlindSpotNYC): `createGoogleTileFetch`, the map zoom gesture guard, and the deck.gl `Tile3DLayer` loading and provider attribution pattern. Unrelated risk, voice, finance, and backend code is excluded. The source repository has no bundled component-level structure; the selectable concept model is newly authored.

## What is calculated

`src/simulation.ts` is the pure calculation engine. The app exposes its assumptions under Methodology and in every export.

The model recalculates combined envelope UA and annual degree-day heating/cooling loads, then accounts for boiler efficiency, heat-pump/cooling COP, assumed PV, fuel tariffs, and operational emissions factors. It calculates installed cost and simple payback. An empty retrofit equals the baseline. Non-energy foundation protection does not invent utility savings. Strategies use transparent rules and offered options; they are not market-wide cost optimization.

Conditions, material specifications, unit prices, and climate degree-days are **illustrative editable assumptions**. This is not an engineering-validated digital twin, survey, energy audit, contractor quote, hourly weather simulation, structural/flood/CFD solver, or embodied-carbon assessment. Age is recorded for planning; condition drives the thermal/cost model. Incentives, maintenance, finance, inflation, occupancy calibration, moisture, and grid-hour effects are excluded.

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

End-to-end coverage includes real canvas pointer picking, isolation, group and multiple selection, condition editing, exploded/heat-loss views, scenario comparison, climate sensitivity, save/reload, export download, map setup, mobile overflow, Google authorization errors, key replacement, frame-message origin/source checking, and map-location handoff. Deterministic Google SDK tests use a stub; `node tests/live-google.mjs` separately verifies a real configured key against a running local preview and captures a screenshot. Live Maps JavaScript 3D loading was verified with the supplied demo key; that key did not authorize the optional direct Map Tiles API.

Build output is `dist/`, suitable for static hosting. `.openai/hosting.json` contains the private Sites project identity; the GitHub source also runs independently of Sites.
