import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, MoreVertical, Play, RefreshCw, Search, SearchX, X } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Input } from "@/src/components/ui/input";
import BottomNav from "@/src/components/football/BottomNav";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import { HIGHLIGHT_LEAGUES } from "@/src/data/footballNews";
import { getResolvedMemberPhoto, subscribeOfflinePhotos } from "@/src/data/offlinePhotoStore";
import {
  fetchAndCacheLeagueVideos,
  getCachedAllLeaguesData,
  getCachedHomeVideos,
  preloadOfflineVideos,
  refreshLeagueVideosOffline,
  subscribeOfflineVideos,
} from "@/src/data/offlineVideoStore";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const PAGE_SIZE = 12;

export default function VideosPage({
  favoriteClub = null,
  onBack,
  onReturnHome,
  onSelectStats,
  onSelectFollowing,
  onSelectMatches,
  onSelectVideo,
  savedVideoIds,
  savedVideosList = [],
  onToggleSaveVideo,
}) {
  const [league, setLeague] = useState(HIGHLIGHT_LEAGUES[0]);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [savedOnly, setSavedOnly] = useState(false);

  const [leagueData, setLeagueData] = useState(() => getCachedAllLeaguesData());
  const [photoVersion, setPhotoVersion] = useState(0);
  const [searchResults, setSearchResults] = useState([]);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const inputRef = useRef(null);
  const leagueRefs = useRef({});
  const touchStartRef = useRef(null);
  const searchTimerRef = useRef(null);

  useEffect(() => {
    const unsubPhotos = subscribeOfflinePhotos(() => setPhotoVersion((v) => v + 1));
    const unsubVideos = subscribeOfflineVideos(() => {
      setLeagueData((prev) => {
        const next = { ...prev };
        const cachedAll = getCachedAllLeaguesData();
        for (const [lg, entry] of Object.entries(cachedAll)) {
          if (!next[lg]?.videos?.length || entry.videos.length >= next[lg].videos.length) {
            next[lg] = entry;
          }
        }
        return next;
      });
    });
    void preloadOfflineVideos();
    return () => {
      unsubPhotos();
      unsubVideos();
    };
  }, []);

  useEffect(() => {
    if (searching) inputRef.current?.focus();
  }, [searching]);

  useEffect(() => {
    leagueRefs.current[league]?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
      behavior: "smooth",
    });
  }, [league]);

  const fetchLeaguePage = useCallback(
    async (targetLeague, offset = 0, expand = false) => {
      const isFirst = offset === 0;
      const hasCached = (leagueData[targetLeague]?.videos?.length || 0) > 0;
      if (isFirst) {
        if (!hasCached) setLoadingInitial(true);
      } else {
        setLoadingMore(true);
      }

      try {
        const result = await fetchAndCacheLeagueVideos(
          targetLeague,
          offset,
          PAGE_SIZE,
          expand
        );
        if (result?.videos?.length > 0 || result?.ok) {
          setLeagueData((prev) => ({
            ...prev,
            [targetLeague]: {
              videos: result.videos,
              hasMore: Boolean(result.hasMore),
              loaded: true,
            },
          }));
        }
      } catch {
        if (!hasCached) toast("Unable to load highlights right now");
      } finally {
        if (isFirst) {
          setLoadingInitial(false);
        } else {
          setLoadingMore(false);
        }
      }
    },
    [leagueData]
  );

  // Ensure league videos are available or refreshed cleanly when switching tabs
  useEffect(() => {
    if (savedOnly || query.trim()) return;
    if (!leagueData[league]?.loaded) {
      void fetchLeaguePage(league, 0, false);
    }
  }, [league, savedOnly, query, leagueData, fetchLeaguePage]);

  // Debounced server search across all leagues & club channels (with instant offline fallback)
  useEffect(() => {
    const q = query.trim();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!q) {
      setSearchResults([]);
      return;
    }

    const qLower = q.toLowerCase();
    const localMatches = [];
    const seenIds = new Set();
    const pool = [
      ...getCachedHomeVideos(),
      ...Object.values(leagueData).flatMap((entry) => entry?.videos || []),
    ];
    for (const v of pool) {
      if (!v?.id || seenIds.has(v.id)) continue;
      const hay = `${v.title || ""} ${v.channel || ""} ${v.league || ""}`.toLowerCase();
      if (hay.includes(qLower)) {
        seenIds.add(v.id);
        localMatches.push(v);
      }
    }
    setSearchResults(localMatches);

    searchTimerRef.current = setTimeout(async () => {
      if (localMatches.length === 0) setLoadingInitial(true);
      try {
        const params = new URLSearchParams({ q, limit: "30" });
        const res = await fetchWithTimeout(`/api/videos?${params.toString()}`, {}, 3000);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.videos) && data.videos.length > 0) {
            setSearchResults(data.videos);
          }
        }
      } catch {
        // Offline fallback already displayed via localMatches
      } finally {
        setLoadingInitial(false);
      }
    }, 240);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [leagueData, query]);

  const currentLeagueEntry = leagueData[league] || {
    videos: [],
    hasMore: true,
    loaded: false,
  };

  const handleLoadMore = useCallback(() => {
    if (loadingMore || loadingInitial || savedOnly || query.trim()) return;
    if (!currentLeagueEntry.hasMore) return;
    void fetchLeaguePage(league, currentLeagueEntry.videos.length, true);
  }, [
    currentLeagueEntry.hasMore,
    currentLeagueEntry.videos.length,
    fetchLeaguePage,
    league,
    loadingInitial,
    loadingMore,
    query,
    savedOnly,
  ]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const nextEntry = await refreshLeagueVideosOffline(league);
      setLeagueData((prev) => ({
        ...prev,
        [league]: nextEntry,
      }));
      toast(`Updated ${league} highlights`);
    } catch {
      toast("Could not refresh highlights");
    } finally {
      setRefreshing(false);
    }
  }, [league, refreshing]);

  const displayedVideos = useMemo(() => {
    if (savedOnly) {
      const q = query.trim().toLowerCase();
      if (!q) return savedVideosList;
      return savedVideosList.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          v.channel.toLowerCase().includes(q) ||
          (v.league || "").toLowerCase().includes(q)
      );
    }
    if (query.trim()) {
      return searchResults;
    }
    return currentLeagueEntry.videos;
  }, [savedOnly, savedVideosList, query, searchResults, currentLeagueEntry.videos]);

  const closeSearch = () => {
    setQuery("");
    setSearching(false);
  };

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

    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    const idx = HIGHLIGHT_LEAGUES.indexOf(league);
    if (idx === -1) return;

    if (dx < 0 && idx < HIGHLIGHT_LEAGUES.length - 1) {
      setSavedOnly(false);
      setLeague(HIGHLIGHT_LEAGUES[idx + 1]);
    } else if (dx > 0 && idx > 0) {
      setSavedOnly(false);
      setLeague(HIGHLIGHT_LEAGUES[idx - 1]);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#121212] text-foreground"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="mx-auto w-full max-w-[480px] pb-24">
        <div className="sticky top-0 z-30 bg-[#121212]">
          <header className="bg-[#121212]">
            <div className="flex h-14 items-center gap-3 px-4">
              <button
                type="button"
                aria-label="Back to home"
                onClick={onBack}
                className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-secondary"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>

              {searching ? (
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={inputRef}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") closeSearch();
                    }}
                    placeholder="Search match highlights, clubs, leagues"
                    className="h-9 border-0 bg-secondary pl-9 pr-9 text-sm placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary"
                  />
                  <button
                    type="button"
                    aria-label="Close search"
                    onClick={closeSearch}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600">
                    <Play className="ml-0.5 h-3.5 w-3.5 fill-white text-white" />
                  </span>

                  <h1 className="min-w-0 flex-1 truncate font-heading text-[16px] font-bold tracking-tight">
                    Match Highlights
                  </h1>

                  <button
                    type="button"
                    aria-label="Search highlights"
                    onClick={() => setSearching(true)}
                    className="text-foreground/90 transition-colors hover:text-foreground"
                  >
                    <Search className="h-5 w-5" />
                  </button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="More options"
                        className="-mr-1 flex h-8 w-8 items-center justify-center rounded-full text-foreground/90 transition-colors hover:bg-secondary"
                      >
                        <MoreVertical className="h-5 w-5" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onClick={() => setSavedOnly(false)}>
                        All Highlights
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setSavedOnly(true)}>
                        Saved Videos ({savedVideoIds?.size || 0})
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleRefresh} disabled={refreshing}>
                        <RefreshCw className={`mr-2 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                        {refreshing ? "Refreshing..." : "Refresh Highlights"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}
            </div>
          </header>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3 pb-3 pt-1">
            {HIGHLIGHT_LEAGUES.map((item) => {
              const active = !savedOnly && league === item;
              return (
                <button
                  key={item}
                  ref={(el) => {
                    leagueRefs.current[item] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setSavedOnly(false);
                    setLeague(item);
                  }}
                  data-pill-surface={active ? undefined : "true"}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-primary text-primary-foreground"
                      : "border border-white/10 bg-[#1E1E1E] text-foreground/90 hover:border-white/25"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {loadingInitial && displayedVideos.length === 0 ? (
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 px-3 pt-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-2">
                <div className="aspect-video w-full animate-pulse rounded-xl bg-[#1E1E1E]" />
                <div className="h-3.5 w-11/12 animate-pulse rounded bg-[#1E1E1E]" />
                <div className="h-3 w-3/4 animate-pulse rounded bg-[#1E1E1E]" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#1E1E1E]" />
              </div>
            ))}
          </div>
        ) : displayedVideos.length === 0 ? (
          <div className="mt-16 flex flex-col items-center gap-2 px-8 text-center">
            <SearchX className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-semibold">
              {savedOnly ? "No saved videos yet" : "No highlights found"}
            </p>
            <p className="text-xs text-muted-foreground">
              {savedOnly
                ? "Tap Save on any match highlight to find it here."
                : "Try another search or swipe to switch leagues."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 px-3 pt-2">
            {displayedVideos.map((video) => {
              void photoVersion;
              const isSaved = savedVideoIds?.has(video.id);
              const thumbSrc = getResolvedMemberPhoto(video.image) || video.image;
              return (
                <article
                  key={video.id}
                  onClick={() => onSelectVideo?.(video, displayedVideos)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectVideo?.(video, displayedVideos);
                    }
                  }}
                  className="group cursor-pointer"
                >
                  <div data-preserve-dark="true" className="relative overflow-hidden rounded-xl bg-secondary">
                    <img
                      src={thumbSrc}
                      alt={video.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="aspect-video w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    {video.isHighlight && (
                      <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-white">
                        Highlight
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex items-start justify-between gap-1">
                    <h2 className="line-clamp-2 flex-1 text-[13px] font-bold leading-snug text-foreground">
                      {video.title}
                    </h2>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="Video options"
                          onClick={(e) => e.stopPropagation()}
                          className="-mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-40"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenuItem
                          onClick={() => onSelectVideo?.(video, displayedVideos)}
                        >
                          Watch highlight
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            onToggleSaveVideo?.(video);
                          }}
                        >
                          {isSaved ? "Remove from saved" : "Save video"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            const shareUrl = video.youtubeUrl || window.location.href;
                            navigator.clipboard?.writeText(shareUrl).catch(() => {});
                            toast("YouTube link copied");
                          }}
                        >
                          Share
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {video.channel}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {video.views} • {video.ago}
                  </p>
                </article>
              );
            })}
          </div>
        )}

        <InfiniteScrollLoader
          loading={loadingMore}
          onLoadMore={handleLoadMore}
          disabled={
            savedOnly ||
            Boolean(query.trim()) ||
            !currentLeagueEntry.hasMore ||
            displayedVideos.length === 0
          }
        />
      </div>

      <BottomNav
        activeTab="play"
        favoriteClub={favoriteClub}
        onSelectNews={onReturnHome}
        onSelectStats={onSelectStats}
        onSelectFollowing={onSelectFollowing}
        onSelectPlay={() => {}}
        onSelectMatches={onSelectMatches}
      />
    </div>
  );
}
