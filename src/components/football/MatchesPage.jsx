import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  Bell,
  Calendar,
  ChevronDown,
  ChevronUp,
  Cpu,
  Globe,
  Info,
  Search,
  Shield,
  Trophy,
  X,
} from "lucide-react";
import { toast } from "sonner";
import BottomNav from "@/src/components/football/BottomNav";
import GoalScorersRow from "@/src/components/football/GoalScorersRow";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import { Input } from "@/src/components/ui/input";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { loadFollowState, subscribeFollowState } from "@/src/data/followStorage";
import {
  addDaysToDateKey,
  buildDateMeta,
  fetchAndCacheMatchDay,
  fetchAndCacheMatchRange,
  fetchMatchGoalScorersBatch,
  formatLocalDateKey,
  getDateWindowList,
  getMatchDisplayStatus,
  getOfflineMatchDay,
  loadMatchAlerts,
  preloadVisibleMatchCenters,
  subscribeMatchAlerts,
  subscribeOfflineMatches,
  syncInstantLiveMatches,
  toggleMatchAlert,
} from "@/src/data/offlineMatchStore";
import {
  getOfflineLeaguePredictions,
  subscribeAnalystPredictions,
  syncOfflineAnalystBundle,
} from "@/src/data/offlineAnalystStore";
import {
  getPredictionLeagues,
  subscribeManagedLeagues,
  syncManagedLeagues,
} from "@/src/data/offlineLeaguesStore";
import {
  ensureImageUrlsOffline,
  getResolvedMemberPhoto,
  warmStaticImages,
} from "@/src/data/offlinePhotoStore";
import { getOfflinePlayerById } from "@/src/data/offlinePlayerStore";
import { loadUserSettings } from "@/src/data/userActivityStore";
import { useHorizontalTabSwipe } from "@/src/hooks/useHorizontalTabSwipe";

const PAGE_MODES = ["Matches", "Super Computer Prediction"];
const PRIMARY_TABS = ["All", "Follow", "Top"];
const ALL_SUB_FILTERS = ["All", "Live", "Europe", "Americas", "Asia/Africa"];
const MAX_FORWARD_DAYS = 45;
const MAX_BACKWARD_DAYS = -45;

const CLUB_CATALOG_BY_NAME = new Map(
  ALL_FOLLOW_CLUBS.map((c) => [c.name.toLowerCase().trim(), c])
);

const CLUB_NAME_ALIASES = {
  "manchester united": "Man Utd",
  "manchester city": "Man City",
  "real madrid": "Real Madrid",
  "fc barcelona": "FC Barcelona",
  barcelona: "FC Barcelona",
  "atletico madrid": "Atlético Madrid",
  "atlético madrid": "Atlético Madrid",
  "deportivo alaves": "Deportivo Alavés",
  "deportivo alavés": "Deportivo Alavés",
  "deportivo a coruna": "Deportivo La Coruña",
  "deportivo la coruna": "Deportivo La Coruña",
  "celta vigo": "Celta Vigo",
  "rc celta": "Celta Vigo",
  celta: "Celta Vigo",
  "sevilla fc": "Sevilla FC",
  sevilla: "Sevilla FC",
  "real betis": "Real Betis",
  betis: "Real Betis",
  "valencia cf": "Valencia CF",
  valencia: "Valencia CF",
  "bayern munich": "Bayern Munich",
  "paris saint germain": "PSG",
  "paris saint-germain": "PSG",
  "inter milan": "Inter Milan",
  inter: "Inter Milan",
  "ac milan": "AC Milan",
};

function normalizeTeamText(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveCatalogClubForMatchTeam(team, leagueName = "") {
  if (!team?.name) return null;
  const rawLower = team.name.toLowerCase().trim();
  const alias = CLUB_NAME_ALIASES[rawLower];
  if (alias && CLUB_CATALOG_BY_NAME.has(alias.toLowerCase())) {
    return CLUB_CATALOG_BY_NAME.get(alias.toLowerCase());
  }
  const norm = normalizeTeamText(team.name);
  for (const c of ALL_FOLLOW_CLUBS) {
    const cn = normalizeTeamText(c.name);
    if (cn === norm || (norm.length >= 5 && (cn.includes(norm) || norm.includes(cn)))) {
      return c;
    }
  }
  return {
    id: team.externalId ? `ext-${team.externalId}` : `match-club-${norm.replace(/\s+/g, "-")}`,
    name: team.name,
    logo: team.logo || "",
    league: leagueName || "League",
    clubColor: team.color || "#085098",
  };
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function LeagueCrest({ logo, name, className = "h-5 w-5" }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [logo]);

  const resolvedLogo = logo ? getResolvedMemberPhoto(logo) || logo : "";

  if (!resolvedLogo || failed) {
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
      src={resolvedLogo}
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
  useEffect(() => {
    setFailed(false);
  }, [logo]);

  const resolvedLogo = logo ? getResolvedMemberPhoto(logo) || logo : "";

  if (!resolvedLogo || failed) {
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
      src={resolvedLogo}
      alt={name}
      loading="eager"
      decoding="sync"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 object-contain`}
    />
  );
}

function formatKickoffTime(match) {
  if (match?.utcTime) {
    const ts = Date.parse(match.utcTime);
    if (!Number.isNaN(ts)) {
      return new Date(ts)
        .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
        .toLowerCase();
    }
  }
  return match?.timeLabel || "TBD";
}

export default function MatchesPage({
  favoriteClub = null,
  onBack,
  onSelectNews,
  onSelectStats,
  onSelectFollowing,
  onSelectPlay,
  onOpenClubProfile,
  onOpenFollowSetup,
  onSelectMatch,
}) {
  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const yesterdayKey = useMemo(() => addDaysToDateKey(todayKey, -1), [todayKey]);
  const minAllowedKey = useMemo(() => addDaysToDateKey(todayKey, MAX_BACKWARD_DAYS), [todayKey]);
  const maxAllowedKey = useMemo(() => addDaysToDateKey(todayKey, MAX_FORWARD_DAYS), [todayKey]);
  const calendarWindow = useMemo(() => getDateWindowList(-30, 30), []);

  const [primaryTab, setPrimaryTab] = useState(() => {
    const def = loadUserSettings().defaultMatchTab;
    return PRIMARY_TABS.includes(def) ? def : "Top";
  }); // "All" | "Follow" | "Top"
  const [subFilter, setSubFilter] = useState("All"); // "All" | "Live" | "Europe" | "Americas" | "Asia/Africa"
  const [loadedDateKeys, setLoadedDateKeys] = useState(() => [
    todayKey,
    addDaysToDateKey(todayKey, 1),
  ]);
  const [showCalendarBar, setShowCalendarBar] = useState(false);
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [collapsedLeagues, setCollapsedLeagues] = useState(() => new Set());
  const [daysSnapshot, setDaysSnapshot] = useState(() => {
    const map = {};
    for (const k of [yesterdayKey, todayKey, addDaysToDateKey(todayKey, 1)]) {
      const cached = getOfflineMatchDay(k);
      if (cached) map[k] = cached;
    }
    return map;
  });
  const [loadingInitial, setLoadingInitial] = useState(() => !getOfflineMatchDay(todayKey));
  const [loadingPrev, setLoadingPrev] = useState(false);
  const [loadingMoreForward, setLoadingMoreForward] = useState(false);
  const [scrolledDown, setScrolledDown] = useState(false);
  const [followState, setFollowState] = useState(() => loadFollowState());
  const [matchAlerts, setMatchAlerts] = useState(() => loadMatchAlerts());
  const [headerHeight, setHeaderHeight] = useState(142);
  const [pageMode, setPageMode] = useState("Matches");
  const [predLeague, setPredLeague] = useState("EPL");
  const [selectedPredId, setSelectedPredId] = useState(null);
  const [analystVersion, setAnalystVersion] = useState(0);
  const [leaguesVersion, setLeaguesVersion] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const headerRef = useRef(null);
  const activeCalendarChipRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (searching) {
      searchInputRef.current?.focus();
    }
  }, [searching]);

  const closeSearch = useCallback(() => {
    setSearchQuery("");
    setSearching(false);
  }, []);

  // Measure sticky top bar height dynamically so date headers stick flush beneath it
  useEffect(() => {
    const node = headerRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      if (rect.height > 0) setHeaderHeight(Math.round(rect.height));
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(node);
      return () => ro.disconnect();
    }
    return undefined;
  }, [pageMode, primaryTab, showCalendarBar, searching]);

  // Keep Super Computer predictions & admin-managed leagues synced live in background
  const predictionLeagues = useMemo(() => {
    void leaguesVersion;
    return getPredictionLeagues();
  }, [leaguesVersion]);

  useEffect(() => {
    const unsubAnalyst = subscribeAnalystPredictions(() => setAnalystVersion((v) => v + 1));
    const unsubLeagues = subscribeManagedLeagues(() => setLeaguesVersion((v) => v + 1));
    void syncManagedLeagues();
    void syncOfflineAnalystBundle();
    return () => {
      unsubAnalyst();
      unsubLeagues();
    };
  }, []);

  useEffect(() => {
    if (predictionLeagues.length > 0 && !predictionLeagues.some((l) => l.id === predLeague)) {
      setPredLeague(predictionLeagues[0].id);
      setSelectedPredId(null);
    }
  }, [predictionLeagues, predLeague]);

  // Center calendar bar around active date when opened
  useEffect(() => {
    if (showCalendarBar) {
      setTimeout(() => {
        activeCalendarChipRef.current?.scrollIntoView({
          inline: "center",
          block: "nearest",
          behavior: "smooth",
        });
      }, 40);
    }
  }, [showCalendarBar]);

  // Keep local state synchronized with offline IndexedDB store & live push updates
  useEffect(() => {
    const syncFromStore = () => {
      setDaysSnapshot((prev) => {
        const next = { ...prev };
        const keysToSync = loadedDateKeys.includes(yesterdayKey)
          ? loadedDateKeys
          : [yesterdayKey, ...loadedDateKeys];
        for (const k of keysToSync) {
          const cached = getOfflineMatchDay(k);
          if (cached) next[k] = cached;
        }
        return next;
      });
      if (getOfflineMatchDay(loadedDateKeys[0])) {
        setLoadingInitial(false);
      }
    };

    syncFromStore();
    const unsubMatches = subscribeOfflineMatches(syncFromStore);
    const unsubFollow = subscribeFollowState((next) => setFollowState(next));
    const unsubAlerts = subscribeMatchAlerts((next) => setMatchAlerts(new Set(next)));
    return () => {
      unsubMatches();
      unsubFollow();
      unsubAlerts();
    };
  }, [loadedDateKeys, yesterdayKey]);

  // Fetch instant LiveScore updates on launch, on switching to Live, and every 10s while Live is active
  useEffect(() => {
    if (pageMode !== "Matches") return undefined;
    void syncInstantLiveMatches();
    if (subFilter !== "Live") return undefined;

    const timer = setInterval(() => {
      void syncInstantLiveMatches();
    }, 10_000);
    return () => clearInterval(timer);
  }, [pageMode, subFilter]);

  // Ensure initial loadedDateKeys are fetched if missing from IndexedDB
  useEffect(() => {
    const missing = loadedDateKeys.filter((k) => !getOfflineMatchDay(k));
    if (missing.length === 0) {
      setLoadingInitial(false);
      return;
    }
    let active = true;
    Promise.all(missing.map((k) => fetchAndCacheMatchDay(k))).then((fetched) => {
      if (!active) return;
      setDaysSnapshot((prev) => {
        const next = { ...prev };
        for (const d of fetched) {
          if (d?.dateKey) next[d.dateKey] = d;
        }
        return next;
      });
      setLoadingInitial(false);
    });
    return () => {
      active = false;
    };
  }, [loadedDateKeys]);

  // Proactively warm & decode visible day club & league logos together
  useEffect(() => {
    const urls = [];
    for (const k of loadedDateKeys.slice(0, 2)) {
      const day = daysSnapshot[k];
      if (!day?.leagues) continue;
      for (const lg of day.leagues.slice(0, 12)) {
        if (lg.logo) urls.push(lg.logo);
        for (const m of (lg.matches || []).slice(0, 6)) {
          if (m.home?.logo) urls.push(m.home.logo);
          if (m.away?.logo) urls.push(m.away.logo);
        }
      }
    }
    if (urls.length > 0) {
      void ensureImageUrlsOffline(urls, { maxUrls: 36 });
      void warmStaticImages(urls, 1000);
    }
  }, [daysSnapshot, loadedDateKeys]);

  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const next = window.scrollY > 240;
        setScrolledDown((prev) => (prev === next ? prev : next));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const handlePrimaryTabChange = useCallback(
    (next) => {
      setPrimaryTab(next);
      if (next === "Top" && !["All", "Live"].includes(subFilter)) {
        setSubFilter("All");
      }
    },
    [subFilter]
  );

  const { dragOffset, swipeHandlers } = useHorizontalTabSwipe(
    PRIMARY_TABS,
    primaryTab,
    handlePrimaryTabChange
  );

  const firstLoadedKey = loadedDateKeys[0] || todayKey;
  const lastLoadedKey = loadedDateKeys[loadedDateKeys.length - 1] || todayKey;
  const canLoadPrevious = firstLoadedKey > minAllowedKey;
  const canLoadMoreForward = lastLoadedKey < maxAllowedKey;

  const handleLoadPreviousDay = useCallback(async () => {
    if (loadingPrev || !canLoadPrevious) return;
    setLoadingPrev(true);
    const prevStartKey = addDaysToDateKey(firstLoadedKey, -1);
    const fetched = await fetchAndCacheMatchRange(prevStartKey, 2, "backward");
    const newKeys = [];
    for (const d of fetched) {
      if (d?.dateKey && !loadedDateKeys.includes(d.dateKey)) {
        newKeys.push(d.dateKey);
      }
    }
    if (newKeys.length === 0) {
      for (let i = 1; i <= 2; i++) {
        const k = addDaysToDateKey(firstLoadedKey, -i);
        if (k >= minAllowedKey && !loadedDateKeys.includes(k)) newKeys.unshift(k);
      }
    }
    if (newKeys.length > 0) {
      setLoadedDateKeys((prev) => [...new Set([...newKeys, ...prev])].sort());
    }
    setLoadingPrev(false);
  }, [canLoadPrevious, firstLoadedKey, loadedDateKeys, loadingPrev, minAllowedKey]);

  const handleLoadMoreForward = useCallback(async () => {
    if (loadingMoreForward || !canLoadMoreForward) return;
    setLoadingMoreForward(true);
    const startKey = addDaysToDateKey(lastLoadedKey, 1);
    const fetched = await fetchAndCacheMatchRange(startKey, 3, "forward");
    const addedKeys = [];
    for (let i = 0; i < 3; i++) {
      const k = addDaysToDateKey(startKey, i);
      if (k <= maxAllowedKey && !loadedDateKeys.includes(k)) {
        addedKeys.push(k);
      }
    }
    if (fetched.length > 0) {
      setDaysSnapshot((prev) => {
        const next = { ...prev };
        for (const d of fetched) {
          if (d?.dateKey) next[d.dateKey] = d;
        }
        return next;
      });
    }
    if (addedKeys.length > 0) {
      setLoadedDateKeys((prev) => [...new Set([...prev, ...addedKeys])].sort());
    }
    setLoadingMoreForward(false);
  }, [canLoadMoreForward, lastLoadedKey, loadedDateKeys, loadingMoreForward, maxAllowedKey]);

  const handleJumpToCalendarDate = useCallback(async (targetKey) => {
    setShowCalendarBar(false);
    const nextKey = addDaysToDateKey(targetKey, 1);
    setLoadingInitial(!getOfflineMatchDay(targetKey));
    setLoadedDateKeys([targetKey, nextKey]);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const fetched = await fetchAndCacheMatchRange(targetKey, 2, "forward");
    if (fetched.length > 0) {
      setDaysSnapshot((prev) => {
        const next = { ...prev };
        for (const d of fetched) {
          if (d?.dateKey) next[d.dateKey] = d;
        }
        return next;
      });
    }
    setLoadingInitial(false);
  }, []);

  // Build normalized set of user's followed club names (direct clubs + clubs of followed players)
  const followedClubNames = useMemo(() => {
    const names = new Set();
    const clubMap = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c.name]));

    for (const cid of followState.followedClubIds || []) {
      const cname = clubMap.get(cid);
      if (cname) {
        names.add(normalizeTeamText(cname));
      }
    }
    if (followState.favoriteClub?.name) {
      names.add(normalizeTeamText(followState.favoriteClub.name));
    }
    for (const pid of followState.followedPlayerIds || []) {
      const meta = followState.playerMeta?.[pid];
      const offline = getOfflinePlayerById(pid);
      const pClubName = meta?.clubName || offline?.clubName;
      const pClubId = meta?.clubId || offline?.clubId;
      if (pClubName) names.add(normalizeTeamText(pClubName));
      if (pClubId && clubMap.get(pClubId)) {
        names.add(normalizeTeamText(clubMap.get(pClubId)));
      }
    }
    for (const [aliasKey, canonical] of Object.entries(CLUB_NAME_ALIASES)) {
      if (names.has(normalizeTeamText(canonical))) {
        names.add(normalizeTeamText(aliasKey));
      }
    }
    return names;
  }, [followState]);

  const teamMatchesFollowed = useCallback(
    (teamName = "") => {
      if (followedClubNames.size === 0) return false;
      const norm = normalizeTeamText(teamName);
      if (!norm) return false;
      if (followedClubNames.has(norm)) return true;
      const variantRegex = /\b(w|women|femenino|feminines|frauen|femminile|b|c|ii|iii|castilla|jong|u18|u19|u21|u23|youth)\b/i;
      if (variantRegex.test(norm)) {
        for (const target of followedClubNames) {
          if (variantRegex.test(target) && norm === target) return true;
        }
        return false;
      }
      const stripAffixes = (s) =>
        s
          .replace(/\b(fc|cf|sc|ac|afc|cd|rc|ud|sd|ca|fk|sk|if|bk|nk)\b/g, " ")
          .replace(/\s+/g, " ")
          .trim();
      const normStripped = stripAffixes(norm);
      for (const target of followedClubNames) {
        if (normStripped.length >= 4 && normStripped === stripAffixes(target)) {
          return true;
        }
      }
      return false;
    },
    [followedClubNames]
  );

  const normalizedSearch = useMemo(() => normalizeTeamText(searchQuery), [searchQuery]);

  const matchesSearchFilter = useCallback(
    (match, leagueName = "", leagueCountry = "") => {
      if (!normalizedSearch) return true;
      const aliasTarget = CLUB_NAME_ALIASES[normalizedSearch]
        ? normalizeTeamText(CLUB_NAME_ALIASES[normalizedSearch])
        : "";
      const fields = [
        match?.home?.name,
        match?.home?.shortName,
        match?.away?.name,
        match?.away?.shortName,
        leagueName || match?.leagueName,
        leagueCountry,
        match?.roundLabel,
        match?.statusLabel,
      ]
        .filter(Boolean)
        .map((v) => normalizeTeamText(v));

      const tokens = normalizedSearch.split(" ").filter(Boolean);
      const matchesTokens = tokens.every((tok) =>
        fields.some((f) => f.includes(tok))
      );
      if (matchesTokens) return true;
      if (aliasTarget && fields.some((f) => f.includes(aliasTarget))) return true;
      return false;
    },
    [normalizedSearch]
  );

  // Build per-day filtered sections for Top & All
  const dayLeagueSections = useMemo(() => {
    if (primaryTab === "Follow") return [];
    const sections = [];

    let keysToRender = loadedDateKeys;
    if (subFilter === "Live") {
      const yDay = daysSnapshot[yesterdayKey] || getOfflineMatchDay(yesterdayKey);
      const yHasLive = Boolean(
        yDay?.leagues?.some((lg) => (lg.matches || []).some((m) => m.status === "live"))
      );
      if (yHasLive && !loadedDateKeys.includes(yesterdayKey)) {
        keysToRender = [yesterdayKey, ...loadedDateKeys];
      }
    }

    for (const dKey of keysToRender) {
      const day = daysSnapshot[dKey] || getOfflineMatchDay(dKey);
      const dateMeta = buildDateMeta(dKey, todayKey);
      if (!day) continue;

      const filteredLeagues = [];
      for (const lg of day.leagues || []) {
        if (primaryTab === "Top" && !lg.isTop) continue;
        if (primaryTab === "All") {
          if (
            (subFilter === "Europe" || subFilter === "Americas" || subFilter === "Asia/Africa") &&
            lg.region !== subFilter
          ) {
            continue;
          }
        }

        const filteredMatches = (lg.matches || []).filter((m) => {
          if (subFilter === "Live" && m.status !== "live") return false;
          if (alertsOnly && !matchAlerts.has(m.id)) return false;
          if (!matchesSearchFilter(m, lg.name, lg.country)) return false;
          return true;
        });

        if (filteredMatches.length > 0) {
          filteredLeagues.push({
            ...lg,
            matches: filteredMatches,
          });
        }
      }

      if (filteredLeagues.length > 0) {
        sections.push({
          dateKey: dKey,
          headerLabel: dateMeta.headerLabel,
          totalDayMatches:
            subFilter === "Live"
              ? filteredLeagues.reduce((a, l) => a + l.matches.length, 0)
              : day.totalMatches || filteredLeagues.reduce((a, l) => a + l.matches.length, 0),
          liveCount: day.liveCount || 0,
          leagues: filteredLeagues,
        });
      }
    }
    return sections;
  }, [
    alertsOnly,
    daysSnapshot,
    loadedDateKeys,
    matchAlerts,
    matchesSearchFilter,
    primaryTab,
    subFilter,
    todayKey,
    yesterdayKey,
  ]);

  // Build per-day sections for Follow tab across all loaded days
  const followingDateSections = useMemo(() => {
    if (primaryTab !== "Follow") return [];
    const sections = [];

    for (const dKey of loadedDateKeys) {
      const day = daysSnapshot[dKey] || getOfflineMatchDay(dKey);
      if (!day) continue;
      const dateMeta = buildDateMeta(dKey, todayKey);
      const matched = [];
      for (const lg of day.leagues || []) {
        for (const m of lg.matches || []) {
          const isMine =
            teamMatchesFollowed(m.home.name) || teamMatchesFollowed(m.away.name);
          if (!isMine) continue;
          if (alertsOnly && !matchAlerts.has(m.id)) continue;
          if (!matchesSearchFilter(m, lg.name, lg.country)) continue;
          matched.push(m);
        }
      }
      if (matched.length > 0) {
        sections.push({
          dateKey: dKey,
          headerLabel: dateMeta.headerLabel,
          matches: matched,
        });
      }
    }
    return sections;
  }, [
    alertsOnly,
    daysSnapshot,
    loadedDateKeys,
    matchAlerts,
    matchesSearchFilter,
    primaryTab,
    teamMatchesFollowed,
    todayKey,
  ]);

  // Automatically hydrate chronological goal scorers for visible live & finished scored matches
  useEffect(() => {
    const candidates = [];
    if (primaryTab === "Follow") {
      for (const sec of followingDateSections) {
        for (const m of sec.matches || []) {
          candidates.push(m);
        }
      }
    } else {
      for (const sec of dayLeagueSections) {
        for (const lg of sec.leagues || []) {
          const isCollapsed = collapsedLeagues.has(`${sec.dateKey}-${lg.stageId}`);
          if (isCollapsed) continue;
          for (const m of lg.matches || []) {
            candidates.push(m);
          }
        }
      }
    }

    const need = candidates
      .filter((m) => {
        if (m.status !== "live" && m.status !== "finished") return false;
        const total = (m.home?.score ?? 0) + (m.away?.score ?? 0);
        if (total <= 0) return false;
        const scoreKey = `${m.home?.score ?? 0}-${m.away?.score ?? 0}`;
        return m.goalScorersScoreKey !== scoreKey || !Array.isArray(m.goalScorers);
      })
      .slice(0, 35);

    if (need.length > 0) {
      void fetchMatchGoalScorersBatch(need);
    }

    // Proactively prefetch top visible matches (live first, then upcoming/finished) so Match Center opens instantly
    if (candidates.length > 0) {
      const prioritized = [...candidates].sort((a, b) => {
        const rank = (s) => (s === "live" ? 0 : s === "upcoming" ? 1 : 2);
        return rank(a.status) - rank(b.status);
      });
      void preloadVisibleMatchCenters(prioritized.slice(0, 8));
    }
  }, [collapsedLeagues, dayLeagueSections, followingDateSections, primaryTab]);

  const { allLiveCount, topLiveCount } = useMemo(() => {
    const seenAll = new Set();
    const seenTop = new Set();
    for (const k of [yesterdayKey, todayKey]) {
      const d = daysSnapshot[k] || getOfflineMatchDay(k);
      for (const lg of d?.leagues || []) {
        for (const m of lg.matches || []) {
          if (m.status === "live") {
            seenAll.add(m.id);
            if (lg.isTop) seenTop.add(m.id);
          }
        }
      }
    }
    return { allLiveCount: seenAll.size, topLiveCount: seenTop.size };
  }, [daysSnapshot, todayKey, yesterdayKey]);

  const toggleLeagueCollapse = (dayKey, stageId) => {
    const key = `${dayKey}-${stageId}`;
    setCollapsedLeagues((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleDayLeaguesCollapse = (daySection) => {
    const dayKeys = daySection.leagues.map((l) => `${daySection.dateKey}-${l.stageId}`);
    const anyCollapsed = dayKeys.some((k) => collapsedLeagues.has(k));
    setCollapsedLeagues((prev) => {
      const next = new Set(prev);
      if (anyCollapsed) {
        for (const k of dayKeys) next.delete(k);
      } else {
        for (const k of dayKeys) next.add(k);
      }
      return next;
    });
  };

  const handleToggleAlert = (e, match) => {
    e.stopPropagation();
    const next = toggleMatchAlert(match.id);
    toast(
      next.has(match.id)
        ? `Match alert enabled: ${match.home.shortName} vs ${match.away.shortName}`
        : "Match alert removed"
    );
  };

  const handleBackToLive = () => {
    setLoadedDateKeys([todayKey, addDaysToDateKey(todayKey, 1)]);
    const nextTab = primaryTab === "Follow" ? "Top" : primaryTab;
    if (primaryTab === "Follow") setPrimaryTab("Top");
    const hasLive = nextTab === "Top" ? topLiveCount > 0 : allLiveCount > 0;
    setSubFilter(hasLive ? "Live" : "All");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openClubFromTeam = (e, team, leagueName) => {
    e.stopPropagation();
    if (!onOpenClubProfile) return;
    const clubObj = resolveCatalogClubForMatchTeam(team, leagueName);
    if (clubObj) onOpenClubProfile(clubObj);
  };

  const prevDayMeta = useMemo(
    () => buildDateMeta(addDaysToDateKey(firstLoadedKey, -1), todayKey),
    [firstLoadedKey, todayKey]
  );

  const predictionRows = useMemo(() => {
    void analystVersion;
    return getOfflineLeaguePredictions(predLeague);
  }, [predLeague, analystVersion]);

  // First row starts selected on visit; clicking any other row moves focus exclusively to that row
  const highlightedPrediction = useMemo(() => {
    if (!predictionRows.length) return null;
    if (selectedPredId) {
      const found = predictionRows.find((r) => r.id === selectedPredId);
      if (found) return found;
    }
    return predictionRows[0];
  }, [predictionRows, selectedPredId]);

  const handleOpenPredictedMatch = useCallback(
    (pred) => {
      if (!pred) return;
      setSelectedPredId(pred.id);
      if (!onSelectMatch) return;
      // Find matching live/upcoming fixture in today's/upcoming snapshot if available
      const hLow = normalizeTeamText(pred.homeTeam);
      const aLow = normalizeTeamText(pred.awayTeam);
      let matched = null;
      for (const dKey of loadedDateKeys) {
        const dayObj = daysSnapshot[dKey] || getOfflineMatchDay(dKey);
        for (const lg of dayObj?.leagues || []) {
          for (const m of lg.matches || []) {
            const mh = normalizeTeamText(m.home?.name);
            const ma = normalizeTeamText(m.away?.name);
            if ((mh.includes(hLow) || hLow.includes(mh)) && (ma.includes(aLow) || aLow.includes(ma))) {
              matched = m;
              break;
            }
          }
          if (matched) break;
        }
        if (matched) break;
      }
      if (matched) {
        onSelectMatch(matched);
      }
    },
    [daysSnapshot, loadedDateKeys, onSelectMatch]
  );

  return (
    <div
      className="min-h-screen bg-[#121212] text-white"
      {...(pageMode === "Matches" ? swipeHandlers : {})}
    >
      <div className="mx-auto w-full max-w-[480px] pb-28">
        {/* Sticky Top Container (Strictly NO <header> tag: Matches header removed & header color never leaks) */}
        <div
          ref={headerRef}
          className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#121212] pt-[env(safe-area-inset-top)]"
        >
          {/* Top 2-Tab Mode Switcher: Matches | Super Computer Prediction */}
          <div className="grid grid-cols-2 border-b border-white/[0.08] bg-[#121212] px-3 pt-1.5">
            {PAGE_MODES.map((mode) => {
              const isActive = pageMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setPageMode(mode);
                    if (mode !== "Matches" && searching) closeSearch();
                  }}
                  className={`relative flex h-10 items-center justify-center px-2 text-[14.5px] font-bold tracking-tight whitespace-nowrap transition-colors ${
                    isActive ? "text-white" : "text-white/55 hover:text-white/85"
                  }`}
                >
                  <span>{mode}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-3 right-3 h-[3px] rounded-t-full bg-[#22c55e]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {pageMode === "Matches" ? (
            <div className="bg-[#121212] pt-2">
              {/* Primary 3-Tab Segmented Control: All | Follow | Top + Search & Calendar */}
              <div className="flex items-center gap-1.5 px-3 pb-2">
                {searching ? (
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70" />
                    <Input
                      ref={searchInputRef}
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") closeSearch();
                      }}
                      placeholder="Search matches, clubs, leagues"
                      className="h-9 border border-white/15 bg-[#1E1E1E] pl-9 pr-9 text-sm text-white placeholder:text-white/50 focus-visible:ring-1 focus-visible:ring-[#22c55e]"
                    />
                    <button
                      type="button"
                      aria-label="Close search"
                      onClick={closeSearch}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/75 transition-colors hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div
                      data-pill-surface="true"
                      className="grid flex-1 grid-cols-3 rounded-xl border border-white/[0.06] bg-[#1E1E1E] p-0.5"
                    >
                      {PRIMARY_TABS.map((t) => {
                        const isActive = primaryTab === t;
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => handlePrimaryTabChange(t)}
                            className={`h-8 rounded-[10px] text-[12.5px] font-bold transition-colors whitespace-nowrap ${
                              isActive
                                ? "bg-[#16a34a] text-white shadow-sm"
                                : "text-white/80 hover:text-white"
                            }`}
                          >
                            {t}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      aria-label="Search matches"
                      onClick={() => setSearching(true)}
                      data-pill-surface="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.06] bg-[#1E1E1E] text-white/85 transition-colors hover:text-white"
                    >
                      <Search className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      aria-label="Select match date"
                      onClick={() => setShowCalendarBar((v) => !v)}
                      data-pill-surface={!showCalendarBar ? "true" : undefined}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        showCalendarBar
                          ? "border-[#16a34a] bg-[#16a34a] text-white"
                          : "border-white/[0.06] bg-[#1E1E1E] text-white/85 hover:text-white"
                      }`}
                    >
                      <Calendar className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>

              {/* Sub-Filter Bar: All / Live / Europe / Americas / Asia/Africa */}
              {primaryTab === "All" && (
                <div className="flex items-center gap-1 overflow-x-auto px-3 pb-2 no-scrollbar">
                  {ALL_SUB_FILTERS.map((f) => {
                    const isActive = subFilter === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setSubFilter(f)}
                        data-pill-surface={!isActive ? "true" : undefined}
                        className={`h-7 shrink-0 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          isActive
                            ? "bg-[#16a34a] text-white"
                            : "bg-[#1E1E1E] text-white/80 hover:text-white"
                        }`}
                      >
                        {f}
                        {f === "Live" && allLiveCount > 0 ? ` (${allLiveCount})` : ""}
                      </button>
                    );
                  })}
                </div>
              )}

              {primaryTab === "Top" && (
                <div className="flex items-center justify-between px-3 pb-2">
                  <div className="flex items-center gap-1.5">
                    {["All", "Live"].map((f) => {
                      const isActive = subFilter === f;
                      return (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setSubFilter(f)}
                          data-pill-surface={!isActive ? "true" : undefined}
                          className={`h-7 rounded-lg px-3 text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
                            isActive
                              ? "bg-[#16a34a] text-white"
                              : "bg-[#1E1E1E] text-white/80 hover:text-white"
                          }`}
                        >
                          {f}
                          {f === "Live" && topLiveCount > 0 ? ` (${topLiveCount})` : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Collapsible 60-Day Calendar Strip (Previous Month to Next Month) */}
              {showCalendarBar && (
                <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/[0.06] bg-[#161616] px-3 py-1.5 no-scrollbar">
                  {calendarWindow.map((d) => {
                    const isSelected = d.dateKey === firstLoadedKey;
                    return (
                      <button
                        key={d.dateKey}
                        ref={isSelected ? activeCalendarChipRef : undefined}
                        type="button"
                        onClick={() => handleJumpToCalendarDate(d.dateKey)}
                        data-pill-surface={!isSelected ? "true" : undefined}
                        className={`h-7 shrink-0 rounded-lg px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                          isSelected
                            ? "bg-[#16a34a] text-white"
                            : "bg-[#1E1E1E] text-white/75 hover:text-white"
                        }`}
                      >
                        {d.shortTabLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Super Computer Prediction League Bar: synced with Stats Page & Admin Managed Leagues */
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto bg-[#121212] px-2 pt-1">
              {predictionLeagues.map((lg) => {
                const isActive = predLeague === lg.id;
                return (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => {
                      setPredLeague(lg.id);
                      setSelectedPredId(null);
                    }}
                    className={`relative flex h-9 shrink-0 items-center justify-center px-3 text-[12px] font-bold whitespace-nowrap transition-colors ${
                      isActive ? "text-white" : "text-white/55 hover:text-white/85"
                    }`}
                  >
                    <span>{lg.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-1.5 right-1.5 h-[2.5px] rounded-t-full bg-[#22c55e]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {pageMode === "Super Computer Prediction" ? (
          <main className="px-2.5 pt-2.5">
            {/* Banner: Match Prediction / Powered by Super Computer / Today */}
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#181818] px-3 py-2.5 shadow-sm">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#22c55e]/30 bg-[#0d2214]">
                <Cpu data-accent-color="green" className="h-6 w-6 text-[#22c55e]" />
              </div>

              <div className="h-7 w-px bg-white/10" aria-hidden="true" />

              <div className="px-2 text-center">
                <div className="font-heading text-[18px] font-black italic leading-tight tracking-tight text-white">
                  Match Prediction
                </div>
                <div className="text-[10.5px] font-medium text-white/65">
                  Powered by Super Computer
                </div>
              </div>

              <div className="h-7 w-px bg-white/10" aria-hidden="true" />

              <div className="flex shrink-0 items-center gap-1.5 pl-1 text-[12px] font-bold text-white">
                <Calendar className="h-4 w-4 text-white/80" />
                <span>Today</span>
                <span
                  data-preserve-dark="true"
                  className="h-2 w-2 animate-pulse rounded-full bg-[#22c55e]"
                />
              </div>
            </div>

            {/* Table Column Headers */}
            <div className="mt-2.5 grid grid-cols-[minmax(0,1.45fr)_44px_38px_44px_82px] items-center gap-1 px-2 py-1.5 text-center text-[10px] font-bold text-white/60">
              <div className="flex items-center justify-between pl-1 pr-2">
                <span>Club</span>
                <span>vs</span>
              </div>
              <span>Home Win</span>
              <span>Draw</span>
              <span>Away Win</span>
              <span>Computer&apos;s Pick</span>
            </div>

            {/* Prediction Rows */}
            {predictionRows.length === 0 ? (
              <div className="mt-3 rounded-xl border border-white/[0.08] bg-[#181818] p-6 text-center text-[13px] text-white/65">
                Loading {predLeague} Super Computer predictions...
              </div>
            ) : (
              <div className="space-y-1.5">
                {predictionRows.map((row) => {
                  const isSelected = highlightedPrediction?.id === row.id;

                  return (
                    <div
                      key={row.id}
                      role="button"
                      tabIndex={0}
                      data-prediction-top={isSelected ? "true" : undefined}
                      onClick={() => setSelectedPredId(row.id)}
                      onDoubleClick={() => handleOpenPredictedMatch(row)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") setSelectedPredId(row.id);
                      }}
                      className={`grid min-h-[54px] cursor-pointer grid-cols-[minmax(0,1.45fr)_44px_38px_44px_82px] items-center gap-1 rounded-xl border px-2 py-2 transition-colors ${
                        isSelected
                          ? "border-[#22c55e] bg-[#0b1f12]"
                          : "border-white/[0.08] bg-[#161616] hover:bg-[#1c1c1c]"
                      }`}
                    >
                      {/* Club vs Club */}
                      <div className="flex min-w-0 flex-col gap-1 pr-1 text-left">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <TeamCrest
                            logo={row.homeLogo}
                            name={row.homeTeam}
                            className="h-4 w-4"
                          />
                          <span className="truncate text-[11px] font-bold text-white">
                            {row.homeShort || row.homeTeam}
                          </span>
                        </div>
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="w-4 text-center text-[9px] font-semibold text-white/45">
                            vs
                          </span>
                          <TeamCrest
                            logo={row.awayLogo}
                            name={row.awayTeam}
                            className="h-4 w-4"
                          />
                          <span className="truncate text-[11px] font-bold text-white">
                            {row.awayShort || row.awayTeam}
                          </span>
                        </div>
                      </div>

                      {/* Home Win % */}
                      <div className="flex flex-col items-center justify-center text-center leading-tight">
                        <span
                          data-accent-color="home"
                          className="text-[11.5px] font-extrabold text-[#fb7185] tabular-nums"
                        >
                          {row.homeWinPct}%
                        </span>
                        <span className="text-[7px] font-bold uppercase tracking-tight text-white/55">
                          HOME WIN
                        </span>
                      </div>

                      {/* Draw % */}
                      <div className="flex flex-col items-center justify-center text-center leading-tight">
                        <span className="text-[11.5px] font-extrabold text-white tabular-nums">
                          {row.drawPct}%
                        </span>
                        <span className="text-[7px] font-bold uppercase tracking-tight text-white/55">
                          DRAW
                        </span>
                      </div>

                      {/* Away Win % */}
                      <div className="flex flex-col items-center justify-center text-center leading-tight">
                        <span
                          data-accent-color="away"
                          className="text-[11.5px] font-extrabold text-[#c084fc] tabular-nums"
                        >
                          {row.awayWinPct}%
                        </span>
                        <span className="text-[7px] font-bold uppercase tracking-tight text-white/55">
                          AWAY WIN
                        </span>
                      </div>

                      {/* Computer's Pick Pill */}
                      <div className="flex justify-end">
                        <span
                          className={`inline-flex min-h-[28px] w-full items-center justify-center gap-1 rounded-full border px-1.5 py-1 text-center ${
                            isSelected
                              ? "border-[#22c55e] bg-[#0e2d1a]"
                              : "border-[#16a34a]/70 bg-[#121212]"
                          }`}
                        >
                          {isSelected && (
                            <Trophy
                              data-accent-color="gold"
                              className="h-3 w-3 shrink-0 text-[#facc15]"
                            />
                          )}
                          <span className="line-clamp-2 text-[9.5px] font-bold leading-tight text-white">
                            {row.pickTeam}
                          </span>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Footer Summary Box */}
            {highlightedPrediction && (
              <div className="mt-3 rounded-xl border border-white/10 bg-[#181818] px-3 py-2.5 text-center">
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11.5px] font-semibold text-white">
                  <Info data-accent-color="green" className="h-4 w-4 shrink-0 text-[#22c55e]" />
                  <span>Computer&apos;s Pick:</span>
                  <span data-accent-color="green" className="font-extrabold text-[#22c55e]">
                    {highlightedPrediction.pickTeam}
                  </span>
                  <span className="text-white/35">|</span>
                  <span>Highest Probability:</span>
                  <span
                    data-accent-color="green"
                    className="font-extrabold text-[#22c55e] tabular-nums"
                  >
                    {highlightedPrediction.topProbability}%
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] italic text-white/60">
                  This is the most likely outcome, not a guarantee.
                </p>
              </div>
            )}
          </main>
        ) : (
        /* Body Content (No overflow-hidden so per-day sticky headers trap cleanly) */
        <main
          className="transition-transform duration-150 ease-out"
          style={dragOffset ? { transform: `translateX(${dragOffset}px)` } : undefined}
        >
          {/* Load Previous Days Strip (supports previous days & previous month) */}
          {canLoadPrevious && (
            <div className="flex items-center justify-center border-b border-white/[0.05] bg-[#141414] px-4 py-2">
              <button
                type="button"
                disabled={loadingPrev}
                onClick={handleLoadPreviousDay}
                data-pill-surface="true"
                className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#1E1E1E] px-3.5 py-1.5 text-[11.5px] font-semibold text-white/80 transition-colors hover:bg-[#262626] hover:text-white disabled:opacity-60"
              >
                <ChevronUp className="h-3.5 w-3.5 text-[#22c55e]" />
                <span>
                  {loadingPrev
                    ? "Loading previous days..."
                    : `Load previous results (${prevDayMeta.shortTabLabel})`}
                </span>
              </button>
            </div>
          )}

          {/* FOLLOW TAB VIEW (strictly followed clubs & clubs of followed players) */}
          {primaryTab === "Follow" ? (
            <div>
              {followedClubNames.size === 0 ? (
                <div className="mx-4 mt-8 rounded-2xl border border-white/[0.06] bg-[#1E1E1E] p-6 text-center">
                  <p className="text-[15px] font-bold text-white">No followed clubs or players yet</p>
                  <p className="mt-1.5 text-[12.5px] text-white/65">
                    Follow clubs or players to see only their live scores and fixtures here.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenFollowSetup?.()}
                    className="mt-4 inline-flex h-10 items-center justify-center rounded-full bg-[#16a34a] px-5 text-[13px] font-bold text-white"
                  >
                    Follow Clubs
                  </button>
                </div>
              ) : followingDateSections.length === 0 ? (
                <div className="mx-4 mt-8 rounded-2xl border border-white/[0.06] bg-[#1E1E1E] p-6 text-center">
                  <p className="text-[15px] font-bold text-white">
                    {normalizedSearch
                      ? `No followed matches for "${searchQuery.trim()}"`
                      : alertsOnly
                        ? "No alerted matches for followed teams"
                        : "No matches found in loaded days"}
                  </p>
                  <p className="mt-1.5 text-[12.5px] text-white/65">
                    {normalizedSearch
                      ? "Try another club or competition name, or switch to the All tab."
                      : alertsOnly
                        ? "Tap the bell icon on any match or turn off the bell filter."
                        : "Scroll down to auto-load more upcoming days or load previous results."}
                  </p>
                  {(alertsOnly || normalizedSearch) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAlertsOnly(false);
                        if (normalizedSearch) setSearchQuery("");
                      }}
                      className="mt-4 inline-flex h-9 items-center justify-center rounded-full bg-[#16a34a] px-4 text-[12px] font-bold text-white"
                    >
                      {normalizedSearch ? "Clear search" : "Show all followed matches"}
                    </button>
                  )}
                </div>
              ) : (
                followingDateSections.map((sec) => (
                  <section key={sec.dateKey} className="relative border-b-4 border-[#121212]">
                    {/* Sticky / Trapped Date Section Header */}
                    <div
                      style={{ top: headerHeight }}
                      className="sticky z-20 flex items-center justify-center gap-2 border-b border-white/[0.06] bg-[#121212] px-4 py-2.5"
                    >
                      <span className="text-[14px] font-extrabold text-white">
                        {sec.headerLabel}
                      </span>
                      <span className="text-[13px] font-medium text-white/60 tabular-nums">
                        {sec.matches.length} {sec.matches.length === 1 ? "match" : "matches"}
                      </span>
                    </div>

                    {/* Matches for that date */}
                    <div className="bg-[#1E1E1E]">
                      {sec.matches.map((m) => {
                        const isAlerted = matchAlerts.has(m.id);
                        const display = getMatchDisplayStatus(m);
                        return (
                          <div
                            key={m.id}
                            onClick={() => onSelectMatch?.(m)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") onSelectMatch?.(m);
                            }}
                            className="cursor-pointer border-b border-[#121212] px-3.5 py-3 transition-colors hover:bg-white/[0.03] last:border-b-0"
                          >
                            {/* Top Row: LIVE / Full Time | Competition + Round | Bell */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-[68px] shrink-0">
                                {display.isLive ? (
                                  <span
                                    data-preserve-dark="true"
                                    className="inline-flex items-center gap-1 rounded-md bg-[#16a34a] px-1.5 py-0.5 text-[10px] font-extrabold text-white tabular-nums"
                                  >
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                                    LIVE
                                    {display.minuteText ? ` · ${display.minuteText}` : ""}
                                  </span>
                                ) : display.isFullTime ? (
                                  <span
                                    data-pill-surface="true"
                                    className="inline-flex items-center rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-bold text-white/75"
                                  >
                                    {display.badgeText}
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex min-w-0 items-center gap-1.5 px-1">
                                <LeagueCrest logo={m.leagueLogo} name={m.leagueName} className="h-4 w-4" />
                                <span className="truncate text-[12px] font-medium text-white/75">
                                  {m.leagueName}
                                  {m.roundLabel ? ` ${m.roundLabel}` : ""}
                                </span>
                              </div>

                              <button
                                type="button"
                                aria-label="Toggle match reminder"
                                onClick={(e) => handleToggleAlert(e, m)}
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                                  isAlerted
                                    ? "bg-[#16a34a] text-white"
                                    : "bg-white/[0.06] text-white/70 hover:text-white"
                                }`}
                              >
                                <Bell className={`h-3.5 w-3.5 ${isAlerted ? "fill-white" : ""}`} />
                              </button>
                            </div>

                            {/* Matchup Row */}
                            <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                              <button
                                type="button"
                                onClick={(e) => openClubFromTeam(e, m.home, m.leagueName)}
                                className="flex min-w-0 items-center justify-end gap-2 text-right"
                              >
                                <span className="truncate text-[13.5px] font-bold text-white">
                                  {m.home.shortName || m.home.name}
                                </span>
                                <TeamCrest logo={m.home.logo} name={m.home.name} className="h-6 w-6" />
                              </button>

                              <div className="min-w-[68px] text-center tabular-nums">
                                {display.isLive ? (
                                  <div className="flex flex-col items-center">
                                    <span className="text-[14.5px] font-extrabold text-[#22c55e]">
                                      {m.home.score ?? 0} - {m.away.score ?? 0}
                                    </span>
                                    <span className="text-[9.5px] font-extrabold uppercase tracking-wide text-[#22c55e]">
                                      {display.combinedText}
                                    </span>
                                  </div>
                                ) : display.isFullTime ? (
                                  <div className="flex flex-col items-center">
                                    <span className="text-[14px] font-extrabold text-white">
                                      {m.home.score ?? 0} - {m.away.score ?? 0}
                                    </span>
                                    <span className="text-[10px] font-semibold text-white/60">
                                      {display.badgeText}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-[13.5px] font-semibold text-white/90">
                                    {formatKickoffTime(m)}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={(e) => openClubFromTeam(e, m.away, m.leagueName)}
                                className="flex min-w-0 items-center justify-start gap-2 text-left"
                              >
                                <TeamCrest logo={m.away.logo} name={m.away.name} className="h-6 w-6" />
                                <span className="truncate text-[13.5px] font-bold text-white">
                                  {m.away.shortName || m.away.name}
                                </span>
                              </button>
                            </div>

                            {(display.isLive || display.isFullTime) && m.goalScorers?.length > 0 && (
                              <GoalScorersRow goalScorers={m.goalScorers} compact />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}

              {followedClubNames.size > 0 && (
                <InfiniteScrollLoader
                  loading={loadingMoreForward}
                  onLoadMore={handleLoadMoreForward}
                  disabled={!canLoadMoreForward}
                />
              )}
            </div>
          ) : (
            /* TOP & ALL TAB VIEWS (Multi-day continuous scroll + sticky trapped date headers + auto load more) */
            <div>
              {loadingInitial ? (
                <div className="space-y-2 p-3">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-20 animate-pulse rounded-xl bg-[#1E1E1E]"
                    />
                  ))}
                </div>
              ) : dayLeagueSections.length === 0 ? (
                <div className="mx-4 mt-8 rounded-2xl border border-white/[0.06] bg-[#1E1E1E] p-6 text-center">
                  <p className="text-[14.5px] font-bold text-white">
                    {normalizedSearch
                      ? `No matches found for "${searchQuery.trim()}"`
                      : subFilter === "Live"
                        ? "No live match available"
                        : alertsOnly
                          ? "No alerted matches on loaded dates"
                          : "No matches found for this filter"}
                  </p>
                  {normalizedSearch ? (
                    <p className="mt-1.5 text-[12px] text-white/60">
                      Try searching another club, team name, or competition.
                    </p>
                  ) : subFilter === "Live" && primaryTab === "Top" && allLiveCount > 0 ? (
                    <p className="mt-1.5 text-[12px] text-white/60">
                      {allLiveCount} live {allLiveCount === 1 ? "match is" : "matches are"} underway across other leagues.
                    </p>
                  ) : subFilter !== "Live" ? (
                    <p className="mt-1.5 text-[12px] text-white/60">
                      No matches scheduled for this selection.
                    </p>
                  ) : null}
                  {(subFilter !== "All" || alertsOnly || normalizedSearch) && (
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {subFilter === "Live" && primaryTab === "Top" && allLiveCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPrimaryTab("All");
                            setSubFilter("Live");
                          }}
                          className="inline-flex h-9 items-center justify-center rounded-full bg-[#16a34a] px-4 text-[12px] font-bold text-white"
                        >
                          Show all live matches ({allLiveCount})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSubFilter("All");
                          setAlertsOnly(false);
                          if (normalizedSearch) setSearchQuery("");
                        }}
                        data-pill-surface={
                          subFilter === "Live" && primaryTab === "Top" && allLiveCount > 0
                            ? "true"
                            : undefined
                        }
                        className={`inline-flex h-9 items-center justify-center rounded-full px-4 text-[12px] font-bold ${
                          subFilter === "Live" && primaryTab === "Top" && allLiveCount > 0
                            ? "border border-white/[0.08] bg-[#161616] text-white"
                            : "bg-[#16a34a] text-white"
                        }`}
                      >
                        {normalizedSearch ? "Clear search" : "Show all matches"}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                dayLeagueSections.map((daySection) => (
                  <section key={daySection.dateKey} className="relative">
                    {/* Sticky / Trapped Per-Day Date Header */}
                    <div
                      style={{ top: headerHeight }}
                      className="sticky z-20 flex items-center justify-between border-b border-white/[0.06] bg-[#121212] px-4 py-2.5"
                    >
                      <div className="w-12" />
                      <button
                        type="button"
                        onClick={() => setShowCalendarBar((v) => !v)}
                        className="text-[14px] font-extrabold text-white"
                      >
                        {daySection.headerLabel}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleDayLeaguesCollapse(daySection)}
                          title="Expand or collapse leagues for this day"
                          data-pill-surface="true"
                          className="flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#1E1E1E] px-2.5 py-1 text-[11.5px] font-bold text-[#22c55e] tabular-nums"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          <span>{daySection.totalDayMatches}</span>
                          <ChevronDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Filter alerted matches"
                          onClick={() => setAlertsOnly((v) => !v)}
                          data-pill-surface={!alertsOnly ? "true" : undefined}
                          className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                            alertsOnly
                              ? "border-[#16a34a] bg-[#16a34a] text-white"
                              : "border-white/[0.08] bg-[#1E1E1E] text-[#22c55e]"
                          }`}
                        >
                          <Bell className={`h-3.5 w-3.5 ${alertsOnly ? "fill-white" : ""}`} />
                        </button>
                      </div>
                    </div>

                    {/* Leagues & Matches for that day */}
                    <div>
                      {daySection.leagues.map((lg) => {
                        const collapseKey = `${daySection.dateKey}-${lg.stageId}`;
                        const isCollapsed = !normalizedSearch && collapsedLeagues.has(collapseKey);
                        return (
                          <div key={collapseKey} className="border-b-4 border-[#121212]">
                            {/* League Header */}
                            <button
                              type="button"
                              onClick={() => toggleLeagueCollapse(daySection.dateKey, lg.stageId)}
                              className="flex w-full items-center justify-between bg-[#1A1A1A] px-3.5 py-2.5 text-left transition-colors hover:bg-[#222222]"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <LeagueCrest logo={lg.logo} name={lg.name} className="h-6 w-6" />
                                <div className="min-w-0">
                                  <span className="block truncate text-[14.5px] font-bold text-white">
                                    {lg.name}
                                  </span>
                                  {primaryTab === "All" && lg.country && (
                                    <span className="block truncate text-[10.5px] font-medium text-white/50">
                                      {lg.country}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2 text-white/65">
                                {isCollapsed && (
                                  <span className="text-[11px] font-semibold tabular-nums">
                                    {lg.matches.length}
                                  </span>
                                )}
                                {isCollapsed ? (
                                  <ChevronDown className="h-4 w-4" />
                                ) : (
                                  <ChevronUp className="h-4 w-4" />
                                )}
                              </div>
                            </button>

                            {/* League Match Rows */}
                            {!isCollapsed && (
                              <div className="bg-[#1E1E1E]">
                                {lg.matches.map((m) => {
                                  const isAlerted = matchAlerts.has(m.id);
                                  const display = getMatchDisplayStatus(m);
                                  return (
                                    <div
                                      key={m.id}
                                      onClick={() => onSelectMatch?.(m)}
                                      role="button"
                                      tabIndex={0}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") onSelectMatch?.(m);
                                      }}
                                      className="cursor-pointer border-t border-[#121212] px-3 py-3 transition-colors hover:bg-white/[0.03]"
                                    >
                                      <div className="flex items-center gap-2">
                                        {/* Left status slot: shows LIVE badge + minute when live */}
                                        {display.isLive && (
                                          <div data-preserve-dark="true" className="flex w-10 shrink-0 flex-col items-start">
                                            <span className="inline-flex items-center gap-1 text-[9.5px] font-black uppercase leading-none text-[#16a34a]">
                                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#16a34a]" />
                                              LIVE
                                            </span>
                                            {display.minuteText && (
                                              <span className="mt-0.5 text-[10px] font-extrabold leading-none text-[#16a34a] tabular-nums">
                                                {display.minuteText}
                                              </span>
                                            )}
                                          </div>
                                        )}

                                        {/* Center: Home [rank] Crest | Time/Score | Crest Away [rank] */}
                                        <div className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={(e) => openClubFromTeam(e, m.home, m.leagueName)}
                                            className="flex min-w-0 items-center justify-end gap-1.5 text-right"
                                          >
                                            <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">
                                              {m.home.rank ? (
                                                <span className="mr-1 text-[10.5px] font-medium text-white/50 tabular-nums">
                                                  [{m.home.rank}]
                                                </span>
                                              ) : null}
                                              {m.home.shortName || m.home.name}
                                            </span>
                                            <TeamCrest
                                              logo={m.home.logo}
                                              name={m.home.name}
                                              className="h-6 w-6"
                                            />
                                          </button>

                                          <div className="min-w-[62px] text-center tabular-nums">
                                            {display.isLive ? (
                                              <div data-preserve-dark="true" className="flex flex-col items-center">
                                                <span className="text-[14px] font-extrabold text-[#16a34a]">
                                                  {m.home.score ?? 0} - {m.away.score ?? 0}
                                                </span>
                                                <span className="text-[9px] font-extrabold uppercase tracking-wide text-[#16a34a]">
                                                  {display.minuteText ? `LIVE · ${display.minuteText}` : "LIVE"}
                                                </span>
                                              </div>
                                            ) : display.isFullTime ? (
                                              <div className="flex flex-col items-center">
                                                <span className="text-[13.5px] font-extrabold text-white">
                                                  {m.home.score ?? 0} - {m.away.score ?? 0}
                                                </span>
                                                <span className="text-[9.5px] font-semibold text-white/60">
                                                  {display.badgeText}
                                                </span>
                                              </div>
                                            ) : (
                                              <span className="text-[13px] font-semibold text-white/90">
                                                {formatKickoffTime(m)}
                                              </span>
                                            )}
                                          </div>

                                          <button
                                            type="button"
                                            onClick={(e) => openClubFromTeam(e, m.away, m.leagueName)}
                                            className="flex min-w-0 items-center justify-start gap-1.5 text-left"
                                          >
                                            <TeamCrest
                                              logo={m.away.logo}
                                              name={m.away.name}
                                              className="h-6 w-6"
                                            />
                                            <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">
                                              {m.away.shortName || m.away.name}
                                              {m.away.rank ? (
                                                <span className="ml-1 text-[10.5px] font-medium text-white/50 tabular-nums">
                                                  [{m.away.rank}]
                                                </span>
                                              ) : null}
                                            </span>
                                          </button>
                                        </div>

                                        {/* Right: Notification Bell */}
                                        <button
                                          type="button"
                                          aria-label="Toggle match reminder"
                                          onClick={(e) => handleToggleAlert(e, m)}
                                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                                            isAlerted
                                              ? "bg-[#16a34a] text-white"
                                              : "bg-white/[0.06] text-white/75 hover:text-white"
                                          }`}
                                        >
                                          <Bell className={`h-3.5 w-3.5 ${isAlerted ? "fill-white" : ""}`} />
                                        </button>
                                      </div>

                                      {/* Chronological Goal Scorers (enlarges match box when live or finished with goals) */}
                                      {(display.isLive || display.isFullTime) && m.goalScorers?.length > 0 && (
                                        <GoalScorersRow goalScorers={m.goalScorers} compact />
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}

              {/* Auto Load More downward into upcoming days & next month */}
              <InfiniteScrollLoader
                loading={loadingMoreForward}
                onLoadMore={handleLoadMoreForward}
                disabled={loadingInitial || !canLoadMoreForward}
              />
            </div>
          )}
        </main>
        )}
      </div>

      {/* Centered "Back to live" Floating Pill */}
      {pageMode === "Matches" && (scrolledDown || firstLoadedKey !== todayKey || subFilter === "Live") && (
        <div className="pointer-events-none fixed bottom-[74px] left-1/2 z-30 -translate-x-1/2">
          <button
            type="button"
            onClick={handleBackToLive}
            data-pill-surface="true"
            className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/10 bg-[#242424] px-4 py-2 text-[12.5px] font-bold text-[#22c55e] shadow-xl transition-transform active:scale-95"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            <span>Back to live</span>
          </button>
        </div>
      )}

      <BottomNav
        activeTab="matches"
        favoriteClub={favoriteClub}
        onSelectNews={onSelectNews}
        onSelectStats={onSelectStats}
        onSelectFollowing={onSelectFollowing}
        onSelectPlay={onSelectPlay}
        onSelectMatches={() => {}}
      />
    </div>
  );
}
