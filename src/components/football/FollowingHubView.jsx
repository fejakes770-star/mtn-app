import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  Newspaper,
  Pencil,
  Plus,
  Star,
  User,
} from "lucide-react";
import ArticleRow from "@/src/components/football/ArticleRow";
import BottomNav from "@/src/components/football/BottomNav";
import ClubFixturesView from "@/src/components/football/ClubFixturesView";
import ClubPlayersView from "@/src/components/football/ClubPlayersView";
import ClubResultsView from "@/src/components/football/ClubResultsView";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { fetchClubRosterStrict, getClubRosterInstant } from "@/src/data/followPlayers";
import {
  ensureImageUrlsOffline,
  ensureRosterPhotosOffline,
  getResolvedMemberPhoto,
  warmStaticImages,
} from "@/src/data/offlinePhotoStore";
import { toggleFollowedPlayerItem } from "@/src/data/followStorage";
import {
  getOfflinePlayerById,
  subscribeOfflinePlayers,
} from "@/src/data/offlinePlayerStore";
import {
  fetchAndCacheClubProfile,
  getOfflineClubProfile,
  subscribeOfflineClubs,
} from "@/src/data/offlineClubStore";
import {
  fetchClubMatchesFromAgent,
  getClubMatchesFromMatchStore,
  getMatchDisplayStatus,
  mergeClubMatchBundles,
  subscribeOfflineMatches,
} from "@/src/data/offlineMatchStore";
import { subscribeLiveSyncEvents } from "@/src/data/liveSyncClient";
import { subscribeWebsiteSync } from "@/src/data/mfnWebsiteApi";
import {
  getClubMatchesAndStats,
  getClubNewsArticles,
  getEntityInfoRows,
  getPlayerNewsArticles,
  getPlayerStatsAndProfile,
} from "@/src/data/footballNews";
import { useHorizontalTabSwipe } from "@/src/hooks/useHorizontalTabSwipe";

const CLUBS_MAP = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c]));

const SECTION_KEYS = ["News", "Fixtures", "Results", "Stats", "Players", "Info"];

const SECTION_BUTTONS = [
  { key: "News", label: "News", icon: Newspaper },
  { key: "Fixtures", label: "Fixtures", icon: Calendar },
  { key: "Results", label: "Results", icon: History },
  { key: "Stats", label: "Stats", icon: BarChart3 },
  { key: "Players", label: "Players", icon: User },
  { key: "Info", label: "Info", icon: Info },
];

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function MiniTeamCrest({ logo, name, className = "h-4 w-4" }) {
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

function CircularPlayerAvatar({ player, sizeClass = "h-10 w-10", textClass = "text-[11px]" }) {
  const [failed, setFailed] = useState(false);
  const resolved = player?.photoUrl ? getResolvedMemberPhoto(player.photoUrl) || player.photoUrl : "";
  useEffect(() => {
    setFailed(false);
  }, [resolved]);
  return (
    <span
      className={`relative flex ${sizeClass} shrink-0 items-end justify-center overflow-hidden rounded-full`}
      style={{ backgroundColor: player.clubColor || "#1E40AF" }}
    >
      {!failed && resolved ? (
        <img
          src={resolved}
          alt={player.name}
          loading="eager"
          decoding="sync"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full scale-[1.06] object-cover object-top"
        />
      ) : (
        <span className={`flex h-full w-full items-center justify-center font-extrabold text-white ${textClass}`}>
          {getInitials(player.shortName || player.name)}
        </span>
      )}
    </span>
  );
}

export default function FollowingHubView({
  followedClubIds,
  followedPlayerIds,
  playerMeta,
  favoriteClub,
  initialEntityKey = null,
  readIds,
  onBack,
  onEditFollow,
  onOpenPlayerProfile,
  onOpenClubProfile,
  onSelectArticle,
  onSelectNews,
  onSelectStats,
  onSelectPlay,
  onSelectMatches,
  onSelectMatch,
}) {
  const [hydratedPlayersMap, setHydratedPlayersMap] = useState(() => ({ ...(playerMeta || {}) }));
  const [activeKey, setActiveKey] = useState(initialEntityKey);
  const [inspectedPlayer, setInspectedPlayer] = useState(null);
  const [sectionTab, setSectionTab] = useState("News");
  const [clubRoster, setClubRoster] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [matchStoreVersion, setMatchStoreVersion] = useState(0);
  const [newsCatalogVersion, setNewsCatalogVersion] = useState(0);
  const [clubStoreVersion, setClubStoreVersion] = useState(0);
  const [agentMatchBundle, setAgentMatchBundle] = useState(null);
  const [tabsPinned, setTabsPinned] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(56);
  const [navHeight, setNavHeight] = useState(64);

  const entityStripRef = useRef(null);
  const entityBtnRefs = useRef({});
  const tabsSentinelRef = useRef(null);
  const headerRef = useRef(null);
  const navRef = useRef(null);

  // Hydrate player metadata instantaneously from offline IndexedDB store + keep synced
  useEffect(() => {
    const syncFromOffline = () => {
      const ids = [...(followedPlayerIds || [])];
      if (ids.length === 0) return;
      setHydratedPlayersMap((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const pid of ids) {
          const offline = getOfflinePlayerById(pid);
          if (offline && next[pid]?.updatedAt !== offline.updatedAt) {
            next[pid] = offline;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    syncFromOffline();
    return subscribeOfflinePlayers(syncFromOffline);
  }, [followedPlayerIds]);

  useEffect(() => {
    if (playerMeta) {
      setHydratedPlayersMap((prev) => ({ ...playerMeta, ...prev }));
    }
  }, [playerMeta]);

  const followedItems = useMemo(() => {
    const items = [];
    const seen = new Set();

    if (favoriteClub && CLUBS_MAP.has(favoriteClub.id)) {
      const club = CLUBS_MAP.get(favoriteClub.id);
      items.push({
        key: `club:${club.id}`,
        kind: "club",
        isFavorite: true,
        id: club.id,
        label: club.name,
        club,
      });
      seen.add(`club:${club.id}`);
    }

    for (const cid of followedClubIds || []) {
      const key = `club:${cid}`;
      if (seen.has(key)) continue;
      const club = CLUBS_MAP.get(cid);
      if (club) {
        items.push({
          key,
          kind: "club",
          isFavorite: false,
          id: club.id,
          label: club.name,
          club,
        });
        seen.add(key);
      }
    }

    for (const pid of followedPlayerIds || []) {
      const key = `player:${pid}`;
      if (seen.has(key)) continue;
      const p = hydratedPlayersMap[pid] || getOfflinePlayerById(pid);
      if (p) {
        items.push({
          key,
          kind: "player",
          isFavorite: false,
          id: p.id,
          label: p.shortName || p.name,
          player: p,
        });
        seen.add(key);
      }
    }

    return items;
  }, [favoriteClub, followedClubIds, followedPlayerIds, hydratedPlayersMap]);

  useEffect(() => {
    if (followedItems.length === 0) return;
    const urls = followedItems
      .map((item) => (item.kind === "club" ? item.club?.logo : item.player?.photoUrl))
      .filter(Boolean);
    if (urls.length > 0) {
      void ensureImageUrlsOffline(urls, { maxUrls: 36 });
      void warmStaticImages(urls, 1000);
    }
  }, [followedItems]);

  useEffect(() => {
    if (initialEntityKey && followedItems.some((i) => i.key === initialEntityKey)) {
      setInspectedPlayer(null);
      setActiveKey(initialEntityKey);
      return;
    }
    if (!activeKey || !followedItems.some((i) => i.key === activeKey)) {
      setActiveKey(followedItems[0]?.key || null);
    }
  }, [activeKey, followedItems, initialEntityKey]);

  const capsuleActiveItem = useMemo(
    () => followedItems.find((i) => i.key === activeKey) || followedItems[0] || null,
    [activeKey, followedItems]
  );

  const activeItem = useMemo(() => {
    if (inspectedPlayer) {
      return {
        key: `player:${inspectedPlayer.id}`,
        kind: "player",
        isFavorite: false,
        id: inspectedPlayer.id,
        label: inspectedPlayer.shortName || inspectedPlayer.name,
        player: inspectedPlayer,
      };
    }
    return capsuleActiveItem;
  }, [capsuleActiveItem, inspectedPlayer]);

  // Scroll active entity icon into view
  useEffect(() => {
    if (!capsuleActiveItem?.key) return;
    entityBtnRefs.current[capsuleActiveItem.key]?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
      behavior: "smooth",
    });
  }, [capsuleActiveItem?.key]);

  // Eagerly resolve strict club roster + enriched season stats, coaches & staff
  useEffect(() => {
    if (!activeItem) {
      setClubRoster([]);
      return;
    }
    const targetClubId =
      activeItem.kind === "club" ? activeItem.club.id : activeItem.player.clubId;
    const targetClubName =
      activeItem.kind === "club" ? activeItem.club.name : activeItem.player.clubName;

    if (!targetClubId && !targetClubName) {
      setClubRoster([]);
      return;
    }

    const controller = new AbortController();
    const instant = getClubRosterInstant(targetClubId, targetClubName);
    const hasEnrichedSquad = instant.length > 0 && instant.some((m) => Boolean(m.squadSyncedAt));

    if (instant.length > 0) {
      setClubRoster(instant);
      setLoadingRoster(false);
      void ensureRosterPhotosOffline(instant);
    } else {
      setLoadingRoster(true);
    }

    if (!hasEnrichedSquad) {
      fetchClubRosterStrict(targetClubId, targetClubName, controller.signal)
        .then((players) => {
          if (players && players.length > 0) {
            setClubRoster(players);
            void ensureRosterPhotosOffline(players);
          }
          setLoadingRoster(false);
        })
        .catch((err) => {
          if (err?.name !== "AbortError") {
            setLoadingRoster(false);
          }
        });
    }

    const unsub = subscribeOfflinePlayers(() => {
      const synced = getClubRosterInstant(targetClubId, targetClubName);
      if (synced.length > 0) {
        setClubRoster(synced);
        setLoadingRoster(false);
        void ensureRosterPhotosOffline(synced);
      }
    });

    return () => {
      controller.abort();
      unsub();
    };
  }, [activeItem]);

  const stepActiveEntity = (direction) => {
    if (followedItems.length <= 1 || !capsuleActiveItem) return;
    const idx = followedItems.findIndex((i) => i.key === capsuleActiveItem.key);
    if (idx === -1) return;
    const nextIdx = (idx + direction + followedItems.length) % followedItems.length;
    setInspectedPlayer(null);
    setActiveKey(followedItems[nextIdx].key);
  };

  const activeClubArticles = useMemo(() => {
    void newsCatalogVersion;
    if (activeItem?.kind !== "club") return [];
    return getClubNewsArticles(activeItem.club);
  }, [activeItem, newsCatalogVersion]);

  const activePlayerArticles = useMemo(() => {
    void newsCatalogVersion;
    if (activeItem?.kind !== "player") return [];
    return getPlayerNewsArticles(activeItem.player);
  }, [activeItem, newsCatalogVersion]);

  const fixtureContextClub = useMemo(() => {
    if (!activeItem) return null;
    if (activeItem.kind === "club") return activeItem.club;
    return {
      id: activeItem.player.clubId || `club-${activeItem.player.clubName}`,
      name: activeItem.player.clubName || "First Team",
      league: activeItem.player.league || "League",
    };
  }, [activeItem]);

  // Keep FollowingHubView synchronized with Match Store, Offline Club Store, LiveSync SSE, and website news catalog
  useEffect(() => {
    const unsubMatches = subscribeOfflineMatches(() => setMatchStoreVersion((v) => v + 1));
    const unsubClubs = subscribeOfflineClubs(() => setClubStoreVersion((v) => v + 1));
    const unsubNews = subscribeWebsiteSync((detail) => {
      if (detail?.type === "catalog_synced" || detail?.type === "latest_synced" || detail?.type === "deleted_ids") {
        setNewsCatalogVersion((v) => v + 1);
      }
    });
    return () => {
      unsubMatches();
      unsubClubs();
      unsubNews();
    };
  }, []);

  useEffect(() => {
    setAgentMatchBundle(null);
    if (!fixtureContextClub) {
      return;
    }
    let active = true;
    const controller = new AbortController();
    const cachedClub = getOfflineClubProfile(fixtureContextClub.id, fixtureContextClub.name);
    const enrichedClub = {
      ...fixtureContextClub,
      externalId: fixtureContextClub.externalId || cachedClub?.externalId || "",
    };
    fetchClubMatchesFromAgent(enrichedClub, controller.signal).then((bundle) => {
      if (active && bundle) setAgentMatchBundle(bundle);
    });
    void fetchAndCacheClubProfile(enrichedClub, controller.signal);

    const unsubLive = subscribeLiveSyncEvents((payload) => {
      const ids = Array.isArray(payload?.affectedClubIds) ? payload.affectedClubIds : [];
      const names = Array.isArray(payload?.affectedClubNames) ? payload.affectedClubNames : [];
      const normName = (enrichedClub.name || "").toLowerCase().trim();
      const hitsClub =
        (enrichedClub.id && ids.includes(enrichedClub.id)) ||
        (normName &&
          names.some((n) => {
            const ln = String(n || "").toLowerCase().trim();
            return ln && (ln.includes(normName) || normName.includes(ln));
          }));

      if (hitsClub) {
        void fetchClubMatchesFromAgent(enrichedClub, controller.signal).then((bundle) => {
          if (active && bundle) setAgentMatchBundle(bundle);
        });
        if (payload?.statsChanged) {
          void fetchAndCacheClubProfile(enrichedClub, controller.signal, true);
        }
      }
    });

    const livePoll = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void fetchClubMatchesFromAgent(enrichedClub, controller.signal).then((bundle) => {
        if (active && bundle) setAgentMatchBundle(bundle);
      });
    }, 10000);

    return () => {
      active = false;
      clearInterval(livePoll);
      controller.abort();
      unsubLive();
    };
  }, [fixtureContextClub]);

  const offlineContextClub = useMemo(() => {
    void clubStoreVersion;
    if (!fixtureContextClub) return null;
    return getOfflineClubProfile(fixtureContextClub.id, fixtureContextClub.name);
  }, [clubStoreVersion, fixtureContextClub]);

  const clubInfo = useMemo(() => {
    if (!fixtureContextClub) return null;
    void matchStoreVersion;
    const base = getClubMatchesAndStats(fixtureContextClub);
    const enrichedTarget = {
      ...fixtureContextClub,
      externalId: fixtureContextClub.externalId || offlineContextClub?.externalId || "",
      fixtures: offlineContextClub?.fixtures || fixtureContextClub.fixtures,
    };
    const localBundle = getClubMatchesFromMatchStore(enrichedTarget);
    const mergedBundle = mergeClubMatchBundles(localBundle, agentMatchBundle);
    const fixtures = mergedBundle.fixtures;

    const stats =
      offlineContextClub?.played > 0
        ? [
            { label: "League Position", value: `#${offlineContextClub.leaguePosition ?? "—"}` },
            { label: "League Points", value: `${offlineContextClub.points} pts` },
            { label: "Goals / Match", value: offlineContextClub.teamStats?.goalsPerMatch || "—" },
            {
              label: "Conceded / Match",
              value: offlineContextClub.teamStats?.goalsConcededPerMatch || "—",
            },
            { label: "Goal Difference", value: offlineContextClub.teamStats?.goalDiff || "—" },
            {
              label: "Avg Starter Age",
              value: offlineContextClub.teamStats?.averageStarterAge || "—",
            },
          ]
        : base.stats;

    return {
      ...base,
      fixtures,
      lastMatch: mergedBundle.lastMatch,
      nextMatch: mergedBundle.nextMatch,
      stats,
    };
  }, [agentMatchBundle, fixtureContextClub, matchStoreVersion, offlineContextClub]);

  const playerStats = useMemo(() => {
    if (activeItem?.kind !== "player") return null;
    const fallback = getPlayerStatsAndProfile(activeItem.player);
    const p = activeItem.player;
    if (p?.memberType === "staff" || p?.memberType === "coach" || p?.isManager) return fallback;
    const isGK =
      p?.positionGroup === "Goalkeeper" || String(p?.position || "").toUpperCase() === "GK";
    const hasRealStats =
      typeof p?.appearances === "number" ||
      typeof p?.rating === "number" ||
      typeof p?.goals === "number" ||
      typeof p?.assists === "number";
    if (!hasRealStats) return fallback;
    if (isGK) {
      return {
        ...fallback,
        stats: [
          { label: "Appearances", value: String(p?.appearances ?? 0) },
          { label: "Saves", value: String(p?.saves ?? 0) },
          { label: "Clean Sheets", value: String(p?.cleanSheets ?? 0) },
          {
            label: "Avg Rating",
            value: typeof p?.rating === "number" ? p.rating.toFixed(2) : "—",
          },
          {
            label: "Market Value",
            value:
              p?.marketValue && p.marketValue > 0
                ? `€${Math.round(p.marketValue / 1_000_000)}M`
                : "—",
          },
          {
            label: "Cards (Y / R)",
            value: `${p?.yellowCards ?? 0} / ${p?.redCards ?? 0}`,
          },
        ],
      };
    }
    return {
      ...fallback,
      stats: [
        { label: "Appearances", value: String(p?.appearances ?? 0) },
        { label: "Goals", value: String(p?.goals ?? 0) },
        { label: "Assists", value: String(p?.assists ?? 0) },
        {
          label: "Avg Rating",
          value: typeof p?.rating === "number" ? p.rating.toFixed(2) : "—",
        },
        {
          label: "Market Value",
          value:
            p?.marketValue && p.marketValue > 0
              ? `€${Math.round(p.marketValue / 1_000_000)}M`
              : "—",
        },
        {
          label: "Cards (Y / R)",
          value: `${p?.yellowCards ?? 0} / ${p?.redCards ?? 0}`,
        },
      ],
    };
  }, [activeItem]);

  const infoRows = useMemo(() => {
    if (!activeItem) return [];
    return getEntityInfoRows(
      activeItem.kind === "club" ? activeItem.club : activeItem.player,
      activeItem.kind === "player"
    );
  }, [activeItem]);

  const { dragOffset, swipeHandlers } = useHorizontalTabSwipe(
    SECTION_KEYS,
    sectionTab,
    setSectionTab
  );

  // Measure sticky header + linear nav bar height so Fixture month headers trap flush beneath them
  useEffect(() => {
    const hNode = headerRef.current;
    const nNode = navRef.current;
    const measure = () => {
      if (hNode) {
        const hr = hNode.getBoundingClientRect();
        if (hr.height > 0) setHeaderHeight(Math.round(hr.height));
      }
      if (nNode) {
        const nr = nNode.getBoundingClientRect();
        if (nr.height > 0) setNavHeight(Math.round(nr.height));
      }
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      if (hNode) ro.observe(hNode);
      if (nNode) ro.observe(nNode);
      return () => ro.disconnect();
    }
    return undefined;
  }, [followedItems.length, sectionTab]);

  // Detect when the linear section buttons row reaches sticky top position below the header
  useEffect(() => {
    const sentinel = tabsSentinelRef.current;
    if (!sentinel || typeof window === "undefined") return;
    let rafId = 0;
    const measure = () => {
      rafId = 0;
      const rect = sentinel.getBoundingClientRect();
      setTabsPinned((prev) => {
        const next = rect.top <= headerHeight;
        return prev === next ? prev : next;
      });
    };
    const checkPinned = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", checkPinned, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", checkPinned);
    };
  }, [followedItems.length, headerHeight]);

  return (
    <div className="min-h-screen bg-[#121212] text-white" {...swipeHandlers}>
      <div className="relative mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212] pb-24">
        {/* Header (#121212, White Back Arrow, Centered FOLLOWING, Right Edit Button) */}
        <header
          ref={headerRef}
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-white/10 bg-[#121212] px-3.5"
        >
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10"
          >
            <ArrowLeft className="h-6 w-6 stroke-[2.4]" />
          </button>

          <h1 className="font-heading text-[18px] font-black uppercase tracking-wide text-white">
            Following
          </h1>

          <button
            type="button"
            onClick={onEditFollow}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/25 bg-[#1E1E1E] px-2.5 text-[12px] font-bold text-white transition-colors hover:border-[#22c55e] hover:text-[#4ade80]"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit</span>
          </button>
        </header>

        {followedItems.length === 0 ? (
          <div className="mx-4 mt-10 rounded-2xl border border-white/10 bg-[#1E1E1E] p-6 text-center">
            <p className="font-heading text-[16px] font-bold text-white">
              No clubs or players followed yet
            </p>
            <p className="mt-1.5 text-[13px] text-white/65">
              Tap below to select your favorite teams, players, and managers to track their news, fixtures, stats, and transfers.
            </p>
            <button
              type="button"
              onClick={onEditFollow}
              className="mx-auto mt-5 flex h-[40px] w-[168px] items-center justify-center gap-1.5 rounded-full border border-[#1f8a4c]/80 bg-gradient-to-b from-[#115e32] via-[#0b4724] to-[#073319] text-[14px] font-bold text-white shadow-[0_6px_18px_rgba(4,40,18,0.75)]"
            >
              <Plus className="h-4 w-4" />
              <span>Follow Teams</span>
            </button>
          </div>
        ) : (
          <>
            {/* Top Capsule Selector Strip (#1E1E1E box with < circular buttons >) */}
            <div className="px-3 pt-3">
              <div className="flex items-center gap-1 rounded-2xl border border-white/[0.08] bg-[#1E1E1E] px-1.5 py-2">
                <button
                  type="button"
                  aria-label="Previous followed item"
                  onClick={() => stepActiveEntity(-1)}
                  className="flex h-8 w-7 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <ChevronLeft className="h-5 w-5 stroke-[2.5]" />
                </button>

                <div
                  ref={entityStripRef}
                  className="no-scrollbar flex flex-1 items-center justify-start gap-2.5 overflow-x-auto px-1 py-0.5"
                >
                  {followedItems.map((item) => {
                    const isActive = !inspectedPlayer && capsuleActiveItem?.key === item.key;
                    return (
                      <button
                        key={item.key}
                        ref={(el) => {
                          entityBtnRefs.current[item.key] = el;
                        }}
                        type="button"
                        aria-label={item.label}
                        title={item.label}
                        onClick={() => {
                          if (isActive) {
                            if (item.kind === "club") {
                              onOpenClubProfile?.(item.club);
                            } else {
                              onOpenPlayerProfile?.(item.player);
                            }
                            return;
                          }
                          setInspectedPlayer(null);
                          setActiveKey(item.key);
                        }}
                        className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 p-0.5 transition-all ${
                          isActive
                            ? "border-[#22c55e] bg-[#121212] shadow-[0_0_12px_rgba(34,197,94,0.45)]"
                            : "border-white/10 bg-[#121212]/70 opacity-85 hover:border-white/30 hover:opacity-100"
                        }`}
                      >
                        {item.kind === "club" ? (
                          <img
                            src={item.club.logo}
                            alt={item.club.name}
                            className="h-9 w-9 object-contain"
                          />
                        ) : (
                          <CircularPlayerAvatar
                            player={item.player}
                            sizeClass="h-10 w-10"
                            textClass="text-[11px]"
                          />
                        )}

                        {item.isFavorite && (
                          <span
                            aria-label="Favorite club"
                            className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#16a34a] text-white shadow"
                          >
                            <Star className="h-2.5 w-2.5 fill-white" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  aria-label="Next followed item"
                  onClick={() => stepActiveEntity(1)}
                  className="flex h-8 w-7 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <ChevronRight className="h-5 w-5 stroke-[2.5]" />
                </button>
              </div>
            </div>

            {/* Selected Entity Subtitle Strip (tapping opens Club Profile / Player Profile) */}
            {activeItem && (
              <div className="flex items-center justify-between gap-2 px-3.5 pt-2.5 pb-1">
                <div className="flex min-w-0 items-center gap-2">
                  {inspectedPlayer ? (
                    <button
                      type="button"
                      onClick={() => setInspectedPlayer(null)}
                      aria-label="Return to club"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1E1E1E] text-white/85 hover:bg-white/10"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="h-3.5 w-1 shrink-0 rounded-full bg-[#22c55e]" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (activeItem.kind === "club") {
                        onOpenClubProfile?.(activeItem.club);
                      } else {
                        onOpenPlayerProfile?.(activeItem.player);
                      }
                    }}
                    className="flex min-w-0 items-center gap-1.5 text-left hover:opacity-85"
                  >
                    <h2 className="truncate font-heading text-[14.5px] font-extrabold text-white">
                      {activeItem.kind === "club"
                        ? activeItem.club.name
                        : activeItem.player.name}
                    </h2>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#4ade80]" />
                  </button>
                  {activeItem.isFavorite && (
                    <span className="shrink-0 rounded-full bg-[#16a34a]/20 px-2 py-0.5 text-[10px] font-bold text-[#4ade80]">
                      Favorite
                    </span>
                  )}
                </div>
                {inspectedPlayer ? (
                  <button
                    type="button"
                    onClick={() => toggleFollowedPlayerItem(inspectedPlayer)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      followedPlayerIds?.has(inspectedPlayer.id)
                        ? "border border-[#22c55e] bg-[#16a34a]/20 text-[#4ade80]"
                        : "border border-white/15 bg-white text-black"
                    }`}
                  >
                    {followedPlayerIds?.has(inspectedPlayer.id) ? "Following" : "+ Follow"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeItem.kind === "club") {
                        onOpenClubProfile?.(activeItem.club);
                      } else {
                        onOpenPlayerProfile?.(activeItem.player);
                      }
                    }}
                    className="shrink-0 text-[11px] font-medium text-white/60 hover:text-[#4ade80]"
                  >
                    {activeItem.kind === "club"
                      ? activeItem.club.league
                      : activeItem.player.staffRole
                        ? `${activeItem.player.clubName} · ${activeItem.player.staffRole}`
                        : activeItem.player.isManager
                          ? `${activeItem.player.clubName} · Head Coach`
                          : `${activeItem.player.clubName} · ${activeItem.player.position || "Player"}`}
                  </button>
                )}
              </div>
            )}

            <div ref={tabsSentinelRef} aria-hidden="true" className="h-0 w-full" />

            {/* Sticky Linear Section Buttons Row (scrolls up and locks below header at top) */}
            <nav
              ref={navRef}
              style={{ top: headerHeight }}
              className={`sticky z-20 grid grid-cols-6 gap-1.5 border-b border-[#121212] bg-[#121212] px-3 py-2.5 transition-shadow ${
                tabsPinned ? "shadow-[0_6px_18px_rgba(0,0,0,0.45)]" : ""
              }`}
            >
              {SECTION_BUTTONS.map(({ key, label, icon: Icon }) => {
                const isActive = sectionTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSectionTab(key)}
                    data-pill-surface={isActive ? undefined : "true"}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 transition-colors ${
                      isActive
                        ? "border-[#22c55e] bg-[#16a34a] text-white shadow-[0_4px_12px_rgba(22,163,74,0.35)]"
                        : "border-white/[0.08] bg-[#1E1E1E] text-white/85 hover:border-white/25"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="max-w-full truncate text-[10px] font-bold leading-none whitespace-nowrap">
                      {label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Active Section Content (swipe left/right to switch tabs) */}
            {activeItem && (
              <div
                className="mt-0.5 transition-transform duration-150 ease-out"
                style={dragOffset ? { transform: `translateX(${dragOffset}px)` } : undefined}
              >
                {sectionTab === "News" && (() => {
                  const lastMatchSummary = clubInfo?.lastMatch || null;
                  const nextMatchSummary = clubInfo?.nextMatch || null;
                  const lastStatus = lastMatchSummary ? getMatchDisplayStatus(lastMatchSummary) : null;
                  const nextStatus = nextMatchSummary ? getMatchDisplayStatus(nextMatchSummary) : null;
                  return (
                    <div className="bg-[#121212]">
                      {/* 2-Column Match Widget: positioned between Linear Buttons and News Boxes */}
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
                                    <MiniTeamCrest
                                      logo={lastMatchSummary.homeLogo}
                                      name={lastMatchSummary.homeName}
                                    />
                                    <span className="truncate text-[13px] font-semibold text-white/85">
                                      {lastMatchSummary.homeShort || lastMatchSummary.homeName}
                                    </span>
                                  </div>
                                  <span
                                    className={`shrink-0 text-[13px] font-bold tabular-nums ${
                                      lastStatus?.isLive ? "text-[#22c55e]" : "text-white/85"
                                    }`}
                                  >
                                    {lastMatchSummary.homeScore ?? "-"}
                                  </span>
                                </div>

                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <MiniTeamCrest
                                      logo={lastMatchSummary.awayLogo}
                                      name={lastMatchSummary.awayName}
                                    />
                                    <span className="truncate text-[13px] font-semibold text-white">
                                      {lastMatchSummary.awayShort || lastMatchSummary.awayName}
                                    </span>
                                  </div>
                                  <span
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
                            <div className="px-3.5 py-3 text-[11px] text-white/45">
                              No recent match
                            </div>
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
                                    <MiniTeamCrest
                                      logo={nextMatchSummary.homeLogo}
                                      name={nextMatchSummary.homeName}
                                    />
                                    <span className="truncate text-[13px] font-semibold text-white">
                                      {nextMatchSummary.homeShort || nextMatchSummary.homeName}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <MiniTeamCrest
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
                            <div className="px-3.5 py-3 text-[11px] text-white/45">
                              No upcoming fixture
                            </div>
                          )}
                        </div>
                      )}

                      {(activeItem.kind === "club"
                        ? activeClubArticles
                        : activePlayerArticles
                      ).map((article) => (
                        <ArticleRow
                          key={article.id}
                          article={article}
                          isRead={readIds?.has(article.id)}
                          onSelect={onSelectArticle}
                        />
                      ))}
                    </div>
                  );
                })()}

                {sectionTab === "Fixtures" && clubInfo && (
                  <ClubFixturesView
                    club={{
                      ...fixtureContextClub,
                      externalId:
                        fixtureContextClub?.externalId || offlineContextClub?.externalId || "",
                    }}
                    fixtures={clubInfo.fixtures}
                    stickyTop={headerHeight + navHeight}
                    onSelectMatch={onSelectMatch}
                  />
                )}

                {sectionTab === "Stats" && (
                  <div className="grid grid-cols-2 gap-2 px-3 pt-1">
                    {(activeItem.kind === "club"
                      ? clubInfo?.stats || []
                      : playerStats?.stats || []
                    ).map((st) => (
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
                )}

                {sectionTab === "Players" && (
                  <ClubPlayersView
                    roster={clubRoster}
                    club={{
                      ...fixtureContextClub,
                      clubColor:
                        offlineContextClub?.clubColor ||
                        clubRoster[0]?.clubColor ||
                        activeItem?.player?.clubColor ||
                        "#085098",
                    }}
                    loading={loadingRoster}
                    activeSelectedId={activeItem?.kind === "player" ? activeItem.id : null}
                    onSelectMember={(member) => {
                      if (onOpenPlayerProfile) {
                        onOpenPlayerProfile(member);
                      } else {
                        setInspectedPlayer(member);
                        setSectionTab("News");
                      }
                    }}
                  />
                )}

                {sectionTab === "Info" && (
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

                {sectionTab === "Results" && (
                  <ClubResultsView
                    club={{
                      ...fixtureContextClub,
                      externalId:
                        fixtureContextClub?.externalId || offlineContextClub?.externalId || "",
                    }}
                    fixtures={clubInfo?.fixtures || []}
                    stickyTop={headerHeight + navHeight}
                    onSelectMatch={onSelectMatch}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>

      <BottomNav
        activeTab="following"
        favoriteClub={favoriteClub}
        onSelectNews={onSelectNews}
        onSelectStats={onSelectStats}
        onSelectFollowing={() => {}}
        onSelectPlay={onSelectPlay}
        onSelectMatches={onSelectMatches}
      />
    </div>
  );
}
