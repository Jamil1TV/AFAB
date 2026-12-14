"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { 
  Plus, 
  Search, 
  Download, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Trash2, 
  Pencil,
  Eye,
  TrendingUp, 
  TrendingDown, 
  Wallet, 
  Layers,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FolderTree,
  AlertTriangle,
  ShieldCheck,
  Copy,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { DeleteTransactionModal } from "@/components/dashboard/DeleteTransactionModal";
import { ManageCategoriesModal } from "@/components/dashboard/ManageCategoriesModal";
import { TransactionDetailDrawer } from "@/components/dashboard/TransactionDetailDrawer";
import { SplitTransactionModal } from "@/components/dashboard/SplitTransactionModal";
import { PeriodSelector } from "@/components/dashboard/PeriodSelector";
import { QuickAddBar } from "@/components/dashboard/QuickAddBar";
import { TransactionService, TransactionResponse, CategoryItem, TransactionItem } from "@/lib/api/transactions";
import { CategoryService } from "@/lib/api/categories";
import { UserService } from "@/lib/api/dashboard";
import { exportTransactionsToCSV } from "@/lib/csv-export";
import { useTranslations } from "next-intl";
import { AfabLoader } from "@/components/ui/afab-loader";
import { formatCurrency } from "@/lib/currency";

export default function TransactionsPage() {
  const t = useTranslations("Transactions");
  const tFilters = useTranslations("Transactions.filters");
  const tTable = useTranslations("Transactions.table");
  const tKpi = useTranslations("Transactions.kpi");

  const [data, setData] = useState<TransactionResponse | null>(null);
  const [userProfile, setUserProfile] = useState<{ currency?: string } | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [taxDeductibleFilter, setTaxDeductibleFilter] = useState<boolean | undefined>(undefined);
  const [period, setPeriod] = useState<"WEEKLY" | "MONTHLY" | "YEARLY">("MONTHLY");
  const [page, setPage] = useState(0);

  // Sorting
  const [sortField, setSortField] = useState<"date" | "amount" | null>(null);
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  // Modals & Drawers state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);
  const [selectedTx, setSelectedTx] = useState<TransactionItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [txToDelete, setTxToDelete] = useState<TransactionItem | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut ⌘K / Ctrl+K listener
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

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await TransactionService.getTransactions({
        type: typeFilter || undefined,
        categoryId: categoryFilter || undefined,
        status: statusFilter || undefined,
        taxDeductible: taxDeductibleFilter,
        search: search || undefined,
        page,
        size: 15,
      });
      setData(res);
    } catch (err) {
      console.error("Failed to load transactions:", err);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, categoryFilter, statusFilter, taxDeductibleFilter, search, page]);

  const fetchCategories = useCallback(async () => {
    try {
      const cats = await CategoryService.getCategories();
      setCategories(cats);
    } catch (err) {
      console.error("Failed to load categories:", err);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchTransactions();
  }, [fetchTransactions]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchCategories();
    UserService.getProfile()
      .then(setUserProfile)
      .catch((err) => console.error("Failed to load user profile:", err));
  }, [fetchCategories]);

  // Handle row sorting
  const handleSort = (field: "date" | "amount") => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("desc");
    }
  };

  const sortedTransactions = useMemo(() => {
    if (!data?.content) return [];
    const list = [...data.content];
    if (sortField === "date") {
      list.sort((a, b) => {
        const da = new Date(a.transactionDate).getTime();
        const db = new Date(b.transactionDate).getTime();
        return sortOrder === "asc" ? da - db : db - da;
      });
    } else if (sortField === "amount") {
      list.sort((a, b) => {
        return sortOrder === "asc" ? a.amount - b.amount : b.amount - a.amount;
      });
    }
    return list;
  }, [data?.content, sortField, sortOrder]);

  const handleOpenEdit = (tx: TransactionItem) => {
    setIsDrawerOpen(false);
    setEditingTx(tx);
    setIsModalOpen(true);
  };

  const handleDuplicate = (tx: TransactionItem) => {
    setIsDrawerOpen(false);
    setEditingTx({
      ...tx,
      id: "", // clear id so modal acts as a new creation pre-filled
      transactionDate: new Date().toISOString().split("T")[0],
    });
    setIsModalOpen(true);
  };

  const handleOpenDelete = (tx: TransactionItem) => {
    setIsDrawerOpen(false);
    setTxToDelete(tx);
    setIsDeleteModalOpen(true);
  };

  const handleRowClick = (tx: TransactionItem) => {
    setSelectedTx(tx);
    setIsDrawerOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!txToDelete) return;
    setDeleting(true);
    try {
      await TransactionService.deleteTransaction(txToDelete.id);
      setIsDeleteModalOpen(false);
      setTxToDelete(null);
      if (selectedTx?.id === txToDelete.id) {
        setSelectedTx(null);
        setIsDrawerOpen(false);
      }
      fetchTransactions();
    } catch (err) {
      console.error("Failed to delete transaction:", err);
    } finally {
      setDeleting(false);
    }
  };

  const currency = data?.currency || userProfile?.currency || "USD";

  const handleExportCSV = () => {
    if (!data?.content || data.content.length === 0) return;
    exportTransactionsToCSV(data.content, currency);
  };

  // Sparkline data generation (Smooth curves for single or multiple points)
  const inflowData = useMemo(() => {
    if (!data?.content || data.content.length === 0 || !data.totalInflow) {
      return [0, 0, 0, 0, 0];
    }
    const incomes = data.content
      .filter((t) => t.type === "INCOME")
      .map((t) => t.amount)
      .reverse();
    if (incomes.length === 0) return [0, 0, 0, 0];
    if (incomes.length === 1) return [0, incomes[0] * 0.4, incomes[0] * 0.85, incomes[0]];
    return [0, ...incomes];
  }, [data?.content, data?.totalInflow]);

  const outflowData = useMemo(() => {
    if (!data?.content || data.content.length === 0 || !data.totalOutflow) {
      return [0, 0, 0, 0, 0];
    }
    const expenses = data.content
      .filter((t) => t.type === "EXPENSE")
      .map((t) => t.amount)
      .reverse();
    if (expenses.length === 0) return [0, 0, 0, 0];
    if (expenses.length === 1) return [0, expenses[0] * 0.4, expenses[0] * 0.85, expenses[0]];
    return [0, ...expenses];
  }, [data?.content, data?.totalOutflow]);

  const netData = useMemo(() => {
    if (!data?.content || data.content.length === 0) {
      return [0, 0, 0, 0, 0];
    }
    const sorted = [...data.content].reverse();
    let running = 0;
    const trajectory = [0];
    for (const t of sorted) {
      running += t.type === "INCOME" ? t.amount : -t.amount;
      trajectory.push(running);
    }
    return trajectory.length === 2 ? [0, trajectory[1] * 0.5, trajectory[1]] : trajectory;
  }, [data?.content]);

  const countData = useMemo(() => {
    const total = data?.totalElements || 0;
    if (total === 0) return [0, 0, 0, 0];
    if (total === 1) return [0, 0.5, 1];
    return Array.from({ length: Math.min(total + 1, 6) }, (_, i) => i);
  }, [data?.totalElements]);

  return (
    <div className="afab-page">

      {/* ── Page Header ── */}
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="afab-page-title">
            {t("title")}
          </h1>
          <p className="afab-page-subtitle">
            {t("subtitle")}
          </p>
        </div>

        {/* All Action Buttons Guaranteed On The Same Line */}
        <div className="scrollbar-none flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <PeriodSelector value={period} onChange={setPeriod} className="shrink-0" />

          <button
            type="button"
            onClick={() => setIsCategoryModalOpen(true)}
            className="afab-btn-secondary shrink-0"
          >
            <FolderTree className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" />
            <span>{t("manageCategories")}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSplitModalOpen(true)}
            className="afab-btn-soft shrink-0"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("splitTransaction") || "Split Expense"}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="afab-btn-secondary shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("export")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setIsModalOpen(true);
            }}
            className="afab-btn-primary shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("addTransaction")}</span>
          </button>
        </div>
      </div>

      {/* ── KPI Summary Band ── */}
      <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x rtl:lg:divide-x-reverse">
        <KpiCard
          embedded
          className="sm:border-b sm:border-e sm:border-border lg:border-b-0 lg:border-e-0"
          title={tKpi("totalInflow")}
          value={formatCurrency(data?.totalInflow || 0, currency)}
          change={(data?.totalInflow || 0) === 0 ? "0.0%" : "Real-time"}
          isPositive={true}
          icon={TrendingUp}
          data={inflowData}
        />
        <KpiCard
          embedded
          className="sm:border-b sm:border-border lg:border-b-0"
          title={tKpi("totalOutflow")}
          value={formatCurrency(data?.totalOutflow || 0, currency)}
          change={(data?.totalOutflow || 0) === 0 ? "0.0%" : "Real-time"}
          isPositive={false}
          icon={TrendingDown}
          data={outflowData}
        />
        <KpiCard
          embedded
          className="sm:border-e sm:border-border lg:border-e-0"
          title={tKpi("netBalance")}
          value={formatCurrency(data?.netBalance || 0, currency)}
          change={(data?.netBalance || 0) === 0 ? "0.0%" : "Real-time"}
          isPositive={(data?.netBalance || 0) >= 0}
          icon={Wallet}
          data={netData}
        />
        <KpiCard
          embedded
          title={tKpi("totalCount")}
          value={data?.totalElements?.toString() || "0"}
          change="Total items"
          isPositive={true}
          icon={Layers}
          data={countData}
        />
      </div>

      {/* ── Polyglot AI Quick-Add Bar ── */}
      <QuickAddBar
        categories={categories}
        currency={currency}
        onSuccess={fetchTransactions}
      />

      {/* ── Filter & Search Toolbar ── */}
      <div className="afab-toolbar space-y-3">
        <div className="flex flex-col items-stretch justify-between gap-3 md:flex-row md:items-center">
          {/* Search with ⌘K */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder={tFilters("searchPlaceholder")}
              className="afab-input ps-9 pe-16 text-xs"
            />
            <kbd className="absolute end-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground sm:inline-flex">
              {tFilters("searchShortcut")}
            </kbd>
          </div>

          {/* Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(0);
              }}
              className="afab-select"
            >
              <option value="">{tFilters("allTypes")}</option>
              <option value="INCOME">{tFilters("income")}</option>
              <option value="EXPENSE">{tFilters("expense")}</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(0);
              }}
              className="afab-select max-w-[160px]"
            >
              <option value="">{tFilters("allCategories")}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="afab-select"
            >
              <option value="">{tFilters("allStatuses")}</option>
              <option value="COMPLETED">{tFilters("completed")}</option>
              <option value="PENDING">{tFilters("pending")}</option>
              <option value="CANCELLED">{tFilters("cancelled")}</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setTaxDeductibleFilter((prev) => (prev === true ? undefined : true));
                setPage(0);
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                taxDeductibleFilter === true
                  ? "border-accent-2/30 bg-accent-2-soft text-accent-2"
                  : "border-border-strong bg-surface text-text-secondary hover:bg-surface-subtle hover:text-foreground"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("taxFilter") || "Tax Write-offs"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Transactions Table Card ── */}
      <div className="afab-card overflow-hidden">
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <AfabLoader size="md" text="Loading ledger..." />
          </div>
        ) : !data || sortedTransactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <div className="afab-icon-tile mb-3 h-10 w-10">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">
              {tTable("noTransactions")}
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
              {tTable("noTransactionsSubtitle")}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="afab-table">
              <thead className="afab-thead">
                <tr>
                  <th className="afab-th">{tTable("description")}</th>
                  <th className="afab-th">{tTable("category")}</th>
                  <th
                    className="afab-th cursor-pointer select-none transition-colors hover:text-foreground"
                    onClick={() => handleSort("date")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{tTable("date")}</span>
                      {sortField === "date" ? (
                        sortOrder === "asc" ? <ArrowUp className="h-3.5 w-3.5 text-primary-text" /> : <ArrowDown className="h-3.5 w-3.5 text-primary-text" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </div>
                  </th>
                  <th className="afab-th">{tTable("method")}</th>
                  <th
                    className="afab-th cursor-pointer select-none text-end transition-colors hover:text-foreground"
                    onClick={() => handleSort("amount")}
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      <span>{tTable("amount")}</span>
                      {sortField === "amount" ? (
                        sortOrder === "asc" ? <ArrowUp className="h-3.5 w-3.5 text-primary-text" /> : <ArrowDown className="h-3.5 w-3.5 text-primary-text" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </div>
                  </th>
                  <th className="afab-th text-center">{tTable("status")}</th>
                  <th className="afab-th text-end">{tTable("actions")}</th>
                </tr>
              </thead>
              <tbody className="afab-tbody">
                {sortedTransactions.map((tx) => {
                  const isIncome = tx.type === "INCOME";
                  return (
                    <tr
                      key={tx.id}
                      className="afab-tr group cursor-pointer"
                      onClick={() => handleRowClick(tx)}
                    >
                      {/* Description & Badges */}
                      <td className="afab-td">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs ${
                              isIncome
                                ? "border-positive/25 bg-positive-soft text-positive"
                                : "border-border bg-surface-subtle text-text-secondary"
                            }`}
                          >
                            {isIncome ? <ArrowUpRight className="h-4 w-4" aria-hidden="true" /> : <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary-text">
                                {tx.description}
                              </p>

                              {tx.potentialDuplicate && (
                                <span className="afab-badge afab-badge-warning" title="Possible duplicate charge detected within 48h">
                                  <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Duplicate
                                </span>
                              )}

                              {tx.priceHikePercentage && tx.priceHikePercentage > 0 && (
                                <span className="afab-badge afab-badge-warning" title="Cost increase vs previous billing">
                                  <TrendingUp className="h-3 w-3" aria-hidden="true" /> +{tx.priceHikePercentage}%
                                </span>
                              )}

                              {tx.taxDeductible && (
                                <span className="afab-badge afab-badge-info" title="Tax deductible business write-off">
                                  <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Tax
                                </span>
                              )}

                              {tx.isSplit && (
                                <span className="afab-badge afab-badge-primary" title="Split across multiple categories">
                                  <Layers className="h-3 w-3" aria-hidden="true" /> Split
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              <bdi dir="ltr">#{tx.id.substring(0, 8)}</bdi>
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Category Badge */}
                      <td className="afab-td">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: tx.categoryColor || "var(--primary)" }}
                          />
                          {tx.categoryName}
                        </span>
                      </td>

                      {/* Date */}
                      <td className="afab-td whitespace-nowrap text-muted-foreground">
                        {tx.transactionDate}
                      </td>

                      {/* Payment Method */}
                      <td className="afab-td whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-[11px] font-medium text-text-secondary">
                          <CreditCard className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                          {tx.paymentMethod ? tx.paymentMethod.replace(/_/g, " ") : "BANK TRANSFER"}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="afab-td text-end whitespace-nowrap">
                        <span className={`text-sm font-semibold ${isIncome ? "text-positive" : "text-foreground"}`}>
                          <bdi dir="ltr">{isIncome ? "+" : "−"}{formatCurrency(tx.amount, tx.currency || currency)}</bdi>
                        </span>
                      </td>

                      {/* Status Indicator */}
                      <td className="afab-td text-center whitespace-nowrap">
                        <span
                          className={`afab-badge ${
                            tx.status === "COMPLETED"
                              ? "afab-badge-success"
                              : tx.status === "PENDING"
                                ? "afab-badge-warning"
                                : "afab-badge-danger"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              tx.status === "COMPLETED"
                                ? "bg-positive"
                                : tx.status === "PENDING"
                                  ? "bg-warning"
                                  : "bg-negative"
                            }`}
                          />
                          <span>{tx.status}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="afab-td text-end whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleRowClick(tx)}
                            title="View full details"
                            className="afab-icon-btn"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(tx)}
                            title={t("duplicate") || "Duplicate"}
                            className="afab-icon-btn hover:text-primary-text"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(tx)}
                            title={tTable("edit") || "Edit"}
                            className="afab-icon-btn hover:text-primary-text"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDelete(tx)}
                            title={tTable("delete") || "Delete"}
                            className="afab-icon-btn hover:bg-negative-soft hover:text-negative"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {data && data.totalPages > 1 && (
          <div className="afab-pagination">
            <p className="text-xs text-muted-foreground">
              Showing <span className="font-semibold text-foreground">{data.pageNumber * data.pageSize + 1} to {Math.min((data.pageNumber + 1) * data.pageSize, data.totalElements)}</span> of <span className="font-semibold text-foreground">{data.totalElements}</span> results
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.pageNumber === 0}
                onClick={() => setPage(page - 1)}
                className="afab-page-btn"
              >
                <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </button>
              <span className="px-2 font-mono text-xs font-semibold text-foreground">
                <bdi dir="ltr">{data.pageNumber + 1} / {data.totalPages}</bdi>
              </span>
              <button
                type="button"
                disabled={data.pageNumber >= data.totalPages - 1}
                onClick={() => setPage(page + 1)}
                className="afab-page-btn"
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Slide-Over Detail Drawer ── */}
      <TransactionDetailDrawer
        transaction={selectedTx}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onEdit={handleOpenEdit}
        onDuplicate={handleDuplicate}
        onDelete={handleOpenDelete}
        currency={currency}
      />

      {/* ── Split Transaction Modal ── */}
      <SplitTransactionModal
        isOpen={isSplitModalOpen}
        onClose={() => setIsSplitModalOpen(false)}
        onSuccess={fetchTransactions}
        categories={categories}
        currency={currency}
      />

      {/* ── Add / Edit Transaction Modal ── */}
      <AddTransactionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTx(null);
        }}
        onSuccess={() => {
          setEditingTx(null);
          fetchTransactions();
        }}
        categories={categories}
        currency={currency}
        transactionToEdit={editingTx}
      />

      {/* ── Delete Confirmation Modal ── */}
      <DeleteTransactionModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setTxToDelete(null);
        }}
        onConfirm={handleConfirmDelete}
        transaction={txToDelete}
        deleting={deleting}
        currency={currency}
      />

      {/* ── Manage Categories Modal ── */}
      <ManageCategoriesModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        categories={categories}
        onCategoriesChanged={() => {
          fetchCategories();
          fetchTransactions();
        }}
      />
    </div>
  );
}
