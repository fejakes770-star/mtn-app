import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bell, Globe, Shield, Tv, X } from "lucide-react";
import { toast } from "sonner";
import GoalScorersRow from "@/src/components/football/GoalScorersRow";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import {
  buildDateMeta,
  fetchClubOlderResultsFromAgent,
  fetchMatchGoalScorersBatch,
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

function LeagueCrest({ logo, name, className = "h-6 w-6" }) {
  const [failed, setFailed] = useState(false);
  const resolved = logo ? getResolvedMemberPhoto(logo) || logo : "";
  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <span
        className={`flex ${className} shrink-0 items-center justify-center rounded-md bg-white/10 text-white/70`}
      >
        <Shield className="h-3.5 w-3.5" />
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

function TeamCrest({ logo, name, className = "h-6 w-6" }) {
  const [failed, setFailed] = useState(false);
  const resolved = logo ? getResolvedMemberPhoto(logo) || logo : "";
  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <span
        className={`flex ${className} shrink-0 items-center justify-center rounded-full bg-[#2a2a2a] text-[9px] font-extrabold text-white/80`}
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

function toCompactDateKey(fx) {
  const raw = String(fx?.dateKey || "").replace(/-/g, "");
  if (/^\d{8}$/.test(raw)) return raw;
  if (fx?.timestamp) {
    return formatLocalDateKey(new Date(fx.timestamp));
  }
  return "";
}

function isFinishedStatus(status) {
  const s = String(status || "").toLowerCase();
  return s === "finished" || s === "ft";
}

export default function ClubResultsView({
  club,
  fixtures = [],
  stickyTop = 58,
  onSelectMatch,
}) {
  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const clubIdentity = club?.id || club?.externalId || club?.name || "club";

  const [matchAlerts, setMatchAlerts] = useState(() => loadMatchAlerts());
  const [hydratedScorersMap, setHydratedScorersMap] = useState({});
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [olderFixtures, setOlderFixtures] = useState([]);
  const [visibleDayCount, setVisibleDayCount] = useState(20);
  const [nextOlderSeason, setNextOlderSeason] = useState("2025/2026");
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [exhaustedHistory, setExhaustedHistory] = useState(false);

  const requestedScorersRef = useRef(new Set());
  const fetchedSeasonsRef = useRef(new Set());

  useEffect(() => {
    return subscribeMatchAlerts((next) => setMatchAlerts(new Set(next)));
  }, []);

  useEffect(() => {
    setOlderFixtures([]);
    setVisibleDayCount(20);
    setNextOlderSeason("2025/2026");
    setLoadingOlder(false);
    setExhaustedHistory(false);
    setSelectedMatch(null);
    requestedScorersRef.current.clear();
    fetchedSeasonsRef.current.clear();
  }, [clubIdentity]);

  const playedFixtures = useMemo(() => {
    const byId = new Map();
    for (const fx of [...fixtures, ...olderFixtures]) {
      if (!fx || !isFinishedStatus(fx.status)) continue;
      const key = String(fx.id || `${fx.dateKey}:${fx.homeName}:${fx.awayName}`);
      const prev = byId.get(key);
      if (!prev || (!prev.goalScorers?.length && fx.goalScorers?.length)) {
        byId.set(key, fx);
      }
    }

    return Array.from(byId.values())
      .map((fx) => {
        const extraScorers = hydratedScorersMap[fx.id];
        if (extraScorers && (!fx.goalScorers || fx.goalScorers.length < extraScorers.length)) {
          return { ...fx, goalScorers: extraScorers };
        }
        return fx;
      })
      .sort((a, b) => {
        const ta = a.timestamp || 0;
        const tb = b.timestamp || 0;
        if (ta !== tb) return tb - ta;
        return toCompactDateKey(b).localeCompare(toCompactDateKey(a));
      });
  }, [fixtures, hydratedScorersMap, olderFixtures]);

  // Group into date sections (most recent date first at the top, older dates below)
  const allDaySections = useMemo(() => {
    const byDay = new Map();
    for (const fx of playedFixtures) {
      const dKey = toCompactDateKey(fx) || todayKey;
      let dayGroup = byDay.get(dKey);
      if (!dayGroup) {
        const meta = /^\d{8}$/.test(dKey) ? buildDateMeta(dKey, todayKey) : null;
        dayGroup = {
          dateKey: dKey,
          headerLabel: meta?.headerLabel || fx.dateLabel || "Played",
          leaguesMap: new Map(),
          totalDayMatches: 0,
        };
        byDay.set(dKey, dayGroup);
      }

      const lgName = fx.competition || club?.league || "Competition";
      let lgGroup = dayGroup.leaguesMap.get(lgName);
      if (!lgGroup) {
        lgGroup = {
          name: lgName,
          logo: fx.leagueLogo || "",
          matches: [],
        };
        dayGroup.leaguesMap.set(lgName, lgGroup);
      } else if (!lgGroup.logo && fx.leagueLogo) {
        lgGroup.logo = fx.leagueLogo;
      }

      lgGroup.matches.push(fx);
      dayGroup.totalDayMatches += 1;
    }

    return Array.from(byDay.values()).map((d) => ({
      dateKey: d.dateKey,
      headerLabel: d.headerLabel,
      totalDayMatches: d.totalDayMatches,
      leagues: Array.from(d.leaguesMap.values()),
    }));
  }, [club?.league, playedFixtures, todayKey]);

  const visibleDaySections = useMemo(
    () => allDaySections.slice(0, visibleDayCount),
    [allDaySections, visibleDayCount]
  );

  // Hydrate missing goal scorers for currently visible played matches
  useEffect(() => {
    const visibleMatches = visibleDaySections.flatMap((sec) =>
      sec.leagues.flatMap((lg) => lg.matches)
    );
    const need = visibleMatches
      .filter((fx) => {
        if (!fx?.id || requestedScorersRef.current.has(fx.id)) return false;
        const total = (fx.homeScore ?? 0) + (fx.awayScore ?? 0);
        return total > 0 && (!Array.isArray(fx.goalScorers) || fx.goalScorers.length === 0);
      })
      .slice(0, 25);

    if (need.length === 0) return;

    for (const fx of need) {
      requestedScorersRef.current.add(fx.id);
    }

    const payload = need.map((fx) => ({
      id: fx.id,
      status: "finished",
      home: { score: fx.homeScore },
      away: { score: fx.awayScore },
      goalScorers: fx.goalScorers,
      goalScorersScoreKey: fx.goalScorersScoreKey,
    }));

    fetchMatchGoalScorersBatch(payload).then((incidents) => {
      if (incidents && Object.keys(incidents).length > 0) {
        setHydratedScorersMap((prev) => ({ ...prev, ...incidents }));
      }
    });
  }, [visibleDaySections]);

  const handleLoadOlderResults = useCallback(async () => {
    if (visibleDayCount < allDaySections.length) {
      setVisibleDayCount((c) => c + 15);
      return;
    }
    if (loadingOlder || exhaustedHistory || !nextOlderSeason) return;
    if (fetchedSeasonsRef.current.has(nextOlderSeason)) {
      setExhaustedHistory(true);
      return;
    }

    setLoadingOlder(true);
    fetchedSeasonsRef.current.add(nextOlderSeason);
    const res = await fetchClubOlderResultsFromAgent(club, nextOlderSeason);
    if (Array.isArray(res?.fixtures) && res.fixtures.length > 0) {
      setOlderFixtures((prev) => [...prev, ...res.fixtures]);
      setVisibleDayCount((c) => c + 20);
      if (res.nextOlderSeason) {
        setNextOlderSeason(res.nextOlderSeason);
      } else {
        setExhaustedHistory(true);
      }
    } else if (res?.nextOlderSeason && !fetchedSeasonsRef.current.has(res.nextOlderSeason)) {
      setNextOlderSeason(res.nextOlderSeason);
    } else {
      setExhaustedHistory(true);
    }
    setLoadingOlder(false);
  }, [
    allDaySections.length,
    club,
    exhaustedHistory,
    loadingOlder,
    nextOlderSeason,
    visibleDayCount,
  ]);

  const handleToggleAlert = (e, fx) => {
    e.stopPropagation();
    const next = toggleMatchAlert(fx.id);
    const active = next.has(fx.id);
    toast(
      active
        ? `Match updates saved for ${fx.homeShort || fx.homeName} vs ${fx.awayShort || fx.awayName}`
        : `Updates removed for ${fx.homeShort || fx.homeName} vs ${fx.awayShort || fx.awayName}`
    );
  };

  if (playedFixtures.length === 0) {
    return (
      <div className="mx-3 mt-4 rounded-2xl border border-white/[0.06] bg-[#1E1E1E] p-6 text-center">
        <p className="text-[14px] font-bold text-white">No played results yet</p>
        <p className="mt-1 text-[12px] text-white/60">
          Completed matches for {club?.name || "this club"} from the Match schedule will appear here automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-[#121212]">
      {visibleDaySections.map((daySection) => (
        <section key={daySection.dateKey}>
          {/* Trapped Sticky Date Header (exact MatchesPage style, newest first) */}
          <div
            style={{ top: stickyTop }}
            className="sticky z-10 flex items-center justify-between border-b border-white/[0.06] bg-[#161616] px-4 py-2.5"
          >
            <span className="text-[13.5px] font-bold tracking-tight text-white">
              {daySection.headerLabel}
            </span>

            <span
              data-pill-surface="true"
              className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#16a34a]/20 px-2.5 py-1 text-[11.5px] font-bold text-[#22c55e] tabular-nums"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{daySection.totalDayMatches}</span>
            </span>
          </div>

          {/* Competition Groups & Played Match Rows */}
          <div>
            {daySection.leagues.map((lg) => (
              <div key={`${daySection.dateKey}-${lg.name}`} className="border-b-4 border-[#121212]">
                {/* League Strip Header */}
                <div className="flex items-center justify-between bg-[#1A1A1A] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <LeagueCrest logo={lg.logo} name={lg.name} className="h-6 w-6" />
                    <span className="truncate text-[14px] font-bold text-white">
                      {lg.name}
                    </span>
                  </div>
                </div>

                {/* Played Match Cards */}
                <div className="bg-[#1E1E1E]">
                  {lg.matches.map((fx) => {
                    const isAlerted = matchAlerts.has(fx.id);
                    const display = getMatchDisplayStatus(fx);
                    return (
                      <div
                        key={fx.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => (onSelectMatch ? onSelectMatch(fx) : setSelectedMatch(fx))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            if (onSelectMatch) onSelectMatch(fx);
                            else setSelectedMatch(fx);
                          }
                        }}
                        className="cursor-pointer border-t border-[#121212] px-3 py-3 transition-colors hover:bg-white/[0.03]"
                      >
                        <div className="flex items-center gap-2">
                          <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2">
                            {/* Home Team */}
                            <div className="flex min-w-0 items-center justify-end gap-1.5 text-right">
                              <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">
                                {fx.homeRank ? (
                                  <span className="mr-1 text-[10.5px] font-medium text-white/50 tabular-nums">
                                    [{fx.homeRank}]
                                  </span>
                                ) : null}
                                {fx.homeShort || fx.homeName}
                              </span>
                              <TeamCrest
                                logo={fx.homeLogo}
                                name={fx.homeName}
                                className="h-6 w-6"
                              />
                            </div>

                            {/* Full Time Score */}
                            <div className="min-w-[62px] text-center tabular-nums">
                              <div className="flex flex-col items-center">
                                <span className="text-[13.5px] font-extrabold text-white">
                                  {fx.homeScore ?? 0} - {fx.awayScore ?? 0}
                                </span>
                                <span className="text-[9.5px] font-semibold text-white/60">
                                  {display.badgeText || "Full Time"}
                                </span>
                              </div>
                            </div>

                            {/* Away Team */}
                            <div className="flex min-w-0 items-center justify-start gap-1.5 text-left">
                              <TeamCrest
                                logo={fx.awayLogo}
                                name={fx.awayName}
                                className="h-6 w-6"
                              />
                              <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">
                                {fx.awayShort || fx.awayName}
                                {fx.awayRank ? (
                                  <span className="ml-1 text-[10.5px] font-medium text-white/50 tabular-nums">
                                    [{fx.awayRank}]
                                  </span>
                                ) : null}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-label="Toggle match reminder"
                            onClick={(e) => handleToggleAlert(e, fx)}
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                              isAlerted
                                ? "bg-[#16a34a] text-white"
                                : "border border-white/[0.08] bg-white/[0.06] text-white/75 hover:text-white"
                            }`}
                          >
                            <Bell className={`h-3.5 w-3.5 ${isAlerted ? "fill-white" : ""}`} />
                          </button>
                        </div>

                        {fx.goalScorers?.length > 0 && (
                          <GoalScorersRow goalScorers={fx.goalScorers} compact />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {/* Auto-load older results & past seasons as user scrolls down */}
      <InfiniteScrollLoader
        loading={loadingOlder}
        onLoadMore={handleLoadOlderResults}
        disabled={exhaustedHistory && visibleDayCount >= allDaySections.length}
      />

      {/* Played Match Details Sheet */}
      {selectedMatch && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70"
          onClick={() => setSelectedMatch(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[480px] rounded-t-3xl border-t border-white/10 bg-[#1B1B1B] px-5 pb-8 pt-4 shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
            <div className="flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-2">
                <LeagueCrest
                  logo={selectedMatch.leagueLogo}
                  name={selectedMatch.competition}
                  className="h-5 w-5"
                />
                <span className="truncate text-[12.5px] font-bold text-white/80">
                  {selectedMatch.competition}
                  {selectedMatch.roundLabel ? ` · ${selectedMatch.roundLabel}` : ""}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close match details"
                onClick={() => setSelectedMatch(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#121212] p-4">
              <div className="flex flex-col items-center gap-2 text-center">
                <TeamCrest
                  logo={selectedMatch.homeLogo}
                  name={selectedMatch.homeName}
                  className="h-11 w-11"
                />
                <span className="line-clamp-2 text-[13px] font-bold text-white">
                  {selectedMatch.homeName}
                </span>
              </div>

              <div className="text-center tabular-nums">
                <span className="block text-[22px] font-black text-white">
                  {selectedMatch.homeScore ?? 0} - {selectedMatch.awayScore ?? 0}
                </span>
                <span className="text-[11px] font-semibold text-white/60">
                  Full Time
                </span>
              </div>

              <div className="flex flex-col items-center gap-2 text-center">
                <TeamCrest
                  logo={selectedMatch.awayLogo}
                  name={selectedMatch.awayName}
                  className="h-11 w-11"
                />
                <span className="line-clamp-2 text-[13px] font-bold text-white">
                  {selectedMatch.awayName}
                </span>
              </div>
            </div>

            {selectedMatch.goalScorers?.length > 0 && (
              <GoalScorersRow
                goalScorers={selectedMatch.goalScorers}
                className="mt-3 rounded-xl border border-white/[0.08] bg-[#121212] px-3 py-2.5"
              />
            )}

            {selectedMatch.tvChannels?.length > 0 && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#121212] px-3.5 py-2.5 text-[12px] text-white/75">
                <Tv className="h-4 w-4 shrink-0 text-[#22c55e]" />
                <span className="truncate">
                  Broadcast: {selectedMatch.tvChannels.join(" · ")}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
