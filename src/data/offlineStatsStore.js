import { ensureRosterPhotosOffline } from "@/src/data/offlinePhotoStore";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const DB_NAME = "mfn_offline_stats_db";
const DB_VERSION = 1;
const STORE_NAME = "league_stats";
const META_STORE_NAME = "stats_meta";
const LS_SNAPSHOT_KEY = "mfn_offline_stats_ls_v1";

export const STATS_LEAGUE_LIST = [
  { id: "EPL", label: "EPL" },
  { id: "La Liga", label: "La Liga" },
  { id: "Serie A", label: "Serie A" },
  { id: "Bundesliga", label: "Bundesliga" },
  { id: "Ligue 1", label: "Ligue 1" },
  { id: "Champions League", label: "Champions League" },
  { id: "Saudi Pro League", label: "Saudi Pro League" },
];

const memoryStatsMap = new Map();
const listeners = new Set();
let initPromise = null;
let lastUpdatedIso = null;

function notifyStatsListeners() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber error
    }
  }
}

function makeKey(leagueId, season = "26/27") {
  return `${leagueId || "EPL"}::${season || "26/27"}`;
}

// Synchronously hydrate RAM map from localStorage on module load for instant 0ms first render
(function hydrateSyncFromLocalStorage() {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LS_SNAPSHOT_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.lastUpdatedAt) lastUpdatedIso = parsed.lastUpdatedAt;
    if (parsed?.bundles && typeof parsed.bundles === "object") {
      for (const [k, v] of Object.entries(parsed.bundles)) {
        if (v && Array.isArray(v.table)) {
          memoryStatsMap.set(k, v);
        }
      }
    }
  } catch {
    // ignore invalid snapshot
  }
})();

function saveLocalStorageSnapshot() {
  if (typeof window === "undefined") return;
  try {
    const slim = {};
    for (const [k, v] of memoryStatsMap.entries()) {
      if (k.endsWith("::26/27") && v) {
        slim[k] = v;
      }
    }
    window.localStorage.setItem(
      LS_SNAPSHOT_KEY,
      JSON.stringify({ lastUpdatedAt: lastUpdatedIso, bundles: slim })
    );
  } catch {
    // ignore storage quota errors
  }
}

function openStatsDb() {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(META_STORE_NAME)) {
        db.createObjectStore(META_STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readAllFromIdb() {
  try {
    const db = await openStatsDb();
    return await new Promise((resolve) => {
      const tx = db.transaction([STORE_NAME, META_STORE_NAME], "readonly");
      const bundlesReq = tx.objectStore(STORE_NAME).getAll();
      const metaReq = tx.objectStore(META_STORE_NAME).get("sync");
      tx.oncomplete = () => {
        resolve({
          rows: Array.isArray(bundlesReq.result) ? bundlesReq.result : [],
          meta: metaReq.result || null,
        });
      };
      tx.onerror = () => resolve({ rows: [], meta: null });
    });
  } catch {
    return { rows: [], meta: null };
  }
}

async function persistBundlesToIdb(entries, meta) {
  try {
    const db = await openStatsDb();
    await new Promise((resolve) => {
      const tx = db.transaction([STORE_NAME, META_STORE_NAME], "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const [key, bundle] of entries) {
        if (key && bundle) {
          store.put({ key, bundle });
        }
      }
      if (meta) {
        tx.objectStore(META_STORE_NAME).put({ id: "sync", ...meta });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore IDB write error
  }
}

function prewarmBundleGraphics(bundles) {
  const mediaItems = [];
  for (const b of bundles) {
    if (!b) continue;
    for (const r of b.table || []) {
      if (r.logo) mediaItems.push({ photoUrl: r.logo });
    }
    for (const cat of b.playerStats || []) {
      for (const p of (cat.entries || []).slice(0, 6)) {
        if (p.photoUrl) mediaItems.push({ photoUrl: p.photoUrl });
      }
    }
  }
  if (mediaItems.length > 0) {
    void ensureRosterPhotosOffline(mediaItems.slice(0, 32), {
      maxWaitMs: 2500,
      maxUrls: 32,
      skipDecode: true,
    });
  }
}

export async function syncOfflineStatsBundle(force = false) {
  if (typeof window === "undefined") return;
  try {
    const qs = !force && lastUpdatedIso ? `?since=${encodeURIComponent(lastUpdatedIso)}` : "";
    const res = await fetchWithTimeout(`/api/stats/offline-bundle${qs}`);
    if (!res.ok) return;
    const data = await res.json();
    if (data?.upToDate) return;

    const bundlesMap = data?.bundles && typeof data.bundles === "object" ? data.bundles : {};
    const entries = Object.entries(bundlesMap);
    if (entries.length === 0) return;

    for (const [k, b] of entries) {
      if (b && Array.isArray(b.table)) {
        memoryStatsMap.set(k, b);
      }
    }
    if (data.lastUpdatedAt) {
      lastUpdatedIso = data.lastUpdatedAt;
    }
    saveLocalStorageSnapshot();
    await persistBundlesToIdb(entries, { lastUpdatedAt: lastUpdatedIso });
    notifyStatsListeners();
  } catch {
    // Offline fallback: stay silent and preserve cached bundles
  }
}

export function initOfflineStatsStore() {
  if (typeof window === "undefined") return Promise.resolve();
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const { rows, meta } = await readAllFromIdb();
    let restored = false;
    for (const row of rows) {
      if (row?.key && row?.bundle) {
        memoryStatsMap.set(row.key, row.bundle);
        restored = true;
      }
    }
    if (meta?.lastUpdatedAt) {
      lastUpdatedIso = meta.lastUpdatedAt;
    }
    if (restored) {
      saveLocalStorageSnapshot();
      notifyStatsListeners();
    }
    await syncOfflineStatsBundle(false);
  })();

  return initPromise;
}

export function getOfflineLeagueStats(leagueId = "EPL", season = "26/27") {
  return memoryStatsMap.get(makeKey(leagueId, season)) || null;
}

export async function fetchAndCacheLeagueStats(leagueId = "EPL", season = "26/27", force = false) {
  const key = makeKey(leagueId, season);
  const existing = memoryStatsMap.get(key) || null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return existing;
  }
  try {
    const res = await fetchWithTimeout(
      `/api/stats/league?league=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}${force ? "&force=1" : ""}`
    );
    if (!res.ok) return existing;
    const data = await res.json();
    const bundle = data?.bundle;
    if (bundle && Array.isArray(bundle.table)) {
      memoryStatsMap.set(key, bundle);
      saveLocalStorageSnapshot();
      await persistBundlesToIdb([[key, bundle]], { lastUpdatedAt: bundle.updatedAt });
      prewarmBundleGraphics([bundle]);
      notifyStatsListeners();
      return bundle;
    }
  } catch {
    // Keep offline cached data
  }
  return existing;
}

export async function forceSyncOfflineStats() {
  await syncOfflineStatsBundle(true);
}

export function subscribeOfflineStats(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
