"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import {
  MessageSquareText,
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
    <div className="relative w-full rounded-xl border border-border-strong bg-surface p-3.5 transition-colors focus-within:border-primary">
      <form onSubmit={handleSubmit} className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent-2/25 bg-accent-2-soft text-accent-2">
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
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
            className="w-full bg-transparent text-xs font-medium text-foreground placeholder:text-muted-foreground focus:outline-none sm:text-sm"
          />
          <kbd className="hidden shrink-0 rounded border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
            N
          </kbd>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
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
            className="afab-btn-secondary h-8 px-2.5 text-[11px]"
            title={t("quickAdd.aiParseTooltip")}
          >
            {parsingAi ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-2" aria-hidden="true" />
            ) : (
              <Wand2 className="h-3.5 w-3.5 text-accent-2" aria-hidden="true" />
            )}
            <span>{t("quickAdd.aiParseBtn")}</span>
          </button>

          <button
            type="submit"
            disabled={submitting || !hasContent}
            className="afab-btn-primary h-8 px-3.5 text-xs"
          >
            {justAdded ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("quickAdd.added")}</span>
              </>
            ) : (
              <>
                <span>{t("quickAdd.submit")}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </form>

      {hasContent && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border pt-2.5 text-xs">
          <span className="text-[11px] font-medium text-muted-foreground">{t("quickAdd.parsedAs")}</span>

          <span
            className={`afab-badge font-mono text-[10.5px] uppercase ${
              effectiveType === "INCOME" ? "afab-badge-success" : "afab-badge-danger"
            }`}
          >
            {effectiveType}
          </span>

          {effectiveAmount ? (
            <span className="rounded-md border border-border bg-surface-subtle px-2 py-0.5 font-semibold text-foreground">
              <bdi dir="ltr">
                {effectiveType === "EXPENSE" ? "−" : "+"}
                {effectiveCurrency} {effectiveAmount.toFixed(2)}
              </bdi>
            </span>
          ) : (
            <span className="afab-badge afab-badge-warning italic">
              {t("quickAdd.awaitingAmount")}
            </span>
          )}

          {effectiveDescription && (
            <span className="afab-badge afab-badge-primary">
              &ldquo;{effectiveDescription}&rdquo;
            </span>
          )}

          {effectiveCategoryName && (
            <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-text-secondary">
              <Tag className="h-3 w-3 text-primary-text" aria-hidden="true" />
              <span>{effectiveCategoryName}</span>
              {aiParsed?.categoryReason && (
                <span className="text-[10px] text-muted-foreground">({aiParsed.categoryReason})</span>
              )}
            </span>
          )}

          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-muted-foreground">
            <Calendar className="h-3 w-3" aria-hidden="true" />
            <span>{effectiveDate}</span>
          </span>

          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-subtle px-2 py-0.5 text-muted-foreground">
            <CreditCard className="h-3 w-3" aria-hidden="true" />
            <span>{effectivePayment.replace("_", " ")}</span>
          </span>

          {effectiveTaxDeductible && (
            <span className="afab-badge afab-badge-info">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>{t("quickAdd.taxDeductible")}</span>
            </span>
          )}

          {(aiParsed?.duplicateWarning || aiParsed?.outlierWarning) && (
            <span className="afab-badge afab-badge-warning">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              <span>{aiParsed.duplicateWarning || aiParsed.outlierWarning}</span>
            </span>
          )}
        </div>
      )}

      {error && <div className="mt-2 text-xs font-medium text-negative">{error}</div>}
    </div>
  );
}
