import { test } from "node:test";
import assert from "node:assert/strict";
import { createGoogleTileFetch } from "../src/lib/googleTiles.ts";
test("Google tile fetch preserves sessions and scopes the key to Google tile paths", async () => {
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    requests.push(new Request(input, init));
    return new Response("{}");
  };
  try {
    const fetchTile = createGoogleTileFetch(
      "test-key",
      "http://localhost:5173",
      false,
    );
    await fetchTile("/v1/3dtiles/child.json?session=abc");
    assert.equal(new URL(requests[0].url).hostname, "tile.googleapis.com");
    assert.equal(new URL(requests[0].url).searchParams.get("session"), "abc");
    assert.equal(new URL(requests[0].url).searchParams.get("key"), "test-key");
    await fetchTile("https://example.com/texture.png");
    assert.equal(requests[1].url, "https://example.com/texture.png");
    assert.ok(!requests[1].headers.has("X-GOOG-API-KEY"));
  } finally {
    globalThis.fetch = original;
  }
});
test("denied Google access calls the failure handler and rejects", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 403 });
  let reason = "";
  try {
    await assert.rejects(
      createGoogleTileFetch(
        "bad-key",
        "http://localhost",
        false,
        (r) => (reason = r),
      )("https://tile.googleapis.com/v1/3dtiles/root.json"),
      /403/,
    );
    assert.match(reason, /denied/);
  } finally {
    globalThis.fetch = original;
  }
});
