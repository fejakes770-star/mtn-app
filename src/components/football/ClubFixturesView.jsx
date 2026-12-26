import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import GoalScorersRow from "@/src/components/football/GoalScorersRow";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import {
  formatLocalDateKey,
  getMatchDisplayStatus,
  loadMatchAlerts,
  subscribeMatchAlerts,
  toggleMatchAlert,
} from "@/src/data/offlineMatchStore";
import { getResolvedMemberPhoto } from "@/src/data/offlinePhotoStore";

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function FixtureCrest({ logo, name, className = "h-7 w-7" }) {
  const [failed, setFailed] = useState(false);
  const resolved = logo ? getResolvedMemberPhoto(logo) || logo : "";
  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <span
        className={`flex ${className} shrink-0 items-center justify-center rounded-full bg-white/10 text-[9px] font-extrabold text-white`}
      >
        {getInitials(name)}
      </span>
    );
  }

  return (
    <img
      src={resolved}
      alt={name}
      loading="eager"
      decoding="sync"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 object-contain`}
    />
  );
}

function extractMonthMeta(fx) {
  const ts = fx.timestamp || (fx.utcTime ? Date.parse(fx.utcTime) || 0 : 0);
  let dObj = ts ? new Date(ts) : null;
  if ((!dObj || Number.isNaN(dObj.getTime())) && fx.dateKey && /^\d{8}$/.test(fx.dateKey)) {
    const y = Number(fx.dateKey.slice(0, 4));
    const m = Number(fx.dateKey.slice(4, 6)) - 1;
    const d = Number(fx.dateKey.slice(6, 8));
    dObj = new Date(Date.UTC(y, m, d));
  }
  const monthKey = dObj
    ? `${dObj.getUTCFullYear()}-${String(dObj.getUTCMonth() + 1).padStart(2, "0")}`
    : "upcoming";
  const monthLabel = dObj
    ? dObj.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
    : "Schedule";
  return { monthKey, monthLabel };
}

export default function ClubFixturesView({
  club,
  fixtures = [],
  stickyTop = 64,
  onSelectMatch,
}) {
  const todayKey = formatLocalDateKey(new Date());
  const clubIdentity = club?.id || club?.name || "club";

  const [matchAlerts, setMatchAlerts] = useState(() => loadMatchAlerts());
  const [prevRevealSteps, setPrevRevealSteps] = useState(0);
  const [forwardMonthsVisible, setForwardMonthsVisible] = useState(2);
  const [selectedSeason, setSelectedSeason] = useState("2026/2027");
  const [showSeasonMenu, setShowSeasonMenu] = useState(false);

  const monthSectionRefs = useRef({});

  useEffect(() => {
    return subscribeMatchAlerts((next) => setMatchAlerts(new Set(next)));
  }, []);

  useEffect(() => {
    setPrevRevealSteps(0);
    setForwardMonthsVisible(2);
    setShowSeasonMenu(false);
  }, [clubIdentity]);

  const {
    chronologicalFixtures,
    monthGroups,
    hasPreviousHidden,
    hasMoreForwardMonths,
  } = useMemo(() => {
    const sorted = [...fixtures].sort((a, b) => {
      if (a.timestamp && b.timestamp && a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp;
      }
      return String(a.dateKey || "").localeCompare(String(b.dateKey || ""));
    });

    if (sorted.length === 0) {
      return {
        chronologicalFixtures: [],
        monthGroups: [],
        hasPreviousHidden: false,
        hasMoreForwardMonths: false,
      };
    }

    // Anchor at Today's match (or most recent match right before upcoming)
    const todayIdx = sorted.findIndex((fx) => fx.status === "live" || fx.dateKey === todayKey);
    const firstFutureIdx = sorted.findIndex((fx) => (fx.dateKey || "") >= todayKey);
    let defaultStartIdx = 0;
    if (todayIdx >= 0) {
      defaultStartIdx = todayIdx;
    } else if (firstFutureIdx >= 0) {
      defaultStartIdx = Math.max(0, firstFutureIdx - 1);
    } else {
      defaultStartIdx = Math.max(0, sorted.length - 4);
    }

    // Step backward month-by-month when user taps Previous
    let effectiveStartIdx = defaultStartIdx;
    if (prevRevealSteps > 0 && defaultStartIdx > 0) {
      const anchorMonthKey = extractMonthMeta(sorted[defaultStartIdx]).monthKey;
      const distinctPrevMonths = [];
      let curMonth = anchorMonthKey;
      // Collect month boundaries moving backward from defaultStartIdx
      const monthStarts = [];
      let prevSeenMonth = null;
      for (let i = 0; i <= defaultStartIdx; i++) {
        const mk = extractMonthMeta(sorted[i]).monthKey;
        if (mk !== prevSeenMonth) {
          monthStarts.push({ monthKey: mk, startIdx: i });
          prevSeenMonth = mk;
        }
      }
      // Step 1 reveals the start of anchor month if anchor wasn't already index 0 of its month
      const lastBoundary = monthStarts[monthStarts.length - 1];
      if (lastBoundary && lastBoundary.startIdx < defaultStartIdx) {
        distinctPrevMonths.push(lastBoundary.startIdx);
      }
      for (let m = monthStarts.length - 2; m >= 0; m--) {
        if (monthStarts[m].monthKey !== curMonth || distinctPrevMonths.length === 0) {
          distinctPrevMonths.push(monthStarts[m].startIdx);
          curMonth = monthStarts[m].monthKey;
        }
      }
      const stepIdx = Math.min(prevRevealSteps - 1, distinctPrevMonths.length - 1);
      if (stepIdx >= 0) {
        effectiveStartIdx = distinctPrevMonths[stepIdx];
      }
    }

    const visibleFromAnchor = sorted.slice(effectiveStartIdx);
    const groupsMap = new Map();

    for (const fx of visibleFromAnchor) {
      const { monthKey, monthLabel } = extractMonthMeta(fx);
      if (!groupsMap.has(monthKey)) {
        groupsMap.set(monthKey, { monthKey, monthLabel, fixtures: [] });
      }
      groupsMap.get(monthKey).fixtures.push(fx);
    }

    const allGroups = Array.from(groupsMap.values());
    const shownGroups = allGroups.slice(0, Math.max(2, forwardMonthsVisible + prevRevealSteps));

    return {
      chronologicalFixtures: sorted,
      monthGroups: shownGroups,
      hasPreviousHidden: effectiveStartIdx > 0,
      hasMoreForwardMonths: shownGroups.length < allGroups.length,
    };
  }, [fixtures, forwardMonthsVisible, prevRevealSteps, todayKey]);

  const handlePreviousClick = useCallback(() => {
    if (!hasPreviousHidden) return;
    setPrevRevealSteps((s) => s + 1);
  }, [hasPreviousHidden]);

  const handleLoadMoreForwardMonths = useCallback(() => {
    if (!hasMoreForwardMonths) return;
    setForwardMonthsVisible((c) => c + 2);
  }, [hasMoreForwardMonths]);

  const handleNextClick = useCallback(() => {
    setForwardMonthsVisible((c) => c + 2);
    const keys = monthGroups.map((g) => g.monthKey);
    if (keys.length >= 2) {
      const targetNode = monthSectionRefs.current[keys[1]];
      if (targetNode) {
        const y = targetNode.getBoundingClientRect().top + window.scrollY - stickyTop + 2;
        window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      }
    }
  }, [monthGroups, stickyTop]);

  const formatShortFixtureDate = useCallback(
    (fx) => {
      if (fx.dateKey === todayKey) return "Today";
      const ts = fx.timestamp || (fx.utcTime ? Date.parse(fx.utcTime) || 0 : 0);
      if (ts) {
        const dt = new Date(ts);
        return `${dt.getUTCDate()} ${dt.toLocaleDateString("en-US", {
          month: "short",
          timeZone: "UTC",
        })}`;
      }
      return fx.dateLabel || "";
    },
    [todayKey]
  );

  const getClubPerspectivePillColor = useCallback(
    (fx) => {
      if (fx.status === "live") return "bg-[#16a34a] text-white";
      if (fx.status !== "finished") return "bg-[#121212] text-white";
      const hs = fx.homeScore;
      const as = fx.awayScore;
      if (hs == null || as == null) return "bg-[#383838] text-white";
      if (hs === as) return "bg-[#383838] text-white";

      const targetName = (club?.name || "").toLowerCase().trim();
      const targetExt = String(club?.externalId || "").trim();
      const hName = (fx.homeName || "").toLowerCase().trim();
      const hShort = (fx.homeShort || "").toLowerCase().trim();
      const aName = (fx.awayName || "").toLowerCase().trim();
      const aShort = (fx.awayShort || "").toLowerCase().trim();

      let isClubHome = Boolean(targetExt && fx.homeId && String(fx.homeId) === targetExt);
      if (!isClubHome && targetName) {
        if (hName.includes(targetName) || targetName.includes(hName) || hShort === targetName) {
          isClubHome = true;
        } else if (
          aName.includes(targetName) ||
          targetName.includes(aName) ||
          aShort === targetName
        ) {
          isClubHome = false;
        } else {
          const tokens = targetName.split(/\s+/).filter((t) => t.length >= 4);
          if (tokens.some((t) => hName.includes(t))) isClubHome = true;
        }
      }

      const clubWon = isClubHome ? hs > as : as > hs;
      return clubWon ? "bg-[#16a34a] text-white" : "bg-[#dc2626] text-white";
    },
    [club?.externalId, club?.name]
  );

  const handleToggleFixtureAlert = useCallback((fx) => {
    const next = toggleMatchAlert(fx.id);
    toast(
      next.has(fx.id)
        ? `Match alert enabled: ${fx.homeShort || fx.homeName} vs ${fx.awayShort || fx.awayName}`
        : "Match alert removed"
    );
  }, []);

  const renderFixtureRow = (fx) => {
    const display = getMatchDisplayStatus(fx);
    const isAlerted = matchAlerts.has(fx.id);
    const pillColorClass = getClubPerspectivePillColor(fx);
    const datePrefix = formatShortFixtureDate(fx);
    const metaLine = [
      datePrefix,
      `${fx.competition || "League"}${fx.roundLabel ? ` ${fx.roundLabel}` : ""}`,
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <div
        key={fx.id}
        role="button"
        tabIndex={0}
        onClick={() => onSelectMatch?.(fx)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSelectMatch?.(fx);
        }}
        className="cursor-pointer border-b border-[#121212] bg-[#1E1E1E] px-4 py-3.5 transition-colors hover:bg-white/[0.03] last:border-b-0"
      >
        {/* Top Kicker Row: Date · Competition Round | LIVE/FT/Kickoff Status */}
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11.5px] font-medium text-white/75">
            {metaLine}
          </span>
          {display.isLive ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#16a34a]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#22c55e]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
              {display.combinedText}
            </span>
          ) : display.isFullTime ? (
            <span className="shrink-0 text-[10px] font-bold text-white/50">
              {display.badgeText}
            </span>
          ) : (
            <span className="shrink-0 text-[10.5px] font-semibold text-white/60 tabular-nums">
              {fx.timeLabel || display.badgeText}
            </span>
          )}
        </div>

        {/* Center Matchup Grid: Home Crest | Result Score Pill or Bell Pill | Crest Away */}
        <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
          <div className="flex min-w-0 items-center justify-end gap-2 text-right">
            <span className="truncate text-[14px] font-bold text-white">
              {fx.homeShort || fx.homeName}
            </span>
            <FixtureCrest logo={fx.homeLogo} name={fx.homeName} className="h-7 w-7" />
          </div>

          {fx.status === "upcoming" ? (
            <button
              type="button"
              aria-label="Toggle match reminder"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleFixtureAlert(fx);
              }}
              data-pill-surface={!isAlerted ? "true" : undefined}
              className={`flex h-7 w-[68px] shrink-0 items-center justify-center rounded-full border transition-colors ${
                isAlerted
                  ? "border-[#16a34a] bg-[#16a34a] text-white"
                  : "border-white/[0.08] bg-[#121212] text-[#22c55e] hover:bg-[#2a2a2a]"
              }`}
            >
              <Bell className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <div
              data-preserve-dark="true"
              className={`flex h-7 min-w-[68px] shrink-0 items-center justify-center rounded-full px-3 text-[13.5px] font-extrabold tracking-wide tabular-nums ${pillColorClass}`}
            >
              {fx.homeScore ?? 0}–{fx.awayScore ?? 0}
            </div>
          )}

          <div className="flex min-w-0 items-center justify-start gap-2 text-left">
            <FixtureCrest logo={fx.awayLogo} name={fx.awayName} className="h-7 w-7" />
            <span className="truncate text-[14px] font-bold text-white">
              {fx.awayShort || fx.awayName}
            </span>
          </div>
        </div>

        {/* Chronological Goal Scorers (enlarges row smoothly for Live & Finished matches) */}
        {(display.isLive || display.isFullTime) && fx.goalScorers?.length > 0 && (
          <GoalScorersRow goalScorers={fx.goalScorers} />
        )}
      </div>
    );
  };

  return (
    <div className="bg-[#121212]">
      {/* Season & Previous / Next Header Controls */}
      <div className="relative flex items-center justify-between border-b border-[#121212] bg-[#121212] px-3 pt-2.5 pb-2">
        <button
          type="button"
          disabled={!hasPreviousHidden}
          onClick={handlePreviousClick}
          data-pill-surface="true"
          className="flex h-8 items-center gap-1 rounded-full border border-white/[0.08] bg-[#1E1E1E] px-3 text-[12px] font-bold text-white/90 transition-colors hover:bg-[#262626] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowSeasonMenu((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[16px] font-extrabold tracking-tight text-white hover:bg-white/[0.05]"
          >
            <span className="tabular-nums">{selectedSeason}</span>
            <ChevronDown className="h-3.5 w-3.5 text-white/80" />
          </button>

          {showSeasonMenu && (
            <div className="absolute left-1/2 top-full z-40 mt-1 w-40 -translate-x-1/2 overflow-hidden rounded-xl border border-white/10 bg-[#1E1E1E] py-1 shadow-xl">
              {["2026/2027"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSelectedSeason(s);
                    setShowSeasonMenu(false);
                  }}
                  className={`flex w-full items-center justify-between px-3.5 py-2 text-[12.5px] font-bold ${
                    selectedSeason === s ? "bg-[#16a34a]/20 text-[#22c55e]" : "text-white/85"
                  }`}
                >
                  <span>{s}</span>
                  <span className="text-[10px] text-white/50">
                    {chronologicalFixtures.length} matches
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={!hasMoreForwardMonths && monthGroups.length < 2}
          onClick={handleNextClick}
          data-pill-surface="true"
          className="flex h-8 items-center gap-1 rounded-full border border-white/[0.08] bg-[#1E1E1E] px-3 text-[12px] font-bold text-white/90 transition-colors hover:bg-[#262626] disabled:opacity-40"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {monthGroups.length === 0 ? (
        <div className="bg-[#1E1E1E] px-4 py-8 text-center text-[13px] text-white/60">
          Syncing full 2026/2027 {club?.name || "club"} fixtures...
        </div>
      ) : (
        <>
          {monthGroups.map((group) => (
            <section
              key={group.monthKey}
              ref={(el) => {
                monthSectionRefs.current[group.monthKey] = el;
              }}
              className="relative"
            >
              {/* Sticky Trapped Month Header directly beneath the linear nav bar */}
              <div
                style={{ top: stickyTop }}
                className="sticky z-10 flex items-center gap-3 border-b border-[#121212] bg-[#121212] px-4 py-2"
              >
                <span className="h-[1.5px] flex-1 bg-white/85" />
                <span className="rounded-xl bg-[#242424] px-5 py-1 text-[13.5px] font-extrabold tracking-tight text-white">
                  {group.monthLabel}
                </span>
                <span className="h-[1.5px] flex-1 bg-white/85" />
              </div>

              <div className="bg-[#1E1E1E]">
                {group.fixtures.map(renderFixtureRow)}
              </div>
            </section>
          ))}

          <InfiniteScrollLoader
            loading={false}
            onLoadMore={handleLoadMoreForwardMonths}
            disabled={!hasMoreForwardMonths}
          />
        </>
      )}
    </div>
  );
}
