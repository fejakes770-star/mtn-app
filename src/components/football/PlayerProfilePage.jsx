import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Calendar, ChevronDown, ChevronLeft, ChevronUp, Info, Newspaper, Star } from "lucide-react";
import { toast } from "sonner";
import ArticleRow from "@/src/components/football/ArticleRow";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { fetchAndCachePlayerProfile } from "@/src/data/followPlayers";
import {
  areStaticImagesWarm,
  ensureImageUrlsOffline,
  ensureRosterPhotosOffline,
  getResolvedMemberPhoto,
  warmStaticImages,
} from "@/src/data/offlinePhotoStore";
import {
  loadFollowState,
  subscribeFollowState,
  toggleFollowedPlayerItem,
} from "@/src/data/followStorage";
import {
  getMorePlayerNewsArticles,
  getPlayerNewsArticles,
  getPlayerStatsAndProfile,
} from "@/src/data/footballNews";
import {
  findOfflinePlayerByName,
  getOfflinePlayerById,
  subscribeOfflinePlayers,
} from "@/src/data/offlinePlayerStore";
import {
  addDaysToDateKey,
  fetchAndCacheMatchRange,
  fetchClubMatchesFromAgent,
  formatLocalDateKey,
  getClubMatchesFromMatchStore,
  getMatchDisplayStatus,
  mergeClubMatchBundles,
  subscribeOfflineMatches,
} from "@/src/data/offlineMatchStore";
import {
  fetchAndCacheClubProfile,
  getOfflineClubProfile,
  subscribeOfflineClubs,
} from "@/src/data/offlineClubStore";
import { subscribeLiveSyncEvents } from "@/src/data/liveSyncClient";
import { subscribeWebsiteSync } from "@/src/data/mfnWebsiteApi";
import { useStatusBarSplash } from "@/src/hooks/useStatusBarSplash";
import { useHorizontalTabSwipe } from "@/src/hooks/useHorizontalTabSwipe";

const PROFILE_TABS = ["News", "Stats", "Rating", "Match", "Info"];

const PROFILE_BUTTONS = [
  { key: "News", label: "News", icon: Newspaper },
  { key: "Stats", label: "Stats", icon: BarChart3 },
  { key: "Rating", label: "Rating", icon: Star },
  { key: "Match", label: "Match", icon: Calendar },
  { key: "Info", label: "Info", icon: Info },
];

const CLUBS_BY_ID = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c]));
const CLUBS_BY_NAME = new Map(
  ALL_FOLLOW_CLUBS.map((c) => [c.name.toLowerCase().trim(), c])
);

const COUNTRY_FLAG_MAP = {
  ARG: "🇦🇷",
  argentina: "🇦🇷",
  BRA: "🇧🇷",
  brazil: "🇧🇷",
  ENG: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  england: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  SCO: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  scotland: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  WAL: "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
  wales: "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
  ESP: "🇪🇸",
  spain: "🇪🇸",
  FRA: "🇫🇷",
  france: "🇫🇷",
  GER: "🇩🇪",
  germany: "🇩🇪",
  POR: "🇵🇹",
  portugal: "🇵🇹",
  URU: "🇺🇾",
  uruguay: "🇺🇾",
  NED: "🇳🇱",
  netherlands: "🇳🇱",
  BEL: "🇧🇪",
  belgium: "🇧🇪",
  ITA: "🇮🇹",
  italy: "🇮🇹",
  NGA: "🇳🇬",
  nigeria: "🇳🇬",
  GHA: "🇬🇭",
  ghana: "🇬🇭",
  EGY: "🇪🇬",
  egypt: "🇪🇬",
  SEN: "🇸🇳",
  senegal: "🇸🇳",
  MAR: "🇲🇦",
  morocco: "🇲🇦",
  CIV: "🇨🇮",
  "ivory coast": "🇨🇮",
  CMR: "🇨🇲",
  cameroon: "🇨🇲",
  ALG: "🇩🇿",
  algeria: "🇩🇿",
  NOR: "🇳🇴",
  norway: "🇳🇴",
  SWE: "🇸🇪",
  sweden: "🇸🇪",
  DEN: "🇩🇰",
  denmark: "🇩🇰",
  CRO: "🇭🇷",
  croatia: "🇭🇷",
  COL: "🇨🇴",
  colombia: "🇨🇴",
  ECU: "🇪🇨",
  ecuador: "🇪🇨",
  CHI: "🇨🇱",
  chile: "🇨🇱",
  USA: "🇺🇸",
  "united states": "🇺🇸",
  MEX: "🇲🇽",
  mexico: "🇲🇽",
  CAN: "🇨🇦",
  canada: "🇨🇦",
  JPN: "🇯🇵",
  japan: "🇯🇵",
  KOR: "🇰🇷",
  "south korea": "🇰🇷",
  KSA: "🇸🇦",
  "saudi arabia": "🇸🇦",
  TUR: "🇹🇷",
  turkey: "🇹🇷",
  türkiye: "🇹🇷",
  SUI: "🇨🇭",
  switzerland: "🇨🇭",
  AUT: "🇦🇹",
  austria: "🇦🇹",
  POL: "🇵🇱",
  poland: "🇵🇱",
  UKR: "🇺🇦",
  ukraine: "🇺🇦",
  SRB: "🇷🇸",
  serbia: "🇷🇸",
  HUN: "🇭🇺",
  hungary: "🇭🇺",
  IRL: "🇮🇪",
  ireland: "🇮🇪",
};

function getFlagEmoji(countryCode = "", nationality = "") {
  const codeKey = String(countryCode || "").trim().toUpperCase();
  if (COUNTRY_FLAG_MAP[codeKey]) return COUNTRY_FLAG_MAP[codeKey];
  if (/^[A-Z]{2}$/.test(codeKey)) {
    const base = 127397;
    return String.fromCodePoint(codeKey.charCodeAt(0) + base, codeKey.charCodeAt(1) + base);
  }
  const rawNat = String(nationality || "").trim();
  if (rawNat) {
    const primary = rawNat.split("/")[0].trim().toLowerCase();
    if (COUNTRY_FLAG_MAP[primary]) return COUNTRY_FLAG_MAP[primary];
    const natKey = rawNat.toLowerCase();
    if (COUNTRY_FLAG_MAP[natKey]) return COUNTRY_FLAG_MAP[natKey];
  }
  return "🌍";
}

function adjustHexBrightness(hex = "#C8102E", amount = -30) {
  const clean = String(hex || "").replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return "#7f1d1d";
  const r = Math.min(255, Math.max(0, parseInt(clean.slice(0, 2), 16) + amount));
  const g = Math.min(255, Math.max(0, parseInt(clean.slice(2, 4), 16) + amount));
  const b = Math.min(255, Math.max(0, parseInt(clean.slice(4, 6), 16) + amount));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function computeAgeFromDob(dob = "") {
  if (!dob) return null;
  const parsed = Date.parse(dob);
  if (Number.isNaN(parsed)) return null;
  const diff = Date.now() - parsed;
  const ageDate = new Date(diff);
  const years = Math.abs(ageDate.getUTCFullYear() - 1970);
  return years > 10 && years < 90 ? years : null;
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function MiniMatchClubBadge({ logo, name, className = "h-4 w-4" }) {
  const [failed, setFailed] = useState(false);
  const resolved = logo ? getResolvedMemberPhoto(logo) || logo : "";
  useEffect(() => {
    setFailed(false);
  }, [resolved]);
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

function ShirtOutlineIcon({ className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8.5 4.5a3.5 3.5 0 0 0 7 0L20 7.5l-2 4-2.5-1V20h-7v-9.5L6 11.5l-2-4 4.5-3Z" />
    </svg>
  );
}

export default function PlayerProfilePage({
  player: initialPlayer,
  onBack,
  readIds,
  onSelectArticle,
}) {
  const [player, setPlayer] = useState(() => {
    const offline =
      getOfflinePlayerById(initialPlayer?.id) ||
      findOfflinePlayerByName(initialPlayer?.name);
    return offline ? { ...initialPlayer, ...offline } : initialPlayer;
  });
  const [activeTab, setActiveTab] = useState("News");
  const [photoFailed, setPhotoFailed] = useState(false);
  const [followState, setFollowState] = useState(() => loadFollowState());
  const [extraArticles, setExtraArticles] = useState([]);
  const [newsBatch, setNewsBatch] = useState(1);
  const [loadingMoreNews, setLoadingMoreNews] = useState(false);
  const [newsCatalogVersion, setNewsCatalogVersion] = useState(0);
  const [hasMoreNews, setHasMoreNews] = useState(true);
  const [matchStoreVersion, setMatchStoreVersion] = useState(0);
  const [clubStoreVersion, setClubStoreVersion] = useState(0);
  const [agentMatchBundle, setAgentMatchBundle] = useState(null);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [showOlder, setShowOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [heroMediaReady, setHeroMediaReady] = useState(true);
  const heroRef = useRef(null);
  const loadMoreTimerRef = useRef(null);

  useEffect(() => {
    return subscribeFollowState((next) => setFollowState(next));
  }, []);

  useEffect(() => {
    return () => {
      if (loadMoreTimerRef.current) clearTimeout(loadMoreTimerRef.current);
    };
  }, []);

  // Hydrate & sync 7-day detailed player profile + subscribe to offline club/player updates
  useEffect(() => {
    if (loadMoreTimerRef.current) {
      clearTimeout(loadMoreTimerRef.current);
      loadMoreTimerRef.current = null;
    }
    setPhotoFailed(false);
    setActiveTab("News");
    setExtraArticles([]);
    setNewsBatch(1);
    setHasMoreNews(true);
    setLoadingMoreNews(false);
    setAgentMatchBundle(null);
    setShowOlder(false);
    setLoadingOlder(false);
    const baseOffline =
      getOfflinePlayerById(initialPlayer?.id) ||
      findOfflinePlayerByName(initialPlayer?.name);
    const mergedBase = baseOffline ? { ...initialPlayer, ...baseOffline } : initialPlayer;
    setPlayer(mergedBase);

    const controller = new AbortController();
    fetchAndCachePlayerProfile(mergedBase, controller.signal).then((enriched) => {
      if (enriched) {
        setPlayer((prev) => ({ ...prev, ...enriched }));
      }
    });

    const unsub = subscribeOfflinePlayers(() => {
      const updated =
        getOfflinePlayerById(mergedBase?.id) || findOfflinePlayerByName(mergedBase?.name);
      if (updated) {
        setPlayer((prev) => ({ ...prev, ...updated }));
      }
    });

    const unsubClubs = subscribeOfflineClubs(() => {
      setClubStoreVersion((v) => v + 1);
    });

    return () => {
      controller.abort();
      unsub();
      unsubClubs();
    };
  }, [initialPlayer]);

  // Synchronize player's club fixtures directly with Match Page (offlineMatchStore + /api/matches/club + SSE + 25s eye-watch)
  useEffect(() => {
    const targetClubId = player?.clubId || "";
    const targetClubName = player?.clubName || "";
    if (!targetClubId && !targetClubName) {
      setAgentMatchBundle(null);
      setLoadingMatches(false);
      return;
    }

    const controller = new AbortController();
    const cachedClub = getOfflineClubProfile(targetClubId, targetClubName);
    const clubTarget = {
      id: targetClubId,
      name: targetClubName,
      league: player?.league || cachedClub?.league || "",
      country: cachedClub?.country || "",
      externalId: cachedClub?.externalId || "",
    };

    const storeCheck = getClubMatchesFromMatchStore(clubTarget);
    setLoadingMatches(storeCheck.fixtures.length === 0);

    fetchClubMatchesFromAgent(clubTarget, controller.signal)
      .then((bundle) => {
        if (bundle) setAgentMatchBundle(bundle);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingMatches(false);
      });
    void fetchAndCacheClubProfile(clubTarget, controller.signal);

    const unsubMatches = subscribeOfflineMatches(() => {
      setMatchStoreVersion((v) => v + 1);
      void fetchClubMatchesFromAgent(clubTarget, controller.signal).then((bundle) => {
        if (bundle) setAgentMatchBundle(bundle);
      });
    });

    const unsubLive = subscribeLiveSyncEvents((payload) => {
      const ids = Array.isArray(payload?.affectedClubIds) ? payload.affectedClubIds : [];
      const names = Array.isArray(payload?.affectedClubNames) ? payload.affectedClubNames : [];
      const normClub = targetClubName.toLowerCase().trim();
      const hitsClub =
        (targetClubId && ids.includes(targetClubId)) ||
        (normClub &&
          names.some((n) => {
            const ln = String(n || "").toLowerCase().trim();
            return ln && (ln.includes(normClub) || normClub.includes(ln));
          }));

      if (hitsClub) {
        void fetchClubMatchesFromAgent(clubTarget, controller.signal).then((bundle) => {
          if (bundle) setAgentMatchBundle(bundle);
        });
        if (payload?.statsChanged) {
          void fetchAndCachePlayerProfile(player, controller.signal, true).then(
            (enriched) => {
              if (enriched) {
                setPlayer((prev) => ({ ...prev, ...enriched }));
              }
            }
          );
        }
      }
    });

    // Keep live eye-watch active while player profile is open
    const livePoll = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void fetchClubMatchesFromAgent(clubTarget, controller.signal).then((bundle) => {
        if (bundle) setAgentMatchBundle(bundle);
      });
    }, 10_000);

    return () => {
      clearInterval(livePoll);
      controller.abort();
      unsubMatches();
      unsubLive();
    };
  }, [player?.clubId, player?.clubName, player?.league]);

  const clubColor = player?.clubColor || "#C8102E";
  const heroTopColor = useMemo(() => adjustHexBrightness(clubColor, -24), [clubColor]);
  const heroBottomColor = useMemo(() => adjustHexBrightness(clubColor, -52), [clubColor]);

  // Reflect the club's splash color on device status bar at top, switching to #121212 when scrolled past hero
  const { isPinned } = useStatusBarSplash(heroRef, heroTopColor);
  const { dragOffset, swipeHandlers } = useHorizontalTabSwipe(
    PROFILE_TABS,
    activeTab,
    setActiveTab
  );

  const matchedClub = useMemo(() => {
    if (!player) return null;
    if (player.clubId && CLUBS_BY_ID.has(player.clubId)) {
      return CLUBS_BY_ID.get(player.clubId);
    }
    const norm = (player.clubName || "").toLowerCase().trim();
    if (norm && CLUBS_BY_NAME.has(norm)) {
      return CLUBS_BY_NAME.get(norm);
    }
    return ALL_FOLLOW_CLUBS.find(
      (c) =>
        norm &&
        (c.name.toLowerCase().includes(norm) || norm.includes(c.name.toLowerCase()))
    ) || null;
  }, [player]);

  // Simultaneously preload & decode player headshot + club logo watermark
  useEffect(() => {
    const urls = [player?.photoUrl, matchedClub?.logo].filter(Boolean);
    if (urls.length === 0 || areStaticImagesWarm(urls)) {
      setHeroMediaReady(true);
      return undefined;
    }
    let cancelled = false;
    setHeroMediaReady(false);
    Promise.allSettled([
      ensureImageUrlsOffline(urls, { maxUrls: 4, maxWaitMs: 1200 }),
      warmStaticImages(urls, 1200),
    ]).finally(() => {
      if (!cancelled) setHeroMediaReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [matchedClub?.logo, player?.photoUrl]);

  const isFollowed = useMemo(() => {
    if (!player?.id) return false;
    return followState.followedPlayerIds.has(player.id);
  }, [followState.followedPlayerIds, player?.id]);

  const handleToggleFollow = () => {
    if (!player?.id) return;
    const res = toggleFollowedPlayerItem(player);
    toast(
      res.followedPlayerIds.has(player.id)
        ? `Following ${player.shortName || player.name}`
        : `Unfollowed ${player.shortName || player.name}`
    );
  };

  const displayAge = useMemo(() => {
    if (typeof player?.age === "number" && player.age > 0) return player.age;
    return computeAgeFromDob(player?.dateOfBirth);
  }, [player?.age, player?.dateOfBirth]);

  const flagEmoji = useMemo(
    () => getFlagEmoji(player?.countryCode, player?.nationality),
    [player?.countryCode, player?.nationality]
  );

  useEffect(() => {
    return subscribeWebsiteSync((detail) => {
      if (detail?.type === "catalog_synced" || detail?.type === "latest_synced" || detail?.type === "deleted_ids") {
        setNewsCatalogVersion((v) => v + 1);
        setHasMoreNews(true);
      }
    });
  }, []);

  const baseArticles = useMemo(() => {
    void newsCatalogVersion;
    return getPlayerNewsArticles(player);
  }, [newsCatalogVersion, player]);
  const playerArticles = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const a of [...baseArticles, ...extraArticles]) {
      if (a?.id && !seen.has(a.id)) {
        seen.add(a.id);
        out.push(a);
      }
    }
    return out;
  }, [baseArticles, extraArticles]);

  const handleLoadMoreNews = useCallback(() => {
    if (loadingMoreNews || !player || !hasMoreNews || baseArticles.length < 12) {
      if (baseArticles.length < 12) setHasMoreNews(false);
      return;
    }
    setLoadingMoreNews(true);
    const currentBatch = newsBatch;
    loadMoreTimerRef.current = setTimeout(() => {
      const more = getMorePlayerNewsArticles(player, currentBatch);
      if (!more.length) {
        setHasMoreNews(false);
      } else {
        setExtraArticles((prev) => [...prev, ...more]);
        setNewsBatch((b) => b + 1);
        if (more.length < 12) setHasMoreNews(false);
      }
      setLoadingMoreNews(false);
    }, 200);
  }, [baseArticles.length, hasMoreNews, loadingMoreNews, newsBatch, player]);
  const fallbackStatsAndBio = useMemo(() => getPlayerStatsAndProfile(player), [player]);
  const clubFixtures = useMemo(() => {
    void matchStoreVersion;
    void clubStoreVersion;
    const offlineClub = getOfflineClubProfile(player?.clubId, player?.clubName);
    const clubTarget = {
      id: player?.clubId || "club",
      name: player?.clubName || "First Team",
      league: player?.league || offlineClub?.league || "League",
      country: offlineClub?.country || "",
      externalId: offlineClub?.externalId || "",
    };
    const storeBundle = getClubMatchesFromMatchStore(clubTarget);
    // Single authoritative source of truth: Match Page (offlineMatchStore + /api/matches/club)
    return mergeClubMatchBundles(storeBundle, agentMatchBundle);
  }, [agentMatchBundle, clubStoreVersion, matchStoreVersion, player?.clubId, player?.clubName, player?.league]);

  const todayKey = formatLocalDateKey(new Date());

  const { fromTodayFixtures, olderFixtures } = useMemo(() => {
    const all = clubFixtures?.fixtures || [];
    const currentOrUpcoming = [];
    const older = [];
    for (const fx of all) {
      if (fx.status === "live" || !fx.dateKey || fx.dateKey >= todayKey) {
        currentOrUpcoming.push(fx);
      } else {
        older.push(fx);
      }
    }
    currentOrUpcoming.sort((a, b) => {
      const aLive = a.status === "live" ? 0 : 1;
      const bLive = b.status === "live" ? 0 : 1;
      if (aLive !== bLive) return aLive - bLive;
      if (a.timestamp && b.timestamp && a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp;
      }
      return String(a.dateKey || "").localeCompare(String(b.dateKey || ""));
    });
    older.sort((a, b) => {
      if (a.timestamp && b.timestamp && a.timestamp !== b.timestamp) {
        return b.timestamp - a.timestamp;
      }
      return String(b.dateKey || "").localeCompare(String(a.dateKey || ""));
    });
    return { fromTodayFixtures: currentOrUpcoming, olderFixtures: older };
  }, [clubFixtures?.fixtures, todayKey]);

  const handleToggleOlder = useCallback(async () => {
    if (showOlder) {
      setShowOlder(false);
      return;
    }
    setShowOlder(true);
    if (olderFixtures.length < 3 && !loadingOlder) {
      setLoadingOlder(true);
      try {
        await fetchAndCacheMatchRange(addDaysToDateKey(todayKey, -15), 14, "backward");
      } finally {
        setLoadingOlder(false);
      }
    }
  }, [loadingOlder, olderFixtures.length, showOlder, todayKey]);

  const isStaffMember = player?.memberType === "staff";
  const isCoachMember = Boolean(player?.isManager || player?.memberType === "coach");
  const isNonPlayer = isStaffMember || isCoachMember;
  const isGoalkeeper =
    player?.positionGroup === "Goalkeeper" ||
    String(player?.position || "").toUpperCase() === "GK";

  const offlineClubForMember = useMemo(() => {
    void clubStoreVersion;
    if (!player?.clubId && !player?.clubName) return null;
    return getOfflineClubProfile(player.clubId, player.clubName);
  }, [clubStoreVersion, player?.clubId, player?.clubName]);

  const statCards = useMemo(() => {
    if (isStaffMember) {
      const clubRec =
        offlineClubForMember?.played > 0
          ? `${offlineClubForMember.wins}W ${offlineClubForMember.draws}D ${offlineClubForMember.losses}L`
          : "Active";
      const mvText =
        offlineClubForMember?.totalMarketValue > 0
          ? `€${Math.round(offlineClubForMember.totalMarketValue / 1_000_000)}M`
          : "—";
      return [
        { label: "Role", value: player?.staffRole || "Club Executive" },
        { label: "Club", value: player?.clubName || "—" },
        {
          label: "League Position",
          value: offlineClubForMember?.leaguePosition ? `#${offlineClubForMember.leaguePosition}` : "—",
        },
        { label: "Season Record", value: clubRec },
        { label: "Squad Value", value: mvText },
        { label: "Nationality", value: player?.nationality || "—" },
      ];
    }
    if (isCoachMember) {
      return fallbackStatsAndBio.stats;
    }
    const hasRealStats =
      typeof player?.appearances === "number" ||
      typeof player?.rating === "number" ||
      typeof player?.goals === "number" ||
      typeof player?.assists === "number";
    if (!hasRealStats) return fallbackStatsAndBio.stats;

    if (isGoalkeeper) {
      return [
        { label: "Appearances", value: String(player?.appearances ?? 0) },
        { label: "Saves", value: String(player?.saves ?? 0) },
        { label: "Clean Sheets", value: String(player?.cleanSheets ?? 0) },
        {
          label: "Avg Rating",
          value: typeof player?.rating === "number" ? player.rating.toFixed(2) : "—",
        },
        {
          label: "Market Value",
          value:
            player?.marketValue && player.marketValue > 0
              ? `€${Math.round(player.marketValue / 1_000_000)}M`
              : "—",
        },
        {
          label: "Cards (Y / R)",
          value: `${player?.yellowCards ?? 0} / ${player?.redCards ?? 0}`,
        },
      ];
    }

    return [
      { label: "Appearances", value: String(player?.appearances ?? 0) },
      { label: "Goals", value: String(player?.goals ?? 0) },
      { label: "Assists", value: String(player?.assists ?? 0) },
      {
        label: "Avg Rating",
        value: typeof player?.rating === "number" ? player.rating.toFixed(2) : "—",
      },
      {
        label: "Market Value",
        value:
          player?.marketValue && player.marketValue > 0
            ? `€${Math.round(player.marketValue / 1_000_000)}M`
            : "—",
      },
      {
        label: "Cards (Y / R)",
        value: `${player?.yellowCards ?? 0} / ${player?.redCards ?? 0}`,
      },
    ];
  }, [fallbackStatsAndBio.stats, isCoachMember, isGoalkeeper, isStaffMember, offlineClubForMember, player]);

  const ratingRows = useMemo(() => {
    if (Array.isArray(player?.recentMatches) && player.recentMatches.length > 0) {
      return player.recentMatches;
    }
    return clubFixtures.fixtures.map((fx, idx) => {
      const clubNorm = (player?.clubName || "").toLowerCase();
      const homeName = fx.homeName || fx.home || "";
      const awayName = fx.awayName || fx.away || "";
      const opponent = homeName.toLowerCase() === clubNorm ? awayName : homeName;
      const scoreText =
        fx.homeScore != null && fx.awayScore != null
          ? `${fx.homeScore} - ${fx.awayScore}`
          : fx.timeLabel || fx.score || "vs";
      return {
        id: `rm-${idx}`,
        opponent,
        score: scoreText,
        rating:
          isNonPlayer
            ? null
            : typeof player?.rating === "number"
              ? Number(Math.max(6.1, Math.min(9.2, player.rating + (idx % 2 === 0 ? 0.3 : -0.2))).toFixed(1))
              : 7.4,
        minutesPlayed: isNonPlayer ? undefined : 90,
        date: fx.dateLabel || fx.date || "",
        competition: fx.competition,
      };
    });
  }, [clubFixtures.fixtures, isNonPlayer, player?.clubName, player?.rating, player?.recentMatches]);

  const infoRows = useMemo(() => {
    if (isNonPlayer) {
      return [
        { label: "Full Name", value: player?.name || "—" },
        {
          label: "Role",
          value: player?.staffRole || (isStaffMember ? "Club Executive" : "Head Coach"),
        },
        {
          label: "Department",
          value: isStaffMember ? "Executive & Board" : "Coaching & Technical Staff",
        },
        { label: "Current Club", value: player?.clubName || "—" },
        { label: "League", value: player?.league || "—" },
        { label: "Age", value: displayAge ? String(displayAge) : "—" },
        ...(player?.dateOfBirth ? [{ label: "Date of Birth", value: player.dateOfBirth }] : []),
        {
          label: "Nationality",
          value: player?.nationality ? `${flagEmoji} ${player.nationality}` : "—",
        },
        ...(player?.contractEnd ? [{ label: "Contract Until", value: player.contractEnd }] : []),
        ...(player?.previousClub ? [{ label: "Previous Club", value: player.previousClub }] : []),
      ];
    }

    const rows = [
      { label: "Full Name", value: player?.name || "—" },
      { label: "Age", value: displayAge ? String(displayAge) : "—" },
      ...(player?.dateOfBirth ? [{ label: "Date of Birth", value: player.dateOfBirth }] : []),
      { label: "Height", value: player?.height ? `${player.height} cm` : "—" },
      { label: "Weight", value: player?.weight ? `${player.weight} kg` : "—" },
      ...(player?.preferredFoot
        ? [{ label: "Preferred Foot", value: player.preferredFoot }]
        : []),
      { label: "Current Club", value: player?.clubName || "—" },
      {
        label: "Shirt Number",
        value: player?.shirtNumber ? `#${player.shirtNumber}` : "—",
      },
      { label: "Position", value: player?.position || "—" },
      { label: "League", value: player?.league || "—" },
      { label: "Nationality", value: player?.nationality ? `${flagEmoji} ${player.nationality}` : "—" },
      ...(player?.injured
        ? [{ label: "Availability", value: player?.injuryText ? `Injured (${player.injuryText})` : "Injured" }]
        : []),
      ...(player?.contractEnd ? [{ label: "Contract Until", value: player.contractEnd }] : []),
      ...(player?.previousClub ? [{ label: "Previous Club", value: player.previousClub }] : []),
    ];
    return rows;
  }, [displayAge, flagEmoji, isNonPlayer, isStaffMember, player]);

  if (!player) return null;

  return (
    <div data-no-header-tint="true" className="min-h-screen bg-[#121212] text-white" {...swipeHandlers}>
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212] pb-10">
        {/* Club-Colored Hero Header (Reflected to Phone Status Bar via useStatusBarSplash) */}
        <section
          ref={heroRef}
          data-preserve-dark="true"
          className="relative overflow-hidden px-4 pt-[max(12px,env(safe-area-inset-top))] pb-4"
          style={{
            background: `linear-gradient(180deg, ${heroTopColor} 0%, ${heroBottomColor} 100%)`,
          }}
        >
          {/* Top Bar: White Back Arrow + White Follow Button */}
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
              className={`rounded-full px-5 py-1.5 text-[13px] font-bold shadow transition-colors ${
                isFollowed
                  ? "border border-white/60 bg-black/30 text-white hover:bg-black/45"
                  : "bg-white text-black hover:bg-white/90"
              }`}
            >
              {isFollowed ? "Following" : "Follow"}
            </button>
          </div>

          {/* Watermark Club Logo on Right */}
          {matchedClub?.logo && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute right-4 top-14 flex h-24 w-24 items-center justify-center transition-opacity duration-150 ${
                heroMediaReady ? "opacity-55" : "opacity-0"
              }`}
            >
              <img
                src={getResolvedMemberPhoto(matchedClub.logo) || matchedClub.logo}
                alt=""
                loading="eager"
                decoding="sync"
                referrerPolicy="no-referrer"
                className="h-full w-full object-contain drop-shadow"
              />
            </div>
          )}

          {/* Player White Circle Portrait + Name + Nationality */}
          <div className="relative z-10 mt-3 flex items-center gap-4 pr-20">
            {(() => {
              const cached = getResolvedMemberPhoto(player.photoUrl);
              const heroPhotoSrc = cached === null ? player.photoUrl : cached;
              return (
                <div className="flex h-[78px] w-[78px] shrink-0 items-end justify-center overflow-hidden rounded-full border-2 border-white/90 bg-white shadow-md">
                  {!photoFailed && heroPhotoSrc ? (
                    <img
                      src={heroPhotoSrc}
                      alt={player.name}
                      loading="eager"
                      decoding="sync"
                      referrerPolicy="no-referrer"
                      onError={() => {
                        setPhotoFailed(true);
                        void ensureRosterPhotosOffline([player]);
                      }}
                      className={`h-full w-full scale-[1.06] object-cover object-top transition-opacity duration-150 ${
                        heroMediaReady ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[20px] font-extrabold text-neutral-800">
                      {getInitials(player.shortName || player.name)}
                    </span>
                  )}
                </div>
              );
            })()}

            <div className="min-w-0 flex-1">
              <h1 className="truncate font-heading text-[24px] font-extrabold leading-tight tracking-tight text-white">
                {player.shortName || player.name}
              </h1>
              {player.nationality && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[14px] font-medium text-white/90">
                  <span className="text-[16px] leading-none">{flagEmoji}</span>
                  <span className="truncate">{player.nationality}</span>
                </div>
              )}
            </div>
          </div>

          {/* Physical Height / Weight Row (Players) or Role Subtitle (Coaches & Staff) */}
          {!isNonPlayer ? (
            <div className="relative z-10 mt-3.5 flex items-center gap-2 text-[12.5px] font-medium text-white/90">
              <ShirtOutlineIcon className="h-4 w-4 text-white/85" />
              <span>
                H: {player.height ? `${player.height}cm` : "—"} / W:{" "}
                {player.weight ? `${player.weight}kg` : "—"}
              </span>
            </div>
          ) : (
            <div className="relative z-10 mt-3.5 flex items-center gap-2 text-[12.5px] font-semibold text-white/90">
              <span>
                {player.staffRole || (isStaffMember ? "Club Staff" : "Head Coach")} · {player.clubName || "Club"}
              </span>
            </div>
          )}

          {/* 3-Column Info Capsule: Age | Club / #Shirt | Position or Role */}
          <div className="relative z-10 mt-3 grid grid-cols-3 divide-x divide-white/15 rounded-xl border border-white/15 bg-black/25 py-2.5 text-center backdrop-blur-[2px]">
            <div className="flex flex-col items-center justify-center px-2">
              <span className="text-[11px] font-medium text-white/70">Age</span>
              <span className="mt-0.5 text-[15px] font-extrabold text-white">
                {displayAge ?? "—"}
              </span>
            </div>

            <div className="flex items-center justify-center px-2">
              <span className="line-clamp-2 text-[13.5px] font-bold leading-tight text-white">
                {player.clubName || "—"}
                {!isNonPlayer && player.shirtNumber ? ` / #${player.shirtNumber}` : ""}
              </span>
            </div>

            <div className="flex items-center justify-center px-2">
              <span className="line-clamp-2 text-[13px] font-bold leading-tight text-white">
                {isNonPlayer
                  ? player.staffRole || (isStaffMember ? "Staff" : "Head Coach")
                  : player.position || "—"}
              </span>
            </div>
          </div>
        </section>

        {/* Sticky 5-Tab Card-View Navigation Bar (#121212 strip with #1E1E1E cards) */}
        <nav
          className={`sticky top-0 z-30 grid grid-cols-5 gap-1.5 border-b border-[#121212] bg-[#121212] px-3 py-2.5 transition-shadow ${
            isPinned ? "pt-[max(10px,env(safe-area-inset-top))] shadow-[0_6px_18px_rgba(0,0,0,0.45)]" : ""
          }`}
        >
          {PROFILE_BUTTONS.map(({ key, label, icon: Icon }) => {
            const isActive = activeTab === key;
            const displayLabel = key === "Rating" && isNonPlayer ? "Career" : label;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition-colors ${
                  isActive
                    ? "border-[#22c55e] bg-[#16a34a] text-white shadow-[0_4px_12px_rgba(22,163,74,0.35)]"
                    : "border-white/[0.08] bg-[#1E1E1E] text-white/85 hover:border-white/25"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate text-[10px] font-bold leading-none">
                  {displayLabel}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Body Sections: Background #121212, Boxes #1E1E1E, Split Line #121212 */}
        <main
          className="flex-1 bg-[#121212] transition-transform duration-150 ease-out"
          style={dragOffset ? { transform: `translateX(${dragOffset}px)` } : undefined}
        >
          {activeTab === "News" && (
            <div className="bg-[#121212]">
              {playerArticles.length === 0 ? (
                <div className="px-6 py-12 text-center text-xs text-white/55">
                  No published news for {player?.name || "this player"} yet. New updates appear automatically.
                </div>
              ) : (
                <>
                  {playerArticles.map((article) => (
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
                    hasMore={hasMoreNews && baseArticles.length >= 12}
                  />
                </>
              )}
            </div>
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
                    <span className="mt-1 block truncate font-heading text-[18px] font-extrabold text-white tabular-nums">
                      {st.value}
                    </span>
                  </div>
                ))}
              </div>

              {player.bioSummary && (
                <div className="rounded-xl border border-white/[0.06] bg-[#1E1E1E] p-4">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[#4ade80]">
                    Profile Overview
                  </span>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-white/80">
                    {player.bioSummary}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === "Rating" && (
            <div className="bg-[#121212]">
              {isNonPlayer ? (
                <>
                  <div className="flex items-center justify-between border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-4">
                    <div className="min-w-0 pr-3">
                      <span className="block text-[11.5px] font-medium text-white/60">
                        {isStaffMember ? "Executive Leadership" : "Coaching Career & Tenure"}
                      </span>
                      <span className="mt-0.5 block truncate text-[15px] font-bold text-white">
                        {player.name} · {player.staffRole || player.clubName}
                      </span>
                    </div>
                    <span
                      data-preserve-dark="true"
                      className="flex h-11 shrink-0 items-center justify-center rounded-xl px-3 font-heading text-[14px] font-extrabold text-white shadow"
                      style={{ backgroundColor: heroTopColor }}
                    >
                      {player.coachStats?.winPercentage != null
                        ? `${Math.round(player.coachStats.winPercentage)}% Win`
                        : player.staffRole || "Active"}
                    </span>
                  </div>

                  {player.bioSummary && (
                    <div className="border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-3.5">
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-white/55">
                        Biography
                      </span>
                      <p className="mt-1 text-[13px] leading-relaxed text-white/85">
                        {player.bioSummary}
                      </p>
                    </div>
                  )}

                  {Array.isArray(player.careerHistory) && player.careerHistory.length > 0 ? (
                    player.careerHistory.map((ch, idx) => (
                      <div
                        key={`${ch.team}-${ch.season}-${idx}`}
                        className="flex items-center justify-between border-b border-[#121212] bg-[#1E1E1E] px-4 py-3.5 last:border-b-0"
                      >
                        <div className="min-w-0 flex-1 pr-3">
                          <span className="block text-[11px] font-medium text-white/55">
                            {ch.season || "Tenure"} {ch.role ? `· ${ch.role}` : ""}
                          </span>
                          <p className="mt-0.5 truncate text-[14px] font-bold text-white">
                            {ch.team}
                          </p>
                        </div>
                        {typeof ch.matches === "number" && ch.matches > 0 ? (
                          <span
                            data-pill-surface="true"
                            className="shrink-0 rounded-lg border border-white/[0.08] bg-[#121212] px-2.5 py-1 text-[12px] font-bold text-white/85 tabular-nums"
                          >
                            {ch.matches}M · {ch.wins ?? 0}W
                          </span>
                        ) : (
                          <span
                            data-pill-surface="true"
                            className="shrink-0 rounded-lg border border-white/[0.08] bg-[#121212] px-2.5 py-1 text-[11.5px] font-bold text-[#4ade80]"
                          >
                            {ch.role || "Club"}
                          </span>
                        )}
                      </div>
                    ))
                  ) : (
                    ratingRows.slice(0, 6).map((rm, idx) => (
                      <div
                        key={rm.id || idx}
                        className="flex items-center justify-between border-b border-[#121212] bg-[#1E1E1E] px-4 py-3.5 last:border-b-0"
                      >
                        <div className="min-w-0 flex-1 pr-3">
                          <span className="block text-[11px] font-medium text-white/55">
                            {rm.competition} {rm.date ? `· ${rm.date}` : ""}
                          </span>
                          <p className="mt-0.5 truncate text-[14px] font-bold text-white">
                            {player.clubName} vs {rm.opponent}
                          </p>
                        </div>
                        <span
                          data-pill-surface="true"
                          className="shrink-0 rounded-lg border border-white/[0.08] bg-[#121212] px-2.5 py-1 text-[12.5px] font-extrabold text-white/90 tabular-nums"
                        >
                          {rm.score}
                        </span>
                      </div>
                    ))
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-4">
                    <div>
                      <span className="block text-[11.5px] font-medium text-white/60">
                        Season Average Rating
                      </span>
                      <span className="mt-0.5 block text-[15px] font-bold text-white">
                        {player.shortName || player.name} · {player.clubName}
                      </span>
                    </div>
                    <span
                      data-preserve-dark="true"
                      className="flex h-11 min-w-[54px] items-center justify-center rounded-xl px-3 font-heading text-[18px] font-black text-white shadow tabular-nums"
                      style={{ backgroundColor: heroTopColor }}
                    >
                      {typeof player.rating === "number" ? player.rating.toFixed(2) : "7.40"}
                    </span>
                  </div>

                  {ratingRows.map((rm, idx) => {
                    const scoreVal = typeof rm.rating === "number" ? rm.rating : null;
                    return (
                      <div
                        key={rm.id || idx}
                        className="flex items-center justify-between border-b border-[#121212] bg-[#1E1E1E] px-4 py-3.5 last:border-b-0"
                      >
                        <div className="min-w-0 flex-1 pr-3">
                          <span className="block text-[11px] font-medium text-white/55">
                            {rm.competition} {rm.date ? `· ${rm.date}` : ""}
                          </span>
                          <p className="mt-0.5 truncate text-[14px] font-bold text-white">
                            vs {rm.opponent}{" "}
                            <span className="text-white/60">({rm.score})</span>
                          </p>
                          {rm.minutesPlayed ? (
                            <span className="text-[11px] text-white/50">
                              {rm.minutesPlayed}&apos; played
                            </span>
                          ) : null}
                        </div>
                        <span
                          data-preserve-dark="true"
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[13px] font-extrabold tabular-nums ${
                            scoreVal && scoreVal >= 7.5
                              ? "bg-[#16a34a] text-white"
                              : scoreVal && scoreVal >= 6.8
                                ? "bg-[#2563eb] text-white"
                                : "bg-[#383838] text-white"
                          }`}
                        >
                          {scoreVal ? scoreVal.toFixed(1) : "—"}
                        </span>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}

          {activeTab === "Match" && (
            <div className="bg-[#121212]">
              {/* Live / Recent & Next Match 2-column strip synced directly with Match Page */}
              {(clubFixtures.lastMatch || clubFixtures.nextMatch) && (() => {
                const lastFx = clubFixtures.lastMatch;
                const nextFx = clubFixtures.nextMatch;
                const lastStatus = lastFx ? getMatchDisplayStatus(lastFx) : null;
                const nextStatus = nextFx ? getMatchDisplayStatus(nextFx) : null;
                return (
                  <div className="grid grid-cols-2 divide-x divide-[#121212] border-b-4 border-[#121212] bg-[#1E1E1E]">
                    {lastFx ? (
                      <div className="px-3.5 py-3">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="truncate text-[11px] font-medium text-white/55">
                            {lastFx.competition}
                            {lastFx.dateLabel ? ` · ${lastFx.dateLabel}` : ""}
                          </p>
                          {lastStatus?.isLive ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#16a34a]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#22c55e]">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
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
                              <MiniMatchClubBadge logo={lastFx.homeLogo} name={lastFx.homeName} />
                              <span className="truncate text-[12.5px] font-semibold text-white/90">
                                {lastFx.homeShort || lastFx.homeName}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 text-[13px] font-bold tabular-nums ${
                                lastStatus?.isLive ? "text-[#22c55e]" : "text-white/90"
                              }`}
                            >
                              {lastFx.homeScore ?? "-"}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <MiniMatchClubBadge logo={lastFx.awayLogo} name={lastFx.awayName} />
                              <span className="truncate text-[12.5px] font-semibold text-white">
                                {lastFx.awayShort || lastFx.awayName}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 text-[13px] font-bold tabular-nums ${
                                lastStatus?.isLive ? "text-[#22c55e]" : "text-white"
                              }`}
                            >
                              {lastFx.awayScore ?? "-"}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="px-3.5 py-3 text-[11px] text-white/45">No recent match</div>
                    )}

                    {nextFx ? (
                      <div className="px-3.5 py-3">
                        <p className="truncate text-[11px] font-medium text-white/55">
                          {nextFx.competition}
                          {nextFx.roundLabel ? ` ${nextFx.roundLabel}` : ""}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex items-center gap-2">
                              <MiniMatchClubBadge logo={nextFx.homeLogo} name={nextFx.homeName} />
                              <span className="truncate text-[12.5px] font-semibold text-white">
                                {nextFx.homeShort || nextFx.homeName}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MiniMatchClubBadge logo={nextFx.awayLogo} name={nextFx.awayName} />
                              <span className="truncate text-[12.5px] font-semibold text-white/85">
                                {nextFx.awayShort || nextFx.awayName}
                              </span>
                            </div>
                          </div>
                          <div className="shrink-0 text-right text-[11px] font-bold leading-tight text-white/90">
                            <span className="block">{nextFx.dateLabel || "Soon"}</span>
                            <span className="mt-0.5 block text-white/75">
                              {nextFx.timeLabel || nextStatus?.badgeText}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="px-3.5 py-3 text-[11px] text-white/45">No upcoming fixture</div>
                    )}
                  </div>
                );
              })()}

              {/* Schedule Controls Row: Starting from Today + See older key */}
              {clubFixtures.fixtures.length > 0 && (
                <div className="flex items-center justify-between gap-3 border-b border-[#121212] bg-[#171717] px-4 py-2">
                  <span className="text-[11.5px] font-bold uppercase tracking-wider text-white/65">
                    Starting from Today
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleOlder}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-[#1E1E1E] px-3 py-1.5 text-[11.5px] font-bold text-white/90 transition-colors hover:border-[#22c55e] hover:text-[#4ade80] whitespace-nowrap"
                  >
                    <span>
                      {showOlder
                        ? "Hide older"
                        : olderFixtures.length > 0
                          ? `See older (${olderFixtures.length})`
                          : "See older"}
                    </span>
                    {showOlder ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              )}

              {clubFixtures.fixtures.length === 0 ? (
                <div className="bg-[#1E1E1E] px-4 py-8 text-center text-[13px] text-white/60">
                  {loadingMatches
                    ? `Syncing ${player.clubName || "club"} fixtures from Matches...`
                    : `No fixtures scheduled in the current Match Page window for ${player.clubName || "this club"}.`}
                </div>
              ) : (
                <>
                  {showOlder && (
                    <div className="border-b-4 border-[#121212] bg-[#121212]">
                      <div className="border-b border-[#121212] bg-[#191919] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white/55">
                        Older Matches
                      </div>
                      {olderFixtures.length === 0 ? (
                        <div className="bg-[#1E1E1E] px-4 py-5 text-center text-[12.5px] text-white/55">
                          {loadingOlder
                            ? `Loading older ${player.clubName || "club"} matches...`
                            : "No older matches found in the recent window."}
                        </div>
                      ) : (
                        olderFixtures.map((fx) => {
                          const display = getMatchDisplayStatus(fx);
                          return (
                            <div
                              key={fx.id}
                              className="flex items-center justify-between border-b border-[#121212] bg-[#1E1E1E] px-4 py-3.5 last:border-b-0"
                            >
                              <div className="min-w-0 flex-1 pr-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4ade80]">
                                    {fx.competition}
                                    {fx.roundLabel ? ` ${fx.roundLabel}` : ""}
                                    {fx.dateLabel ? ` · ${fx.dateLabel}` : ""}
                                  </span>
                                  {display.isLive && (
                                    <span className="inline-flex items-center gap-1 rounded bg-[#16a34a]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#22c55e]">
                                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
                                      {display.combinedText}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-1.5 space-y-1">
                                  <div className="flex items-center gap-2">
                                    <MiniMatchClubBadge logo={fx.homeLogo} name={fx.homeName} />
                                    <span className="truncate text-[13.5px] font-bold text-white">
                                      {fx.homeName}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <MiniMatchClubBadge logo={fx.awayLogo} name={fx.awayName} />
                                    <span className="truncate text-[13.5px] font-bold text-white/85">
                                      {fx.awayName}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1">
                                <span
                                  className={`rounded-lg bg-[#121212] px-3 py-1.5 text-[13px] font-extrabold tabular-nums ${
                                    display.isLive ? "text-[#22c55e]" : "text-white"
                                  }`}
                                >
                                  {fx.homeScore != null && fx.awayScore != null
                                    ? `${fx.homeScore} - ${fx.awayScore}`
                                    : fx.timeLabel || display.badgeText || "vs"}
                                </span>
                                {display.isLive ? (
                                  <span className="text-[9.5px] font-extrabold uppercase text-[#22c55e]">
                                    {display.combinedText}
                                  </span>
                                ) : display.isFullTime ? (
                                  <span className="text-[10px] font-semibold text-white/60">
                                    {display.badgeText}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {fromTodayFixtures.length === 0 ? (
                    <div className="bg-[#1E1E1E] px-4 py-7 text-center text-[13px] text-white/60">
                      <p>No matches from today onward in the current window.</p>
                      {!showOlder && olderFixtures.length > 0 && (
                        <button
                          type="button"
                          onClick={handleToggleOlder}
                          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#22c55e]/60 bg-[#16a34a]/15 px-4 py-2 text-[12px] font-bold text-[#4ade80] transition-colors hover:bg-[#16a34a]/25"
                        >
                          <span>See older ({olderFixtures.length})</span>
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ) : (
                    fromTodayFixtures.map((fx) => {
                      const display = getMatchDisplayStatus(fx);
                      return (
                        <div
                          key={fx.id}
                          className="flex items-center justify-between border-b border-[#121212] bg-[#1E1E1E] px-4 py-3.5 last:border-b-0"
                        >
                          <div className="min-w-0 flex-1 pr-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4ade80]">
                                {fx.competition}
                                {fx.roundLabel ? ` ${fx.roundLabel}` : ""}
                                {fx.dateLabel ? ` · ${fx.dateLabel}` : ""}
                              </span>
                              {display.isLive && (
                                <span className="inline-flex items-center gap-1 rounded bg-[#16a34a]/20 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#22c55e]">
                                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
                                  {display.combinedText}
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 space-y-1">
                              <div className="flex items-center gap-2">
                                <MiniMatchClubBadge logo={fx.homeLogo} name={fx.homeName} />
                                <span className="truncate text-[13.5px] font-bold text-white">
                                  {fx.homeName}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <MiniMatchClubBadge logo={fx.awayLogo} name={fx.awayName} />
                                <span className="truncate text-[13.5px] font-bold text-white/85">
                                  {fx.awayName}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span
                              className={`rounded-lg bg-[#121212] px-3 py-1.5 text-[13px] font-extrabold tabular-nums ${
                                display.isLive ? "text-[#22c55e]" : "text-white"
                              }`}
                            >
                              {fx.homeScore != null && fx.awayScore != null
                                ? `${fx.homeScore} - ${fx.awayScore}`
                                : fx.timeLabel || display.badgeText || "vs"}
                            </span>
                            {display.isLive ? (
                              <span className="text-[9.5px] font-extrabold uppercase text-[#22c55e]">
                                {display.combinedText}
                              </span>
                            ) : display.isFullTime ? (
                              <span className="text-[10px] font-semibold text-white/60">
                                {display.badgeText}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}
                </>
              )}
            </div>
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
        </main>
      </div>
    </div>
  );
}
