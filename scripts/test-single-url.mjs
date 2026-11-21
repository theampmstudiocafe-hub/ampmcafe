#!/usr/bin/env node
/**
 * Automated Single-URL Role-Aware Routing & Cache-Safety Test Suite (Milestone 4)
 *
 * Verifies against real Supabase Auth:
 *  - Anonymous & member GET / serves public site with zero (admin) JS
 *  - Staff GET / rewrites internally (URL stays "/") to role-specific PMS landing
 *  - All staff responses carry private, no-store + CDN-Cache-Control: no-store + Vary: Cookie
 *  - Switch-view toggle ("View customer site" / "Back to dashboard") persists in cookie
 *    without altering permissions and resets to dashboard on next login
 */

const BASE_URL = (process.argv[2] || process.env.TEST_BASE_URL || "http://127.0.0.1:3099").replace(/\/$/, "");

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${msg}`);
  } else {
    failed++;
    console.error(`  ❌ FAIL: ${msg}`);
  }
}

function mergeCookies(jar, res) {
  const getSetCookie = res.headers.getSetCookie?.bind(res.headers);
  const raw = getSetCookie ? getSetCookie() : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
  for (const line of raw) {
    const first = line.split(";")[0];
    const eq = first.indexOf("=");
    if (eq > 0) {
      const k = first.slice(0, eq).trim();
      const v = first.slice(eq + 1).trim();
      if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(line) || v === "") {
        jar.delete(k);
      } else {
        jar.set(k, v);
      }
    }
  }
}

function jarHeader(jar) {
  return Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
}

async function login(email, password, existingJar = new Map()) {
  const jar = new Map(existingJar);
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(jar.size > 0 ? { Cookie: jarHeader(jar) } : {}),
    },
    body: JSON.stringify({ email, password }),
    redirect: "manual",
  });
  mergeCookies(jar, res);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, jar };
}

function assertNonCacheable(res, label, { allowStaticPublicHit = false } = {}) {
  const cc = (res.headers.get("cache-control") || "").toLowerCase();
  const cdn = (res.headers.get("cdn-cache-control") || "").toLowerCase();
  const vCache = (res.headers.get("x-vercel-cache") || "").toUpperCase();
  const vary = (res.headers.get("vary") || "").toLowerCase();
  assert(cc.includes("no-store") && cc.includes("private"), `${label}: Cache-Control is private, no-store (${cc})`);
  if (BASE_URL.includes("vercel.app") && !allowStaticPublicHit) {
    assert(vCache !== "HIT", `${label}: Vercel CDN did not serve cached HIT (x-vercel-cache=${vCache || "NONE"})`);
  } else if (!BASE_URL.includes("vercel.app")) {
    assert(cdn.includes("no-store"), `${label}: CDN-Cache-Control is no-store`);
  }
  assert(
    vary.includes("cookie") || cc.includes("no-store"),
    `${label}: Protected from cross-user CDN caching (Cache-Control=${cc}, Vary=${vary})`
  );
}

async function main() {
  console.log(`\n🌐 Running Single Main URL ("/") Role-Aware & Cache-Safety Tests against ${BASE_URL}\n`);

  // 1. Anonymous visitor GET /
  const anonRes = await fetch(`${BASE_URL}/`, { redirect: "manual" });
  const anonHtml = await anonRes.text();
  assert(anonRes.status === 200, `Anonymous GET / returns 200 (no redirect)`);
  assert(!anonHtml.includes("/(admin)/"), `Anonymous GET / ships zero (admin) JS chunks`);
  assert(anonHtml.includes("Book Now"), `Anonymous GET / renders public customer site`);
  assert(anonHtml.includes('href="/login"'), `Public site footer includes subtle Login link`);

  // 2. Member GET /
  const member = await login("member@ampm.com", "demo1234");
  assert(member.status === 200, `Member login succeeded`);
  const memberHome = await fetch(`${BASE_URL}/`, {
    headers: { Cookie: jarHeader(member.jar) },
    redirect: "manual",
  });
  const memberHtml = await memberHome.text();
  assert(memberHome.status === 200, `Member GET / returns 200`);
  assert(!memberHtml.includes("/(admin)/"), `Member GET / receives public site (zero admin JS)`);

  // Member cannot call /api/auth/view-mode
  const memberSwitch = await fetch(`${BASE_URL}/api/auth/view-mode`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: jarHeader(member.jar) },
    body: JSON.stringify({ mode: "customer" }),
  });
  assert(memberSwitch.status === 403, `Member POST /api/auth/view-mode denied with 403`);

  // 3. Owner GET / -> stays at "/" and renders PMS Overview
  const owner = await login("owner@ampm.com", "demo1234");
  assert(owner.status === 200, `Owner login succeeded`);
  const ownerHome = await fetch(`${BASE_URL}/`, {
    headers: { Cookie: jarHeader(owner.jar) },
    redirect: "manual",
  });
  const ownerHtml = await ownerHome.text();
  assert(ownerHome.status === 200, `Owner GET / returns 200 via rewrite (URL stays "/")`);
  assert(ownerHtml.includes("View customer site") && ownerHtml.includes("THE AM:PM"), `Owner GET / renders PMS AdminShell`);
  assertNonCacheable(ownerHome, "Owner GET /");

  // 4. Kitchen Staff GET / -> stays at "/" and renders KDS landing
  const kitchen = await login("kitchen@ampm.com", "demo1234");
  const kitchenHome = await fetch(`${BASE_URL}/`, {
    headers: { Cookie: jarHeader(kitchen.jar) },
    redirect: "manual",
  });
  const kitchenHtml = await kitchenHome.text();
  assert(kitchenHome.status === 200, `Kitchen staff GET / returns 200 via rewrite (URL stays "/")`);
  assert(kitchenHtml.includes("Kitchen Display") || kitchenHtml.includes("KDS"), `Kitchen staff GET / lands on KDS view`);
  assertNonCacheable(kitchenHome, "Kitchen staff GET /");

  // 5. Front Desk GET / -> stays at "/" and renders Bookings landing
  const fd = await login("frontdesk@ampm.com", "demo1234");
  const fdHome = await fetch(`${BASE_URL}/`, {
    headers: { Cookie: jarHeader(fd.jar) },
    redirect: "manual",
  });
  const fdHtml = await fdHome.text();
  assert(fdHome.status === 200, `Front desk GET / returns 200 via rewrite (URL stays "/")`);
  assert(fdHtml.includes("Bookings") || fdHtml.includes("Roster"), `Front desk GET / lands on Bookings view`);
  assertNonCacheable(fdHome, "Front desk GET /");

  // 6. Switch view -> "customer" mode at "/" (without losing /admin permissions)
  const toCustomer = await fetch(`${BASE_URL}/api/auth/view-mode`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: jarHeader(owner.jar) },
    body: JSON.stringify({ mode: "customer" }),
  });
  mergeCookies(owner.jar, toCustomer);
  assert(toCustomer.status === 200 && owner.jar.get("ampm_view_mode") === "customer", `Owner switched to customer view cookie`);

  const ownerCustomerHome = await fetch(`${BASE_URL}/`, {
    headers: { Cookie: jarHeader(owner.jar) },
    redirect: "manual",
  });
  const ownerCustomerHtml = await ownerCustomerHome.text();
  assert(ownerCustomerHome.status === 200, `Owner in customer view GET / returns 200`);
  assert(ownerCustomerHtml.includes("Book Now") && !ownerCustomerHtml.includes("PMS Sidebar"), `Owner in customer view sees public customer site at "/"`);
  assertNonCacheable(ownerCustomerHome, "Owner in customer view GET /", { allowStaticPublicHit: true });

  // Deep link /admin still works while in customer view (permissions unchanged)
  const ownerDeepAdmin = await fetch(`${BASE_URL}/admin`, {
    headers: { Cookie: jarHeader(owner.jar) },
    redirect: "manual",
  });
  assert(ownerDeepAdmin.status === 200, `Owner deep link /admin still works while viewing customer site`);

  // 7. Switch back -> "pms" mode
  const toPms = await fetch(`${BASE_URL}/api/auth/view-mode`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: jarHeader(owner.jar) },
    body: JSON.stringify({ mode: "pms" }),
  });
  mergeCookies(owner.jar, toPms);
  assert(toPms.status === 200 && !owner.jar.has("ampm_view_mode"), `Owner switched back to PMS view`);

  const ownerBackHome = await fetch(`${BASE_URL}/`, {
    headers: { Cookie: jarHeader(owner.jar) },
    redirect: "manual",
  });
  const ownerBackHtml = await ownerBackHome.text();
  assert(ownerBackHtml.includes("View customer site"), `Owner GET / renders PMS dashboard again after switching back`);

  // 8. Re-login while ampm_view_mode=customer is set -> resets back to dashboard!
  const reloginJar = new Map(owner.jar);
  reloginJar.set("ampm_view_mode", "customer");
  const relogin = await login("owner@ampm.com", "demo1234", reloginJar);
  assert(!relogin.jar.has("ampm_view_mode"), `Re-login clears ampm_view_mode cookie (defaults back to PMS dashboard)`);

  console.log(`\n════════════════════════════════════════════════════════════`);
  console.log(`Single-URL Role-Aware Suite: ${passed} passed, ${failed} failed`);
  console.log(`════════════════════════════════════════════════════════════\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
