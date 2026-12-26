import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";
import {
  loadPostSettings,
  recordBlockedPostId,
  shouldDisplayPost,
} from "@/src/data/postSettingsStore";

export const MFN_WEBSITE_BASE_URL = "";
export const MFN_APP_CLIENT_HEADER = "mfn-native-app";

// Pluggable in-process bridge for when this app is mounted as Screen 2 inside the host site project.
// No external HTTP API requests are sent to any remote news server.
let hostNewsBridge = null;

function getActiveHostBridge() {
  if (hostNewsBridge && typeof hostNewsBridge === "object") return hostNewsBridge;
  if (typeof window !== "undefined" && window.__MFN_HOST_NEWS_BRIDGE__ && typeof window.__MFN_HOST_NEWS_BRIDGE__ === "object") {
    return window.__MFN_HOST_NEWS_BRIDGE__;
  }
  return null;
}

export function registerHostNewsBridge(bridge) {
  hostNewsBridge = bridge && typeof bridge === "object" ? bridge : null;
  if (typeof window !== "undefined") {
    if (hostNewsBridge) {
      window.__MFN_HOST_NEWS_BRIDGE__ = hostNewsBridge;
    } else {
      delete window.__MFN_HOST_NEWS_BRIDGE__;
    }
  }
}

export function clearHostNewsBridge() {
  registerHostNewsBridge(null);
}

const BOOTSTRAP_LS_KEY = "mfn_web_bootstrap_v1";
const CATEGORIES_LS_KEY = "mfn_web_categories_v1";

const FEED_CACHE_PREFIX = "mfn_web_feed_v1:";
const DELETED_IDS_LS_KEY = "mfn_web_deleted_ids_v1";
const VOTER_ID_LS_KEY = "mfn_web_voter_id_v1";
const ARTICLE_REACTION_PREFIX = "mfn_web_reaction_v1:";
const ARTICLE_COMMENTS_PREFIX = "mfn_comments_";
const DEFAULT_FEED_IMAGE =
  "https://media.base44.com/images/public/6af8add573a9324f724228da/84441d5d6_generated_image.png";

const WEBSITE_EVENT = "mfn_website_sync_changed";
const AUTH_SESSION_EVENT = "mfn_website_auth_changed";
const REQUEST_TIMEOUT_MS = 10000;
const MATCH_TIMEOUT_MS = 8500;


// In-memory auth token storage (never persist bearer tokens in localStorage)
let memoryAuthSession = {
  idToken: null,
  refreshToken: null,
  user: null,
};

// In-memory deleted IDs, full live catalog, full article bodies & preloaded images for instant UI speed
let deletedIdsSet = null;
const memoryFeedCache = new Map();
const fullArticleCache = new Map();
const preloadedImageUrls = new Set();
const loadedImageUrls = new Set();
const inflightDetailRequests = new Map();
const queuedHydrationIds = new Set();
let activeHydrations = 0;
const hydrationQueue = [];
const commentListeners = new Set();
let fullCatalogArticles = [];
let fullCatalogTotalCount = 0;
let fullCatalogSyncedAt = 0;
let fullCatalogSyncPromise = null;
let latestSyncPromise = null;

export const INITIAL_WEBSITE_CATEGORIES = [
  { id: "all", categoryId: "all", name: "All", label: "All", slug: "all", count: 0, order: 0, placement: "top", matchType: "all", matchValue: "", active: true, isDefault: true },
  { id: "official", categoryId: "official", name: "Official", label: "Official", slug: "official", count: 0, order: 1, placement: "top", matchType: "tag", matchValue: "Official", active: true, isDefault: true },
  { id: "transfer", categoryId: "transfer", name: "Transfer", label: "Transfer", slug: "transfer", count: 0, order: 2, placement: "top", matchType: "tag", matchValue: "Transfer", active: true, isDefault: true },
  { id: "epl", categoryId: "epl", name: "EPL", label: "EPL", slug: "epl", count: 0, order: 3, placement: "top", matchType: "tag", matchValue: "EPL", active: true, isDefault: true },
  { id: "ucl", categoryId: "ucl", name: "UCL", label: "UCL", slug: "ucl", count: 0, order: 4, placement: "top", matchType: "tag", matchValue: "UCL", active: true, isDefault: true },
  { id: "la-liga", categoryId: "la-liga", name: "La Liga", label: "La Liga", slug: "la-liga", count: 0, order: 5, placement: "top", matchType: "tag", matchValue: "La Liga", active: true, isDefault: true },
  { id: "serie-a", categoryId: "serie-a", name: "Serie A", label: "Serie A", slug: "serie-a", count: 0, order: 6, placement: "top", matchType: "tag", matchValue: "Serie A", active: true, isDefault: true },
  { id: "bundesliga", categoryId: "bundesliga", name: "Bundesliga", label: "Bundesliga", slug: "bundesliga", count: 0, order: 7, placement: "top", matchType: "tag", matchValue: "Bundesliga", active: true, isDefault: true },
  { id: "saudi-pro-league", categoryId: "saudi-pro-league", name: "Saudi Pro League", label: "Saudi Pro League", slug: "saudi-pro-league", count: 0, order: 8, placement: "top", matchType: "tag", matchValue: "Saudi Pro League", active: true, isDefault: true },
  { id: "international", categoryId: "international", name: "International", label: "International", slug: "international", count: 0, order: 9, placement: "top", matchType: "tag", matchValue: "International", active: true, isDefault: true },
  { id: "more", categoryId: "more", name: "More", label: "More", slug: "more", count: 0, order: 10, placement: "top", matchType: "tag", matchValue: "More", active: true, isDefault: true },
];

export function safeHttpUrl(rawUrl, fallback = "") {
  const value = String(rawUrl || "").trim();
  if (!value) return fallback;
  if (value.startsWith("/")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function isSlowNetwork() {
  if (typeof navigator === "undefined") return false;
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return ["slow-2g", "2g", "3g"].includes(String(conn.effectiveType || "").toLowerCase());
}

export function getMediaProxyUrl(rawUrl) {
  const safe = safeHttpUrl(rawUrl, "");
  if (
    !safe ||
    safe.startsWith("/") ||
    safe.includes("/api/img-proxy")
  ) {
    return "";
  }
  return `/api/img-proxy?url=${encodeURIComponent(safe)}`;
}

export function resolveArticleTimestampMs(item) {
  if (!item || typeof item !== "object") return null;
  const parseOne = (val) => {
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      return val > 1e12 ? val : val * 1000;
    }
    if (typeof val === "string" && val.trim()) {
      const ms = Date.parse(val.trim());
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
    return null;
  };
  const nowPlusGrace = Date.now() + 10 * 60_000;
  // Prefer true original publish date (publishedAt / created_at) over re-scrape publishedTimestamp.
  // When multiple explicit dates exist, use the earliest valid one so older imported stories never look brand new.
  const explicitDates = [
    parseOne(item.publishedAt),
    parseOne(item.created_at),
    parseOne(item.createdAt),
  ].filter((n) => n !== null && n <= nowPlusGrace);

  if (explicitDates.length > 0) {
    return Math.min(...explicitDates);
  }

  const fallbackTs = parseOne(item.publishedTimestamp);
  if (fallbackTs !== null && fallbackTs <= nowPlusGrace) {
    return fallbackTs;
  }
  return null;
}

export function formatArticleTimeAgo(article) {
  if (!article) return "";
  const ts = resolveArticleTimestampMs(article);
  if (ts !== null) {
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return "Just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    try {
      return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch {
      return "";
    }
  }
  const raw = String(article.timeAgo || "").trim();
  return raw && !/^(live|recently|saved)$/i.test(raw) ? raw : "";
}

export function optimizeImageUrl(rawUrl, kind = "thumb") {
  const safe = safeHttpUrl(rawUrl, "");
  if (!safe || safe.startsWith("/")) return safe;
  // Preserve animated GIFs untouched
  if (/\.gif(\?|#|$)/i.test(safe)) return safe;
  const slow = isSlowNetwork();
  const targetWidth =
    kind === "hero" ? (slow ? 720 : 1280) : kind === "crest" ? 192 : slow ? 480 : 640;

  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    // Optimize known responsive CDN URLs cleanly without breaking strict signed URLs
    if (host.includes("images.unsplash.com") || host.includes("plus.unsplash.com")) {
      parsed.searchParams.set("w", String(targetWidth));
      parsed.searchParams.set("q", "78");
      parsed.searchParams.set("auto", "format");
      return parsed.toString();
    }
    if (host.includes("res.cloudinary.com") && parsed.pathname.includes("/upload/")) {
      if (!/\/w_\d+/.test(parsed.pathname)) {
        parsed.pathname = parsed.pathname.replace("/upload/", `/upload/w_${targetWidth},q_auto,f_auto/`);
      }
      return parsed.toString();
    }
    if (host.includes("i0.wp.com") || host.includes("i1.wp.com") || host.includes("i2.wp.com")) {
      parsed.searchParams.set("w", String(targetWidth));
      return parsed.toString();
    }
    return safe;
  } catch {
    return safe;
  }
}

function safeReadJson(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function markImageUrlLoaded(url) {
  const clean = String(url || "").trim();
  if (clean) loadedImageUrls.add(clean);
}

export function isImageUrlLoaded(url) {
  const clean = String(url || "").trim();
  return Boolean(clean && loadedImageUrls.has(clean));
}

function extractInlineImageUrls(article) {
  const urls = [];
  const paragraphs = Array.isArray(article?.paragraphs) ? article.paragraphs : [];
  for (const line of paragraphs) {
    const match = String(line || "").trim().match(/^!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)$/i);
    if (match && match[1]) {
      const safe = safeHttpUrl(match[1], "");
      if (safe) urls.push(safe);
    }
  }
  return urls;
}

export function preloadArticleImage(rawUrl, kind = "thumb") {
  if (typeof window === "undefined" || !rawUrl) return;
  const resolved = optimizeImageUrl(rawUrl, kind);
  if (!resolved || preloadedImageUrls.has(resolved)) return;
  preloadedImageUrls.add(resolved);
  try {
    const img = new window.Image();
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.onload = () => {
      loadedImageUrls.add(resolved);
    };
    img.onerror = () => {
      // Allow retry later or fallback via proxy on actual render
      preloadedImageUrls.delete(resolved);
    };
    img.src = resolved;
  } catch {
    preloadedImageUrls.delete(resolved);
  }
}

export function preloadArticleImages(articles = [], maxCount = 16) {
  if (!Array.isArray(articles) || typeof window === "undefined") return;
  const count = Math.min(articles.length, maxCount);
  for (let i = 0; i < count; i++) {
    const art = articles[i];
    if (!art) continue;
    const rawImg = art.image || art.imageUrl || "";
    if (!rawImg) continue;
    const thumbUrl = optimizeImageUrl(rawImg, "thumb");
    preloadArticleImage(rawImg, "thumb");
    // Only warm hero separately when it differs from the thumb URL (avoids duplicate downloads)
    if (i < 3) {
      const heroUrl = optimizeImageUrl(rawImg, "hero");
      if (heroUrl && heroUrl !== thumbUrl) {
        preloadArticleImage(rawImg, "hero");
      }
    }
  }
}

function getArticleBodyWeight(article) {
  if (!article) return 0;
  const arr = Array.isArray(article.paragraphs)
    ? article.paragraphs
    : Array.isArray(article.body)
      ? article.body
      : [];
  if (arr.length === 0) return 0;
  return arr.reduce((sum, p) => sum + String(p || "").trim().length, 0);
}

function hasSubstantialArticleBody(article, subtitle = "") {
  const arr = Array.isArray(article?.paragraphs)
    ? article.paragraphs
    : Array.isArray(article?.body)
      ? article.body
      : [];
  if (arr.length >= 2) return true;
  if (arr.length === 1) {
    const single = String(arr[0] || "").trim();
    const sub = String(subtitle || article?.subtitle || article?.snippet || "").trim();
    if (single.length >= 220 && single !== sub) return true;
  }
  return false;
}

export function mergeWebsiteArticles(existing, incoming) {
  if (!existing) return incoming;
  if (!incoming) return existing;

  const existingWeight = getArticleBodyWeight(existing);
  const incomingWeight = getArticleBodyWeight(incoming);
  const preferExistingBody =
    (existing.hasFullBody && !incoming.hasFullBody) ||
    existingWeight > incomingWeight + 40;

  const body = preferExistingBody ? existing.body || existing.paragraphs : incoming.body || incoming.paragraphs;
  const paragraphs = preferExistingBody
    ? existing.paragraphs || existing.body
    : incoming.paragraphs || incoming.body;
  const keyTakeaways =
    Array.isArray(incoming.keyTakeaways) && incoming.keyTakeaways.length > 0
      ? incoming.keyTakeaways
      : existing.keyTakeaways || [];

  const mergedPublishedAt = existing.publishedAt || incoming.publishedAt || null;
  const mergedCreatedAt = existing.created_at || incoming.created_at || existing.createdAt || incoming.createdAt || null;
  const mergedTs = resolveArticleTimestampMs({
    publishedAt: incoming.publishedAt || mergedPublishedAt,
    created_at: incoming.created_at || mergedCreatedAt,
    publishedTimestamp: incoming.publishedTimestamp ?? existing.publishedTimestamp,
  });

  return {
    ...existing,
    ...incoming,
    publishedAt: incoming.publishedAt || mergedPublishedAt,
    created_at: mergedCreatedAt,
    publishedTimestamp: mergedTs,
    body,
    paragraphs,
    keyTakeaways,
    imageCaption: incoming.imageCaption || existing.imageCaption || "",
    hasFullBody: Boolean(existing.hasFullBody || incoming.hasFullBody),
    commentCount:
      typeof incoming.commentCount === "number"
        ? Math.max(0, incoming.commentCount)
        : existing.commentCount || 0,
    comments:
      typeof incoming.commentCount === "number"
        ? Math.max(0, incoming.commentCount)
        : existing.comments || 0,
    reactions: incoming.reactions || existing.reactions,
    userReaction: incoming.userReaction ?? existing.userReaction ?? null,
  };
}

function storeInFullArticleCache(article) {
  if (!article || !article.id) return null;
  const id = String(article.id);
  const prev = fullArticleCache.get(id) || (article.urlSlug ? fullArticleCache.get(String(article.urlSlug)) : null);
  const merged = mergeWebsiteArticles(prev, article);
  fullArticleCache.set(id, merged);
  if (merged.urlSlug) {
    fullArticleCache.set(String(merged.urlSlug), merged);
  }
  return merged;
}

export function getCachedFullWebsiteArticle(idOrSlug) {
  const key = String(idOrSlug || "").trim();
  if (!key) return null;

  let best = fullArticleCache.get(key) || null;
  if (best?.hasFullBody) return best;

  const fromCatalog = fullCatalogArticles.find(
    (a) => String(a.id) === key || (a.urlSlug && String(a.urlSlug) === key)
  );
  if (fromCatalog) {
    best = mergeWebsiteArticles(best, fromCatalog);
  }

  for (const slice of memoryFeedCache.values()) {
    const match = (slice?.articles || []).find(
      (a) => String(a.id) === key || (a.urlSlug && String(a.urlSlug) === key)
    );
    if (match) {
      best = mergeWebsiteArticles(best, match);
    }
  }

  if (best) {
    storeInFullArticleCache(best);
  }
  return best;
}

function compactArticleForStorage(art) {
  if (!art) return art;
  return {
    ...art,
    // Keep body/paragraphs intact for persisted cache so reopen is instant
    rawComments: [],
  };
}

function stripBodyForQuotaFallback(art) {
  if (!art) return art;
  return {
    ...art,
    body: [],
    paragraphs: [],
    hasFullBody: false,
    rawComments: [],
  };
}

function processHydrationQueue() {
  const MAX_CONCURRENCY = 3;
  while (activeHydrations < MAX_CONCURRENCY && hydrationQueue.length > 0) {
    const nextId = hydrationQueue.shift();
    if (!nextId) continue;
    const cached = getCachedFullWebsiteArticle(nextId);
    if (cached?.hasFullBody) {
      queuedHydrationIds.delete(nextId);
      continue;
    }
    activeHydrations += 1;
    void fetchWebsiteArticleDetail(nextId)
      .catch(() => {
        // Silent background warmup
      })
      .finally(() => {
        activeHydrations -= 1;
        queuedHydrationIds.delete(nextId);
        processHydrationQueue();
      });
  }
}

export function hydrateTopArticlesInBackground(articles = [], maxCount = 3) {
  // Articles from /api/articles already include full bodies; only warm genuinely body-less items (capped tightly)
  if (!Array.isArray(articles) || typeof window === "undefined") return;
  const slice = articles.slice(0, Math.min(maxCount, 3));
  for (const art of slice) {
    if (!art || !art.id) continue;
    const id = String(art.id);
    if (art.hasFullBody || (Array.isArray(art.paragraphs) && art.paragraphs.length >= 2) || queuedHydrationIds.has(id)) {
      continue;
    }
    const existing = getCachedFullWebsiteArticle(id);
    if (existing?.hasFullBody) continue;
    queuedHydrationIds.add(id);
    hydrationQueue.push(id);
  }
  processHydrationQueue();
}

export function prefetchWebsiteArticle(articleOrId) {
  if (!articleOrId) return;
  const isObj = typeof articleOrId === "object";
  const id = String(isObj ? articleOrId.id || articleOrId.urlSlug || "" : articleOrId).trim();
  if (!id) return;

  const cached = getCachedFullWebsiteArticle(id) || (isObj ? articleOrId : null);
  if (cached) {
    const rawImg = cached.image || cached.imageUrl || "";
    if (rawImg) {
      preloadArticleImage(rawImg, "hero");
      preloadArticleImage(rawImg, "thumb");
    }
    for (const inlineUrl of extractInlineImageUrls(cached)) {
      preloadArticleImage(inlineUrl, "hero");
    }
  }

  const isWeb = Boolean(cached?.isWebsiteArticle || id.startsWith("art-"));
  if (isWeb && !cached?.hasFullBody) {
    void fetchWebsiteArticleDetail(id).catch(() => {});
  }
}

function emitWebsiteSync(detail = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(WEBSITE_EVENT, { detail }));
}

function emitAuthSessionChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_EVENT, { detail: getWebsiteAuthSession() }));
}

export function subscribeWebsiteSync(callback) {
  if (typeof window === "undefined") return () => {};
  const handler = (event) => callback(event?.detail || {});
  window.addEventListener(WEBSITE_EVENT, handler);
  return () => window.removeEventListener(WEBSITE_EVENT, handler);
}

export function subscribeWebsiteAuthSession(callback) {
  if (typeof window === "undefined") return () => {};
  const handler = (event) => callback(event?.detail || getWebsiteAuthSession());
  window.addEventListener(AUTH_SESSION_EVENT, handler);
  return () => window.removeEventListener(AUTH_SESSION_EVENT, handler);
}

export function subscribeArticleEngagement(callback) {
  commentListeners.add(callback);
  return () => commentListeners.delete(callback);
}

function notifyArticleEngagement(articleId, patch) {
  for (const cb of commentListeners) {
    try {
      cb(articleId, patch);
    } catch {
      // ignore subscriber errors
    }
  }
}

function buildHeaders(extra = {}, isPost = false) {
  const headers = {
    "X-App-Client": MFN_APP_CLIENT_HEADER,
    ...extra,
  };
  if (isPost && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

function slugifyCategory(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getCategoryCacheKey(category) {
  const normalized = String(category || "All").trim();
  const slug = !normalized || normalized.toLowerCase() === "all" ? "all" : slugifyCategory(normalized) || "all";
  return `${FEED_CACHE_PREFIX}${slug}`;
}

function loadDeletedIds() {
  if (deletedIdsSet) return deletedIdsSet;
  const arr = safeReadJson(DELETED_IDS_LS_KEY, []);
  deletedIdsSet = new Set(Array.isArray(arr) ? arr.map(String) : []);
  return deletedIdsSet;
}

export function getDeletedArticleIds() {
  return loadDeletedIds();
}

export function pruneDeletedArticleIds(ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) return false;
  const set = loadDeletedIds();
  let changed = false;
  for (const rawId of ids) {
    const id = String(rawId || "").trim();
    if (id && !set.has(id)) {
      set.add(id);
      changed = true;
    }
  }
  if (!changed) return false;

  // Keep bounded history so localStorage stays compact
  const bounded = Array.from(set).slice(-500);
  deletedIdsSet = new Set(bounded);
  safeWriteJson(DELETED_IDS_LS_KEY, bounded);

  // Prune full article cache, full catalog, and all cached feed slices immediately
  for (const id of deletedIdsSet) {
    fullArticleCache.delete(id);
  }
  if (fullCatalogArticles.length > 0) {
    fullCatalogArticles = fullCatalogArticles.filter((a) => !deletedIdsSet.has(String(a.id)));
  }
  for (const [cacheKey, slice] of memoryFeedCache.entries()) {
    const filtered = (slice.articles || []).filter((a) => !deletedIdsSet.has(String(a.id)));
    if (filtered.length !== (slice.articles || []).length) {
      const next = { ...slice, articles: filtered };
      memoryFeedCache.set(cacheKey, next);
      safeWriteJson(cacheKey, {
        ...next,
        articles: filtered.slice(0, 60).map(compactArticleForStorage),
      });
    }
  }

  if (typeof window !== "undefined") {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || !key.startsWith(FEED_CACHE_PREFIX)) continue;
        const stored = safeReadJson(key, null);
        if (stored && Array.isArray(stored.articles)) {
          const filtered = stored.articles.filter((a) => !deletedIdsSet.has(String(a.id)));
          if (filtered.length !== stored.articles.length) {
            safeWriteJson(key, { ...stored, articles: filtered });
          }
        }
      }
    } catch {
      // ignore storage enumeration errors
    }
  }

  emitWebsiteSync({ type: "deleted_ids", deletedIds: ids });
  return true;
}

export function getOrCreateVoterId(userUid = null) {
  if (userUid) return String(userUid);
  if (memoryAuthSession.user?.uid) return String(memoryAuthSession.user.uid);
  if (typeof window === "undefined") return "guest-device";
  try {
    let existing = window.localStorage.getItem(VOTER_ID_LS_KEY);
    if (!existing) {
      existing = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(VOTER_ID_LS_KEY, existing);
    }
    return existing;
  } catch {
    return "guest-device";
  }
}

export function getCachedArticleUserReaction(articleId) {
  if (!articleId || typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(`${ARTICLE_REACTION_PREFIX}${articleId}`);
    return ["fire", "goal", "shock", "applause"].includes(val) ? val : null;
  } catch {
    return null;
  }
}

function setCachedArticleUserReaction(articleId, reaction) {
  if (!articleId || typeof window === "undefined") return;
  try {
    if (reaction) {
      window.localStorage.setItem(`${ARTICLE_REACTION_PREFIX}${articleId}`, reaction);
    } else {
      window.localStorage.removeItem(`${ARTICLE_REACTION_PREFIX}${articleId}`);
    }
  } catch {
    // ignore storage errors
  }
}

// ---------- CATEGORY NORMALIZATION (DYNAMIC FROM WEBSITE) ----------
export function normalizeWebsiteCategories(rawCategories = [], rawCategoryNames = []) {
  const fromObjects = Array.isArray(rawCategories)
    ? rawCategories
        .map((item, idx) => {
          if (typeof item === "string") {
            const name = item.trim();
            if (!name) return null;
            const slug = slugifyCategory(name) || `cat-${idx}`;
            return {
              id: slug,
              categoryId: slug,
              name,
              label: name,
              slug,
              count: 0,
              order: idx,
              placement: "top",
              matchType: slug === "all" ? "all" : "tag",
              matchValue: slug === "all" ? "" : name,
              active: true,
              isDefault: false,
            };
          }
          if (!item || typeof item !== "object") return null;
          const name = String(item.name || item.label || "").trim();
          if (!name) return null;
          const slug = String(item.slug || slugifyCategory(name) || `cat-${idx}`).trim().toLowerCase();
          const id = String(item.id || slug).trim();
          return {
            id,
            categoryId: id,
            name,
            label: name,
            slug,
            count: Number(item.count) || 0,
            order: idx,
            placement: "top",
            matchType: slug === "all" ? "all" : "tag",
            matchValue: slug === "all" ? "" : name,
            active: item.active !== false,
            isDefault: slug === "all",
          };
        })
        .filter(Boolean)
    : [];

  if (fromObjects.length > 0) {
    // Ensure any extra names listed in categoryNames are also included automatically
    const seenSlugs = new Set(fromObjects.map((c) => c.slug));
    if (Array.isArray(rawCategoryNames)) {
      for (const rawName of rawCategoryNames) {
        const name = String(rawName || "").trim();
        const slug = slugifyCategory(name);
        if (!name || !slug || seenSlugs.has(slug)) continue;
        seenSlugs.add(slug);
        const insertObj = {
          id: slug,
          categoryId: slug,
          name,
          label: name,
          slug,
          count: 0,
          order: fromObjects.length,
          placement: "top",
          matchType: slug === "all" ? "all" : "tag",
          matchValue: slug === "all" ? "" : name,
          active: true,
          isDefault: false,
        };
        const moreIdx = fromObjects.findIndex((c) => c.slug === "more");
        if (moreIdx >= 0) {
          fromObjects.splice(moreIdx, 0, insertObj);
        } else {
          fromObjects.push(insertObj);
        }
      }
    }
    return fromObjects.map((c, idx) => ({ ...c, order: idx }));
  }

  if (Array.isArray(rawCategoryNames) && rawCategoryNames.length > 0) {
    return rawCategoryNames
      .map((rawName, idx) => {
        const name = String(rawName || "").trim();
        if (!name) return null;
        const slug = slugifyCategory(name) || `cat-${idx}`;
        return {
          id: slug,
          categoryId: slug,
          name,
          label: name,
          slug,
          count: 0,
          order: idx,
          placement: "top",
          matchType: slug === "all" ? "all" : "tag",
          matchValue: slug === "all" ? "" : name,
          active: true,
          isDefault: slug === "all",
        };
      })
      .filter(Boolean);
  }

  return INITIAL_WEBSITE_CATEGORIES;
}

export function loadCachedWebsiteBootstrap() {
  return safeReadJson(BOOTSTRAP_LS_KEY, null);
}

export function loadCachedWebsiteCategories() {
  const stored = safeReadJson(CATEGORIES_LS_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) {
    return normalizeWebsiteCategories(stored);
  }
  const bootstrap = loadCachedWebsiteBootstrap();
  if (bootstrap?.categories?.length || bootstrap?.categoryNames?.length) {
    return normalizeWebsiteCategories(bootstrap.categories, bootstrap.categoryNames);
  }
  return INITIAL_WEBSITE_CATEGORIES;
}

export async function fetchWebsiteBootstrap(_force = false) {
  const bridge = getActiveHostBridge();
  if (bridge && typeof bridge.getBootstrap === "function") {
    try {
      const data = await bridge.getBootstrap();
      if (data) {
        safeWriteJson(BOOTSTRAP_LS_KEY, data);
        if (data.categories?.length || data.categoryNames?.length) {
          const normalized = normalizeWebsiteCategories(data.categories, data.categoryNames);
          safeWriteJson(CATEGORIES_LS_KEY, normalized);
          emitWebsiteSync({ type: "categories", categories: normalized });
        }
        return data;
      }
    } catch {
      // fall through to local cache
    }
  }
  return loadCachedWebsiteBootstrap();
}

export async function fetchWebsiteCategories(_bustCache = false) {
  const bridge = getActiveHostBridge();
  if (bridge && typeof bridge.getCategories === "function") {
    try {
      const data = await bridge.getCategories();
      const rawCats = Array.isArray(data) ? data : data?.categories || [];
      const rawNames = Array.isArray(data?.categoryNames) ? data.categoryNames : [];
      if (rawCats.length || rawNames.length) {
        const normalized = normalizeWebsiteCategories(rawCats, rawNames);
        safeWriteJson(CATEGORIES_LS_KEY, normalized);
        emitWebsiteSync({ type: "categories", categories: normalized, totalArticles: data?.totalArticles });
        return normalized;
      }
    } catch {
      // fall through to local cache
    }
  }
  return loadCachedWebsiteCategories();
}

// ---------- COMMENT NORMALIZATION (TWO-WAY APP <-> WEBSITE) ----------
function formatCommentRelativeTime(rawDate) {
  if (!rawDate) return "Just now";
  if (typeof rawDate === "string" && /ago|just now/i.test(rawDate)) return rawDate;
  const ms =
    typeof rawDate === "number"
      ? rawDate > 1e12
        ? rawDate
        : rawDate * 1000
      : Date.parse(String(rawDate));
  if (!Number.isFinite(ms) || Number.isNaN(ms)) return "Recently";
  const diffSec = Math.max(1, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function getAvatarBg(seedText = "") {
  const palette = ["#16a34a", "#0284c7", "#e11d48", "#7c3aed", "#ea580c", "#0d9488", "#2563eb"];
  let hash = 0;
  const str = String(seedText || "fan");
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return palette[Math.abs(hash) % palette.length];
}

function normalizeSingleComment(raw, currentUid = "", voterId = "") {
  const author = String(raw?.author || raw?.name || raw?.userName || "Football Fan").trim() || "Football Fan";
  const id = String(raw?.id || raw?._id || `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const uid = String(raw?.userId || raw?.uid || "");
  const reactions = raw?.reactions && typeof raw.reactions === "object" ? raw.reactions : {};
  const likesFromReactions =
    typeof reactions.like === "number"
      ? reactions.like
      : typeof raw?.likes === "number"
        ? raw.likes
        : typeof raw?.likeCount === "number"
          ? raw.likeCount
          : 0;
  const likedByArr = Array.isArray(raw?.likedBy) ? raw.likedBy.map(String) : [];
  const isLiked =
    Boolean(raw?.liked) ||
    raw?.userReaction === "like" ||
    (Boolean(voterId) && likedByArr.includes(String(voterId))) ||
    (Boolean(currentUid) && likedByArr.includes(String(currentUid)));
  const isOwn = Boolean(raw?.isOwn) || (Boolean(currentUid) && uid === String(currentUid));

  return {
    id,
    uid,
    author,
    handle: raw?.handle || `@${author.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16) || "fan"}`,
    initials: author.slice(0, 1).toUpperCase() || "F",
    avatarBg: raw?.avatarBg || getAvatarBg(author),
    avatarImg: safeHttpUrl(raw?.avatarImg || raw?.avatarUrl || raw?.photoURL || ""),
    clubBadge: String(raw?.clubBadge || ""),
    source: String(raw?.source || "web"),
    parentCommentId: raw?.parentCommentId ? String(raw.parentCommentId) : null,
    time: raw?.time || formatCommentRelativeTime(raw?.createdAt || raw?.timestamp || raw?.publishedAt),
    createdAt: raw?.createdAt || raw?.timestamp || null,
    text: String(raw?.text || raw?.message || raw?.content || "").trim(),
    likes: Math.max(0, Number(likesFromReactions) || 0),
    liked: isLiked,
    isOwn,
    edited: Boolean(raw?.edited),
    replies: Array.isArray(raw?.replies)
      ? raw.replies.map((r) => normalizeSingleComment(r, currentUid, voterId))
      : [],
  };
}

export function normalizeWebsiteComments(rawList = [], currentUid = "", voterId = "") {
  if (!Array.isArray(rawList)) return [];
  const normalized = rawList
    .filter((item) => item && typeof item === "object")
    .map((item) => normalizeSingleComment(item, currentUid, voterId));

  // If the server returns flat comments with parentCommentId, nest replies cleanly
  const byId = new Map();
  const topLevel = [];
  for (const item of normalized) {
    byId.set(item.id, item);
  }
  for (const item of normalized) {
    if (item.parentCommentId && byId.has(item.parentCommentId)) {
      const parent = byId.get(item.parentCommentId);
      if (!parent.replies.some((r) => r.id === item.id)) {
        parent.replies.push(item);
      }
    } else {
      topLevel.push(item);
    }
  }
  return topLevel;
}

// ---------- ARTICLE NORMALIZATION ----------
function parseBodyToParagraphs(rawBody, rawContent, fallbackSubtitle = "") {
  if (Array.isArray(rawBody) && rawBody.length > 0) {
    return rawBody.map((p) => String(p || "").trim()).filter(Boolean);
  }
  const str = typeof rawBody === "string" && rawBody.trim()
    ? rawBody
    : typeof rawContent === "string" && rawContent.trim()
      ? rawContent
      : "";
  if (str) {
    return str
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
  }
  return fallbackSubtitle ? [fallbackSubtitle] : [];
}

function normalizeReactions(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    fire: Math.max(0, Number(src.fire ?? src.fiery) || 0),
    goal: Math.max(0, Number(src.goal ?? src.masterclass) || 0),
    shock: Math.max(0, Number(src.shock ?? src.shocker) || 0),
    applause: Math.max(0, Number(src.applause ?? src.respect) || 0),
  };
}

export function normalizeWebsiteArticle(item) {
  if (!item || typeof item !== "object") return null;
  const id = String(item.id || item.urlSlug || item.newsId || "").trim();
  if (!id) return null;

  const category = String(item.category || "All").trim() || "All";
  const subtitle = String(item.subtitle || item.metaDescription || item.snippet || "").trim();
  const paragraphs = parseBodyToParagraphs(item.body, item.content, subtitle);
  const rawComments = Array.isArray(item.comments) ? item.comments : [];
  const commentCount =
    typeof item.commentCount === "number"
      ? item.commentCount
      : rawComments.reduce((sum, c) => sum + 1 + (Array.isArray(c?.replies) ? c.replies.length : 0), 0);
  const reactions = normalizeReactions(item.reactions);
  const rawImage = item.imageUrl || item.image_url || item.image || "";
  const image = safeHttpUrl(rawImage, DEFAULT_FEED_IMAGE);
  const sourceUrl = safeHttpUrl(item.sourceUrl || "", "");
  const isTrending = Boolean(item.isTrending || item.isFeatured || item.is_featured);
  const publishedTs = resolveArticleTimestampMs(item);

  const tags = Array.isArray(item.tags) && item.tags.length > 0
    ? item.tags.map((t) => String(t || "").trim()).filter(Boolean)
    : [category];

  const clubs = Array.isArray(item.clubs)
    ? item.clubs.map((c) => String(c || "").trim()).filter(Boolean)
    : [];

  const hasRawBody =
    (Array.isArray(item.body) && item.body.length > 0) ||
    (typeof item.body === "string" && item.body.trim().length > 0) ||
    (typeof item.content === "string" && item.content.trim().length > 0);

  const normalized = {
    id,
    urlSlug: String(item.urlSlug || ""),
    isWebsiteArticle: true,
    section: isTrending ? "trending" : "latest",
    category,
    kicker: String(item.kicker || ""),
    league: category,
    tags,
    clubs,
    title: String(item.title || "Football Update").trim(),
    snippet: subtitle,
    subtitle,
    paragraphs,
    body: paragraphs,
    hasFullBody: Boolean(item.hasFullBody) || (hasRawBody && hasSubstantialArticleBody({ paragraphs }, subtitle)),
    keyTakeaways: Array.isArray(item.keyTakeaways)
      ? item.keyTakeaways.map((k) => String(k || "").trim()).filter(Boolean)
      : [],
    rawImageUrl: String(rawImage || "").trim(),
    image,
    imageUrl: image,
    imageCaption: String(item.imageCaption || ""),
    author: String(item.author || "My Football News"),
    authorRole: String(item.authorRole || ""),
    publisher: String(item.publisher || ""),
    source: String(item.sourceName || item.source || "My Football News"),
    sourceName: String(item.sourceName || ""),
    sourceUrl,
    readTime: String(item.readTime || ""),
    publishedAt: item.publishedAt || item.created_at || item.createdAt || null,
    created_at: item.created_at || item.createdAt || null,
    publishedTimestamp: Number.isFinite(publishedTs) ? publishedTs : null,
    isFeatured: Boolean(item.isFeatured || item.is_featured),
    isTrending,
    reactions,
    userReaction: item.userReaction || getCachedArticleUserReaction(id),
    rawComments,
    comments: Math.max(0, Number(commentCount) || 0),
    commentCount: Math.max(0, Number(commentCount) || 0),
    fires: isTrending ? 4 : 2,
  };
  return normalized;
}

// ---------- FEED CACHE & PAGINATED FETCH ----------
export function loadCachedWebsiteFeed(category = "All") {
  const key = getCategoryCacheKey(category);
  const deleted = loadDeletedIds();
  const postSettings = loadPostSettings();
  const inMem = memoryFeedCache.get(key);
  if (inMem) {
    return {
      ...inMem,
      articles: (inMem.articles || []).filter((a) =>
        shouldDisplayPost(a, postSettings, deleted)
      ),
    };
  }
  const stored = safeReadJson(key, null);
  if (stored && Array.isArray(stored.articles)) {
    const rawCleaned = stored.articles
      .filter((a) => a && a.id && !deleted.has(String(a.id)))
      .map((a) => {
        const fixedTs = resolveArticleTimestampMs(a);
        const fixed = fixedTs !== null ? { ...a, publishedTimestamp: fixedTs } : a;
        return storeInFullArticleCache(fixed) || fixed;
      })
      .sort((a, b) => (Number(b.publishedTimestamp) || 0) - (Number(a.publishedTimestamp) || 0));
    const cleaned = {
      articles: rawCleaned,
      totalCount: Number(stored.totalCount) || rawCleaned.length,
      hasMore: Boolean(stored.hasMore),
      updatedAt: Number(stored.updatedAt) || 0,
    };
    memoryFeedCache.set(key, cleaned);
    const visibleArticles = rawCleaned.filter((a) =>
      shouldDisplayPost(a, postSettings, deleted)
    );
    // Warm top visible images from cached feed immediately on startup
    preloadArticleImages(visibleArticles, 16);
    return {
      ...cleaned,
      articles: visibleArticles,
    };
  }
  return {
    articles: [],
    totalCount: 0,
    hasMore: true,
    updatedAt: 0,
  };
}

function saveWebsiteFeedCache(category, payload) {
  const key = getCategoryCacheKey(category);
  const mergedArticles = (payload.articles || []).map((art) => {
    if (!art || !art.id) return art;
    return storeInFullArticleCache(art) || art;
  });
  const slice = {
    articles: mergedArticles,
    totalCount: Number(payload.totalCount) || mergedArticles.length,
    hasMore: Boolean(payload.hasMore),
    updatedAt: Date.now(),
  };
  memoryFeedCache.set(key, slice);

  // Persist up to 60 articles with full paragraphs intact; fall back gracefully if storage quota is tight
  const persisted = mergedArticles.slice(0, 60).map(compactArticleForStorage);
  const ok = safeWriteJson(key, {
    ...slice,
    articles: persisted,
  });
  if (!ok) {
    const lighter = persisted.map((art, idx) =>
      idx < 25 ? art : stripBodyForQuotaFallback(art)
    );
    const okLight = safeWriteJson(key, { ...slice, articles: lighter });
    if (!okLight) {
      safeWriteJson(key, {
        ...slice,
        articles: persisted.slice(0, 30).map(stripBodyForQuotaFallback),
      });
    }
  }
}

export function getAllCachedWebsiteArticles(options = {}) {
  const includeBlocked = Boolean(options?.includeBlocked);
  const deleted = loadDeletedIds();
  const postSettings = includeBlocked ? null : loadPostSettings();
  const seen = new Set();
  const merged = [];

  const pushIfValid = (art) => {
    if (!art || !art.id) return;
    const id = String(art.id);
    if (seen.has(id) || deleted.has(id)) return;
    if (!includeBlocked && !shouldDisplayPost(art, postSettings, deleted)) return;
    seen.add(id);
    merged.push(art);
  };

  for (const art of fullCatalogArticles) pushIfValid(art);
  for (const slice of memoryFeedCache.values()) {
    for (const art of slice?.articles || []) pushIfValid(art);
  }
  if (merged.length === 0) {
    const allCached = loadCachedWebsiteFeed("All");
    for (const art of allCached.articles || []) pushIfValid(art);
    const cats = loadCachedWebsiteCategories();
    for (const cat of cats) {
      if (!cat?.name || cat.slug === "all") continue;
      const slice = loadCachedWebsiteFeed(cat.name);
      for (const art of slice.articles || []) pushIfValid(art);
    }
  }

  merged.sort((a, b) => (Number(b.publishedTimestamp) || 0) - (Number(a.publishedTimestamp) || 0));
  return merged;
}

export function getFullCatalogMeta() {
  return {
    count: fullCatalogArticles.length,
    totalCount: fullCatalogTotalCount,
    syncedAt: fullCatalogSyncedAt,
  };
}

function indexArticlesIntoCategoryCaches(articles, totalCount = 0) {
  if (!Array.isArray(articles)) return;
  const deleted = loadDeletedIds();
  const clean = articles
    .filter((a) => a && a.id && !deleted.has(String(a.id)))
    .map((a) => storeInFullArticleCache(a) || a)
    .sort((a, b) => (Number(b.publishedTimestamp) || 0) - (Number(a.publishedTimestamp) || 0));

  fullCatalogArticles = clean;
  fullCatalogTotalCount = Math.max(Number(totalCount) || 0, clean.length);
  fullCatalogSyncedAt = Date.now();

  saveWebsiteFeedCache("All", {
    articles: clean,
    totalCount: fullCatalogTotalCount,
    hasMore: false,
  });

  // Group into exact website categories (including any future category names automatically)
  const buckets = new Map();
  const categories = loadCachedWebsiteCategories();
  for (const cat of categories) {
    if (!cat?.name || cat.slug === "all") continue;
    buckets.set(slugifyCategory(cat.name), { label: cat.name, items: [] });
  }
  for (const art of clean) {
    const catName = String(art.category || "").trim();
    if (!catName) continue;
    const slug = slugifyCategory(catName);
    if (!slug || slug === "all") continue;
    if (!buckets.has(slug)) {
      buckets.set(slug, { label: catName, items: [] });
    }
    buckets.get(slug).items.push(art);
  }

  for (const { label, items } of buckets.values()) {
    saveWebsiteFeedCache(label, {
      articles: items,
      totalCount: items.length,
      hasMore: false,
    });
  }
}

export function patchCachedArticleStats(articleId, patch = {}) {
  if (!articleId) return;
  const targetId = String(articleId);
  const cachedFull = fullArticleCache.get(targetId);
  if (cachedFull) {
    const updatedFull = mergeWebsiteArticles(cachedFull, {
      ...patch,
      comments: patch.commentCount !== undefined ? patch.commentCount : cachedFull.comments,
    });
    fullArticleCache.set(targetId, updatedFull);
    if (updatedFull.urlSlug) fullArticleCache.set(String(updatedFull.urlSlug), updatedFull);
  }
  if (fullCatalogArticles.length > 0) {
    fullCatalogArticles = fullCatalogArticles.map((art) =>
      String(art.id) !== targetId
        ? art
        : mergeWebsiteArticles(art, {
            ...patch,
            comments: patch.commentCount !== undefined ? patch.commentCount : art.comments,
          })
    );
  }
  for (const [cacheKey, slice] of memoryFeedCache.entries()) {
    let changed = false;
    const nextArticles = (slice.articles || []).map((art) => {
      if (String(art.id) !== targetId) return art;
      changed = true;
      return mergeWebsiteArticles(art, {
        ...patch,
        comments: patch.commentCount !== undefined ? patch.commentCount : art.comments,
      });
    });
    if (changed) {
      const nextSlice = { ...slice, articles: nextArticles };
      memoryFeedCache.set(cacheKey, nextSlice);
      safeWriteJson(cacheKey, {
        ...nextSlice,
        articles: nextArticles.slice(0, 60).map(compactArticleForStorage),
      });
    }
  }
  notifyArticleEngagement(targetId, patch);
}

/** Directly inject the host site's live news feed & categories into Screen 2 (no API call). */
export function setHostNewsFeed({ articles = [], categories = null, totalCount = null, deletedIds = [] } = {}) {
  if (Array.isArray(deletedIds) && deletedIds.length > 0) {
    pruneDeletedArticleIds(deletedIds);
  }
  if (Array.isArray(categories) && categories.length > 0) {
    const normalizedCats = normalizeWebsiteCategories(categories);
    safeWriteJson(CATEGORIES_LS_KEY, normalizedCats);
    emitWebsiteSync({ type: "categories", categories: normalizedCats });
  }
  const deleted = loadDeletedIds();
  const normalized = (Array.isArray(articles) ? articles : [])
    .map(normalizeWebsiteArticle)
    .filter((a) => a && !deleted.has(String(a.id)))
    .map((a) => storeInFullArticleCache(a) || a)
    .sort((a, b) => (Number(b.publishedTimestamp) || 0) - (Number(a.publishedTimestamp) || 0));

  const resolvedTotal = Number.isFinite(Number(totalCount)) ? Number(totalCount) : normalized.length;
  indexArticlesIntoCategoryCaches(normalized, resolvedTotal);
  preloadArticleImages(normalized, 16);
  emitWebsiteSync({
    type: "catalog_synced",
    count: fullCatalogArticles.length,
    totalCount: fullCatalogTotalCount,
  });
  return {
    articles: normalized,
    totalCount: resolvedTotal,
  };
}

export async function fetchWebsiteArticles({
  category = "All",
  limit = 24,
  offset = 0,
  summary = false,
  includeBlocked = false,
} = {}) {
  const isAll = !category || String(category).trim().toLowerCase() === "all";
  const targetCat = isAll ? "All" : String(category).trim();
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 24));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const deleted = loadDeletedIds();
  const postSettings = loadPostSettings();
  const bridge = getActiveHostBridge();

  if (bridge && typeof bridge.getArticles === "function") {
    try {
      const data = await bridge.getArticles({ category: targetCat, limit: safeLimit, offset: safeOffset, summary });
      const rawList = Array.isArray(data) ? data : Array.isArray(data?.articles) ? data.articles : [];
      if (Array.isArray(data?.deletedIds) && data.deletedIds.length > 0) {
        pruneDeletedArticleIds(data.deletedIds);
      }
      const nextDeleted = loadDeletedIds();
      const normalized = rawList
        .map(normalizeWebsiteArticle)
        .filter((a) => a && !nextDeleted.has(String(a.id)))
        .map((a) => storeInFullArticleCache(a) || a)
        .sort((a, b) => (Number(b.publishedTimestamp) || 0) - (Number(a.publishedTimestamp) || 0));

      const totalCount = Number.isFinite(Number(data?.totalCount)) ? Number(data.totalCount) : normalized.length;
      const hasMore = Boolean(data?.hasMore ?? (safeOffset + normalized.length < totalCount));

      if (safeOffset === 0) {
        saveWebsiteFeedCache(targetCat, { articles: normalized, totalCount, hasMore });
      } else {
        const existingMem = memoryFeedCache.get(getCategoryCacheKey(targetCat));
        const existingArticles = existingMem?.articles || [];
        const seen = new Set(existingArticles.map((a) => a.id));
        const merged = [...existingArticles];
        for (const art of normalized) {
          if (!seen.has(art.id)) {
            seen.add(art.id);
            merged.push(art);
          }
        }
        saveWebsiteFeedCache(targetCat, { articles: merged, totalCount, hasMore });
      }

      const visibleNormalized = normalized.filter((a) => shouldDisplayPost(a, postSettings, nextDeleted));
      preloadArticleImages(visibleNormalized, 16);
      return {
        success: true,
        category: targetCat,
        articles: includeBlocked ? normalized : visibleNormalized,
        totalCount,
        offset: safeOffset,
        hasMore,
        deletedIds: Array.isArray(data?.deletedIds) ? data.deletedIds : [],
      };
    } catch {
      // fall through to local cache
    }
  }

  // Local cache / in-memory fallback (zero external API requests)
  const cachedSlice = loadCachedWebsiteFeed(targetCat);
  const pool = includeBlocked
    ? memoryFeedCache.get(getCategoryCacheKey(targetCat))?.articles || cachedSlice.articles || []
    : cachedSlice.articles || [];
  const filteredPool = pool.filter((a) => !deleted.has(String(a.id)));
  const sliced = filteredPool.slice(safeOffset, safeOffset + safeLimit);
  preloadArticleImages(sliced, 16);
  return {
    success: true,
    category: targetCat,
    articles: sliced,
    totalCount: filteredPool.length,
    offset: safeOffset,
    hasMore: safeOffset + sliced.length < filteredPool.length,
    deletedIds: [],
  };
}

// Loads all articles across all categories from the in-process host bridge or local cache in batches
export async function syncAllWebsiteArticlesInBackground({ bustCache = false } = {}) {
  if (fullCatalogSyncPromise) return fullCatalogSyncPromise;

  fullCatalogSyncPromise = (async () => {
    try {
      const BATCH_SIZE = 100;
      const MAX_PAGES = 20; // safety cap: up to 2,000 full articles
      const collected = [];
      const seen = new Set();
      let offset = 0;
      let totalCount = 0;
      let hasMore = true;
      let pages = 0;

      while (hasMore && pages < MAX_PAGES) {
        const page = await fetchWebsiteArticles({
          category: "All",
          limit: BATCH_SIZE,
          offset,
          summary: false,
          bustCache: bustCache || pages === 0,
        });
        totalCount = Math.max(totalCount, Number(page.totalCount) || 0);
        for (const art of page.articles) {
          if (art?.id && !seen.has(art.id)) {
            seen.add(art.id);
            collected.push(storeInFullArticleCache(art) || art);
          }
        }
        hasMore = Boolean(page.hasMore) && page.articles.length > 0;
        offset += page.articles.length;
        pages += 1;
      }

      if (collected.length > 0) {
        indexArticlesIntoCategoryCaches(collected, totalCount || collected.length);
        preloadArticleImages(collected, 30);
        emitWebsiteSync({
          type: "catalog_synced",
          count: fullCatalogArticles.length,
          totalCount: fullCatalogTotalCount,
        });
      }
      return fullCatalogArticles;
    } catch {
      return getAllCachedWebsiteArticles();
    } finally {
      fullCatalogSyncPromise = null;
    }
  })();

  return fullCatalogSyncPromise;
}

// Lightweight background poll to pull any newly published articles immediately
export async function syncLatestWebsiteNews({ bustCache = false } = {}) {
  if (latestSyncPromise) return latestSyncPromise;

  latestSyncPromise = (async () => {
    try {
      const latestPage = await fetchWebsiteArticles({
        category: "All",
        limit: 40,
        offset: 0,
        summary: false,
        bustCache,
      });
      const categories = loadCachedWebsiteCategories();

      const deleted = loadDeletedIds();
      const basePool = fullCatalogArticles.length > 0 ? fullCatalogArticles : getAllCachedWebsiteArticles();
      const prevIds = new Set(basePool.map((a) => String(a.id)));
      const newCount = latestPage.articles.filter((a) => a?.id && !prevIds.has(String(a.id))).length;

      const byId = new Map();
      for (const art of [...latestPage.articles, ...basePool]) {
        if (!art?.id || deleted.has(String(art.id))) continue;
        const id = String(art.id);
        byId.set(id, mergeWebsiteArticles(byId.get(id), art));
      }
      const merged = Array.from(byId.values()).sort(
        (a, b) => (Number(b.publishedTimestamp) || 0) - (Number(a.publishedTimestamp) || 0)
      );

      const serverTotal = Number(latestPage.totalCount) || merged.length;
      if (merged.length > 0) {
        indexArticlesIntoCategoryCaches(merged, serverTotal);
        preloadArticleImages(merged, 16);
      }

      emitWebsiteSync({
        type: "latest_synced",
        newCount,
        totalCount: serverTotal,
        categories,
      });

      return { newCount, totalCount: serverTotal, categories, articles: merged };
    } catch {
      return null;
    } finally {
      latestSyncPromise = null;
    }
  })();

  return latestSyncPromise;
}

// ---------- SINGLE ARTICLE DETAIL (FROM HOST BRIDGE OR LOCAL CACHE) ----------
export async function fetchWebsiteArticleDetail(idOrSlug) {
  const cleanId = String(idOrSlug || "").trim();
  if (!cleanId) return { deleted: false, article: null };

  const existingInflight = inflightDetailRequests.get(cleanId);
  if (existingInflight) return existingInflight;

  const requestPromise = (async () => {
    const bridge = getActiveHostBridge();
    if (bridge && typeof bridge.getArticleDetail === "function") {
      try {
        const res = await bridge.getArticleDetail(cleanId);
        if (res?.deleted) {
          pruneDeletedArticleIds([cleanId]);
          fullArticleCache.delete(cleanId);
          return { deleted: true, article: null };
        }
        const rawArt = res?.article || res;
        if (rawArt && typeof rawArt === "object") {
          const normalized = normalizeWebsiteArticle(rawArt);
          if (normalized) {
            const fullArticle = { ...normalized, hasFullBody: true };
            const cached = storeInFullArticleCache(fullArticle) || fullArticle;
            patchCachedArticleStats(cached.id, {
              body: cached.body,
              paragraphs: cached.paragraphs,
              hasFullBody: true,
              keyTakeaways: cached.keyTakeaways,
              image: cached.image,
              imageUrl: cached.imageUrl,
              imageCaption: cached.imageCaption,
              author: cached.author,
              authorRole: cached.authorRole,
              readTime: cached.readTime,
              commentCount: cached.commentCount,
              reactions: cached.reactions,
              userReaction: cached.userReaction,
            });
            if (cached.image) {
              preloadArticleImage(cached.image, "hero");
              preloadArticleImage(cached.image, "thumb");
            }
            for (const inlineUrl of extractInlineImageUrls(cached)) {
              preloadArticleImage(inlineUrl, "hero");
            }
            return { deleted: false, article: cached };
          }
        }
      } catch {
        // fall through to local cache
      }
    }

    const cached = getCachedFullWebsiteArticle(cleanId);
    return { deleted: false, article: cached || null };
  })().finally(() => {
    inflightDetailRequests.delete(cleanId);
  });

  inflightDetailRequests.set(cleanId, requestPromise);
  return requestPromise;
}

// ---------- TWO-WAY COMMENTS & REPLIES (HOST BRIDGE OR LOCAL STORAGE) ----------
export function loadCachedArticleComments(articleId) {
  if (!articleId) return [];
  const stored = safeReadJson(`${ARTICLE_COMMENTS_PREFIX}${articleId}`, null);
  return Array.isArray(stored) ? stored : [];
}

function saveCachedArticleComments(articleId, comments) {
  if (!articleId) return;
  safeWriteJson(`${ARTICLE_COMMENTS_PREFIX}${articleId}`, comments);
}

export async function fetchWebsiteArticleComments(articleId, currentUid = "") {
  const cleanId = String(articleId || "").trim();
  if (!cleanId) return { comments: [], commentCount: 0 };
  const voterId = getOrCreateVoterId(currentUid);
  const bridge = getActiveHostBridge();

  if (bridge && typeof bridge.getComments === "function") {
    try {
      const data = await bridge.getComments(cleanId, currentUid);
      const rawList = Array.isArray(data) ? data : data?.comments || [];
      const comments = normalizeWebsiteComments(rawList, currentUid, voterId);
      const commentCount =
        typeof data?.commentCount === "number"
          ? data.commentCount
          : comments.reduce((s, c) => s + 1 + (c.replies?.length || 0), 0);
      saveCachedArticleComments(cleanId, comments);
      patchCachedArticleStats(cleanId, { commentCount });
      return { comments, commentCount };
    } catch {
      // fall through to local cache
    }
  }

  const cached = loadCachedArticleComments(cleanId);
  const commentCount = cached.reduce((s, c) => s + 1 + (c.replies?.length || 0), 0);
  return { comments: cached, commentCount };
}

export async function postWebsiteArticleComment(
  articleId,
  { text, author, userId = "", parentCommentId = null, clubBadge = "" }
) {
  const cleanId = String(articleId || "").trim();
  const cleanText = String(text || "").trim();
  if (!cleanId || !cleanText) {
    throw new Error("Comment message is required");
  }
  const voterId = getOrCreateVoterId(userId);
  const cleanAuthor = String(author || "Football Fan").trim() || "Football Fan";
  const bridge = getActiveHostBridge();

  if (bridge && typeof bridge.postComment === "function") {
    const data = await bridge.postComment(cleanId, {
      text: cleanText,
      author: cleanAuthor,
      userId,
      parentCommentId,
      clubBadge,
      source: "app",
    });
    const rawList = Array.isArray(data?.comments) ? data.comments : [];
    const comments = normalizeWebsiteComments(rawList, userId, voterId);
    const commentCount =
      typeof data?.commentCount === "number"
        ? data.commentCount
        : comments.reduce((s, c) => s + 1 + (c.replies?.length || 0), 0);
    saveCachedArticleComments(cleanId, comments);
    patchCachedArticleStats(cleanId, { commentCount });
    return { comment: data?.comment || null, comments, commentCount };
  }

  // Local-only fallback when standalone
  const existing = loadCachedArticleComments(cleanId);
  const newItem = normalizeSingleComment(
    {
      id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      author: cleanAuthor,
      userId,
      clubBadge,
      parentCommentId,
      text: cleanText,
      createdAt: new Date().toISOString(),
      source: "app",
      isOwn: true,
    },
    userId,
    voterId
  );

  let next;
  if (parentCommentId) {
    next = existing.map((c) =>
      c.id === parentCommentId ? { ...c, replies: [...(c.replies || []), newItem] } : c
    );
  } else {
    next = [newItem, ...existing];
  }
  const commentCount = next.reduce((s, c) => s + 1 + (c.replies?.length || 0), 0);
  saveCachedArticleComments(cleanId, next);
  patchCachedArticleStats(cleanId, { commentCount });
  return { comment: newItem, comments: next, commentCount };
}

export async function reactToWebsiteArticle(articleId, reaction, userUid = null) {
  const cleanId = String(articleId || "").trim();
  const validReactions = new Set(["fire", "goal", "shock", "applause"]);
  if (!cleanId || !validReactions.has(reaction)) {
    throw new Error("Invalid reaction");
  }
  const voterId = getOrCreateVoterId(userUid);
  const bridge = getActiveHostBridge();

  if (bridge && typeof bridge.reactToArticle === "function") {
    const data = await bridge.reactToArticle(cleanId, reaction, voterId);
    const reactions = normalizeReactions(data?.reactions);
    const nextUserReaction = data?.userReaction !== undefined ? data.userReaction : reaction;
    setCachedArticleUserReaction(cleanId, nextUserReaction);
    patchCachedArticleStats(cleanId, { reactions, userReaction: nextUserReaction });
    return { reactions, userReaction: nextUserReaction };
  }

  const cachedArt = getCachedFullWebsiteArticle(cleanId);
  const prevReaction = getCachedArticleUserReaction(cleanId);
  const reactions = normalizeReactions(cachedArt?.reactions);
  if (prevReaction && reactions[prevReaction] > 0) {
    reactions[prevReaction] = Math.max(0, reactions[prevReaction] - 1);
  }
  const nextUserReaction = prevReaction === reaction ? null : reaction;
  if (nextUserReaction) {
    reactions[nextUserReaction] = (reactions[nextUserReaction] || 0) + 1;
  }
  setCachedArticleUserReaction(cleanId, nextUserReaction);
  patchCachedArticleStats(cleanId, { reactions, userReaction: nextUserReaction });
  return { reactions, userReaction: nextUserReaction };
}

export async function reactToWebsiteComment(articleId, commentId, userUid = null) {
  const cleanArticleId = String(articleId || "").trim();
  const cleanCommentId = String(commentId || "").trim();
  if (!cleanArticleId || !cleanCommentId) {
    throw new Error("Invalid comment reference");
  }
  const voterId = getOrCreateVoterId(userUid);
  const bridge = getActiveHostBridge();

  if (bridge && typeof bridge.reactToComment === "function") {
    const data = await bridge.reactToComment(cleanArticleId, cleanCommentId, voterId, "like");
    if (Array.isArray(data?.comments)) {
      const comments = normalizeWebsiteComments(data.comments, userUid || "", voterId);
      saveCachedArticleComments(cleanArticleId, comments);
      return { comments, comment: data?.comment || null };
    }
    return { comments: null, comment: data?.comment || null };
  }

  const cached = loadCachedArticleComments(cleanArticleId);
  const updated = cached.map((c) => {
    if (c.id === cleanCommentId) {
      return { ...c, liked: !c.liked, likes: c.liked ? Math.max(0, c.likes - 1) : c.likes + 1 };
    }
    return {
      ...c,
      replies: (c.replies || []).map((r) =>
        r.id === cleanCommentId
          ? { ...r, liked: !r.liked, likes: r.liked ? Math.max(0, r.likes - 1) : r.likes + 1 }
          : r
      ),
    };
  });
  saveCachedArticleComments(cleanArticleId, updated);
  return { comments: updated, comment: null };
}

// ---------- UNIFIED USER ACCOUNTS (SHARED WITH HOST SITE WHEN EMBEDDED) ----------
export function getWebsiteAuthSession() {
  return { ...memoryAuthSession };
}

export function setWebsiteAuthSession({ idToken = null, refreshToken = null, user = null } = {}) {
  memoryAuthSession = {
    idToken: idToken || null,
    refreshToken: refreshToken || null,
    user: user || null,
  };
  emitAuthSessionChanged();
}

export function clearWebsiteAuthSession() {
  memoryAuthSession = {
    idToken: null,
    refreshToken: null,
    user: null,
  };
  emitAuthSessionChanged();
}

export async function websiteAuthSignup(payload) {
  const bridge = getActiveHostBridge();
  if (bridge && typeof bridge.signup === "function") {
    const data = await bridge.signup(payload);
    if (data?.user) {
      setWebsiteAuthSession({
        idToken: data.idToken || null,
        refreshToken: data.refreshToken || null,
        user: data.user,
      });
    }
    return data;
  }
  throw new Error("Host auth bridge is not connected. Sign in with Google instead.");
}

export async function websiteAuthLogin(payload) {
  const bridge = getActiveHostBridge();
  if (bridge && typeof bridge.login === "function") {
    const data = await bridge.login(payload);
    if (data?.user) {
      setWebsiteAuthSession({
        idToken: data.idToken || null,
        refreshToken: data.refreshToken || null,
        user: data.user,
      });
    }
    return data;
  }
  throw new Error("Host auth bridge is not connected. Sign in with Google instead.");
}

export async function websiteAuthMe(idTokenOverride = null) {
  const bridge = getActiveHostBridge();
  if (bridge && typeof bridge.getCurrentUser === "function") {
    const user = await bridge.getCurrentUser(idTokenOverride || memoryAuthSession.idToken);
    if (user) {
      setWebsiteAuthSession({
        idToken: idTokenOverride || memoryAuthSession.idToken,
        refreshToken: memoryAuthSession.refreshToken,
        user,
      });
      return user;
    }
  }
  return memoryAuthSession.user || null;
}


