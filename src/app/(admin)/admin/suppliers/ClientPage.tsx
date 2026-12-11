"use client";

import React, { useState, useEffect } from "react";
import {
  Truck,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  PackageCheck,
  Building2,
  Phone,
  Mail,
  FileText,
  Calendar,
  IndianRupee,
  Layers,
  ChevronRight,
  Calculator,
  ArrowRight,
  ShieldCheck,
  X,
} from "lucide-react";

interface POItem {
  id: string;
  ingredient_id: string;
  ingredient_name: string;
  ordered_quantity: number;
  purchase_unit: string;
  base_unit: string;
  conversion_factor: number;
  agreed_unit_cost_inr: number;
  total_cost_inr: number;
  received_quantity: number;
}

interface PurchaseOrder {
  id: string;
  po_number: string;
  supplier_id: string;
  supplier_name: string;
  status: "draft" | "ordered" | "partially_received" | "received" | "cancelled";
  total_estimated_cost_inr: number;
  ordered_at: string | null;
  expected_delivery_at: string;
  created_at: string;
  items: POItem[];
  notes?: string;
}

interface Supplier {
  id: string;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
  gstin: string;
  payment_terms: string;
  lead_time_days: number;
  category: string;
  address: string;
  is_active: boolean;
  total_pos: number;
  active_pos: number;
  total_spend_inr: number;
}

export default function AdminSuppliersPage() {
  const [activeTab, setActiveTab] = useState<"pos" | "suppliers">("pos");
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  // Modals
  const [showCreatePOModal, setShowCreatePOModal] = useState(false);
  const [showIntakeModal, setShowIntakeModal] = useState(false);
  const [showNewSupplierModal, setShowNewSupplierModal] = useState(false);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);

  // Delivery Intake Form State
  const [intakeDeliveryNote, setIntakeDeliveryNote] = useState("");
  const [intakeInvoiceAmount, setIntakeInvoiceAmount] = useState("");
  const [intakeQuantities, setIntakeQuantities] = useState<Record<string, number>>({});
  const [intakeSuccessMsg, setIntakeSuccessMsg] = useState<string | null>(null);

  // New PO Form State
  const [newPOSupplierId, setNewPOSupplierId] = useState("");
  const [newPOItemName, setNewPOItemName] = useState("");
  const [newPOQuantity, setNewPOQuantity] = useState("10");
  const [newPOPurchaseUnit, setNewPOPurchaseUnit] = useState("1 kg bag");
  const [newPOBaseUnit, setNewPOBaseUnit] = useState("g");
  const [newPOConvFactor, setNewPOConvFactor] = useState("1000");
  const [newPOUnitPrice, setNewPOUnitPrice] = useState("450");
  const [newPONotes, setNewPONotes] = useState("");

  // New Supplier Form State
  const [newSupName, setNewSupName] = useState("");
  const [newSupContact, setNewSupContact] = useState("");
  const [newSupEmail, setNewSupEmail] = useState("");
  const [newSupPhone, setNewSupPhone] = useState("");
  const [newSupGstin, setNewSupGstin] = useState("");
  const [newSupTerms, setNewSupTerms] = useState("Net 15");
  const [newSupLeadDays, setNewSupLeadDays] = useState("2");
  const [newSupCategory, setNewSupCategory] = useState("Organic Produce & Specialty");

  const fetchData = async () => {
    setLoading(true);
    try {
      const [posRes, supRes] = await Promise.all([
        fetch(`/api/admin/suppliers/purchase-orders?status=${statusFilter}`).then((r) => r.json()),
        fetch("/api/admin/suppliers").then((r) => r.json()),
      ]);

      if (posRes.success) setPurchaseOrders(posRes.purchase_orders);
      if (supRes.success) setSuppliers(supRes.suppliers);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [statusFilter]);

  const handleOpenIntake = (po: PurchaseOrder) => {
    setSelectedPO(po);
    const initialQty: Record<string, number> = {};
    po.items.forEach((it) => {
      initialQty[it.id] = it.ordered_quantity - it.received_quantity;
    });
    setIntakeQuantities(initialQty);
    setIntakeDeliveryNote(`DN-${Date.now().toString().slice(-6)}`);
    setIntakeInvoiceAmount(String(po.total_estimated_cost_inr));
    setIntakeSuccessMsg(null);
    setShowIntakeModal(true);
  };

  const handleProcessIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPO) return;

    const intakeItems = selectedPO.items.map((it) => ({
      ingredient_id: it.ingredient_id,
      ingredient_name: it.ingredient_name,
      received_quantity_purchase_unit: intakeQuantities[it.id] || 0,
      purchase_unit: it.purchase_unit,
      base_unit: it.base_unit,
      conversion_factor: it.conversion_factor,
      actual_unit_cost_inr: it.agreed_unit_cost_inr,
      batch_number: `LOT-${Date.now().toString().slice(-4)}`,
    }));

    try {
      const res = await fetch("/api/admin/suppliers/deliveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purchase_order_id: selectedPO.id,
          delivery_note_number: intakeDeliveryNote,
          invoice_amount_inr: Number(intakeInvoiceAmount),
          items: intakeItems,
        }),
      });

      const data = await res.json();
      if (data.success) {
        // Also update PO status
        await fetch("/api/admin/suppliers/purchase-orders", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: selectedPO.id, status: "received" }),
        });

        setIntakeSuccessMsg(`Intake verified! ${data.delivery.total_base_units_ingested.toLocaleString()} base units posted to inventory.`);
        setTimeout(() => {
          setShowIntakeModal(false);
          fetchData();
        }, 1500);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSupplier = suppliers.find((s) => s.id === newPOSupplierId) || suppliers[0];

    const payload = {
      supplier_id: targetSupplier.id,
      supplier_name: targetSupplier.name,
      items: [
        {
          ingredient_id: `ing-${Date.now()}`,
          ingredient_name: newPOItemName || "Organic Artisanal Ingredient",
          ordered_quantity: Number(newPOQuantity),
          purchase_unit: newPOPurchaseUnit,
          base_unit: newPOBaseUnit,
          conversion_factor: Number(newPOConvFactor),
          agreed_unit_cost_inr: Number(newPOUnitPrice),
        },
      ],
      notes: newPONotes,
    };

    try {
      const res = await fetch("/api/admin/suppliers/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setShowCreatePOModal(false);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: newSupName,
      contact_name: newSupContact,
      email: newSupEmail,
      phone: newSupPhone,
      gstin: newSupGstin,
      payment_terms: newSupTerms,
      lead_time_days: Number(newSupLeadDays),
      category: newSupCategory,
    };

    try {
      const res = await fetch("/api/admin/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setShowNewSupplierModal(false);
        fetchData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredPOs = purchaseOrders.filter((po) => {
    return (
      po.po_number.toLowerCase().includes(search.toLowerCase()) ||
      po.supplier_name.toLowerCase().includes(search.toLowerCase())
    );
  });

  const filteredSuppliers = suppliers.filter((sup) => {
    return (
      sup.name.toLowerCase().includes(search.toLowerCase()) ||
      sup.category.toLowerCase().includes(search.toLowerCase()) ||
      sup.contact_name.toLowerCase().includes(search.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-brand-pill bg-accent-soft text-text text-[11px] font-semibold uppercase tracking-wider border border-accent/30 mb-2">
            <Truck className="w-3.5 h-3.5 text-accent" />
            Café Procurement & Supply Chain
          </div>
          <h1 className="text-3xl font-heading text-text">
            Suppliers & Purchase Orders
          </h1>
          <p className="text-xs text-muted font-light mt-1">
            Procurement lifecycle, supplier agreements, PO generation, and delivery intake with automatic purchase-to-base unit conversion.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {activeTab === "pos" ? (
            <button
              onClick={() => setShowCreatePOModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-xs"
            >
              <Plus className="w-4 h-4" />
              Create Purchase Order
            </button>
          ) : (
            <button
              onClick={() => setShowNewSupplierModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-xs"
            >
              <Plus className="w-4 h-4" />
              Onboard Supplier
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border gap-6">
        <button
          onClick={() => setActiveTab("pos")}
          className={`pb-3 text-xs font-medium transition-all relative ${
            activeTab === "pos"
              ? "text-text font-semibold border-b-2 border-primary"
              : "text-muted hover:text-text"
          }`}
        >
          Purchase Orders ({purchaseOrders.length})
        </button>
        <button
          onClick={() => setActiveTab("suppliers")}
          className={`pb-3 text-xs font-medium transition-all relative ${
            activeTab === "suppliers"
              ? "text-text font-semibold border-b-2 border-primary"
              : "text-muted hover:text-text"
          }`}
        >
          Suppliers Directory ({suppliers.length})
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={activeTab === "pos" ? "Search by PO number or supplier..." : "Search suppliers or categories..."}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-background border border-border rounded-brand-md text-xs text-text placeholder-muted focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        {activeTab === "pos" && (
          <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-2 sm:pb-0">
            {["all", "draft", "ordered", "received"].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-brand-sm text-xs capitalize font-medium whitespace-nowrap transition-colors ${
                  statusFilter === st
                    ? "bg-surface-dark text-primary-foreground"
                    : "bg-background text-muted hover:bg-surface-muted"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: PURCHASE ORDERS */}
      {activeTab === "pos" && (
        <div className="space-y-4">
          {loading ? (
            <div className="py-20 text-center text-xs text-muted animate-pulse">
              Loading purchase orders...
            </div>
          ) : filteredPOs.length === 0 ? (
            <div className="py-16 text-center rounded-brand-lg border border-dashed border-border bg-background/50">
              <FileText className="w-8 h-8 text-muted/60 mx-auto mb-2" />
              <p className="text-sm font-heading text-text">No purchase orders found</p>
              <p className="text-xs text-muted mt-1">Create a new purchase order to begin supply chain replenishment</p>
            </div>
          ) : (
            <div className="bg-surface rounded-brand-lg border border-border overflow-hidden shadow-brand-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-background border-b border-border text-muted font-mono uppercase text-[10px]">
                    <tr>
                      <th className="px-5 py-3.5">PO Number</th>
                      <th className="px-5 py-3.5">Supplier</th>
                      <th className="px-5 py-3.5">Items Summary</th>
                      <th className="px-5 py-3.5">Expected Delivery</th>
                      <th className="px-5 py-3.5">Total Value</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredPOs.map((po) => (
                      <tr key={po.id} className="hover:bg-background/70 transition-colors">
                        <td className="px-5 py-4 font-mono font-medium text-text">
                          {po.po_number}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-text">{po.supplier_name}</div>
                          {po.notes && <div className="text-[11px] text-muted truncate max-w-xs">{po.notes}</div>}
                        </td>
                        <td className="px-5 py-4 text-muted">
                          <div className="flex flex-col gap-0.5">
                            {po.items.map((it) => (
                              <span key={it.id} className="text-[11px]">
                                • {it.ordered_quantity} {it.purchase_unit} of <span className="font-medium">{it.ingredient_name}</span>
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-muted font-mono text-[11px]">
                          {po.expected_delivery_at}
                        </td>
                        <td className="px-5 py-4 font-semibold text-text">
                          ₹{po.total_estimated_cost_inr.toLocaleString("en-IN")}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-brand-sm text-[10px] font-medium uppercase tracking-wide border ${
                              po.status === "received"
                                ? "bg-success-soft text-success border-success/30"
                                : po.status === "ordered"
                                ? "bg-secondary-soft text-secondary border-secondary/30"
                                : po.status === "partially_received"
                                ? "bg-accent-soft text-accent border-accent/30"
                                : "bg-background text-muted border-border"
                            }`}
                          >
                            {po.status === "received" && <CheckCircle2 className="w-3 h-3 text-success" />}
                            {po.status === "ordered" && <Clock className="w-3 h-3 text-secondary" />}
                            {po.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          {po.status === "ordered" && (
                            <button
                              onClick={() => handleOpenIntake(po)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-brand-sm bg-success hover:bg-success-hover text-primary-foreground text-[11px] font-medium transition-colors shadow-brand-xs"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              Intake Delivery
                            </button>
                          )}
                          {po.status === "received" && (
                            <span className="text-[11px] text-muted font-medium">
                              Ingested to Stock
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SUPPLIERS DIRECTORY */}
      {activeTab === "suppliers" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredSuppliers.map((sup) => (
            <div
              key={sup.id}
              className="p-5 rounded-brand-lg bg-surface border border-border shadow-brand-xs space-y-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <h3 className="text-base font-heading font-medium text-text">
                      {sup.name}
                    </h3>
                    <p className="text-xs text-accent font-medium mt-0.5">
                      {sup.category}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-brand-xs text-[10px] font-mono uppercase bg-background text-muted border border-border">
                    Lead: {sup.lead_time_days}d
                  </span>
                </div>

                <div className="space-y-1.5 py-3 border-t border-b border-border-subtle text-xs text-muted">
                  <div className="flex items-center gap-2">
                    <span className="text-muted text-[11px]">Contact:</span>
                    <span className="font-medium text-text">{sup.contact_name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                    <span className="truncate">{sup.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                    <span>{sup.phone}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-muted text-[11px]">GSTIN:</span>
                    <span className="font-mono text-[11px] text-text">{sup.gstin}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between text-xs">
                <div>
                  <span className="text-muted block text-[10px]">Payment Terms</span>
                  <span className="font-medium text-text">{sup.payment_terms}</span>
                </div>
                <div className="text-right">
                  <span className="text-muted block text-[10px]">Total Fulfilled Spend</span>
                  <span className="font-semibold text-text">
                    ₹{sup.total_spend_inr.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* DELIVERY INTAKE MODAL (Automatic Purchase-Unit -> Base-Unit Conversion) */}
      {showIntakeModal && selectedPO && (
        <div className="fixed inset-0 bg-surface-dark/45 backdrop-blur-[2px] z-modal flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-xl w-full max-h-[90dvh] overflow-y-auto p-6 shadow-brand-lg space-y-5 studio-pop-in">
            <div className="flex items-start justify-between pb-4 border-b border-border">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
                  Delivery Intake & Stock Conversion
                </span>
                <h3 className="text-lg font-heading font-medium text-text">
                  Intake Delivery for {selectedPO.po_number}
                </h3>
                <p className="text-xs text-muted">{selectedPO.supplier_name}</p>
              </div>
              <button
                onClick={() => setShowIntakeModal(false)}
                className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-background"
              >
                ✕
              </button>
            </div>

            {intakeSuccessMsg ? (
              <div className="p-4 rounded-brand-md bg-success-soft border border-success/30 text-success text-xs flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" />
                <span>{intakeSuccessMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleProcessIntake} className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-muted mb-1 font-medium">
                      Delivery Note / Challan #
                    </label>
                    <input
                      type="text"
                      required
                      value={intakeDeliveryNote}
                      onChange={(e) => setIntakeDeliveryNote(e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-muted mb-1 font-medium">
                      Actual Invoice Amount (₹)
                    </label>
                    <input
                      type="number"
                      required
                      value={intakeInvoiceAmount}
                      onChange={(e) => setIntakeInvoiceAmount(e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="text-xs font-semibold text-text uppercase tracking-wider">
                    Received Items & Base Unit Depletion Factor
                  </div>
                  {selectedPO.items.map((it) => {
                    const receivedQty = intakeQuantities[it.id] ?? it.ordered_quantity;
                    const baseUnitsTotal = receivedQty * it.conversion_factor;

                    return (
                      <div
                        key={it.id}
                        className="p-3.5 rounded-brand-md bg-background border border-border space-y-2 text-xs"
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-medium text-text">{it.ingredient_name}</span>
                          <span className="text-[11px] text-muted">
                            Ordered: {it.ordered_quantity} {it.purchase_unit}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 items-center">
                          <div>
                            <label className="block text-[11px] text-muted mb-1">
                              Quantity Received ({it.purchase_unit}):
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={receivedQty}
                              onChange={(e) =>
                                setIntakeQuantities({
                                  ...intakeQuantities,
                                  [it.id]: parseFloat(e.target.value) || 0,
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-surface border border-border rounded-brand-sm text-xs"
                            />
                          </div>

                          {/* Base Unit Calculation Highlight */}
                          <div className="p-2 rounded-brand-sm bg-accent-soft border border-accent/30 text-[11px] text-text">
                            <div className="font-mono text-xs font-semibold">
                              = {baseUnitsTotal.toLocaleString()} {it.base_unit}
                            </div>
                            <div className="text-[10px] text-accent">
                              (Factor: 1 {it.purchase_unit} = {it.conversion_factor} {it.base_unit})
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setShowIntakeModal(false)}
                    className="px-4 py-2 rounded-brand-md text-xs text-muted hover:bg-background"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-xs"
                  >
                    Post Delivery & Ingest to Stock
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* CREATE PURCHASE ORDER MODAL */}
      {showCreatePOModal && (
        <div className="fixed inset-0 bg-surface-dark/45 backdrop-blur-[2px] z-modal flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-6 shadow-brand-lg space-y-4 studio-pop-in">
            <div className="flex items-start justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-lg font-heading font-medium text-text">
                  Create Purchase Order
                </h3>
                <p className="text-xs text-muted">Draft PO with supplier unit conversion specifications</p>
              </div>
              <button
                onClick={() => setShowCreatePOModal(false)}
                className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-background"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePO} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-muted mb-1 font-medium">Select Supplier</label>
                <select
                  value={newPOSupplierId}
                  onChange={(e) => setNewPOSupplierId(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-muted mb-1 font-medium">Ingredient Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Organic Raw Cacao Nibs"
                  value={newPOItemName}
                  onChange={(e) => setNewPOItemName(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-muted mb-1">Order Quantity</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newPOQuantity}
                    onChange={(e) => setNewPOQuantity(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1">Purchase Unit</label>
                  <input
                    type="text"
                    required
                    value={newPOPurchaseUnit}
                    onChange={(e) => setNewPOPurchaseUnit(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1">Unit Cost (₹)</label>
                  <input
                    type="number"
                    required
                    value={newPOUnitPrice}
                    onChange={(e) => setNewPOUnitPrice(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 p-3 rounded-brand-md bg-accent-soft border border-accent/30">
                <div>
                  <label className="block text-[11px] text-text mb-1 font-medium">Base Unit (Inventory)</label>
                  <input
                    type="text"
                    required
                    value={newPOBaseUnit}
                    onChange={(e) => setNewPOBaseUnit(e.target.value)}
                    className="w-full px-2 py-1 bg-surface border border-accent/30 rounded-brand-xs text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-text mb-1 font-medium">Conversion Factor</label>
                  <input
                    type="number"
                    required
                    value={newPOConvFactor}
                    onChange={(e) => setNewPOConvFactor(e.target.value)}
                    className="w-full px-2 py-1 bg-surface border border-accent/30 rounded-brand-xs text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-muted mb-1">Operational Notes</label>
                <textarea
                  rows={2}
                  placeholder="Delivery timing, temperature handling, etc."
                  value={newPONotes}
                  onChange={(e) => setNewPONotes(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowCreatePOModal(false)}
                  className="px-4 py-2 rounded-brand-md text-xs text-muted hover:bg-background"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-xs"
                >
                  Issue Purchase Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ONBOARD SUPPLIER MODAL */}
      {showNewSupplierModal && (
        <div className="fixed inset-0 bg-surface-dark/45 backdrop-blur-[2px] z-modal flex items-center justify-center p-4 studio-fade-in">
          <div className="bg-surface rounded-brand-xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-6 shadow-brand-lg space-y-4 studio-pop-in">
            <div className="flex items-start justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-lg font-heading font-medium text-text">
                  Onboard Supplier
                </h3>
                <p className="text-xs text-muted">Record commercial credentials, GSTIN, and payment terms</p>
              </div>
              <button
                onClick={() => setShowNewSupplierModal(false)}
                className="p-1 rounded-brand-sm text-muted hover:text-text hover:bg-background"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSupplier} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted mb-1 font-medium">Supplier Business Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sahyadri Organics"
                    value={newSupName}
                    onChange={(e) => setNewSupName(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1 font-medium">Category</label>
                  <input
                    type="text"
                    required
                    value={newSupCategory}
                    onChange={(e) => setNewSupCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={newSupContact}
                    onChange={(e) => setNewSupContact(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={newSupPhone}
                    onChange={(e) => setNewSupPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={newSupEmail}
                    onChange={(e) => setNewSupEmail(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1">GSTIN</label>
                  <input
                    type="text"
                    placeholder="27XXXXXXXXXXXXX"
                    value={newSupGstin}
                    onChange={(e) => setNewSupGstin(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted mb-1">Payment Terms</label>
                  <select
                    value={newSupTerms}
                    onChange={(e) => setNewSupTerms(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  >
                    <option value="Immediate / COD">Immediate / COD</option>
                    <option value="Net 15">Net 15</option>
                    <option value="Net 30">Net 30</option>
                    <option value="Prepaid">Prepaid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-muted mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="1"
                    value={newSupLeadDays}
                    onChange={(e) => setNewSupLeadDays(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-brand-sm text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowNewSupplierModal(false)}
                  className="px-4 py-2 rounded-brand-md text-xs text-muted hover:bg-background"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-brand-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary-hover transition-colors shadow-brand-xs"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
