package com.ampmcafe.pos.domain;

import java.util.List;
import java.util.Locale;

/**
 * RFC 4180 CSV generator for Indian GST Sales & Credit Note Register exports.
 */
public final class CsvExporter {

    private CsvExporter() {}

    public static final class GstRegisterRow {
        public String dateIst;
        public String docType; // INVOICE or CREDIT_NOTE
        public String docNumber;
        public String originalInvoiceNumber;
        public String status;
        public String orderLabel;
        public String operatorName;
        public long subtotalPaise;
        public long discountPaise;
        public String discountReason;
        public long serviceChargePaise;
        public long taxableBasePaise;
        public int gstRateBps;
        public long cgstPaise;
        public long sgstPaise;
        public long totalGstPaise;
        public long totalGrossPaise;
        public String paymentSummary;
        public String paymentRef;
        public String notes;
    }

    public static String escape(String value) {
        if (value == null) return "";
        boolean needsQuotes = value.contains(",") || value.contains("\"")
                || value.contains("\n") || value.contains("\r");
        if (!needsQuotes) return value;
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }

    public static String formatPaiseDecimal(long paise) {
        boolean neg = paise < 0L;
        long abs = Math.abs(paise);
        return String.format(Locale.US, "%s%d.%02d", neg ? "-" : "", abs / 100L, abs % 100L);
    }

    public static String buildGstRegisterCsv(List<GstRegisterRow> rows) {
        StringBuilder sb = new StringBuilder();
        sb.append("Date_IST,Doc_Type,Document_Number,Original_Invoice,Status,Order_Label,Operator,")
          .append("Subtotal_INR,Discount_INR,Discount_Reason,Service_Charge_INR,Taxable_Value_INR,")
          .append("GST_Rate_Pct,CGST_INR,SGST_INR,Total_GST_INR,Grand_Total_INR,Payment_Mode,Payment_Ref,Notes\r\n");

        if (rows != null) {
            for (GstRegisterRow r : rows) {
                sb.append(escape(r.dateIst)).append(',')
                  .append(escape(r.docType)).append(',')
                  .append(escape(r.docNumber)).append(',')
                  .append(escape(r.originalInvoiceNumber)).append(',')
                  .append(escape(r.status)).append(',')
                  .append(escape(r.orderLabel)).append(',')
                  .append(escape(r.operatorName)).append(',')
                  .append(formatPaiseDecimal(r.subtotalPaise)).append(',')
                  .append(formatPaiseDecimal(r.discountPaise)).append(',')
                  .append(escape(r.discountReason)).append(',')
                  .append(formatPaiseDecimal(r.serviceChargePaise)).append(',')
                  .append(formatPaiseDecimal(r.taxableBasePaise)).append(',')
                  .append(escape(TaxEngine.formatBpsPercent(r.gstRateBps))).append(',')
                  .append(formatPaiseDecimal(r.cgstPaise)).append(',')
                  .append(formatPaiseDecimal(r.sgstPaise)).append(',')
                  .append(formatPaiseDecimal(r.totalGstPaise)).append(',')
                  .append(formatPaiseDecimal(r.totalGrossPaise)).append(',')
                  .append(escape(r.paymentSummary)).append(',')
                  .append(escape(r.paymentRef)).append(',')
                  .append(escape(r.notes)).append("\r\n");
            }
        }
        return sb.toString();
    }
}
