"use client";

import React, { useState, useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import {
  CreditCard,
  Banknote,
  QrCode,
  Printer,
  Trash2,
  Plus,
  Minus,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  UtensilsCrossed,
  Layers,
  Sparkles,
  ShoppingBag,
  Percent,
  Lock,
  Coins,
  FileText,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { renderStructuredJobToAscii, StructuredPrintJobData } from "@/lib/hardware/escpos";

interface CartItem {
  id: string;
  name: string;
  pricePaise: number;
  quantity: number;
  station: "food" | "beverage" | "dessert";
  dietaryTags?: string[];
  specialInstructions?: string;
}

export default function CounterPosPage() {
  const { toast } = useToast();
  const [categories, setCategories] = useState<string[]>(["All", "food", "beverage", "dessert"]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<"takeaway" | "dine_in" | "bar_counter">("takeaway");
  const [tables, setTables] = useState<any[]>([]);
  const [selectedTable, setSelectedTable] = useState<any>(null);
  const [tenderMode, setTenderMode] = useState<"cash" | "card_swipe" | "counter_upi_qr">("cash");
  const [upiUtr, setUpiUtr] = useState("");
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState("");
  const [userRole, setUserRole] = useState<"front_desk" | "manager" | "owner">("front_desk");
  const [invoicingMode, setInvoicingMode] = useState<"per_terminal_series" | "provisional_slip">("per_terminal_series");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<any>(null);
  const [receiptAscii, setReceiptAscii] = useState<string | null>(null);

  // Cash Tender, Approval, Cooking Notes & B2B Invoicing
  const [cashTenderedInr, setCashTenderedInr] = useState<string>("");
  const [cashApprovalConfirmed, setCashApprovalConfirmed] = useState<boolean>(true);
  const [orderCookingInstructions, setOrderCookingInstructions] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerGstin, setCustomerGstin] = useState<string>("");
  const [showB2bFields, setShowB2bFields] = useState<boolean>(false);
  const [kickingDrawer, setKickingDrawer] = useState<boolean>(false);

  const handleKickDrawer = async () => {
    setKickingDrawer(true);
    try {
      await fetch("/api/hardware/test-print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: "printer_pos", action: "kick_drawer" }),
      });
    } catch (err) {
      console.error("Failed to kick drawer", err);
    } finally {
      setTimeout(() => setKickingDrawer(false), 1000);
    }
  };

  // Seed Menu Catalog
  const catalog = [
    {
      id: "44444444-4444-4444-4444-444444444401",
      name: "AM:PM Earth Bowl",
      category: "food",
      pricePaise: 38000,
      station: "food" as const,
      dietaryTags: ["vegan", "gluten_free"],
    },
    {
      id: "44444444-4444-4444-4444-444444444402",
      name: "Artisan Sourdough Tartine",
      category: "food",
      pricePaise: 34000,
      station: "food" as const,
      dietaryTags: ["vegan"],
    },
    {
      id: "44444444-4444-4444-4444-444444444403",
      name: "Ceremonial Uji Matcha Latte",
      category: "beverage",
      pricePaise: 26000,
      station: "beverage" as const,
      dietaryTags: ["organic", "dairy_free"],
    },
    {
      id: "44444444-4444-4444-4444-444444444404",
      name: "Golden Turmeric Ashwagandha Elixir",
      category: "beverage",
      pricePaise: 22000,
      station: "beverage" as const,
      dietaryTags: ["vegan", "caffeine_free"],
    },
    {
      id: "44444444-4444-4444-4444-444444444405",
      name: "Raw Cacao & Avocado Silk Mousse",
      category: "dessert",
      pricePaise: 28000,
      station: "dessert" as const,
      dietaryTags: ["vegan", "gluten_free", "sugar_free"],
    },
    {
      id: "44444444-4444-4444-4444-444444444406",
      name: "Cardamom & Rose Chia Pudding",
      category: "dessert",
      pricePaise: 24000,
      station: "dessert" as const,
      dietaryTags: ["vegan", "gluten_free"],
    },
  ];

  // Fetch available tables
  useEffect(() => {
    async function loadTables() {
      try {
        const res = await fetch("/api/admin/tables");
        const data = await res.json();
        if (data.success) {
          setTables(data.tables || []);
          const available = (data.tables || []).filter((t: any) => t.status === "available");
          if (available.length > 0) {
            setSelectedTable(available[0]);
          }
        }
      } catch (e) {
        console.warn("Failed to load tables in POS", e);
      }
    }
    loadTables();
  }, []);

  // Filter Catalog
  const filteredCatalog = catalog.filter((item) => {
    const matchesCat = activeCategory === "All" || item.category === activeCategory;
    const matchesQuery = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  // Cart operations
  function addToCart(item: any) {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === item.id);
      if (existing) {
        return prev.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  }

  function updateQuantity(id: string, delta: number) {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  }

  function clearCart() {
    setCart([]);
    setDiscountPercent(0);
    setDiscountReason("");
  }

  // Calculations
  const rawSubtotalPaise = cart.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0);
  const discountPaise = discountPercent > 0 ? Math.round((rawSubtotalPaise * discountPercent) / 100) : 0;
  const taxableSubtotalPaise = rawSubtotalPaise - discountPaise;
  const cgstPaise = Math.round((taxableSubtotalPaise * 2.5) / 100);
  const sgstPaise = Math.round((taxableSubtotalPaise * 2.5) / 100);
  const totalGrossPaise = taxableSubtotalPaise + cgstPaise + sgstPaise;

  const formatInr = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

  // Submit Order & Print
  async function handleCheckout() {
    if (cart.length === 0) return;

    if (discountPercent > 0 && (!discountReason || discountReason.trim().length < 5)) {
      toast("A mandatory audit reason of at least 5 characters is required for any discount.", "error");
      return;
    }

    if (orderType === "dine_in" && !selectedTable) {
      toast("Please select an available dining table.", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/admin/pos/order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          terminalId: "POS1",
          orderType,
          tableNumber: orderType === "dine_in" ? selectedTable.table_number : null,
          tableToken: orderType === "dine_in" ? selectedTable.qr_code_token : null,
          items: cart.map((i) => ({
            menuItemId: i.id,
            name: i.name,
            quantity: i.quantity,
            unitPricePaise: i.pricePaise,
            station: i.station,
          })),
          tenderMode,
          upiUtrReference: upiUtr || null,
          discountPercent,
          discountReason,
          invoicingMode,
          cashReceivedApproved: tenderMode === "cash" ? cashApprovalConfirmed : true,
          cashReceivedPaise: cashTenderedInr ? Math.round(parseFloat(cashTenderedInr) * 100) : totalGrossPaise,
          specialInstructions: orderCookingInstructions || null,
          customerName: customerName || null,
          customerGstin: customerGstin || null,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setCompletedOrder(data.order);

        const cashPaise = cashTenderedInr ? Math.round(parseFloat(cashTenderedInr) * 100) : totalGrossPaise;
        const changeDuePaise = tenderMode === "cash" ? Math.max(0, cashPaise - totalGrossPaise) : 0;

        // Generate ASCII-safe 2-inch (58mm) receipt
        const receiptData: StructuredPrintJobData = {
          orderNumber: data.order.orderNumber,
          invoiceNumber: data.order.invoiceNumber,
          tableNumber: data.order.tableNumber,
          type: "customer_receipt",
          createdAt: new Date().toISOString(),
          customerName: customerName || undefined,
          customerGstin: customerGstin || undefined,
          cashTenderedPaise: tenderMode === "cash" ? cashPaise : undefined,
          changeDuePaise: tenderMode === "cash" ? changeDuePaise : undefined,
          specialInstructions: orderCookingInstructions || undefined,
          items: cart.map((c) => ({
            name: c.name,
            quantity: c.quantity,
            unitPricePaise: c.pricePaise,
          })),
          subtotalPaise: taxableSubtotalPaise,
          cgstPaise,
          sgstPaise,
          totalGrossPaise,
          gstin: "27AAAAA0000A1Z5",
        };

        const ascii = renderStructuredJobToAscii(receiptData, 32);
        setReceiptAscii(ascii);
        clearCart();
        setCashTenderedInr("");
        setOrderCookingInstructions("");
        setCustomerName("");
        setCustomerGstin("");
      } else {
        toast(data.error || "Billing failed", "error");
      }
    } catch (e: any) {
      toast(e.message || "Network error", "error");
    } finally {
      setIsSubmitting(false);
    }
  }

  // 1-Click Browser Print for 2-inch thermal
  function handleBrowserPrint() {
    if (!receiptAscii) return;
    const printWindow = window.open("", "_blank", "width=320,height=600");
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Receipt Print</title>
            <style>
              @page { size: 58mm auto; margin: 0; }
              body { font-family: monospace; font-size: 11px; margin: 5px; white-space: pre-wrap; line-height: 1.2; }
            </style>
          </head>
          <body>
            ${receiptAscii}
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    }
  }

  return (
    <div className="flex flex-col lg:flex-row lg:h-[calc(100dvh-5rem)] bg-background rounded-brand-xl border border-border overflow-hidden text-text">
      {/* Left 65%: Fast Touch Menu Grid */}
      <div className="flex-1 flex flex-col min-h-0 lg:border-r border-border">
        {/* Top Control Bar */}
        <div className="p-4 bg-surface border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-brand-sm bg-surface-dark text-accent font-mono font-bold text-xs">
              TERMINAL POS1
            </span>
            <span className="text-xs text-muted font-medium hidden sm:inline">
              Pune Studio & Café Front Desk
            </span>
          </div>

          {/* Role & Invoicing Mode Selector & Cash Drawer Kick */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleKickDrawer}
              disabled={kickingDrawer}
              className="px-2.5 py-1.5 rounded-brand-md bg-accent-soft hover:bg-accent/20 border border-accent/40 text-text text-xs font-semibold flex items-center gap-1.5 shadow-brand-xs transition disabled:opacity-50"
              title="Pulse Pin 2 to pop open physical cash drawer"
            >
              <Coins className={`w-3.5 h-3.5 text-accent ${kickingDrawer ? "animate-bounce" : ""}`} />
              <span className="hidden sm:inline">Kick Drawer</span>
            </button>

            <div className="flex items-center gap-1.5 bg-background p-1 rounded-brand-md text-xs">
              <span className="text-[10px] text-muted font-semibold uppercase px-1">Role:</span>
              {(["front_desk", "manager", "owner"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setUserRole(r)}
                  className={`px-2 py-0.5 rounded-brand-sm font-semibold capitalize transition ${
                    userRole === r ? "bg-surface text-text shadow-brand-xs" : "text-muted"
                  }`}
                >
                  {r.replace("_", " ")}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 bg-background p-1 rounded-brand-md text-xs hidden md:flex">
              <span className="text-[10px] text-muted font-semibold uppercase px-1">Series:</span>
              <button
                onClick={() => setInvoicingMode("per_terminal_series")}
                className={`px-2 py-0.5 rounded-brand-sm font-semibold transition ${
                  invoicingMode === "per_terminal_series" ? "bg-surface text-text shadow-brand-xs" : "text-muted"
                }`}
                title="Option 1: Autonomous per-terminal sequential series (Pending CA)"
              >
                POS1 Series
              </button>
              <button
                onClick={() => setInvoicingMode("provisional_slip")}
                className={`px-2 py-0.5 rounded-brand-sm font-semibold transition ${
                  invoicingMode === "provisional_slip" ? "bg-surface text-text shadow-brand-xs" : "text-muted"
                }`}
                title="Option 2: Provisional slips with cloud counter on reconnect (Pending CA)"
              >
                Provisional
              </button>
            </div>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="p-4 bg-surface border-b border-border space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items by name..."
              className="w-full pl-9 pr-4 py-2 rounded-brand-md bg-background border border-border text-xs focus:outline-none focus:bg-surface focus:border-primary"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-brand-md text-xs font-semibold whitespace-nowrap transition ${
                  activeCategory === cat
                    ? "bg-primary text-primary-foreground shadow-brand-xs"
                    : "bg-background text-muted hover:bg-surface-muted"
                }`}
              >
                {cat === "All"
                  ? "All Dishes"
                  : cat === "food"
                  ? "Nourish Bowls"
                  : cat === "beverage"
                  ? "Elixirs & Beverages"
                  : "Guilt-Free Desserts"}
              </button>
            ))}
          </div>
        </div>

        {/* Product Touch Grid */}
        <div className="flex-1 p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
          {filteredCatalog.map((item) => (
            <button
              key={item.id}
              onClick={() => addToCart(item)}
              className="p-4 rounded-brand-lg bg-surface border border-border-subtle hover:border-primary hover:shadow-brand-sm transition text-left flex flex-col justify-between group"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-brand-xs text-[10px] font-mono uppercase font-semibold bg-background text-muted group-hover:bg-primary-soft group-hover:text-primary">
                    {item.station}
                  </span>
                  <Plus className="w-4 h-4 text-muted group-hover:text-primary" />
                </div>
                <h3 className="font-heading text-sm font-bold text-text group-hover:text-primary leading-snug">
                  {item.name}
                </h3>
              </div>
              <p className="font-mono text-sm font-bold text-primary mt-3">
                {formatInr(item.pricePaise)}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Right 35%: Order Ticket & Checkout Pane */}
      <div className="w-full lg:w-96 bg-surface flex flex-col min-h-0 lg:h-full border-t lg:border-t-0 border-border shadow-brand-md overflow-y-auto">
        {/* Ticket Header & Dining Mode */}
        <div className="p-4 border-b border-border space-y-3 bg-background">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-text flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-primary" />
              <span>Current Order</span>
            </h2>
            {cart.length > 0 && (
              <button
                onClick={clearCart}
                className="text-[11px] text-error hover:text-error-hover font-semibold"
              >
                Clear All
              </button>
            )}
          </div>

          {/* Dining Type Selector */}
          <div className="grid grid-cols-3 gap-1 bg-surface-muted p-1 rounded-brand-md text-xs font-semibold text-center">
            <button
              onClick={() => setOrderType("takeaway")}
              className={`py-1.5 rounded-brand-sm transition ${
                orderType === "takeaway" ? "bg-surface text-text shadow-brand-xs" : "text-muted"
              }`}
            >
              Takeaway
            </button>
            <button
              onClick={() => setOrderType("dine_in")}
              className={`py-1.5 rounded-brand-sm transition ${
                orderType === "dine_in" ? "bg-surface text-text shadow-brand-xs" : "text-muted"
              }`}
            >
              Dine-In
            </button>
            <button
              onClick={() => setOrderType("bar_counter")}
              className={`py-1.5 rounded-brand-sm transition ${
                orderType === "bar_counter" ? "bg-surface text-text shadow-brand-xs" : "text-muted"
              }`}
            >
              Counter
            </button>
          </div>

          {orderType === "dine_in" && (
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs text-muted font-medium">Table:</span>
              <select
                value={selectedTable?.qr_code_token || ""}
                onChange={(e) => {
                  const t = tables.find((tb) => tb.qr_code_token === e.target.value);
                  setSelectedTable(t);
                }}
                className="flex-1 px-2.5 py-1.5 rounded-brand-md border border-border text-xs font-semibold bg-surface"
              >
                {tables.map((t) => (
                  <option key={t.qr_code_token} value={t.qr_code_token} disabled={t.status !== "available"}>
                    {t.table_number} ({t.status === "available" ? "Free" : "Occupied"})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-muted space-y-2">
              <UtensilsCrossed className="w-8 h-8 opacity-40" />
              <p className="text-xs">Cart is empty. Tap items on the left to add.</p>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-2.5 rounded-brand-md border border-border-subtle bg-background/50"
              >
                <div className="space-y-0.5 flex-1 pr-2">
                  <p className="font-heading text-xs font-bold text-text">{item.name}</p>
                  <p className="font-mono text-[11px] text-muted">
                    {formatInr(item.pricePaise)} each
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center border border-border bg-surface rounded-brand-sm">
                    <button
                      onClick={() => updateQuantity(item.id, -1)}
                      className="w-6 h-6 flex items-center justify-center text-muted hover:bg-background"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-bold">{item.quantity}</span>
                    <button
                      onClick={() => updateQuantity(item.id, 1)}
                      className="w-6 h-6 flex items-center justify-center text-muted hover:bg-background"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="font-mono text-xs font-bold w-16 text-right text-text">
                    {formatInr(item.pricePaise * item.quantity)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Discount, Tender & Financial Summary */}
        <div className="p-4 border-t border-border bg-background space-y-3">
          {/* Discount Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted flex items-center gap-1">
                <Percent className="w-3 h-3 text-primary" />
                <span>Discount / Promo:</span>
              </span>
              <div className="flex gap-1">
                {[0, 5, 10, 20].map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      if (userRole === "front_desk" && d > 10) {
                        toast("Front Desk staff discount is capped at maximum 10%. Overrides require Manager or Owner.", "error");
                        return;
                      }
                      setDiscountPercent(d);
                    }}
                    className={`px-2 py-0.5 rounded-brand-xs text-[11px] font-bold ${
                      discountPercent === d ? "bg-primary text-primary-foreground" : "bg-surface-muted text-text"
                    }`}
                  >
                    {d}%
                  </button>
                ))}
              </div>
            </div>

            {discountPercent > 0 && (
              <input
                type="text"
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder="Reason for discount (min 5 chars)..."
                className="w-full px-2.5 py-1.5 rounded-brand-sm border border-border text-xs bg-surface focus:outline-none"
              />
            )}
          </div>

          {/* Tender Mode Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-muted uppercase tracking-wider">
              Tender Settlement Mode
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => setTenderMode("cash")}
                className={`py-2 rounded-brand-md text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                  tenderMode === "cash"
                    ? "bg-success border-success text-primary-foreground shadow-brand-xs"
                    : "bg-surface border-border text-text hover:bg-background"
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>Cash</span>
              </button>
              <button
                onClick={() => setTenderMode("card_swipe")}
                className={`py-2 rounded-brand-md text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                  tenderMode === "card_swipe"
                    ? "bg-secondary border-secondary text-secondary-foreground shadow-brand-xs"
                    : "bg-surface border-border text-text hover:bg-background"
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Card Swipe</span>
              </button>
              <button
                onClick={() => setTenderMode("counter_upi_qr")}
                className={`py-2 rounded-brand-md text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                  tenderMode === "counter_upi_qr"
                    ? "bg-primary border-primary text-primary-foreground shadow-brand-xs"
                    : "bg-surface border-border text-text hover:bg-background"
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>UPI QR</span>
              </button>
            </div>

            {/* Cash Tender Details & Reception Approval */}
            {tenderMode === "cash" && (
              <div className="p-3 bg-surface rounded-brand-md border border-border space-y-2.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between text-xs font-semibold text-text">
                  <span>Cash Handed Over:</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setCashTenderedInr((totalGrossPaise / 100).toFixed(0))}
                      className="px-2 py-0.5 rounded-brand-xs bg-background hover:bg-surface-muted text-[10px] text-text"
                    >
                      Exact
                    </button>
                    <button
                      type="button"
                      onClick={() => setCashTenderedInr("500")}
                      className="px-2 py-0.5 rounded-brand-xs bg-background hover:bg-surface-muted text-[10px] text-text"
                    >
                      ₹500
                    </button>
                    <button
                      type="button"
                      onClick={() => setCashTenderedInr("1000")}
                      className="px-2 py-0.5 rounded-brand-xs bg-background hover:bg-surface-muted text-[10px] text-text"
                    >
                      ₹1000
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-2.5 top-1.5 text-muted text-xs">₹</span>
                    <input
                      type="number"
                      step="1"
                      value={cashTenderedInr}
                      onChange={(e) => setCashTenderedInr(e.target.value)}
                      placeholder={(totalGrossPaise / 100).toFixed(0)}
                      className="w-full pl-6 pr-2 py-1.5 rounded-brand-sm border border-border text-xs font-mono bg-surface focus:outline-none"
                    />
                  </div>
                  {cashTenderedInr && parseFloat(cashTenderedInr) * 100 >= totalGrossPaise && (
                    <div className="text-[11px] font-mono text-success font-bold bg-success-soft px-2 py-1.5 rounded-brand-sm border border-success/30">
                      Change: ₹{((parseFloat(cashTenderedInr) * 100 - totalGrossPaise) / 100).toFixed(2)}
                    </div>
                  )}
                </div>

                {/* Reception / Admin Approval Check */}
                <label className="flex items-start gap-2 pt-1 border-t border-border-subtle cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cashApprovalConfirmed}
                    onChange={(e) => setCashApprovalConfirmed(e.target.checked)}
                    className="mt-0.5 rounded text-primary focus:ring-primary"
                  />
                  <span className="text-[11px] text-muted">
                    <strong className="text-text">Reception/Cashier Approval:</strong> Confirm physical cash received & verified. (Pops cash drawer upon checkout)
                  </span>
                </label>
              </div>
            )}

            {tenderMode === "counter_upi_qr" && (
              <input
                type="text"
                value={upiUtr}
                onChange={(e) => setUpiUtr(e.target.value)}
                placeholder="UPI UTR / Ref (Optional)"
                className="w-full px-2.5 py-1.5 rounded-brand-sm border border-border text-xs bg-surface"
              />
            )}
          </div>

          {/* Special Cooking & Delivery Instructions */}
          <div className="space-y-1">
            <input
              type="text"
              value={orderCookingInstructions}
              onChange={(e) => setOrderCookingInstructions(e.target.value)}
              placeholder="Special cooking notes (e.g. extra hot oat milk, allergen)..."
              className="w-full px-2.5 py-1.5 rounded-brand-sm border border-border text-xs bg-surface placeholder-muted focus:outline-none"
            />
          </div>

          {/* Collapsible B2B Tax Invoicing */}
          <div className="border border-border rounded-brand-md bg-surface p-2.5 space-y-2">
            <button
              type="button"
              onClick={() => setShowB2bFields(!showB2bFields)}
              className="w-full flex items-center justify-between text-[11px] font-semibold text-text"
            >
              <span className="flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-primary" />
                <span>B2B Tax Invoicing Details (Optional)</span>
              </span>
              {showB2bFields ? <ChevronUp className="w-3.5 h-3.5 text-muted" /> : <ChevronDown className="w-3.5 h-3.5 text-muted" />}
            </button>

            {showB2bFields && (
              <div className="space-y-1.5 pt-1 border-t border-border-subtle animate-in fade-in duration-150">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Company / Client Legal Name"
                  className="w-full px-2.5 py-1 rounded-brand-sm border border-border text-xs bg-surface"
                />
                <input
                  type="text"
                  value={customerGstin}
                  onChange={(e) => setCustomerGstin(e.target.value)}
                  placeholder="Client GSTIN (e.g. 27AAAAA0000A1Z5)"
                  className="w-full px-2.5 py-1 rounded-brand-sm border border-border text-xs font-mono uppercase bg-surface"
                />
              </div>
            )}
          </div>

          {/* Strict Separation Notice */}
          <div className="flex items-center gap-1.5 text-[10px] text-muted font-medium bg-surface-muted p-2 rounded-brand-sm">
            <Lock className="w-3 h-3 text-muted shrink-0" />
            <span>Studio Yoga Pack Credits cannot be cross-billed for café orders.</span>
          </div>

          {/* Bill Calculation */}
          <div className="space-y-1 text-xs border-t border-border pt-2">
            <div className="flex justify-between text-muted">
              <span>Subtotal:</span>
              <span className="font-mono text-text">{formatInr(taxableSubtotalPaise)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>CGST (2.5%):</span>
              <span className="font-mono text-text">{formatInr(cgstPaise)}</span>
            </div>
            <div className="flex justify-between text-muted">
              <span>SGST (2.5%):</span>
              <span className="font-mono text-text">{formatInr(sgstPaise)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm text-text pt-1 border-t border-border">
              <span>Total Gross:</span>
              <span className="font-mono text-primary">{formatInr(totalGrossPaise)}</span>
            </div>
          </div>

          {/* Complete Order Button */}
          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || isSubmitting}
            className="w-full py-3 rounded-brand-md bg-primary hover:bg-primary-hover disabled:opacity-40 text-primary-foreground font-bold text-xs flex items-center justify-center gap-2 shadow-brand-sm transition"
          >
            {isSubmitting ? (
              <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Printer className="w-4 h-4" />
                <span>Complete Bill & Print (2-Inch 58mm)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Printable Receipt Modal */}
      {receiptAscii && (
        <div className="fixed inset-0 z-modal bg-surface-dark/70 flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-sm w-full max-h-[90dvh] overflow-y-auto p-6 space-y-4 shadow-brand-lg studio-pop-in">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-base font-bold text-text flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-success" />
                <span>Bill Completed & Printed</span>
              </h2>
              <span className="font-mono text-xs text-muted">
                {completedOrder?.invoiceNumber}
              </span>
            </div>

            {/* 2-inch thermal monospace preview */}
            <div className="bg-background border border-border rounded-brand-md p-3 font-mono text-[11px] whitespace-pre-wrap leading-tight text-text max-h-72 overflow-y-auto">
              {receiptAscii}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setReceiptAscii(null)}
                className="flex-1 py-2.5 rounded-brand-md bg-background hover:bg-surface-muted text-text font-semibold text-xs transition"
              >
                Close
              </button>
              <button
                onClick={handleBrowserPrint}
                className="flex-1 py-2.5 rounded-brand-md bg-primary hover:bg-primary-hover text-primary-foreground font-semibold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <Printer className="w-4 h-4" />
                <span>Reprint (58mm)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
