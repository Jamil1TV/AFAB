"use client";

import React, { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import type {
  NodeTypeDescriptor,
  StudioNodeCategory,
  StudioTemplateDescriptor,
} from "@/lib/api/decision-studio";
import { STUDIO_CATEGORY_STYLES } from "./studio-theme";

interface StudioLibrarySidebarProps {
  nodes: NodeTypeDescriptor[];
  templates: StudioTemplateDescriptor[];
  isArabic: boolean;
  favorites: string[];
  onToggleFavorite: (type: string) => void;
  onAddNode: (desc: NodeTypeDescriptor) => void;
  onLoadTemplate: (templateKey: string) => void;
}

const CATEGORY_ORDER: StudioNodeCategory[] = [
  "DATA_SOURCE",
  "ASSUMPTION",
  "CALCULATION",
  "SIMULATION",
  "FORMULA",
  "AI",
  "OUTPUT",
];

export function StudioLibrarySidebar({
  nodes,
  templates,
  isArabic,
  favorites,
  onToggleFavorite,
  onAddNode,
  onLoadTemplate,
}: StudioLibrarySidebarProps) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    DATA_SOURCE: true,
    ASSUMPTION: false,
    CALCULATION: false,
    SIMULATION: false,
    FORMULA: false,
    AI: false,
    OUTPUT: false,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return nodes;
    return nodes.filter(
      (n) =>
        n.titleEn.toLowerCase().includes(q) ||
        n.titleAr.toLowerCase().includes(q) ||
        n.descriptionEn.toLowerCase().includes(q) ||
        n.type.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q)
    );
  }, [nodes, search]);

  const favoriteDescriptors = useMemo(
    () => nodes.filter((n) => favorites.includes(n.type)),
    [nodes, favorites]
  );

  const grouped = useMemo(() => {
    const map: Record<string, NodeTypeDescriptor[]> = {};
    for (const cat of CATEGORY_ORDER) map[cat] = [];
    for (const n of filtered) {
      if (!map[n.category]) map[n.category] = [];
      map[n.category].push(n);
    }
    return map;
  }, [filtered]);

  const handleDragStart = (
    e: React.DragEvent,
    desc: NodeTypeDescriptor
  ) => {
    e.dataTransfer.setData("application/afab-studio-node", desc.type);
    e.dataTransfer.effectAllowed = "move";
  };

  return (
    <aside
      data-studio-tour="palette"
      dir={isArabic ? "rtl" : "ltr"}
      aria-label={isArabic ? "مكتبة العقد المالية" : "Financial Node Library"}
      className="w-[214px] xl:w-[236px] shrink-0 border-e border-gray-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#090f1e]/95 backdrop-blur-md flex flex-col h-full overflow-hidden z-20 max-lg:absolute max-lg:inset-y-0 max-lg:start-0 max-lg:shadow-2xl"
    >
      {/* Compact Search Header */}
      <div className="p-2.5 border-b border-gray-200 dark:border-white/[0.08]">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-gray-400 absolute top-2.5 start-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isArabic ? "بحث في العقد..." : "Filter blocks..."
            }
            className="w-full rounded-lg border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.04] ps-8 pe-2.5 py-1.5 text-xs focus:outline-none focus:border-[#E5A93D]/60"
          />
        </div>
      </div>

      {/* Scrollable Compact Palette */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2 pb-4 space-y-3">
        {/* Favorites as Compact Draggable Quick-Add Chips */}
        {!search && favoriteDescriptors.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1">
              <Star className="h-2.5 w-2.5 fill-current" />
              <span>{isArabic ? "إضافة سريعة" : "Quick Add"}</span>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {favoriteDescriptors.map((d) => {
                const st = STUDIO_CATEGORY_STYLES[d.category];
                return (
                  <div
                    key={`fav-${d.type}`}
                    draggable
                    onDragStart={(e) => handleDragStart(e, d)}
                    onClick={() => onAddNode(d)}
                    title={isArabic ? d.descriptionAr : d.descriptionEn}
                    className="group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/20 bg-amber-500/[0.04] hover:border-[#E5A93D]/55 hover:bg-amber-500/10 cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: st.accentHex }}
                      />
                      <span className="text-[11px] font-semibold text-gray-800 dark:text-slate-100 truncate">
                        {isArabic ? d.titleAr : d.titleEn}
                      </span>
                    </div>
                    <Plus className="h-3 w-3 text-[#E5A93D] opacity-80 group-hover:opacity-100 shrink-0" />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Categorized Compact Single-Line Nodes */}
        {CATEGORY_ORDER.map((cat) => {
          const items = grouped[cat] || [];
          if (items.length === 0) return null;
          const style = STUDIO_CATEGORY_STYLES[cat];
          const isOpen = search.trim().length > 0 || expanded[cat];
          return (
            <div key={cat} className="space-y-1">
              <button
                type="button"
                onClick={() =>
                  setExpanded((prev) => ({ ...prev, [cat]: !prev[cat] }))
                }
                className="w-full flex items-center justify-between px-1.5 py-1 rounded-md hover:bg-gray-100 dark:hover:bg-white/[0.04] text-left transition-colors"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: style.accentHex }}
                  />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 truncate">
                    {isArabic ? style.labelAr : style.labelEn}
                  </span>
                </span>
                <span className="flex items-center gap-1 text-[10px] text-gray-400 shrink-0">
                  {items.length}
                  {isOpen ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                </span>
              </button>
              {isOpen && (
                <div className="space-y-1">
                  {items.map((d) => (
                    <NodePaletteRow
                      key={d.type}
                      desc={d}
                      isArabic={isArabic}
                      isFavorite={favorites.includes(d.type)}
                      onToggleFavorite={onToggleFavorite}
                      onAddNode={onAddNode}
                      onDragStart={handleDragStart}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Compact Quick Templates at Bottom */}
        {!search && templates.length > 0 && (
          <div className="pt-2 border-t border-gray-200 dark:border-white/[0.07] space-y-1.5">
            <div className="px-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-1">
              <Sparkles className="h-2.5 w-2.5" />
              <span>{isArabic ? "قوالب فورية" : "Starter Templates"}</span>
            </div>
            <div className="space-y-1">
              {templates.slice(0, 4).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onLoadTemplate(t.key)}
                  title={isArabic ? t.descriptionAr : t.descriptionEn}
                  className="w-full text-start text-[11px] px-2.5 py-1.5 rounded-lg border border-gray-200/80 dark:border-white/[0.08] bg-gray-50/70 dark:bg-white/[0.03] hover:border-[#E5A93D]/60 text-gray-700 dark:text-slate-200 truncate transition-colors"
                >
                  {isArabic ? t.titleAr : t.titleEn}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function NodePaletteRow({
  desc,
  isArabic,
  isFavorite,
  onToggleFavorite,
  onAddNode,
  onDragStart,
}: {
  desc: NodeTypeDescriptor;
  isArabic: boolean;
  isFavorite: boolean;
  onToggleFavorite: (t: string) => void;
  onAddNode: (d: NodeTypeDescriptor) => void;
  onDragStart: (e: React.DragEvent, d: NodeTypeDescriptor) => void;
}) {
  const style = STUDIO_CATEGORY_STYLES[desc.category];
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, desc)}
      title={isArabic ? desc.descriptionAr : desc.descriptionEn}
      className="group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border border-transparent hover:border-gray-200 dark:hover:border-white/10 bg-gray-50/60 dark:bg-white/[0.03] hover:bg-white dark:hover:bg-white/[0.06] cursor-grab active:cursor-grabbing transition-all"
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span
          className="h-2 w-2 rounded-full shrink-0"
          style={{ backgroundColor: style.accentHex }}
        />
        <span className="text-[11px] font-medium text-gray-800 dark:text-slate-200 truncate">
          {isArabic ? desc.titleAr : desc.titleEn}
        </span>
      </div>

      <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={() => onToggleFavorite(desc.type)}
          aria-label="Toggle favorite"
          className={`p-0.5 rounded hover:bg-gray-200/70 dark:hover:bg-white/10 ${
            isFavorite ? "text-amber-500" : "text-gray-400"
          }`}
        >
          <Star className={`h-2.5 w-2.5 ${isFavorite ? "fill-current" : ""}`} />
        </button>
        <button
          type="button"
          onClick={() => onAddNode(desc)}
          aria-label={isArabic ? "إضافة العقدة" : "Add node"}
          className="p-0.5 rounded bg-[#E5A93D]/15 text-[#b77c15] dark:text-[#E5A93D] hover:bg-[#E5A93D] hover:text-slate-950 transition-colors"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
