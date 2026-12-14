"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  Plus,
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  CheckCircle,
  Clock,
  AlertTriangle,
  Wallet,
  Receipt,
  Send,
  Ban,
  DollarSign,
  Pencil,
  Trash2,
  AlertCircle,
  Printer,
  FileSignature,
  CheckCircle2,
  MessageSquareText,
} from "lucide-react";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { toast } from "sonner";
import { ChartContainer } from "@/components/ui/chart-container";
import { AfabLoader } from "@/components/ui/afab-loader";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { PeriodSelector } from "@/components/dashboard/PeriodSelector";
import { useCopilot } from "@/components/ai/CopilotContextProvider";
import { chartTooltipStyle } from "@/lib/design-tokens";
import {
  InvoiceService,
  InvoiceSummaryResponse,
  InvoicePageResponse,
  InvoiceDTO,
  InvoiceStatusType,
} from "@/lib/api/invoices";
import { CustomerService, Customer } from "@/lib/api/customers";
import { UserService } from "@/lib/api/dashboard";
import { BusinessService, BusinessData } from "@/lib/api/business";
import { formatCurrency } from "@/lib/currency";
import { getWetSignature, WetSignatureData } from "@/lib/signature-utils";
import { openPrintableInvoiceWindow, formatBusinessAddress } from "@/lib/export-utils";

interface DraftLineItem {
  description: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
}

const CURRENCIES = ["USD", "EUR", "TND", "GBP", "AED", "SAR", "CAD", "CHF", "QAR", "KWD"];

function statusBadgeStyle(status: InvoiceStatusType): string {
  switch (status) {
    case "PAID":
      return "afab-badge-positive";
    case "PARTIALLY_PAID":
      return "afab-badge-petrol";
    case "OVERDUE":
      return "afab-badge-negative";
    case "UNPAID":
    case "SENT":
      return "afab-badge-warning";
    case "CANCELLED":
      return "afab-badge-neutral";
    default:
      return "afab-badge-primary";
  }
}

export default function InvoicesPage() {
  const { openCopilot } = useCopilot();
  const t = useTranslations("Invoices");
  const tKpi = useTranslations("Invoices.kpi");
  const locale = useLocale();
  const isAr = locale === "ar";

  const [wetSignature, setWetSignature] = useState<WetSignatureData | null>(null);

  useEffect(() => {
    setWetSignature(getWetSignature());
    const handler = (e: any) => {
      setWetSignature(e.detail || getWetSignature());
    };
    window.addEventListener("afab-signature-updated", handler);
    return () => window.removeEventListener("afab-signature-updated", handler);
  }, []);

  const [summary, setSummary] = useState<InvoiceSummaryResponse | null>(null);
  const [invoicesData, setInvoicesData] = useState<InvoicePageResponse | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [userProfile, setUserProfile] = useState<{ currency?: string } | null>(null);
  const [currentBusiness, setCurrentBusiness] = useState<BusinessData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [period, setPeriod] = useState<"WEEKLY" | "MONTHLY" | "YEARLY">("MONTHLY");
  const [page, setPage] = useState(0);

  // Create / Edit Draft Invoice Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceDTO | null>(null);
  const [formCustomerId, setFormCustomerId] = useState("");
  const [formIssueDate, setFormIssueDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [formDueDate, setFormDueDate] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0]
  );
  const [formCurrency, setFormCurrency] = useState("USD");
  const [formDiscount, setFormDiscount] = useState("0");
  const [formNotes, setFormNotes] = useState("");
  const [formItems, setFormItems] = useState<DraftLineItem[]>([
    { description: "", quantity: "1", unitPrice: "", taxRate: "0" },
  ]);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Detail Drawer & Payment Modal
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().split("T")[0]);
  const [payMethod, setPayMethod] = useState("BANK_TRANSFER");
  const [payReference, setPayReference] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payIdempotencyKey, setPayIdempotencyKey] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sumRes, listRes] = await Promise.all([
        InvoiceService.getSummary(period.toLowerCase()),
        InvoiceService.getInvoices({
          status: statusFilter,
          search: search || undefined,
          page,
          size: 15,
        }),
      ]);
      setSummary(sumRes);
      setInvoicesData(listRes);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to load invoices.";
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page, period]);

  useEffect(() => {
    let active = true;
    Promise.all([
      InvoiceService.getSummary(period.toLowerCase()),
      InvoiceService.getInvoices({
        status: statusFilter,
        search: search || undefined,
        page,
        size: 15,
      }),
    ])
      .then(([sumRes, listRes]) => {
        if (!active) return;
        setSummary(sumRes);
        setInvoicesData(listRes);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "Failed to load invoices.";
        setLoadError(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search, statusFilter, page, period]);

  useEffect(() => {
    UserService.getProfile()
      .then((prof) => {
        setUserProfile(prof);
        if (prof?.currency) setFormCurrency(prof.currency);
      })
      .catch(() => {});
    BusinessService.getMine()
      .then((b) => setCurrentBusiness(b))
      .catch(() => {});
    CustomerService.getCustomers({ page: 0, size: 100 })
      .then((res) => setCustomers(res.content || []))
      .catch(() => {});
  }, []);

  const openCreateModal = () => {
    setEditingInvoice(null);
    setFormCustomerId("");
    const today = new Date().toISOString().split("T")[0];
    const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
    setFormIssueDate(today);
    setFormDueDate(in30Days);
    setFormCurrency(summary?.currency || userProfile?.currency || "USD");
    setFormDiscount("0");
    setFormNotes("");
    setFormItems([{ description: "", quantity: "1", unitPrice: "", taxRate: "0" }]);
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditDraftModal = (inv: InvoiceDTO) => {
    setEditingInvoice(inv);
    setFormCustomerId(inv.customerId || "");
    setFormIssueDate(inv.issueDate);
    setFormDueDate(inv.dueDate);
    setFormCurrency(inv.currency);
    setFormDiscount(String(inv.discountAmount ?? 0));
    setFormNotes(inv.notes || "");
    setFormItems(
      inv.items && inv.items.length > 0
        ? inv.items.map((it) => ({
            description: it.description,
            quantity: String(it.quantity),
            unitPrice: String(it.unitPrice),
            taxRate: String(it.taxRate ?? 0),
          }))
        : [{ description: "", quantity: "1", unitPrice: "", taxRate: "0" }]
    );
    setFormError(null);
    setIsFormOpen(true);
  };

  const openInvoiceDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const full = await InvoiceService.getInvoiceById(id);
      setSelectedInvoice(full);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load invoice details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedItems = formItems
      .filter((it) => it.description.trim() && Number(it.unitPrice) >= 0 && Number(it.quantity) > 0)
      .map((it) => ({
        description: it.description.trim(),
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
        taxRate: Number(it.taxRate) || 0,
      }));

    if (parsedItems.length === 0) {
      setFormError("Please enter at least one valid line item.");
      return;
    }

    setFormSubmitting(true);
    try {
      const payload = {
        customerId: formCustomerId || undefined,
        issueDate: formIssueDate,
        dueDate: formDueDate,
        currency: formCurrency,
        discountAmount: Number(formDiscount) || 0,
        notes: formNotes.trim() || undefined,
        items: parsedItems,
      };

      const saved = editingInvoice
        ? await InvoiceService.updateDraftInvoice(editingInvoice.id, payload)
        : await InvoiceService.createInvoice(payload);

      toast.success(
        editingInvoice
          ? `Draft ${saved.invoiceNumber} updated`
          : `Invoice ${saved.invoiceNumber} created as DRAFT`
      );
      setIsFormOpen(false);
      await fetchData();
      if (selectedInvoice && selectedInvoice.id === saved.id) {
        setSelectedInvoice(saved);
      }
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save invoice.");
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleIssueInvoice = async (inv: InvoiceDTO, sent: boolean) => {
    setActionBusy(true);
    try {
      const updated = await InvoiceService.issueInvoice(inv.id, sent);
      toast.success(`Invoice ${updated.invoiceNumber} marked as ${updated.status}`);
      setSelectedInvoice(updated);
      await fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to issue invoice.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelInvoice = async (inv: InvoiceDTO) => {
    setActionBusy(true);
    try {
      const updated = await InvoiceService.cancelInvoice(inv.id);
      toast.success(`Invoice ${updated.invoiceNumber} cancelled`);
      setSelectedInvoice(updated);
      await fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel invoice.");
    } finally {
      setActionBusy(false);
    }
  };

  const openPaymentModal = (inv: InvoiceDTO) => {
    setPayAmount(String(inv.outstandingBalance));
    setPayDate(new Date().toISOString().split("T")[0]);
    setPayMethod("BANK_TRANSFER");
    setPayReference("");
    setPayNotes("");
    // Fresh idempotency key per user-initiated payment dialog so retries are deduplicated cleanly
    setPayIdempotencyKey(`pay-${inv.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setIsPaymentOpen(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const numericAmt = Number(payAmount);
    if (!numericAmt || numericAmt <= 0) {
      toast.error("Enter a positive payment amount.");
      return;
    }

    setPaySubmitting(true);
    try {
      await InvoiceService.recordPayment(
        selectedInvoice.id,
        {
          amount: numericAmt,
          currency: selectedInvoice.currency,
          paymentDate: payDate,
          paymentMethod: payMethod,
          reference: payReference.trim() || undefined,
          notes: payNotes.trim() || undefined,
        },
        payIdempotencyKey
      );
      toast.success("Payment recorded and income transaction created.");
      setIsPaymentOpen(false);
      await openInvoiceDetail(selectedInvoice.id);
      await fetchData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to record payment.");
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleExportCSV = () => {
    if (!invoicesData || !invoicesData.content.length) return;
    const headers = ["Invoice Number,Customer,Issue Date,Due Date,Currency,Total,Paid,Outstanding,Status"];
    const rows = invoicesData.content.map((inv) =>
      `"${inv.invoiceNumber}","${(inv.customerName || "Walk-in").replace(/"/g, '""')}","${inv.issueDate}","${inv.dueDate}","${inv.currency}",${inv.totalAmount},${inv.paidAmount},${inv.outstandingBalance},"${inv.status}"`
    );
    const blob = new Blob(["\uFEFF" + [headers, ...rows].join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `afab-invoices-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const currency = summary?.currency || userProfile?.currency || "USD";
  const statusPieData =
    summary?.statusBreakdown && summary.statusBreakdown.some((st) => st.amount > 0)
      ? summary.statusBreakdown.map((st) => ({
          name: st.name,
          value: st.amount,
          percentage: st.percentage,
          color: st.color,
        }))
      : [{ name: "No Invoices", value: 1, percentage: 0, color: "var(--border)" }];

  // Live form total preview
  const draftPreview = formItems.reduce(
    (acc, it) => {
      const q = Number(it.quantity) || 0;
      const u = Number(it.unitPrice) || 0;
      const tr = Number(it.taxRate) || 0;
      const sub = q * u;
      const tax = (sub * tr) / 100;
      return { subtotal: acc.subtotal + sub, tax: acc.tax + tax };
    },
    { subtotal: 0, tax: 0 }
  );
  const draftTotal = Math.max(0, draftPreview.subtotal + draftPreview.tax - (Number(formDiscount) || 0));

  if (loading && !invoicesData) {
    return (
      <div className="flex h-[75vh] items-center justify-center">
        <AfabLoader text="Loading Invoices..." />
      </div>
    );
  }

  return (
    <div className="afab-page space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="afab-page-title">
            {t("title")}
          </h1>
          <p className="afab-page-subtitle">{t("subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PeriodSelector value={period} onChange={setPeriod} />
          <button
            onClick={handleExportCSV}
            className="afab-btn-secondary px-4 py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {t("export")}
          </button>
          <button
            onClick={openCreateModal}
            className="afab-btn-primary px-4 py-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("createInvoice")}
          </button>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-negative/30 bg-negative-soft p-4 flex items-center justify-between gap-3 text-sm text-negative">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            onClick={fetchData}
            className="afab-btn-danger px-3 py-1.5 text-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Band */}
      <div className="rounded-lg border border-border bg-surface overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-border">
        <KpiCard
          embedded
          title={tKpi("totalInvoices")}
          value={String(summary?.totalInvoices || 0)}
          change={`${summary?.totalInvoices || 0} active`}
          isPositive={true}
          icon={Receipt}
          data={[0, 0, 0, summary?.totalInvoices || 0]}
        />
        <KpiCard
          embedded
          title={tKpi("paidInvoices")}
          value={String(summary?.paidInvoices || 0)}
          change={formatCurrency(summary?.paidAmount || 0, currency)}
          isPositive={true}
          icon={CheckCircle}
          data={[0, 0, 0, summary?.paidInvoices || 0]}
        />
        <KpiCard
          embedded
          title={tKpi("pendingInvoices")}
          value={String(summary?.pendingInvoices || 0)}
          change={formatCurrency(summary?.pendingAmount || 0, currency)}
          isPositive={(summary?.pendingInvoices || 0) === 0}
          icon={Clock}
          data={[0, 0, 0, summary?.pendingInvoices || 0]}
        />
        <KpiCard
          embedded
          title={tKpi("overdueInvoices")}
          value={String(summary?.overdueInvoices || 0)}
          change={formatCurrency(summary?.overdueAmount || 0, currency)}
          isPositive={(summary?.overdueInvoices || 0) === 0}
          icon={AlertTriangle}
          data={[0, 0, 0, summary?.overdueInvoices || 0]}
        />
        <KpiCard
          embedded
          title={tKpi("totalInvoiceAmount")}
          value={formatCurrency(summary?.totalInvoiceAmount || 0, currency)}
          change={`Due: ${formatCurrency(invoicesData?.totalOutstanding || 0, currency)}`}
          isPositive={true}
          icon={Wallet}
          data={[0, 0, 0, summary?.totalInvoiceAmount || 0]}
        />
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-9 afab-card overflow-hidden">
          <div className="afab-toolbar p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Search invoice # or customer..."
                className="afab-input ps-9 pe-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {["ALL", "DRAFT", "UNPAID", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"].map((st) => (
                <button
                  key={st}
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(0);
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                    statusFilter === st
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface-subtle text-text-secondary hover:text-foreground"
                  }`}
                >
                  {st.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="afab-table">
              <thead className="afab-thead">
                <tr>
                  <th className="afab-th text-start">Invoice #</th>
                  <th className="afab-th text-start">Customer</th>
                  <th className="afab-th text-start">Due Date</th>
                  <th className="afab-th text-end">Total</th>
                  <th className="afab-th text-end">Balance</th>
                  <th className="afab-th text-start">Status</th>
                  <th className="afab-th text-end">Actions</th>
                </tr>
              </thead>
              <tbody className="afab-tbody">
                {!invoicesData || invoicesData.content.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-muted-foreground">
                      No invoices found. Click &quot;{t("createInvoice")}&quot; to issue your first invoice.
                    </td>
                  </tr>
                ) : (
                  invoicesData.content.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => openInvoiceDetail(inv.id)}
                      className="afab-tr cursor-pointer"
                    >
                      <td className="afab-td font-mono text-xs font-semibold text-foreground">
                        <bdi dir="ltr">{inv.invoiceNumber}</bdi>
                      </td>
                      <td className="afab-td">
                        <p className="text-xs font-semibold text-foreground">
                          {inv.customerName || "Walk-in / General"}
                        </p>
                        {inv.customerEmail && (
                          <p className="text-[11px] text-muted-foreground">{inv.customerEmail}</p>
                        )}
                      </td>
                      <td className="afab-td text-xs text-text-secondary font-mono tabular-nums">
                        {inv.dueDate}
                      </td>
                      <td className="afab-td text-end font-semibold text-xs text-foreground tabular-nums">
                        {formatCurrency(inv.totalAmount, inv.currency)}
                      </td>
                      <td className="afab-td text-end font-semibold text-xs text-text-secondary tabular-nums">
                        {formatCurrency(inv.outstandingBalance, inv.currency)}
                      </td>
                      <td className="afab-td">
                        <span className={statusBadgeStyle(inv.status)}>
                          {inv.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="afab-td text-end">
                        <div className="inline-flex items-center gap-1">
                          {(inv.status === "OVERDUE" || inv.status === "UNPAID" || inv.status === "PARTIALLY_PAID") && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openCopilot({
                                  prompt: `Draft an Email & WhatsApp payment reminder for invoice ${inv.invoiceNumber} (${inv.customerName || "Client"}, balance ${inv.outstandingBalance} ${inv.currency}, due ${inv.dueDate}).`,
                                  autoSend: true,
                                  screenContext: { page: "invoices", invoiceNumber: inv.invoiceNumber },
                                });
                              }}
                              className="afab-icon-btn text-primary-text hover:bg-primary-soft"
                              title="Draft AI Reminder"
                            >
                              <MessageSquareText className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openInvoiceDetail(inv.id);
                            }}
                            className="afab-icon-btn"
                            title="Inspect invoice"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {invoicesData && invoicesData.totalPages > 1 && (
            <div className="afab-pagination">
              <span>
                Page {invoicesData.pageNumber + 1} of {invoicesData.totalPages} ({invoicesData.totalElements} total)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="afab-page-btn"
                >
                  <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                </button>
                <button
                  disabled={page + 1 >= invoicesData.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="afab-page-btn"
                >
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Side Widgets */}
        <div className="lg:col-span-3 space-y-5">
          <div className="afab-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-4">Receivables Breakdown</h3>
            <ChartContainer className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} initialDimension={{ width: 220, height: 176 }}>
                <PieChart>
                  <Pie data={statusPieData} dataKey="value" innerRadius={48} outerRadius={70} paddingAngle={3} stroke="none">
                    {statusPieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    {...chartTooltipStyle}
                  />
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>
            <div className="mt-3 space-y-2">
              {(summary?.statusBreakdown || []).map((st) => (
                <div key={st.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: st.color }} />
                    {st.name}
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatCurrency(st.amount, currency)} ({st.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="afab-card p-5">
            <h3 className="text-sm font-semibold text-foreground mb-3">Upcoming / Overdue Due</h3>
            {!summary?.upcomingDueList?.length ? (
              <p className="text-xs text-muted-foreground">No unpaid invoices due.</p>
            ) : (
              <div className="space-y-2.5">
                {summary.upcomingDueList.map((item) => (
                  <div
                    key={item.invoiceId}
                    className="rounded-md border border-border bg-surface-subtle p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-semibold text-foreground truncate"><bdi dir="ltr">{item.invoiceId}</bdi></p>
                      <p className="text-[11px] text-muted-foreground truncate">{item.customerName}</p>
                      <p className="text-[10px] text-warning font-mono">Due {item.dueDate}</p>
                    </div>
                    <span className="text-xs font-semibold text-foreground tabular-nums shrink-0">
                      {formatCurrency(item.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Draft Invoice Modal */}
      {isFormOpen && (
        <div className="afab-overlay p-4">
          <div className="afab-modal max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <h2 className="text-base font-semibold text-foreground">
                {editingInvoice ? `Edit Draft ${editingInvoice.invoiceNumber}` : "Create Invoice (Draft)"}
              </h2>
              <button onClick={() => setIsFormOpen(false)} className="afab-icon-btn">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInvoice} className="mt-5 space-y-5">
              {formError && (
                <div className="rounded-md bg-negative-soft border border-negative/25 p-3 text-xs text-negative">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Customer (Optional)</label>
                  <select
                    value={formCustomerId}
                    onChange={(e) => setFormCustomerId(e.target.value)}
                    className="afab-select w-full px-3 py-2 text-sm"
                  >
                    <option value="">Walk-in / No Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.customerCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Invoice Currency</label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value)}
                    className="afab-select w-full px-3 py-2 text-sm"
                  >
                    {Array.from(new Set([currency, ...CURRENCIES])).map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Issue Date *</label>
                  <input
                    type="date"
                    required
                    value={formIssueDate}
                    onChange={(e) => setFormIssueDate(e.target.value)}
                    className="afab-input px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Due Date *</label>
                  <input
                    type="date"
                    required
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="afab-input px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-text-secondary">Line Items</label>
                  <button
                    type="button"
                    onClick={() =>
                      setFormItems((prev) => [...prev, { description: "", quantity: "1", unitPrice: "", taxRate: "0" }])
                    }
                    className="text-xs font-semibold text-primary-text hover:underline flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Line
                  </button>
                </div>

                {formItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      required
                      placeholder="Item description"
                      value={it.description}
                      onChange={(e) =>
                        setFormItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, description: e.target.value } : row))
                        )
                      }
                      className="col-span-5 afab-input px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      placeholder="Qty"
                      value={it.quantity}
                      onChange={(e) =>
                        setFormItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row))
                        )
                      }
                      className="col-span-2 afab-input px-2.5 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      placeholder="Unit Price"
                      value={it.unitPrice}
                      onChange={(e) =>
                        setFormItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, unitPrice: e.target.value } : row))
                        )
                      }
                      className="col-span-2 afab-input px-2.5 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      placeholder="Tax %"
                      value={it.taxRate}
                      onChange={(e) =>
                        setFormItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, taxRate: e.target.value } : row))
                        )
                      }
                      className="col-span-2 afab-input px-2.5 py-2 text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={formItems.length === 1}
                      onClick={() => setFormItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex justify-center text-muted-foreground hover:text-negative disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Discount ({formCurrency})</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={formDiscount}
                    onChange={(e) => setFormDiscount(e.target.value)}
                    className="afab-input px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div className="rounded-md bg-surface-subtle border border-border p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="tabular-nums">{formatCurrency(draftPreview.subtotal, formCurrency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Tax</span>
                    <span className="tabular-nums">{formatCurrency(draftPreview.tax, formCurrency)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-sm text-foreground pt-1 border-t border-border">
                    <span>Total</span>
                    <span className="tabular-nums">{formatCurrency(draftTotal, formCurrency)}</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">Notes</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Payment terms, bank details, or reference notes..."
                  className="afab-input px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="afab-btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="afab-btn-primary px-5 py-2 text-xs"
                >
                  {formSubmitting ? "Saving..." : editingInvoice ? "Update Draft" : "Save Draft Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Detail Drawer */}
      {(selectedInvoice || detailLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[var(--scrim)]">
          <div className="w-full max-w-xl bg-surface-raised h-full overflow-y-auto border-s border-border p-6 shadow-[var(--elevation-2)] space-y-6">
            {detailLoading || !selectedInvoice ? (
              <div className="flex h-full items-center justify-center">
                <AfabLoader text="Loading invoice..." />
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-border">
                  {/* LEFT: Business Brand, Name & Matricule Fiscale */}
                  <div className="flex items-start gap-3">
                    <div className="h-12 w-12 rounded-md border border-border bg-[var(--paper)] p-1 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src={
                          currentBusiness?.logoUrl ||
                          (typeof window !== "undefined" ? localStorage.getItem("afab_business_logo") || "" : "") ||
                          "/assets/afab-logo-light.png"
                        }
                        alt={currentBusiness?.name || "Business Logo"}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold text-primary-text uppercase tracking-wider block">
                        {isAr ? "الشركة المُصدرة" : "Issuer"}
                      </span>
                      <h3 className="text-sm font-semibold text-foreground leading-tight">
                        {currentBusiness?.name || "AFAB Enterprise"}
                      </h3>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] font-medium text-muted-foreground">
                          {isAr ? "المعرف الجبائي (MF):" : "MF:"}
                        </span>
                        {currentBusiness?.taxId ? (
                          <span className="afab-badge-primary font-mono text-[10px]">
                            <bdi dir="ltr">{currentBusiness.taxId}</bdi>
                          </span>
                        ) : (
                          <Link
                            href="/dashboard/settings/business-profile"
                            className="text-[10px] font-semibold text-primary-text hover:underline inline-flex items-center gap-0.5"
                          >
                            {isAr ? "إضافة +" : "Set +"}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: Client Name, Invoice Number & Close */}
                  <div className="flex items-start gap-3 text-end">
                    <div>
                      <span className="text-[10px] font-semibold text-primary-text uppercase tracking-wider block">
                        {isAr ? "العميل" : "Client / Billed To"}
                      </span>
                      <h2 className="text-sm font-semibold text-foreground leading-tight">
                        {selectedInvoice.customerName || (isAr ? "عميل عام" : "General Client")}
                      </h2>
                      <div className="flex items-center justify-end gap-1.5 mt-1">
                        <span className="text-xs font-mono font-semibold text-text-secondary">
                          <bdi dir="ltr">{selectedInvoice.invoiceNumber}</bdi>
                        </span>
                        <span className={statusBadgeStyle(selectedInvoice.status)}>
                          {selectedInvoice.status.replace("_", " ")}
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground font-mono mt-0.5">
                        {selectedInvoice.issueDate}
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedInvoice(null)}
                      className="afab-icon-btn -me-1"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Lifecycle Actions */}
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={actionBusy}
                    onClick={() =>
                      openPrintableInvoiceWindow({
                        invoice: selectedInvoice,
                        business: currentBusiness,
                        fiscalMatricule: currentBusiness?.taxId || (typeof window !== "undefined" ? localStorage.getItem("afab_fiscal_matricule") || "" : ""),
                        businessAddress: formatBusinessAddress(currentBusiness) || (typeof window !== "undefined" ? localStorage.getItem("afab_business_address") || "" : ""),
                        businessLogoUrl: currentBusiness?.logoUrl || (typeof window !== "undefined" ? localStorage.getItem("afab_business_logo") || "" : ""),
                        isAr,
                      })
                    }
                    className="afab-btn-soft px-3 py-2 text-xs"
                  >
                    <Printer className="h-3.5 w-3.5" /> {isAr ? "طباعة / PDF الفاتورة" : "Print / PDF Invoice"}
                  </button>
                  {selectedInvoice.status === "DRAFT" && (
                    <>
                      <button
                        disabled={actionBusy}
                        onClick={() => openEditDraftModal(selectedInvoice)}
                        className="afab-btn-secondary px-3 py-2 text-xs"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit Draft
                      </button>
                      <button
                        disabled={actionBusy}
                        onClick={() => handleIssueInvoice(selectedInvoice, true)}
                        className="afab-btn-primary px-3.5 py-2 text-xs"
                      >
                        <Send className="h-3.5 w-3.5" /> Issue / Send Invoice
                      </button>
                    </>
                  )}
                  {(selectedInvoice.status === "UNPAID" ||
                    selectedInvoice.status === "SENT" ||
                    selectedInvoice.status === "PARTIALLY_PAID" ||
                    selectedInvoice.status === "OVERDUE") && (
                    <button
                      disabled={actionBusy}
                      onClick={() => openPaymentModal(selectedInvoice)}
                      className="afab-btn-primary px-3.5 py-2 text-xs"
                    >
                      <DollarSign className="h-3.5 w-3.5" /> Record Payment
                    </button>
                  )}
                  {selectedInvoice.status !== "PAID" &&
                    selectedInvoice.status !== "CANCELLED" &&
                    selectedInvoice.paidAmount === 0 && (
                      <button
                        disabled={actionBusy}
                        onClick={() => handleCancelInvoice(selectedInvoice)}
                        className="afab-btn-danger px-3 py-2 text-xs"
                      >
                        <Ban className="h-3.5 w-3.5" /> Cancel Invoice
                      </button>
                    )}
                </div>

                {/* Financial Totals */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-md border border-border bg-surface-subtle p-3">
                    <p className="text-[11px] text-muted-foreground">Total</p>
                    <p className="text-sm font-semibold text-foreground mt-0.5 tabular-nums">
                      {formatCurrency(selectedInvoice.totalAmount, selectedInvoice.currency)}
                    </p>
                  </div>
                  <div className="rounded-md border border-positive/25 bg-positive-soft p-3">
                    <p className="text-[11px] text-positive">Paid</p>
                    <p className="text-sm font-semibold text-positive mt-0.5 tabular-nums">
                      {formatCurrency(selectedInvoice.paidAmount, selectedInvoice.currency)}
                    </p>
                  </div>
                  <div className="rounded-md border border-warning/25 bg-warning-soft p-3">
                    <p className="text-[11px] text-warning">Outstanding</p>
                    <p className="text-sm font-semibold text-warning mt-0.5 tabular-nums">
                      {formatCurrency(selectedInvoice.outstandingBalance, selectedInvoice.currency)}
                    </p>
                  </div>
                </div>

                {/* Line Items */}
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Line Items</h3>
                  <div className="rounded-md border border-border bg-surface divide-y divide-border">
                    {selectedInvoice.items.map((it, idx) => (
                      <div key={it.id || idx} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-foreground">{it.description}</p>
                          <p className="text-muted-foreground tabular-nums">
                            {it.quantity} × {formatCurrency(it.unitPrice, selectedInvoice.currency)}
                            {it.taxRate > 0 ? ` (+${it.taxRate}% tax)` : ""}
                          </p>
                        </div>
                        <span className="font-semibold text-foreground tabular-nums">
                          {formatCurrency(it.lineTotal ?? it.quantity * it.unitPrice, selectedInvoice.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Payment History */}
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    Payment History ({selectedInvoice.payments?.length || 0})
                  </h3>
                  {!selectedInvoice.payments?.length ? (
                    <p className="text-xs text-muted-foreground rounded-md border border-dashed border-border p-4 text-center">
                      No payments recorded yet. Unpaid invoices do not record income until paid.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedInvoice.payments.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-md border border-border bg-surface p-3 flex items-center justify-between text-xs"
                        >
                          <div>
                            <p className="font-semibold text-positive tabular-nums">
                              <bdi dir="ltr">+{formatCurrency(p.amount, p.currency)}</bdi>
                              {p.currency !== p.baseCurrency && (
                                <span className="text-muted-foreground font-normal ms-1.5">
                                  ({formatCurrency(p.convertedBaseAmount, p.baseCurrency)} @ {p.exchangeRate})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {p.paymentDate} · {p.paymentMethod}
                              {p.reference ? ` · Ref: ${p.reference}` : ""}
                            </p>
                          </div>
                          <span className="text-[10px] font-mono text-muted-foreground">
                            TX <bdi dir="ltr">{p.incomeTransactionId?.slice(0, 8)}</bdi>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Wet Signature & Signatory Seal (paper preview inside Ledger frame) */}
                <div className="pt-4 border-t border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <FileSignature className="w-3.5 h-3.5 text-primary-text" />
                      <span>{isAr ? "التوقيع الحي والاعتماد الرسمي" : "Authorized Signature & Seal"}</span>
                    </h3>
                  </div>
                  {wetSignature?.dataUrl && wetSignature.enabled ? (
                    <div className="rounded-lg border border-border bg-surface-subtle p-2">
                      <div className="rounded-md border border-[var(--paper-border)] bg-[var(--paper)] text-[var(--paper-ink)] p-4 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold text-[var(--paper-ink)]">
                            {wetSignature.signatoryName}
                          </p>
                          <p className="text-[11px] text-[var(--paper-muted)]">
                            {wetSignature.signatoryTitle}
                          </p>
                          {currentBusiness?.taxId && (
                            <p className="text-[10px] font-mono font-semibold text-[var(--primary)] mt-0.5">
                              {isAr ? "المعرف الجبائي:" : "MF:"} <bdi dir="ltr">{currentBusiness.taxId}</bdi>
                            </p>
                          )}
                          <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold text-[var(--positive)]">
                            <CheckCircle2 className="w-3 h-3" /> {isAr ? "معتمد وموثق رقمياً" : "Digitally Certified"}
                          </span>
                        </div>
                        <div className="h-14 w-36 flex items-center justify-end">
                          <img
                            src={wetSignature.dataUrl}
                            alt="Wet Signature"
                            className="max-h-full max-w-full object-contain filter contrast-125"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border border-dashed border-border p-4 text-center">
                      <p className="text-xs text-muted-foreground">
                        {isAr ? "لم يتم إضافة توقيع حي بعد." : "No wet signature configured yet."}
                      </p>
                      <Link
                        href="/dashboard/settings/signature"
                        className="text-xs font-semibold text-primary-text hover:underline mt-1 inline-block"
                      >
                        {isAr ? "إضافة توقيعك الحي من الإعدادات ←" : "Configure your wet signature in Settings →"}
                      </Link>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {isPaymentOpen && selectedInvoice && (
        <div className="afab-overlay z-[60] p-4">
          <div className="afab-modal max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-semibold text-foreground">Record Payment</h3>
                <p className="text-xs text-muted-foreground tabular-nums">
                  <bdi dir="ltr">{selectedInvoice.invoiceNumber}</bdi> · Remaining: {formatCurrency(selectedInvoice.outstandingBalance, selectedInvoice.currency)}
                </p>
              </div>
              <button onClick={() => setIsPaymentOpen(false)} className="afab-icon-btn">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Amount ({selectedInvoice.currency}) *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  max={selectedInvoice.outstandingBalance}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="afab-input px-3 py-2 text-sm font-semibold tabular-nums"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Supports full or partial payment up to {formatCurrency(selectedInvoice.outstandingBalance, selectedInvoice.currency)}.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="afab-input px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">Method</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="afab-select w-full px-3 py-2 text-xs"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CARD">Card</option>
                    <option value="CASH">Cash</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">Reference</label>
                <input
                  type="text"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  placeholder="Wire transfer # or receipt reference"
                  className="afab-input px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">Notes</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="afab-input px-3 py-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsPaymentOpen(false)}
                  className="afab-btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paySubmitting}
                  className="afab-btn-primary px-5 py-2 text-xs"
                >
                  {paySubmitting ? "Recording..." : "Confirm Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
