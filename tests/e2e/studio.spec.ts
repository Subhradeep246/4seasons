import { test, expect } from "@playwright/test";
import fs from "node:fs";
test.beforeEach(async ({ page }) => {
  await page.route("https://maps.googleapis.com/maps/api/js?**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: "window.gm_authFailure();",
    }),
  );
});
const data = JSON.parse(
  fs.readFileSync("public/data/nyc-buildings.geojson", "utf8"),
);
test("full-screen atlas, building-matched model, multi-selection, simulation, save/reload and export", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "Building atlas", exact: true })
    .click();
  await expect(page.locator("[data-atlas-ready]")).toHaveAttribute(
    "data-atlas-ready",
    "true",
    { timeout: 30000 },
  );
  await expect(
    page.getByRole("heading", { name: "New York, reconsidered." }),
  ).toBeVisible();
  const size = await page.locator(".atlas-surface").boundingBox();
  expect(size!.height).toBe(1100);
  expect(size!.width).toBe(1512);
  expect(
    await page
      .locator(".welcome-panel")
      .evaluate((el) => getComputedStyle(el).backdropFilter),
  ).toContain("blur");
  await page.screenshot({ path: "../forma-atlas-desktop.png" });
  await page.getByRole("button", { name: "Explore an example" }).click();
  await expect(page.locator(".inspection-stage")).toHaveAttribute(
    "data-building-bin",
    "1033197",
  );
  const source = data.features.find((f: any) => f.properties.bin === 1033197);
  expect(
    Number(
      await page
        .locator(".inspection-stage")
        .getAttribute("data-building-height"),
    ),
  ).toBeCloseTo(source.properties.h * 0.3048, 1);
  await expect(page.locator(".building-panel h1")).toContainText("The Belnord");
  await page.waitForTimeout(1300);
  await page.screenshot({ path: "../forma-matched-building.png" });
  await page
    .getByRole("button", { name: "Select Roof & insulation", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "1 component selected" }),
  ).toBeVisible();
  await page.getByRole("slider", { name: "Component condition" }).fill("20");
  await expect(page.locator(".condition-value strong")).toContainText("20");
  await page.getByRole("button", { name: "Multi-select", exact: true }).click();
  await page
    .getByRole("button", { name: "Select Windows", exact: true })
    .click();
  await expect(page.locator(".retrofit-panel h2")).toContainText(
    "components selected",
  );
  await page.getByRole("button", { name: "Exploded view" }).click();
  await expect(
    page.getByRole("button", { name: "Exploded view" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Heat loss visualization" }).click();
  await expect(
    page.getByRole("button", { name: "Heat loss visualization" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Heat loss visualization" }).click();
  await page
    .getByRole("button", { name: "Simulate upgrades", exact: true })
    .click();
  await expect(page.locator(".compact-comparison")).toBeVisible();
  await expect(page.locator(".impact-bar")).toContainText("SIMULATED IMPACT");
  await page
    .locator(".compact-comparison button")
    .filter({ hasText: "Deep retrofit" })
    .click();
  await page
    .getByRole("button", { name: "Save scenario", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Saved scenarios", exact: true })
    .click();
  await expect(page.locator(".saved-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export scenario", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe(
    "4seasons-1033197-retrofit.json",
  );
  await page.reload();
  await page
    .getByRole("button", { name: "Saved scenarios", exact: true })
    .click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".inspection-stage")).toHaveAttribute(
    "data-building-bin",
    "1033197",
  );
  await expect(page.locator(".compact-comparison")).toBeVisible();
  expect(errors).toEqual([]);
});
test("real atlas canvas clicks select the corresponding geometry rather than a generic building", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Building atlas", exact: true })
    .click();
  await expect(page.locator("[data-atlas-ready]")).toHaveAttribute(
    "data-atlas-ready",
    "true",
    { timeout: 30000 },
  );
  await page.waitForTimeout(1800);
  const canvas = page.locator(".atlas-map canvas"),
    b = await canvas.boundingBox();
  let picked = false;
  for (const y of [0.5, 0.4, 0.6, 0.7]) {
    for (const x of [0.5, 0.6, 0.7, 0.4]) {
      await canvas.click({ position: { x: b!.width * x, y: b!.height * y } });
      if (await page.locator(".inspection-stage").count()) {
        picked = true;
        break;
      }
    }
    if (picked) break;
  }
  expect(picked).toBe(true);
  const id = await page
      .locator(".inspection-stage")
      .getAttribute("data-building-bin"),
    source = data.features.find((f: any) => String(f.properties.bin) === id);
  expect(source).toBeTruthy();
  expect(
    Number(
      await page
        .locator(".inspection-stage")
        .getAttribute("data-building-height"),
    ),
  ).toBeCloseTo(source.properties.h * 0.3048, 1);
});
test("physical inspection mesh picking highlights an individual facade, window or roof", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Building atlas", exact: true })
    .click();
  await page.getByRole("button", { name: "Explore an example" }).click();
  await expect(page.locator(".inspection-stage canvas")).toBeVisible();
  await page.waitForTimeout(1500);
  const canvas = page.locator(".inspection-stage canvas"),
    b = await canvas.boundingBox();
  let picked = false;
  for (const y of [0.45, 0.5, 0.55, 0.6]) {
    for (const x of [0.5, 0.45, 0.55, 0.6]) {
      await canvas.click({ position: { x: b!.width * x, y: b!.height * y } });
      if (
        await page
          .getByRole("heading", { name: "1 component selected", exact: true })
          .isVisible()
      ) {
        picked = true;
        break;
      }
    }
    if (picked) break;
  }
  expect(picked).toBe(true);
  await expect(page.locator(".selected-tags")).not.toBeEmpty();
  await page.screenshot({ path: "../forma-matched-selection.png" });
});
test("climate assumptions affect the selected-building baseline", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Building atlas", exact: true })
    .click();
  await page.getByRole("button", { name: "Explore an example" }).click();
  await expect(page.locator(".impact-bar strong").first()).toBeVisible();
  const before = await page.locator(".impact-bar strong").first().innerText();
  await page.locator(".climate-pill button").click();
  await page
    .getByRole("combobox", { name: "Climate location" })
    .selectOption("miami");
  await page.getByRole("slider", { name: "Warming sensitivity" }).fill("2");
  await page.getByRole("checkbox", { name: /Assume flood exposure/ }).check();
  await page.getByRole("button", { name: "Apply assumptions" }).click();
  expect(await page.locator(".impact-bar strong").first().innerText()).not.toBe(
    before,
  );
  await expect(page.locator(".climate-pill")).toContainText("Miami");
});
test("mobile full-screen map and translucent panels remain usable without page overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Building atlas", exact: true })
    .click();
  await page.getByRole("button", { name: "Explore an example" }).click();
  await expect(page.locator(".building-panel")).toBeVisible();
  await page
    .getByRole("button", { name: "Select Roof & insulation", exact: true })
    .click();
  await expect(page.locator(".retrofit-panel")).toBeVisible();
  await page
    .getByRole("button", { name: "Simulate upgrades", exact: true })
    .click();
  await expect(page.locator(".compact-comparison")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "../forma-atlas-mobile.png" });
  await page.getByRole("button", { name: "Components", exact: true }).click();
  await expect(page.locator(".building-panel")).toBeVisible();
});
