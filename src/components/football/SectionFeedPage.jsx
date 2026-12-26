import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Flame, Newspaper, Search, SearchX, X } from "lucide-react";
import ArticleRow from "@/src/components/football/ArticleRow";
import BottomNav from "@/src/components/football/BottomNav";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import { Input } from "@/src/components/ui/input";
import { filterArticles, getMoreArticles } from "@/src/data/footballNews";
import { subscribeWebsiteSync } from "@/src/data/mfnWebsiteApi";

const TAB_TITLES = {
  trending: "Trending News",
  Hot: "Hot News",
  Local: "Local News",
  Official: "Official News",
  Transfers: "Transfers",
  Rumours: "Rumours",
};

export default function SectionFeedPage({
  section,
  club,
  favoriteClub = null,
  initialArticles,
  onBack,
  onReturnHome,
  readIds,
  onSelectArticle,
  onSelectStats,
  onSelectFollowing,
  onSelectPlay,
  onSelectMatches,
}) {
  const isTrending = section === "trending";
  const isClub = section === "club" && Boolean(club);
  const title = isClub ? club.name : section === "club" ? "Favorite Club News" : TAB_TITLES[section] || section;

  const [articles, setArticles] = useState(initialArticles);
  const [batchIndex, setBatchIndex] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    setArticles(initialArticles);
    setBatchIndex(1);
    setLoading(false);
    setHasMore((initialArticles?.length || 0) >= 20);
    setQuery("");
    setSearching(false);
  }, [section, initialArticles]);

  useEffect(() => {
    return subscribeWebsiteSync((detail) => {
      if (detail?.type === "catalog_synced" || detail?.type === "latest_synced") {
        const extra = getMoreArticles(section, batchIndex, club?.rawClub || null);
        if (Array.isArray(extra) && extra.length > 0) {
          setHasMore(true);
        }
      }
    });
  }, [batchIndex, club, section]);

  useEffect(() => {
    if (searching) inputRef.current?.focus();
  }, [searching]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleLoadMore = useCallback(() => {
    if (loading || !hasMore) return;
    const nextBatch = getMoreArticles(section, batchIndex, club?.rawClub || null);
    if (!nextBatch.length) {
      setHasMore(false);
      return;
    }
    setArticles((prev) => {
      const seen = new Set(prev.map((a) => a.id));
      const uniqueNext = nextBatch.filter((a) => a?.id && !seen.has(a.id));
      if (!uniqueNext.length) {
        setHasMore(false);
        return prev;
      }
      if (nextBatch.length < 20) setHasMore(false);
      return [...prev, ...uniqueNext];
    });
    setBatchIndex((prev) => prev + 1);
  }, [batchIndex, club, hasMore, loading, section]);

  const displayedArticles = useMemo(
    () => (query.trim() ? filterArticles(articles, "Headline", query) : articles),
    [articles, query]
  );

  const closeSearch = () => {
    setQuery("");
    setSearching(false);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto w-full max-w-[480px] pb-24">
        <header className="sticky top-0 z-30 border-b border-border/60 bg-background">
          <div className="flex h-14 items-center gap-3 px-4">
            <button
              type="button"
              aria-label="Back to home"
              onClick={onBack}
              className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-secondary hover:text-foreground"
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
                  placeholder={`Search ${title}`}
                  className="h-9 border-0 bg-secondary pl-9 pr-9 text-sm placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary"
                />
                <button
                  type="button"
                  aria-label="Close search"
                  onClick={closeSearch}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <>
                {isTrending || section === "Hot" ? (
                  <Flame className="h-4 w-4 shrink-0 text-orange-500" />
                ) : isClub ? (
                  club.logo ? (
                    <img
                      src={club.logo}
                      alt={club.name}
                      className="h-5 w-5 shrink-0 object-contain"
                    />
                  ) : (
                    <span
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[8px] font-bold text-white"
                      style={{ backgroundColor: club.color }}
                    >
                      {club.short}
                    </span>
                  )
                ) : (
                  <Newspaper className="h-4 w-4 shrink-0 text-primary" />
                )}

                <h1 className="min-w-0 flex-1 truncate font-heading text-[15px] font-semibold tracking-tight">
                  {title}
                </h1>

                <button
                  type="button"
                  aria-label="Search"
                  onClick={() => setSearching(true)}
                  className="text-foreground/80 transition-colors hover:text-foreground"
                >
                  <Search className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </header>

        {displayedArticles.length === 0 ? (
          <div className="mt-16 flex flex-col items-center gap-2 px-8 text-center">
            <SearchX className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-semibold">No stories found</p>
            <p className="text-xs text-muted-foreground">
              Try searching for another player, match, or keyword.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-2">
              {displayedArticles.map((article) => (
                <ArticleRow
                  key={article.id}
                  article={article}
                  isRead={readIds?.has(article.id)}
                  onSelect={onSelectArticle}
                />
              ))}
            </div>
            <InfiniteScrollLoader
              loading={loading}
              onLoadMore={handleLoadMore}
              hasMore={hasMore}
              disabled={Boolean(query.trim())}
            />
          </>
        )}
      </div>

      <BottomNav
        favoriteClub={favoriteClub}
        onSelectNews={onReturnHome || onBack}
        onSelectStats={onSelectStats}
        onSelectFollowing={onSelectFollowing}
        onSelectPlay={onSelectPlay}
        onSelectMatches={onSelectMatches}
      />
    </div>
  );
}


