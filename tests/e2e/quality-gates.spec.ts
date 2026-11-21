import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";

const SCREENSHOT_DIR = path.join(process.cwd(), "docs/reports/screenshots-after-final");
const IS_VERCEL_PREVIEW = (process.env.E2E_BASE_URL || "").includes("vercel.app");

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe("Quality Gate 1: Responsive & Zero Horizontal Overflow", () => {
  const viewports = [
    { name: "mobile-360", width: 360, height: 640 },
    { name: "mobile-390", width: 390, height: 844 },
    { name: "tablet-768", width: 768, height: 1024 },
    { name: "desktop-1280", width: 1280, height: 800 },
  ];

  const publicRoutes = ["/", "/book", "/menu", "/about", "/events", "/contact", "/login"];

  for (const vp of viewports) {
    test(`zero horizontal overflow across public pages at ${vp.width}x${vp.height}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of publicRoutes) {
        await page.goto(route, { waitUntil: "load" });
        await page.waitForTimeout(400);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow, `Overflow on ${route} at ${vp.width}px`).toBeLessThanOrEqual(1);

        if (vp.width === 390 && (route === "/" || route === "/book" || route === "/menu")) {
          const slug = route === "/" ? "home" : route.slice(1);
          await page.screenshot({
            path: path.join(SCREENSHOT_DIR, `${slug}-390x844.png`),
            fullPage: false,
          });
        }
      }
    });
  }
});

test.describe("Quality Gate 2: Anonymous Bundle Isolation & Footer Login", () => {
  test("anonymous visitor at '/' receives zero admin JS and sees subtle footer Login link", async ({ page }) => {
    const loadedScripts: string[] = [];
    page.on("response", (res) => {
      if (res.request().resourceType() === "script") {
        loadedScripts.push(res.url());
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    const homeRes = await page.goto("/", { waitUntil: "load" });
    expect(homeRes?.status()).toBe(200);

    const adminScripts = loadedScripts.filter((u) => u.includes("(admin)") || u.includes("/admin/"));
    expect(adminScripts, "Anonymous visitor must receive zero admin JS").toHaveLength(0);

    // Subtle Login link in footer
    const footerLogin = page.locator('footer a[href="/login"]');
    await expect(footerLogin).toBeVisible();
    await footerLogin.click();
    await page.waitForURL("**/login");

    // Zero demo login buttons
    await expect(page.getByText(/Quick Demo Logins/i)).toHaveCount(0);
    await expect(page.getByText(/demo1234/i)).toHaveCount(0);
  });
});

test.describe("Quality Gate 3: Single Main URL '/', Role Routing, Switch-View & Mobile Admin Shell", () => {
  test("owner logs in -> lands at '/' showing PMS, non-cacheable headers, mobile bottom tabs, switch-view toggle", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // 1. Login via real Supabase Auth form
    await page.goto("/login", { waitUntil: "load" });
    await page.fill("#login-email", "owner@ampm.com");
    await page.fill("#login-password", "demo1234");

    const navPromise = page.waitForURL((url) => url.pathname === "/", { timeout: 25_000 });
    await page.click('button[type="submit"]');
    await navPromise;
    await page.waitForLoadState("load");
    await page.waitForTimeout(600);

    // Verify URL stayed "/" while rendering PMS Overview
    expect(new URL(page.url()).pathname).toBe("/");

    // Verify staff response headers directly via reload
    const pmsRes = await page.reload({ waitUntil: "load" });
    await page.waitForTimeout(500);
    const headers = pmsRes?.headers() || {};
    expect(headers["cache-control"] || "").toContain("no-store");
    expect(headers["cache-control"] || "").toContain("private");
    if (IS_VERCEL_PREVIEW) {
      expect(headers["x-vercel-cache"] || "MISS").not.toBe("HIT");
    }

    // Mobile admin shell check: sidebar hidden, bottom tab bar visible, no horizontal overflow
    const sidebarBox = await page.locator('aside[aria-label="PMS Sidebar"]').boundingBox();
    expect(sidebarBox).toBeNull();
    await expect(page.locator('nav[aria-label="Mobile PMS tabs"]')).toBeVisible();
    const adminOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(adminOverflow).toBeLessThanOrEqual(1);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "admin-overview-390x844.png"),
      fullPage: false,
    });

    // 2. Open "More" sheet -> click "View customer site"
    await page.getByRole("button", { name: /Open more PMS sections/i }).click();
    const viewCustomerBtn = page.getByRole("button", { name: /View customer site/i });
    await expect(viewCustomerBtn).toBeVisible();
    await viewCustomerBtn.click();
    await page.waitForLoadState("load");
    await page.waitForTimeout(600);

    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.getByRole("link", { name: /Book Now/i }).first()).toBeVisible();

    // 3. Open mobile public nav drawer -> verify "Back to dashboard" button & click it
    await page.getByRole("button", { name: /Open navigation menu/i }).click();
    const backBtn = page.getByRole("button", { name: /Back to dashboard/i });
    await expect(backBtn).toBeVisible();
    await backBtn.click();
    await page.waitForLoadState("load");
    await page.waitForTimeout(600);

    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.locator('nav[aria-label="Mobile PMS tabs"]')).toBeVisible();
  });

  test("kitchen_staff lands on KDS at '/' and is blocked from /admin/staff", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/login", { waitUntil: "load" });
    await page.fill("#login-email", "kitchen@ampm.com");
    await page.fill("#login-password", "demo1234");
    await Promise.all([
      page.waitForURL((url) => url.pathname === "/", { timeout: 25_000 }),
      page.click('button[type="submit"]'),
    ]);
    await page.waitForLoadState("load");
    await page.waitForTimeout(600);

    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.locator("main").getByText(/Kitchen Display|KDS/i).first()).toBeVisible();

    // Desktop "View customer site" button visible in header
    await expect(page.getByRole("button", { name: /View customer site/i }).first()).toBeVisible();

    // Attempt to visit restricted /admin/staff -> redirected back to /admin/kds
    await page.goto("/admin/staff", { waitUntil: "load" });
    expect(new URL(page.url()).pathname).toBe("/admin/kds");
  });
});
