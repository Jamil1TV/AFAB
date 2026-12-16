'use client';

import { RefreshCw, Activity, ArrowRight, Home } from 'lucide-react';
import { useState, useEffect } from 'react';
import { Link } from '@/i18n/routing';
import { ThemeToggle } from '@/components/theme-toggle';
import { LanguageSwitcher } from '@/components/language-switcher';

export default function MaintenancePage() {
    const [progress, setProgress] = useState(65);

    useEffect(() => {
        const timer = setInterval(() => {
            setProgress((prev) => {
                if (prev < 98) {
                    return prev + 0.05;
                }
                return prev;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    return (
        <div className="flex flex-col min-h-screen items-center justify-center p-6 relative overflow-hidden bg-background">
            {/* Header Actions */}
            <div className="absolute top-6 end-6 flex items-center gap-3 z-50">
                <ThemeToggle />
                <LanguageSwitcher />
            </div>

            <main className="relative z-10 w-full max-w-[640px] mx-auto flex flex-col items-center text-center">

                {/* Header Branding */}
                <div className="mb-10 flex flex-col items-center gap-3">
                    <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-border bg-[#F7F9F8] dark:bg-[#111514] overflow-hidden shadow-xs">
                        <img src="/assets/afab-logo-light.png" alt="AFAB Logo" className="h-full w-full object-cover dark:hidden" />
                        <img src="/assets/afab-logo-dark.png" alt="AFAB Logo Dark" className="h-full w-full object-cover hidden dark:block" />
                    </div>
                    <span className="inline-flex items-center rounded-full border border-border bg-surface-subtle px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        503 · SCHEDULED MAINTENANCE
                    </span>
                </div>

                {/* Message */}
                <div className="mb-8 space-y-3">
                    <h1 className="font-display font-normal text-4xl sm:text-5xl text-foreground leading-tight tracking-tight">
                        We&apos;re Under Maintenance
                    </h1>
                    <p className="font-sans text-text-secondary text-base sm:text-lg max-w-xl mx-auto leading-relaxed">
                        We&apos;re performing scheduled maintenance to improve your experience and bring you smarter financial insights. We&apos;ll be back shortly.
                    </p>
                </div>

                {/* Status Card */}
                <div className="max-w-md w-full mx-auto mb-10">
                    <div className="afab-card p-6 flex flex-col items-center gap-2">
                        <span className="font-mono text-[11px] text-primary-text uppercase tracking-[0.12em] font-semibold mb-1">Estimated Time</span>
                        <div className="flex items-center gap-2.5">
                            <Activity className="text-primary-text h-5 w-5" />
                            <span className="font-sans text-2xl sm:text-3xl text-foreground font-semibold tabular-nums">30 – 60 Minutes</span>
                        </div>
                        <div className="w-full h-1.5 bg-surface-subtle border border-border/60 rounded-full mt-5 overflow-hidden">
                            <div
                                className="h-full bg-primary rounded-full transition-all duration-1000 ease-linear"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                    </div>
                </div>

                {/* Actions Cluster */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-10 w-full">
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="afab-btn-primary group px-7 h-11 text-sm w-full sm:w-auto"
                    >
                        <RefreshCw className="h-4 w-4 group-hover:rotate-180 transition-transform duration-500" />
                        <span>Refresh Page</span>
                    </button>
                    <Link
                        href="/"
                        className="afab-btn-secondary group px-7 h-11 text-sm w-full sm:w-auto"
                    >
                        <Home className="h-4 w-4" />
                        <span>Home Page</span>
                    </Link>
                </div>

                {/* Footer Help */}
                <div className="flex flex-col items-center gap-3">
                    <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-text-secondary font-sans">
                        <span>Need urgent help?</span>
                        <a href="mailto:support@afab.ai" className="text-primary-text font-semibold hover:underline flex items-center gap-1 group">
                            Contact Support
                            <ArrowRight className="h-4 w-4 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1 transition-transform" />
                        </a>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground uppercase font-medium tracking-wider flex items-center gap-2">
                        <span>System Status:</span>
                        <span className="afab-badge afab-badge-warning">Partial Outage</span>
                    </p>
                </div>
            </main>
        </div>
    );
}
