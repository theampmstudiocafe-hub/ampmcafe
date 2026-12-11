package com.ampmcafe.pos.domain;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;

/**
 * ASCII-Safe 58mm (32-column) ESC/POS Receipt Renderer.
 * Reuses the exact ESC/POS command bytes and ASCII sanitization conventions from src/lib/hardware/escpos.ts.
 */
public final class EscPosReceiptRenderer {

    public static final int WIDTH_58MM = 32;

    // Standard ESC/POS command sequences
    public static final byte[] CMD_INIT = new byte[]{0x1B, 0x40};                      // ESC @
    public static final byte[] CMD_CUT_PARTIAL = new byte[]{0x1D, 0x56, 0x42, 0x00};   // GS V B 0
    public static final byte[] CMD_KICK_DRAWER = new byte[]{0x1B, 0x70, 0x00, 0x19, (byte) 0xFA}; // ESC p 0 25 250

    private EscPosReceiptRenderer() {}

    public static final class ReceiptItem {
        public final String name;
        public final int quantity;
        public final long lineSubtotalPaise;
        public final List<String> modifierNames;
        public final String notes;

        public ReceiptItem(String name, int quantity, long lineSubtotalPaise, List<String> modifierNames, String notes) {
            this.name = name;
            this.quantity = quantity;
            this.lineSubtotalPaise = lineSubtotalPaise;
            this.modifierNames = modifierNames == null ? new ArrayList<>() : modifierNames;
            this.notes = notes == null ? "" : notes;
        }
    }

    public static final class ReceiptData {
        public String outletName;
        public String addressLine1;
        public String addressLine2;
        public String phone;
        public String gstin;
        public String footerText;

        public String invoiceNumber;
        public String createdAtFormatted;
        public String orderLabel;
        public String cashierName;

        public List<ReceiptItem> items = new ArrayList<>();

        public long subtotalPaise;
        public long discountPaise;
        public String discountReason;
        public long serviceChargePaise;
        public long taxableBasePaise;
        public int gstRateBps;
        public long cgstPaise;
        public long sgstPaise;
        public long totalGrossPaise;

        public String paymentMethod; // CASH, CARD, UPI, SPLIT
        public String paymentRef;
        public long cashTenderedPaise;
        public long changeDuePaise;
        public List<PaymentSplitter.ValidatedLeg> paymentLegs = new ArrayList<>();
        public boolean isReprint;
    }

    public static final class CreditNoteReceiptData {
        public String outletName;
        public String addressLine1;
        public String addressLine2;
        public String phone;
        public String gstin;
        public String creditNoteNumber;
        public String originalInvoiceNumber;
        public String actionType; // VOID or REFUND
        public String refundMethod; // CASH, CARD, UPI, ORIGINAL
        public String reason;
        public String createdAtFormatted;
        public String authorizedByName;
        public long subtotalPaise;
        public long discountPaise;
        public long serviceChargePaise;
        public long taxableBasePaise;
        public int gstRateBps;
        public long cgstPaise;
        public long sgstPaise;
        public long totalGrossPaise;
    }

    public static final class KotItemData {
        public final String name;
        public final int quantity;
        public final String modifiersText;
        public final String notes;

        public KotItemData(String name, int quantity, String modifiersText, String notes) {
            this.name = name;
            this.quantity = quantity;
            this.modifiersText = modifiersText == null ? "" : modifiersText;
            this.notes = notes == null ? "" : notes;
        }
    }

    public static final class KotReceiptData {
        public int kotNumber;
        public String stationName;
        public String stationCode;
        public String orderLabel;
        public String sourceType; // COUNTER or TAB
        public String invoiceNumber;
        public String createdAtFormatted;
        public String operatorName;
        public List<KotItemData> items = new ArrayList<>();
    }

    public static final class ZReportData {
        public String outletName;
        public String gstin;
        public String reportTitle; // e.g. "SHIFT Z-REPORT" or "DAILY SALES REPORT"
        public String periodLabel;
        public String generatedAtFormatted;
        public String operatorName;
        public String firstInvoice;
        public String lastInvoice;
        public int completedOrderCount;
        public int voidRefundCount;
        public long grossSubtotalPaise;
        public long totalDiscountPaise;
        public long totalServiceChargePaise;
        public long netTaxablePaise;
        public long netCgstPaise;
        public long netSgstPaise;
        public long netSalesPaise;
        public long creditNotesTotalPaise;
        public long cashSalesPaise;
        public long cardSalesPaise;
        public long upiSalesPaise;
        public long cashRefundsPaise;
        public long foodSalesPaise;
        public long beverageSalesPaise;
        public long dessertSalesPaise;
        // Optional shift cash drawer reconciliation
        public boolean hasShiftDrawer;
        public long openingCashPaise;
        public long cashInPaise;
        public long cashOutPaise;
        public long expectedCashPaise;
        public long countedCashPaise;
        public long variancePaise;
        public String closingNotes;
    }

    /**
     * Strips accents/diacritics, replaces Unicode rupee sign with "Rs. ", and removes non-printable ASCII.
     */
    public static String sanitizeAscii(String input) {
        if (input == null) return "";
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("[\\u0300-\\u036f]", "")
                .replace("\u20B9", "Rs. ")
                .replace("\u2013", "-")
                .replace("\u2014", "-")
                .replace("\u2018", "'")
                .replace("\u2019", "'")
                .replace("\u201C", "\"")
                .replace("\u201D", "\"");
        StringBuilder sb = new StringBuilder(normalized.length());
        for (int i = 0; i < normalized.length(); i++) {
            char c = normalized.charAt(i);
            if ((c >= 0x20 && c <= 0x7E) || c == '\n') {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String repeat(char c, int count) {
        StringBuilder sb = new StringBuilder(Math.max(0, count));
        for (int i = 0; i < count; i++) sb.append(c);
        return sb.toString();
    }

    private static String centerLine(String text, int width) {
        String clean = sanitizeAscii(text).trim();
        if (clean.length() > width) {
            clean = clean.substring(0, width);
        }
        int pad = Math.max(0, (width - clean.length()) / 2);
        return repeat(' ', pad) + clean;
    }

    private static String twoColumnLine(String left, String right, int width) {
        String l = sanitizeAscii(left);
        String r = sanitizeAscii(right);
        if (r.length() >= width) {
            return r.substring(0, width);
        }
        int maxLeft = Math.max(0, width - r.length() - 1);
        if (l.length() > maxLeft) {
            l = l.substring(0, maxLeft);
        }
        int spaces = Math.max(1, width - l.length() - r.length());
        return l + repeat(' ', spaces) + r;
    }

    private static List<String> wrapLine(String text, int width, String indent) {
        List<String> out = new ArrayList<>();
        String clean = sanitizeAscii(text).trim();
        if (clean.isEmpty()) return out;
        int effWidth = Math.max(8, width - indent.length());
        int idx = 0;
        while (idx < clean.length()) {
            int end = Math.min(clean.length(), idx + effWidth);
            out.add(indent + clean.substring(idx, end));
            idx = end;
        }
        return out;
    }

    public static String renderCustomerReceiptAscii(ReceiptData data) {
        final int w = WIDTH_58MM;
        final String sep = repeat('-', w);
        final String dbl = repeat('=', w);
        List<String> lines = new ArrayList<>();

        if (data.isReprint) {
            lines.add(dbl);
            lines.add(centerLine("*** REPRINT COPY ***", w));
            lines.add(dbl);
        }

        lines.add(centerLine(data.outletName != null && !data.outletName.isEmpty() ? data.outletName : "OFFLINE POS", w));
        if (data.addressLine1 != null && !data.addressLine1.trim().isEmpty()) {
            lines.add(centerLine(data.addressLine1, w));
        }
        if (data.addressLine2 != null && !data.addressLine2.trim().isEmpty()) {
            lines.add(centerLine(data.addressLine2, w));
        }
        if (data.phone != null && !data.phone.trim().isEmpty()) {
            lines.add(centerLine("Ph: " + data.phone.trim(), w));
        }
        if (data.gstin != null && !data.gstin.trim().isEmpty()) {
            lines.add(centerLine("GSTIN: " + data.gstin.trim(), w));
        }

        lines.add(sep);
        lines.add(centerLine(data.gstRateBps > 0 ? "TAX INVOICE" : "BILL OF SUPPLY", w));
        lines.add(sep);

        lines.add(twoColumnLine("Inv:", data.invoiceNumber != null ? data.invoiceNumber : "", w));
        lines.add(twoColumnLine("Date:", data.createdAtFormatted != null ? data.createdAtFormatted : "", w));
        if (data.orderLabel != null && !data.orderLabel.trim().isEmpty()) {
            lines.add(twoColumnLine("Order:", data.orderLabel.trim(), w));
        }
        if (data.cashierName != null && !data.cashierName.trim().isEmpty()) {
            lines.add(twoColumnLine("Cashier:", data.cashierName.trim(), w));
        }

        lines.add(sep);
        lines.add(twoColumnLine("QTY ITEM", "AMOUNT", w));
        lines.add(sep);

        for (ReceiptItem item : data.items) {
            String amt = TaxEngine.formatPaiseAscii(item.lineSubtotalPaise);
            String label = item.quantity + "x " + item.name;
            lines.add(twoColumnLine(label, amt, w));
            if (!item.modifierNames.isEmpty()) {
                String modText = "+ " + String.join(", ", item.modifierNames);
                lines.addAll(wrapLine(modText, w, "  "));
            }
            if (!item.notes.isEmpty()) {
                lines.addAll(wrapLine("Note: " + item.notes, w, "  "));
            }
        }

        lines.add(sep);
        lines.add(twoColumnLine("Subtotal:", TaxEngine.formatPaiseAscii(data.subtotalPaise), w));
        if (data.discountPaise > 0) {
            lines.add(twoColumnLine("Discount:", "-" + TaxEngine.formatPaiseAscii(data.discountPaise), w));
            if (data.discountReason != null && !data.discountReason.trim().isEmpty()) {
                lines.addAll(wrapLine("Reason: " + data.discountReason, w, "  "));
            }
        }
        if (data.serviceChargePaise > 0) {
            lines.add(twoColumnLine("Service Chg:", TaxEngine.formatPaiseAscii(data.serviceChargePaise), w));
        }
        if (data.cgstPaise > 0 || data.sgstPaise > 0) {
            int halfBps = data.gstRateBps / 2;
            String halfPct = TaxEngine.formatBpsPercent(halfBps);
            lines.add(twoColumnLine("Taxable:", TaxEngine.formatPaiseAscii(data.taxableBasePaise), w));
            lines.add(twoColumnLine("CGST (" + halfPct + "):", TaxEngine.formatPaiseAscii(data.cgstPaise), w));
            lines.add(twoColumnLine("SGST (" + halfPct + "):", TaxEngine.formatPaiseAscii(data.sgstPaise), w));
        }

        lines.add(dbl);
        lines.add(twoColumnLine("GRAND TOTAL:", TaxEngine.formatPaiseAscii(data.totalGrossPaise), w));
        lines.add(dbl);

        if (data.paymentLegs != null && data.paymentLegs.size() > 1) {
            lines.add(centerLine("SPLIT PAYMENT", w));
            for (PaymentSplitter.ValidatedLeg leg : data.paymentLegs) {
                lines.add(twoColumnLine("  " + leg.method + ":", TaxEngine.formatPaiseAscii(leg.amountPaise), w));
                if (leg.paymentRef != null && !leg.paymentRef.trim().isEmpty()) {
                    lines.add(twoColumnLine("    Ref:", leg.paymentRef.trim(), w));
                }
                if ("CASH".equals(leg.method) && leg.cashTenderedPaise > 0) {
                    lines.add(twoColumnLine("    Tendered:", TaxEngine.formatPaiseAscii(leg.cashTenderedPaise), w));
                    if (leg.changeDuePaise > 0) {
                        lines.add(twoColumnLine("    Change:", TaxEngine.formatPaiseAscii(leg.changeDuePaise), w));
                    }
                }
            }
        } else {
            String payMode = data.paymentMethod != null ? data.paymentMethod.toUpperCase() : "CASH";
            lines.add(twoColumnLine("Paid Via:", payMode, w));
            if (data.paymentRef != null && !data.paymentRef.trim().isEmpty()) {
                lines.add(twoColumnLine("Ref:", data.paymentRef.trim(), w));
            }
            if ("CASH".equals(payMode) && data.cashTenderedPaise > 0) {
                lines.add(twoColumnLine("Cash Given:", TaxEngine.formatPaiseAscii(data.cashTenderedPaise), w));
                if (data.changeDuePaise > 0) {
                    lines.add(twoColumnLine("Change:", TaxEngine.formatPaiseAscii(data.changeDuePaise), w));
                }
            }
        }

        lines.add(sep);
        if (data.footerText != null && !data.footerText.trim().isEmpty()) {
            for (String footerLine : data.footerText.split("\\r?\\n")) {
                if (!footerLine.trim().isEmpty()) {
                    lines.add(centerLine(footerLine, w));
                }
            }
        } else {
            lines.add(centerLine("Thank You! Visit Again.", w));
        }

        return String.join("\n", lines) + "\n";
    }

    public static String renderProvisionalBillAscii(ReceiptData data) {
        final int w = WIDTH_58MM;
        final String sep = repeat('-', w);
        final String dbl = repeat('=', w);
        List<String> lines = new ArrayList<>();

        lines.add(dbl);
        lines.add(centerLine("*** PROVISIONAL BILL ***", w));
        lines.add(centerLine("NOT A TAX INVOICE", w));
        lines.add(dbl);

        lines.add(centerLine(data.outletName != null && !data.outletName.isEmpty() ? data.outletName : "OFFLINE POS", w));
        if (data.addressLine1 != null && !data.addressLine1.trim().isEmpty()) {
            lines.add(centerLine(data.addressLine1, w));
        }
        if (data.phone != null && !data.phone.trim().isEmpty()) {
            lines.add(centerLine("Ph: " + data.phone.trim(), w));
        }
        lines.add(sep);
        lines.add(twoColumnLine("Table/Tab:", data.orderLabel != null ? data.orderLabel : "Tab", w));
        lines.add(twoColumnLine("Date:", data.createdAtFormatted != null ? data.createdAtFormatted : "", w));
        if (data.cashierName != null && !data.cashierName.trim().isEmpty()) {
            lines.add(twoColumnLine("Staff:", data.cashierName.trim(), w));
        }
        lines.add(sep);
        lines.add(twoColumnLine("QTY ITEM", "AMOUNT", w));
        lines.add(sep);
        for (ReceiptItem item : data.items) {
            String amt = TaxEngine.formatPaiseAscii(item.lineSubtotalPaise);
            lines.add(twoColumnLine(item.quantity + "x " + item.name, amt, w));
            if (!item.modifierNames.isEmpty()) {
                lines.addAll(wrapLine("+ " + String.join(", ", item.modifierNames), w, "  "));
            }
            if (!item.notes.isEmpty()) {
                lines.addAll(wrapLine("Note: " + item.notes, w, "  "));
            }
        }
        lines.add(sep);
        lines.add(twoColumnLine("Subtotal:", TaxEngine.formatPaiseAscii(data.subtotalPaise), w));
        if (data.discountPaise > 0) {
            lines.add(twoColumnLine("Discount:", "-" + TaxEngine.formatPaiseAscii(data.discountPaise), w));
        }
        if (data.serviceChargePaise > 0) {
            lines.add(twoColumnLine("Service Chg:", TaxEngine.formatPaiseAscii(data.serviceChargePaise), w));
        }
        if (data.cgstPaise > 0 || data.sgstPaise > 0) {
            int halfBps = data.gstRateBps / 2;
            String halfPct = TaxEngine.formatBpsPercent(halfBps);
            lines.add(twoColumnLine("CGST (" + halfPct + "):", TaxEngine.formatPaiseAscii(data.cgstPaise), w));
            lines.add(twoColumnLine("SGST (" + halfPct + "):", TaxEngine.formatPaiseAscii(data.sgstPaise), w));
        }
        lines.add(dbl);
        lines.add(twoColumnLine("ESTIMATED TOTAL:", TaxEngine.formatPaiseAscii(data.totalGrossPaise), w));
        lines.add(dbl);
        lines.add(centerLine("Please pay at counter.", w));
        lines.add(centerLine("Tax invoice issued on payment.", w));
        return String.join("\n", lines) + "\n";
    }

    public static String renderCreditNoteAscii(CreditNoteReceiptData data) {
        final int w = WIDTH_58MM;
        final String sep = repeat('-', w);
        final String dbl = repeat('=', w);
        List<String> lines = new ArrayList<>();

        lines.add(dbl);
        lines.add(centerLine("GST CREDIT NOTE", w));
        lines.add(centerLine("[" + sanitizeAscii(data.actionType != null ? data.actionType : "REFUND") + "]", w));
        lines.add(dbl);
        lines.add(centerLine(data.outletName != null && !data.outletName.isEmpty() ? data.outletName : "OFFLINE POS", w));
        if (data.gstin != null && !data.gstin.trim().isEmpty()) {
            lines.add(centerLine("GSTIN: " + data.gstin.trim(), w));
        }
        lines.add(sep);
        lines.add(twoColumnLine("CN No:", data.creditNoteNumber != null ? data.creditNoteNumber : "", w));
        lines.add(twoColumnLine("Orig Inv:", data.originalInvoiceNumber != null ? data.originalInvoiceNumber : "", w));
        lines.add(twoColumnLine("Date:", data.createdAtFormatted != null ? data.createdAtFormatted : "", w));
        lines.add(twoColumnLine("Auth By:", data.authorizedByName != null ? data.authorizedByName : "", w));
        lines.add(twoColumnLine("Refund Via:", data.refundMethod != null ? data.refundMethod : "ORIGINAL", w));
        lines.add(sep);
        if (data.reason != null && !data.reason.trim().isEmpty()) {
            lines.addAll(wrapLine("Reason: " + data.reason.trim(), w, ""));
            lines.add(sep);
        }
        lines.add(twoColumnLine("Subtotal:", "-" + TaxEngine.formatPaiseAscii(data.subtotalPaise), w));
        if (data.discountPaise > 0) {
            lines.add(twoColumnLine("Discount:", TaxEngine.formatPaiseAscii(data.discountPaise), w));
        }
        if (data.serviceChargePaise > 0) {
            lines.add(twoColumnLine("Service Chg:", "-" + TaxEngine.formatPaiseAscii(data.serviceChargePaise), w));
        }
        if (data.cgstPaise > 0 || data.sgstPaise > 0) {
            int halfBps = data.gstRateBps / 2;
            String halfPct = TaxEngine.formatBpsPercent(halfBps);
            lines.add(twoColumnLine("Taxable:", "-" + TaxEngine.formatPaiseAscii(data.taxableBasePaise), w));
            lines.add(twoColumnLine("CGST (" + halfPct + "):", "-" + TaxEngine.formatPaiseAscii(data.cgstPaise), w));
            lines.add(twoColumnLine("SGST (" + halfPct + "):", "-" + TaxEngine.formatPaiseAscii(data.sgstPaise), w));
        }
        lines.add(dbl);
        lines.add(twoColumnLine("CREDIT TOTAL:", "-" + TaxEngine.formatPaiseAscii(data.totalGrossPaise), w));
        lines.add(dbl);
        lines.add(centerLine("Original invoice stands", w));
        lines.add(centerLine("cancelled / credited.", w));
        return String.join("\n", lines) + "\n";
    }

    public static String renderKotAscii(KotReceiptData data) {
        final int w = WIDTH_58MM;
        final String sep = repeat('-', w);
        final String dbl = repeat('=', w);
        List<String> lines = new ArrayList<>();

        String kotTag = String.format(java.util.Locale.US, "KOT #%03d", data.kotNumber);
        String stTitle = (data.stationName != null && !data.stationName.trim().isEmpty())
                ? data.stationName.trim().toUpperCase(java.util.Locale.US)
                : (data.stationCode != null ? data.stationCode.toUpperCase(java.util.Locale.US) : "KITCHEN");

        lines.add(dbl);
        lines.add(centerLine("** " + stTitle + " **", w));
        lines.add(centerLine(kotTag + " | " + (data.sourceType != null ? data.sourceType : "POS"), w));
        lines.add(dbl);
        lines.add(twoColumnLine("Table/Order:", data.orderLabel != null ? data.orderLabel : "Counter", w));
        if (data.invoiceNumber != null && !data.invoiceNumber.trim().isEmpty()) {
            lines.add(twoColumnLine("Inv:", data.invoiceNumber.trim(), w));
        }
        lines.add(twoColumnLine("Time:", data.createdAtFormatted != null ? data.createdAtFormatted : "", w));
        if (data.operatorName != null && !data.operatorName.trim().isEmpty()) {
            lines.add(twoColumnLine("By:", data.operatorName.trim(), w));
        }
        lines.add(sep);
        for (KotItemData item : data.items) {
            lines.addAll(wrapLine(item.quantity + "x  " + item.name, w, ""));
            if (!item.modifiersText.trim().isEmpty()) {
                lines.addAll(wrapLine("+ " + item.modifiersText.trim(), w, "   "));
            }
            if (!item.notes.trim().isEmpty()) {
                lines.addAll(wrapLine("NOTE: " + item.notes.trim(), w, "   "));
            }
        }
        lines.add(dbl);
        return String.join("\n", lines) + "\n";
    }

    public static String renderZReportAscii(ZReportData d) {
        final int w = WIDTH_58MM;
        final String sep = repeat('-', w);
        final String dbl = repeat('=', w);
        List<String> lines = new ArrayList<>();

        lines.add(dbl);
        lines.add(centerLine(d.reportTitle != null ? d.reportTitle : "DAY-END Z-REPORT", w));
        lines.add(centerLine(d.outletName != null && !d.outletName.isEmpty() ? d.outletName : "OFFLINE POS", w));
        if (d.gstin != null && !d.gstin.trim().isEmpty()) {
            lines.add(centerLine("GSTIN: " + d.gstin.trim(), w));
        }
        lines.add(dbl);
        lines.add(twoColumnLine("Period:", d.periodLabel != null ? d.periodLabel : "Today", w));
        lines.add(twoColumnLine("Printed:", d.generatedAtFormatted != null ? d.generatedAtFormatted : "", w));
        if (d.operatorName != null && !d.operatorName.trim().isEmpty()) {
            lines.add(twoColumnLine("By:", d.operatorName.trim(), w));
        }
        if (d.firstInvoice != null && !d.firstInvoice.isEmpty()) {
            lines.add(twoColumnLine("First Inv:", d.firstInvoice, w));
            lines.add(twoColumnLine("Last Inv:", d.lastInvoice != null ? d.lastInvoice : d.firstInvoice, w));
        }
        lines.add(sep);
        lines.add(centerLine("SALES & GST SUMMARY", w));
        lines.add(sep);
        lines.add(twoColumnLine("Paid Invoices:", String.valueOf(d.completedOrderCount), w));
        lines.add(twoColumnLine("Voids/Refunds:", String.valueOf(d.voidRefundCount), w));
        lines.add(twoColumnLine("Gross Subtot:", TaxEngine.formatPaiseAscii(d.grossSubtotalPaise), w));
        lines.add(twoColumnLine("Discounts:", "-" + TaxEngine.formatPaiseAscii(d.totalDiscountPaise), w));
        if (d.totalServiceChargePaise > 0) {
            lines.add(twoColumnLine("Service Chg:", TaxEngine.formatPaiseAscii(d.totalServiceChargePaise), w));
        }
        lines.add(twoColumnLine("Net Taxable:", TaxEngine.formatPaiseAscii(d.netTaxablePaise), w));
        lines.add(twoColumnLine("Net CGST:", TaxEngine.formatPaiseAscii(d.netCgstPaise), w));
        lines.add(twoColumnLine("Net SGST:", TaxEngine.formatPaiseAscii(d.netSgstPaise), w));
        if (d.creditNotesTotalPaise > 0) {
            lines.add(twoColumnLine("Credit Notes:", "-" + TaxEngine.formatPaiseAscii(d.creditNotesTotalPaise), w));
        }
        lines.add(dbl);
        lines.add(twoColumnLine("NET SALES:", TaxEngine.formatPaiseAscii(d.netSalesPaise), w));
        lines.add(dbl);

        lines.add(centerLine("TENDER BREAKDOWN", w));
        lines.add(sep);
        lines.add(twoColumnLine("Cash Sales:", TaxEngine.formatPaiseAscii(d.cashSalesPaise), w));
        lines.add(twoColumnLine("Card Sales:", TaxEngine.formatPaiseAscii(d.cardSalesPaise), w));
        lines.add(twoColumnLine("UPI Sales:", TaxEngine.formatPaiseAscii(d.upiSalesPaise), w));
        if (d.cashRefundsPaise > 0) {
            lines.add(twoColumnLine("Cash Refunds:", "-" + TaxEngine.formatPaiseAscii(d.cashRefundsPaise), w));
        }

        lines.add(sep);
        lines.add(centerLine("BY STATION (PRE-TAX)", w));
        lines.add(sep);
        lines.add(twoColumnLine("Food:", TaxEngine.formatPaiseAscii(d.foodSalesPaise), w));
        lines.add(twoColumnLine("Beverage:", TaxEngine.formatPaiseAscii(d.beverageSalesPaise), w));
        lines.add(twoColumnLine("Dessert:", TaxEngine.formatPaiseAscii(d.dessertSalesPaise), w));

        if (d.hasShiftDrawer) {
            lines.add(sep);
            lines.add(centerLine("CASH DRAWER RECON", w));
            lines.add(sep);
            lines.add(twoColumnLine("Opening Float:", TaxEngine.formatPaiseAscii(d.openingCashPaise), w));
            lines.add(twoColumnLine("+ Cash Sales:", TaxEngine.formatPaiseAscii(d.cashSalesPaise), w));
            if (d.cashRefundsPaise > 0) {
                lines.add(twoColumnLine("- Cash Refund:", "-" + TaxEngine.formatPaiseAscii(d.cashRefundsPaise), w));
            }
            if (d.cashInPaise > 0) {
                lines.add(twoColumnLine("+ Cash In:", TaxEngine.formatPaiseAscii(d.cashInPaise), w));
            }
            if (d.cashOutPaise > 0) {
                lines.add(twoColumnLine("- Cash Out:", "-" + TaxEngine.formatPaiseAscii(d.cashOutPaise), w));
            }
            lines.add(twoColumnLine("Expected Cash:", TaxEngine.formatPaiseAscii(d.expectedCashPaise), w));
            lines.add(twoColumnLine("Counted Cash:", TaxEngine.formatPaiseAscii(d.countedCashPaise), w));
            String varPrefix = d.variancePaise > 0 ? "+" : "";
            lines.add(twoColumnLine("Variance:", varPrefix + TaxEngine.formatPaiseAscii(d.variancePaise), w));
            if (d.closingNotes != null && !d.closingNotes.trim().isEmpty()) {
                lines.addAll(wrapLine("Note: " + d.closingNotes.trim(), w, ""));
            }
        }
        lines.add(dbl);
        lines.add(centerLine("--- END OF REPORT ---", w));
        return String.join("\n", lines) + "\n";
    }

    public static String renderTestSlipAscii(String outletName, String printerTarget, String timestamp, boolean openCashDrawer) {
        final int w = WIDTH_58MM;
        final String sep = repeat('-', w);
        final String dbl = repeat('=', w);
        List<String> lines = new ArrayList<>();
        lines.add(dbl);
        lines.add(centerLine("58MM PRINTER TEST SLIP", w));
        lines.add(centerLine(outletName != null && !outletName.isEmpty() ? outletName : "OFFLINE POS", w));
        lines.add(sep);
        lines.add(twoColumnLine("Target:", printerTarget != null ? printerTarget : "UNKNOWN", w));
        lines.add(twoColumnLine("Width:", "32 Cols (58mm)", w));
        lines.add(twoColumnLine("Time:", timestamp != null ? timestamp : "", w));
        lines.add(twoColumnLine("Currency:", "Rs. 123.45 (ASCII)", w));
        if (openCashDrawer) {
            lines.add(centerLine(">> CASH DRAWER PULSE <<", w));
        }
        lines.add(sep);
        lines.add(centerLine("0123456789 ABCDEFGHIJKLMNOP", w));
        lines.add(dbl);
        lines.add(centerLine("[PRINT TEST OK]", w));
        return String.join("\n", lines) + "\n";
    }

    /**
     * Converts sanitized ASCII receipt text into ESC/POS binary bytes ready for raw TCP 9100 or Bluetooth SPP.
     */
    public static byte[] toEscPosBytes(String asciiText, boolean openCashDrawer) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            out.write(CMD_INIT);
            String safe = sanitizeAscii(asciiText);
            out.write(safe.getBytes(StandardCharsets.US_ASCII));
            out.write("\n\n\n\n".getBytes(StandardCharsets.US_ASCII));
            out.write(CMD_CUT_PARTIAL);
            if (openCashDrawer) {
                out.write(CMD_KICK_DRAWER);
            }
        } catch (Exception ignored) {
            // ByteArrayOutputStream never throws IOException
        }
        return out.toByteArray();
    }
}
