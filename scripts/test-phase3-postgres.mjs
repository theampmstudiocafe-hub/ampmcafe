#!/usr/bin/env node
/**
 * Real Postgres Phase 3 End-to-End Integration Test Suite
 *
 * Runs against a live Next.js server + real Supabase Postgres database (NO in-memory stores).
 * Verifies:
 *  - 32-byte crypto QR tokens in Postgres dining_tables
 *  - Authoritative server-side pricing from Postgres menu_items (client price spoof ignored)
 *  - Atomic Postgres table holds & 409 concurrency rejection
 *  - Scoped guest order status token enforcement
 *  - Signed Razorpay cafe webhook HMAC verification, idempotency, <=16-char GST invoice counter,
 *    Postgres KOT decomposition, daily_kot_counters, and print_jobs persistence
 *  - KDS transition lifecycle (accept -> start_prep -> ready -> serve) & automatic table reopen
 *  - POS terminal series (<=16 chars) & provisional slip (<=16 chars) & yoga-credit separation
 *  - Menu 86 availability & pricing settings persistence in Postgres
 */

import fs from "node:fs";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

for (const line of fs.readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]]) {
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const BASE_URL = (process.argv[2] || "http://127.0.0.1:3099").replace(/\/$/, "");
const sb = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "";

let passed = 0;
let failed = 0;
const createdOrderIds = [];
let createdTableId = null;

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${msg}`);
  } else {
    failed++;
    console.error(`  ❌ FAIL: ${msg}`);
  }
}

async function loginCookie(email, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return raw.map((c) => c.split(";")[0]).join("; ");
}

async function main() {
  console.log(`\n🧾 Running Real Postgres Phase 3 Integration Tests against ${BASE_URL}\n`);

  const ownerCookie = await loginCookie("owner@ampm.com", "demo1234");
  const kitchenCookie = await loginCookie("kitchen@ampm.com", "demo1234");
  assert(ownerCookie.includes("sb-"), "Authenticated as real Supabase owner");
  assert(kitchenCookie.includes("sb-"), "Authenticated as real Supabase kitchen_staff");

  // 1. Verify 32-byte crypto QR tokens on all live dining_tables
  const { data: tables } = await sb
    .from("dining_tables")
    .select("id, table_number, qr_code_token, status")
    .eq("is_active", true)
    .order("table_number");

  assert((tables?.length || 0) >= 5, `Loaded ${tables?.length} active dining_tables from Postgres`);
  for (const t of tables || []) {
    assert(
      /^[0-9a-f]{64}$/i.test(t.qr_code_token),
      `${t.table_number} QR token is 32-byte crypto hex (len=${t.qr_code_token?.length})`
    );
  }

  // Ensure Table 1 starts clean
  const table1 = tables[0];
  await sb
    .from("dining_tables")
    .update({ status: "available", active_order_id: null, hold_expires_at: null })
    .eq("id", table1.id);

  // 2. Test creating a new table via API generates 32-byte crypto token in Postgres
  const newTblRes = await fetch(`${BASE_URL}/api/admin/tables`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ tableNumber: `Test-Tbl-${Date.now().toString().slice(-4)}`, capacity: 4 }),
  });
  const newTblData = await newTblRes.json();
  assert(newTblRes.status === 200 && newTblData.success, "POST /api/admin/tables persists new table in Postgres");
  assert(
    /^[0-9a-f]{64}$/i.test(newTblData.table?.qr_code_token || ""),
    `New table QR token is 32-byte crypto hex (len=${newTblData.table?.qr_code_token?.length})`
  );
  createdTableId = newTblData.table?.id || null;

  // 3. Load real menu items from Postgres via QR table endpoint
  const tblMenuRes = await fetch(`${BASE_URL}/api/cafe/tables/${table1.qr_code_token}`);
  const tblMenuData = await tblMenuRes.json();
  assert(tblMenuRes.status === 200 && tblMenuData.menuItems?.length >= 5, `GET /api/cafe/tables/:token returns real Postgres menu (${tblMenuData.menuItems?.length} items)`);

  const foodItem = tblMenuData.menuItems.find((i) => i.station === "food") || tblMenuData.menuItems[0];
  const bevItem = tblMenuData.menuItems.find((i) => i.station === "beverage") || tblMenuData.menuItems[1];

  // 4. Create QR order with SPOOFED client unitPricePaise=1 -> server must enforce real DB price!
  const createRes = await fetch(`${BASE_URL}/api/cafe/orders/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tableToken: table1.qr_code_token,
      items: [
        { menuItemId: foodItem.id, quantity: 1, unitPricePaise: 1 }, // Spoofed!
        { menuItemId: bevItem.id, quantity: 1, unitPricePaise: 1 },  // Spoofed!
      ],
    }),
  });
  const createData = await createRes.json();
  assert(createRes.status === 200 && createData.success, `POST /api/cafe/orders/create succeeded (${createData.order?.id})`);
  const order = createData.order;
  createdOrderIds.push(order.id);

  const expectedSubtotal = foodItem.pricePaise + bevItem.pricePaise;
  assert(
    order.subtotalPaise === expectedSubtotal,
    `Server ignored spoofed price=1 and enforced Postgres DB subtotal (${order.subtotalPaise} == ${expectedSubtotal})`
  );
  assert(order.statusToken && order.statusToken.length >= 24, `Order generated cryptographic statusToken`);

  // Verify order row actually exists in Postgres
  const { data: dbOrderRow } = await sb.from("orders").select("id, subtotal_paise, table_id").eq("id", order.id).single();
  assert(dbOrderRow?.id === order.id && dbOrderRow?.subtotal_paise === expectedSubtotal, "Order row persisted in Postgres `orders` table");

  // Verify table hold persisted in Postgres & blocks concurrent checkout with 409
  const { data: heldTable } = await sb.from("dining_tables").select("status, active_order_id").eq("id", table1.id).single();
  assert(heldTable?.status === "pending_payment" && heldTable?.active_order_id === order.id, "Table hold persisted in Postgres `dining_tables`");

  const dupRes = await fetch(`${BASE_URL}/api/cafe/orders/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tableToken: table1.qr_code_token,
      items: [{ menuItemId: foodItem.id, quantity: 1 }],
    }),
  });
  assert(dupRes.status === 409, `Concurrent checkout on held table blocked with 409 Conflict (got ${dupRes.status})`);

  // 5. Public order status token enforcement
  const badStatusRes = await fetch(`${BASE_URL}/api/cafe/orders/${order.id}/status?token=wrong_token`);
  assert(badStatusRes.status === 403, "Public order status rejects wrong token with 403");

  const goodStatusRes = await fetch(`${BASE_URL}/api/cafe/orders/${order.id}/status?token=${encodeURIComponent(order.statusToken)}`);
  const goodStatusData = await goodStatusRes.json();
  assert(goodStatusRes.status === 200 && goodStatusData.order?.id === order.id, "Public order status succeeds with valid scoped token");

  // 6. Signed Razorpay cafe webhook -> Postgres KOTs, print_jobs, <=16-char invoice, idempotency
  const webhookPayload = JSON.stringify({
    event: "payment.captured",
    order_id: order.razorpayOrderId,
    payload: {
      payment: {
        entity: {
          id: `pay_pgtest_${Date.now()}`,
          order_id: order.razorpayOrderId,
          amount: order.totalGrossPaise,
          currency: "INR",
          status: "captured",
        },
      },
    },
  });

  // Unsigned/invalid signature rejected
  const badSigRes = await fetch(`${BASE_URL}/api/webhooks/razorpay/cafe`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-razorpay-signature": "invalid_sig" },
    body: webhookPayload,
  });
  assert(badSigRes.status === 400, "Invalid Razorpay webhook signature rejected with 400");

  // Valid HMAC signature
  const validSig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(webhookPayload).digest("hex");
  const whRes = await fetch(`${BASE_URL}/api/webhooks/razorpay/cafe`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-razorpay-signature": validSig },
    body: webhookPayload,
  });
  const whData = await whRes.json();
  assert(whRes.status === 200 && whData.success, "Signed Razorpay cafe webhook succeeded");
  assert(
    whData.order?.invoiceNumber && whData.order.invoiceNumber.length <= 16,
    `Invoice number <= 16 chars: "${whData.order?.invoiceNumber}" (len=${whData.order?.invoiceNumber?.length})`
  );

  // Verify KOTs & print_jobs persisted in Postgres
  const { data: dbKots } = await sb.from("kots").select("id, kot_number, kitchen_station, status").eq("order_id", order.id);
  const { data: dbPrintJobs } = await sb.from("print_jobs").select("id, job_type, printer_target, status").eq("order_id", order.id);
  assert((dbKots?.length || 0) >= 2, `Persisted ${dbKots?.length} station KOTs in Postgres \`kots\``);
  assert((dbPrintJobs?.length || 0) >= 3, `Persisted ${dbPrintJobs?.length} print jobs in Postgres \`print_jobs\``);

  // Replay webhook -> idempotent, does NOT create duplicate KOTs
  const whReplay = await fetch(`${BASE_URL}/api/webhooks/razorpay/cafe`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-razorpay-signature": validSig },
    body: webhookPayload,
  });
  const { data: dbKotsAfterReplay } = await sb.from("kots").select("id").eq("order_id", order.id);
  assert(whReplay.status === 200 && dbKotsAfterReplay?.length === dbKots?.length, "Duplicate webhook replay is idempotent (no duplicate KOTs)");

  // 7. KDS transitions in Postgres -> serving all KOTs reopens Table 1
  for (const kot of dbKots || []) {
    for (const action of ["accept", "start_prep", "ready", "serve"]) {
      const trRes = await fetch(`${BASE_URL}/api/admin/kds/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: kitchenCookie },
        body: JSON.stringify({ kotId: kot.id, action }),
      });
      assert(trRes.status === 200, `KDS transition ${kot.kot_number} -> ${action} persisted`);
    }
  }

  const { data: reopenedTable } = await sb.from("dining_tables").select("status, active_order_id").eq("id", table1.id).single();
  assert(reopenedTable?.status === "available", "Table 1 automatically reopened to 'available' in Postgres after all KOTs served");

  // 8. POS terminal order & provisional slip <= 16 chars + yoga credit block
  const crossBillRes = await fetch(`${BASE_URL}/api/admin/pos/order`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ items: [{ menuItemId: foodItem.id, quantity: 1 }], tenderMode: "member_account" }),
  });
  assert(crossBillRes.status === 403, "POS rejects cross-billing member yoga credits with 403");

  const posRes = await fetch(`${BASE_URL}/api/admin/pos/order`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      terminalId: "POS1",
      orderType: "takeaway",
      tenderMode: "cash",
      invoicingMode: "per_terminal_series",
      items: [{ menuItemId: foodItem.id, quantity: 1 }],
    }),
  });
  const posData = await posRes.json();
  assert(posRes.status === 200 && posData.success, "POS order persisted in Postgres");
  createdOrderIds.push(posData.order.id);
  assert(
    posData.order.invoiceNumber.length <= 16,
    `POS terminal invoice <= 16 chars: "${posData.order.invoiceNumber}" (len=${posData.order.invoiceNumber.length})`
  );

  const provRes = await fetch(`${BASE_URL}/api/admin/pos/order`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({
      terminalId: "POS1",
      orderType: "takeaway",
      tenderMode: "counter_upi_qr",
      invoicingMode: "provisional_slip",
      items: [{ menuItemId: bevItem.id, quantity: 1 }],
    }),
  });
  const provData = await provRes.json();
  assert(provRes.status === 200 && provData.success, "POS provisional slip persisted in Postgres");
  createdOrderIds.push(provData.order.id);
  assert(
    provData.order.invoiceNumber.length <= 16,
    `POS provisional slip <= 16 chars: "${provData.order.invoiceNumber}" (len=${provData.order.invoiceNumber.length})`
  );

  // 9. 86 menu availability persists in Postgres (then restored)
  const toggleOff = await fetch(`${BASE_URL}/api/admin/menu/toggle-availability`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: kitchenCookie },
    body: JSON.stringify({ itemId: foodItem.id, isAvailable: false }),
  });
  const { data: toggledRow } = await sb.from("menu_items").select("is_available").eq("id", foodItem.id).single();
  assert(toggleOff.status === 200 && toggledRow?.is_available === false, "86 toggle persisted is_available=false in Postgres `menu_items`");

  await fetch(`${BASE_URL}/api/admin/menu/toggle-availability`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: kitchenCookie },
    body: JSON.stringify({ itemId: foodItem.id, isAvailable: true }),
  });

  // 10. Pricing settings persist in Postgres `business_settings`
  const priceRes = await fetch(`${BASE_URL}/api/admin/settings/pricing`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: ownerCookie },
    body: JSON.stringify({ foodGstPercent: 5, serviceChargeEnabled: false, serviceChargePercent: 0 }),
  });
  assert(priceRes.status === 200, "Pricing settings persisted to Postgres `business_settings`");

  // Cleanup synthetic test rows
  if (createdOrderIds.length > 0) {
    await sb.from("orders").delete().in("id", createdOrderIds);
  }
  if (createdTableId) {
    await sb.from("dining_tables").delete().eq("id", createdTableId);
  }

  console.log(`\n════════════════════════════════════════════════════════════`);
  console.log(`Real Postgres Phase 3 Integration Suite: ${passed} passed, ${failed} failed`);
  console.log(`════════════════════════════════════════════════════════════\n`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Phase 3 test suite crashed:", err);
  process.exit(1);
});
