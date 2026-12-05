import { test, expect } from "@playwright/test";
const result = (
  label: string,
  bin?: string,
  coordinates = [-73.9857, 40.7484],
) => ({
  properties: { label, addendum: { pad: { bin } } },
  geometry: { type: "Point", coordinates },
});
test.beforeEach(async ({ page }) => {
  await page.route("https://maps.googleapis.com/maps/api/js?**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: "window.gm_authFailure();",
    }),
  );
});
test("partial search supports arrow selection and Enter; the app is branded 4seasons", async ({
  page,
}) => {
  const paths: string[] = [];
  await page.route("https://geosearch.planninglabs.nyc/v2/**", (route) => {
    paths.push(new URL(route.request().url()).pathname);
    return route.fulfill({
      json: {
        features: [
          result("Empire State Building", "1015862"),
          result("225 West 86 Street", "1033197", [-73.975977, 40.788339]),
        ],
      },
    });
  });
  await page.goto("/");
  await expect(page).toHaveTitle(/4seasons/);
  await expect(page.locator(".brand")).toContainText("4seasons");
  const input = page.getByRole("combobox", { name: "Search NYC address" });
  await input.fill("new");
  await expect(page.getByRole("option")).toHaveCount(2);
  expect(paths[0]).toBe("/v2/autocomplete");
  await input.press("ArrowDown");
  await expect(page.getByRole("option").nth(1)).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await input.press("Enter");
  await expect(page.locator(".inspection-stage")).toHaveAttribute(
    "data-building-bin",
    "1033197",
  );
  await expect(page.locator(".building-panel h1")).toContainText("225 West");
});
test("Enter submitted before suggestions arrive completes the building search", async ({
  page,
}) => {
  await page.route("https://geosearch.planninglabs.nyc/v2/**", async (r) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await r.fulfill({
      json: { features: [result("Empire State Building", "1015862")] },
    });
  });
  await page.goto("/");
  const input = page.getByRole("combobox", { name: "Search NYC address" });
  await input.fill("emp");
  await input.press("Enter");
  await expect(page.locator(".inspection-stage")).toHaveAttribute(
    "data-building-bin",
    "1015862",
  );
});
test("empty and failed searches show helpful feedback and can be retried", async ({
  page,
}) => {
  let fail = true;
  await page.route("https://geosearch.planninglabs.nyc/v2/**", (r) =>
    fail
      ? r.fulfill({ status: 503, body: "Unavailable" })
      : r.fulfill({ json: { features: [] } }),
  );
  await page.goto("/");
  const input = page.getByRole("combobox", { name: "Search NYC address" });
  await input.fill("zzzzz");
  await expect(page.getByRole("alert")).toContainText("could not connect");
  fail = false;
  await page.getByRole("button", { name: "Retry search" }).click();
  await expect(page.locator(".search-results")).toContainText(
    "No matching NYC locations",
  );
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(input).toHaveValue("");
  await expect(page.locator(".search-results")).toHaveCount(0);
});
test("selecting a location without a footprint moves the persistent Google camera", async ({
  page,
}) => {
  await page.unroute("https://maps.googleapis.com/maps/api/js?**");
  await page.route("https://maps.googleapis.com/maps/api/js?**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: `class FakeMap extends HTMLElement{connectedCallback(){setTimeout(()=>{const e=new Event('gmp-steadychange');e.isSteady=true;this.dispatchEvent(e)},20)}flyCameraTo(options){this.setAttribute('data-fly-center',JSON.stringify(options.endCamera.center));this.setAttribute('data-fly-count',String(Number(this.getAttribute('data-fly-count')||0)+1));setTimeout(()=>{const e=new Event('gmp-steadychange');e.isSteady=true;this.dispatchEvent(e)},10)}}customElements.define('gmp-map-3d',FakeMap);window.google={maps:{importLibrary:async()=>({Map3DElement:FakeMap})}};window.initFormaMap();`,
    }),
  );
  await page.route("https://geosearch.planninglabs.nyc/v2/**", (r) =>
    r.fulfill({
      json: {
        features: [
          result("Central Park Reservoir", undefined, [-73.963, 40.785]),
        ],
      },
    }),
  );
  await page.goto("/");
  await expect(page.locator("[data-map-status]")).toHaveAttribute(
    "data-map-status",
    "loaded",
  );
  await page
    .getByRole("combobox", { name: "Search NYC address" })
    .fill("Central Park");
  await page.getByRole("option", { name: /Central Park Reservoir/ }).click();
  const map = page
    .frameLocator('iframe[title="Google photorealistic 3D map"]')
    .locator("gmp-map-3d");
  await expect(map).toHaveAttribute("data-fly-center", /40.785/);
  await expect(page.locator(".inspection-stage")).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("located");
  const calls = await map.getAttribute("data-fly-count");
  await page.waitForTimeout(300);
  expect(await map.getAttribute("data-fly-count")).toBe(calls);
});
