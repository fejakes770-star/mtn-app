import { useEffect, useState } from "react";
import { syncDocumentStatusBarColor, useAppearance } from "@/src/lib/appearance";

/**
 * Syncs the installed device's status bar color (`meta[name="theme-color"]`)
 * to `splashColor` while the hero banner is visible at the top, and restores
 * #FFFFFF (Light) / #000000 (Dark) once the user scrolls past the hero area.
 * Selected Header Style (green/red) never applies on Club, Player, or Match Center views.
 */
export function useStatusBarSplash(heroRef, splashColor) {
  const [isPinned, setIsPinned] = useState(false);
  const { theme } = useAppearance();

  useEffect(() => {
    if (typeof window === "undefined") return;

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const heroEl = heroRef.current;
      if (!heroEl) {
        setIsPinned(false);
        return;
      }
      const rect = heroEl.getBoundingClientRect();
      const pinnedNow = rect.bottom <= 6;
      setIsPinned((prev) => (prev === pinnedNow ? prev : pinnedNow));
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [heroRef]);

  useEffect(() => {
    const pinnedColor = theme === "light" ? "#FFFFFF" : "#000000";
    const activeColor = isPinned ? pinnedColor : splashColor || pinnedColor;
    syncDocumentStatusBarColor(activeColor);
  }, [isPinned, splashColor, theme]);

  useEffect(() => {
    return () => {
      syncDocumentStatusBarColor();
    };
  }, []);

  return { isPinned };
}
