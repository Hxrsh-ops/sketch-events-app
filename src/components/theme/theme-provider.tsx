"use client";

import React, { createContext, useContext, useEffect, useMemo, useCallback } from "react";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = "sketch-theme-v2";

function enforceLightThemeOnDom() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.remove("dark");
  root.style.colorScheme = "light";
  try {
    localStorage.setItem(STORAGE_KEY, "light");
  } catch {
    // Storage unavailable in private mode
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Permanently lock to Memphis Light Theme on mount, overriding any stored
  // "dark" or "system" preference so dark UI can never activate on any device.
  useEffect(() => {
    enforceLightThemeOnDom();
  }, []);

  const setTheme = useCallback((_newTheme: Theme) => {
    // No-op: Memphis Light Theme is permanently locked.
    enforceLightThemeOnDom();
  }, []);

  const contextValue = useMemo<ThemeContextType>(
    () => ({
      theme: "light",
      resolvedTheme: "light",
      setTheme,
    }),
    [setTheme]
  );

  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
