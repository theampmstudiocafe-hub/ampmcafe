# Current State Audit Report — THE AM:PM STUDIO (Pune)

- **Audit Date:** 2026-11-20 (screenshots captured 2026-11-19 / verified 2026-11-20)
- **Repository:** `/Users/ananyapandey/Documents/Pune Cafe`
- **Git Commit:** `7bd84ed` (`fix(auth): add demo account authentication fallback with session cookie support`)
- **Uncommitted Dirty Files Observed (untouched):** `.gitignore`, `src/lib/cafe/kot-router.ts`, `src/lib/cafe/table-service.ts`
- **Live Production Deployment Audited:** `https://brisk-oxygen-uzrqo0b-5vis1lq2n-ampm-cafe-and-studio.vercel.app` (Vercel project `brisk-oxygen-uzrqo0b`, matching build of `7bd84ed`)
- **Mode:** Strictly **READ-ONLY**. Zero application source files were modified.
- **Screenshot Archive:** [`docs/reports/screenshots-2026-11-19/`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/) (125 page×viewport captures + staff-at-home + modal captures)

---

## Executive Summary

1. **Mobile Admin Shell Is Broken (`100% × 100%` Sidebar Takeover):** In [`src/app/(admin)/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/layout.tsx#L79-L81), `<aside>` uses `w-full md:w-64 h-screen sticky top-0`. Below `768px`, the sidebar fills **100% width and 100% viewport height** (`360×640`, `390×844`, `412×915`), pushing `<main>` completely off-screen (`mainTop === viewportHeight`) with no drawer or toggle.
2. **Tablet Navigation Disappears Completely (`640px–1023px`):** In [`src/components/layout/Navbar.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Navbar.tsx#L143-L232), desktop `<nav>` is `hidden lg:flex` (`>=1024px`) while the mobile hamburger is `flex sm:hidden` (`<640px`). At `768×1024`, **both disappear**, leaving tablet users with zero site navigation.
3. **Entire Site Renders in Browser-Default Times New Roman:** [`tailwind.config.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/tailwind.config.ts#L40-L43) defines `font-sans: ["var(--font-geist-sans)", ...]` and `font-serif: ["var(--font-serif)", ...]`, but **neither CSS variable is loaded or defined** anywhere in [`src/app/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/layout.tsx) or [`src/app/globals.css`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/globals.css). In CSS, an undefined custom property invalidates the entire `font-family` declaration, forcing fallback to browser-default Times New Roman everywhere. Combined with 31 inert Tailwind plugin classes (`animate-in`, `fade-in`, `scrollbar-none`, `prose`) and 311 hardcoded hex colors across 3 clashing palettes, this explains the client's UX quality feedback.
4. **Critical Security & Auth Breakdown:**
   - **0 of 19** admin pages verify role; **32 of 32** `/api/admin/*` routes are either completely unauthenticated (18), trust spoofable `x-ampm-role` headers / JSON body roles (10), or have broken auth checks (4).
   - `ampm_session_user` is an **unsigned plain JSON cookie**; `/api/auth/login` allows demo logins with any 4+ character password; **9 quick-login demo pills** are exposed on `/login` in production; **Supabase `service_role` keys are hardcoded** in 4 tracked source/script files; `/api/webhooks/razorpay/cafe` allows **production HMAC bypass** via header `x-ampm-test-webhook: true`.
   - One-URL requirement is unimplemented: logged-in staff visiting `/` see the statically cached (`x-vercel-cache: HIT`, no `Vary: Cookie`) public homepage with zero link to `/admin`.
5. **Phase 3 Is Almost Entirely Process-Memory Stubbed (Not Postgres / Not Razorpay):** Orders (`memoryOrdersMap`), table holds (`memoryTables`), KOTs (`memoryKotsStore`), print jobs (`memoryPrintJobsStore`), 86 availability (`activeMenuStore`), pricing settings, and recipe stock depletion live in volatile Node.js memory. The vertical slice harness (`scripts/test-vertical-slice.mjs`, originally 45 assertions in `27b7b5f`, now 57) passes **57/57 completely offline** inside a network-isolated sandbox. QR tokens are 16-char predictable strings (not 32-byte random), POS terminal invoices (`AMPM-POS1/26-27/0002`, **20 chars**) violate the 16-char GST Rule 46(b) cap, and hosting runs in **Vercel `iad1` (US East) + Supabase `ap-northeast-1` (Tokyo)** instead of Mumbai (`bom1` + `ap-south-1`).

---

## 1. Routing and Layout Map

### 1.1 Route Groups, Shells, and Layouts

| Route Group | Layout File | Shell Wrapped Around Children | Routes Wrapped | Auth Gate in Middleware |
|---|---|---|---|---|
| **Root** | [`src/app/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/layout.tsx) | `<html lang="en"><body className="min-h-screen bg-studio-linen text-studio-slate antialiased">` (no `next/font`, no providers, no `viewport-fit=cover`) | All 35 pages | — |
| **`(public)`** | [`src/app/(public)/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/layout.tsx) | Light cream wrapper (`bg-[#FAF7F2]`) + sticky [`Navbar`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Navbar.tsx) + `<main>` + dark [`Footer`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Footer.tsx) | `/`, `/about`, `/menu`, `/contact`, `/events`, `/trainers`, `/trainers/[slug]`, **`/order/[tableToken]`**, **`/order/status/[orderId]`** | None |
| **`(member)`** | [`src/app/(member)/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(member)/layout.tsx) | **Identical** duplicate of `(public)/layout.tsx`: `bg-[#FAF7F2]` + `Navbar` + `<main>` + `Footer` | `/book`, `/packs`, `/dashboard`, `/community` | `/dashboard` & `/community` require `!authUser` redirect to `/login`; `/book` & `/packs` are public |
| **`(auth)`** | *(none — inherits `RootLayout` directly)* | Bare centered cream card (`bg-[#F9F6F0]`), no `Navbar` or `Footer` | `/login`, `/signup`, `/forgot-password` | None |
| **`(admin)`** | [`src/app/(admin)/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/layout.tsx) (`"use client"`) | `min-h-screen bg-stone-100 flex flex-col md:flex-row` + permanent dark `<aside>` sidebar + `<main className="flex-1 p-6 md:p-10 overflow-y-auto">` + floating [`OfflineSyncTray`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/admin/OfflineSyncTray.tsx) | All 19 `/admin/*` pages: `/admin`, `bookings`, `expenses`, `feedback`, `financials`, `financials/invoices`, `inventory`, `kds`, `members`, `moderation`, `operations`, `packs`, `pos`, `recipes`, `settings`, `staff`, `suppliers`, `tables`, `trials` | Requires `!authUser` ONLY (**NO role check**) |

**Notable Shell Misplacements:**
- **QR Ordering wrapped in Public Shell:** [`/order/[tableToken]`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/order/[tableToken]/page.tsx#L285) and [`/order/status/[orderId]`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/order/status/[orderId]/page.tsx#L79) are dark-mode (`bg-stone-950`) mobile-first café ordering flows trapped inside the light `PublicLayout` (`Navbar` + `Footer`). The public `Navbar` (`sticky top-0 z-50 h-20`) sits on top of the QR page's own dark `sticky top-0 z-30` header, covering it on scroll.
- **POS & KDS trapped in padded Admin `<main>`:** [`/admin/pos`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/pos/page.tsx#L317) declares `h-screen overflow-hidden` inside `AdminLayout`'s `<main className="p-6 md:p-10">`, clipping the bottom checkout CTA even on desktop (`1280×800`). [`/admin/kds`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/kds/page.tsx#L178) renders a dark `bg-stone-950` box inside `AdminLayout`'s light `bg-stone-100 p-6 md:p-10` padding.

### 1.2 Where Navigation and Sidebars Are Defined
- **Public/Member Header & Mobile Drawer:** [`src/components/layout/Navbar.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Navbar.tsx) (290 lines, `"use client"`).
- **Public/Member Footer:** [`src/components/layout/Footer.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Footer.tsx) (150 lines).
- **Admin PMS Sidebar:** Inline inside [`src/app/(admin)/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/layout.tsx#L37-L152) (18 links across 4 sections + 2 bottom links: `Return to Public Website` and `Member Dashboard`).

### 1.3 Exact Root Cause: Why the Sidebar Covers the Full Screen on Mobile

In [`src/app/(admin)/layout.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/layout.tsx#L79-L81):
```tsx
<div className="min-h-screen bg-stone-100 flex flex-col md:flex-row text-stone-900">
  <aside className="w-full md:w-64 bg-stone-900 text-stone-100 flex flex-col justify-between shrink-0 h-screen sticky top-0 overflow-y-auto">
```
Four CSS rules combine catastrophically below Tailwind's `md` (`768px`) breakpoint:
1. Parent container switches to `flex-col` (vertical stack), placing `<aside>` above `<main>`.
2. `<aside>` has **`w-full`** (100% viewport width) instead of being hidden or mounted inside an off-canvas mobile drawer.
3. `<aside>` has unprefixed **`h-screen`** (`height: 100vh`) and **`shrink-0`**, forcing it to consume **100% of viewport height** on phones and pushing `<main>` completely below the fold (`mainTop = 640px / 844px / 915px`).
4. `<aside>` has unprefixed **`sticky top-0`** (instead of `md:sticky md:top-0`), keeping the full-screen dark sidebar pinned over the top of the viewport, with **zero mobile toggle/hamburger state** anywhere in `AdminLayout`.

**Measured Proof (Chrome 157 Headless):**
- `360×640`: `<aside>` = `360×640` (**100% × 100%**), `mainTop = 640px` ([`admin-bookings-360x640.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-bookings-360x640.png))
- `390×844`: `<aside>` = `390×844` (**100% × 100%**), `mainTop = 844px` ([`admin-overview-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-overview-390x844.png))
- `412×915`: `<aside>` = `412×915` (**100% × 100%**), `mainTop = 915px` ([`admin-overview-412x915.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-overview-412x915.png))
- `768×1024`: `<aside>` = `256×1024` (33% width), `mainTop = 0px`
- `1280×800`: `<aside>` = `256×800` (20% width), `mainTop = 0px` ([`admin-overview-1280x800.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-overview-1280x800.png))

---

## 2. Responsive Audit (Real Chrome 157 across 5 Viewports)

Audited **25 routes** (13 public/auth/member + 2 authenticated member + 10 main admin pages) at **`360×640`**, **`390×844`**, **`412×915`**, **`768×1024`**, and **`1280×800`** (125 captures + modal captures saved in [`docs/reports/screenshots-2026-11-19/`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/)).

### 2.1 Viewport Matrix Summary (Key Routes)

| Route | 360×640 | 390×844 | 412×915 | 768×1024 | 1280×800 | Key Evidence / Screenshot |
|---|---|---|---|---|---|---|
| `/` (Home) | `ovfX=0`, `<44px`: 21/27, "BOOK NOW" wraps 2 lines | `ovfX=0`, `<44px`: 21/27 | `ovfX=0`, `<44px`: 23/27 | **NO NAV & NO HAMBURGER** (`nav=NONE`) | Clean 2-col hero; wraps to 2 lines when logged-in staff name shown | [`home-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/home-390x844.png), [`home-768x1024.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/home-768x1024.png), [`staff-at-home-1280x800.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/staff-at-home-1280x800.png) |
| `/about` | `ovfX=0`, `<44px`: 15/24 | `ovfX=0`, `<44px`: 15/24 | `ovfX=0`, `<44px`: 17/24 | **NO NAV** | `ovfX=0` | [`about-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/about-390x844.png) |
| `/menu` | `ovfX=0`, `<44px`: 23/27 | `ovfX=0`, `<44px`: 23/27 | `ovfX=0`, `<44px`: 25/27 | **NO NAV** | `ovfX=0` | [`menu-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/menu-390x844.png) |
| `/trainers` & `/trainers/[slug]` | `ovfX=0`, `<44px`: 15/19 & 15/17 | `ovfX=0`, `<44px`: 15/19 | `ovfX=0`, `<44px`: 17/19 | **NO NAV** | `ovfX=0` | [`trainers-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/trainers-390x844.png) |
| `/events` | `ovfX=0`, `<44px`: 15/18 | `ovfX=0`, `<44px`: 15/18 | `ovfX=0`, `<44px`: 17/18 | **NO NAV** | `ovfX=0` | [`events-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/events-390x844.png) |
| `/contact` | `ovfX=0`, `<44px`: 19/25 | `ovfX=0`, `<44px`: 19/25 | `ovfX=0`, `<44px`: 21/25 | **NO NAV** | `ovfX=0` | [`contact-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/contact-390x844.png) |
| `/order/[tableToken]` | Public cream Navbar covers dark sticky header; `<44px`: 15/17 | Same | Same | **NO NAV** + dark strip in cream page | Dark narrow/wide clash with public shell | [`qr-order-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/qr-order-390x844.png) |
| `/order/status/[orderId]` | `<44px`: 19/22, 2 unlabeled icon btns | Same | Same | **NO NAV** + dark `max-w-md` strip in cream layout | Same | [`order-status-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/order-status-390x844.png) |
| `/book` & `/packs` | `<44px`: 16/18 | `<44px`: 16/18 | `<44px`: 18/18 | **NO NAV** | `ovfX=0` | [`book-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/book-390x844.png), [`packs-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/packs-390x844.png) |
| `/login` & `/signup` | `<44px`: 13/15 & 6/8; demo pills exposed | Same | Same | Same | Centered card | [`login-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/login-390x844.png) |
| `/dashboard` | Demo cookie bounced to `/login` (401 on `/api/booking/user`) | Same | Same | Same | Same | [`dashboard-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/dashboard-390x844.png) |
| **All 10 Admin Pages** (`/admin`, `bookings`, `pos`, `kds`, `financials`, `inventory`, `tables`, `operations`, `members`, `packs`) | **Sidebar 360×640 (100%×100%), `mainTop=640`** | **Sidebar 390×844 (100%×100%), `mainTop=844`** | **Sidebar 412×915 (100%×100%), `mainTop=915`** | Sidebar 256×1024 (33% width) squeezes `<main>` to 512px | Sidebar 256×800; **POS checkout clipped by `h-screen overflow-hidden`** + `Online` pill overlaps right bottom | [`admin-overview-390x844.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-overview-390x844.png), [`admin-pos-1280x800.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-pos-1280x800.png), [`admin-financials-1280x800.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-financials-1280x800.png) |

### 2.2 Detailed Defect Breakdown

1. **Horizontal Scroll / Overflow:**
   - **Document level (`documentElement.scrollWidth > innerWidth`):** `0` of 125 page-viewport combinations overflowed the root document.
   - **Inner element clipping/overflow:**
     - Data tables overflow their `310px–340px` mobile containers by **2.1×–2.8×** (see §2.2.5 below).
     - Unprefixed multi-column grids crush content on `<400px` screens: [`admin/financials/page.tsx:295`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/financials/page.tsx#L295) (`grid-cols-4`), [`admin/recipes/page.tsx:570`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/recipes/page.tsx#L570) (`grid-cols-5` inside modal), and 14+ unprefixed `grid-cols-2`/`grid-cols-3` modal forms across `expenses`, `invoices`, `packs`, `staff`, `suppliers`, `pos`.
     - [`community/page.tsx:367-370`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(member)/community/page.tsx#L367-L370): hover-only action buttons positioned at `-left-24` / `-right-24` clip horizontally and are unreachable on touchscreens.

2. **Tap Targets Under 44×44px (WCAG 2.5.5 / Apple HIG / Material):**
   - **Every single audited page fails heavily** (measured at `390×844`):
     - `/` (Home): **21 / 27** interactive elements `< 44px` — mobile hamburger `40×40px`, `RESERVE SPOT` `268×32px`, `LIVE PHOTOS` / `VIDEO TOUR` tabs `121×32px`, Footer Instagram icon `32×32px`, WhatsApp pill `144×28px`, all footer links `~16px` tall.
     - `/menu`: **23 / 27** `< 44px` — category pills `32px` tall, search input `34px` tall, diet filter pills `< 32px`.
     - `/order/status/[orderId]`: **19 / 22** `< 44px` — icon button `34×34px`, PDF button `66×28px`.
     - `/login`: **13 / 15** `< 44px` — email/password inputs `42px` tall, `Forgot password?` `85×16px`, all 9 demo pills `< 36px` tall.
     - `/admin/*`: **23–48** targets `< 44px` per page — all 20 sidebar links are `366×32px` (`py-2 text-xs`), POS has **48 / 54** targets `< 44px` (discount buttons, tender pills, qty `+`/`-` buttons).

3. **`100vh` / `h-screen` Problems:**
   - **26 occurrences** of `h-screen` / `min-h-screen` across `src/app/` and **0 uses** of `dvh` / `svh` (causing iOS Safari URL-bar clipping).
   - **P0 — [`src/app/(admin)/layout.tsx:81`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/layout.tsx#L81):** `h-screen` on mobile sidebar causes 100% viewport takeover.
   - **P0 — [`src/app/(admin)/admin/pos/page.tsx:317`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/pos/page.tsx#L317):** `h-screen overflow-hidden` nested inside `<main className="p-6 md:p-10">` pushes the POS Checkout button and `Total Gross` off the bottom of the screen even at `1280×800` ([`admin-pos-1280x800.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/admin-pos-1280x800.png)).
   - **Redundant nested `min-h-screen`:** `RootLayout` (`body`), `(public)/layout`, `(member)/layout`, and nearly every individual page (`about`, `menu`, `events`, `contact`, `trainers`, `book`, `packs`, `dashboard`, `community`, `order/*`) all stack `min-h-screen`.

4. **Safe-Area Issues:**
   - **`env(safe-area-inset-*)` count across entire codebase: 0.**
   - `<meta name="viewport">` is Next.js default `width=device-width, initial-scale=1` (missing `viewport-fit=cover`).
   - Fixed bottom bars and drawers risk colliding with the iOS Home Indicator: QR sticky cart bar ([`order/[tableToken]/page.tsx:660`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/order/[tableToken]/page.tsx#L660), `fixed bottom-0`), QR bottom-sheet modals (`L443, L560`), and `OfflineSyncTray` floating pill ([`OfflineSyncTray.tsx:76`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/admin/OfflineSyncTray.tsx#L76), `fixed bottom-4 right-4` — visibly overlaps admin content & POS totals).

5. **Tables on Mobile:**
   - **8 tables wrapped in `overflow-x-auto` (require awkward horizontal panning, zero mobile card views):**
     - Measured at `360×640` / `390×844`: `admin/bookings` (`719px` table inside `310px`/`340px` container), `admin/inventory` (`874px` in `310px`/`340px`), `admin/members` (`844px` in `310px`/`340px`). Also `admin/expenses`, `admin/financials/invoices` (main table), `admin/packs`, `admin/suppliers`, and `(member)/dashboard` credit ledger.
   - **2 tables NOT wrapped in `overflow-x-auto` (clip/overflow horizontally inside detail drawers):**
     - [`src/app/(admin)/admin/financials/invoices/page.tsx:427-428`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/financials/page.tsx) (line-items table wrapped only in `overflow-hidden`).
     - [`src/app/(admin)/admin/recipes/page.tsx:440-441`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/recipes/page.tsx#L440-L441) (BOM ingredients table wrapped only in `overflow-hidden`).

6. **Modals & Drawers Taller Than the Viewport:**
   - **Measured Live at `360×640`:** Opening the mobile `Navbar` drawer ([`modal-mobile-nav-360x640.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/modal-mobile-nav-360x640.png)) expands `<header className="sticky top-0">` to **`889px`** on a `640px` screen (**exceeds viewport by 249px**, with no `max-h` or `overflow-y-auto`!). "Contact Us" sub-links, "Socials", "Sign In", and "Reserve A Spot" are clipped off-screen.
   - **17 modals across public, member, and admin routes have NO `max-h-[90vh] overflow-y-auto`**, risking clipped submit/close buttons on short mobile screens:
     - Public/Member: `events/page.tsx:261`, `book/page.tsx:336`, `dashboard/page.tsx:390`, `community/page.tsx:551,631`.
     - Admin: `bookings/page.tsx:402`, `expenses/page.tsx:274`, `feedback/page.tsx:323`, `financials/invoices/page.tsx:494,670`, `inventory/page.tsx:570`, `kds/page.tsx:424`, `packs/page.tsx:596`, `pos/page.tsx:807`, `suppliers/page.tsx:526,658,793`, `tables/page.tsx:325`.
   - Only 4 modals constrain height properly: `order/[tableToken]/page.tsx:443` (`max-h-[90vh]`), `order/[tableToken]/page.tsx:560` (`max-h-[85vh]`), `recipes/page.tsx:501` (`max-h-[90vh]`), and `kds/page.tsx:458` (`max-h-[85vh]`).

---

## 3. Mobile Performance & Bundle Analysis

### 3.1 Lighthouse Mobile Scores (Live Production Deployment)

Measured via **Google Lighthouse CLI** (`--form-factor=mobile`, Moto G4 + Slow 4G throttling, Chrome 157 headless) against `https://brisk-oxygen-uzrqo0b-5vis1lq2n-ampm-cafe-and-studio.vercel.app` (admin audited with `ampm_session_user` Owner cookie so Lighthouse loaded `/admin` rather than `/login`):

| Route | Perf | A11y | Best Prac | SEO | FCP | LCP | CLS | TBT | Speed Index | Total Transfer |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/` (Home) | **98** | **84** | 96 | 63 | 1.5 s | 1.5 s | 0 | 40 ms | 3.8 s | 845 KB |
| `/book` (Schedule) | **99** | **83** | 96 | 60 | 0.9 s | 0.9 s | **0.069** | 10 ms | 1.6 s | 150 KB |
| `/menu` (Café Menu) | **80** | **85** | 96 | 63 | 1.0 s | **5.5 s** | 0 | 20 ms | 1.9 s | **1,380 KB** |
| `/order/QR-PUNE-T01-A9F2` | **96** | **84** | 96 | 50 | 1.0 s | 1.7 s | 0 | 50 ms | **4.8 s** | 202 KB |
| `/admin` (Overview) | **100*** | **95** | 96 | 60 | 1.2 s | 1.2 s* | 0 | 0 ms | 1.6 s | 188 KB |

> **Important Measurement Caveats (Why Perf Scores Mask Real Mobile UX Problems):**
> - **`/admin` (`100` / `1.2s`):** Artificially inflated because the full-screen `100% × 100%` prerendered dark sidebar fills the entire mobile viewport; actual dashboard metrics render below the fold via client `fetch()`.
> - **`/book` (`99`) & `/order/[tableToken]` (`96`, Speed Index `4.8s`):** Both paint a static shell/loading spinner immediately (counted as LCP), while actual sessions/menu arrive later via client `fetch()` across Vercel `iad1` → Supabase `ap-northeast-1`, causing **`0.069` CLS** on `/book` (`.grid.grid-cols-1.md:grid-cols-2` shifts on data arrival) and a **`4.8s` Speed Index** on QR ordering.
> - **`/menu` (`80`, `5.5s` LCP, `1,380 KB`):** Slowest route due to raw unoptimized Unsplash `<img>` tags + full-bleed CSS `backgroundImage` hero instead of `next/image` (only 1 of 11 image surfaces across the entire app uses `next/image`).
> - **Accessibility Failures (all 4 public/member routes score 83–85):**
>   1. `button-name`: Mobile hamburger `<button>` ([`Navbar.tsx:226`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Navbar.tsx#L226)) has no `aria-label`.
>   2. `link-name`: Footer Instagram `<a href="https://instagram.com">` ([`Footer.tsx:31`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Footer.tsx#L31)) has no `aria-label`.
>   3. `color-contrast`: 29 failing elements on `/`, 18 on `/book`, 8 on `/admin`, 7 on `/order/[tableToken]`, 2 on `/menu`.
>   4. `heading-order`: Footer jumps directly to `<h4>` ([`Footer.tsx:52,86,115`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Footer.tsx#L52)); `/order/[tableToken]` has zero `<h1>`; admin pages emit two `<h1>` elements (one in sidebar, one in `<main>`).

### 3.2 JS Bundle Size Per Route (`.next/app-build-manifest.json`)

Shared layout overhead (gzipped / raw):
- **Root `/layout`:** `100.7 KB gz` (`342.9 KB raw`, 5 chunks)
- **`(public)/layout` & `(member)/layout` (incl. Root):** `107.4 KB gz` (`360.3 KB raw`, 8 chunks)
- **`(admin)/layout` (incl. Root + `OfflineSyncTray`):** `112.7 KB gz` (`378.4 KB raw`, 8 chunks)

| Route | Page-Only JS (gz / raw) | Total First Load JS (gz / raw) |
|---|---:|---:|
| `/` (`(public)/page`) | 5.2 KB / 18.2 KB | **112.5 KB gz** (378.5 KB) |
| `/about` | 4.6 KB / 13.9 KB | **112.0 KB gz** (374.3 KB) |
| `/menu` | 4.9 KB / 15.8 KB | **112.2 KB gz** (376.2 KB) |
| `/trainers` | 3.6 KB / 10.7 KB | **111.0 KB gz** (371.0 KB) |
| `/trainers/[slug]` | 3.9 KB / 13.0 KB | **111.3 KB gz** (373.3 KB) |
| `/events` | 4.3 KB / 14.4 KB | **111.7 KB gz** (374.7 KB) |
| `/contact` | 4.0 KB / 13.7 KB | **111.4 KB gz** (374.0 KB) |
| `/order/[tableToken]` | **11.0 KB / 34.7 KB** | **118.4 KB gz** (395.0 KB) |
| `/order/status/[orderId]` | 3.1 KB / 8.5 KB | **110.4 KB gz** (368.8 KB) |
| `/book` | 4.2 KB / 14.0 KB | **111.6 KB gz** (374.3 KB) |
| `/packs` | 3.4 KB / 9.4 KB | **110.8 KB gz** (369.7 KB) |
| `/dashboard` | 4.3 KB / 15.5 KB | **111.7 KB gz** (375.9 KB) |
| `/community` | 5.8 KB / 20.4 KB | **113.1 KB gz** (380.7 KB) |
| `/login` / `/signup` / `/forgot-password` | 6.2–7.1 KB / 16.2–20.7 KB | **106.9–107.7 KB gz** (359–364 KB) |
| `/admin` (Overview) | 4.3 KB / 17.1 KB | **117.0 KB gz** (395.5 KB) |
| `/admin/pos` (heaviest route) | **8.8 KB / 31.2 KB** | **121.4 KB gz** (409.6 KB) |
| Other 17 `/admin/*` pages | 2.1–6.7 KB / 5.9–27.7 KB | **114.8–119.4 KB gz** (384–406 KB) |

### 3.3 Admin Code Leakage to Public Visitors
- **Chunk Isolation (`(admin)` vs `(public)`):** Verified across `.next/app-build-manifest.json` and compiled chunk contents — `AdminLayout`, `OfflineSyncTray`, and `offlineSyncManager` (`chunks/1566-*.js`, `app/(admin)/layout-*.js`) are **NOT** shipped to public or member routes.
- **Confirmed Admin Endpoint Leakage in Public Route:** [`src/app/(public)/order/status/[orderId]/page.tsx:24`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/order/status/[orderId]/page.tsx#L24) (compiled into public chunk `page-7093aeb9ee34ffc9.js`) directly calls `fetch("/api/admin/kds?station=all")` from an unauthenticated guest page, exposing internal KDS tickets and kitchen state to any diner.
- **Service Worker Admin Pre-caching Leakage:** [`public/sw.js:3-10,44-72`](file:///Users/ananyapandey/Documents/Pune%20Cafe/public/sw.js#L3-L10) (registered when any user visits an admin page via `offline-sync.ts:475`) pre-caches `/admin`, `/admin/bookings`, `/admin/inventory`, `/admin/expenses`, caches **every `GET /api/*` response** with stale-while-revalidate, and falls back offline HTML requests to cached `/admin`. On a shared reception/studio iPad, a subsequent public visitor or lower-privileged staff member can receive stale cached admin API payloads or the `/admin` shell.

---

## 4. Auth and Roles

### 4.1 How Session & Role Are Read Across Layers

| Layer | File(s) | Exact Behavior | Critical Flaws |
|---|---|---|---|
| **Middleware** | [`src/middleware.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/middleware.ts#L31-L73) (`runtime = 'nodejs'`) | Calls `supabase.auth.getUser()`; if absent/fails, parses `ampm_session_user` cookie via `JSON.parse(decodeURIComponent(...))`. Redirects `/admin*`, `/dashboard*`, `/community*` to `/login` if `!authUser`. | 1. **Zero role check on `/admin*`** — any logged-in `member` passes middleware.<br>2. **Zero protection on `/api/admin/*`**.<br>3. Trusts **unsigned plain JSON** cookie `ampm_session_user` (forging any role bypasses auth when Supabase is unreachable/absent). |
| **Server Helper** | [`src/lib/auth/session.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/auth/session.ts#L113-L175) | `getSessionUser()` reads Supabase Auth + `profiles` + `user_roles`, falling back to unsigned `ampm_session_user` cookie. | 1. Unsigned JSON cookie fallback.<br>2. **Only used by `/api/auth/me`**, NOT by booking/payment/community/admin APIs! |
| **Login & Demo Bypass** | [`src/app/api/auth/login/route.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/auth/login/route.ts#L27-L48) | Checks `DEMO_USERS` **before** rate limiting and Supabase Auth; accepts **any password with `length >= 4`** (`L31`) and sets `ampm_session_user` (`httpOnly`, `sameSite: lax`, `secure` in prod, **unsigned**). | 1. Anyone in production can log in as `owner@ampm.com` with `"1234"` or via the 9 quick-login buttons on [`/login`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(auth)/login/page.tsx#L163-L191).<br>2. **Auth split-brain:** Demo login sets ONLY `ampm_session_user` (no Supabase Auth cookie), so `/api/booking/user`, `/api/booking/book`, `/api/payments/create-order`, and `/api/community/messages` return `401`, causing `/dashboard` to bounce demo users straight back to `/login`. |
| **Admin APIs (32 routes)** | `src/app/api/admin/**/route.ts` | - **18 routes:** zero auth check.<br>- **8 routes:** trust client-spoofable `x-ampm-role` header (`staff` & `refund` default to `"owner"`!).<br>- **2 routes:** trust role/actor in JSON body (`adjust-credits`, `override-refund`).<br>- **4 routes:** broken Supabase check (`dashboard:19` hardcodes `isManagementRole = true`; `moderation`, `packs`, `trials` query non-existent `profiles.role` column → `profile` is always `null` → never blocks members, and `GET` returns `200` fallback data unauthenticated). | **All 32 admin API routes are exposed** to unauthenticated or member callers, including staff salaries (`/api/admin/staff`), P&L (`/api/admin/financials`), member PII (`/api/admin/members`), refunds, credit adjustments, and POS billing. |
| **Client** | [`Navbar.tsx:28-41`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Navbar.tsx#L28-L41), 5 admin pages | Only `Navbar` fetches `/api/auth/me`. **0 of 19** admin pages or `AdminLayout` verify role. Five admin pages (`pos`, `tables`, `invoices`, `members`, `staff`) send hardcoded or UI-dropdown-selected `x-ampm-role` headers. | No global auth context; no Sign Out button anywhere in `Navbar` or `AdminLayout`. |
| **Hardcoded Secrets** | [`table-service.ts:12`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L12), [`kot-router.ts:11`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/kot-router.ts#L11), [`scripts/seed-data.mjs:4`](file:///Users/ananyapandey/Documents/Pune%20Cafe/scripts/seed-data.mjs#L4), [`scripts/test-jwt-rls-harness.mjs:12`](file:///Users/ananyapandey/Documents/Pune%20Cafe/scripts/test-jwt-rls-harness.mjs#L12) | Hardcoded Supabase `service_role` keys (`eyJhbGci...` / `sb_secret_***`, redacted) committed in git history and working tree. | Full Postgres RLS bypass key leaked in repository. Must be rotated immediately. |

### 4.2 What a Logged-In Staff Member Sees at `"/"` Today
Verified live in Chrome with `owner@ampm.com` (`Amrita (Owner)`) session cookie ([`staff-at-home-1280x800.png`](file:///Users/ananyapandey/Documents/Pune%20Cafe/docs/reports/screenshots-2026-11-19/staff-at-home-1280x800.png)):
- `/` renders the **exact same public customer landing page** (zero redirect, zero PMS dashboard, zero role branching).
- `Navbar` displays `Amrita (Owner)` in the top right — which links **only to `/dashboard`** (and because demo sessions fail `/api/booking/user`, clicking it bounces the Owner back to `/login`).
- There is **no link to `/admin` (PMS)** anywhere in `Navbar` or `/`, and no Sign Out control.
- Bonus layout regression: because `Amrita (Owner)` is wider than `Sign In`, the `1280px` desktop header overflows onto 2 lines in 4 places (`THE AM:PM` / `STUDIO`, `CONTACT` / `US`, `Amrita` / `(Owner)`, `BOOK` / `NOW`).

### 4.3 Static & Edge Caching Analysis (Role-Leakage Risk for One-URL Architecture)
Verified from `.next/prerender-manifest.json`, `.vercel/output/functions/index.prerender-config.json`, and live production HTTP headers (`curl -sI https://brisk-oxygen-uzrqo0b-5vis1lq2n-ampm-cafe-and-studio.vercel.app/`):
```http
cache-control: public, max-age=0, must-revalidate
x-nextjs-prerender: 1
x-nextjs-stale-time: 300
x-vercel-cache: HIT
age: 1712269
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
```
- **All 33 static routes** — including `/`, `/about`, `/menu`, `/book`, `/dashboard`, `/community`, **and all 19 `/admin/*` pages** — are statically prerendered (`revalidate: false`, `x-nextjs-prerender: 1`) and served from Vercel's CDN edge (`x-vercel-cache: HIT`, cached for ~20 days) with **NO `Vary: Cookie` header**.
- **Today:** `/` does **not** leak role-specific HTML only because `/` is completely role-agnostic (auth is checked client-side via `GET /api/auth/me`).
- **Risk when implementing "One Main URL":** If `/` is converted to conditionally render the PMS dashboard for logged-in staff without explicitly opting out of static/edge caching (`export const dynamic = "force-dynamic"`, `Cache-Control: private, no-store`, or middleware rewrite to `/admin` before static cache), Vercel's CDN or Next.js router cache (`staleTime: 300`) **will risk caching or leaking role-specific RSC/HTML responses**. Furthermore, `public/sw.js` (stale-while-revalidate on all `GET` requests) **already risks leaking cached staff API data** across sessions on shared studio devices.

---

## 5. Motion, Transitions, and Design Token System

### 5.1 Complete Component & Transition Inventory

| Category | Instances Found | Transition / Motion Behavior | UX / Layout-Shift Issues |
|---|---|---|---|
| **Modals (21 total)** | Public/Member: `events:259`, `order/[tableToken]:441,558`, `book:334`, `dashboard:388`, `community:549,629`. Admin: `bookings:402`, `expenses:273`, `feedback:322`, `invoices:493,669`, `inventory:569`, `kds:423,458`, `packs:595`, `pos:806`, `recipes:500`, `suppliers:525,657,792`, `tables:324` | Most declare `animate-in fade-in zoom-in-95` or `animate-fade-in`. **ALL are no-ops** (see §5.2). Pop in/out instantaneously with 0ms jump. None trap focus, almost none close on `Escape` or backdrop click. | 17 of 21 lack `max-h-[90vh] overflow-y-auto` (overflow viewport on mobile). |
| **Slide Drawers (6 total)** | `Navbar` mobile drawer (`Navbar.tsx:237`), `OfflineSyncTray` (`OfflineSyncTray.tsx:121`), Admin detail drawers (`invoices:384`, `members:268`, `recipes:396`, `staff:276`) | `Navbar` uses broken `animate-in slide-in-from-top-2`; `OfflineSyncTray` uses broken `animate-fade-in`; admin drawers have no transition class at all. | `Navbar` mobile drawer expands sticky header to `889px` on `640px` viewport, pushing page content abruptly and clipping bottom links. |
| **Dropdowns** | Desktop hover menus (`Navbar.tsx:148-184`); native `<select>` in 8 admin pages | Desktop nav uses `onMouseEnter`/`onMouseLeave` + broken `animate-in fade-in slide-in-from-top-1 duration-150`. | Instant pop; inaccessible via keyboard/touch; no click-outside handler. |
| **Toasts / Alerts** | Inline banner divs in `packs`, `dashboard`, `community`, `book`, `order/*`, `feedback`, `invoices`, `inventory`, `moderation`, `suppliers`; **21 native `alert()` / `confirm()` calls** (`kds` ×5, `operations` ×4, `pos` ×5, `tables` ×5, `community` ×1, `order/status` ×1) | Zero toast system; inline banners mount abruptly (pushing page layout downward) without auto-dismiss (except `order/status` 3s timeout). | Native `alert()`/`confirm()` block the browser main thread and feel unpolished on mobile/POS tablets. |
| **Buttons & Cards** | Across all pages | `transition` (210×), `transition-colors` (39×), `transition-all` (37×), `transition-transform` (8×), `hover:-translate-y-0.5`, `active:scale-95`, `group-hover:scale-105 duration-500`, `animate-spin` (30×), `animate-pulse` (7×). | Mostly default 150ms cubic-bezier; mixed arbitrary durations (`150/200/300/500/700ms`). |
| **Layout Shifts (CLS)** | `/book` measured **`CLS = 0.069`** in Lighthouse | Static shell renders heading → async `/api/booking/sessions` inserts date strip & 2-col card grid, shifting content below. | Zero skeleton placeholders matching final card height on `/book`, `/menu`, `/trainers`, `/events`, `/order/[tableToken]`. |

### 5.2 Broken Tailwind Classes (Zero Plugins Installed)
[`tailwind.config.ts:46`](file:///Users/ananyapandey/Documents/Pune%20Cafe/tailwind.config.ts#L46) has `plugins: []` and [`package.json`](file:///Users/ananyapandey/Documents/Pune%20Cafe/package.json) uses Tailwind `3.4.17` with **no** `tailwindcss-animate`, `@tailwindcss/typography`, or `tailwind-scrollbar`. [`src/app/globals.css`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/globals.css) defines zero `@keyframes`. Result — **31 completely inert classes** across the codebase:
- `animate-in` / `fade-in` / `slide-in-from-top-*` / `zoom-in-95` (20 hits)
- `animate-fade-in` (3 hits, e.g. `OfflineSyncTray.tsx:121`)
- `scrollbar-none` (5 hits: `menu`, `order/[tableToken]`, `book`)
- `prose prose-stone` (1 hit: `trainers/[slug]/page.tsx:219`)
- `shadow-xs` (Tailwind v4 class, invalid in v3: `login/page.tsx:184`)

### 5.3 Spacing, Typography, and Color Token System Audit — **AD HOC (Broken)**
- **Color Tokens:** [`tailwind.config.ts:15-38`](file:///Users/ananyapandey/Documents/Pune%20Cafe/tailwind.config.ts#L15-L38) defines `studio-terracotta`, `studio-sage`, `studio-linen`, `studio-slate`, `studio-clay`, yet automated scan of all `.tsx` files shows **`studio-*` tokens are used only 2 times** (both on `<body>` in `src/app/layout.tsx:17`), versus **311 hardcoded hex occurrences across 17 distinct hex codes** (`#C86D51` 86×, `#EAE3D6` 44×, `#657E6B` 42×, `#1E2421` 42×, `#FAF7F2` 23×, `#F9F6F0` 11×, `#FDFBF7` 10×). Pages drift across **3 incompatible visual palettes**:
  1. Warm Terracotta/Sage (`#FAF7F2`/`#F9F6F0`, `#C86D51`, `#657E6B`): Home, Book, Packs, Dashboard, Login/Signup, Navbar/Footer.
  2. Editorial Stone/Amber (`#FDFBF7`, `stone-900`, `amber-500`): About, Menu, Contact, Events, Trainers, Community, Admin.
  3. Dark Stone/Amber (`stone-950`, `amber-500`): QR Order, Order Status, KDS.
- **Typography Tokens:** **Broken globally.** `tailwind.config.ts:41-42` sets `sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"]` and `serif: ["var(--font-serif)", "Georgia", "serif"]`, but neither variable is ever defined → browser falls back to **Times New Roman** on every page (confirmed visually in every screenshot).
- **Spacing Scale:** No spacing tokens or shared layout primitives (e.g., `<Container>`, `<PageHeader>`, `<Modal>`, `<Card>`); every page invents ad-hoc container widths (`max-w-7xl`, `max-w-6xl`, `max-w-5xl`, `max-w-4xl`, `max-w-md`) and paddings (`pt-28`, `py-10`, `py-12`, `p-6 md:p-10`).

---

## 6. Gap vs. Reference Sites

> **Status: UNVERIFIED against client's specific reference URLs.**  
> The prompt contained the placeholder `[PASTE REFERENCE URLS]`, and a search across the entire repository (`HANDOVER.md`, `.env.example`, `src/`, `Screenshot 2026-10-07 at 8.01.30 PM.png`) confirmed **no reference URLs are stored in the project**. Once the client provides the reference URLs, a direct side-by-side comparison should be appended.

### Objective Baseline Gaps Observed (Without Reference URLs)

| Dimension | Current State (Verified) | What Boutique Studio / Café Reference Sites Typically Deliver (Gap) |
|---|---|---|
| **Typography** | Entire UI renders in unstyled **Times New Roman** due to undefined `--font-geist-sans` / `--font-serif` CSS variables. | Purpose-loaded editorial display serif (e.g., Cormorant/Playfair/Fraunces) paired with crisp geometric/humanist sans (e.g., Plus Jakarta Sans/Inter/DM Sans) via `next/font/google`, disciplined type scale. |
| **Layout & Responsive Craft** | Admin sidebar fills 100% of mobile screen; tablet (`768px`) loses all nav; mobile nav drawer clips at `889px`; POS clips checkout even on desktop; 3 clashing palettes (`#F9F6F0`/`#FAF7F2`/`#FDFBF7` + dark QR inside cream shell). | Unified design system tokens, clean collapsible mobile drawer, seamless tablet nav, dedicated chromeless QR ordering layout, responsive card lists instead of 870px horizontal tables. |
| **Spacing & Motion** | 31 broken animation classes (`animate-in` no-op); modals snap in/out; 21 native `alert()`/`confirm()` dialogs; no loading skeletons (`CLS 0.069` on `/book`). | Subtle GPU-composited sheet/modal/drawer transitions (150–250ms ease-out), accessible toast stack, skeleton loaders, zero native browser alerts. |
| **Imagery & Media** | **100% generic Unsplash stock photos** (`10/11` raw `<img>`, `menu` LCP `5.5s` / `1.38 MB`); **0 real videos**; Home "Video Tour" tab is a static photo with a non-clickable decorative Play icon. | Real photography of Koregaon Park shala, teachers, and dishes served via `next/image` (WebP/AVIF, blur placeholder), ambient hero loop / real studio walkthrough video. |
| **Navigation & IA** | Dead `#hash` anchors (0 `id` attributes across all public/member pages); unconsumed query params (`/book?mode=private`, `/book?trainer=...`); placeholder `https://instagram.com` / `https://whatsapp.com`; no Sign Out button; no staff switcher to PMS at `/`. | Working deep links, real social handles/wa.me invites, role-aware unified entry at `/` (customer site for visitors/members, clean PMS shell or instant toggle for logged-in staff). |
| **Booking & Payment Flow** | Horizontal date pill strip (no calendar view); disabled Waitlist button; `checkout.razorpay.com/v1/checkout.js` is **never loaded**; QR ordering hardcodes a test-webhook simulation; demo member login bounces `/dashboard` → `/login`. | Real weekly/monthly interactive schedule, live Razorpay Checkout modal, working waitlist, seamless guest-to-member checkout without login bounce. |

---

## 7. Phase 1 Checklist Verification

| # | Phase 1 Requirement | Status | Proof (Exact File Paths & Behavior) |
|---|---|---|---|
| 1 | **Book Now first** | **DONE** | [`src/components/layout/Navbar.tsx:209-225`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Navbar.tsx#L209-L225) places terracotta `Book Now` (`/book`) prominently on desktop & mobile headers; [`src/app/(public)/page.tsx:108-123`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/page.tsx#L108-L123) places `Book Now • Reserve Mat` and `Claim Free Trial (₹0)` above the fold (note: floating hero card `L154-175` is hardcoded, not live DB). |
| 2 | **Nav: About / Menu / Contact / Socials / Events** | **PARTIAL** | All 5 items exist in [`Navbar.tsx:62-121`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/components/layout/Navbar.tsx#L62-L121), **but**: (a) **disappears completely at `640px–1023px` tablet widths**; (b) `Socials` has `href="#"` and bare `https://instagram.com` / `https://whatsapp.com` placeholders; (c) all 8 `#hash` anchors (`#story`, `#philosophy`, `#space`, `#food`, `#beverage`, `#dessert`, `#announcements`, `#directions`) are dead (0 matching `id`s); (d) `/contact` and `/events` forms only flip local React state with **no backend submission**. |
| 3 | **Videos and photos** | **PARTIAL** | **Photos:** Unsplash stock photos exist across all public pages (no real studio photography; `public/` has zero images; 10/11 surfaces use raw `<img>`). **Videos: MISSING** — zero `<video>`, `<iframe>`, YouTube, or Vimeo embeds anywhere. Home "Video Tour" tab ([`page.tsx:254-273`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/page.tsx#L254-L273)) is a **fake static `<img>`** with a non-interactive `<div>` play button (no `onClick`). |
| 4 | **Trainers with speciality and story** | **DONE** | [`src/app/(public)/trainers/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/trainers/page.tsx) lists trainers with specialties & bios; [`src/app/(public)/trainers/[slug]/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/trainers/[slug]/page.tsx) displays full story, bio, specialties, Instagram handle, and upcoming sessions. Backed by `/api/content/trainers` (Supabase `trainers` + `class_sessions` with 3-trainer fallback). *(Minor defect: `?trainer=` and `?session=` query links to `/book` are ignored by `/book`.)* |
| 5 | **Calendar with trial and payments** | **PARTIAL** | [`/book`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(member)/book/page.tsx) uses a date pill strip (not a calendar widget), supports Free Trial toggle + `/api/booking/book` (DB + `TrialAbuseService`), but Waitlist button is permanently `disabled={session.isFull}`, unauthenticated users hit raw 401, and fallback sample IDs fail Zod UUID validation. **Payments:** [`/packs`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(member)/packs/page.tsx#L114) checks `window.Razorpay`, **but `https://checkout.razorpay.com/v1/checkout.js` is NEVER loaded anywhere in the app** — live Razorpay checkout cannot open! Test/dev falls back to simulated client POST to `/api/webhooks/razorpay`. |
| 6 | **Community** | **PARTIAL** | [`/community`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(member)/community/page.tsx) + `/api/community/messages` implements display-name-only chat, announcements/pinning, rate limiting, report & moderation modals backed by Supabase `community_messages` (with fallback). **Gaps:** uses **5-second `setInterval` polling** (not Supabase Realtime despite "Live Room" badge); hover-only `-left-24` action buttons are unusable on mobile touchscreens; uses native `confirm()`; blocked for demo accounts due to auth split-brain. |
| 7 | **Login / signup** | **PARTIAL** | [`/signup`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(auth)/signup/page.tsx) + [`/forgot-password`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(auth)/forgot-password/page.tsx) implement 2-step email OTP via SMTP + Supabase user creation (note: `OtpService` is in-memory, which breaks across Vercel serverless instances!). [`/login`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(auth)/login/page.tsx) exposes 9 quick demo login pills in production, ignores `?redirect=`, and demo member logins bounce off `/dashboard` back to `/login`. |

---

## 8. Phase 3 Integrity Check

### 8a. In-Memory State vs. Postgres & What the 45 Vertical-Slice Tests Actually Ran Against

**YES — virtually ALL Phase 3 operational state is stored in Node.js process memory, NOT Postgres:**

| State Domain | Actual Store (In-Memory) | Postgres Persistence? | Proof |
|---|---|---|---|
| **Orders (QR, POS, Aggregator)** | `memoryOrdersMap` (`globalThis.__am_pm_orders_map`) in [`src/lib/cafe/order-store.ts:6-9`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/order-store.ts#L6-L9) | **NONE** | [`/api/cafe/orders/create/route.ts:67-70`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/cafe/orders/create/route.ts#L67-L70), [`/api/admin/pos/order/route.ts:139`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/pos/order/route.ts#L139), [`/api/webhooks/razorpay/cafe/route.ts:46`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/webhooks/razorpay/cafe/route.ts#L46), [`/api/webhooks/aggregators/route.ts:62`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/webhooks/aggregators/route.ts#L62). **Double-counting bug:** `orders/create` inserts each QR order **twice** into `memoryOrdersMap` (by `orderId` AND `razorpayOrderId`), causing `dashboard`, `financials`, and `operations/analytics` to count every QR order's revenue **2×**! |
| **Table Holds & Floor Plan** | `memoryTables` `Map` in [`src/lib/cafe/table-service.ts:25-86`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L25-L86) | **PARTIAL / SILENT FALLBACK** | `getAllTables()` (`L337`), `createOrUpdateTable()` (`L398`), and `reconcileCafeTables()` (`L424`) **ONLY** touch `memoryTables`/`memoryOrdersMap` (never query Supabase). Other functions catch Supabase errors and silently fall back to `memoryTables`. |
| **Payments & Refunds (Café)** | Fake local strings in [`orders/create/route.ts:45`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/cafe/orders/create/route.ts#L45), [`table-service.ts:324`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L324), [`kds/transition/route.ts:151`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/kds/transition/route.ts#L151) | **NONE (Zero Razorpay API calls)** | Generates fake `order_${Date.now()}_test` and `rfnd_${Date.now().slice(-10)}`. Webhook [`/api/webhooks/razorpay/cafe/route.ts:24-25`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/webhooks/razorpay/cafe/route.ts#L24-L25) allows **production HMAC bypass** via header `x-ampm-test-webhook: true` + `x-razorpay-signature: mock_sig_*`. |
| **KOTs, Print Jobs & Counters** | `memoryKotsStore`, `memoryPrintJobsStore`, `memoryDailyCounters` in [`src/lib/cafe/kot-router.ts:38-40`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/kot-router.ts#L38-L40) | **NONE** | `routeOrderToStations()` never writes KOTs or `print_jobs` to Postgres. `getNextAtomicKotSequence()` (`L54`) calls `supabase.rpc('get_next_kot_counter')` — **which does NOT exist in any SQL migration** — so it always falls back to `memoryDailyCounters`. Furthermore, Postgres `kot_status_enum` (`pending, in_progress, ready, served`) and `order_status_enum` (`pending_payment, placed, preparing, served, completed, cancelled`) in [`20261007000001_initial_schema.sql:24-25`](file:///Users/ananyapandey/Documents/Pune%20Cafe/supabase/migrations/20261007000001_initial_schema.sql#L24-L25) **do not even contain** Phase 3 statuses (`accepted`, `preparing`, `rejected`, `paid`, `payment_pending`, `cash_verification_pending`). |
| **86 Menu Availability, Pricing Settings, Recipe Stock Depletion, Invoices/CNs** | `activeMenuStore` ([`menu-store.ts:131`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/menu-store.ts#L131)), `globalThis.__am_pm_pricing_settings` ([`pricing-tax-engine.ts:45`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/pricing-tax-engine.ts#L45)), `activeIngredientsStore` / `activeMovementsStore` ([`recipe-depletion-service.ts:30-42`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/services/recipe-depletion-service.ts#L30-L42)), module-level `let` counters | **NONE** | All volatile per-serverless-instance memory; state vanishes on cold start and diverges across Vercel lambdas. |

**Did the 45 Vertical-Slice Tests Run Against Real DB and Razorpay Test Mode? — NO.**
- Commit `27b7b5f` introduced [`scripts/test-vertical-slice.mjs`](file:///Users/ananyapandey/Documents/Pune%20Cafe/scripts/test-vertical-slice.mjs) with **45 `this.assert(...)` calls** (Tests 1–15); commit `157d1bb` expanded it to **57 assertions** (Tests 1–20).
- **Direct Offline Proof:** Running `node scripts/test-vertical-slice.mjs` **inside a completely network-isolated sandbox** (zero Postgres connectivity, zero Razorpay connectivity) produced **`VERTICAL SLICE SUMMARY: 57 Passed | 0 Failed`**.
- It never invokes a single HTTP API route, never calls Razorpay (not even test mode), never verifies a single Postgres row, and contains **tautological assertions** that do not call application code at all:
  - TEST 12 (`L212-218`): mutates a shallow clone of Table 3 and asserts `expiredHoldsReleased >= 0` (always true).
  - TEST 13 (`L222-229`): asserts on a local literal object `{ chargeMemberCredits: true, tenderMode: "member_account" }`.
  - TEST 14 (`L233-238`): literally asserts `15 > 10` and `20 <= 25`.
  - TEST 15 (`L245-246`): regex-tests its own hardcoded string `const posTerminalInvoice = "AMPM-POS1/26-27/0002"`.
- Similarly, [`scripts/test-jwt-rls-harness.mjs`](file:///Users/ananyapandey/Documents/Pune%20Cafe/scripts/test-jwt-rls-harness.mjs) (Suites 19–24) consists of hardcoded boolean tautologies, and its `createRoleClient()` helper (`L34-44`) is never called.

### 8b. QR Table Token Format — **FAILS 32-Byte Random Requirement**

| Location | Token Format Produced | Entropy / Length | Compliant (32-byte random)? |
|---|---|---|---|
| [`src/lib/cafe/table-service.ts:27-79`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L27-L79) | `QR-PUNE-T01-A9F2`, `QR-PUNE-T02-B8E3`, `QR-PUNE-T03-C7D4`, `QR-PUNE-V01-D6C5`, `QR-PUNE-V02-E5B6` | 16 chars, predictable prefix + 4 hex chars (~16 bits) | **NO** (requires 32 bytes = 256 bits, e.g. 64 hex or 43 base64url chars) |
| [`supabase/migrations/20261007000005_seed_data.sql:65-70`](file:///Users/ananyapandey/Documents/Pune%20Cafe/supabase/migrations/20261007000005_seed_data.sql#L65-L70) & [`scripts/seed-data.mjs:268-272`](file:///Users/ananyapandey/Documents/Pune%20Cafe/scripts/seed-data.mjs#L268-L272) | Same 5 hardcoded `QR-PUNE-*` tokens | 16 chars, static & predictable | **NO** |
| [`src/lib/cafe/table-service.ts:404`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L404) (`createOrUpdateTable`) | `` `QR-PUNE-T${Math.floor(10+Math.random()*89)}-${Math.random().toString(36).substring(2,6).toUpperCase()}` `` | Non-cryptographic `Math.random()`, ~27 bits | **NO** — must use `crypto.randomBytes(32).toString('base64url')` (or `.toString('hex')`) |

### 8c. Invoice & Credit Note Number Length Check (GST Rule 46(b): Max ≤ 16 Chars)

| Source File & Line | Document Type | Format | Example | Length | ≤ 16 Chars? | Additional Integrity Issues |
|---|---|---|---|---:|:---:|---|
| [`api/admin/pos/order/route.ts:98`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/pos/order/route.ts#L98) (`per_terminal_series`) | POS Tax Invoice | `` `AMPM-${terminalId}/26-27/${seq4}` `` | `AMPM-POS1/26-27/0002` | **20** | **FAIL (+4)** | Exceeds 16-char GST limit; in-memory `let posTerminalLockedCounter = 1` resets on restart. |
| [`api/admin/pos/order/route.ts:97`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/pos/order/route.ts#L97) (`provisional_slip`) | POS Provisional Slip | `` `ORD-PROVISIONAL-${ts6}` `` | `ORD-PROVISIONAL-123456` | **22** | **FAIL (+6)** | Non-sequential timestamp; exceeds 16 chars if treated as invoice ref. |
| [`api/admin/invoices/route.ts:202`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/invoices/route.ts#L202) | Tax Invoice | `` `AMPM/26-27/${seq4}` `` | `AMPM/26-27/0005` | 15 | PASS | In-memory counter (`= 4`); hardcoded FY `26-27`; not persisted to DB. |
| [`api/webhooks/razorpay/cafe/route.ts:91`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/webhooks/razorpay/cafe/route.ts#L91) | Café QR Tax Invoice | `` `AMPM/26-27/${seq4}` `` | `AMPM/26-27/0101` | 15 | PASS | Independent in-memory counter (`= 100`); collides with `invoices/route.ts` after #100; not in DB. |
| [`api/webhooks/razorpay/route.ts:78`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/webhooks/razorpay/route.ts#L78) | Studio Pack Invoice (**only DB insert**) | `` `PUNE-INV-${ts6}` `` | `PUNE-INV-123456` | 15 | PASS | Legacy non-sequential timestamp format (gaps/collisions) and hardcodes `tax_gst_inr: 0` (`L84`) instead of 18% GST! |
| [`api/admin/financials/refund/route.ts:56`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/financials/refund/route.ts#L56) | Credit Note (Refund) | `` `CN/26-27/${seq4}` `` | `CN/26-27/0003` | 13 | PASS | Independent in-memory counter (`= 2`); not written to DB or `invoicesStore`. |
| [`api/admin/kds/transition/route.ts:150`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/kds/transition/route.ts#L150) | Credit Note (KOT Reject) | `` `CN/26-27/${seq4}` `` | `CN/26-27/0021` | 13 | PASS | Independent in-memory counter (`= 20`); collides with refund CN series; not in DB. |
| [`lib/cafe/table-service.ts:325`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L325) | Credit Note (Late Pay) | `` `CN/26-27/00${ts2}` `` | `CN/26-27/0047` | 13 | PASS | **Non-sequential 2-digit timestamp suffix** (`Date.now().slice(-2)`) — extreme collision & gap risk. |

### 8d. Phase 3 Plan — 16-Item Integrity Matrix

| # | Phase 3 Plan Item | Status | Proof (Files, Line Numbers & Test Reality) |
|---|---|---|---|
| 1 | **Phase 3 DB Schema Extensions & Atomic RPCs** | **PARTIAL** | [`supabase/migrations/20261026000001_phase3_vertical_slice.sql`](file:///Users/ananyapandey/Documents/Pune%20Cafe/supabase/migrations/20261026000001_phase3_vertical_slice.sql) adds columns to `dining_tables`, `orders`, `kots` and creates `daily_kot_counters`, `print_jobs`. **Missing:** no RLS policies on the 2 new tables, `get_next_kot_counter` RPC called by `kot-router.ts:54` does not exist in SQL, and `kot_status_enum`/`order_status_enum` lack Phase 3 values. |
| 2 | **32-Byte Cryptographic QR Table Tokens & Table Management UI** | **PARTIAL** | Floor plan UI exists ([`admin/tables/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/tables/page.tsx)), **but** tokens are 16-char predictable strings / `Math.random()` (`table-service.ts:27,404`), `getAllTables`/`createOrUpdateTable` are memory-only, and API routes trust `x-ampm-role`. |
| 3 | **Atomic Table Holds, Heartbeat TTL & Reordering** | **STUBBED** | Logic exists in [`table-service.ts:129-245`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L129-L245) & `/api/cafe/tables/[token]/heartbeat`, tested offline in `test-vertical-slice.mjs` (Tests 1–3, 20), **but** falls back silently to `memoryTables` and cannot enforce concurrency across serverless instances. |
| 4 | **Public QR Table Ordering Menu & Cart UI** | **PARTIAL** | [`src/app/(public)/order/[tableToken]/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/order/[tableToken]/page.tsx) implements modifiers, dietary filters, notes, cart drawer, and reorder flow, **but** lives inside light `PublicLayout` (Navbar obscures dark sticky header), trusts client-sent item prices on server ([`api/cafe/orders/create/route.ts:27`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/cafe/orders/create/route.ts#L27)), and hardcodes test-webhook checkout (`L214-236`). |
| 5 | **Server-Side Pricing, Integer Paise Math & Dynamic Tax/Service Charge** | **PARTIAL** | Pure paise engine in [`pricing-tax-engine.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/pricing-tax-engine.ts) + UI in [`admin/settings/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/settings/page.tsx) verified by `test-vertical-slice.mjs` Tests 5 & 16, **but** settings live in `globalThis` memory (not `business_settings` DB), and `/api/cafe/orders/create` passes client `unitPricePaise` directly without DB price lookup! |
| 6 | **Café Razorpay Payment Order, Signed Webhook & Late-Payment Auto-Refund** | **STUBBED** | [`orders/create/route.ts:45`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/cafe/orders/create/route.ts#L45) fabricates `order_${Date.now()}_test` (never calls Razorpay); [`webhooks/razorpay/cafe/route.ts:24-25`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/webhooks/razorpay/cafe/route.ts#L24-L25) allows prod HMAC bypass (`x-ampm-test-webhook: true`); [`table-service.ts:324`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/table-service.ts#L324) fabricates fake `rfnd_*` IDs (never refunds via Razorpay). |
| 7 | **3-Station KOT Decomposition & Daily Atomic Sequence** | **STUBBED** | [`kot-router.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/kot-router.ts) groups items into `food`/`beverage`/`dessert` and formats `KOT-YYYYMMDD-[F/B/D]-XXXX` (tested in Test 6), **but** `get_next_kot_counter` RPC doesn't exist and KOTs/print jobs are written ONLY to `memoryKotsStore`/`memoryPrintJobsStore`. |
| 8 | **Kitchen Display System (KDS), Derived Order State, Reprint & Partial Rejection** | **STUBBED** | [`admin/kds/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/kds/page.tsx), [`kot-state-derivation.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/kot-state-derivation.ts), and `/api/admin/kds/*` implement accept/prep/ready/serve/undo/reject/reprint, **but** are 100% in-memory, unauthenticated, fake Razorpay refunds on reject, and `reprint_kot` (`kds/transition/route.ts:120-130`) writes `{ target, data }` instead of `{ printer_target, job_data }`, breaking `kds/print` polling. |
| 9 | **Guest Live Order Status & GST Invoice Download** | **STUBBED** | [`order/status/[orderId]/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(public)/order/status/[orderId]/page.tsx) polls `/api/admin/kds?station=all` (admin endpoint leak!), hardcodes fallback invoice `"AMPM/26-27/0101"`, and PDF download button (`L165`) literally calls `alert("Downloading Tax Invoice ... (PDF)...")` — no PDF generation exists. |
| 10 | **Counter POS Billing, Role Discount Caps, Cash Approval & No Cross-Billing** | **PARTIAL** | [`admin/pos/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/pos/page.tsx) + [`api/admin/pos/order/route.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/pos/order/route.ts) + `cash-approval/route.ts` implement cross-billing rejection, discount caps, cash approval, and B2B GSTIN, **but** orders are memory-only, menu catalog is hardcoded in the page (`L82-155`), role is selectable via UI pill (`x-ampm-role`), POS invoice `AMPM-POS1/26-27/0002` is **20 chars (>16)**, and checkout button is clipped on `1280×800`. |
| 11 | **86 / Out-of-Stock Item & Modifier Toggle** | **STUBBED** | [`menu-store.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/cafe/menu-store.ts) + [`api/admin/menu/toggle-availability/route.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/menu/toggle-availability/route.ts) toggle in-memory `activeMenuStore` only (does not update Postgres `menu_items.is_available` or sync to public `/menu` API). |
| 12 | **Thermal Printing: ASCII ESC/POS, Cash Drawer Kick & Local LAN/USB Print Agent** | **PARTIAL / STUBBED** | [`src/lib/hardware/escpos.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/hardware/escpos.ts) cleanly generates 32/48-col ASCII receipts, KOT reprints, and binary commands (`ESC p`, `ESC B`) (verified in Tests 7, 17–19). **However**, `/api/hardware/*` uses `memoryPrintJobsStore` + hardcoded agent token check (`token.startsWith('ampm_agent_')`), and [`scripts/print-agent.mjs:57-61`](file:///Users/ananyapandey/Documents/Pune%20Cafe/scripts/print-agent.mjs#L57-L61) **never opens a TCP 9100 or USB socket** — it only `console.log()`s ASCII text and sends ACK. |
| 13 | **Per-KOT Prep-Start Recipe Stock Depletion & Waste Logging** | **STUBBED** | [`src/lib/services/recipe-depletion-service.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/services/recipe-depletion-service.ts) depletes in-memory `activeIngredientsStore` (only 3 of 6 dishes mapped; `logPostPrepCancellationWaste` is never called by any route; never writes to Postgres `stock_movements`). |
| 14 | **Zomato / Swiggy Aggregator Adapter & Webhook** | **STUBBED** | [`src/lib/adapters/aggregator-adapter.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/lib/adapters/aggregator-adapter.ts) & [`api/webhooks/aggregators/route.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/webhooks/aggregators/route.ts) read `signature` header (`L14`) **without verifying it**, deduplicate in an in-memory `Set`, map only 2 hardcoded items, write to `memoryOrdersMap`, and stub both outbound syncs (`syncAggregatorAvailability`, `syncAggregatorOrderStatus`). |
| 15 | **Background Reconciliation Cron (Expired Holds & Unaccepted Order Alerts)** | **STUBBED** | [`api/cron/cafe-reconciliation/route.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/cron/cafe-reconciliation/route.ts) has **no `CRON_SECRET` auth check**, no `vercel.json` cron schedule, and runs `reconcileCafeTables()` solely against `memoryTables`/`memoryOrdersMap`. |
| 16 | **Operations Console & Live P&L / Dashboard Integration** | **STUBBED** | [`admin/operations/page.tsx`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/(admin)/admin/operations/page.tsx) + [`api/admin/operations/analytics/route.ts`](file:///Users/ananyapandey/Documents/Pune%20Cafe/src/app/api/admin/operations/analytics/route.ts) + `dashboard/route.ts` + `financials/route.ts` read `memoryOrdersMap` (double-counting every QR order!), fall back to hardcoded demo KPIs (`₹28,450`, fake hourly chart, fake online hardware), and `financials/route.ts:67-72` computes `liveRecipeDepletionCogsInr` and **never uses it**. |

### 8e. Current Supabase and Hosting Region

| Service | Identifier | Verified Current Region | Verification Proof | Target for Pune, India |
|---|---|---|---|---|
| **Vercel Hosting (Serverless Functions)** | Project `brisk-oxygen-uzrqo0b` (`prj_iQYuKBmTDE9EMiFSdDDP6c6QHmAQ`) | **`iad1` (US East — Washington, D.C.)** | `vercel inspect` output: `λ index (1.47MB) [iad1]`, `λ about (1.47MB) [iad1]` (all 194 functions in `[iad1]`); live `curl -sI .../api/health` header: `x-vercel-id: bom1::iad1::6vvnx-...` (edge hit in Mumbai `bom1`, executed in US East `iad1`). No `vercel.json` region override exists. | **`bom1` (Mumbai)** |
| **Supabase Postgres (`wdrfrnzyocfkfcecbbuw`)** | `https://wdrfrnzyocfkfcecbbuw.supabase.co` | **`ap-northeast-1` (AWS Tokyo, Japan)** | `dig +short AAAA db.wdrfrnzyocfkfcecbbuw.supabase.co` → `2406:da14:1772:ea00:4a73:55cf:2572:a3d9`; matched against official AWS `ip-ranges.json`: `2406:da14::/35` = `ap-northeast-1`. | **`ap-south-1` (Mumbai)** |

**Latency Impact:** Every dynamic API request from a guest or POS terminal in Pune currently traverses **Pune → Mumbai Edge (`bom1`) → US East (`iad1`) → Tokyo (`ap-northeast-1`) → US East (`iad1`) → Pune** (~380–450 ms wasted cross-ocean RTT per query before DB execution).

---

## 9. Prioritized Findings & Recommended Order of Work

### P0 — Critical Blockers (Security, Mobile Brokenness, Data Integrity)

| ID | Finding | Impact | Est. Effort |
|---|---|---|---|
| **P0-1** | **Rotate leaked Supabase `service_role` keys & scrub from source** (`table-service.ts`, `kot-router.ts`, `seed-data.mjs`, `test-jwt-rls-harness.mjs`) | Complete DB RLS bypass if repo/keys are accessed | 0.5 day |
| **P0-2** | **Lock down Auth, RBAC & Remove Production Demo Backdoors**: remove unsigned `ampm_session_user` fallback & `/login` demo pills; enforce server-verified Supabase session + `user_roles` check in middleware (`/admin*`, `/api/admin/*`) and all 32 admin API routes; fix `profiles.role` bug; remove `x-ampm-role` trust; remove `x-ampm-test-webhook: true` production bypass; fix demo-vs-Supabase auth split-brain | Unauthenticated access to PII, salaries, P&L, POS, refunds, and fake payment injection | 3–4 days |
| **P0-3** | **Fix Mobile Admin Sidebar 100% Takeover + Tablet Nav Blackout + Mobile Nav Clipping + POS `h-screen` Clipping**: replace `w-full h-screen sticky` `<aside>` with responsive off-canvas mobile drawer + top app bar; align `Navbar` breakpoint (`lg:flex` / `lg:hidden`) & make mobile drawer fixed scrollable `max-h-[calc(100dvh-5rem)] overflow-y-auto`; fix `admin/pos` nested `h-screen` | Admin is unusable on mobile; public site is unnavigable on tablets (`640–1023px`); POS Checkout is clipped on `1280×800` | 2 days |
| **P0-4** | **Persist Phase 3 State to Postgres & Wire Real Razorpay Test/Live Mode**: replace `memoryOrdersMap`, `memoryTables`, `memoryKotsStore`, `memoryPrintJobsStore`, `activeMenuStore`, `activeIngredientsStore`, and `globalThis` settings with Supabase Postgres tables + `ALTER TYPE` enum migration + `get_next_kot_counter` RPC + RLS on `print_jobs`/`daily_kot_counters`; compute QR order prices server-side from DB; load `checkout.razorpay.com/v1/checkout.js` and wire real Razorpay orders/webhooks/refunds; fix `memoryOrdersMap` 2× double-counting | All café orders, KOTs, holds, and stock vanish on serverless cold start; payments cannot complete live | 6–8 days |
| **P0-5** | **Fix GST Invoice/CN Compliance & 32-Byte QR Tokens**: shorten POS terminal series to `≤ 16` chars (e.g., `P1/26-27/0001` = 13 chars); unify all invoice & CN generation on one Postgres locked-counter RPC; fix `webhooks/razorpay/route.ts` 18% GST & `PUNE-INV` format; regenerate all QR table tokens with `crypto.randomBytes(32).toString('base64url')` | Statutory GST Rule 46(b) violation; guessable table QR tokens allow remote order spoofing | 2 days |
| **P0-6** | **Implement Single-URL Entry Safely Without Edge Cache Leakage**: decide behavior at `/` for staff (either dynamic role-aware server check with `export const dynamic = "force-dynamic"` + `Cache-Control: private, no-store` / middleware redirect to `/admin`, OR staff top bar switcher); fix `public/sw.js` to **never** cache `/api/*` or fall back public HTML to `/admin` | Meets client's 1-URL requirement without leaking staff PMS or private API data via Vercel CDN / Service Worker | 1.5 days |

### P1 — High Priority (Visual Polish, Mobile UX, Phase 1 Gaps, Region)

| ID | Finding | Impact | Est. Effort |
|---|---|---|---|
| **P1-1** | **Fix Broken Typography & Establish Real Design Token System**: load real display serif + clean sans via `next/font/google` in `src/app/layout.tsx` and wire `--font-sans`/`--font-serif`; consolidate 311 hardcoded hexes and 3 palettes into `studio-*` tokens; install `tailwindcss-animate` (or write `@keyframes` in `globals.css`) to fix 31 broken animation classes | Instantly eliminates Times New Roman look and visual fragmentation across the entire app | 2–3 days |
| **P1-2** | **Mobile Ergonomics & Accessibility Pass**: raise tap targets to `≥ 44×44px` (mobile header, nav links, pills, inputs, admin sidebar, POS); add `max-h-[90dvh] overflow-y-auto` to all 17 unconstrained modals; wrap 2 drawer tables + add mobile card layouts for key tables; add `viewport-fit=cover` + `env(safe-area-inset-bottom)` on sticky bars; fix Lighthouse a11y (`button-name`, `link-name`, `color-contrast`, `heading-order`); replace 21 `alert()`/`confirm()` calls with a toast/dialog system | Smooth mobile UX, iOS safe-area compliance, Lighthouse A11y 84 → 95+ | 3–4 days |
| **P1-3** | **Migrate Regions to Mumbai (`bom1` + `ap-south-1`)**: add `vercel.json` with `"regions": ["bom1"]` (plus scheduled cron with `CRON_SECRET`); provision new Supabase project in `ap-south-1` (Mumbai) and migrate schema/data | Cuts Pune API latency by ~350–400 ms per request & aligns data residency in India | 1–2 days |
| **P1-4** | **Complete Phase 1 Gaps & Isolate QR Ordering Layout**: move `/order/*` into its own chromeless `(order)` route group (no public Navbar/Footer) and replace `/api/admin/kds` poll with a guest-scoped `/api/cafe/orders/[id]/status` endpoint; wire real `/contact` and `/events` submission APIs; add real `#hash` section `id`s & consume `/book` query params; fix real Instagram/WhatsApp URLs; replace Unsplash raw `<img>` with `next/image` (cuts `/menu` LCP from `5.5s` to `<2s`) + add real studio photos/video | Closes Phase 1 client checklist & stops guest page from hitting admin KDS endpoint | 3–4 days |

### P2 — Medium Priority (Completeness, Real Hardware, Real Tests, Reference Parity)

| ID | Finding | Impact | Est. Effort |
|---|---|---|---|
| **P2-1** | **Reference-Site Visual Polish Sprint** *(blocked on client supplying `[PASTE REFERENCE URLS]`)*: align hero composition, editorial spacing, booking calendar UX, and photography art direction against client references | Directly addresses "UI/UX is weaker than reference sites" | 3–5 days |
| **P2-2** | **Real Integration Test Suite & Community Realtime**: replace offline/tautological assertions in `test-vertical-slice.mjs` and `test-jwt-rls-harness.mjs` with real Supabase staging DB + real Razorpay test-mode webhook + Playwright mobile E2E tests; upgrade `/community` from 5s polling to Supabase Realtime; persist OTPs in Postgres/Redis instead of memory | Prevents false-green test suites and serverless OTP failures | 3 days |
| **P2-3** | **Real Hardware Print Agent & Aggregator Security**: implement actual TCP 9100 / USB ESC/POS dispatch in `scripts/print-agent.mjs` + fix `reprint_kot` schema mismatch + DB-backed device tokens; add HMAC verification & DB persistence to `/api/webhooks/aggregators`; implement real PDF invoice download; move `admin/pos` menu catalog to live DB query | Enables real kitchen printing and Zomato/Swiggy onboarding | 3–4 days |

---

### Recommended Order of Work

1. **Week 1 — Security, Regions & Core Data Integrity (P0-1, P0-2, P0-5, P1-3):** Rotate leaked keys, harden auth/RBAC across middleware & all 32 admin APIs, move Vercel to `bom1` & Supabase to `ap-south-1`, fix 32-byte QR tokens and `≤16`-char Postgres-backed GST invoice/CN counters.
2. **Week 2 — Mobile Architecture, Typography & Unified Entry (P0-3, P0-6, P1-1, P1-2):** Fix mobile admin drawer, tablet nav blackout, POS `h-screen` clipping, one-URL staff/customer routing (cache-safe + SW fix), load real fonts via `next/font`, unify color tokens & animations, fix tap targets/modals/a11y/safe-area.
3. **Week 3 — Real Phase 3 Persistence & Phase 1 Closure (P0-4, P1-4):** Move Phase 3 orders/tables/KOTs/print-jobs/stock depletion off process memory into Postgres, wire real Razorpay checkout + webhooks + refunds, isolate QR ordering layout, optimize images via `next/image`, wire contact/events forms and real media/videos.
4. **Week 4 — Reference Polish, Real E2E Tests & Hardware (P2-1, P2-2, P2-3):** Once reference URLs arrive, execute visual/UX parity pass, build real DB + Razorpay test-mode + mobile Playwright E2E suite, and wire live thermal printer TCP/USB transport.
