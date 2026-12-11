# Milestone 1 Decisions (`DECISIONS.md`)

This document records the defaults and architectural choices made for Milestone 1 of the offline Android POS (`android-pos/`).

## 1. Existing Repo Audit & Reuse
- Checked the workspace (`/Users/ananyapandey/Documents/Pune Cafe`) and host filesystem; no separate `restaurant-pos` repository exists on disk. The existing repository is the Next.js/Supabase cafe app (`pune-cafe`).
- Kept all existing Next.js files untouched and reused the usable domain conventions and seed data inside the new standalone Android project (`android-pos/`):
  - **Pricing & GST math** from `src/lib/cafe/pricing-tax-engine.ts` (integer paise, 5% default GST split 2.5% CGST + 2.5% SGST, half-up rounding, optional service charge).
  - **Invoice numbering format** from `src/lib/cafe/document-counter.ts` (Indian FY `YY-YY` + `<SERIES>/<FY>/<SEQ>` <= 16 chars per GST Rule 46(b)).
  - **58mm ASCII-safe ESC/POS receipt rules** from `src/lib/hardware/escpos.ts` (32 columns, `Rs.` currency prefix, diacritic stripping, `ESC @`, `GS V B 0`, `ESC p 0 25 250`).
  - **Initial cafe menu & modifiers** from `src/lib/cafe/menu-store.ts` (6 items across the 3 stations with priced modifiers).

## 2. Android APK & Counter Tablet Hub Architecture
- **Pure Android SDK (Java 17) + Bundled Static UI (`assets/www/`) + Local SQLite (`SQLiteOpenHelper`, WAL mode, foreign keys enabled).**
  - Zero external runtime dependencies and zero network/CDN calls at runtime (APK size ~88 KB).
  - `PosHubService` runs as an Android Foreground Service (`foregroundServiceType="dataSync"`, `START_STICKY`) hosting an embedded multithreaded HTTP/1.1 server on `0.0.0.0:8765`.
  - `MainActivity` launches `PosHubService` and renders `http://127.0.0.1:8765/` inside a full-screen `WebView`. Because the hub already binds `0.0.0.0:8765`, later milestones (KDS / secondary tablets on local Wi-Fi) can connect to the same counter hub without re-architecting.
- **Min/Target SDK:** `minSdk 26` (Android 8.0) / `targetSdk 34` (Android 14).

## 3. Roles & PIN Authentication
- **Roles:** `owner`, `manager`, `cashier`.
  - `owner` and `manager`: full access to Counter POS, Invoices, and Setup screens (API-enforced with HTTP 403 for cashiers).
  - `cashier`: Counter POS, Invoice history/reprinting, and 86 availability toggles.
- **Default seeded PINs** (stored as salted SHA-256 hashes in SQLite `staff_users`, editable in **Setup > Staff & PINs**):
  - Owner: `1234`
  - Manager: `2345`
  - Counter Cashier: `0000`
- **Session tokens:** In-memory random 24-byte hex tokens sent via `X-POS-Token` header; cleared on Lock/Logout or hub restart.

## 4. Money, Discounts & GST Rules
- **Integer paise everywhere:** All prices, modifier deltas, discounts, subtotals, taxes, cash tendered, and change are stored and calculated strictly as 64-bit integer `long` paise (`1 INR = 100 paise`). Rates use integer basis points (`500` bps = `5.00%`).
- **Rounding:** Exact integer half-up division `(numerator + denominator / 2) / denominator`.
- **Tax-exclusive pricing default:** Menu prices are exclusive of GST, with outlet default `5.0%` (`2.5% CGST + 2.5% SGST`), editable in **Setup > Outlet & GST** (`0%`, `5%`, `12%`, `18%`, or custom) plus optional per-item GST rate override.
- **Discounts:** Supported as Percentage (`%`) or Flat (`Rs.`), applied pre-tax per Indian CGST Section 15(3)(a). A non-empty **discount reason is mandatory** (enforced in both UI and `TaxEngine`/API) whenever `discountPaise > 0`. All logged-in POS operators can apply counter discounts with a recorded reason and operator attribution.
- **Service charge:** Disabled (`0%`) by default; can be enabled in Outlet & GST settings.
- **Payments:** `CASH`, `CARD`, and `UPI` are marked manually at checkout (no online gateway calls), with optional cash tendered/change calculation for Cash and optional last-4/UTR reference for Card/UPI.

## 5. Gapless GST Invoice Numbering (<= 16 Characters)
- **Format:** `<SERIES>/<FY>/<SEQ>`, where:
  - `<SERIES>` is 1–4 uppercase alphanumeric characters (default `AM`).
  - `<FY>` is the Indian Financial Year `YY-YY` in `Asia/Kolkata` (IST), rolling over on April 1 (e.g., `26-27`).
  - `<SEQ>` is 1-based, zero-padded to at least 4 digits (`0001`), expanding cleanly (`10000`, etc.) while strictly rejecting any number exceeding 16 characters.
- **Gapless guarantee:** Sequence increments occur inside the exact same atomic SQLite `BEGIN IMMEDIATE` write transaction (`beginTransaction()`) that persists `orders` and `order_items`. Draft carts never allocate invoice numbers, and any validation/write failure rolls back the counter cleanly.

## 6. Three Stations & Menu Structure
- Three fixed station codes seeded in SQLite `stations`: `food`, `beverage`, `dessert` (display names, prep notes, and active flags editable in **Setup > Stations**).
- Categories and Menu Items map to one of the three stations; items support unlimited priced or free modifiers (`menu_modifiers`) and instant 86 availability toggling.

## 7. 58mm Receipt Printing (Network & Bluetooth, ASCII-Safe)
- **Width & Sanitization:** Fixed 32-column layout (`58mm` thermal paper). Diacritics are stripped, `₹` is normalized to `Rs. `, and all output bytes are strictly printable US-ASCII (`0x20..0x7E` + `\n`) wrapped in `ESC @` init, feed, `GS V B 0` partial cut, and optional `ESC p 0 25 250` cash drawer pulse.
- **Transports:**
  - **Network:** Raw TCP socket to `<IP>:<port>` (default `9100`, 5s timeout).
  - **Bluetooth:** Android Classic SPP RFCOMM (`00001101-0000-1000-8000-00805F9B34FB`) with channel-1 fallback and paired-device selector in **Setup > 58mm Printer**.
  - **Preview Only (`none`):** Default until a physical printer is configured; orders always save and show the exact 32-column ASCII receipt with 1-tap Reprint.

## 8. Milestone 2 Live-Billing Additions (`1.1.0-m2`, SQLite `DB_VERSION = 2`)
- **Voids, Refunds & GST Credit Notes:** Manager/Owner PIN gated (supports Cashier override PIN without logging out). Original invoices are never deleted or renumbered; each void/refund atomically allocates a sequential GST Credit Note (`CN/<FY>/<SEQ>`, or `CR` if the outlet series is `CN`, <= 16 chars), marks the order `VOIDED`/`REFUNDED`, prints a 58mm Credit Note slip, and cancels pending KOTs.
- **Open Table Tabs & Split Payments:** Tables can hold running tabs (`open_tabs`, `open_tab_items`), add rounds over time, fire incremental station KOTs only for unsent items, print 58mm Provisional Bills (`NOT A TAX INVOICE`, zero sequence consumed), and settle with single or multi-tender split payments (`order_payments`, validated by `PaymentSplitter` in exact integer paise).
- **Kitchen KOT Printing & Local-Wi-Fi KDS:** Station-grouped KOTs (`food`, `beverage`, `dessert`) generate automatically on counter orders and tab rounds, with optional 58mm auto-printing (`auto_print_kot` in Setup > Printer) and a dedicated standalone dark-mode KDS screen at `http://<hub-ip>:8765/kds` (plus embedded KDS tab) with live polling, elapsed timers, and Web Audio chime.
- **Shifts, Z-Report, GST CSV Export & Local SQLite Backup/Restore:** Tracks shift opening float, petty cash in/out, expected vs. counted cash variance, and 58mm Z-Reports. Exports RFC 4180 GST Sales + Credit Note CSVs and full WAL-checkpointed `.db` backups via native Android `MediaStore.Downloads` + Share Sheet (`MainActivity.AndroidPosBridge`), plus Owner-only validated `.db` restore.
