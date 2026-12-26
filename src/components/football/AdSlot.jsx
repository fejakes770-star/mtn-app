import { useEffect, useState } from "react";
import { ChevronRight, ExternalLink, Megaphone, Trophy, X } from "lucide-react";
import {
  fetchAdPlacements,
  loadCachedAdPlacements,
  subscribeAdminData,
} from "@/src/data/adminStore";

function getSafeTargetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return "";
}

export default function AdSlot({
  screen = "Home",
  position = "Top of Screen",
  variant = "default",
  onDismiss,
}) {
  const [placements, setPlacements] = useState(() => loadCachedAdPlacements());

  useEffect(() => {
    let active = true;
    fetchAdPlacements().then((list) => {
      if (active && Array.isArray(list)) setPlacements(list);
    });
    const unsub = subscribeAdminData(() => {
      setPlacements(loadCachedAdPlacements());
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const match = placements.find(
    (p) =>
      p.status === "active" &&
      p.screen === screen &&
      (!position || p.position === position)
  );

  if (!match) return null;

  const safeHref = getSafeTargetUrl(match.targetUrl);

  if (variant === "video-inline") {
    const rawBrand = match.brandTitle || "Premier League — Watch Live on Your Device";
    const splitParts = rawBrand.split(/\s*[—–|-]\s*/);
    const headlineTop = splitParts.length > 1 ? splitParts[0] : "Premier League";
    const headlineSub =
      splitParts.length > 1 ? splitParts.slice(1).join(" ") : rawBrand;

    return (
      <div className="px-3 py-2">
        <div
          data-preserve-dark="true"
          className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#07184f] via-[#0c2d8a] to-[#0b3b3c] p-4 text-white shadow-lg"
        >
          {/* Stadium floodlight glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-10 left-1/4 h-28 w-44 rounded-full bg-sky-400/25 blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 right-0 h-32 w-48 rounded-full bg-emerald-400/25 blur-2xl"
          />

          {/* Top-left Ad badge + Top-right Close button */}
          <div className="relative z-10 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded bg-black/60 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
              <span>Ad</span>
              <span className="text-white/60">· {match.network}</span>
            </span>

            {onDismiss && (
              <button
                type="button"
                aria-label="Cancel ad"
                title="Close ad (Esc)"
                data-no-swipe="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss();
                }}
                className="relative z-20 flex h-8 w-8 touch-manipulation items-center justify-center rounded-full border border-white/55 bg-black/70 text-white shadow-sm transition-colors hover:bg-black/90 active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Content Row */}
          <div className="relative z-10 mt-2.5 flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Trophy className="h-4 w-4 text-white" />
                </span>
                <p className="truncate text-[13px] font-extrabold uppercase tracking-wide text-white/95">
                  {headlineTop}
                </p>
              </div>

              <p className="mt-2 line-clamp-2 text-[17px] font-extrabold leading-tight text-[#fde047]">
                {headlineSub}
              </p>

              <div className="mt-3 flex items-center gap-2">
                {safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-[#6d28d9] px-4 py-1.5 text-[12px] font-bold text-white shadow transition-colors hover:bg-[#5b21b6]"
                  >
                    <span>{match.ctaLabel || "Get the App"}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#6d28d9] px-4 py-1.5 text-[12px] font-bold text-white shadow">
                    <span>{match.ctaLabel || "Get the App"}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
            </div>

            {/* Matchday pitch accent badge */}
            <div
              aria-hidden="true"
              className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-xl border border-white/15 bg-gradient-to-b from-white/15 to-emerald-500/20 p-2 text-center backdrop-blur-sm"
            >
              <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-300">
                Live HD
              </span>
              <span className="mt-0.5 text-[18px] font-black leading-none text-white">
                90&apos;
              </span>
              <span className="mt-1 text-[9px] font-medium text-white/75">
                {match.format || "Banner"}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3 py-2">
      <div
        data-preserve-dark="true"
        className="flex items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#4F46E5] px-3.5 py-2.5 text-white shadow-sm"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <Megaphone className="h-4 w-4 text-white" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/90">
                Ad · {match.network}
              </span>
              <span className="truncate text-[10px] text-white/75">{match.format}</span>
            </div>
            <p className="truncate text-[13px] font-bold text-white">
              {match.brandTitle || match.name}
            </p>
          </div>
        </div>

        {safeHref ? (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#4F46E5] transition-opacity hover:opacity-90"
          >
            <span>{match.ctaLabel || "Learn More"}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-[#4F46E5]">
            {match.ctaLabel || "Learn More"}
          </span>
        )}
      </div>
    </div>
  );
}
