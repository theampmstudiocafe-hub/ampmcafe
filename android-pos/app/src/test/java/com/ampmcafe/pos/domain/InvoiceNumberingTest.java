package com.ampmcafe.pos.domain;

import org.junit.Test;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

public class InvoiceNumberingTest {

    @Test
    public void calculatesIndianFinancialYearAcrossAprilBoundary() {
        assertEquals("25-26", InvoiceNumbering.getIndianFinancialYear(LocalDate.of(2026, 3, 31)));
        assertEquals("26-27", InvoiceNumbering.getIndianFinancialYear(LocalDate.of(2026, 4, 1)));
        assertEquals("26-27", InvoiceNumbering.getIndianFinancialYear(LocalDate.of(2026, 11, 21)));
        assertEquals("26-27", InvoiceNumbering.getIndianFinancialYear(LocalDate.of(2027, 3, 31)));
    }

    @Test
    public void formatsStrictlyWithin16CharGstLimit() {
        String inv1 = InvoiceNumbering.format("AM", "26-27", 1L);
        assertEquals("AM/26-27/0001", inv1);
        assertTrue(inv1.length() <= InvoiceNumbering.MAX_INVOICE_LENGTH);

        String invLarge = InvoiceNumbering.format("AM", "26-27", 9999999L);
        assertEquals("AM/26-27/9999999", invLarge);
        assertEquals(16, invLarge.length());

        // 17 chars must be rejected under GST Rule 46(b)
        assertThrows(IllegalArgumentException.class, () ->
                InvoiceNumbering.format("AM", "26-27", 10000000L));

        // 4-char series with 5-digit seq = 16 chars (valid), 6-digit seq = 17 chars (rejected)
        assertEquals("POS1/26-27/99999", InvoiceNumbering.format("pos-1!", "26-27", 99999L));
        assertThrows(IllegalArgumentException.class, () ->
                InvoiceNumbering.format("POS1", "26-27", 100000L));
    }

    @Test
    public void allocatesGaplessSequencePerSeriesAndFinancialYear() {
        Map<String, Long> counters = new HashMap<>();
        InvoiceNumbering.SequenceStore store = (series, fy) -> {
            String key = series + "|" + fy;
            long next = counters.getOrDefault(key, 0L) + 1L;
            counters.put(key, next);
            return next;
        };

        LocalDate fy26 = LocalDate.of(2026, 11, 21);
        LocalDate fy27 = LocalDate.of(2027, 4, 1);

        assertEquals("AM/26-27/0001", InvoiceNumbering.allocateNext(store, "am", fy26));
        assertEquals("AM/26-27/0002", InvoiceNumbering.allocateNext(store, "AM", fy26));
        assertEquals("AM/26-27/0003", InvoiceNumbering.allocateNext(store, "AM", fy26));

        // New FY resets cleanly to 0001 without gaps in prior FY
        assertEquals("AM/27-28/0001", InvoiceNumbering.allocateNext(store, "AM", fy27));
    }

    @Test
    public void normalizesInvalidOrBlankSeriesSafely() {
        assertEquals("AM", InvoiceNumbering.normalizeSeries(null));
        assertEquals("AM", InvoiceNumbering.normalizeSeries("   "));
        assertEquals("AM", InvoiceNumbering.normalizeSeries("---"));
        assertEquals("CAFE", InvoiceNumbering.normalizeSeries("cafe-pune-01"));
    }

    @Test
    public void derivesCollisionFreeCreditNoteSeriesWithinGstLimit() {
        assertEquals("CN", InvoiceNumbering.creditNoteSeries("AM"));
        assertEquals("CR", InvoiceNumbering.creditNoteSeries("CN"));
        String cn = InvoiceNumbering.format(InvoiceNumbering.creditNoteSeries("AM"), "26-27", 1L);
        assertEquals("CN/26-27/0001", cn);
        assertTrue(cn.length() <= InvoiceNumbering.MAX_INVOICE_LENGTH);
    }
}
