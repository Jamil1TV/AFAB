"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Bell,
  Plus,
  Trash2,
  Mail,
  Zap,
  Loader2,
  CheckCircle2,
  Activity,
} from "lucide-react";
import {
  CurrencyPair,
  CurrencyService,
  FxAlertItem,
  FxAlertType,
} from "@/lib/api/currencies";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { toast } from "sonner";

interface FxRateAlertsProps {
  pairs: CurrencyPair[];
  baseCurrency?: string;
  isArabic?: boolean;
}

export function FxRateAlerts({
  pairs,
  baseCurrency = "USD",
  isArabic = false,
}: FxRateAlertsProps) {
  const [alerts, setAlerts] = useState<FxAlertItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [showAddForm, setShowAddForm] = useState<boolean>(false);

  const defaultPair = pairs[0] || {
    symbol: `${baseCurrency === "USD" ? "EUR" : "USD"}/${baseCurrency}`,
    base: baseCurrency === "USD" ? "EUR" : "USD",
    target: baseCurrency,
  };

  const [selectedPairSymbol, setSelectedPairSymbol] = useState<string>(defaultPair.symbol);
  const [alertType, setAlertType] = useState<FxAlertType>("TARGET_ABOVE");
  const [thresholdInput, setThresholdInput] = useState<string>("");
  const [notifyEmail, setNotifyEmail] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>("");

  const loadAlerts = useCallback(async () => {
    try {
      const list = await CurrencyService.listAlerts();
      setAlerts(list);
    } catch {
      // Keep UI quiet on first load if offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const parsePair = (symbol: string): { base: string; target: string } => {
    const parts = symbol.split("/");
    if (parts.length === 2) {
      return { base: parts[0], target: parts[1] };
    }
    return { base: baseCurrency, target: baseCurrency === "USD" ? "EUR" : "USD" };
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(thresholdInput);
    if (!Number.isFinite(val) || val <= 0) return;

    const { base, target } = parsePair(selectedPairSymbol);
    setSaving(true);
    try {
      const created = await CurrencyService.createAlert({
        baseCurrency: base,
        targetCurrency: target,
        alertType,
        thresholdValue: val,
        notifyEmail,
        cooldownHours: 12,
        notes: notes.trim() || undefined,
      });
      setAlerts((prev) => [created, ...prev]);
      setThresholdInput("");
      setNotes("");
      setShowAddForm(false);
      toast.success(
        isArabic
          ? "تم حفظ التنبيه ومزامنته مع السحابة والإشعارات"
          : "FX alert saved and synced across Web, Mobile & notifications"
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save alert");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (alert: FxAlertItem) => {
    try {
      const updated = await CurrencyService.toggleAlert(alert.id, !alert.active);
      setAlerts((prev) => prev.map((a) => (a.id === alert.id ? updated : a)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle alert");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await CurrencyService.deleteAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete alert");
    }
  };

  const handleEvaluateNow = async () => {
    setEvaluating(true);
    try {
      const res = await CurrencyService.evaluateAlerts(isArabic ? "ar" : "en");
      setAlerts(res.alerts);
      if (res.triggeredCount > 0) {
        toast.success(
          isArabic
            ? `تم فحص ${res.evaluatedCount} تنبيهات وتفعيل ${res.triggeredCount} إشعاراً جديداً!`
            : `Evaluated ${res.evaluatedCount} active rules — triggered ${res.triggeredCount} alert(s)!`
        );
      } else {
        toast.info(
          isArabic
            ? `تم فحص ${res.evaluatedCount} قواعد — لم يتجاوز أي زوج الحد المستهدف بعد.`
            : `Checked ${res.evaluatedCount} active rules — no thresholds crossed right now.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to evaluate FX alerts");
    } finally {
      setEvaluating(false);
    }
  };

  const describeCondition = (a: FxAlertItem): string => {
    switch (a.alertType) {
      case "TARGET_ABOVE":
        return `Rate ≥ ${a.thresholdValue.toFixed(4)}`;
      case "TARGET_BELOW":
        return `Rate ≤ ${a.thresholdValue.toFixed(4)}`;
      case "VOLATILITY_SPIKE_PCT":
        return isArabic
          ? `تقلب 24س ≥ ${a.thresholdValue}%`
          : `24h Move ≥ ${a.thresholdValue}%`;
      case "EXPOSURE_THRESHOLD":
        return isArabic
          ? `تعرض ${a.targetCurrency} ≥ ${a.thresholdValue.toLocaleString()}`
          : `${a.targetCurrency} Open AR ≥ ${a.thresholdValue.toLocaleString()}`;
      default:
        return `${a.alertType} ${a.thresholdValue}`;
    }
  };

  return (
    <div className="afab-card p-6 flex flex-col justify-between transition-all duration-200 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800/60">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="afab-card-title">
                {isArabic
                  ? "تنبيهات الصرف والتقلبات والمخاطر"
                  : "Smart FX Rate, Volatility & Exposure Alerts"}
              </h3>
              <span className="afab-badge afab-badge-primary">
                {isArabic ? "متزامنة + بريد" : "Cloud Synced"}
              </span>
            </div>
            <p className="afab-card-subtitle text-xs mt-0.5">
              {isArabic
                ? "قواعد محفوظة في قاعدة البيانات لإشعارك داخل التطبيق وعبر البريد الإلكتروني"
                : "Server-persisted rules monitoring target rates, 24h volatility spikes & open FX exposure"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleEvaluateNow}
            disabled={evaluating || alerts.length === 0}
            className="afab-btn-secondary text-xs"
          >
            {evaluating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5 text-amber-500" />
            )}
            <span>{isArabic ? "فحص القواعد الآن" : "Evaluate Now"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="afab-btn-soft"
          >
            <Plus className="h-4 w-4" />
            <span>
              {showAddForm
                ? isArabic
                  ? "إلغاء"
                  : "Cancel"
                : isArabic
                ? "تنبيه جديد"
                : "New Alert"}
            </span>
          </button>
        </div>
      </div>

      {/* Add Alert Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="afab-inset p-4 space-y-3 animate-in fade-in"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="afab-label">
                {isArabic ? "زوج العملات / العملة" : "Pair / Currency"}
              </label>
              <select
                value={selectedPairSymbol}
                onChange={(e) => setSelectedPairSymbol(e.target.value)}
                className="afab-select w-full font-bold text-xs"
              >
                {pairs.map((p) => (
                  <option key={p.symbol} value={p.symbol}>
                    {p.symbol} ({p.rate.toFixed(4)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="afab-label">
                {isArabic ? "نوع التنبيه" : "Trigger Type"}
              </label>
              <select
                value={alertType}
                onChange={(e) => setAlertType(e.target.value as FxAlertType)}
                className="afab-select w-full font-bold text-xs"
              >
                <option value="TARGET_ABOVE">
                  {isArabic ? "ارتفاع السعر فوق" : "Spot Rate ≥ Target"}
                </option>
                <option value="TARGET_BELOW">
                  {isArabic ? "انخفاض السعر تحت" : "Spot Rate ≤ Target"}
                </option>
                <option value="VOLATILITY_SPIKE_PCT">
                  {isArabic ? "تقلب يومي (%)" : "24h Volatility Spike (%)"}
                </option>
                <option value="EXPOSURE_THRESHOLD">
                  {isArabic ? "حد التعرض المفتوح" : "Open Exposure Threshold"}
                </option>
              </select>
            </div>

            <div>
              <label className="afab-label">
                {alertType === "VOLATILITY_SPIKE_PCT"
                  ? isArabic
                    ? "نسبة التغير (%)"
                    : "Move Threshold (%)"
                  : alertType === "EXPOSURE_THRESHOLD"
                  ? isArabic
                    ? `الحد بـ (${baseCurrency})`
                    : `Limit (${baseCurrency})`
                  : isArabic
                  ? "السعر المستهدف"
                  : "Target Rate"}
              </label>
              <input
                type="number"
                step="any"
                required
                value={thresholdInput}
                onChange={(e) => setThresholdInput(e.target.value)}
                placeholder={
                  alertType === "VOLATILITY_SPIKE_PCT"
                    ? "e.g. 1.5"
                    : alertType === "EXPOSURE_THRESHOLD"
                    ? "e.g. 5000"
                    : "e.g. 1.15"
                }
                className="afab-input font-mono font-bold text-xs"
              />
            </div>

            <div>
              <label className="afab-label">
                {isArabic ? "ملاحظة (اختياري)" : "Note (Optional)"}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isArabic ? "مثال: تسديد فاتورة مورد" : "e.g. Hedge Q4 EUR invoice"}
                className="afab-input text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--primary)]"
              />
              <Mail className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>
                {isArabic
                  ? "إرسال تنبيه عبر البريد الإلكتروني أيضاً (مع فترة تهدئة 12 ساعة)"
                  : "Also dispatch bilingual email alert (12h anti-spam cooldown)"}
              </span>
            </label>

            <button
              type="submit"
              disabled={saving}
              className="afab-btn-primary text-xs"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isArabic ? "حفظ القاعدة" : "Save Rule"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Alerts List */}
      <div className="divide-y divide-gray-100 dark:divide-gray-800/40">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-xs text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin me-2" />
            <span>{isArabic ? "جاري تحميل التنبيهات..." : "Loading synced FX alerts..."}</span>
          </div>
        ) : alerts.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={
              isArabic
                ? "لا توجد تنبيهات صرف محفوظة بعد. أضف قاعدة مراقبة للسعر أو التقلب."
                : "No cloud-synced FX alert rules yet. Add a target rate or volatility threshold."
            }
            className="py-8"
          />
        ) : (
          alerts.map((a) => (
            <div
              key={a.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-3 rounded-xl hover:bg-gray-50/80 dark:hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={a.active}
                  onChange={() => handleToggle(a)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 dark:border-gray-700 accent-[var(--primary)]"
                />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-gray-900 dark:text-white font-mono">
                      {a.pairSymbol}
                    </span>
                    <span className="afab-badge afab-badge-neutral font-mono">
                      {describeCondition(a)}
                    </span>
                    {a.notifyEmail && (
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--primary)] bg-[var(--primary)]/10 px-1.5 py-0.5 rounded"
                        title="Email alerts enabled"
                      >
                        <Mail className="h-2.5 w-2.5" />
                        <span>Email</span>
                      </span>
                    )}
                    {a.lastTriggeredAt && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>
                          {isArabic ? "تم التفعيل:" : "Triggered:"}{" "}
                          {new Date(a.lastTriggeredAt).toLocaleDateString()}
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-gray-500 dark:text-gray-400 mt-1">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Activity className="h-3 w-3 text-emerald-500" />
                      {isArabic ? "القيمة الحالية:" : "Observed:"}{" "}
                      {a.currentObservedValue.toFixed(4)}
                    </span>
                    {a.notes && <span className="truncate max-w-xs">• {a.notes}</span>}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <span
                  className={`afab-badge ${
                    a.active ? "afab-badge-success" : "afab-badge-neutral"
                  }`}
                >
                  {a.active
                    ? isArabic
                      ? "نشط"
                      : "Active"
                    : isArabic
                    ? "متوقف"
                    : "Paused"}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(a.id)}
                  className="afab-icon-btn hover:text-red-600 dark:hover:text-red-400"
                  title={isArabic ? "حذف التنبيه" : "Delete alert"}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
