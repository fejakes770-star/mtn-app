import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  History,
  Info,
  Newspaper,
  User,
} from "lucide-react";
import { toast } from "sonner";
import ArticleRow from "@/src/components/football/ArticleRow";
import ClubFixturesView from "@/src/components/football/ClubFixturesView";
import ClubPlayersView from "@/src/components/football/ClubPlayersView";
import ClubResultsView from "@/src/components/football/ClubResultsView";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { fetchClubRosterStrict, getClubRosterInstant } from "@/src/data/followPlayers";
import {
  areStaticImagesWarm,
  ensureRosterPhotosOffline,
  getResolvedMemberPhoto,
  warmStaticImages,
} from "@/src/data/offlinePhotoStore";
import {
  loadFollowState,
  subscribeFollowState,
  toggleFollowedClubId,
} from "@/src/data/followStorage";
import {
  getClubMatchesAndStats,
  getClubNewsArticles,
  getEntityInfoRows,
  getMoreClubNewsArticles,
} from "@/src/data/footballNews";
import {
  fetchAndCacheClubProfile,
  getOfflineClubProfile,
  subscribeOfflineClubs,
} from "@/src/data/offlineClubStore";
import {
  addDaysToDateKey,
  fetchAndCacheMatchRange,
  fetchClubMatchesFromAgent,
  formatLocalDateKey,
  getClubMatchesFromMatchStore,
  getMatchDisplayStatus,
  mergeClubMatchBundles,
  preloadVisibleMatchCenters,
  subscribeOfflineMatches,
} from "@/src/data/offlineMatchStore";
import { subscribeLiveSyncEvents } from "@/src/data/liveSyncClient";
import { subscribeOfflinePlayers } from "@/src/data/offlinePlayerStore";
import { subscribeWebsiteSync } from "@/src/data/mfnWebsiteApi";
import { useStatusBarSplash } from "@/src/hooks/useStatusBarSplash";
import { useHorizontalTabSwipe } from "@/src/hooks/useHorizontalTabSwipe";

const CLUB_TABS = ["News", "Fixtures", "Results", "Stats", "Players", "Info"];

const CLUB_BUTTONS = [
  { key: "News", label: "News", icon: Newspaper },
  { key: "Fixtures", label: "Fixtures", icon: Calendar },
  { key: "Results", label: "Results", icon: History },
  { key: "Stats", label: "Stats", icon: BarChart3 },
  { key: "Players", label: "Players", icon: User },
  { key: "Info", label: "Info", icon: Info },
];

const CLUBS_BY_ID = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c]));
const CLUBS_BY_NAME = new Map(
  ALL_FOLLOW_CLUBS.map((c) => [c.name.toLowerCase().trim(), c])
);

const DEFAULT_CLUB_COLORS = {
  "epl-man-utd": "#DA291C",
  "epl-man-city": "#1D6FA5",
  "epl-liverpool": "#C8102E",
  "epl-arsenal": "#EF0107",
  "epl-chelsea": "#034694",
  "epl-tottenham": "#132257",
  "epl-newcastle": "#241F20",
  "epl-aston-villa": "#670E36",
  "epl-west-ham": "#7A263A",
  "epl-brighton": "#0057B8",
  "laliga-real-madrid": "#085098",
  "laliga-fc-barcelona": "#A50044",
  "laliga-atletico-madrid": "#CB3524",
  "seriea-inter-milan": "#010E80",
  "seriea-ac-milan": "#C8102E",
  "seriea-juventus": "#262626",
  "seriea-napoli": "#008FD7",
  "bl-bayern-munich": "#DC052D",
  "bl-borussia-dortmund": "#9A7D0A",
  "bl-bayer-leverkusen": "#E32221",
  "l1-psg": "#004170",
  "spl-al-nassr": "#B48900",
  "spl-al-hilal": "#004C97",
  "spl-al-ittihad": "#9A7D0A",
  "spl-al-ahli": "#007A3D",
};

function adjustHexBrightness(hex = "#085098", amount = -16) {
  const clean = String(hex || "").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#085098";
  const r = Math.min(255, Math.max(0, parseInt(clean.slice(0, 2), 16) + amount));
  const g = Math.min(255, Math.max(0, parseInt(clean.slice(2, 4), 16) + amount));
  const b = Math.min(255, Math.max(0, parseInt(clean.slice(4, 6), 16) + amount));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function getReadableSplashHex(hex = "#085098") {
  const clean = String(hex || "").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#085098";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum > 0.72) return adjustHexBrightness(`#${clean}`, -85);
  return `#${clean}`;
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function MiniClubBadge({ logo, name, className = "h-4 w-4" }) {
  const [failed, setFailed] = useState(false);
  const resolved = logo ? getResolvedMemberPhoto(logo) || logo : "";
  if (!resolved || failed) {
    return (
      <span
        className={`flex ${className} shrink-0 items-center justify-center rounded-full bg-white/10 text-[7px] font-extrabold text-white`}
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

export default function ClubProfilePage({
  club: initialClub,
  onBack,
  onOpenPlayerProfile,
  readIds,
  onSelectArticle,
  onSelectMatch,
}) {
  const matchedCatalogClub = useMemo(() => {
    if (!initialClub) return null;
    if (initialClub.id && CLUBS_BY_ID.has(initialClub.id)) {
      return CLUBS_BY_ID.get(initialClub.id);
    }
    const norm = (initialClub.name || "").toLowerCase().trim();
    if (norm && CLUBS_BY_NAME.has(norm)) {
      return CLUBS_BY_NAME.get(norm);
    }
    return (
      ALL_FOLLOW_CLUBS.find(
        (c) =>
          norm && (c.name.toLowerCase().includes(norm) || norm.includes(c.name.toLowerCase()))
      ) || null
    );
  }, [initialClub]);

  const resolvedBaseClub = useMemo(() => {
    const id = matchedCatalogClub?.id || initialClub?.id || "";
    const name = matchedCatalogClub?.name || initialClub?.name || "Club";
    const offline = getOfflineClubProfile(id, name);
    return {
      ...matchedCatalogClub,
      ...initialClub,
      ...offline,
      id: offline?.id || id,
      externalId:
        offline?.externalId ||
        matchedCatalogClub?.externalId ||
        initialClub?.externalId ||
        "",
      name: offline?.name || name,
      logo: matchedCatalogClub?.logo || initialClub?.logo || offline?.logoUrl || "",
      league: offline?.league || matchedCatalogClub?.league || initialClub?.league || "League",
    };
  }, [initialClub, matchedCatalogClub]);

  const [clubProfile, setClubProfile] = useState(resolvedBaseClub);
  const [activeTab, setActiveTab] = useState("News");
  const [followState, setFollowState] = useState(() => loadFollowState());
  const [clubRoster, setClubRoster] = useState(() =>
    getClubRosterInstant(resolvedBaseClub.id, resolvedBaseClub.name)
  );
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [extraArticles, setExtraArticles] = useState([]);
  const [newsBatch, setNewsBatch] = useState(1);
  const [loadingMoreNews, setLoadingMoreNews] = useState(false);
  const [newsCatalogVersion, setNewsCatalogVersion] = useState(0);
  const [hasMoreNews, setHasMoreNews] = useState(true);
  const [matchStoreVersion, setMatchStoreVersion] = useState(0);
  const [agentMatchBundle, setAgentMatchBundle] = useState(null);
  const [navHeight, setNavHeight] = useState(64);
  const [heroLogoReady, setHeroLogoReady] = useState(() =>
    areStaticImagesWarm([resolvedBaseClub?.logo || resolvedBaseClub?.logoUrl].filter(Boolean))
  );

  const heroRef = useRef(null);
  const navRef = useRef(null);
  const tabRefs = useRef({});
  const loadMoreTimerRef = useRef(null);
  const warmedOlderClubRef = useRef(null);

  useEffect(() => {
    return subscribeFollowState((next) => setFollowState(next));
  }, []);

  // Measure sticky linear nav bar height so Fixture month headers trap directly beneath it
  useEffect(() => {
    const node = navRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      if (rect.height > 0) setNavHeight(Math.round(rect.height));
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(node);
      return () => ro.disconnect();
    }
    return undefined;
  }, [activeTab]);

  useEffect(() => {
    return () => {
      if (loadMoreTimerRef.current) clearTimeout(loadMoreTimerRef.current);
    };
  }, []);

  // Hydrate & sync 6-day offline club profile + instant Match Store & LiveScore eye-watch updates
  useEffect(() => {
    setActiveTab("News");
    setExtraArticles([]);
    setNewsBatch(1);
    setHasMoreNews(true);
    setLoadingMoreNews(false);
    setClubProfile(resolvedBaseClub);
    setAgentMatchBundle(null);

    const controller = new AbortController();
    fetchAndCacheClubProfile(resolvedBaseClub, controller.signal).then((fresh) => {
      if (fresh) {
        setClubProfile((prev) => ({
          ...prev,
          ...fresh,
          logo: prev.logo || fresh.logoUrl,
        }));
      }
    });

    fetchClubMatchesFromAgent(resolvedBaseClub, controller.signal).then((bundle) => {
      if (bundle) {
        setAgentMatchBundle(bundle);
      }
    });

    const unsubClubs = subscribeOfflineClubs(() => {
      const updated = getOfflineClubProfile(resolvedBaseClub.id, resolvedBaseClub.name);
      if (updated) {
        setClubProfile((prev) => ({
          ...prev,
          ...updated,
          logo: prev.logo || updated.logoUrl,
        }));
      }
    });

    const unsubMatches = subscribeOfflineMatches(() => {
      setMatchStoreVersion((v) => v + 1);
      void fetchClubMatchesFromAgent(resolvedBaseClub, controller.signal).then((bundle) => {
        if (bundle) setAgentMatchBundle(bundle);
      });
    });

    const unsubLiveSync = subscribeLiveSyncEvents((payload) => {
      const ids = Array.isArray(payload?.affectedClubIds) ? payload.affectedClubIds : [];
      const names = Array.isArray(payload?.affectedClubNames) ? payload.affectedClubNames : [];
      const normClub = (resolvedBaseClub.name || "").toLowerCase().trim();
      const hitsClub =
        (resolvedBaseClub.id && ids.includes(resolvedBaseClub.id)) ||
        (normClub &&
          names.some((n) => {
            const ln = String(n || "").toLowerCase().trim();
            return ln && (ln.includes(normClub) || normClub.includes(ln));
          }));

      if (hitsClub) {
        void fetchClubMatchesFromAgent(resolvedBaseClub, controller.signal).then((bundle) => {
          if (bundle) setAgentMatchBundle(bundle);
        });
        if (payload?.statsChanged) {
          void fetchAndCacheClubProfile(resolvedBaseClub, controller.signal, true).then(
            (fresh) => {
              if (fresh) {
                setClubProfile((prev) => ({
                  ...prev,
                  ...fresh,
                  logo: prev.logo || fresh.logoUrl,
                }));
              }
            }
          );
        }
      }
    });

    const livePoll = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void fetchClubMatchesFromAgent(resolvedBaseClub, controller.signal).then((bundle) => {
        if (bundle) setAgentMatchBundle(bundle);
      });
    }, 10000);

    return () => {
      clearInterval(livePoll);
      controller.abort();
      unsubClubs();
      unsubMatches();
      unsubLiveSync();
    };
  }, [resolvedBaseClub]);

  // Eagerly resolve strict club squad + enriched season stats, coaches & staff
  useEffect(() => {
    const targetId = clubProfile?.id;
    const targetName = clubProfile?.name;
    if (!targetId && !targetName) return;

    const controller = new AbortController();
    const instant = getClubRosterInstant(targetId, targetName);
    const hasEnrichedSquad = instant.length > 0 && instant.some((m) => Boolean(m.squadSyncedAt));

    if (instant.length > 0) {
      setClubRoster(instant);
      setLoadingRoster(false);
      void ensureRosterPhotosOffline(instant);
    } else {
      setLoadingRoster(true);
    }

    if (!hasEnrichedSquad) {
      fetchClubRosterStrict(targetId, targetName, controller.signal)
        .then((players) => {
          if (players && players.length > 0) {
            setClubRoster(players);
            void ensureRosterPhotosOffline(players);
          }
          setLoadingRoster(false);
        })
        .catch(() => setLoadingRoster(false));
    }

    const unsub = subscribeOfflinePlayers(() => {
      const refreshed = getClubRosterInstant(targetId, targetName);
      if (refreshed.length > 0) {
        setClubRoster(refreshed);
        setLoadingRoster(false);
        void ensureRosterPhotosOffline(refreshed);
      }
    });

    return () => {
      controller.abort();
      unsub();
    };
  }, [clubProfile?.id, clubProfile?.name]);

  // Splash color + scroll-based phone status bar syncing
  const rawClubColor =
    clubProfile?.clubColor ||
    DEFAULT_CLUB_COLORS[clubProfile?.id] ||
    clubRoster[0]?.clubColor ||
    "#085098";
  const heroTopColor = useMemo(() => getReadableSplashHex(rawClubColor), [rawClubColor]);
  const heroBottomColor = useMemo(
    () => adjustHexBrightness(heroTopColor, -18),
    [heroTopColor]
  );

  const { isPinned } = useStatusBarSplash(heroRef, heroTopColor);

  const handleSelectTab = useCallback((nextTab) => {
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
      behavior: "smooth",
    });
  }, []);

  const { dragOffset, swipeHandlers } = useHorizontalTabSwipe(
    CLUB_TABS,
    activeTab,
    handleSelectTab
  );

  const isFollowed = useMemo(() => {
    const cid = clubProfile?.id;
    if (!cid) return false;
    return followState.followedClubIds.has(cid) || followState.favoriteClubId === cid;
  }, [clubProfile?.id, followState.favoriteClubId, followState.followedClubIds]);

  const handleToggleFollow = () => {
    const cid = clubProfile?.id;
    if (!cid) return;
    const nextSet = toggleFollowedClubId(cid);
    toast(
      nextSet.has(cid)
        ? `Following ${clubProfile.name}`
        : `Unfollowed ${clubProfile.name}`
    );
  };

  useEffect(() => {
    return subscribeWebsiteSync((detail) => {
      if (detail?.type === "catalog_synced" || detail?.type === "latest_synced" || detail?.type === "deleted_ids") {
        setNewsCatalogVersion((v) => v + 1);
        setHasMoreNews(true);
      }
    });
  }, []);

  const fallbackClubData = useMemo(() => getClubMatchesAndStats(clubProfile), [clubProfile]);
  const baseClubArticles = useMemo(() => {
    void newsCatalogVersion;
    return getClubNewsArticles(clubProfile);
  }, [clubProfile, newsCatalogVersion]);
  const clubArticles = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const a of [...baseClubArticles, ...extraArticles]) {
      if (a?.id && !seen.has(a.id)) {
        seen.add(a.id);
        out.push(a);
      }
    }
    return out;
  }, [baseClubArticles, extraArticles]);

  const handleLoadMoreNews = useCallback(() => {
    if (loadingMoreNews || !clubProfile || !hasMoreNews || baseClubArticles.length < 12) {
      if (baseClubArticles.length < 12) setHasMoreNews(false);
      return;
    }
    setLoadingMoreNews(true);
    const currentBatch = newsBatch;
    loadMoreTimerRef.current = setTimeout(() => {
      const more = getMoreClubNewsArticles(clubProfile, currentBatch);
      if (!more.length) {
        setHasMoreNews(false);
      } else {
        setExtraArticles((prev) => [...prev, ...more]);
        setNewsBatch((b) => b + 1);
        if (more.length < 12) setHasMoreNews(false);
      }
      setLoadingMoreNews(false);
    }, 200);
  }, [baseClubArticles.length, clubProfile, hasMoreNews, loadingMoreNews, newsBatch]);
  const fallbackInfoRows = useMemo(() => getEntityInfoRows(clubProfile, false), [clubProfile]);

  // Header metrics (real 6-day AI agent data with clean seeded fallback)
  const totalMarketMillions = useMemo(() => {
    if (clubProfile?.totalMarketValue > 0) {
      return Math.round(clubProfile.totalMarketValue / 1_000_000);
    }
    const rosterSum = clubRoster.reduce((acc, p) => acc + (p.marketValue || 0), 0);
    if (rosterSum > 0) return Math.round(rosterSum / 1_000_000);
    return 480;
  }, [clubProfile?.totalMarketValue, clubRoster]);

  const worldRank = clubProfile?.worldRank > 0 ? clubProfile.worldRank : 12;
  const leaguePos = clubProfile?.leaguePosition ?? fallbackClubData.position;
  const recordText =
    typeof clubProfile?.wins === "number" && clubProfile.played > 0
      ? `${clubProfile.wins}W ${clubProfile.draws}D ${clubProfile.losses}L`
      : `${fallbackClubData.stats[1]?.value || 10}W ${fallbackClubData.form.filter((f) => f === "D").length}D ${fallbackClubData.form.filter((f) => f === "L").length}L`;
  const last5List =
    Array.isArray(clubProfile?.last5) && clubProfile.last5.length > 0
      ? clubProfile.last5
      : fallbackClubData.form;

  // Unified Match Store + Full-Season Fixtures shared directly with MatchesPage
  const unifiedMatchBundle = useMemo(() => {
    void matchStoreVersion;
    const localBundle = getClubMatchesFromMatchStore(clubProfile);
    return mergeClubMatchBundles(localBundle, agentMatchBundle);
  }, [agentMatchBundle, clubProfile, matchStoreVersion]);

  const lastMatchSummary = unifiedMatchBundle.lastMatch;
  const nextMatchSummary = unifiedMatchBundle.nextMatch;
  const fixturesList = unifiedMatchBundle.fixtures;

  const todayKey = formatLocalDateKey(new Date());

  const previousCount = useMemo(
    () => fixturesList.filter((fx) => fx.dateKey && fx.dateKey < todayKey).length,
    [fixturesList, todayKey]
  );

  // Ensure older match history is warmed when inspecting Fixtures or Results
  useEffect(() => {
    if (activeTab !== "Fixtures" && activeTab !== "Results") return;
    const clubKey = clubProfile?.id || clubProfile?.name || "";
    if (!clubKey || warmedOlderClubRef.current === clubKey || previousCount >= 3) return;
    warmedOlderClubRef.current = clubKey;
    void fetchAndCacheMatchRange(addDaysToDateKey(todayKey, -15), 14, "backward");
  }, [activeTab, clubProfile?.id, clubProfile?.name, previousCount, todayKey]);

  // Proactively prefetch this club's next/recent match centers so clicking any match box loads instantaneously
  useEffect(() => {
    const targets = [
      nextMatchSummary,
      lastMatchSummary,
      ...fixturesList.slice(0, 6),
    ].filter(Boolean);
    if (targets.length > 0) {
      void preloadVisibleMatchCenters(targets.slice(0, 6));
    }
  }, [fixturesList, lastMatchSummary, nextMatchSummary]);

  // Preload & decode hero club logo + summary opponent crests automatically
  useEffect(() => {
    const heroCrest = clubProfile?.logo || clubProfile?.logoUrl || "";
    const matchCrests = [
      lastMatchSummary?.homeLogo,
      lastMatchSummary?.awayLogo,
      nextMatchSummary?.homeLogo,
      nextMatchSummary?.awayLogo,
    ].filter(Boolean);
    const allCrests = [heroCrest, ...matchCrests].filter(Boolean);
    if (allCrests.length === 0 || areStaticImagesWarm(allCrests)) {
      setHeroLogoReady(true);
      return undefined;
    }
    let cancelled = false;
    setHeroLogoReady(areStaticImagesWarm(heroCrest ? [heroCrest] : []));
    void warmStaticImages(allCrests, 900).finally(() => {
      if (!cancelled) setHeroLogoReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [
    clubProfile?.logo,
    clubProfile?.logoUrl,
    lastMatchSummary?.awayLogo,
    lastMatchSummary?.homeLogo,
    nextMatchSummary?.awayLogo,
    nextMatchSummary?.homeLogo,
  ]);

  const statCards = useMemo(() => {
    if (clubProfile?.played > 0) {
      return [
        { label: "League Position", value: `#${clubProfile.leaguePosition ?? "—"}` },
        { label: "League Points", value: `${clubProfile.points} pts` },
        { label: "Goals / Match", value: clubProfile.teamStats?.goalsPerMatch || "—" },
        { label: "Conceded / Match", value: clubProfile.teamStats?.goalsConcededPerMatch || "—" },
        { label: "Goal Difference", value: clubProfile.teamStats?.goalDiff || "—" },
        { label: "Avg Starter Age", value: clubProfile.teamStats?.averageStarterAge || "—" },
      ];
    }
    return fallbackClubData.stats;
  }, [clubProfile, fallbackClubData.stats]);

  const infoRows = useMemo(() => {
    if (clubProfile?.venue?.name) {
      const rows = [
        { label: "Club", value: clubProfile.name },
        { label: "League", value: clubProfile.league || "—" },
        { label: "World Rank", value: `WR ${worldRank}` },
        { label: "Total Market Value", value: `${totalMarketMillions}M €` },
        { label: "League Position", value: `#${leaguePos}` },
        { label: "League Record", value: recordText },
        { label: "Last 5 Form", value: last5List.join(" · ") },
        { label: "Stadium", value: clubProfile.venue.name },
      ];
      if (clubProfile.venue.city || clubProfile.venue.country) {
        rows.push({
          label: "Location",
          value: [clubProfile.venue.city, clubProfile.venue.country].filter(Boolean).join(", "),
        });
      }
      if (clubProfile.venue.capacity) {
        rows.push({
          label: "Capacity",
          value: Number(clubProfile.venue.capacity).toLocaleString(),
        });
      }
      if (clubProfile.venue.opened) {
        rows.push({ label: "Opened", value: String(clubProfile.venue.opened) });
      }
      return rows;
    }
    return fallbackInfoRows;
  }, [clubProfile, fallbackInfoRows, last5List, leaguePos, recordText, totalMarketMillions, worldRank]);

  if (!clubProfile) return null;

  const clubCrest = clubProfile.logo || clubProfile.logoUrl;

  return (
    <div data-no-header-tint="true" className="min-h-screen bg-[#121212] text-white" {...swipeHandlers}>
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212] pb-10">
        {/* Club Splash Hero Header (matches PlayerProfilePage & Club Profile layout) */}
        <section
          ref={heroRef}
          data-preserve-dark="true"
          className="relative overflow-hidden px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3"
          style={{
            background: `linear-gradient(180deg, ${heroTopColor} 0%, ${heroBottomColor} 100%)`,
          }}
        >
          {/* Top Bar: White Back Arrow + Outlined/White Follow Button */}
          <div
            data-app-top-bar="true"
            className="-mx-4 -mt-[max(12px,env(safe-area-inset-top))] mb-1 flex items-center justify-between px-4 pt-[max(12px,env(safe-area-inset-top))] pb-2 transition-colors"
          >
            <button
              type="button"
              aria-label="Back"
              onClick={onBack}
              className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15"
            >
              <ChevronLeft className="h-7 w-7 stroke-[2.4]" />
            </button>

            <button
              type="button"
              onClick={handleToggleFollow}
              className={`rounded-full px-5 py-1.5 text-[13px] font-bold transition-colors ${
                isFollowed
                  ? "border border-white/85 bg-white/10 text-white hover:bg-white/20"
                  : "bg-white text-black shadow hover:bg-white/90"
              }`}
            >
              {isFollowed ? "Following" : "Follow"}
            </button>
          </div>

          {/* Club White Circle Crest (side-by-side left, matching PlayerProfilePage) + Name + League */}
          <div className="relative z-10 mt-3 flex items-center gap-4">
            <div className="flex h-[78px] w-[78px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/90 bg-white p-2 shadow-md">
              {clubCrest ? (
                <img
                  src={getResolvedMemberPhoto(clubCrest) || clubCrest}
                  alt={clubProfile.name}
                  loading="eager"
                  decoding="sync"
                  referrerPolicy="no-referrer"
                  className={`h-full w-full object-contain transition-opacity duration-150 ${
                    heroLogoReady ? "opacity-100" : "opacity-0"
                  }`}
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-[20px] font-black text-neutral-900">
                  {getInitials(clubProfile.name)}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="truncate font-heading text-[24px] font-extrabold leading-tight tracking-tight text-white">
                {clubProfile.name}
              </h1>
              <p className="mt-1 truncate text-[13.5px] font-medium text-white/90">
                {clubProfile.league}
                {clubProfile.venue?.city ? ` · ${clubProfile.venue.city}` : ""}
              </p>
            </div>
          </div>

          {/* World Rank & Total Market Value Row */}
          <div className="relative z-10 mt-3.5 flex items-center gap-2 text-[12.5px] font-medium text-white/90">
            <span>
              WR {worldRank} | Total Market Value {totalMarketMillions}M €
            </span>
          </div>

          {/* 3-Column Metrics Capsule: League Position | League Results | Last 5 */}
          <div className="relative z-10 mt-3 grid grid-cols-3 divide-x divide-white/15 rounded-xl border border-white/15 bg-black/25 py-2.5 text-center backdrop-blur-[2px]">
            <div className="flex flex-col items-center justify-center px-1.5">
              <span className="text-[11px] font-medium text-white/70">
                League Position
              </span>
              <span className="mt-0.5 text-[15px] font-extrabold leading-tight text-white">
                {leaguePos}
              </span>
            </div>

            <div className="flex flex-col items-center justify-center px-1.5">
              <span className="text-[11px] font-medium text-white/70">
                League Results
              </span>
              <span className="mt-0.5 text-[14px] font-extrabold leading-tight text-white">
                {recordText}
              </span>
            </div>

            <div className="flex flex-col items-center justify-center px-1.5">
              <span className="text-[11px] font-medium text-white/70">
                Last 5
              </span>
              <span className="mt-0.5 text-[13.5px] font-extrabold leading-tight tracking-wider text-white">
                {last5List.join(" ")}
              </span>
            </div>
          </div>
        </section>

        {/* Sticky Linear Card-View Buttons Bar (#121212 strip with #1E1E1E cards) */}
        <nav
          ref={navRef}
          className={`sticky top-0 z-30 grid grid-cols-6 gap-1.5 border-b border-[#121212] bg-[#121212] px-3 py-2.5 transition-shadow ${
            isPinned ? "pt-[max(10px,env(safe-area-inset-top))] shadow-[0_6px_18px_rgba(0,0,0,0.45)]" : ""
          }`}
        >
          {CLUB_BUTTONS.map(({ key, label, icon: Icon }) => {
            const isActive = activeTab === key;
            return (
              <button
                key={key}
                ref={(el) => {
                  tabRefs.current[key] = el;
                }}
                type="button"
                onClick={() => handleSelectTab(key)}
                data-pill-surface={isActive ? undefined : "true"}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition-colors ${
                  isActive
                    ? "border-[#22c55e] bg-[#16a34a] text-white shadow-[0_4px_12px_rgba(22,163,74,0.35)]"
                    : "border-white/[0.08] bg-[#1E1E1E] text-white/85 hover:border-white/25"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate text-[10px] font-bold leading-none">
                  {label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Swipeable Body Sections (#121212 background, #1E1E1E boxes, #121212 split lines) */}
        <main
          className="flex-1 bg-[#121212] transition-transform duration-150 ease-out"
          style={dragOffset ? { transform: `translateX(${dragOffset}px)` } : undefined}
        >
          {activeTab === "News" && (() => {
            const lastStatus = lastMatchSummary ? getMatchDisplayStatus(lastMatchSummary) : null;
            const nextStatus = nextMatchSummary ? getMatchDisplayStatus(nextMatchSummary) : null;
            return (
              <div className="bg-[#121212]">
                {/* 2-Column Match Strip: Last/Live Match vs Next Match (synced directly from Match Page) */}
                {(lastMatchSummary || nextMatchSummary) && (
                  <div className="grid grid-cols-2 divide-x divide-[#121212] border-b-4 border-[#121212] bg-[#1E1E1E]">
                    {/* Left: Live or Recent Result */}
                    {lastMatchSummary ? (
                      <button
                        type="button"
                        onClick={() => onSelectMatch?.(lastMatchSummary)}
                        className="px-3.5 py-3 text-left transition-colors hover:bg-white/[0.03]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="truncate text-[11px] font-medium text-white/55">
                            {lastMatchSummary.competition}
                            {lastMatchSummary.dateLabel ? ` · ${lastMatchSummary.dateLabel}` : ""}
                          </p>
                          {lastStatus?.isLive ? (
                            <span
                              data-preserve-dark="true"
                              className="inline-flex shrink-0 items-center gap-1 rounded bg-[#16a34a] px-1.5 py-0.5 text-[9.5px] font-extrabold text-white"
                            >
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                              {lastStatus.combinedText}
                            </span>
                          ) : lastStatus?.isFullTime ? (
                            <span className="shrink-0 text-[9.5px] font-bold text-white/60">
                              {lastStatus.badgeText}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <MiniClubBadge
                                logo={lastMatchSummary.homeLogo}
                                name={lastMatchSummary.homeName}
                              />
                              <span className="truncate text-[13px] font-semibold text-white/85">
                                {lastMatchSummary.homeShort || lastMatchSummary.homeName}
                              </span>
                            </div>
                            <span
                              data-preserve-dark={lastStatus?.isLive ? "true" : undefined}
                              className={`shrink-0 text-[13px] font-bold tabular-nums ${
                                lastStatus?.isLive ? "text-[#22c55e]" : "text-white/85"
                              }`}
                            >
                              {lastMatchSummary.homeScore ?? "-"}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <MiniClubBadge
                                logo={lastMatchSummary.awayLogo}
                                name={lastMatchSummary.awayName}
                              />
                              <span className="truncate text-[13px] font-semibold text-white">
                                {lastMatchSummary.awayShort || lastMatchSummary.awayName}
                              </span>
                            </div>
                            <span
                              data-preserve-dark={lastStatus?.isLive ? "true" : undefined}
                              className={`shrink-0 text-[13px] font-bold tabular-nums ${
                                lastStatus?.isLive ? "text-[#22c55e]" : "text-white"
                              }`}
                            >
                              {lastMatchSummary.awayScore ?? "-"}
                            </span>
                          </div>
                        </div>
                      </button>
                    ) : (
                      <div className="px-3.5 py-3 text-[11px] text-white/45">No recent match</div>
                    )}

                    {/* Right: Next Match */}
                    {nextMatchSummary ? (
                      <button
                        type="button"
                        onClick={() => onSelectMatch?.(nextMatchSummary)}
                        className="px-3.5 py-3 text-left transition-colors hover:bg-white/[0.03]"
                      >
                        <p className="truncate text-[11px] font-medium text-white/55">
                          {nextMatchSummary.competition}
                          {nextMatchSummary.roundLabel ? ` ${nextMatchSummary.roundLabel}` : ""}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-center gap-2">
                              <MiniClubBadge
                                logo={nextMatchSummary.homeLogo}
                                name={nextMatchSummary.homeName}
                              />
                              <span className="truncate text-[13px] font-semibold text-white">
                                {nextMatchSummary.homeShort || nextMatchSummary.homeName}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MiniClubBadge
                                logo={nextMatchSummary.awayLogo}
                                name={nextMatchSummary.awayName}
                              />
                              <span className="truncate text-[13px] font-semibold text-white/85">
                                {nextMatchSummary.awayShort || nextMatchSummary.awayName}
                              </span>
                            </div>
                          </div>

                          <div className="shrink-0 text-right text-[11.5px] font-bold leading-tight text-white/90">
                            <span className="block">{nextMatchSummary.dateLabel || "Soon"}</span>
                            <span className="mt-0.5 block text-white/75">
                              {nextMatchSummary.timeLabel || nextStatus?.badgeText}
                            </span>
                          </div>
                        </div>
                      </button>
                    ) : (
                      <div className="px-3.5 py-3 text-[11px] text-white/45">No upcoming fixture</div>
                    )}
                  </div>
                )}

                {/* Homepage-style News Articles from the shared host news feed */}
                <div className="bg-[#121212]">
                  {clubArticles.length === 0 ? (
                    <div className="px-6 py-12 text-center text-xs text-white/55">
                      No published news for {clubProfile.name} yet. New updates appear automatically.
                    </div>
                  ) : (
                    <>
                      {clubArticles.map((article) => (
                        <ArticleRow
                          key={article.id}
                          article={article}
                          isRead={readIds?.has(article.id)}
                          onSelect={onSelectArticle}
                        />
                      ))}
                      <InfiniteScrollLoader
                        loading={loadingMoreNews}
                        onLoadMore={handleLoadMoreNews}
                        hasMore={hasMoreNews && baseClubArticles.length >= 12}
                      />
                    </>
                  )}
                </div>
              </div>
            );
          })()}

          {activeTab === "Fixtures" && (
            <ClubFixturesView
              club={clubProfile}
              fixtures={fixturesList}
              stickyTop={navHeight}
              onSelectMatch={onSelectMatch}
            />
          )}

          {activeTab === "Stats" && (
            <div className="space-y-3 p-3">
              <div className="grid grid-cols-2 gap-2">
                {statCards.map((st) => (
                  <div
                    key={st.label}
                    className="rounded-xl border border-white/[0.06] bg-[#1E1E1E] px-3.5 py-3"
                  >
                    <span className="block text-[11px] font-medium text-white/60">
                      {st.label}
                    </span>
                    <span className="mt-1 block font-heading text-[20px] font-extrabold text-white">
                      {st.value}
                    </span>
                  </div>
                ))}
              </div>

              {(clubProfile.topPlayers?.goals?.length > 0 ||
                clubProfile.topPlayers?.rating?.length > 0) && (
                <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#1E1E1E]">
                  <div className="border-b border-[#121212] px-4 py-2.5 text-[12px] font-bold uppercase tracking-wider text-white/60">
                    Top Club Performers
                  </div>
                  {[
                    ...(clubProfile.topPlayers?.rating?.slice(0, 1).map((p) => ({
                      ...p,
                      metric: "Avg Rating",
                    })) || []),
                    ...(clubProfile.topPlayers?.goals?.slice(0, 1).map((p) => ({
                      ...p,
                      metric: "Top Scorer",
                    })) || []),
                    ...(clubProfile.topPlayers?.assists?.slice(0, 1).map((p) => ({
                      ...p,
                      metric: "Top Assists",
                    })) || []),
                  ].map((leader) => (
                    <button
                      key={`${leader.metric}-${leader.id}`}
                      type="button"
                      onClick={() => {
                        const match =
                          clubRoster.find((r) => r.id === leader.id) || {
                            id: leader.id,
                            externalId: leader.externalId,
                            name: leader.name,
                            shortName: leader.name,
                            clubId: clubProfile.id,
                            clubName: clubProfile.name,
                            clubColor: heroTopColor,
                            league: clubProfile.league,
                            photoUrl: leader.photoUrl,
                            countryCode: leader.countryCode,
                          };
                        onOpenPlayerProfile?.(match);
                      }}
                      className="flex w-full items-center justify-between border-b border-[#121212] px-4 py-3 text-left last:border-b-0 hover:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-end justify-center overflow-hidden rounded-full bg-white">
                          <img
                            src={getResolvedMemberPhoto(leader.photoUrl) || leader.photoUrl}
                            alt={leader.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top"
                          />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-[10.5px] font-semibold uppercase text-[#4ade80]">
                            {leader.metric}
                          </span>
                          <span className="block truncate text-[14px] font-bold text-white">
                            {leader.name}
                          </span>
                        </div>
                      </div>
                      <span
                        data-pill-surface="true"
                        className="ml-3 shrink-0 rounded-lg border border-white/[0.08] bg-[#121212] px-2.5 py-1 text-[13px] font-extrabold text-white"
                      >
                        {leader.value}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "Players" && (
            <ClubPlayersView
              roster={clubRoster}
              club={{ ...clubProfile, clubColor: rawClubColor }}
              loading={loadingRoster}
              onSelectMember={(member) => onOpenPlayerProfile?.(member)}
            />
          )}

          {activeTab === "Info" && (
            <div className="bg-[#121212]">
              {infoRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between border-b border-[#121212] bg-[#1E1E1E] px-4 py-3.5 last:border-b-0"
                >
                  <span className="text-[13px] font-medium text-white/65">
                    {row.label}
                  </span>
                  <span className="text-right text-[13.5px] font-bold text-white">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeTab === "Results" && (
            <ClubResultsView
              club={clubProfile}
              fixtures={fixturesList}
              stickyTop={navHeight}
              onSelectMatch={onSelectMatch}
            />
          )}
        </main>
      </div>
    </div>
  );
}
