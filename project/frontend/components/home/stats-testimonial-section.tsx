"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function StatsTestimonialSection() {
  const tStats = useTranslations("Home.stats");
  const tTestimonial = useTranslations("Home.testimonial");
  const [current, setCurrent] = useState(0);

  const stats = [
    { value: tStats("activeUsersValue"), label: tStats("activeUsers") },
    { value: tStats("satisfactionRateValue"), label: tStats("satisfactionRate") },
    { value: tStats("appRatingValue"), label: tStats("appRating") },
  ];

  return (
    <section className="py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-5 lg:gap-8">

          {/* ═══════════════════════════════════════ */}
          {/* LEFT — Stats Card                      */}
          {/* ═══════════════════════════════════════ */}
          <div className="flex flex-col justify-center rounded-xl border border-border bg-surface p-8 lg:col-span-3 lg:p-10">
            <div className="flex flex-col gap-8">
              <h2 className="font-display font-normal text-2xl sm:text-3xl leading-snug text-foreground">
                {tStats("trustedTitle")}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 md:divide-x md:divide-border rtl:md:divide-x-reverse">
                {stats.map((stat, idx) => (
                  <div key={stat.label} className={idx > 0 ? "sm:ps-6" : ""}>
                    <div className="text-4xl font-semibold tracking-tight text-primary-text lg:text-5xl tabular-nums">
                      {stat.value}
                    </div>
                    <div className="mt-2 text-sm font-medium text-text-secondary">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ═══════════════════════════════════════ */}
          {/* RIGHT — Testimonial Card                */}
          {/* ═══════════════════════════════════════ */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-surface p-8 hover:border-primary/35 transition-colors lg:col-span-2 lg:p-10">
            <div>
              <div className="mb-5">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" className="text-primary-text">
                  <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" fill="currentColor" />
                  <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" fill="currentColor" />
                </svg>
              </div>

              <p className="font-display text-lg sm:text-xl leading-relaxed text-foreground">
                {tTestimonial("quote")}
              </p>
            </div>

            <div className="mt-8 flex items-center justify-between pt-6 border-t border-border">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-subtle border border-border overflow-hidden">
                  <img
                    src="https://i.pravatar.cc/150?u=a042581f4e29026704d"
                    alt="User Avatar"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    {tTestimonial("name")}
                  </div>
                  <div className="text-xs text-text-secondary">
                    {tTestimonial("role")}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous testimonial"
                  className="rounded-lg border border-border bg-transparent p-2 transition-colors hover:bg-surface-subtle hover:border-primary/40 text-text-secondary hover:text-foreground"
                  onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                >
                  <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  aria-label="Next testimonial"
                  className="rounded-lg border border-border bg-transparent p-2 transition-colors hover:bg-surface-subtle hover:border-primary/40 text-text-secondary hover:text-foreground"
                  onClick={() => setCurrent((c) => Math.min(2, c + 1))}
                >
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* Pagination Dots */}
        <div className="mt-6 flex justify-end gap-1.5 pe-4 lg:pe-12">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === current ? "w-5 bg-primary" : "w-1.5 bg-border-strong"
              }`}
            />
          ))}
        </div>

      </div>
    </section>
  );
}
