package com.ampmcafe.pos.domain;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.assertTrue;

public class CsvExporterTest {

    @Test
    public void escapesCommasQuotesAndFormatsInvoiceAndCreditNoteRows() {
        CsvExporter.GstRegisterRow inv = new CsvExporter.GstRegisterRow();
        inv.dateIst = "2026-12-07 11:30:00";
        inv.docType = "INVOICE";
        inv.docNumber = "AM/26-27/0001";
        inv.originalInvoiceNumber = "";
        inv.status = "COMPLETED";
        inv.orderLabel = "Table 1, Patio";
        inv.operatorName = "Owner";
        inv.subtotalPaise = 40000L;
        inv.discountPaise = 4000L;
        inv.discountReason = "VIP \"Regular\", 10%";
        inv.serviceChargePaise = 0L;
        inv.taxableBasePaise = 36000L;
        inv.gstRateBps = 500;
        inv.cgstPaise = 900L;
        inv.sgstPaise = 900L;
        inv.totalGstPaise = 1800L;
        inv.totalGrossPaise = 37800L;
        inv.paymentSummary = "CASH:200.00 + UPI:178.00";
        inv.paymentRef = "UPI:12345";
        inv.notes = "";

        CsvExporter.GstRegisterRow cn = new CsvExporter.GstRegisterRow();
        cn.dateIst = "2026-12-07 11:45:00";
        cn.docType = "CREDIT_NOTE";
        cn.docNumber = "CN/26-27/0001";
        cn.originalInvoiceNumber = "AM/26-27/0001";
        cn.status = "REFUND";
        cn.orderLabel = "";
        cn.operatorName = "Manager";
        cn.subtotalPaise = -40000L;
        cn.discountPaise = -4000L;
        cn.discountReason = "";
        cn.serviceChargePaise = 0L;
        cn.taxableBasePaise = -36000L;
        cn.gstRateBps = 500;
        cn.cgstPaise = -900L;
        cn.sgstPaise = -900L;
        cn.totalGstPaise = -1800L;
        cn.totalGrossPaise = -37800L;
        cn.paymentSummary = "REFUND_CASH";
        cn.paymentRef = "";
        cn.notes = "Wrong item";

        String csv = CsvExporter.buildGstRegisterCsv(Arrays.asList(inv, cn));
        assertTrue(csv.contains("\"Table 1, Patio\""));
        assertTrue(csv.contains("\"VIP \"\"Regular\"\", 10%\""));
        assertTrue(csv.contains("AM/26-27/0001"));
        assertTrue(csv.contains("378.00"));
        assertTrue(csv.contains("CN/26-27/0001,AM/26-27/0001"));
        assertTrue(csv.contains("-378.00"));
    }

    @Test
    public void rendersStrictlyPrintableAscii58mmSlips() {
        EscPosReceiptRenderer.KotReceiptData kot = new EscPosReceiptRenderer.KotReceiptData();
        kot.kotNumber = 7;
        kot.stationCode = "beverage";
        kot.stationName = "Beverage Bar";
        kot.orderLabel = "T3";
        kot.sourceType = "TAB";
        kot.createdAtFormatted = "07/12/26 11:30 AM";
        kot.operatorName = "Cashier";
        kot.items = Collections.singletonList(
                new EscPosReceiptRenderer.KotItemData("Café Matcha ₹260", 2, "Oat Milk", "Extra hot")
        );
        String kotAscii = EscPosReceiptRenderer.renderKotAscii(kot);
        assertAsciiWithin58mm(kotAscii);
        assertTrue(kotAscii.contains("KOT #007"));
        assertTrue(kotAscii.contains("BEVERAGE BAR"));

        EscPosReceiptRenderer.CreditNoteReceiptData cn = new EscPosReceiptRenderer.CreditNoteReceiptData();
        cn.outletName = "THE AM:PM CAFE";
        cn.gstin = "27AAAAA0000A1Z5";
        cn.creditNoteNumber = "CN/26-27/0001";
        cn.originalInvoiceNumber = "AM/26-27/0001";
        cn.actionType = "VOID";
        cn.refundMethod = "CASH";
        cn.reason = "Duplicate bill";
        cn.createdAtFormatted = "07/12/26 11:40 AM";
        cn.authorizedByName = "Owner";
        cn.subtotalPaise = 20000L;
        cn.taxableBasePaise = 20000L;
        cn.gstRateBps = 500;
        cn.cgstPaise = 500L;
        cn.sgstPaise = 500L;
        cn.totalGrossPaise = 21000L;
        String cnAscii = EscPosReceiptRenderer.renderCreditNoteAscii(cn);
        assertAsciiWithin58mm(cnAscii);
        assertTrue(cnAscii.contains("GST CREDIT NOTE"));
        assertTrue(cnAscii.contains("CN/26-27/0001"));

        EscPosReceiptRenderer.ZReportData zr = new EscPosReceiptRenderer.ZReportData();
        zr.outletName = "THE AM:PM CAFE";
        zr.reportTitle = "SHIFT Z-REPORT";
        zr.periodLabel = "2026-12-07";
        zr.generatedAtFormatted = "07/12/26 10:00 PM";
        zr.operatorName = "Owner";
        zr.completedOrderCount = 12;
        zr.voidRefundCount = 1;
        zr.netSalesPaise = 540000L;
        zr.hasShiftDrawer = true;
        zr.openingCashPaise = 200000L;
        zr.cashSalesPaise = 250000L;
        zr.expectedCashPaise = 450000L;
        zr.countedCashPaise = 448000L;
        zr.variancePaise = -2000L;
        String zAscii = EscPosReceiptRenderer.renderZReportAscii(zr);
        assertAsciiWithin58mm(zAscii);
        assertTrue(zAscii.contains("SHIFT Z-REPORT"));
        assertTrue(zAscii.contains("CASH DRAWER RECON"));
    }

    private void assertAsciiWithin58mm(String text) {
        for (String line : text.split("\n")) {
            assertTrue("Line exceeds 32 cols: '" + line + "' (" + line.length() + ")", line.length() <= 32);
            for (int i = 0; i < line.length(); i++) {
                char c = line.charAt(i);
                assertTrue("Non-ASCII char in slip: " + (int) c, c >= 0x20 && c <= 0x7E);
            }
        }
    }
}
