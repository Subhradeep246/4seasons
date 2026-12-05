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
  await expect(
    page.getByRole("button", { name: "Google 3D", exact: true }),
  ).toHaveClass(/active/);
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
      .evaluate((el) => {
        el.addEventListener("gmp-click", (e) => {
          const p = e.position;
          el.setAttribute(
            "data-last-click",
            JSON.stringify(
              p
                ? {
                    lat: typeof p.lat === "function" ? p.lat() : p.lat,
                    lng: typeof p.lng === "function" ? p.lng() : p.lng,
                  }
                : null,
            ),
          );
        });
      });
    for (const position of [
      { x: 400, y: 300 },
      { x: 600, y: 400 },
      { x: 800, y: 500 },
      { x: 900, y: 400 },
    ]) {
      await page
        .frameLocator('iframe[title="Google photorealistic 3D map"]')
        .locator("gmp-map-3d")
        .click({ position });
      await page.waitForTimeout(2000);
      if (await page.locator(".inspection-stage").count()) break;
    }
    if (!(await page.locator(".inspection-stage").count()))
      console.log(
        JSON.stringify({
          toast: await page.getByRole("status").allTextContents(),
          lastClick: await page
            .frameLocator('iframe[title="Google photorealistic 3D map"]')
            .locator("gmp-map-3d")
            .getAttribute("data-last-click"),
        }),
      );
    await expect(page.locator(".inspection-stage")).toBeVisible({
      timeout: 12000,
    });
    locationLinked = /^\d+$/.test(
      await page.locator(".inspection-stage").getAttribute("data-building-bin"),
    );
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
