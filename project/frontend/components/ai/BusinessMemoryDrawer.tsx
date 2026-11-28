"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Brain,
  Check,
  Download,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { AiService, BusinessMemoryItem } from "@/lib/api/ai";
import { toast } from "sonner";

interface BusinessMemoryDrawerProps {
  open: boolean;
  onClose: () => void;
  memories: BusinessMemoryItem[];
  onRefresh: () => Promise<void>;
}

const MEMORY_TYPES: BusinessMemoryItem["memoryType"][] = [
  "BUSINESS_PROFILE",
  "SUPPLIER_PATTERN",
  "CATEGORIZATION_PREFERENCE",
  "TRANSACTION_CONTEXT",
  "DECISION_HISTORY",
  "OPERATIONAL_CONSTRAINT",
];

type FilterTab = "ALL" | "PROPOSED" | "APPROVED";

export function BusinessMemoryDrawer({
  open,
  onClose,
  memories,
  onRefresh,
}: BusinessMemoryDrawerProps) {
  const t = useTranslations("AI.memory");
  const isAr = useLocale() === "ar";
  const [filterTab, setFilterTab] = useState<FilterTab>("ALL");
  const [memoryType, setMemoryType] = useState<BusinessMemoryItem["memoryType"]>("BUSINESS_PROFILE");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Inline editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editType, setEditType] = useState<BusinessMemoryItem["memoryType"]>("BUSINESS_PROFILE");
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editExpiresAt, setEditExpiresAt] = useState("");

  const proposedCount = useMemo(
    () => memories.filter((m) => m.status === "PROPOSED").length,
    [memories]
  );

  const visibleMemories = useMemo(() => {
    if (filterTab === "ALL") return memories;
    return memories.filter((m) => m.status === filterTab);
  }, [memories, filterTab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || saving) return;
    setSaving(true);
    try {
      await AiService.createMemory({
        memoryType,
        title: title.trim(),
        content: content.trim(),
        status: "APPROVED",
        expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59Z`).toISOString() : null,
      });
      setTitle("");
      setContent("");
      setExpiresAt("");
      await onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save memory");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (mem: BusinessMemoryItem) => {
    setEditingId(mem.id);
    setEditType(mem.memoryType);
    setEditTitle(mem.title);
    setEditContent(mem.content);
    setEditExpiresAt(mem.expiresAt ? mem.expiresAt.slice(0, 10) : "");
  };

  const handleSaveEdit = async (id: string) => {
    if (!editTitle.trim() || !editContent.trim() || busyId) return;
    setBusyId(id);
    try {
      await AiService.updateMemory(id, {
        memoryType: editType,
        title: editTitle.trim(),
        content: editContent.trim(),
        expiresAt: editExpiresAt ? new Date(`${editExpiresAt}T23:59:59Z`).toISOString() : null,
      });
      setEditingId(null);
      await onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update memory");
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (id: string) => {
    setBusyId(id);
    try {
      await AiService.updateMemory(id, { status: "APPROVED" });
      await onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to approve memory");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await AiService.deleteMemory(id);
      if (editingId === id) setEditingId(null);
      await onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete memory");
    } finally {
      setBusyId(null);
    }
  };

  const handleExportJson = () => {
    const payload = memories.map((m) => ({
      id: m.id,
      memoryType: m.memoryType,
      title: m.title,
      content: m.content,
      status: m.status,
      sourceType: m.sourceType,
      hasVector: m.hasVector,
      expiresAt: m.expiresAt,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `afab-business-memory-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const slideOffset = isAr ? -440 : 440;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="memory-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
        >
          <motion.div
            key="memory-drawer-panel"
            initial={{ x: slideOffset }}
            animate={{ x: 0 }}
            exit={{ x: slideOffset }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-full w-full max-w-lg flex-col bg-[var(--card)] border-s border-[var(--border)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--primary)]/15 to-[#10b981]/10 text-[var(--primary)] border border-[var(--primary)]/25">
                  <Brain className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900 dark:text-white">{t("title")}</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                    {t("subtitle")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {memories.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-[11px] font-semibold text-gray-600 dark:text-gray-300 hover:border-[var(--primary)]/45 hover:text-[var(--primary)] transition-colors"
                    title={t("exportJson")}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t("exportJson")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-[var(--border)] flex items-center gap-1.5">
              {(["ALL", "PROPOSED", "APPROVED"] as FilterTab[]).map((tab) => {
                const isActive = filterTab === tab;
                const label =
                  tab === "ALL"
                    ? t("filterAll")
                    : tab === "PROPOSED"
                    ? t("filterProposed")
                    : t("filterApproved");
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilterTab(tab)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]/30"
                        : "text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/[0.04]"
                    }`}
                  >
                    <span>{label}</span>
                    {tab === "PROPOSED" && proposedCount > 0 && (
                      <span className="rounded-full bg-amber-500 text-white px-1.5 py-0.2 text-[10px] font-bold tabular-nums">
                        {proposedCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
              <form
                onSubmit={handleCreate}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-inset)] p-4 space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-gray-900 dark:text-white">
                  <Plus className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>{t("addTitle")}</span>
                </div>

                <div>
                  <label className="afab-label text-[11px]">{t("typeLabel")}</label>
                  <select
                    value={memoryType}
                    onChange={(e) => setMemoryType(e.target.value as BusinessMemoryItem["memoryType"])}
                    className="afab-input text-xs py-2"
                  >
                    {MEMORY_TYPES.map((typeKey) => (
                      <option key={typeKey} value={typeKey}>
                        {t(`types.${typeKey}`)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="afab-label text-[11px]">{t("titleLabel")}</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={t("titlePlaceholder")}
                    required
                    maxLength={160}
                    className="afab-input text-xs py-2"
                  />
                </div>

                <div>
                  <label className="afab-label text-[11px]">{t("contentLabel")}</label>
                  <textarea
                    rows={3}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={t("contentPlaceholder")}
                    required
                    maxLength={2000}
                    className="afab-input text-xs py-2 resize-none"
                  />
                </div>

                <div>
                  <label className="afab-label text-[11px]">{t("expiresLabel")}</label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="afab-input text-xs py-2"
                  />
                </div>

                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="submit"
                  disabled={saving || !title.trim() || !content.trim()}
                  className="afab-btn-primary w-full py-2 text-xs"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>{t("saving")}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{t("saveButton")}</span>
                    </>
                  )}
                </motion.button>
              </form>

              <div className="space-y-3">
                {visibleMemories.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-gray-500 dark:text-gray-400">
                    {t("empty")}
                  </div>
                ) : (
                  visibleMemories.map((mem, idx) => {
                    const isEditing = editingId === mem.id;
                    return (
                      <motion.div
                        key={mem.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, delay: Math.min(idx * 0.03, 0.24) }}
                        className="rounded-2xl border border-[var(--border)] bg-[var(--surface-inset)] p-3.5 space-y-2 hover:border-[var(--primary)]/35 transition-colors"
                      >
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <select
                              value={editType}
                              onChange={(e) =>
                                setEditType(e.target.value as BusinessMemoryItem["memoryType"])
                              }
                              className="afab-input text-xs py-1.5"
                            >
                              {MEMORY_TYPES.map((typeKey) => (
                                <option key={typeKey} value={typeKey}>
                                  {t(`types.${typeKey}`)}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              maxLength={160}
                              className="afab-input text-xs py-1.5"
                            />
                            <textarea
                              rows={3}
                              value={editContent}
                              onChange={(e) => setEditContent(e.target.value)}
                              maxLength={2000}
                              className="afab-input text-xs py-1.5 resize-none"
                            />
                            <input
                              type="date"
                              value={editExpiresAt}
                              onChange={(e) => setEditExpiresAt(e.target.value)}
                              className="afab-input text-xs py-1.5"
                            />
                            <div className="flex items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-[11px] font-semibold text-gray-500 hover:text-gray-800 dark:hover:text-white"
                              >
                                {t("cancelEdit")}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === mem.id || !editTitle.trim() || !editContent.trim()}
                                onClick={() => handleSaveEdit(mem.id)}
                                className="rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50"
                              >
                                {t("updateButton")}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--primary)]/10 text-[var(--primary)]">
                                    {t(`types.${mem.memoryType}`)}
                                  </span>
                                  {mem.status === "PROPOSED" && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                      {t("filterProposed")}
                                    </span>
                                  )}
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                      mem.hasVector
                                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                    }`}
                                  >
                                    {mem.hasVector && (
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    )}
                                    {mem.hasVector ? t("vectorReady") : t("lexicalOnly")}
                                  </span>
                                </div>
                                <h4 className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                  {mem.title}
                                </h4>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {mem.status === "PROPOSED" && (
                                  <button
                                    type="button"
                                    disabled={busyId === mem.id}
                                    onClick={() => handleApprove(mem.id)}
                                    className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                                    title={t("approve")}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyId === mem.id}
                                  onClick={() => startEdit(mem)}
                                  className="rounded-lg p-1.5 text-gray-400 hover:bg-[var(--primary)]/10 hover:text-[var(--primary)]"
                                  title={t("editButton")}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === mem.id}
                                  onClick={() => handleDelete(mem.id)}
                                  className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                                  title={t("delete")}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
                              {mem.content}
                            </p>
                          </>
                        )}
                      </motion.div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
