package com.afab.ai.service;

import com.afab.ai.domain.AiInsight;
import com.afab.ai.dto.AiEvidenceItem;
import com.afab.ai.dto.AiPulseDTO.PulseAlert;
import com.afab.ai.dto.AiWeeklyBriefingDTO.BriefingHighlight;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Deterministic bilingual formatter (English & Arabic) for AFAB Pulse v2 insights,
 * alerts, evidence items, and weekly briefing highlights.
 */
final class AiPulseLocalizer {

    private AiPulseLocalizer() {}

    static boolean isArabic(String lang, String acceptLanguage) {
        if (lang != null && !lang.isBlank()) {
            return lang.trim().toLowerCase(Locale.ROOT).startsWith("ar");
        }
        return acceptLanguage != null && acceptLanguage.trim().toLowerCase(Locale.ROOT).startsWith("ar");
    }

    static boolean isArabic(String lang) {
        return lang != null && lang.trim().toLowerCase(Locale.ROOT).startsWith("ar");
    }

    record LocalizedText(
            String title,
            String summary,
            String recommendedNextStep,
            String actionLabel,
            String copilotPrompt
    ) {}

    static LocalizedText formatInsight(
            AiInsight ins,
            Map<String, Object> calc,
            List<AiEvidenceItem> evidence,
            boolean isAr
    ) {
        if (!isAr) {
            return new LocalizedText(
                    ins.getTitle(),
                    ins.getSummary(),
                    ins.getRecommendedNextStep(),
                    ins.getActionLabel() != null ? ins.getActionLabel() : "Review",
                    ins.getCopilotPrompt() != null ? ins.getCopilotPrompt() : ins.getTitle()
            );
        }

        String kind = ins.getKind() != null ? ins.getKind().toUpperCase(Locale.ROOT) : "";
        String curr = ins.getCurrency() != null && !ins.getCurrency().isBlank() ? ins.getCurrency() : "USD";
        String method = ins.getCalculationMethod() != null ? ins.getCalculationMethod() : "";

        return switch (kind) {
            case "SPENDING_SPIKE" -> {
                String cat = categoryDisplayAr(str(calc, "category", "هذه الفئة"));
                String currSpend = dec(calc, "currentSpend", "0.00");
                String avg = dec(calc, "threeMonthAverage", "0.00");
                String pct = decInt(calc, "deltaPercent", "0");
                yield new LocalizedText(
                        "ارتفاع إنفاق \"" + cat + "\" بنسبة " + pct + "% عن متوسط 3 أشهر",
                        "تم إنفاق " + currSpend + " " + curr + " هذا الشهر مقابل " + avg + " " + curr + " كمتوسط آخر 3 أشهر.",
                        "راجع أكبر معاملات \"" + cat + "\" للتحقق مما إذا كانت الزيادة لمرة واحدة أم متكررة.",
                        "تحليل الارتفاع",
                        "حلّل سبب ارتفاع مصروفاتي في فئة \"" + cat + "\" بنسبة " + pct + "% هذا الشهر مقارنة بآخر 3 أشهر."
                );
            }
            case "REVENUE_SLOWDOWN" -> {
                String mtd = dec(calc, "mtdRevenue", "0.00");
                String prior = dec(calc, "priorMonthSameDaysRevenue", "0.00");
                String days = decInt(calc, "elapsedDays", "1");
                String drop = dec(calc, "dropPercent", "0");
                yield new LocalizedText(
                        "تراجع الإيرادات بنسبة " + drop + "% خلال أول " + days + " يوماً",
                        "تم تحصيل " + mtd + " " + curr + " في الأيام 1–" + days + " مقابل " + prior + " " + curr + " خلال نفس الأيام المكتملة من الشهر الماضي.",
                        "راجع الفواتير المعلقة وتحصيلات العملاء الأخيرة.",
                        "مراجعة الإيرادات",
                        "قارن إيراداتي منذ بداية الشهر خلال أول " + days + " يوماً بالشهر الماضي واشرح ما الذي تغير."
                );
            }
            case "UNUSUAL_TRANSACTION" -> {
                String txDesc = firstNonBlank(
                        str(calc, "transactionDescription", null),
                        !evidence.isEmpty() ? evidence.get(0).title() : null,
                        stripPrefix(ins.getTitle(), "Unusual amount needs review: ")
                );
                String cat = categoryDisplayAr(firstNonBlank(
                        str(calc, "category", null),
                        !evidence.isEmpty() ? evidence.get(0).subtitle() : null,
                        "غير مصنف"
                ));
                String amt = dec(calc, "transactionAmount", "0.00");
                String med = dec(calc, "categoryMedian", "0.00");
                String n = decInt(calc, "sampleSize", "5");
                yield new LocalizedText(
                        "مبلغ غير معتاد يتطلب المراجعة: " + txDesc,
                        "تم تسجيل " + amt + " " + curr + " في فئة \"" + cat + "\" (الوسيط التاريخي " + med + " " + curr + " عبر " + n + " معاملات). تحقق مما إذا كان شراءً لمرة واحدة.",
                        "أكّد ما إذا كان هذا مصروفاً استثنائياً أو أضفه كملاحظة في ذاكرة العمل.",
                        "فحص المعاملة",
                        "افحص المصروف غير المعتاد '" + txDesc + "' بقيمة " + amt + " " + curr + " واسألني إن كنت أريد حفظه كمصروف لمرة واحدة."
                );
            }
            case "DUPLICATE_EXPENSE" -> {
                String desc = firstNonBlank(
                        str(calc, "description", null),
                        !evidence.isEmpty() ? evidence.get(0).title() : null,
                        stripPrefix(ins.getTitle(), "Possible duplicate (needs review): ")
                );
                String amt = dec(calc, "amount", "0.00");
                String d = decInt(calc, "daysApart", "0");
                String d1 = evidence.size() > 1 && evidence.get(1).date() != null ? evidence.get(1).date() : "";
                String d2 = !evidence.isEmpty() && evidence.get(0).date() != null ? evidence.get(0).date() : "";
                String datesInfo = (!d1.isBlank() && !d2.isBlank()) ? " (" + d1 + " و " + d2 + ")" : " (خلال " + d + " أيام)";
                yield new LocalizedText(
                        "احتمال تكرار مصروف (يتطلب المراجعة): " + desc,
                        "عمليتا خصم بقيمة " + amt + " " + curr + " خلال 3 أيام" + datesInfo + ". لم يتم حذف أي سجل تلقائياً.",
                        "تحقق من الإيصالين واحذف أحدهما يدوياً فقط إذا تم الخصم مرتين.",
                        "فحص التكرار",
                        "ابحث في معاملاتي الأخيرة عن '" + desc + "' وتحقق مما إذا كان هناك خصم مكرر."
                );
            }
            case "CATEGORY_INCONSISTENCY" -> {
                String desc = firstNonBlank(
                        str(calc, "description", null),
                        !evidence.isEmpty() ? evidence.get(0).title() : null,
                        stripPrefix(ins.getTitle(), "Category check needed: ")
                );
                String currCat = categoryDisplayAr(str(calc, "currentCategory", "—"));
                String histCat = categoryDisplayAr(str(calc, "historicalCategory", "—"));
                String hCount = decInt(calc, "historicalCount", "2");
                String total = decInt(calc, "totalMatches", "2");
                yield new LocalizedText(
                        "مراجعة التصنيف مطلوبة: " + desc,
                        "مُصنفة كـ '" + currCat + "'، بينما " + hCount + " من أصل " + total + " معاملات سابقة صُنّفت ضمن '" + histCat + "'.",
                        "راجع تصنيف المعاملة أو أكّد هذا الاستثناء.",
                        "مراجعة التصنيف",
                        "لماذا صُنّفت معاملة '" + desc + "' ضمن '" + currCat + "' بدلاً من '" + histCat + "'؟"
                );
            }
            case "MISSING_RECEIPTS" -> {
                String cnt = decInt(calc, "missingReceiptCount", "0");
                String tot = dec(calc, "missingReceiptTotal", "0.00");
                String win = decInt(calc, "windowDays", "60");
                yield new LocalizedText(
                        cnt + " مصروفات بدون إيصالات مرفقة",
                        "بإجمالي " + tot + " " + curr + " خلال آخر " + win + " يوماً بدون مستندات إثبات مرفقة.",
                        "ارفع صور الإيصالات في صفحة المعاملات أو اسحبها مباشرة إلى المساعد الذكي.",
                        "مراجعة النواقص",
                        "اعرض لي جميع المصروفات التي ينقصها إيصال خلال آخر " + win + " يوماً."
                );
            }
            case "DATA_QUALITY_DRIFT" -> {
                String uncat = decInt(calc, "uncategorizedCount", "0");
                String pct = decInt(calc, "uncategorizedPercent", "0");
                yield new LocalizedText(
                        uncat + " معاملات بدون تصنيف",
                        pct + "% من المعاملات الحديثة تفتقر إلى تصنيف، مما يجعل تقارير الإنفاق وتنبيهات الميزانيات غير مكتملة.",
                        "حدد تصنيف المعاملات للحفاظ على دقة تنبيهات النبض والمساعد الذكي.",
                        "إصلاح التصنيفات",
                        "اعرض معاملاتي غير المصنفة خلال آخر 90 يوماً واقترح التصنيف المناسب لكل منها."
                );
            }
            case "BUDGET_BURN" -> {
                String bName = firstNonBlank(
                        str(calc, "budgetName", null),
                        !evidence.isEmpty() ? evidence.get(0).title() : null,
                        stripPrefix(stripPrefix(ins.getTitle(), "Over budget: "), "Fast burn rate on ")
                );
                if ("budget_daily_velocity".equalsIgnoreCase(method)) {
                    String burn = dec(calc, "dailyBurnRate", "0.00");
                    String day = decInt(calc, "projectedExhaustDay", "1");
                    yield new LocalizedText(
                            "استهلاك سريع لميزانية: " + bName,
                            "بالوتيرة الحالية (" + burn + " " + curr + "/يوم)، ستصل هذه الميزانية إلى 100% بحلول اليوم " + day + ".",
                            "اضبط وتيرة الإنفاق القادم للبقاء ضمن الحد المحدد.",
                            "تحليل الوتيرة",
                            "حلّل وتيرة استهلاك ميزانية '" + bName + "' واعرض أكبر المعاملات المؤثرة فيها."
                    );
                }
                String actual = dec(calc, "actualSpending", "0.00");
                String limit = dec(calc, "budgetAmount", "0.00");
                String pct = dec(calc, "percentageConsumed", "100.0");
                yield new LocalizedText(
                        "تجاوز الميزانية: " + bName,
                        "تم استهلاك " + pct + "% (" + actual + " / " + limit + " " + curr + ").",
                        "راجع المصروفات المسجلة ضمن فئة هذه الميزانية.",
                        "فحص الميزانية",
                        "افحص تجاوز ميزانية '" + bName + "' واعرض المعاملات التي دفعتها لتجاوز الحد."
                );
            }
            case "OVERDUE_INVOICES" -> {
                String cnt = decInt(calc, "overdueCount", "1");
                String tot = dec(calc, "overdueTotal", "0.00");
                String days = decInt(calc, "topOverdueDays", "1");
                String invNum = firstNonBlank(str(calc, "topInvoiceNumber", null), "INV");
                String cust = firstNonBlank(str(calc, "topCustomerName", null), "العميل");
                yield new LocalizedText(
                        cnt + " فواتير متأخرة (" + tot + " " + curr + ")",
                        "أكبر فاتورة متأخرة: " + invNum + " (" + cust + "، متأخرة " + days + " يوماً).",
                        "أرسل تذكيراً مهذباً عبر البريد الإلكتروني أو واتساب لتحصيل المبالغ المتأخرة.",
                        "صياغة تذكير",
                        "اكتب تذكيراً مهذباً بالدفع (للبريد الإلكتروني وواتساب) للفاتورة المتأخرة " + invNum + "."
                );
            }
            default -> new LocalizedText(
                    ins.getTitle(),
                    ins.getSummary(),
                    ins.getRecommendedNextStep(),
                    ins.getActionLabel() != null ? ins.getActionLabel() : "مراجعة",
                    ins.getCopilotPrompt() != null ? ins.getCopilotPrompt() : ins.getTitle()
            );
        };
    }

    static PulseAlert toPulseAlert(
            AiInsight ins,
            Map<String, Object> calc,
            List<AiEvidenceItem> evidence,
            boolean isAr
    ) {
        LocalizedText txt = formatInsight(ins, calc, evidence, isAr);
        return new PulseAlert(
                ins.getFingerprint(),
                ins.getKind(),
                ins.getSeverity(),
                txt.title(),
                txt.summary(),
                ins.getMetricValue(),
                ins.getCurrency(),
                txt.actionLabel(),
                txt.copilotPrompt(),
                ins.getHref() != null ? ins.getHref() : "/dashboard/transactions"
        );
    }

    static List<AiEvidenceItem> localizeEvidence(List<AiEvidenceItem> items, boolean isAr) {
        if (!isAr || items == null || items.isEmpty()) {
            return items != null ? items : List.of();
        }
        List<AiEvidenceItem> out = new ArrayList<>(items.size());
        for (AiEvidenceItem item : items) {
            String sub = item.subtitle();
            if ("Uncategorized".equalsIgnoreCase(sub)) {
                sub = "غير مصنف";
            } else if (sub != null && sub.endsWith("d overdue")) {
                String days = sub.substring(0, sub.length() - "d overdue".length()).trim();
                sub = "متأخرة " + days + " يوم";
            }
            out.add(new AiEvidenceItem(
                    item.type(),
                    item.id(),
                    item.title(),
                    sub,
                    item.amount(),
                    item.currency(),
                    item.date(),
                    item.href()
            ));
        }
        return out;
    }

    static String formatCoverageNote(LocalDate weekStart, LocalDate today, boolean isAr) {
        if (!isAr) {
            return "Cash-basis completed transactions and issued invoices (" + weekStart + " to " + today
                    + "). Bank opening balances and supplier AP bills are excluded until configured.";
        }
        return "تستند هذه الأرقام على أساس نقدي إلى المعاملات المكتملة والفواتير المُصدرة (" + weekStart + " إلى " + today
                + "). يتم استبعاد أرصدة البنوك الافتتاحية وفواتير الموردين لحين إعدادها.";
    }

    static BriefingHighlight revenueDeltaHighlight(
            BigDecimal revDeltaPct,
            BigDecimal weekRev,
            BigDecimal prevRev,
            String currency,
            boolean isAr
    ) {
        String sev = revDeltaPct.compareTo(new BigDecimal("-15")) <= 0 ? "MEDIUM" : "INFO";
        if (!isAr) {
            String dir = revDeltaPct.compareTo(BigDecimal.ZERO) >= 0 ? "up" : "down";
            return new BriefingHighlight(
                    "REVENUE_DELTA",
                    sev,
                    "7-day revenue " + dir + " " + revDeltaPct.abs().toPlainString() + "%",
                    weekRev + " " + currency + " vs " + prevRev + " " + currency + " in the prior 7 days.",
                    "Compare my revenue over the last 7 days against the prior week and explain what changed."
            );
        }
        String dir = revDeltaPct.compareTo(BigDecimal.ZERO) >= 0 ? "ارتفعت" : "انخفضت";
        return new BriefingHighlight(
                "REVENUE_DELTA",
                sev,
                "إيرادات 7 أيام " + dir + " بنسبة " + revDeltaPct.abs().toPlainString() + "%",
                weekRev + " " + currency + " مقابل " + prevRev + " " + currency + " في الأيام السبعة السابقة.",
                "قارن إيراداتي خلال آخر 7 أيام بالأسبوع السابق واشرح ما الذي تغير."
        );
    }

    static BriefingHighlight topSpendHighlight(
            String topCat,
            BigDecimal topCatAmt,
            String currency,
            boolean isAr
    ) {
        if (!isAr) {
            return new BriefingHighlight(
                    "TOP_SPEND_DRIVER",
                    "INFO",
                    "Top 7-day spend: " + topCat,
                    topCatAmt + " " + currency + " spent in " + topCat + " during the last 7 days.",
                    "Break down my " + topCat + " expenses for the last 7 days."
            );
        }
        String catLabel = categoryDisplayAr(topCat);
        return new BriefingHighlight(
                "TOP_SPEND_DRIVER",
                "INFO",
                "أعلى إنفاق خلال 7 أيام: " + catLabel,
                "تم إنفاق " + topCatAmt + " " + currency + " في فئة \"" + catLabel + "\" خلال آخر 7 أيام.",
                "فصّل مصروفاتي في فئة \"" + catLabel + "\" خلال آخر 7 أيام."
        );
    }

    static BriefingHighlight overdueHighlight(
            int overdueCount,
            BigDecimal overdueTotal,
            String currency,
            boolean isAr
    ) {
        if (!isAr) {
            return new BriefingHighlight(
                    "OVERDUE_RECEIVABLES",
                    "HIGH",
                    overdueCount + " overdue invoice(s) need follow-up",
                    overdueTotal + " " + currency + " remains unpaid past due date.",
                    "List my overdue invoices and prepare polite payment reminders."
            );
        }
        return new BriefingHighlight(
                "OVERDUE_RECEIVABLES",
                "HIGH",
                overdueCount + " فواتير متأخرة تتطلب المتابعة",
                "مبلغ " + overdueTotal + " " + currency + " لا يزال غير مدفوع بعد تاريخ الاستحقاق.",
                "اعرض فواتيري المتأخرة واكتب تذكيرات دفع مهذبة."
        );
    }

    static String categoryDisplayAr(String cat) {
        if (cat == null || cat.isBlank() || "Uncategorized".equalsIgnoreCase(cat.trim())) {
            return "غير مصنف";
        }
        return cat.trim();
    }

    private static String str(Map<String, Object> m, String key, String fallback) {
        if (m == null) return fallback;
        Object v = m.get(key);
        if (v == null) return fallback;
        String s = String.valueOf(v).trim();
        return s.isEmpty() ? fallback : s;
    }

    private static String dec(Map<String, Object> m, String key, String fallback) {
        if (m == null || m.get(key) == null) return fallback;
        try {
            return new BigDecimal(String.valueOf(m.get(key)).trim()).setScale(2, RoundingMode.HALF_UP).toPlainString();
        } catch (Exception e) {
            return String.valueOf(m.get(key));
        }
    }

    private static String decInt(Map<String, Object> m, String key, String fallback) {
        if (m == null || m.get(key) == null) return fallback;
        try {
            return new BigDecimal(String.valueOf(m.get(key)).trim()).setScale(0, RoundingMode.HALF_UP).toPlainString();
        } catch (Exception e) {
            return String.valueOf(m.get(key));
        }
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return "";
    }

    private static String stripPrefix(String val, String prefix) {
        if (val == null) return "";
        return val.startsWith(prefix) ? val.substring(prefix.length()).trim() : val;
    }
}
