"use client";

import { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { AuthService } from "@/lib/api/auth";
import { AfabLoader } from "@/components/ui/afab-loader";
import { toast } from "sonner";

interface GoogleAuthButtonProps {
  mode?: "login" | "signup";
  rememberMe?: boolean;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleUserProfile {
  email: string;
  given_name?: string;
  family_name?: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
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
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (res: GoogleTokenResponse) => void;
            error_callback?: (err: unknown) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

export function GoogleAuthButton({ mode: _mode = "login", rememberMe = false }: GoogleAuthButtonProps) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const router = useRouter();

  const [loading, setLoading] = useState(false);

  // Read Google Client ID from environment variables
  const googleClientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "1082578508482-afabplaceholder.apps.googleusercontent.com";

  // Load Google Identity Services (GSI) script
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.google?.accounts?.oauth2) return;

    const existingScript = document.getElementById("google-gsi-script");
    if (!existingScript) {
      const script = document.createElement("script");
      script.id = "google-gsi-script";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.body.appendChild(script);
    }
  }, []);

  const handleAuthSuccess = (res: { isNewUser?: boolean; user: { onboardingComplete: boolean; firstName?: string } }) => {
    const firstName = res.user.firstName || "";
    const isSignup = Boolean(res.isNewUser || !res.user.onboardingComplete);

    if (isSignup) {
      toast.success(
        isArabic
          ? `🎉 مرحباً بك في AFAB${firstName ? `، ${firstName}` : ""}!`
          : `🎉 Welcome to AFAB${firstName ? `, ${firstName}` : ""}!`,
        {
          description: isArabic
            ? "تم إنشاء حسابك وتأكيده بنجاح بواسطة Google! لنكمل الآن إعداد شركتك."
            : "Your account was successfully registered with Google! Let's complete your business setup.",
          duration: 5000,
        }
      );
      router.push("/onboarding");
    } else {
      toast.success(
        isArabic
          ? `👋 مرحباً بعودتك${firstName ? `، ${firstName}` : ""}!`
          : `👋 Welcome back${firstName ? `, ${firstName}` : ""}!`,
        {
          description: isArabic
            ? "تم تسجيل الدخول بنجاح بواسطة Google."
            : "Logged in successfully with Google.",
          duration: 4000,
        }
      );
      router.push("/dashboard");
    }
  };

  const handleClick = () => {
    if (loading) return;

    // Check if client ID is configured
    if (
      !process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID.includes("placeholder")
    ) {
      toast.error(
        isArabic
          ? "يرجى تعيين NEXT_PUBLIC_GOOGLE_CLIENT_ID في ملف .env للاتصال بخوادم Google الرسمية."
          : "Please set NEXT_PUBLIC_GOOGLE_CLIENT_ID in your .env file with your Google Cloud OAuth Client ID.",
        {
          duration: 6000,
          description: isArabic
            ? "احصل عليه مجاناً من Google Cloud Console -> APIs & Services -> Credentials."
            : "Get it from Google Cloud Console -> APIs & Services -> Credentials.",
        }
      );
    }

    if (!window.google?.accounts?.oauth2) {
      toast.error(
        isArabic
          ? "جاري تحميل خدمات Google... يرجى المحاولة بعد لحظات."
          : "Loading Google services... please try again in a moment."
      );
      return;
    }

    setLoading(true);

    try {
      // Trigger authentic Google Account Chooser popup from accounts.google.com
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: "openid email profile",
        callback: async (tokenResponse: GoogleTokenResponse) => {
          if (tokenResponse.error) {
            setLoading(false);
            if (tokenResponse.error !== "popup_closed_by_user") {
              toast.error(tokenResponse.error_description || tokenResponse.error);
            }
            return;
          }

          if (tokenResponse.access_token) {
            try {
              // Fetch user profile securely directly from Google's UserInfo API
              const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                headers: {
                  Authorization: `Bearer ${tokenResponse.access_token}`,
                },
              });

              if (!userInfoRes.ok) {
                throw new Error("Failed to retrieve Google user profile");
              }

              const profile: GoogleUserProfile = await userInfoRes.json();

              // Authenticate with AFAB backend
              const authRes = await AuthService.googleAuth({
                email: profile.email,
                firstName: profile.given_name || profile.name || "User",
                lastName: profile.family_name || "",
                avatarUrl: profile.picture,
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
        error_callback: (err: unknown) => {
          setLoading(false);
          console.error("Google OAuth error:", err);
        },
      });

      // Opens Google's official popup with account selector
      tokenClient.requestAccessToken({ prompt: "select_account" });
    } catch (err) {
      setLoading(false);
      console.error("Failed to initialize Google token client:", err);
      toast.error(
        isArabic
          ? "تعذر فتح نافذة Google لتسجيل الدخول."
          : "Could not open Google authentication popup."
      );
    }
  };

  return (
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
  );
}
