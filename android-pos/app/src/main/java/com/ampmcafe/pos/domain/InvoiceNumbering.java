package com.ampmcafe.pos.domain;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Locale;

/**
 * Indian GST Rule 46(b) compliant invoice numbering:
 * - Strictly <= 16 characters
 * - Format: <SERIES>/<FY>/<SEQ>  (e.g., AM/26-27/0001 -> 13 chars)
 * - Gapless allocation delegated to an atomic transactional SequenceStore
 *   (SQLite BEGIN IMMEDIATE transaction in production).
 */
public final class InvoiceNumbering {

    public static final int MAX_INVOICE_LENGTH = 16;
    public static final String DEFAULT_SERIES = "AM";
    public static final ZoneId INDIA_ZONE = ZoneId.of("Asia/Kolkata");

    private InvoiceNumbering() {}

    /**
     * Transactional storage contract for gapless invoice sequence allocation.
     */
    public interface SequenceStore {
        /**
         * Atomically increments and returns the next 1-based sequence number for (series, fy).
         * Must execute inside the same transaction that persists the finalized invoice.
         */
        long nextSequence(String normalizedSeries, String fy);
    }

    /**
     * Computes Indian Financial Year string in YY-YY format (April 1 to March 31).
     * Example: 2026-04-01 -> "26-27", 2027-03-31 -> "26-27", 2026-03-31 -> "25-26".
     */
    public static String getIndianFinancialYear(LocalDate date) {
        int year = date.getYear();
        int month = date.getMonthValue();
        int startYear = (month >= 4) ? year : (year - 1);
        int endYear = startYear + 1;
        return String.format(Locale.US, "%02d-%02d", startYear % 100, endYear % 100);
    }

    public static String getCurrentIndianFinancialYear() {
        return getIndianFinancialYear(LocalDate.now(INDIA_ZONE));
    }

    /**
     * Normalizes an invoice series prefix to 1..4 uppercase ASCII alphanumeric characters.
     * Keeping series <= 4 chars guarantees room for "/YY-YY/0001" within the 16-char GST cap.
     */
    public static String normalizeSeries(String rawSeries) {
        if (rawSeries == null) {
            return DEFAULT_SERIES;
        }
        String cleaned = rawSeries.toUpperCase(Locale.US).replaceAll("[^A-Z0-9]", "");
        if (cleaned.isEmpty()) {
            return DEFAULT_SERIES;
        }
        if (cleaned.length() > 4) {
            cleaned = cleaned.substring(0, 4);
        }
        return cleaned;
    }

    /**
     * Derives a collision-free 2-character GST Credit Note series prefix from the outlet invoice series.
     * Defaults to "CN" (or "CR" if the outlet invoice series is already "CN").
     */
    public static String creditNoteSeries(String invoiceSeries) {
        String norm = normalizeSeries(invoiceSeries);
        return "CN".equals(norm) ? "CR" : "CN";
    }

    /**
     * Formats an invoice number as <SERIES>/<FY>/<SEQ> with >= 4-digit zero-padded sequence
     * and strictly enforces the Indian GST 16-character maximum.
     */
    public static String format(String rawSeries, String fy, long sequenceNumber) {
        if (sequenceNumber <= 0) {
            throw new IllegalArgumentException("Sequence number must be >= 1");
        }
        if (fy == null || !fy.matches("\\d{2}-\\d{2}")) {
            throw new IllegalArgumentException("Financial year must match YY-YY, got: " + fy);
        }
        String series = normalizeSeries(rawSeries);
        String seqStr = sequenceNumber < 10000L
                ? String.format(Locale.US, "%04d", sequenceNumber)
                : Long.toString(sequenceNumber);
        String invoiceNo = series + "/" + fy + "/" + seqStr;
        if (invoiceNo.length() > MAX_INVOICE_LENGTH) {
            throw new IllegalArgumentException(
                    "Invoice number '" + invoiceNo + "' exceeds GST 16-character limit (" + invoiceNo.length() + " chars)"
            );
        }
        return invoiceNo;
    }

    /**
     * Allocates the next gapless GST invoice number using the provided transactional SequenceStore.
     */
    public static String allocateNext(SequenceStore store, String rawSeries, LocalDate invoiceDate) {
        if (store == null) {
            throw new IllegalArgumentException("SequenceStore cannot be null");
        }
        String series = normalizeSeries(rawSeries);
        String fy = getIndianFinancialYear(invoiceDate != null ? invoiceDate : LocalDate.now(INDIA_ZONE));
        long seq = store.nextSequence(series, fy);
        return format(series, fy, seq);
    }
}
