import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  loadUserSettings,
  saveUserSettings,
  subscribeUserActivity,
} from "@/src/data/userActivityStore";

export type AppTheme = "dark" | "light";
export type HeaderStyle = "default" | "green" | "red";

interface AppearanceContextValue {
  theme: AppTheme;
  isLight: boolean;
  setTheme: (nextTheme: AppTheme, uid?: string | null) => void;
  toggleTheme: (uid?: string | null) => void;
  headerStyle: HeaderStyle;
  setHeaderStyle: (nextStyle: HeaderStyle, uid?: string | null) => void;
}

const AppearanceContext = createContext<AppearanceContextValue>({
  theme: "dark",
  isLight: false,
  setTheme: () => {},
  toggleTheme: () => {},
  headerStyle: "default",
  setHeaderStyle: () => {},
});

export function useAppearance() {
  return useContext(AppearanceContext);
}

export function getActiveStatusBarColor(): string {
  if (typeof document === "undefined") return "#000000";
  const theme = document.documentElement.dataset.theme || "dark";
  const defaultSurface = theme === "light" ? "#FFFFFF" : "#000000";
  const splashActive = Boolean(
    (window as unknown as { __MFN_SPLASH_ACTIVE__?: boolean }).__MFN_SPLASH_ACTIVE__
  );
  if (splashActive) return defaultSurface;
  if (document.querySelector('[data-no-header-tint="true"]')) {
    return defaultSurface;
  }
  const headerStyle = document.documentElement.dataset.headerStyle || "default";
  if (headerStyle === "green") return "#16a34a";
  if (headerStyle === "red") return "#dc2626";
  return defaultSurface;
}

export function syncDocumentStatusBarColor(overrideColor?: string) {
  if (typeof document === "undefined") return;
  const theme = document.documentElement.dataset.theme || "dark";
  const pageBg = theme === "light" ? "#FFFFFF" : "#000000";
  const barColor = overrideColor || getActiveStatusBarColor();
  document.documentElement.style.backgroundColor = pageBg;
  if (document.body) {
    document.body.style.backgroundColor = pageBg;
  }
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }
  meta.setAttribute("content", barColor);
}

function applyAppearanceToDocument(theme: AppTheme, headerStyle: HeaderStyle) {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  if (theme === "light") {
    html.classList.add("light");
    html.classList.remove("dark");
  } else {
    html.classList.add("dark");
    html.classList.remove("light");
  }
  html.dataset.theme = theme;
  html.dataset.headerStyle = headerStyle;

  syncDocumentStatusBarColor();
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(() => loadUserSettings().theme);
  const [headerStyle, setHeaderStyleState] = useState<HeaderStyle>(
    () => loadUserSettings().headerStyle
  );

  useEffect(() => {
    applyAppearanceToDocument(theme, headerStyle);
  }, [theme, headerStyle]);

  useEffect(() => {
    return subscribeUserActivity(() => {
      const latest = loadUserSettings();
      setThemeState((prev) => (prev === latest.theme ? prev : latest.theme));
      setHeaderStyleState((prev) =>
        prev === latest.headerStyle ? prev : latest.headerStyle
      );
    });
  }, []);

  const setTheme = useCallback((nextTheme: AppTheme, uid: string | null = null) => {
    const clean: AppTheme = nextTheme === "light" ? "light" : "dark";
    saveUserSettings({ theme: clean }, uid);
    setThemeState(clean);
  }, []);

  const toggleTheme = useCallback((uid: string | null = null) => {
    const current = loadUserSettings().theme;
    const next: AppTheme = current === "light" ? "dark" : "light";
    saveUserSettings({ theme: next }, uid);
    setThemeState(next);
  }, []);

  const setHeaderStyle = useCallback(
    (nextStyle: HeaderStyle, uid: string | null = null) => {
      const clean: HeaderStyle = ["default", "green", "red"].includes(nextStyle)
        ? nextStyle
        : "default";
      saveUserSettings({ headerStyle: clean }, uid);
      setHeaderStyleState(clean);
    },
    []
  );

  const value = useMemo<AppearanceContextValue>(
    () => ({
      theme,
      isLight: theme === "light",
      setTheme,
      toggleTheme,
      headerStyle,
      setHeaderStyle,
    }),
    [theme, setTheme, toggleTheme, headerStyle, setHeaderStyle]
  );

  return (
    <AppearanceContext.Provider value={value}>
      {children}
    </AppearanceContext.Provider>
  );
}
