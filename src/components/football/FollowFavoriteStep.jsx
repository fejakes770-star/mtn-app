import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Crown, Search, SearchX, Star, X } from "lucide-react";
import { ALL_FOLLOW_CLUBS, FOLLOW_CLUBS_BY_LEAGUE, FOLLOW_LEAGUES } from "@/src/data/followClubs";

const FAVORITE_LEAGUES = FOLLOW_LEAGUES.filter((l) => l.id !== "Cups");

const FALLBACK_POPULAR_IDS = [
  "laliga-real-madrid",
  "epl-man-utd",
  "epl-man-city",
  "epl-liverpool",
  "epl-arsenal",
  "epl-chelsea",
  "laliga-barcelona",
  "bl-bayern-munich",
];

export default function FollowFavoriteStep({
  selectedClubIds,
  favoriteClubId,
  onSelectFavorite,
  onBack,
  onDone,
}) {
  const [showAllClubs, setShowAllClubs] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const allClubsOnly = useMemo(
    () => FAVORITE_LEAGUES.flatMap((l) => FOLLOW_CLUBS_BY_LEAGUE[l.id] || []),
    []
  );

  // Only show clubs selected in Step 1 (no players, no cups); if none selected yet, show popular clubs
  const pickedClubs = useMemo(() => {
    if (selectedClubIds && selectedClubIds.size > 0) {
      const matched = allClubsOnly.filter((c) => selectedClubIds.has(c.id));
      if (matched.length > 0) return matched;
    }
    const map = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c]));
    return FALLBACK_POPULAR_IDS.map((id) => map.get(id)).filter(Boolean);
  }, [allClubsOnly, selectedClubIds]);

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const displayedClubs = useMemo(() => {
    if (trimmedQuery) {
      return allClubsOnly.filter(
        (club) =>
          club.name.toLowerCase().includes(trimmedQuery) ||
          club.league.toLowerCase().includes(trimmedQuery)
      );
    }
    if (showAllClubs) return allClubsOnly;
    return pickedClubs;
  }, [allClubsOnly, pickedClubs, showAllClubs, trimmedQuery]);

  const isNoFavorite = favoriteClubId === "none" || !favoriteClubId;

  const renderClubCard = (club) => {
    const selected = favoriteClubId === club.id;
    return (
      <button
        key={club.id}
        type="button"
        onClick={() => onSelectFavorite(selected ? "none" : club.id)}
        className={`relative flex h-[92px] flex-col items-center justify-center rounded-xl border bg-[#1E1E1E] px-1.5 py-2 text-center transition-colors ${
          selected
            ? "border-[#22c55e] shadow-[0_0_10px_rgba(34,197,94,0.3)]"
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

  return (
    <div className="min-h-screen bg-[#121212] text-white">
      <div className="relative mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212]">
        {/* Fixed Header (#121212, white back button and text) */}
        <header className="fixed top-0 left-1/2 z-40 flex h-14 w-full max-w-[480px] -translate-x-1/2 items-center justify-between gap-3 border-b border-white/10 bg-[#121212] px-4">
          <button
            type="button"
            aria-label="Back to players"
            onClick={onBack}
            className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
          >
            <ArrowLeft className="h-6 w-6 stroke-[2.4]" />
          </button>

          <h1 className="flex-1 text-center font-heading text-[19px] font-extrabold tracking-tight text-white">
            Favorite
          </h1>

          <span className="w-8 shrink-0" aria-hidden="true" />
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 px-3 pb-28 pt-16">
          {/* Decorative Crown Divider + Title matching reference */}
          <div className="mt-3 mb-5 flex flex-col items-center text-center">
            <div className="flex w-48 items-center justify-center gap-3">
              <span className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-transparent to-[#22c55e]" />
              <Crown className="h-5 w-5 fill-[#22c55e] text-[#22c55e]" />
              <span className="h-[2px] flex-1 rounded-full bg-gradient-to-l from-transparent to-[#22c55e]" />
            </div>
            <h2 className="mt-3 font-heading text-[21px] font-extrabold tracking-tight text-white">
              Pick your favorite team
            </h2>
          </div>

          {/* Optional Search Input when browsing all clubs */}
          {showAllClubs && (
            <div className="mb-3.5">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-white/75" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search any club..."
                  className="h-9 w-full rounded-full border border-white/10 bg-[#1E1E1E] pl-9 pr-9 text-[13px] text-white placeholder:text-white/45 focus:border-[#22c55e] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Clubs Grid + "I have no favorite" card inside same grid size & style (#1E1E1E) */}
          {trimmedQuery && displayedClubs.length === 0 ? (
            <div className="mt-10 flex flex-col items-center gap-2 px-8 text-center">
              <SearchX className="h-8 w-8 text-white/50" />
              <p className="text-sm font-semibold text-white">No clubs found</p>
              <p className="text-xs text-white/60">
                Try another search term or clear your filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {displayedClubs.map((club) => renderClubCard(club))}

              {/* I have no favorite card - exact same box size & style */}
              {!trimmedQuery && (
                <button
                  type="button"
                  onClick={() => onSelectFavorite("none")}
                  className={`relative flex h-[92px] flex-col items-center justify-center rounded-xl border bg-[#1E1E1E] px-1.5 py-2 text-center transition-colors ${
                    isNoFavorite
                      ? "border-[#22c55e] shadow-[0_0_10px_rgba(34,197,94,0.3)]"
                      : "border-white/[0.06] hover:border-white/20"
                  }`}
                >
                  {isNoFavorite && (
                    <span className="absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[#16a34a] text-white shadow">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}

                  <div className="flex h-[46px] w-[46px] shrink-0 items-center justify-center">
                    <span className="flex h-[38px] w-[38px] items-center justify-center rounded-full border-2 border-white/85 text-white">
                      <Star className="h-5 w-5 stroke-[2.2]" />
                    </span>
                  </div>

                  <span className="mt-1.5 line-clamp-2 w-full text-[10px] font-semibold leading-[1.15] text-white">
                    I have no favorite
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Toggle to browse other clubs if desired */}
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setShowAllClubs((prev) => !prev);
              }}
              data-pill-surface="true"
              className="rounded-full border border-white/10 bg-[#1E1E1E] px-4 py-1.5 text-[11.5px] font-semibold text-white/75 transition-colors hover:border-white/25 hover:text-white"
            >
              {showAllClubs ? "Show selected clubs only" : "Browse all clubs"}
            </button>
          </div>
        </main>

        {/* Fixed Stationary Done Button matching Players page button size, style & color */}
        <div className="pointer-events-none fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 bg-gradient-to-t from-[#121212] via-[#121212]/90 to-transparent px-4 pb-3.5 pt-2.5">
          <button
            type="button"
            onClick={onDone}
            className="pointer-events-auto mx-auto flex h-[40px] w-[168px] items-center justify-center gap-1.5 rounded-full border border-[#1f8a4c]/80 bg-gradient-to-b from-[#115e32] via-[#0b4724] to-[#073319] text-[14px] font-bold tracking-tight text-white shadow-[0_6px_18px_rgba(4,40,18,0.75)] focus:outline-none"
          >
            <span>Done</span>
            <ArrowRight className="h-4 w-4 text-white" />
          </button>
        </div>
      </div>
    </div>
  );
}
