import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createBuildingModel,
  findBuilding,
  pointInRing,
  signedArea,
} from "../src/lib/buildings.ts";
import { calculate, defaults, makePlan, evaluate } from "../src/simulation.ts";
const ring = [
    [-74, 40],
    [-73.9997, 40],
    [-73.9997, 40.0003],
    [-74, 40.0003],
    [-74, 40],
  ],
  hole = [
    [-73.9999, 40.0001],
    [-73.9998, 40.0001],
    [-73.9998, 40.0002],
    [-73.9999, 40.0002],
    [-73.9999, 40.0001],
  ];
const feature = {
  type: "Feature",
  properties: { bin: 12345, y: 1920, h: 100 },
  geometry: { type: "Polygon", coordinates: [ring, hole] },
};
test("recorded feet convert to meters and a courtyard remains a hole", () => {
  const m = createBuildingModel(feature);
  assert.equal(m.height, 30.48);
  assert.equal(m.polygons[0].length, 2);
  assert.ok(m.edges.some((e) => e.courtyard));
  assert.equal(m.bin, "12345");
  assert.equal(m.feature, feature);
  assert.ok(
    m.polygons.some(
      (p) =>
        pointInRing(m.roofAnchor[0], m.roofAnchor[1], p[0]) &&
        !p
          .slice(1)
          .some((h) => pointInRing(m.roofAnchor[0], m.roofAnchor[1], h)),
    ),
  );
  assert.ok(m.area > 0);
  assert.equal(m.floorArea, m.area * m.floors);
});
test("different selected buildings produce different massing and component quantities", () => {
  const a = createBuildingModel(feature),
    b = createBuildingModel({
      ...feature,
      properties: { bin: 456, y: 2010, h: 400 },
      geometry: { type: "Polygon", coordinates: [ring] },
    });
  assert.notEqual(a.height, b.height);
  assert.notEqual(a.components.length, b.components.length);
  assert.notEqual(a.material, b.material);
  assert.ok(b.windows.length <= 1900);
  assert.equal(
    new Set(a.components.map((c) => c.id)).size,
    a.components.length,
  );
});
test("point selection respects courtyard holes and does not pick arbitrary nearby buildings", () => {
  const data = { type: "FeatureCollection", features: [feature] };
  assert.equal(findBuilding(data, -73.99995, 40.00005), feature);
  assert.equal(findBuilding(data, -73.99985, 40.00015), null);
  assert.equal(findBuilding(data, -73.99, 40.01), null);
  assert.equal(findBuilding(data, 0, 0, "12345"), feature);
});
test("whole-building energy and retrofit cost scale with selected-building geometry", () => {
  const a = createBuildingModel(feature),
    b = createBuildingModel({
      ...feature,
      properties: { ...feature.properties, h: 200 },
    });
  assert.ok(
    calculate(b.components, defaults).energy >
      calculate(a.components, defaults).energy,
  );
  const plan = makePlan(
      a.components,
      a.components.map((c) => c.id),
      "performance",
      defaults,
    ),
    r = evaluate(a.components, defaults, plan);
  assert.ok(r.after.ua < r.before.ua);
  assert.ok(Number.isFinite(r.after.cost));
  assert.ok(r.after.cost > 0);
});
test("planar area and containment utilities are deterministic", () => {
  assert.equal(
    signedArea([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]),
    100,
  );
  assert.equal(
    pointInRing(5, 5, [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]),
    true,
  );
});
test("Google roof clicks tolerate snapshot rounding at the outer boundary, but not courtyard interiors", () => {
  const data = { type: "FeatureCollection", features: [feature] };
  assert.equal(findBuilding(data, -74.000005, 40.00005), feature);
  assert.equal(findBuilding(data, -74.000005, 40.00005, undefined, 0), null);
  assert.equal(findBuilding(data, -73.99985, 40.00015), null);
});
