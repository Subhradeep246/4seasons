import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1512, height: 1100 } });
const messages = [],
  network = { javascript: 0, googleResponses: 0, denied: 0 };
const clean = (text) =>
  text
    .replace(/AIza[\w-]+/g, "[redacted]")
    .replace(/https?:\/\/[^\s"']+/g, (u) => {
      try {
        const url = new URL(u);
        return url.origin + url.pathname;
      } catch {
        return "[url]";
      }
    })
    .slice(0, 400);
page.on("console", (msg) => {
  if (msg.type() === "error") messages.push(clean(msg.text()));
});
page.on("pageerror", (e) => messages.push(clean(e.message)));
page.on("response", (r) => {
  const u = new URL(r.url());
  if (
    u.hostname.endsWith("googleapis.com") ||
    u.hostname.endsWith("gstatic.com")
  ) {
    network.googleResponses++;
    if (u.pathname === "/maps/api/js") network.javascript = r.status();
    if (r.status() === 403) network.denied++;
  }
});
try {
  await page.goto("http://127.0.0.1:5173");
  await page.getByRole("button", { name: /Google Maps/ }).click();
  await page.waitForFunction(
    () => {
      const s = document
        .querySelector("[data-map-status]")
        ?.getAttribute("data-map-status");
      return s === "loaded" || s === "error";
    },
    {},
    { timeout: 70000 },
  );
  const status = await page
    .locator("[data-map-status]")
    .getAttribute("data-map-status");
  const message = await page.locator(".map-message").allTextContents();
  await page.screenshot({ path: "../forma-google-live.png", fullPage: true });
  let locationLinked = false;
  if (status === "loaded") {
    await page
      .frameLocator('iframe[title="Google photorealistic 3D map"]')
      .locator("gmp-map-3d")
      .click({ position: { x: 400, y: 300 } });
    await expect(
      page.getByRole("heading", { name: "A closer look. A better building." }),
    ).toBeVisible();
    locationLinked = await page
      .locator(".viewport-bottom")
      .innerText()
      .then((t) => /40\.\d+, -73\.\d+/.test(t));
    if (!locationLinked) process.exitCode = 1;
  }
  console.log(
    JSON.stringify({
      status,
      locationLinked,
      message,
      network,
      errors: messages.slice(0, 8),
    }),
  );
  if (status !== "loaded") process.exitCode = 1;
} finally {
  await browser.close();
}
