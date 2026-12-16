/**
 * DashboardMockup – A fully coded HTML/CSS dashboard preview matching AFAB v2 ("Ledger").
 */
export function DashboardMockup() {
  return (
    <div className="w-full rounded-2xl overflow-hidden border border-border bg-background text-[10px] leading-tight select-none shadow-[var(--elevation-2)]">
      <div className="flex h-[420px] sm:h-[480px] md:h-[520px]">

        {/* ═══ SIDEBAR ═══ */}
        <div className="w-[116px] sm:w-[136px] shrink-0 bg-sidebar flex flex-col p-3 sm:p-4 border-e border-border relative">
          
          {/* Brand */}
          <div className="flex items-center justify-between mb-6 bg-surface border border-border p-1.5 rounded-lg">
            <div className="flex items-center gap-1.5 overflow-hidden">
              <div className="h-5 w-5 shrink-0 rounded-md overflow-hidden border border-border bg-[#F7F9F8] dark:bg-[#111514] flex items-center justify-center">
                <img src="/assets/afab-mark-light.png" alt="AFAB Logo" className="h-full w-full object-cover dark:hidden" />
                <img src="/assets/afab-mark-dark.png" alt="AFAB Logo Dark" className="h-full w-full object-cover hidden dark:block" />
              </div>
              <div className="flex flex-col overflow-hidden">
                <span className="truncate text-[9px] font-bold text-foreground">Acme Corp</span>
                <span className="truncate text-[6px] font-mono uppercase text-muted-foreground">Ledger</span>
              </div>
            </div>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground shrink-0"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg>
          </div>

          {/* Nav Items */}
          <nav className="flex flex-col gap-0.5 flex-1">
            {/* Active */}
            <div className="relative flex items-center justify-between px-2 py-1.5 rounded-lg bg-primary-soft text-primary-text text-[8px] font-semibold">
              <span className="absolute start-0 top-1 bottom-1 w-[2px] bg-primary rounded-full" />
              <div className="flex items-center gap-1.5">
                <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor"><rect x="1" y="1" width="6" height="6" rx="1.5"/><rect x="9" y="1" width="6" height="6" rx="1.5"/><rect x="1" y="9" width="6" height="6" rx="1.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/></svg>
                Overview
              </div>
            </div>
            {[
              "Transactions",
              "Expenses",
              "Revenue",
              "Invoices",
              "Customers",
              "Reports",
            ].map((label) => (
              <div key={label} className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-muted-foreground text-[8px] font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-border-strong shrink-0" />
                {label}
              </div>
            ))}
            
            <div className="mt-4 mb-1 px-2">
              <h4 className="text-[6px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">Intelligence</h4>
            </div>
            
            <div className="flex items-center justify-between px-2 py-1.5 rounded-lg text-muted-foreground text-[8px] font-medium">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-accent-2 shrink-0" />
                Copilot
              </div>
              <span className="bg-accent-2-soft text-accent-2 border border-accent-2/25 text-[6px] px-1.5 py-0.5 rounded-full font-semibold">AI</span>
            </div>
          </nav>

          {/* Quiet Pro Card */}
          <div className="mt-auto bg-premium-soft border border-premium/30 rounded-xl p-2.5">
            <p className="text-premium font-semibold text-[8px] mb-0.5 uppercase tracking-wider font-mono">AFAB Pro</p>
            <p className="text-text-secondary text-[7px] mb-2 leading-[1.4]">Unlimited statements, Copilot memory, and multi-entity desk.</p>
            <div className="bg-primary text-primary-foreground text-center py-1 rounded-md text-[8px] font-semibold">Upgrade</div>
          </div>
        </div>

        {/* ═══ MAIN CONTENT ═══ */}
        <div className="flex-1 flex flex-col overflow-hidden bg-background">

          {/* Header */}
          <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-border bg-surface">
            <div className="flex-1">
              <div className="relative w-48 hidden sm:block">
                <div className="absolute inset-y-0 start-0 flex items-center ps-2">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                </div>
                <div className="w-full bg-surface-subtle border border-border rounded-lg py-1.5 ps-6 pe-2 text-[8px] text-muted-foreground">Ask AFAB Copilot or jump...</div>
                <div className="absolute inset-y-0 end-0 flex items-center pe-2">
                  <span className="text-[6px] font-mono border border-border rounded px-1 text-muted-foreground">Ctrl K</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1 bg-surface-subtle border border-border rounded-lg px-2 py-1 text-[8px] text-text-secondary">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                This Month
              </div>
              <div className="flex items-center justify-center w-6 h-6 rounded-lg border border-border bg-surface-subtle relative">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted-foreground"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
                <div className="absolute top-1 end-1 w-1.5 h-1.5 bg-primary rounded-full" />
              </div>
              <div className="bg-primary text-primary-foreground rounded-lg px-2.5 py-1.5 flex items-center gap-1 text-[8px] font-semibold">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
                Record
              </div>
            </div>
          </div>

          <div className="px-4 sm:px-5 pt-4 pb-2">
            <h2 className="text-foreground font-semibold text-[14px] sm:text-[17px] tracking-tight">Financial Overview</h2>
            <p className="text-muted-foreground text-[9px] mt-0.5">Live institutional summary across operating accounts.</p>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-4 gap-2 px-4 sm:px-5 pb-2">
            {[
              { label: "Total Revenue", value: "$24,850.00", change: "+12.5%", isPos: true },
              { label: "Total Expenses", value: "$9,420.00", change: "-8.4%", isPos: false },
              { label: "Net Profit", value: "$15,430.00", change: "+33.4%", isPos: true },
              { label: "Cash Flow", value: "$8,750.00", change: "+16.7%", isPos: true },
            ].map((stat) => (
              <div key={stat.label} className="bg-surface rounded-xl p-3 border border-border">
                <p className="text-muted-foreground text-[8px] font-medium mb-2">{stat.label}</p>
                <p className="text-foreground font-semibold text-[12px] sm:text-[14px] tracking-tight tabular-nums">{stat.value}</p>
                <div className="flex items-center gap-1 mt-1">
                  <span className={`text-[7px] font-mono font-semibold px-1 py-0.5 rounded-sm tabular-nums ${stat.isPos ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative"}`}>{stat.change}</span>
                  <span className="text-muted-foreground text-[7px]">vs prior</span>
                </div>
              </div>
            ))}
          </div>

          {/* Chart + AI Insights Row */}
          <div className="grid grid-cols-[1fr_180px] sm:grid-cols-[1fr_220px] gap-2 px-4 sm:px-5 pb-3 flex-1 min-h-0">
            {/* Revenue Chart */}
            <div className="bg-surface rounded-xl p-4 border border-border flex flex-col relative overflow-hidden">
              <div className="flex items-center justify-between mb-3 z-10">
                <div>
                  <h3 className="text-foreground font-semibold text-[11px]">Revenue &amp; Expenses</h3>
                  <p className="text-muted-foreground text-[8px]">7-day operating cash trajectory</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-chart-1" /><span className="text-[7px] text-muted-foreground">Revenue</span></div>
                  <div className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-chart-2" /><span className="text-[7px] text-muted-foreground">Expenses</span></div>
                </div>
              </div>

              {/* Clean SVG Chart (Solid tokens, zero linearGradient) */}
              <div className="flex-1 min-h-0 relative z-0">
                <svg viewBox="0 0 300 100" className="w-full h-full" preserveAspectRatio="none">
                  {[0, 25, 50, 75, 100].map((y) => (
                    <line key={y} x1="0" y1={y} x2="300" y2={y} stroke="var(--border)" strokeWidth="0.6" />
                  ))}
                  {/* Expense Line (Petrol) */}
                  <path d="M0,80 Q40,90 80,75 T160,70 T240,75 T300,65" fill="none" stroke="var(--chart-2)" strokeWidth="2" strokeLinecap="round" />
                  {/* Revenue Line (Forest) */}
                  <path d="M0,60 Q40,65 80,40 T160,15 T240,40 T300,30" fill="none" stroke="var(--chart-1)" strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              </div>
            </div>

            {/* Copilot Brief Card */}
            <div className="rounded-xl border border-accent-2/30 bg-surface p-3.5 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <div className="h-5 w-5 rounded-md bg-accent-2-soft text-accent-2 flex items-center justify-center font-mono text-[8px] font-bold">
                    AI
                  </div>
                  <h3 className="text-foreground font-semibold text-[10px]">Copilot Brief</h3>
                </div>
                <span className="bg-accent-2-soft text-accent-2 border border-accent-2/25 text-[7px] px-1.5 py-0.5 rounded-full font-semibold">Live</span>
              </div>

              <div className="space-y-2">
                <div className="bg-surface-subtle p-2 rounded-lg border border-border">
                  <p className="text-foreground font-semibold text-[8px]">Acquisition Spend +42%</p>
                  <p className="text-muted-foreground text-[7px] mt-0.5 leading-relaxed">Paid channel spend rose vs 30-day baseline; margin stays 62%.</p>
                </div>
                <div className="bg-surface-subtle p-2 rounded-lg border border-border">
                  <p className="text-foreground font-semibold text-[8px]">Dormant SaaS Seats</p>
                  <p className="text-muted-foreground text-[7px] mt-0.5 leading-relaxed">3 vendor renewals unused 60+ days — $340/mo recoverable.</p>
                </div>
              </div>

              <div className="mt-3">
                <div className="bg-foreground text-background text-center py-1.5 rounded-lg text-[8px] font-semibold flex items-center justify-center gap-1">
                  Open Copilot Desk
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
