import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  auth,
  db,
  handleFirestoreError,
  isDeviceOffline,
  isOfflineOrNetworkError,
  OperationType,
} from "@/src/lib/firebase";
import { fetchWithTimeout, withTimeout } from "@/src/lib/fetchWithTimeout";
import { setManagedLeaguesLocal } from "@/src/data/offlineLeaguesStore";
import { forceSyncOfflineStats } from "@/src/data/offlineStatsStore";
import { syncOfflineAnalystBundle } from "@/src/data/offlineAnalystStore";
import {
  INITIAL_WEBSITE_CATEGORIES,
  fetchWebsiteCategories,
  loadCachedWebsiteCategories,
} from "@/src/data/mfnWebsiteApi";

const DEFAULT_AD_PLACEMENTS = [
  {
    id: "home_top_banner",
    placementId: "home_top_banner",
    name: "Home Top Banner",
    screen: "Home",
    format: "Banner",
    position: "Top of Screen",
    network: "AdMob",
    unitId: "ca-app-pub-3940256099942544/6300978111",
    brandTitle: "Matchday Live Odds & Fantasy",
    ctaLabel: "Learn More",
    targetUrl: "",
    status: "active",
    impressions: 86400,
    clicks: 5270,
    revenue: 518,
  },
  {
    id: "news_feed_01",
    placementId: "news_feed_01",
    name: "News Feed Ads",
    screen: "News Feed",
    format: "Native",
    position: "Inline Feed",
    network: "Google AdSense",
    unitId: "ca-app-pub-3940256099942544/2247696110",
    brandTitle: "Official Club Jerseys 26/27",
    ctaLabel: "Shop Now",
    targetUrl: "",
    status: "active",
    impressions: 72100,
    clicks: 5984,
    revenue: 472,
  },
  {
    id: "article_bottom",
    placementId: "article_bottom",
    name: "Article Bottom",
    screen: "Article",
    format: "Banner",
    position: "Bottom of Screen",
    network: "AdMob",
    unitId: "ca-app-pub-3940256099942544/1033173712",
    brandTitle: "Watch Live Football Streams",
    ctaLabel: "Subscribe",
    targetUrl: "",
    status: "inactive",
    impressions: 28400,
    clicks: 1192,
    revenue: 250,
  },
  {
    id: "videos_inline_ad",
    placementId: "videos_inline_ad",
    name: "Video Player Inline Ad",
    screen: "Videos",
    format: "Banner",
    position: "Inline Feed",
    network: "AdMob",
    unitId: "ca-app-pub-3940256099942544/6300978111",
    brandTitle: "Premier League — Watch Live on Your Device",
    ctaLabel: "Get the App",
    targetUrl: "https://www.premierleague.com",
    status: "active",
    impressions: 41200,
    clicks: 2940,
    revenue: 365,
  },
  {
    id: "videos_screen_cover_ad",
    placementId: "videos_screen_cover_ad",
    name: "Video Cover Ad (Every 5 Videos)",
    screen: "Videos",
    format: "Video",
    position: "Full Screen",
    network: "AdMob",
    unitId: "ca-app-pub-3940256099942544/8691691433",
    brandTitle: "Create Apps & Games with Text",
    ctaLabel: "Learn More",
    targetUrl: "https://aistudio.google.com",
    status: "active",
    impressions: 19850,
    clicks: 1740,
    revenue: 490,
  },
];

export const DEFAULT_HOME_CATEGORIES = INITIAL_WEBSITE_CATEGORIES;

const AD_PLACEMENTS_LS_KEY = "mfn_admin_ad_placements_v1";
const AD_PLACEMENTS_VIDEO_SEED_KEY = "mfn_admin_ad_placements_video_seed_v1";
const ADMIN_NEWS_LS_KEY = "mfn_admin_curated_news_v1";
const LIVE_NEWS_LS_KEY = "mfn_public_live_news_v1";
const ADMIN_NOTIFS_LS_KEY = "mfn_admin_notifications_v1";
const ADMIN_CATEGORIES_LS_KEY = "mfn_admin_home_categories_v1";
const ADMIN_CHANGED_EVENT = "mfn_admin_data_changed";

const DEFAULT_FALLBACK_LIVE_NEWS = [];

function readLs(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLs(key, value) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function emitAdminChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ADMIN_CHANGED_EVENT));
}

export function subscribeAdminData(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(ADMIN_CHANGED_EVENT, callback);
  return () => window.removeEventListener(ADMIN_CHANGED_EVENT, callback);
}

function sanitizeId(raw = "") {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120) || `id_${Date.now()}`;
}

async function getAdminAuthHeaders() {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in");
  const token = await user.getIdToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

// ---------- SERVER AI SOURCES API (Websites + YouTube Channels) ----------
export async function fetchAdminSourcesSnapshot() {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/sources", { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to load AI sources");
  return data;
}

export async function fetchAiCommentSyncStatus(checkRemote = false) {
  const headers = await getAdminAuthHeaders();
  const suffix = checkRemote ? "?force=1" : "";
  const res = await fetchWithTimeout(`/api/admin/ai-comments/status${suffix}`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to load AI comment sync status");
  return data;
}

export async function setAiCommentSyncEnabled(enabled) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/ai-comments/status", {
    method: "PATCH",
    headers,
    body: JSON.stringify({ enabled: Boolean(enabled) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to update AI comment sync setting");
  return data;
}

export async function fetchAiCommentAgentState() {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/ai-comments/agent", { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to load AI comment agent state");
  return data;
}

export async function updateAiCommentAgentConfig(patch) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/ai-comments/agent", {
    method: "PATCH",
    headers,
    body: JSON.stringify(patch || {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to update AI comment agent settings");
  return data;
}

export async function runAiCommentAgentNow({ articles = [], maxArticles = 2, commentsPerArticle } = {}) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(
    "/api/admin/ai-comments/agent/run",
    {
      method: "POST",
      headers,
      body: JSON.stringify({ articles, maxArticles, commentsPerArticle }),
    },
    30000
  );
  const data = await res.json();
  if (!res.ok && !data?.state) throw new Error(data?.error || "Failed to generate AI comments");
  return data;
}

export async function createAdminSource(payload) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/sources", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to create data source");

  if (!isDeviceOffline() && data.source) {
    const sid = sanitizeId(data.source.id);
    setDoc(doc(db, "ai_sources", sid), {
      sourceId: sid,
      kind: data.source.kind,
      name: String(data.source.name).slice(0, 120),
      url: String(data.source.url).slice(0, 2048),
      category: String(data.source.category || "").slice(0, 80),
      league: String(data.source.league || "").slice(0, 80),
      priority: Number(data.source.priority) || 2,
      pollIntervalMinutes: Number(data.source.pollIntervalMinutes) || 15,
      active: Boolean(data.source.active),
      aiCurate: Boolean(data.source.aiCurate),
      itemsFetched: Number(data.source.itemsFetched) || 0,
      lastStatus: data.source.lastStatus || "idle",
      notes: String(data.source.notes || "").slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  return data;
}

export async function updateAdminSource(id, patch) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(`/api/admin/sources/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to update data source");

  if (!isDeviceOffline() && data.source) {
    const sid = sanitizeId(data.source.id);
    getDoc(doc(db, "ai_sources", sid))
      .then((snap) => {
        if (snap.exists()) {
          return updateDoc(doc(db, "ai_sources", sid), {
            kind: data.source.kind,
            name: String(data.source.name).slice(0, 120),
            url: String(data.source.url).slice(0, 2048),
            category: String(data.source.category || "").slice(0, 80),
            league: String(data.source.league || "").slice(0, 80),
            priority: Number(data.source.priority) || 2,
            pollIntervalMinutes: Number(data.source.pollIntervalMinutes) || 15,
            active: Boolean(data.source.active),
            aiCurate: Boolean(data.source.aiCurate),
            notes: String(data.source.notes || "").slice(0, 400),
            updatedAt: serverTimestamp(),
          });
        }
        return null;
      })
      .catch(() => {});
  }

  return data;
}

export async function deleteAdminSource(id) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(`/api/admin/sources/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to delete source");
  if (!isDeviceOffline()) {
    deleteDoc(doc(db, "ai_sources", sanitizeId(id))).catch(() => {});
  }
  return data;
}

export async function triggerAdminSourceSync({ sourceId, scope = "all" } = {}) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/sources/sync", {
    method: "POST",
    headers,
    body: JSON.stringify({ sourceId, scope }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Sync failed");

  if (!isDeviceOffline() && data.run) {
    const runId = sanitizeId(data.run.id);
    setDoc(doc(db, "automation_runs", runId), {
      runId,
      trigger: data.run.trigger === "scheduled" ? "scheduled" : "manual",
      scope: ["all", "website", "youtube"].includes(data.run.scope) ? data.run.scope : "all",
      sourcesScanned: Number(data.run.sourcesScanned) || 0,
      itemsImported: Number(data.run.itemsImported) || 0,
      status: ["success", "partial", "error"].includes(data.run.status)
        ? data.run.status
        : "success",
      summary: String(data.run.summary || "").slice(0, 400),
      createdAt: serverTimestamp(),
    }).catch(() => {});
  }

  emitAdminChanged();
  return data;
}

export async function updateAdminAutomationConfig(patch) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/automation", {
    method: "PATCH",
    headers,
    body: JSON.stringify(patch),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to save automation config");
  return data;
}

// ---------- PUBLIC LIVE NEWS + ADMIN CURATED NEWS ----------
export function loadCachedPublicLiveNews() {
  const list = readLs(LIVE_NEWS_LS_KEY, null);
  return Array.isArray(list)
    ? list.filter((item) => item && !String(item.id || "").startsWith("fallback_live_"))
    : DEFAULT_FALLBACK_LIVE_NEWS;
}

export async function fetchPublicLiveNews(limitCount = 30) {
  try {
    const res = await fetchWithTimeout(`/api/news/live?limit=${limitCount}`, {}, 3000);
    if (!res.ok) return loadCachedPublicLiveNews();
    const data = await res.json();
    const list = Array.isArray(data.articles) ? data.articles : [];
    if (list.length > 0) {
      writeLs(LIVE_NEWS_LS_KEY, list);
      return list;
    }
    return loadCachedPublicLiveNews();
  } catch {
    return loadCachedPublicLiveNews();
  }
}

export function loadCachedAdminNews() {
  const list = readLs(ADMIN_NEWS_LS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export async function fetchAdminNewsList() {
  if (isDeviceOffline()) return loadCachedAdminNews();
  try {
    const snap = await withTimeout(
      getDocs(query(collection(db, "admin_news"), orderBy("updatedAt", "desc"), limit(100))),
      3000
    );
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    writeLs(ADMIN_NEWS_LS_KEY, list);
    return list;
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      console.warn("[adminStore] fetchAdminNewsList:", err);
    }
    return loadCachedAdminNews();
  }
}

export async function saveManagedNewsItem(item) {
  const newsId = sanitizeId(item.newsId || item.id || `news_${Date.now()}`);
  const payload = {
    newsId,
    title: String(item.title || "").trim().slice(0, 300),
    snippet: String(item.snippet || "").trim().slice(0, 600),
    body: String(item.body || item.snippet || "").trim().slice(0, 8000),
    category: String(item.category || "Headline").trim().slice(0, 40) || "Headline",
    league: String(item.league || "EPL").slice(0, 80),
    source: String(item.source || "My Football News").slice(0, 120),
    sourceUrl: String(item.sourceUrl || "").slice(0, 2048),
    image: String(item.image || "").slice(0, 2048),
    featured: Boolean(item.featured),
    status: ["published", "draft", "archived"].includes(item.status) ? item.status : "published",
  };

  const current = loadCachedAdminNews();
  const next = [{ id: newsId, ...payload, updatedAt: Date.now() }, ...current.filter((n) => (n.newsId || n.id) !== newsId)];
  writeLs(ADMIN_NEWS_LS_KEY, next);
  emitAdminChanged();

  if (!isDeviceOffline()) {
    const ref = doc(db, "admin_news", newsId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const { newsId: _omit, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }
  return { id: newsId, ...payload };
}

export async function deleteManagedNewsItem(newsId) {
  const cid = sanitizeId(newsId);
  const next = loadCachedAdminNews().filter((n) => (n.newsId || n.id) !== cid);
  writeLs(ADMIN_NEWS_LS_KEY, next);
  emitAdminChanged();
  if (!isDeviceOffline()) {
    await deleteDoc(doc(db, "admin_news", cid));
  }
}

// ---------- AD PLACEMENTS (Reads in App + Full CRUD in Admin Panel) ----------
function ensureVideoDefaultsPresent(list = []) {
  const base = Array.isArray(list) && list.length > 0 ? [...list] : [...DEFAULT_AD_PLACEMENTS];
  const alreadySeeded = readLs(AD_PLACEMENTS_VIDEO_SEED_KEY, false);
  const existingIds = new Set(base.map((p) => p.placementId || p.id));
  const videoDefaults = DEFAULT_AD_PLACEMENTS.filter(
    (d) => d.placementId === "videos_inline_ad" || d.placementId === "videos_screen_cover_ad"
  );
  let changed = false;
  if (!alreadySeeded) {
    for (const def of videoDefaults) {
      if (!existingIds.has(def.placementId)) {
        base.push(def);
        existingIds.add(def.placementId);
        changed = true;
      }
    }
    writeLs(AD_PLACEMENTS_VIDEO_SEED_KEY, true);
    if (changed) writeLs(AD_PLACEMENTS_LS_KEY, base);
  }
  return base;
}

export function loadCachedAdPlacements() {
  const stored = readLs(AD_PLACEMENTS_LS_KEY, null);
  const resolved = Array.isArray(stored) && stored.length > 0 ? stored : DEFAULT_AD_PLACEMENTS;
  return ensureVideoDefaultsPresent(resolved);
}

export async function fetchAdPlacements() {
  if (isDeviceOffline()) return loadCachedAdPlacements();
  try {
    const snap = await withTimeout(getDocs(collection(db, "ad_placements")), 3000);
    if (snap.empty) {
      return loadCachedAdPlacements();
    }
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const existingIds = new Set(list.map((p) => p.placementId || p.id));
    const missingVideoDefaults = DEFAULT_AD_PLACEMENTS.filter(
      (d) =>
        (d.placementId === "videos_inline_ad" || d.placementId === "videos_screen_cover_ad") &&
        !existingIds.has(d.placementId)
    );
    const merged = [...list, ...missingVideoDefaults];
    writeLs(AD_PLACEMENTS_LS_KEY, merged);
    writeLs(AD_PLACEMENTS_VIDEO_SEED_KEY, true);
    return merged;
  } catch {
    return loadCachedAdPlacements();
  }
}

export async function saveAdPlacement(item) {
  const placementId = sanitizeId(item.placementId || item.id || item.name || `ad_${Date.now()}`);
  const payload = {
    placementId,
    name: String(item.name || "Ad Placement").trim().slice(0, 120),
    screen: ["Home", "News Feed", "Article", "Matches", "Videos", "Stats"].includes(item.screen)
      ? item.screen
      : "Home",
    format: ["Banner", "Native", "Video"].includes(item.format) ? item.format : "Banner",
    position: ["Top of Screen", "Inline Feed", "Bottom of Screen", "Sticky Footer", "Full Screen"].includes(item.position)
      ? item.position
      : "Top of Screen",
    network: ["AdMob", "Google AdSense", "Meta Audience Network", "Direct Sponsor"].includes(item.network)
      ? item.network
      : "AdMob",
    unitId: String(item.unitId || "").slice(0, 160),
    brandTitle: String(item.brandTitle || "Your Brand Here").slice(0, 100),
    ctaLabel: String(item.ctaLabel || "Learn More").slice(0, 40),
    targetUrl: String(item.targetUrl || "").slice(0, 2048),
    status: item.status === "inactive" ? "inactive" : "active",
    impressions: Math.max(0, Number(item.impressions) || 0),
    clicks: Math.max(0, Number(item.clicks) || 0),
    revenue: Math.max(0, Number(item.revenue) || 0),
  };

  const current = loadCachedAdPlacements();
  const next = [
    { id: placementId, ...payload },
    ...current.filter((p) => (p.placementId || p.id) !== placementId),
  ];
  writeLs(AD_PLACEMENTS_LS_KEY, next);
  emitAdminChanged();

  if (!isDeviceOffline()) {
    const ref = doc(db, "ad_placements", placementId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const { placementId: _omit, ...updatable } = payload;
      await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }
  return { id: placementId, ...payload };
}

export async function deleteAdPlacement(placementId) {
  const pid = sanitizeId(placementId);
  const next = loadCachedAdPlacements().filter((p) => (p.placementId || p.id) !== pid);
  writeLs(AD_PLACEMENTS_LS_KEY, next);
  emitAdminChanged();
  if (!isDeviceOffline()) {
    await deleteDoc(doc(db, "ad_placements", pid));
  }
}

// ---------- NOTIFICATIONS ----------
export function loadCachedBroadcastNotifications() {
  const list = readLs(ADMIN_NOTIFS_LS_KEY, []);
  return Array.isArray(list) ? list : [];
}

export async function fetchBroadcastNotifications() {
  if (isDeviceOffline()) return loadCachedBroadcastNotifications();
  try {
    const snap = await withTimeout(
      getDocs(query(collection(db, "admin_notifications"), orderBy("createdAt", "desc"), limit(30))),
      3000
    );
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    writeLs(ADMIN_NOTIFS_LS_KEY, list);
    return list;
  } catch {
    return loadCachedBroadcastNotifications();
  }
}

export async function createBroadcastNotification(item) {
  const notifId = sanitizeId(`notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const payload = {
    notifId,
    title: String(item.title || "").trim().slice(0, 160),
    message: String(item.message || "").trim().slice(0, 500),
    audience: ["all", "subscribers", "epl", "laliga", "uefa"].includes(item.audience)
      ? item.audience
      : "all",
    priority: item.priority === "breaking" ? "breaking" : "normal",
    active: item.active !== false,
  };
  const current = loadCachedBroadcastNotifications();
  writeLs(ADMIN_NOTIFS_LS_KEY, [{ id: notifId, ...payload, createdAt: Date.now() }, ...current]);
  emitAdminChanged();

  if (!isDeviceOffline()) {
    await setDoc(doc(db, "admin_notifications", notifId), {
      ...payload,
      createdAt: serverTimestamp(),
    });
  }
  return { id: notifId, ...payload };
}

export async function deleteBroadcastNotification(notifId) {
  const nid = sanitizeId(notifId);
  const next = loadCachedBroadcastNotifications().filter((n) => (n.notifId || n.id) !== nid);
  writeLs(ADMIN_NOTIFS_LS_KEY, next);
  emitAdminChanged();
  if (!isDeviceOffline()) {
    await deleteDoc(doc(db, "admin_notifications", nid));
  }
}

// ---------- AUDIENCE, FEEDBACK & SYSTEM SETTINGS ----------
export async function fetchRegisteredUsersForAdmin() {
  if (isDeviceOffline()) return [];
  try {
    const snap = await getDocs(query(collection(db, "users"), limit(100)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
}

export async function fetchFeedbackSubmissionsForAdmin() {
  if (isDeviceOffline()) return [];
  try {
    const snap = await getDocs(
      query(collection(db, "feedback_submissions"), orderBy("createdAt", "desc"), limit(80))
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
}

export async function fetchAdminRolesList() {
  if (isDeviceOffline()) return [];
  try {
    const snap = await getDocs(collection(db, "admins"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
}

export async function saveAdminRole({ uid, email, role = "editor", active = true }) {
  const cleanUid = sanitizeId(uid);
  const payload = {
    uid: cleanUid,
    email: String(email || "").trim().slice(0, 256),
    role: ["super_admin", "editor", "moderator"].includes(role) ? role : "editor",
    active: Boolean(active),
    addedBy: auth.currentUser?.uid || "super_admin",
  };
  const ref = doc(db, "admins", cleanUid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, {
      email: payload.email,
      role: payload.role,
      active: payload.active,
      addedBy: payload.addedBy,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  return payload;
}

export async function removeAdminRole(uid) {
  await deleteDoc(doc(db, "admins", sanitizeId(uid)));
}

export async function fetchAdminGlobalSettings(settingId = "public_app") {
  if (isDeviceOffline()) return null;
  try {
    const snap = await getDoc(doc(db, "admin_settings", sanitizeId(settingId)));
    return snap.exists() ? snap.data() : null;
  } catch {
    return null;
  }
}

export async function saveAdminGlobalSettings(settingId = "public_app", fields = {}) {
  const sid = sanitizeId(settingId);
  const payload = {
    settingId: sid,
    appTitle: String(fields.appTitle || "My Football News").slice(0, 100),
    maintenanceMode: Boolean(fields.maintenanceMode),
    autoIngestWebsites: fields.autoIngestWebsites !== false,
    autoCurateVideos: fields.autoCurateVideos !== false,
    crawlCadenceMinutes: Math.max(1, Math.min(1440, Number(fields.crawlCadenceMinutes) || 15)),
    adsEnabled: fields.adsEnabled !== false,
    adMobAppId: String(fields.adMobAppId || "").slice(0, 160),
    adSensePublisherId: String(fields.adSensePublisherId || "").slice(0, 160),
    globalAdCapPerScreen: Math.max(0, Math.min(20, Number(fields.globalAdCapPerScreen) || 3)),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, "admin_settings", sid), payload, { merge: true });
  return payload;
}

// ---------- HOMEPAGE TOP CATEGORIES (Top Liners Bar) ----------
function normalizeHomeCategoryItem(item, index = 0) {
  const label = String(item?.label || "").trim().slice(0, 40) || "Category";
  const categoryId = sanitizeId(item?.categoryId || item?.id || `cat_${label}_${index}`);
  const placement = item?.placement === "transfers_menu" ? "transfers_menu" : "top";
  const matchType = ["all", "tag", "league", "keyword"].includes(item?.matchType)
    ? item.matchType
    : "keyword";
  const matchValue =
    matchType === "all"
      ? ""
      : String(item?.matchValue ?? label).trim().slice(0, 80);
  return {
    id: categoryId,
    categoryId,
    label,
    order: Math.max(0, Math.min(1000, Number.isFinite(Number(item?.order)) ? Number(item.order) : index)),
    placement,
    matchType,
    matchValue,
    active: item?.active !== false,
    isDefault: Boolean(item?.isDefault),
  };
}

function sortCategoriesList(list) {
  return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function loadCachedHomeCategories() {
  const webCats = loadCachedWebsiteCategories();
  if (Array.isArray(webCats) && webCats.length > 0) {
    return webCats;
  }
  const stored = readLs(ADMIN_CATEGORIES_LS_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) {
    return sortCategoriesList(stored.map((c, idx) => normalizeHomeCategoryItem(c, idx)));
  }
  return DEFAULT_HOME_CATEGORIES;
}

export async function fetchHomeCategories() {
  try {
    const webCats = await fetchWebsiteCategories(false);
    if (Array.isArray(webCats) && webCats.length > 0) {
      writeLs(ADMIN_CATEGORIES_LS_KEY, webCats);
      return webCats;
    }
  } catch {
    // fall through to cached / firestore fallback
  }
  if (isDeviceOffline()) return loadCachedHomeCategories();
  try {
    const snap = await withTimeout(
      getDocs(query(collection(db, "admin_categories"), orderBy("order", "asc"))),
      3000
    );
    if (snap.empty) {
      return loadCachedHomeCategories();
    }
    const list = sortCategoriesList(
      snap.docs.map((d, idx) => normalizeHomeCategoryItem({ id: d.id, ...d.data() }, idx))
    );
    writeLs(ADMIN_CATEGORIES_LS_KEY, list);
    return list;
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      console.warn("[adminStore] fetchHomeCategories:", err);
    }
    return loadCachedHomeCategories();
  }
}

export async function saveHomeCategory(item) {
  const current = loadCachedHomeCategories();
  const existingIdx = current.findIndex(
    (c) => (c.categoryId || c.id) === (item?.categoryId || item?.id)
  );
  const fallbackOrder = existingIdx >= 0 ? current[existingIdx].order : current.length;
  const payload = normalizeHomeCategoryItem(
    {
      ...item,
      order: item?.order !== undefined && item?.order !== null ? item.order : fallbackOrder,
    },
    fallbackOrder
  );

  const next = sortCategoriesList([
    ...current.filter((c) => (c.categoryId || c.id) !== payload.categoryId),
    payload,
  ]);
  writeLs(ADMIN_CATEGORIES_LS_KEY, next);
  emitAdminChanged();

  if (!isDeviceOffline()) {
    try {
      const ref = doc(db, "admin_categories", payload.categoryId);
      const snap = await getDoc(ref);
      const { id: _omitId, ...docFields } = payload;
      if (snap.exists()) {
        const { categoryId: _omitCatId, ...updatable } = docFields;
        await updateDoc(ref, { ...updatable, updatedAt: serverTimestamp() });
      } else {
        await setDoc(ref, {
          ...docFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.WRITE, `admin_categories/${payload.categoryId}`);
      }
    }
  }
  return payload;
}

export async function deleteHomeCategory(categoryId) {
  const cid = sanitizeId(categoryId);
  const current = loadCachedHomeCategories();
  const next = sortCategoriesList(
    current
      .filter((c) => (c.categoryId || c.id) !== cid)
      .map((c, idx) => ({ ...c, order: idx }))
  );
  writeLs(ADMIN_CATEGORIES_LS_KEY, next);
  emitAdminChanged();

  if (!isDeviceOffline()) {
    try {
      await deleteDoc(doc(db, "admin_categories", cid));
    } catch (err) {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.DELETE, `admin_categories/${cid}`);
      }
    }
  }
  return next;
}

export async function reorderHomeCategories(orderedList) {
  const normalized = orderedList.map((c, idx) =>
    normalizeHomeCategoryItem({ ...c, order: idx }, idx)
  );
  writeLs(ADMIN_CATEGORIES_LS_KEY, normalized);
  emitAdminChanged();

  if (!isDeviceOffline()) {
    try {
      const batch = writeBatch(db);
      for (const cat of normalized) {
        const ref = doc(db, "admin_categories", cat.categoryId);
        const snap = await getDoc(ref);
        const { id: _omitId, ...docFields } = cat;
        if (snap.exists()) {
          const { categoryId: _omitCatId, ...updatable } = docFields;
          batch.update(ref, { ...updatable, updatedAt: serverTimestamp() });
        } else {
          batch.set(ref, {
            ...docFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.WRITE, "admin_categories");
      }
    }
  }
  return normalized;
}

export async function resetHomeCategoriesToDefault() {
  const current = loadCachedHomeCategories();
  writeLs(ADMIN_CATEGORIES_LS_KEY, DEFAULT_HOME_CATEGORIES);
  emitAdminChanged();

  if (!isDeviceOffline()) {
    try {
      const batch = writeBatch(db);
      const defaultIds = new Set(DEFAULT_HOME_CATEGORIES.map((d) => d.categoryId));
      for (const old of current) {
        const oid = old.categoryId || old.id;
        if (oid && !defaultIds.has(oid)) {
          batch.delete(doc(db, "admin_categories", oid));
        }
      }
      for (const def of DEFAULT_HOME_CATEGORIES) {
        const ref = doc(db, "admin_categories", def.categoryId);
        const snap = await getDoc(ref);
        const { id: _omitId, ...docFields } = def;
        if (snap.exists()) {
          const { categoryId: _omitCatId, ...updatable } = docFields;
          batch.update(ref, { ...updatable, updatedAt: serverTimestamp() });
        } else {
          batch.set(ref, {
            ...docFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.WRITE, "admin_categories");
      }
    }
  }
  return DEFAULT_HOME_CATEGORIES;
}

// ---------- SERVER MANAGED LEAGUES API (Stats Page + Super Computer Prediction) ----------
export async function fetchAdminLeagues() {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout("/api/admin/leagues", { headers }, 3000);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to load leagues");
  if (Array.isArray(data?.leagues)) {
    setManagedLeaguesLocal(data.leagues);
  }
  return data;
}

export async function lookupAdminLeague(queryText) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(
    `/api/admin/leagues/lookup?q=${encodeURIComponent(queryText || "")}`,
    { headers },
    3000
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "League lookup failed");
  return data.suggestions || [];
}

export async function createAdminLeague(payload) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(
    "/api/admin/leagues",
    {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    },
    4500
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to add league");
  if (Array.isArray(data?.leagues)) {
    setManagedLeaguesLocal(data.leagues);
  }
  void forceSyncOfflineStats();
  void syncOfflineAnalystBundle();
  emitAdminChanged();
  return data;
}

export async function updateAdminLeague(id, patch) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(
    `/api/admin/leagues/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers,
      body: JSON.stringify(patch),
    },
    3000
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to update league");
  if (Array.isArray(data?.leagues)) {
    setManagedLeaguesLocal(data.leagues);
  }
  void forceSyncOfflineStats();
  void syncOfflineAnalystBundle();
  emitAdminChanged();
  return data;
}

export async function deleteAdminLeague(id) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(
    `/api/admin/leagues/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers,
    },
    3000
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to delete league");
  if (Array.isArray(data?.leagues)) {
    setManagedLeaguesLocal(data.leagues);
  }
  emitAdminChanged();
  return data;
}

export async function syncAdminLeague(id) {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(
    `/api/admin/leagues/${encodeURIComponent(id)}/sync`,
    {
      method: "POST",
      headers,
    },
    4500
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to sync league");
  if (Array.isArray(data?.leagues)) {
    setManagedLeaguesLocal(data.leagues);
  }
  void forceSyncOfflineStats();
  void syncOfflineAnalystBundle();
  return data;
}

export async function resetAdminLeagues() {
  const headers = await getAdminAuthHeaders();
  const res = await fetchWithTimeout(
    "/api/admin/leagues/reset",
    {
      method: "POST",
      headers,
    },
    3000
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Failed to reset leagues");
  if (Array.isArray(data?.leagues)) {
    setManagedLeaguesLocal(data.leagues);
  }
  void forceSyncOfflineStats();
  void syncOfflineAnalystBundle();
  emitAdminChanged();
  return data;
}

