package com.ampmcafe.pos.domain;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

public class TaxEngineTest {

    @Test
    public void calculatesStandard5PercentGstInIntegerPaiseWithModifiers() {
        TaxEngine.LineItemInput bowl = new TaxEngine.LineItemInput(
                "item_1", "Earth Bowl", "food", 2, 38000L, null, "",
                Collections.singletonList(new TaxEngine.ModifierInput("Add Avocado", 8000L))
        );
        // Unit = 38000 + 8000 = 46000; x2 = 92000 paise (Rs. 920.00)
        // CGST 2.5% = 2300, SGST 2.5% = 2300, Total = 96600 paise (Rs. 966.00)
        TaxEngine.CalculatedBill bill = TaxEngine.calculate(
                Collections.singletonList(bowl),
                TaxEngine.TaxSettings.defaults(),
                TaxEngine.DiscountInput.none()
        );

        assertEquals(92000L, bill.subtotalPaise);
        assertEquals(0L, bill.discountPaise);
        assertEquals(92000L, bill.taxableBasePaise);
        assertEquals(2300L, bill.cgstPaise);
        assertEquals(2300L, bill.sgstPaise);
        assertEquals(4600L, bill.totalGstPaise);
        assertEquals(96600L, bill.totalGrossPaise);
        assertEquals("Rs. 966.00", TaxEngine.formatPaiseAscii(bill.totalGrossPaise));
    }

    @Test
    public void appliesHalfUpRoundingOnExactHalfPaise() {
        // 20 paise @ 5% GST -> 2.5% CGST = 0.5 paise -> rounds half-up to 1 paise each
        TaxEngine.LineItemInput item = new TaxEngine.LineItemInput(
                "item_half", "Mint", "food", 1, 20L, null, "", Collections.emptyList()
        );
        TaxEngine.CalculatedBill bill = TaxEngine.calculate(
                Collections.singletonList(item),
                TaxEngine.TaxSettings.defaults(),
                TaxEngine.DiscountInput.none()
        );

        assertEquals(20L, bill.subtotalPaise);
        assertEquals(1L, bill.cgstPaise);
        assertEquals(1L, bill.sgstPaise);
        assertEquals(22L, bill.totalGrossPaise);
    }

    @Test
    public void appliesPercentAndFlatDiscountsPreTaxWithMandatoryReason() {
        TaxEngine.LineItemInput latte = new TaxEngine.LineItemInput(
                "item_latte", "Matcha Latte", "beverage", 1, 20000L, null, "", Collections.emptyList()
        );

        // 10% discount (1000 bps) = 2000 paise -> taxable 18000 -> CGST 450, SGST 450 -> total 18900
        TaxEngine.CalculatedBill pctBill = TaxEngine.calculate(
                Collections.singletonList(latte),
                TaxEngine.TaxSettings.defaults(),
                new TaxEngine.DiscountInput(TaxEngine.DiscountType.PERCENT, 1000L, "Regular guest")
        );
        assertEquals(2000L, pctBill.discountPaise);
        assertEquals("Regular guest", pctBill.discountReason);
        assertEquals(18000L, pctBill.taxableBasePaise);
        assertEquals(450L, pctBill.cgstPaise);
        assertEquals(450L, pctBill.sgstPaise);
        assertEquals(18900L, pctBill.totalGrossPaise);

        // Flat discount clamped at subtotal (Rs. 500 flat on Rs. 200 item -> Rs. 200 discount, Rs. 0 total)
        TaxEngine.CalculatedBill flatBill = TaxEngine.calculate(
                Collections.singletonList(latte),
                TaxEngine.TaxSettings.defaults(),
                new TaxEngine.DiscountInput(TaxEngine.DiscountType.FLAT, 50000L, "Owner comp")
        );
        assertEquals(20000L, flatBill.discountPaise);
        assertEquals(0L, flatBill.taxableBasePaise);
        assertEquals(0L, flatBill.totalGrossPaise);
    }

    @Test
    public void rejectsDiscountWithoutReason() {
        TaxEngine.LineItemInput item = new TaxEngine.LineItemInput(
                "item_1", "Coffee", "beverage", 1, 15000L, null, "", Collections.emptyList()
        );
        assertThrows(IllegalArgumentException.class, () -> TaxEngine.calculate(
                Collections.singletonList(item),
                TaxEngine.TaxSettings.defaults(),
                new TaxEngine.DiscountInput(TaxEngine.DiscountType.PERCENT, 500L, "   ")
        ));
    }

    @Test
    public void supportsServiceChargeAndMixedGstOverrides() {
        TaxEngine.LineItemInput food = new TaxEngine.LineItemInput(
                "i1", "Salad", "food", 1, 10000L, 500, "", Collections.emptyList()
        );
        TaxEngine.LineItemInput bottle = new TaxEngine.LineItemInput(
                "i2", "Sparkling Water", "beverage", 1, 10000L, 1800, "", Collections.emptyList()
        );
        // Subtotal 20000; 10% service charge = 2000; taxable = 22000 split 11000 @ 5% + 11000 @ 18%
        // 5% bucket: CGST 275 + SGST 275 = 550
        // 18% bucket: CGST 990 + SGST 990 = 1980
        // Total GST = 2530, Grand Total = 24530
        TaxEngine.CalculatedBill bill = TaxEngine.calculate(
                Arrays.asList(food, bottle),
                new TaxEngine.TaxSettings(500, true, 1000),
                TaxEngine.DiscountInput.none()
        );
        assertEquals(20000L, bill.subtotalPaise);
        assertEquals(2000L, bill.serviceChargePaise);
        assertEquals(22000L, bill.taxableBasePaise);
        assertEquals(1265L, bill.cgstPaise);
        assertEquals(1265L, bill.sgstPaise);
        assertEquals(24530L, bill.totalGrossPaise);
    }
}
