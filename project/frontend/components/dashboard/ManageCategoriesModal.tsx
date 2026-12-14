"use client";

import { useState } from "react";
import { 
  X, 
  Plus, 
  Trash2, 
  Lock, 
  Tag, 
  DollarSign, 
  Briefcase, 
  TrendingUp, 
  Building, 
  Laptop, 
  Users, 
  Package, 
  Plane, 
  ShoppingBag,
  AlertCircle,
  CheckCircle2
} from "lucide-react";
import { CategoryItem, CategoryService } from "@/lib/api/categories";
import { useTranslations } from "next-intl";

interface ManageCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: CategoryItem[];
  onCategoriesChanged: () => void;
}

const AVAILABLE_COLORS = [
  "#1F5A3F", // Forest
  "#2A6A75", // Petrol
  "var(--primary)", // Active Accent
  "#C2A878", // Sand
  "#A0614A", // Clay
  "#15803D", // Profit Green
  "#B45309", // Amber
  "#6B7280", // Slate
];

const AVAILABLE_ICONS = [
  { name: "Tag", icon: Tag },
  { name: "DollarSign", icon: DollarSign },
  { name: "Briefcase", icon: Briefcase },
  { name: "TrendingUp", icon: TrendingUp },
  { name: "Building", icon: Building },
  { name: "Laptop", icon: Laptop },
  { name: "Users", icon: Users },
  { name: "Package", icon: Package },
  { name: "Plane", icon: Plane },
  { name: "ShoppingBag", icon: ShoppingBag },
];

export function ManageCategoriesModal({
  isOpen,
  onClose,
  categories,
  onCategoriesChanged,
}: ManageCategoriesModalProps) {
  const t = useTranslations("Transactions.categoriesModal");

  const [activeTab, setActiveTab] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(AVAILABLE_COLORS[2]);
  const [newIcon, setNewIcon] = useState(AVAILABLE_ICONS[0].name);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!isOpen) return null;

  const filteredCategories = categories.filter(
    (c) => c.type.toUpperCase() === activeTab.toUpperCase()
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      await CategoryService.createCategory({
        name: newName.trim(),
        type: activeTab,
        color: newColor,
        icon: newIcon,
      });

      setNewName("");
      setIsAdding(false);
      setSuccess(t("createSuccess"));
      onCategoriesChanged();
    } catch (err: unknown) {
      const apiErr = err as { message?: string };
      setError(apiErr.message || "Failed to create category");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (cat: CategoryItem) => {
    if (cat.isSystemDefault) return;
    if (!confirm(t("deleteConfirm"))) return;

    setDeletingId(cat.id);
    setError(null);
    setSuccess(null);

    try {
      await CategoryService.deleteCategory(cat.id);
      setSuccess(t("deleteSuccess"));
      onCategoriesChanged();
    } catch (err: unknown) {
      const apiErr = err as { status?: number; message?: string };
      if (apiErr.status === 409 || apiErr.message?.includes("used by")) {
        setError(t("inUseError"));
      } else {
        setError(apiErr.message || "Failed to delete category");
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="afab-overlay">
      <div
        className="relative flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-[var(--elevation-2)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              {t("title")}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="afab-icon-btn"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="px-6 pt-4 pb-2">
          <div className="afab-segmented grid w-full grid-cols-2 p-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab("EXPENSE");
                setError(null);
                setSuccess(null);
              }}
              className={`afab-segment h-8 justify-center ${
                activeTab === "EXPENSE" ? "afab-segment-active" : ""
              }`}
            >
              {t("expenseTab")}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("INCOME");
                setError(null);
                setSuccess(null);
              }}
              className={`afab-segment h-8 justify-center ${
                activeTab === "INCOME" ? "afab-segment-active text-positive" : ""
              }`}
            >
              {t("incomeTab")}
            </button>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div role="alert" className="mx-6 my-2 flex items-center gap-2 rounded-lg border border-negative/30 bg-negative-soft p-3 text-xs font-medium text-negative">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div role="status" className="mx-6 my-2 flex items-center gap-2 rounded-lg border border-positive/30 bg-positive-soft p-3 text-xs font-medium text-positive">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}

        {/* Body / List */}
        <div className="custom-scrollbar flex-1 space-y-2.5 overflow-y-auto px-6 py-3">
          {/* Add Category Trigger / Form */}
          {!isAdding ? (
            <button
              type="button"
              onClick={() => {
                setIsAdding(true);
                setError(null);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong py-3 text-xs font-semibold text-text-secondary transition-colors hover:border-primary hover:text-primary-text"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t("newCategory")}
            </button>
          ) : (
            <form onSubmit={handleCreate} className="afab-inset space-y-3 border-primary/30 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  {t("newCategory")} ({activeTab})
                </span>
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="afab-icon-btn h-6 w-6"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div>
                <label className="afab-label">
                  {t("nameLabel")} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t("namePlaceholder")}
                  className="afab-input"
                />
              </div>

              {/* Color selector */}
              <div>
                <label className="afab-label">
                  {t("colorLabel")}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {AVAILABLE_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewColor(color)}
                      style={{ backgroundColor: color }}
                      className={`h-6 w-6 rounded-full border border-border-strong transition-transform ${
                        newColor === color ? "scale-115 ring-2 ring-ring ring-offset-2 ring-offset-surface" : "opacity-85 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Icon selector */}
              <div>
                <label className="afab-label">
                  {t("iconLabel")}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {AVAILABLE_ICONS.map((item) => {
                    const IconComp = item.icon;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => setNewIcon(item.name)}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg border text-xs transition-colors ${
                          newIcon === item.name
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border-strong bg-surface text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="afab-btn-secondary h-8"
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="afab-btn-primary h-8"
                >
                  {submitting ? "..." : t("createBtn")}
                </button>
              </div>
            </form>
          )}

          {/* Categories List */}
          {filteredCategories.map((cat) => (
            <div
              key={cat.id}
              className="afab-inset flex items-center justify-between p-3 transition-colors hover:border-border-strong"
            >
              <div className="flex items-center gap-3">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: cat.color || "var(--primary)" }}
                >
                  <Tag className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    {cat.name}
                  </p>
                  <span className="font-mono text-[10.5px] text-muted-foreground">
                    {cat.type}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {cat.isSystemDefault ? (
                  <span className="afab-badge afab-badge-neutral">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    {t("systemDefault")}
                  </span>
                ) : (
                  <>
                    <span className="afab-badge afab-badge-primary">
                      {t("custom")}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(cat)}
                      disabled={deletingId === cat.id}
                      title={t("deleteTooltip")}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-negative transition-colors hover:bg-negative-soft"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-border p-4">
          <button
            type="button"
            onClick={onClose}
            className="afab-btn-primary"
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
}
