"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { 
  Plus, 
  Search, 
  Download, 
  Filter, 
  ChevronLeft, 
  ChevronRight, 
  Eye, 
  Trash2, 
  X,
  CreditCard,
  Building2,
  Calendar as CalendarIcon,
  TrendingUp,
  TrendingDown,
  Wallet,
  Layers,
  Repeat,
  DollarSign,
  ArrowUpRight,
  ArrowDownLeft,
  PieChart as PieChartIcon,
  ShoppingBag,
  Palette,
  Mail
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell, Tooltip } from "recharts";
import { ChartContainer } from "@/components/ui/chart-container";
import { AfabLoader } from "@/components/ui/afab-loader";
import { CHART_SERIES, chartSemantic, chartTooltipStyle } from "@/lib/design-tokens";

import { KpiCard } from "@/components/dashboard/KpiCard";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { PeriodSelector } from "@/components/dashboard/PeriodSelector";
import { ExpenseService, ExpenseSummaryResponse } from "@/lib/api/expenses";
import { TransactionService, TransactionResponse, CategoryItem, TransactionItem } from "@/lib/api/transactions";
import { UserService } from "@/lib/api/dashboard";
import { formatCurrency } from "@/lib/currency";

export default function ExpensesPage() {
  const t = useTranslations("Expenses");
  const tKpi = useTranslations("Expenses.kpi");
  const tCharts = useTranslations("Expenses.charts");
  const tFilters = useTranslations("Expenses.filters");
  const tWidgets = useTranslations("Expenses.widgets");
  const tTable = useTranslations("Expenses.table");

  const [summary, setSummary] = useState<ExpenseSummaryResponse | null>(null);
  const [expensesData, setExpensesData] = useState<TransactionResponse | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [period, setPeriod] = useState<"WEEKLY" | "MONTHLY" | "YEARLY">("MONTHLY");
  const [page, setPage] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut ⌘K listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, listRes] = await Promise.all([
        ExpenseService.getSummary(period.toLowerCase()),
        ExpenseService.getExpenses({
          categoryId: categoryFilter || undefined,
          search: search || undefined,
          page,
          size: 15,
        })
      ]);
      setSummary(sumRes);
      setExpensesData(listRes);
    } catch (err) {
      console.error("Failed to load expenses data:", err);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search, page, period]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    TransactionService.getCategories()
      .then(setCategories)
      .catch((err) => console.error("Failed to load categories:", err));
    UserService.getProfile()
      .then(setUserProfile)
      .catch((err) => console.error("Failed to load user profile:", err));
  }, []);

  const handleExportCSV = () => {
    if (!expensesData || !expensesData.content || expensesData.content.length === 0) return;
    const headers = ["ID,Description,Amount,Currency,Category,Date,Payment Method,Status"];
    const rows = expensesData.content.map((tx) =>
      `"${tx.id}","${tx.description.replace(/"/g, '""')}",${tx.amount},"${tx.currency}","${tx.categoryName}","${tx.transactionDate}","${tx.paymentMethod}","${tx.status}"`
    );
    const csvContent = "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `afab_expenses_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const currency = summary?.currency || userProfile?.currency || "USD";

  // Dynamic Chart Sparklines
  const hasExpenses = Boolean(expensesData?.content && expensesData.content.length > 0);
  const totalExpData = (summary?.totalExpenses && hasExpenses) 
    ? expensesData!.content.map(t => t.amount) 
    : [0, 0, 0, 0, 0, 0, 0];
  const avgExpData = (summary?.avgPerDay && hasExpenses) 
    ? [summary.avgPerDay, summary.avgPerDay * 1.1, summary.avgPerDay * 0.9, summary.avgPerDay] 
    : [0, 0, 0, 0, 0, 0, 0];
  const highestExpData = (summary?.highestExpenseAmount && hasExpenses)
    ? [summary.highestExpenseAmount * 0.5, summary.highestExpenseAmount * 0.8, summary.highestExpenseAmount]
    : [0, 0, 0, 0, 0, 0, 0];
  const categoryCountData = (summary?.categoryCount && hasExpenses)
    ? [1, 2, 3, summary.categoryCount]
    : [0, 0, 0, 0, 0, 0, 0];
  const recurringData = (summary?.recurringTotal && hasExpenses)
    ? [summary.recurringTotal, summary.recurringTotal, summary.recurringTotal]
    : [0, 0, 0, 0, 0, 0, 0];

  // Category chart color fallbacks
  const defaultColors = [...CHART_SERIES];
  const categoryPieData = (summary?.categoryBreakdown && summary.categoryBreakdown.length > 0)
    ? summary.categoryBreakdown.map((cat, idx) => ({
        name: cat.name,
        value: cat.amount,
        percentage: cat.percentage,
        color: cat.color || defaultColors[idx % defaultColors.length]
      }))
    : [{ name: "No Data", value: 1, percentage: 0, color: "var(--border)" }];

  // Real or derived Overview area chart points
  const overviewChartData = (summary?.dailyOverview && summary.dailyOverview.length > 0)
    ? summary.dailyOverview.map((pt) => ({
        date: pt.date,
        amount: pt.amount
      }))
    : hasExpenses && expensesData?.content
    ? expensesData.content.slice(0, 7).reverse().map((t, idx) => ({
        date: t.transactionDate || `Day ${idx + 1}`,
        amount: t.amount
      }))
    : [
        { date: "Day 1", amount: 0 },
        { date: "Day 2", amount: 0 },
        { date: "Day 3", amount: 0 },
        { date: "Day 4", amount: 0 },
      ];

  if (loading && !expensesData) {
    return (
      <div className="flex h-[75vh] items-center justify-center">
        <AfabLoader text="Loading Expenses Dashboard..." />
      </div>
    );
  }

  return (
    <div className="afab-page space-y-6">
      {/* ── Page Header & Controls ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="afab-page-title">
            {t("title")}
          </h1>
          <p className="afab-page-subtitle">
            {t("subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Toggle Tabs */}
          <PeriodSelector value={period} onChange={setPeriod} />

          <button
            onClick={handleExportCSV}
            className="afab-btn-secondary px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {t("export")}
          </button>
          <button
            onClick={() => setIsModalOpen(true)}
            className="afab-btn-primary px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("createExpense")}
          </button>
        </div>
      </div>

      {/* ── 5 KPI Summary Band ── */}
      <div className="rounded-lg border border-border bg-surface overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-border">
        <KpiCard
          embedded
          title={tKpi("totalExpenses")}
          value={formatCurrency(summary?.totalExpenses || 0, currency)}
          change={`${expensesData?.totalElements ?? 0} records`}
          isPositive={(summary?.totalExpenses || 0) === 0}
          icon={Wallet}
          data={totalExpData}
        />
        <KpiCard
          embedded
          title={tKpi("avgPerDay")}
          value={formatCurrency(summary?.avgPerDay || 0, currency)}
          change={(summary?.avgPerDay || 0) === 0 ? "0.0%" : period}
          isPositive={(summary?.avgPerDay || 0) === 0}
          icon={CalendarIcon}
          data={avgExpData}
        />
        <KpiCard
          embedded
          title={tKpi("highestExpense")}
          value={formatCurrency(summary?.highestExpenseAmount || 0, currency)}
          change={summary?.highestExpenseTitle || "None"}
          isPositive={true}
          icon={TrendingUp}
          data={highestExpData}
        />
        <KpiCard
          embedded
          title={tKpi("categories")}
          value={(summary?.categoryCount || 0).toString()}
          change={tKpi("newThisMonth")}
          isPositive={true}
          icon={Layers}
          data={categoryCountData}
        />
        <KpiCard
          embedded
          title={tKpi("recurring")}
          value={formatCurrency(summary?.recurringTotal || 0, currency)}
          change={`${summary?.recurringPercentage || 0}% ${tKpi("ofTotal")}`}
          isPositive={true}
          icon={Repeat}
          data={recurringData}
        />
      </div>

      {/* ── Middle Section: Charts & Categories ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Expenses Overview Area Chart */}
        <div className="lg:col-span-2 afab-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="text-sm font-semibold text-foreground">
                {tCharts("overviewTitle")}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Visual analysis of business spend over time
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-negative tabular-nums">
                <span className="h-2 w-2 rounded-full bg-negative" />
                {formatCurrency(summary?.totalExpenses || 0, currency)}
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ChartContainer className="h-full w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} initialDimension={{ width: 520, height: 256 }}>
                <AreaChart data={overviewChartData}>
                  <Tooltip
                    formatter={(val: any) => [formatCurrency(val, currency), "Expense"]}
                    {...chartTooltipStyle}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke={chartSemantic.expenses}
                    strokeWidth={2}
                    fillOpacity={0.1}
                    fill={chartSemantic.expenses}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartContainer>
          </div>
        </div>

        {/* By Category Donut Chart */}
        <div className="afab-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-foreground">
              {tCharts("categoryTitle")}
            </h3>
          </div>

          <div className="relative h-44 w-full flex items-center justify-center my-2">
            <ChartContainer className="h-full w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} initialDimension={{ width: 520, height: 256 }}>
                <PieChart>
                  <Pie
                    data={categoryPieData}
                    innerRadius={55}
                    outerRadius={75}
                    paddingAngle={4}
                    dataKey="value"
                    stroke="none"
                  >
                    {categoryPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: any) => [formatCurrency(val, currency), ""]}
                    {...chartTooltipStyle}
                  />
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-base font-semibold text-foreground tabular-nums">
                {formatCurrency(summary?.totalExpenses || 0, currency)}
              </span>
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                Total Spend
              </span>
            </div>
          </div>

          <div className="space-y-2.5 mt-2">
            {categoryPieData.slice(0, 3).map((cat) => (
              <div key={cat.name} className="flex items-center justify-between text-xs font-medium">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="text-text-secondary">{cat.name}</span>
                </div>
                <div className="text-end tabular-nums">
                  <span className="font-semibold text-foreground">{cat.percentage}%</span>
                  <span className="text-[10px] text-muted-foreground ms-1.5">({formatCurrency(cat.value, currency)})</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Bottom Section: Data Table & Side Cards ── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Expenses Table (3 columns) */}
        <div className="lg:col-span-3 afab-card overflow-hidden flex flex-col justify-between">
          <div>
            {/* Table Header Controls */}
            <div className="afab-toolbar p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute inset-y-0 start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder={tFilters("searchPlaceholder")}
                  className="afab-input ps-9 pe-12 py-2 text-xs"
                />
                <span className="pointer-events-none absolute inset-y-0 end-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground">
                  ⌘K
                </span>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(0);
                  }}
                  className="afab-select px-3 py-2 text-xs"
                >
                  <option value="">{tFilters("allCategories")}</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Table View */}
            {!expensesData || expensesData.content.length === 0 ? (
              <div className="py-16 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-surface-subtle text-muted-foreground mb-3">
                  <Wallet className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-semibold text-foreground">{tTable("noExpenses")}</h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">{tTable("noExpensesSubtitle")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="afab-table">
                  <thead className="afab-thead">
                    <tr>
                      <th className="afab-th">{tTable("date")}</th>
                      <th className="afab-th">{tTable("description")}</th>
                      <th className="afab-th">{tTable("category")}</th>
                      <th className="afab-th">{tTable("account")}</th>
                      <th className="afab-th text-end">{tTable("amount")}</th>
                      <th className="afab-th text-center">{tTable("status")}</th>
                      <th className="afab-th text-end">{tTable("actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="afab-tbody">
                    {expensesData.content.map((tx) => (
                      <tr
                        key={tx.id}
                        className="afab-tr group cursor-pointer"
                        onClick={() => setSelectedTx(tx)}
                      >
                        <td className="afab-td text-muted-foreground font-mono tabular-nums">{tx.transactionDate}</td>
                        <td className="afab-td">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-negative-soft text-negative font-semibold text-xs">
                              <ArrowDownLeft className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="text-sm font-medium text-foreground group-hover:text-primary-text transition-colors">
                                {tx.description}
                              </p>
                              <p className="text-[10px] text-muted-foreground font-mono">Ref: <bdi dir="ltr">#{tx.id.substring(0, 8)}</bdi></p>
                            </div>
                          </div>
                        </td>
                        <td className="afab-td">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium border border-current/20"
                            style={{
                              backgroundColor: `${tx.categoryColor}15`,
                              color: tx.categoryColor,
                            }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tx.categoryColor }} />
                            {tx.categoryName}
                          </span>
                        </td>
                        <td className="afab-td">
                          <span className="afab-badge-neutral gap-1.5">
                            <CreditCard className="h-3 w-3 text-muted-foreground" />
                            {tx.paymentMethod.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="afab-td text-end">
                          <span className="text-sm font-semibold text-negative tabular-nums">
                            <bdi dir="ltr">-{formatCurrency(tx.amount, tx.currency || currency)}</bdi>
                          </span>
                        </td>
                        <td className="afab-td text-center">
                          <span className="afab-badge-positive gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-positive" />
                            {tx.status}
                          </span>
                        </td>
                        <td className="afab-td text-end">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTx(tx);
                            }}
                            className="afab-icon-btn"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pagination Controls */}
          {expensesData && expensesData.totalPages > 1 && (
            <div className="afab-pagination">
              <span>
                Showing {page * 15 + 1} to {Math.min((page + 1) * 15, expensesData.totalElements)} of {expensesData.totalElements}
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="afab-page-btn"
                >
                  <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                </button>
                <span className="px-3 font-semibold text-foreground tabular-nums">{page + 1}</span>
                <button
                  disabled={page >= expensesData.totalPages - 1}
                  onClick={() => setPage((p) => p + 1)}
                  className="afab-page-btn"
                >
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Side Cards Column (1 column) */}
        <div className="space-y-5">
          {/* Top Spending Categories Progress */}
          <div className="afab-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                {tWidgets("topCategories")}
              </h4>
            </div>

            <div className="space-y-3.5">
              {(summary?.categoryBreakdown || []).slice(0, 4).map((cat, idx) => (
                <div key={cat.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-foreground">{cat.name}</span>
                    <span className="text-muted-foreground font-mono tabular-nums">{formatCurrency(cat.amount, currency)}</span>
                  </div>
                  <div className="h-1.5 w-full bg-surface-subtle rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${cat.percentage}%`,
                        backgroundColor: cat.color || defaultColors[idx % defaultColors.length]
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Recurring Subscriptions */}
          <div className="afab-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                {tWidgets("recurring")}
              </h4>
            </div>

            <div className="space-y-2.5">
              {(!summary?.recurringList || summary.recurringList.length === 0) ? (
                <div className="py-6 text-center text-muted-foreground">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary-text mb-2">
                    <Repeat className="h-4 w-4" />
                  </div>
                  <p className="text-xs font-semibold text-foreground">No recurring rules yet</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">Recurring subscriptions tracking will be active in Phase 13</p>
                </div>
              ) : (
                summary.recurringList.map((item) => (
                  <div key={item.name} className="flex items-center justify-between p-2 rounded-md hover:bg-surface-subtle transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary-soft text-primary-text border border-primary/20">
                        <Repeat className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-foreground">{item.name}</p>
                        <p className="text-[10px] text-muted-foreground uppercase font-medium">{item.billingCycle} • {item.dueDate}</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-foreground font-mono tabular-nums">
                      {formatCurrency(item.amount, currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Transaction Detail Drawer Modal */}
      {selectedTx && (
        <div className="afab-overlay p-4">
          <div className="afab-modal max-w-md p-6">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-negative-soft text-negative font-semibold text-xs">
                  <ArrowDownLeft className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground">{selectedTx.description}</h3>
                  <p className="text-xs text-muted-foreground font-mono">Ref: <bdi dir="ltr">#{selectedTx.id}</bdi></p>
                </div>
              </div>
              <button onClick={() => setSelectedTx(null)} className="afab-icon-btn">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-xs">
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Amount</span>
                <span className="text-base font-semibold text-negative tabular-nums">
                  <bdi dir="ltr">-{formatCurrency(selectedTx.amount, selectedTx.currency || currency)}</bdi>
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Category</span>
                <span className="font-semibold text-foreground">{selectedTx.categoryName}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Payment Method</span>
                <span className="font-semibold text-foreground">{selectedTx.paymentMethod.replace(/_/g, " ")}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border/60">
                <span className="text-muted-foreground">Date</span>
                <span className="font-semibold text-foreground font-mono tabular-nums">{selectedTx.transactionDate}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-between items-center">
              <button
                onClick={async () => {
                  if (confirm("Are you sure you want to delete this expense?")) {
                    try {
                      await TransactionService.deleteTransaction(selectedTx.id);
                      setSelectedTx(null);
                      fetchData();
                    } catch (err) {
                      console.error("Failed to delete expense:", err);
                    }
                  }
                }}
                className="afab-btn-danger px-3 py-2 text-xs"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
              <button
                onClick={() => setSelectedTx(null)}
                className="afab-btn-secondary px-4 py-2 text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      <AddTransactionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => fetchData()}
        categories={categories}
        currency={currency}
      />

    </div>
  );
}
