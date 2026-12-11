package com.ampmcafe.pos.data;

import android.content.ContentValues;
import android.content.Context;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import com.ampmcafe.pos.domain.PinHasher;

import java.time.Instant;
import java.util.UUID;

/**
 * Local SQLite schema and initial seed data for Offline POS Milestone 1.
 * Runs in WAL mode with foreign keys enabled.
 */
public final class PosDatabaseHelper extends SQLiteOpenHelper {

    public static final String DB_NAME = "offline_pos_m1.db";
    public static final int DB_VERSION = 2;

    public PosDatabaseHelper(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
    }

    @Override
    public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        db.setForeignKeyConstraintsEnabled(true);
        db.enableWriteAheadLogging();
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL(
                "CREATE TABLE outlet_settings (" +
                "  id INTEGER PRIMARY KEY CHECK (id = 1)," +
                "  outlet_name TEXT NOT NULL," +
                "  address_line1 TEXT NOT NULL DEFAULT ''," +
                "  address_line2 TEXT NOT NULL DEFAULT ''," +
                "  phone TEXT NOT NULL DEFAULT ''," +
                "  gstin TEXT NOT NULL DEFAULT ''," +
                "  invoice_series TEXT NOT NULL DEFAULT 'AM'," +
                "  default_gst_bps INTEGER NOT NULL DEFAULT 500," +
                "  service_charge_enabled INTEGER NOT NULL DEFAULT 0," +
                "  service_charge_bps INTEGER NOT NULL DEFAULT 0," +
                "  receipt_footer TEXT NOT NULL DEFAULT 'Thank You! Visit Again.'," +
                "  updated_at TEXT NOT NULL" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE printer_settings (" +
                "  id INTEGER PRIMARY KEY CHECK (id = 1)," +
                "  mode TEXT NOT NULL DEFAULT 'none' CHECK (mode IN ('none', 'network', 'bluetooth'))," +
                "  network_host TEXT NOT NULL DEFAULT ''," +
                "  network_port INTEGER NOT NULL DEFAULT 9100," +
                "  bluetooth_address TEXT NOT NULL DEFAULT ''," +
                "  bluetooth_name TEXT NOT NULL DEFAULT ''," +
                "  auto_print INTEGER NOT NULL DEFAULT 1," +
                "  open_cash_drawer INTEGER NOT NULL DEFAULT 0," +
                "  auto_print_kot INTEGER NOT NULL DEFAULT 0," +
                "  updated_at TEXT NOT NULL" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE stations (" +
                "  code TEXT PRIMARY KEY CHECK (code IN ('food', 'beverage', 'dessert'))," +
                "  name TEXT NOT NULL," +
                "  is_active INTEGER NOT NULL DEFAULT 1," +
                "  printer_note TEXT NOT NULL DEFAULT ''," +
                "  sort_order INTEGER NOT NULL DEFAULT 0" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE staff_users (" +
                "  id TEXT PRIMARY KEY," +
                "  name TEXT NOT NULL," +
                "  role TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'cashier'))," +
                "  pin_hash TEXT NOT NULL," +
                "  is_active INTEGER NOT NULL DEFAULT 1," +
                "  created_at TEXT NOT NULL" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE menu_categories (" +
                "  id TEXT PRIMARY KEY," +
                "  name TEXT NOT NULL," +
                "  default_station TEXT NOT NULL REFERENCES stations(code)," +
                "  sort_order INTEGER NOT NULL DEFAULT 0," +
                "  is_active INTEGER NOT NULL DEFAULT 1" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE menu_items (" +
                "  id TEXT PRIMARY KEY," +
                "  category_id TEXT NOT NULL REFERENCES menu_categories(id)," +
                "  name TEXT NOT NULL," +
                "  description TEXT NOT NULL DEFAULT ''," +
                "  price_paise INTEGER NOT NULL CHECK (price_paise >= 0)," +
                "  station TEXT NOT NULL REFERENCES stations(code)," +
                "  gst_rate_bps INTEGER NULL," +
                "  is_available INTEGER NOT NULL DEFAULT 1," +
                "  is_active INTEGER NOT NULL DEFAULT 1" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE menu_modifiers (" +
                "  id TEXT PRIMARY KEY," +
                "  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE," +
                "  name TEXT NOT NULL," +
                "  price_paise INTEGER NOT NULL CHECK (price_paise >= 0)," +
                "  is_available INTEGER NOT NULL DEFAULT 1" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE invoice_sequences (" +
                "  series TEXT NOT NULL," +
                "  fy TEXT NOT NULL," +
                "  last_seq INTEGER NOT NULL CHECK (last_seq >= 0)," +
                "  PRIMARY KEY (series, fy)" +
                ");"
        );

        db.execSQL(
                "CREATE TABLE orders (" +
                "  id TEXT PRIMARY KEY," +
                "  invoice_number TEXT NOT NULL UNIQUE," +
                "  series TEXT NOT NULL," +
                "  fy TEXT NOT NULL," +
                "  seq_num INTEGER NOT NULL," +
                "  order_label TEXT NOT NULL DEFAULT 'Counter'," +
                "  operator_id TEXT NOT NULL," +
                "  operator_name TEXT NOT NULL," +
                "  subtotal_paise INTEGER NOT NULL," +
                "  discount_type TEXT NOT NULL DEFAULT 'NONE'," +
                "  discount_value INTEGER NOT NULL DEFAULT 0," +
                "  discount_paise INTEGER NOT NULL DEFAULT 0," +
                "  discount_reason TEXT NOT NULL DEFAULT ''," +
                "  service_charge_paise INTEGER NOT NULL DEFAULT 0," +
                "  taxable_base_paise INTEGER NOT NULL," +
                "  gst_rate_bps INTEGER NOT NULL," +
                "  cgst_paise INTEGER NOT NULL," +
                "  sgst_paise INTEGER NOT NULL," +
                "  total_gst_paise INTEGER NOT NULL," +
                "  total_gross_paise INTEGER NOT NULL," +
                "  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'CARD', 'UPI', 'SPLIT'))," +
                "  payment_ref TEXT NOT NULL DEFAULT ''," +
                "  cash_tendered_paise INTEGER NOT NULL DEFAULT 0," +
                "  change_due_paise INTEGER NOT NULL DEFAULT 0," +
                "  receipt_ascii TEXT NOT NULL," +
                "  status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'VOIDED', 'REFUNDED'))," +
                "  void_reason TEXT NOT NULL DEFAULT ''," +
                "  voided_by_id TEXT NOT NULL DEFAULT ''," +
                "  voided_by_name TEXT NOT NULL DEFAULT ''," +
                "  voided_at TEXT NOT NULL DEFAULT ''," +
                "  credit_note_number TEXT NOT NULL DEFAULT ''," +
                "  credit_note_ascii TEXT NOT NULL DEFAULT ''," +
                "  shift_id TEXT NOT NULL DEFAULT ''," +
                "  tab_id TEXT NOT NULL DEFAULT ''," +
                "  created_at TEXT NOT NULL" +
                ");"
        );

        db.execSQL("CREATE INDEX idx_orders_created_at ON orders(created_at DESC);");

        db.execSQL(
                "CREATE TABLE order_items (" +
                "  id TEXT PRIMARY KEY," +
                "  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE," +
                "  menu_item_id TEXT NOT NULL," +
                "  name TEXT NOT NULL," +
                "  station TEXT NOT NULL," +
                "  quantity INTEGER NOT NULL CHECK (quantity > 0)," +
                "  unit_price_paise INTEGER NOT NULL," +
                "  modifiers_json TEXT NOT NULL DEFAULT '[]'," +
                "  modifiers_unit_paise INTEGER NOT NULL DEFAULT 0," +
                "  line_subtotal_paise INTEGER NOT NULL," +
                "  gst_rate_bps INTEGER NOT NULL," +
                "  notes TEXT NOT NULL DEFAULT ''" +
                ");"
        );

        createV2Tables(db);

        seedDefaults(db);
    }

    private void createV2Tables(SQLiteDatabase db) {
        db.execSQL(
                "CREATE TABLE IF NOT EXISTS order_payments (" +
                "  id TEXT PRIMARY KEY," +
                "  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE," +
                "  method TEXT NOT NULL CHECK (method IN ('CASH', 'CARD', 'UPI'))," +
                "  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0)," +
                "  payment_ref TEXT NOT NULL DEFAULT ''," +
                "  cash_tendered_paise INTEGER NOT NULL DEFAULT 0," +
                "  change_due_paise INTEGER NOT NULL DEFAULT 0," +
                "  created_at TEXT NOT NULL" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_order_payments_order_id ON order_payments(order_id);");

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS credit_notes (" +
                "  id TEXT PRIMARY KEY," +
                "  credit_note_number TEXT NOT NULL UNIQUE," +
                "  series TEXT NOT NULL," +
                "  fy TEXT NOT NULL," +
                "  seq_num INTEGER NOT NULL," +
                "  order_id TEXT NOT NULL REFERENCES orders(id)," +
                "  original_invoice_number TEXT NOT NULL," +
                "  action_type TEXT NOT NULL CHECK (action_type IN ('VOID', 'REFUND'))," +
                "  refund_method TEXT NOT NULL CHECK (refund_method IN ('CASH', 'CARD', 'UPI', 'ORIGINAL'))," +
                "  reason TEXT NOT NULL," +
                "  subtotal_paise INTEGER NOT NULL," +
                "  discount_paise INTEGER NOT NULL," +
                "  service_charge_paise INTEGER NOT NULL," +
                "  taxable_base_paise INTEGER NOT NULL," +
                "  gst_rate_bps INTEGER NOT NULL," +
                "  cgst_paise INTEGER NOT NULL," +
                "  sgst_paise INTEGER NOT NULL," +
                "  total_gst_paise INTEGER NOT NULL," +
                "  total_gross_paise INTEGER NOT NULL," +
                "  authorized_by_id TEXT NOT NULL," +
                "  authorized_by_name TEXT NOT NULL," +
                "  shift_id TEXT NOT NULL DEFAULT ''," +
                "  receipt_ascii TEXT NOT NULL," +
                "  created_at TEXT NOT NULL" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_credit_notes_created_at ON credit_notes(created_at DESC);");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_credit_notes_order_id ON credit_notes(order_id);");

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS open_tabs (" +
                "  id TEXT PRIMARY KEY," +
                "  tab_label TEXT NOT NULL," +
                "  guest_count INTEGER NOT NULL DEFAULT 1," +
                "  notes TEXT NOT NULL DEFAULT ''," +
                "  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SETTLED', 'CANCELLED'))," +
                "  discount_type TEXT NOT NULL DEFAULT 'NONE'," +
                "  discount_value INTEGER NOT NULL DEFAULT 0," +
                "  discount_reason TEXT NOT NULL DEFAULT ''," +
                "  opened_by_id TEXT NOT NULL," +
                "  opened_by_name TEXT NOT NULL," +
                "  settled_order_id TEXT NOT NULL DEFAULT ''," +
                "  created_at TEXT NOT NULL," +
                "  updated_at TEXT NOT NULL" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_open_tabs_status ON open_tabs(status, updated_at DESC);");

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS open_tab_items (" +
                "  id TEXT PRIMARY KEY," +
                "  tab_id TEXT NOT NULL REFERENCES open_tabs(id) ON DELETE CASCADE," +
                "  menu_item_id TEXT NOT NULL," +
                "  name TEXT NOT NULL," +
                "  station TEXT NOT NULL," +
                "  quantity INTEGER NOT NULL CHECK (quantity > 0)," +
                "  unit_price_paise INTEGER NOT NULL," +
                "  modifiers_json TEXT NOT NULL DEFAULT '[]'," +
                "  modifiers_unit_paise INTEGER NOT NULL DEFAULT 0," +
                "  gst_rate_bps INTEGER NULL," +
                "  notes TEXT NOT NULL DEFAULT ''," +
                "  kot_sent INTEGER NOT NULL DEFAULT 0," +
                "  kot_id TEXT NOT NULL DEFAULT ''," +
                "  created_at TEXT NOT NULL" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_open_tab_items_tab_id ON open_tab_items(tab_id);");

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS kot_tickets (" +
                "  id TEXT PRIMARY KEY," +
                "  kot_number INTEGER NOT NULL," +
                "  business_date TEXT NOT NULL," +
                "  station TEXT NOT NULL CHECK (station IN ('food', 'beverage', 'dessert'))," +
                "  order_label TEXT NOT NULL," +
                "  source_type TEXT NOT NULL CHECK (source_type IN ('COUNTER', 'TAB'))," +
                "  source_id TEXT NOT NULL," +
                "  invoice_number TEXT NOT NULL DEFAULT ''," +
                "  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'))," +
                "  created_by_name TEXT NOT NULL," +
                "  kot_ascii TEXT NOT NULL," +
                "  created_at TEXT NOT NULL," +
                "  updated_at TEXT NOT NULL" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_kot_tickets_active ON kot_tickets(business_date, station, status);");

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS kot_items (" +
                "  id TEXT PRIMARY KEY," +
                "  kot_id TEXT NOT NULL REFERENCES kot_tickets(id) ON DELETE CASCADE," +
                "  name TEXT NOT NULL," +
                "  quantity INTEGER NOT NULL," +
                "  modifiers_text TEXT NOT NULL DEFAULT ''," +
                "  notes TEXT NOT NULL DEFAULT ''" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_kot_items_kot_id ON kot_items(kot_id);");

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS shifts (" +
                "  id TEXT PRIMARY KEY," +
                "  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED'))," +
                "  opened_by_id TEXT NOT NULL," +
                "  opened_by_name TEXT NOT NULL," +
                "  opened_at TEXT NOT NULL," +
                "  opening_cash_paise INTEGER NOT NULL DEFAULT 0," +
                "  closed_by_id TEXT NOT NULL DEFAULT ''," +
                "  closed_by_name TEXT NOT NULL DEFAULT ''," +
                "  closed_at TEXT NOT NULL DEFAULT ''," +
                "  expected_cash_paise INTEGER NOT NULL DEFAULT 0," +
                "  counted_cash_paise INTEGER NOT NULL DEFAULT 0," +
                "  variance_paise INTEGER NOT NULL DEFAULT 0," +
                "  closing_notes TEXT NOT NULL DEFAULT ''," +
                "  z_report_ascii TEXT NOT NULL DEFAULT ''" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_shifts_status ON shifts(status, opened_at DESC);");

        db.execSQL(
                "CREATE TABLE IF NOT EXISTS cash_movements (" +
                "  id TEXT PRIMARY KEY," +
                "  shift_id TEXT NOT NULL REFERENCES shifts(id) ON DELETE CASCADE," +
                "  movement_type TEXT NOT NULL CHECK (movement_type IN ('CASH_IN', 'CASH_OUT'))," +
                "  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0)," +
                "  reason TEXT NOT NULL," +
                "  operator_id TEXT NOT NULL," +
                "  operator_name TEXT NOT NULL," +
                "  created_at TEXT NOT NULL" +
                ");"
        );
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_cash_movements_shift_id ON cash_movements(shift_id);");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion < 2) {
            db.execSQL("ALTER TABLE printer_settings ADD COLUMN auto_print_kot INTEGER NOT NULL DEFAULT 0;");

            // Rebuild orders table so payment_method CHECK includes 'SPLIT' and v2 audit columns exist.
            db.execSQL("PRAGMA foreign_keys = OFF;");
            db.execSQL(
                    "CREATE TABLE orders_v2 (" +
                    "  id TEXT PRIMARY KEY," +
                    "  invoice_number TEXT NOT NULL UNIQUE," +
                    "  series TEXT NOT NULL," +
                    "  fy TEXT NOT NULL," +
                    "  seq_num INTEGER NOT NULL," +
                    "  order_label TEXT NOT NULL DEFAULT 'Counter'," +
                    "  operator_id TEXT NOT NULL," +
                    "  operator_name TEXT NOT NULL," +
                    "  subtotal_paise INTEGER NOT NULL," +
                    "  discount_type TEXT NOT NULL DEFAULT 'NONE'," +
                    "  discount_value INTEGER NOT NULL DEFAULT 0," +
                    "  discount_paise INTEGER NOT NULL DEFAULT 0," +
                    "  discount_reason TEXT NOT NULL DEFAULT ''," +
                    "  service_charge_paise INTEGER NOT NULL DEFAULT 0," +
                    "  taxable_base_paise INTEGER NOT NULL," +
                    "  gst_rate_bps INTEGER NOT NULL," +
                    "  cgst_paise INTEGER NOT NULL," +
                    "  sgst_paise INTEGER NOT NULL," +
                    "  total_gst_paise INTEGER NOT NULL," +
                    "  total_gross_paise INTEGER NOT NULL," +
                    "  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'CARD', 'UPI', 'SPLIT'))," +
                    "  payment_ref TEXT NOT NULL DEFAULT ''," +
                    "  cash_tendered_paise INTEGER NOT NULL DEFAULT 0," +
                    "  change_due_paise INTEGER NOT NULL DEFAULT 0," +
                    "  receipt_ascii TEXT NOT NULL," +
                    "  status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'VOIDED', 'REFUNDED'))," +
                    "  void_reason TEXT NOT NULL DEFAULT ''," +
                    "  voided_by_id TEXT NOT NULL DEFAULT ''," +
                    "  voided_by_name TEXT NOT NULL DEFAULT ''," +
                    "  voided_at TEXT NOT NULL DEFAULT ''," +
                    "  credit_note_number TEXT NOT NULL DEFAULT ''," +
                    "  credit_note_ascii TEXT NOT NULL DEFAULT ''," +
                    "  shift_id TEXT NOT NULL DEFAULT ''," +
                    "  tab_id TEXT NOT NULL DEFAULT ''," +
                    "  created_at TEXT NOT NULL" +
                    ");"
            );
            db.execSQL(
                    "INSERT INTO orders_v2 (" +
                    "  id, invoice_number, series, fy, seq_num, order_label, operator_id, operator_name," +
                    "  subtotal_paise, discount_type, discount_value, discount_paise, discount_reason," +
                    "  service_charge_paise, taxable_base_paise, gst_rate_bps, cgst_paise, sgst_paise," +
                    "  total_gst_paise, total_gross_paise, payment_method, payment_ref, cash_tendered_paise," +
                    "  change_due_paise, receipt_ascii, created_at" +
                    ") SELECT " +
                    "  id, invoice_number, series, fy, seq_num, order_label, operator_id, operator_name," +
                    "  subtotal_paise, discount_type, discount_value, discount_paise, discount_reason," +
                    "  service_charge_paise, taxable_base_paise, gst_rate_bps, cgst_paise, sgst_paise," +
                    "  total_gst_paise, total_gross_paise, payment_method, payment_ref, cash_tendered_paise," +
                    "  change_due_paise, receipt_ascii, created_at " +
                    "FROM orders;"
            );
            db.execSQL("DROP TABLE orders;");
            db.execSQL("ALTER TABLE orders_v2 RENAME TO orders;");
            db.execSQL("CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);");

            createV2Tables(db);

            // Backfill order_payments for any pre-existing v1 orders
            db.execSQL(
                    "INSERT INTO order_payments (id, order_id, method, amount_paise, payment_ref, cash_tendered_paise, change_due_paise, created_at) " +
                    "SELECT 'op_' || id, id, payment_method, total_gross_paise, payment_ref, cash_tendered_paise, change_due_paise, created_at " +
                    "FROM orders WHERE payment_method IN ('CASH', 'CARD', 'UPI');"
            );

            db.execSQL("PRAGMA foreign_keys = ON;");
        }
    }

    private void seedDefaults(SQLiteDatabase db) {
        String now = Instant.now().toString();

        // 1. Outlet & GST settings (defaults from THE AM:PM CAFE repo)
        ContentValues outlet = new ContentValues();
        outlet.put("id", 1);
        outlet.put("outlet_name", "THE AM:PM CAFE");
        outlet.put("address_line1", "Koregaon Park");
        outlet.put("address_line2", "Pune, Maharashtra 411001");
        outlet.put("phone", "+91 20 0000 0000");
        outlet.put("gstin", "");
        outlet.put("invoice_series", "AM");
        outlet.put("default_gst_bps", 500);
        outlet.put("service_charge_enabled", 0);
        outlet.put("service_charge_bps", 0);
        outlet.put("receipt_footer", "Thank You! Visit Again.");
        outlet.put("updated_at", now);
        db.insert("outlet_settings", null, outlet);

        // 2. Printer settings
        ContentValues printer = new ContentValues();
        printer.put("id", 1);
        printer.put("mode", "none");
        printer.put("network_host", "");
        printer.put("network_port", 9100);
        printer.put("bluetooth_address", "");
        printer.put("bluetooth_name", "");
        printer.put("auto_print", 1);
        printer.put("open_cash_drawer", 0);
        printer.put("auto_print_kot", 0);
        printer.put("updated_at", now);
        db.insert("printer_settings", null, printer);

        // 3. Three stations (food, beverage, dessert)
        insertStation(db, "food", "Food Kitchen", 1, "Main hot/cold kitchen");
        insertStation(db, "beverage", "Beverage Bar", 2, "Coffee, tea, smoothies");
        insertStation(db, "dessert", "Dessert & Bakery", 3, "Pastries and desserts");

        // 4. Default PIN users (salted SHA-256 hashes)
        insertStaff(db, "staff_owner", "Owner", "owner", "1234", now);
        insertStaff(db, "staff_manager", "Manager", "manager", "2345", now);
        insertStaff(db, "staff_cashier", "Counter Cashier", "cashier", "0000", now);

        // 5. Categories
        insertCategory(db, "cat_food", "Food", "food", 1);
        insertCategory(db, "cat_bev", "Beverages", "beverage", 2);
        insertCategory(db, "cat_dessert", "Desserts", "dessert", 3);

        // 6. Seed menu items & modifiers reused from src/lib/cafe/menu-store.ts
        insertMenuItem(db, "item_earth_bowl", "cat_food", "AM:PM Earth Bowl",
                "Warm red quinoa, charred broccolini, sweet potato, edamame", 38000L, "food");
        insertModifier(db, "mod_eb_1", "item_earth_bowl", "Add Hass Avocado", 8000L);
        insertModifier(db, "mod_eb_2", "item_earth_bowl", "Extra Broccolini", 6000L);
        insertModifier(db, "mod_eb_3", "item_earth_bowl", "Dressing on Side", 0L);

        insertMenuItem(db, "item_tartine", "cat_food", "Artisan Sourdough Tartine",
                "House fermented sourdough, crushed avocado, hemp seeds", 34000L, "food");
        insertModifier(db, "mod_ast_1", "item_tartine", "Extra Sourdough Slice", 5000L);
        insertModifier(db, "mod_ast_2", "item_tartine", "Extra Chili Oil", 0L);

        insertMenuItem(db, "item_matcha", "cat_bev", "Ceremonial Uji Matcha Latte",
                "Japanese ceremonial matcha with oat milk and wild honey", 26000L, "beverage");
        insertModifier(db, "mod_uml_1", "item_matcha", "Oat Milk Substitution", 4000L);
        insertModifier(db, "mod_uml_2", "item_matcha", "Extra Matcha Shot", 6000L);
        insertModifier(db, "mod_uml_3", "item_matcha", "Unsweetened", 0L);

        insertMenuItem(db, "item_elixir", "cat_bev", "Golden Turmeric Elixir",
                "Lakadong turmeric, ashwagandha, black pepper, coconut milk", 22000L, "beverage");
        insertModifier(db, "mod_gta_1", "item_elixir", "Add Ashwagandha Boost", 3000L);
        insertModifier(db, "mod_gta_2", "item_elixir", "Substitute Almond Milk", 4000L);

        insertMenuItem(db, "item_mousse", "cat_dessert", "Raw Cacao Silk Mousse",
                "Single origin Indian cacao, avocado, date nectar, hazelnut", 28000L, "dessert");
        insertModifier(db, "mod_rcm_1", "item_mousse", "Extra Toasted Hazelnuts", 4000L);
        insertModifier(db, "mod_rcm_2", "item_mousse", "Extra Cacao Nibs", 3000L);

        insertMenuItem(db, "item_chia", "cat_dessert", "Cardamom Rose Chia Pudding",
                "Coconut chia seeds, pistachio, rose jam, berries", 24000L, "dessert");
        insertModifier(db, "mod_crp_1", "item_chia", "Extra Berries", 5000L);
        insertModifier(db, "mod_crp_2", "item_chia", "Pistachio Crunch", 4000L);
    }

    private void insertStation(SQLiteDatabase db, String code, String name, int sortOrder, String note) {
        ContentValues cv = new ContentValues();
        cv.put("code", code);
        cv.put("name", name);
        cv.put("is_active", 1);
        cv.put("printer_note", note);
        cv.put("sort_order", sortOrder);
        db.insert("stations", null, cv);
    }

    private void insertStaff(SQLiteDatabase db, String id, String name, String role, String rawPin, String now) {
        ContentValues cv = new ContentValues();
        cv.put("id", id);
        cv.put("name", name);
        cv.put("role", role);
        cv.put("pin_hash", PinHasher.hashPin(rawPin));
        cv.put("is_active", 1);
        cv.put("created_at", now);
        db.insert("staff_users", null, cv);
    }

    private void insertCategory(SQLiteDatabase db, String id, String name, String station, int sortOrder) {
        ContentValues cv = new ContentValues();
        cv.put("id", id);
        cv.put("name", name);
        cv.put("default_station", station);
        cv.put("sort_order", sortOrder);
        cv.put("is_active", 1);
        db.insert("menu_categories", null, cv);
    }

    private void insertMenuItem(SQLiteDatabase db, String id, String categoryId, String name,
                                String desc, long pricePaise, String station) {
        ContentValues cv = new ContentValues();
        cv.put("id", id);
        cv.put("category_id", categoryId);
        cv.put("name", name);
        cv.put("description", desc);
        cv.put("price_paise", pricePaise);
        cv.put("station", station);
        cv.putNull("gst_rate_bps");
        cv.put("is_available", 1);
        cv.put("is_active", 1);
        db.insert("menu_items", null, cv);
    }

    private void insertModifier(SQLiteDatabase db, String id, String menuItemId, String name, long pricePaise) {
        ContentValues cv = new ContentValues();
        cv.put("id", id != null ? id : UUID.randomUUID().toString());
        cv.put("menu_item_id", menuItemId);
        cv.put("name", name);
        cv.put("price_paise", pricePaise);
        cv.put("is_available", 1);
        db.insert("menu_modifiers", null, cv);
    }
}
