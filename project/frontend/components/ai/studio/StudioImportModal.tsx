"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { AiService } from "@/lib/api/ai";
import {
  DecisionStudioApi,
  type ImportPreviewMapping,
} from "@/lib/api/decision-studio";
import { toast } from "sonner";

interface StudioImportModalProps {
  open: boolean;
  studioId: string;
  baseCurrency: string;
  isArabic: boolean;
  onClose: () => void;
  onConfirmAttachmentIntoNode: (
    attachmentId: string,
    filename: string,
    monthlyFallbackAmount: number
  ) => void;
}

export function StudioImportModal({
  open,
  studioId,
  baseCurrency,
  isArabic,
  onClose,
  onConfirmAttachmentIntoNode,
}: StudioImportModalProps) {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewMapping | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const staged = await AiService.stageAttachment(file);
      const mapPreview = await DecisionStudioApi.mapImportPreview(
        studioId,
        {
          attachmentId: staged.id,
          targetCurrency: baseCurrency,
        },
        isArabic ? "ar" : "en"
      );
      setPreview(mapPreview);
      setMapping(mapPreview.suggestedColumnMapping || {});
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to parse import file"
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRevalidateMapping = async () => {
    if (!preview) return;
    setUploading(true);
    try {
      const refreshed = await DecisionStudioApi.mapImportPreview(
        studioId,
        {
          attachmentId: preview.attachmentId,
          targetCurrency: baseCurrency,
          confirmedColumnMapping: mapping,
        },
        isArabic ? "ar" : "en"
      );
      setPreview(refreshed);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Mapping validation failed"
      );
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmImport = () => {
    if (!preview) return;
    const netTotal =
      (preview.mappedSummary.totalInflow || 0) -
      (preview.mappedSummary.totalOutflow || 0);
    onConfirmAttachmentIntoNode(
      preview.attachmentId,
      preview.filename,
      Math.max(0, netTotal)
    );
    toast.success(
      isArabic
        ? "تم ربط لقطة الملف بالعقدة دون تعديل السجل الحي"
        : "Imported snapshot linked to node (live ledger unchanged)"
    );
    onClose();
  };

  return (
    <div
      dir={isArabic ? "rtl" : "ltr"}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0f172a] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-200 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-gray-900 dark:text-white">
            <FileSpreadsheet className="h-4 w-4 text-[var(--primary)]" />
            <span>
              {isArabic
                ? "استيراد ملف مالي إلى منطقة النمذجة (CSV / XLSX / PDF)"
                : "Studio Safe Document Import Wizard (CSV / XLSX / PDF)"}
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

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <label className="block border-2 border-dashed border-gray-300 dark:border-white/15 rounded-2xl p-6 text-center cursor-pointer hover:border-[var(--primary)] transition-colors">
            <input
              type="file"
              accept=".csv,.xlsx,.pdf,.txt"
              onChange={handleFileChange}
              className="hidden"
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 text-xs text-gray-500">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
                <span>{isArabic ? "جاري فحص الملف واستخراج الأعمدة..." : "Staging & extracting columns..."}</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                <Upload className="h-6 w-6 text-[var(--primary)]" />
                <span className="font-semibold">
                  {isArabic
                    ? "اختر ملف CSV أو XLSX أو PDF للمعاينة والربط"
                    : "Choose a CSV, XLSX or PDF file to preview & map"}
                </span>
                <span className="text-[11px] text-gray-500">
                  {isArabic
                    ? "يتم استيراد البيانات إلى عقدة النمذجة فقط دون كتابة أي قيود في الدفتر الحي."
                    : "Imported values remain scoped strictly inside this scenario studio snapshot."}
                </span>
              </div>
            )}
          </label>

          {preview && (
            <div className="space-y-4">
              <div
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                  preview.truncatedOrScannedWarning
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    : "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">{preview.filename}</div>
                  <div>{preview.extractionNotice}</div>
                </div>
              </div>

              {/* Column mapping selector */}
              {preview.detectedColumns.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {["date", "amount", "currency", "category"].map((field) => (
                    <div key={field} className="space-y-1">
                      <label className="text-[11px] font-bold uppercase text-gray-500">
                        {field}
                      </label>
                      <select
                        value={mapping[field] || ""}
                        onChange={(e) =>
                          setMapping((prev) => ({
                            ...prev,
                            [field]: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0f172a] text-gray-900 dark:text-slate-100 dark:[color-scheme:dark] px-2.5 py-1.5 text-xs"
                      >
                        <option value="" className="bg-white text-gray-900 dark:bg-[#0f172a] dark:text-slate-100">--</option>
                        {preview.detectedColumns.map((c) => (
                          <option
                            key={c}
                            value={c}
                            className="bg-white text-gray-900 dark:bg-[#0f172a] dark:text-slate-100"
                          >
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-xs bg-gray-50 dark:bg-slate-900 rounded-xl p-3">
                <span>
                  {isArabic ? "الصفوف الصالحة:" : "Valid rows:"}{" "}
                  <strong>{preview.mappedSummary.validRowCount}</strong> |{" "}
                  {isArabic ? "المتخطاة:" : "Skipped:"}{" "}
                  <strong>{preview.mappedSummary.skippedRowCount}</strong>
                </span>
                <button
                  type="button"
                  onClick={handleRevalidateMapping}
                  className="text-[var(--primary)] font-semibold hover:underline"
                >
                  {isArabic ? "إعادة حساب الربط" : "Recalculate mapping"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-gray-200 dark:border-white/10 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-semibold"
          >
            {isArabic ? "إلغاء" : "Cancel"}
          </button>
          <button
            type="button"
            disabled={!preview}
            onClick={handleConfirmImport}
            className="px-4 py-1.5 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold disabled:opacity-50 flex items-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{isArabic ? "تأكيد استيراد العقدة" : "Confirm Studio Snapshot"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
