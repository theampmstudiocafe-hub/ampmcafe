"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Script from "next/script";
import {
  Sparkles,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShoppingBag,
  Utensils,
  Lock,
  Plus,
  Minus,
  X,
  Filter,
  Check,
} from "lucide-react";
import { MenuItemRecord, MenuItemModifier } from "@/lib/cafe/menu-store";
import { BrandLogo } from "@/components/ui/BrandLogo";

interface GuestCartItem {
  id: string; // unique cart entry key
  menuItemId: string;
  name: string;
  basePricePaise: number;
  unitPricePaise: number;
  quantity: number;
  station: "food" | "beverage" | "dessert";
  selectedModifiers: MenuItemModifier[];
  specialInstructions?: string;
}

export default function TableOrderPage() {
  const params = useParams();
  const router = useRouter();
  const tableToken = params?.tableToken as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [table, setTable] = useState<any>(null);
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>([]);
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeDietary, setActiveDietary] = useState("All");
  const [cart, setCart] = useState<GuestCartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [customizingItem, setCustomizingItem] = useState<MenuItemRecord | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<MenuItemModifier[]>([]);
  const [customNotes, setCustomNotes] = useState("");
  const [customQty, setCustomQty] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  // 1. Fetch table and full catalog
  useEffect(() => {
    async function fetchTableData() {
      try {
        setLoading(true);
        const res = await fetch(`/api/cafe/tables/${tableToken}`);
        const data = await res.json();

        if (!res.ok || !data.success) {
          setError(data.error || "Unable to resolve table QR code.");
          return;
        }

        setTable(data.table);
        setMenuItems(data.menuItems || [data.featuredItem]);
      } catch (err: any) {
        setError("Network error while connecting to table service.");
      } finally {
        setLoading(false);
      }
    }

    if (tableToken) {
      fetchTableData();
    }
  }, [tableToken]);

  // 2. Heartbeat to extend table hold during active checkout
  useEffect(() => {
    if (!activeOrderId || !tableToken) return;

    const interval = setInterval(async () => {
      try {
        await fetch(`/api/cafe/tables/${tableToken}/heartbeat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: activeOrderId }),
        });
      } catch (e) {
        console.warn("Heartbeat error", e);
      }
    }, 60000); // 60s interval

    return () => clearInterval(interval);
  }, [activeOrderId, tableToken]);

  // Filter menu items
  const filteredItems = menuItems.filter((item) => {
    const matchesCat = activeCategory === "All" || item.category === activeCategory;
    const matchesDiet =
      activeDietary === "All" || (item.dietaryTags || []).includes(activeDietary.toLowerCase().replace("-", "_"));
    return matchesCat && matchesDiet;
  });

  // Open customization modal
  function handleOpenCustomize(item: MenuItemRecord) {
    if (!item.isAvailable) return;
    setCustomizingItem(item);
    setSelectedModifiers([]);
    setCustomNotes("");
    setCustomQty(1);
  }

  function toggleModifier(mod: MenuItemModifier) {
    if (!mod.isAvailable) return;
    setSelectedModifiers((prev) => {
      const exists = prev.some((m) => m.id === mod.id);
      if (exists) return prev.filter((m) => m.id !== mod.id);
      return [...prev, mod];
    });
  }

  // Add customized item to cart
  function handleConfirmAddToCart() {
    if (!customizingItem) return;

    const modSumPaise = selectedModifiers.reduce((sum, m) => sum + m.pricePaise, 0);
    const unitPricePaise = customizingItem.pricePaise + modSumPaise;
    const cartEntryId = `${customizingItem.id}_${selectedModifiers.map((m) => m.id).sort().join("_")}`;

    setCart((prev) => {
      const existing = prev.find((entry) => entry.id === cartEntryId);
      if (existing) {
        return prev.map((entry) =>
          entry.id === cartEntryId ? { ...entry, quantity: entry.quantity + customQty } : entry
        );
      }
      return [
        ...prev,
        {
          id: cartEntryId,
          menuItemId: customizingItem.id,
          name: customizingItem.name,
          basePricePaise: customizingItem.pricePaise,
          unitPricePaise,
          quantity: customQty,
          station: customizingItem.station,
          selectedModifiers,
          specialInstructions: customNotes.trim() || undefined,
        },
      ];
    });

    setCustomizingItem(null);
  }

  function updateCartQty(cartId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((entry) => (entry.id === cartId ? { ...entry, quantity: entry.quantity + delta } : entry))
        .filter((entry) => entry.quantity > 0)
    );
  }

  // Price & Tax Calculations (Integer Paise Math)
  const subtotalPaise = cart.reduce((sum, item) => sum + item.unitPricePaise * item.quantity, 0);
  const cgstPaise = Math.round((subtotalPaise * 2.5) / 100);
  const sgstPaise = Math.round((subtotalPaise * 2.5) / 100);
  const totalGrossPaise = subtotalPaise + cgstPaise + sgstPaise;

  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const formatInr = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

  // Place Order & Razorpay Checkout
  async function handleProceedToPayment() {
    if (cart.length === 0) return;
    setIsSubmitting(true);
    setError(null);

    try {
      // Step A: Create order and atomically reserve table
      const createRes = await fetch("/api/cafe/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableToken,
          items: cart.map((item) => ({
            menuItemId: item.menuItemId,
            name: item.name,
            quantity: item.quantity,
            unitPricePaise: item.basePricePaise,
            station: item.station,
            specialInstructions: item.specialInstructions,
            modifiers: item.selectedModifiers.map((m) => ({ name: m.name, pricePaise: m.pricePaise })),
          })),
          idempotencyKey: `idem_${tableToken}_${Date.now()}`,
        }),
      });

      const createData = await createRes.json();
      if (!createRes.ok || !createData.success) {
        setError(createData.error || "Table is currently unavailable.");
        setIsSubmitting(false);
        return;
      }

      const order = createData.order;
      setActiveOrderId(order.id);
      const tokenQuery = order.statusToken
        ? `?token=${encodeURIComponent(order.statusToken)}`
        : "";

      // Step B: Launch Razorpay Checkout modal (live/test keys required; never call webhook from browser)
      if (
        createData.razorpayLiveConfigured &&
        typeof window !== "undefined" &&
        (window as any).Razorpay
      ) {
        const rzp = new (window as any).Razorpay({
          key: order.razorpayKeyId,
          amount: order.totalGrossPaise,
          currency: "INR",
          name: "THE AM:PM CAFÉ",
          description: `${table?.tableNumber || "Table"} • Order ${order.orderNumber}`,
          order_id: order.razorpayOrderId,
          theme: { color: "#625B36" },
          handler: () => {
            router.push(`/order/status/${order.id}${tokenQuery}`);
          },
          modal: {
            ondismiss: () => {
              setIsSubmitting(false);
            },
          },
        });
        rzp.open();
        return;
      }

      setError(
        "Razorpay checkout keys are not yet configured in this environment. Please complete payment at the café counter or configure Razorpay test keys."
      );
      setIsSubmitting(false);
    } catch (err: any) {
      setError(err.message || "Failed to initiate payment.");
      setIsSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-dvh bg-surface-dark text-background flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-secondary-soft/80 font-mono text-xs">Loading menu for your table...</p>
        </div>
      </div>
    );
  }

  if (error && !table) {
    return (
      <div className="min-h-dvh bg-surface-dark text-background flex items-center justify-center p-6">
        <div className="bg-surface-dark border border-error/40 rounded-brand-xl p-6 max-w-sm text-center space-y-4 shadow-brand-lg">
          <AlertCircle className="w-10 h-10 text-error mx-auto" />
          <h2 className="font-heading text-lg font-semibold text-surface">Table Unavailable</h2>
          <p className="text-secondary-soft/80 text-xs">{error}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[44px] py-2.5 rounded-brand-md bg-surface/10 text-surface text-xs font-semibold hover:bg-surface/20 transition-colors"
          >
            Retry Scan
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-surface-dark text-background pb-28">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      {/* Top Header (offset below public sticky Navbar) */}
      <div className="sticky top-16 lg:top-20 z-sticky bg-surface-dark/95 backdrop-blur-md border-b border-surface/10 px-4 sm:px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandLogo variant="dark" size="sm" />
          <div>
            <h1 className="font-heading text-sm font-bold text-surface tracking-wide">
              THE AM:PM CAFÉ
            </h1>
            <p className="text-[11px] text-secondary-soft/75">Dine-In Self Ordering</p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-brand-pill bg-surface/10 border border-surface/15 text-accent font-mono text-xs font-medium">
          <Utensils className="w-3.5 h-3.5" />
          <span>{table?.tableNumber || "Table 1"}</span>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-md mx-auto p-4 space-y-5">
        {error && (
          <div className="p-3.5 rounded-brand-md bg-error/15 border border-error/40 flex items-start gap-2.5 text-error-soft text-xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-error-soft" />
            <span>{error}</span>
          </div>
        )}

        {/* Category Navigation Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {["All", "food", "beverage", "dessert"].map((cat) => (
            <button
              type="button"
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-brand-md text-xs font-semibold whitespace-nowrap transition-colors ${
                activeCategory === cat
                  ? "bg-accent text-text shadow-brand-xs"
                  : "bg-surface/5 border border-surface/15 text-secondary-soft/80 hover:text-surface"
              }`}
            >
              {cat === "All"
                ? "All Menu"
                : cat === "food"
                ? "Nourish Bowls & Food"
                : cat === "beverage"
                ? "Elixirs & Beverages"
                : "Guilt-Free Desserts"}
            </button>
          ))}
        </div>

        {/* Dietary Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px]">
          <span className="text-secondary flex items-center gap-1 px-1">
            <Filter className="w-3 h-3" />
          </span>
          {["All", "Vegan", "Gluten-Free", "Organic", "Sugar-Free"].map((diet) => (
            <button
              type="button"
              key={diet}
              onClick={() => setActiveDietary(diet)}
              className={`px-2.5 py-1 rounded-brand-sm border transition-colors whitespace-nowrap ${
                activeDietary === diet
                  ? "bg-success/25 border-success/50 text-success-soft font-bold"
                  : "bg-surface/5 border-surface/10 text-secondary-soft/75 hover:text-surface"
              }`}
            >
              {diet}
            </button>
          ))}
        </div>

        {/* Dishes List */}
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const isSoldOut = !item.isAvailable;

            return (
              <div
                key={item.id}
                className={`rounded-brand-lg bg-surface/5 border border-surface/10 p-4 flex gap-4 transition-colors ${
                  isSoldOut ? "opacity-50" : "hover:border-surface/25"
                }`}
              >
                <div className="relative w-24 h-24 rounded-brand-md overflow-hidden bg-surface/10 shrink-0">
                  <Image
                    src={item.imageUrl}
                    alt={item.name}
                    fill
                    className="object-cover"
                    sizes="96px"
                  />
                  {isSoldOut && (
                    <div className="absolute inset-0 bg-surface-dark/80 flex items-center justify-center text-[10px] font-bold text-error-soft tracking-wider uppercase">
                      86 / Sold Out
                    </div>
                  )}
                </div>

                <div className="flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-heading text-sm font-bold text-surface leading-snug">
                        {item.name}
                      </h3>
                      <span className="font-mono text-xs font-bold text-accent shrink-0">
                        {formatInr(item.pricePaise)}
                      </span>
                    </div>
                    <p className="text-[11px] text-secondary-soft/75 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="flex gap-1 flex-wrap">
                      {(item.dietaryTags || []).slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded-brand-xs text-[9px] font-mono uppercase bg-success/20 text-success-soft"
                        >
                          {tag.replace("_", " ")}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenCustomize(item)}
                      disabled={isSoldOut}
                      className="min-h-[36px] px-3 py-1 rounded-brand-md bg-accent hover:bg-accent-hover disabled:bg-surface/10 text-text disabled:text-secondary font-bold text-xs flex items-center gap-1 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{item.modifiers && item.modifiers.length > 0 ? "Add +" : "Add"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Visible Prominent No-Cancellation Policy Banner (Client Decision 10) */}
        <div className="p-4 rounded-brand-md bg-surface/5 border border-surface/10 space-y-2 text-[11px] text-secondary-soft/80 leading-relaxed">
          <div className="flex items-center gap-1.5 font-semibold text-surface">
            <Lock className="w-3.5 h-3.5 text-accent" />
            <span>Strict Kitchen Dispatch Policy</span>
          </div>
          <p>
            Orders are fired directly to kitchen station screens immediately upon payment confirmation. Once placed, orders cannot be cancelled or modified. In the rare event an item is unavailable, an automatic refund will be credited back to your account.
          </p>
          <p className="text-[10px] text-secondary font-mono pt-1">
            *GST rates &amp; restaurant tax classification marked Pending CA Confirmation.
          </p>
        </div>
      </main>

      {/* Item Customization Modal */}
      {customizingItem && (
        <div className="fixed inset-0 z-modal bg-surface-dark/80 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 studio-fade-in">
          <div className="bg-surface-dark border border-surface/15 rounded-t-brand-xl sm:rounded-brand-xl max-w-md w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-brand-lg">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-heading text-lg font-bold text-surface">
                  {customizingItem.name}
                </h3>
                <p className="font-mono text-sm font-bold text-accent mt-0.5">
                  Base: {formatInr(customizingItem.pricePaise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-brand-sm bg-surface/10 text-secondary-soft hover:text-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modifiers List */}
            {customizingItem.modifiers && customizingItem.modifiers.length > 0 && (
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-secondary-soft uppercase tracking-wider">
                  Select Add-ons &amp; Substitutions
                </label>
                <div className="space-y-2">
                  {customizingItem.modifiers.map((mod) => {
                    const isSelected = selectedModifiers.some((m) => m.id === mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => toggleModifier(mod)}
                        className={`w-full p-3 rounded-brand-md border flex items-center justify-between text-left transition-colors ${
                          isSelected
                            ? "bg-accent/15 border-accent/50 text-surface"
                            : "bg-surface/5 border-surface/10 text-secondary-soft/80 hover:text-surface"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-4 h-4 rounded-brand-xs flex items-center justify-center border ${
                              isSelected ? "bg-accent border-accent text-text" : "border-surface/25"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className="text-xs font-medium">{mod.name}</span>
                        </div>
                        <span className="font-mono text-xs font-bold text-accent">
                          {mod.pricePaise > 0 ? `+${formatInr(mod.pricePaise)}` : "Free"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Kitchen Notes */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-secondary-soft uppercase tracking-wider">
                Special Instructions
              </label>
              <input
                type="text"
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="e.g. Less ice, warm bowl, tahini on side"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-brand-md bg-surface/5 border border-surface/15 text-xs text-surface placeholder:text-secondary focus:outline-none focus:border-accent/60"
              />
            </div>

            {/* Quantity */}
            <div className="flex items-center justify-between pt-2 border-t border-surface/10">
              <span className="text-xs text-secondary-soft font-semibold">Quantity</span>
              <div className="flex items-center gap-3 bg-surface/5 border border-surface/15 rounded-brand-md p-1">
                <button
                  type="button"
                  onClick={() => setCustomQty(Math.max(1, customQty - 1))}
                  className="w-8 h-8 rounded-brand-sm flex items-center justify-center text-secondary-soft hover:bg-surface/10 text-sm font-bold"
                >
                  -
                </button>
                <span className="w-6 text-center font-mono text-sm font-bold text-surface">
                  {customQty}
                </span>
                <button
                  type="button"
                  onClick={() => setCustomQty(customQty + 1)}
                  className="w-8 h-8 rounded-brand-sm flex items-center justify-center text-secondary-soft hover:bg-surface/10 text-sm font-bold"
                >
                  +
                </button>
              </div>
            </div>

            {/* Add Button */}
            <button
              type="button"
              onClick={handleConfirmAddToCart}
              className="w-full min-h-[44px] py-3 rounded-brand-md bg-accent hover:bg-accent-hover text-text font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <span>Add to Order</span>
              <span>•</span>
              <span className="font-mono">
                {formatInr(
                  (customizingItem.pricePaise + selectedModifiers.reduce((s, m) => s + m.pricePaise, 0)) * customQty
                )}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Cart Drawer Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-modal bg-surface-dark/80 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-surface-dark border border-surface/15 rounded-t-brand-xl sm:rounded-brand-xl max-w-md w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto shadow-brand-lg">
            <div className="flex items-center justify-between pb-2 border-b border-surface/10">
              <h3 className="font-heading text-base font-bold text-surface flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-accent" />
                <span>Your Order Review</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-brand-sm bg-surface/10 text-secondary-soft hover:text-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Items */}
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {cart.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-brand-md bg-surface/5 border border-surface/10 flex items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 flex-1 pr-2">
                    <p className="font-heading text-xs font-bold text-surface">{item.name}</p>
                    {item.selectedModifiers.length > 0 && (
                      <p className="text-[10px] text-accent font-mono">
                        + {item.selectedModifiers.map((m) => m.name).join(", ")}
                      </p>
                    )}
                    {item.specialInstructions && (
                      <p className="text-[10px] text-secondary-soft/75 italic">
                        Note: {item.specialInstructions}
                      </p>
                    )}
                    <p className="font-mono text-xs font-bold text-secondary-soft">
                      {formatInr(item.unitPricePaise * item.quantity)}
                    </p>
                  </div>

                  <div className="flex items-center border border-surface/15 bg-surface/5 rounded-brand-sm">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, -1)}
                      className="w-7 h-7 flex items-center justify-center text-secondary-soft hover:text-surface"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-bold text-surface">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, 1)}
                      className="w-7 h-7 flex items-center justify-center text-secondary-soft hover:text-surface"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Bill Breakdown */}
            <div className="p-3.5 rounded-brand-md bg-surface/5 border border-surface/10 space-y-2 text-xs">
              <div className="flex justify-between text-secondary-soft/80">
                <span>Subtotal</span>
                <span className="font-mono text-surface">{formatInr(subtotalPaise)}</span>
              </div>
              <div className="flex justify-between text-secondary-soft/80">
                <span>CGST (2.5%)</span>
                <span className="font-mono text-surface">{formatInr(cgstPaise)}</span>
              </div>
              <div className="flex justify-between text-secondary-soft/80">
                <span>SGST (2.5%)</span>
                <span className="font-mono text-surface">{formatInr(sgstPaise)}</span>
              </div>
              <div className="pt-2 border-t border-surface/10 flex justify-between font-bold text-sm">
                <span className="text-surface">Total Amount</span>
                <span className="font-mono text-accent">{formatInr(totalGrossPaise)}</span>
              </div>
            </div>

            {/* Checkout Action */}
            <button
              type="button"
              onClick={handleProceedToPayment}
              disabled={isSubmitting}
              className="w-full min-h-[44px] py-3 rounded-brand-md bg-accent hover:bg-accent-hover text-text font-bold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSubmitting ? (
                <div className="w-4 h-4 border-2 border-text border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Proceed to Pay (Razorpay UPI / Cards)</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Sticky Bottom Order Bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-header bg-surface-dark/95 backdrop-blur-lg border-t border-surface/10 p-4 pb-safe">
          <div className="max-w-md mx-auto flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="text-left min-h-[44px]"
            >
              <p className="text-[11px] text-secondary-soft/80 uppercase tracking-wider font-semibold">
                {totalItemsCount} item{totalItemsCount > 1 ? "s" : ""} selected
              </p>
              <p className="font-mono text-lg font-bold text-accent">
                {formatInr(totalGrossPaise)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="flex-1 min-h-[44px] py-3 px-5 rounded-brand-md bg-accent hover:bg-accent-hover text-text font-bold text-xs transition-colors duration-fast flex items-center justify-center gap-2 shadow-brand-md"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>View Order &amp; Checkout</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
