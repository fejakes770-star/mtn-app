import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const IDB_NAME = "mfn_offline_clubs_db";
const IDB_VERSION = 1;
const STORE_CLUBS = "clubs";
const STORE_META = "meta";
const META_KEY = "sync_state";
const LOCAL_META_LS_KEY = "mfn_clubs_offline_meta_v1";
const SIX_DAYS_MS = 6 * 24 * 60 * 60 * 1000;
const BUNDLE_SCHEMA_VERSION = 1;

let dbPromise = null;
let initPromise = null;
let syncPromise = null;
let appointedTimer = null;

let clubsById = new Map();
let clubsByName = new Map();
let syncMeta = loadFallbackMeta();
const listeners = new Set();

function normalizeText(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function loadFallbackMeta() {
  if (typeof window === "undefined") {
    return { version: 0, lastUpdatedAt: null, nextUpdateAt: null, totalStoredClubs: 0 };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_META_LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return { version: 0, lastUpdatedAt: null, nextUpdateAt: null, totalStoredClubs: 0 };
}

function saveFallbackMeta(meta) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_META_LS_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber error
    }
  }
}

function rebuildMemoryIndexes(list) {
  const nextById = new Map();
  const nextByName = new Map();
  for (const c of list) {
    if (!c?.id) continue;
    nextById.set(c.id, c);
    if (c.name) {
      nextByName.set(normalizeText(c.name), c);
    }
  }
  clubsById = nextById;
  clubsByName = nextByName;
}

function openDatabase() {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CLUBS)) {
          db.createObjectStore(STORE_CLUBS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: "key" });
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

async function readAllFromIdb() {
  const db = await openDatabase();
  if (!db) return { clubs: [], meta: null };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_CLUBS, STORE_META], "readonly");
      const cReq = tx.objectStore(STORE_CLUBS).getAll();
      const mReq = tx.objectStore(STORE_META).get(META_KEY);

      let clubs = [];
      let meta = null;

      cReq.onsuccess = () => {
        clubs = Array.isArray(cReq.result) ? cReq.result : [];
      };
      mReq.onsuccess = () => {
        meta = mReq.result || null;
      };
      tx.oncomplete = () => resolve({ clubs, meta });
      tx.onerror = () => resolve({ clubs: [], meta: null });
    } catch {
      resolve({ clubs: [], meta: null });
    }
  });
}

async function writeBundleToIdb(clubs, meta, replaceAll = true) {
  const db = await openDatabase();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_CLUBS, STORE_META], "readwrite");
      const cStore = tx.objectStore(STORE_CLUBS);
      const mStore = tx.objectStore(STORE_META);

      if (replaceAll) {
        cStore.clear();
      }
      for (const c of clubs) {
        if (c?.id) cStore.put(c);
      }
      if (meta) {
        mStore.put({ key: META_KEY, ...meta });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function isSyncDue(meta, currentCount) {
  if (currentCount < 20) return true;
  if (!meta || meta.version !== BUNDLE_SCHEMA_VERSION) return true;
  if (!meta.nextUpdateAt) return true;
  const nextTs = Date.parse(meta.nextUpdateAt);
  if (Number.isNaN(nextTs)) return true;
  return Date.now() >= nextTs;
}

function scheduleNextAppointedSync() {
  if (typeof window === "undefined") return;
  if (appointedTimer) {
    clearTimeout(appointedTimer);
    appointedTimer = null;
  }
  const nextTs = syncMeta?.nextUpdateAt ? Date.parse(syncMeta.nextUpdateAt) : NaN;
  const targetTs = !Number.isNaN(nextTs) ? nextTs : Date.now() + SIX_DAYS_MS;
  const remaining = Math.max(60_000, targetTs - Date.now());
  const delay = Math.min(remaining, 6 * 60 * 60 * 1000);
  appointedTimer = setTimeout(() => {
    if (isSyncDue(syncMeta, clubsById.size)) {
      void syncOfflineClubsFromAgent(true);
    } else {
      scheduleNextAppointedSync();
    }
  }, delay);
}

export async function syncOfflineClubsFromAgent(forceCheck = false) {
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    try {
      const needSync = forceCheck || isSyncDue(syncMeta, clubsById.size);
      if (!needSync) {
        scheduleNextAppointedSync();
        return;
      }

      const since = clubsById.size >= 20 && syncMeta?.lastUpdatedAt ? syncMeta.lastUpdatedAt : "";
      const url = since
        ? `/api/clubs/offline-bundle?since=${encodeURIComponent(since)}`
        : "/api/clubs/offline-bundle";

      const res = await fetchWithTimeout(url);
      if (!res.ok) return;
      const data = await res.json();

      if (data.upToDate && clubsById.size >= 20) {
        const nextMeta = {
          version: data.version || BUNDLE_SCHEMA_VERSION,
          lastUpdatedAt: data.lastUpdatedAt || syncMeta?.lastUpdatedAt || new Date().toISOString(),
          nextUpdateAt: data.nextUpdateAt || new Date(Date.now() + SIX_DAYS_MS).toISOString(),
          totalStoredClubs: clubsById.size,
          syncedAt: new Date().toISOString(),
        };
        syncMeta = nextMeta;
        saveFallbackMeta(nextMeta);
        await writeBundleToIdb([], nextMeta, false);
        scheduleNextAppointedSync();
        notifyListeners();
        return;
      }

      if (Array.isArray(data.clubs) && data.clubs.length > 0) {
        const bundleMap = new Map(data.clubs.map((c) => [c.id, c]));
        for (const [id, existing] of clubsById.entries()) {
          if (!bundleMap.has(id)) bundleMap.set(id, existing);
        }
        const mergedList = Array.from(bundleMap.values());
        rebuildMemoryIndexes(mergedList);

        const nextMeta = {
          version: data.version || BUNDLE_SCHEMA_VERSION,
          lastUpdatedAt: data.lastUpdatedAt || new Date().toISOString(),
          nextUpdateAt: data.nextUpdateAt || new Date(Date.now() + SIX_DAYS_MS).toISOString(),
          totalStoredClubs: mergedList.length,
          syncedAt: new Date().toISOString(),
        };
        syncMeta = nextMeta;
        saveFallbackMeta(nextMeta);
        await writeBundleToIdb(mergedList, nextMeta, true);
        scheduleNextAppointedSync();
        notifyListeners();
      }
    } catch {
      // Offline mode: retain cached club records
    } finally {
      syncPromise = null;
    }
  })();

  return syncPromise;
}

export async function initOfflineClubStore() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const { clubs, meta } = await readAllFromIdb();
    if (clubs.length > 0) {
      rebuildMemoryIndexes(clubs);
      if (meta) {
        syncMeta = meta;
        saveFallbackMeta(meta);
      }
      notifyListeners();
    }

    if (isSyncDue(syncMeta, clubsById.size)) {
      await syncOfflineClubsFromAgent(true);
    } else {
      scheduleNextAppointedSync();
    }
  })();

  return initPromise;
}

export function upsertOfflineClubs(list = []) {
  if (!Array.isArray(list) || list.length === 0) return;
  let changed = false;
  const toPersist = [];

  for (const c of list) {
    if (!c?.id) continue;
    const prev = clubsById.get(c.id);
    if (!prev || prev.profileSyncedAt !== c.profileSyncedAt || prev.updatedAt !== c.updatedAt) {
      const merged = prev ? { ...prev, ...c } : c;
      clubsById.set(c.id, merged);
      toPersist.push(merged);
      changed = true;
    }
  }

  if (changed) {
    rebuildMemoryIndexes(Array.from(clubsById.values()));
    void writeBundleToIdb(toPersist, syncMeta, false);
    notifyListeners();
  }
}

export function subscribeOfflineClubs(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function getOfflineClubProfile(clubId, clubName = "") {
  if (clubId && clubsById.has(clubId)) {
    return clubsById.get(clubId);
  }
  const key = normalizeText(clubName);
  if (key && clubsByName.has(key)) {
    return clubsByName.get(key);
  }
  if (key) {
    for (const [k, v] of clubsByName.entries()) {
      if (k.includes(key) || key.includes(k)) return v;
    }
  }
  return null;
}

export async function fetchAndCacheClubProfile(clubOrMeta, signal, force = false) {
  const clubId = typeof clubOrMeta === "string" ? clubOrMeta : clubOrMeta?.id;
  const clubName = typeof clubOrMeta === "object" ? clubOrMeta?.name : "";
  const league = typeof clubOrMeta === "object" ? clubOrMeta?.league : "";
  const clubColor = typeof clubOrMeta === "object" ? clubOrMeta?.clubColor || clubOrMeta?.color : "";

  const existing = getOfflineClubProfile(clubId, clubName);
  const isStale =
    force ||
    !existing?.profileSyncedAt ||
    Date.now() - Date.parse(existing.profileSyncedAt) >= SIX_DAYS_MS;

  if (existing && !isStale) {
    return existing;
  }

  try {
    const params = new URLSearchParams();
    if (clubId) params.set("clubId", clubId);
    if (clubName) params.set("clubName", clubName);
    if (league) params.set("league", league);
    if (clubColor) params.set("clubColor", clubColor);
    if (force) params.set("force", "1");

    const res = await fetchWithTimeout(`/api/clubs/profile?${params.toString()}`, { signal });
    if (!res.ok) return existing;
    const data = await res.json();
    if (data?.club) {
      upsertOfflineClubs([data.club]);
      return data.club;
    }
  } catch {
    // Offline fallback: return cached club profile
  }
  return existing;
}

export async function refreshOfflineClubProfile(clubId, clubName = "") {
  return fetchAndCacheClubProfile({ id: clubId, name: clubName }, undefined, true);
}
