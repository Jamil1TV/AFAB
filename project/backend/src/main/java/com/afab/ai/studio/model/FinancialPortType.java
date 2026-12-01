package com.afab.ai.studio.model;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Shared 17-type port vocabulary for AFAB Decision Flow Studio.
 * Enforces strict semantic & monetary boundaries between connected financial nodes.
 */
public enum FinancialPortType {
    MONEY("Money", "مبلغ مالي", "emerald", "diamond"),
    NUMBER("Number", "رقم", "sky", "circle"),
    PERCENTAGE("Percentage (%)", "نسبة مئوية (%)", "amber", "circle"),
    INTEGER("Integer", "عدد صحيح", "cyan", "circle"),
    BOOLEAN("Boolean", "شرط منطقي", "slate", "square"),
    DATE("Date", "تاريخ", "indigo", "square"),
    DURATION("Duration", "مدة", "violet", "square"),
    TEXT("Text", "نص", "zinc", "square"),
    CURRENCY_CODE("Currency", "رمز العملة", "teal", "square"),
    MONEY_SERIES("Money Series", "سلسلة مالية شهرية", "emerald", "bars"),
    NUMBER_SERIES("Number Series", "سلسلة رقمية", "sky", "bars"),
    DATA_TABLE("Data Table", "جدول بيانات", "indigo", "bars"),
    CUSTOMER_SET("Customers", "مجموعة عملاء", "purple", "square"),
    INVOICE_SET("Invoices / AR", "فواتير مستحقة", "orange", "square"),
    FX_RATE("Pinned FX Rate", "سعر صرف موثّق", "gold", "diamond"),
    SCENARIO_RESULT("Scenario Result", "نتيجة محاكاة", "violet", "bars"),
    DOCUMENT_CONTEXT("Document Context", "سياق مستند", "rose", "square");

    private final String labelEn;
    private final String labelAr;
    private final String colorToken;
    private final String shape;

    FinancialPortType(String labelEn, String labelAr, String colorToken, String shape) {
        this.labelEn = labelEn;
        this.labelAr = labelAr;
        this.colorToken = colorToken;
        this.shape = shape;
    }

    public String getLabelEn() { return labelEn; }
    public String getLabelAr() { return labelAr; }
    public String getColorToken() { return colorToken; }
    public String getShape() { return shape; }

    private static final Map<FinancialPortType, Set<FinancialPortType>> WIDENING_RULES = Map.of(
            INTEGER, Set.of(NUMBER, DURATION),
            PERCENTAGE, Set.of(NUMBER)
    );

    public static boolean isTypeCompatible(FinancialPortType sourceType, FinancialPortType targetPrimaryType, List<FinancialPortType> targetAccepted) {
        if (sourceType == null || targetPrimaryType == null) {
            return false;
        }
        if (matchesSingle(sourceType, targetPrimaryType)) {
            return true;
        }
        if (targetAccepted != null) {
            for (FinancialPortType candidate : targetAccepted) {
                if (matchesSingle(sourceType, candidate)) {
                    return true;
                }
            }
        }
        return false;
    }

    private static boolean matchesSingle(FinancialPortType source, FinancialPortType target) {
        if (source == target) {
            return true;
        }
        return WIDENING_RULES.getOrDefault(source, Set.of()).contains(target);
    }
}
