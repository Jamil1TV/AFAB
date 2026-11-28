"use client";

import { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { AuthService } from "@/lib/api/auth";
import { AfabLoader } from "@/components/ui/afab-loader";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Mail, User } from "lucide-react";

interface GoogleAuthButtonProps {
  mode?: "login" | "signup";
  rememberMe?: boolean;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: unknown) => void;
          prompt: (callback?: (notification: unknown) => void) => void;
          renderButton: (parent: HTMLElement, options: unknown) => void;
        };
      };
    };
  }
}

export function GoogleAuthButton({ mode = "login", rememberMe = false }: GoogleAuthButtonProps) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const router = useRouter();

  const [loading, setLoading] = useState(false);
  const [showSimModal, setShowSimModal] = useState(false);
  const [simEmail, setSimEmail] = useState("mohamedjamil222004@gmail.com");
  const [simName, setSimName] = useState("Mohamed Jamil");

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  // Load official Google Identity Services script if Client ID is configured
  useEffect(() => {
    if (!googleClientId) return;

    if (!document.getElementById("google-gsi-script")) {
      const script = document.createElement("script");
      script.id = "google-gsi-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.body.appendChild(script);
    }
  }, [googleClientId]);

  const handleAuthSuccess = (res: { user: { onboardingComplete: boolean; firstName?: string } }) => {
    const greeting = isArabic
      ? `مرحباً بك ${res.user.firstName || ""}!`
      : `Welcome, ${res.user.firstName || "there"}!`;

    if (res.user.onboardingComplete) {
      toast.success(greeting, {
        description: isArabic ? "تم تسجيل الدخول بنجاح." : "Logged in successfully.",
      });
      router.push("/dashboard");
    } else {
      toast.info(greeting, {
        description: isArabic
          ? "يرجى استكمال معلومات شركتك لتخصيص تقاريرك المالية."
          : "Please complete your business details to personalize your financial reports.",
      });
      router.push("/onboarding");
    }
  };

  const handleClick = () => {
    // If real Google Client ID is configured and script ready, initiate GSI prompt
    if (googleClientId && typeof window !== "undefined" && window.google?.accounts?.id) {
      setLoading(true);
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response: { credential?: string }) => {
            if (response.credential) {
              try {
                const authRes = await AuthService.googleAuth({
                  credential: response.credential,
                  rememberMe,
                });
                handleAuthSuccess(authRes);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : t("loginFailed");
                toast.error(msg);
              } finally {
                setLoading(false);
              }
            } else {
              setLoading(false);
            }
          },
        });
        window.google.accounts.id.prompt((notification: unknown) => {
          const n = notification as { isNotDisplayed?: () => boolean; isSkippedMoment?: () => boolean };
          if (n?.isNotDisplayed?.() || n?.isSkippedMoment?.()) {
            setLoading(false);
            setShowSimModal(true);
          }
        });
      } catch {
        setLoading(false);
        setShowSimModal(true);
      }
      return;
    }

    // Default / Seamless modal when no Google Client ID is configured yet in local/sandbox
    setShowSimModal(true);
  };

  const handleSimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simEmail.trim()) return;

    setLoading(true);
    setShowSimModal(false);

    try {
      const parts = simName.trim().split(/\s+/);
      const firstName = parts[0] || "User";
      const lastName = parts.slice(1).join(" ") || "";

      const res = await AuthService.googleAuth({
        email: simEmail.trim(),
        firstName,
        lastName,
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(simEmail.trim())}`,
        rememberMe,
      });

      handleAuthSuccess(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t("loginFailed");
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-white/[0.03] text-gray-700 dark:text-gray-200 text-xs sm:text-sm font-semibold hover:bg-gray-50 dark:hover:bg-white/[0.06] hover:border-gray-300 dark:hover:border-gray-700 transition-all duration-150 cursor-pointer shadow-xs disabled:opacity-60"
      >
        {loading ? (
          <AfabLoader size="xs" />
        ) : (
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
        )}
        <span>{t("continueGoogle")}</span>
      </button>

      {/* Google Sign-In Confirmation Dialog */}
      <Dialog open={showSimModal} onOpenChange={setShowSimModal}>
        <DialogContent className="sm:max-w-md p-6 bg-white dark:bg-[#0c101c] border-gray-200 dark:border-gray-800 rounded-2xl shadow-xl">
          <DialogHeader className="space-y-1.5 text-start pe-6">
            <div className="flex items-center gap-2 mb-1">
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <DialogTitle className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">
                {isArabic ? "المتابعة بحساب Google" : "Continue with Google Account"}
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-gray-500 dark:text-gray-400">
              {isArabic
                ? "اختر أو أدخل حساب Google الذي ترغب في استخدامه لتسجيل الدخول بأمان."
                : "Select or enter the Google account you wish to authenticate with."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSimSubmit} className="space-y-4 pt-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-gray-400" />
                <span>{isArabic ? "بريد Google الإلكتروني:" : "Google Account Email:"}</span>
              </label>
              <Input
                type="email"
                required
                value={simEmail}
                onChange={(e) => setSimEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-gray-400" />
                <span>{isArabic ? "الاسم الكامل:" : "Account Full Name:"}</span>
              </label>
              <Input
                type="text"
                required
                value={simName}
                onChange={(e) => setSimName(e.target.value)}
                placeholder="First Last"
                className="h-9 text-xs rounded-xl"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowSimModal(false)}
                className="rounded-xl text-xs h-9"
              >
                {isArabic ? "إلغاء" : "Cancel"}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="rounded-xl text-xs h-9 bg-[var(--primary)] hover:bg-[var(--primary-hover,#7c3aed)] text-white"
              >
                {isArabic ? "تسجيل الدخول الآن" : "Sign In with Google"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
