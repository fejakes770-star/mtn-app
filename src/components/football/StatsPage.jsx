import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, Shield } from "lucide-react";
import BottomNav from "@/src/components/football/BottomNav";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { getResolvedMemberPhoto } from "@/src/data/offlinePhotoStore";
import {
  fetchAndCacheLeagueStats,
  getOfflineLeagueStats,
  subscribeOfflineStats,
} from "@/src/data/offlineStatsStore";
import {
  getStatsLeagues,
  subscribeManagedLeagues,
  syncManagedLeagues,
} from "@/src/data/offlineLeaguesStore";
import { useHorizontalTabSwipe } from "@/src/hooks/useHorizontalTabSwipe";

const SUB_TABS = ["Tables", "Positions", "Outcome", "Players", "Teams", "Fixtures"];
const TABLE_MODES = ["Actual", "Expectations", "Prediction"];
const TABLE_SCOPES = ["Total", "Home", "Away"];

const CLUBS_BY_NAME = new Map(
  ALL_FOLLOW_CLUBS.map((c) => [c.name.toLowerCase().trim(), c])
);

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function resolveCatalogClub(name, logo, externalId, leagueId) {
  const lower = String(name || "").toLowerCase().trim();
  const matched = CLUBS_BY_NAME.get(lower);
  if (matched) return matched;
  return {
    id: externalId ? `ext-${externalId}` : `club-${lower.replace(/[^a-z0-9]+/g, "-")}`,
    externalId: externalId || "",
    name: name || "Club",
    logo: logo || "",
    league: leagueId || "League",
  };
}

function CrestBadge({ logo, name, sizeClass = "h-5 w-5" }) {
  const resolved = getResolvedMemberPhoto(logo) || logo;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <span
        className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-white/10 text-[8px] font-extrabold text-white/80`}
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
      className={`${sizeClass} shrink-0 object-contain`}
    />
  );
}

function PlayerMiniAvatar({ photoUrl, name }) {
  const resolved = getResolvedMemberPhoto(photoUrl) || photoUrl;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2a2a2a] text-[11px] font-extrabold text-white">
        {getInitials(name)}
      </span>
    );
  }

  return (
    <span className="flex h-9 w-9 shrink-0 items-end justify-center overflow-hidden rounded-full bg-white">
      <img
        src={resolved}
        alt={name}
        loading="eager"
        decoding="sync"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover object-top"
      />
    </span>
  );
}

function formatHeatPct(val) {
  const num = Number(val || 0);
  if (num <= 0.05) return "—";
  if (num >= 10) return `${num.toFixed(1)}%`;
  return `${num.toFixed(1)}%`;
}

export default function StatsPage({
  favoriteClub = null,
  onBack,
  onSelectNews,
  onSelectFollowing,
  onSelectPlay,
  onSelectMatches,
  onOpenClubProfile,
  onOpenPlayerProfile,
  onSelectMatch,
}) {
  const [leagueId, setLeagueId] = useState("EPL");
  const [season, setSeason] = useState("26/27");
  const [seasonMenuOpen, setSeasonMenuOpen] = useState(false);
  const [subTab, setSubTab] = useState("Tables");
  const [tableMode, setTableMode] = useState("Actual");
  const [tableScope, setTableScope] = useState("Total");
  const [scopeMenuOpen, setScopeMenuOpen] = useState(false);
  const [fixtureFilter, setFixtureFilter] = useState("All");
  const [storeVersion, setStoreVersion] = useState(0);
  const [leaguesVersion, setLeaguesVersion] = useState(0);
  const [loading, setLoading] = useState(false);

  const statsLeagues = useMemo(() => {
    void leaguesVersion;
    return getStatsLeagues();
  }, [leaguesVersion]);

  useEffect(() => {
    const unsubStats = subscribeOfflineStats(() => setStoreVersion((v) => v + 1));
    const unsubLeagues = subscribeManagedLeagues(() => setLeaguesVersion((v) => v + 1));
    void syncManagedLeagues();
    return () => {
      unsubStats();
      unsubLeagues();
    };
  }, []);

  useEffect(() => {
    if (statsLeagues.length > 0 && !statsLeagues.some((l) => l.id === leagueId)) {
      setLeagueId(statsLeagues[0].id);
    }
  }, [statsLeagues, leagueId]);

  const bundle = useMemo(() => {
    void storeVersion;
    return getOfflineLeagueStats(leagueId, season);
  }, [leagueId, season, storeVersion]);

  useEffect(() => {
    let active = true;
    const cached = getOfflineLeagueStats(leagueId, season);
    setLoading(!cached);
    fetchAndCacheLeagueStats(leagueId, season, false).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [leagueId, season]);

  const { dragOffset, swipeHandlers } = useHorizontalTabSwipe(SUB_TABS, subTab, setSubTab);

  const availableSeasons = useMemo(() => {
    if (bundle?.availableSeasons?.length > 0) return bundle.availableSeasons;
    return ["26/27", "25/26"];
  }, [bundle?.availableSeasons]);

  const filteredFixtures = useMemo(() => {
    const list = bundle?.fixtures || [];
    if (fixtureFilter === "Live") return list.filter((f) => f.status === "live");
    if (fixtureFilter === "Results") return list.filter((f) => f.status === "finished");
    if (fixtureFilter === "Upcoming") return list.filter((f) => f.status === "upcoming");
    return list;
  }, [bundle?.fixtures, fixtureFilter]);

  const legendDots = useMemo(() => {
    if (bundle?.legend?.length > 0) return bundle.legend;
    return [
      { zone: "ucl", label: "UCL Qualification" },
      { zone: "uel", label: "UEL Qualification" },
      { zone: "relegation", label: "Relegation" },
    ];
  }, [bundle?.legend]);

  // Resolve active table rows for Actual / Prediction across Total / Home / Away
  const activeStandingsRows = useMemo(() => {
    if (!bundle) return [];
    if (tableMode === "Prediction") {
      if (tableScope === "Home") return bundle.predictionTable?.home || bundle.predictionTable?.total || bundle.table || [];
      if (tableScope === "Away") return bundle.predictionTable?.away || bundle.predictionTable?.total || bundle.table || [];
      return bundle.predictionTable?.total || bundle.table || [];
    }
    if (tableScope === "Home") return bundle.homeTable?.length ? bundle.homeTable : bundle.table || [];
    if (tableScope === "Away") return bundle.awayTable?.length ? bundle.awayTable : bundle.table || [];
    return bundle.table || [];
  }, [bundle, tableMode, tableScope]);

  // Resolve Expectations (xG / xGA / xGD / xPts) scaled cleanly for Total / Home / Away
  const activeExpectationsRows = useMemo(() => {
    if (!bundle) return [];
    const baseXg = bundle.xgTable?.length ? bundle.xgTable : [];
    if (tableScope === "Total") return baseXg;

    const sideList = tableScope === "Home" ? bundle.homeTable || [] : bundle.awayTable || [];
    const sideByTeam = new Map(sideList.map((r) => [r.name.toLowerCase(), r]));
    const totByTeam = new Map((bundle.table || []).map((r) => [r.name.toLowerCase(), r]));

    const scaled = baseXg.map((row) => {
      const side = sideByTeam.get(row.name.toLowerCase());
      const tot = totByTeam.get(row.name.toLowerCase());
      const playedRatio =
        side && tot && tot.played > 0 ? side.played / tot.played : 0.5;
      const gfRatio =
        side && tot && tot.goalsFor > 0
          ? side.goalsFor / tot.goalsFor
          : tableScope === "Home"
            ? 0.55
            : 0.45;
      const gaRatio =
        side && tot && tot.goalsAgainst > 0
          ? side.goalsAgainst / tot.goalsAgainst
          : tableScope === "Home"
            ? 0.43
            : 0.57;
      const ptsRatio =
        side && tot && tot.points > 0
          ? side.points / tot.points
          : tableScope === "Home"
            ? 0.57
            : 0.43;

      const xg = Math.round(row.xg * gfRatio * 10) / 10;
      const xgConceded = Math.round(row.xgConceded * gaRatio * 10) / 10;
      const xPoints = Math.round(row.xPoints * ptsRatio * 10) / 10;
      return {
        ...row,
        played: side?.played ?? Math.max(1, Math.round(row.played * playedRatio)),
        xg,
        xgConceded,
        xGd: Math.round((xg - xgConceded) * 10) / 10,
        xPoints,
      };
    });

    scaled.sort((a, b) => b.xPoints - a.xPoints || b.xGd - a.xGd);
    return scaled.map((r, idx) => ({
      ...r,
      rank: idx + 1,
      zone:
        idx < 4
          ? "ucl"
          : idx < 6
            ? "uel"
            : idx >= Math.max(scaled.length - 3, 15)
              ? "relegation"
              : null,
    }));
  }, [bundle, tableScope]);

  // Fallback derived Positions & Outcomes when bundle only has legacy table locally
  const positionsList = useMemo(() => {
    if (bundle?.positions?.length) return bundle.positions;
    const rows = bundle?.table || [];
    return rows.map((r, idx) => {
      const rank = r.rank || idx + 1;
      const p1 = rank === 1 ? 62.4 : rank === 2 ? 21.8 : rank === 3 ? 9.5 : rank === 4 ? 4.1 : rank <= 6 ? 1.1 : 0;
      const p2 = rank === 1 ? 22.1 : rank === 2 ? 36.4 : rank === 3 ? 21.0 : rank === 4 ? 11.2 : rank <= 6 ? 3.4 : 0;
      const p3 = rank === 1 ? 9.4 : rank === 2 ? 21.5 : rank === 3 ? 29.2 : rank === 4 ? 19.6 : rank <= 7 ? 5.8 : 0.4;
      const p4 = rank === 1 ? 3.8 : rank === 2 ? 11.4 : rank === 3 ? 18.6 : rank === 4 ? 26.4 : rank <= 8 ? 9.2 : 0.8;
      return {
        rank,
        teamId: r.teamId,
        externalId: r.externalId,
        name: r.name,
        shortName: r.shortName || r.name,
        logo: r.logo,
        xPos: rank,
        p1,
        p2,
        p3,
        p4,
        top4: Math.min(99.8, Math.round((p1 + p2 + p3 + p4) * 10) / 10),
        relegation: rank >= 18 ? 64.2 : rank >= 16 ? 21.5 : 1.2,
      };
    });
  }, [bundle?.positions, bundle?.table]);

  const outcomesList = useMemo(() => {
    if (bundle?.outcomes?.length) return bundle.outcomes;
    return positionsList.map((p, idx) => {
      const uclPct = p.top4;
      const relPct = p.relegation;
      const uelPct = Math.max(0, Math.min(100 - uclPct - relPct, p.rank >= 4 && p.rank <= 8 ? 28 : 4));
      const midPct = Math.max(0, Math.round((100 - uclPct - uelPct - relPct) * 10) / 10);
      return {
        rank: idx + 1,
        teamId: p.teamId,
        externalId: p.externalId,
        name: p.name,
        shortName: p.shortName,
        logo: p.logo,
        winnersPct: p.p1,
        uclPct,
        uelPct,
        midPct,
        relegationPct: relPct,
        likelyFinish:
          p.p1 >= 40
            ? "Title Favourite"
            : uclPct >= 50
              ? "UCL Qualification"
              : relPct >= 45
                ? "Relegation Battle"
                : uelPct >= 20 || p.rank <= 8
                  ? "European Race"
                  : "Mid-Table",
      };
    });
  }, [bundle?.outcomes, positionsList]);

  return (
    <div
      className="min-h-screen bg-[#121212] text-white"
      onClick={() => {
        if (seasonMenuOpen) setSeasonMenuOpen(false);
        if (scopeMenuOpen) setScopeMenuOpen(false);
      }}
      {...swipeHandlers}
    >
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212] pb-24">
        {/* Sticky Top Container: Header bar + separate Linear League Pills & Sub-Tabs */}
        <div className="sticky top-0 z-30 bg-[#121212] pt-[env(safe-area-inset-top)]">
          <header className="border-b border-white/[0.06] bg-[#121212]">
            <div className="flex h-12 items-center justify-between px-3">
              <button
                type="button"
                aria-label="Back"
                onClick={() => (onBack ? onBack() : onSelectNews?.())}
                className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
              >
                <ChevronLeft className="h-6 w-6 stroke-[2.3]" />
              </button>

              <h1 className="font-heading text-[18px] font-extrabold tracking-tight text-white">
                Statistics
              </h1>

              <div className="w-10" aria-hidden="true" />
            </div>
          </header>

          {/* Linear Navigation Bars (Strictly OUTSIDE <header> so Header Theme never overrides them) */}
          <div className="border-b border-white/[0.06] bg-[#121212] pt-2">
            {/* Row 1: League Pills */}
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-3 pb-2 pt-0.5">
              {statsLeagues.map((lg) => {
                const isActive = leagueId === lg.id;
                return (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => {
                      setLeagueId(lg.id);
                      setSeasonMenuOpen(false);
                      setScopeMenuOpen(false);
                    }}
                    data-pill-surface={!isActive ? "true" : undefined}
                    className={`flex h-8 shrink-0 items-center justify-center rounded-lg px-3 text-[12px] whitespace-nowrap transition-colors ${
                      isActive
                        ? "bg-[#16a34a] font-extrabold text-white shadow-sm"
                        : "border border-white/[0.08] bg-[#1a1a1a] font-semibold text-white/80 hover:bg-[#222222] hover:text-white"
                    }`}
                  >
                    {lg.label}
                  </button>
                );
              })}
            </div>

            {/* Row 2: Season Selector + Sub-Tabs (Tables | Positions | Outcome | Players | Teams | Fixtures) */}
            <div className="relative flex items-center gap-1.5 px-3 pb-2">
              <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    setSeasonMenuOpen((v) => !v);
                    setScopeMenuOpen(false);
                  }}
                  aria-label="Select season"
                  data-pill-surface="true"
                  className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.08] bg-[#1c1c1c] px-2.5 text-[12px] font-extrabold text-white whitespace-nowrap transition-colors hover:bg-[#262626]"
                >
                  <span className="tabular-nums">{season}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-white/80" />
                </button>

                {seasonMenuOpen && (
                  <div
                    data-dropdown-surface="true"
                    className="absolute left-0 top-9 z-50 min-w-[112px] overflow-hidden rounded-xl border border-white/10 bg-[#1E1E1E] py-1 shadow-xl"
                  >
                    {availableSeasons.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setSeason(s);
                          setSeasonMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-[13px] font-bold tabular-nums transition-colors hover:bg-white/5 ${
                          s === season ? "text-[#22c55e]" : "text-white/85"
                        }`}
                      >
                        <span data-active-tab={s === season ? "true" : undefined}>{s}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
                {SUB_TABS.map((t) => {
                  const isActive = subTab === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setSubTab(t);
                        setSeasonMenuOpen(false);
                        setScopeMenuOpen(false);
                      }}
                      data-pill-surface={!isActive ? "true" : undefined}
                      className={`relative flex h-8 shrink-0 items-center justify-center rounded-lg px-2.5 text-[12px] font-bold whitespace-nowrap transition-colors ${
                        isActive
                          ? "border border-[#22c55e]/55 bg-[#112618] text-[#22c55e]"
                          : "border border-white/[0.08] bg-[#1a1a1a] text-white/80 hover:text-white"
                      }`}
                    >
                      <span data-active-tab={isActive ? "true" : undefined}>{t}</span>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 left-1 right-1 h-[2.5px] rounded-full bg-[#22c55e]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 3: Rendered ONLY when Tables tab is active (Actual | Expectations | Prediction | Total v) */}
            {subTab === "Tables" && (
              <div className="relative grid grid-cols-4 items-center gap-1.5 px-3 pb-2.5 pt-0.5">
                {TABLE_MODES.map((mode) => {
                  const isActive = tableMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setTableMode(mode);
                        setScopeMenuOpen(false);
                      }}
                      data-pill-surface={!isActive ? "true" : undefined}
                      className={`flex h-8 items-center justify-center rounded-lg px-1 text-[11.5px] font-bold whitespace-nowrap transition-colors ${
                        isActive
                          ? "bg-[#16a34a] text-white shadow-sm"
                          : "border border-white/[0.08] bg-[#1a1a1a] text-white/85 hover:bg-[#222222] hover:text-white"
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}

                {/* Total / Home / Away Dropdown Button */}
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Filter table by Total, Home, or Away"
                    onClick={() => {
                      setScopeMenuOpen((v) => !v);
                      setSeasonMenuOpen(false);
                    }}
                    data-pill-surface={tableScope === "Total" ? "true" : undefined}
                    className={`flex h-8 w-full items-center justify-center gap-1 rounded-lg px-1.5 text-[11.5px] font-bold whitespace-nowrap transition-colors ${
                      tableScope !== "Total"
                        ? "bg-[#16a34a] text-white shadow-sm"
                        : "border border-white/[0.08] bg-[#1a1a1a] text-white hover:bg-[#242424]"
                    }`}
                  >
                    <span>{tableScope}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-85" />
                  </button>

                  {scopeMenuOpen && (
                    <div
                      data-dropdown-surface="true"
                      className="absolute right-0 top-9 z-50 min-w-[116px] overflow-hidden rounded-xl border border-white/10 bg-[#1E1E1E] py-1 shadow-xl"
                    >
                      {TABLE_SCOPES.map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => {
                            setTableScope(sc);
                            setScopeMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between px-3.5 py-2 text-left text-[12.5px] font-bold transition-colors hover:bg-white/5 ${
                            tableScope === sc ? "text-[#22c55e]" : "text-white/85"
                          }`}
                        >
                          <span data-active-tab={tableScope === sc ? "true" : undefined}>{sc}</span>
                          {tableScope === sc && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Body */}
        <main
          className="flex-1 transition-transform duration-150 ease-out"
          style={dragOffset ? { transform: `translateX(${dragOffset}px)` } : undefined}
        >
          {!bundle && loading ? (
            <div className="space-y-1.5 p-3">
              {Array.from({ length: 12 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 w-full animate-pulse rounded-lg bg-[#1E1E1E]"
                />
              ))}
            </div>
          ) : !bundle ? (
            <div className="mx-4 mt-10 rounded-2xl border border-white/[0.06] bg-[#1E1E1E] p-6 text-center">
              <Shield className="mx-auto h-7 w-7 text-white/40" />
              <p className="mt-2 text-[14px] font-bold text-white">
                Stats unavailable right now
              </p>
              <p className="mt-1 text-[12px] text-white/55">
                Reconnect briefly to download the latest {leagueId} standings and stats.
              </p>
            </div>
          ) : subTab === "Tables" ? (
            tableMode === "Expectations" ? (
              <div>
                {/* Expectations Table Header (xG / xGA / xGD / xPts) */}
                <div className="grid grid-cols-[24px_minmax(0,1fr)_28px_42px_42px_44px_44px] items-center gap-0.5 border-b border-white/10 bg-[#121212] px-2.5 py-2 text-center text-[11px] font-bold text-white/75">
                  <span>#</span>
                  <span className="pl-1.5 text-left">Team</span>
                  <span>P</span>
                  <span>xG</span>
                  <span>xGA</span>
                  <span>xGD</span>
                  <span>xPts</span>
                </div>

                <div className="divide-y divide-[#121212]">
                  {activeExpectationsRows.map((row) => {
                    const rowTint =
                      row.zone === "ucl"
                        ? "bg-[#11263c]"
                        : row.zone === "uel"
                          ? "bg-[#2d2b15]"
                          : row.zone === "relegation"
                            ? "bg-[#3c1517]"
                            : "bg-[#141414]";

                    return (
                      <button
                        key={`xg-${row.rank}-${row.name}`}
                        type="button"
                        data-standing-zone={row.zone || undefined}
                        onClick={() =>
                          onOpenClubProfile?.(
                            resolveCatalogClub(row.name, row.logo, row.externalId, leagueId)
                          )
                        }
                        className={`grid min-h-[44px] w-full grid-cols-[24px_minmax(0,1fr)_28px_42px_42px_44px_44px] items-center gap-0.5 px-2.5 py-1.5 text-center text-[12.5px] tabular-nums transition-opacity hover:opacity-90 ${rowTint}`}
                      >
                        <span className="font-bold text-white">{row.rank}</span>

                        <span className="flex min-w-0 items-center gap-2 pl-1 text-left">
                          <CrestBadge logo={row.logo} name={row.name} sizeClass="h-5 w-5" />
                          <span className="truncate text-[13px] font-semibold text-white">
                            {row.shortName || row.name}
                          </span>
                        </span>

                        <span className="text-white/90">{row.played}</span>
                        <span className="text-white/90">{row.xg.toFixed(1)}</span>
                        <span className="text-white/90">{row.xgConceded.toFixed(1)}</span>
                        <span className="text-white/90">
                          {row.xGd > 0 ? `+${row.xGd.toFixed(1)}` : row.xGd.toFixed(1)}
                        </span>
                        <span className="font-extrabold text-white">{row.xPoints.toFixed(1)}</span>
                      </button>
                    );
                  })}
                </div>

                {legendDots.length > 0 && (
                  <div
                    data-pill-surface="true"
                    className="mx-2.5 mt-2.5 flex flex-wrap items-center justify-around gap-3 rounded-xl border border-white/[0.06] bg-[#1a1a1a] px-3 py-3 text-[11.5px] font-medium text-white/85"
                  >
                    {legendDots.map((item) => {
                      const dotColor =
                        item.zone === "ucl"
                          ? "bg-[#2563eb]"
                          : item.zone === "uel"
                            ? "bg-[#eab308]"
                            : "bg-[#ef4444]";
                      return (
                        <div key={item.label} className="flex items-center gap-2">
                          <span
                            data-preserve-dark="true"
                            className={`h-3 w-3 shrink-0 rounded-full ${dotColor}`}
                          />
                          <span>{item.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div>
                {tableMode === "Prediction" && (
                  <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161616] px-3 py-1.5 text-[11px] font-semibold text-white/70">
                    <span>Projected Season Standings ({tableScope})</span>
                    <span className="flex items-center gap-1.5 text-[#22c55e]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                      Opta Supercomputer
                    </span>
                  </div>
                )}

                {/* Table Header */}
                <div className="grid grid-cols-[24px_minmax(0,1fr)_22px_22px_22px_22px_24px_24px_30px_30px] items-center gap-0.5 border-b border-white/10 bg-[#121212] px-2.5 py-2 text-center text-[11px] font-bold text-white/75">
                  <span>#</span>
                  <span className="pl-1.5 text-left">Team</span>
                  <span>P</span>
                  <span>W</span>
                  <span>D</span>
                  <span>L</span>
                  <span>F</span>
                  <span>A</span>
                  <span>GD</span>
                  <span>Pts</span>
                </div>

                {/* Standings Rows */}
                <div className="divide-y divide-[#121212]">
                  {activeStandingsRows.map((row) => {
                    const rowTint =
                      row.zone === "ucl"
                        ? "bg-[#11263c]"
                        : row.zone === "uel"
                          ? "bg-[#2d2b15]"
                          : row.zone === "relegation"
                            ? "bg-[#3c1517]"
                            : "bg-[#141414]";

                    return (
                      <button
                        key={`${tableMode}-${tableScope}-${row.rank}-${row.name}`}
                        type="button"
                        data-standing-zone={row.zone || undefined}
                        onClick={() =>
                          onOpenClubProfile?.(
                            resolveCatalogClub(row.name, row.logo, row.externalId, leagueId)
                          )
                        }
                        className={`grid min-h-[44px] w-full grid-cols-[24px_minmax(0,1fr)_22px_22px_22px_22px_24px_24px_30px_30px] items-center gap-0.5 px-2.5 py-1.5 text-center text-[12.5px] tabular-nums transition-opacity hover:opacity-90 ${rowTint}`}
                      >
                        <span className="font-bold text-white">{row.rank}</span>

                        <span className="flex min-w-0 items-center gap-2 pl-1 text-left">
                          <CrestBadge logo={row.logo} name={row.name} sizeClass="h-5 w-5" />
                          <span className="truncate text-[13px] font-semibold text-white">
                            {row.shortName || row.name}
                          </span>
                        </span>

                        <span className="text-white/90">{row.played}</span>
                        <span className="text-white/90">{row.wins}</span>
                        <span className="text-white/90">{row.draws}</span>
                        <span className="text-white/90">{row.losses}</span>
                        <span className="text-white/90">{row.goalsFor}</span>
                        <span className="text-white/90">{row.goalsAgainst}</span>
                        <span className="text-white/90">
                          {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                        </span>
                        <span className="font-extrabold text-white">{row.points}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Qualification / Relegation Legend Bar */}
                {legendDots.length > 0 && (
                  <div
                    data-pill-surface="true"
                    className="mx-2.5 mt-2.5 flex flex-wrap items-center justify-around gap-3 rounded-xl border border-white/[0.06] bg-[#1a1a1a] px-3 py-3 text-[11.5px] font-medium text-white/85"
                  >
                    {legendDots.map((item) => {
                      const dotColor =
                        item.zone === "ucl"
                          ? "bg-[#2563eb]"
                          : item.zone === "uel"
                            ? "bg-[#eab308]"
                            : "bg-[#ef4444]";
                      return (
                        <div key={item.label} className="flex items-center gap-2">
                          <span
                            data-preserve-dark="true"
                            className={`h-3 w-3 shrink-0 rounded-full ${dotColor}`}
                          />
                          <span>{item.label}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )
          ) : subTab === "Positions" ? (
            <div>
              <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161616] px-3 py-2 text-[11px] font-semibold text-white/75">
                <span>Opta Supercomputer • Position Odds</span>
                <span className="text-[10.5px] text-[#22c55e]">theanalyst.com</span>
              </div>

              <div className="grid grid-cols-[22px_minmax(0,1fr)_36px_42px_42px_42px_42px_44px] items-center gap-0.5 border-b border-white/10 bg-[#121212] px-2 py-2 text-center text-[10.5px] font-bold text-white/75">
                <span>#</span>
                <span className="pl-1 text-left">Team</span>
                <span>xPos</span>
                <span>1st</span>
                <span>2nd</span>
                <span>3rd</span>
                <span>4th</span>
                <span>Top 4</span>
              </div>

              <div className="divide-y divide-[#121212]">
                {positionsList.map((pos) => (
                  <button
                    key={`pos-${pos.rank}-${pos.name}`}
                    type="button"
                    onClick={() =>
                      onOpenClubProfile?.(
                        resolveCatalogClub(pos.name, pos.logo, pos.externalId, leagueId)
                      )
                    }
                    className="grid min-h-[44px] w-full grid-cols-[22px_minmax(0,1fr)_36px_42px_42px_42px_42px_44px] items-center gap-0.5 bg-[#141414] px-2 py-1.5 text-center text-[11px] tabular-nums transition-colors hover:bg-[#1c1c1c]"
                  >
                    <span className="font-bold text-white/80">{pos.rank}</span>

                    <span className="flex min-w-0 items-center gap-1.5 pl-1 text-left">
                      <CrestBadge logo={pos.logo} name={pos.name} sizeClass="h-4 w-4" />
                      <span className="truncate text-[12px] font-semibold text-white">
                        {pos.shortName || pos.name}
                      </span>
                    </span>

                    <span className="font-semibold text-white/75">{Number(pos.xPos || pos.rank).toFixed(1)}</span>

                    {[pos.p1, pos.p2, pos.p3, pos.p4].map((val, colIdx) => {
                      const pct = Number(val || 0);
                      const isHot = pct >= 25;
                      const isWarm = pct >= 5;
                      return (
                        <span
                          key={colIdx}
                          data-preserve-dark={isHot ? "true" : undefined}
                          className={`mx-0.5 rounded py-1 text-[10.5px] font-bold ${
                            isHot
                              ? "bg-[#16a34a] text-white"
                              : isWarm
                                ? "bg-[#16a34a]/20 text-[#4ade80]"
                                : "text-white/45"
                          }`}
                        >
                          {formatHeatPct(pct)}
                        </span>
                      );
                    })}

                    <span className="font-extrabold text-white">
                      {pos.top4 > 0.1 ? `${Number(pos.top4).toFixed(0)}%` : "—"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : subTab === "Outcome" ? (
            <div>
              <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#161616] px-3 py-2 text-[11px] font-semibold text-white/75">
                <span>Opta Supercomputer • Season Outcome</span>
                <span className="text-[10.5px] text-[#22c55e]">theanalyst.com</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#141414] px-3 py-2 text-[10.5px] font-semibold text-white/75">
                <span className="flex items-center gap-1.5">
                  <span data-preserve-dark="true" className="h-2.5 w-2.5 rounded-full bg-[#2563eb]" />
                  UCL
                </span>
                <span className="flex items-center gap-1.5">
                  <span data-preserve-dark="true" className="h-2.5 w-2.5 rounded-full bg-[#eab308]" />
                  UEL
                </span>
                <span className="flex items-center gap-1.5">
                  <span data-preserve-dark="true" className="h-2.5 w-2.5 rounded-full bg-[#64748b]" />
                  Mid-Table
                </span>
                <span className="flex items-center gap-1.5">
                  <span data-preserve-dark="true" className="h-2.5 w-2.5 rounded-full bg-[#ef4444]" />
                  Relegation
                </span>
              </div>

              <div className="grid grid-cols-[22px_minmax(0,1fr)_46px_46px_46px_96px] items-center gap-1 border-b border-white/10 bg-[#121212] px-2.5 py-2 text-center text-[10.5px] font-bold text-white/75">
                <span>#</span>
                <span className="pl-1 text-left">Team</span>
                <span>Win %</span>
                <span>UCL %</span>
                <span>Rel %</span>
                <span className="text-right">Likely Finish</span>
              </div>

              <div className="divide-y divide-[#121212]">
                {outcomesList.map((out) => (
                  <button
                    key={`out-${out.rank}-${out.name}`}
                    type="button"
                    onClick={() =>
                      onOpenClubProfile?.(
                        resolveCatalogClub(out.name, out.logo, out.externalId, leagueId)
                      )
                    }
                    className="grid min-h-[48px] w-full grid-cols-[22px_minmax(0,1fr)_46px_46px_46px_96px] items-center gap-1 bg-[#141414] px-2.5 py-2 text-center text-[11px] tabular-nums transition-colors hover:bg-[#1c1c1c]"
                  >
                    <span className="font-bold text-white/80">{out.rank}</span>

                    <span className="flex min-w-0 items-center gap-1.5 pl-1 text-left">
                      <CrestBadge logo={out.logo} name={out.name} sizeClass="h-4 w-4" />
                      <span className="truncate text-[12px] font-semibold text-white">
                        {out.shortName || out.name}
                      </span>
                    </span>

                    <span className="font-bold text-white">
                      {out.winnersPct > 0.1 ? `${Number(out.winnersPct).toFixed(1)}%` : "—"}
                    </span>
                    <span className="font-semibold text-white/85">
                      {out.uclPct > 0.1 ? `${Number(out.uclPct).toFixed(0)}%` : "—"}
                    </span>
                    <span className="font-semibold text-white/85">
                      {out.relegationPct > 0.1 ? `${Number(out.relegationPct).toFixed(0)}%` : "—"}
                    </span>

                    <div className="flex flex-col items-end gap-1">
                      <div
                        data-stat-track="true"
                        className="flex h-2 w-full overflow-hidden rounded-full bg-[#262626]"
                      >
                        {out.uclPct > 0 && (
                          <span
                            data-preserve-dark="true"
                            style={{ width: `${out.uclPct}%` }}
                            className="h-full bg-[#2563eb]"
                          />
                        )}
                        {out.uelPct > 0 && (
                          <span
                            data-preserve-dark="true"
                            style={{ width: `${out.uelPct}%` }}
                            className="h-full bg-[#eab308]"
                          />
                        )}
                        {out.midPct > 0 && (
                          <span
                            data-preserve-dark="true"
                            style={{ width: `${out.midPct}%` }}
                            className="h-full bg-[#64748b]"
                          />
                        )}
                        {out.relegationPct > 0 && (
                          <span
                            data-preserve-dark="true"
                            style={{ width: `${out.relegationPct}%` }}
                            className="h-full bg-[#ef4444]"
                          />
                        )}
                      </div>
                      <span className="truncate text-[9.5px] font-semibold text-white/65">
                        {out.likelyFinish}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : subTab === "Players" ? (
            <div className="space-y-3 p-3">
              {(!bundle.playerStats || bundle.playerStats.length === 0) ? (
                <div className="rounded-xl bg-[#1E1E1E] p-6 text-center text-[13px] text-white/60">
                  No player statistics published for this season yet.
                </div>
              ) : (
                bundle.playerStats.map((cat) => (
                  <div
                    key={cat.key}
                    className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#1E1E1E]"
                  >
                    <div className="border-b border-[#121212] px-4 py-2.5 text-[12px] font-extrabold uppercase tracking-wider text-white/75">
                      {cat.title}
                    </div>
                    <div className="divide-y divide-[#121212]">
                      {cat.entries.map((entry, idx) => (
                        <button
                          key={`${cat.key}-${entry.playerId}-${idx}`}
                          type="button"
                          onClick={() =>
                            onOpenPlayerProfile?.({
                              id: entry.playerId,
                              externalId: entry.externalId,
                              name: entry.name,
                              shortName: entry.name,
                              clubId: entry.teamId,
                              clubName: entry.teamName,
                              league: leagueId,
                              photoUrl: entry.photoUrl,
                            })
                          }
                          className="flex min-h-[54px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors hover:bg-white/[0.03]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="w-5 shrink-0 text-center text-[12px] font-bold text-white/55 tabular-nums">
                              {idx + 1}
                            </span>
                            <PlayerMiniAvatar photoUrl={entry.photoUrl} name={entry.name} />
                            <div className="min-w-0">
                              <span className="block truncate text-[13.5px] font-bold text-white">
                                {entry.name}
                              </span>
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <CrestBadge
                                  logo={entry.teamLogo}
                                  name={entry.teamName}
                                  sizeClass="h-3.5 w-3.5"
                                />
                                <span className="truncate text-[11px] font-medium text-white/60">
                                  {entry.teamName}
                                </span>
                              </div>
                            </div>
                          </div>

                          <span
                            data-preserve-dark="true"
                            className="shrink-0 rounded-lg bg-[#161616] px-2.5 py-1 text-[13px] font-extrabold text-[#4ade80] tabular-nums"
                          >
                            {entry.value}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : subTab === "Teams" ? (
            <div className="space-y-3 p-3">
              {(!bundle.teamStats || bundle.teamStats.length === 0) ? (
                <div className="rounded-xl bg-[#1E1E1E] p-6 text-center text-[13px] text-white/60">
                  No team statistics available yet.
                </div>
              ) : (
                bundle.teamStats.map((cat) => (
                  <div
                    key={cat.key}
                    className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#1E1E1E]"
                  >
                    <div className="border-b border-[#121212] px-4 py-2.5 text-[12px] font-extrabold uppercase tracking-wider text-white/75">
                      {cat.title}
                    </div>
                    <div className="divide-y divide-[#121212]">
                      {cat.entries.map((entry, idx) => (
                        <button
                          key={`${cat.key}-${entry.teamId}-${idx}`}
                          type="button"
                          onClick={() =>
                            onOpenClubProfile?.(
                              resolveCatalogClub(
                                entry.name,
                                entry.logo,
                                entry.externalId,
                                leagueId
                              )
                            )
                          }
                          className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors hover:bg-white/[0.03]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="w-5 shrink-0 text-center text-[12px] font-bold text-white/55 tabular-nums">
                              {idx + 1}
                            </span>
                            <CrestBadge
                              logo={entry.logo}
                              name={entry.name}
                              sizeClass="h-6 w-6"
                            />
                            <span className="truncate text-[13.5px] font-bold text-white">
                              {entry.name}
                            </span>
                          </div>
                          <span
                            data-preserve-dark="true"
                            className="shrink-0 rounded-lg bg-[#161616] px-2.5 py-1 text-[13px] font-extrabold text-white tabular-nums"
                          >
                            {entry.value}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div>
              {/* Fixtures Sub-filter */}
              <div className="grid grid-cols-4 gap-1.5 border-b border-white/[0.06] bg-[#121212] px-3 py-2">
                {["All", "Live", "Results", "Upcoming"].map((f) => {
                  const isActive = fixtureFilter === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFixtureFilter(f)}
                      data-pill-surface={!isActive ? "true" : undefined}
                      className={`flex h-7 items-center justify-center rounded-lg px-1.5 text-[11.5px] font-bold whitespace-nowrap transition-colors ${
                        isActive
                          ? "bg-[#16a34a] text-white"
                          : "border border-white/[0.08] bg-[#1E1E1E] text-white/75 hover:text-white"
                      }`}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>

              {filteredFixtures.length === 0 ? (
                <div className="mx-3 mt-4 rounded-xl bg-[#1E1E1E] p-6 text-center text-[13px] text-white/60">
                  No {fixtureFilter.toLowerCase()} fixtures found for {leagueId} {season}.
                </div>
              ) : (
                <div className="divide-y divide-[#121212] bg-[#1E1E1E]">
                  {filteredFixtures.map((fx) => {
                    const isLive = fx.status === "live";
                    const isFinished = fx.status === "finished";
                    return (
                      <div
                        key={fx.id}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          onSelectMatch?.({
                            ...fx,
                            leagueName: fx.competition || leagueId,
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            onSelectMatch?.({
                              ...fx,
                              leagueName: fx.competition || leagueId,
                            });
                          }
                        }}
                        className="cursor-pointer px-3.5 py-3 transition-colors hover:bg-white/[0.03]"
                      >
                        <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold text-white/50">
                          <span>
                            {fx.dateLabel || "TBD"}
                            {fx.roundLabel ? ` · ${fx.roundLabel}` : ""}
                          </span>
                          {isLive ? (
                            <span
                              data-preserve-dark="true"
                              className="inline-flex items-center gap-1 font-extrabold text-[#22c55e]"
                            >
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
                              LIVE {fx.minuteText}
                            </span>
                          ) : isFinished ? (
                            <span className="font-bold text-white/60">FT</span>
                          ) : (
                            <span>{fx.timeLabel || "TBD"}</span>
                          )}
                        </div>

                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenClubProfile?.(
                                resolveCatalogClub(
                                  fx.home.name,
                                  fx.home.logo,
                                  fx.home.externalId,
                                  leagueId
                                )
                              );
                            }}
                            className="flex min-w-0 items-center justify-end gap-1.5 text-right"
                          >
                            <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">
                              {fx.home.shortName || fx.home.name}
                            </span>
                            <CrestBadge
                              logo={fx.home.logo}
                              name={fx.home.name}
                              sizeClass="h-5 w-5"
                            />
                          </button>

                          <div className="min-w-[54px] text-center text-[13.5px] font-extrabold tabular-nums">
                            {isLive ? (
                              <span data-preserve-dark="true" className="text-[#22c55e]">
                                {fx.home.score ?? 0} - {fx.away.score ?? 0}
                              </span>
                            ) : isFinished ? (
                              <span className="text-white">
                                {fx.home.score ?? 0} - {fx.away.score ?? 0}
                              </span>
                            ) : (
                              <span className="text-[12px] font-semibold text-white/80">
                                {fx.timeLabel || "vs"}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenClubProfile?.(
                                resolveCatalogClub(
                                  fx.away.name,
                                  fx.away.logo,
                                  fx.away.externalId,
                                  leagueId
                                )
                              );
                            }}
                            className="flex min-w-0 items-center justify-start gap-1.5 text-left"
                          >
                            <CrestBadge
                              logo={fx.away.logo}
                              name={fx.away.name}
                              sizeClass="h-5 w-5"
                            />
                            <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">
                              {fx.away.shortName || fx.away.name}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <BottomNav
        activeTab="stats"
        favoriteClub={favoriteClub}
        onSelectNews={onSelectNews}
        onSelectStats={() => {}}
        onSelectFollowing={onSelectFollowing}
        onSelectPlay={onSelectPlay}
        onSelectMatches={onSelectMatches}
      />
    </div>
  );
}
