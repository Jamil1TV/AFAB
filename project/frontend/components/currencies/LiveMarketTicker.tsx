"use client";

import React, { useRef, useState, useMemo, useEffect } from "react";
import { CurrencyPair } from "@/lib/api/currencies";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

interface LiveMarketTickerProps {
  pairs: CurrencyPair[];
  activePairSymbol?: string;
  onSelectPair?: (pair: CurrencyPair) => void;
  isArabic?: boolean;
}

export function LiveMarketTicker({
  pairs,
  activePairSymbol,
  onSelectPair,
  isArabic = false,
}: LiveMarketTickerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isHoverPaused, setIsHoverPaused] = useState<boolean>(false);

  const categories = [
    { key: "ALL", labelEn: "All Pairs", labelAr: "الكل" },
    { key: "MAJORS", labelEn: "Majors", labelAr: "العملات الكبرى" },
    { key: "MENA", labelEn: "MENA / Gulf", labelAr: "الشرق الأوسط والخليج" },
    { key: "ASIA", labelEn: "Asia-Pac", labelAr: "آسيا والمحيط الهادئ" },
  ];

  const filteredPairs = useMemo(() => {
    if (activeCategory === "ALL") return pairs;
    if (activeCategory === "MAJORS") {
      return pairs.filter((p) => ["USD", "EUR", "GBP", "CHF"].includes(p.target) || ["USD", "EUR"].includes(p.base));
    }
    if (activeCategory === "MENA") {
      return pairs.filter((p) => ["QAR", "TND", "AED", "SAR", "KWD", "MAD", "EGP"].includes(p.target) || ["QAR", "TND", "AED"].includes(p.base));
    }
    if (activeCategory === "ASIA") {
      return pairs.filter((p) => ["JPY", "CNY", "AUD", "CAD"].includes(p.target));
    }
    return pairs;
  }, [pairs, activeCategory]);

  // Respect prefers-reduced-motion on client mount
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      Promise.resolve().then(() => setIsPaused(true));
    }
    const handleChange = (e: MediaQueryListEvent) => setIsPaused(e.matches);
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  // Gentle auto-scroll ticker unless paused or hovered/focused
  useEffect(() => {
    if (isPaused || isHoverPaused) return;
    const timer = window.setInterval(() => {
      const el = scrollRef.current;
      if (!el) return;
      if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 4) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        el.scrollBy({ left: isArabic ? -140 : 140, behavior: "smooth" });
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isPaused, isHoverPaused, isArabic]);

  const handleScroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const distance = 280;
    scrollRef.current.scrollBy({
      left: direction === "left" ? -distance : distance,
      behavior: "smooth",
    });
  };

  return (
    <div
      className="w-full rounded-lg border-y border-border bg-surface-subtle px-3 py-2 space-y-2"
      onMouseEnter={() => setIsHoverPaused(true)}
      onMouseLeave={() => setIsHoverPaused(false)}
      onFocus={() => setIsHoverPaused(true)}
      onBlur={() => setIsHoverPaused(false)}
    >
      {/* Category Pills & Navigation Bar */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5">
          {/* Live Indicator */}
          <div className="afab-badge-positive px-2.5 py-1 rounded-md uppercase tracking-wider shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-positive motion-safe:animate-pulse" />
            <span>
              {isArabic ? "مباشر" : "Live FX"}
            </span>
          </div>

          <div className="afab-segmented">
            {categories.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setActiveCategory(c.key)}
                className={`afab-segment px-2.5 py-1 ${
                  activeCategory === c.key ? "afab-segment-active" : ""
                }`}
              >
                {isArabic ? c.labelAr : c.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Ticker Playback & Scroll Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="afab-page-btn h-7 w-7"
            aria-label={isPaused ? (isArabic ? "تشغيل الشريط" : "Play ticker") : (isArabic ? "إيقاف الشريط" : "Pause ticker")}
            title={isPaused ? (isArabic ? "تشغيل الشريط" : "Play ticker") : (isArabic ? "إيقاف الشريط" : "Pause ticker")}
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => handleScroll(isArabic ? "right" : "left")}
            className="afab-page-btn h-7 w-7"
            title="Scroll Left"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll(isArabic ? "left" : "right")}
            className="afab-page-btn h-7 w-7"
            title="Scroll Right"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Scrolling Pairs Strip with ScrollRef */}
      <div 
        ref={scrollRef}
        className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5 scroll-smooth"
      >
        {filteredPairs.map((p) => {
          const isPositive = p.change24h >= 0;
          const isActive = activePairSymbol === p.symbol;

          return (
            <button
              key={p.symbol}
              type="button"
              onClick={() => onSelectPair && onSelectPair(p)}
              className={`flex items-center gap-2.5 px-3 py-1 rounded-md border text-xs font-medium transition-colors duration-150 shrink-0 ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-surface-subtle border-border text-text-secondary hover:border-primary/40 hover:bg-surface"
              }`}
            >
              <span className={`font-mono font-semibold ${isActive ? "text-primary-foreground" : "text-foreground"}`}>
                <bdi dir="ltr">{p.symbol}</bdi>
              </span>

              <span className={`font-mono font-medium tabular-nums ${isActive ? "text-primary-foreground/90" : "text-foreground"}`}>
                <bdi dir="ltr">{p.rate.toFixed(4)}</bdi>
              </span>

              <span
                className={`flex items-center gap-0.5 text-[11px] font-mono font-semibold tabular-nums ${
                  isActive
                    ? "text-primary-foreground"
                    : isPositive
                    ? "text-positive"
                    : "text-negative"
                }`}
              >
                <bdi dir="ltr">
                  {isPositive ? "▲ +" : "▼ "}
                  {p.change24h.toFixed(2)}%
                </bdi>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
