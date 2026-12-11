package com.ampmcafe.pos.domain;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

public class PaymentSplitterTest {

    @Test
    public void reconcilesSplitCashAndUpiExactly() {
        PaymentSplitter.ReconciledPayments r = PaymentSplitter.reconcile(
                52500L,
                Arrays.asList(
                        new PaymentSplitter.PaymentLegInput("CASH", 20000L, "", 50000L),
                        new PaymentSplitter.PaymentLegInput("UPI", 32500L, "UTR998877", 0L)
                )
        );

        assertEquals("SPLIT", r.summaryMethod);
        assertEquals(2, r.legs.size());
        assertEquals(50000L, r.totalCashTenderedPaise);
        assertEquals(30000L, r.totalChangeDuePaise);
        assertEquals("UPI:UTR998877", r.summaryRef);
    }

    @Test
    public void rejectsMismatchedSplitSum() {
        assertThrows(IllegalArgumentException.class, () -> PaymentSplitter.reconcile(
                50000L,
                Arrays.asList(
                        new PaymentSplitter.PaymentLegInput("CASH", 20000L, "", 0L),
                        new PaymentSplitter.PaymentLegInput("CARD", 25000L, "4242", 0L)
                )
        ));
    }

    @Test
    public void rejectsCashTenderedLessThanCashLeg() {
        assertThrows(IllegalArgumentException.class, () -> PaymentSplitter.reconcile(
                50000L,
                Collections.singletonList(
                        new PaymentSplitter.PaymentLegInput("CASH", 50000L, "", 40000L)
                )
        ));
    }

    @Test
    public void supportsZeroTotalCompOrder() {
        PaymentSplitter.ReconciledPayments r = PaymentSplitter.reconcile(
                0L,
                Collections.singletonList(new PaymentSplitter.PaymentLegInput("CASH", 0L, "", 0L))
        );
        assertEquals("CASH", r.summaryMethod);
        assertEquals(1, r.legs.size());
        assertEquals(0L, r.legs.get(0).amountPaise);
    }
}
