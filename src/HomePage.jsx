import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { Clock, SearchX } from "lucide-react";
import AppHeader from "@/src/components/football/AppHeader";
import NewsTabs from "@/src/components/football/NewsTabs";
import MatchWidget from "@/src/components/football/MatchWidget";
import VideosSection from "@/src/components/football/VideosSection";
import TrendingSection from "@/src/components/football/TrendingSection";
import ClubNewsSection from "@/src/components/football/ClubNewsSection";
import AppBallLoader from "@/src/components/football/AppBallLoader";
import NetworkRetryCard from "@/src/components/football/NetworkRetryCard";
import ArticleRow from "@/src/components/football/ArticleRow";
import InfiniteScrollLoader from "@/src/components/football/InfiniteScrollLoader";
import BottomNav from "@/src/components/football/BottomNav";
import { Toaster } from "@/src/components/ui/sonner";
import { toast } from "sonner";
import {
  filterArticles,
  getClubNewsArticles,
  matchesCategoryRule,
} from "@/src/data/footballNews";
import { useHorizontalTabSwipe } from "@/src/hooks/useHorizontalTabSwipe";
import { loadFollowState, subscribeFollowState } from "@/src/data/followStorage";
import { shouldDisplayPost, usePostSettings } from "@/src/data/postSettingsStore";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import {
  findOfflinePlayerByName,
  getOfflinePlayerById,
} from "@/src/data/offlinePlayerStore";
import {
  fetchAndCacheHomeVideos,
  getCachedHomeVideos,
  preloadOfflineVideos,
  subscribeOfflineVideos,
} from "@/src/data/offlineVideoStore";
import { fetchAndCacheLeagueStats } from "@/src/data/offlineStatsStore";
import { auth } from "@/src/lib/firebase";
import { checkIsAdminUser, isSuperAdminUser } from "@/src/lib/adminAccess";
import {
  DEFAULT_HOME_CATEGORIES,
  fetchAdminNewsList,
  loadCachedAdminNews,
  subscribeAdminData,
} from "@/src/data/adminStore";
import {
  INITIAL_WEBSITE_CATEGORIES,
  fetchWebsiteArticleDetail,
  fetchWebsiteArticles,
  fetchWebsiteBootstrap,
  fetchWebsiteCategories,
  getAllCachedWebsiteArticles,
  getDeletedArticleIds,
  getWebsiteAuthSession,
  loadCachedWebsiteCategories,
  loadCachedWebsiteFeed,
  subscribeArticleEngagement,
  subscribeWebsiteAuthSession,
  subscribeWebsiteSync,
  syncAllWebsiteArticlesInBackground,
  syncLatestWebsiteNews,
} from "@/src/data/mfnWebsiteApi";
import {
  recordHistoryItem,
  syncSavedVideoToCloud,
  syncUserSessionToFirestore,
} from "@/src/data/userActivityStore";

import {
  getUnreadNotificationCount,
  subscribeNotifications,
} from "@/src/data/notificationStore";
import PhoenixNotificationCard from "@/src/components/football/PhoenixNotificationCard";
import {
  listenForegroundFcmMessages,
  registerAndSyncFcmToken,
  resolveArticleTargetFromPayload,
} from "@/src/lib/fcmMessaging";

const MenuDrawer = lazy(() => import("@/src/components/football/MenuDrawer"));
const SectionFeedPage = lazy(() => import("@/src/components/football/SectionFeedPage"));
const ReaderPage = lazy(() => import("@/src/components/football/ReaderPage"));
const VideosPage = lazy(() => import("@/src/components/football/VideosPage"));
const VideoPlayerPage = lazy(() => import("@/src/components/football/VideoPlayerPage"));
const FollowPage = lazy(() => import("@/src/components/football/FollowPage"));
const PlayerProfilePage = lazy(() => import("@/src/components/football/PlayerProfilePage"));
const ClubProfilePage = lazy(() => import("@/src/components/football/ClubProfilePage"));
const MatchesPage = lazy(() => import("@/src/components/football/MatchesPage"));
const MatchCenterPage = lazy(() => import("@/src/components/football/MatchCenterPage"));
const StatsPage = lazy(() => import("@/src/components/football/StatsPage"));
const AuthPage = lazy(() => import("@/src/components/football/AuthPage"));
const SettingsPage = lazy(() => import("@/src/components/football/SettingsPage"));
const UserProfilePage = lazy(() => import("@/src/components/football/UserProfilePage"));
const AdminPanelPage = lazy(() => import("@/src/components/football/AdminPanelPage"));
const NotificationsPage = lazy(() => import("@/src/components/football/NotificationsPage"));

const SECTION_PAGES = new Set([
  "trending",
  "club",
  "videos",
  "following",
  "matches",
  "stats",
  "profile",
  "settings",
  "notifications",
  "auth",
  "admin",
]);
const PRIMARY_PAGES = new Set(["home", "stats", "matches", "following", "videos"]);
const READ_STORAGE_KEY = "mfn_read_articles_v1";
const SAVED_VIDEOS_STORAGE_KEY = "mfn_saved_videos_v2";
const ADMIN_VIEWING_APP_KEY = "mfn_admin_viewing_app";

function normalizeExternalArticle(item, idx, prefix = "ext") {
  const category = item.category || "Headline";
  const tags =
    Array.isArray(item.tags) && item.tags.length > 0
      ? item.tags
      : category === "Headline"
        ? ["Hot"]
        : [category];
  const section = item.section || (item.featured ? "trending" : "latest");
  const bodyParagraphs = Array.isArray(item.body)
    ? item.body
    : typeof item.body === "string" && item.body.trim()
      ? item.body
          .split(/\n+/)
          .map((p) => p.trim())
          .filter(Boolean)
      : undefined;

  return {
    id: String(item.id || item.newsId || `${prefix}_${idx}`),
    section,
    category,
    league: item.league || "",
    tags,
    title: item.title || "Football Update",
    snippet: item.snippet || "",
    paragraphs: bodyParagraphs,
    image:
      item.image ||
      "https://media.base44.com/images/public/6af8add573a9324f724228da/84441d5d6_generated_image.png",
    source: item.source || "My Football News",
    sourceUrl: item.sourceUrl || "",
    timeAgo: item.timeAgo || "Live",
    publishedAt: item.publishedAt || item.createdAt || null,
    createdAt: item.createdAt || null,
    updatedAt: item.updatedAt || null,
    comments: Number(item.comments) || 0,
    fires: Number(item.fires) || 3,
  };
}

function getInitialPage() {
  if (typeof window === "undefined") return "home";
  const hash = window.location.hash.replace("#", "");
  return SECTION_PAGES.has(hash) ? hash : "home";
}

function loadReadIds() {
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

function loadSavedVideosMap() {
  try {
    const raw = window.localStorage.getItem(SAVED_VIDEOS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default function HomePage() {
  const [homeCategories, setHomeCategories] = useState(() => loadCachedWebsiteCategories());
  const [tab, setTab] = useState(() => {
    const cached = loadCachedWebsiteCategories();
    const firstAll = cached.find((c) => c.matchType === "all") || cached[0];
    return firstAll?.label || "All";
  });
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState(getInitialPage);
  const [readingArticle, setReadingArticle] = useState(null);
  const [homeVideos, setHomeVideos] = useState(() => getCachedHomeVideos());
  const [loadingHomeVideos, setLoadingHomeVideos] = useState(
    () => getCachedHomeVideos().length === 0
  );
  const [activeVideo, setActiveVideo] = useState(null);
  const [videoPlaylist, setVideoPlaylist] = useState([]);
  const [videoReturnPage, setVideoReturnPage] = useState("home");
  const [followReturnPage, setFollowReturnPage] = useState("home");
  const [readIds, setReadIds] = useState(loadReadIds);
  const [savedVideosMap, setSavedVideosMap] = useState(loadSavedVideosMap);
  const [websiteFeeds, setWebsiteFeeds] = useState(() => {
    const initialAll = loadCachedWebsiteFeed("All");
    return {
      All: initialAll,
    };
  });
  const [loadingLatest, setLoadingLatest] = useState(() => loadCachedWebsiteFeed("All").articles.length === 0);
  const [loadingTabMap, setLoadingTabMap] = useState({});
  const [feedErrorMap, setFeedErrorMap] = useState({});
  const [visibleCountMap, setVisibleCountMap] = useState({});
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [followState, setFollowState] = useState(() => loadFollowState());
  const [followFocusKey, setFollowFocusKey] = useState(null);
  const [profilePlayer, setProfilePlayer] = useState(null);
  const [profileReturnArticle, setProfileReturnArticle] = useState(null);
  const [profileClub, setProfileClub] = useState(null);
  const [profileClubReturnArticle, setProfileClubReturnArticle] = useState(null);
  const [centerMatch, setCenterMatch] = useState(null);
  const [profileReturnMatch, setProfileReturnMatch] = useState(null);
  const [fcmBanner, setFcmBanner] = useState(null);
  const [homeResetCount, setHomeResetCount] = useState(0);
  const [authUser, setAuthUser] = useState(
    () => auth.currentUser || getWebsiteAuthSession().user || null
  );
  const [isAdmin, setIsAdmin] = useState(() => isSuperAdminUser(auth.currentUser));
  const [authMode, setAuthMode] = useState("signin");
  const [adminNews, setAdminNews] = useState(() => loadCachedAdminNews());
  const [notifTick, setNotifTick] = useState(0);
  const timerRef = useRef(null);
  const carouselRef = useRef(null);
  const videoPlaylistRef = useRef([]);
  const openedArticlesRef = useRef(new Map());
  const pullTouchRef = useRef(null);
  const activeTabRef = useRef("All");
  const websiteFeedsRef = useRef(websiteFeeds);
  const homeScrollRef = useRef(0);
  const restoreHomeScrollRef = useRef(false);
  const tabScrollMapRef = useRef({
    home: 0,
    stats: 0,
    matches: 0,
    following: 0,
    videos: 0,
  });
  const [mountedPrimaryPages, setMountedPrimaryPages] = useState(() => {
    const initial = getInitialPage();
    return new Set(["home", ...(PRIMARY_PAGES.has(initial) ? [initial] : [])]);
  });

  useEffect(() => {
    activeTabRef.current = tab;
  }, [tab]);

  useEffect(() => {
    websiteFeedsRef.current = websiteFeeds;
  }, [websiteFeeds]);

  const activeCategories = useMemo(() => {
    const source = homeCategories?.length ? homeCategories : INITIAL_WEBSITE_CATEGORIES;
    const list = [...source]
      .filter((c) => c && c.active !== false && String(c.label || c.name || "").trim())
      .map((c, idx) => ({
        ...c,
        label: String(c.label || c.name).trim(),
        order: Number.isFinite(Number(c.order)) ? Number(c.order) : idx,
      }))
      .sort((a, b) => a.order - b.order);
    return list.length > 0 ? list : DEFAULT_HOME_CATEGORIES;
  }, [homeCategories]);

  const primaryCategoryObj = useMemo(
    () =>
      activeCategories.find((c) => c.matchType === "all" || c.slug === "all") ||
      activeCategories[0] ||
      DEFAULT_HOME_CATEGORIES[0],
    [activeCategories]
  );

  const primaryCategoryLabel = primaryCategoryObj?.label || "All";

  const activeCategoryObj = useMemo(
    () => activeCategories.find((c) => c.label === tab) || primaryCategoryObj,
    [activeCategories, primaryCategoryObj, tab]
  );

  const isPrimaryHomeTab =
    !activeCategoryObj || activeCategoryObj.matchType === "all" || activeCategoryObj.slug === "all";

  const tabSequence = useMemo(
    () => activeCategories.map((c) => c.label),
    [activeCategories]
  );

  useEffect(() => {
    if (!activeCategories.some((c) => c.label === tab)) {
      setTab(primaryCategoryLabel);
    }
  }, [activeCategories, primaryCategoryLabel, tab]);

  useEffect(() => {
    let active = true;
    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (!active) return;
      const webUser = getWebsiteAuthSession().user;
      setAuthUser(currentUser || webUser || null);
      if (!currentUser) {
        setIsAdmin(false);
        try {
          window.sessionStorage.removeItem(ADMIN_VIEWING_APP_KEY);
        } catch {
          // ignore storage errors
        }
        return;
      }

      syncUserSessionToFirestore(currentUser).catch(() => {});
      // Silently register/sync FCM token only if permission is already granted (no startup popup)
      registerAndSyncFcmToken({ user: currentUser, requestPermission: false }).catch(() => {});
      const authorized = await checkIsAdminUser(currentUser);
      if (!active) return;
      setIsAdmin(authorized);

      if (authorized) {
        let viewingApp = false;
        try {
          viewingApp = window.sessionStorage.getItem(ADMIN_VIEWING_APP_KEY) === "1";
        } catch {
          viewingApp = false;
        }
        if (!viewingApp) {
          setReadingArticle(null);
          setActiveVideo(null);
          setMenuOpen(false);
          setActivePage("admin");
          window.history.replaceState({ page: "admin" }, "", "#admin");
        }
      }
    });
    const unsubWebAuth = subscribeWebsiteAuthSession((session) => {
      if (!active) return;
      setAuthUser(auth.currentUser || session?.user || null);
    });
    const unsubFollow = subscribeFollowState((next) => setFollowState(next));
    const unsubNotif = subscribeNotifications(() => setNotifTick((t) => t + 1));
    let unsubFcm = () => {};
    let fcmDismissTimer = null;
    listenForegroundFcmMessages((payload) => {
      if (!active) return;
      setFcmBanner(payload);
      if (fcmDismissTimer) clearTimeout(fcmDismissTimer);
      fcmDismissTimer = window.setTimeout(() => {
        if (active) setFcmBanner(null);
      }, 12000);
    })
      .then((fn) => {
        if (active && typeof fn === "function") unsubFcm = fn;
        else if (typeof fn === "function") fn();
      })
      .catch(() => {});
    return () => {
      active = false;
      if (fcmDismissTimer) clearTimeout(fcmDismissTimer);
      unsubAuth();
      unsubWebAuth();
      unsubFollow();
      unsubNotif();
      unsubFcm();
    };
  }, []);

  const syncWebsiteFeedSlice = useCallback(
    async (categoryLabel, { offset = 0, bustCache = false, silent = false } = {}) => {
      const catKey =
        !categoryLabel || categoryLabel.toLowerCase() === "all" ? "All" : categoryLabel;
      if (catKey === "All") {
        if (offset > 0 || !silent) setLoadingLatest(true);
      } else if (offset > 0 || !silent) {
        setLoadingTabMap((prev) => ({ ...prev, [catKey]: true }));
      }
      try {
        const res = await fetchWebsiteArticles({
          category: catKey,
          limit: 24,
          offset,
          bustCache,
          summary: false,
        });
        setFeedErrorMap((prev) => (prev[catKey] ? { ...prev, [catKey]: false } : prev));
        setWebsiteFeeds((prev) => {
          const current = prev[catKey] || { articles: [], totalCount: 0, hasMore: true };
          let nextArticles = res.articles;
          if (offset > 0) {
            const seen = new Set(current.articles.map((a) => a.id));
            nextArticles = [...current.articles];
            for (const item of res.articles) {
              if (!seen.has(item.id)) {
                seen.add(item.id);
                nextArticles.push(item);
              }
            }
          }
          return {
            ...prev,
            [catKey]: {
              articles: nextArticles,
              totalCount: res.totalCount,
              hasMore: res.hasMore,
              updatedAt: Date.now(),
            },
          };
        });
        return res;
      } catch {
        const cached = loadCachedWebsiteFeed(catKey);
        if (offset === 0 && (!cached?.articles || cached.articles.length === 0)) {
          setFeedErrorMap((prev) => ({ ...prev, [catKey]: true }));
        }
        return null;
      } finally {
        if (catKey === "All") {
          setLoadingLatest(false);
        } else {
          setLoadingTabMap((prev) => ({ ...prev, [catKey]: false }));
        }
      }
    },
    []
  );

  const refreshWebsiteAll = useCallback(
    async (bustCache = true) => {
      const latest = await syncLatestWebsiteNews({ bustCache });
      if (latest?.categories?.length) {
        setHomeCategories(latest.categories);
      }
      const allSlice = loadCachedWebsiteFeed("All");
      const currentTab = activeTabRef.current;
      setWebsiteFeeds((prev) => {
        const next = { ...prev, All: allSlice };
        if (currentTab && currentTab.toLowerCase() !== "all") {
          next[currentTab] = loadCachedWebsiteFeed(currentTab);
        }
        return next;
      });
      if (currentTab && currentTab.toLowerCase() !== "all") {
        const slice = loadCachedWebsiteFeed(currentTab);
        if (!slice.articles.length) {
          await syncWebsiteFeedSlice(currentTab, { offset: 0, bustCache, silent: true });
        }
      }
    },
    [syncWebsiteFeedSlice]
  );

  // Bootstrap & gentle background updates via in-process host bridge / local cache
  useEffect(() => {
    let active = true;
    let lastResumeRefreshAt = Date.now();
    const RESUME_COOLDOWN_MS = 2 * 60_000;
    const POLL_INTERVAL_MS = 5 * 60_000;

    const initialLoad = async () => {
      const cachedAll = loadCachedWebsiteFeed("All");
      if (cachedAll.articles.length === 0) setLoadingLatest(true);

      const [bootRes, curatedRes] = await Promise.allSettled([
        fetchWebsiteBootstrap(false),
        fetchAdminNewsList().catch(() => loadCachedAdminNews()),
        syncWebsiteFeedSlice("All", {
          offset: 0,
          bustCache: false,
          silent: cachedAll.articles.length > 0,
        }),
      ]);
      if (!active) return;

      const bootCats =
        bootRes.status === "fulfilled" && Array.isArray(bootRes.value?.categories)
          ? bootRes.value.categories
          : null;
      if (bootCats && bootCats.length > 0) {
        const normalizedCats = loadCachedWebsiteCategories();
        if (Array.isArray(normalizedCats) && normalizedCats.length > 0) {
          setHomeCategories(normalizedCats);
        }
      } else {
        const fallbackCats = await fetchWebsiteCategories(false).catch(() => []);
        if (active && Array.isArray(fallbackCats) && fallbackCats.length > 0) {
          setHomeCategories(fallbackCats);
        }
      }

      if (curatedRes.status === "fulfilled" && Array.isArray(curatedRes.value)) {
        setAdminNews(curatedRes.value);
      }
    };

    void initialLoad();

    const handleResume = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastResumeRefreshAt < RESUME_COOLDOWN_MS) return;
      lastResumeRefreshAt = Date.now();
      void refreshWebsiteAll(false);
    };
    const handleOnline = () => {
      if (Date.now() - lastResumeRefreshAt < 30_000) return;
      lastResumeRefreshAt = Date.now();
      void refreshWebsiteAll(false);
    };

    // Gentle 5-minute check via shared cache proxy (no cache-busting, zero polling storm)
    const autoNewsPoll = setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncLatestWebsiteNews({ bustCache: false });
      }
    }, POLL_INTERVAL_MS);

    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("online", handleOnline);

    const unsubWebSync = subscribeWebsiteSync((detail) => {
      if (!active) return;
      if (detail?.type === "categories" && Array.isArray(detail.categories)) {
        setHomeCategories(detail.categories);
      }
      if (detail?.type === "catalog_synced" || detail?.type === "latest_synced") {
        const cats = loadCachedWebsiteCategories();
        if (Array.isArray(cats) && cats.length > 0) setHomeCategories(cats);
        const allSlice = loadCachedWebsiteFeed("All");
        setWebsiteFeeds((prev) => {
          const next = { ...prev, All: allSlice };
          for (const cat of cats) {
            if (!cat?.name || cat.slug === "all") continue;
            next[cat.name] = loadCachedWebsiteFeed(cat.name);
          }
          return next;
        });
      }
      if (detail?.type === "deleted_ids") {
        const deleted = getDeletedArticleIds();
        setWebsiteFeeds((prev) => {
          const next = {};
          for (const [k, v] of Object.entries(prev)) {
            next[k] = {
              ...v,
              articles: (v.articles || []).filter((a) => !deleted.has(String(a.id))),
            };
          }
          return next;
        });
      }
    });

    const unsubEngagement = subscribeArticleEngagement((articleId, patch) => {
      if (!active || !articleId) return;
      setWebsiteFeeds((prev) => {
        let changed = false;
        const next = {};
        for (const [k, slice] of Object.entries(prev)) {
          const updatedArticles = (slice.articles || []).map((art) => {
            if (String(art.id) !== String(articleId)) return art;
            changed = true;
            return {
              ...art,
              ...patch,
              comments: patch.commentCount !== undefined ? patch.commentCount : art.comments,
            };
          });
          next[k] = { ...slice, articles: updatedArticles };
        }
        return changed ? next : prev;
      });
      setReadingArticle((prev) =>
        prev && String(prev.id) === String(articleId)
          ? {
              ...prev,
              ...patch,
              comments: patch.commentCount !== undefined ? patch.commentCount : prev.comments,
            }
          : prev
      );
    });

    const unsubAdmin = subscribeAdminData(() => {
      setAdminNews(loadCachedAdminNews());
    });

    // Deep-link support (?article=<idOrSlug> or #read-<idOrSlug>)
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const queryArticleId = urlParams.get("article") || urlParams.get("news");
      const hashMatch = window.location.hash.match(/^#read-(.+)$/);
      const targetId = queryArticleId || (hashMatch ? decodeURIComponent(hashMatch[1]) : "");
      if (targetId) {
        void fetchWebsiteArticleDetail(targetId)
          .then(({ deleted, article }) => {
            if (!active) return;
            if (deleted) {
              toast("This article is no longer available.");
              return;
            }
            if (article) {
              openedArticlesRef.current.set(article.id, article);
              setReadingArticle(article);
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore deep-link parse errors
    }

    return () => {
      active = false;
      clearInterval(autoNewsPoll);
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("online", handleOnline);
      unsubWebSync();
      unsubEngagement();
      unsubAdmin();
    };
  }, [refreshWebsiteAll, syncWebsiteFeedSlice]);

  // Instant cache-first fetch whenever user switches to a dynamic category tab
  useEffect(() => {
    if (!tab || tab.toLowerCase() === "all") return;
    const cached = loadCachedWebsiteFeed(tab);
    if (cached.articles.length > 0 && !websiteFeedsRef.current[tab]) {
      setWebsiteFeeds((prev) => (prev[tab] ? prev : { ...prev, [tab]: cached }));
    }
    const existing = websiteFeedsRef.current[tab];
    const isStale = !existing?.updatedAt || Date.now() - existing.updatedAt > 5 * 60_000;
    if (isStale) {
      void syncWebsiteFeedSlice(tab, {
        offset: 0,
        bustCache: false,
        silent: Boolean(existing?.articles?.length || cached.articles.length),
      });
    }
  }, [syncWebsiteFeedSlice, tab]);

  useEffect(() => {
    videoPlaylistRef.current = videoPlaylist;
  }, [videoPlaylist]);

  // Instant cached YouTube videos + deferred background refresh
  useEffect(() => {
    let active = true;

    const applyCached = () => {
      if (!active) return;
      const cached = getCachedHomeVideos();
      if (cached.length > 0) {
        setHomeVideos(cached);
        setLoadingHomeVideos(false);
      }
    };

    applyCached();
    const unsubVideos = subscribeOfflineVideos(applyCached);

    const loadHomeVideos = async () => {
      const cached = getCachedHomeVideos();
      if (cached.length === 0) setLoadingHomeVideos(true);
      const latest = await fetchAndCacheHomeVideos(12).catch(() => []);
      if (active && Array.isArray(latest) && latest.length > 0) {
        setHomeVideos(latest);
      }
      if (active) setLoadingHomeVideos(false);
    };

    void loadHomeVideos();
    const idleTimer = setTimeout(() => {
      if (!active) return;
      // Preload primary navigation page bundles and lightweight caches so tab switches feel instantaneous
      void import("@/src/components/football/StatsPage");
      void import("@/src/components/football/MatchesPage");
      void import("@/src/components/football/FollowPage");
      void import("@/src/components/football/VideosPage");
      void import("@/src/components/football/ReaderPage");
      void import("@/src/components/football/MenuDrawer");
      void import("@/src/components/football/NotificationsPage");
      void fetchAndCacheLeagueStats("EPL", "26/27", false).catch(() => {});
      void preloadOfflineVideos(false).catch(() => {});
    }, 600);
    const poll = setInterval(() => void fetchAndCacheHomeVideos(12), 5 * 60 * 1000);
    return () => {
      active = false;
      clearTimeout(idleTimer);
      clearInterval(poll);
      unsubVideos();
    };
  }, []);

  const savedVideoIds = useMemo(
    () => new Set(Object.keys(savedVideosMap)),
    [savedVideosMap]
  );

  const savedVideosList = useMemo(
    () => Object.values(savedVideosMap),
    [savedVideosMap]
  );

  useEffect(() => {
    const handlePopState = (event) => {
      if (event.state?.videoId) {
        const allVids = [...videoPlaylistRef.current, ...getCachedHomeVideos()];
        const foundVid = allVids.find((v) => v.id === event.state.videoId);
        if (foundVid) {
          setReadingArticle(null);
          setActiveVideo(foundVid);
          if (event.state.videoReturnPage) {
            setVideoReturnPage(event.state.videoReturnPage);
          }
          return;
        }
      }
      setActiveVideo(null);

      if (event.state?.readerId) {
        const found =
          openedArticlesRef.current.get(event.state.readerId) ||
          getAllCachedWebsiteArticles().find((a) => a.id === event.state.readerId);
        if (found) {
          setReadingArticle(found);
          return;
        }
      }
      setReadingArticle(null);
      setCenterMatch(null);
      setProfileReturnMatch(null);
      setProfilePlayer(null);
      setProfileReturnArticle(null);
      setProfileClub(null);
      setProfileClubReturnArticle(null);
      const statePage = event.state?.page;
      const hashPage = window.location.hash.replace("#", "");
      const nextPage = statePage || hashPage;
      const resolvedPage = SECTION_PAGES.has(nextPage) ? nextPage : "home";
      if (resolvedPage === "home") {
        restoreHomeScrollRef.current = true;
      }
      setActivePage(resolvedPage);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const markAsRead = useCallback((articleId) => {
    setReadIds((prev) => {
      if (prev.has(articleId)) return prev;
      const next = new Set(prev);
      next.add(articleId);
      try {
        window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const toggleSaveVideo = useCallback(
    (videoOrId) => {
      const id = typeof videoOrId === "string" ? videoOrId : videoOrId?.id;
      if (!id) return;
      const alreadySaved = Boolean(savedVideosMap[id]);
      const next = { ...savedVideosMap };
      if (alreadySaved) {
        delete next[id];
        toast("Removed from saved");
      } else if (typeof videoOrId === "object") {
        next[id] = videoOrId;
        toast("Saved video");
      }
      setSavedVideosMap(next);
      try {
        window.localStorage.setItem(SAVED_VIDEOS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (typeof videoOrId === "object") {
        syncSavedVideoToCloud(videoOrId, !alreadySaved, authUser?.uid || null);
      }
    },
    [authUser?.uid, savedVideosMap]
  );

  const isShowingHomeView =
    activePage === "home" &&
    !readingArticle &&
    !activeVideo &&
    !centerMatch &&
    !profilePlayer &&
    !profileClub;

  const savePrimaryScroll = useCallback(() => {
    if (
      PRIMARY_PAGES.has(activePage) &&
      !readingArticle &&
      !activeVideo &&
      !centerMatch &&
      !profilePlayer &&
      !profileClub
    ) {
      const y = window.scrollY || 0;
      tabScrollMapRef.current[activePage] = y;
      if (activePage === "home") {
        homeScrollRef.current = y;
      }
    }
  }, [activePage, activeVideo, centerMatch, profileClub, profilePlayer, readingArticle]);

  const markPrimaryMounted = useCallback((page) => {
    if (!PRIMARY_PAGES.has(page)) return;
    setMountedPrimaryPages((prev) => {
      if (prev.has(page)) return prev;
      const next = new Set(prev);
      next.add(page);
      return next;
    });
  }, []);

  useEffect(() => {
    if (PRIMARY_PAGES.has(activePage)) {
      markPrimaryMounted(activePage);
    }
  }, [activePage, markPrimaryMounted]);

  const prevVisiblePrimaryRef = useRef(null);
  const currentVisiblePrimary =
    PRIMARY_PAGES.has(activePage) &&
    !readingArticle &&
    !activeVideo &&
    !centerMatch &&
    !profilePlayer &&
    !profileClub
      ? activePage
      : null;

  useEffect(() => {
    const prev = prevVisiblePrimaryRef.current;
    prevVisiblePrimaryRef.current = currentVisiblePrimary;
    if (currentVisiblePrimary && prev !== currentVisiblePrimary) {
      const targetY =
        currentVisiblePrimary === "home"
          ? restoreHomeScrollRef.current
            ? homeScrollRef.current || 0
            : tabScrollMapRef.current.home || 0
          : tabScrollMapRef.current[currentVisiblePrimary] || 0;
      if (currentVisiblePrimary === "home" && restoreHomeScrollRef.current) {
        restoreHomeScrollRef.current = false;
      }
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: "auto" });
      });
    }
  }, [currentVisiblePrimary]);

  const openSectionPage = useCallback((section) => {
    savePrimaryScroll();
    setReadingArticle(null);
    setActiveVideo(null);
    if (PRIMARY_PAGES.has(section)) {
      markPrimaryMounted(section);
    }
    window.history.pushState({ page: section }, "", `#${section}`);
    setActivePage(section);
    if (!PRIMARY_PAGES.has(section)) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [markPrimaryMounted, savePrimaryScroll]);

  const openFollowPage = useCallback(
    (focusKey = null) => {
      savePrimaryScroll();
      const source = activePage === "following" ? followReturnPage : activePage;
      setFollowFocusKey(typeof focusKey === "string" ? focusKey : null);
      setFollowReturnPage(source);
      setReadingArticle(null);
      setActiveVideo(null);
      markPrimaryMounted("following");
      window.history.pushState({ page: "following" }, "", "#following");
      setActivePage("following");
    },
    [activePage, followReturnPage, markPrimaryMounted, savePrimaryScroll]
  );

  const openMatchCenter = useCallback((match) => {
    if (!match) return;
    savePrimaryScroll();
    recordHistoryItem(
      {
        category: "view",
        subType: "match",
        targetId: `match_${match.id}`,
        title: `${match.home?.name || "Home"} vs ${match.away?.name || "Away"}`,
        detail: `${match.leagueName || "Match Center"} · ${match.status || "match"}`,
        image: match.home?.logo || "",
        league: match.leagueName || "Match Center",
      },
      authUser?.uid || null
    );
    setProfilePlayer(null);
    setProfileReturnArticle(null);
    setProfileClub(null);
    setProfileClubReturnArticle(null);
    setReadingArticle(null);
    setActiveVideo(null);
    setProfileReturnMatch(null);
    setCenterMatch(match);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [authUser?.uid, savePrimaryScroll]);

  const closeMatchCenter = useCallback(() => {
    restoreHomeScrollRef.current = activePage === "home";
    setCenterMatch(null);
  }, [activePage]);

  const openPlayerProfile = useCallback((player, fromArticle = null, fromMatch = null) => {
    if (!player) return;
    recordHistoryItem(
      {
        category: "view",
        subType: "player",
        targetId: `player_${player.id}`,
        title: player.name || player.shortName || "Player Profile",
        detail: `${player.clubName || ""} · ${player.position || "Player"}`,
        image: player.photoUrl || "",
        league: player.league || "Player Profile",
      },
      authUser?.uid || null
    );
    setProfileReturnArticle(fromArticle);
    setProfileReturnMatch(fromMatch);
    setCenterMatch(null);
    setReadingArticle(null);
    setActiveVideo(null);
    setProfilePlayer(player);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [authUser?.uid]);

  const closePlayerProfile = useCallback(() => {
    setProfilePlayer(null);
    if (profileReturnArticle) {
      setReadingArticle(profileReturnArticle);
      setProfileReturnArticle(null);
    } else if (profileReturnMatch) {
      setCenterMatch(profileReturnMatch);
      setProfileReturnMatch(null);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [profileReturnArticle, profileReturnMatch]);

  const openClubProfile = useCallback((club, fromArticle = null, fromMatch = null) => {
    if (!club) return;
    recordHistoryItem(
      {
        category: "view",
        subType: "club",
        targetId: `club_${club.id}`,
        title: club.name || "Club Profile",
        detail: `${club.league || "Football Club"}`,
        image: club.logo || "",
        league: club.league || "Club Profile",
      },
      authUser?.uid || null
    );
    setProfilePlayer(null);
    setProfileReturnArticle(null);
    setProfileClubReturnArticle(fromArticle);
    setProfileReturnMatch(fromMatch);
    setCenterMatch(null);
    setReadingArticle(null);
    setActiveVideo(null);
    setProfileClub(club);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [authUser?.uid]);

  const closeClubProfile = useCallback(() => {
    setProfileClub(null);
    if (profileClubReturnArticle) {
      setReadingArticle(profileClubReturnArticle);
      setProfileClubReturnArticle(null);
    } else if (profileReturnMatch) {
      setCenterMatch(profileReturnMatch);
      setProfileReturnMatch(null);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [profileClubReturnArticle, profileReturnMatch]);

  const closeFollowPage = useCallback(() => {
    const returnPage =
      followReturnPage && followReturnPage !== "following" ? followReturnPage : "home";
    setFollowFocusKey(null);
    setProfilePlayer(null);
    setProfileReturnArticle(null);
    setProfileClub(null);
    setProfileClubReturnArticle(null);
    setActivePage(returnPage);
    const targetHash = returnPage === "home" ? "" : `#${returnPage}`;
    window.history.replaceState(
      { page: returnPage },
      "",
      targetHash || window.location.pathname + window.location.search
    );
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [followReturnPage]);

  const openReader = useCallback(
    (article) => {
      savePrimaryScroll();
      markAsRead(article.id);
      recordHistoryItem(
        {
          category: "view",
          subType: "article",
          targetId: `article_${article.id}`,
          title: article.title,
          detail: article.snippet || "",
          image: article.image || "",
          league: article.source || article.club || "News",
          payload: article,
        },
        authUser?.uid || null
      );
      openedArticlesRef.current.set(article.id, article);
      setActiveVideo(null);
      setReadingArticle(article);
      window.history.pushState({ page: activePage, readerId: article.id }, "", `#read-${article.id}`);
    },
    [activePage, authUser?.uid, markAsRead, savePrimaryScroll]
  );

  const closeReader = useCallback(() => {
    restoreHomeScrollRef.current = activePage === "home";
    setReadingArticle(null);
    const targetHash = activePage === "home" ? "" : `#${activePage}`;
    window.history.replaceState(
      { page: activePage },
      "",
      targetHash || window.location.pathname + window.location.search
    );
  }, [activePage]);

  const openVideoPlayer = useCallback(
    (video, playlist = [], source = "home") => {
      recordHistoryItem(
        {
          category: "video",
          subType: "video",
          targetId: `video_${video.id}`,
          title: video.title,
          detail: `${video.channel || "Highlights"}${video.views ? ` · ${video.views}` : ""}`,
          image: video.image || "",
          league: video.league || "Videos",
          payload: video,
        },
        authUser?.uid || null
      );
      const baseList = Array.isArray(playlist) && playlist.length > 0 ? playlist : [video];
      const mergedQueue =
        baseList.length > 1
          ? baseList
          : [
              video,
              ...(getCachedHomeVideos() || []).filter((item) => item?.id && item.id !== video.id),
            ];
      setReadingArticle(null);
      setVideoPlaylist(mergedQueue);
      setVideoReturnPage(source);
      setActiveVideo(video);
      window.history.pushState(
        { page: source, videoId: video.id, videoReturnPage: source },
        "",
        `#watch-${video.id}`
      );
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [authUser?.uid]
  );

  const closeVideoPlayer = useCallback(() => {
    setActiveVideo(null);
    const returnPage = videoReturnPage === "videos" ? "videos" : "home";
    setActivePage(returnPage);
    const targetHash = returnPage === "home" ? "" : `#${returnPage}`;
    window.history.replaceState(
      { page: returnPage },
      "",
      targetHash || window.location.pathname + window.location.search
    );
  }, [videoReturnPage]);

  const goHome = useCallback((resetFilters = false) => {
    savePrimaryScroll();
    setReadingArticle(null);
    setCenterMatch(null);
    setProfileReturnMatch(null);
    setProfilePlayer(null);
    setProfileReturnArticle(null);
    setProfileClub(null);
    setProfileClubReturnArticle(null);
    setActiveVideo(null);
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    markPrimaryMounted("home");
    setActivePage("home");
    setMenuOpen(false);
    if (resetFilters) {
      tabScrollMapRef.current.home = 0;
      homeScrollRef.current = 0;
      setTab(primaryCategoryLabel);
      setQuery("");
      setHomeResetCount((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [markPrimaryMounted, primaryCategoryLabel, savePrimaryScroll]);

  const handleTabChange = useCallback((nextTab) => {
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const activeTabIndex = useMemo(() => {
    const idx = tabSequence.indexOf(tab);
    return idx === -1 ? 0 : idx;
  }, [tab, tabSequence]);

  const { dragOffset, isDragging, isSettling, dragProgress, swipeHandlers } =
    useHorizontalTabSwipe(tabSequence, tab, handleTabChange, carouselRef);
  const isSwipeActive = isDragging || isSettling;

  const allFeedSlice = websiteFeeds.All || { articles: [], totalCount: 0, hasMore: true };
  const allLoadedCount = (allFeedSlice.articles || []).length;
  const allTotalCount = Number(allFeedSlice.totalCount) || 0;
  const latestHasMore =
    Boolean(allFeedSlice.hasMore) && (allTotalCount <= 0 || allLoadedCount < allTotalCount);
  const activeTabFeedSlice = websiteFeeds[tab] || loadCachedWebsiteFeed(tab);
  const loadingTab = Boolean(loadingTabMap[tab]);
  const tabLoadedCount = (activeTabFeedSlice?.articles || []).length;
  const tabTotalCount = Number(activeTabFeedSlice?.totalCount) || 0;
  const tabHasMore =
    Boolean(activeTabFeedSlice?.hasMore) && (tabTotalCount <= 0 || tabLoadedCount < tabTotalCount);

  const handleLoadMoreLatest = useCallback(() => {
    const currentVisible = visibleCountMap.All || 24;
    const totalLocal = (allFeedSlice.articles || []).length;
    if (totalLocal > currentVisible) {
      setVisibleCountMap((prev) => ({ ...prev, All: (prev.All || 24) + 16 }));
      if (totalLocal - (currentVisible + 16) <= 12 && allFeedSlice.hasMore && !loadingLatest) {
        void syncWebsiteFeedSlice("All", { offset: totalLocal, bustCache: false, silent: true });
      }
      return;
    }
    if (loadingLatest || !allFeedSlice.hasMore) return;
    setVisibleCountMap((prev) => ({ ...prev, All: (prev.All || 24) + 16 }));
    void syncWebsiteFeedSlice("All", { offset: totalLocal, bustCache: false, silent: false });
  }, [allFeedSlice.articles, allFeedSlice.hasMore, loadingLatest, syncWebsiteFeedSlice, visibleCountMap.All]);

  const handleLoadMoreTab = useCallback(() => {
    if (isPrimaryHomeTab) return;
    const currentSlice = websiteFeedsRef.current[tab] || loadCachedWebsiteFeed(tab);
    const currentVisible = visibleCountMap[tab] || 24;
    const totalLocal = (currentSlice.articles || []).length;
    if (totalLocal > currentVisible) {
      setVisibleCountMap((prev) => ({ ...prev, [tab]: (prev[tab] || 24) + 16 }));
      if (totalLocal - (currentVisible + 16) <= 12 && currentSlice.hasMore && !loadingTab) {
        void syncWebsiteFeedSlice(tab, { offset: totalLocal, bustCache: false, silent: true });
      }
      return;
    }
    if (loadingTab || !currentSlice.hasMore) return;
    setVisibleCountMap((prev) => ({ ...prev, [tab]: (prev[tab] || 24) + 16 }));
    void syncWebsiteFeedSlice(tab, {
      offset: totalLocal,
      bustCache: false,
      silent: false,
    });
  }, [isPrimaryHomeTab, loadingTab, syncWebsiteFeedSlice, tab, visibleCountMap]);

  const handlePullStart = useCallback((event) => {
    if (event.touches.length !== 1) return;
    if (window.scrollY > 2 || refreshing) {
      pullTouchRef.current = null;
      return;
    }
    const target = event.target;
    if (target?.closest?.(".no-scrollbar, input, textarea, select")) {
      pullTouchRef.current = null;
      return;
    }
    pullTouchRef.current = {
      startY: event.touches[0].clientY,
      startX: event.touches[0].clientX,
      engaged: false,
    };
  }, [refreshing]);

  const handlePullMove = useCallback((event) => {
    const state = pullTouchRef.current;
    if (!state || event.touches.length !== 1 || refreshing) return;
    const dy = event.touches[0].clientY - state.startY;
    const dx = event.touches[0].clientX - state.startX;
    if (window.scrollY > 2 || dy < 0 || Math.abs(dx) > dy * 0.8) {
      if (state.engaged) setPullDistance(0);
      pullTouchRef.current = null;
      return;
    }
    if (dy > 16) {
      state.engaged = true;
      setPullDistance(Math.min(72, (dy - 16) * 0.48));
    }
  }, [refreshing]);

  const handlePullEnd = useCallback(async () => {
    const state = pullTouchRef.current;
    pullTouchRef.current = null;
    if (!state?.engaged) {
      setPullDistance(0);
      return;
    }
    if (pullDistance >= 46 && !refreshing) {
      setRefreshing(true);
      setPullDistance(48);
      try {
        await refreshWebsiteAll(true);
        toast("Feed updated");
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  }, [pullDistance, refreshWebsiteAll, refreshing]);

  const postSettings = usePostSettings();

  const externalArticles = useMemo(() => {
    const deleted = getDeletedArticleIds();
    const curatedPublished = (adminNews || [])
      .filter((n) => !n.status || n.status === "published")
      .map((n, i) => normalizeExternalArticle(n, i, "adm"));
    const webAll = allFeedSlice.articles || [];
    const seen = new Set();
    const merged = [];
    for (const art of [...webAll, ...curatedPublished]) {
      if (art?.id && !seen.has(art.id) && shouldDisplayPost(art, postSettings, deleted)) {
        seen.add(art.id);
        merged.push(art);
      }
    }
    return merged;
  }, [adminNews, allFeedSlice.articles, postSettings]);

  const allArticles = externalArticles;

  const filtered = useMemo(() => filterArticles(allArticles, "Headline", query), [allArticles, query]);
  const trendingArticles = useMemo(() => {
    const marked = filtered.filter((article) => article.isTrending || article.isFeatured || article.section === "trending");
    return marked.length > 0 ? marked : filtered.slice(0, 6);
  }, [filtered]);
  const latestArticles = useMemo(() => {
    const trendingIds = new Set(trendingArticles.slice(0, 6).map((a) => a.id));
    const rest = filtered.filter((article) => !trendingIds.has(article.id));
    return rest.length > 0 ? rest : filtered;
  }, [filtered, trendingArticles]);

  const bySection = useCallback(
    (section) => {
      if (section === "trending") return trendingArticles;
      if (section === "latest") return latestArticles;
      return filtered.filter((article) => article.section === section);
    },
    [filtered, latestArticles, trendingArticles]
  );

  const showClubNewsSection = Boolean(followState.favoriteClub);

  const activeClub = useMemo(() => {
    if (!followState.favoriteClub) return null;
    const fav = followState.favoriteClub;
    return {
      id: fav.id,
      name: `${fav.name} News`,
      short: fav.name.slice(0, 2).toUpperCase(),
      color: "#16a34a",
      logo: fav.logo,
      league: fav.league,
      rawClub: fav,
    };
  }, [followState.favoriteClub]);

  const clubSectionArticles = useMemo(() => {
    if (!showClubNewsSection || !activeClub?.rawClub) return [];
    const base = getClubNewsArticles(activeClub.rawClub);
    if (!query.trim()) return base;
    const q = query.trim().toLowerCase();
    return base.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.snippet || "").toLowerCase().includes(q) ||
        activeClub.name.toLowerCase().includes(q)
    );
  }, [activeClub, allArticles, query, showClubNewsSection]);

  const getArticlesForCategory = useCallback(
    (categoryObj) => {
      if (!categoryObj || categoryObj.matchType === "all" || categoryObj.slug === "all") return [];
      const catLabel = categoryObj.label || categoryObj.name;
      const slice = websiteFeeds[catLabel] || loadCachedWebsiteFeed(catLabel);
      const deleted = getDeletedArticleIds();
      const serverArticles = (slice?.articles || []).filter((a) =>
        shouldDisplayPost(a, postSettings, deleted)
      );
      const source =
        serverArticles.length > 0 || (slice?.updatedAt && slice.articles.length === 0)
          ? serverArticles
          : externalArticles.filter((a) => matchesCategoryRule(a, categoryObj));
      return query.trim() ? filterArticles(source, "Headline", query) : source;
    },
    [externalArticles, postSettings, query, websiteFeeds]
  );

  const activeTabArticles = useMemo(
    () => (isPrimaryHomeTab ? [] : getArticlesForCategory(activeCategoryObj)),
    [activeCategoryObj, getArticlesForCategory, isPrimaryHomeTab]
  );

  const unreadNotifications = useMemo(() => {
    void notifTick;
    void allFeedSlice.updatedAt;
    return getUnreadNotificationCount({
      readArticleIds: readIds,
      followState,
      currentUser: authUser,
    });
  }, [allFeedSlice.updatedAt, authUser, followState, notifTick, readIds]);

  const pageInitialArticles = useMemo(() => {
    if (activePage === "club") {
      return clubSectionArticles.length > 0
        ? clubSectionArticles
        : activeClub?.rawClub
          ? getClubNewsArticles(activeClub.rawClub, 200)
          : [];
    }
    if (activePage === "trending") {
      return trendingArticles;
    }
    return allArticles.filter((article) => article.section === activePage);
  }, [activeClub, activePage, allArticles, clubSectionArticles, trendingArticles]);

  const overlayNode = (() => {
    if (activeVideo) {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <VideoPlayerPage
            video={activeVideo}
            playlist={videoPlaylist}
            onBack={closeVideoPlayer}
            onSelectVideo={(nextVideo) => setActiveVideo(nextVideo)}
            savedVideoIds={savedVideoIds}
            onToggleSaveVideo={toggleSaveVideo}
            onOpenClubProfile={(club) => openClubProfile(club, null)}
            onOpenPlayerProfile={(player) => openPlayerProfile(player, null)}
          />
        </Suspense>
      );
    }

    if (readingArticle) {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <ReaderPage
            article={readingArticle}
            readIds={readIds}
            onBack={closeReader}
            onSelectArticle={openReader}
            onOpenTopic={(topic) => {
              if (topic.type === "player") {
                const offline =
                  getOfflinePlayerById(topic.playerId || topic.id) ||
                  findOfflinePlayerByName(topic.name);
                const targetPlayer = offline ||
                  topic.playerData || {
                    id: topic.playerId || topic.id,
                    name: topic.name,
                    shortName: topic.name,
                    clubName: "Real Madrid",
                    clubColor: topic.bg || "#D4AF37",
                    league: "La Liga",
                    position: "MID",
                    isManager: false,
                    photoUrl: topic.avatar || "",
                  };
                openPlayerProfile(targetPlayer, readingArticle);
                return;
              }
              const cid = topic.clubId || topic.id;
              const matchedClub =
                ALL_FOLLOW_CLUBS.find((c) => c.id === cid) ||
                ALL_FOLLOW_CLUBS.find(
                  (c) => c.name.toLowerCase() === (topic.name || "").toLowerCase()
                ) || {
                  id: cid,
                  name: topic.name,
                  logo: topic.logo || "",
                  league: "League",
                };
              openClubProfile(matchedClub, readingArticle);
            }}
          />
        </Suspense>
      );
    }

    if (centerMatch) {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <MatchCenterPage
            match={centerMatch}
            onBack={closeMatchCenter}
            onOpenClubProfile={(club) => openClubProfile(club, null, centerMatch)}
            onOpenPlayerProfile={(player) => openPlayerProfile(player, null, centerMatch)}
          />
        </Suspense>
      );
    }

    if (profilePlayer) {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <PlayerProfilePage
            player={profilePlayer}
            onBack={closePlayerProfile}
            readIds={readIds}
            onSelectArticle={openReader}
          />
        </Suspense>
      );
    }

    if (profileClub) {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <ClubProfilePage
            club={profileClub}
            onBack={closeClubProfile}
            onOpenPlayerProfile={(player) => openPlayerProfile(player, null)}
            readIds={readIds}
            onSelectArticle={openReader}
            onSelectMatch={openMatchCenter}
          />
        </Suspense>
      );
    }

    if (activePage === "admin" && isAdmin) {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <AdminPanelPage
            user={authUser}
            onExitToApp={() => {
              try {
                window.sessionStorage.setItem(ADMIN_VIEWING_APP_KEY, "1");
              } catch {
                // ignore storage errors
              }
              goHome(false);
            }}
            onLoggedOut={() => {
              try {
                window.sessionStorage.removeItem(ADMIN_VIEWING_APP_KEY);
              } catch {
                // ignore storage errors
              }
              setIsAdmin(false);
              goHome(false);
            }}
          />
        </Suspense>
      );
    }

    if (activePage === "auth") {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <AuthPage
            initialMode={authMode}
            onBack={() => goHome(false)}
            onCompleteAuth={async (signedInUser) => {
              const targetUser = signedInUser || auth.currentUser || getWebsiteAuthSession().user;
              if (targetUser) setAuthUser(targetUser);
              const authorized =
                targetUser && auth.currentUser ? await checkIsAdminUser(targetUser) : false;
              if (authorized) {
                try {
                  window.sessionStorage.removeItem(ADMIN_VIEWING_APP_KEY);
                } catch {
                  // ignore storage errors
                }
                setIsAdmin(true);
                openSectionPage("admin");
                return;
              }
              goHome(false);
            }}
            onOpenUserProfile={() => openSectionPage("profile")}
          />
        </Suspense>
      );
    }

    if (activePage === "settings") {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <SettingsPage
            user={authUser}
            onBack={() => goHome(false)}
            onSelectArticle={openReader}
          />
        </Suspense>
      );
    }

    if (activePage === "profile") {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <UserProfilePage
            user={authUser}
            isAdmin={isAdmin}
            savedVideosList={savedVideosList}
            onToggleSaveVideo={toggleSaveVideo}
            onBack={() => goHome(false)}
            onOpenAuth={(mode = "signin") => {
              setAuthMode(mode);
              openSectionPage("auth");
            }}
            onOpenAdminPanel={() => {
              try {
                window.sessionStorage.removeItem(ADMIN_VIEWING_APP_KEY);
              } catch {
                // ignore storage errors
              }
              openSectionPage("admin");
            }}
            onOpenFollowPage={() => openFollowPage(null)}
            onOpenClubProfile={(club) => openClubProfile(club, null)}
            onOpenPlayerProfile={(player) => openPlayerProfile(player, null)}
            onSelectArticle={openReader}
            onSelectVideo={(video, list) => openVideoPlayer(video, list, "home")}
          />
        </Suspense>
      );
    }

    if (activePage === "notifications") {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <NotificationsPage
            readIds={readIds}
            followState={followState}
            user={authUser}
            onBack={() => goHome(false)}
            onSelectArticle={openReader}
            onSelectMatch={openMatchCenter}
          />
        </Suspense>
      );
    }

    if (SECTION_PAGES.has(activePage) && !PRIMARY_PAGES.has(activePage) && activePage !== "admin") {
      return (
        <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
          <SectionFeedPage
            section={activePage}
            club={activeClub}
            favoriteClub={followState.favoriteClub}
            initialArticles={pageInitialArticles}
            onBack={() => goHome(false)}
            onReturnHome={() => goHome(true)}
            readIds={readIds}
            onSelectArticle={openReader}
            onSelectStats={() => openSectionPage("stats")}
            onSelectFollowing={() => openFollowPage(null)}
            onSelectPlay={() => openSectionPage("videos")}
            onSelectMatches={() => openSectionPage("matches")}
          />
        </Suspense>
      );
    }

    return null;
  })();

  const visiblePrimaryPage = overlayNode ? null : activePage;

  const renderFeedPane = ({ catLabel, isPrimaryPane, paneList, isPaneActive, loadingPane, hasMorePane, onLoadMorePane }) => {
    const catKey = isPrimaryPane ? "All" : catLabel;
    const sectionTitle = isPrimaryPane ? "Latest News" : `${catLabel} News`;
    const visibleCount = visibleCountMap[catKey] || 24;
    const listSource = isPrimaryPane ? bySection("latest") : paneList;
    const listArticles = listSource.slice(0, visibleCount);
    const hasMoreToShow = Boolean(hasMorePane) || listSource.length > visibleCount;
    const isError = Boolean(feedErrorMap[catKey]);

    const videosBlock = isPrimaryPane ? (
      <VideosSection
        videos={homeVideos}
        loading={loadingHomeVideos}
        onSeeAll={() => openSectionPage("videos")}
        onSelectVideo={(video) => openVideoPlayer(video, homeVideos, "home")}
      />
    ) : null;

    if (paneList.length === 0) {
      if (loadingPane) {
        return (
          <>
            {videosBlock}
            <AppBallLoader size="feed" label="Loading...." />
          </>
        );
      }
      if (isError && !query.trim()) {
        return (
          <>
            {videosBlock}
            <NetworkRetryCard
              variant="full"
              message="Could not load latest football news."
              onRetry={() => {
                setFeedErrorMap((prev) => ({ ...prev, [catKey]: false }));
                void syncWebsiteFeedSlice(catKey, { offset: 0, bustCache: true, silent: false });
              }}
            />
          </>
        );
      }
      return (
        <>
          {videosBlock}
          <div
            data-mfn-exact="true"
            className="flex min-h-[240px] flex-col items-center justify-center gap-2 bg-white px-8 py-12 text-center dark:bg-[#1E1E1E]"
          >
            <SearchX className="h-8 w-8 text-[#64748b] dark:text-[#94a3b8]" />
            <p className="text-sm font-semibold text-[#0f172a] dark:text-[#f5f5f5]">
              No stories found
            </p>
            <p className="text-xs text-[#64748b] dark:text-[#94a3b8]">
              Try another category or search for a different club or player.
            </p>
          </div>
        </>
      );
    }

    return (
      <div data-mfn-exact="true" className="w-full bg-white dark:bg-[#1E1E1E]">
        {/* Videos horizontal boxes directly after Match Widget */}
        {videosBlock}

        {/* Trending News section */}
        {isPrimaryPane && (
          <TrendingSection
            articles={bySection("trending")}
            onShowAll={() => openSectionPage("trending")}
            readIds={readIds}
            onSelectArticle={openReader}
          />
        )}

        {/* Favorite Club News section (only when user has chosen a favorite club) */}
        {isPrimaryPane && showClubNewsSection && activeClub && (
          <ClubNewsSection
            articles={clubSectionArticles}
            club={activeClub}
            onShowAll={() => openSectionPage("club")}
            onOpenClub={(c) =>
              openClubProfile(
                c?.rawClub || {
                  id: c.id,
                  name: String(c.name || "").replace(/\s+News$/i, ""),
                  logo: c.logo,
                  league: c.league || "League",
                },
                null
              )
            }
            readIds={readIds}
            onSelectArticle={openReader}
          />
        )}

        {/* Section Header Bar */}
        <div
          className={`flex items-center gap-2 border-b border-[#e2e8f0] bg-[#f8f9fa] px-3.5 py-2.5 dark:border-[#121212] dark:bg-[#1E1E1E] ${
            isPrimaryPane ? "mt-3 border-t" : ""
          }`}
        >
          <Clock className="h-[16px] w-[16px] shrink-0 text-sky-600 dark:text-sky-400" strokeWidth={2.2} />
          <h2 className="text-[16px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
            {sectionTitle}
          </h2>
        </div>

        {/* Stacked News Box Rows */}
        <div>
          {listArticles.map((article, rowIdx) => (
            <ArticleRow
              key={article.id}
              article={article}
              isRead={readIds.has(article.id)}
              eager={rowIdx < 16}
              highPriority={rowIdx < 4}
              onSelect={openReader}
            />
          ))}
        </div>

        {isPaneActive && (
          <InfiniteScrollLoader
            loading={loadingPane}
            onLoadMore={onLoadMorePane}
            hasMore={hasMoreToShow}
            disabled={Boolean(query.trim())}
          />
        )}
      </div>
    );
  };

  return (
    <>
      {overlayNode}

      {/* Keep-alive Home View */}
      <div
        data-mfn-exact="true"
        aria-hidden={visiblePrimaryPage !== "home"}
        className={`${visiblePrimaryPage === "home" ? "block" : "hidden"} min-h-screen bg-[#f1f5f9] text-[#0f172a] dark:bg-[#121212] dark:text-[#f5f5f5]`}
      onTouchStart={(e) => {
        swipeHandlers.onTouchStart(e);
        handlePullStart(e);
      }}
      onTouchMove={(e) => {
        swipeHandlers.onTouchMove(e);
        handlePullMove(e);
      }}
      onTouchEnd={(e) => {
        swipeHandlers.onTouchEnd(e);
        void handlePullEnd();
      }}
      onTouchCancel={(e) => {
        swipeHandlers.onTouchCancel(e);
        setPullDistance(0);
      }}
    >
      <div className="mx-auto w-full max-w-[1280px] pb-24">
        <AppHeader
          query={query}
          onQueryChange={setQuery}
          onOpenMenu={() => setMenuOpen(true)}
          onLogoClick={() => goHome(true)}
          onOpenNotifications={() => openSectionPage("notifications")}
          unreadNotifications={unreadNotifications}
          user={authUser}
          onSelectArticle={openReader}
          onSelectMatch={openMatchCenter}
          onSelectTeam={(t) =>
            openClubProfile(
              { id: t.id, name: t.name, logo: t.logo, league: t.league || "League" },
              null
            )
          }
          resetSignal={homeResetCount}
        />

        <NewsTabs
          active={tab}
          onChange={handleTabChange}
          categories={homeCategories}
          tabSequence={tabSequence}
          dragProgress={dragProgress}
          isDragging={isDragging}
        />

        {(pullDistance > 0 || refreshing) && (
          <div
            className="flex items-center justify-center overflow-hidden bg-[#f8f9fa] font-mono text-[12px] font-semibold text-[#12a644] transition-[height] duration-150 dark:bg-[#121212] dark:text-[#00e676]"
            style={{ height: `${refreshing ? 38 : pullDistance}px` }}
          >
            {refreshing
              ? "Syncing latest news..."
              : pullDistance >= 46
                ? "Release to refresh"
                : "Pull to refresh"}
          </div>
        )}

        {/* Match Widget Strip (no ads underneath on Homepage) */}
        <MatchWidget
          onSelectMatch={openMatchCenter}
          onViewAllMatches={() => openSectionPage("matches")}
        />

        <div ref={carouselRef} data-swipe-carousel="true" className={isSwipeActive ? "overflow-hidden" : ""}>
          {isSwipeActive ? (
            <div
              className="flex items-start will-change-transform"
              style={{
                transform: `translate3d(calc(${-activeTabIndex * 100}% + ${dragOffset}px), 0, 0)`,
                transition: isDragging
                  ? "none"
                  : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {activeCategories.map((cat, idx) => {
                const isPaneActive = idx === activeTabIndex;
                const isAdjacentVisible = Math.abs(idx - activeTabIndex) <= 1;
                const isPrimaryPane = cat.matchType === "all" || cat.slug === "all";
                const paneList = !isAdjacentVisible
                  ? []
                  : isPrimaryPane
                    ? filtered
                    : isPaneActive
                      ? activeTabArticles
                      : getArticlesForCategory(cat);

                return (
                  <div
                    key={cat.categoryId || cat.id || cat.label}
                    className={`w-full shrink-0 ${
                      isAdjacentVisible ? "" : "h-0 overflow-hidden"
                    }`}
                  >
                    {!isAdjacentVisible
                      ? null
                      : renderFeedPane({
                          catLabel: cat.label,
                          isPrimaryPane,
                          paneList,
                          isPaneActive,
                          loadingPane: isPrimaryPane ? loadingLatest : Boolean(loadingTabMap[cat.label]),
                          hasMorePane: (() => {
                            if (isPrimaryPane) return latestHasMore;
                            const catSlice = websiteFeeds[cat.label] || loadCachedWebsiteFeed(cat.label);
                            const loaded = (catSlice.articles || []).length;
                            const total = Number(catSlice.totalCount) || 0;
                            return Boolean(catSlice.hasMore) && (total <= 0 || loaded < total);
                          })(),
                          onLoadMorePane: isPrimaryPane ? handleLoadMoreLatest : handleLoadMoreTab,
                        })}
                  </div>
                );
              })}
            </div>
          ) : (
            renderFeedPane({
              catLabel: tab,
              isPrimaryPane: isPrimaryHomeTab,
              paneList: isPrimaryHomeTab ? filtered : activeTabArticles,
              isPaneActive: true,
              loadingPane: isPrimaryHomeTab ? loadingLatest : loadingTab,
              hasMorePane: isPrimaryHomeTab ? latestHasMore : tabHasMore,
              onLoadMorePane: isPrimaryHomeTab ? handleLoadMoreLatest : handleLoadMoreTab,
            })
          )}
        </div>
      </div>

      <BottomNav
        activeTab="news"
        favoriteClub={followState.favoriteClub}
        onSelectNews={() => goHome(true)}
        onSelectStats={() => openSectionPage("stats")}
        onSelectFollowing={() => openFollowPage(null)}
        onSelectPlay={() => openSectionPage("videos")}
        onSelectMatches={() => openSectionPage("matches")}
      />

      <Suspense fallback={null}>
        <MenuDrawer
          open={menuOpen}
          onOpenChange={setMenuOpen}
          user={authUser}
          isAdmin={isAdmin}
          onOpenAuth={(mode = "signin") => {
            setAuthMode(mode);
            openSectionPage("auth");
          }}
          onOpenProfile={() => openSectionPage("profile")}
          onOpenSettings={() => openSectionPage("settings")}
          onOpenAdminPanel={() => {
            try {
              window.sessionStorage.removeItem(ADMIN_VIEWING_APP_KEY);
            } catch {
              // ignore storage errors
            }
            openSectionPage("admin");
          }}
        />
      </Suspense>
    </div>

      {/* Keep-alive Stats Page */}
      {mountedPrimaryPages.has("stats") && (
        <div
          className={visiblePrimaryPage === "stats" ? "block" : "hidden"}
          aria-hidden={visiblePrimaryPage !== "stats"}
        >
          <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
            <StatsPage
              favoriteClub={followState.favoriteClub}
              onBack={() => goHome(false)}
              onSelectNews={() => goHome(false)}
              onSelectFollowing={() => openFollowPage(null)}
              onSelectPlay={() => openSectionPage("videos")}
              onSelectMatches={() => openSectionPage("matches")}
              onOpenClubProfile={(club) => openClubProfile(club, null)}
              onOpenPlayerProfile={(player) => openPlayerProfile(player, null)}
              onSelectMatch={openMatchCenter}
            />
          </Suspense>
        </div>
      )}

      {/* Keep-alive Matches Page */}
      {mountedPrimaryPages.has("matches") && (
        <div
          className={visiblePrimaryPage === "matches" ? "block" : "hidden"}
          aria-hidden={visiblePrimaryPage !== "matches"}
        >
          <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
            <MatchesPage
              favoriteClub={followState.favoriteClub}
              onBack={() => goHome(false)}
              onSelectNews={() => goHome(false)}
              onSelectStats={() => openSectionPage("stats")}
              onSelectFollowing={() => openFollowPage(null)}
              onSelectPlay={() => openSectionPage("videos")}
              onOpenClubProfile={(club) => openClubProfile(club, null)}
              onOpenFollowSetup={() => openFollowPage(null)}
              onSelectMatch={openMatchCenter}
            />
          </Suspense>
        </div>
      )}

      {/* Keep-alive Follow Page */}
      {mountedPrimaryPages.has("following") && (
        <div
          className={visiblePrimaryPage === "following" ? "block" : "hidden"}
          aria-hidden={visiblePrimaryPage !== "following"}
        >
          <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
            <FollowPage
              onBack={closeFollowPage}
              initialFocusKey={followFocusKey}
              readIds={readIds}
              onOpenPlayerProfile={(player) => openPlayerProfile(player, null)}
              onOpenClubProfile={(club) => openClubProfile(club, null)}
              onSelectArticle={openReader}
              onSelectNews={() => goHome(false)}
              onSelectStats={() => openSectionPage("stats")}
              onSelectPlay={() => openSectionPage("videos")}
              onSelectMatches={() => openSectionPage("matches")}
              onSelectMatch={openMatchCenter}
            />
          </Suspense>
        </div>
      )}

      {/* Keep-alive Videos Page */}
      {mountedPrimaryPages.has("videos") && (
        <div
          className={visiblePrimaryPage === "videos" ? "block" : "hidden"}
          aria-hidden={visiblePrimaryPage !== "videos"}
        >
          <Suspense fallback={<AppBallLoader fullscreen label="Loading...." />}>
            <VideosPage
              favoriteClub={followState.favoriteClub}
              onBack={() => goHome(false)}
              onReturnHome={() => goHome(true)}
              onSelectStats={() => openSectionPage("stats")}
              onSelectFollowing={() => openFollowPage(null)}
              onSelectMatches={() => openSectionPage("matches")}
              onSelectVideo={(video, list) => openVideoPlayer(video, list, "videos")}
              savedVideoIds={savedVideoIds}
              savedVideosList={savedVideosList}
              onToggleSaveVideo={toggleSaveVideo}
            />
          </Suspense>
        </div>
      )}

      {/* Foreground FCM Phoenix-style Push Notification Banner */}
      {fcmBanner && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[90] mx-auto w-full max-w-[460px] px-3 pt-[calc(env(safe-area-inset-top)+10px)]">
          <div className="pointer-events-auto">
            <PhoenixNotificationCard
              floating
              headline={fcmBanner.headline}
              matchTag={fcmBanner.match_tag}
              imageUrl={fcmBanner.image_url}
              articleUrl={fcmBanner.article_url}
              timestampLabel="now"
              onDismiss={() => setFcmBanner(null)}
              onRefresh={() => {
                const latest = getAllCachedWebsiteArticles().find(
                  (a) => a?.id && a.title !== fcmBanner.headline
                );
                if (latest) {
                  setFcmBanner({
                    id: String(latest.id),
                    headline: latest.title,
                    match_tag: latest.category || latest.sourceName || "Breaking News",
                    image_url: latest.image || "",
                    article_url: `?article=${encodeURIComponent(latest.id)}`,
                    articleId: String(latest.id),
                  });
                }
              }}
              onOpen={(payload) => {
                const targetId =
                  fcmBanner.articleId || resolveArticleTargetFromPayload(payload);
                setFcmBanner(null);
                if (!targetId) {
                  openSectionPage("notifications");
                  return;
                }
                const cached = getAllCachedWebsiteArticles().find(
                  (a) => String(a.id) === String(targetId) || String(a.slug) === String(targetId)
                );
                if (cached) {
                  openReader(cached);
                  return;
                }
                void fetchWebsiteArticleDetail(targetId)
                  .then(({ article, deleted }) => {
                    if (deleted) {
                      toast("This article is no longer available.");
                      return;
                    }
                    if (article) openReader(article);
                  })
                  .catch(() => {
                    openSectionPage("notifications");
                  });
              }}
            />
          </div>
        </div>
      )}

      <Toaster />
    </>
  );
}




