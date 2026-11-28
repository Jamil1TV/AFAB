"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import {
  Sparkles,
  ArrowRight,
  Check,
  Tag,
  Calendar,
  CreditCard,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  Wand2,
} from "lucide-react";
import { CategoryItem, TransactionService } from "@/lib/api/transactions";
import { AiService, AiTransactionParseResult } from "@/lib/api/ai";
import { parseNaturalLanguageTransaction } from "@/lib/nlp-transaction-parser";
import { VoiceDictationButton } from "@/components/ai/VoiceDictationButton";
import { useLocale, useTranslations } from "next-intl";

interface QuickAddBarProps {
  categories: CategoryItem[];
  currency?: string;
  onSuccess: () => void;
}

export function QuickAddBar({ categories, currency = "USD", onSuccess }: QuickAddBarProps) {
  const t = useTranslations("Transactions");
  const locale = useLocale();
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [parsingAi, setParsingAi] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiParsed, setAiParsed] = useState<AiTransactionParseResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const localParsed = useMemo(() => {
    return parseNaturalLanguageTransaction(input, categories);
  }, [input, categories]);

  const effectiveType = (aiParsed?.type === "INCOME" || aiParsed?.type === "EXPENSE"
    ? aiParsed.type
    : localParsed.type) as "INCOME" | "EXPENSE";
  const effectiveAmount = aiParsed?.amount ?? localParsed.amount;
  const effectiveCurrency = aiParsed?.currency || currency;
  const effectiveDescription = aiParsed?.description || localParsed.description;
  const effectiveDate = aiParsed?.transactionDate || localParsed.transactionDate;
  const effectivePayment = aiParsed?.paymentMethod || localParsed.paymentMethod;
  const effectiveCategoryId = aiParsed?.categoryId || localParsed.categoryId;
  const effectiveCategoryName = aiParsed?.categoryName || localParsed.categoryName;
  const effectiveTaxDeductible = aiParsed ? aiParsed.taxDeductible : Boolean(localParsed.taxDeductible);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "n" || e.key === "N") &&
        !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement).tagName) &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleAiParse = async () => {
    if (!input.trim() || parsingAi) return;
    setParsingAi(true);
    setError(null);
    try {
      const res = await AiService.parseTransaction(input.trim(), locale, true);
      setAiParsed(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("quickAdd.parseFailed"));
    } finally {
      setParsingAi(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim()) return;

    setSubmitting(true);
    setError(null);

    try {
      let amountToSave = effectiveAmount;
      let typeToSave = effectiveType;
      let currToSave = effectiveCurrency;
      let descToSave = effectiveDescription;
      let dateToSave = effectiveDate;
      let methodToSave = effectivePayment;
      let catIdToSave = effectiveCategoryId;
      let taxToSave = effectiveTaxDeductible;

      // If client regex couldn't parse Derja/FR/AR (no amount yet), automatically invoke server AI parser
      if (!amountToSave || amountToSave <= 0) {
        const res = await AiService.parseTransaction(input.trim(), locale, true);
        setAiParsed(res);
        if (!res.amount || res.amount <= 0) {
          setError(t("quickAdd.needAmountError"));
          setSubmitting(false);
          return;
        }
        amountToSave = res.amount;
        typeToSave = res.type === "INCOME" ? "INCOME" : "EXPENSE";
        currToSave = res.currency || currency;
        descToSave = res.description || input.trim();
        dateToSave = res.transactionDate;
        methodToSave = res.paymentMethod;
        catIdToSave = res.categoryId || undefined;
        taxToSave = res.taxDeductible;
      }

      await TransactionService.createTransaction({
        type: typeToSave,
        amount: amountToSave,
        originalCurrency: currToSave,
        description: descToSave,
        transactionDate: dateToSave,
        categoryId: catIdToSave,
        paymentMethod: methodToSave,
        taxDeductible: taxToSave,
      });

      setInput("");
      setAiParsed(null);
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 3000);
      onSuccess();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t("quickAdd.saveFailed");
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const hasContent = input.trim().length > 0;

  return (
    <div className="relative w-full rounded-2xl border border-[var(--primary)]/25 bg-[var(--card)]/95 backdrop-blur-xl p-3 sm:p-4 shadow-sm">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] border border-[var(--primary)]/25">
            <Sparkles className="h-4 w-4" />
          </div>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (aiParsed) setAiParsed(null);
              if (error) setError(null);
            }}
            placeholder={t("quickAdd.placeholder")}
            className="w-full bg-transparent text-xs sm:text-sm font-medium text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-1.5 shrink-0 flex-wrap">
          <VoiceDictationButton
            defaultLocale={locale}
            disabled={submitting || parsingAi}
            onTranscript={(spoken) => {
              setAiParsed(null);
              setInput((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
            }}
          />

          <button
            type="button"
            onClick={handleAiParse}
            disabled={!hasContent || parsingAi || submitting}
            className="h-8 px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-inset)] text-[11px] font-semibold text-gray-700 dark:text-gray-200 hover:border-[var(--primary)]/50 hover:text-[var(--primary)] disabled:opacity-45 inline-flex items-center gap-1.5 transition-colors"
            title={t("quickAdd.aiParseTooltip")}
          >
            {parsingAi ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary)]" />
            ) : (
              <Wand2 className="h-3.5 w-3.5 text-[var(--primary)]" />
            )}
            <span>{t("quickAdd.aiParseBtn")}</span>
          </button>

          <button
            type="submit"
            disabled={submitting || !hasContent}
            className={`h-8 px-3.5 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
              hasContent
                ? "bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white shadow-sm shadow-[var(--glow-color)]"
                : "bg-gray-100 dark:bg-white/[0.06] text-gray-400 cursor-not-allowed"
            }`}
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-300" />
                <span>{t("quickAdd.added")}</span>
              </>
            ) : (
              <>
                <span>{t("quickAdd.submit")}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </>
            )}
          </button>
        </div>
      </form>

      {hasContent && (
        <div className="mt-2.5 pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-medium text-gray-400">{t("quickAdd.parsedAs")}</span>

          <span
            className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase tracking-wide border ${
              effectiveType === "INCOME"
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
            }`}
          >
            {effectiveType}
          </span>

          {effectiveAmount ? (
            <span className="px-2 py-0.5 rounded-lg bg-[var(--surface-inset)] font-bold tabular-nums text-gray-900 dark:text-white border border-[var(--border)]">
              {effectiveType === "EXPENSE" ? "-" : "+"}
              {effectiveCurrency} {effectiveAmount.toFixed(2)}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-500 border border-amber-500/20 italic">
              {t("quickAdd.awaitingAmount")}
            </span>
          )}

          {effectiveDescription && (
            <span className="px-2 py-0.5 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20 font-medium">
              &ldquo;{effectiveDescription}&rdquo;
            </span>
          )}

          {effectiveCategoryName && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-inset)] text-gray-700 dark:text-gray-300 border border-[var(--border)]">
              <Tag className="h-3 w-3 text-[var(--primary)]" />
              <span>{effectiveCategoryName}</span>
              {aiParsed?.categoryReason && (
                <span className="text-[10px] text-gray-400">({aiParsed.categoryReason})</span>
              )}
            </span>
          )}

          <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-inset)] text-gray-600 dark:text-gray-400 border border-[var(--border)]">
            <Calendar className="h-3 w-3" />
            <span>{effectiveDate}</span>
          </span>

          <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--surface-inset)] text-gray-600 dark:text-gray-400 border border-[var(--border)]">
            <CreditCard className="h-3 w-3" />
            <span>{effectivePayment.replace("_", " ")}</span>
          </span>

          {effectiveTaxDeductible && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 font-semibold">
              <ShieldCheck className="h-3 w-3" />
              <span>{t("quickAdd.taxDeductible")}</span>
            </span>
          )}

          {(aiParsed?.duplicateWarning || aiParsed?.outlierWarning) && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/25 font-semibold">
              <AlertTriangle className="h-3 w-3" />
              <span>{aiParsed.duplicateWarning || aiParsed.outlierWarning}</span>
            </span>
          )}
        </div>
      )}

      {error && <div className="mt-2 text-xs font-semibold text-rose-500">{error}</div>}
    </div>
  );
}
