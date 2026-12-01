"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  X,
} from "lucide-react";
import {
  DecisionStudioApi,
  type StudioShare,
} from "@/lib/api/decision-studio";
import { toast } from "sonner";

interface StudioShareModalProps {
  open: boolean;
  studioId: string;
  studioName: string;
  runId?: string;
  isArabic: boolean;
  onClose: () => void;
  onExportPng: () => void;
}

export function StudioShareModal({
  open,
  studioId,
  studioName,
  runId,
  isArabic,
  onClose,
  onExportPng,
}: StudioShareModalProps) {
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);
  const [creatingShare, setCreatingShare] = useState(false);
  const [expiresHours, setExpiresHours] = useState(48);
  const [shareResult, setShareResult] = useState<StudioShare | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const triggerBackendExport = async (fmt: "CSV" | "XLSX" | "PDF") => {
    setExportingFmt(fmt);
    try {
      const { blob, filename } = await DecisionStudioApi.exportRun(
        studioId,
        fmt,
        runId
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success(
        isArabic ? `تم تصدير ${fmt}` : `Exported ${filename}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isArabic
          ? "شغّل المحاكاة أولاً قبل التصدير"
          : "Run a simulation first before exporting."
      );
    } finally {
      setExportingFmt(null);
    }
  };

  const handleCreateShare = async () => {
    setCreatingShare(true);
    try {
      const s = await DecisionStudioApi.createShare(studioId, {
        runId,
        title: `${studioName} — Read-Only Snapshot`,
        expiresInHours: expiresHours,
      });
      setShareResult(s);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create share snapshot"
      );
    } finally {
      setCreatingShare(false);
    }
  };

  const handleCopyToken = async () => {
    if (!shareResult) return;
    await navigator.clipboard.writeText(shareResult.shareToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      dir={isArabic ? "rtl" : "ltr"}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0f172a] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-gray-900 dark:text-white">
            <Download className="h-4 w-4 text-[var(--primary)]" />
            <span>
              {isArabic
                ? "تصدير التقارير ومشاركة اللقطة"
                : "Export Reports & Authenticated Share Snapshot"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* File Exports */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-gray-700 dark:text-gray-300">
              {isArabic ? "تصدير نتائج المحاكاة والمخطط" : "Download Simulation Outputs"}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={Boolean(exportingFmt)}
                onClick={() => triggerBackendExport("CSV")}
                className="p-2.5 rounded-xl border border-gray-200 dark:border-white/10 hover:border-[var(--primary)] text-xs font-semibold flex flex-col items-center gap-1.5"
              >
                {exportingFmt === "CSV" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4 text-emerald-500" />
                )}
                <span>CSV</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exportingFmt)}
                onClick={() => triggerBackendExport("XLSX")}
                className="p-2.5 rounded-xl border border-gray-200 dark:border-white/10 hover:border-[var(--primary)] text-xs font-semibold flex flex-col items-center gap-1.5"
              >
                {exportingFmt === "XLSX" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4 text-indigo-500" />
                )}
                <span>XLSX</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exportingFmt)}
                onClick={() => triggerBackendExport("PDF")}
                className="p-2.5 rounded-xl border border-gray-200 dark:border-white/10 hover:border-[var(--primary)] text-xs font-semibold flex flex-col items-center gap-1.5"
              >
                {exportingFmt === "PDF" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4 text-rose-500" />
                )}
                <span>OpenPDF</span>
              </button>
              <button
                type="button"
                onClick={onExportPng}
                className="p-2.5 rounded-xl border border-gray-200 dark:border-white/10 hover:border-[var(--primary)] text-xs font-semibold flex flex-col items-center gap-1.5"
              >
                <ImageIcon className="h-4 w-4 text-amber-500" />
                <span>{isArabic ? "صورة المخطط" : "Graph PNG"}</span>
              </button>
            </div>
          </div>

          {/* Expiring Authenticated Share Snapshot */}
          <div className="space-y-3 border-t border-gray-200 dark:border-white/10 pt-4">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200">
              <Link2 className="h-4 w-4 text-[var(--primary)]" />
              <span>
                {isArabic
                  ? "لقطة مشاركة للقراءة فقط (بصلاحية مؤقتة)"
                  : "Authenticated Expiring Read-Only Snapshot"}
              </span>
            </div>
            <p className="text-[11px] text-gray-500">
              {isArabic
                ? "يحصل أعضاء العمل المصرح لهم على لقطة مجمّعة مؤمنة برمز ينتهي تلقائياً، دون كشف المعاملات الخام."
                : "Requires AFAB workspace authentication and expires automatically. Never exposes raw ledger transactions."}
            </p>

            <div className="flex items-center gap-2">
              <select
                value={expiresHours}
                onChange={(e) => setExpiresHours(Number(e.target.value))}
                className="rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0f172a] text-gray-900 dark:text-slate-100 dark:[color-scheme:dark] px-3 py-1.5 text-xs"
              >
                <option value={12} className="bg-white text-gray-900 dark:bg-[#0f172a] dark:text-slate-100">12h</option>
                <option value={24} className="bg-white text-gray-900 dark:bg-[#0f172a] dark:text-slate-100">24h</option>
                <option value={48} className="bg-white text-gray-900 dark:bg-[#0f172a] dark:text-slate-100">48h</option>
                <option value={168} className="bg-white text-gray-900 dark:bg-[#0f172a] dark:text-slate-100">7d</option>
              </select>
              <button
                type="button"
                disabled={creatingShare}
                onClick={handleCreateShare}
                className="flex-1 py-1.5 px-3 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold hover:opacity-90 flex items-center justify-center gap-1.5"
              >
                {creatingShare && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {isArabic ? "إنشاء رمز اللقطة الآمن" : "Generate Expiring Snapshot Token"}
                </span>
              </button>
            </div>

            {shareResult && (
              <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 space-y-1.5">
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  {isArabic ? "تنتهي الصلاحية:" : "Expires at:"}{" "}
                  {new Date(shareResult.expiresAt).toLocaleString()}
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 bg-white dark:bg-slate-950 px-2.5 py-1 rounded-lg text-[11px] font-mono truncate">
                    {shareResult.shareToken}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyToken}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? (isArabic ? "نسخ" : "Copied") : (isArabic ? "نسخ" : "Copy")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
