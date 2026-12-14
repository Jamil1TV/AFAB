"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import { APPEARANCE_STORAGE_KEY, getStoredAppearance } from "@/lib/appearance";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <Button
        type="button"
        variant="outline"
        size="icon"
        data-testid="theme-toggle-btn"
        className="h-9 w-9 rounded-lg border-border-strong bg-surface text-muted-foreground"
        disabled
      >
        <Sun className="h-[1.05rem] w-[1.05rem]" />
        <span className="sr-only">Toggle theme</span>
      </Button>
    );
  }

  const isDark = resolvedTheme === "dark";

  const handleToggle = () => {
    const nextTheme = isDark ? "light" : "dark";
    setTheme(nextTheme);
    try {
      const updated = { ...getStoredAppearance(), themeMode: nextTheme } as const;
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("afab_appearance_changed", { detail: updated }));
    } catch {
      // Ignore storage write errors
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      data-testid="theme-toggle-btn"
      onClick={handleToggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="h-9 w-9 rounded-lg border-border-strong bg-surface text-text-secondary hover:bg-surface-subtle hover:text-foreground transition-colors"
    >
      {isDark ? (
        <Sun className="h-[1.05rem] w-[1.05rem]" />
      ) : (
        <Moon className="h-[1.05rem] w-[1.05rem]" />
      )}
      <span className="sr-only">Toggle theme</span>
    </Button>
  );
}
