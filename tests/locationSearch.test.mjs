import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeLocations,
  searchLocations,
} from "../src/lib/locationSearch.ts";
const feature = (label, bin, coordinates = [-73.9857, 40.7484]) => ({
  properties: { label, addendum: { pad: { bin } } },
  geometry: { type: "Point", coordinates },
});
test("normalization validates coordinates and removes duplicate building suggestions", () => {
  const results = normalizeLocations({
    features: [
      feature("Empire", 1015862),
      feature("The Empire", 1015862),
      feature("Invalid", 1, [500, 99]),
    ],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].bin, "1015862");
  assert.deepEqual(results[0].coordinates, [-73.9857, 40.7484]);
});
test("partial input uses autocomplete and keeps NYC-wide boundaries", async () => {
  const original = fetch;
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(new URL(url));
    return Response.json({ features: [feature("Empire", 1015862)] });
  };
  try {
    const result = await searchLocations(" emp ");
    assert.equal(urls[0].pathname, "/v2/autocomplete");
    assert.equal(urls[0].searchParams.get("text"), "emp");
    assert.equal(urls[0].searchParams.get("boundary.rect.min_lat"), "40.49");
    assert.equal(result[0].label, "Empire");
  } finally {
    globalThis.fetch = original;
  }
});
test("full search is a fallback when prefix autocomplete has no matches", async () => {
  const original = fetch,
    paths = [];
  globalThis.fetch = async (url) => {
    paths.push(new URL(url).pathname);
    return Response.json({
      features:
        paths.length === 1 ? [] : [feature("225 West 86 Street", 1033197)],
    });
  };
  try {
    const result = await searchLocations("225 w 86");
    assert.deepEqual(paths, ["/v2/autocomplete", "/v2/search"]);
    assert.equal(result[0].bin, "1033197");
  } finally {
    globalThis.fetch = original;
  }
});
test("short queries do not issue requests and provider errors remain distinguishable from no results", async () => {
  const original = fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response("", { status: 503 });
  };
  try {
    assert.deepEqual(await searchLocations("x"), []);
    assert.equal(calls, 0);
    await assert.rejects(searchLocations("emp"), /unavailable/);
  } finally {
    globalThis.fetch = original;
  }
});
