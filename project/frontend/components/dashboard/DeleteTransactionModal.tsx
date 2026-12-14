"use client";

import { AlertTriangle, X } from "lucide-react";
import { TransactionItem } from "@/lib/api/transactions";
import { formatCurrency } from "@/lib/currency";
import { useTranslations } from "next-intl";

interface DeleteTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  transaction: TransactionItem | null;
  deleting: boolean;
  currency?: string;
}

export function DeleteTransactionModal({
  isOpen,
  onClose,
  onConfirm,
  transaction,
  deleting,
  currency = "USD",
}: DeleteTransactionModalProps) {
  const t = useTranslations("Transactions.deleteModal");

  if (!isOpen || !transaction) return null;

  return (
    <div className="afab-overlay">
      <div
        className="afab-modal max-w-md border-negative/30"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={deleting}
          aria-label={t("cancelBtn")}
          className="afab-icon-btn absolute top-4 end-4"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-negative/25 bg-negative-soft text-negative">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              {t("title")}
            </h3>
            <p className="font-mono text-xs text-muted-foreground">
              {transaction.transactionDate}
            </p>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-text-secondary">
          {t("confirmMessage")}
        </p>

        {/* Transaction Summary Card */}
        <div className="afab-inset mt-4 flex items-center justify-between p-4">
          <div className="min-w-0 pe-3">
            <p className="truncate text-xs font-semibold text-foreground">
              {transaction.description}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {transaction.categoryName || "Uncategorized"} · {transaction.type}
            </p>
          </div>
          <span
            className={`shrink-0 text-sm font-semibold ${
              transaction.type === "INCOME" ? "text-positive" : "text-negative"
            }`}
          >
            <bdi dir="ltr">
              {transaction.type === "INCOME" ? "+" : "−"}
              {formatCurrency(transaction.amount, currency)}
            </bdi>
          </span>
        </div>

        {/* Actions */}
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="afab-btn-secondary"
          >
            {t("cancelBtn")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="afab-btn-danger"
          >
            {deleting ? t("deleting") : t("confirmBtn")}
          </button>
        </div>
      </div>
    </div>
  );
}
