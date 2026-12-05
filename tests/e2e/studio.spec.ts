import { test, expect } from "@playwright/test";
test("denied Google key has a recoverable error and is never persisted", async ({
  page,
}) => {
  await page.route("https://maps.googleapis.com/maps/api/js?**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: "window.gm_authFailure();",
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Map settings", exact: true }).click();
  await page.getByLabel("Google Maps browser API key").fill("test-denied-key");
  await page.getByRole("button", { name: "Connect map", exact: true }).click();
  await expect(page.locator(".map-message")).toContainText(
    /denied|Unable|requires/,
  );
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "test-denied-key",
  );
  await page.getByRole("button", { name: "3D model", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Explore this building" }),
  ).toBeVisible();
});
test("3D building, isolation, selection, conditions, simulation, comparison, save and export", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Small changes. Lasting impact." }),
  ).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Explore this building" }).click();
  await expect(
    page.getByRole("heading", { name: "A closer look. A better building." }),
  ).toBeVisible();
  await page
    .locator(".component-group")
    .filter({ hasText: "Roof & insulation" })
    .click();
  await expect(
    page.getByRole("heading", { name: "1 component selected", exact: true }),
  ).toBeVisible();
  await page.getByRole("slider", { name: "Component condition" }).fill("20");
  await expect(page.locator(".condition-number strong")).toContainText("20");
  await page.getByRole("button", { name: "Multi-select", exact: true }).click();
  await page.locator(".component-group").filter({ hasText: "Windows" }).click();
  await expect(
    page.getByRole("heading", { name: "65 components selected" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Exploded view", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Exploded view", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Heat loss visualization", exact: true })
    .click();
  await expect(
    page.getByText("Illustrative heat loss", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Heat loss visualization", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Simulate upgrades", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Upgrade comparison" }),
  ).toBeVisible();
  await expect(page.locator(".metrics")).toContainText("Save");
  await page
    .locator(".comparison-grid>button")
    .filter({ hasText: "Deep retrofit" })
    .click();
  await expect(page.locator(".comparison-grid>button.active")).toContainText(
    "Deep retrofit",
  );
  await expect(
    page.getByRole("switch", { name: "Preview upgrades in 3D" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Save this scenario" }).click();
  await page.getByRole("button", { name: /Scenarios/ }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Deep retrofit · 65 components",
  );
  await page.getByRole("button", { name: "Open", exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("forma-retrofit-scenario.json");
  await page
    .getByRole("button", { name: "Exploded view", exact: true })
    .click();
  await page.getByRole("button", { name: "Multi-select", exact: true }).click();
  await page.getByRole("button", { name: "Single", exact: true }).click();
  await page.screenshot({ path: "../forma-desktop.png", fullPage: true });
  expect(errors).toEqual([]);
});
test("climate sensitivity, missing Google key, filtering, and scenario persistence", async ({
  page,
}) => {
  await page.goto("/");
  const before = await page.locator(".metrics strong").first().innerText();
  await page.getByRole("button", { name: "Edit climate", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Climate location", exact: true })
    .selectOption("miami");
  await page.getByRole("slider", { name: "Warming sensitivity" }).fill("2");
  await page.getByRole("checkbox", { name: /Assume flood exposure/ }).check();
  await page.getByRole("button", { name: "Apply assumptions" }).click();
  await expect(page.locator(".climate-card")).toContainText("Miami");
  expect(await page.locator(".metrics strong").first().innerText()).not.toBe(
    before,
  );
  await page.getByRole("button", { name: "Map settings", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Connect Google 3D.");
  await expect(
    page.getByRole("combobox", { name: "Map renderer" }),
  ).toHaveValue("javascript");
  await page.getByRole("button", { name: "Continue without a key" }).click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("textbox", { name: "Filter components" }).fill("roof");
  await expect(page.locator(".component-group")).toHaveCount(1);
  await page.locator(".component-group").click();
  await page.getByRole("textbox", { name: "Filter components" }).fill("");
  await page
    .getByRole("button", { name: "Simulate upgrades", exact: true })
    .click();
  await page.getByRole("button", { name: "Save this scenario" }).click();
  await page.reload();
  await page.getByRole("button", { name: /Scenarios/ }).click();
  await expect(page.locator(".saved-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".climate-card")).toContainText("Miami");
  await expect(
    page.getByRole("region", { name: "Upgrade comparison" }),
  ).toBeVisible();
});
test("mobile workspace is usable without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByRole("button", { name: "Explore this building" }).click();
  await page.getByRole("button", { name: "Inspect the roof" }).click();
  await page
    .getByRole("button", { name: "Simulate upgrades", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Upgrade comparison" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "../forma-mobile.png", fullPage: true });
});
test("actual canvas raycast selects a physical component and highlights it", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore this building" }).click();
  await page.waitForTimeout(2000);
  const canvas = page.locator("canvas"),
    bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  // Scan the visible building region with real pointer clicks, without injecting application state.
  let picked = false;
  for (const y of [0.49, 0.56, 0.63, 0.7]) {
    for (const x of [0.48, 0.55, 0.4, 0.61]) {
      await canvas.click({
        position: { x: bounds!.width * x, y: bounds!.height * y },
      });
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
  await expect(page.locator(".selected-pills")).not.toBeEmpty();
  await page.screenshot({
    path: "../forma-component-selection.png",
    fullPage: true,
  });
});
