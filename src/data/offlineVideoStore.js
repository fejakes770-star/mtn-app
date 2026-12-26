import { HIGHLIGHT_LEAGUES } from "@/src/data/footballNews";
import { ensureImageUrlsOffline, initOfflinePhotoStore } from "@/src/data/offlinePhotoStore";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const LOCAL_VIDEO_SNAPSHOT_KEY = "mfn_videos_offline_snapshot_v1";
const IDB_NAME = "mfn_offline_videos_db";
const IDB_VERSION = 1;
const STORE_STATE = "video_state";
const STATE_RECORD_KEY = "bundle_v1";
const BUNDLE_STALE_MS = 4 * 60 * 1000;

const listeners = new Set();
let dbPromise = null;
let syncPromise = null;
let lastSyncAt = 0;

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  }
}

function loadLocalSnapshot() {
  if (typeof window === "undefined") {
    return { updatedAt: null, home: [], leagues: {} };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_VIDEO_SNAPSHOT_KEY);
    if (!raw) return { updatedAt: null, home: [], leagues: {} };
    const parsed = JSON.parse(raw);
    return {
      updatedAt: parsed?.updatedAt || null,
      home: Array.isArray(parsed?.home) ? parsed.home : [],
      leagues: parsed?.leagues && typeof parsed.leagues === "object" ? parsed.leagues : {},
    };
  } catch {
    return { updatedAt: null, home: [], leagues: {} };
  }
}

// Hydrate synchronously on cold boot so Home & VideosPage never flash empty/loading
let memoryBundle = loadLocalSnapshot();

function saveLocalSnapshot(bundle) {
  if (typeof window === "undefined" || !bundle) return;
  try {
    const trimmedLeagues = {};
    for (const lg of HIGHLIGHT_LEAGUES) {
      const entry = bundle.leagues?.[lg];
      if (entry?.videos?.length > 0) {
        trimmedLeagues[lg] = {
          videos: entry.videos.slice(0, 18),
          hasMore: Boolean(entry.hasMore),
          loaded: true,
        };
      }
    }
    window.localStorage.setItem(
      LOCAL_VIDEO_SNAPSHOT_KEY,
      JSON.stringify({
        updatedAt: bundle.updatedAt || new Date().toISOString(),
        home: Array.isArray(bundle.home) ? bundle.home.slice(0, 16) : [],
        leagues: trimmedLeagues,
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

function openVideoDb() {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_STATE)) {
          db.createObjectStore(STORE_STATE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function readFromIdb() {
  const db = await openVideoDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_STATE], "readonly");
      const req = tx.objectStore(STORE_STATE).get(STATE_RECORD_KEY);
      let val = null;
      req.onsuccess = () => {
        val = req.result || null;
      };
      tx.oncomplete = () => resolve(val);
      tx.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdb(bundle) {
  const db = await openVideoDb();
  if (!db || !bundle) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_STATE], "readwrite");
      tx.objectStore(STORE_STATE).put({
        key: STATE_RECORD_KEY,
        ...bundle,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function warmThumbnailsForVideos(videos = [], maxCount = 8) {
  if (!Array.isArray(videos) || videos.length === 0) return;
  const urls = videos
    .slice(0, maxCount)
    .map((v) => String(v?.image || "").trim())
    .filter(Boolean);
  if (urls.length > 0) {
    void ensureImageUrlsOffline(urls, { skipDecode: true, maxUrls: maxCount });
  }
}

function mergeVideosUnique(existing = [], incoming = [], replaceFirst = false) {
  const base = replaceFirst ? [] : existing;
  const seen = new Set(base.map((v) => v.id));
  const merged = [...base];
  for (const item of incoming) {
    if (item?.id && !seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export function getCachedHomeVideos() {
  return Array.isArray(memoryBundle.home) ? memoryBundle.home : [];
}

export function getCachedAllLeaguesData() {
  const out = {};
  for (const lg of HIGHLIGHT_LEAGUES) {
    const entry = memoryBundle.leagues?.[lg];
    if (entry && Array.isArray(entry.videos) && entry.videos.length > 0) {
      out[lg] = {
        videos: entry.videos,
        hasMore: Boolean(entry.hasMore),
        loaded: true,
      };
    }
  }
  return out;
}

export function getCachedLeagueFeed(league) {
  const entry = memoryBundle.leagues?.[league];
  if (entry && Array.isArray(entry.videos)) {
    return {
      videos: entry.videos,
      hasMore: Boolean(entry.hasMore),
      loaded: entry.videos.length > 0 || Boolean(entry.loaded),
    };
  }
  return { videos: [], hasMore: true, loaded: false };
}

export async function preloadOfflineVideos(force = false) {
  if (typeof window === "undefined") return memoryBundle;
  void initOfflinePhotoStore();

  // Hydrate richer IndexedDB store first if memory was empty or smaller
  const idbStored = await readFromIdb();
  if (idbStored && (idbStored.home?.length || 0) > (memoryBundle.home?.length || 0)) {
    memoryBundle = {
      updatedAt: idbStored.updatedAt || memoryBundle.updatedAt,
      home: Array.isArray(idbStored.home) ? idbStored.home : memoryBundle.home,
      leagues: idbStored.leagues || memoryBundle.leagues,
    };
    saveLocalSnapshot(memoryBundle);
    notifyListeners();
  }

  if (!force && lastSyncAt > 0 && Date.now() - lastSyncAt < BUNDLE_STALE_MS) {
    return memoryBundle;
  }
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    try {
      const res = await fetchWithTimeout("/api/videos/offline-bundle?limit=18");
      if (!res.ok) return memoryBundle;
      const data = await res.json();
      const nextLeagues = { ...memoryBundle.leagues };

      for (const lg of HIGHLIGHT_LEAGUES) {
        const incoming = data?.leagues?.[lg];
        if (incoming && Array.isArray(incoming.videos) && incoming.videos.length > 0) {
          const prevVideos = nextLeagues[lg]?.videos || [];
          const merged = mergeVideosUnique(prevVideos, incoming.videos, true);
          // Keep any extra scrolled items beyond the bundle tail
          const extraTail = prevVideos.filter(
            (pv) => !merged.some((mv) => mv.id === pv.id)
          );
          nextLeagues[lg] = {
            videos: [...merged, ...extraTail].slice(0, 48),
            hasMore: Boolean(incoming.hasMore),
            loaded: true,
          };
        }
      }

      const nextHome =
        Array.isArray(data?.home) && data.home.length > 0
          ? data.home
          : memoryBundle.home;

      memoryBundle = {
        updatedAt: data?.updatedAt || new Date().toISOString(),
        home: nextHome,
        leagues: nextLeagues,
      };
      lastSyncAt = Date.now();
      saveLocalSnapshot(memoryBundle);
      void writeToIdb(memoryBundle);
      notifyListeners();

      // Gently warm only visible Home video thumbnails without decoding 72 images into RAM
      warmThumbnailsForVideos(nextHome, 8);
    } catch {
      // Offline mode: keep cached videos & thumbnails intact
    } finally {
      syncPromise = null;
    }
    return memoryBundle;
  })();

  return syncPromise;
}

export async function fetchAndCacheHomeVideos(limit = 12) {
  try {
    const res = await fetchWithTimeout(`/api/videos/home?limit=${limit}`);
    if (!res.ok) return getCachedHomeVideos();
    const data = await res.json();
    if (Array.isArray(data?.videos) && data.videos.length > 0) {
      memoryBundle = {
        ...memoryBundle,
        updatedAt: new Date().toISOString(),
        home: data.videos,
      };
      saveLocalSnapshot(memoryBundle);
      void writeToIdb(memoryBundle);
      warmThumbnailsForVideos(data.videos, 16);
      notifyListeners();
      return data.videos;
    }
  } catch {
    // Offline fallback
  }
  return getCachedHomeVideos();
}

export async function fetchAndCacheLeagueVideos(
  league,
  offset = 0,
  limit = 12,
  expand = false
) {
  const isFirst = offset === 0;
  try {
    const params = new URLSearchParams({
      league,
      offset: String(offset),
      limit: String(limit),
    });
    if (expand) params.set("expand", "1");

    const res = await fetchWithTimeout(`/api/videos?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const incoming = Array.isArray(data?.videos) ? data.videos : [];
    const existing = isFirst ? [] : memoryBundle.leagues?.[league]?.videos || [];
    const merged = mergeVideosUnique(existing, incoming, isFirst);

    const nextEntry = {
      videos: merged.length > 0 ? merged : memoryBundle.leagues?.[league]?.videos || [],
      hasMore: Boolean(data?.hasMore),
      loaded: true,
    };

    memoryBundle = {
      ...memoryBundle,
      updatedAt: new Date().toISOString(),
      leagues: {
        ...memoryBundle.leagues,
        [league]: nextEntry,
      },
    };
    saveLocalSnapshot(memoryBundle);
    void writeToIdb(memoryBundle);
    warmThumbnailsForVideos(incoming, 8);
    notifyListeners();
    return { ...nextEntry, ok: true };
  } catch {
    const fallback = getCachedLeagueFeed(league);
    return { ...fallback, ok: false };
  }
}

export async function refreshLeagueVideosOffline(league) {
  const res = await fetchWithTimeout("/api/videos/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ league }),
  });
  if (!res.ok) throw new Error("Refresh failed");
  const data = await res.json();
  const incoming = Array.isArray(data?.videos) ? data.videos : [];
  const nextEntry = {
    videos: incoming,
    hasMore: Boolean(data?.hasMore),
    loaded: true,
  };
  memoryBundle = {
    ...memoryBundle,
    updatedAt: new Date().toISOString(),
    leagues: {
      ...memoryBundle.leagues,
      [league]: nextEntry,
    },
  };
  saveLocalSnapshot(memoryBundle);
  void writeToIdb(memoryBundle);
  warmThumbnailsForVideos(incoming, 8);
  notifyListeners();
  return nextEntry;
}

export function subscribeOfflineVideos(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
