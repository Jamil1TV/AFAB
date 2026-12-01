"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowUpRight,
  Bookmark,
  Brain,
  CheckCircle2,
  FlaskConical,
  GitCompare,
  Layers,
  LayoutTemplate,
  Loader2,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserMinus,
  Users,
  Clock,
  Globe,
  Workflow,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { ChartContainer } from "@/components/ui/chart-container";
import { useCopilot } from "@/components/ai/CopilotContextProvider";
import {
  AiService,
  CompareScenariosResponse,
  DecisionLabContext,
  DecisionLabSimulationRequest,
  DecisionLabSimulationResult,
  DecisionPresetType,
  ScenarioSummary,
} from "@/lib/api/ai";
import {
  DecisionStudioApi,
  type NodeCatalogResponse,
  type StudioSummary,
} from "@/lib/api/decision-studio";
import { formatCurrency } from "@/lib/currency";
import { chartTooltipStyle, CHART_PALETTE } from "@/lib/design-tokens";
import { toast } from "sonner";

const StudioWorkspace = dynamic(
  () =>
    import("@/components/ai/studio/StudioWorkspace").then(
      (m) => m.StudioWorkspace
    ),
  { ssr: false }
);

type LabTab = "studio" | "templates" | "builder" | "saved" | "compare";

interface PresetMeta {
  key: DecisionPresetType;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
  icon: React.ElementType;
}

const PRESETS: PresetMeta[] = [
  {
    key: "HIRE_EMPLOYEE",
    labelEn: "Hire Employee",
    labelAr: "توظيف موظف",
    descEn: "Salary, overhead, onboarding & ramp-up",
    descAr: "الراتب والأعباء والتأهيل وعائد الإنتاجية",
    icon: Users,
  },
  {
    key: "REVENUE_DROP",
    labelEn: "Revenue Drop",
    labelAr: "تراجع الإيرادات",
    descEn: "Demand slowdown & cost defense levers",
    descAr: "انخفاض المبيعات وخطط خفض المصاريف",
    icon: TrendingDown,
  },
  {
    key: "OPERATING_COST_INCREASE",
    labelEn: "Cost Increase",
    labelAr: "زيادة المصروفات",
    descEn: "Supplier inflation, rent hike or capex",
    descAr: "ارتفاع التكاليف الثابتة أو التضخم",
    icon: TrendingUp,
  },
  {
    key: "LOSE_MAJOR_CUSTOMER",
    labelEn: "Lose Customer",
    labelAr: "خسارة عميل رئيسي",
    descEn: "Auto-hydrates customer ledger revenue & AR",
    descAr: "يحسب تلقائياً إيراد العميل وفواتيره المفتوحة",
    icon: UserMinus,
  },
  {
    key: "CURRENCY_SHOCK",
    labelEn: "Currency Shock",
    labelAr: "صدمة سعر الصرف",
    descEn: "FX move on foreign invoices & recurring",
    descAr: "أثر تقلب العملة على الفواتير والالتزامات",
    icon: Globe,
  },
  {
    key: "PAYMENT_DELAY",
    labelEn: "Payment Delay",
    labelAr: "تأخر التحصيل",
    descEn: "Shift open receivables 15–120 days forward",
    descAr: "ترحيل تحصيل الفواتير المفتوحة 15–120 يوماً",
    icon: Clock,
  },
  {
    key: "CUSTOM_COMPOSITE",
    labelEn: "Composite",
    labelAr: "سيناريو مركب",
    descEn: "Combine hiring, revenue, FX & delays together",
    descAr: "دمج التوظيف وتغير المبيعات والصرف معاً",
    icon: Layers,
  },
];

function verdictBadgeClass(verdict: string): string {
  switch (verdict.toUpperCase()) {
    case "DEFICIT_RISK":
      return "afab-badge-danger";
    case "TIGHT":
      return "afab-badge-warning";
    default:
      return "afab-badge-success";
  }
}

export default function DecisionLabPage() {
  const locale = useLocale();
  const isArabic = locale === "ar";
  const t = useTranslations("AI.decisionLab");
  const { openCopilot } = useCopilot();

  const [tab, setTab] = useState<LabTab>("studio");
  const [activeStudioId, setActiveStudioId] = useState<string | null>(null);
  const [pendingTemplateKey, setPendingTemplateKey] = useState<string | null>(null);
  const [studioCatalog, setStudioCatalog] = useState<NodeCatalogResponse | null>(null);
  const [savedStudios, setSavedStudios] = useState<StudioSummary[]>([]);
  const [loadingStudioGallery, setLoadingStudioGallery] = useState(false);
  const [convertingToStudio, setConvertingToStudio] = useState(false);
  const [context, setContext] = useState<DecisionLabContext | null>(null);
  const [loadingContext, setLoadingContext] = useState(true);

  // Builder state
  const [preset, setPreset] = useState<DecisionPresetType>("HIRE_EMPLOYEE");
  const [scenarioName, setScenarioName] = useState("");
  const [horizonMonths, setHorizonMonths] = useState(6);
  const [startingCash, setStartingCash] = useState<string>("0");
  const [extraMonthlyExpense, setExtraMonthlyExpense] = useState<string>("2500");
  const [employerOverheadPct, setEmployerOverheadPct] = useState<string>("15");
  const [startMonth, setStartMonth] = useState<number>(1);
  const [oneTimeExpense, setOneTimeExpense] = useState<string>("1000");
  const [oneTimeExpenseMonth, setOneTimeExpenseMonth] = useState<number>(1);
  const [extraMonthlyRevenue, setExtraMonthlyRevenue] = useState<string>("0");
  const [revenueRampMonths, setRevenueRampMonths] = useState<number>(2);
  const [revenueChangePct, setRevenueChangePct] = useState<string>("0");
  const [expenseChangePct, setExpenseChangePct] = useState<string>("0");
  const [affectedCustomerId, setAffectedCustomerId] = useState<string>("");
  const [delayedPaymentDays, setDelayedPaymentDays] = useState<number>(45);
  const [lostCustOverrideRev, setLostCustOverrideRev] = useState<string>("");
  const [fxShockCurrency, setFxShockCurrency] = useState<string>("");
  const [fxShockPct, setFxShockPct] = useState<string>("-8");

  const [result, setResult] = useState<DecisionLabSimulationResult | null>(null);
  const resultRef = useRef<DecisionLabSimulationResult | null>(null);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);
  const [savingScenario, setSavingScenario] = useState(false);
  const [savingMemory, setSavingMemory] = useState(false);

  // Vault & Compare state
  const [savedScenarios, setSavedScenarios] = useState<ScenarioSummary[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [loadingVault, setLoadingVault] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareResult, setCompareResult] = useState<CompareScenariosResponse | null>(null);
  const [comparing, setComparing] = useState(false);

  const buildRequest = useCallback(
    (refreshAi = false): DecisionLabSimulationRequest => {
      const cust = context?.customers.find((c) => c.id === affectedCustomerId);
      const startCashNum = parseFloat(startingCash);
      const numOrZero = (s: string) => {
        const v = parseFloat(s);
        return Number.isFinite(v) ? v : 0;
      };
      return {
        name: scenarioName.trim() || undefined,
        presetType: preset,
        horizonMonths,
        startingCashOverride:
          Number.isFinite(startCashNum) && startCashNum > 0 ? startCashNum : null,
        extraMonthlyExpense: numOrZero(extraMonthlyExpense),
        employerOverheadPct: numOrZero(employerOverheadPct),
        startMonth,
        oneTimeExpense: numOrZero(oneTimeExpense),
        oneTimeExpenseMonth,
        extraMonthlyRevenue: numOrZero(extraMonthlyRevenue),
        revenueRampMonths,
        revenueChangePct: numOrZero(revenueChangePct),
        expenseChangePct: numOrZero(expenseChangePct),
        affectedCustomerId: affectedCustomerId || null,
        affectedCustomerName: cust?.name || null,
        delayedCustomerPaymentDays:
          preset === "PAYMENT_DELAY" || preset === "CUSTOM_COMPOSITE"
            ? delayedPaymentDays
            : 0,
        lostCustomerMonthlyRevenueOverride:
          lostCustOverrideRev.trim() && numOrZero(lostCustOverrideRev) > 0
            ? numOrZero(lostCustOverrideRev)
            : null,
        fxShockCurrency: fxShockCurrency || null,
        fxShockPct: fxShockCurrency ? numOrZero(fxShockPct) : 0,
        refreshAi,
      };
    },
    [
      affectedCustomerId,
      context?.customers,
      delayedPaymentDays,
      employerOverheadPct,
      expenseChangePct,
      extraMonthlyExpense,
      extraMonthlyRevenue,
      fxShockCurrency,
      fxShockPct,
      horizonMonths,
      lostCustOverrideRev,
      oneTimeExpense,
      oneTimeExpenseMonth,
      preset,
      revenueChangePct,
      revenueRampMonths,
      scenarioName,
      startMonth,
      startingCash,
    ]
  );

  const loadVault = useCallback(async (archived: boolean) => {
    setLoadingVault(true);
    try {
      const list = await AiService.listScenarios(archived);
      setSavedScenarios(list);
    } catch {
      // non-fatal
    } finally {
      setLoadingVault(false);
    }
  }, []);

  const loadStudioGallery = useCallback(async () => {
    setLoadingStudioGallery(true);
    try {
      const [cat, list] = await Promise.all([
        DecisionStudioApi.getCatalog(),
        DecisionStudioApi.listStudios(false),
      ]);
      setStudioCatalog(cat);
      setSavedStudios(list);
    } catch {
      // non-fatal
    } finally {
      setLoadingStudioGallery(false);
    }
  }, []);

  const handleOpenLegacyInStudio = useCallback(
    async (legacyScenarioId?: string, overrideName?: string) => {
      setConvertingToStudio(true);
      try {
        let scId = legacyScenarioId;
        if (!scId) {
          const saved = await AiService.saveScenario(buildRequest(false), locale);
          setResult(saved);
          scId = saved.scenarioId || undefined;
          await loadVault(false);
        }
        if (!scId) {
          throw new Error("Missing saved scenario ID");
        }
        const created = await DecisionStudioApi.createStudio({
          sourceType: "LEGACY_SCENARIO",
          legacyScenarioId: scId,
          name: overrideName,
        });
        setPendingTemplateKey(null);
        setActiveStudioId(created.id);
        setTab("studio");
        toast.success(t("openedInStudioToast"));
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to open in Visual Studio"
        );
      } finally {
        setConvertingToStudio(false);
      }
    },
    [buildRequest, locale, loadVault, t]
  );

  const handleStudioActivated = useCallback((id: string) => {
    setActiveStudioId(id);
    setPendingTemplateKey(null);
  }, []);

  const handleStudioAskCopilot = useCallback(
    (q: string) => {
      openCopilot({ prompt: q, autoSend: true });
    },
    [openCopilot]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoadingContext(true);
      try {
        const [ctx, list] = await Promise.all([
          AiService.getDecisionLabContext(locale),
          AiService.listScenarios(false),
        ]);
        if (!active) return;
        setContext(ctx);
        setSavedScenarios(list);
        if (ctx.customers.length > 0) {
          setAffectedCustomerId(ctx.customers[0].id);
        }
        if (ctx.exposedCurrencies.length > 0) {
          setFxShockCurrency(ctx.exposedCurrencies[0].currency);
        }
      } catch (err) {
        if (active) {
          toast.error(err instanceof Error ? err.message : "Failed to initialize Decision Lab");
        }
      } finally {
        if (active) setLoadingContext(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [locale]);

  useEffect(() => {
    if (tab !== "builder" || !context || resultRef.current) return;
    let active = true;
    const seedBuilder = async () => {
      await Promise.resolve();
      if (!active || resultRef.current) return;
      setSimulating(true);
      try {
        const initialRes = await AiService.simulateScenario(
          {
            presetType: "HIRE_EMPLOYEE",
            horizonMonths: 6,
            extraMonthlyExpense: 2500,
            employerOverheadPct: 15,
            startMonth: 1,
            oneTimeExpense: 1000,
            oneTimeExpenseMonth: 1,
          },
          locale
        );
        if (active) setResult(initialRes);
      } catch {
        // Non-fatal: builder form remains ready for manual simulation
      } finally {
        if (active) setSimulating(false);
      }
    };
    void seedBuilder();
    return () => {
      active = false;
    };
  }, [tab, context, locale]);

  // Poll when Gemma 4 brief is generating
  useEffect(() => {
    if (result?.aiBriefStatus !== "GENERATING") return;
    let cancelled = false;
    let attempts = 0;
    const timerRef = { current: null as ReturnType<typeof setTimeout> | null };
    const poll = async () => {
      if (cancelled || attempts >= 8) return;
      attempts += 1;
      try {
        const next = result.scenarioId
          ? await AiService.getScenario(result.scenarioId, locale, false)
          : await AiService.simulateScenario(buildRequest(false), locale);
        if (!cancelled) {
          setResult(next);
          if (next.aiBriefStatus === "GENERATING" && attempts < 8) {
            timerRef.current = setTimeout(() => void poll(), 3000);
          }
        }
      } catch {
        // ignore
      }
    };
    timerRef.current = setTimeout(() => void poll(), 2500);
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [result?.aiBriefStatus, result?.scenarioId, locale, buildRequest]);

  const applyPresetDefaults = (p: DecisionPresetType) => {
    setPreset(p);
    setScenarioName("");
    setExtraMonthlyExpense("0");
    setEmployerOverheadPct("0");
    setOneTimeExpense("0");
    setExtraMonthlyRevenue("0");
    setRevenueChangePct("0");
    setExpenseChangePct("0");
    setLostCustOverrideRev("");
    if (p === "HIRE_EMPLOYEE") {
      setExtraMonthlyExpense("2500");
      setEmployerOverheadPct("15");
      setOneTimeExpense("1000");
      setRevenueRampMonths(2);
    } else if (p === "REVENUE_DROP") {
      setRevenueChangePct("-25");
      setExpenseChangePct("-5");
    } else if (p === "OPERATING_COST_INCREASE") {
      setExpenseChangePct("15");
      setExtraMonthlyExpense("500");
    } else if (p === "CURRENCY_SHOCK") {
      setFxShockPct("-10");
      if (!fxShockCurrency && context?.exposedCurrencies.length) {
        setFxShockCurrency(context.exposedCurrencies[0].currency);
      }
    } else if (p === "PAYMENT_DELAY") {
      setDelayedPaymentDays(45);
    } else if (p === "CUSTOM_COMPOSITE") {
      setExtraMonthlyExpense("1500");
      setRevenueChangePct("-10");
      setFxShockPct("-5");
      setDelayedPaymentDays(30);
    }
  };

  const handleRunSimulation = async (refreshAi = false) => {
    setSimulating(true);
    try {
      const res = await AiService.simulateScenario(buildRequest(refreshAi), locale);
      setResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setSimulating(false);
    }
  };

  const handleSaveScenario = async () => {
    setSavingScenario(true);
    try {
      const saved = await AiService.saveScenario(buildRequest(false), locale);
      setResult(saved);
      await loadVault(false);
      toast.success(t("savedToast"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save scenario");
    } finally {
      setSavingScenario(false);
    }
  };

  const handleLoadSaved = async (id: string) => {
    setSimulating(true);
    setTab("builder");
    try {
      const loaded = await AiService.getScenario(id, locale, false);
      setResult(loaded);
      const a = loaded.normalizedAssumptions;
      setPreset((a.presetType as DecisionPresetType) || "CUSTOM_COMPOSITE");
      setScenarioName(loaded.name);
      setHorizonMonths(a.horizonMonths || 6);
      setStartingCash(a.startingCashOverride ? String(a.startingCashOverride) : "0");
      setExtraMonthlyExpense(String(a.extraMonthlyExpense ?? 0));
      setEmployerOverheadPct(String(a.employerOverheadPct ?? 0));
      setStartMonth(a.startMonth || 1);
      setOneTimeExpense(String(a.oneTimeExpense ?? 0));
      setOneTimeExpenseMonth(a.oneTimeExpenseMonth || 1);
      setExtraMonthlyRevenue(String(a.extraMonthlyRevenue ?? 0));
      setRevenueRampMonths(a.revenueRampMonths ?? 0);
      setRevenueChangePct(String(a.revenueChangePct ?? 0));
      setExpenseChangePct(String(a.expenseChangePct ?? 0));
      setAffectedCustomerId(a.affectedCustomerId || "");
      setDelayedPaymentDays(a.delayedCustomerPaymentDays ?? 30);
      setFxShockCurrency(a.fxShockCurrency || "");
      setFxShockPct(String(a.fxShockPct ?? 0));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load scenario");
    } finally {
      setSimulating(false);
    }
  };

  const handleSaveToMemory = async () => {
    if (!result) return;
    setSavingMemory(true);
    try {
      const content =
        result.aiBrief ||
        `${result.name} (${result.horizonMonths}m): net delta ${formatCurrency(result.netScenarioImpact, result.baseCurrency)}, deficit risk ${result.deficitProbabilityPct}%, trough ${formatCurrency(result.lowestCashPoint, result.baseCurrency)} in ${result.lowestCashMonth}.`;
      await AiService.createMemory({
        memoryType: "DECISION_HISTORY",
        title: `Decision Lab: ${result.name}`,
        content,
        status: "APPROVED",
      });
      toast.success(t("memorySaved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save memory");
    } finally {
      setSavingMemory(false);
    }
  };

  const handleCompare = async (refreshAi = false) => {
    if (compareIds.length < 2) return;
    setComparing(true);
    try {
      const res = await AiService.compareScenarios(compareIds, locale, refreshAi);
      setCompareResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Comparison failed");
    } finally {
      setComparing(false);
    }
  };

  const baseCurr = result?.baseCurrency || context?.baseCurrency || "USD";

  // Prepare fan chart rows with symmetric delta for P10-P90 shading band in Recharts
  const fanChartRows = useMemo(() => {
    if (!result) return [];
    return result.monthlyProjections.map((row) => ({
      ...row,
      mcBandBase: row.mcP10Cumulative,
      mcBandSpan: Math.max(0, row.mcP90Cumulative - row.mcP10Cumulative),
    }));
  }, [result]);

  const compareChartRows = useMemo(() => {
    if (!compareResult) return [];
    return compareResult.comparisonChart.map((pt) => {
      const row: Record<string, string | number> = {
        month: pt.month,
        baseline: pt.baselineCumulative,
      };
      pt.scenarios.forEach((s) => {
        row[s.scenarioId] = s.cumulativeCash;
      });
      return row;
    });
  }, [compareResult]);

  const verdictLabel = (v: string) => {
    if (v === "DEFICIT_RISK") return t("verdictDeficitRisk");
    if (v === "TIGHT") return t("verdictTight");
    return t("verdictAffordable");
  };

  return (
    <div
      className={
        tab === "studio"
          ? "h-full min-h-[540px] flex flex-col gap-2 px-3 py-2 sm:px-5 sm:py-2.5 overflow-hidden animate-in fade-in duration-300"
          : "afab-page animate-in fade-in duration-500"
      }
    >
      {tab === "studio" ? (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-gray-900 dark:text-white truncate">
              {t("title")}
            </h1>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#E5A93D]/15 text-[#b77c15] dark:text-[#E5A93D]">
              {isArabic ? "استوديو التدفقات" : "Flow Studio"}
            </span>
          </div>
          <div className="afab-segmented overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setTab("studio")}
              className="afab-segment afab-segment-active text-xs py-1"
            >
              <Workflow className="h-3.5 w-3.5" />
              <span>{t("tabStudio")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("templates");
                void loadStudioGallery();
              }}
              className="afab-segment text-xs py-1"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span>{t("tabTemplates")}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("builder")}
              className="afab-segment text-xs py-1"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              <span>{t("tabBuilder")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("saved");
                void loadVault(showArchived);
              }}
              className="afab-segment text-xs py-1"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{t("tabSaved")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("compare");
                if (savedScenarios.length >= 2 && compareIds.length === 0) {
                  setCompareIds(savedScenarios.slice(0, 2).map((s) => s.id));
                }
              }}
              className="afab-segment text-xs py-1"
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>{t("tabCompare")}</span>
            </button>
          </div>
        </div>
      ) : (
        <PageHeader
          title={t("title")}
          subtitle={t("subtitle")}
          actions={
            <div className="afab-segmented flex-wrap">
              <button
                type="button"
                onClick={() => setTab("studio")}
                className="afab-segment"
              >
                <Workflow className="h-4 w-4" />
                <span>{t("tabStudio")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("templates");
                  void loadStudioGallery();
                }}
                className={`afab-segment ${tab === "templates" ? "afab-segment-active" : ""}`}
              >
                <LayoutTemplate className="h-4 w-4" />
                <span>{t("tabTemplates")}</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("builder")}
                className={`afab-segment ${tab === "builder" ? "afab-segment-active" : ""}`}
              >
                <FlaskConical className="h-4 w-4" />
                <span>{t("tabBuilder")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("saved");
                  void loadVault(showArchived);
                }}
                className={`afab-segment ${tab === "saved" ? "afab-segment-active" : ""}`}
              >
                <Bookmark className="h-4 w-4" />
                <span>{t("tabSaved")}</span>
                <span className="rounded-full bg-[var(--primary)]/15 px-1.5 py-0.5 text-[10px] font-bold">
                  {savedScenarios.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("compare");
                  if (savedScenarios.length >= 2 && compareIds.length === 0) {
                    setCompareIds(savedScenarios.slice(0, 2).map((s) => s.id));
                  }
                }}
                className={`afab-segment ${tab === "compare" ? "afab-segment-active" : ""}`}
              >
                <GitCompare className="h-4 w-4" />
                <span>{t("tabCompare")}</span>
              </button>
            </div>
          }
        />
      )}

      {/* VISUAL DECISION FLOW STUDIO */}
      {tab === "studio" && (
        <div className="flex-1 min-h-0 flex flex-col">
          <StudioWorkspace
            initialStudioId={activeStudioId}
            initialTemplateKey={pendingTemplateKey}
            isArabic={isArabic}
            onStudioActivated={handleStudioActivated}
            onAskCopilot={handleStudioAskCopilot}
          />
        </div>
      )}

      {/* TEMPLATES & SAVED STUDIO FLOWS GALLERY */}
      {tab === "templates" && (
        <div className="space-y-6">
          <div className="afab-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-gray-900 dark:text-white">
                  {t("tabTemplates")}
                </h2>
                <p className="text-xs text-gray-500">{t("templatesIntro")}</p>
              </div>
            </div>
            {loadingStudioGallery ? (
              <div className="py-10 flex items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {(studioCatalog?.templates || []).map((tpl) => (
                  <div
                    key={tpl.key}
                    className="rounded-xl border border-gray-200 dark:border-white/10 bg-white/60 dark:bg-white/[0.03] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--primary)]/15 text-[var(--primary)]">
                          {tpl.category}
                        </span>
                        <span className="text-[10px] font-mono text-gray-500">
                          {tpl.recommendedHorizonMonths}M · {tpl.graph?.nodes?.length || 0} nodes
                        </span>
                      </div>
                      <h3 className="text-xs font-bold text-gray-900 dark:text-white">
                        {isArabic ? tpl.titleAr : tpl.titleEn}
                      </h3>
                      <p className="text-[11px] text-gray-500 line-clamp-2">
                        {isArabic ? tpl.descriptionAr : tpl.descriptionEn}
                      </p>
                      <p className="text-[10px] text-amber-600 dark:text-amber-400">
                        {isArabic ? tpl.assumptionsNoticeAr : tpl.assumptionsNoticeEn}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStudioId(null);
                        setPendingTemplateKey(tpl.key);
                        setTab("studio");
                      }}
                      className="afab-btn-primary text-xs justify-center w-full"
                    >
                      <Workflow className="h-3.5 w-3.5" />
                      <span>{t("launchTemplate")}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {savedStudios.length > 0 && (
            <div className="afab-card p-5 space-y-3">
              <h3 className="text-sm font-bold">
                {isArabic ? "نماذج الاستوديو المحفوظة" : "Saved Studio Flow Graphs"}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {savedStudios.map((st) => (
                  <div
                    key={st.id}
                    className="rounded-xl border border-gray-200 dark:border-white/10 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{st.name}</div>
                      <div className="text-[11px] text-gray-500">
                        {st.nodeCount} nodes · v{st.draftVersion} ·{" "}
                        {st.lastVerdict || "Not run"}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingTemplateKey(null);
                          setActiveStudioId(st.id);
                          setTab("studio");
                        }}
                        className="afab-btn-soft text-xs px-2.5 py-1"
                      >
                        {isArabic ? "فتح" : "Open"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await DecisionStudioApi.deleteStudio(st.id);
                          void loadStudioGallery();
                        }}
                        className="afab-icon-btn hover:text-rose-500"
                        title={isArabic ? "حذف" : "Delete"}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ledger Baseline Context Bar */}
      {tab !== "studio" && context && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="afab-card p-3.5">
            <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
              {isArabic ? "متوسط الإيراد الشهري (3أ)" : "Avg Monthly Revenue (3m)"}
            </span>
            <span className="text-base font-bold font-mono text-gray-900 dark:text-white">
              {formatCurrency(context.baselineMonthlyRevenueAvg, context.baseCurrency)}
            </span>
          </div>
          <div className="afab-card p-3.5">
            <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
              {isArabic ? "متوسط المصروف الشهري (3أ)" : "Avg Monthly Expense (3m)"}
            </span>
            <span className="text-base font-bold font-mono text-gray-900 dark:text-white">
              {formatCurrency(context.baselineMonthlyExpenseAvg, context.baseCurrency)}
            </span>
          </div>
          <div className="afab-card p-3.5">
            <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
              {isArabic ? "فواتير مفتوحة قيد التحصيل" : "Open Invoices AR"}
            </span>
            <span className="text-base font-bold font-mono text-amber-600 dark:text-amber-400">
              {formatCurrency(context.totalOpenReceivables, context.baseCurrency)}
            </span>
          </div>
          <div className="afab-card p-3.5">
            <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
              {isArabic ? "تذبذب الإيرادات (σ مونت كارلو)" : "Empirical Volatility (σ)"}
            </span>
            <span className="text-base font-bold font-mono text-[var(--primary)]">
              ±{formatCurrency(context.historicalRevenueSigma, context.baseCurrency)}
            </span>
          </div>
        </div>
      )}

      {/* TAB 1: SCENARIO BUILDER & PROBABILISTIC ENGINE */}
      {tab === "builder" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Preset & Levers (4 cols) */}
          <div className="xl:col-span-4 afab-card p-5 space-y-5">
            <div className="space-y-2">
              <span className="afab-label">{t("presetsLabel")}</span>
              <div className="grid grid-cols-2 gap-2">
                {PRESETS.map((p) => {
                  const Icon = p.icon;
                  const active = preset === p.key;
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => applyPresetDefaults(p.key)}
                      className={`text-start p-2.5 rounded-xl border transition-all ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] shadow-xs"
                          : "border-gray-200 dark:border-gray-800 hover:border-[var(--primary)]/40"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {isArabic ? p.labelAr : p.labelEn}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                        {isArabic ? p.descAr : p.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-gray-100 dark:border-gray-800/60">
              <div>
                <label className="afab-label">{t("scenarioNameLabel")}</label>
                <input
                  type="text"
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                  placeholder={result?.name || (isArabic ? "اسم مخصص..." : "Optional custom title...")}
                  className="afab-input text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="afab-label">{t("horizonLabel")}</label>
                  <select
                    value={horizonMonths}
                    onChange={(e) => setHorizonMonths(Number(e.target.value))}
                    className="afab-select w-full text-xs font-bold"
                  >
                    {[3, 4, 6, 9, 12].map((m) => (
                      <option key={m} value={m}>
                        {m} {isArabic ? "أشهر" : "months"}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="afab-label">{t("startingCashLabel")}</label>
                  <input
                    type="number"
                    min="0"
                    value={startingCash}
                    onChange={(e) => setStartingCash(e.target.value)}
                    className="afab-input font-mono text-xs font-bold"
                  />
                </div>
              </div>
              <p className="text-[10.5px] text-gray-400 dark:text-gray-500">
                {t("startingCashHint")}
              </p>

              {/* Contextual Levers Based on Preset */}
              {(preset === "HIRE_EMPLOYEE" ||
                preset === "OPERATING_COST_INCREASE" ||
                preset === "CUSTOM_COMPOSITE") && (
                <div className="afab-inset p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="afab-label">
                        {preset === "HIRE_EMPLOYEE"
                          ? isArabic
                            ? `الراتب الشهري (${baseCurr})`
                            : `Monthly Salary (${baseCurr})`
                          : isArabic
                          ? `تكلفة شهرية إضافية (${baseCurr})`
                          : `Extra Monthly Cost (${baseCurr})`}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={extraMonthlyExpense}
                        onChange={(e) => setExtraMonthlyExpense(e.target.value)}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="afab-label">
                        {isArabic ? "نسبة الأعباء (%)" : "Overhead / Taxes (%)"}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={employerOverheadPct}
                        onChange={(e) => setEmployerOverheadPct(e.target.value)}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="afab-label">
                        {isArabic ? `تكلفة لمرة واحدة (${baseCurr})` : `One-Time Spend (${baseCurr})`}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={oneTimeExpense}
                        onChange={(e) => setOneTimeExpense(e.target.value)}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="afab-label">
                        {isArabic ? "شهر البدء" : "Starts at Month"}
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={horizonMonths}
                        value={startMonth}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(horizonMonths, Number(e.target.value) || 1));
                          setStartMonth(v);
                          setOneTimeExpenseMonth(v);
                        }}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(preset === "HIRE_EMPLOYEE" ||
                preset === "REVENUE_DROP" ||
                preset === "OPERATING_COST_INCREASE" ||
                preset === "CUSTOM_COMPOSITE") && (
                <div className="afab-inset p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="afab-label">
                        {isArabic ? "تغير الإيرادات (%)" : "Revenue Shift (%)"}
                      </label>
                      <input
                        type="number"
                        min="-95"
                        max="200"
                        value={revenueChangePct}
                        onChange={(e) => setRevenueChangePct(e.target.value)}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="afab-label">
                        {isArabic ? "تغير المصروفات (%)" : "Expense Shift (%)"}
                      </label>
                      <input
                        type="number"
                        min="-80"
                        max="200"
                        value={expenseChangePct}
                        onChange={(e) => setExpenseChangePct(e.target.value)}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="afab-label">
                        {isArabic ? `إيراد شهري إضافي (${baseCurr})` : `Added Monthly Rev (${baseCurr})`}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={extraMonthlyRevenue}
                        onChange={(e) => setExtraMonthlyRevenue(e.target.value)}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="afab-label">
                        {isArabic ? "أشهر التمهيد (Ramp)" : "Ramp-Up Lag (Months)"}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={horizonMonths}
                        value={revenueRampMonths}
                        onChange={(e) => setRevenueRampMonths(Number(e.target.value) || 0)}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(preset === "LOSE_MAJOR_CUSTOMER" ||
                preset === "PAYMENT_DELAY" ||
                preset === "CUSTOM_COMPOSITE") && (
                <div className="afab-inset p-3.5 space-y-3">
                  <div>
                    <label className="afab-label">
                      {isArabic ? "العميل المستهدف (من الدفتر)" : "Target Ledger Customer"}
                    </label>
                    <select
                      value={affectedCustomerId}
                      onChange={(e) => setAffectedCustomerId(e.target.value)}
                      className="afab-select w-full text-xs font-semibold"
                    >
                      <option value="">
                        {isArabic ? "-- كل العملاء / يدوي --" : "-- Select or Manual --"}
                      </option>
                      {context?.customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (AR: {c.openReceivables.toLocaleString()} {baseCurr} · Rev/m:{" "}
                          {c.estimatedMonthlyRevenue.toLocaleString()})
                        </option>
                      ))}
                    </select>
                  </div>

                  {preset === "LOSE_MAJOR_CUSTOMER" && (
                    <div>
                      <label className="afab-label">
                        {isArabic
                          ? `إيراد شهري مفقود (اتركه فارغاً للحساب التلقائي)`
                          : `Monthly Revenue Lost (Blank = Auto from ledger)`}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={lostCustOverrideRev}
                        onChange={(e) => setLostCustOverrideRev(e.target.value)}
                        placeholder={isArabic ? "تلقائي من الفواتير" : "Auto-computed from ledger"}
                        className="afab-input font-mono text-xs"
                      />
                    </div>
                  )}

                  {(preset === "PAYMENT_DELAY" || preset === "CUSTOM_COMPOSITE") && (
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-gray-600 dark:text-gray-300">
                          {isArabic ? "أيام التأخير:" : "Delay Days:"}
                        </span>
                        <span className="font-mono font-bold text-[var(--primary)]">
                          {delayedPaymentDays}d
                        </span>
                      </div>
                      <input
                        type="range"
                        min="15"
                        max="150"
                        step="5"
                        value={delayedPaymentDays}
                        onChange={(e) => setDelayedPaymentDays(Number(e.target.value))}
                        className="w-full accent-[var(--primary)]"
                      />
                    </div>
                  )}
                </div>
              )}

              {(preset === "CURRENCY_SHOCK" || preset === "CUSTOM_COMPOSITE") && (
                <div className="afab-inset p-3.5 space-y-3">
                  <div>
                    <label className="afab-label">
                      {isArabic ? "العملة الأجنبية المعرضة" : "Exposed Foreign Currency"}
                    </label>
                    <select
                      value={fxShockCurrency}
                      onChange={(e) => setFxShockCurrency(e.target.value)}
                      className="afab-select w-full text-xs font-bold"
                    >
                      <option value="">
                        {isArabic ? "لا يوجد" : "None"}
                      </option>
                      {(context?.exposedCurrencies.length
                        ? context.exposedCurrencies.map((e) => e.currency)
                        : ["EUR", "USD", "GBP", "TND"]
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold text-gray-600 dark:text-gray-300">
                        {isArabic ? "صدمة سعر الصرف:" : "FX Rate Shock:"}
                      </span>
                      <span className="font-mono font-bold text-[var(--primary)]">
                        {Number(fxShockPct) >= 0 ? `+${fxShockPct}%` : `${fxShockPct}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-30"
                      max="30"
                      step="1"
                      value={Number(fxShockPct) || 0}
                      onChange={(e) => setFxShockPct(e.target.value)}
                      className="w-full accent-[var(--primary)]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleRunSimulation(false)}
                  disabled={simulating}
                  className="afab-btn-primary flex-1 justify-center"
                >
                  {simulating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  <span>{simulating ? t("running") : t("runSimulation")}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveScenario}
                  disabled={savingScenario}
                  className="afab-btn-secondary justify-center"
                >
                  {savingScenario ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Bookmark className="h-4 w-4" />
                  )}
                  <span>{savingScenario ? t("saving") : t("saveScenario")}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Quantitative Output, Fan Chart & AI Strategy (8 cols) */}
          <div className="xl:col-span-8 space-y-5">
            {loadingContext && !result ? (
              <div className="afab-card p-12 flex items-center justify-center gap-3 text-sm text-gray-500">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
                <span>{t("running")}</span>
              </div>
            ) : result ? (
              <>
                {/* Status Banner */}
                <div className="afab-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-base font-bold text-gray-900 dark:text-white">
                        {result.name}
                      </h2>
                      <span className={`afab-badge ${verdictBadgeClass(result.verdict)}`}>
                        {verdictLabel(result.verdict)}
                      </span>
                      <span className="afab-badge afab-badge-neutral font-mono">
                        {result.sigmaSource === "HISTORICAL_6M_SIGMA"
                          ? "Empirical σ"
                          : "CV 12% σ"}
                      </span>
                      <button
                        type="button"
                        disabled={convertingToStudio}
                        onClick={() =>
                          void handleOpenLegacyInStudio(
                            result.scenarioId || undefined,
                            result.name
                          )
                        }
                        className="afab-btn-soft text-xs py-1 px-2.5 inline-flex items-center gap-1"
                      >
                        {convertingToStudio ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Workflow className="h-3.5 w-3.5" />
                        )}
                        <span>{t("openInVisualStudio")}</span>
                      </button>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      {result.dataCoverageNote}
                    </p>
                  </div>
                </div>

                {/* 6 KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  <div className="afab-card p-4 space-y-1">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                      {t("kpiNetImpact")}
                    </span>
                    <span
                      className={`text-lg font-bold font-mono ${
                        result.netScenarioImpact >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {result.netScenarioImpact >= 0 ? "+" : ""}
                      {formatCurrency(result.netScenarioImpact, baseCurr)}
                    </span>
                  </div>

                  <div className="afab-card p-4 space-y-1">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                      {t("kpiEndingCash")}
                    </span>
                    <span className="text-lg font-bold font-mono text-gray-900 dark:text-white">
                      {formatCurrency(result.endingScenario, baseCurr)}
                    </span>
                  </div>

                  <div className="afab-card p-4 space-y-1">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                      {t("kpiLowestTrough")} ({result.lowestCashMonth})
                    </span>
                    <span
                      className={`text-lg font-bold font-mono ${
                        result.lowestCashPoint >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {formatCurrency(result.lowestCashPoint, baseCurr)}
                    </span>
                  </div>

                  <div className="afab-card p-4 space-y-1">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                      {t("kpiDeficitProb")}
                    </span>
                    <span
                      className={`text-lg font-bold font-mono ${
                        result.deficitProbabilityPct >= 50
                          ? "text-rose-600 dark:text-rose-400"
                          : result.deficitProbabilityPct >= 20
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      {result.deficitProbabilityPct.toFixed(1)}%
                    </span>
                    <span className="text-[10px] text-gray-400 block font-mono">
                      {t("kpiVarP10")}: {formatCurrency(result.valueAtRiskP10, baseCurr)}
                    </span>
                  </div>

                  <div className="afab-card p-4 space-y-1">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                      {t("kpiUplift")}
                    </span>
                    <span className="text-lg font-bold font-mono text-[var(--primary)]">
                      {formatCurrency(result.requiredMonthlyRevenueUplift, baseCurr)}/mo
                    </span>
                  </div>

                  <div className="afab-card p-4 space-y-1">
                    <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
                      {t("kpiBreakeven")} / {t("kpiRunway")}
                    </span>
                    <span className="text-lg font-bold font-mono text-gray-900 dark:text-white">
                      {result.breakevenMonth
                        ? `M${result.breakevenMonth}`
                        : result.runwayMonths != null
                        ? `${result.runwayMonths}m`
                        : `${result.horizonMonths}m+`}
                    </span>
                  </div>
                </div>

                {/* Probability Fan Chart (Recharts ComposedChart) */}
                <div className="afab-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <Activity className="h-4 w-4 text-[var(--primary)]" />
                      <span>{t("fanChartTitle")}</span>
                    </h3>
                  </div>

                  <ChartContainer className="h-72 w-full">
                    <ResponsiveContainer
                      width="100%"
                      height="100%"
                      minWidth={1}
                      minHeight={1}
                      initialDimension={{ width: 480, height: 288 }}
                    >
                      <ComposedChart data={fanChartRows}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          className="stroke-gray-200 dark:stroke-gray-800/60"
                        />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip
                          {...chartTooltipStyle}
                          formatter={(val: unknown) =>
                            Number.isFinite(Number(val))
                              ? formatCurrency(Number(val), baseCurr)
                              : String(val ?? "")
                          }
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" />
                        <Area
                          type="monotone"
                          dataKey="mcP90Cumulative"
                          name="Monte Carlo P90 (Upside)"
                          fill="#10b981"
                          fillOpacity={0.08}
                          stroke="#10b981"
                          strokeDasharray="2 3"
                          strokeWidth={1.2}
                        />
                        <Area
                          type="monotone"
                          dataKey="mcP10Cumulative"
                          name="Monte Carlo P10 (Downside)"
                          fill="#ef4444"
                          fillOpacity={0.08}
                          stroke="#ef4444"
                          strokeDasharray="2 3"
                          strokeWidth={1.2}
                        />
                        <Line
                          type="monotone"
                          dataKey="cumulativeBaseline"
                          name={isArabic ? "المسار الأساسي" : "Baseline Flow"}
                          stroke="#0ea5e9"
                          strokeDasharray="5 5"
                          strokeWidth={2}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="cumulativeScenario"
                          name={isArabic ? "مسار السيناريو" : "Scenario Base Case"}
                          stroke={CHART_PALETTE[0]}
                          strokeWidth={3}
                          dot={{ r: 3 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                </div>

                {/* Gemma 4 Strategic Brief + Memory & Copilot */}
                <div className="afab-card p-5 border-[var(--primary)]/25 bg-[var(--primary)]/[0.04] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                      <span className="text-xs font-bold text-gray-900 dark:text-white">
                        {t("aiBriefTitle")}
                      </span>
                      {result.aiModel && (
                        <span className="text-[10px] font-mono text-gray-500">
                          {result.aiModel}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => void handleRunSimulation(true)}
                        className="afab-btn-secondary text-xs"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            result.aiBriefStatus === "GENERATING" ? "animate-spin" : ""
                          }`}
                        />
                        <span>{isArabic ? "تحديث الرأي" : "Regenerate"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSaveToMemory}
                        disabled={savingMemory}
                        className="afab-btn-soft text-xs"
                      >
                        {savingMemory ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Brain className="h-3.5 w-3.5" />
                        )}
                        <span>{t("saveDecisionMemory")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          openCopilot({
                            prompt: result.copilotPrompt,
                            autoSend: true,
                          })
                        }
                        className="afab-btn-primary text-xs"
                      >
                        <span>{t("askCopilot")}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm leading-relaxed text-gray-700 dark:text-gray-200">
                    {result.aiBrief ||
                      (result.aiBriefStatus === "GENERATING"
                        ? t("aiBriefGenerating")
                        : result.copilotPrompt)}
                  </p>
                </div>

                {/* Sensitivity Drivers Chart */}
                <div className="afab-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                    <span>{t("sensitivityTitle")}</span>
                  </h3>
                  <ChartContainer className="h-56 w-full">
                    <ResponsiveContainer
                      width="100%"
                      height="100%"
                      minWidth={1}
                      minHeight={1}
                      initialDimension={{ width: 480, height: 224 }}
                    >
                      <BarChart
                        data={result.sensitivityDrivers}
                        layout="vertical"
                        margin={{ left: 20, right: 20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={175}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip
                          {...chartTooltipStyle}
                          formatter={(val: unknown) =>
                            formatCurrency(Number(val), baseCurr)
                          }
                        />
                        <Bar
                          dataKey="downsideImpactEndingCash"
                          name={isArabic ? "أثر سلبي" : "Downside Risk"}
                          fill="#ef4444"
                          radius={[4, 0, 0, 4]}
                        />
                        <Bar
                          dataKey="upsideImpactEndingCash"
                          name={isArabic ? "أثر إيجابي" : "Upside Gain"}
                          fill="#10b981"
                          radius={[0, 4, 4, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                </div>

                {/* Forecast vs Actual Variance Table (Shown on Saved Scenarios) */}
                {result.forecastVsActual && result.forecastVsActual.length > 0 && (
                  <div className="afab-card p-5 space-y-3">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span>{t("forecastVsActualTitle")}</span>
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="afab-table">
                        <thead className="afab-thead">
                          <tr>
                            <th className="afab-th">{isArabic ? "الشهر" : "Month"}</th>
                            <th className="afab-th font-mono">
                              {isArabic ? "الدخل المتوقع" : "Proj. Inflow"}
                            </th>
                            <th className="afab-th font-mono">
                              {isArabic ? "الدخل الفعلي" : "Actual Inflow"}
                            </th>
                            <th className="afab-th font-mono">
                              {isArabic ? "الصافي المتوقع" : "Proj. Net"}
                            </th>
                            <th className="afab-th font-mono">
                              {isArabic ? "الصافي الفعلي" : "Actual Net"}
                            </th>
                            <th className="afab-th font-mono">
                              {isArabic ? "الانحراف" : "Variance"}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="afab-tbody">
                          {result.forecastVsActual.map((r) => (
                            <tr key={r.month}>
                              <td className="afab-td font-mono text-xs">{r.month}</td>
                              <td className="afab-td font-mono text-xs">
                                {formatCurrency(r.projectedInflow, baseCurr)}
                              </td>
                              <td className="afab-td font-mono text-xs">
                                {formatCurrency(r.actualInflow, baseCurr)}
                              </td>
                              <td className="afab-td font-mono text-xs">
                                {formatCurrency(r.projectedNet, baseCurr)}
                              </td>
                              <td className="afab-td font-mono text-xs font-bold">
                                {formatCurrency(r.actualNet, baseCurr)}
                              </td>
                              <td
                                className={`afab-td font-mono text-xs font-bold ${
                                  r.netVariance >= 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                {r.netVariance >= 0 ? "+" : ""}
                                {formatCurrency(r.netVariance, baseCurr)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB 2: SAVED SCENARIOS VAULT */}
      {tab === "saved" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                const next = !showArchived;
                setShowArchived(next);
                void loadVault(next);
              }}
              className="afab-btn-secondary text-xs"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>
                {showArchived
                  ? isArabic
                    ? "عرض النشطة"
                    : "Show Active"
                  : isArabic
                  ? "عرض المؤرشفة"
                  : "Show Archived"}
              </span>
            </button>
          </div>

          {loadingVault ? (
            <div className="afab-card p-10 flex items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
            </div>
          ) : savedScenarios.length === 0 ? (
            <div className="afab-card p-10 text-center space-y-2 text-sm text-gray-500">
              <FlaskConical className="h-8 w-8 mx-auto opacity-40" />
              <p>
                {isArabic
                  ? "لا توجد سيناريوهات محفوظة هنا بعد. أنشئ محاكاة واضغط حفظ."
                  : "No saved scenarios here yet. Run a simulation in the Builder and click Save Scenario."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedScenarios.map((sc) => (
                <div
                  key={sc.id}
                  className="afab-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-sm text-gray-900 dark:text-white">
                          {sc.name}
                        </h3>
                        <span className={`afab-badge ${verdictBadgeClass(sc.verdict)}`}>
                          {verdictLabel(sc.verdict)}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-gray-500 mt-1">
                        {sc.presetType} • {sc.horizonMonths}m • Start {sc.baselineStartYm}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await AiService.updateScenario(sc.id, { pinned: !sc.pinned });
                          void loadVault(showArchived);
                        }}
                        className="afab-icon-btn"
                        title="Pin"
                      >
                        {sc.pinned ? (
                          <PinOff className="h-4 w-4 text-[var(--primary)]" />
                        ) : (
                          <Pin className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await AiService.updateScenario(sc.id, { archived: !sc.archived });
                          void loadVault(showArchived);
                        }}
                        className="afab-icon-btn"
                        title="Archive"
                      >
                        <Archive className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await AiService.deleteScenario(sc.id);
                          void loadVault(showArchived);
                        }}
                        className="afab-icon-btn hover:text-red-500"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs afab-inset p-3">
                    <div>
                      <span className="text-[10px] text-gray-400 block">Ending</span>
                      <span className="font-mono font-bold">
                        {formatCurrency(sc.endingScenario, sc.baseCurrency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">Impact</span>
                      <span
                        className={`font-mono font-bold ${
                          sc.netImpact >= 0 ? "text-emerald-500" : "text-rose-500"
                        }`}
                      >
                        {sc.netImpact >= 0 ? "+" : ""}
                        {formatCurrency(sc.netImpact, sc.baseCurrency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 block">Deficit Risk</span>
                      <span className="font-mono font-bold">
                        {sc.deficitProbabilityPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleLoadSaved(sc.id)}
                      className="afab-btn-soft text-xs justify-center flex-1"
                    >
                      <span>
                        {isArabic
                          ? "فتح في البناء السريع"
                          : "Open in Quick Builder"}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={convertingToStudio}
                      onClick={() =>
                        void handleOpenLegacyInStudio(sc.id, sc.name)
                      }
                      className="afab-btn-primary text-xs justify-center inline-flex items-center gap-1"
                    >
                      <Workflow className="h-3.5 w-3.5" />
                      <span>{t("openInVisualStudio")}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SIDE-BY-SIDE COMPARISON ARENA */}
      {tab === "compare" && (
        <div className="space-y-5">
          <div className="afab-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-gray-600 dark:text-gray-300">{t("compareHint")}</p>
              <button
                type="button"
                disabled={compareIds.length < 2 || comparing}
                onClick={() => void handleCompare(false)}
                className="afab-btn-primary text-xs"
              >
                {comparing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <GitCompare className="h-3.5 w-3.5" />
                )}
                <span>{t("runComparison")}</span>
              </button>
            </div>

            {savedScenarios.length < 2 ? (
              <div className="afab-inset p-6 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span>
                  {isArabic
                    ? "احفظ سيناريوهين على الأقل لتشغيل المقارنة الاستراتيجية."
                    : "Save at least 2 scenarios to unlock side-by-side comparison."}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {savedScenarios.map((sc) => {
                  const selected = compareIds.includes(sc.id);
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() =>
                        setCompareIds((prev) =>
                          prev.includes(sc.id)
                            ? prev.filter((id) => id !== sc.id)
                            : prev.length < 4
                            ? [...prev, sc.id]
                            : prev
                        )
                      }
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        selected
                          ? "bg-[var(--primary)] border-[var(--primary)] text-white"
                          : "border-gray-200 dark:border-gray-800 hover:border-[var(--primary)]/50"
                      }`}
                    >
                      {sc.name} ({sc.deficitProbabilityPct.toFixed(0)}% risk)
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {compareResult && (
            <div className="space-y-5">
              <div className="afab-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">
                  {isArabic ? "مسارات السيولة المقارنة" : "Cumulative Cash Comparison"}
                </h3>
                <ChartContainer className="h-72 w-full">
                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                    minWidth={1}
                    minHeight={1}
                    initialDimension={{ width: 480, height: 288 }}
                  >
                    <LineChart data={compareChartRows}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        {...chartTooltipStyle}
                        formatter={(val: unknown) =>
                          formatCurrency(Number(val), compareResult.baseCurrency)
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" />
                      <Line
                        type="monotone"
                        dataKey="baseline"
                        name={isArabic ? "الخط الأساسي" : "Baseline"}
                        stroke="#64748b"
                        strokeDasharray="5 5"
                        strokeWidth={2}
                      />
                      {compareResult.scenarios.map((sc, idx) => (
                        <Line
                          key={sc.id}
                          type="monotone"
                          dataKey={sc.id}
                          name={sc.name}
                          stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                          strokeWidth={2.5}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </ChartContainer>
              </div>

              {compareResult.aiComparisonBrief && (
                <div className="afab-card p-5 border-[var(--primary)]/25 bg-[var(--primary)]/[0.04] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-900 dark:text-white">
                    <Sparkles className="h-4 w-4 text-[var(--primary)]" />
                    <span>
                      {isArabic ? "تحليل المفاضلة بالذكاء الاصطناعي" : "AI Tradeoff Summary"}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-200 leading-relaxed">
                    {compareResult.aiComparisonBrief}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
