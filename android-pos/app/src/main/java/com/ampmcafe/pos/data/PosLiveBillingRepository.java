package com.ampmcafe.pos.data;

import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

import com.ampmcafe.pos.domain.CsvExporter;
import com.ampmcafe.pos.domain.EscPosReceiptRenderer;
import com.ampmcafe.pos.domain.InvoiceNumbering;
import com.ampmcafe.pos.domain.TaxEngine;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Companion repository for Milestone 2 live-billing features:
 * - Open Table Tabs (add rounds, fire incremental KOTs, provisional bill, atomic settle)
 * - Kitchen Order Tickets (KOT) & local-Wi-Fi KDS ticket transitions
 * - Shift Cash Drawer Reconciliation & 58mm Z-Reports
 * - GST Sales + Credit Note CSV Register export
 * - Local SQLite Database Backup & Validated Restore
 */
public final class PosLiveBillingRepository {

    private static final DateTimeFormatter RECEIPT_DATE_FMT =
            DateTimeFormatter.ofPattern("dd/MM/yy hh:mm a", Locale.US);
    private static final DateTimeFormatter CSV_DATE_FMT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss", Locale.US);
    private static final Set<String> VALID_KOT_STATUSES =
            new HashSet<>(Arrays.asList("NEW", "PREPARING", "READY", "SERVED", "CANCELLED"));
    private static final byte[] SQLITE_MAGIC = "SQLite format 3\0".getBytes(StandardCharsets.US_ASCII);

    private final PosRepository baseRepo;

    public PosLiveBillingRepository(PosRepository baseRepo) {
        this.baseRepo = baseRepo;
    }

    // ==================== OPEN TABLE TABS ====================

    public JSONArray listOpenTabs() throws JSONException {
        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id FROM open_tabs WHERE status = 'OPEN' ORDER BY updated_at DESC",
                null
        )) {
            while (c.moveToNext()) {
                JSONObject tab = getTabByIdTx(db, c.getString(0));
                if (tab != null) arr.put(tab);
            }
        }
        return arr;
    }

    public JSONObject getTabById(String tabId) throws JSONException {
        return getTabByIdTx(baseRepo.getDbHelper().getReadableDatabase(), tabId);
    }

    public JSONObject createTab(JSONObject body, PosRepository.StaffSessionUser operator) throws JSONException {
        String tabLabel = body.optString("tabLabel", "").trim();
        if (tabLabel.isEmpty()) throw new IllegalArgumentException("Table / tab name is required");
        int guestCount = Math.max(1, body.optInt("guestCount", 1));
        String notes = body.optString("notes", "").trim();
        JSONArray initialItems = body.optJSONArray("items");
        boolean fireKot = body.optBoolean("fireKot", true);

        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                String tabId = "tab_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
                String nowIso = Instant.now().toString();
                ContentValues cv = new ContentValues();
                cv.put("id", tabId);
                cv.put("tab_label", tabLabel);
                cv.put("guest_count", guestCount);
                cv.put("notes", notes);
                cv.put("status", "OPEN");
                cv.put("discount_type", "NONE");
                cv.put("discount_value", 0L);
                cv.put("discount_reason", "");
                cv.put("opened_by_id", operator.id);
                cv.put("opened_by_name", operator.name);
                cv.put("settled_order_id", "");
                cv.put("created_at", nowIso);
                cv.put("updated_at", nowIso);
                db.insertOrThrow("open_tabs", null, cv);

                JSONArray createdKots = new JSONArray();
                if (initialItems != null && initialItems.length() > 0) {
                    List<TaxEngine.LineItemInput> resolved = baseRepo.resolveLineItemsFromJsonTx(db, initialItems);
                    List<String> insertedIds = insertTabItemsTx(db, tabId, resolved, nowIso);
                    if (fireKot) {
                        createdKots = fireKotsForSpecificTabItemsTx(db, tabId, tabLabel, resolved, insertedIds, operator);
                    }
                }

                db.setTransactionSuccessful();
                JSONObject res = new JSONObject();
                res.put("tab", getTabByIdTx(db, tabId));
                res.put("kots", createdKots);
                return res;
            } finally {
                db.endTransaction();
            }
        }
    }

    public JSONObject addTabItems(String tabId, JSONObject body, PosRepository.StaffSessionUser operator) throws JSONException {
        JSONArray itemsJson = body.optJSONArray("items");
        if (itemsJson == null || itemsJson.length() == 0) {
            throw new IllegalArgumentException("At least one item is required");
        }
        boolean fireKot = body.optBoolean("fireKot", true);

        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                String tabLabel = requireOpenTabLabelTx(db, tabId);
                String nowIso = Instant.now().toString();
                List<TaxEngine.LineItemInput> resolved = baseRepo.resolveLineItemsFromJsonTx(db, itemsJson);
                List<String> insertedIds = insertTabItemsTx(db, tabId, resolved, nowIso);

                ContentValues upd = new ContentValues();
                upd.put("updated_at", nowIso);
                db.update("open_tabs", upd, "id = ?", new String[]{tabId});

                JSONArray createdKots = new JSONArray();
                if (fireKot) {
                    createdKots = fireKotsForSpecificTabItemsTx(db, tabId, tabLabel, resolved, insertedIds, operator);
                }

                db.setTransactionSuccessful();
                JSONObject res = new JSONObject();
                res.put("tab", getTabByIdTx(db, tabId));
                res.put("kots", createdKots);
                return res;
            } finally {
                db.endTransaction();
            }
        }
    }

    public JSONObject removeTabItem(String tabId, String itemId, boolean isManagerOrOwner) throws JSONException {
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                requireOpenTabLabelTx(db, tabId);
                int kotSent = 0;
                try (Cursor c = db.rawQuery(
                        "SELECT kot_sent FROM open_tab_items WHERE id = ? AND tab_id = ?",
                        new String[]{itemId, tabId}
                )) {
                    if (!c.moveToFirst()) throw new IllegalArgumentException("Tab item not found");
                    kotSent = c.getInt(0);
                }
                if (kotSent == 1 && !isManagerOrOwner) {
                    throw new IllegalStateException("Manager or Owner PIN required to remove an item already sent to kitchen");
                }
                db.delete("open_tab_items", "id = ? AND tab_id = ?", new String[]{itemId, tabId});
                ContentValues upd = new ContentValues();
                upd.put("updated_at", Instant.now().toString());
                db.update("open_tabs", upd, "id = ?", new String[]{tabId});
                db.setTransactionSuccessful();
                return getTabByIdTx(db, tabId);
            } finally {
                db.endTransaction();
            }
        }
    }

    public JSONObject updateTab(String tabId, JSONObject body) throws JSONException {
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                requireOpenTabLabelTx(db, tabId);
                ContentValues cv = new ContentValues();
                if (body.has("tabLabel")) {
                    String lbl = body.optString("tabLabel", "").trim();
                    if (lbl.isEmpty()) throw new IllegalArgumentException("Tab label cannot be blank");
                    cv.put("tab_label", lbl);
                }
                if (body.has("guestCount")) {
                    cv.put("guest_count", Math.max(1, body.optInt("guestCount", 1)));
                }
                if (body.has("notes")) {
                    cv.put("notes", body.optString("notes", "").trim());
                }
                if (body.has("discountType")) {
                    String dt = body.optString("discountType", "NONE").trim().toUpperCase(Locale.US);
                    TaxEngine.DiscountType.valueOf(dt);
                    long dv = Math.max(0L, body.optLong("discountValue", 0L));
                    String dr = body.optString("discountReason", "").trim();
                    if (!"NONE".equals(dt) && dv > 0 && dr.isEmpty()) {
                        throw new IllegalArgumentException("Discount reason is required");
                    }
                    cv.put("discount_type", dt);
                    cv.put("discount_value", dv);
                    cv.put("discount_reason", dr);
                }
                cv.put("updated_at", Instant.now().toString());
                db.update("open_tabs", cv, "id = ?", new String[]{tabId});
                db.setTransactionSuccessful();
                return getTabByIdTx(db, tabId);
            } finally {
                db.endTransaction();
            }
        }
    }

    public JSONObject fireTabKot(String tabId, PosRepository.StaffSessionUser operator) throws JSONException {
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                String tabLabel = requireOpenTabLabelTx(db, tabId);
                List<TaxEngine.LineItemInput> unsentLines = new ArrayList<>();
                List<String> unsentIds = new ArrayList<>();
                loadTabItemsTx(db, tabId, true, unsentLines, unsentIds);
                if (unsentLines.isEmpty()) {
                    throw new IllegalArgumentException("All items on this tab have already been sent to kitchen");
                }
                JSONArray kots = fireKotsForSpecificTabItemsTx(db, tabId, tabLabel, unsentLines, unsentIds, operator);
                ContentValues upd = new ContentValues();
                upd.put("updated_at", Instant.now().toString());
                db.update("open_tabs", upd, "id = ?", new String[]{tabId});
                db.setTransactionSuccessful();

                JSONObject res = new JSONObject();
                res.put("tab", getTabByIdTx(db, tabId));
                res.put("kots", kots);
                return res;
            } finally {
                db.endTransaction();
            }
        }
    }

    public JSONObject renderTabProvisionalBill(String tabId, PosRepository.StaffSessionUser operator) throws JSONException {
        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        String tabLabel = requireOpenTabLabelTx(db, tabId);
        List<TaxEngine.LineItemInput> allLines = new ArrayList<>();
        loadTabItemsTx(db, tabId, false, allLines, null);
        if (allLines.isEmpty()) {
            throw new IllegalArgumentException("Tab has no items yet");
        }

        String discType = "NONE";
        long discVal = 0L;
        String discReason = "";
        try (Cursor tc = db.rawQuery(
                "SELECT discount_type, discount_value, discount_reason FROM open_tabs WHERE id = ?",
                new String[]{tabId}
        )) {
            if (tc.moveToFirst()) {
                discType = tc.getString(0);
                discVal = tc.getLong(1);
                discReason = tc.getString(2);
            }
        }

        String outletName;
        String addr1;
        String phone;
        int defaultGstBps;
        boolean scEnabled;
        int scBps;
        try (Cursor oc = db.rawQuery(
                "SELECT outlet_name, address_line1, phone, default_gst_bps, service_charge_enabled, service_charge_bps FROM outlet_settings WHERE id = 1",
                null
        )) {
            if (!oc.moveToFirst()) throw new IllegalStateException("Outlet settings missing");
            outletName = oc.getString(0);
            addr1 = oc.getString(1);
            phone = oc.getString(2);
            defaultGstBps = oc.getInt(3);
            scEnabled = oc.getInt(4) == 1;
            scBps = oc.getInt(5);
        }

        TaxEngine.CalculatedBill bill = TaxEngine.calculate(
                allLines,
                new TaxEngine.TaxSettings(defaultGstBps, scEnabled, scBps),
                new TaxEngine.DiscountInput(TaxEngine.DiscountType.valueOf(discType), discVal, discReason)
        );

        ZonedDateTime nowIst = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE);
        EscPosReceiptRenderer.ReceiptData rd = new EscPosReceiptRenderer.ReceiptData();
        rd.outletName = outletName;
        rd.addressLine1 = addr1;
        rd.phone = phone;
        rd.orderLabel = tabLabel;
        rd.createdAtFormatted = nowIst.format(RECEIPT_DATE_FMT);
        rd.cashierName = operator.name;
        rd.subtotalPaise = bill.subtotalPaise;
        rd.discountPaise = bill.discountPaise;
        rd.discountReason = bill.discountReason;
        rd.serviceChargePaise = bill.serviceChargePaise;
        rd.taxableBasePaise = bill.taxableBasePaise;
        rd.gstRateBps = bill.primaryGstRateBps;
        rd.cgstPaise = bill.cgstPaise;
        rd.sgstPaise = bill.sgstPaise;
        rd.totalGrossPaise = bill.totalGrossPaise;

        for (TaxEngine.CalculatedLineItem cli : bill.lineItems) {
            List<String> modNames = new ArrayList<>();
            for (TaxEngine.ModifierInput m : cli.input.modifiers) modNames.add(m.name);
            rd.items.add(new EscPosReceiptRenderer.ReceiptItem(
                    cli.input.name, cli.input.quantity, cli.lineSubtotalPaise, modNames, cli.input.notes
            ));
        }

        String ascii = EscPosReceiptRenderer.renderProvisionalBillAscii(rd);
        JSONObject out = new JSONObject();
        out.put("tabId", tabId);
        out.put("tabLabel", tabLabel);
        out.put("totalGrossPaise", bill.totalGrossPaise);
        out.put("provisionalAscii", ascii);
        return out;
    }

    public JSONObject settleTab(String tabId, JSONObject body, PosRepository.StaffSessionUser operator) throws JSONException {
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                String tabLabel = requireOpenTabLabelTx(db, tabId);
                List<TaxEngine.LineItemInput> allLines = new ArrayList<>();
                loadTabItemsTx(db, tabId, false, allLines, null);
                if (allLines.isEmpty()) {
                    throw new IllegalArgumentException("Cannot settle an empty tab");
                }

                // Fire KOT for any still-unsent items if requested (default true)
                JSONArray extraKots = new JSONArray();
                if (body.optBoolean("fireUnsentKot", true)) {
                    List<TaxEngine.LineItemInput> unsent = new ArrayList<>();
                    List<String> unsentIds = new ArrayList<>();
                    loadTabItemsTx(db, tabId, true, unsent, unsentIds);
                    if (!unsent.isEmpty()) {
                        extraKots = fireKotsForSpecificTabItemsTx(db, tabId, tabLabel, unsent, unsentIds, operator);
                    }
                }

                // Inherit tab discount if body did not explicitly override it
                JSONObject settleBody = new JSONObject(body.toString());
                if (!settleBody.has("discountType")) {
                    try (Cursor tc = db.rawQuery(
                            "SELECT discount_type, discount_value, discount_reason FROM open_tabs WHERE id = ?",
                            new String[]{tabId}
                    )) {
                        if (tc.moveToFirst()) {
                            settleBody.put("discountType", tc.getString(0));
                            settleBody.put("discountValue", tc.getLong(1));
                            settleBody.put("discountReason", tc.getString(2));
                        }
                    }
                }

                // Finalize GST invoice inside the exact same transaction (fireKot = false because KOTs were already fired per round)
                JSONObject order = baseRepo.finalizeOrderTx(db, allLines, settleBody, tabLabel, tabId, false, operator);
                order.put("kots", extraKots);

                String orderId = order.getString("id");
                String invoiceNumber = order.getString("invoiceNumber");
                String nowIso = Instant.now().toString();

                ContentValues upd = new ContentValues();
                upd.put("status", "SETTLED");
                upd.put("settled_order_id", orderId);
                upd.put("updated_at", nowIso);
                db.update("open_tabs", upd, "id = ?", new String[]{tabId});

                // Attach finalized invoice number to any KOTs created for this tab
                ContentValues kotUpd = new ContentValues();
                kotUpd.put("invoice_number", invoiceNumber);
                db.update("kot_tickets", kotUpd, "source_type = 'TAB' AND source_id = ?", new String[]{tabId});

                db.setTransactionSuccessful();
                return order;
            } finally {
                db.endTransaction();
            }
        }
    }

    public void cancelTab(String tabId, boolean isManagerOrOwner) {
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                requireOpenTabLabelTx(db, tabId);
                int sentCount = 0;
                try (Cursor c = db.rawQuery(
                        "SELECT COUNT(*) FROM open_tab_items WHERE tab_id = ? AND kot_sent = 1",
                        new String[]{tabId}
                )) {
                    if (c.moveToFirst()) sentCount = c.getInt(0);
                }
                if (sentCount > 0 && !isManagerOrOwner) {
                    throw new IllegalStateException("Manager or Owner PIN required to cancel a tab with kitchen orders");
                }
                String nowIso = Instant.now().toString();
                ContentValues upd = new ContentValues();
                upd.put("status", "CANCELLED");
                upd.put("updated_at", nowIso);
                db.update("open_tabs", upd, "id = ?", new String[]{tabId});

                ContentValues kUpd = new ContentValues();
                kUpd.put("status", "CANCELLED");
                kUpd.put("updated_at", nowIso);
                db.update("kot_tickets", kUpd, "source_type = 'TAB' AND source_id = ? AND status IN ('NEW', 'PREPARING')", new String[]{tabId});

                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
        }
    }

    private String requireOpenTabLabelTx(SQLiteDatabase db, String tabId) {
        try (Cursor c = db.rawQuery(
                "SELECT tab_label, status FROM open_tabs WHERE id = ?",
                new String[]{tabId}
        )) {
            if (!c.moveToFirst()) throw new IllegalArgumentException("Tab not found");
            if (!"OPEN".equals(c.getString(1))) {
                throw new IllegalArgumentException("Tab is already " + c.getString(1));
            }
            return c.getString(0);
        }
    }

    private List<String> insertTabItemsTx(SQLiteDatabase db, String tabId,
                                          List<TaxEngine.LineItemInput> lines, String nowIso) throws JSONException {
        List<String> insertedIds = new ArrayList<>();
        for (TaxEngine.LineItemInput li : lines) {
            long modUnit = 0L;
            JSONArray modsJson = new JSONArray();
            for (TaxEngine.ModifierInput m : li.modifiers) {
                modUnit += m.pricePaise;
                JSONObject mj = new JSONObject();
                mj.put("name", m.name);
                mj.put("pricePaise", m.pricePaise);
                modsJson.put(mj);
            }
            String rowId = "ti_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
            ContentValues cv = new ContentValues();
            cv.put("id", rowId);
            cv.put("tab_id", tabId);
            cv.put("menu_item_id", li.menuItemId);
            cv.put("name", li.name);
            cv.put("station", li.station);
            cv.put("quantity", li.quantity);
            cv.put("unit_price_paise", li.unitPricePaise);
            cv.put("modifiers_json", modsJson.toString());
            cv.put("modifiers_unit_paise", modUnit);
            if (li.gstRateBpsOverride == null) {
                cv.putNull("gst_rate_bps");
            } else {
                cv.put("gst_rate_bps", li.gstRateBpsOverride);
            }
            cv.put("notes", li.notes);
            cv.put("kot_sent", 0);
            cv.put("kot_id", "");
            cv.put("created_at", nowIso);
            db.insertOrThrow("open_tab_items", null, cv);
            insertedIds.add(rowId);
        }
        return insertedIds;
    }

    private JSONArray fireKotsForSpecificTabItemsTx(
            SQLiteDatabase db,
            String tabId,
            String tabLabel,
            List<TaxEngine.LineItemInput> lines,
            List<String> itemIds,
            PosRepository.StaffSessionUser operator
    ) throws JSONException {
        ZonedDateTime nowIst = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE);
        JSONArray kots = baseRepo.createKotsForLinesTx(db, lines, tabLabel, "TAB", tabId, "", operator.name, nowIst);
        String firstKotId = kots.length() > 0 ? kots.getJSONObject(0).getString("id") : "";
        for (String itemId : itemIds) {
            ContentValues cv = new ContentValues();
            cv.put("kot_sent", 1);
            cv.put("kot_id", firstKotId);
            db.update("open_tab_items", cv, "id = ?", new String[]{itemId});
        }
        return kots;
    }

    private void loadTabItemsTx(SQLiteDatabase db, String tabId, boolean onlyUnsent,
                                List<TaxEngine.LineItemInput> outLines, List<String> outIds) throws JSONException {
        String sql = "SELECT id, menu_item_id, name, station, quantity, unit_price_paise, modifiers_json, gst_rate_bps, notes " +
                "FROM open_tab_items WHERE tab_id = ?" + (onlyUnsent ? " AND kot_sent = 0" : "") + " ORDER BY created_at ASC, rowid ASC";
        try (Cursor c = db.rawQuery(sql, new String[]{tabId})) {
            while (c.moveToNext()) {
                if (outIds != null) outIds.add(c.getString(0));
                List<TaxEngine.ModifierInput> mods = new ArrayList<>();
                JSONArray ma = new JSONArray(c.getString(6));
                for (int i = 0; i < ma.length(); i++) {
                    JSONObject mo = ma.getJSONObject(i);
                    mods.add(new TaxEngine.ModifierInput(mo.optString("name", ""), mo.optLong("pricePaise", 0L)));
                }
                Integer gstOverride = c.isNull(7) ? null : c.getInt(7);
                outLines.add(new TaxEngine.LineItemInput(
                        c.getString(1), c.getString(2), c.getString(3), c.getInt(4),
                        c.getLong(5), gstOverride, c.getString(8), mods
                ));
            }
        }
    }

    private JSONObject getTabByIdTx(SQLiteDatabase db, String tabId) throws JSONException {
        try (Cursor c = db.rawQuery(
                "SELECT id, tab_label, guest_count, notes, status, discount_type, discount_value, discount_reason, " +
                "opened_by_name, settled_order_id, created_at, updated_at FROM open_tabs WHERE id = ?",
                new String[]{tabId}
        )) {
            if (!c.moveToFirst()) return null;
            JSONObject tab = new JSONObject();
            tab.put("id", c.getString(0));
            tab.put("tabLabel", c.getString(1));
            tab.put("guestCount", c.getInt(2));
            tab.put("notes", c.getString(3));
            tab.put("status", c.getString(4));
            String discType = c.getString(5);
            long discVal = c.getLong(6);
            String discReason = c.getString(7);
            tab.put("discountType", discType);
            tab.put("discountValue", discVal);
            tab.put("discountReason", discReason);
            tab.put("openedByName", c.getString(8));
            tab.put("settledOrderId", c.getString(9));
            tab.put("createdAt", c.getString(10));
            tab.put("updatedAt", c.getString(11));

            JSONArray items = new JSONArray();
            List<TaxEngine.LineItemInput> lines = new ArrayList<>();
            int totalQty = 0;
            int unsentCount = 0;
            try (Cursor ic = db.rawQuery(
                    "SELECT id, menu_item_id, name, station, quantity, unit_price_paise, modifiers_json, " +
                    "modifiers_unit_paise, gst_rate_bps, notes, kot_sent, kot_id, created_at " +
                    "FROM open_tab_items WHERE tab_id = ? ORDER BY created_at ASC, rowid ASC",
                    new String[]{tabId}
            )) {
                while (ic.moveToNext()) {
                    JSONArray modsArr = new JSONArray(ic.getString(6));
                    List<TaxEngine.ModifierInput> mods = new ArrayList<>();
                    for (int i = 0; i < modsArr.length(); i++) {
                        JSONObject mo = modsArr.getJSONObject(i);
                        mods.add(new TaxEngine.ModifierInput(mo.optString("name", ""), mo.optLong("pricePaise", 0L)));
                    }
                    int qty = ic.getInt(4);
                    long unitP = ic.getLong(5);
                    long modUnit = ic.getLong(7);
                    Integer gstOvr = ic.isNull(8) ? null : ic.getInt(8);
                    boolean kotSent = ic.getInt(10) == 1;
                    totalQty += qty;
                    if (!kotSent) unsentCount++;

                    JSONObject it = new JSONObject();
                    it.put("id", ic.getString(0));
                    it.put("menuItemId", ic.getString(1));
                    it.put("name", ic.getString(2));
                    it.put("station", ic.getString(3));
                    it.put("quantity", qty);
                    it.put("unitPricePaise", unitP);
                    it.put("modifiers", modsArr);
                    it.put("modifiersUnitPaise", modUnit);
                    it.put("lineSubtotalPaise", (unitP + modUnit) * (long) qty);
                    it.put("gstRateBps", gstOvr == null ? JSONObject.NULL : gstOvr);
                    it.put("notes", ic.getString(9));
                    it.put("kotSent", kotSent);
                    it.put("kotId", ic.getString(11));
                    it.put("createdAt", ic.getString(12));
                    items.put(it);

                    lines.add(new TaxEngine.LineItemInput(
                            ic.getString(1), ic.getString(2), ic.getString(3), qty, unitP, gstOvr, ic.getString(9), mods
                    ));
                }
            }
            tab.put("items", items);
            tab.put("itemCount", totalQty);
            tab.put("unsentKotCount", unsentCount);

            long subtotal = 0L, discount = 0L, serviceCharge = 0L, taxable = 0L, cgst = 0L, sgst = 0L, grand = 0L;
            if (!lines.isEmpty()) {
                int defGst = 500;
                boolean scEn = false;
                int scBps = 0;
                try (Cursor oc = db.rawQuery(
                        "SELECT default_gst_bps, service_charge_enabled, service_charge_bps FROM outlet_settings WHERE id = 1",
                        null
                )) {
                    if (oc.moveToFirst()) {
                        defGst = oc.getInt(0);
                        scEn = oc.getInt(1) == 1;
                        scBps = oc.getInt(2);
                    }
                }
                TaxEngine.DiscountInput di = (!"NONE".equals(discType) && discVal > 0 && !discReason.isEmpty())
                        ? new TaxEngine.DiscountInput(TaxEngine.DiscountType.valueOf(discType), discVal, discReason)
                        : TaxEngine.DiscountInput.none();
                TaxEngine.CalculatedBill bill = TaxEngine.calculate(lines, new TaxEngine.TaxSettings(defGst, scEn, scBps), di);
                subtotal = bill.subtotalPaise;
                discount = bill.discountPaise;
                serviceCharge = bill.serviceChargePaise;
                taxable = bill.taxableBasePaise;
                cgst = bill.cgstPaise;
                sgst = bill.sgstPaise;
                grand = bill.totalGrossPaise;
            }
            tab.put("subtotalPaise", subtotal);
            tab.put("discountPaise", discount);
            tab.put("serviceChargePaise", serviceCharge);
            tab.put("taxableBasePaise", taxable);
            tab.put("cgstPaise", cgst);
            tab.put("sgstPaise", sgst);
            tab.put("totalGrossPaise", grand);
            return tab;
        }
    }

    // ==================== KOT / KDS ====================

    public JSONArray listKotTickets(String stationFilter, boolean includeServed) throws JSONException {
        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        String todayIst = LocalDate.now(InvoiceNumbering.INDIA_ZONE).toString();
        StringBuilder sql = new StringBuilder(
                "SELECT id, kot_number, business_date, station, order_label, source_type, source_id, " +
                "invoice_number, status, created_by_name, kot_ascii, created_at, updated_at " +
                "FROM kot_tickets WHERE business_date = ?"
        );
        List<String> args = new ArrayList<>();
        args.add(todayIst);

        if (stationFilter != null && !stationFilter.trim().isEmpty() && !"all".equalsIgnoreCase(stationFilter.trim())) {
            sql.append(" AND station = ?");
            args.add(stationFilter.trim().toLowerCase(Locale.US));
        }
        if (!includeServed) {
            sql.append(" AND status IN ('NEW', 'PREPARING', 'READY')");
        }
        sql.append(" ORDER BY CASE status WHEN 'NEW' THEN 1 WHEN 'PREPARING' THEN 2 WHEN 'READY' THEN 3 ELSE 4 END, created_at ASC LIMIT 120");

        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(sql.toString(), args.toArray(new String[0]))) {
            while (c.moveToNext()) {
                arr.put(kotCursorRowToJson(db, c));
            }
        }
        return arr;
    }

    public JSONObject getKotById(String kotId) throws JSONException {
        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT id, kot_number, business_date, station, order_label, source_type, source_id, " +
                "invoice_number, status, created_by_name, kot_ascii, created_at, updated_at " +
                "FROM kot_tickets WHERE id = ?",
                new String[]{kotId}
        )) {
            if (!c.moveToFirst()) return null;
            return kotCursorRowToJson(db, c);
        }
    }

    public JSONObject updateKotStatus(String kotId, String statusRaw) throws JSONException {
        String nextStatus = statusRaw == null ? "" : statusRaw.trim().toUpperCase(Locale.US);
        if (!VALID_KOT_STATUSES.contains(nextStatus)) {
            throw new IllegalArgumentException("Invalid KOT status: " + statusRaw);
        }
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            ContentValues cv = new ContentValues();
            cv.put("status", nextStatus);
            cv.put("updated_at", Instant.now().toString());
            int rows = db.update("kot_tickets", cv, "id = ?", new String[]{kotId});
            if (rows == 0) throw new IllegalArgumentException("KOT ticket not found");
        }
        return getKotById(kotId);
    }

    private JSONObject kotCursorRowToJson(SQLiteDatabase db, Cursor c) throws JSONException {
        String kotId = c.getString(0);
        JSONObject o = new JSONObject();
        o.put("id", kotId);
        o.put("kotNumber", c.getInt(1));
        o.put("businessDate", c.getString(2));
        o.put("station", c.getString(3));
        o.put("orderLabel", c.getString(4));
        o.put("sourceType", c.getString(5));
        o.put("sourceId", c.getString(6));
        o.put("invoiceNumber", c.getString(7));
        o.put("status", c.getString(8));
        o.put("createdByName", c.getString(9));
        o.put("kotAscii", c.getString(10));
        o.put("createdAt", c.getString(11));
        o.put("updatedAt", c.getString(12));

        JSONArray items = new JSONArray();
        try (Cursor ic = db.rawQuery(
                "SELECT id, name, quantity, modifiers_text, notes FROM kot_items WHERE kot_id = ? ORDER BY rowid ASC",
                new String[]{kotId}
        )) {
            while (ic.moveToNext()) {
                JSONObject it = new JSONObject();
                it.put("id", ic.getString(0));
                it.put("name", ic.getString(1));
                it.put("quantity", ic.getInt(2));
                it.put("modifiersText", ic.getString(3));
                it.put("notes", ic.getString(4));
                items.put(it);
            }
        }
        o.put("items", items);
        return o;
    }

    // ==================== SHIFTS & CASH DRAWER RECONCILIATION ====================

    public JSONObject getCurrentShiftSummary() throws JSONException {
        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        String shiftId = baseRepo.getActiveShiftIdTx(db);
        if (shiftId.isEmpty()) {
            JSONObject empty = new JSONObject();
            empty.put("hasOpenShift", false);
            return empty;
        }
        JSONObject shift = buildShiftDetailTx(db, shiftId, true);
        shift.put("hasOpenShift", true);
        return shift;
    }

    public JSONArray listShifts(int limit) throws JSONException {
        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        int safeLimit = Math.max(1, Math.min(limit, 50));
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id FROM shifts ORDER BY opened_at DESC LIMIT ?",
                new String[]{String.valueOf(safeLimit)}
        )) {
            while (c.moveToNext()) {
                arr.put(buildShiftDetailTx(db, c.getString(0), false));
            }
        }
        return arr;
    }

    public JSONObject openShift(long openingCashPaise, PosRepository.StaffSessionUser operator) throws JSONException {
        if (openingCashPaise < 0L) throw new IllegalArgumentException("Opening cash float cannot be negative");
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            String existing = baseRepo.getActiveShiftIdTx(db);
            if (!existing.isEmpty()) {
                throw new IllegalArgumentException("A shift is already open. Close the current shift before opening a new one.");
            }
            String shiftId = "shf_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
            String nowIso = Instant.now().toString();
            ContentValues cv = new ContentValues();
            cv.put("id", shiftId);
            cv.put("status", "OPEN");
            cv.put("opened_by_id", operator.id);
            cv.put("opened_by_name", operator.name);
            cv.put("opened_at", nowIso);
            cv.put("opening_cash_paise", openingCashPaise);
            db.insertOrThrow("shifts", null, cv);
            return getCurrentShiftSummary();
        }
    }

    public JSONObject recordCashMovement(String typeRaw, long amountPaise, String reasonRaw,
                                         PosRepository.StaffSessionUser operator) throws JSONException {
        String type = typeRaw == null ? "" : typeRaw.trim().toUpperCase(Locale.US);
        if (!"CASH_IN".equals(type) && !"CASH_OUT".equals(type)) {
            throw new IllegalArgumentException("Movement type must be CASH_IN or CASH_OUT");
        }
        if (amountPaise <= 0L) {
            throw new IllegalArgumentException("Amount must be greater than Rs. 0.00");
        }
        String reason = reasonRaw == null ? "" : reasonRaw.trim();
        if (reason.isEmpty()) {
            throw new IllegalArgumentException("Reason is required for cash in/out");
        }

        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            String shiftId = baseRepo.getActiveShiftIdTx(db);
            if (shiftId.isEmpty()) {
                throw new IllegalArgumentException("Open a shift first before recording cash in/out");
            }
            ContentValues cv = new ContentValues();
            cv.put("id", "cm_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
            cv.put("shift_id", shiftId);
            cv.put("movement_type", type);
            cv.put("amount_paise", amountPaise);
            cv.put("reason", reason);
            cv.put("operator_id", operator.id);
            cv.put("operator_name", operator.name);
            cv.put("created_at", Instant.now().toString());
            db.insertOrThrow("cash_movements", null, cv);
            return getCurrentShiftSummary();
        }
    }

    public JSONObject closeShift(long countedCashPaise, String closingNotesRaw,
                                 PosRepository.StaffSessionUser operator) throws JSONException {
        if (countedCashPaise < 0L) throw new IllegalArgumentException("Counted cash cannot be negative");
        String closingNotes = closingNotesRaw == null ? "" : closingNotesRaw.trim();

        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            db.beginTransaction();
            try {
                String shiftId = baseRepo.getActiveShiftIdTx(db);
                if (shiftId.isEmpty()) {
                    throw new IllegalArgumentException("No open shift to close");
                }

                // Compute live metrics & Z-Report for this shift
                ZonedDateTime nowIst = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE);
                String nowIso = nowIst.toInstant().toString();
                EscPosReceiptRenderer.ZReportData zData = computeZReportDataTx(
                        db, "SHIFT Z-REPORT", "shift_id = ?", new String[]{shiftId},
                        "shift_id = ?", new String[]{shiftId},
                        shiftId, countedCashPaise, closingNotes, operator.name, nowIst
                );
                long variancePaise = countedCashPaise - zData.expectedCashPaise;
                zData.variancePaise = variancePaise;
                String zAscii = EscPosReceiptRenderer.renderZReportAscii(zData);

                ContentValues upd = new ContentValues();
                upd.put("status", "CLOSED");
                upd.put("closed_by_id", operator.id);
                upd.put("closed_by_name", operator.name);
                upd.put("closed_at", nowIso);
                upd.put("expected_cash_paise", zData.expectedCashPaise);
                upd.put("counted_cash_paise", countedCashPaise);
                upd.put("variance_paise", variancePaise);
                upd.put("closing_notes", closingNotes);
                upd.put("z_report_ascii", zAscii);
                db.update("shifts", upd, "id = ?", new String[]{shiftId});

                db.setTransactionSuccessful();
                return buildShiftDetailTx(db, shiftId, true);
            } finally {
                db.endTransaction();
            }
        }
    }

    private JSONObject buildShiftDetailTx(SQLiteDatabase db, String shiftId, boolean includeMovements) throws JSONException {
        try (Cursor c = db.rawQuery(
                "SELECT id, status, opened_by_name, opened_at, opening_cash_paise, closed_by_name, closed_at, " +
                "expected_cash_paise, counted_cash_paise, variance_paise, closing_notes, z_report_ascii " +
                "FROM shifts WHERE id = ?",
                new String[]{shiftId}
        )) {
            if (!c.moveToFirst()) return null;
            String status = c.getString(1);
            long openingCash = c.getLong(4);
            JSONObject o = new JSONObject();
            o.put("id", c.getString(0));
            o.put("status", status);
            o.put("openedByName", c.getString(2));
            o.put("openedAt", c.getString(3));
            o.put("openingCashPaise", openingCash);
            o.put("closedByName", c.getString(5));
            o.put("closedAt", c.getString(6));
            o.put("closingNotes", c.getString(10));
            o.put("zReportAscii", c.getString(11));

            // Compute live shift cash & sales numbers
            EscPosReceiptRenderer.ZReportData live = computeZReportDataTx(
                    db, "SHIFT Z-REPORT", "shift_id = ?", new String[]{shiftId},
                    "shift_id = ?", new String[]{shiftId},
                    shiftId, c.getLong(8), c.getString(10), c.getString(2),
                    ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE)
            );
            o.put("completedOrderCount", live.completedOrderCount);
            o.put("voidRefundCount", live.voidRefundCount);
            o.put("netSalesPaise", live.netSalesPaise);
            o.put("cashSalesPaise", live.cashSalesPaise);
            o.put("cardSalesPaise", live.cardSalesPaise);
            o.put("upiSalesPaise", live.upiSalesPaise);
            o.put("cashRefundsPaise", live.cashRefundsPaise);
            o.put("cashInPaise", live.cashInPaise);
            o.put("cashOutPaise", live.cashOutPaise);

            if ("OPEN".equals(status)) {
                o.put("expectedCashPaise", live.expectedCashPaise);
                o.put("countedCashPaise", 0L);
                o.put("variancePaise", 0L);
            } else {
                o.put("expectedCashPaise", c.getLong(7));
                o.put("countedCashPaise", c.getLong(8));
                o.put("variancePaise", c.getLong(9));
            }

            if (includeMovements) {
                JSONArray movs = new JSONArray();
                try (Cursor mc = db.rawQuery(
                        "SELECT id, movement_type, amount_paise, reason, operator_name, created_at " +
                        "FROM cash_movements WHERE shift_id = ? ORDER BY created_at DESC",
                        new String[]{shiftId}
                )) {
                    while (mc.moveToNext()) {
                        JSONObject m = new JSONObject();
                        m.put("id", mc.getString(0));
                        m.put("movementType", mc.getString(1));
                        m.put("amountPaise", mc.getLong(2));
                        m.put("reason", mc.getString(3));
                        m.put("operatorName", mc.getString(4));
                        m.put("createdAt", mc.getString(5));
                        movs.put(m);
                    }
                }
                o.put("movements", movs);
            }
            return o;
        }
    }

    // ==================== SALES / GST Z-REPORT & CSV EXPORT ====================

    public JSONObject buildSalesReport(String fromDateStr, String toDateStr, String operatorName) throws JSONException {
        LocalDate[] range = parseIstDateRange(fromDateStr, toDateStr);
        String startIso = range[0].atStartOfDay(InvoiceNumbering.INDIA_ZONE).toInstant().toString();
        String endIso = range[1].plusDays(1).atStartOfDay(InvoiceNumbering.INDIA_ZONE).toInstant().toString();
        String periodLabel = range[0].equals(range[1]) ? range[0].toString() : (range[0] + " to " + range[1]);

        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        ZonedDateTime nowIst = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE);
        EscPosReceiptRenderer.ZReportData d = computeZReportDataTx(
                db,
                "DAY-END Z-REPORT",
                "created_at >= ? AND created_at < ?",
                new String[]{startIso, endIso},
                "created_at >= ? AND created_at < ?",
                new String[]{startIso, endIso},
                null, 0L, "", operatorName, nowIst
        );
        d.periodLabel = periodLabel;
        String zAscii = EscPosReceiptRenderer.renderZReportAscii(d);

        JSONObject res = new JSONObject();
        res.put("fromDate", range[0].toString());
        res.put("toDate", range[1].toString());
        res.put("periodLabel", periodLabel);
        res.put("firstInvoice", d.firstInvoice);
        res.put("lastInvoice", d.lastInvoice);
        res.put("completedOrderCount", d.completedOrderCount);
        res.put("voidRefundCount", d.voidRefundCount);
        res.put("grossSubtotalPaise", d.grossSubtotalPaise);
        res.put("totalDiscountPaise", d.totalDiscountPaise);
        res.put("totalServiceChargePaise", d.totalServiceChargePaise);
        res.put("netTaxablePaise", d.netTaxablePaise);
        res.put("netCgstPaise", d.netCgstPaise);
        res.put("netSgstPaise", d.netSgstPaise);
        res.put("netGstPaise", d.netCgstPaise + d.netSgstPaise);
        res.put("creditNotesTotalPaise", d.creditNotesTotalPaise);
        res.put("netSalesPaise", d.netSalesPaise);
        res.put("cashSalesPaise", d.cashSalesPaise);
        res.put("cardSalesPaise", d.cardSalesPaise);
        res.put("upiSalesPaise", d.upiSalesPaise);
        res.put("cashRefundsPaise", d.cashRefundsPaise);
        res.put("foodSalesPaise", d.foodSalesPaise);
        res.put("beverageSalesPaise", d.beverageSalesPaise);
        res.put("dessertSalesPaise", d.dessertSalesPaise);
        res.put("zReportAscii", zAscii);
        return res;
    }

    public String exportGstCsv(String fromDateStr, String toDateStr) {
        LocalDate[] range = parseIstDateRange(fromDateStr, toDateStr);
        String startIso = range[0].atStartOfDay(InvoiceNumbering.INDIA_ZONE).toInstant().toString();
        String endIso = range[1].plusDays(1).atStartOfDay(InvoiceNumbering.INDIA_ZONE).toInstant().toString();

        SQLiteDatabase db = baseRepo.getDbHelper().getReadableDatabase();
        List<CsvExporter.GstRegisterRow> rows = new ArrayList<>();

        // 1. All Tax Invoices in date range
        try (Cursor c = db.rawQuery(
                "SELECT id, created_at, invoice_number, status, order_label, operator_name, " +
                "subtotal_paise, discount_paise, discount_reason, service_charge_paise, taxable_base_paise, " +
                "gst_rate_bps, cgst_paise, sgst_paise, total_gst_paise, total_gross_paise, " +
                "payment_method, payment_ref, void_reason, credit_note_number " +
                "FROM orders WHERE created_at >= ? AND created_at < ? ORDER BY created_at ASC",
                new String[]{startIso, endIso}
        )) {
            while (c.moveToNext()) {
                String orderId = c.getString(0);
                CsvExporter.GstRegisterRow r = new CsvExporter.GstRegisterRow();
                r.dateIst = formatIsoToIst(c.getString(1));
                r.docType = "INVOICE";
                r.docNumber = c.getString(2);
                r.originalInvoiceNumber = "";
                r.status = c.getString(3);
                r.orderLabel = c.getString(4);
                r.operatorName = c.getString(5);
                r.subtotalPaise = c.getLong(6);
                r.discountPaise = c.getLong(7);
                r.discountReason = c.getString(8);
                r.serviceChargePaise = c.getLong(9);
                r.taxableBasePaise = c.getLong(10);
                r.gstRateBps = c.getInt(11);
                r.cgstPaise = c.getLong(12);
                r.sgstPaise = c.getLong(13);
                r.totalGstPaise = c.getLong(14);
                r.totalGrossPaise = c.getLong(15);
                r.paymentSummary = buildOrderPaymentSummaryTx(db, orderId, c.getString(16));
                r.paymentRef = c.getString(17);
                String cnNo = c.getString(19);
                String vr = c.getString(18);
                r.notes = cnNo.isEmpty() ? "" : ("Credited by " + cnNo + (vr.isEmpty() ? "" : ": " + vr));
                rows.add(r);
            }
        }

        // 2. All Credit Notes in date range (negative figures for GST netting)
        try (Cursor c = db.rawQuery(
                "SELECT created_at, credit_note_number, original_invoice_number, action_type, refund_method, " +
                "authorized_by_name, subtotal_paise, discount_paise, service_charge_paise, taxable_base_paise, " +
                "gst_rate_bps, cgst_paise, sgst_paise, total_gst_paise, total_gross_paise, reason " +
                "FROM credit_notes WHERE created_at >= ? AND created_at < ? ORDER BY created_at ASC",
                new String[]{startIso, endIso}
        )) {
            while (c.moveToNext()) {
                CsvExporter.GstRegisterRow r = new CsvExporter.GstRegisterRow();
                r.dateIst = formatIsoToIst(c.getString(0));
                r.docType = "CREDIT_NOTE";
                r.docNumber = c.getString(1);
                r.originalInvoiceNumber = c.getString(2);
                r.status = c.getString(3);
                r.orderLabel = "";
                r.operatorName = c.getString(5);
                r.subtotalPaise = -c.getLong(6);
                r.discountPaise = -c.getLong(7);
                r.discountReason = "";
                r.serviceChargePaise = -c.getLong(8);
                r.taxableBasePaise = -c.getLong(9);
                r.gstRateBps = c.getInt(10);
                r.cgstPaise = -c.getLong(11);
                r.sgstPaise = -c.getLong(12);
                r.totalGstPaise = -c.getLong(13);
                r.totalGrossPaise = -c.getLong(14);
                r.paymentSummary = "REFUND_" + c.getString(4);
                r.paymentRef = "";
                r.notes = c.getString(15);
                rows.add(r);
            }
        }

        return CsvExporter.buildGstRegisterCsv(rows);
    }

    private String buildOrderPaymentSummaryTx(SQLiteDatabase db, String orderId, String fallbackMethod) {
        List<String> parts = new ArrayList<>();
        try (Cursor pc = db.rawQuery(
                "SELECT method, amount_paise FROM order_payments WHERE order_id = ? ORDER BY rowid ASC",
                new String[]{orderId}
        )) {
            while (pc.moveToNext()) {
                parts.add(pc.getString(0) + ":" + CsvExporter.formatPaiseDecimal(pc.getLong(1)));
            }
        }
        return parts.isEmpty() ? fallbackMethod : String.join(" + ", parts);
    }

    private EscPosReceiptRenderer.ZReportData computeZReportDataTx(
            SQLiteDatabase db,
            String title,
            String orderWhere,
            String[] orderArgs,
            String cnWhere,
            String[] cnArgs,
            String shiftIdOrNull,
            long countedCashPaise,
            String closingNotes,
            String operatorName,
            ZonedDateTime nowIst
    ) {
        EscPosReceiptRenderer.ZReportData d = new EscPosReceiptRenderer.ZReportData();
        d.reportTitle = title;
        d.generatedAtFormatted = nowIst.format(RECEIPT_DATE_FMT);
        d.operatorName = operatorName;

        try (Cursor oc = db.rawQuery("SELECT outlet_name, gstin FROM outlet_settings WHERE id = 1", null)) {
            if (oc.moveToFirst()) {
                d.outletName = oc.getString(0);
                d.gstin = oc.getString(1);
            }
        }

        // Invoice range across all invoices in period (including voided so sequence audit is complete)
        try (Cursor rc = db.rawQuery(
                "SELECT MIN(invoice_number), MAX(invoice_number) FROM orders WHERE " + orderWhere,
                orderArgs
        )) {
            if (rc.moveToFirst()) {
                d.firstInvoice = rc.isNull(0) ? "" : rc.getString(0);
                d.lastInvoice = rc.isNull(1) ? "" : rc.getString(1);
            }
        }

        // Completed sales totals (only COMPLETED orders count toward net sales)
        try (Cursor sc = db.rawQuery(
                "SELECT COUNT(*), COALESCE(SUM(subtotal_paise),0), COALESCE(SUM(discount_paise),0), " +
                "COALESCE(SUM(service_charge_paise),0), COALESCE(SUM(taxable_base_paise),0), " +
                "COALESCE(SUM(cgst_paise),0), COALESCE(SUM(sgst_paise),0), COALESCE(SUM(total_gross_paise),0) " +
                "FROM orders WHERE status = 'COMPLETED' AND " + orderWhere,
                orderArgs
        )) {
            if (sc.moveToFirst()) {
                d.completedOrderCount = sc.getInt(0);
                d.grossSubtotalPaise = sc.getLong(1);
                d.totalDiscountPaise = sc.getLong(2);
                d.totalServiceChargePaise = sc.getLong(3);
                d.netTaxablePaise = sc.getLong(4);
                d.netCgstPaise = sc.getLong(5);
                d.netSgstPaise = sc.getLong(6);
                d.netSalesPaise = sc.getLong(7);
            }
        }

        String oWhere = orderWhere
                .replace("created_at", "o.created_at")
                .replace("shift_id", "o.shift_id");

        // Tender breakdown from order_payments for COMPLETED orders
        try (Cursor tc = db.rawQuery(
                "SELECT op.method, COALESCE(SUM(op.amount_paise), 0) " +
                "FROM order_payments op JOIN orders o ON o.id = op.order_id " +
                "WHERE o.status = 'COMPLETED' AND " + oWhere + " GROUP BY op.method",
                orderArgs
        )) {
            while (tc.moveToNext()) {
                String m = tc.getString(0);
                long amt = tc.getLong(1);
                if ("CASH".equals(m)) d.cashSalesPaise = amt;
                else if ("CARD".equals(m)) d.cardSalesPaise = amt;
                else if ("UPI".equals(m)) d.upiSalesPaise = amt;
            }
        }

        // Credit notes / voids / refunds issued in this window
        try (Cursor cc = db.rawQuery(
                "SELECT COUNT(*), COALESCE(SUM(total_gross_paise), 0), " +
                "COALESCE(SUM(CASE WHEN refund_method = 'CASH' THEN total_gross_paise ELSE 0 END), 0) " +
                "FROM credit_notes WHERE " + cnWhere,
                cnArgs
        )) {
            if (cc.moveToFirst()) {
                d.voidRefundCount = cc.getInt(0);
                d.creditNotesTotalPaise = cc.getLong(1);
                d.cashRefundsPaise = cc.getLong(2);
            }
        }

        // Station breakdown (pre-tax line subtotals for COMPLETED orders)
        try (Cursor stc = db.rawQuery(
                "SELECT oi.station, COALESCE(SUM(oi.line_subtotal_paise), 0) " +
                "FROM order_items oi JOIN orders o ON o.id = oi.order_id " +
                "WHERE o.status = 'COMPLETED' AND " + oWhere + " GROUP BY oi.station",
                orderArgs
        )) {
            while (stc.moveToNext()) {
                String st = stc.getString(0);
                long amt = stc.getLong(1);
                if ("food".equals(st)) d.foodSalesPaise = amt;
                else if ("beverage".equals(st)) d.beverageSalesPaise = amt;
                else if ("dessert".equals(st)) d.dessertSalesPaise = amt;
            }
        }

        if (shiftIdOrNull != null && !shiftIdOrNull.isEmpty()) {
            d.hasShiftDrawer = true;
            try (Cursor shc = db.rawQuery(
                    "SELECT opening_cash_paise, opened_at FROM shifts WHERE id = ?",
                    new String[]{shiftIdOrNull}
            )) {
                if (shc.moveToFirst()) {
                    d.openingCashPaise = shc.getLong(0);
                    d.periodLabel = "Shift " + formatIsoToShortIst(shc.getString(1));
                }
            }
            try (Cursor cmc = db.rawQuery(
                    "SELECT movement_type, COALESCE(SUM(amount_paise), 0) FROM cash_movements WHERE shift_id = ? GROUP BY movement_type",
                    new String[]{shiftIdOrNull}
            )) {
                while (cmc.moveToNext()) {
                    if ("CASH_IN".equals(cmc.getString(0))) d.cashInPaise = cmc.getLong(1);
                    else if ("CASH_OUT".equals(cmc.getString(0))) d.cashOutPaise = cmc.getLong(1);
                }
            }
            // Note: For cash sales on orders that were later refunded via cash, those orders are excluded
            // from cashSalesPaise (status != COMPLETED) unless we include original cash inflows.
            // To reconcile physical cash drawer accurately: include ALL cash collected in this shift
            // (even on orders subsequently refunded), then subtract cash refunds paid out!
            long grossCashCollected = 0L;
            try (Cursor gcc = db.rawQuery(
                    "SELECT COALESCE(SUM(op.amount_paise), 0) " +
                    "FROM order_payments op JOIN orders o ON o.id = op.order_id " +
                    "WHERE op.method = 'CASH' AND o.shift_id = ?",
                    new String[]{shiftIdOrNull}
            )) {
                if (gcc.moveToFirst()) grossCashCollected = gcc.getLong(0);
            }
            d.expectedCashPaise = d.openingCashPaise + grossCashCollected - d.cashRefundsPaise + d.cashInPaise - d.cashOutPaise;
            d.countedCashPaise = countedCashPaise;
            d.variancePaise = countedCashPaise - d.expectedCashPaise;
            d.closingNotes = closingNotes;
        }

        return d;
    }

    private LocalDate[] parseIstDateRange(String fromStr, String toStr) {
        LocalDate today = LocalDate.now(InvoiceNumbering.INDIA_ZONE);
        LocalDate from = (fromStr == null || fromStr.trim().isEmpty()) ? today : LocalDate.parse(fromStr.trim());
        LocalDate to = (toStr == null || toStr.trim().isEmpty()) ? from : LocalDate.parse(toStr.trim());
        if (to.isBefore(from)) {
            throw new IllegalArgumentException("End date cannot be before start date");
        }
        return new LocalDate[]{from, to};
    }

    private String formatIsoToIst(String iso) {
        try {
            return Instant.parse(iso).atZone(InvoiceNumbering.INDIA_ZONE).format(CSV_DATE_FMT);
        } catch (Exception e) {
            return iso == null ? "" : iso;
        }
    }

    private String formatIsoToShortIst(String iso) {
        try {
            return Instant.parse(iso).atZone(InvoiceNumbering.INDIA_ZONE).format(RECEIPT_DATE_FMT);
        } catch (Exception e) {
            return iso == null ? "" : iso;
        }
    }

    // ==================== SQLITE LOCAL BACKUP & RESTORE ====================

    public byte[] exportDatabaseBackupBytes() throws IOException {
        synchronized (baseRepo.getWriteLock()) {
            SQLiteDatabase db = baseRepo.getDbHelper().getWritableDatabase();
            // Flush WAL into main .db file so the exported file is a complete single-file SQLite snapshot
            try (Cursor c = db.rawQuery("PRAGMA wal_checkpoint(TRUNCATE)", null)) {
                c.moveToFirst();
            }
            File dbFile = baseRepo.getAppContext().getDatabasePath(PosDatabaseHelper.DB_NAME);
            if (!dbFile.exists()) {
                throw new IOException("Database file not found");
            }
            try (FileInputStream fis = new FileInputStream(dbFile);
                 ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = fis.read(buf)) > 0) {
                    baos.write(buf, 0, n);
                }
                return baos.toByteArray();
            }
        }
    }

    public JSONObject restoreDatabaseBackupBytes(byte[] dbBytes) throws IOException, JSONException {
        if (dbBytes == null || dbBytes.length < SQLITE_MAGIC.length) {
            throw new IllegalArgumentException("Uploaded file is not a valid SQLite database");
        }
        for (int i = 0; i < SQLITE_MAGIC.length; i++) {
            if (dbBytes[i] != SQLITE_MAGIC[i]) {
                throw new IllegalArgumentException("Invalid file header: must be a SQLite .db backup");
            }
        }

        synchronized (baseRepo.getWriteLock()) {
            File cacheDir = baseRepo.getAppContext().getCacheDir();
            File tempFile = new File(cacheDir, "pos_restore_verify_" + System.currentTimeMillis() + ".db");
            try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                fos.write(dbBytes);
            }

            // Validate SQLite integrity & required POS tables before touching the live DB
            try (SQLiteDatabase verifyDb = SQLiteDatabase.openDatabase(
                    tempFile.getAbsolutePath(), null, SQLiteDatabase.OPEN_READONLY
            )) {
                String[] requiredTables = {"outlet_settings", "staff_users", "orders", "invoice_sequences", "menu_items"};
                for (String tbl : requiredTables) {
                    try (Cursor tc = verifyDb.rawQuery(
                            "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
                            new String[]{tbl}
                    )) {
                        if (!tc.moveToFirst()) {
                            throw new IllegalArgumentException("Backup file is missing required POS table: " + tbl);
                        }
                    }
                }
            } catch (RuntimeException re) {
                tempFile.delete();
                throw new IllegalArgumentException("Backup validation failed: " + re.getMessage());
            }

            File dbFile = baseRepo.getAppContext().getDatabasePath(PosDatabaseHelper.DB_NAME);
            File walFile = new File(dbFile.getAbsolutePath() + "-wal");
            File shmFile = new File(dbFile.getAbsolutePath() + "-shm");
            File safetyCopy = new File(dbFile.getParentFile(), PosDatabaseHelper.DB_NAME + ".pre_restore.bak");

            // Close current DB handle cleanly
            baseRepo.getDbHelper().close();

            // Save safety copy of current DB before overwriting
            if (dbFile.exists()) {
                copyFile(dbFile, safetyCopy);
            }
            if (walFile.exists()) walFile.delete();
            if (shmFile.exists()) shmFile.delete();

            copyFile(tempFile, dbFile);
            tempFile.delete();

            // Reopen (automatically triggers onUpgrade if restoring a v1 backup onto v2 app!)
            baseRepo.reopenDatabase();

            JSONObject res = new JSONObject();
            res.put("ok", true);
            res.put("restoredBytes", dbBytes.length);
            res.put("message", "Database restored successfully. Please refresh or re-login if staff PINs changed.");
            return res;
        }
    }

    private static void copyFile(File src, File dst) throws IOException {
        try (FileInputStream fis = new FileInputStream(src);
             FileOutputStream fos = new FileOutputStream(dst)) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) > 0) {
                fos.write(buf, 0, n);
            }
            fos.flush();
        }
    }
}
