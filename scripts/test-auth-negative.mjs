#!/usr/bin/env node
/**
 * Automated Negative & RBAC Auth Test Suite (Real Supabase + Filesystem Enumeration)
 *
 * Enumerates EVERY admin page under src/app/(admin)/admin/**\/page.tsx
 * and EVERY admin API route under src/app/api/admin/**\/route.ts from the filesystem
 * and verifies real end-to-end authentication, RBAC, anti-spoofing, headers, and rate limits.
 *
 * Usage:
 *   node scripts/test-auth-negative.mjs [BASE_URL]
 */

import fs from "node:fs";
import path from "node:path";

const BASE_URL = (process.argv[2] || process.env.TEST_BASE_URL || "http://127.0.0.1:3099").replace(/\/$/, "");
const ROOT = process.cwd();

let passed = 0;
let failed = 0;
const failures = [];

function assert(cond, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    failures.push(msg);
    console.error(`  ❌ FAIL: ${msg}`);
  }
}

function walkFiles(dir, targetName) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, targetName));
    } else if (entry.name === targetName) {
      results.push(full);
    }
  }
  return results.sort();
}

function routeFileToApiPath(filePath) {
  const rel = path.relative(path.join(ROOT, "src/app"), filePath);
  const dir = path.dirname(rel).replace(/\\/g, "/");
  // Replace dynamic segments like [id] with a sample ID
  return "/" + dir.replace(/\[[^\]]+\]/g, "test-id-123");
}

function pageFileToPath(filePath) {
  const rel = path.relative(path.join(ROOT, "src/app/(admin)"), filePath);
  const dir = path.dirname(rel).replace(/\\/g, "/");
  return "/" + dir;
}

function extractHttpMethods(filePath) {
  const src = fs.readFileSync(filePath, "utf8");
  const matches = [...src.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)];
  return matches.map((m) => m[1]);
}

function extractCookies(res) {
  const getSetCookie = res.headers.getSetCookie?.bind(res.headers);
  const raw = getSetCookie ? getSetCookie() : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie")] : []);
  const jar = new Map();
  for (const line of raw) {
    const first = line.split(";")[0];
    const eq = first.indexOf("=");
    if (eq > 0) {
      jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
    }
  }
  return { raw, jar };
}

function jarToHeader(jar) {
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

async function loginAs(email, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    redirect: "manual",
  });
  const data = await res.json().catch(() => ({}));
  const { raw, jar } = extractCookies(res);
  return { status: res.status, data, rawSetCookies: raw, cookieHeader: jarToHeader(jar) };
}

async function main() {
  console.log(`\n🔐 Running Automated Auth & RBAC Negative Test Suite against ${BASE_URL}\n`);

  // 1. Enumerate routes from filesystem
  const adminPageFiles = walkFiles(path.join(ROOT, "src/app/(admin)/admin"), "page.tsx");
  const adminApiFiles = walkFiles(path.join(ROOT, "src/app/api/admin"), "route.ts");

  console.log(`Discovered ${adminPageFiles.length} admin pages and ${adminApiFiles.length} admin API route files from filesystem.`);
  assert(adminPageFiles.length >= 19, `Expected >= 19 admin pages, found ${adminPageFiles.length}`);
  assert(adminApiFiles.length >= 32, `Expected >= 32 admin API routes, found ${adminApiFiles.length}`);

  // 2. Static source-code guard verification
  console.log("\n[1/7] Verifying server-side requireRole() presence on every enumerated file...");
  for (const f of adminPageFiles) {
    const src = fs.readFileSync(f, "utf8");
    assert(src.includes("requirePageRole("), `Missing requirePageRole() in ${path.relative(ROOT, f)}`);
  }
  for (const f of adminApiFiles) {
    const src = fs.readFileSync(f, "utf8");
    assert(src.includes("requireRole("), `Missing requireRole() in ${path.relative(ROOT, f)}`);
    assert(!src.includes("x-ampm-role"), `Forbidden x-ampm-role reference in ${path.relative(ROOT, f)}`);
    assert(!src.includes("createAdminClient"), `Forbidden createAdminClient in ${path.relative(ROOT, f)}`);
  }

  const adminPages = adminPageFiles.map((f) => pageFileToPath(f));
  const adminApiEndpoints = adminApiFiles.flatMap((f) => {
    const urlPath = routeFileToApiPath(f);
    return extractHttpMethods(f).map((method) => ({ method, urlPath }));
  });
  console.log(`Total enumerated admin API method+route pairs: ${adminApiEndpoints.length}`);

  // 3. Unauthenticated tests across EVERY route
  console.log("\n[2/7] Testing unauthenticated access across all admin APIs & pages...");
  for (const { method, urlPath } of adminApiEndpoints) {
    const res = await fetch(`${BASE_URL}${urlPath}`, {
      method,
      headers: method === "GET" ? {} : { "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify({}),
      redirect: "manual",
    });
    assert(
      res.status === 401,
      `Unauthenticated ${method} ${urlPath} expected 401, got ${res.status}`
    );
  }
  for (const pagePath of adminPages) {
    const res = await fetch(`${BASE_URL}${pagePath}`, { redirect: "manual" });
    const loc = res.headers.get("location") || "";
    assert(
      (res.status === 307 || res.status === 302) && loc.includes("/login"),
      `Unauthenticated GET ${pagePath} expected redirect to /login, got ${res.status} (${loc})`
    );
  }

  // 4. Forged cookie + spoofed header + body role injection
  console.log("\n[3/7] Testing forged cookie + spoofed x-ampm-role + body staff_role...");
  const forgedCookie = `ampm_session_user=${encodeURIComponent(
    JSON.stringify({ id: "fake", email: "owner@ampm.com", role: "owner", roles: ["owner", "admin"] })
  )}`;
  for (const { method, urlPath } of adminApiEndpoints) {
    const res = await fetch(`${BASE_URL}${urlPath}`, {
      method,
      headers: {
        Cookie: forgedCookie,
        "x-ampm-role": "owner",
        "x-ampm-user": "Spoofed Owner",
        ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
      },
      body:
        method === "GET"
          ? undefined
          : JSON.stringify({ staff_role: "owner", role: "owner", callerRole: "owner" }),
      redirect: "manual",
    });
    assert(
      res.status === 401,
      `Forged/spoofed ${method} ${urlPath} expected 401, got ${res.status}`
    );
  }
  for (const pagePath of adminPages) {
    const res = await fetch(`${BASE_URL}${pagePath}`, {
      headers: { Cookie: forgedCookie, "x-ampm-role": "owner" },
      redirect: "manual",
    });
    const loc = res.headers.get("location") || "";
    assert(
      (res.status === 307 || res.status === 302) && loc.includes("/login"),
      `Forged cookie GET ${pagePath} expected redirect to /login, got ${res.status} (${loc})`
    );
  }

  // 5. Real Supabase Member account -> must get 403 on EVERY admin API & redirected from EVERY admin page
  console.log("\n[4/7] Testing real Supabase 'member' session across all admin APIs & pages...");
  const memberLogin = await loginAs("member@ampm.com", "demo1234");
  assert(memberLogin.status === 200 && memberLogin.data.success, `Member login failed: ${memberLogin.status}`);
  assert(memberLogin.data.user?.role === "member", `Expected member role, got ${memberLogin.data.user?.role}`);
  assert(
    memberLogin.rawSetCookies.some((c) => c.startsWith("sb-") && /httponly/i.test(c)),
    `Expected HttpOnly Supabase sb-* session cookie on login`
  );
  assert(
    !memberLogin.rawSetCookies.some((c) => c.startsWith("ampm_session_user=") && !c.includes("Max-Age=0") && !c.includes("Expires=Thu, 01 Jan 1970")),
    `Legacy unsigned ampm_session_user cookie must not be set on login`
  );

  for (const { method, urlPath } of adminApiEndpoints) {
    const res = await fetch(`${BASE_URL}${urlPath}`, {
      method,
      headers: {
        Cookie: memberLogin.cookieHeader,
        "x-ampm-role": "owner",
        ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
      },
      body:
        method === "GET"
          ? undefined
          : JSON.stringify({ staff_role: "owner", role: "owner" }),
      redirect: "manual",
    });
    assert(
      res.status === 403,
      `Member ${method} ${urlPath} expected 403, got ${res.status}`
    );
  }
  for (const pagePath of adminPages) {
    const res = await fetch(`${BASE_URL}${pagePath}`, {
      headers: { Cookie: memberLogin.cookieHeader, "x-ampm-role": "owner" },
      redirect: "manual",
    });
    const loc = res.headers.get("location") || "";
    assert(
      (res.status === 307 || res.status === 302) && loc.includes("/dashboard"),
      `Member GET ${pagePath} expected redirect to /dashboard, got ${res.status} (${loc})`
    );
  }

  // 6. Real Supabase kitchen_staff -> fine-grained role separation
  console.log("\n[5/7] Testing fine-grained staff RBAC (kitchen_staff vs management routes)...");
  const kitchenLogin = await loginAs("kitchen@ampm.com", "demo1234");
  assert(kitchenLogin.status === 200, `Kitchen login failed: ${kitchenLogin.status}`);
  assert(kitchenLogin.data.user?.role === "kitchen_staff", `Expected kitchen_staff, got ${kitchenLogin.data.user?.role}`);

  const kdsRes = await fetch(`${BASE_URL}/api/admin/kds`, {
    headers: { Cookie: kitchenLogin.cookieHeader },
    redirect: "manual",
  });
  assert(kdsRes.status === 200, `kitchen_staff GET /api/admin/kds expected 200, got ${kdsRes.status}`);
  assert(
    (kdsRes.headers.get("cache-control") || "").includes("no-store"),
    `Admin API must return Cache-Control: no-store`
  );
  assert(
    (kdsRes.headers.get("vary") || "").toLowerCase().includes("cookie"),
    `Admin API must return Vary: Cookie`
  );

  // kitchen_staff must be 403 on management-only APIs even with spoofed x-ampm-role: owner
  for (const [method, urlPath] of [
    ["GET", "/api/admin/staff"],
    ["GET", "/api/admin/financials"],
    ["POST", "/api/admin/financials/refund"],
    ["GET", "/api/admin/expenses"],
    ["POST", "/api/admin/settings/pricing"],
    ["POST", "/api/admin/packs"],
  ]) {
    const res = await fetch(`${BASE_URL}${urlPath}`, {
      method,
      headers: {
        Cookie: kitchenLogin.cookieHeader,
        "x-ampm-role": "owner",
        ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
      },
      body: method === "GET" ? undefined : JSON.stringify({}),
      redirect: "manual",
    });
    assert(
      res.status === 403,
      `kitchen_staff ${method} ${urlPath} expected 403, got ${res.status}`
    );
  }

  // kitchen_staff visiting /admin/staff page must be redirected to /admin/kds by Server Component requirePageRole
  const kitchenStaffPageRes = await fetch(`${BASE_URL}/admin/staff`, {
    headers: { Cookie: kitchenLogin.cookieHeader },
    redirect: "manual",
  });
  assert(
    kitchenStaffPageRes.status === 307 || kitchenStaffPageRes.status === 302,
    `kitchen_staff GET /admin/staff expected redirect, got ${kitchenStaffPageRes.status}`
  );

  // 7. Real Supabase owner -> allowed on management APIs & pages + logout invalidation
  console.log("\n[6/7] Testing real Supabase 'owner' session, no-store headers, and logout...");
  const ownerLogin = await loginAs("owner@ampm.com", "demo1234");
  assert(ownerLogin.status === 200, `Owner login failed: ${ownerLogin.status}`);
  assert(ownerLogin.data.user?.role === "owner", `Expected owner role, got ${ownerLogin.data.user?.role}`);

  for (const urlPath of [
    "/api/admin/dashboard",
    "/api/admin/staff",
    "/api/admin/financials",
    "/api/admin/packs",
    "/api/admin/trials",
    "/api/admin/moderation",
  ]) {
    const res = await fetch(`${BASE_URL}${urlPath}`, {
      headers: { Cookie: ownerLogin.cookieHeader },
      redirect: "manual",
    });
    assert(res.status === 200, `Owner GET ${urlPath} expected 200, got ${res.status}`);
    assert(
      (res.headers.get("cache-control") || "").includes("no-store"),
      `Owner GET ${urlPath} missing no-store Cache-Control`
    );
    assert(
      (res.headers.get("vary") || "").toLowerCase().includes("cookie"),
      `Owner GET ${urlPath} missing Vary: Cookie`
    );
  }

  const ownerAdminPage = await fetch(`${BASE_URL}/admin`, {
    headers: { Cookie: ownerLogin.cookieHeader },
    redirect: "manual",
  });
  assert(ownerAdminPage.status === 200, `Owner GET /admin expected 200, got ${ownerAdminPage.status}`);
  assert(
    (ownerAdminPage.headers.get("cache-control") || "").includes("no-store"),
    `Owner GET /admin missing no-store`
  );

  // Public order status token enforcement
  const noTokRes = await fetch(`${BASE_URL}/api/cafe/orders/ord-test/status`);
  assert(noTokRes.status === 403, `Public order status without token expected 403, got ${noTokRes.status}`);

  // Logout invalidates session
  const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: ownerLogin.cookieHeader },
  });
  assert(logoutRes.status === 200, `Logout expected 200, got ${logoutRes.status}`);
  const afterLogout = await fetch(`${BASE_URL}/api/admin/dashboard`, {
    headers: { Cookie: ownerLogin.cookieHeader },
  });
  assert(afterLogout.status === 401, `Post-logout /api/admin/dashboard expected 401, got ${afterLogout.status}`);

  // 8. Auth endpoint rate limiting check (isolated random email so seeded accounts aren't locked)
  console.log("\n[7/7] Testing login rate limiting (429 after repeated failures)...");
  const rlEmail = `ratelimit_${Date.now()}@example.com`;
  let got429 = false;
  for (let i = 0; i < 12; i++) {
    const r = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": `198.51.100.${(i % 200) + 1}`,
      },
      body: JSON.stringify({ email: rlEmail, password: "wrong-password-123" }),
    });
    if (r.status === 429) {
      got429 = true;
      break;
    }
  }
  assert(got429, `Expected 429 rate-limit response on repeated login attempts for ${rlEmail}`);

  console.log(`\n════════════════════════════════════════════════════════════`);
  console.log(`Auth & RBAC Negative Test Suite: ${passed} passed, ${failed} failed`);
  console.log(`════════════════════════════════════════════════════════════\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});
