"use client";

import { KpiCard } from "@/components/dashboard/KpiCard";
import { useCopilot } from "@/components/ai/CopilotContextProvider";
import { RevenueChart } from "@/components/dashboard/RevenueChart";
import { AIInsightsCard } from "@/components/dashboard/AIInsightsCard";
import { RecentTransactions } from "@/components/dashboard/RecentTransactions";
import { ExpenseCategories } from "@/components/dashboard/ExpenseCategories";
import { ReminderCard } from "@/components/dashboard/ReminderCard";
import { TopCustomers } from "@/components/dashboard/TopCustomers";
import { UpgradeBanner } from "@/components/dashboard/UpgradeBanner";
import { PeriodSelector } from "@/components/dashboard/PeriodSelector";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { useState, useEffect, useCallback } from "react";
import {
  DashboardService,
  UserService,
  DashboardSummaryResponse,
} from "@/lib/api/dashboard";
import { AuthStore } from "@/lib/auth-store";
import {
  DollarSign,
  CreditCard,
  TrendingUp,
  Wallet,
  BarChart3,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { formatCurrency } from "@/lib/currency";

export default function DashboardPage() {
  const tWelcome = useTranslations("Dashboard.welcome");
  const tKpi = useTranslations("Dashboard.kpi");
  const { openCopilot } = useCopilot();

  const [data, setData] = useState<DashboardSummaryResponse | null>(null);
  const [userProfile, setUserProfile] = useState<{
    firstName?: string;
    currency?: string;
  } | null>(null);
  const [period, setPeriod] = useState<"WEEKLY" | "MONTHLY" | "YEARLY">(
    "MONTHLY"
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSummary = useCallback(async () => {
    setLoading(true);
    try {
      const periodParam =
        period === "MONTHLY"
          ? "month"
          : period === "WEEKLY"
            ? "weekly"
            : "year";
      const res = await DashboardService.getSummary(periodParam);
      setData(res);
      setError(null);
    } catch (err: unknown) {
      console.error("Dashboard fetch error:", err);
      const message =
        err instanceof Error ? err.message : "Failed to load dashboard data";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    let active = true;
    const periodParam =
      period === "MONTHLY" ? "month" : period === "WEEKLY" ? "weekly" : "year";
    DashboardService.getSummary(periodParam)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        console.error("Dashboard fetch error:", err);
        const message =
          err instanceof Error ? err.message : "Failed to load dashboard data";
        setError(message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  useEffect(() => {
    UserService.getProfile()
      .then(setUserProfile)
      .catch(() => {
        const stored = AuthStore.getUser();
        if (stored) setUserProfile(stored);
      });
  }, []);

  if (loading && !data) {
    return (
      <div className="afab-page" aria-busy="true" aria-label="Loading dashboard">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <Skeleton className="h-7 w-56" />
            <Skeleton className="h-4 w-72" />
          </div>
          <Skeleton className="h-9 w-56 rounded-lg" />
        </div>

        <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x rtl:lg:divide-x-reverse">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-3 p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-5 w-28" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="afab-card space-y-4 p-5 lg:col-span-8">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-[280px] w-full rounded-lg" />
          </div>
          <div className="afab-card space-y-4 p-5 lg:col-span-4">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-24 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="afab-card space-y-3 p-5 lg:col-span-8">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="afab-card space-y-3 p-5 lg:col-span-4">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="afab-page">
        <div className="afab-card border-negative/30">
          <EmptyState
            tone="danger"
            icon={BarChart3}
            title="Unable to load dashboard"
            description={
              error || "Something went wrong. Please try again later."
            }
            action={
              <button
                type="button"
                onClick={() => fetchSummary()}
                className="afab-btn-primary"
              >
                Retry
              </button>
            }
          />
        </div>
      </div>
    );
  }

  const currency = data.currency || userProfile?.currency || "USD";

  const kpi = data.kpiData || {};
  const revenue = kpi.revenue || {
    value: formatCurrency(0, currency),
    change: "0.0%",
    isPositive: true,
  };
  const expenses = kpi.expenses || {
    value: formatCurrency(0, currency),
    change: "0.0%",
    isPositive: true,
  };
  const profit = kpi.profit || {
    value: formatCurrency(0, currency),
    change: "0.0%",
    isPositive: true,
  };
  const cashFlow = kpi.cashFlow || {
    value: formatCurrency(0, currency),
    change: "0.0%",
    isPositive: true,
  };

  const revSparkline = data.revenueData?.map((d) => d.revenue) || [
    0, 0, 0, 0, 0, 0,
  ];
  const expSparkline = data.revenueData?.map((d) => d.expenses) || [
    0, 0, 0, 0, 0, 0,
  ];
  const profitSparkline = data.revenueData?.map(
    (d) => d.revenue - d.expenses
  ) || [0, 0, 0, 0, 0, 0];
  const cashFlowSparkline = profitSparkline;

  const firstName = userProfile?.firstName || "";

  return (
    <div className="afab-page">
      {/* ── Band 1: Welcome Header & Period Selector ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="afab-page-title">
            {firstName
              ? tWelcome("title", { name: firstName })
              : tWelcome("goodMorningGeneric")}
          </h1>
          <p className="afab-page-subtitle">{tWelcome("subtitle")}</p>
        </div>

        <div className="flex items-center gap-3">
          <PeriodSelector value={period} onChange={setPeriod} />
        </div>
      </div>

      {/* ── Band 2: Unified Swiss KPI Band ── */}
      <section
        aria-label="Key financial metrics"
        className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x rtl:lg:divide-x-reverse"
      >
        <KpiCard
          embedded
          className="sm:border-b sm:border-e sm:border-border lg:border-b-0 lg:border-e-0"
          title={tKpi("totalRevenue")}
          value={
            revenue.rawValue != null
              ? formatCurrency(revenue.rawValue, currency)
              : revenue.value
          }
          change={revenue.change}
          isPositive={revenue.isPositive}
          icon={DollarSign}
          data={revSparkline}
          onAskAi={() =>
            openCopilot({
              prompt: `Explain my total revenue (${revenue.value}, change ${revenue.change}) for the ${period.toLowerCase()} period and highlight top revenue drivers.`,
              autoSend: true,
              screenContext: { page: "dashboard", metric: "revenue", period },
            })
          }
        />
        <KpiCard
          embedded
          className="sm:border-b sm:border-border lg:border-b-0"
          title={tKpi("totalExpenses")}
          value={
            expenses.rawValue != null
              ? formatCurrency(expenses.rawValue, currency)
              : expenses.value
          }
          change={expenses.change}
          isPositive={expenses.isPositive}
          icon={CreditCard}
          data={expSparkline}
          onAskAi={() =>
            openCopilot({
              prompt: `Break down my expenses (${expenses.value}, change ${expenses.change}) for the ${period.toLowerCase()} period and flag unusual spikes or missing receipts.`,
              autoSend: true,
              screenContext: { page: "dashboard", metric: "expenses", period },
            })
          }
        />
        <KpiCard
          embedded
          className="sm:border-e sm:border-border lg:border-e-0"
          title={tKpi("netProfit")}
          value={
            profit.rawValue != null
              ? formatCurrency(profit.rawValue, currency)
              : profit.value
          }
          change={profit.change}
          isPositive={profit.isPositive}
          icon={TrendingUp}
          data={profitSparkline}
          onAskAi={() =>
            openCopilot({
              prompt: `Analyze my net profit (${profit.value}) for the ${period.toLowerCase()} period vs previous period and recommend margin improvements.`,
              autoSend: true,
              screenContext: { page: "dashboard", metric: "profit", period },
            })
          }
        />
        <KpiCard
          embedded
          title={tKpi("cashFlow")}
          value={
            cashFlow.rawValue != null
              ? formatCurrency(cashFlow.rawValue, currency)
              : cashFlow.value
          }
          change={cashFlow.change}
          isPositive={cashFlow.isPositive}
          icon={Wallet}
          data={cashFlowSparkline}
          onAskAi={() =>
            openCopilot({
              prompt: `Simulate my cashflow outlook for the next 6 months based on current cashflow (${cashFlow.value}), recurring commitments, and unpaid invoices.`,
              autoSend: true,
              screenContext: { page: "dashboard", metric: "cashflow", period },
            })
          }
        />
      </section>

      {/* ── Band 3: Primary Analytics (8/4 Split) ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RevenueChart data={data.revenueData || []} currency={currency} />
        </div>
        <div className="lg:col-span-4">
          <AIInsightsCard summary={data} currency={currency} />
        </div>
      </div>

      {/* ── Band 4: Ledger & Breakdown (8/4 Split) ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RecentTransactions
            transactions={data.transactions || []}
            currency={currency}
          />
        </div>
        <div className="lg:col-span-4">
          <ExpenseCategories
            categories={data.expenseCategories || []}
            currency={currency}
          />
        </div>
      </div>

      {/* ── Band 5: Commitments & Relationships (6/6 Split) ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ReminderCard reminders={data.reminders || []} />
        <TopCustomers customers={data.customers || []} currency={currency} />
      </div>

      {/* ── Band 6: Restrained Upgrade Banner ── */}
      <UpgradeBanner />
    </div>
  );
}
