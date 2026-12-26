import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Bell, Check, Search, SearchX, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/src/components/ui/input";
import {
  ALL_FOLLOW_CLUBS,
  FOLLOW_CLUBS_BY_LEAGUE,
  FOLLOW_LEAGUES,
  preloadFollowClubAssets,
} from "@/src/data/followClubs";
import { fetchFollowPlayersFeed } from "@/src/data/followPlayers";
import {
  completeFollowSetup,
  loadFollowState,
  saveFollowedClubIds,
  saveFollowedPlayerMeta,
  subscribeFollowState,
} from "@/src/data/followStorage";
import { auth } from "@/src/lib/firebase";
import { persistFollowStateToFirestore } from "@/src/data/userActivityStore";
import FollowPlayersStep from "@/src/components/football/FollowPlayersStep";
import FollowFavoriteStep from "@/src/components/football/FollowFavoriteStep";
import FollowingHubView from "@/src/components/football/FollowingHubView";

const FOLLOW_HERO_IMG = "/assets/aistudio/Screenshot_20261112-152641_02aae121.jpg";

function JerseyIcon({ className = "h-7 w-7 text-white" }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M11 6.5C12.2 8.2 14 9 16 9C18 9 19.8 8.2 21 6.5L27 10L24.5 15.5L22 14.3V26H10V14.3L7.5 15.5L5 10L11 6.5Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <text
        x="16"
        y="20.5"
        textAnchor="middle"
        fill="currentColor"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="Inter, system-ui, sans-serif"
      >
        10
      </text>
    </svg>
  );
}

export default function FollowPage({
  onBack,
  initialFocusKey = null,
  readIds,
  onOpenPlayerProfile,
  onOpenClubProfile,
  onSelectArticle,
  onSelectNews,
  onSelectStats,
  onSelectPlay,
  onSelectMatches,
  onSelectMatch,
}) {
  const initialState = useMemo(() => loadFollowState(), []);
  const [setupCompleted, setSetupCompleted] = useState(initialState.setupCompleted);
  const [step, setStep] = useState(() =>
    initialFocusKey || initialState.setupCompleted ? "following" : "welcome"
  ); // "welcome" | "clubs" | "players" | "favorite" | "following"
  const [activeLeague, setActiveLeague] = useState(FOLLOW_LEAGUES[0].id);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [followedIds, setFollowedIds] = useState(initialState.followedClubIds);
  const [followedPlayerIds, setFollowedPlayerIds] = useState(initialState.followedPlayerIds);
  const [playerMeta, setPlayerMeta] = useState(initialState.playerMeta);
  const [favoriteClubId, setFavoriteClubId] = useState(() =>
    initialState.favoriteClubId ? initialState.favoriteClubId : "none"
  );
  const [favoriteClubObj, setFavoriteClubObj] = useState(initialState.favoriteClub);

  const searchInputRef = useRef(null);
  const leaguePillRefs = useRef({});
  const touchStartRef = useRef(null);
  const pointerStartRef = useRef(null);
  const scrollContainerRef = useRef(null);

  useEffect(() => {
    preloadFollowClubAssets();
    return subscribeFollowState((next) => {
      setSetupCompleted(next.setupCompleted);
      setFollowedIds(next.followedClubIds);
      setFollowedPlayerIds(next.followedPlayerIds);
      setPlayerMeta(next.playerMeta);
      setFavoriteClubId(next.favoriteClubId ? next.favoriteClubId : "none");
      setFavoriteClubObj(next.favoriteClub);
      if (next.setupCompleted) {
        setStep((prev) => (prev === "welcome" ? "following" : prev));
      }
    });
  }, []);

  useEffect(() => {
    if (initialFocusKey) {
      setStep("following");
    }
  }, [initialFocusKey]);

  // Eagerly prefetch players matching currently selected clubs so Next opens instantly
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchFollowPlayersFeed([...followedIds]).catch(() => {});
    }, 120);
    return () => clearTimeout(timer);
  }, [followedIds]);

  useEffect(() => {
    if (searching) searchInputRef.current?.focus();
  }, [searching]);

  useEffect(() => {
    if (step === "clubs") {
      leaguePillRefs.current[activeLeague]?.scrollIntoView({
        inline: "nearest",
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [activeLeague, step]);

  const toggleClub = (club) => {
    const next = new Set(followedIds);
    if (next.has(club.id)) {
      next.delete(club.id);
    } else {
      next.add(club.id);
    }
    setFollowedIds(next);
    saveFollowedClubIds(next);
  };

  const togglePlayer = (player) => {
    const next = new Set(followedPlayerIds);
    if (next.has(player.id)) {
      next.delete(player.id);
    } else {
      next.add(player.id);
      setPlayerMeta((prevMeta) => ({ ...prevMeta, [player.id]: player }));
      saveFollowedPlayerMeta([player]);
    }
    setFollowedPlayerIds(next);
    try {
      window.localStorage.setItem("mfn_followed_players_v1", JSON.stringify([...next]));
    } catch {
      // ignore storage errors
    }
  };

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    return ALL_FOLLOW_CLUBS.filter(
      (club) =>
        club.name.toLowerCase().includes(trimmedQuery) ||
        club.league.toLowerCase().includes(trimmedQuery)
    );
  }, [trimmedQuery]);

  const handleHeaderBack = () => {
    if (step === "clubs") {
      setSearching(false);
      setSearchQuery("");
      setStep(setupCompleted ? "following" : "welcome");
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    onBack?.();
  };

  const closeSearch = () => {
    setSearchQuery("");
    setSearching(false);
  };

  const switchLeague = (nextLeagueId) => {
    setActiveLeague(nextLeagueId);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: "auto" });
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const navigateLeagueByDelta = (dx, dy) => {
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    const currentIdx = FOLLOW_LEAGUES.findIndex((l) => l.id === activeLeague);
    if (currentIdx === -1) return;

    if (dx < 0 && currentIdx < FOLLOW_LEAGUES.length - 1) {
      switchLeague(FOLLOW_LEAGUES[currentIdx + 1].id);
    } else if (dx > 0 && currentIdx > 0) {
      switchLeague(FOLLOW_LEAGUES[currentIdx - 1].id);
    }
  };

  // Sweep scrolling across league tabs on the club selection screen (touch + pointer)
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
    navigateLeagueByDelta(dx, dy);
  };

  const handlePointerDown = (event) => {
    if (event.pointerType === "touch") return;
    const scroller = event.target?.closest?.(".no-scrollbar");
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      pointerStartRef.current = null;
      return;
    }
    pointerStartRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event) => {
    if (event.pointerType === "touch" || !pointerStartRef.current) return;
    const dx = event.clientX - pointerStartRef.current.x;
    const dy = event.clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;
    navigateLeagueByDelta(dx, dy);
  };

  const handleNext = () => {
    setSearching(false);
    setSearchQuery("");
    setStep("players");
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const handleDone = () => {
    completeFollowSetup({
      clubIds: followedIds,
      playerIds: followedPlayerIds,
      playerMeta,
      favoriteClubId,
    });
    const nextState = loadFollowState();
    setSetupCompleted(true);
    setFollowedIds(nextState.followedClubIds);
    setFavoriteClubObj(nextState.favoriteClub);

    if (auth.currentUser?.uid) {
      void persistFollowStateToFirestore(auth.currentUser.uid, nextState);
    }

    if (nextState.favoriteClub) {
      toast(`Favorite set to ${nextState.favoriteClub.name}`);
    } else {
      toast("Following preferences saved");
    }
    setStep("following");
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  if (step === "following") {
    return (
      <FollowingHubView
        followedClubIds={followedIds}
        followedPlayerIds={followedPlayerIds}
        playerMeta={playerMeta}
        favoriteClub={favoriteClubObj}
        initialEntityKey={initialFocusKey}
        readIds={readIds}
        onBack={onBack}
        onEditFollow={() => {
          setStep("clubs");
          window.scrollTo({ top: 0, behavior: "auto" });
        }}
        onOpenPlayerProfile={onOpenPlayerProfile}
        onOpenClubProfile={onOpenClubProfile}
        onSelectArticle={onSelectArticle}
        onSelectNews={onSelectNews}
        onSelectStats={onSelectStats}
        onSelectPlay={onSelectPlay}
        onSelectMatches={onSelectMatches}
        onSelectMatch={onSelectMatch}
      />
    );
  }

  if (step === "favorite") {
    return (
      <FollowFavoriteStep
        selectedClubIds={followedIds}
        favoriteClubId={favoriteClubId}
        onSelectFavorite={(idOrNone) => setFavoriteClubId(idOrNone)}
        onBack={() => {
          setStep("players");
          window.scrollTo({ top: 0, behavior: "auto" });
        }}
        onDone={handleDone}
      />
    );
  }

  if (step === "players") {
    return (
      <FollowPlayersStep
        selectedClubIds={followedIds}
        followedPlayerIds={followedPlayerIds}
        onTogglePlayer={togglePlayer}
        onBack={() => {
          setStep("clubs");
          window.scrollTo({ top: 0, behavior: "auto" });
        }}
        onNext={() => {
          setStep("favorite");
          window.scrollTo({ top: 0, behavior: "auto" });
        }}
      />
    );
  }

  const renderClubCard = (club) => {
    const selected = followedIds.has(club.id);
    return (
      <button
        key={club.id}
        type="button"
        onClick={() => toggleClub(club)}
        className={`relative flex h-[92px] flex-col items-center justify-center rounded-xl border bg-[#1E1E1E] px-1.5 py-2 text-center transition-colors ${
          selected
            ? "border-[#22c55e] shadow-[0_0_10px_rgba(34,197,94,0.28)]"
            : "border-white/[0.06] hover:border-white/20"
        }`}
      >
        {selected && (
          <span className="absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[#16a34a] text-white shadow">
            <Check className="h-2.5 w-2.5 stroke-[3]" />
          </span>
        )}

        <div className="flex h-[46px] w-[46px] shrink-0 items-center justify-center overflow-hidden">
          <img
            src={club.logo}
            alt={club.name}
            loading="eager"
            decoding="sync"
            fetchPriority="high"
            className="h-full w-full object-contain"
          />
        </div>

        <span className="mt-1.5 line-clamp-2 w-full text-[10.5px] font-semibold leading-[1.2] text-white">
          {club.name}
        </span>
      </button>
    );
  };

  if (step === "clubs") {
    return (
      <div
        className="min-h-screen bg-[#121212] text-white"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        <div className="relative mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212]">
          {/* Fixed Top Header + Fixed League Bar (must not move along with screen) */}
          <div className="fixed top-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 bg-[#121212]">
            <header className="flex h-14 items-center justify-between gap-3 border-b border-white/10 px-4">
              <button
                type="button"
                aria-label="Back"
                onClick={handleHeaderBack}
                className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
              >
                <ArrowLeft className="h-6 w-6 stroke-[2.4]" />
              </button>

              {searching ? (
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/80" />
                  <Input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") closeSearch();
                    }}
                    placeholder="Search clubs or leagues..."
                    className="h-9 border border-white/15 bg-[#1E1E1E] pl-9 pr-9 text-sm text-white placeholder:text-white/50 focus-visible:ring-1 focus-visible:ring-[#22c55e]"
                  />
                  <button
                    type="button"
                    aria-label="Close search"
                    onClick={closeSearch}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-white/70 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <h1 className="flex-1 text-center font-heading text-[20px] font-extrabold tracking-tight text-white">
                    Follow
                  </h1>
                  <button
                    type="button"
                    aria-label="Search clubs"
                    onClick={() => setSearching(true)}
                    className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
                  >
                    <Search className="h-6 w-6 stroke-[2.3]" />
                  </button>
                </>
              )}
            </header>

            {/* Fixed League Filter Pills */}
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3 py-2.5">
              {FOLLOW_LEAGUES.map((league) => {
                const isActive = !trimmedQuery && activeLeague === league.id;
                return (
                  <button
                    key={league.id}
                    ref={(el) => {
                      leaguePillRefs.current[league.id] = el;
                    }}
                    type="button"
                    onClick={() => {
                      if (trimmedQuery) closeSearch();
                      switchLeague(league.id);
                    }}
                    data-pill-surface={isActive ? undefined : "true"}
                    className={`flex shrink-0 items-center gap-1.5 rounded-full border bg-[#1E1E1E] px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                      isActive
                        ? "border-[#22c55e] text-[#4ade80] shadow-[0_0_10px_rgba(34,197,94,0.3)]"
                        : "border-white/10 text-white/90 hover:border-white/25"
                    }`}
                  >
                    <img
                      src={league.icon}
                      alt=""
                      loading="eager"
                      decoding="sync"
                      className="h-4 w-4 object-contain"
                    />
                    <span>{league.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scrollable Club Grid (all 5 leagues pre-mounted for instant zero-delay switching) */}
          <main
            ref={scrollContainerRef}
            className="flex-1 px-3 pb-28 pt-[114px]"
          >
            {trimmedQuery ? (
              searchResults.length === 0 ? (
                <div className="mt-16 flex flex-col items-center gap-2 px-8 text-center">
                  <SearchX className="h-8 w-8 text-white/50" />
                  <p className="text-sm font-semibold text-white">No clubs found</p>
                  <p className="text-xs text-white/60">
                    Try searching another club name or swipe to switch leagues.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {searchResults.map((club) => renderClubCard(club))}
                </div>
              )
            ) : (
              FOLLOW_LEAGUES.map((league) => {
                const clubs = FOLLOW_CLUBS_BY_LEAGUE[league.id] || [];
                return (
                  <div
                    key={league.id}
                    className={
                      activeLeague === league.id
                        ? "grid grid-cols-4 gap-2"
                        : "hidden"
                    }
                  >
                    {clubs.map((club) => renderClubCard(club))}
                  </div>
                );
              })
            )}
          </main>

          {/* Fixed Bottom Dark Green Card View Next Button (must not move along with screen) */}
          <div className="pointer-events-none fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 bg-gradient-to-t from-[#121212] via-[#121212]/90 to-transparent px-4 pb-3.5 pt-2.5">
            <button
              type="button"
              onClick={handleNext}
              className="pointer-events-auto mx-auto flex h-[40px] w-[168px] items-center justify-center rounded-xl border border-[#1f8a4c]/80 bg-gradient-to-b from-[#115e32] via-[#0b4724] to-[#073319] text-[14px] font-bold tracking-tight text-white shadow-[0_6px_18px_rgba(4,40,18,0.75)] focus:outline-none"
            >
              <span>
                Next{followedIds.size > 0 ? ` (${followedIds.size})` : ""}
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#040c12] text-white">
      <div className="relative mx-auto flex min-h-screen w-full max-w-[480px] flex-col overflow-hidden bg-[#040c12]">
        {/* Fixed Top Header with Back Button and Follow Title */}
        <header className="fixed top-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-b border-white/10 bg-[#050f17]">
          <div className="flex h-14 items-center gap-3 px-4">
            <button
              type="button"
              aria-label="Back"
              onClick={handleHeaderBack}
              className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h1 className="min-w-0 flex-1 truncate font-heading text-[16px] font-bold tracking-tight text-white">
              Follow
            </h1>
            {followedIds.size > 0 && (
              <span className="rounded-full bg-[#0b4724] px-2.5 py-0.5 text-[11px] font-semibold text-[#4ade80]">
                {followedIds.size} followed
              </span>
            )}
          </div>
        </header>

        <div className="relative flex flex-1 flex-col justify-between pb-28 pt-14">
          {/* Hero Section matching uploaded screenshot */}
          <div className="relative overflow-hidden pt-5 pb-4">
            {/* Right-side players & floodlights artwork from uploaded reference */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                WebkitMaskImage:
                  "linear-gradient(to right, transparent 0%, transparent 34%, black 52%, black 100%)",
                maskImage:
                  "linear-gradient(to right, transparent 0%, transparent 34%, black 52%, black 100%)",
              }}
            >
              <img
                src={FOLLOW_HERO_IMG}
                alt=""
                className="h-[340px] w-full object-cover object-top"
              />
              <div className="follow-hero-fade absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#040c12]" />
            </div>

            {/* Left-side editorial hero typography */}
            <div className="relative z-10 max-w-[58%] pl-5 pt-2">
              <p className="-rotate-2 font-heading text-[24px] font-extrabold leading-tight tracking-tight text-white drop-shadow">
                Connect With
              </p>
              <div className="relative mt-0.5 inline-block -rotate-2">
                <p className="font-heading text-[30px] font-black italic leading-[1.08] tracking-tight text-[#14e85a] drop-shadow-[0_2px_12px_rgba(20,232,90,0.4)]">
                  Your Football
                </p>
                <svg
                  viewBox="0 0 180 14"
                  fill="none"
                  className="mt-0.5 h-3 w-full"
                  aria-hidden="true"
                >
                  <path
                    d="M4 10 C52 2, 128 2, 174 6"
                    stroke="#14e85a"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <p className="mt-1 font-heading text-[26px] font-extrabold leading-tight tracking-tight text-white drop-shadow">
                Community
              </p>
              <p className="mt-3 text-[12.5px] leading-[1.45] text-white/90 drop-shadow">
                Follow your favorite teams, players and get the latest updates, news and
                matches.
              </p>
            </div>
          </div>

          {/* 3 Feature Cards Row (display-only; all other buttons disabled except Get Started) */}
          <div className="relative z-10 mt-6 grid grid-cols-3 gap-2.5 px-3.5 select-none">
            <div className="follow-feature-card flex flex-col justify-between rounded-2xl border border-[#2a4a66]/55 bg-gradient-to-b from-[#0a263b]/95 to-[#061624]/95 px-2.5 py-4 text-left shadow-lg">
              <div>
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#10c94f] shadow-[0_0_18px_rgba(16,201,79,0.5)]">
                  <Users className="h-6 w-6 text-white" />
                </span>
                <h2 className="mt-3.5 text-[13px] font-bold leading-tight text-white">
                  Follow Teams
                </h2>
                <p className="mt-1.5 text-[11px] leading-[1.35] text-white/75">
                  Choose your favorite clubs and stay updated.
                </p>
              </div>
              <span className="mt-4 block h-1 w-9 rounded-full bg-[#14e85a]" />
            </div>

            <div className="follow-feature-card flex flex-col justify-between rounded-2xl border border-[#2a4a66]/55 bg-gradient-to-b from-[#0a263b]/95 to-[#061624]/95 px-2.5 py-4 text-left shadow-lg">
              <div>
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#10c94f] shadow-[0_0_18px_rgba(16,201,79,0.5)]">
                  <JerseyIcon className="h-7 w-7 text-white" />
                </span>
                <h2 className="mt-3.5 text-[13px] font-bold leading-tight text-white">
                  Follow Players
                </h2>
                <p className="mt-1.5 text-[11px] leading-[1.35] text-white/75">
                  Track your favorite stars and their journey.
                </p>
              </div>
              <span className="mt-4 block h-1 w-9 rounded-full bg-[#14e85a]" />
            </div>

            <div className="follow-feature-card flex flex-col justify-between rounded-2xl border border-[#2a4a66]/55 bg-gradient-to-b from-[#0a263b]/95 to-[#061624]/95 px-2.5 py-4 text-left shadow-lg">
              <div>
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#10c94f] shadow-[0_0_18px_rgba(16,201,79,0.5)]">
                  <Bell className="h-6 w-6 fill-white text-white" />
                </span>
                <h2 className="mt-3.5 text-[13px] font-bold leading-tight text-white">
                  Get Latest Updates
                </h2>
                <p className="mt-1.5 text-[11px] leading-[1.35] text-white/75">
                  News, transfers, results and more.
                </p>
              </div>
              <span className="mt-4 block h-1 w-9 rounded-full bg-[#14e85a]" />
            </div>
          </div>

          {/* Bottom Curved Stadium Lights Backdrop */}
          <div
            aria-hidden="true"
            className="follow-bottom-backdrop pointer-events-none fixed bottom-0 left-1/2 z-10 h-28 w-full max-w-[480px] -translate-x-1/2 overflow-hidden"
          >
            <img
              src={FOLLOW_HERO_IMG}
              alt=""
              className="h-full w-full object-cover object-bottom opacity-90"
            />
            <div className="follow-bottom-fade absolute inset-0 bg-gradient-to-b from-[#040c12] via-[#040c12]/40 to-transparent" />
          </div>

          {/* Stationary Dark Green Get Started Button (matched to Players page button size & style) */}
          <div className="pointer-events-none fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 px-4 pb-3.5 pt-2.5">
            <button
              type="button"
              onClick={() => {
                setStep("clubs");
                window.scrollTo({ top: 0, behavior: "auto" });
              }}
              className="pointer-events-auto mx-auto flex h-[40px] w-[168px] items-center justify-center gap-1.5 rounded-full border border-[#1f8a4c]/80 bg-gradient-to-b from-[#115e32] via-[#0b4724] to-[#073319] text-[14px] font-bold tracking-tight text-white shadow-[0_6px_18px_rgba(4,40,18,0.75)] focus:outline-none"
            >
              <span>Get Started</span>
              <ArrowRight className="h-4 w-4 text-white" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
