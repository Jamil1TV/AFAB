"use client";

import { useEffect, useState } from "react";
import { X, Calendar, Tag, CreditCard, ArrowUpRight, ArrowDownLeft, Lock, MessageSquareText, AlertTriangle } from "lucide-react";
import { CategoryItem, TransactionItem, TransactionService } from "@/lib/api/transactions";
import { AiService, AiTransactionSuggestResult } from "@/lib/api/ai";
import { CurrencyService } from "@/lib/api/currencies";
import { useTranslations } from "next-intl";

const TRANSACTION_CURRENCIES = ["USD", "EUR", "TND", "GBP", "AED", "SAR", "CAD", "CHF", "QAR", "KWD", "JPY"];

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  categories: CategoryItem[];
  currency?: string;
  transactionToEdit?: TransactionItem | null;
}

type FormModalProps = Omit<AddTransactionModalProps, "isOpen">;

function TransactionFormModal({
  onClose,
  onSuccess,
  categories,
  currency = "USD",
  transactionToEdit = null,
}: FormModalProps) {
  const tModal = useTranslations("Transactions.modal");

  const [type, setType] = useState<"INCOME" | "EXPENSE">(transactionToEdit?.type || "EXPENSE");
  const [description, setDescription] = useState(transactionToEdit?.description || "");
  const [amount, setAmount] = useState(
    transactionToEdit
      ? (transactionToEdit.originalAmount ?? transactionToEdit.amount).toString()
      : ""
  );
  const [originalCurrency, setOriginalCurrency] = useState(
    transactionToEdit?.originalCurrency || transactionToEdit?.baseCurrency || currency
  );
  const [fxPreview, setFxPreview] = useState<{ rate: number; convertedAmount: number } | null>(null);
  const [categoryId, setCategoryId] = useState(transactionToEdit?.categoryId || "");
  const [transactionDate, setTransactionDate] = useState(
    transactionToEdit?.transactionDate || new Date().toISOString().split("T")[0]
  );
  const [paymentMethod, setPaymentMethod] = useState(transactionToEdit?.paymentMethod || "BANK_TRANSFER");
  const [notes, setNotes] = useState(transactionToEdit?.notes || "");
  const [taxDeductible, setTaxDeductible] = useState(transactionToEdit?.taxDeductible || false);
  const [taxRate, setTaxRate] = useState(transactionToEdit?.taxRate ? transactionToEdit.taxRate.toString() : "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<AiTransactionSuggestResult | null>(null);

  const isEditing = Boolean(transactionToEdit);
  const parsedAmount = parseFloat(amount);

  useEffect(() => {
    if (isEditing) {
      setAiSuggestion(null);
      return;
    }
    const cleanDesc = description.trim();
    if (cleanDesc.length < 3) {
      setAiSuggestion(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      AiService.suggestTransaction({
        type,
        description: cleanDesc,
        amount: !isNaN(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined,
        transactionDate,
      })
        .then((res) => {
          if (active) setAiSuggestion(res);
        })
        .catch(() => {
          if (active) setAiSuggestion(null);
        });
    }, 450);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isEditing, type, description, parsedAmount, transactionDate]);

  useEffect(() => {
    if (isEditing || !originalCurrency || originalCurrency === currency || isNaN(parsedAmount) || parsedAmount <= 0) {
      setFxPreview(null);
      return;
    }
    let active = true;
    CurrencyService.convert(originalCurrency, currency, parsedAmount)
      .then((res) => {
        if (active) {
          setFxPreview({ rate: res.exchangeRate, convertedAmount: res.convertedAmount });
        }
      })
      .catch(() => {
        if (active) setFxPreview(null);
      });
    return () => {
      active = false;
    };
  }, [isEditing, originalCurrency, currency, parsedAmount]);

  const filteredCategories = categories.filter(
    (c) => c.type.toUpperCase() === type.toUpperCase()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || !amount || parseFloat(amount) <= 0) {
      setError("Please enter a valid description and positive amount.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const basePayload = {
        type,
        amount: parseFloat(amount),
        description: description.trim(),
        transactionDate,
        categoryId: categoryId || undefined,
        paymentMethod,
        notes: notes.trim() || undefined,
        taxDeductible,
        taxRate: taxRate ? parseFloat(taxRate) : undefined,
      };

      if (transactionToEdit) {
        await TransactionService.updateTransaction(transactionToEdit.id, basePayload);
      } else {
        await TransactionService.createTransaction({
          ...basePayload,
          originalCurrency,
        });
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to save transaction.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="afab-overlay">
      <div
        className="afab-modal max-w-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              {transactionToEdit ? tModal("editTitle") : tModal("title")}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {transactionToEdit ? tModal("editSubtitle") : tModal("subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tModal("cancel")}
            className="afab-icon-btn"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div role="alert" className="rounded-lg border border-negative/30 bg-negative-soft p-3 text-xs font-medium text-negative">
              {error}
            </div>
          )}

          {/* Type Toggle Tabs */}
          <div className="afab-segmented grid w-full grid-cols-2 p-1">
            <button
              type="button"
              onClick={() => {
                setType("INCOME");
                setCategoryId("");
              }}
              className={`afab-segment h-8 justify-center ${
                type === "INCOME" ? "afab-segment-active text-positive" : ""
              }`}
            >
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              {tModal("incomeTab")}
            </button>
            <button
              type="button"
              onClick={() => {
                setType("EXPENSE");
                setCategoryId("");
              }}
              className={`afab-segment h-8 justify-center ${
                type === "EXPENSE" ? "afab-segment-active text-primary-text" : ""
              }`}
            >
              <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {tModal("expenseTab")}
            </button>
          </div>

          {/* Description Input */}
          <div>
            <label className="afab-label">
              {tModal("descriptionLabel")} *
            </label>
            <input
              type="text"
              required
              maxLength={255}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tModal("descriptionPlaceholder")}
              className="afab-input"
            />
          </div>

          {/* Amount, Currency & Date Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="afab-label">
                {tModal("amountLabel")} *
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={tModal("amountPlaceholder")}
                className="afab-input font-semibold text-end"
              />
            </div>

            <div>
              <label className="afab-label flex items-center gap-1">
                <span>Currency</span>
                {isEditing && <Lock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />}
              </label>
              <select
                value={originalCurrency}
                disabled={isEditing}
                onChange={(e) => setOriginalCurrency(e.target.value)}
                className="afab-select w-full font-mono"
              >
                {Array.from(new Set([currency, originalCurrency, ...TRANSACTION_CURRENCIES])).map((c) => (
                  <option key={c} value={c}>
                    {c}{c === currency ? " (Base)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="afab-label">
                {tModal("dateLabel")} *
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <input
                  type="date"
                  required
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  className="afab-input ps-9"
                />
              </div>
            </div>
          </div>

          {/* Live FX Preview / Locked Historical FX Snapshot Banner */}
          {!isEditing && fxPreview && originalCurrency !== currency && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary-soft/60 px-3.5 py-2.5 text-xs text-text-secondary">
              <span>
                FX Snapshot: <strong className="font-mono text-foreground"><bdi dir="ltr">1 {originalCurrency} = {fxPreview.rate.toFixed(6)} {currency}</bdi></strong>
              </span>
              <span className="font-semibold text-primary-text">
                <bdi dir="ltr">≈ {fxPreview.convertedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })} {currency}</bdi>
              </span>
            </div>
          )}
          {isEditing && transactionToEdit && (
            <div className="afab-inset flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {transactionToEdit.legacyFx
                  ? `Legacy FX provenance (${transactionToEdit.baseCurrency || currency})`
                  : `Locked FX rate: ${transactionToEdit.exchangeRate ?? 1} (${transactionToEdit.originalCurrency || currency} → ${transactionToEdit.baseCurrency || currency})`}
              </span>
              <span className="font-semibold text-foreground">
                Base: {(transactionToEdit.convertedAmount ?? transactionToEdit.amount).toLocaleString()} {transactionToEdit.baseCurrency || currency}
              </span>
            </div>
          )}

          {/* Ambient AI Category Suggestion + Duplicate/Outlier Warning */}
          {!isEditing && aiSuggestion && (
            <div className="space-y-2">
              {aiSuggestion.suggestedCategoryId &&
                aiSuggestion.suggestedCategoryId !== categoryId && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryId(aiSuggestion.suggestedCategoryId || "");
                      if (aiSuggestion.suggestedTaxDeductible && !taxDeductible) {
                        setTaxDeductible(true);
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-accent-2/30 bg-accent-2-soft/70 px-3.5 py-2 text-start text-xs transition-colors hover:bg-accent-2-soft"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <MessageSquareText className="h-3.5 w-3.5 shrink-0 text-accent-2" aria-hidden="true" />
                      <span className="truncate font-medium text-foreground">
                        AI Suggest: <span className="font-semibold text-accent-2">{aiSuggestion.suggestedCategoryName}</span>
                      </span>
                      {aiSuggestion.categoryReason && (
                        <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
                          ({aiSuggestion.categoryReason})
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-md bg-primary px-2 py-0.5 text-[10.5px] font-medium text-primary-foreground">
                      Apply
                    </span>
                  </button>
                )}

              {(aiSuggestion.duplicateWarning || aiSuggestion.outlierWarning) && (
                <div className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning-soft px-3.5 py-2 text-xs text-warning">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{aiSuggestion.duplicateWarning || aiSuggestion.outlierWarning}</span>
                </div>
              )}
            </div>
          )}

          {/* Category & Payment Method Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="afab-label">
                {tModal("categoryLabel")}
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                  <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="afab-select w-full appearance-none ps-9 pe-4 text-sm"
                >
                  <option value="">{tModal("selectCategory")}</option>
                  {filteredCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="afab-label">
                {tModal("methodLabel")}
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-muted-foreground">
                  <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="afab-select w-full appearance-none ps-9 pe-4 text-sm"
                >
                  <option value="BANK_TRANSFER">{tModal("bankTransfer")}</option>
                  <option value="CARD">{tModal("card")}</option>
                  <option value="CASH">{tModal("cash")}</option>
                  <option value="OTHER">{tModal("other")}</option>
                </select>
              </div>
            </div>
          </div>

          {/* Notes Input */}
          <div>
            <label className="afab-label">
              {tModal("notesLabel")}
            </label>
            <input
              type="text"
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tModal("notesPlaceholder")}
              className="afab-input"
            />
          </div>

          {/* Tax Deductible Toggle */}
          <div className="afab-inset flex items-center justify-between p-3.5">
            <label className="flex cursor-pointer select-none items-center gap-2">
              <input
                type="checkbox"
                checked={taxDeductible}
                onChange={(e) => setTaxDeductible(e.target.checked)}
                className="h-4 w-4 rounded border-border-strong accent-primary"
              />
              <span className="text-xs font-medium text-foreground">
                Tax Deductible Business Expense
              </span>
            </label>
            {taxDeductible && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">VAT / Tax %</span>
                <input
                  type="number"
                  step="0.1"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  placeholder="e.g. 19"
                  className="afab-input h-7 w-20 px-2 text-end text-xs"
                />
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="afab-btn-secondary"
            >
              {tModal("cancel")}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="afab-btn-primary"
            >
              {submitting ? tModal("saving") : (transactionToEdit ? tModal("updateSubmit") : tModal("submit"))}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddTransactionModal(props: AddTransactionModalProps) {
  if (!props.isOpen) return null;
  return (
    <TransactionFormModal
      key={props.transactionToEdit ? props.transactionToEdit.id : "new"}
      {...props}
    />
  );
}
