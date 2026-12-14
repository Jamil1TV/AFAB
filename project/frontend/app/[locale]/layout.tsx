import type { Metadata } from "next";
import {
  IBM_Plex_Sans,
  IBM_Plex_Sans_Arabic,
  IBM_Plex_Mono,
  Instrument_Serif,
} from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { ScrollToTop } from "@/components/scroll-to-top";
import { ChunkErrorRecovery } from "@/components/ChunkErrorRecovery";
import { AppearanceInitializer } from "@/components/AppearanceInitializer";
import "../globals.css";

/* ──────────────────────────────────────────────────────
   AFAB Design System v2 ("Ledger") Typography
   IBM Plex Sans (EN) · IBM Plex Sans Arabic (AR)
   IBM Plex Mono (IDs & FX) · Instrument Serif (Marketing)
   ────────────────────────────────────────────────────── */
const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  display: "swap",
  weight: ["400", "500", "600"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  display: "swap",
  weight: ["400"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "AFAB — AI Finance Assistant for Business",
  description:
    "Institutional financial management powered by intelligent automation. Track revenue, expenses, invoices, and cash flow with verified AI insights.",
  keywords: [
    "finance",
    "AI",
    "business",
    "accounting",
    "budgeting",
    "expense tracking",
  ],
};

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as (typeof routing.locales)[number])) {
    notFound();
  }

  const messages = await getMessages();
  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${plexSans.variable} ${plexArabic.variable} ${plexMono.variable} ${instrumentSerif.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var legacy = document.getElementById('afab-appearance-theme');
                  if (legacy && legacy.parentNode) legacy.parentNode.removeChild(legacy);

                  var root = document.documentElement;
                  var accent = 'forest';
                  var density = 'comfortable';
                  var fontSize = 'default';

                  var rawApp = localStorage.getItem('afab_appearance_settings');
                  if (rawApp) {
                    var s = JSON.parse(rawApp);
                    if (s && (s.accentPreset === 'forest' || s.accentPreset === 'petrol' || s.accentPreset === 'graphite')) {
                      accent = s.accentPreset;
                    }
                    if (s && (s.density === 'comfortable' || s.density === 'compact')) {
                      density = s.density;
                    }
                    if (s && (s.fontSize === 'large' || s.fontSize === 'lg' || s.fontSize === 'xl')) {
                      fontSize = 'large';
                    }
                  }

                  root.setAttribute('data-accent', accent);
                  root.setAttribute('data-density', density);
                  root.setAttribute('data-font-size', fontSize);
                  root.style.fontSize = fontSize === 'large' ? '112.5%' : '100%';
                } catch(e) {}

                try {
                  // Suppress console hydration noise caused by third-party browser translation extensions
                  var origError = console.error;
                  console.error = function() {
                    var args = Array.prototype.slice.call(arguments);
                    var str = args.join(' ');
                    if (str.indexOf('translate-tooltip') !== -1 || (str.indexOf('Hydration') !== -1 && (str.indexOf('translate') !== -1 || str.indexOf('extension') !== -1))) {
                      return;
                    }
                    origError.apply(console, args);
                  };

                  var extStyle = document.createElement('style');
                  extStyle.textContent = '.translate-tooltip-mtz, [class*="translate-tooltip"] { display: none !important; }';
                  document.head.appendChild(extStyle);

                  window.addEventListener('load', function() {
                    setTimeout(function() {
                      var els = document.querySelectorAll('.translate-tooltip-mtz');
                      for (var i = 0; i < els.length; i++) els[i].remove();
                    }, 1000);
                  });
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-background text-foreground font-sans antialiased" suppressHydrationWarning>
        <NextIntlClientProvider messages={messages}>
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            <AppearanceInitializer />
            <TooltipProvider>
              <ChunkErrorRecovery />
              {children}
              <ScrollToTop />
              <Toaster />
            </TooltipProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
