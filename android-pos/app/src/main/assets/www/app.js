(function () {
  "use strict";

  const state = {
    token: sessionStorage.getItem("pos_token") || "",
    user: null,
    outlet: null,
    printer: null,
    categories: [],
    items: [],
    stations: [],
    staff: [],
    orders: [],
    openTabs: [],
    activeTabForPos: null,
    activeDetailTab: null,
    kdsUrl: "",
    kdsStation: "all",
    kdsShowServed: false,
    kdsPollTimer: null,
    currentShift: null,
    lastReport: null,
    posSplitLegs: [
      { method: "CASH", amountInr: "", paymentRef: "" },
      { method: "UPI", amountInr: "", paymentRef: "" },
    ],
    tdDiscountType: "NONE",
    tdPaymentMethod: "CASH",
    tdSplitLegs: [
      { method: "CASH", amountInr: "", paymentRef: "" },
      { method: "UPI", amountInr: "", paymentRef: "" },
    ],
    activeSlipPrintFn: null,
    pinInput: "",
    activeView: "pos",
    activeSetupTab: "outlet",
    filterStation: "all",
    filterCategory: "all",
    searchQuery: "",
    cart: [],
    discountType: "NONE",
    discountValue: 0,
    discountReason: "",
    paymentMethod: "CASH",
    pendingModItem: null,
    activeReceiptOrderId: null,
  };

  const $ = (id) => document.getElementById(id);

  function fmtPaise(paise) {
    const neg = paise < 0;
    const abs = Math.abs(Math.round(paise || 0));
    const rs = Math.floor(abs / 100);
    const rem = abs % 100;
    return (neg ? "-" : "") + "Rs. " + rs + "." + String(rem).padStart(2, "0");
  }

  function inrToPaise(val) {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return 0;
    return Math.round(num * 100);
  }

  function paiseToInrStr(paise) {
    return ((paise || 0) / 100).toFixed(2);
  }

  function roundHalfUpDiv(num, den) {
    return Math.floor((num + Math.floor(den / 2)) / den);
  }

  let toastTimer = null;
  function showToast(msg, kind) {
    const el = $("toast");
    el.textContent = msg;
    el.className = "toast" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  async function api(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (state.token) headers["X-POS-Token"] = state.token;
    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = {};
    try { data = text ? JSON.parse(text) : {}; } catch (_) {}
    if (!res.ok) {
      if (res.status === 401 && path !== "/api/auth/login") {
        lockPos();
      }
      throw new Error(data.error || "Request failed (" + res.status + ")");
    }
    return data;
  }

  // ==================== LOGIN / LOCK ====================

  async function initHealth() {
    try {
      const h = await api("GET", "/api/health");
      $("login-hub-status").textContent = "Hub active at " + h.lanAddress + ":" + h.port + " (Offline SQLite)";
    } catch (_) {
      $("login-hub-status").textContent = "Connecting to local SQLite hub...";
    }
  }

  function renderPinDots() {
    const box = $("pin-dots");
    if (!state.pinInput) {
      box.innerHTML = '<span class="pin-placeholder">Enter Staff PIN</span>';
    } else {
      box.textContent = "*".repeat(state.pinInput.length);
    }
  }

  async function submitPinLogin() {
    const errEl = $("login-error");
    errEl.classList.add("hidden");
    if (state.pinInput.length < 4) {
      errEl.textContent = "Enter at least 4 digits";
      errEl.classList.remove("hidden");
      return;
    }
    try {
      const res = await api("POST", "/api/auth/login", { pin: state.pinInput });
      state.token = res.token;
      sessionStorage.setItem("pos_token", res.token);
      state.pinInput = "";
      renderPinDots();
      await loadBootstrap();
      $("login-screen").classList.add("hidden");
      $("app-shell").classList.remove("hidden");
      switchView("pos");
      showToast("Signed in as " + state.user.name + " (" + state.user.role + ")", "ok");
    } catch (e) {
      state.pinInput = "";
      renderPinDots();
      errEl.textContent = e.message;
      errEl.classList.remove("hidden");
    }
  }

  async function lockPos() {
    try {
      if (state.token) await api("POST", "/api/auth/logout");
    } catch (_) {}
    state.token = "";
    state.user = null;
    sessionStorage.removeItem("pos_token");
    $("app-shell").classList.add("hidden");
    $("login-screen").classList.remove("hidden");
    state.pinInput = "";
    renderPinDots();
  }

  async function loadBootstrap() {
    const data = await api("GET", "/api/bootstrap");
    state.user = data.user;
    state.outlet = data.outlet;
    state.printer = data.printer;
    state.categories = data.menu.categories || [];
    state.items = data.menu.items || [];
    state.stations = data.menu.stations || [];
    state.openTabs = data.openTabs || [];
    state.currentShift = data.currentShift || null;
    state.kdsUrl = data.kdsUrl || ("http://" + data.hubLanAddress + ":" + data.hubPort + "/kds");

    $("topbar-outlet").textContent = state.outlet.outletName || "OFFLINE POS";
    $("login-outlet-title").textContent = state.outlet.outletName || "Offline POS";
    $("topbar-hub-pill").textContent = "HUB " + data.hubLanAddress + ":" + data.hubPort;
    $("topbar-user").textContent = state.user.name + " (" + state.user.role + ")";
    $("pos-next-inv").textContent = "Next Inv: " + state.outlet.nextInvoicePreview;
    $("kds-lan-url").textContent = state.kdsUrl;

    const canSetup = state.user.role === "owner" || state.user.role === "manager";
    $("nav-setup-btn").classList.toggle("hidden", !canSetup);
    $("backup-card").classList.toggle("hidden", !canSetup);
    $("lbl-restore-backup").classList.toggle("hidden", state.user.role !== "owner");

    updateTabsBadge();
    renderPosFilters();
    renderPosMenu();
    renderCart();
  }

  function updateTabsBadge() {
    const badge = $("nav-tabs-badge");
    const count = (state.openTabs || []).length;
    badge.textContent = String(count);
    badge.classList.toggle("hidden", count === 0);
  }

  function switchView(view) {
    state.activeView = view;
    clearInterval(state.kdsPollTimer);
    state.kdsPollTimer = null;

    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    ["pos", "tabs", "kds", "invoices", "reports", "setup"].forEach((v) => {
      const el = $("view-" + v);
      if (el) el.classList.toggle("hidden", v !== view);
    });

    if (view === "tabs") loadOpenTabs();
    if (view === "kds") {
      loadKdsTickets();
      state.kdsPollTimer = setInterval(() => {
        if (state.activeView === "kds") loadKdsTickets();
      }, 3000);
    }
    if (view === "invoices") loadInvoices();
    if (view === "reports") loadReportsView();
    if (view === "setup") renderSetupTab(state.activeSetupTab);
  }

  // ==================== COUNTER POS ====================

  function renderPosFilters() {
    const catRow = $("pos-category-filters");
    catRow.innerHTML = "";
    const allBtn = document.createElement("button");
    allBtn.className = "pill" + (state.filterCategory === "all" ? " active" : "");
    allBtn.textContent = "All Categories";
    allBtn.onclick = () => { state.filterCategory = "all"; renderPosFilters(); renderPosMenu(); };
    catRow.appendChild(allBtn);

    state.categories.forEach((c) => {
      const b = document.createElement("button");
      b.className = "pill" + (state.filterCategory === c.id ? " active" : "");
      b.textContent = c.name;
      b.onclick = () => { state.filterCategory = c.id; renderPosFilters(); renderPosMenu(); };
      catRow.appendChild(b);
    });
  }

  function renderPosMenu() {
    const grid = $("pos-menu-grid");
    grid.innerHTML = "";
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = state.items.filter((it) => {
      if (state.filterStation !== "all" && it.station !== state.filterStation) return false;
      if (state.filterCategory !== "all" && it.categoryId !== state.filterCategory) return false;
      if (q && !it.name.toLowerCase().includes(q)) return false;
      return true;
    });

    if (filtered.length === 0) {
      grid.innerHTML = '<div class="empty-state">No menu items match this filter. Add items in Setup &gt; Menu.</div>';
      return;
    }

    filtered.forEach((it) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "menu-tile" + (it.isAvailable ? "" : " soldout");
      const modCount = (it.modifiers || []).filter((m) => m.isAvailable).length;
      tile.innerHTML =
        '<div>' +
          '<div class="menu-tile-title">' + escapeHtml(it.name) + '</div>' +
          (it.isAvailable ? "" : '<div class="small" style="color:#b91c1c;font-weight:700;">86 / SOLD OUT</div>') +
        '</div>' +
        '<div class="menu-tile-meta">' +
          '<span class="menu-tile-price">' + fmtPaise(it.pricePaise) + '</span>' +
          '<div>' +
            (modCount > 0 ? '<span class="badge badge-mod">+' + modCount + ' mod</span> ' : '') +
            '<span class="badge badge-' + escapeHtml(it.station) + '">' + escapeHtml(it.station) + '</span>' +
          '</div>' +
        '</div>';
      tile.onclick = () => {
        if (!it.isAvailable) {
          showToast(it.name + " is marked 86 (Unavailable)", "error");
          return;
        }
        if (modCount > 0) {
          openModifierModal(it);
        } else {
          addToCart(it, [], "");
        }
      };
      grid.appendChild(tile);
    });
  }

  function openModifierModal(item) {
    state.pendingModItem = item;
    $("mod-modal-title").textContent = item.name + " (" + fmtPaise(item.pricePaise) + ")";
    $("mod-modal-note").value = "";
    const wrap = $("mod-modal-options");
    wrap.innerHTML = "";
    (item.modifiers || []).filter((m) => m.isAvailable).forEach((m) => {
      const row = document.createElement("label");
      row.className = "list-row";
      row.style.cursor = "pointer";
      row.innerHTML =
        '<span class="inline-check">' +
          '<input type="checkbox" value="' + escapeHtml(m.id) + '" />' +
          '<span>' + escapeHtml(m.name) + '</span>' +
        '</span>' +
        '<strong>' + (m.pricePaise > 0 ? "+" + fmtPaise(m.pricePaise) : "Free") + '</strong>';
      wrap.appendChild(row);
    });
    $("modal-modifier").classList.remove("hidden");
  }

  function confirmModifierModal() {
    const item = state.pendingModItem;
    if (!item) return;
    const selectedIds = Array.from($("mod-modal-options").querySelectorAll("input:checked")).map((el) => el.value);
    const mods = (item.modifiers || []).filter((m) => selectedIds.includes(m.id));
    const note = $("mod-modal-note").value.trim();
    addToCart(item, mods, note);
    $("modal-modifier").classList.add("hidden");
    state.pendingModItem = null;
  }

  function addToCart(item, modifiers, notes) {
    const modKey = modifiers.map((m) => m.id).sort().join(",") + "|" + (notes || "");
    const existing = state.cart.find((c) => c.menuItemId === item.id && c.key === modKey);
    if (existing) {
      existing.quantity += 1;
    } else {
      state.cart.push({
        key: modKey,
        menuItemId: item.id,
        name: item.name,
        station: item.station,
        unitPricePaise: item.pricePaise,
        gstRateBps: item.gstRateBps,
        modifiers: modifiers.map((m) => ({ id: m.id, name: m.name, pricePaise: m.pricePaise })),
        notes: notes || "",
        quantity: 1,
      });
    }
    renderCart();
  }

  function computeLocalTotals() {
    const defaultGstBps = state.outlet ? state.outlet.defaultGstBps : 500;
    const scEnabled = state.outlet ? !!state.outlet.serviceChargeEnabled : false;
    const scBps = state.outlet ? (state.outlet.serviceChargeBps || 0) : 0;

    let subtotal = 0;
    const buckets = new Map();
    for (const c of state.cart) {
      const modUnit = c.modifiers.reduce((s, m) => s + m.pricePaise, 0);
      const lineSub = (c.unitPricePaise + modUnit) * c.quantity;
      subtotal += lineSub;
      const rate = (c.gstRateBps !== null && c.gstRateBps !== undefined) ? c.gstRateBps : defaultGstBps;
      buckets.set(rate, (buckets.get(rate) || 0) + lineSub);
    }

    let discountPaise = 0;
    let discountValueArg = 0;
    if (state.discountType === "PERCENT") {
      const bps = Math.min(10000, Math.max(0, Math.round((Number(state.discountValue) || 0) * 100)));
      discountValueArg = bps;
      discountPaise = roundHalfUpDiv(subtotal * bps, 10000);
    } else if (state.discountType === "FLAT") {
      const flat = inrToPaise(state.discountValue);
      discountValueArg = flat;
      discountPaise = Math.min(flat, subtotal);
    }

    const discounted = subtotal - discountPaise;
    const scPaise = (scEnabled && scBps > 0) ? roundHalfUpDiv(discounted * scBps, 10000) : 0;
    const taxable = discounted + scPaise;

    let cgst = 0;
    let sgst = 0;
    if (buckets.size === 1) {
      const rate = buckets.keys().next().value;
      if (rate > 0 && taxable > 0) {
        cgst = roundHalfUpDiv(taxable * rate, 20000);
        sgst = roundHalfUpDiv(taxable * rate, 20000);
      }
    } else if (taxable > 0 && subtotal > 0) {
      let alloc = 0;
      let maxRate = defaultGstBps;
      let maxSub = -1;
      const shares = new Map();
      for (const [rate, sub] of buckets.entries()) {
        const s = roundHalfUpDiv(taxable * sub, subtotal);
        shares.set(rate, s);
        alloc += s;
        if (sub > maxSub) { maxSub = sub; maxRate = rate; }
      }
      const diff = taxable - alloc;
      if (diff !== 0) shares.set(maxRate, (shares.get(maxRate) || 0) + diff);
      for (const [rate, base] of shares.entries()) {
        if (rate > 0 && base > 0) {
          cgst += roundHalfUpDiv(base * rate, 20000);
          sgst += roundHalfUpDiv(base * rate, 20000);
        }
      }
    }

    return {
      subtotal,
      discountPaise,
      discountValueArg,
      scPaise,
      taxable,
      cgst,
      sgst,
      grandTotal: taxable + cgst + sgst,
      defaultGstBps,
    };
  }

  function renderCart() {
    const list = $("pos-cart-items");
    if (state.cart.length === 0) {
      list.innerHTML = '<div class="empty-state">Tap menu items to add to order</div>';
    } else {
      list.innerHTML = "";
      state.cart.forEach((c, idx) => {
        const modUnit = c.modifiers.reduce((s, m) => s + m.pricePaise, 0);
        const lineSub = (c.unitPricePaise + modUnit) * c.quantity;
        const row = document.createElement("div");
        row.className = "cart-row";
        row.innerHTML =
          '<div>' +
            '<div class="cart-row-name">' + escapeHtml(c.name) + '</div>' +
            (c.modifiers.length ? '<div class="cart-row-mods">+ ' + escapeHtml(c.modifiers.map((m) => m.name).join(", ")) + '</div>' : '') +
            (c.notes ? '<div class="cart-row-mods">Note: ' + escapeHtml(c.notes) + '</div>' : '') +
          '</div>' +
          '<div class="cart-row-right">' +
            '<strong>' + fmtPaise(lineSub) + '</strong>' +
            '<div class="qty-ctrl">' +
              '<button class="qty-btn" data-act="dec" data-idx="' + idx + '">-</button>' +
              '<span>' + c.quantity + '</span>' +
              '<button class="qty-btn" data-act="inc" data-idx="' + idx + '">+</button>' +
            '</div>' +
          '</div>';
        list.appendChild(row);
      });
    }

    const t = computeLocalTotals();
    const halfPct = ((t.defaultGstBps || 0) / 200).toFixed(t.defaultGstBps % 200 === 0 ? 0 : 1);
    let html = '<div class="tot-line"><span>Subtotal</span><span>' + fmtPaise(t.subtotal) + '</span></div>';
    if (t.discountPaise > 0) {
      html += '<div class="tot-line" style="color:#b45309;"><span>Discount</span><span>-' + fmtPaise(t.discountPaise) + '</span></div>';
    }
    if (t.scPaise > 0) {
      html += '<div class="tot-line"><span>Service Charge</span><span>' + fmtPaise(t.scPaise) + '</span></div>';
    }
    if (t.cgst > 0 || t.sgst > 0) {
      html += '<div class="tot-line"><span>CGST (' + halfPct + '%)</span><span>' + fmtPaise(t.cgst) + '</span></div>';
      html += '<div class="tot-line"><span>SGST (' + halfPct + '%)</span><span>' + fmtPaise(t.sgst) + '</span></div>';
    }
    html += '<div class="tot-line tot-grand"><span>Grand Total</span><span>' + fmtPaise(t.grandTotal) + '</span></div>';
    $("pos-totals-box").innerHTML = html;

    updateCashChangePreview(t.grandTotal);
    if (state.paymentMethod === "SPLIT") {
      updateSplitBalanceUI(state.posSplitLegs, t.grandTotal, "pos-split-balance");
    }
  }

  function renderSplitLegsEditor(legs, containerId, balanceId, getGrandTotalFn) {
    const wrap = $(containerId);
    wrap.innerHTML = "";
    legs.forEach((leg, idx) => {
      const row = document.createElement("div");
      row.className = "split-leg-row";
      row.innerHTML =
        '<select class="input input-sm sp-method">' +
          '<option value="CASH"' + (leg.method === "CASH" ? " selected" : "") + '>Cash</option>' +
          '<option value="UPI"' + (leg.method === "UPI" ? " selected" : "") + '>UPI</option>' +
          '<option value="CARD"' + (leg.method === "CARD" ? " selected" : "") + '>Card</option>' +
        '</select>' +
        '<input type="number" class="input input-sm sp-amt" min="0" step="1" placeholder="Rs." value="' + escapeHtml(leg.amountInr) + '" />' +
        '<input type="text" class="input input-sm sp-ref" placeholder="Ref / UTR" value="' + escapeHtml(leg.paymentRef) + '" />' +
        '<button type="button" class="btn btn-danger btn-sm">X</button>';
      row.querySelector(".sp-method").onchange = (e) => { leg.method = e.target.value; };
      row.querySelector(".sp-amt").oninput = (e) => {
        leg.amountInr = e.target.value;
        updateSplitBalanceUI(legs, getGrandTotalFn(), balanceId);
      };
      row.querySelector(".sp-ref").oninput = (e) => { leg.paymentRef = e.target.value; };
      row.querySelector("button").onclick = () => {
        if (legs.length <= 2) { showToast("Split payment needs at least 2 legs", "error"); return; }
        legs.splice(idx, 1);
        renderSplitLegsEditor(legs, containerId, balanceId, getGrandTotalFn);
      };
      wrap.appendChild(row);
    });
    updateSplitBalanceUI(legs, getGrandTotalFn(), balanceId);
  }

  function updateSplitBalanceUI(legs, grandTotalPaise, balanceId) {
    const sum = legs.reduce((acc, l) => acc + inrToPaise(l.amountInr), 0);
    const diff = grandTotalPaise - sum;
    const el = $(balanceId);
    if (!el) return;
    if (diff === 0) {
      el.textContent = "Matched: " + fmtPaise(grandTotalPaise);
      el.style.color = "#15803d";
    } else if (diff > 0) {
      el.textContent = "Remaining: " + fmtPaise(diff);
      el.style.color = "#b45309";
    } else {
      el.textContent = "Over by: " + fmtPaise(-diff);
      el.style.color = "#b91c1c";
    }
  }

  function buildPaymentPayload(paymentMethod, grandTotalPaise, cashInputId, refInputId, splitLegs) {
    if (paymentMethod === "SPLIT") {
      const payments = splitLegs
        .map((l) => ({
          method: l.method,
          amountPaise: inrToPaise(l.amountInr),
          paymentRef: (l.paymentRef || "").trim(),
          cashTenderedPaise: 0,
        }))
        .filter((l) => l.amountPaise > 0);
      const sum = payments.reduce((s, p) => s + p.amountPaise, 0);
      if (payments.length < 2) {
        throw new Error("Enter at least 2 non-zero split payment amounts");
      }
      if (sum !== grandTotalPaise) {
        throw new Error("Split total (" + fmtPaise(sum) + ") must equal Grand Total (" + fmtPaise(grandTotalPaise) + ")");
      }
      return { payments };
    }
    const cashTenderedPaise = paymentMethod === "CASH" ? inrToPaise($(cashInputId).value) : 0;
    if (paymentMethod === "CASH" && cashTenderedPaise > 0 && cashTenderedPaise < grandTotalPaise) {
      throw new Error("Cash received is less than Grand Total");
    }
    return {
      paymentMethod,
      paymentRef: $(refInputId).value.trim(),
      cashTenderedPaise,
    };
  }

  function setPosTabMode(tab) {
    state.activeTabForPos = tab || null;
    const isTabMode = !!state.activeTabForPos;
    $("pos-active-tab-banner").classList.toggle("hidden", !isTabMode);
    if (isTabMode) {
      $("pos-active-tab-text").textContent = "Adding round to Tab: " + tab.tabLabel;
    }
    $("pos-label-section").classList.toggle("hidden", isTabMode);
    $("pos-payment-box").classList.toggle("hidden", isTabMode);
    $("pos-checkout-actions").classList.toggle("hidden", isTabMode);
    $("pos-tab-round-actions").classList.toggle("hidden", !isTabMode);
  }

  async function sendPosCartToActiveTab() {
    if (!state.activeTabForPos) return;
    if (state.cart.length === 0) {
      showToast("Add at least one item to send to tab", "error");
      return;
    }
    try {
      const res = await api("POST", "/api/tabs/" + state.activeTabForPos.id + "/items", {
        fireKot: true,
        items: state.cart.map((c) => ({
          menuItemId: c.menuItemId,
          quantity: c.quantity,
          notes: c.notes,
          modifierIds: c.modifiers.map((m) => m.id),
        })),
      });
      state.cart = [];
      const tab = res.tab;
      setPosTabMode(null);
      renderCart();
      await loadOpenTabs();
      showToast("Added round to " + tab.tabLabel + " & sent to Kitchen (KOT)", "ok");
      openTabDetailModal(tab.id);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function holdCartAsNewTab() {
    if (state.cart.length === 0) {
      showToast("Add items before holding a table tab", "error");
      return;
    }
    const label = ($("pos-order-label").value || "").trim() || "T1";
    try {
      const res = await api("POST", "/api/tabs", {
        tabLabel: label,
        guestCount: 2,
        fireKot: true,
        items: state.cart.map((c) => ({
          menuItemId: c.menuItemId,
          quantity: c.quantity,
          notes: c.notes,
          modifierIds: c.modifiers.map((m) => m.id),
        })),
      });
      state.cart = [];
      renderCart();
      await loadOpenTabs();
      showToast("Opened Tab '" + res.tab.tabLabel + "' & sent KOT to kitchen", "ok");
      switchView("tabs");
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function updateCashChangePreview(grandTotalPaise) {
    const tendered = inrToPaise($("pay-cash-tendered").value);
    const lbl = $("pay-change-label");
    if (state.paymentMethod === "CASH" && tendered > 0) {
      if (tendered < grandTotalPaise) {
        lbl.textContent = "Short by " + fmtPaise(grandTotalPaise - tendered);
        lbl.style.color = "#b91c1c";
      } else {
        lbl.textContent = "Change due: " + fmtPaise(tendered - grandTotalPaise);
        lbl.style.color = "#15803d";
      }
    } else {
      lbl.textContent = "";
    }
  }

  async function submitOrder(printNow) {
    if (state.cart.length === 0) {
      showToast("Add at least one item to the order", "error");
      return;
    }
    const totals = computeLocalTotals();
    const reason = $("disc-reason").value.trim();
    if (totals.discountPaise > 0 && !reason) {
      showToast("Please enter a discount reason", "error");
      $("disc-reason").focus();
      return;
    }
    let payFields;
    try {
      payFields = buildPaymentPayload(
        state.paymentMethod, totals.grandTotal, "pay-cash-tendered", "pay-ref", state.posSplitLegs
      );
    } catch (e) {
      showToast(e.message, "error");
      return;
    }

    const payload = Object.assign({
      orderLabel: $("pos-order-label").value.trim() || "Counter",
      discountType: totals.discountPaise > 0 ? state.discountType : "NONE",
      discountValue: totals.discountPaise > 0 ? totals.discountValueArg : 0,
      discountReason: totals.discountPaise > 0 ? reason : "",
      printNow,
      fireKot: true,
      items: state.cart.map((c) => ({
        menuItemId: c.menuItemId,
        quantity: c.quantity,
        notes: c.notes,
        modifierIds: c.modifiers.map((m) => m.id),
      })),
    }, payFields);

    try {
      const res = await api("POST", "/api/orders", payload);
      // Reset cart, discount & split legs
      state.cart = [];
      state.discountType = "NONE";
      state.discountValue = 0;
      $("disc-value").value = "";
      $("disc-reason").value = "";
      $("pay-cash-tendered").value = "";
      $("pay-ref").value = "";
      state.posSplitLegs = [
        { method: "CASH", amountInr: "", paymentRef: "" },
        { method: "UPI", amountInr: "", paymentRef: "" },
      ];
      setDiscountTypeUI("NONE");
      renderCart();

      // Refresh next invoice preview
      const outlet = await api("GET", "/api/setup/outlet");
      state.outlet = outlet;
      $("pos-next-inv").textContent = "Next Inv: " + outlet.nextInvoicePreview;

      openReceiptModal(res.order, res.printResult);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function openReceiptModal(order, printResult) {
    state.activeReceiptOrderId = order.id;
    $("rec-modal-title").textContent = "Invoice " + order.invoiceNumber;
    $("rec-modal-sub").textContent = fmtPaise(order.totalGrossPaise) + " • " + order.paymentMethod + " • " + order.orderLabel;
    $("rec-modal-ascii").textContent = order.receiptAscii;

    const banner = $("rec-print-status");
    if (!printResult) {
      banner.className = "status-banner status-warn";
      banner.textContent = "58mm ASCII receipt preview ready. Tap Reprint to send to printer.";
    } else if (printResult.printed) {
      banner.className = "status-banner status-ok";
      banner.textContent = "Printed: " + printResult.message;
    } else if (printResult.skipped) {
      banner.className = "status-banner status-warn";
      banner.textContent = printResult.message;
    } else {
      banner.className = "status-banner status-err";
      banner.textContent = "Order saved (" + order.invoiceNumber + "), print failed: " + printResult.message;
    }
    $("modal-receipt").classList.remove("hidden");
  }

  async function reprintActiveReceipt() {
    if (!state.activeReceiptOrderId) return;
    try {
      const res = await api("POST", "/api/orders/" + state.activeReceiptOrderId + "/print", {});
      $("rec-modal-ascii").textContent = res.receiptAscii;
      const pr = res.printResult;
      const banner = $("rec-print-status");
      if (pr.printed) {
        banner.className = "status-banner status-ok";
        banner.textContent = "Reprinted: " + pr.message;
        showToast("Receipt sent to 58mm printer", "ok");
      } else if (pr.skipped) {
        banner.className = "status-banner status-warn";
        banner.textContent = pr.message;
      } else {
        banner.className = "status-banner status-err";
        banner.textContent = pr.message;
        showToast(pr.message, "error");
      }
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  // ==================== INVOICES & VOIDS / REFUNDS ====================

  async function loadInvoices() {
    try {
      const res = await api("GET", "/api/orders?limit=80");
      state.orders = res.orders || [];
      const wrap = $("invoices-list");
      wrap.innerHTML = "";
      if (state.orders.length === 0) {
        wrap.innerHTML = '<div class="card empty-state">No invoices yet. Complete an order in Counter POS.</div>';
        return;
      }
      state.orders.forEach((ord) => {
        const isCompleted = !ord.status || ord.status === "COMPLETED";
        const statusBadge = isCompleted
          ? '<span class="badge badge-ok">PAID</span>'
          : '<span class="badge badge-danger">' + escapeHtml(ord.status) + '</span>';

        const splitSummary = (ord.payments && ord.payments.length > 1)
          ? ord.payments.map((p) => p.method + " " + fmtPaise(p.amountPaise)).join(" + ")
          : ord.paymentMethod;

        const card = document.createElement("div");
        card.className = "card list-row";
        card.style.background = isCompleted ? "#fff" : "#fef2f2";
        card.innerHTML =
          '<div>' +
            '<div style="font-weight:800;font-size:16px;">' + escapeHtml(ord.invoiceNumber) +
              ' ' + statusBadge +
              ' <span class="badge badge-mod">' + escapeHtml(splitSummary) + '</span>' +
            '</div>' +
            '<div class="muted small">' + escapeHtml(ord.orderLabel) + ' &bull; By ' + escapeHtml(ord.operatorName) +
              ' &bull; ' + new Date(ord.createdAt).toLocaleString() + '</div>' +
            (ord.discountPaise > 0 ? '<div class="small" style="color:#b45309;">Discount ' + fmtPaise(ord.discountPaise) + ' (' + escapeHtml(ord.discountReason) + ')</div>' : '') +
            (!isCompleted ? '<div class="small" style="color:#b91c1c;font-weight:700;">Credit Note ' + escapeHtml(ord.creditNoteNumber) + ' &bull; ' + escapeHtml(ord.voidReason) + ' (Auth: ' + escapeHtml(ord.voidedByName) + ')</div>' : '') +
          '</div>' +
          '<div class="row-actions">' +
            '<strong style="font-size:16px;' + (isCompleted ? '' : 'text-decoration:line-through;color:#991b1b;') + '">' + fmtPaise(ord.totalGrossPaise) + '</strong>' +
            '<button class="btn btn-secondary btn-sm" data-act="receipt">Receipt</button>' +
            (isCompleted
              ? '<button class="btn btn-danger btn-sm" data-act="void">Void / Refund</button>'
              : '<button class="btn btn-secondary btn-sm" data-act="cn">Credit Note</button>') +
          '</div>';
        card.querySelector('[data-act="receipt"]').onclick = () => openReceiptModal(ord, null);
        const voidBtn = card.querySelector('[data-act="void"]');
        if (voidBtn) voidBtn.onclick = () => openVoidModal(ord);
        const cnBtn = card.querySelector('[data-act="cn"]');
        if (cnBtn) {
          cnBtn.onclick = () => openSlipModal(
            "Credit Note " + ord.creditNoteNumber,
            "Against " + ord.invoiceNumber + " • " + fmtPaise(-ord.totalGrossPaise),
            ord.creditNoteAscii,
            null,
            async () => {
              const cnRes = await api("POST", "/api/reports/print-z", { zReportAscii: ord.creditNoteAscii });
              return cnRes.printResult;
            }
          );
        }
        wrap.appendChild(card);
      });
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function openVoidModal(ord) {
    $("void-order-id").value = ord.id;
    $("void-modal-title").textContent = "Void / Refund " + ord.invoiceNumber;
    $("void-modal-sub").textContent = fmtPaise(ord.totalGrossPaise) + " • " + ord.paymentMethod + " • " + ord.orderLabel;
    $("void-action-type").value = "VOID";
    $("void-refund-method").value = "ORIGINAL";
    $("void-reason").value = "";
    $("void-mgr-pin").value = "";
    const needsPin = state.user && state.user.role === "cashier";
    $("void-mgr-pin-wrap").classList.toggle("hidden", !needsPin);
    $("modal-void").classList.remove("hidden");
  }

  async function confirmVoidOrder() {
    const orderId = $("void-order-id").value;
    const reason = $("void-reason").value.trim();
    if (!reason) {
      showToast("Please enter a reason for GST Credit Note", "error");
      return;
    }
    const needsPin = state.user && state.user.role === "cashier";
    const managerPin = $("void-mgr-pin").value.trim();
    if (needsPin && !managerPin) {
      showToast("Manager or Owner PIN is required", "error");
      return;
    }
    try {
      const res = await api("POST", "/api/orders/" + orderId + "/void", {
        actionType: $("void-action-type").value,
        refundMethod: $("void-refund-method").value,
        reason,
        managerPin,
        printNow: true,
      });
      $("modal-void").classList.add("hidden");
      showToast("Issued Credit Note " + res.creditNote.creditNoteNumber, "ok");
      await loadInvoices();
      openSlipModal(
        "Credit Note " + res.creditNote.creditNoteNumber,
        res.creditNote.actionType + " of " + res.creditNote.originalInvoiceNumber,
        res.creditNote.receiptAscii,
        res.printResult,
        async () => {
          const r = await api("POST", "/api/credit-notes/" + res.creditNote.id + "/print", {});
          return r.printResult;
        }
      );
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  // ==================== OPEN TABLE TABS ====================

  async function loadOpenTabs() {
    try {
      const res = await api("GET", "/api/tabs");
      state.openTabs = res.tabs || [];
      updateTabsBadge();
      const grid = $("tabs-grid");
      if (!grid) return;
      grid.innerHTML = "";
      if (state.openTabs.length === 0) {
        grid.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;">No open table tabs. Tap "+ New Table Tab" or use "Hold Tab" from Counter POS.</div>';
        return;
      }
      state.openTabs.forEach((tab) => {
        const card = document.createElement("div");
        card.className = "tab-card";
        card.innerHTML =
          '<div class="tab-card-head">' +
            '<div>' +
              '<div class="tab-card-title">' + escapeHtml(tab.tabLabel) + '</div>' +
              '<div class="muted small">' + tab.guestCount + ' guests &bull; ' + tab.itemCount + ' items &bull; Opened ' + new Date(tab.createdAt).toLocaleTimeString() + '</div>' +
            '</div>' +
            '<div class="tab-card-total">' + fmtPaise(tab.totalGrossPaise) + '</div>' +
          '</div>' +
          '<div class="row-actions">' +
            (tab.unsentKotCount > 0 ? '<span class="badge badge-warn">' + tab.unsentKotCount + ' unsent KOT</span>' : '<span class="badge badge-ok">KOT Sent</span>') +
            (tab.notes ? '<span class="muted small">' + escapeHtml(tab.notes) + '</span>' : '') +
          '</div>';
        card.onclick = () => openTabDetailModal(tab.id);
        grid.appendChild(card);
      });
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function createNewTableTab() {
    const label = $("new-tab-label").value.trim();
    if (!label) { showToast("Enter a table or guest name", "error"); return; }
    try {
      const res = await api("POST", "/api/tabs", {
        tabLabel: label,
        guestCount: Number($("new-tab-guests").value) || 2,
        notes: $("new-tab-notes").value.trim(),
      });
      $("modal-new-tab").classList.add("hidden");
      $("new-tab-label").value = "";
      $("new-tab-notes").value = "";
      await loadOpenTabs();
      setPosTabMode(res.tab);
      switchView("pos");
      showToast("Opened Tab '" + res.tab.tabLabel + "' — tap items to add round", "ok");
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  async function openTabDetailModal(tabId) {
    try {
      const res = await api("GET", "/api/tabs/" + tabId);
      const tab = res.tab;
      state.activeDetailTab = tab;
      state.tdDiscountType = tab.discountType || "NONE";
      state.tdPaymentMethod = "CASH";
      state.tdSplitLegs = [
        { method: "CASH", amountInr: "", paymentRef: "" },
        { method: "UPI", amountInr: "", paymentRef: "" },
      ];
      $("td-cash-tendered").value = "";
      $("td-pay-ref").value = "";
      $("td-disc-val").value = tab.discountValue
        ? (tab.discountType === "PERCENT" ? (tab.discountValue / 100) : paiseToInrStr(tab.discountValue))
        : "";
      $("td-disc-reason").value = tab.discountReason || "";
      setTdDiscountUI(state.tdDiscountType);
      setTdPaymentUI("CASH");
      renderTabDetailModal();
      $("modal-tab-detail").classList.remove("hidden");
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function computeTdTotals() {
    const tab = state.activeDetailTab;
    if (!tab) return { subtotal: 0, discountPaise: 0, discountValueArg: 0, scPaise: 0, cgst: 0, sgst: 0, grandTotal: 0 };
    const defaultGstBps = state.outlet ? state.outlet.defaultGstBps : 500;
    const scEnabled = state.outlet ? !!state.outlet.serviceChargeEnabled : false;
    const scBps = state.outlet ? (state.outlet.serviceChargeBps || 0) : 0;

    let subtotal = 0;
    const buckets = new Map();
    for (const it of (tab.items || [])) {
      subtotal += it.lineSubtotalPaise;
      const rate = (it.gstRateBps !== null && it.gstRateBps !== undefined) ? it.gstRateBps : defaultGstBps;
      buckets.set(rate, (buckets.get(rate) || 0) + it.lineSubtotalPaise);
    }

    let discountPaise = 0;
    let discountValueArg = 0;
    const rawVal = $("td-disc-val").value;
    if (state.tdDiscountType === "PERCENT") {
      const bps = Math.min(10000, Math.max(0, Math.round((Number(rawVal) || 0) * 100)));
      discountValueArg = bps;
      discountPaise = roundHalfUpDiv(subtotal * bps, 10000);
    } else if (state.tdDiscountType === "FLAT") {
      const flat = inrToPaise(rawVal);
      discountValueArg = flat;
      discountPaise = Math.min(flat, subtotal);
    }
    const discounted = subtotal - discountPaise;
    const scPaise = (scEnabled && scBps > 0) ? roundHalfUpDiv(discounted * scBps, 10000) : 0;
    const taxable = discounted + scPaise;
    let cgst = 0, sgst = 0;
    if (buckets.size === 1) {
      const rate = buckets.keys().next().value;
      if (rate > 0 && taxable > 0) {
        cgst = roundHalfUpDiv(taxable * rate, 20000);
        sgst = roundHalfUpDiv(taxable * rate, 20000);
      }
    } else if (taxable > 0 && subtotal > 0) {
      for (const [rate, sub] of buckets.entries()) {
        const share = roundHalfUpDiv(taxable * sub, subtotal);
        if (rate > 0 && share > 0) {
          cgst += roundHalfUpDiv(share * rate, 20000);
          sgst += roundHalfUpDiv(share * rate, 20000);
        }
      }
    }
    return { subtotal, discountPaise, discountValueArg, scPaise, taxable, cgst, sgst, grandTotal: taxable + cgst + sgst };
  }

  function renderTabDetailModal() {
    const tab = state.activeDetailTab;
    if (!tab) return;
    $("td-title").textContent = "Tab: " + tab.tabLabel;
    $("td-sub").textContent = tab.guestCount + " guests • Opened by " + tab.openedByName + " at " + new Date(tab.createdAt).toLocaleTimeString();

    const list = $("td-items-list");
    list.innerHTML = "";
    if (!tab.items || tab.items.length === 0) {
      list.innerHTML = '<div class="empty-state">No items on this tab yet. Tap "+ Add Items (POS)".</div>';
    } else {
      tab.items.forEach((it) => {
        const modsTxt = (it.modifiers || []).map((m) => m.name).join(", ");
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML =
          '<div>' +
            '<div><strong>' + it.quantity + 'x ' + escapeHtml(it.name) + '</strong> ' +
              '<span class="badge badge-' + escapeHtml(it.station) + '">' + escapeHtml(it.station) + '</span> ' +
              (it.kotSent ? '<span class="badge badge-ok">KOT Sent</span>' : '<span class="badge badge-warn">Unsent</span>') +
            '</div>' +
            (modsTxt ? '<div class="muted small">+ ' + escapeHtml(modsTxt) + '</div>' : '') +
            (it.notes ? '<div class="muted small">Note: ' + escapeHtml(it.notes) + '</div>' : '') +
          '</div>' +
          '<div class="row-actions">' +
            '<strong>' + fmtPaise(it.lineSubtotalPaise) + '</strong>' +
            '<button class="btn btn-danger btn-sm">Remove</button>' +
          '</div>';
        row.querySelector("button").onclick = async () => {
          let qs = "";
          if (it.kotSent && state.user && state.user.role === "cashier") {
            const mgrPin = window.prompt("This item was already sent to kitchen. Enter Manager/Owner PIN to remove:");
            if (!mgrPin) return;
            qs = "?managerPin=" + encodeURIComponent(mgrPin.trim());
          }
          try {
            const r = await api("DELETE", "/api/tabs/" + tab.id + "/items/" + it.id + qs);
            state.activeDetailTab = r.tab;
            renderTabDetailModal();
            loadOpenTabs();
          } catch (e) { showToast(e.message, "error"); }
        };
        list.appendChild(row);
      });
    }

    renderTdTotals();
  }

  function renderTdTotals() {
    const t = computeTdTotals();
    let html = '<div class="tot-line"><span>Subtotal</span><span>' + fmtPaise(t.subtotal) + '</span></div>';
    if (t.discountPaise > 0) html += '<div class="tot-line" style="color:#b45309;"><span>Discount</span><span>-' + fmtPaise(t.discountPaise) + '</span></div>';
    if (t.scPaise > 0) html += '<div class="tot-line"><span>Service Charge</span><span>' + fmtPaise(t.scPaise) + '</span></div>';
    if (t.cgst > 0 || t.sgst > 0) {
      html += '<div class="tot-line"><span>CGST</span><span>' + fmtPaise(t.cgst) + '</span></div>';
      html += '<div class="tot-line"><span>SGST</span><span>' + fmtPaise(t.sgst) + '</span></div>';
    }
    html += '<div class="tot-line tot-grand"><span>Grand Total</span><span>' + fmtPaise(t.grandTotal) + '</span></div>';
    $("td-totals-box").innerHTML = html;

    const tendered = inrToPaise($("td-cash-tendered").value);
    const lbl = $("td-change-label");
    if (state.tdPaymentMethod === "CASH" && tendered > 0) {
      if (tendered < t.grandTotal) {
        lbl.textContent = "Short by " + fmtPaise(t.grandTotal - tendered);
        lbl.style.color = "#b91c1c";
      } else {
        lbl.textContent = "Change due: " + fmtPaise(tendered - t.grandTotal);
        lbl.style.color = "#15803d";
      }
    } else {
      lbl.textContent = "";
    }
    if (state.tdPaymentMethod === "SPLIT") {
      updateSplitBalanceUI(state.tdSplitLegs, t.grandTotal, "td-split-balance");
    }
  }

  function setTdDiscountUI(type) {
    state.tdDiscountType = type;
    document.querySelectorAll("#td-disc-group .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tddisc === type);
    });
    $("td-disc-inputs").classList.toggle("hidden", type === "NONE");
    if (type === "NONE") { $("td-disc-val").value = ""; $("td-disc-reason").value = ""; }
    renderTdTotals();
  }

  function setTdPaymentUI(method) {
    state.tdPaymentMethod = method;
    document.querySelectorAll("#td-pay-group .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tdpay === method);
    });
    $("td-pay-cash-box").classList.toggle("hidden", method !== "CASH");
    $("td-pay-ref-box").classList.toggle("hidden", method !== "CARD" && method !== "UPI");
    $("td-split-box").classList.toggle("hidden", method !== "SPLIT");
    if (method === "SPLIT") {
      renderSplitLegsEditor(state.tdSplitLegs, "td-split-legs", "td-split-balance", () => computeTdTotals().grandTotal);
    }
    renderTdTotals();
  }

  async function settleActiveTab(printNow) {
    const tab = state.activeDetailTab;
    if (!tab || !tab.items || tab.items.length === 0) {
      showToast("Add items before settling this tab", "error");
      return;
    }
    const t = computeTdTotals();
    const reason = $("td-disc-reason").value.trim();
    if (t.discountPaise > 0 && !reason) {
      showToast("Please enter a discount reason", "error");
      return;
    }
    let payFields;
    try {
      payFields = buildPaymentPayload(state.tdPaymentMethod, t.grandTotal, "td-cash-tendered", "td-pay-ref", state.tdSplitLegs);
    } catch (e) {
      showToast(e.message, "error");
      return;
    }

    try {
      const payload = Object.assign({
        discountType: t.discountPaise > 0 ? state.tdDiscountType : "NONE",
        discountValue: t.discountPaise > 0 ? t.discountValueArg : 0,
        discountReason: t.discountPaise > 0 ? reason : "",
        printNow,
        fireUnsentKot: true,
      }, payFields);
      const res = await api("POST", "/api/tabs/" + tab.id + "/settle", payload);
      $("modal-tab-detail").classList.add("hidden");
      state.activeDetailTab = null;
      await loadOpenTabs();
      const outlet = await api("GET", "/api/setup/outlet");
      state.outlet = outlet;
      $("pos-next-inv").textContent = "Next Inv: " + outlet.nextInvoicePreview;
      openReceiptModal(res.order, res.printResult);
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  // ==================== KDS VIEW (EMBEDDED) ====================

  async function loadKdsTickets() {
    try {
      const res = await api("GET", "/api/kds/tickets?station=" + encodeURIComponent(state.kdsStation) + "&includeServed=" + state.kdsShowServed);
      const tickets = res.tickets || [];
      const grid = $("kds-tickets-grid");
      grid.innerHTML = "";
      if (tickets.length === 0) {
        grid.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;">No active kitchen tickets. New orders &amp; tab rounds appear here and on ' + escapeHtml(state.kdsUrl) + '.</div>';
        return;
      }
      const nowMs = Date.now();
      tickets.forEach((t) => {
        const mins = Math.max(0, Math.floor((nowMs - new Date(t.createdAt).getTime()) / 60000));
        const timerCls = mins >= 12 ? "kds-timer-late" : (mins >= 5 ? "kds-timer-warn" : "kds-timer-ok");
        const stCls = t.status === "NEW" ? "kds-new" : (t.status === "PREPARING" ? "kds-preparing" : (t.status === "READY" ? "kds-ready" : ""));

        let nextBtnHtml = "";
        if (t.status === "NEW") nextBtnHtml = '<button class="btn btn-primary btn-sm flex-1" data-next="PREPARING">Start Prep</button>';
        else if (t.status === "PREPARING") nextBtnHtml = '<button class="btn btn-primary btn-sm flex-1" data-next="READY">Mark Ready</button>';
        else if (t.status === "READY") nextBtnHtml = '<button class="btn btn-secondary btn-sm flex-1" data-next="SERVED">Mark Served</button>';

        const card = document.createElement("div");
        card.className = "kds-card " + stCls;
        card.innerHTML =
          '<div class="kds-card-head">' +
            '<div>' +
              '<div style="font-weight:800;font-size:16px;">KOT #' + String(t.kotNumber).padStart(3, "0") + ' &mdash; ' + escapeHtml(t.orderLabel) + '</div>' +
              '<div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;">' +
                '<span class="badge badge-' + escapeHtml(t.station) + '">' + escapeHtml(t.station) + '</span>' +
                '<span class="badge badge-mod">' + escapeHtml(t.status) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="' + timerCls + '">' + mins + 'm</div>' +
          '</div>' +
          '<div class="kds-items-list">' +
            (t.items || []).map((it) =>
              '<div>' +
                '<div class="kds-item-line">' + it.quantity + 'x ' + escapeHtml(it.name) + '</div>' +
                (it.modifiersText ? '<div class="kds-item-sub">+ ' + escapeHtml(it.modifiersText) + '</div>' : '') +
                (it.notes ? '<div class="kds-item-sub" style="color:#b91c1c;font-weight:700;">NOTE: ' + escapeHtml(it.notes) + '</div>' : '') +
              '</div>'
            ).join("") +
          '</div>' +
          '<div class="row-actions">' +
            nextBtnHtml +
            '<button class="btn btn-secondary btn-sm" data-print="1">Print KOT</button>' +
          '</div>';
        const nb = card.querySelector("[data-next]");
        if (nb) {
          nb.onclick = async () => {
            await api("POST", "/api/kds/tickets/" + t.id + "/status", { status: nb.dataset.next });
            loadKdsTickets();
          };
        }
        card.querySelector("[data-print]").onclick = async () => {
          try {
            const pr = await api("POST", "/api/kds/tickets/" + t.id + "/print", {});
            openSlipModal("KOT #" + String(t.kotNumber).padStart(3, "0"), t.station.toUpperCase() + " • " + t.orderLabel, t.kotAscii, pr.printResult, null);
          } catch (e) { showToast(e.message, "error"); }
        };
        grid.appendChild(card);
      });
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  // ==================== REPORTS, SHIFT RECONCILIATION & BACKUP ====================

  function getTodayIstStr(offsetDays) {
    const d = new Date(Date.now() + (5.5 * 3600000) + ((offsetDays || 0) * 86400000));
    return d.toISOString().slice(0, 10);
  }

  async function loadReportsView() {
    if (!$("rep-from-date").value) {
      const today = getTodayIstStr(0);
      $("rep-from-date").value = today;
      $("rep-to-date").value = today;
    }
    await Promise.all([loadShiftPanel(), loadSalesReport()]);
  }

  async function loadShiftPanel() {
    try {
      const [cur, hist] = await Promise.all([
        api("GET", "/api/shifts/current"),
        api("GET", "/api/shifts?limit=10"),
      ]);
      state.currentShift = cur;
      const open = !!cur.hasOpenShift;
      $("shift-open-form").classList.toggle("hidden", open);
      $("shift-active-panel").classList.toggle("hidden", !open);
      const badge = $("shift-badge");
      if (open) {
        badge.className = "badge badge-ok";
        badge.textContent = "SHIFT OPEN";
        $("shift-status-sub").textContent = "Opened by " + cur.openedByName + " at " + new Date(cur.openedAt).toLocaleString();
        $("shift-kpis").innerHTML =
          kpiHtml("Opening Float", fmtPaise(cur.openingCashPaise)) +
          kpiHtml("Cash Sales", fmtPaise(cur.cashSalesPaise)) +
          kpiHtml("Cash Refunds", "-" + fmtPaise(cur.cashRefundsPaise)) +
          kpiHtml("Cash In / Out", "+" + fmtPaise(cur.cashInPaise) + " / -" + fmtPaise(cur.cashOutPaise)) +
          kpiHtml("Expected Cash", fmtPaise(cur.expectedCashPaise)) +
          kpiHtml("Shift Net Sales", fmtPaise(cur.netSalesPaise));

        const mWrap = $("shift-movements-list");
        mWrap.innerHTML = "";
        (cur.movements || []).forEach((m) => {
          const row = document.createElement("div");
          row.className = "list-row";
          row.innerHTML =
            '<div><strong>' + (m.movementType === "CASH_IN" ? "+ " : "- ") + fmtPaise(m.amountPaise) + '</strong> ' +
            '<span class="small">' + escapeHtml(m.reason) + '</span></div>' +
            '<span class="muted small">' + escapeHtml(m.operatorName) + '</span>';
          mWrap.appendChild(row);
        });
        updateShiftVariancePreview();
      } else {
        badge.className = "badge badge-warn";
        badge.textContent = "NO OPEN SHIFT";
        $("shift-status-sub").textContent = "Open a shift at start of day to track cash drawer float, petty cash, and closing variance.";
      }

      const hWrap = $("shifts-history-list");
      hWrap.innerHTML = "";
      const closedList = (hist.shifts || []).filter((s) => s.status === "CLOSED");
      if (closedList.length === 0) {
        hWrap.innerHTML = '<div class="muted small">No closed shifts yet.</div>';
      } else {
        closedList.forEach((s) => {
          const varColor = s.variancePaise === 0 ? "#15803d" : (s.variancePaise > 0 ? "#b45309" : "#b91c1c");
          const row = document.createElement("div");
          row.className = "list-row";
          row.innerHTML =
            '<div>' +
              '<div><strong>' + new Date(s.openedAt).toLocaleDateString() + '</strong> &bull; Net Sales ' + fmtPaise(s.netSalesPaise) +
                ' <span class="small" style="color:' + varColor + ';font-weight:700;">(Cash Var: ' + (s.variancePaise > 0 ? "+" : "") + fmtPaise(s.variancePaise) + ')</span></div>' +
              '<div class="muted small">Closed by ' + escapeHtml(s.closedByName) + ' at ' + new Date(s.closedAt).toLocaleString() + '</div>' +
            '</div>' +
            '<button class="btn btn-secondary btn-sm">Z-Report</button>';
          row.querySelector("button").onclick = () => openSlipModal(
            "Shift Z-Report",
            "Closed by " + s.closedByName,
            s.zReportAscii,
            null,
            async () => {
              const r = await api("POST", "/api/reports/print-z", { zReportAscii: s.zReportAscii });
              return r.printResult;
            }
          );
          hWrap.appendChild(row);
        });
      }
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function updateShiftVariancePreview() {
    const el = $("shift-variance-preview");
    if (!state.currentShift || !state.currentShift.hasOpenShift) { el.textContent = ""; return; }
    const raw = $("inp-counted-cash").value;
    if (raw === "") { el.textContent = "Expected in drawer: " + fmtPaise(state.currentShift.expectedCashPaise); el.style.color = "#6b645c"; return; }
    const counted = inrToPaise(raw);
    const diff = counted - state.currentShift.expectedCashPaise;
    if (diff === 0) { el.textContent = "Exact match (Rs. 0.00 variance)"; el.style.color = "#15803d"; }
    else if (diff > 0) { el.textContent = "Over by +" + fmtPaise(diff); el.style.color = "#b45309"; }
    else { el.textContent = "Short by " + fmtPaise(diff); el.style.color = "#b91c1c"; }
  }

  async function loadSalesReport() {
    const from = $("rep-from-date").value || getTodayIstStr(0);
    const to = $("rep-to-date").value || from;
    try {
      const r = await api("GET", "/api/reports/summary?from=" + encodeURIComponent(from) + "&to=" + encodeURIComponent(to));
      state.lastReport = r;
      $("report-kpis").innerHTML =
        kpiHtml("Net Sales", fmtPaise(r.netSalesPaise)) +
        kpiHtml("Paid Invoices", String(r.completedOrderCount)) +
        kpiHtml("Voids / Refunds", r.voidRefundCount + " (-" + fmtPaise(r.creditNotesTotalPaise) + ")") +
        kpiHtml("Net Taxable", fmtPaise(r.netTaxablePaise)) +
        kpiHtml("Net GST (C+S)", fmtPaise(r.netGstPaise)) +
        kpiHtml("Discounts", "-" + fmtPaise(r.totalDiscountPaise));

      $("report-breakdown-list").innerHTML =
        '<div class="list-row"><strong>Cash Sales</strong><span>' + fmtPaise(r.cashSalesPaise) + '</span></div>' +
        '<div class="list-row"><strong>UPI Sales</strong><span>' + fmtPaise(r.upiSalesPaise) + '</span></div>' +
        '<div class="list-row"><strong>Card Sales</strong><span>' + fmtPaise(r.cardSalesPaise) + '</span></div>' +
        '<div class="list-row"><strong>Food / Beverage / Dessert (Pre-tax)</strong><span>' +
          fmtPaise(r.foodSalesPaise) + ' / ' + fmtPaise(r.beverageSalesPaise) + ' / ' + fmtPaise(r.dessertSalesPaise) + '</span></div>';
      $("report-z-ascii").textContent = r.zReportAscii || "";
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function kpiHtml(label, val) {
    return '<div class="kpi-card"><div class="kpi-label">' + escapeHtml(label) + '</div><div class="kpi-val">' + escapeHtml(val) + '</div></div>';
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  async function downloadProtectedFile(url, fallbackFilename, mimeType) {
    try {
      const res = await fetch(url, { headers: { "X-POS-Token": state.token } });
      if (!res.ok) {
        let msg = "Download failed (" + res.status + ")";
        try { const j = await res.json(); if (j.error) msg = j.error; } catch (_) {}
        throw new Error(msg);
      }
      const cd = res.headers.get("Content-Disposition") || "";
      const m = cd.match(/filename="([^"]+)"/);
      const filename = m ? m[1] : fallbackFilename;
      const buf = await res.arrayBuffer();

      if (window.AndroidPos && typeof window.AndroidPos.saveFile === "function") {
        const b64 = arrayBufferToBase64(buf);
        const out = window.AndroidPos.saveFile(filename, mimeType, b64, true);
        if (String(out).startsWith("OK:")) {
          showToast("Saved " + out.slice(3), "ok");
        } else {
          throw new Error(String(out));
        }
      } else {
        const blob = new Blob([buf], { type: mimeType });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        showToast("Downloaded " + filename, "ok");
      }
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function openSlipModal(title, sub, ascii, printResult, onPrintFn) {
    $("slip-modal-title").textContent = title || "58mm Slip";
    $("slip-modal-sub").textContent = sub || "";
    $("slip-modal-ascii").textContent = ascii || "";
    state.activeSlipPrintFn = onPrintFn || null;
    $("btn-slip-print").classList.toggle("hidden", !onPrintFn);

    const banner = $("slip-print-status");
    if (!printResult) {
      banner.classList.add("hidden");
    } else {
      banner.classList.remove("hidden");
      if (printResult.printed) {
        banner.className = "status-banner status-ok";
        banner.textContent = "Printed: " + printResult.message;
      } else if (printResult.skipped) {
        banner.className = "status-banner status-warn";
        banner.textContent = printResult.message;
      } else {
        banner.className = "status-banner status-err";
        banner.textContent = printResult.message;
      }
    }
    $("modal-slip").classList.remove("hidden");
  }

  // ==================== SETUP SCREENS ====================

  function renderSetupTab(tab) {
    state.activeSetupTab = tab;
    document.querySelectorAll("#setup-tabs .pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.setuptab === tab);
    });
    ["outlet", "menu", "stations", "staff", "printer"].forEach((t) => {
      $("setup-" + t).classList.toggle("hidden", t !== tab);
    });

    if (tab === "outlet") populateOutletForm();
    if (tab === "menu") renderSetupMenu();
    if (tab === "stations") renderSetupStations();
    if (tab === "staff") loadSetupStaff();
    if (tab === "printer") populatePrinterForm();
  }

  function populateOutletForm() {
    const o = state.outlet;
    if (!o) return;
    $("set-outlet-name").value = o.outletName || "";
    $("set-gstin").value = o.gstin || "";
    $("set-addr1").value = o.addressLine1 || "";
    $("set-addr2").value = o.addressLine2 || "";
    $("set-phone").value = o.phone || "";
    $("set-series").value = o.invoiceSeries || "AM";
    $("set-gst-pct").value = ((o.defaultGstBps || 0) / 100).toString();
    $("set-sc-enabled").checked = !!o.serviceChargeEnabled;
    $("set-sc-pct").value = ((o.serviceChargeBps || 0) / 100).toString();
    $("set-footer").value = o.receiptFooter || "";
    $("set-next-inv-hint").textContent = "Next invoice: " + o.nextInvoicePreview + " (" + o.nextInvoicePreview.length + "/16 chars)";
  }

  async function saveOutletSettings() {
    try {
      const updated = await api("PUT", "/api/setup/outlet", {
        outletName: $("set-outlet-name").value.trim(),
        gstin: $("set-gstin").value.trim(),
        addressLine1: $("set-addr1").value.trim(),
        addressLine2: $("set-addr2").value.trim(),
        phone: $("set-phone").value.trim(),
        invoiceSeries: $("set-series").value.trim(),
        defaultGstBps: Math.round((Number($("set-gst-pct").value) || 0) * 100),
        serviceChargeEnabled: $("set-sc-enabled").checked,
        serviceChargeBps: Math.round((Number($("set-sc-pct").value) || 0) * 100),
        receiptFooter: $("set-footer").value.trim(),
      });
      state.outlet = updated;
      $("topbar-outlet").textContent = updated.outletName;
      $("pos-next-inv").textContent = "Next Inv: " + updated.nextInvoicePreview;
      populateOutletForm();
      renderCart();
      showToast("Outlet & GST settings saved", "ok");
    } catch (e) {
      showToast(e.message, "error");
    }
  }

  function renderSetupMenu() {
    const catWrap = $("setup-categories-list");
    catWrap.innerHTML = "";
    state.categories.forEach((c) => {
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML =
        '<div><strong>' + escapeHtml(c.name) + '</strong> ' +
        '<span class="badge badge-' + escapeHtml(c.defaultStation) + '">' + escapeHtml(c.defaultStation) + '</span></div>' +
        '<div class="row-actions">' +
          '<button class="btn btn-secondary btn-sm" data-act="edit">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-act="del">Del</button>' +
        '</div>';
      row.querySelector('[data-act="edit"]').onclick = () => openCategoryModal(c);
      row.querySelector('[data-act="del"]').onclick = async () => {
        try {
          await api("DELETE", "/api/menu/categories/" + c.id);
          await refreshMenu();
          showToast("Category removed", "ok");
        } catch (e) { showToast(e.message, "error"); }
      };
      catWrap.appendChild(row);
    });

    const itemWrap = $("setup-items-list");
    itemWrap.innerHTML = "";
    const catMap = Object.fromEntries(state.categories.map((c) => [c.id, c.name]));
    state.items.forEach((it) => {
      const row = document.createElement("div");
      row.className = "list-row";
      const modsTxt = (it.modifiers || []).map((m) => m.name + (m.pricePaise ? " (+" + fmtPaise(m.pricePaise) + ")" : "")).join(", ");
      row.innerHTML =
        '<div>' +
          '<div><strong>' + escapeHtml(it.name) + '</strong> &mdash; ' + fmtPaise(it.pricePaise) +
          ' <span class="badge badge-' + escapeHtml(it.station) + '">' + escapeHtml(it.station) + '</span></div>' +
          '<div class="muted small">' + escapeHtml(catMap[it.categoryId] || "") +
          (modsTxt ? " &bull; Mods: " + escapeHtml(modsTxt) : "") + '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<button class="btn btn-secondary btn-sm" data-act="86">' + (it.isAvailable ? "86 Item" : "Mark Avail") + '</button>' +
          '<button class="btn btn-secondary btn-sm" data-act="edit">Edit</button>' +
          '<button class="btn btn-danger btn-sm" data-act="del">Del</button>' +
        '</div>';
      row.querySelector('[data-act="86"]').onclick = async () => {
        try {
          await api("POST", "/api/menu/items/" + it.id + "/toggle-availability");
          await refreshMenu();
        } catch (e) { showToast(e.message, "error"); }
      };
      row.querySelector('[data-act="edit"]').onclick = () => openItemModal(it);
      row.querySelector('[data-act="del"]').onclick = async () => {
        try {
          await api("DELETE", "/api/menu/items/" + it.id);
          await refreshMenu();
          showToast("Menu item deleted", "ok");
        } catch (e) { showToast(e.message, "error"); }
      };
      itemWrap.appendChild(row);
    });
  }

  async function refreshMenu() {
    const m = await api("GET", "/api/menu");
    state.categories = m.categories || [];
    state.items = m.items || [];
    state.stations = m.stations || [];
    renderPosFilters();
    renderPosMenu();
    if (state.activeView === "setup" && state.activeSetupTab === "menu") renderSetupMenu();
  }

  function openCategoryModal(cat) {
    $("cat-modal-title").textContent = cat ? "Edit Category" : "Add Category";
    $("cat-id").value = cat ? cat.id : "";
    $("cat-name").value = cat ? cat.name : "";
    $("cat-station").value = cat ? cat.defaultStation : "food";
    $("cat-sort").value = cat ? cat.sortOrder : 10;
    $("modal-category").classList.remove("hidden");
  }

  async function saveCategory() {
    try {
      await api("POST", "/api/menu/categories", {
        id: $("cat-id").value,
        name: $("cat-name").value.trim(),
        defaultStation: $("cat-station").value,
        sortOrder: Number($("cat-sort").value) || 10,
      });
      $("modal-category").classList.add("hidden");
      await refreshMenu();
      showToast("Category saved", "ok");
    } catch (e) { showToast(e.message, "error"); }
  }

  function openItemModal(item) {
    $("item-modal-title").textContent = item ? "Edit Menu Item" : "Add Menu Item";
    $("item-id").value = item ? item.id : "";
    $("item-name").value = item ? item.name : "";
    $("item-price-inr").value = item ? paiseToInrStr(item.pricePaise) : "";
    $("item-desc").value = item ? (item.description || "") : "";
    $("item-gst-pct").value = (item && item.gstRateBps !== null && item.gstRateBps !== undefined) ? (item.gstRateBps / 100) : "";

    const catSel = $("item-category");
    catSel.innerHTML = "";
    state.categories.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.name;
      catSel.appendChild(opt);
    });
    if (item) {
      catSel.value = item.categoryId;
      $("item-station").value = item.station;
    } else if (state.categories.length > 0) {
      catSel.value = state.categories[0].id;
      $("item-station").value = state.categories[0].defaultStation;
    }

    const modWrap = $("item-modifiers-editor");
    modWrap.innerHTML = "";
    (item ? item.modifiers || [] : []).forEach((m) => addModifierEditorRow(m.name, paiseToInrStr(m.pricePaise)));
    $("modal-item").classList.remove("hidden");
  }

  function addModifierEditorRow(name, priceInr) {
    const row = document.createElement("div");
    row.className = "mod-edit-row";
    row.innerHTML =
      '<input type="text" class="input input-sm mod-name" placeholder="Modifier name (e.g. Oat Milk)" value="' + escapeHtml(name || "") + '" />' +
      '<input type="number" class="input input-sm mod-price" min="0" step="0.50" placeholder="+Rs." value="' + escapeHtml(priceInr || "0.00") + '" />' +
      '<button type="button" class="btn btn-danger btn-sm">X</button>';
    row.querySelector("button").onclick = () => row.remove();
    $("item-modifiers-editor").appendChild(row);
  }

  async function saveMenuItem() {
    const modRows = Array.from($("item-modifiers-editor").querySelectorAll(".mod-edit-row"));
    const modifiers = modRows
      .map((r) => ({
        name: r.querySelector(".mod-name").value.trim(),
        pricePaise: inrToPaise(r.querySelector(".mod-price").value),
        isAvailable: true,
      }))
      .filter((m) => m.name.length > 0);

    const gstRaw = $("item-gst-pct").value.trim();
    const gstRateBps = gstRaw === "" ? null : Math.round(Number(gstRaw) * 100);

    try {
      await api("POST", "/api/menu/items", {
        id: $("item-id").value,
        categoryId: $("item-category").value,
        name: $("item-name").value.trim(),
        description: $("item-desc").value.trim(),
        pricePaise: inrToPaise($("item-price-inr").value),
        station: $("item-station").value,
        gstRateBps,
        isAvailable: true,
        modifiers,
      });
      $("modal-item").classList.add("hidden");
      await refreshMenu();
      showToast("Menu item saved", "ok");
    } catch (e) { showToast(e.message, "error"); }
  }

  function renderSetupStations() {
    const wrap = $("setup-stations-list");
    wrap.innerHTML = "";
    state.stations.forEach((st) => {
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML =
        '<div style="flex:1;min-width:220px;">' +
          '<div style="margin-bottom:6px;"><span class="badge badge-' + escapeHtml(st.code) + '">' + escapeHtml(st.code) + '</span></div>' +
          '<div class="form-grid">' +
            '<input type="text" class="input input-sm st-name" value="' + escapeHtml(st.name) + '" placeholder="Station display name" />' +
            '<input type="text" class="input input-sm st-note" value="' + escapeHtml(st.printerNote || "") + '" placeholder="Description / prep note" />' +
          '</div>' +
        '</div>' +
        '<div class="row-actions">' +
          '<label class="inline-check"><input type="checkbox" class="st-active" ' + (st.isActive ? "checked" : "") + ' /> Active</label>' +
          '<button class="btn btn-primary btn-sm">Save</button>' +
        '</div>';
      row.querySelector("button").onclick = async () => {
        try {
          await api("PUT", "/api/setup/stations/" + st.code, {
            name: row.querySelector(".st-name").value.trim(),
            printerNote: row.querySelector(".st-note").value.trim(),
            isActive: row.querySelector(".st-active").checked,
          });
          await refreshMenu();
          showToast("Station '" + st.code + "' updated", "ok");
        } catch (e) { showToast(e.message, "error"); }
      };
      wrap.appendChild(row);
    });
  }

  async function loadSetupStaff() {
    try {
      const res = await api("GET", "/api/setup/staff");
      state.staff = res.staff || [];
      const wrap = $("setup-staff-list");
      wrap.innerHTML = "";
      state.staff.forEach((u) => {
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML =
          '<div><strong>' + escapeHtml(u.name) + '</strong> ' +
          '<span class="badge badge-mod">' + escapeHtml(u.role) + '</span> ' +
          (u.isActive ? '' : '<span class="badge" style="background:#fee2e2;color:#b91c1c;">Inactive</span>') +
          '</div>' +
          '<button class="btn btn-secondary btn-sm">Edit / Reset PIN</button>';
        row.querySelector("button").onclick = () => openStaffModal(u);
        wrap.appendChild(row);
      });
    } catch (e) { showToast(e.message, "error"); }
  }

  function openStaffModal(u) {
    $("staff-modal-title").textContent = u ? "Edit Staff Member" : "Add Staff Member";
    $("staff-id").value = u ? u.id : "";
    $("staff-name").value = u ? u.name : "";
    $("staff-role").value = u ? u.role : "cashier";
    $("staff-pin").value = "";
    $("staff-pin-label").textContent = u ? "New PIN (leave blank to keep current)" : "PIN (4-8 digits) *";
    $("staff-active").checked = u ? !!u.isActive : true;
    $("modal-staff").classList.remove("hidden");
  }

  async function saveStaff() {
    try {
      await api("POST", "/api/setup/staff", {
        id: $("staff-id").value,
        name: $("staff-name").value.trim(),
        role: $("staff-role").value,
        pin: $("staff-pin").value.trim(),
        isActive: $("staff-active").checked,
      });
      $("modal-staff").classList.add("hidden");
      await loadSetupStaff();
      showToast("Staff account saved", "ok");
    } catch (e) { showToast(e.message, "error"); }
  }

  function populatePrinterForm() {
    const p = state.printer;
    if (!p) return;
    $("set-printer-mode").value = p.mode || "none";
    $("set-printer-host").value = p.networkHost || "";
    $("set-printer-port").value = p.networkPort || 9100;
    $("set-bt-addr").value = p.bluetoothAddress || "";
    $("set-bt-name").value = p.bluetoothName || "";
    $("set-auto-print").checked = !!p.autoPrint;
    $("set-cash-drawer").checked = !!p.openCashDrawer;
    $("set-auto-print-kot").checked = !!p.autoPrintKot;
    togglePrinterModeFields();
  }

  function togglePrinterModeFields() {
    const mode = $("set-printer-mode").value;
    $("printer-net-fields").classList.toggle("hidden", mode !== "network");
    $("printer-bt-fields").classList.toggle("hidden", mode !== "bluetooth");
  }

  async function savePrinterSettings() {
    try {
      const saved = await api("PUT", "/api/setup/printer", {
        mode: $("set-printer-mode").value,
        networkHost: $("set-printer-host").value.trim(),
        networkPort: Number($("set-printer-port").value) || 9100,
        bluetoothAddress: $("set-bt-addr").value.trim(),
        bluetoothName: $("set-bt-name").value.trim(),
        autoPrint: $("set-auto-print").checked,
        openCashDrawer: $("set-cash-drawer").checked,
        autoPrintKot: $("set-auto-print-kot").checked,
      });
      state.printer = saved;
      showToast("Printer settings saved", "ok");
    } catch (e) { showToast(e.message, "error"); }
  }

  async function loadPairedBluetooth() {
    const list = $("bt-devices-list");
    list.innerHTML = '<div class="muted small">Checking paired Android Bluetooth devices...</div>';
    try {
      const res = await api("GET", "/api/setup/printer/bluetooth-devices");
      list.innerHTML = "";
      if (!res.available) {
        list.innerHTML = '<div class="status-banner status-warn">' + escapeHtml(res.error || "Bluetooth unavailable") + '</div>';
        return;
      }
      if (!res.devices || res.devices.length === 0) {
        list.innerHTML = '<div class="muted small">No paired devices found. Pair your 58mm printer in Android Bluetooth settings first.</div>';
        return;
      }
      res.devices.forEach((d) => {
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = '<div><strong>' + escapeHtml(d.name) + '</strong> <span class="muted small">' + escapeHtml(d.address) + '</span></div>' +
          '<button type="button" class="btn btn-secondary btn-sm">Select</button>';
        row.querySelector("button").onclick = () => {
          $("set-bt-addr").value = d.address;
          $("set-bt-name").value = d.name;
          showToast("Selected " + d.name, "ok");
        };
        list.appendChild(row);
      });
    } catch (e) {
      list.innerHTML = '<div class="status-banner status-err">' + escapeHtml(e.message) + '</div>';
    }
  }

  async function runPrinterTest() {
    try {
      const res = await api("POST", "/api/setup/printer/test", {});
      $("printer-test-output").classList.remove("hidden");
      $("printer-test-ascii").textContent = res.testSlipAscii;
      const pr = res.printResult;
      const st = $("printer-test-status");
      if (pr.printed) {
        st.className = "status-banner status-ok";
        st.textContent = "Test print sent: " + pr.message;
      } else if (pr.skipped) {
        st.className = "status-banner status-warn";
        st.textContent = pr.message;
      } else {
        st.className = "status-banner status-err";
        st.textContent = pr.message;
      }
    } catch (e) { showToast(e.message, "error"); }
  }

  function setDiscountTypeUI(type) {
    state.discountType = type;
    document.querySelectorAll("#disc-type-group .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.disctype === type);
    });
    $("disc-inputs").classList.toggle("hidden", type === "NONE");
    if (type === "NONE") {
      state.discountValue = 0;
      $("disc-value").value = "";
    }
    renderCart();
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ==================== EVENT BINDING ====================

  function bindEvents() {
    // Keypad
    document.querySelectorAll(".key-btn").forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        if (k === "clear") state.pinInput = "";
        else if (k === "back") state.pinInput = state.pinInput.slice(0, -1);
        else if (state.pinInput.length < 8) state.pinInput += k;
        renderPinDots();
      };
    });
    $("btn-pin-submit").onclick = submitPinLogin;
    $("btn-lock").onclick = lockPos;

    // Nav
    document.querySelectorAll(".nav-btn").forEach((b) => {
      b.onclick = () => switchView(b.dataset.view);
    });

    // POS filters & search
    $("pos-search").oninput = (e) => { state.searchQuery = e.target.value; renderPosMenu(); };
    document.querySelectorAll("#pos-station-filters .pill").forEach((p) => {
      p.onclick = () => {
        state.filterStation = p.dataset.station;
        document.querySelectorAll("#pos-station-filters .pill").forEach((x) => x.classList.toggle("active", x === p));
        renderPosMenu();
      };
    });

    // Cart actions
    $("btn-clear-cart").onclick = () => { state.cart = []; renderCart(); };
    document.querySelectorAll("[data-label]").forEach((ch) => {
      ch.onclick = () => { $("pos-order-label").value = ch.dataset.label; };
    });
    $("pos-cart-items").onclick = (e) => {
      const btn = e.target.closest(".qty-btn");
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      const item = state.cart[idx];
      if (!item) return;
      if (btn.dataset.act === "inc") item.quantity += 1;
      else {
        item.quantity -= 1;
        if (item.quantity <= 0) state.cart.splice(idx, 1);
      }
      renderCart();
    };

    // Discount controls
    document.querySelectorAll("#disc-type-group .seg-btn").forEach((b) => {
      b.onclick = () => setDiscountTypeUI(b.dataset.disctype);
    });
    $("disc-value").oninput = (e) => { state.discountValue = e.target.value; renderCart(); };
    document.querySelectorAll("[data-reason]").forEach((ch) => {
      ch.onclick = () => { $("disc-reason").value = ch.dataset.reason; };
    });

    // Payment mode
    document.querySelectorAll("#pay-mode-group .seg-btn").forEach((b) => {
      b.onclick = () => {
        state.paymentMethod = b.dataset.pay;
        document.querySelectorAll("#pay-mode-group .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
        $("pay-cash-box").classList.toggle("hidden", state.paymentMethod !== "CASH");
        $("pay-ref-box").classList.toggle("hidden", state.paymentMethod !== "CARD" && state.paymentMethod !== "UPI");
        $("pay-split-box").classList.toggle("hidden", state.paymentMethod !== "SPLIT");
        if (state.paymentMethod === "SPLIT") {
          renderSplitLegsEditor(state.posSplitLegs, "pos-split-legs", "pos-split-balance", () => computeLocalTotals().grandTotal);
        }
        updateCashChangePreview(computeLocalTotals().grandTotal);
      };
    });
    $("btn-pos-add-split").onclick = () => {
      state.posSplitLegs.push({ method: "CARD", amountInr: "", paymentRef: "" });
      renderSplitLegsEditor(state.posSplitLegs, "pos-split-legs", "pos-split-balance", () => computeLocalTotals().grandTotal);
    };
    $("pay-cash-tendered").oninput = () => updateCashChangePreview(computeLocalTotals().grandTotal);

    $("btn-checkout-print").onclick = () => submitOrder(true);
    $("btn-checkout-save").onclick = () => submitOrder(false);
    $("btn-hold-tab").onclick = holdCartAsNewTab;
    $("btn-exit-tab-mode").onclick = () => setPosTabMode(null);
    $("btn-send-tab-round").onclick = sendPosCartToActiveTab;
    $("btn-mod-confirm").onclick = confirmModifierModal;
    $("btn-rec-reprint").onclick = reprintActiveReceipt;
    $("btn-refresh-invoices").onclick = loadInvoices;

    // Void / Refund modal
    document.querySelectorAll("[data-voidreason]").forEach((ch) => {
      ch.onclick = () => { $("void-reason").value = ch.dataset.voidreason; };
    });
    $("btn-confirm-void").onclick = confirmVoidOrder;

    // Open Tabs
    $("btn-new-tab").onclick = () => { $("modal-new-tab").classList.remove("hidden"); };
    $("btn-refresh-tabs").onclick = loadOpenTabs;
    document.querySelectorAll("[data-tabquick]").forEach((ch) => {
      ch.onclick = () => { $("new-tab-label").value = ch.dataset.tabquick; };
    });
    $("btn-create-tab-confirm").onclick = createNewTableTab;
    $("btn-td-add-items").onclick = () => {
      if (!state.activeDetailTab) return;
      $("modal-tab-detail").classList.add("hidden");
      setPosTabMode(state.activeDetailTab);
      switchView("pos");
    };
    $("btn-td-fire-kot").onclick = async () => {
      if (!state.activeDetailTab) return;
      try {
        const res = await api("POST", "/api/tabs/" + state.activeDetailTab.id + "/kot", { printKot: true });
        state.activeDetailTab = res.tab;
        renderTabDetailModal();
        loadOpenTabs();
        showToast("Fired " + (res.kots ? res.kots.length : 0) + " KOT(s) to kitchen", "ok");
      } catch (e) { showToast(e.message, "error"); }
    };
    $("btn-td-provisional").onclick = async () => {
      if (!state.activeDetailTab) return;
      try {
        const res = await api("POST", "/api/tabs/" + state.activeDetailTab.id + "/provisional-bill", { printNow: true });
        openSlipModal(
          "Provisional Bill - " + res.tabLabel,
          "NOT A TAX INVOICE • Est. " + fmtPaise(res.totalGrossPaise),
          res.provisionalAscii,
          res.printResult,
          async () => {
            const pr = await api("POST", "/api/tabs/" + state.activeDetailTab.id + "/provisional-bill", { printNow: true });
            return pr.printResult;
          }
        );
      } catch (e) { showToast(e.message, "error"); }
    };
    $("btn-td-cancel-tab").onclick = async () => {
      if (!state.activeDetailTab) return;
      if (!window.confirm("Cancel Tab '" + state.activeDetailTab.tabLabel + "'?")) return;
      let managerPin = "";
      if (state.user && state.user.role === "cashier") {
        managerPin = window.prompt("If items were sent to kitchen, enter Manager/Owner PIN (or leave blank):") || "";
      }
      try {
        await api("POST", "/api/tabs/" + state.activeDetailTab.id + "/cancel", { managerPin: managerPin.trim() });
        $("modal-tab-detail").classList.add("hidden");
        state.activeDetailTab = null;
        await loadOpenTabs();
        showToast("Tab cancelled", "ok");
      } catch (e) { showToast(e.message, "error"); }
    };
    document.querySelectorAll("#td-disc-group .seg-btn").forEach((b) => {
      b.onclick = () => setTdDiscountUI(b.dataset.tddisc);
    });
    $("td-disc-val").oninput = renderTdTotals;
    document.querySelectorAll("#td-pay-group .seg-btn").forEach((b) => {
      b.onclick = () => setTdPaymentUI(b.dataset.tdpay);
    });
    $("td-cash-tendered").oninput = renderTdTotals;
    $("btn-td-add-split").onclick = () => {
      state.tdSplitLegs.push({ method: "CARD", amountInr: "", paymentRef: "" });
      renderSplitLegsEditor(state.tdSplitLegs, "td-split-legs", "td-split-balance", () => computeTdTotals().grandTotal);
    };
    $("btn-td-settle-print").onclick = () => settleActiveTab(true);
    $("btn-td-settle-save").onclick = () => settleActiveTab(false);

    // KDS view controls
    document.querySelectorAll("#kds-station-filters .pill").forEach((p) => {
      p.onclick = () => {
        state.kdsStation = p.dataset.kdsst;
        document.querySelectorAll("#kds-station-filters .pill").forEach((x) => x.classList.toggle("active", x === p));
        loadKdsTickets();
      };
    });
    $("kds-show-served").onchange = (e) => { state.kdsShowServed = e.target.checked; loadKdsTickets(); };
    $("btn-refresh-kds").onclick = loadKdsTickets;

    // Reports, Shift & Backup controls
    $("btn-refresh-reports").onclick = loadReportsView;
    $("btn-open-shift").onclick = async () => {
      try {
        await api("POST", "/api/shifts/open", { openingCashPaise: inrToPaise($("inp-opening-cash").value) });
        showToast("Shift opened", "ok");
        await loadShiftPanel();
      } catch (e) { showToast(e.message, "error"); }
    };
    $("btn-record-cm").onclick = async () => {
      try {
        await api("POST", "/api/shifts/movement", {
          movementType: $("inp-cm-type").value,
          amountPaise: inrToPaise($("inp-cm-amt").value),
          reason: $("inp-cm-reason").value.trim(),
        });
        $("inp-cm-amt").value = "";
        $("inp-cm-reason").value = "";
        showToast("Cash movement recorded", "ok");
        await loadShiftPanel();
      } catch (e) { showToast(e.message, "error"); }
    };
    $("inp-counted-cash").oninput = updateShiftVariancePreview;
    $("btn-close-shift").onclick = async () => {
      const raw = $("inp-counted-cash").value;
      if (raw === "") { showToast("Enter the physical counted cash in drawer", "error"); return; }
      try {
        const res = await api("POST", "/api/shifts/close", {
          countedCashPaise: inrToPaise(raw),
          closingNotes: $("inp-closing-notes").value.trim(),
          printNow: true,
        });
        $("inp-counted-cash").value = "";
        $("inp-closing-notes").value = "";
        showToast("Shift closed & Z-Report generated", "ok");
        await loadShiftPanel();
        openSlipModal(
          "Shift Z-Report",
          "Variance: " + fmtPaise(res.shift.variancePaise),
          res.shift.zReportAscii,
          res.printResult,
          async () => {
            const pr = await api("POST", "/api/reports/print-z", { zReportAscii: res.shift.zReportAscii });
            return pr.printResult;
          }
        );
      } catch (e) { showToast(e.message, "error"); }
    };
    $("btn-range-today").onclick = () => {
      const d = getTodayIstStr(0);
      $("rep-from-date").value = d; $("rep-to-date").value = d;
      loadSalesReport();
    };
    $("btn-range-yesterday").onclick = () => {
      const d = getTodayIstStr(-1);
      $("rep-from-date").value = d; $("rep-to-date").value = d;
      loadSalesReport();
    };
    $("btn-range-month").onclick = () => {
      const t = getTodayIstStr(0);
      $("rep-from-date").value = t.slice(0, 8) + "01";
      $("rep-to-date").value = t;
      loadSalesReport();
    };
    $("btn-load-report").onclick = loadSalesReport;
    $("btn-print-z").onclick = async () => {
      const from = $("rep-from-date").value || getTodayIstStr(0);
      const to = $("rep-to-date").value || from;
      try {
        const res = await api("POST", "/api/reports/print-z", { from, to });
        openSlipModal("Day-End Z-Report", from + " to " + to, res.zReportAscii, res.printResult, null);
      } catch (e) { showToast(e.message, "error"); }
    };
    $("btn-export-csv").onclick = () => {
      const from = $("rep-from-date").value || getTodayIstStr(0);
      const to = $("rep-to-date").value || from;
      downloadProtectedFile(
        "/api/exports/gst-csv?from=" + encodeURIComponent(from) + "&to=" + encodeURIComponent(to),
        "gst-register-" + from + ".csv",
        "text/csv"
      );
    };
    $("btn-download-backup").onclick = () => {
      downloadProtectedFile("/api/backup/db", "ampm-pos-backup.db", "application/octet-stream");
    };
    $("inp-restore-db").onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      if (!window.confirm("Restore database from '" + file.name + "'? This replaces all current local POS data (a safety copy is kept).")) {
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const b64 = arrayBufferToBase64(reader.result);
          const res = await api("POST", "/api/backup/restore", { filename: file.name, base64: b64 });
          showToast(res.message || "Database restored", "ok");
          await loadBootstrap();
          await loadReportsView();
        } catch (err) {
          showToast(err.message, "error");
        }
      };
      reader.readAsArrayBuffer(file);
    };
    $("btn-slip-print").onclick = async () => {
      if (!state.activeSlipPrintFn) return;
      try {
        const pr = await state.activeSlipPrintFn();
        const banner = $("slip-print-status");
        banner.classList.remove("hidden");
        if (pr && pr.printed) {
          banner.className = "status-banner status-ok";
          banner.textContent = "Printed: " + pr.message;
          showToast("Sent to 58mm printer", "ok");
        } else if (pr && pr.skipped) {
          banner.className = "status-banner status-warn";
          banner.textContent = pr.message;
        } else {
          banner.className = "status-banner status-err";
          banner.textContent = (pr && pr.message) || "Print failed";
        }
      } catch (e) { showToast(e.message, "error"); }
    };

    // Setup tabs & actions
    document.querySelectorAll("#setup-tabs .pill").forEach((p) => {
      p.onclick = () => renderSetupTab(p.dataset.setuptab);
    });
    document.querySelectorAll("[data-gst]").forEach((ch) => {
      ch.onclick = () => { $("set-gst-pct").value = ch.dataset.gst; };
    });
    $("btn-save-outlet").onclick = saveOutletSettings;
    $("btn-new-cat").onclick = () => openCategoryModal(null);
    $("btn-save-cat").onclick = saveCategory;
    $("btn-new-item").onclick = () => openItemModal(null);
    $("item-category").onchange = () => {
      if (!$("item-id").value) {
        const cat = state.categories.find((c) => c.id === $("item-category").value);
        if (cat && cat.defaultStation) $("item-station").value = cat.defaultStation;
      }
    };
    $("btn-add-mod-row").onclick = () => addModifierEditorRow("", "0.00");
    $("btn-save-item").onclick = saveMenuItem;
    $("btn-new-staff").onclick = () => openStaffModal(null);
    $("btn-save-staff").onclick = saveStaff;

    $("set-printer-mode").onchange = togglePrinterModeFields;
    $("btn-save-printer").onclick = savePrinterSettings;
    $("btn-scan-bt").onclick = loadPairedBluetooth;
    $("btn-test-print").onclick = runPrinterTest;

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach((b) => {
      b.onclick = () => $(b.dataset.closeModal).classList.add("hidden");
    });

    // Keyboard support for PIN on tablets with attached keyboard
    document.addEventListener("keydown", (e) => {
      if ($("login-screen").classList.contains("hidden")) return;
      if (e.key >= "0" && e.key <= "9" && state.pinInput.length < 8) {
        state.pinInput += e.key;
        renderPinDots();
      } else if (e.key === "Backspace") {
        state.pinInput = state.pinInput.slice(0, -1);
        renderPinDots();
      } else if (e.key === "Enter") {
        submitPinLogin();
      }
    });
  }

  async function boot() {
    bindEvents();
    await initHealth();
    if (state.token) {
      try {
        await loadBootstrap();
        $("login-screen").classList.add("hidden");
        $("app-shell").classList.remove("hidden");
        return;
      } catch (_) {
        state.token = "";
        sessionStorage.removeItem("pos_token");
      }
    }
    $("login-screen").classList.remove("hidden");
  }

  boot();
})();
