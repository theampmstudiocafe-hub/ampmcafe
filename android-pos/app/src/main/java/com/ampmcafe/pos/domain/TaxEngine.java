package com.ampmcafe.pos.domain;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Offline POS Pricing, Discount & GST Engine.
 * All monetary amounts are strictly integer paise (1 INR = 100 paise).
 * All percentage rates are strictly integer basis points (100 bps = 1.00%, 500 bps = 5.00%).
 * Rounding rule: exact integer half-up (0.5 paise rounds up).
 */
public final class TaxEngine {

    private TaxEngine() {}

    public enum DiscountType {
        NONE,
        PERCENT,
        FLAT
    }

    public static final class ModifierInput {
        public final String name;
        public final long pricePaise;

        public ModifierInput(String name, long pricePaise) {
            if (pricePaise < 0) {
                throw new IllegalArgumentException("Modifier price cannot be negative");
            }
            this.name = name == null ? "" : name.trim();
            this.pricePaise = pricePaise;
        }
    }

    public static final class LineItemInput {
        public final String menuItemId;
        public final String name;
        public final String station;
        public final int quantity;
        public final long unitPricePaise;
        /** Optional per-item GST rate in bps; null or < 0 inherits outlet default GST rate. */
        public final Integer gstRateBpsOverride;
        public final String notes;
        public final List<ModifierInput> modifiers;

        public LineItemInput(
                String menuItemId,
                String name,
                String station,
                int quantity,
                long unitPricePaise,
                Integer gstRateBpsOverride,
                String notes,
                List<ModifierInput> modifiers
        ) {
            if (quantity <= 0) {
                throw new IllegalArgumentException("Quantity must be positive");
            }
            if (unitPricePaise < 0) {
                throw new IllegalArgumentException("Unit price cannot be negative");
            }
            if (gstRateBpsOverride != null && gstRateBpsOverride > 10000) {
                throw new IllegalArgumentException("GST rate cannot exceed 100%");
            }
            this.menuItemId = menuItemId;
            this.name = name == null ? "" : name.trim();
            this.station = station == null ? "food" : station;
            this.quantity = quantity;
            this.unitPricePaise = unitPricePaise;
            this.gstRateBpsOverride = gstRateBpsOverride;
            this.notes = notes == null ? "" : notes.trim();
            this.modifiers = modifiers == null ? new ArrayList<>() : new ArrayList<>(modifiers);
        }
    }

    public static final class TaxSettings {
        /** Default restaurant GST = 500 bps (5.00% = 2.50% CGST + 2.50% SGST). */
        public final int defaultGstRateBps;
        public final boolean serviceChargeEnabled;
        public final int serviceChargeBps;

        public TaxSettings(int defaultGstRateBps, boolean serviceChargeEnabled, int serviceChargeBps) {
            if (defaultGstRateBps < 0 || defaultGstRateBps > 10000) {
                throw new IllegalArgumentException("Default GST rate must be 0..10000 bps");
            }
            if (serviceChargeBps < 0 || serviceChargeBps > 10000) {
                throw new IllegalArgumentException("Service charge rate must be 0..10000 bps");
            }
            this.defaultGstRateBps = defaultGstRateBps;
            this.serviceChargeEnabled = serviceChargeEnabled;
            this.serviceChargeBps = serviceChargeEnabled ? serviceChargeBps : 0;
        }

        public static TaxSettings defaults() {
            return new TaxSettings(500, false, 0);
        }
    }

    public static final class DiscountInput {
        public final DiscountType type;
        /** For PERCENT: basis points (e.g., 1000 = 10%). For FLAT: integer paise. */
        public final long value;
        public final String reason;

        public DiscountInput(DiscountType type, long value, String reason) {
            this.type = type == null ? DiscountType.NONE : type;
            this.value = Math.max(0L, value);
            this.reason = reason == null ? "" : reason.trim();
        }

        public static DiscountInput none() {
            return new DiscountInput(DiscountType.NONE, 0L, "");
        }
    }

    public static final class CalculatedLineItem {
        public final LineItemInput input;
        public final long modifiersUnitPaise;
        public final long effectiveUnitPricePaise;
        public final long lineSubtotalPaise;
        public final int appliedGstRateBps;

        public CalculatedLineItem(
                LineItemInput input,
                long modifiersUnitPaise,
                long effectiveUnitPricePaise,
                long lineSubtotalPaise,
                int appliedGstRateBps
        ) {
            this.input = input;
            this.modifiersUnitPaise = modifiersUnitPaise;
            this.effectiveUnitPricePaise = effectiveUnitPricePaise;
            this.lineSubtotalPaise = lineSubtotalPaise;
            this.appliedGstRateBps = appliedGstRateBps;
        }
    }

    public static final class CalculatedBill {
        public final long subtotalPaise;
        public final long discountPaise;
        public final DiscountType discountType;
        public final long discountValue;
        public final String discountReason;
        public final long discountedSubtotalPaise;
        public final long serviceChargePaise;
        public final long taxableBasePaise;
        public final int primaryGstRateBps;
        public final long cgstPaise;
        public final long sgstPaise;
        public final long totalGstPaise;
        public final long totalGrossPaise;
        public final List<CalculatedLineItem> lineItems;

        public CalculatedBill(
                long subtotalPaise,
                long discountPaise,
                DiscountType discountType,
                long discountValue,
                String discountReason,
                long discountedSubtotalPaise,
                long serviceChargePaise,
                long taxableBasePaise,
                int primaryGstRateBps,
                long cgstPaise,
                long sgstPaise,
                long totalGstPaise,
                long totalGrossPaise,
                List<CalculatedLineItem> lineItems
        ) {
            this.subtotalPaise = subtotalPaise;
            this.discountPaise = discountPaise;
            this.discountType = discountType;
            this.discountValue = discountValue;
            this.discountReason = discountReason;
            this.discountedSubtotalPaise = discountedSubtotalPaise;
            this.serviceChargePaise = serviceChargePaise;
            this.taxableBasePaise = taxableBasePaise;
            this.primaryGstRateBps = primaryGstRateBps;
            this.cgstPaise = cgstPaise;
            this.sgstPaise = sgstPaise;
            this.totalGstPaise = totalGstPaise;
            this.totalGrossPaise = totalGrossPaise;
            this.lineItems = lineItems;
        }
    }

    /**
     * Exact non-negative integer half-up division: round(numerator / denominator).
     */
    public static long roundHalfUpDiv(long numerator, long denominator) {
        if (denominator <= 0) {
            throw new IllegalArgumentException("Denominator must be positive");
        }
        if (numerator < 0) {
            throw new IllegalArgumentException("Numerator cannot be negative");
        }
        return (numerator + (denominator / 2L)) / denominator;
    }

    /**
     * Calculates order totals, discount (pre-tax per CGST Section 15(3)), optional service charge,
     * and CGST/SGST split in strictly integer paise.
     */
    public static CalculatedBill calculate(
            List<LineItemInput> items,
            TaxSettings settings,
            DiscountInput discount
    ) {
        if (items == null || items.isEmpty()) {
            throw new IllegalArgumentException("Order must contain at least one item");
        }
        TaxSettings cfg = settings == null ? TaxSettings.defaults() : settings;
        DiscountInput disc = discount == null ? DiscountInput.none() : discount;

        long subtotalPaise = 0L;
        List<CalculatedLineItem> calculatedItems = new ArrayList<>(items.size());
        Map<Integer, Long> rateBucketsSubtotal = new LinkedHashMap<>();

        for (LineItemInput item : items) {
            long modUnitPaise = 0L;
            for (ModifierInput mod : item.modifiers) {
                modUnitPaise = Math.addExact(modUnitPaise, mod.pricePaise);
            }
            long effectiveUnit = Math.addExact(item.unitPricePaise, modUnitPaise);
            long lineSub = Math.multiplyExact(effectiveUnit, (long) item.quantity);
            subtotalPaise = Math.addExact(subtotalPaise, lineSub);

            int rateBps = (item.gstRateBpsOverride != null && item.gstRateBpsOverride >= 0)
                    ? item.gstRateBpsOverride
                    : cfg.defaultGstRateBps;

            calculatedItems.add(new CalculatedLineItem(item, modUnitPaise, effectiveUnit, lineSub, rateBps));
            rateBucketsSubtotal.put(rateBps, Math.addExact(rateBucketsSubtotal.getOrDefault(rateBps, 0L), lineSub));
        }

        // Compute discount in integer paise
        long discountPaise = 0L;
        if (disc.type == DiscountType.PERCENT) {
            if (disc.value > 10000L) {
                throw new IllegalArgumentException("Percentage discount cannot exceed 100%");
            }
            discountPaise = roundHalfUpDiv(Math.multiplyExact(subtotalPaise, disc.value), 10000L);
        } else if (disc.type == DiscountType.FLAT) {
            discountPaise = Math.min(disc.value, subtotalPaise);
        }

        if (discountPaise > 0L && disc.reason.isEmpty()) {
            throw new IllegalArgumentException("Discount reason is required when a discount is applied");
        }

        long discountedSubtotalPaise = subtotalPaise - discountPaise;
        long serviceChargePaise = (cfg.serviceChargeEnabled && cfg.serviceChargeBps > 0)
                ? roundHalfUpDiv(Math.multiplyExact(discountedSubtotalPaise, cfg.serviceChargeBps), 10000L)
                : 0L;

        long taxableBasePaise = Math.addExact(discountedSubtotalPaise, serviceChargePaise);

        long cgstPaise = 0L;
        long sgstPaise = 0L;
        int primaryGstRateBps = cfg.defaultGstRateBps;

        if (rateBucketsSubtotal.size() == 1) {
            // Single GST rate across the entire bill (standard cafe case)
            primaryGstRateBps = rateBucketsSubtotal.keySet().iterator().next();
            if (primaryGstRateBps > 0 && taxableBasePaise > 0) {
                cgstPaise = roundHalfUpDiv(Math.multiplyExact(taxableBasePaise, primaryGstRateBps), 20000L);
                sgstPaise = roundHalfUpDiv(Math.multiplyExact(taxableBasePaise, primaryGstRateBps), 20000L);
            }
        } else if (taxableBasePaise > 0 && subtotalPaise > 0) {
            // Mixed GST rate buckets: allocate taxableBasePaise proportionally with exact sum preservation
            long allocated = 0L;
            int largestBucketRate = -1;
            long largestBucketSub = -1L;
            Map<Integer, Long> bucketTaxable = new LinkedHashMap<>();

            for (Map.Entry<Integer, Long> entry : rateBucketsSubtotal.entrySet()) {
                int rateBps = entry.getKey();
                long bucketSub = entry.getValue();
                long share = roundHalfUpDiv(Math.multiplyExact(taxableBasePaise, bucketSub), subtotalPaise);
                bucketTaxable.put(rateBps, share);
                allocated += share;
                if (bucketSub > largestBucketSub) {
                    largestBucketSub = bucketSub;
                    largestBucketRate = rateBps;
                }
            }
            long diff = taxableBasePaise - allocated;
            if (diff != 0L && largestBucketRate >= 0) {
                bucketTaxable.put(largestBucketRate, bucketTaxable.get(largestBucketRate) + diff);
            }
            primaryGstRateBps = largestBucketRate >= 0 ? largestBucketRate : cfg.defaultGstRateBps;

            for (Map.Entry<Integer, Long> entry : bucketTaxable.entrySet()) {
                int rateBps = entry.getKey();
                long base = Math.max(0L, entry.getValue());
                if (rateBps > 0 && base > 0) {
                    cgstPaise = Math.addExact(cgstPaise, roundHalfUpDiv(Math.multiplyExact(base, rateBps), 20000L));
                    sgstPaise = Math.addExact(sgstPaise, roundHalfUpDiv(Math.multiplyExact(base, rateBps), 20000L));
                }
            }
        }

        long totalGstPaise = Math.addExact(cgstPaise, sgstPaise);
        long totalGrossPaise = Math.addExact(taxableBasePaise, totalGstPaise);

        return new CalculatedBill(
                subtotalPaise,
                discountPaise,
                discountPaise > 0 ? disc.type : DiscountType.NONE,
                discountPaise > 0 ? disc.value : 0L,
                discountPaise > 0 ? disc.reason : "",
                discountedSubtotalPaise,
                serviceChargePaise,
                taxableBasePaise,
                primaryGstRateBps,
                cgstPaise,
                sgstPaise,
                totalGstPaise,
                totalGrossPaise,
                calculatedItems
        );
    }

    /**
     * Formats integer paise to ASCII-safe INR string, e.g. 38000 -> "Rs. 380.00".
     */
    public static String formatPaiseAscii(long paise) {
        boolean negative = paise < 0;
        long abs = Math.abs(paise);
        long rupees = abs / 100L;
        long rem = abs % 100L;
        return String.format(Locale.US, "%sRs. %d.%02d", negative ? "-" : "", rupees, rem);
    }

    /**
     * Formats basis points as percentage string, e.g. 250 -> "2.5%", 500 -> "5%".
     */
    public static String formatBpsPercent(int bps) {
        if (bps % 100 == 0) {
            return (bps / 100) + "%";
        }
        if (bps % 10 == 0) {
            return String.format(Locale.US, "%.1f%%", bps / 100.0);
        }
        return String.format(Locale.US, "%.2f%%", bps / 100.0);
    }
}
