"use client";

import { useEffect, useState, useRef } from "react";
import {
  X,
  ArrowUpRight,
  ArrowDownLeft,
  Tag,
  Calendar,
  CreditCard,
  AlertTriangle,
  TrendingUp,
  ShieldCheck,
  Clock,
  Copy,
  Pencil,
  Trash2,
  Layers,
  FileText,
  Paperclip,
  Upload,
  Download,
  Globe,
  Loader2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { TransactionItem } from "@/lib/api/transactions";
import { ReceiptApi, ReceiptItem } from "@/lib/api/receipts";
import { formatCurrency } from "@/lib/currency";
import { toast } from "sonner";

interface TransactionDetailDrawerProps {
  transaction: TransactionItem | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (tx: TransactionItem) => void;
  onDuplicate: (tx: TransactionItem) => void;
  onDelete: (tx: TransactionItem) => void;
  currency?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TransactionDetailDrawer({
  transaction,
  isOpen,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
  currency = "USD",
}: TransactionDetailDrawerProps) {
  const t = useTranslations("Transactions.drawer");
  const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
  const [loadingReceipts, setLoadingReceipts] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const txId = isOpen ? transaction?.id : undefined;

  useEffect(() => {
    if (!txId) return;
    let active = true;
    ReceiptApi.listForTransaction(txId)
      .then((list) => {
        if (!active) return;
        setReceipts(list);
        setReceiptError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setReceiptError(err instanceof Error ? err.message : "Failed to load receipts");
      })
      .finally(() => {
        if (active) setLoadingReceipts(false);
      });
    return () => {
      active = false;
    };
  }, [txId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !transaction) return null;

  const isExpense = transaction.type === "EXPENSE";
  const baseCurr = transaction.baseCurrency || transaction.currency || currency;
  const origCurr = transaction.originalCurrency;
  const hasForeignFx = Boolean(origCurr && origCurr !== baseCurr && transaction.exchangeRate != null);

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !transaction.id) return;
    e.target.value = "";

    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (file.type && !allowed.includes(file.type)) {
      toast.error(t("invalidReceiptType"));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error(t("receiptTooLarge"));
      return;
    }

    setUploadingReceipt(true);
    setReceiptError(null);
    try {
      const uploaded = await ReceiptApi.upload(transaction.id, file);
      setReceipts((prev) => [uploaded, ...prev]);
      toast.success(t("receiptUploaded"));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Receipt upload failed";
      setReceiptError(msg);
      toast.error(msg);
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleDownloadReceipt = async (receipt: ReceiptItem) => {
    try {
      await ReceiptApi.downloadFile(receipt.id, receipt.originalFilename);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to download receipt");
    }
  };

  const handleDeleteReceipt = async (receiptId: string) => {
    try {
      await ReceiptApi.delete(receiptId);
      setReceipts((prev) => prev.filter((r) => r.id !== receiptId));
      toast.success(t("receiptDeleted"));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete receipt");
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[var(--scrim)]">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="fixed inset-y-0 end-0 flex max-w-full ps-6 sm:ps-10">
        <div className="flex w-screen max-w-md flex-col justify-between border-s border-border bg-surface-raised shadow-[var(--elevation-2)]">
          {/* Header */}
          <div className="border-b border-border bg-surface-subtle p-5 sm:p-6">
            <div className="flex items-center justify-between pb-3">
              <span className="afab-overline text-[11px] font-semibold uppercase tracking-wider text-muted-foreground rtl:text-xs rtl:normal-case rtl:tracking-normal">
                {t("title")}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="afab-icon-btn"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Type & Status Badges */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span
                className={`afab-badge font-mono text-[10.5px] uppercase ${
                  isExpense ? "afab-badge-danger" : "afab-badge-success"
                }`}
              >
                {isExpense ? <ArrowDownLeft className="h-3 w-3" aria-hidden="true" /> : <ArrowUpRight className="h-3 w-3" aria-hidden="true" />}
                {transaction.type}
              </span>

              <span className="afab-badge afab-badge-neutral">
                {transaction.status}
              </span>

              {transaction.taxDeductible && (
                <span className="afab-badge afab-badge-info">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  {t("taxWriteOff")}
                </span>
              )}
            </div>

            {/* Hero Amount */}
            <div className="mt-2">
              <div
                className={`text-2xl font-semibold tracking-tight sm:text-3xl ${
                  isExpense ? "text-negative" : "text-positive"
                }`}
              >
                <bdi dir="ltr">
                  {isExpense ? "−" : "+"}
                  {formatCurrency(transaction.amount, baseCurr)}
                </bdi>
              </div>
              {hasForeignFx && transaction.originalAmount != null && origCurr && (
                <p className="mt-1 flex flex-wrap items-center gap-1 font-mono text-xs text-primary-text">
                  <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {t("original")}: <bdi dir="ltr">{formatCurrency(transaction.originalAmount, origCurr)} @ {transaction.exchangeRate} {origCurr}/{baseCurr}</bdi>
                  </span>
                </p>
              )}
              <p className="mt-1.5 break-words text-sm font-medium text-foreground">
                {transaction.description}
              </p>
            </div>
          </div>

          {/* Drawer Body */}
          <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
            {transaction.potentialDuplicate && (
              <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-3.5 text-warning">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="text-xs">
                  <span className="block font-semibold">{t("potentialDuplicate")}</span>
                  {t("potentialDuplicateDesc")}
                </div>
              </div>
            )}

            {transaction.priceHikePercentage && transaction.priceHikePercentage > 0 && (
              <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary-soft p-3.5 text-primary-text">
                <TrendingUp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="text-xs">
                  <span className="block font-semibold">
                    {t("priceIncrease", { pct: transaction.priceHikePercentage })}
                  </span>
                  {t("priceIncreaseDesc")}
                </div>
              </div>
            )}

            {/* Meta Attributes Grid */}
            <div className="afab-inset space-y-3 p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" /> {t("category")}
                </span>
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: transaction.categoryColor || "var(--primary)" }}
                  />
                  {transaction.categoryName || t("uncategorized")}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" /> {t("date")}
                </span>
                <span className="font-medium text-foreground">{transaction.transactionDate}</span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" /> {t("paymentMethod")}
                </span>
                <span className="font-medium text-foreground">
                  {transaction.paymentMethod?.replace("_", " ") || "CARD"}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" /> {t("fxSnapshot")}
                </span>
                <span className="text-end font-mono text-[11.5px] font-medium text-foreground">
                  <bdi dir="ltr">
                    {transaction.legacyFx
                      ? t("legacyFx", { currency: baseCurr })
                      : `${origCurr || baseCurr} → ${baseCurr} (${transaction.fxRateSource || "IDENTITY"})`}
                  </bdi>
                </span>
              </div>

              {transaction.taxDeductible && transaction.taxRate && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> {t("taxRate")}
                  </span>
                  <span className="font-mono font-semibold text-accent-2">{transaction.taxRate}%</span>
                </div>
              )}
            </div>

            {/* Private Receipts Section */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="afab-overline flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary rtl:text-xs rtl:normal-case rtl:tracking-normal">
                  <Paperclip className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" /> {t("receipts")} ({receipts.length})
                </h4>
                <button
                  type="button"
                  disabled={uploadingReceipt}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary-text hover:underline disabled:opacity-50"
                >
                  {uploadingReceipt ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {uploadingReceipt ? t("uploading") : t("attachReceipt")}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleReceiptUpload}
                  className="hidden"
                />
              </div>

              {receiptError && (
                <div className="mb-2 rounded-lg border border-negative/30 bg-negative-soft px-3 py-2 text-xs text-negative">
                  {receiptError}
                </div>
              )}

              {loadingReceipts ? (
                <div className="flex items-center gap-2 rounded-lg border border-border p-3 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> {t("loadingReceipts")}
                </div>
              ) : receipts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-strong bg-surface-subtle p-3.5 text-center text-xs text-muted-foreground">
                  {t("noReceipts")}
                </div>
              ) : (
                <div className="space-y-2">
                  {receipts.map((r) => (
                    <div
                      key={r.id}
                      className="afab-inset flex items-center justify-between gap-2 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{r.originalFilename}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {r.contentType} · {formatBytes(r.fileSizeBytes)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDownloadReceipt(r)}
                          title={t("downloadReceipt")}
                          className="afab-icon-btn h-7 w-7"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReceipt(r.id)}
                          title={t("deleteReceipt")}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-negative-soft hover:text-negative"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {transaction.isSplit && transaction.splitItems && transaction.splitItems.length > 0 && (
              <div>
                <h4 className="afab-overline mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary rtl:text-xs rtl:normal-case rtl:tracking-normal">
                  <Layers className="h-3.5 w-3.5 text-primary-text" aria-hidden="true" /> {t("splitAllocation")}
                </h4>
                <div className="space-y-2">
                  {transaction.splitItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className="afab-inset flex items-center justify-between p-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.categoryColor || "var(--primary)" }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{item.categoryName}</p>
                          {item.description && (
                            <p className="truncate text-[11px] text-muted-foreground">{item.description}</p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 font-semibold text-foreground">
                        <bdi dir="ltr">{formatCurrency(item.amount, baseCurr)}</bdi>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {transaction.notes && (
              <div>
                <h4 className="afab-overline mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-secondary rtl:text-xs rtl:normal-case rtl:tracking-normal">
                  <FileText className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" /> {t("notesTitle")}
                </h4>
                <div className="afab-inset whitespace-pre-wrap p-3.5 text-xs leading-relaxed text-text-secondary">
                  {transaction.notes}
                </div>
              </div>
            )}

            <div className="space-y-1 border-t border-border pt-3 text-[11px] text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {t("transactionId")}: <span className="font-mono text-[10.5px]"><bdi dir="ltr">{transaction.id}</bdi></span>
                </span>
              </div>
              {transaction.createdAt && (
                <div>
                  {t("created")}: {new Date(transaction.createdAt).toLocaleString()}
                </div>
              )}
            </div>
          </div>

          {/* Footer Action Buttons */}
          <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-subtle p-4">
            <button
              type="button"
              onClick={() => onDuplicate(transaction)}
              className="afab-btn-secondary flex-1"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> {t("duplicate")}
            </button>
            <button
              type="button"
              onClick={() => onEdit(transaction)}
              className="afab-btn-primary flex-1"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {t("edit")}
            </button>
            <button
              type="button"
              onClick={() => onDelete(transaction)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-negative/30 text-negative transition-colors hover:bg-negative-soft"
              title={t("deleteTooltip")}
              aria-label={t("deleteTooltip")}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
