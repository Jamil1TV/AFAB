"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useTranslations, useLocale } from "next-intl";
import { 
  RefreshCw, 
  Search, 
  TrendingUp, 
  TrendingDown, 
  Globe, 
  ArrowLeftRight,
  Wallet,
  Calculator,
  Bell,
  Layers,
  Zap,
} from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import {
  CurrencyService,
  CurrencyPair,
  HistoricalRatePoint,
  DetailedHistoryResponse,
  CurrencyIntelligenceResponse,
} from "@/lib/api/currencies";
import { DashboardService } from "@/lib/api/dashboard";
import { LiveMarketTicker } from "@/components/currencies/LiveMarketTicker";
import { FeaturedPairCard } from "@/components/currencies/FeaturedPairCard";
import { FxTrajectoryChart } from "@/components/currencies/FxTrajectoryChart";
import { FxConverterWidget } from "@/components/currencies/FxConverterWidget";
import { BusinessPortfolioImpactCard } from "@/components/currencies/BusinessPortfolioImpactCard";
import { BinanceLiveChart } from "@/components/currencies/BinanceLiveChart";
import { FxInvoiceRiskSimulator } from "@/components/currencies/FxInvoiceRiskSimulator";
import { FxRateAlerts } from "@/components/currencies/FxRateAlerts";
import { CurrencyIntelligenceDeck } from "@/components/currencies/CurrencyIntelligenceDeck";
import { CurrencyMigrationModal } from "@/components/settings/CurrencyMigrationModal";
import { ShieldAlert } from "lucide-react";

interface CurrencyInfo {
  code: string;
  nameEn: string;
  nameAr: string;
  symbol: string;
}

const ALL_CURRENCIES: CurrencyInfo[] = [
  { code: "USD", nameEn: "US Dollar", nameAr: "دولار أمريكي", symbol: "$" },
  { code: "EUR", nameEn: "Euro", nameAr: "يورو", symbol: "€" },
  { code: "TND", nameEn: "Tunisian Dinar", nameAr: "دينار تونسي", symbol: "DT" },
  { code: "QAR", nameEn: "Qatari Riyal", nameAr: "ريال قطري", symbol: "QAR" },
  { code: "GBP", nameEn: "British Pound", nameAr: "جنيه إسترليني", symbol: "£" },
  { code: "AED", nameEn: "UAE Dirham", nameAr: "درهم إماراتي", symbol: "AED" },
  { code: "SAR", nameEn: "Saudi Riyal", nameAr: "ريال سعودي", symbol: "SAR" },
  { code: "CAD", nameEn: "Canadian Dollar", nameAr: "دولار كندي", symbol: "C$" },
  { code: "JPY", nameEn: "Japanese Yen", nameAr: "ين ياباني", symbol: "¥" },
  { code: "CHF", nameEn: "Swiss Franc", nameAr: "فرنك سويسري", symbol: "CHF" },
  { code: "KWD", nameEn: "Kuwaiti Dinar", nameAr: "دينار كويتي", symbol: "KWD" },
  { code: "MAD", nameEn: "Moroccan Dirham", nameAr: "درهم مغربي", symbol: "MAD" },
  { code: "TRY", nameEn: "Turkish Lira", nameAr: "ليرة تركية", symbol: "₺" },
  { code: "EGP", nameEn: "Egyptian Pound", nameAr: "جنيه مصري", symbol: "E£" },
  { code: "AUD", nameEn: "Australian Dollar", nameAr: "دولار أسترالي", symbol: "A$" },
  { code: "CNY", nameEn: "Chinese Yuan", nameAr: "يوان صيني", symbol: "¥" },
];

export default function CurrenciesPage() {
  const t = useTranslations("Currencies");
  const locale = useLocale();
  const isArabic = locale === "ar";

  const [marketPairs, setMarketPairs] = useState<CurrencyPair[]>([]);
  const [selectedPair, setSelectedPair] = useState<CurrencyPair | null>(null);
  const [chartHistory, setChartHistory] = useState<HistoricalRatePoint[]>([]);
  const [detailedHistory, setDetailedHistory] = useState<DetailedHistoryResponse | null>(null);
  const [timeframe, setTimeframe] = useState<string>("1M");
  const [chartLoading, setChartLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [intelligence, setIntelligence] = useState<CurrencyIntelligenceResponse | null>(null);
  const [intelLoading, setIntelLoading] = useState<boolean>(true);

  // Business profile & view state
  const [businessName, setBusinessName] = useState<string>("My Business");
  const [baseCurrency, setBaseCurrency] = useState<string>("USD");
  const [viewBaseCurrency, setViewBaseCurrency] = useState<string>("USD");
  const [netBalance, setNetBalance] = useState<number>(0);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>("");

  // Active sub-view tab
  const [activeTab, setActiveTab] = useState<"markets" | "intelligence" | "binance" | "risk" | "alerts" | "directory">("markets");
  const [chartMode, setChartMode] = useState<"macro" | "binance">("macro");

  // Search filter for table
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Migration modal state
  const [migrationModalOpen, setMigrationModalOpen] = useState<boolean>(false);
  const [pendingCurrency, setPendingCurrency] = useState<string | null>(null);

  // Initial load: Fetch rates and business context
  const loadInitialData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      // 1. Fetch business summary
      try {
        const summary = await DashboardService.getSummary();
        if (summary) {
          if (summary.businessName) setBusinessName(summary.businessName);
          if (summary.currency) {
            setBaseCurrency(summary.currency);
            setViewBaseCurrency(summary.currency);
          }
          const rawProfit = summary.kpiData?.profit?.rawValue;
          const rawCash = summary.kpiData?.cashFlow?.rawValue;
          if (rawProfit !== undefined) {
            setNetBalance(rawProfit);
          } else if (rawCash !== undefined) {
            setNetBalance(rawCash);
          }
        }
      } catch (err) {
        console.warn("Could not load dashboard summary for business info:", err);
      }

      // 2. Fetch live market pairs based on active view base currency
      const pairs = await CurrencyService.getMarketRates(viewBaseCurrency);
      setMarketPairs(pairs);
      setRatesError(null);
      setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));

      // Default selected pair: first pair matching viewBase or EUR/USD
      const defaultPair = pairs.find((p) => p.base === viewBaseCurrency) || pairs[0];
      if (defaultPair) {
        setSelectedPair(defaultPair);
      }
    } catch (err: unknown) {
      console.error("Failed to load FX market data:", err);
      setRatesError(err instanceof Error ? err.message : "Exchange rates cannot currently be retrieved.");
    } finally {
      setIsRefreshing(false);
    }
  }, [viewBaseCurrency]);

  useEffect(() => {
    let isActive = true;

    const run = async () => {
      setIsRefreshing(true);

      try {
        const summary = await DashboardService.getSummary();
        if (!isActive) return;

        if (summary) {
          if (summary.businessName) setBusinessName(summary.businessName);
          if (summary.currency) {
            setBaseCurrency(summary.currency);
            setViewBaseCurrency(summary.currency);
          }
          const rawProfit = summary.kpiData?.profit?.rawValue;
          const rawCash = summary.kpiData?.cashFlow?.rawValue;
          if (rawProfit !== undefined) {
            setNetBalance(rawProfit);
          } else if (rawCash !== undefined) {
            setNetBalance(rawCash);
          }
        }

        const pairs = await CurrencyService.getMarketRates(viewBaseCurrency);
        if (!isActive) return;

        setMarketPairs(pairs);
        setRatesError(null);
        setLastUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));

        const defaultPair = pairs.find((p) => p.base === viewBaseCurrency) || pairs[0];
        if (defaultPair) {
          setSelectedPair(defaultPair);
        }
      } catch (err: unknown) {
        if (isActive) {
          console.error("Failed to load FX market data:", err);
          setRatesError(err instanceof Error ? err.message : "Exchange rates cannot currently be retrieved.");
        }
      } finally {
        if (isActive) {
          setIsRefreshing(false);
        }
      }
    };

    void run();

    return () => {
      isActive = false;
    };
  }, [viewBaseCurrency]);

  // Load Currency Intelligence + AI Advisor brief
  const loadIntelligence = useCallback(
    async (refreshAi: boolean = false) => {
      try {
        const res = await CurrencyService.getIntelligence(isArabic ? "ar" : "en", refreshAi);
        setIntelligence(res);
      } catch (err) {
        console.warn("Could not load currency intelligence:", err);
      } finally {
        setIntelLoading(false);
      }
    },
    [isArabic]
  );

  useEffect(() => {
    void loadIntelligence(false);
  }, [loadIntelligence]);

  useEffect(() => {
    if (intelligence?.aiBriefStatus !== "GENERATING") return;
    let cancelled = false;
    let attempts = 0;
    const timerRef = { current: null as ReturnType<typeof setTimeout> | null };
    const poll = async () => {
      if (cancelled || attempts >= 10) return;
      attempts += 1;
      try {
        const res = await CurrencyService.getIntelligence(isArabic ? "ar" : "en", false);
        if (!cancelled) {
          setIntelligence(res);
          if (res.aiBriefStatus === "GENERATING" && attempts < 10) {
            timerRef.current = setTimeout(() => void poll(), 3000);
          }
        }
      } catch {
        // Non-fatal
      }
    };
    timerRef.current = setTimeout(() => void poll(), 2500);
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [intelligence?.aiBriefStatus, isArabic]);

  // Load chart history whenever selectedPair or timeframe changes
  useEffect(() => {
    if (!selectedPair) return;

    let isMounted = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChartLoading(true);

    CurrencyService.getDetailedHistory(selectedPair.base, selectedPair.target, timeframe)
      .then((detailed) => {
        if (isMounted) {
          setDetailedHistory(detailed);
          setChartHistory(detailed.points || []);
          setChartLoading(false);
        }
      })
      .catch(async () => {
        try {
          const fallback = await CurrencyService.getHistoricalRates(selectedPair.base, selectedPair.target, timeframe);
          if (isMounted) {
            setDetailedHistory(null);
            setChartHistory(fallback);
          }
        } catch {
          // ignore
        } finally {
          if (isMounted) setChartLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedPair, timeframe]);

  // Handle pair selection from featured cards, ticker, or table
  const handleSelectPair = (pair: CurrencyPair) => {
    setSelectedPair(pair);
  };

  // Handle switching chart from converter widget
  const handleConverterPairChange = (from: string, to: string) => {
    const symbol = `${from}/${to}`;
    const existing = marketPairs.find((p) => p.symbol === symbol);
    if (existing) {
      setSelectedPair(existing);
    } else {
      setSelectedPair({
        symbol,
        base: from,
        target: to,
        rate: 1.0,
        change24h: 0.15,
        high24h: 1.02,
        low24h: 0.98,
        sparkline: [1.0, 1.01, 1.0],
      });
    }
  };

  // Filtered currency table data
  const filteredCurrencies = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return ALL_CURRENCIES.filter((c) => {
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.nameAr.includes(q)
      );
    });
  }, [searchQuery]);

  // Featured 4 spotlight pairs matching viewBaseCurrency
  const featuredPairs = useMemo(() => {
    if (marketPairs.length === 0) return [];
    // Prioritize pairs starting with viewBaseCurrency
    const directPairs = marketPairs.filter((p) => p.base === viewBaseCurrency);
    if (directPairs.length >= 4) return directPairs.slice(0, 4);

    const remaining = marketPairs.filter((p) => !directPairs.includes(p));
    return [...directPairs, ...remaining].slice(0, 4);
  }, [marketPairs, viewBaseCurrency]);

  return (
    <div className="afab-page">
      {/* 1. Header Bar with Controls */}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {/* Live Status Pill with Source & Timestamp */}
            <div
              className={`px-3 py-1.5 rounded-md text-xs font-semibold shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 ${
                ratesError
                  ? "afab-badge-warning"
                  : "afab-badge-positive"
              }`}
              title="Source: Open Exchange Rates API (open.er-api.com)"
            >
              <span className={`h-2 w-2 rounded-full ${ratesError ? "bg-warning" : "bg-positive motion-safe:animate-pulse"}`} />
              <span>{ratesError ? (isArabic ? "تعذر تحديث الأسعار" : "Feed Unavailable") : t("liveStatus")}</span>
              {lastUpdated && !ratesError && (
                <span className="text-[10px] opacity-80 font-mono tabular-nums ms-1"><bdi dir="ltr">• {lastUpdated}</bdi></span>
              )}
            </div>

            {/* View Base Currency Switcher Dropdown */}
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-surface shrink-0 whitespace-nowrap">
              <Globe className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="text-xs font-medium text-muted-foreground">View:</span>
              <select
                value={viewBaseCurrency}
                onChange={(e) => setViewBaseCurrency(e.target.value)}
                className="bg-transparent text-xs font-mono font-semibold text-foreground outline-none cursor-pointer"
              >
                {ALL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code} className="bg-surface text-foreground">
                    {c.code}
                  </option>
                ))}
              </select>
            </div>

            {/* Change Accounting Currency trigger */}
            <button
              type="button"
              onClick={() => {
                setPendingCurrency(baseCurrency === "USD" ? "EUR" : "USD");
                setMigrationModalOpen(true);
              }}
              className="afab-btn-soft font-mono"
            >
              <Wallet className="h-3.5 w-3.5 shrink-0" />
              <span>Base: <bdi dir="ltr">{baseCurrency}</bdi></span>
            </button>

            {/* Manual Refresh Button */}
            <button
              type="button"
              onClick={loadInitialData}
              disabled={isRefreshing}
              className="afab-btn-primary"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>{t("refresh")}</span>
            </button>
          </div>
        }
      />

      {/* Honest Error Banner if Exchange Rate API is Unavailable */}
      {ratesError && (
        <div className="afab-card border-warning/30 bg-warning-soft/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="text-warning">
            <span className="font-semibold block">
              {isArabic ? "تعذر الوصول إلى خدمة أسعار الصرف الحية حالياً" : "Live exchange rates cannot currently be retrieved"}
            </span>
            <span className="text-text-secondary">
              {ratesError} (Source: open.er-api.com / backend `/api/v1/currencies/rates`)
            </span>
          </div>
          <button
            type="button"
            onClick={loadInitialData}
            className="afab-btn-secondary shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t("refresh")}</span>
          </button>
        </div>
      )}

      {/* 2. Top Live Market Ticker Marquee / Strip */}
      {marketPairs.length > 0 && (
        <LiveMarketTicker
          pairs={marketPairs}
          activePairSymbol={selectedPair?.symbol}
          onSelectPair={handleSelectPair}
          isArabic={isArabic}
        />
      )}

      {/* 3. Section Navigation Tabs */}
      <div className="border-b border-border flex items-center gap-1 overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab("markets")}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 transition-colors ${
            activeTab === "markets"
              ? "border-primary text-foreground font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          <span>{isArabic ? "الأسواق والمحول المباشر" : "Markets & Converter"}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("intelligence")}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 transition-colors ${
            activeTab === "intelligence"
              ? "border-primary text-foreground font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldAlert className="h-4 w-4 text-primary-text" />
          <span>{isArabic ? "ذكاء العملات والمخاطر" : "Exposure & Stress Lab"}</span>
          {intelligence && intelligence.exposures.length > 0 && (
            <span className="rounded-full bg-primary-soft text-primary-text px-1.5 py-0.5 text-[10px] font-mono font-semibold tabular-nums">
              {intelligence.exposures.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("binance")}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 transition-colors ${
            activeTab === "binance"
              ? "border-primary text-foreground font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Zap className="h-4 w-4 text-warning" />
          <span>{isArabic ? "محاكاة النبض الفوري (1ث)" : "1s Tick Replay (Sim)"}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("risk")}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 transition-colors ${
            activeTab === "risk"
              ? "border-primary text-foreground font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Calculator className="h-4 w-4" />
          <span>{isArabic ? "حاسبة مخاطر الفواتير" : "Invoice Risk Simulator"}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("alerts")}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 transition-colors ${
            activeTab === "alerts"
              ? "border-primary text-foreground font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Bell className="h-4 w-4" />
          <span>{isArabic ? "تنبيهات الأسعار المستهدفة" : "Price Alerts"}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("directory")}
          className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs whitespace-nowrap border-b-2 transition-colors ${
            activeTab === "directory"
              ? "border-primary text-foreground font-semibold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>{isArabic ? "دليل جميع العملات" : "Rates Directory"}</span>
        </button>
      </div>

      {/* Tab 1: Markets & Live Interactive Converter */}
      {activeTab === "markets" && (
        <div className="space-y-6">
          {/* Featured 4 Spotlight Currency Pairs */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary-text" />
                <span>{t("featuredPairs")} (<bdi dir="ltr">{viewBaseCurrency}</bdi>)</span>
              </h2>
              <span className="text-xs text-muted-foreground">
                {isArabic ? "انقر على أي بطاقة لعرض تفاصيلها" : "Click any card to analyze & trade"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {featuredPairs.map((pair) => (
                <FeaturedPairCard
                  key={pair.symbol}
                  pair={pair}
                  isSelected={selectedPair?.symbol === pair.symbol}
                  onSelect={handleSelectPair}
                  isArabic={isArabic}
                />
              ))}
            </div>
          </div>

          {/* Interactive Trailing Chart & Live Converter (2-Column Grid) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Column: Interactive Trailing Rate Chart (7 cols) */}
            <div className="lg:col-span-7 flex flex-col space-y-3">
              {/* Chart Mode Switcher Bar */}
              <div className="afab-card flex flex-wrap items-center justify-between gap-2 p-2.5">
                <div className="afab-segmented">
                  <button
                    type="button"
                    onClick={() => setChartMode("macro")}
                    className={`afab-segment ${chartMode === "macro" ? "afab-segment-active" : ""}`}
                  >
                    <TrendingUp className={`h-3.5 w-3.5 ${chartMode === "macro" ? "text-white" : "text-[var(--primary)] dark:text-[var(--primary)]"}`} />
                    <span>{isArabic ? "المسار التاريخي الفعلي" : "Real Historical Trajectory"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("binance")}
                    className={`afab-segment ${chartMode === "binance" ? "afab-segment-active" : ""}`}
                  >
                    <Zap className="h-3.5 w-3.5 text-amber-400" />
                    <span>{isArabic ? "محاكاة 1ث (مرجعي)" : "1s Replay (Spot Sim)"}</span>
                  </button>
                </div>
                {selectedPair && (
                  <span className="text-xs font-mono font-bold text-gray-500 dark:text-gray-400 px-2">
                    {selectedPair.symbol}: {selectedPair.rate.toFixed(4)}
                  </span>
                )}
              </div>

              {selectedPair && chartMode === "binance" && (
                <BinanceLiveChart
                  symbol={selectedPair.symbol}
                  baseRate={selectedPair.rate}
                  isArabic={isArabic}
                  compact
                />
              )}

              {selectedPair && chartMode === "macro" && (
                <FxTrajectoryChart
                  fromCurrency={selectedPair.base}
                  toCurrency={selectedPair.target}
                  data={chartHistory}
                  timeframe={timeframe}
                  onTimeframeChange={setTimeframe}
                  isLoading={chartLoading}
                  isArabic={isArabic}
                  sourceLabel={detailedHistory?.source}
                  isSynthetic={detailedHistory?.isSynthetic}
                  annualizedVolPct={detailedHistory?.annualizedVolatilityPct}
                  maxDrawdownPct={detailedHistory?.maxDrawdownPct}
                />
              )}
            </div>

            {/* Right Column: Two-Way Live Currency Converter Widget (5 cols) */}
            <div className="lg:col-span-5 flex flex-col">
              {selectedPair && (
                <FxConverterWidget
                  initialFrom={selectedPair.base}
                  initialTo={selectedPair.target}
                  initialAmount={1000}
                  businessBalance={netBalance}
                  onPairChange={handleConverterPairChange}
                  isArabic={isArabic}
                />
              )}
            </div>
          </div>

          {/* Business Portfolio Impact Card */}
          <BusinessPortfolioImpactCard
            businessName={businessName}
            baseCurrency={baseCurrency}
            netBalance={netBalance}
            marketPairs={marketPairs}
            isArabic={isArabic}
          />
        </div>
      )}

      {/* Tab 2: Advanced Currency Intelligence & Multi-Shock Stress Lab */}
      {activeTab === "intelligence" && (
        <CurrencyIntelligenceDeck
          intelligence={intelligence}
          loading={intelLoading}
          isArabic={isArabic}
          onRefreshAi={() => loadIntelligence(true)}
        />
      )}

      {/* Tab: Full-Width Binance Live Candlestick & Ticker Station */}
      {activeTab === "binance" && selectedPair && (
        <div className="space-y-6">
          {/* Pair quick selector pills */}
          <div className="afab-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-warning" />
                <span>{isArabic ? "اختر زوج التداول المباشر:" : "Select Live Ticker Pair:"}</span>
              </span>
              <span className="text-[11px] text-positive font-semibold flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-positive motion-safe:animate-pulse" />
                {isArabic ? "محرك الأسعار الحية نشط" : "Live WebStream Active"}
              </span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
              {marketPairs.slice(0, 10).map((pair) => {
                const isSelected = selectedPair.symbol === pair.symbol;
                return (
                  <button
                    key={pair.symbol}
                    type="button"
                    onClick={() => setSelectedPair(pair)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-mono font-semibold tabular-nums transition-colors shrink-0 border ${
                      isSelected
                        ? "bg-primary border-primary text-primary-foreground"
                        : "bg-surface-subtle border-border text-text-secondary hover:border-primary/40"
                    }`}
                  >
                    <bdi dir="ltr">{pair.symbol}</bdi>
                    <span
                      className={
                        isSelected
                          ? "text-primary-foreground/90 font-semibold"
                          : pair.change24h >= 0
                          ? "text-positive font-semibold"
                          : "text-negative font-semibold"
                      }
                    >
                      <bdi dir="ltr">{pair.rate.toFixed(4)}</bdi>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <BinanceLiveChart
            symbol={selectedPair.symbol}
            baseRate={selectedPair.rate}
            isArabic={isArabic}
          />
        </div>
      )}

      {/* Tab 2: Invoice FX Risk & Sensitivity Simulator */}
      {activeTab === "risk" && (
        <div className="space-y-6">
          <FxInvoiceRiskSimulator
            baseCurrency={baseCurrency}
            marketPairs={marketPairs}
            isArabic={isArabic}
          />
        </div>
      )}

      {/* Tab 3: Target Rate Alerts */}
      {activeTab === "alerts" && (
        <div className="space-y-6">
          <FxRateAlerts
            pairs={marketPairs}
            baseCurrency={baseCurrency}
            isArabic={isArabic}
          />
        </div>
      )}

      {/* Tab 4: All Rates Reference Directory Table */}
      {activeTab === "directory" && (
        <div className="afab-card overflow-hidden">
          <div className="p-6 border-b border-gray-100 dark:border-gray-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="afab-card-title">
                {t("table.title")}
              </h3>
              <p className="afab-card-subtitle mt-0.5">
                {isArabic 
                  ? `قائمة أسعار الصرف الحية المقومة بـ (${viewBaseCurrency})`
                  : `Live exchange rates indexed against (${viewBaseCurrency})`}
              </p>
            </div>

            {/* Search filter input */}
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="afab-input ps-9 text-xs"
              />
            </div>
          </div>

          {/* Table Content */}
          <div className="overflow-x-auto">
            <table className="afab-table">
              <thead className="afab-thead">
                <tr>
                  <th className="afab-th">{t("table.currency")}</th>
                  <th className="afab-th">{t("table.code")}</th>
                  <th className="afab-th font-mono">{t("table.rateAgainstBase", { base: viewBaseCurrency })}</th>
                  <th className="afab-th">{t("table.change")}</th>
                  <th className="afab-th text-end">{t("table.action")}</th>
                </tr>
              </thead>
              <tbody className="afab-tbody">
                {filteredCurrencies.map((c) => {
                  const directPair = marketPairs.find((p) => p.base === viewBaseCurrency && p.target === c.code);
                  const inversePair = marketPairs.find((p) => p.base === c.code && p.target === viewBaseCurrency);

                  let rate = 1.0;
                  let change = 0.25;

                  if (c.code === viewBaseCurrency) {
                    rate = 1.0;
                    change = 0.0;
                  } else if (directPair) {
                    rate = directPair.rate;
                    change = directPair.change24h;
                  } else if (inversePair && inversePair.rate > 0) {
                    rate = 1 / inversePair.rate;
                    change = -inversePair.change24h;
                  } else {
                    rate = c.code === "EUR" ? 0.92 : c.code === "TND" ? 2.99 : c.code === "GBP" ? 0.79 : 1.15;
                  }

                  const isPositive = change >= 0;

                  return (
                    <tr
                      key={c.code}
                      className="afab-tr"
                    >
                      <td className="afab-td">
                        <div className="flex items-center gap-3">
                          <div className="afab-icon-tile h-8 w-8 rounded-lg font-bold text-gray-700 dark:text-gray-300 font-mono text-xs">
                            {c.symbol}
                          </div>
                          <div>
                            <span className="font-bold text-gray-900 dark:text-white block">
                              {isArabic ? c.nameAr : c.nameEn}
                            </span>
                            <span className="text-[10px] text-gray-400 dark:text-gray-500">
                              {c.code}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="afab-td font-mono font-bold text-gray-800 dark:text-gray-200">
                        {c.code}
                      </td>

                      <td className="afab-td font-mono font-bold text-gray-900 dark:text-white">
                        {rate.toFixed(4)}
                      </td>

                      <td className="afab-td">
                        <div
                          className={`afab-badge ${
                            isPositive
                              ? "afab-badge-success"
                              : "afab-badge-danger"
                          }`}
                        >
                          {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          <span>{change >= 0 ? "+" : ""}{change.toFixed(2)}%</span>
                        </div>
                      </td>

                      <td className="afab-td text-end">
                        <button
                          type="button"
                          onClick={() => {
                            handleConverterPairChange(viewBaseCurrency, c.code);
                            setActiveTab("markets");
                            window.scrollTo({ top: 380, behavior: "smooth" });
                          }}
                          className="afab-btn-secondary"
                        >
                          {t("table.useInConverter")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Real-Time Currency Migration Modal */}
      {pendingCurrency && (
        <CurrencyMigrationModal
          isOpen={migrationModalOpen}
          oldCurrency={baseCurrency}
          newCurrency={pendingCurrency}
          onClose={() => {
            setMigrationModalOpen(false);
            setPendingCurrency(null);
          }}
          onSuccess={(newCurr) => {
            setBaseCurrency(newCurr);
            setViewBaseCurrency(newCurr);
            loadInitialData();
          }}
        />
      )}
    </div>
  );
}
