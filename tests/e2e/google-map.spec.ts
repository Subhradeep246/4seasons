import { test, expect } from "@playwright/test";
test("Google key replacement and map clicks resolve actual NYC geometry", async ({
  page,
}) => {
  let requests = 0;
  await page.route("https://maps.googleapis.com/maps/api/js?**", (route) => {
    requests++;
    return route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: `class DemoMap extends HTMLElement{connectedCallback(){this.innerHTML='<button>Inspect sampled location</button>';this.querySelector('button').onclick=()=>{const e=new Event('gmp-click');e.position={lat:40.7484,lng:-73.9857};this.dispatchEvent(e)};setTimeout(()=>{const e=new Event('gmp-steadychange');e.isSteady=true;this.dispatchEvent(e)},20)}}customElements.define('gmp-map-3d',DemoMap);window.google={maps:{importLibrary:async()=>({Map3DElement:DemoMap})}};window.initFormaMap();`,
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Google 3D", exact: true }),
  ).toHaveClass(/active/);
  await expect(page.locator("[data-map-status]")).toHaveAttribute(
    "data-map-status",
    "loaded",
  );
  const initialRequests = requests;
  const originalFrame = await page.locator("iframe").elementHandle();
  await page
    .getByRole("button", { name: "Building atlas", exact: true })
    .click();
  await expect(page.locator("iframe")).toBeHidden();
  expect(await originalFrame!.evaluate((el) => el.isConnected)).toBe(true);
  await page.getByRole("button", { name: "Google 3D", exact: true }).click();
  await expect(page.locator("iframe")).toBeVisible();
  expect(requests).toBe(initialRequests);
  await page.getByRole("button", { name: "Map settings", exact: true }).click();
  await page.getByLabel("Google Maps browser API key").fill("test-demo-key");
  await page
    .getByRole("button", { name: "Connect Google 3D", exact: true })
    .click();
  await expect(page.locator("[data-map-status]")).toHaveAttribute(
    "data-map-status",
    "loaded",
  );
  expect(requests).toBe(initialRequests + 1);
  await page.getByRole("button", { name: "Map settings", exact: true }).click();
  await page
    .getByLabel("Google Maps browser API key")
    .fill("test-replacement-key");
  await page
    .getByRole("button", { name: "Connect Google 3D", exact: true })
    .click();
  await expect(page.locator("[data-map-status]")).toHaveAttribute(
    "data-map-status",
    "loaded",
  );
  expect(requests).toBe(initialRequests + 2);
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
  await expect(page.locator(".inspection-stage")).toHaveAttribute(
    "data-building-bin",
    "1015862",
  );
  const inspectionFrame = await page.locator("iframe").elementHandle();
  expect(await inspectionFrame!.evaluate((el) => el.isConnected)).toBe(true);
  await expect(page.locator("iframe")).toBeHidden();
  await page
    .getByRole("button", { name: "Return to the city", exact: true })
    .click();
  await expect(page.locator("iframe")).toBeVisible();
  expect(requests).toBe(initialRequests + 2);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "test-replacement-key",
  );
});
test("Google authorization errors preserve a working building atlas", async ({
  page,
}) => {
  await page.route("https://maps.googleapis.com/maps/api/js?**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: "window.gm_authFailure();",
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Map settings", exact: true }).click();
  await page.getByLabel("Google Maps browser API key").fill("test-denied-key");
  await page
    .getByRole("button", { name: "Connect Google 3D", exact: true })
    .click();
  await expect(page.locator(".map-message")).toContainText(/denied/);
  await page
    .getByRole("button", { name: "Building atlas", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Explore an example" }),
  ).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "test-denied-key",
  );
});
