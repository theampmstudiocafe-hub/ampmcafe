package com.ampmcafe.pos.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Validates and reconciles single or split tender payments (CASH, CARD, UPI) in integer paise.
 */
public final class PaymentSplitter {

    private static final Set<String> VALID_METHODS = new HashSet<>(Arrays.asList("CASH", "CARD", "UPI"));

    private PaymentSplitter() {}

    public static final class PaymentLegInput {
        public final String method;
        public final long amountPaise;
        public final String paymentRef;
        public final long cashTenderedPaise;

        public PaymentLegInput(String method, long amountPaise, String paymentRef, long cashTenderedPaise) {
            this.method = method == null ? "" : method.trim().toUpperCase(Locale.US);
            this.amountPaise = amountPaise;
            this.paymentRef = paymentRef == null ? "" : paymentRef.trim();
            this.cashTenderedPaise = Math.max(0L, cashTenderedPaise);
        }
    }

    public static final class ValidatedLeg {
        public final String method;
        public final long amountPaise;
        public final String paymentRef;
        public final long cashTenderedPaise;
        public final long changeDuePaise;

        public ValidatedLeg(String method, long amountPaise, String paymentRef,
                            long cashTenderedPaise, long changeDuePaise) {
            this.method = method;
            this.amountPaise = amountPaise;
            this.paymentRef = paymentRef;
            this.cashTenderedPaise = cashTenderedPaise;
            this.changeDuePaise = changeDuePaise;
        }
    }

    public static final class ReconciledPayments {
        /** Single method name ("CASH", "CARD", "UPI") or "SPLIT" when multiple methods are used. */
        public final String summaryMethod;
        public final String summaryRef;
        public final long totalCashTenderedPaise;
        public final long totalChangeDuePaise;
        public final List<ValidatedLeg> legs;

        public ReconciledPayments(String summaryMethod, String summaryRef,
                                  long totalCashTenderedPaise, long totalChangeDuePaise,
                                  List<ValidatedLeg> legs) {
            this.summaryMethod = summaryMethod;
            this.summaryRef = summaryRef;
            this.totalCashTenderedPaise = totalCashTenderedPaise;
            this.totalChangeDuePaise = totalChangeDuePaise;
            this.legs = legs;
        }
    }

    /**
     * Validates split or single payment legs against the exact integer-paise grand total.
     */
    public static ReconciledPayments reconcile(long totalGrossPaise, List<PaymentLegInput> inputs) {
        if (totalGrossPaise < 0L) {
            throw new IllegalArgumentException("Grand total cannot be negative");
        }
        if (inputs == null || inputs.isEmpty()) {
            throw new IllegalArgumentException("At least one payment leg is required");
        }

        List<ValidatedLeg> legs = new ArrayList<>();
        Set<String> distinctMethods = new HashSet<>();
        long sum = 0L;
        long totalCashTendered = 0L;
        long totalChange = 0L;
        List<String> refs = new ArrayList<>();

        for (PaymentLegInput in : inputs) {
            if (!VALID_METHODS.contains(in.method)) {
                throw new IllegalArgumentException("Payment method must be CASH, CARD, or UPI");
            }
            if (in.amountPaise < 0L) {
                throw new IllegalArgumentException("Payment leg amount cannot be negative");
            }
            // Skip zero-amount legs unless totalGrossPaise is 0 (100% comp order)
            if (in.amountPaise == 0L && totalGrossPaise > 0L) {
                continue;
            }
            long tendered = 0L;
            long change = 0L;
            if ("CASH".equals(in.method)) {
                if (in.cashTenderedPaise > 0L) {
                    if (in.cashTenderedPaise < in.amountPaise) {
                        throw new IllegalArgumentException("Cash tendered is less than cash payment amount");
                    }
                    tendered = in.cashTenderedPaise;
                    change = tendered - in.amountPaise;
                }
            }

            sum = Math.addExact(sum, in.amountPaise);
            totalCashTendered = Math.addExact(totalCashTendered, tendered);
            totalChange = Math.addExact(totalChange, change);
            distinctMethods.add(in.method);
            if (!in.paymentRef.isEmpty()) {
                refs.add(in.method + ":" + in.paymentRef);
            }
            legs.add(new ValidatedLeg(in.method, in.amountPaise, in.paymentRef, tendered, change));
        }

        if (legs.isEmpty()) {
            if (totalGrossPaise == 0L) {
                String fallbackMethod = VALID_METHODS.contains(inputs.get(0).method) ? inputs.get(0).method : "CASH";
                legs.add(new ValidatedLeg(fallbackMethod, 0L, "", 0L, 0L));
                distinctMethods.add(fallbackMethod);
            } else {
                throw new IllegalArgumentException("At least one non-zero payment leg is required");
            }
        }

        if (sum != totalGrossPaise) {
            throw new IllegalArgumentException(
                    "Split payments total (" + TaxEngine.formatPaiseAscii(sum) +
                    ") must exactly match grand total (" + TaxEngine.formatPaiseAscii(totalGrossPaise) + ")"
            );
        }

        String summaryMethod = distinctMethods.size() == 1
                ? distinctMethods.iterator().next()
                : "SPLIT";

        String summaryRef;
        if (legs.size() == 1) {
            summaryRef = legs.get(0).paymentRef;
        } else {
            summaryRef = String.join(" | ", refs);
        }

        return new ReconciledPayments(summaryMethod, summaryRef, totalCashTendered, totalChange, legs);
    }
}
