"use client";

import { BarChart2, FileText, ShieldCheck } from "lucide-react";
import { useLocale } from "next-intl";

export function AuthHeroGraphic() {
  const locale = useLocale();
  const isArabic = locale === "ar";

  const securityHighlights = isArabic
    ? [
        { icon: ShieldCheck, label: "تشفير مالي متكامل وعزل بيانات المؤسسات" },
        { icon: BarChart2, label: "تقارير تدفق نقدي وربحية محدثة لحظياً" },
        { icon: FileText, label: "سجلات تدقيق معتمدة وفواتير PDF فورية" },
      ]
    : [
        { icon: ShieldCheck, label: "Multi-entity ledger isolation & encryption" },
        { icon: BarChart2, label: "Real-time P&L, cash runway & FX attribution" },
        { icon: FileText, label: "Audit-ready financial exports & wet signatures" },
      ];

  return (
    <div className="w-full max-w-[390px] space-y-4">
      {/* Institutional Statement Card */}
      <div className="rounded-xl border border-[#FAF9F6]/15 bg-[#FAF9F6]/[0.06] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#FAF9F6]/65">
            {isArabic ? "سجل AFAB · ملخص الربع الرابع" : "AFAB LEDGER · Q4 SUMMARY"}
          </span>
          <span className="rounded-full border border-[#A7E3C1]/25 bg-[#2F7351]/35 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#A7E3C1]">
            {isArabic ? "موثق" : "VERIFIED"}
          </span>
        </div>

        {/* 2-Column Hairline KPI Strip */}
        <div className="grid grid-cols-2 gap-4 divide-x divide-white/10 rtl:divide-x-reverse">
          <div>
            <p className="text-[11px] font-medium text-[#FAF9F6]/65">
              {isArabic ? "الإيرادات" : "Revenue"}
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <bdi dir="ltr" className="text-xl font-semibold text-[#FAF9F6] tabular-nums">
                $24,850
              </bdi>
              <bdi dir="ltr" className="font-mono text-[11px] text-[#A7E3C1] tabular-nums">
                +12.5%
              </bdi>
            </div>
          </div>

          <div className="ps-4">
            <p className="text-[11px] font-medium text-[#FAF9F6]/65">
              {isArabic ? "صافي الربح" : "Net Profit"}
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <bdi dir="ltr" className="text-xl font-semibold text-[#FAF9F6] tabular-nums">
                $15,430
              </bdi>
              <bdi dir="ltr" className="font-mono text-[11px] text-[#A7E3C1] tabular-nums">
                +33.4%
              </bdi>
            </div>
          </div>
        </div>

        {/* Minimal Static Trajectory Sparkline */}
        <div className="pt-2">
          <svg viewBox="0 0 280 48" className="w-full h-11 overflow-visible">
            <line x1="0" y1="40" x2="280" y2="40" stroke="rgba(250,249,246,0.12)" strokeWidth="1" />
            <line x1="0" y1="20" x2="280" y2="20" stroke="rgba(250,249,246,0.08)" strokeDasharray="3 3" strokeWidth="1" />
            <path
              d="M 0,38 C 35,36 60,18 95,24 C 130,30 165,10 205,16 C 235,20 255,6 280,8"
              fill="none"
              stroke="#A7E3C1"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="95" cy="24" r="3" fill="#FAF9F6" />
            <circle cx="205" cy="16" r="3" fill="#FAF9F6" />
            <circle cx="280" cy="8" r="3.5" fill="#D9B464" />
          </svg>
        </div>
      </div>

      {/* 3 Security / Trust Highlights */}
      <div className="space-y-2.5 px-1">
        {securityHighlights.map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="flex items-center gap-2.5 text-xs text-[#FAF9F6]/80">
              <Icon className="h-3.5 w-3.5 shrink-0 text-[#D9B464]" />
              <span>{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
