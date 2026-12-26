import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Search, SearchX, X } from "lucide-react";
import {
  fetchFollowPlayersFeed,
  fetchLeaguePlayersPage,
  getCachedPlayersFeed,
  preloadPlayerPhotos,
  searchFollowPlayers,
} from "@/src/data/followPlayers";
import {
  searchOfflinePlayers,
  subscribeOfflinePlayers,
} from "@/src/data/offlinePlayerStore";

function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function PlayerPortraitCircle({ player, selected }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative flex h-[46px] w-[46px] shrink-0 items-end justify-center overflow-hidden rounded-full border-[1.5px] transition-colors ${
        selected ? "border-[#22c55e]" : "border-white/25"
      }`}
      style={{ backgroundColor: player.clubColor || "#1E40AF" }}
    >
      {/* Subtle depth highlight so player/manager cutout pops against their club's primary color */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/15 via-transparent to-black/25"
      />
      {!imgFailed && player.photoUrl ? (
        <img
          src={player.photoUrl}
          alt={player.name}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="relative z-10 h-full w-full scale-[1.06] object-cover object-top"
        />
      ) : (
        <span className="relative z-10 flex h-full w-full items-center justify-center text-[13px] font-extrabold tracking-tight text-white drop-shadow">
          {getInitials(player.shortName || player.name)}
        </span>
      )}
    </div>
  );
}

export default function FollowPlayersStep({
  selectedClubIds,
  followedPlayerIds,
  onTogglePlayer,
  onBack,
  onNext,
  onDone,
}) {
  const clubIdsArray = useMemo(() => [...selectedClubIds], [selectedClubIds]);
  const initialCached = useMemo(() => getCachedPlayersFeed(clubIdsArray), [clubIdsArray]);

  const [feed, setFeed] = useState(initialCached);
  const [loading, setLoading] = useState(!initialCached);
  const [activeLeague, setActiveLeague] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [remoteSearchResults, setRemoteSearchResults] = useState([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);

  // Full paginated roster state when browsing a specific league (all clubs + managers)
  const [leagueRoster, setLeagueRoster] = useState([]);
  const [leagueTotal, setLeagueTotal] = useState(0);
  const [leagueHasMore, setLeagueHasMore] = useState(false);
  const [loadingLeagueMore, setLoadingLeagueMore] = useState(false);

  const searchInputRef = useRef(null);
  const leaguePillRefs = useRef({});
  const loadMoreRef = useRef(null);
  const touchStartRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    const cached = getCachedPlayersFeed(clubIdsArray);
    if (cached) {
      setFeed(cached);
      setLoading(false);
    } else {
      setLoading(true);
      fetchFollowPlayersFeed(clubIdsArray)
        .then((data) => {
          if (!cancelled) {
            setFeed(data);
            setLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setLoading(false);
          }
        });
    }

    const unsubscribe = subscribeOfflinePlayers(() => {
      if (cancelled) return;
      const fresh = getCachedPlayersFeed(clubIdsArray);
      if (fresh) {
        setFeed(fresh);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [clubIdsArray]);

  const leagueTabs = useMemo(() => {
    const serverLeagues = feed?.leagues || [
      "EPL",
      "La Liga",
      "Serie A",
      "Bundesliga",
      "Ligue 1",
      "Saudi Pro League",
      "MLS",
      "Süper Lig",
    ];
    return ["All", ...serverLeagues];
  }, [feed]);

  useEffect(() => {
    leaguePillRefs.current[activeLeague]?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
      behavior: "smooth",
    });
  }, [activeLeague]);

  // Load initial roster for selected league tab (seeds instantaneously from feed section, then fetches full page)
  useEffect(() => {
    if (activeLeague === "All") {
      setLeagueRoster([]);
      setLeagueTotal(0);
      setLeagueHasMore(false);
      setLoadingLeagueMore(false);
      return;
    }

    const existingSection = (feed?.sections || []).find((s) => s.league === activeLeague);
    if (existingSection) {
      setLeagueRoster(existingSection.players || []);
      setLeagueTotal(existingSection.total || existingSection.players?.length || 0);
      setLeagueHasMore((existingSection.players?.length || 0) < (existingSection.total || 0));
    } else {
      setLeagueRoster([]);
      setLeagueTotal(0);
      setLeagueHasMore(false);
    }

    const controller = new AbortController();
    setLoadingLeagueMore(true);

    fetchLeaguePlayersPage({
      league: activeLeague,
      selectedClubIds: clubIdsArray,
      offset: 0,
      limit: 36,
      signal: controller.signal,
    })
      .then((data) => {
        setLeagueRoster(data.players || []);
        setLeagueTotal(data.total || 0);
        setLeagueHasMore(Boolean(data.hasMore));
        setLoadingLeagueMore(false);
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          setLoadingLeagueMore(false);
        }
      });

    return () => controller.abort();
  }, [activeLeague, clubIdsArray, feed]);

  const loadMoreLeaguePlayers = useCallback(() => {
    if (activeLeague === "All" || !leagueHasMore || loadingLeagueMore) return;
    setLoadingLeagueMore(true);
    fetchLeaguePlayersPage({
      league: activeLeague,
      selectedClubIds: clubIdsArray,
      offset: leagueRoster.length,
      limit: 36,
    })
      .then((data) => {
        setLeagueRoster((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const merged = [...prev];
          for (const p of data.players || []) {
            if (!seen.has(p.id)) {
              seen.add(p.id);
              merged.push(p);
            }
          }
          return merged;
        });
        setLeagueTotal(data.total || 0);
        setLeagueHasMore(Boolean(data.hasMore));
        setLoadingLeagueMore(false);
      })
      .catch(() => {
        setLoadingLeagueMore(false);
      });
  }, [activeLeague, clubIdsArray, leagueHasMore, leagueRoster.length, loadingLeagueMore]);

  // Auto infinite scroll when browsing a full league collection
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || activeLeague === "All" || !leagueHasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreLeaguePlayers();
        }
      },
      { rootMargin: "320px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeLeague, leagueHasMore, loadMoreLeaguePlayers]);

  // All currently loaded players & managers (used for 0ms instant local search feedback)
  const loadedPlayersMap = useMemo(() => {
    const map = new Map();
    for (const sec of feed?.sections || []) {
      for (const p of sec.players || []) {
        if (!map.has(p.id)) map.set(p.id, p);
      }
    }
    for (const p of leagueRoster) {
      if (!map.has(p.id)) map.set(p.id, p);
    }
    return map;
  }, [feed, leagueRoster]);

  const trimmedQuery = searchQuery.trim();

  const instantLocalMatches = useMemo(() => {
    if (!trimmedQuery) return [];
    const offline = searchOfflinePlayers(trimmedQuery, 72);
    if (offline.length > 0) return offline;
    const q = trimmedQuery.toLowerCase();
    return Array.from(loadedPlayersMap.values()).filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.shortName.toLowerCase().includes(q) ||
        p.clubName.toLowerCase().includes(q) ||
        p.league.toLowerCase().includes(q) ||
        (p.position || "").toLowerCase().includes(q)
    );
  }, [loadedPlayersMap, trimmedQuery]);

  // Full worldwide database + live global fallback search (players + managers)
  useEffect(() => {
    if (!trimmedQuery) {
      setRemoteSearchResults([]);
      setIsSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingRemote(true);

    const timer = setTimeout(() => {
      searchFollowPlayers(trimmedQuery, controller.signal)
        .then((results) => {
          setRemoteSearchResults(results);
          setIsSearchingRemote(false);
          preloadPlayerPhotos(results, 24);
        })
        .catch((err) => {
          if (err?.name !== "AbortError") {
            setIsSearchingRemote(false);
          }
        });
    }, 80);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery]);

  const combinedSearchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    if (remoteSearchResults.length > 0) return remoteSearchResults;
    return instantLocalMatches;
  }, [trimmedQuery, remoteSearchResults, instantLocalMatches]);

  const switchLeagueTab = (tab) => {
    setActiveLeague(tab);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  // Horizontal touch sweep to navigate across league tabs
  const handleTouchStart = (event) => {
    if (event.touches.length !== 1) return;
    const scroller = event.target?.closest?.(".no-scrollbar");
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event) => {
    if (!touchStartRef.current || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const idx = leagueTabs.indexOf(activeLeague);
    if (idx === -1) return;
    if (dx < 0 && idx < leagueTabs.length - 1) {
      switchLeagueTab(leagueTabs[idx + 1]);
    } else if (dx > 0 && idx > 0) {
      switchLeagueTab(leagueTabs[idx - 1]);
    }
  };

  const renderPlayerCard = (player) => {
    const selected = followedPlayerIds.has(player.id);
    return (
      <button
        key={player.id}
        type="button"
        onClick={() => onTogglePlayer(player)}
        className={`relative flex h-[92px] flex-col items-center justify-center rounded-xl border bg-[#1E1E1E] px-1.5 py-2 text-center transition-colors ${
          selected
            ? "border-[#22c55e] shadow-[0_0_10px_rgba(34,197,94,0.28)]"
            : "border-white/[0.06] hover:border-white/20"
        }`}
      >
        {selected && (
          <span className="absolute right-1 top-1 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-[#16a34a] text-white shadow">
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </span>
        )}

        {player.isManager && (
          <span className="absolute left-1 top-1 z-20 rounded bg-[#121212]/90 px-1 py-[1px] text-[7.5px] font-bold uppercase tracking-wide text-[#4ade80]">
            MGR
          </span>
        )}

        <PlayerPortraitCircle player={player} selected={selected} />

        <span className="mt-1 line-clamp-1 w-full text-[10px] font-bold leading-tight text-white">
          {player.shortName || player.name}
        </span>
        {player.clubName && (
          <span className="line-clamp-1 w-full text-[8.5px] font-medium leading-tight text-white/55">
            {player.isManager ? `${player.clubName} · Mgr` : player.clubName}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className="min-h-screen bg-[#121212] text-white"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="relative mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212]">
        {/* Fixed Header + Fixed Search Bar + Fixed League Selector (must not move or scroll) */}
        <div className="fixed top-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 bg-[#121212]">
          <header className="flex h-14 items-center justify-between gap-3 border-b border-white/10 px-4">
            <button
              type="button"
              aria-label="Back to clubs"
              onClick={onBack}
              className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
            >
              <ArrowLeft className="h-6 w-6 stroke-[2.4]" />
            </button>

            <h1 className="flex-1 text-center font-heading text-[19px] font-extrabold tracking-tight text-white">
              Follow your players
            </h1>

            <span className="w-8 shrink-0" aria-hidden="true" />
          </header>

          {/* Fixed Search Box (#1E1E1E) */}
          <div className="px-3.5 pt-2.5 pb-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-white/80" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search players, managers, clubs or leagues..."
                className="h-10 w-full rounded-full border border-white/10 bg-[#1E1E1E] pl-10 pr-10 text-[13.5px] text-white placeholder:text-white/45 focus:border-[#22c55e] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery("");
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-3 flex h-6 w-6 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Fixed League Tabs (#1E1E1E pills) */}
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3.5 pb-2.5">
            {leagueTabs.map((tab) => {
              const isActive = !trimmedQuery && activeLeague === tab;
              return (
                <button
                  key={tab}
                  ref={(el) => {
                    leaguePillRefs.current[tab] = el;
                  }}
                  type="button"
                  onClick={() => {
                    if (trimmedQuery) setSearchQuery("");
                    switchLeagueTab(tab);
                  }}
                  data-pill-surface={isActive ? undefined : "true"}
                  className={`shrink-0 rounded-full border bg-[#1E1E1E] px-3 py-1 text-[12px] font-semibold transition-colors ${
                    isActive
                      ? "border-[#22c55e] text-[#4ade80] shadow-[0_0_8px_rgba(34,197,94,0.28)]"
                      : "border-white/10 text-white/85 hover:border-white/25"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable League-Grouped Players & Managers */}
        <main className="flex-1 px-3 pb-24 pt-[152px]">
          {loading && !feed ? (
            <div className="space-y-5">
              {[0, 1, 2].map((sectionIdx) => (
                <div key={sectionIdx}>
                  <div className="mb-2.5 flex items-center gap-2">
                    <span className="h-4 w-1 rounded-full bg-[#22c55e]" />
                    <div className="h-4 w-24 animate-pulse rounded bg-[#1E1E1E]" />
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[0, 1, 2, 3].map((cardIdx) => (
                      <div
                        key={cardIdx}
                        className="flex h-[92px] flex-col items-center justify-center rounded-xl border border-white/[0.06] bg-[#1E1E1E] px-1.5 py-2"
                      >
                        <div className="h-[46px] w-[46px] animate-pulse rounded-full bg-white/10" />
                        <div className="mt-1.5 h-2.5 w-12 animate-pulse rounded bg-white/10" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : trimmedQuery ? (
            combinedSearchResults.length === 0 && !isSearchingRemote ? (
              <div className="mt-16 flex flex-col items-center gap-2 px-8 text-center">
                <SearchX className="h-8 w-8 text-white/50" />
                <p className="text-sm font-semibold text-white">No players or managers found</p>
                <p className="text-xs text-white/60">
                  Try searching by player, manager, club, or league name.
                </p>
              </div>
            ) : (
              <div>
                <div className="mb-2.5 flex items-center gap-2">
                  <span className="h-4 w-1 rounded-full bg-[#22c55e]" />
                  <h2 className="font-heading text-[15px] font-extrabold tracking-tight text-white">
                    Search Results
                  </h2>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {combinedSearchResults.map((player) => renderPlayerCard(player))}
                </div>
              </div>
            )
          ) : activeLeague !== "All" ? (
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-1 rounded-full bg-[#22c55e]" />
                  <h2 className="font-heading text-[15.5px] font-extrabold tracking-tight text-white">
                    {activeLeague}
                  </h2>
                </div>
                {leagueTotal > 0 && (
                  <span className="text-[11.5px] font-medium text-white/55">
                    {leagueTotal} players &amp; managers
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2">
                {leagueRoster.map((player) => renderPlayerCard(player))}
              </div>

              {leagueHasMore && (
                <div ref={loadMoreRef} className="mt-4 flex justify-center">
                  <button
                    type="button"
                    onClick={loadMoreLeaguePlayers}
                    disabled={loadingLeagueMore}
                    data-pill-surface="true"
                    className="rounded-full border border-white/10 bg-[#1E1E1E] px-5 py-2 text-[12px] font-semibold text-white/85 hover:border-white/25"
                  >
                    {loadingLeagueMore ? "Loading more..." : "Load more"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {(feed?.sections || []).map((section) => (
                <section key={section.id}>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-1 rounded-full bg-[#22c55e]" />
                      <h2 className="font-heading text-[15.5px] font-extrabold tracking-tight text-white">
                        {section.title}
                      </h2>
                    </div>

                    {section.league && section.total > section.players.length && (
                      <button
                        type="button"
                        onClick={() => switchLeagueTab(section.league)}
                        className="flex items-center gap-0.5 text-[12px] font-semibold text-[#4ade80] hover:text-[#86efac]"
                      >
                        <span>See all ({section.total})</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {section.players.map((player) => renderPlayerCard(player))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </main>

        {/* Fixed Stationary Next Button (must not move or scroll) */}
        <div className="pointer-events-none fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 bg-gradient-to-t from-[#121212] via-[#121212]/90 to-transparent px-4 pb-3.5 pt-2.5">
          <button
            type="button"
            onClick={onNext || onDone}
            className="pointer-events-auto mx-auto flex h-[40px] w-[168px] items-center justify-center gap-1.5 rounded-full border border-[#1f8a4c]/80 bg-gradient-to-b from-[#115e32] via-[#0b4724] to-[#073319] text-[14px] font-bold tracking-tight text-white shadow-[0_6px_18px_rgba(4,40,18,0.75)] focus:outline-none"
          >
            <span>
              Next{followedPlayerIds.size > 0 ? ` (${followedPlayerIds.size})` : ""}
            </span>
            <ArrowRight className="h-4 w-4 text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}
