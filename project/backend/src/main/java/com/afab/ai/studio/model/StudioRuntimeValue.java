package com.afab.ai.studio.model;

import com.afab.ai.dto.AiDecisionLabDTOs.MonthlyProjectionRowDTO;
import com.afab.ai.dto.AiDecisionLabDTOs.SensitivityDriverDTO;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Strongly-typed immutable runtime values flowing between topological studio nodes.
 * Preserves currency codes, sources, and timestamps so silent FX/unit coercion cannot happen.
 */
public final class StudioRuntimeValue {

    private StudioRuntimeValue() {}

    public record MoneyVal(BigDecimal amount, String currency, boolean userSupplied) {}

    public record SeriesPoint(String ym, int monthIndex, BigDecimal amount) {}

    public record MoneySeriesVal(String currency, List<SeriesPoint> points, boolean userSupplied) {}

    public record NumberSeriesVal(String unit, List<SeriesPoint> points) {}

    public record FxRateVal(String fromCurrency, String toCurrency, BigDecimal rate, String source, Instant timestamp, boolean isShocked) {}

    public record DataTableVal(String title, String currency, List<String> columns, List<Map<String, Object>> rows) {}

    public record CustomerRow(UUID id, String name, BigDecimal monthlyRevenueEst, BigDecimal openAr, String primaryCurrency) {}

    public record CustomerSetVal(String currency, List<CustomerRow> customers) {}

    public record InvoiceRow(UUID id, UUID customerId, String customerName, String currency, BigDecimal outstandingOriginal,
                             BigDecimal spotToBase, BigDecimal outstandingBase, String dueDateYm, int daysUntilDue) {}

    public record InvoiceSetVal(String baseCurrency, List<InvoiceRow> invoices) {}

    public record DocumentContextVal(UUID attachmentId, String filename, String extractedPreview, List<Map<String, String>> mappedRows, String currency) {}

    public record ScenarioResultVal(
            String baseCurrency,
            int horizonMonths,
            String baselineStartYm,
            BigDecimal startingCash,
            String startingCashSource,
            String verdict,
            BigDecimal endingBaseline,
            BigDecimal endingScenario,
            BigDecimal netImpact,
            BigDecimal lowestCashPoint,
            String lowestCashMonth,
            BigDecimal deficitProbabilityPct,
            BigDecimal p10Ending,
            BigDecimal p50Ending,
            BigDecimal p90Ending,
            Integer breakevenMonth,
            BigDecimal requiredMonthlyUplift,
            BigDecimal runwayMonths,
            BigDecimal operatingMarginPct,
            List<MonthlyProjectionRowDTO> rows,
            List<SensitivityDriverDTO> sensitivityDrivers
    ) {}

    public record TypedPortValue(
            FinancialPortType portType,
            Object payload,
            String currency,
            boolean userSuppliedAssumption
    ) {
        public MoneyVal asMoney() {
            return payload instanceof MoneyVal m ? m : null;
        }

        public MoneySeriesVal asMoneySeries() {
            return payload instanceof MoneySeriesVal s ? s : null;
        }

        public NumberSeriesVal asNumberSeries() {
            return payload instanceof NumberSeriesVal s ? s : null;
        }

        public BigDecimal asNumber() {
            if (payload instanceof BigDecimal b) return b;
            if (payload instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
            if (payload instanceof MoneyVal m) return m.amount();
            return null;
        }

        public FxRateVal asFxRate() {
            return payload instanceof FxRateVal f ? f : null;
        }

        public DataTableVal asTable() {
            return payload instanceof DataTableVal t ? t : null;
        }

        public CustomerSetVal asCustomers() {
            return payload instanceof CustomerSetVal c ? c : null;
        }

        public InvoiceSetVal asInvoices() {
            return payload instanceof InvoiceSetVal i ? i : null;
        }

        public ScenarioResultVal asScenario() {
            return payload instanceof ScenarioResultVal s ? s : null;
        }

        public DocumentContextVal asDocument() {
            return payload instanceof DocumentContextVal d ? d : null;
        }
    }
}
