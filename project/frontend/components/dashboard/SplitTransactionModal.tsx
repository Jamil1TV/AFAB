"use client";

import { useState } from "react";
import { X, Plus, Trash2, Layers, Check, AlertCircle } from "lucide-react";
import { CategoryItem, TransactionItem, TransactionService } from "@/lib/api/transactions";
import { formatCurrency } from "@/lib/currency";
import { useTranslations } from "next-intl";

interface SplitLine {
  id: string;
  categoryId: string;
  amount: string;
  description: string;
}

interface SplitTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  categories: CategoryItem[];
  currency?: string;
  initialTransaction?: TransactionItem | null;
}

export function SplitTransactionModal({
  isOpen,
  onClose,
  onSuccess,
  categories,
  currency = "USD",
  initialTransaction = null,
}: SplitTransactionModalProps) {
  const t = useTranslations("Transactions");

  const [totalAmount, setTotalAmount] = useState(
    initialTransaction ? initialTransaction.amount.toString() : ""
  );
  const [description, setDescription] = useState(
    initialTransaction ? initialTransaction.description : ""
  );
  const [type, setType] = useState<"INCOME" | "EXPENSE">(
    initialTransaction ? initialTransaction.type : "EXPENSE"
  );
  const [transactionDate, setTransactionDate] = useState(
    initialTransaction ? initialTransaction.transactionDate : new Date().toISOString().split("T")[0]
  );
  const [paymentMethod, setPaymentMethod] = useState(
    initialTransaction?.paymentMethod || "CARD"
  );

  const availableCategories = categories.filter((c) => c.type === type);

  const [lines, setLines] = useState<SplitLine[]>([
    {
      id: "1",
      categoryId: availableCategories[0]?.id || "",
      amount: "",
      description: "Line item 1",
    },
    {
      id: "2",
      categoryId: availableCategories[1]?.id || availableCategories[0]?.id || "",
      amount: "",
      description: "Line item 2",
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const totalNum = parseFloat(totalAmount) || 0;
  const allocatedSum = lines.reduce((sum, line) => {
    const val = parseFloat(line.amount) || 0;
    return sum + val;
  }, 0);
  const remaining = Math.round((totalNum - allocatedSum) * 100) / 100;
  const isBalanced = totalNum > 0 && Math.abs(remaining) < 0.001;

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        categoryId: availableCategories[0]?.id || "",
        amount: remaining > 0 ? remaining.toFixed(2) : "",
        description: `Line item ${prev.length + 1}`,
      },
    ]);
  };

  const handleRemoveLine = (id: string) => {
    if (lines.length <= 2) {
      setError("A split transaction must have at least 2 lines.");
      return;
    }
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleLineChange = (id: string, field: keyof SplitLine, value: string) => {
    setLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: value } : l))
    );
  };

  const handleFillRemaining = (id: string) => {
    const currentVal = parseFloat(lines.find((l) => l.id === id)?.amount || "0") || 0;
    const target = currentVal + remaining;
    if (target > 0) {
      handleLineChange(id, "amount", target.toFixed(2));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || totalNum <= 0) {
      setError("Please provide a valid overall description and positive total amount.");
      return;
    }
    if (!isBalanced) {
      setError(`All lines must sum to ${formatCurrency(totalNum, currency)}. Remaining unallocated: ${formatCurrency(remaining, currency)}.`);
      return;
    }
    for (const line of lines) {
      if (!line.categoryId) {
        setError("Please choose a category for every split line.");
        return;
      }
      const amt = parseFloat(line.amount);
      if (isNaN(amt) || amt <= 0) {
        setError("Every line must have a positive allocated amount.");
        return;
      }
    }

    setSubmitting(true);
    setError(null);

    try {
      await TransactionService.createTransaction({
        type,
        amount: totalNum,
        description: description.trim(),
        transactionDate,
        paymentMethod,
        splitItems: lines.map((l) => ({
          categoryId: l.categoryId,
          amount: parseFloat(l.amount),
          description: l.description.trim() || undefined,
        })),
      });

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to create split transaction";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="afab-overlay">
      <div
        className="afab-modal max-w-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-5 flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-primary/25 bg-primary-soft text-primary-text">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Split Transaction
              </h3>
              <p className="text-xs text-muted-foreground">
                Allocate a single payment across multiple categories and cost centers
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="afab-icon-btn"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-negative/30 bg-negative-soft p-3 text-xs font-medium text-negative">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Parent Details Grid */}
          <div className="afab-inset grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
            <div>
              <label className="afab-label">
                Total Amount ({currency})
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="1000.00"
                className="afab-input font-semibold text-end"
              />
            </div>
            <div>
              <label className="afab-label">
                Vendor / Master Description
              </label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Amazon, Office Depot, etc."
                className="afab-input"
              />
            </div>
            <div>
              <label className="afab-label">
                Date
              </label>
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="afab-input"
              />
            </div>
          </div>

          {/* Allocation Lines */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="afab-overline text-[11px] font-semibold uppercase tracking-wider text-text-secondary rtl:text-xs rtl:normal-case rtl:tracking-normal">
                Split Lines ({lines.length})
              </span>
              <button
                type="button"
                onClick={handleAddLine}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary-text hover:underline"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add Line
              </button>
            </div>

            <div className="custom-scrollbar max-h-56 space-y-2 overflow-y-auto pe-1">
              {lines.map((line, idx) => (
                <div
                  key={line.id}
                  className="afab-inset flex items-center gap-2 p-2.5"
                >
                  <span className="w-4 text-center font-mono text-xs text-muted-foreground">
                    {idx + 1}
                  </span>

                  <select
                    value={line.categoryId}
                    onChange={(e) => handleLineChange(line.id, "categoryId", e.target.value)}
                    className="afab-select h-8 flex-1 text-xs"
                  >
                    {availableCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={line.description}
                    onChange={(e) => handleLineChange(line.id, "description", e.target.value)}
                    placeholder="Memo (optional)"
                    className="afab-input h-8 flex-1 text-xs"
                  />

                  <div className="relative w-28">
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={line.amount}
                      onChange={(e) => handleLineChange(line.id, "amount", e.target.value)}
                      placeholder="0.00"
                      className="afab-input h-8 px-2.5 text-end text-xs font-semibold"
                    />
                  </div>

                  {remaining !== 0 && (
                    <button
                      type="button"
                      onClick={() => handleFillRemaining(line.id)}
                      title="Adjust line to balance remaining amount"
                      className="shrink-0 rounded-md bg-primary-soft px-2 py-1 text-[10.5px] font-semibold text-primary-text transition-colors hover:bg-primary hover:text-primary-foreground"
                    >
                      Fill
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleRemoveLine(line.id)}
                    className="shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-negative-soft hover:text-negative"
                    title="Remove line"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Allocation Balance Summary Bar */}
          <div className="afab-inset flex items-center justify-between p-3.5 text-xs">
            <div className="flex items-center gap-5">
              <div>
                <span className="block text-[10.5px] uppercase text-muted-foreground">Total</span>
                <span className="font-semibold text-foreground">
                  <bdi dir="ltr">{formatCurrency(totalNum, currency)}</bdi>
                </span>
              </div>
              <div>
                <span className="block text-[10.5px] uppercase text-muted-foreground">Allocated</span>
                <span className="font-semibold text-primary-text">
                  <bdi dir="ltr">{formatCurrency(allocatedSum, currency)}</bdi>
                </span>
              </div>
            </div>

            <div className="text-end">
              <span className="block text-[10.5px] uppercase text-muted-foreground">
                Remaining Balance
              </span>
              <div className="mt-0.5 flex items-center justify-end gap-1.5 font-semibold">
                {isBalanced ? (
                  <span className="afab-badge afab-badge-success">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> Balanced ($0.00)
                  </span>
                ) : (
                  <span className="afab-badge afab-badge-danger">
                    <bdi dir="ltr">{formatCurrency(remaining, currency)}</bdi>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="afab-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !isBalanced}
              className="afab-btn-primary"
            >
              {submitting ? "Saving Split..." : "Confirm Split Transaction"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
