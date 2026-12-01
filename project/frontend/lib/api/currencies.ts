import { fetchClient } from "./client";

export interface CurrencyPair {
  symbol: string;
  base: string;
  target: string;
  rate: number;
  change24h: number;
  high24h: number;
  low24h: number;
  sparkline: number[];
}

export interface HistoricalRatePoint {
  date: string;
  rate: number;
}

export interface DetailedHistoryResponse {
  fromCurrency: string;
  toCurrency: string;
  timeframe: string;
  source: string;
  isSynthetic: boolean;
  currentRate: number;
  startRate: number;
  periodHigh: number;
  periodLow: number;
  periodAvg: number;
  changePercent: number;
  annualizedVolatilityPct: number;
  maxDrawdownPct: number;
  sma7: number[];
  sma30: number[];
  points: HistoricalRatePoint[];
}

export interface FxShockPoint {
  shockLabel: string;
  shockPercent: number;
  shockedRate: number;
  openReceivablesImpactBase: number;
  annualRecurringNetImpactBase: number;
  totalForwardImpactBase: number;
  settledReferenceDeltaBase: number;
}

export interface CurrencyExposureItem {
  currency: string;
  spotRateToBase: number;
  change24hPct: number;
  change7dPct: number;
  change30dPct: number;
  annualizedVolatilityPct: number;
  worst30dMovePct: number;
  rateSource: string;
  isSyntheticHistory: boolean;
  settledTxCount: number;
  settledInflowOriginal: number;
  settledOutflowOriginal: number;
  settledNetOriginal: number;
  settledInflowBase: number;
  settledOutflowBase: number;
  settledNetBase: number;
  weightedBookedRate: number;
  spotRevaluationDeltaBase: number;
  openInvoiceCount: number;
  overdueInvoiceCount: number;
  openInvoicesOriginal: number;
  openInvoicesBase: number;
  openExposureSharePct: number;
  recurringMonthlyInOriginal: number;
  recurringMonthlyOutOriginal: number;
  recurringAnnualNetBase: number;
  shockMatrix: FxShockPoint[];
}

export interface RecentFxTransaction {
  id: string;
  type: string;
  description: string;
  transactionDate: string;
  originalAmount: number;
  originalCurrency: string;
  convertedAmount: number;
  baseCurrency: string;
  bookedExchangeRate: number;
  fxRateSource: string;
  fxRateTimestamp?: string | null;
  currentSpotRate: number;
  currentEquivalentBase: number;
  revaluationDeltaBase: number;
  pctDiffVsSpot: number;
}

export interface CurrencyIntelligenceResponse {
  baseCurrency: string;
  generatedAt: string;
  overallRiskLevel: "LOW" | "MODERATE" | "ELEVATED" | "HIGH" | string;
  settledTotalBaseVolume: number;
  settledForeignBaseVolume: number;
  settledForeignSharePct: number;
  totalSettledTxCount: number;
  settledForeignTxCount: number;
  liveFeedTxCount: number;
  manualRateTxCount: number;
  legacyUnknownTxCount: number;
  totalOpenForeignReceivablesBase: number;
  openForeignInvoicesCount: number;
  recurringAnnualForeignInBase: number;
  recurringAnnualForeignOutBase: number;
  totalSettledRevaluationDeltaBase: number;
  portfolioWeightedVolatilityPct: number;
  exposures: CurrencyExposureItem[];
  recentForeignTransactions: RecentFxTransaction[];
  aiBrief?: string | null;
  aiModel?: string | null;
  aiBriefStatus?: string | null;
  memoryNotes: string[];
  disclaimer: string;
}

export interface FxStressTestResponse {
  baseCurrency: string;
  horizonMonths: number;
  totalForwardImpactBase: number;
  openReceivablesImpactBase: number;
  recurringHorizonImpactBase: number;
  marginImpactVs30dProfitPct: number;
  severity: "FAVORABLE" | "WATCH" | "HIGH" | string;
  summary: string;
  breakdown: Array<{
    currency: string;
    appliedShockPct: number;
    currentSpotRate: number;
    shockedSpotRate: number;
    openReceivablesBaseBefore: number;
    openReceivablesImpactBase: number;
    recurringHorizonNetImpactBase: number;
    totalForwardImpactBase: number;
  }>;
}

export interface TransactionFxExplanation {
  transactionId: string;
  description: string;
  type: string;
  transactionDate: string;
  originalAmount: number;
  originalCurrency: string;
  baseCurrency: string;
  bookedExchangeRate: number;
  bookedConvertedAmount: number;
  fxRateSource: string;
  fxRateTimestamp?: string | null;
  currentSpotRate: number;
  currentSpotEquivalent: number;
  revaluationDeltaBase: number;
  pctDiffVsSpot: number;
  explanation: string;
  aiModel: string;
}

export type FxAlertType =
  | "TARGET_ABOVE"
  | "TARGET_BELOW"
  | "VOLATILITY_SPIKE_PCT"
  | "EXPOSURE_THRESHOLD";

export interface FxAlertItem {
  id: string;
  pairSymbol: string;
  baseCurrency: string;
  targetCurrency: string;
  alertType: FxAlertType | string;
  thresholdValue: number;
  currentObservedValue: number;
  notifyEmail: boolean;
  active: boolean;
  cooldownHours: number;
  lastTriggeredAt?: string | null;
  lastTriggerValue?: number | null;
  notes?: string | null;
  createdAt: string;
}

export interface FxAlertEvaluationSummary {
  evaluatedCount: number;
  triggeredCount: number;
  triggeredAlertIds: string[];
  alerts: FxAlertItem[];
}

export interface CurrencyConversionResult {
  from: string;
  to: string;
  amount: number;
  exchangeRate: number;
  convertedAmount: number;
}

export interface CurrencyChangePreview {
  oldCurrency: string;
  newCurrency: string;
  exchangeRate: number;
  transactionsCount: number;
  currentNetBalance: number;
  projectedNetBalance: number;
}

export interface CurrencyChangeResult {
  oldCurrency: string;
  newCurrency: string;
  exchangeRate: number;
  convertedTransactionsCount: number;
  success: boolean;
}

export class CurrencyService {
  static async getMarketRates(base?: string): Promise<CurrencyPair[]> {
    const query = base ? `?base=${encodeURIComponent(base)}` : "";
    return await fetchClient(`/currencies/rates${query}`);
  }

  static async getHistoricalRates(
    from: string,
    to: string,
    timeframe: string = "1M"
  ): Promise<HistoricalRatePoint[]> {
    return await fetchClient(
      `/currencies/history?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&timeframe=${encodeURIComponent(timeframe)}`
    );
  }

  static async getDetailedHistory(
    from: string,
    to: string,
    timeframe: string = "1M"
  ): Promise<DetailedHistoryResponse> {
    return await fetchClient(
      `/currencies/history/detailed?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&timeframe=${encodeURIComponent(timeframe)}`
    );
  }

  static async convert(
    from: string,
    to: string,
    amount: number
  ): Promise<CurrencyConversionResult> {
    return await fetchClient(
      `/currencies/convert?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&amount=${amount}`
    );
  }

  static async previewChange(newCurrency: string): Promise<CurrencyChangePreview> {
    return await fetchClient(
      `/currencies/business/preview?newCurrency=${encodeURIComponent(newCurrency)}`
    );
  }

  static async changeBusinessCurrency(
    newCurrency: string,
    convertExistingTransactions: boolean
  ): Promise<CurrencyChangeResult> {
    return await fetchClient(`/currencies/business/change`, {
      method: "POST",
      body: JSON.stringify({
        newCurrency,
        convertExistingTransactions,
      }),
    });
  }

  static async getIntelligence(
    lang: string = "en",
    refreshAi: boolean = false
  ): Promise<CurrencyIntelligenceResponse> {
    return await fetchClient(
      `/currencies/intelligence?lang=${encodeURIComponent(lang)}&refreshAi=${refreshAi ? "true" : "false"}`
    );
  }

  static async stressTest(
    currencyShocksPct: Record<string, number>,
    horizonMonths: number = 12,
    lang: string = "en"
  ): Promise<FxStressTestResponse> {
    return await fetchClient(
      `/currencies/intelligence/stress-test?lang=${encodeURIComponent(lang)}`,
      {
        method: "POST",
        body: JSON.stringify({ currencyShocksPct, horizonMonths }),
      }
    );
  }

  static async explainTransactionFx(
    transactionId: string,
    lang: string = "en"
  ): Promise<TransactionFxExplanation> {
    return await fetchClient(
      `/currencies/intelligence/explain-transaction/${transactionId}?lang=${encodeURIComponent(lang)}`
    );
  }

  static async listAlerts(): Promise<FxAlertItem[]> {
    return await fetchClient("/currencies/alerts");
  }

  static async createAlert(payload: {
    baseCurrency: string;
    targetCurrency: string;
    alertType: FxAlertType | string;
    thresholdValue: number;
    notifyEmail?: boolean;
    cooldownHours?: number;
    notes?: string;
  }): Promise<FxAlertItem> {
    return await fetchClient("/currencies/alerts", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  static async toggleAlert(id: string, active: boolean): Promise<FxAlertItem> {
    return await fetchClient(`/currencies/alerts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    });
  }

  static async deleteAlert(id: string): Promise<void> {
    return await fetchClient(`/currencies/alerts/${id}`, { method: "DELETE" });
  }

  static async evaluateAlerts(lang: string = "en"): Promise<FxAlertEvaluationSummary> {
    return await fetchClient(
      `/currencies/alerts/evaluate?lang=${encodeURIComponent(lang)}`,
      { method: "POST" }
    );
  }
}
