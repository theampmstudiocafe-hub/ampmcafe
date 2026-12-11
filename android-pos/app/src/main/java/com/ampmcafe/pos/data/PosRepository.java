package com.ampmcafe.pos.data;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;

import com.ampmcafe.pos.domain.EscPosReceiptRenderer;
import com.ampmcafe.pos.domain.InvoiceNumbering;
import com.ampmcafe.pos.domain.PaymentSplitter;
import com.ampmcafe.pos.domain.PinHasher;
import com.ampmcafe.pos.domain.TaxEngine;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Thread-safe SQLite repository for all Milestone 1 POS data.
 * Enforces gapless GST invoice numbering inside SQLite IMMEDIATE transactions.
 */
public final class PosRepository {

    private static final Set<String> VALID_STATIONS = new HashSet<>(Arrays.asList("food", "beverage", "dessert"));
    private static final Set<String> VALID_ROLES = new HashSet<>(Arrays.asList("owner", "manager", "cashier"));
    private static final Set<String> VALID_PAYMENTS = new HashSet<>(Arrays.asList("CASH", "CARD", "UPI"));
    private static final DateTimeFormatter RECEIPT_DATE_FMT =
            DateTimeFormatter.ofPattern("dd/MM/yy hh:mm a", Locale.US);

    private final Context appContext;
    private volatile PosDatabaseHelper dbHelper;
    private final Object writeLock = new Object();

    public PosRepository(Context context) {
        this.appContext = context.getApplicationContext();
        this.dbHelper = new PosDatabaseHelper(this.appContext);
        // Force DB creation on startup
        this.dbHelper.getWritableDatabase();
    }

    Context getAppContext() {
        return appContext;
    }

    PosDatabaseHelper getDbHelper() {
        return dbHelper;
    }

    Object getWriteLock() {
        return writeLock;
    }

    void reopenDatabase() {
        synchronized (writeLock) {
            if (dbHelper != null) {
                dbHelper.close();
            }
            dbHelper = new PosDatabaseHelper(appContext);
            dbHelper.getWritableDatabase();
        }
    }

    public static final class StaffSessionUser {
        public final String id;
        public final String name;
        public final String role;

        public StaffSessionUser(String id, String name, String role) {
            this.id = id;
            this.name = name;
            this.role = role;
        }

        public JSONObject toJson() throws JSONException {
            JSONObject o = new JSONObject();
            o.put("id", id);
            o.put("name", name);
            o.put("role", role);
            return o;
        }
    }

    public static final class PrinterConfig {
        public String mode;
        public String networkHost;
        public int networkPort;
        public String bluetoothAddress;
        public String bluetoothName;
        public boolean autoPrint;
        public boolean openCashDrawer;
        public boolean autoPrintKot;

        public JSONObject toJson() throws JSONException {
            JSONObject o = new JSONObject();
            o.put("mode", mode);
            o.put("networkHost", networkHost);
            o.put("networkPort", networkPort);
            o.put("bluetoothAddress", bluetoothAddress);
            o.put("bluetoothName", bluetoothName);
            o.put("autoPrint", autoPrint);
            o.put("openCashDrawer", openCashDrawer);
            o.put("autoPrintKot", autoPrintKot);
            return o;
        }
    }

    // ==================== AUTH & STAFF ====================

    public StaffSessionUser authenticateByPin(String pin) {
        if (pin == null || !pin.matches("\\d{4,8}")) {
            return null;
        }
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT id, name, role, pin_hash FROM staff_users WHERE is_active = 1 ORDER BY created_at ASC",
                null
        )) {
            while (c.moveToNext()) {
                String storedHash = c.getString(3);
                if (PinHasher.verifyPin(pin, storedHash)) {
                    return new StaffSessionUser(c.getString(0), c.getString(1), c.getString(2));
                }
            }
        }
        return null;
    }

    public JSONArray listStaffPublic() throws JSONException {
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id, name, role, is_active, created_at FROM staff_users ORDER BY created_at ASC",
                null
        )) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("id", c.getString(0));
                o.put("name", c.getString(1));
                o.put("role", c.getString(2));
                o.put("isActive", c.getInt(3) == 1);
                o.put("createdAt", c.getString(4));
                arr.put(o);
            }
        }
        return arr;
    }

    public JSONObject upsertStaff(JSONObject body) throws JSONException {
        String id = body.optString("id", "").trim();
        String name = body.optString("name", "").trim();
        String role = body.optString("role", "cashier").trim().toLowerCase(Locale.US);
        String pin = body.optString("pin", "").trim();
        boolean isActive = body.optBoolean("isActive", true);

        if (name.isEmpty()) throw new IllegalArgumentException("Staff name is required");
        if (!VALID_ROLES.contains(role)) throw new IllegalArgumentException("Invalid role: " + role);

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            boolean isNew = id.isEmpty();

            if (!pin.isEmpty()) {
                if (!pin.matches("\\d{4,8}")) {
                    throw new IllegalArgumentException("PIN must be 4 to 8 numeric digits");
                }
                // Prevent duplicate active PIN collisions across different staff members
                try (Cursor c = db.rawQuery(
                        "SELECT id, pin_hash FROM staff_users WHERE is_active = 1",
                        null
                )) {
                    while (c.moveToNext()) {
                        String otherId = c.getString(0);
                        if (!otherId.equals(id) && PinHasher.verifyPin(pin, c.getString(1))) {
                            throw new IllegalArgumentException("This PIN is already assigned to another active staff member");
                        }
                    }
                }
            } else if (isNew) {
                throw new IllegalArgumentException("PIN (4-8 digits) is required for a new staff member");
            }

            if (isNew) {
                id = "staff_" + UUID.randomUUID().toString().substring(0, 8);
                ContentValues cv = new ContentValues();
                cv.put("id", id);
                cv.put("name", name);
                cv.put("role", role);
                cv.put("pin_hash", PinHasher.hashPin(pin));
                cv.put("is_active", isActive ? 1 : 0);
                cv.put("created_at", Instant.now().toString());
                db.insertOrThrow("staff_users", null, cv);
            } else {
                // Ensure at least one active owner remains
                if (!isActive || !"owner".equals(role)) {
                    if (isLastActiveOwner(db, id)) {
                        throw new IllegalArgumentException("At least one active owner account is required");
                    }
                }
                ContentValues cv = new ContentValues();
                cv.put("name", name);
                cv.put("role", role);
                cv.put("is_active", isActive ? 1 : 0);
                if (!pin.isEmpty()) {
                    cv.put("pin_hash", PinHasher.hashPin(pin));
                }
                int updated = db.update("staff_users", cv, "id = ?", new String[]{id});
                if (updated == 0) throw new IllegalArgumentException("Staff member not found");
            }

            JSONObject res = new JSONObject();
            res.put("id", id);
            res.put("name", name);
            res.put("role", role);
            res.put("isActive", isActive);
            return res;
        }
    }

    private boolean isLastActiveOwner(SQLiteDatabase db, String excludeId) {
        try (Cursor c = db.rawQuery(
                "SELECT COUNT(*) FROM staff_users WHERE role = 'owner' AND is_active = 1 AND id != ?",
                new String[]{excludeId}
        )) {
            if (c.moveToFirst()) {
                return c.getInt(0) == 0;
            }
        }
        return true;
    }

    // ==================== OUTLET & GST SETTINGS ====================

    public JSONObject getOutletSettings() throws JSONException {
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT outlet_name, address_line1, address_line2, phone, gstin, invoice_series, " +
                "default_gst_bps, service_charge_enabled, service_charge_bps, receipt_footer, updated_at " +
                "FROM outlet_settings WHERE id = 1",
                null
        )) {
            if (!c.moveToFirst()) {
                throw new IllegalStateException("Outlet settings missing");
            }
            JSONObject o = new JSONObject();
            String series = c.getString(5);
            String fy = InvoiceNumbering.getCurrentIndianFinancialYear();
            long lastSeq = getLastSequence(db, series, fy);

            o.put("outletName", c.getString(0));
            o.put("addressLine1", c.getString(1));
            o.put("addressLine2", c.getString(2));
            o.put("phone", c.getString(3));
            o.put("gstin", c.getString(4));
            o.put("invoiceSeries", series);
            o.put("defaultGstBps", c.getInt(6));
            o.put("serviceChargeEnabled", c.getInt(7) == 1);
            o.put("serviceChargeBps", c.getInt(8));
            o.put("receiptFooter", c.getString(9));
            o.put("updatedAt", c.getString(10));
            o.put("currentFy", fy);
            o.put("nextInvoicePreview", InvoiceNumbering.format(series, fy, lastSeq + 1));
            return o;
        }
    }

    public JSONObject updateOutletSettings(JSONObject body) throws JSONException {
        String outletName = body.optString("outletName", "").trim();
        if (outletName.isEmpty()) throw new IllegalArgumentException("Outlet name is required");

        String addressLine1 = body.optString("addressLine1", "").trim();
        String addressLine2 = body.optString("addressLine2", "").trim();
        String phone = body.optString("phone", "").trim();
        String gstin = body.optString("gstin", "").trim().toUpperCase(Locale.US);
        if (!gstin.isEmpty() && gstin.length() != 15) {
            throw new IllegalArgumentException("GSTIN must be exactly 15 characters (or left blank)");
        }
        String rawSeries = body.optString("invoiceSeries", "AM").trim();
        String series = InvoiceNumbering.normalizeSeries(rawSeries);
        int defaultGstBps = body.optInt("defaultGstBps", 500);
        boolean serviceChargeEnabled = body.optBoolean("serviceChargeEnabled", false);
        int serviceChargeBps = body.optInt("serviceChargeBps", 0);
        String receiptFooter = body.optString("receiptFooter", "Thank You! Visit Again.").trim();

        if (defaultGstBps < 0 || defaultGstBps > 2800) {
            throw new IllegalArgumentException("Default GST must be between 0% and 28% (0..2800 bps)");
        }
        if (serviceChargeBps < 0 || serviceChargeBps > 2500) {
            throw new IllegalArgumentException("Service charge must be between 0% and 25%");
        }

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            ContentValues cv = new ContentValues();
            cv.put("outlet_name", outletName);
            cv.put("address_line1", addressLine1);
            cv.put("address_line2", addressLine2);
            cv.put("phone", phone);
            cv.put("gstin", gstin);
            cv.put("invoice_series", series);
            cv.put("default_gst_bps", defaultGstBps);
            cv.put("service_charge_enabled", serviceChargeEnabled ? 1 : 0);
            cv.put("service_charge_bps", serviceChargeEnabled ? serviceChargeBps : 0);
            cv.put("receipt_footer", receiptFooter);
            cv.put("updated_at", Instant.now().toString());
            db.update("outlet_settings", cv, "id = 1", null);
        }
        return getOutletSettings();
    }

    // ==================== PRINTER SETTINGS ====================

    public PrinterConfig getPrinterConfig() {
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        try (Cursor c = db.rawQuery(
                "SELECT mode, network_host, network_port, bluetooth_address, bluetooth_name, auto_print, open_cash_drawer, auto_print_kot " +
                "FROM printer_settings WHERE id = 1",
                null
        )) {
            PrinterConfig cfg = new PrinterConfig();
            if (c.moveToFirst()) {
                cfg.mode = c.getString(0);
                cfg.networkHost = c.getString(1);
                cfg.networkPort = c.getInt(2);
                cfg.bluetoothAddress = c.getString(3);
                cfg.bluetoothName = c.getString(4);
                cfg.autoPrint = c.getInt(5) == 1;
                cfg.openCashDrawer = c.getInt(6) == 1;
                cfg.autoPrintKot = c.getInt(7) == 1;
            } else {
                cfg.mode = "none";
                cfg.networkHost = "";
                cfg.networkPort = 9100;
                cfg.bluetoothAddress = "";
                cfg.bluetoothName = "";
                cfg.autoPrint = true;
                cfg.openCashDrawer = false;
                cfg.autoPrintKot = false;
            }
            return cfg;
        }
    }

    public PrinterConfig updatePrinterConfig(JSONObject body) {
        String mode = body.optString("mode", "none").trim().toLowerCase(Locale.US);
        if (!mode.equals("none") && !mode.equals("network") && !mode.equals("bluetooth")) {
            throw new IllegalArgumentException("Printer mode must be none, network, or bluetooth");
        }
        String networkHost = body.optString("networkHost", "").trim();
        int networkPort = body.optInt("networkPort", 9100);
        String btAddr = body.optString("bluetoothAddress", "").trim();
        String btName = body.optString("bluetoothName", "").trim();
        boolean autoPrint = body.optBoolean("autoPrint", true);
        boolean openCashDrawer = body.optBoolean("openCashDrawer", false);
        boolean autoPrintKot = body.optBoolean("autoPrintKot", false);

        if (networkPort <= 0 || networkPort > 65535) {
            throw new IllegalArgumentException("Printer TCP port must be 1..65535");
        }

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            ContentValues cv = new ContentValues();
            cv.put("mode", mode);
            cv.put("network_host", networkHost);
            cv.put("network_port", networkPort);
            cv.put("bluetooth_address", btAddr);
            cv.put("bluetooth_name", btName);
            cv.put("auto_print", autoPrint ? 1 : 0);
            cv.put("open_cash_drawer", openCashDrawer ? 1 : 0);
            cv.put("auto_print_kot", autoPrintKot ? 1 : 0);
            cv.put("updated_at", Instant.now().toString());
            db.update("printer_settings", cv, "id = 1", null);
        }
        return getPrinterConfig();
    }

    // ==================== STATIONS ====================

    public JSONArray listStations() throws JSONException {
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT code, name, is_active, printer_note, sort_order FROM stations ORDER BY sort_order ASC",
                null
        )) {
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                o.put("code", c.getString(0));
                o.put("name", c.getString(1));
                o.put("isActive", c.getInt(2) == 1);
                o.put("printerNote", c.getString(3));
                o.put("sortOrder", c.getInt(4));
                arr.put(o);
            }
        }
        return arr;
    }

    public JSONObject updateStation(String code, JSONObject body) throws JSONException {
        if (!VALID_STATIONS.contains(code)) {
            throw new IllegalArgumentException("Station must be one of: food, beverage, dessert");
        }
        String name = body.optString("name", "").trim();
        if (name.isEmpty()) throw new IllegalArgumentException("Station name is required");
        boolean isActive = body.optBoolean("isActive", true);
        String printerNote = body.optString("printerNote", "").trim();

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            ContentValues cv = new ContentValues();
            cv.put("name", name);
            cv.put("is_active", isActive ? 1 : 0);
            cv.put("printer_note", printerNote);
            db.update("stations", cv, "code = ?", new String[]{code});
        }
        JSONObject o = new JSONObject();
        o.put("code", code);
        o.put("name", name);
        o.put("isActive", isActive);
        o.put("printerNote", printerNote);
        return o;
    }

    // ==================== MENU: CATEGORIES, ITEMS & MODIFIERS ====================

    public JSONObject getFullMenu() throws JSONException {
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        JSONArray categories = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id, name, default_station, sort_order, is_active FROM menu_categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC",
                null
        )) {
            while (c.moveToNext()) {
                JSONObject cat = new JSONObject();
                cat.put("id", c.getString(0));
                cat.put("name", c.getString(1));
                cat.put("defaultStation", c.getString(2));
                cat.put("sortOrder", c.getInt(3));
                cat.put("isActive", c.getInt(4) == 1);
                categories.put(cat);
            }
        }

        // Load modifiers grouped by menu_item_id
        Map<String, JSONArray> modsByItem = new LinkedHashMap<>();
        try (Cursor mc = db.rawQuery(
                "SELECT id, menu_item_id, name, price_paise, is_available FROM menu_modifiers ORDER BY name ASC",
                null
        )) {
            while (mc.moveToNext()) {
                String itemId = mc.getString(1);
                JSONArray list = modsByItem.get(itemId);
                if (list == null) {
                    list = new JSONArray();
                    modsByItem.put(itemId, list);
                }
                JSONObject mod = new JSONObject();
                mod.put("id", mc.getString(0));
                mod.put("menuItemId", itemId);
                mod.put("name", mc.getString(2));
                mod.put("pricePaise", mc.getLong(3));
                mod.put("isAvailable", mc.getInt(4) == 1);
                list.put(mod);
            }
        }

        JSONArray items = new JSONArray();
        try (Cursor ic = db.rawQuery(
                "SELECT id, category_id, name, description, price_paise, station, gst_rate_bps, is_available, is_active " +
                "FROM menu_items WHERE is_active = 1 ORDER BY name ASC",
                null
        )) {
            while (ic.moveToNext()) {
                String itemId = ic.getString(0);
                JSONObject item = new JSONObject();
                item.put("id", itemId);
                item.put("categoryId", ic.getString(1));
                item.put("name", ic.getString(2));
                item.put("description", ic.getString(3));
                item.put("pricePaise", ic.getLong(4));
                item.put("station", ic.getString(5));
                if (ic.isNull(6)) {
                    item.put("gstRateBps", JSONObject.NULL);
                } else {
                    item.put("gstRateBps", ic.getInt(6));
                }
                item.put("isAvailable", ic.getInt(7) == 1);
                item.put("isActive", ic.getInt(8) == 1);
                item.put("modifiers", modsByItem.containsKey(itemId) ? modsByItem.get(itemId) : new JSONArray());
                items.put(item);
            }
        }

        JSONObject result = new JSONObject();
        result.put("categories", categories);
        result.put("items", items);
        result.put("stations", listStations());
        return result;
    }

    public JSONObject upsertCategory(JSONObject body) throws JSONException {
        String id = body.optString("id", "").trim();
        String name = body.optString("name", "").trim();
        String station = body.optString("defaultStation", "food").trim().toLowerCase(Locale.US);
        int sortOrder = body.optInt("sortOrder", 10);

        if (name.isEmpty()) throw new IllegalArgumentException("Category name is required");
        if (!VALID_STATIONS.contains(station)) throw new IllegalArgumentException("Invalid station: " + station);

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            ContentValues cv = new ContentValues();
            cv.put("name", name);
            cv.put("default_station", station);
            cv.put("sort_order", sortOrder);
            cv.put("is_active", 1);

            if (id.isEmpty()) {
                id = "cat_" + UUID.randomUUID().toString().substring(0, 8);
                cv.put("id", id);
                db.insertOrThrow("menu_categories", null, cv);
            } else {
                int rows = db.update("menu_categories", cv, "id = ?", new String[]{id});
                if (rows == 0) {
                    cv.put("id", id);
                    db.insertOrThrow("menu_categories", null, cv);
                }
            }
        }
        JSONObject out = new JSONObject();
        out.put("id", id);
        out.put("name", name);
        out.put("defaultStation", station);
        out.put("sortOrder", sortOrder);
        return out;
    }

    public void deleteCategory(String id) {
        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            try (Cursor c = db.rawQuery(
                    "SELECT COUNT(*) FROM menu_items WHERE category_id = ? AND is_active = 1",
                    new String[]{id}
            )) {
                if (c.moveToFirst() && c.getInt(0) > 0) {
                    throw new IllegalArgumentException("Cannot delete category while it still has active menu items");
                }
            }
            ContentValues cv = new ContentValues();
            cv.put("is_active", 0);
            db.update("menu_categories", cv, "id = ?", new String[]{id});
        }
    }

    public JSONObject upsertMenuItem(JSONObject body) throws JSONException {
        String id = body.optString("id", "").trim();
        String categoryId = body.optString("categoryId", "").trim();
        String name = body.optString("name", "").trim();
        String description = body.optString("description", "").trim();
        long pricePaise = body.optLong("pricePaise", -1L);
        String station = body.optString("station", "food").trim().toLowerCase(Locale.US);
        boolean isAvailable = body.optBoolean("isAvailable", true);
        Integer gstRateBps = body.isNull("gstRateBps") || !body.has("gstRateBps")
                ? null
                : body.optInt("gstRateBps");

        if (name.isEmpty()) throw new IllegalArgumentException("Item name is required");
        if (categoryId.isEmpty()) throw new IllegalArgumentException("Category is required");
        if (pricePaise < 0L) throw new IllegalArgumentException("Price in paise must be >= 0");
        if (!VALID_STATIONS.contains(station)) throw new IllegalArgumentException("Invalid station: " + station);
        if (gstRateBps != null && (gstRateBps < 0 || gstRateBps > 2800)) {
            throw new IllegalArgumentException("Item GST override must be 0..2800 bps");
        }

        JSONArray modifiers = body.optJSONArray("modifiers");

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            db.beginTransaction();
            try {
                ContentValues cv = new ContentValues();
                cv.put("category_id", categoryId);
                cv.put("name", name);
                cv.put("description", description);
                cv.put("price_paise", pricePaise);
                cv.put("station", station);
                if (gstRateBps == null) {
                    cv.putNull("gst_rate_bps");
                } else {
                    cv.put("gst_rate_bps", gstRateBps);
                }
                cv.put("is_available", isAvailable ? 1 : 0);
                cv.put("is_active", 1);

                if (id.isEmpty()) {
                    id = "item_" + UUID.randomUUID().toString().substring(0, 8);
                    cv.put("id", id);
                    db.insertOrThrow("menu_items", null, cv);
                } else {
                    int rows = db.update("menu_items", cv, "id = ?", new String[]{id});
                    if (rows == 0) {
                        cv.put("id", id);
                        db.insertOrThrow("menu_items", null, cv);
                    }
                }

                if (modifiers != null) {
                    db.delete("menu_modifiers", "menu_item_id = ?", new String[]{id});
                    for (int i = 0; i < modifiers.length(); i++) {
                        JSONObject m = modifiers.getJSONObject(i);
                        String modName = m.optString("name", "").trim();
                        long modPrice = m.optLong("pricePaise", 0L);
                        boolean modAvail = m.optBoolean("isAvailable", true);
                        if (modName.isEmpty()) continue;
                        if (modPrice < 0L) throw new IllegalArgumentException("Modifier price cannot be negative");
                        String modId = m.optString("id", "").trim();
                        if (modId.isEmpty()) {
                            modId = "mod_" + UUID.randomUUID().toString().substring(0, 8);
                        }
                        ContentValues mcv = new ContentValues();
                        mcv.put("id", modId);
                        mcv.put("menu_item_id", id);
                        mcv.put("name", modName);
                        mcv.put("price_paise", modPrice);
                        mcv.put("is_available", modAvail ? 1 : 0);
                        db.insertOrThrow("menu_modifiers", null, mcv);
                    }
                }

                db.setTransactionSuccessful();
            } finally {
                db.endTransaction();
            }
        }

        JSONObject out = new JSONObject();
        out.put("id", id);
        out.put("name", name);
        return out;
    }

    public void deleteMenuItem(String id) {
        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            ContentValues cv = new ContentValues();
            cv.put("is_active", 0);
            db.update("menu_items", cv, "id = ?", new String[]{id});
        }
    }

    public boolean toggleMenuItemAvailability(String id) {
        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            int current = 1;
            try (Cursor c = db.rawQuery("SELECT is_available FROM menu_items WHERE id = ?", new String[]{id})) {
                if (!c.moveToFirst()) throw new IllegalArgumentException("Menu item not found");
                current = c.getInt(0);
            }
            int next = current == 1 ? 0 : 1;
            ContentValues cv = new ContentValues();
            cv.put("is_available", next);
            db.update("menu_items", cv, "id = ?", new String[]{id});
            return next == 1;
        }
    }

    // ==================== ORDERS, SPLIT PAYMENTS, VOIDS & GAPLESS GST INVOICES ====================

    public JSONObject createOrder(JSONObject body, StaffSessionUser operator) throws JSONException {
        JSONArray itemsJson = body.optJSONArray("items");
        if (itemsJson == null || itemsJson.length() == 0) {
            throw new IllegalArgumentException("Cart is empty");
        }
        String orderLabel = body.optString("orderLabel", "Counter").trim();
        if (orderLabel.isEmpty()) orderLabel = "Counter";
        boolean fireKot = body.optBoolean("fireKot", true);

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            db.beginTransaction();
            try {
                List<TaxEngine.LineItemInput> lineInputs = resolveLineItemsFromJsonTx(db, itemsJson);
                JSONObject order = finalizeOrderTx(db, lineInputs, body, orderLabel, "", fireKot, operator);
                db.setTransactionSuccessful();
                return order;
            } finally {
                db.endTransaction();
            }
        }
    }

    List<TaxEngine.LineItemInput> resolveLineItemsFromJsonTx(SQLiteDatabase db, JSONArray itemsJson) throws JSONException {
        List<TaxEngine.LineItemInput> lineInputs = new ArrayList<>();
        for (int i = 0; i < itemsJson.length(); i++) {
            JSONObject row = itemsJson.getJSONObject(i);
            String menuItemId = row.optString("menuItemId", "").trim();
            int qty = row.optInt("quantity", 0);
            String notes = row.optString("notes", "").trim();
            if (qty <= 0) throw new IllegalArgumentException("Item quantity must be >= 1");

            String itemName;
            long unitPricePaise;
            String station;
            Integer gstOverride = null;

            try (Cursor ic = db.rawQuery(
                    "SELECT name, price_paise, station, gst_rate_bps FROM menu_items WHERE id = ? AND is_active = 1",
                    new String[]{menuItemId}
            )) {
                if (!ic.moveToFirst()) {
                    throw new IllegalArgumentException("Menu item not found: " + menuItemId);
                }
                itemName = ic.getString(0);
                unitPricePaise = ic.getLong(1);
                station = ic.getString(2);
                if (!ic.isNull(3)) {
                    gstOverride = ic.getInt(3);
                }
            }

            List<TaxEngine.ModifierInput> modInputs = new ArrayList<>();
            JSONArray modIds = row.optJSONArray("modifierIds");
            if (modIds != null) {
                for (int j = 0; j < modIds.length(); j++) {
                    String modId = modIds.optString(j, "").trim();
                    if (modId.isEmpty()) continue;
                    try (Cursor mc = db.rawQuery(
                            "SELECT name, price_paise FROM menu_modifiers WHERE id = ? AND menu_item_id = ?",
                            new String[]{modId, menuItemId}
                    )) {
                        if (mc.moveToFirst()) {
                            modInputs.add(new TaxEngine.ModifierInput(mc.getString(0), mc.getLong(1)));
                        }
                    }
                }
            }

            lineInputs.add(new TaxEngine.LineItemInput(
                    menuItemId, itemName, station, qty, unitPricePaise, gstOverride, notes, modInputs
            ));
        }
        return lineInputs;
    }

    JSONObject finalizeOrderTx(
            SQLiteDatabase db,
            List<TaxEngine.LineItemInput> lineInputs,
            JSONObject body,
            String orderLabel,
            String tabId,
            boolean fireKot,
            StaffSessionUser operator
    ) throws JSONException {
        String discountTypeStr = body.optString("discountType", "NONE").trim().toUpperCase(Locale.US);
        TaxEngine.DiscountType discountType;
        try {
            discountType = TaxEngine.DiscountType.valueOf(discountTypeStr);
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid discountType: " + discountTypeStr);
        }
        long discountValue = body.optLong("discountValue", 0L);
        String discountReason = body.optString("discountReason", "").trim();

        // 1. Load outlet & tax settings inside transaction
        String outletName;
        String addressLine1;
        String addressLine2;
        String phone;
        String gstin;
        String series;
        int defaultGstBps;
        boolean serviceChargeEnabled;
        int serviceChargeBps;
        String footerText;

        try (Cursor oc = db.rawQuery(
                "SELECT outlet_name, address_line1, address_line2, phone, gstin, invoice_series, " +
                "default_gst_bps, service_charge_enabled, service_charge_bps, receipt_footer " +
                "FROM outlet_settings WHERE id = 1",
                null
        )) {
            if (!oc.moveToFirst()) throw new IllegalStateException("Outlet settings missing");
            outletName = oc.getString(0);
            addressLine1 = oc.getString(1);
            addressLine2 = oc.getString(2);
            phone = oc.getString(3);
            gstin = oc.getString(4);
            series = InvoiceNumbering.normalizeSeries(oc.getString(5));
            defaultGstBps = oc.getInt(6);
            serviceChargeEnabled = oc.getInt(7) == 1;
            serviceChargeBps = oc.getInt(8);
            footerText = oc.getString(9);
        }

        // 2. Calculate bill in integer paise (enforces discount reason requirement)
        TaxEngine.TaxSettings taxSettings = new TaxEngine.TaxSettings(
                defaultGstBps, serviceChargeEnabled, serviceChargeBps
        );
        TaxEngine.DiscountInput discountInput = new TaxEngine.DiscountInput(
                discountType, discountValue, discountReason
        );
        TaxEngine.CalculatedBill bill = TaxEngine.calculate(lineInputs, taxSettings, discountInput);

        // 3. Parse & reconcile single or split payment legs
        List<PaymentSplitter.PaymentLegInput> legInputs = new ArrayList<>();
        JSONArray paymentsJson = body.optJSONArray("payments");
        if (paymentsJson != null && paymentsJson.length() > 0) {
            for (int i = 0; i < paymentsJson.length(); i++) {
                JSONObject pj = paymentsJson.getJSONObject(i);
                legInputs.add(new PaymentSplitter.PaymentLegInput(
                        pj.optString("method", "CASH"),
                        pj.optLong("amountPaise", 0L),
                        pj.optString("paymentRef", ""),
                        pj.optLong("cashTenderedPaise", 0L)
                ));
            }
        } else {
            String paymentMethod = body.optString("paymentMethod", "CASH").trim().toUpperCase(Locale.US);
            String paymentRef = body.optString("paymentRef", "").trim();
            long cashTenderedPaise = Math.max(0L, body.optLong("cashTenderedPaise", 0L));
            legInputs.add(new PaymentSplitter.PaymentLegInput(
                    paymentMethod, bill.totalGrossPaise, paymentRef, cashTenderedPaise
            ));
        }
        PaymentSplitter.ReconciledPayments reconciled = PaymentSplitter.reconcile(bill.totalGrossPaise, legInputs);

        // 4. Allocate gapless GST invoice number (<= 16 chars) INSIDE the same SQLite transaction
        ZonedDateTime nowIst = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE);
        LocalDate invoiceDate = nowIst.toLocalDate();
        String fy = InvoiceNumbering.getIndianFinancialYear(invoiceDate);
        final long[] allocatedSeq = new long[1];
        String invoiceNumber = InvoiceNumbering.allocateNext(
                (s, f) -> {
                    long next = incrementSequenceTx(db, s, f);
                    allocatedSeq[0] = next;
                    return next;
                },
                series,
                invoiceDate
        );

        // 5. Render ASCII-safe 58mm receipt
        EscPosReceiptRenderer.ReceiptData rd = new EscPosReceiptRenderer.ReceiptData();
        rd.outletName = outletName;
        rd.addressLine1 = addressLine1;
        rd.addressLine2 = addressLine2;
        rd.phone = phone;
        rd.gstin = gstin;
        rd.footerText = footerText;
        rd.invoiceNumber = invoiceNumber;
        rd.createdAtFormatted = nowIst.format(RECEIPT_DATE_FMT);
        rd.orderLabel = orderLabel;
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
        rd.paymentMethod = reconciled.summaryMethod;
        rd.paymentRef = reconciled.summaryRef;
        rd.cashTenderedPaise = reconciled.totalCashTenderedPaise;
        rd.changeDuePaise = reconciled.totalChangeDuePaise;
        rd.paymentLegs = reconciled.legs;
        rd.isReprint = false;

        for (TaxEngine.CalculatedLineItem cli : bill.lineItems) {
            List<String> modNames = new ArrayList<>();
            for (TaxEngine.ModifierInput m : cli.input.modifiers) {
                modNames.add(m.name);
            }
            rd.items.add(new EscPosReceiptRenderer.ReceiptItem(
                    cli.input.name,
                    cli.input.quantity,
                    cli.lineSubtotalPaise,
                    modNames,
                    cli.input.notes
            ));
        }

        String receiptAscii = EscPosReceiptRenderer.renderCustomerReceiptAscii(rd);
        String orderId = "ord_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String createdAtIso = nowIst.toInstant().toString();
        String activeShiftId = getActiveShiftIdTx(db);

        // 6. Persist order + order_items + order_payments
        ContentValues ocv = new ContentValues();
        ocv.put("id", orderId);
        ocv.put("invoice_number", invoiceNumber);
        ocv.put("series", series);
        ocv.put("fy", fy);
        ocv.put("seq_num", allocatedSeq[0]);
        ocv.put("order_label", orderLabel);
        ocv.put("operator_id", operator.id);
        ocv.put("operator_name", operator.name);
        ocv.put("subtotal_paise", bill.subtotalPaise);
        ocv.put("discount_type", bill.discountType.name());
        ocv.put("discount_value", bill.discountValue);
        ocv.put("discount_paise", bill.discountPaise);
        ocv.put("discount_reason", bill.discountReason);
        ocv.put("service_charge_paise", bill.serviceChargePaise);
        ocv.put("taxable_base_paise", bill.taxableBasePaise);
        ocv.put("gst_rate_bps", bill.primaryGstRateBps);
        ocv.put("cgst_paise", bill.cgstPaise);
        ocv.put("sgst_paise", bill.sgstPaise);
        ocv.put("total_gst_paise", bill.totalGstPaise);
        ocv.put("total_gross_paise", bill.totalGrossPaise);
        ocv.put("payment_method", reconciled.summaryMethod);
        ocv.put("payment_ref", reconciled.summaryRef);
        ocv.put("cash_tendered_paise", reconciled.totalCashTenderedPaise);
        ocv.put("change_due_paise", reconciled.totalChangeDuePaise);
        ocv.put("receipt_ascii", receiptAscii);
        ocv.put("status", "COMPLETED");
        ocv.put("shift_id", activeShiftId);
        ocv.put("tab_id", tabId == null ? "" : tabId);
        ocv.put("created_at", createdAtIso);
        db.insertOrThrow("orders", null, ocv);

        for (TaxEngine.CalculatedLineItem cli : bill.lineItems) {
            JSONArray modsJson = new JSONArray();
            for (TaxEngine.ModifierInput m : cli.input.modifiers) {
                JSONObject mj = new JSONObject();
                mj.put("name", m.name);
                mj.put("pricePaise", m.pricePaise);
                modsJson.put(mj);
            }
            ContentValues icv = new ContentValues();
            icv.put("id", "oi_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
            icv.put("order_id", orderId);
            icv.put("menu_item_id", cli.input.menuItemId);
            icv.put("name", cli.input.name);
            icv.put("station", cli.input.station);
            icv.put("quantity", cli.input.quantity);
            icv.put("unit_price_paise", cli.input.unitPricePaise);
            icv.put("modifiers_json", modsJson.toString());
            icv.put("modifiers_unit_paise", cli.modifiersUnitPaise);
            icv.put("line_subtotal_paise", cli.lineSubtotalPaise);
            icv.put("gst_rate_bps", cli.appliedGstRateBps);
            icv.put("notes", cli.input.notes);
            db.insertOrThrow("order_items", null, icv);
        }

        for (PaymentSplitter.ValidatedLeg leg : reconciled.legs) {
            ContentValues pcv = new ContentValues();
            pcv.put("id", "op_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
            pcv.put("order_id", orderId);
            pcv.put("method", leg.method);
            pcv.put("amount_paise", leg.amountPaise);
            pcv.put("payment_ref", leg.paymentRef);
            pcv.put("cash_tendered_paise", leg.cashTenderedPaise);
            pcv.put("change_due_paise", leg.changeDuePaise);
            pcv.put("created_at", createdAtIso);
            db.insertOrThrow("order_payments", null, pcv);
        }

        JSONArray createdKots = new JSONArray();
        if (fireKot) {
            createdKots = createKotsForLinesTx(
                    db,
                    lineInputs,
                    orderLabel,
                    (tabId != null && !tabId.isEmpty()) ? "TAB" : "COUNTER",
                    orderId,
                    invoiceNumber,
                    operator.name,
                    nowIst
            );
        }

        JSONObject orderObj = getOrderById(db, orderId);
        orderObj.put("kots", createdKots);
        return orderObj;
    }

    /**
     * Generates one KOT per station (food, beverage, dessert) for the supplied line items inside an active transaction.
     */
    JSONArray createKotsForLinesTx(
            SQLiteDatabase db,
            List<TaxEngine.LineItemInput> items,
            String orderLabel,
            String sourceType,
            String sourceId,
            String invoiceNumber,
            String operatorName,
            ZonedDateTime nowIst
    ) throws JSONException {
        Map<String, String> stationNames = new LinkedHashMap<>();
        try (Cursor sc = db.rawQuery("SELECT code, name FROM stations", null)) {
            while (sc.moveToNext()) {
                stationNames.put(sc.getString(0), sc.getString(1));
            }
        }

        Map<String, List<TaxEngine.LineItemInput>> byStation = new LinkedHashMap<>();
        for (TaxEngine.LineItemInput item : items) {
            String st = VALID_STATIONS.contains(item.station) ? item.station : "food";
            List<TaxEngine.LineItemInput> list = byStation.get(st);
            if (list == null) {
                list = new ArrayList<>();
                byStation.put(st, list);
            }
            list.add(item);
        }

        String businessDate = nowIst.toLocalDate().toString();
        String nowIso = nowIst.toInstant().toString();
        String formattedTime = nowIst.format(RECEIPT_DATE_FMT);
        JSONArray kotsOut = new JSONArray();

        for (Map.Entry<String, List<TaxEngine.LineItemInput>> entry : byStation.entrySet()) {
            String station = entry.getKey();
            List<TaxEngine.LineItemInput> stItems = entry.getValue();
            int nextKotNo = 1;
            try (Cursor kc = db.rawQuery(
                    "SELECT COALESCE(MAX(kot_number), 0) FROM kot_tickets WHERE business_date = ?",
                    new String[]{businessDate}
            )) {
                if (kc.moveToFirst()) nextKotNo = kc.getInt(0) + 1;
            }

            EscPosReceiptRenderer.KotReceiptData krd = new EscPosReceiptRenderer.KotReceiptData();
            krd.kotNumber = nextKotNo;
            krd.stationCode = station;
            krd.stationName = stationNames.getOrDefault(station, station.toUpperCase(Locale.US));
            krd.orderLabel = orderLabel;
            krd.sourceType = sourceType;
            krd.invoiceNumber = invoiceNumber == null ? "" : invoiceNumber;
            krd.createdAtFormatted = formattedTime;
            krd.operatorName = operatorName;

            for (TaxEngine.LineItemInput li : stItems) {
                List<String> modNames = new ArrayList<>();
                for (TaxEngine.ModifierInput m : li.modifiers) {
                    modNames.add(m.name);
                }
                krd.items.add(new EscPosReceiptRenderer.KotItemData(
                        li.name, li.quantity, String.join(", ", modNames), li.notes
                ));
            }

            String kotAscii = EscPosReceiptRenderer.renderKotAscii(krd);
            String kotId = "kot_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);

            ContentValues kcv = new ContentValues();
            kcv.put("id", kotId);
            kcv.put("kot_number", nextKotNo);
            kcv.put("business_date", businessDate);
            kcv.put("station", station);
            kcv.put("order_label", orderLabel);
            kcv.put("source_type", sourceType);
            kcv.put("source_id", sourceId);
            kcv.put("invoice_number", invoiceNumber == null ? "" : invoiceNumber);
            kcv.put("status", "NEW");
            kcv.put("created_by_name", operatorName);
            kcv.put("kot_ascii", kotAscii);
            kcv.put("created_at", nowIso);
            kcv.put("updated_at", nowIso);
            db.insertOrThrow("kot_tickets", null, kcv);

            JSONArray itemsJson = new JSONArray();
            for (EscPosReceiptRenderer.KotItemData ki : krd.items) {
                ContentValues kicv = new ContentValues();
                kicv.put("id", "ki_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
                kicv.put("kot_id", kotId);
                kicv.put("name", ki.name);
                kicv.put("quantity", ki.quantity);
                kicv.put("modifiers_text", ki.modifiersText);
                kicv.put("notes", ki.notes);
                db.insertOrThrow("kot_items", null, kicv);

                JSONObject ij = new JSONObject();
                ij.put("name", ki.name);
                ij.put("quantity", ki.quantity);
                ij.put("modifiersText", ki.modifiersText);
                ij.put("notes", ki.notes);
                itemsJson.put(ij);
            }

            JSONObject kj = new JSONObject();
            kj.put("id", kotId);
            kj.put("kotNumber", nextKotNo);
            kj.put("station", station);
            kj.put("stationName", krd.stationName);
            kj.put("orderLabel", orderLabel);
            kj.put("status", "NEW");
            kj.put("kotAscii", kotAscii);
            kj.put("items", itemsJson);
            kj.put("createdAt", nowIso);
            kotsOut.put(kj);
        }

        return kotsOut;
    }

    /**
     * Voids or refunds a completed invoice by issuing a gapless GST Credit Note (<= 16 chars).
     * Never deletes the original invoice or alters its sequence number.
     */
    public JSONObject voidOrRefundOrder(
            String orderId,
            String actionTypeRaw,
            String refundMethodRaw,
            String reasonRaw,
            StaffSessionUser authorizedBy
    ) throws JSONException {
        String actionType = actionTypeRaw == null ? "VOID" : actionTypeRaw.trim().toUpperCase(Locale.US);
        if (!"VOID".equals(actionType) && !"REFUND".equals(actionType)) {
            throw new IllegalArgumentException("actionType must be VOID or REFUND");
        }
        String refundMethod = refundMethodRaw == null ? "ORIGINAL" : refundMethodRaw.trim().toUpperCase(Locale.US);
        if (!"CASH".equals(refundMethod) && !"CARD".equals(refundMethod)
                && !"UPI".equals(refundMethod) && !"ORIGINAL".equals(refundMethod)) {
            throw new IllegalArgumentException("refundMethod must be CASH, CARD, UPI, or ORIGINAL");
        }
        String reason = reasonRaw == null ? "" : reasonRaw.trim();
        if (reason.isEmpty()) {
            throw new IllegalArgumentException("Void/refund reason is required");
        }

        synchronized (writeLock) {
            SQLiteDatabase db = dbHelper.getWritableDatabase();
            db.beginTransaction();
            try {
                // Load order
                String origInvoiceNo;
                String status;
                String origPaymentMethod;
                long subtotalPaise;
                long discountPaise;
                long serviceChargePaise;
                long taxableBasePaise;
                int gstRateBps;
                long cgstPaise;
                long sgstPaise;
                long totalGstPaise;
                long totalGrossPaise;

                try (Cursor oc = db.rawQuery(
                        "SELECT invoice_number, status, payment_method, subtotal_paise, discount_paise, " +
                        "service_charge_paise, taxable_base_paise, gst_rate_bps, cgst_paise, sgst_paise, " +
                        "total_gst_paise, total_gross_paise FROM orders WHERE id = ?",
                        new String[]{orderId}
                )) {
                    if (!oc.moveToFirst()) {
                        throw new IllegalArgumentException("Order not found");
                    }
                    origInvoiceNo = oc.getString(0);
                    status = oc.getString(1);
                    origPaymentMethod = oc.getString(2);
                    subtotalPaise = oc.getLong(3);
                    discountPaise = oc.getLong(4);
                    serviceChargePaise = oc.getLong(5);
                    taxableBasePaise = oc.getLong(6);
                    gstRateBps = oc.getInt(7);
                    cgstPaise = oc.getLong(8);
                    sgstPaise = oc.getLong(9);
                    totalGstPaise = oc.getLong(10);
                    totalGrossPaise = oc.getLong(11);
                }

                if (!"COMPLETED".equals(status)) {
                    throw new IllegalArgumentException("Invoice " + origInvoiceNo + " is already " + status);
                }

                // Resolve effective refund method if ORIGINAL and original was single tender
                String effectiveRefundMethod = refundMethod;
                if ("ORIGINAL".equals(refundMethod) && VALID_PAYMENTS.contains(origPaymentMethod)) {
                    effectiveRefundMethod = origPaymentMethod;
                }

                // Load outlet details for Credit Note series & header
                String outletName;
                String address1;
                String address2;
                String phone;
                String gstin;
                String invSeries;
                try (Cursor outc = db.rawQuery(
                        "SELECT outlet_name, address_line1, address_line2, phone, gstin, invoice_series " +
                        "FROM outlet_settings WHERE id = 1",
                        null
                )) {
                    if (!outc.moveToFirst()) throw new IllegalStateException("Outlet settings missing");
                    outletName = outc.getString(0);
                    address1 = outc.getString(1);
                    address2 = outc.getString(2);
                    phone = outc.getString(3);
                    gstin = outc.getString(4);
                    invSeries = outc.getString(5);
                }

                String cnSeries = InvoiceNumbering.creditNoteSeries(invSeries);
                ZonedDateTime nowIst = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE);
                LocalDate todayIst = nowIst.toLocalDate();
                String fy = InvoiceNumbering.getIndianFinancialYear(todayIst);
                final long[] cnSeq = new long[1];
                String cnNumber = InvoiceNumbering.allocateNext(
                        (s, f) -> {
                            long next = incrementSequenceTx(db, s, f);
                            cnSeq[0] = next;
                            return next;
                        },
                        cnSeries,
                        todayIst
                );

                EscPosReceiptRenderer.CreditNoteReceiptData cnd = new EscPosReceiptRenderer.CreditNoteReceiptData();
                cnd.outletName = outletName;
                cnd.addressLine1 = address1;
                cnd.addressLine2 = address2;
                cnd.phone = phone;
                cnd.gstin = gstin;
                cnd.creditNoteNumber = cnNumber;
                cnd.originalInvoiceNumber = origInvoiceNo;
                cnd.actionType = actionType;
                cnd.refundMethod = effectiveRefundMethod;
                cnd.reason = reason;
                cnd.createdAtFormatted = nowIst.format(RECEIPT_DATE_FMT);
                cnd.authorizedByName = authorizedBy.name;
                cnd.subtotalPaise = subtotalPaise;
                cnd.discountPaise = discountPaise;
                cnd.serviceChargePaise = serviceChargePaise;
                cnd.taxableBasePaise = taxableBasePaise;
                cnd.gstRateBps = gstRateBps;
                cnd.cgstPaise = cgstPaise;
                cnd.sgstPaise = sgstPaise;
                cnd.totalGrossPaise = totalGrossPaise;
                String cnAscii = EscPosReceiptRenderer.renderCreditNoteAscii(cnd);

                String cnId = "cn_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
                String nowIso = nowIst.toInstant().toString();
                String activeShiftId = getActiveShiftIdTx(db);

                ContentValues cncv = new ContentValues();
                cncv.put("id", cnId);
                cncv.put("credit_note_number", cnNumber);
                cncv.put("series", cnSeries);
                cncv.put("fy", fy);
                cncv.put("seq_num", cnSeq[0]);
                cncv.put("order_id", orderId);
                cncv.put("original_invoice_number", origInvoiceNo);
                cncv.put("action_type", actionType);
                cncv.put("refund_method", effectiveRefundMethod);
                cncv.put("reason", reason);
                cncv.put("subtotal_paise", subtotalPaise);
                cncv.put("discount_paise", discountPaise);
                cncv.put("service_charge_paise", serviceChargePaise);
                cncv.put("taxable_base_paise", taxableBasePaise);
                cncv.put("gst_rate_bps", gstRateBps);
                cncv.put("cgst_paise", cgstPaise);
                cncv.put("sgst_paise", sgstPaise);
                cncv.put("total_gst_paise", totalGstPaise);
                cncv.put("total_gross_paise", totalGrossPaise);
                cncv.put("authorized_by_id", authorizedBy.id);
                cncv.put("authorized_by_name", authorizedBy.name);
                cncv.put("shift_id", activeShiftId);
                cncv.put("receipt_ascii", cnAscii);
                cncv.put("created_at", nowIso);
                db.insertOrThrow("credit_notes", null, cncv);

                String nextStatus = "VOID".equals(actionType) ? "VOIDED" : "REFUNDED";
                ContentValues ucv = new ContentValues();
                ucv.put("status", nextStatus);
                ucv.put("void_reason", reason);
                ucv.put("voided_by_id", authorizedBy.id);
                ucv.put("voided_by_name", authorizedBy.name);
                ucv.put("voided_at", nowIso);
                ucv.put("credit_note_number", cnNumber);
                ucv.put("credit_note_ascii", cnAscii);
                db.update("orders", ucv, "id = ?", new String[]{orderId});

                // Cancel any still-open KOTs for this order
                ContentValues kcancel = new ContentValues();
                kcancel.put("status", "CANCELLED");
                kcancel.put("updated_at", nowIso);
                db.update("kot_tickets", kcancel, "source_id = ? AND status IN ('NEW', 'PREPARING')", new String[]{orderId});

                db.setTransactionSuccessful();

                JSONObject res = new JSONObject();
                res.put("order", getOrderById(db, orderId));
                res.put("creditNote", getCreditNoteByIdTx(db, cnId));
                return res;
            } finally {
                db.endTransaction();
            }
        }
    }

    public JSONArray listCreditNotes(int limit) throws JSONException {
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        int safeLimit = Math.max(1, Math.min(limit, 200));
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id FROM credit_notes ORDER BY created_at DESC LIMIT ?",
                new String[]{String.valueOf(safeLimit)}
        )) {
            while (c.moveToNext()) {
                arr.put(getCreditNoteByIdTx(db, c.getString(0)));
            }
        }
        return arr;
    }

    public JSONObject getCreditNoteById(String id) throws JSONException {
        return getCreditNoteByIdTx(dbHelper.getReadableDatabase(), id);
    }

    private JSONObject getCreditNoteByIdTx(SQLiteDatabase db, String id) throws JSONException {
        try (Cursor c = db.rawQuery(
                "SELECT id, credit_note_number, order_id, original_invoice_number, action_type, refund_method, " +
                "reason, subtotal_paise, discount_paise, service_charge_paise, taxable_base_paise, gst_rate_bps, " +
                "cgst_paise, sgst_paise, total_gst_paise, total_gross_paise, authorized_by_id, authorized_by_name, " +
                "receipt_ascii, created_at FROM credit_notes WHERE id = ?",
                new String[]{id}
        )) {
            if (!c.moveToFirst()) return null;
            JSONObject o = new JSONObject();
            o.put("id", c.getString(0));
            o.put("creditNoteNumber", c.getString(1));
            o.put("orderId", c.getString(2));
            o.put("originalInvoiceNumber", c.getString(3));
            o.put("actionType", c.getString(4));
            o.put("refundMethod", c.getString(5));
            o.put("reason", c.getString(6));
            o.put("subtotalPaise", c.getLong(7));
            o.put("discountPaise", c.getLong(8));
            o.put("serviceChargePaise", c.getLong(9));
            o.put("taxableBasePaise", c.getLong(10));
            o.put("gstRateBps", c.getInt(11));
            o.put("cgstPaise", c.getLong(12));
            o.put("sgstPaise", c.getLong(13));
            o.put("totalGstPaise", c.getLong(14));
            o.put("totalGrossPaise", c.getLong(15));
            o.put("authorizedById", c.getString(16));
            o.put("authorizedByName", c.getString(17));
            o.put("receiptAscii", c.getString(18));
            o.put("createdAt", c.getString(19));
            return o;
        }
    }

    String getActiveShiftIdTx(SQLiteDatabase db) {
        try (Cursor c = db.rawQuery(
                "SELECT id FROM shifts WHERE status = 'OPEN' ORDER BY opened_at DESC LIMIT 1",
                null
        )) {
            return c.moveToFirst() ? c.getString(0) : "";
        }
    }

    long getLastSequence(SQLiteDatabase db, String series, String fy) {
        try (Cursor c = db.rawQuery(
                "SELECT last_seq FROM invoice_sequences WHERE series = ? AND fy = ?",
                new String[]{series, fy}
        )) {
            return c.moveToFirst() ? c.getLong(0) : 0L;
        }
    }

    long incrementSequenceTx(SQLiteDatabase db, String series, String fy) {
        long current = getLastSequence(db, series, fy);
        long next = current + 1L;
        ContentValues cv = new ContentValues();
        cv.put("series", series);
        cv.put("fy", fy);
        cv.put("last_seq", next);
        if (current == 0L) {
            db.insertOrThrow("invoice_sequences", null, cv);
        } else {
            db.update("invoice_sequences", cv, "series = ? AND fy = ?", new String[]{series, fy});
        }
        return next;
    }

    public JSONArray listRecentOrders(int limit) throws JSONException {
        SQLiteDatabase db = dbHelper.getReadableDatabase();
        int safeLimit = Math.max(1, Math.min(limit, 200));
        JSONArray arr = new JSONArray();
        try (Cursor c = db.rawQuery(
                "SELECT id FROM orders ORDER BY created_at DESC LIMIT ?",
                new String[]{String.valueOf(safeLimit)}
        )) {
            while (c.moveToNext()) {
                arr.put(getOrderById(db, c.getString(0)));
            }
        }
        return arr;
    }

    public JSONObject getOrderById(String orderId) throws JSONException {
        return getOrderById(dbHelper.getReadableDatabase(), orderId);
    }

    JSONObject getOrderById(SQLiteDatabase db, String orderId) throws JSONException {
        try (Cursor c = db.rawQuery(
                "SELECT id, invoice_number, order_label, operator_id, operator_name, " +
                "subtotal_paise, discount_type, discount_value, discount_paise, discount_reason, " +
                "service_charge_paise, taxable_base_paise, gst_rate_bps, cgst_paise, sgst_paise, " +
                "total_gst_paise, total_gross_paise, payment_method, payment_ref, " +
                "cash_tendered_paise, change_due_paise, receipt_ascii, created_at, " +
                "status, void_reason, voided_by_name, voided_at, credit_note_number, credit_note_ascii, shift_id, tab_id " +
                "FROM orders WHERE id = ?",
                new String[]{orderId}
        )) {
            if (!c.moveToFirst()) return null;
            JSONObject o = new JSONObject();
            o.put("id", c.getString(0));
            o.put("invoiceNumber", c.getString(1));
            o.put("orderLabel", c.getString(2));
            o.put("operatorId", c.getString(3));
            o.put("operatorName", c.getString(4));
            o.put("subtotalPaise", c.getLong(5));
            o.put("discountType", c.getString(6));
            o.put("discountValue", c.getLong(7));
            o.put("discountPaise", c.getLong(8));
            o.put("discountReason", c.getString(9));
            o.put("serviceChargePaise", c.getLong(10));
            o.put("taxableBasePaise", c.getLong(11));
            o.put("gstRateBps", c.getInt(12));
            o.put("cgstPaise", c.getLong(13));
            o.put("sgstPaise", c.getLong(14));
            o.put("totalGstPaise", c.getLong(15));
            o.put("totalGrossPaise", c.getLong(16));
            o.put("paymentMethod", c.getString(17));
            o.put("paymentRef", c.getString(18));
            o.put("cashTenderedPaise", c.getLong(19));
            o.put("changeDuePaise", c.getLong(20));
            o.put("receiptAscii", c.getString(21));
            o.put("createdAt", c.getString(22));
            o.put("status", c.getString(23));
            o.put("voidReason", c.getString(24));
            o.put("voidedByName", c.getString(25));
            o.put("voidedAt", c.getString(26));
            o.put("creditNoteNumber", c.getString(27));
            o.put("creditNoteAscii", c.getString(28));
            o.put("shiftId", c.getString(29));
            o.put("tabId", c.getString(30));

            JSONArray items = new JSONArray();
            try (Cursor ic = db.rawQuery(
                    "SELECT id, menu_item_id, name, station, quantity, unit_price_paise, " +
                    "modifiers_json, modifiers_unit_paise, line_subtotal_paise, gst_rate_bps, notes " +
                    "FROM order_items WHERE order_id = ?",
                    new String[]{orderId}
            )) {
                while (ic.moveToNext()) {
                    JSONObject it = new JSONObject();
                    it.put("id", ic.getString(0));
                    it.put("menuItemId", ic.getString(1));
                    it.put("name", ic.getString(2));
                    it.put("station", ic.getString(3));
                    it.put("quantity", ic.getInt(4));
                    it.put("unitPricePaise", ic.getLong(5));
                    it.put("modifiers", new JSONArray(ic.getString(6)));
                    it.put("modifiersUnitPaise", ic.getLong(7));
                    it.put("lineSubtotalPaise", ic.getLong(8));
                    it.put("gstRateBps", ic.getInt(9));
                    it.put("notes", ic.getString(10));
                    items.put(it);
                }
            }
            o.put("items", items);

            JSONArray payments = new JSONArray();
            try (Cursor pc = db.rawQuery(
                    "SELECT id, method, amount_paise, payment_ref, cash_tendered_paise, change_due_paise " +
                    "FROM order_payments WHERE order_id = ? ORDER BY rowid ASC",
                    new String[]{orderId}
            )) {
                while (pc.moveToNext()) {
                    JSONObject p = new JSONObject();
                    p.put("id", pc.getString(0));
                    p.put("method", pc.getString(1));
                    p.put("amountPaise", pc.getLong(2));
                    p.put("paymentRef", pc.getString(3));
                    p.put("cashTenderedPaise", pc.getLong(4));
                    p.put("changeDuePaise", pc.getLong(5));
                    payments.put(p);
                }
            }
            o.put("payments", payments);
            return o;
        }
    }
}
