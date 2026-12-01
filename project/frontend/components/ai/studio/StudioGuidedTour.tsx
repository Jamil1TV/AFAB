"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MousePointerClick,
  Sparkles,
  X,
} from "lucide-react";

export interface StudioTourStep {
  id: string;
  targetKey: string;
  titleEn: string;
  titleAr: string;
  hintEn: string;
  hintAr: string;
  actionEn?: string;
  actionAr?: string;
  placement?: "bottom" | "top" | "left" | "right" | "inside-top";
  onEnter?: () => void;
}

interface StudioGuidedTourProps {
  open: boolean;
  steps: StudioTourStep[];
  isArabic: boolean;
  onClose: () => void;
}

interface MeasuredBox {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
}

const PAD = 6;
const CARD_W = 292;
const EST_CARD_H = 178;

export function StudioGuidedTour({
  open,
  steps,
  isArabic,
  onClose,
}: StudioGuidedTourProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [box, setBox] = useState<MeasuredBox | null>(null);

  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex];

  const handleClose = useCallback(() => {
    setStepIndex(0);
    onClose();
  }, [onClose]);

  const handleNext = useCallback(() => {
    if (safeIndex >= steps.length - 1) {
      handleClose();
    } else {
      setStepIndex((i) => Math.min(steps.length - 1, i + 1));
    }
  }, [safeIndex, steps.length, handleClose]);

  const handleBack = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  // Measure target element asynchronously (satisfies react-hooks/set-state-in-effect)
  useEffect(() => {
    if (!open || !currentStep) return;
    currentStep.onEnter?.();

    let cancelled = false;
    const updateRect = () => {
      if (cancelled) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const el = document.querySelector(
        `[data-studio-tour="${currentStep.targetKey}"]`
      ) as HTMLElement | null;
      if (!el) {
        setBox({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, vw, vh });
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1) {
        setBox({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, vw, vh });
        return;
      }
      setBox({
        top: r.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        vw,
        vh,
      });
    };

    let timerId: ReturnType<typeof setTimeout> | null = null;
    const raf1 = requestAnimationFrame(() => {
      if (!cancelled) {
        timerId = setTimeout(updateRect, 55);
      }
    });

    window.addEventListener("resize", updateRect);
    window.addEventListener("scroll", updateRect, true);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      if (timerId) clearTimeout(timerId);
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, true);
    };
  }, [open, currentStep]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (isArabic) handleBack();
        else handleNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (isArabic) handleNext();
        else handleBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isArabic, handleClose, handleNext, handleBack]);

  if (!open || !currentStep || !box) return null;

  const hasTarget = box.width > 1 && box.height > 1;
  const { vw, vh } = box;

  const spotTop = hasTarget ? Math.max(0, box.top - PAD) : 0;
  const spotLeft = hasTarget ? Math.max(0, box.left - PAD) : 0;
  const spotRight = hasTarget ? Math.min(vw, box.right + PAD) : 0;
  const spotBottom = hasTarget ? Math.min(vh, box.bottom + PAD) : 0;
  const spotW = Math.max(0, spotRight - spotLeft);
  const spotH = Math.max(0, spotBottom - spotTop);

  // Compute smart clamped popover placement around spotlighted element
  const effCardW = Math.min(CARD_W, vw - 24);
  let cardTop = Math.max(16, vh / 2 - EST_CARD_H / 2);
  let cardLeft = Math.max(12, vw / 2 - effCardW / 2);

  if (hasTarget) {
    let place = currentStep.placement || "bottom";
    if (isArabic && place === "right") place = "left";
    else if (isArabic && place === "left") place = "right";

    if (place === "inside-top") {
      cardTop = spotTop + 18;
      cardLeft = spotLeft + spotW / 2 - effCardW / 2;
    } else if (place === "right" && spotRight + 14 + effCardW <= vw - 12) {
      cardTop = spotTop + Math.min(48, spotH * 0.15);
      cardLeft = spotRight + 14;
    } else if (place === "left" && spotLeft - 14 - effCardW >= 12) {
      cardTop = spotTop + Math.min(48, spotH * 0.15);
      cardLeft = spotLeft - 14 - effCardW;
    } else if (place === "top" && spotTop - 14 - EST_CARD_H >= 12) {
      cardTop = spotTop - 14 - EST_CARD_H;
      cardLeft = spotLeft + spotW / 2 - effCardW / 2;
    } else if (spotBottom + 12 + EST_CARD_H <= vh - 12) {
      cardTop = spotBottom + 12;
      cardLeft = spotLeft + spotW / 2 - effCardW / 2;
    } else if (spotTop - 12 - EST_CARD_H >= 12) {
      cardTop = spotTop - 12 - EST_CARD_H;
      cardLeft = spotLeft + spotW / 2 - effCardW / 2;
    } else {
      cardTop = Math.max(12, Math.min(vh - EST_CARD_H - 12, spotBottom + 10));
      cardLeft = Math.max(12, spotLeft);
    }

    cardLeft = Math.max(12, Math.min(vw - effCardW - 12, cardLeft));
    cardTop = Math.max(12, Math.min(vh - EST_CARD_H - 12, cardTop));
  }

  const isLast = safeIndex === steps.length - 1;

  return (
    <div dir={isArabic ? "rtl" : "ltr"} role="dialog" aria-label={isArabic ? "جولة تعليمية" : "Interactive Studio Guide"}>
      {/* 4-Band Spotlight Scrim (cuts an interactive hole directly over target!) */}
      {hasTarget ? (
        <>
          <div
            onClick={handleClose}
            style={{ top: 0, left: 0, right: 0, height: spotTop }}
            className="fixed z-[80] bg-[#04070f]/60 backdrop-blur-[1px] transition-all duration-200"
          />
          <div
            onClick={handleClose}
            style={{ top: spotBottom, left: 0, right: 0, bottom: 0 }}
            className="fixed z-[80] bg-[#04070f]/60 backdrop-blur-[1px] transition-all duration-200"
          />
          <div
            onClick={handleClose}
            style={{ top: spotTop, height: spotH, left: 0, width: spotLeft }}
            className="fixed z-[80] bg-[#04070f]/60 backdrop-blur-[1px] transition-all duration-200"
          />
          <div
            onClick={handleClose}
            style={{ top: spotTop, height: spotH, left: spotRight, right: 0 }}
            className="fixed z-[80] bg-[#04070f]/60 backdrop-blur-[1px] transition-all duration-200"
          />

          {/* Pulsing Gold Highlight Frame Around Target */}
          <div
            style={{
              top: spotTop,
              left: spotLeft,
              width: spotW,
              height: spotH,
            }}
            className="fixed z-[81] pointer-events-none rounded-xl border-2 border-[#E5A93D] shadow-[0_0_28px_rgba(229,169,61,0.5)] transition-all duration-200"
          />
        </>
      ) : (
        <div
          onClick={handleClose}
          className="fixed inset-0 z-[80] bg-[#04070f]/65 backdrop-blur-[1px]"
        />
      )}

      {/* Sleek Floating Coachmark Card */}
      <div
        style={{ top: cardTop, left: cardLeft, width: effCardW }}
        className="fixed z-[82] rounded-2xl border border-[#E5A93D]/45 bg-white/95 dark:bg-[#0d1424]/95 backdrop-blur-xl shadow-[0_18px_48px_rgba(0,0,0,0.55)] p-3.5 space-y-2.5 transition-all duration-200"
      >
        {/* Top Meta + Close */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-[#b77c15] dark:text-[#E5A93D]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isArabic
                ? `خطوة ${safeIndex + 1} من ${steps.length}`
                : `Step ${safeIndex + 1} of ${steps.length}`}
            </span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={isArabic ? "تخطي الجولة" : "Skip guide"}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-gray-400 hover:text-gray-700 dark:hover:text-white"
          >
            <span>{isArabic ? "تخطي" : "Skip"}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Title & Compact Hint */}
        <div className="space-y-1">
          <h4 className="text-[13px] font-bold text-gray-900 dark:text-white leading-snug">
            {isArabic ? currentStep.titleAr : currentStep.titleEn}
          </h4>
          <p className="text-[11.5px] text-gray-600 dark:text-slate-300 leading-relaxed">
            {isArabic ? currentStep.hintAr : currentStep.hintEn}
          </p>
        </div>

        {/* Action Prompt Chip ("Click this...") */}
        {(currentStep.actionEn || currentStep.actionAr) && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E5A93D]/12 border border-[#E5A93D]/30 text-[10.5px] font-semibold text-[#b77c15] dark:text-[#E5A93D]">
            <MousePointerClick className="w-3 h-3 shrink-0" />
            <span>
              {isArabic ? currentStep.actionAr : currentStep.actionEn}
            </span>
          </div>
        )}

        {/* Progress Dots + Next / Back Controls */}
        <div className="pt-1 flex items-center justify-between gap-2 border-t border-gray-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-1">
            {steps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to step ${idx + 1}`}
                onClick={() => setStepIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex
                    ? "w-4 bg-[#E5A93D]"
                    : idx < safeIndex
                    ? "w-1.5 bg-emerald-500"
                    : "w-1.5 bg-gray-300 dark:bg-white/20"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {safeIndex > 0 && (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 dark:border-white/15 text-[11px] font-semibold text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-white/10"
              >
                {isArabic ? (
                  <ArrowRight className="w-3 h-3" />
                ) : (
                  <ArrowLeft className="w-3 h-3" />
                )}
                <span>{isArabic ? "السابق" : "Back"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#E5A93D] hover:bg-[#d89b2d] text-slate-950 text-[11px] font-bold shadow-md transition-colors"
            >
              <span>
                {isLast
                  ? isArabic
                    ? "تم!"
                    : "Got it"
                  : isArabic
                  ? "التالي"
                  : "Next"}
              </span>
              {isLast ? (
                <Check className="w-3 h-3" />
              ) : isArabic ? (
                <ArrowLeft className="w-3 h-3" />
              ) : (
                <ArrowRight className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
