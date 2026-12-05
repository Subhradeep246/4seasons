import { test, expect } from "@playwright/test";
test("Maps JavaScript renderer loads, accepts a replacement key, and links clicked coordinates", async ({
  page,
}) => {
  let requests = 0;
  await page.route("https://maps.googleapis.com/maps/api/js?**", (route) => {
    requests++;
    return route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: `
 class DemoMap extends HTMLElement { connectedCallback(){this.innerHTML='<button>Inspect sampled location</button>';this.querySelector('button').onclick=()=>{const e=new Event('gmp-click');e.position={lat:40.787,lng:-73.9754};this.dispatchEvent(e)};setTimeout(()=>{const e=new Event('gmp-steadychange');e.isSteady=true;this.dispatchEvent(e)},20)} }
 customElements.define('gmp-map-3d',DemoMap);
 window.google={maps:{importLibrary:async()=>({Map3DElement:DemoMap})}};
 window.initFormaMap();`,
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Map settings", exact: true }).click();
  await page.getByLabel("Google Maps browser API key").fill("test-demo-key");
  await page.getByRole("button", { name: "Connect map", exact: true }).click();
  await expect(page.locator("[data-map-status]")).toHaveAttribute(
    "data-map-status",
    "loaded",
  );
  expect(requests).toBe(1);
  await page.getByRole("button", { name: "Map settings", exact: true }).click();
  await page
    .getByLabel("Google Maps browser API key")
    .fill("test-replacement-key");
  await page.getByRole("button", { name: "Connect map", exact: true }).click();
  await expect(page.locator("[data-map-status]")).toHaveAttribute(
    "data-map-status",
    "loaded",
  );
  expect(requests).toBe(2);
  await page.evaluate(() =>
    window.postMessage(
      { channel: "forma-map", type: "pick", lat: 0, lng: 0 },
      location.origin,
    ),
  );
  await expect(page.locator("iframe")).toBeVisible();
  await page
    .frameLocator('iframe[title="Google photorealistic 3D map"]')
    .getByRole("button", { name: "Inspect sampled location" })
    .click();
  await expect(
    page.getByRole("heading", { name: "A closer look. A better building." }),
  ).toBeVisible();
  await expect(page.locator(".viewport-bottom")).toContainText(
    "40.7870, -73.9754",
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "test-replacement-key",
  );
});
