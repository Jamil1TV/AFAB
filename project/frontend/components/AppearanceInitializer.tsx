"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";
import {
  APPEARANCE_STORAGE_KEY,
  applyAppearance,
  getStoredAppearance,
  migrateAppearanceSettings,
} from "@/lib/appearance";

/**
 * Initializes and synchronizes Ledger v2 appearance attributes
 * (accent preset, density, and text scale) across hydration and browser tabs.
 */
export function AppearanceInitializer() {
  const { setTheme } = useTheme();

  useEffect(() => {
    applyAppearance(getStoredAppearance(), undefined, {
      persist: false,
      broadcast: false,
    });

    const handleStorage = (e: StorageEvent) => {
      if (e.key === APPEARANCE_STORAGE_KEY && e.newValue) {
        try {
          const migrated = migrateAppearanceSettings(JSON.parse(e.newValue));
          applyAppearance(migrated, setTheme, {
            persist: false,
            broadcast: false,
          });
        } catch {
          // Ignore invalid JSON from cross-tab storage
        }
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [setTheme]);

  return null;
}
