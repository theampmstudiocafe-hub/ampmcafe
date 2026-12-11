package com.ampmcafe.pos.hub;

import android.util.Base64;

import com.ampmcafe.pos.data.PosLiveBillingRepository;
import com.ampmcafe.pos.data.PosRepository;
import com.ampmcafe.pos.domain.EscPosReceiptRenderer;
import com.ampmcafe.pos.domain.InvoiceNumbering;
import com.ampmcafe.pos.hardware.PrinterManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/**
 * REST JSON API router for the Offline POS Hub Service.
 * Enforces PIN session authentication and owner/manager role gates for Setup, Voids/Refunds, and Backup/Restore.
 */
public final class PosApiRouter implements LocalHttpServer.ApiHandler {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("dd/MM/yy hh:mm a", Locale.US);
    private static final DateTimeFormatter FILE_TS_FMT = DateTimeFormatter.ofPattern("yyyyMMdd-HHmm", Locale.US);
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, PosRepository.StaffSessionUser> sessions = new ConcurrentHashMap<>();

    private final PosRepository repo;
    private final PosLiveBillingRepository liveRepo;
    private final PrinterManager printerManager;
    private final Supplier<String> hubAddressSupplier;
    private final int hubPort;

    public PosApiRouter(
            PosRepository repo,
            PosLiveBillingRepository liveRepo,
            PrinterManager printerManager,
            Supplier<String> hubAddressSupplier,
            int hubPort
    ) {
        this.repo = repo;
        this.liveRepo = liveRepo;
        this.printerManager = printerManager;
        this.hubAddressSupplier = hubAddressSupplier;
        this.hubPort = hubPort;
    }

    @Override
    public LocalHttpServer.HttpResponse handle(LocalHttpServer.HttpRequest req) {
        try {
            String method = req.method;
            String path = req.path;

            // Public health & login endpoints
            if ("GET".equals(method) && "/api/health".equals(path)) {
                String lanIp = hubAddressSupplier.get();
                JSONObject o = new JSONObject();
                o.put("ok", true);
                o.put("service", "offline-pos-hub");
                o.put("milestone", "M2");
                o.put("port", hubPort);
                o.put("lanAddress", lanIp);
                o.put("kdsUrl", "http://" + lanIp + ":" + hubPort + "/kds");
                return LocalHttpServer.HttpResponse.json(200, o.toString());
            }

            if ("POST".equals(method) && "/api/auth/login".equals(path)) {
                JSONObject body = parseBody(req.body);
                String pin = body.optString("pin", "").trim();
                PosRepository.StaffSessionUser user = repo.authenticateByPin(pin);
                if (user == null) {
                    return errorJson(401, "Invalid PIN. Try Owner 1234, Manager 2345, or Cashier 0000.");
                }
                String token = generateToken();
                sessions.put(token, user);
                JSONObject res = new JSONObject();
                res.put("token", token);
                res.put("user", user.toJson());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && "/api/auth/logout".equals(path)) {
                String token = req.header("x-pos-token");
                if (token != null) sessions.remove(token);
                return LocalHttpServer.HttpResponse.json(200, "{\"ok\":true}");
            }

            // Require valid session for all other /api/* routes
            PosRepository.StaffSessionUser user = resolveSession(req);
            if (user == null) {
                return errorJson(401, "PIN login required");
            }

            if ("GET".equals(method) && "/api/auth/me".equals(path)) {
                JSONObject res = new JSONObject();
                res.put("user", user.toJson());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("GET".equals(method) && "/api/bootstrap".equals(path)) {
                String lanIp = hubAddressSupplier.get();
                JSONObject res = new JSONObject();
                res.put("user", user.toJson());
                res.put("outlet", repo.getOutletSettings());
                res.put("printer", repo.getPrinterConfig().toJson());
                res.put("menu", repo.getFullMenu());
                res.put("openTabs", liveRepo.listOpenTabs());
                res.put("currentShift", liveRepo.getCurrentShiftSummary());
                res.put("hubLanAddress", lanIp);
                res.put("hubPort", hubPort);
                res.put("kdsUrl", "http://" + lanIp + ":" + hubPort + "/kds");
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            // ---- Outlet & GST Settings ----
            if ("GET".equals(method) && "/api/setup/outlet".equals(path)) {
                return LocalHttpServer.HttpResponse.json(200, repo.getOutletSettings().toString());
            }
            if ("PUT".equals(method) && "/api/setup/outlet".equals(path)) {
                requireManagerOrOwner(user);
                JSONObject updated = repo.updateOutletSettings(parseBody(req.body));
                return LocalHttpServer.HttpResponse.json(200, updated.toString());
            }

            // ---- Stations ----
            if ("GET".equals(method) && "/api/setup/stations".equals(path)) {
                JSONObject res = new JSONObject();
                res.put("stations", repo.listStations());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }
            if ("PUT".equals(method) && path.startsWith("/api/setup/stations/")) {
                requireManagerOrOwner(user);
                String code = path.substring("/api/setup/stations/".length());
                JSONObject updated = repo.updateStation(code, parseBody(req.body));
                return LocalHttpServer.HttpResponse.json(200, updated.toString());
            }

            // ---- Staff & PINs ----
            if ("GET".equals(method) && "/api/setup/staff".equals(path)) {
                requireManagerOrOwner(user);
                JSONObject res = new JSONObject();
                res.put("staff", repo.listStaffPublic());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }
            if ("POST".equals(method) && "/api/setup/staff".equals(path)) {
                requireManagerOrOwner(user);
                JSONObject saved = repo.upsertStaff(parseBody(req.body));
                return LocalHttpServer.HttpResponse.json(200, saved.toString());
            }

            // ---- Printer Settings & Test Print ----
            if ("GET".equals(method) && "/api/setup/printer".equals(path)) {
                return LocalHttpServer.HttpResponse.json(200, repo.getPrinterConfig().toJson().toString());
            }
            if ("PUT".equals(method) && "/api/setup/printer".equals(path)) {
                requireManagerOrOwner(user);
                PosRepository.PrinterConfig saved = repo.updatePrinterConfig(parseBody(req.body));
                return LocalHttpServer.HttpResponse.json(200, saved.toJson().toString());
            }
            if ("GET".equals(method) && "/api/setup/printer/bluetooth-devices".equals(path)) {
                return LocalHttpServer.HttpResponse.json(200, printerManager.listPairedBluetoothDevices().toString());
            }
            if ("POST".equals(method) && "/api/setup/printer/test".equals(path)) {
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                JSONObject outlet = repo.getOutletSettings();
                String targetLabel = "none".equals(cfg.mode)
                        ? "PREVIEW"
                        : ("network".equals(cfg.mode)
                        ? (cfg.networkHost + ":" + cfg.networkPort)
                        : (cfg.bluetoothName.isEmpty() ? cfg.bluetoothAddress : cfg.bluetoothName));
                String ts = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE).format(TIME_FMT);
                String slip = EscPosReceiptRenderer.renderTestSlipAscii(
                        outlet.optString("outletName", "OFFLINE POS"),
                        targetLabel,
                        ts,
                        cfg.openCashDrawer
                );
                PrinterManager.PrintResult pr = printerManager.printAsciiReceipt(cfg, slip);
                JSONObject res = new JSONObject();
                res.put("printResult", pr.toJson());
                res.put("testSlipAscii", slip);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            // ---- Menu: Categories, Items, Modifiers ----
            if ("GET".equals(method) && "/api/menu".equals(path)) {
                return LocalHttpServer.HttpResponse.json(200, repo.getFullMenu().toString());
            }
            if ("POST".equals(method) && "/api/menu/categories".equals(path)) {
                requireManagerOrOwner(user);
                JSONObject saved = repo.upsertCategory(parseBody(req.body));
                return LocalHttpServer.HttpResponse.json(200, saved.toString());
            }
            if ("DELETE".equals(method) && path.startsWith("/api/menu/categories/")) {
                requireManagerOrOwner(user);
                String id = path.substring("/api/menu/categories/".length());
                repo.deleteCategory(id);
                return LocalHttpServer.HttpResponse.json(200, "{\"ok\":true}");
            }
            if ("POST".equals(method) && "/api/menu/items".equals(path)) {
                requireManagerOrOwner(user);
                JSONObject saved = repo.upsertMenuItem(parseBody(req.body));
                return LocalHttpServer.HttpResponse.json(200, saved.toString());
            }
            if ("DELETE".equals(method) && path.startsWith("/api/menu/items/")) {
                requireManagerOrOwner(user);
                String id = path.substring("/api/menu/items/".length());
                repo.deleteMenuItem(id);
                return LocalHttpServer.HttpResponse.json(200, "{\"ok\":true}");
            }
            if ("POST".equals(method) && path.startsWith("/api/menu/items/") && path.endsWith("/toggle-availability")) {
                String id = path.substring("/api/menu/items/".length(), path.length() - "/toggle-availability".length());
                boolean avail = repo.toggleMenuItemAvailability(id);
                JSONObject res = new JSONObject();
                res.put("id", id);
                res.put("isAvailable", avail);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            // ---- Orders & Printing ----
            if ("GET".equals(method) && "/api/orders".equals(path)) {
                int limit = 50;
                if (req.query.containsKey("limit")) {
                    try {
                        limit = Integer.parseInt(req.query.get("limit"));
                    } catch (NumberFormatException ignored) {}
                }
                JSONArray orders = repo.listRecentOrders(limit);
                JSONObject res = new JSONObject();
                res.put("orders", orders);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && "/api/orders".equals(path)) {
                JSONObject body = parseBody(req.body);
                boolean printNow = body.optBoolean("printNow", true);
                boolean printKot = body.optBoolean("printKot", false);
                JSONObject order = repo.createOrder(body, user);

                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr;
                if (printNow && cfg.autoPrint) {
                    pr = printerManager.printAsciiReceipt(cfg, order.getString("receiptAscii"));
                } else {
                    pr = PrinterManager.PrintResult.skipped("Saved without printing (reprint anytime)");
                }

                JSONArray kotPrintResults = maybePrintKots(cfg, order.optJSONArray("kots"), printKot);

                JSONObject res = new JSONObject();
                res.put("order", order);
                res.put("printResult", pr.toJson());
                res.put("kotPrintResults", kotPrintResults);
                return LocalHttpServer.HttpResponse.json(201, res.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/orders/") && path.endsWith("/print")) {
                String orderId = path.substring("/api/orders/".length(), path.length() - "/print".length());
                JSONObject order = repo.getOrderById(orderId);
                if (order == null) {
                    return errorJson(404, "Order not found");
                }
                String receiptAscii = "================================\n"
                        + "       *** REPRINT COPY ***\n"
                        + "================================\n"
                        + order.getString("receiptAscii");
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr = printerManager.printAsciiSlip(cfg, receiptAscii, false);
                JSONObject res = new JSONObject();
                res.put("orderId", orderId);
                res.put("invoiceNumber", order.getString("invoiceNumber"));
                res.put("printResult", pr.toJson());
                res.put("receiptAscii", receiptAscii);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            // ---- Voids, Refunds & GST Credit Notes (Manager/Owner PIN Gated) ----
            if ("POST".equals(method) && path.startsWith("/api/orders/") && path.endsWith("/void")) {
                String orderId = path.substring("/api/orders/".length(), path.length() - "/void".length());
                JSONObject body = parseBody(req.body);
                PosRepository.StaffSessionUser approver = resolveManagerOrOwnerApprover(user, body);
                String actionType = body.optString("actionType", "VOID");
                String refundMethod = body.optString("refundMethod", "ORIGINAL");
                String reason = body.optString("reason", "");
                boolean printNow = body.optBoolean("printNow", true);

                JSONObject voidRes = repo.voidOrRefundOrder(orderId, actionType, refundMethod, reason, approver);
                JSONObject cn = voidRes.getJSONObject("creditNote");
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                boolean kickDrawer = cfg.openCashDrawer && "CASH".equalsIgnoreCase(cn.optString("refundMethod", ""));
                PrinterManager.PrintResult pr = (printNow && cfg.autoPrint)
                        ? printerManager.printAsciiSlip(cfg, cn.getString("receiptAscii"), kickDrawer)
                        : PrinterManager.PrintResult.skipped("Credit note saved (print anytime)");

                voidRes.put("printResult", pr.toJson());
                return LocalHttpServer.HttpResponse.json(200, voidRes.toString());
            }

            if ("GET".equals(method) && "/api/credit-notes".equals(path)) {
                int limit = parseIntQuery(req, "limit", 50);
                JSONObject res = new JSONObject();
                res.put("creditNotes", repo.listCreditNotes(limit));
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/credit-notes/") && path.endsWith("/print")) {
                String cnId = path.substring("/api/credit-notes/".length(), path.length() - "/print".length());
                JSONObject cn = repo.getCreditNoteById(cnId);
                if (cn == null) return errorJson(404, "Credit note not found");
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr = printerManager.printAsciiSlip(cfg, cn.getString("receiptAscii"), false);
                JSONObject res = new JSONObject();
                res.put("creditNote", cn);
                res.put("printResult", pr.toJson());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            // ---- Open Table Tabs ----
            if ("GET".equals(method) && "/api/tabs".equals(path)) {
                JSONObject res = new JSONObject();
                res.put("tabs", liveRepo.listOpenTabs());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && "/api/tabs".equals(path)) {
                JSONObject body = parseBody(req.body);
                boolean printKot = body.optBoolean("printKot", false);
                JSONObject created = liveRepo.createTab(body, user);
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                created.put("kotPrintResults", maybePrintKots(cfg, created.optJSONArray("kots"), printKot));
                return LocalHttpServer.HttpResponse.json(201, created.toString());
            }

            if ("GET".equals(method) && path.startsWith("/api/tabs/") && !path.substring("/api/tabs/".length()).contains("/")) {
                String tabId = path.substring("/api/tabs/".length());
                JSONObject tab = liveRepo.getTabById(tabId);
                if (tab == null) return errorJson(404, "Tab not found");
                JSONObject res = new JSONObject();
                res.put("tab", tab);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("PUT".equals(method) && path.startsWith("/api/tabs/") && !path.substring("/api/tabs/".length()).contains("/")) {
                String tabId = path.substring("/api/tabs/".length());
                JSONObject tab = liveRepo.updateTab(tabId, parseBody(req.body));
                JSONObject res = new JSONObject();
                res.put("tab", tab);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/tabs/") && path.endsWith("/items")) {
                String tabId = path.substring("/api/tabs/".length(), path.length() - "/items".length());
                JSONObject body = parseBody(req.body);
                boolean printKot = body.optBoolean("printKot", false);
                JSONObject updated = liveRepo.addTabItems(tabId, body, user);
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                updated.put("kotPrintResults", maybePrintKots(cfg, updated.optJSONArray("kots"), printKot));
                return LocalHttpServer.HttpResponse.json(200, updated.toString());
            }

            if ("DELETE".equals(method) && path.startsWith("/api/tabs/") && path.contains("/items/")) {
                String tail = path.substring("/api/tabs/".length());
                int idx = tail.indexOf("/items/");
                String tabId = tail.substring(0, idx);
                String itemId = tail.substring(idx + "/items/".length());
                boolean isMgr = isManagerOrOwner(user);
                if (!isMgr && req.query.containsKey("managerPin")) {
                    PosRepository.StaffSessionUser mgr = repo.authenticateByPin(req.query.get("managerPin"));
                    isMgr = mgr != null && isManagerOrOwner(mgr);
                }
                JSONObject tab = liveRepo.removeTabItem(tabId, itemId, isMgr);
                JSONObject res = new JSONObject();
                res.put("tab", tab);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/tabs/") && path.endsWith("/kot")) {
                String tabId = path.substring("/api/tabs/".length(), path.length() - "/kot".length());
                JSONObject body = parseBody(req.body);
                boolean printKot = body.optBoolean("printKot", true);
                JSONObject kotRes = liveRepo.fireTabKot(tabId, user);
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                kotRes.put("kotPrintResults", maybePrintKots(cfg, kotRes.optJSONArray("kots"), printKot));
                return LocalHttpServer.HttpResponse.json(200, kotRes.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/tabs/") && path.endsWith("/provisional-bill")) {
                String tabId = path.substring("/api/tabs/".length(), path.length() - "/provisional-bill".length());
                JSONObject body = parseBody(req.body);
                boolean printNow = body.optBoolean("printNow", true);
                JSONObject prov = liveRepo.renderTabProvisionalBill(tabId, user);
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr = printNow
                        ? printerManager.printAsciiSlip(cfg, prov.getString("provisionalAscii"), false)
                        : PrinterManager.PrintResult.skipped("Provisional bill preview ready");
                prov.put("printResult", pr.toJson());
                return LocalHttpServer.HttpResponse.json(200, prov.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/tabs/") && path.endsWith("/settle")) {
                String tabId = path.substring("/api/tabs/".length(), path.length() - "/settle".length());
                JSONObject body = parseBody(req.body);
                boolean printNow = body.optBoolean("printNow", true);
                boolean printKot = body.optBoolean("printKot", false);
                JSONObject order = liveRepo.settleTab(tabId, body, user);
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr = (printNow && cfg.autoPrint)
                        ? printerManager.printAsciiReceipt(cfg, order.getString("receiptAscii"))
                        : PrinterManager.PrintResult.skipped("Settled without printing (reprint anytime)");
                JSONArray kotPrintResults = maybePrintKots(cfg, order.optJSONArray("kots"), printKot);
                JSONObject res = new JSONObject();
                res.put("order", order);
                res.put("printResult", pr.toJson());
                res.put("kotPrintResults", kotPrintResults);
                return LocalHttpServer.HttpResponse.json(201, res.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/tabs/") && path.endsWith("/cancel")) {
                String tabId = path.substring("/api/tabs/".length(), path.length() - "/cancel".length());
                JSONObject body = parseBody(req.body);
                boolean isMgr = isManagerOrOwner(user);
                if (!isMgr && body.has("managerPin")) {
                    PosRepository.StaffSessionUser mgr = repo.authenticateByPin(body.optString("managerPin", ""));
                    isMgr = mgr != null && isManagerOrOwner(mgr);
                }
                liveRepo.cancelTab(tabId, isMgr);
                return LocalHttpServer.HttpResponse.json(200, "{\"ok\":true}");
            }

            // ---- Kitchen KOT & KDS ----
            if ("GET".equals(method) && "/api/kds/tickets".equals(path)) {
                String station = req.query.getOrDefault("station", "all");
                boolean includeServed = "true".equalsIgnoreCase(req.query.get("includeServed"));
                JSONObject res = new JSONObject();
                res.put("tickets", liveRepo.listKotTickets(station, includeServed));
                res.put("stations", repo.listStations());
                res.put("serverTime", ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE).toInstant().toString());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/kds/tickets/") && path.endsWith("/status")) {
                String kotId = path.substring("/api/kds/tickets/".length(), path.length() - "/status".length());
                JSONObject body = parseBody(req.body);
                JSONObject updated = liveRepo.updateKotStatus(kotId, body.optString("status", ""));
                JSONObject res = new JSONObject();
                res.put("ticket", updated);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && path.startsWith("/api/kds/tickets/") && path.endsWith("/print")) {
                String kotId = path.substring("/api/kds/tickets/".length(), path.length() - "/print".length());
                JSONObject kot = liveRepo.getKotById(kotId);
                if (kot == null) return errorJson(404, "KOT ticket not found");
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr = printerManager.printAsciiSlip(cfg, kot.getString("kotAscii"), false);
                JSONObject res = new JSONObject();
                res.put("ticket", kot);
                res.put("printResult", pr.toJson());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            // ---- Shifts & Cash Reconciliation ----
            if ("GET".equals(method) && "/api/shifts/current".equals(path)) {
                return LocalHttpServer.HttpResponse.json(200, liveRepo.getCurrentShiftSummary().toString());
            }

            if ("GET".equals(method) && "/api/shifts".equals(path)) {
                int limit = parseIntQuery(req, "limit", 20);
                JSONObject res = new JSONObject();
                res.put("shifts", liveRepo.listShifts(limit));
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("POST".equals(method) && "/api/shifts/open".equals(path)) {
                JSONObject body = parseBody(req.body);
                long openingCash = body.optLong("openingCashPaise", 0L);
                JSONObject opened = liveRepo.openShift(openingCash, user);
                return LocalHttpServer.HttpResponse.json(201, opened.toString());
            }

            if ("POST".equals(method) && "/api/shifts/movement".equals(path)) {
                JSONObject body = parseBody(req.body);
                String mType = body.optString("movementType", "");
                long amount = body.optLong("amountPaise", 0L);
                String reason = body.optString("reason", "");
                JSONObject updated = liveRepo.recordCashMovement(mType, amount, reason, user);
                return LocalHttpServer.HttpResponse.json(200, updated.toString());
            }

            if ("POST".equals(method) && "/api/shifts/close".equals(path)) {
                JSONObject body = parseBody(req.body);
                long countedCash = body.optLong("countedCashPaise", 0L);
                String closingNotes = body.optString("closingNotes", "");
                boolean printNow = body.optBoolean("printNow", true);
                JSONObject closed = liveRepo.closeShift(countedCash, closingNotes, user);
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr = printNow
                        ? printerManager.printAsciiSlip(cfg, closed.getString("zReportAscii"), false)
                        : PrinterManager.PrintResult.skipped("Shift closed (Z-Report saved)");
                JSONObject res = new JSONObject();
                res.put("shift", closed);
                res.put("printResult", pr.toJson());
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            // ---- Day-End Z-Report, GST CSV Export & Local SQLite Backup/Restore ----
            if ("GET".equals(method) && "/api/reports/summary".equals(path)) {
                String from = req.query.get("from");
                String to = req.query.get("to");
                JSONObject report = liveRepo.buildSalesReport(from, to, user.name);
                return LocalHttpServer.HttpResponse.json(200, report.toString());
            }

            if ("POST".equals(method) && "/api/reports/print-z".equals(path)) {
                JSONObject body = parseBody(req.body);
                String zAscii = body.optString("zReportAscii", "").trim();
                if (zAscii.isEmpty()) {
                    JSONObject report = liveRepo.buildSalesReport(body.optString("from", ""), body.optString("to", ""), user.name);
                    zAscii = report.getString("zReportAscii");
                }
                PosRepository.PrinterConfig cfg = repo.getPrinterConfig();
                PrinterManager.PrintResult pr = printerManager.printAsciiSlip(cfg, zAscii, false);
                JSONObject res = new JSONObject();
                res.put("printResult", pr.toJson());
                res.put("zReportAscii", zAscii);
                return LocalHttpServer.HttpResponse.json(200, res.toString());
            }

            if ("GET".equals(method) && "/api/exports/gst-csv".equals(path)) {
                String from = req.query.get("from");
                String to = req.query.get("to");
                String csv = liveRepo.exportGstCsv(from, to);
                String tag = (from != null && !from.isEmpty()) ? from : ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE).toLocalDate().toString();
                if (to != null && !to.isEmpty() && !to.equals(tag)) tag = tag + "_to_" + to;
                String filename = "gst-register-" + tag + ".csv";
                return LocalHttpServer.HttpResponse.attachment(
                        filename, "text/csv; charset=utf-8", csv.getBytes(StandardCharsets.UTF_8)
                );
            }

            if ("GET".equals(method) && "/api/backup/db".equals(path)) {
                requireManagerOrOwner(user);
                byte[] dbBytes = liveRepo.exportDatabaseBackupBytes();
                String ts = ZonedDateTime.now(InvoiceNumbering.INDIA_ZONE).format(FILE_TS_FMT);
                String filename = "ampm-pos-backup-" + ts + ".db";
                return LocalHttpServer.HttpResponse.attachment(filename, "application/octet-stream", dbBytes);
            }

            if ("POST".equals(method) && "/api/backup/restore".equals(path)) {
                requireOwner(user);
                JSONObject body = parseBody(req.body);
                String b64 = body.optString("base64", "").trim();
                if (b64.isEmpty()) {
                    throw new IllegalArgumentException("Backup file payload (base64) is required");
                }
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                JSONObject result = liveRepo.restoreDatabaseBackupBytes(bytes);
                return LocalHttpServer.HttpResponse.json(200, result.toString());
            }

            return errorJson(404, "Unknown API endpoint: " + method + " " + path);
        } catch (ForbiddenException fe) {
            return errorJson(403, fe.getMessage());
        } catch (IllegalStateException ise) {
            return errorJson(403, ise.getMessage());
        } catch (IllegalArgumentException iae) {
            return errorJson(400, iae.getMessage());
        } catch (Exception e) {
            return errorJson(500, "Server error: " + e.getMessage());
        }
    }

    private JSONArray maybePrintKots(PosRepository.PrinterConfig cfg, JSONArray kots, boolean explicitPrint) throws JSONException {
        JSONArray results = new JSONArray();
        if (kots == null || kots.length() == 0) return results;
        if (!explicitPrint && (cfg == null || !cfg.autoPrintKot)) return results;
        for (int i = 0; i < kots.length(); i++) {
            JSONObject kot = kots.getJSONObject(i);
            PrinterManager.PrintResult pr = printerManager.printAsciiSlip(cfg, kot.getString("kotAscii"), false);
            JSONObject item = new JSONObject();
            item.put("kotId", kot.getString("id"));
            item.put("station", kot.getString("station"));
            item.put("printResult", pr.toJson());
            results.put(item);
        }
        return results;
    }

    private int parseIntQuery(LocalHttpServer.HttpRequest req, String key, int defVal) {
        if (req.query.containsKey(key)) {
            try {
                return Integer.parseInt(req.query.get(key));
            } catch (NumberFormatException ignored) {}
        }
        return defVal;
    }

    private PosRepository.StaffSessionUser resolveSession(LocalHttpServer.HttpRequest req) {
        String token = req.header("x-pos-token");
        if (token == null || token.trim().isEmpty()) {
            token = req.query.get("token");
        }
        if (token == null || token.trim().isEmpty()) return null;
        return sessions.get(token.trim());
    }

    private boolean isManagerOrOwner(PosRepository.StaffSessionUser user) {
        return user != null && ("owner".equals(user.role) || "manager".equals(user.role));
    }

    private PosRepository.StaffSessionUser resolveManagerOrOwnerApprover(
            PosRepository.StaffSessionUser currentUser, JSONObject body
    ) {
        if (isManagerOrOwner(currentUser)) return currentUser;
        String overridePin = body.optString("managerPin", "").trim();
        if (!overridePin.isEmpty()) {
            PosRepository.StaffSessionUser mgr = repo.authenticateByPin(overridePin);
            if (mgr != null && isManagerOrOwner(mgr)) {
                return mgr;
            }
            throw new ForbiddenException("Invalid Manager/Owner override PIN");
        }
        throw new ForbiddenException("Manager or Owner PIN required for voids & refunds");
    }

    private void requireManagerOrOwner(PosRepository.StaffSessionUser user) {
        if (!isManagerOrOwner(user)) {
            throw new ForbiddenException("Manager or Owner PIN required for this action");
        }
    }

    private void requireOwner(PosRepository.StaffSessionUser user) {
        if (user == null || !"owner".equals(user.role)) {
            throw new ForbiddenException("Owner PIN required for database restore");
        }
    }

    private JSONObject parseBody(String raw) throws JSONException {
        if (raw == null || raw.trim().isEmpty()) return new JSONObject();
        return new JSONObject(raw);
    }

    private String generateToken() {
        byte[] bytes = new byte[24];
        secureRandom.nextBytes(bytes);
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }

    private LocalHttpServer.HttpResponse errorJson(int status, String message) {
        try {
            JSONObject o = new JSONObject();
            o.put("error", message == null ? "Error" : message);
            return LocalHttpServer.HttpResponse.json(status, o.toString());
        } catch (JSONException e) {
            return LocalHttpServer.HttpResponse.json(status, "{\"error\":\"Error\"}");
        }
    }

    private static final class ForbiddenException extends RuntimeException {
        ForbiddenException(String message) {
            super(message);
        }
    }
}
