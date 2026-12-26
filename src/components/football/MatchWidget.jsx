import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import AppBallLoader from "@/src/components/football/AppBallLoader";
import NetworkRetryCard from "@/src/components/football/NetworkRetryCard";
import {
  addDaysToDateKey,
  fetchAndCacheMatchRange,
  formatLocalDateKey,
  formatMatchLocalTime,
  getAllOfflineMatchDays,
  getMatchDisplayStatus,
  getOfflineMatchDay,
  initOfflineMatchStore,
  subscribeOfflineMatches,
  syncInstantLiveMatches,
} from "@/src/data/offlineMatchStore";

const TOP_LEAGUE_KEYWORDS = [
  "premier league",
  "champions league",
  "laliga",
  "la liga",
  "serie a",
  "bundesliga",
  "ligue 1",
  "europa league",
  "saudi pro league",
  "fa cup",
  "copa del rey",
  "carabao",
  "efl cup",
  "community shield",
  "world cup",
  "euro",
  "afcon",
];

function getLeaguePriority(name = "") {
  const lower = String(name || "").toLowerCase();
  const idx = TOP_LEAGUE_KEYWORDS.findIndex((kw) => lower.includes(kw));
  return idx === -1 ? 99 : idx;
}

function getShortLeagueName(leagueName = "") {
  const lower = String(leagueName || "").trim().toLowerCase();
  if (lower.includes("premier league")) return "EPL";
  if (lower.includes("champions league")) return "UCL";
  if (lower.includes("europa league")) return "UEL";
  if (lower.includes("laliga") || lower.includes("la liga")) return "La Liga";
  if (lower.includes("serie a")) return "Serie A";
  if (lower.includes("bundesliga")) return "Bundesliga";
  if (lower.includes("ligue 1")) return "Ligue 1";
  if (lower.includes("saudi pro")) return "SPL";
  return String(leagueName || "Match")
    .replace(/^English\s+|^Spanish\s+|^Italian\s+|^German\s+|^French\s+/i, "")
    .trim();
}

function formatDayShort(dateKey, todayKey) {
  if (!dateKey || dateKey === todayKey) return "";
  const m = String(dateKey).slice(4, 6);
  const d = String(dateKey).slice(6, 8);
  return m && d ? `${m}-${d}` : "";
}

export function getHomeStripMatchesFromOfflineStore(limit = 24) {
  const todayKey = formatLocalDateKey(new Date());
  const forwardKeys = [
    todayKey,
    addDaysToDateKey(todayKey, 1),
    addDaysToDateKey(todayKey, 2),
    addDaysToDateKey(todayKey, 3),
  ];

  const collectFromDays = (days) => {
    const out = [];
    const seen = new Set();
    for (const day of days) {
      if (!day?.leagues) continue;
      for (const lg of day.leagues) {
        const lgName = lg.name || lg.leagueName || "";
        for (const m of lg.matches || []) {
          if (!m?.id || seen.has(m.id)) continue;
          seen.add(m.id);
          out.push({
            ...m,
            leagueName: m.leagueName || lgName,
            dateKey: m.dateKey || day.dateKey,
          });
        }
      }
    }
    return out;
  };

  let pool = collectFromDays(
    forwardKeys.map((k) => getOfflineMatchDay(k)).filter(Boolean)
  );
  let fallbackMode = null;

  if (pool.length === 0) {
    pool = collectFromDays(getAllOfflineMatchDays());
  }

  const hasTodayMatch = pool.some((m) => m.dateKey === todayKey);
  if (!hasTodayMatch && pool.length > 0) {
    fallbackMode = "next_3_days";
  }

  pool.sort((a, b) => {
    const rankStatus = (m) => {
      const s = String(m?.status || "").toLowerCase();
      if (s === "live") return 0;
      if (s === "upcoming") return 1;
      return 2;
    };
    const sa = rankStatus(a);
    const sb = rankStatus(b);
    if (sa !== sb) return sa - sb;

    const la = getLeaguePriority(a.leagueName);
    const lb = getLeaguePriority(b.leagueName);
    if (la !== lb) return la - lb;

    const da = String(a.dateKey || "");
    const db = String(b.dateKey || "");
    if (da !== db) return da.localeCompare(db);

    const ta = a.utcTime ? Date.parse(a.utcTime) || 0 : 0;
    const tb = b.utcTime ? Date.parse(b.utcTime) || 0 : 0;
    return ta - tb;
  });

  // Prioritize top-league fixtures first, then fill up to limit
  const topPool = pool.filter((m) => getLeaguePriority(m.leagueName) < 99);
  const selected = (topPool.length >= 6 ? topPool : pool).slice(0, limit);

  return {
    matches: selected,
    fallbackMode,
    todayKey,
  };
}

function Crest({ name, abbr, logo }) {
  const [failed, setFailed] = useState(false);
  const src = !failed && logo ? logo : "";
  const initials = String(abbr || name || "FC").slice(0, 2).toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-[18px] w-[18px] shrink-0 object-contain sm:h-[20px] sm:w-[20px]"
      />
    );
  }
  return (
    <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[#e2e8f0] text-[8px] font-bold text-[#0f172a] sm:h-[20px] sm:w-[20px] dark:bg-[#1f1f1f] dark:text-[#f5f5f5]">
      {initials}
    </span>
  );
}

export default function MatchWidget({ onSelectMatch, onViewAllMatches }) {
  const [stripState, setStripState] = useState(() =>
    getHomeStripMatchesFromOfflineStore(24)
  );
  const [loading, setLoading] = useState(
    () => stripState.matches.length === 0
  );
  const [failed, setFailed] = useState(false);

  const refreshFromStore = useCallback(() => {
    const next = getHomeStripMatchesFromOfflineStore(24);
    setStripState(next);
    if (next.matches.length > 0) {
      setLoading(false);
      setFailed(false);
    }
  }, []);

  const loadMatches = useCallback(async () => {
    try {
      await initOfflineMatchStore();
      refreshFromStore();
      const todayKey = formatLocalDateKey(new Date());
      await Promise.allSettled([
        fetchAndCacheMatchRange(todayKey, 4, "forward"),
        syncInstantLiveMatches(),
      ]);
      const next = getHomeStripMatchesFromOfflineStore(24);
      setStripState(next);
      setFailed(false);
    } catch {
      const fallback = getHomeStripMatchesFromOfflineStore(24);
      setStripState(fallback);
      if (fallback.matches.length === 0) {
        setFailed(true);
      }
    } finally {
      setLoading(false);
    }
  }, [refreshFromStore]);

  useEffect(() => {
    void loadMatches();

    const unsub = subscribeOfflineMatches(() => {
      refreshFromStore();
    });

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncInstantLiveMatches().catch(() => {});
      }
    }, 60_000);

    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [loadMatches, refreshFromStore]);

  const { matches, fallbackMode, todayKey } = stripState;
  const liveCount = useMemo(
    () =>
      matches.filter((m) => String(m?.status || "").toLowerCase() === "live")
        .length,
    [matches]
  );

  return (
    <section
      data-mfn-exact="true"
      className="w-full border-b border-[#e2e8f0] bg-[#f1f5f9] py-2.5 dark:border-[#121212] dark:bg-[#121212]"
    >
      <div className="mx-auto max-w-[1280px] px-3 sm:px-6">
        {/* Widget Header Row */}
        <div className="flex items-center justify-between pb-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[12px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
              Top League Matches
            </h2>
            {liveCount > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-500">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                {liveCount} Live
              </span>
            ) : fallbackMode === "next_3_days" ? (
              <span className="shrink-0 text-[11px] font-medium text-[#64748b] dark:text-[#7a7a7a]">
                · Next 3 Days
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => onViewAllMatches?.()}
            className="mfn-tap-btn flex shrink-0 items-center gap-0.5 text-[12px] font-semibold text-emerald-700 hover:opacity-80 dark:text-[#00e676]"
          >
            View All Matches
            <ChevronRight className="h-[14px] w-[14px]" strokeWidth={2.4} />
          </button>
        </div>

        {/* Horizontal Strip Body */}
        {loading && matches.length === 0 ? (
          <AppBallLoader size="match" label="Loading...." />
        ) : failed && matches.length === 0 ? (
          <NetworkRetryCard
            variant="compact"
            message="Could not load live matches."
            onRetry={() => {
              setLoading(true);
              setFailed(false);
              void loadMatches();
            }}
          />
        ) : matches.length === 0 ? (
          <div className="py-3 text-center text-[12px] text-[#64748b] dark:text-[#7a7a7a]">
            No matches scheduled right now.
          </div>
        ) : (
          <div
            data-box-track="true"
            className="no-scrollbar flex touch-pan-x touch-pan-y gap-[10px] overflow-x-auto sm:gap-3"
          >
            {matches.map((match) => {
              const display = getMatchDisplayStatus(match);
              const isLive = display.isLive;
              const isPost = display.isFullTime;
              const showScore = isLive || isPost;
              const shortLeague = getShortLeagueName(match.leagueName);
              const dayPrefix = formatDayShort(match.dateKey, todayKey);
              const statusLabel = isLive
                ? display.combinedText
                : isPost
                  ? match.statusLabel || "FT"
                  : `${dayPrefix} ${formatMatchLocalTime(match)}`.trim();

              const homeName = match.home?.name || "Home";
              const awayName = match.away?.name || "Away";
              const homeAbbr = match.home?.shortName || homeName;
              const awayAbbr = match.away?.shortName || awayName;

              return (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => onSelectMatch?.(match)}
                  className="mfn-tap-btn flex-[0_0_calc(50%-5px)] rounded-xl border border-[#e2e8f0] bg-white px-2.5 py-2.5 text-left transition-colors hover:bg-[#f8f9fa] sm:flex-[0_0_216px] sm:px-3 dark:border-[#1d1d1d] dark:bg-[#0a0a0a] dark:hover:bg-[#141414]"
                >
                  {/* Row 1: Short League Name + Status/Time */}
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-medium text-[#64748b] dark:text-[#7a7a7a]">
                      {shortLeague}
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[11px] tabular-nums ${
                        isLive
                          ? "font-semibold text-rose-500"
                          : "font-medium text-[#64748b] dark:text-[#7a7a7a]"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  {/* Row 2: Home Team + Score */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Crest
                        name={homeName}
                        abbr={homeAbbr}
                        logo={match.home?.logo}
                      />
                      <span className="truncate text-[13px] font-medium leading-[1.3] text-[#0f172a] dark:text-[#e5e5e5]">
                        {homeName}
                      </span>
                    </div>
                    {showScore && (
                      <span
                        className={`shrink-0 font-mono text-[13px] font-semibold tabular-nums ${
                          isLive
                            ? "text-emerald-600 dark:text-[#00e676]"
                            : "text-[#0f172a] dark:text-[#f5f5f5]"
                        }`}
                      >
                        {match.home?.score ?? 0}
                      </span>
                    )}
                  </div>

                  {/* Row 3: Away Team + Score */}
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Crest
                        name={awayName}
                        abbr={awayAbbr}
                        logo={match.away?.logo}
                      />
                      <span className="truncate text-[13px] font-medium leading-[1.3] text-[#0f172a] dark:text-[#e5e5e5]">
                        {awayName}
                      </span>
                    </div>
                    {showScore && (
                      <span
                        className={`shrink-0 font-mono text-[13px] font-semibold tabular-nums ${
                          isLive
                            ? "text-emerald-600 dark:text-[#00e676]"
                            : "text-[#0f172a] dark:text-[#f5f5f5]"
                        }`}
                      >
                        {match.away?.score ?? 0}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
