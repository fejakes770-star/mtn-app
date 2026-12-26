import { loadFollowState, subscribeFollowState } from "@/src/data/followStorage";
import {
  ensureRosterPhotosOffline,
  hasAllRosterPhotosStored,
  initOfflinePhotoStore,
} from "@/src/data/offlinePhotoStore";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const IDB_NAME = "mfn_offline_players_db";
const IDB_VERSION = 1;
const STORE_PLAYERS = "players";
const STORE_META = "meta";
const META_KEY = "sync_state";
const LOCAL_META_LS_KEY = "mfn_players_offline_meta_v1";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const BUNDLE_SCHEMA_VERSION = 8;

const DEFAULT_PREWARM_CLUB_IDS = [
  "epl-man-utd",
  "epl-man-city",
  "epl-liverpool",
  "epl-arsenal",
  "epl-chelsea",
  "laliga-real-madrid",
  "laliga-fc-barcelona",
  "bl-bayern-munich",
  "l1-psg",
  "seriea-inter-milan",
  "seriea-ac-milan",
  "seriea-juventus",
  "spl-al-nassr",
  "spl-al-hilal",
];

const LEAGUE_ORDER = [
  "EPL",
  "La Liga",
  "Serie A",
  "Bundesliga",
  "Ligue 1",
  "Saudi Pro League",
  "MLS",
  "Süper Lig",
  "Brasileirão",
  "Liga Portugal",
  "Eredivisie",
  "Championship",
  "Liga MX",
  "Argentine Primera",
  "Scottish Premiership",
];

let dbPromise = null;
let initPromise = null;
let syncPromise = null;
let prewarmPromise = null;
let followSubAttached = false;
let appointedTimer = null;

// Fast synchronous in-memory indexes hydrated from IndexedDB
let playersById = new Map();
let playersByClubId = new Map();
let playersByClubName = new Map();
let playersByLeague = new Map();
let allPlayersSorted = [];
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

function slugify(value = "") {
  return normalizeText(value).replace(/\s+/g, "-");
}

function rankSort(a, b) {
  if ((b.hotRank || 0) !== (a.hotRank || 0)) return (b.hotRank || 0) - (a.hotRank || 0);
  if ((b.marketValue || 0) !== (a.marketValue || 0)) {
    return (b.marketValue || 0) - (a.marketValue || 0);
  }
  return String(a.name || "").localeCompare(String(b.name || ""));
}

function loadFallbackMeta() {
  if (typeof window === "undefined") {
    return { version: 0, lastUpdatedAt: null, nextUpdateAt: null, totalStoredPlayers: 0 };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_META_LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return { version: 0, lastUpdatedAt: null, nextUpdateAt: null, totalStoredPlayers: 0 };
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
  const snapshot = getOfflineStoreStatus();
  for (const cb of listeners) {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber error
    }
  }
}

function rebuildMemoryIndexes(list) {
  const nextById = new Map();
  const nextByClubId = new Map();
  const nextByClubName = new Map();
  const nextByLeague = new Map();

  const sorted = [...list].sort(rankSort);
  for (const p of sorted) {
    if (!p?.id) continue;
    nextById.set(p.id, p);

    if (p.clubId) {
      let arr = nextByClubId.get(p.clubId);
      if (!arr) {
        arr = [];
        nextByClubId.set(p.clubId, arr);
      }
      arr.push(p);
    }

    if (p.clubName) {
      const key = normalizeText(p.clubName);
      let arr = nextByClubName.get(key);
      if (!arr) {
        arr = [];
        nextByClubName.set(key, arr);
      }
      arr.push(p);
    }

    if (p.league) {
      let arr = nextByLeague.get(p.league);
      if (!arr) {
        arr = [];
        nextByLeague.set(p.league, arr);
      }
      arr.push(p);
    }
  }

  playersById = nextById;
  playersByClubId = nextByClubId;
  playersByClubName = nextByClubName;
  playersByLeague = nextByLeague;
  allPlayersSorted = sorted;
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
        if (!db.objectStoreNames.contains(STORE_PLAYERS)) {
          const store = db.createObjectStore(STORE_PLAYERS, { keyPath: "id" });
          store.createIndex("clubId", "clubId", { unique: false });
          store.createIndex("league", "league", { unique: false });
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
  if (!db) return { players: [], meta: null };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_PLAYERS, STORE_META], "readonly");
      const pReq = tx.objectStore(STORE_PLAYERS).getAll();
      const mReq = tx.objectStore(STORE_META).get(META_KEY);

      let players = [];
      let meta = null;

      pReq.onsuccess = () => {
        players = Array.isArray(pReq.result) ? pReq.result : [];
      };
      mReq.onsuccess = () => {
        meta = mReq.result || null;
      };
      tx.oncomplete = () => resolve({ players, meta });
      tx.onerror = () => resolve({ players: [], meta: null });
    } catch {
      resolve({ players: [], meta: null });
    }
  });
}

async function writeBundleToIdb(players, meta, replaceAll = true) {
  const db = await openDatabase();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_PLAYERS, STORE_META], "readwrite");
      const pStore = tx.objectStore(STORE_PLAYERS);
      const mStore = tx.objectStore(STORE_META);

      if (replaceAll) {
        pStore.clear();
      }
      for (const p of players) {
        if (p?.id) pStore.put(p);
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
  if (currentCount < 500) return true;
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
  const targetTs = !Number.isNaN(nextTs) ? nextTs : Date.now() + SEVEN_DAYS_MS;
  const remaining = Math.max(60_000, targetTs - Date.now());
  // Clamp to ~6h check chunk so browser sleep/wake reliably triggers right on time
  const delay = Math.min(remaining, 6 * 60 * 60 * 1000);
  appointedTimer = setTimeout(() => {
    if (isSyncDue(syncMeta, allPlayersSorted.length)) {
      void syncOfflinePlayersFromAgent(true);
    } else {
      scheduleNextAppointedSync();
    }
  }, delay);
}

export async function syncOfflinePlayersFromAgent(forceCheck = false) {
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    try {
      const needSync = forceCheck || isSyncDue(syncMeta, allPlayersSorted.length);
      if (!needSync) {
        scheduleNextAppointedSync();
        return getOfflineStoreStatus();
      }

      const since =
        allPlayersSorted.length >= 500 && syncMeta?.lastUpdatedAt
          ? syncMeta.lastUpdatedAt
          : "";
      const url = since
        ? `/api/players/offline-bundle?since=${encodeURIComponent(since)}`
        : "/api/players/offline-bundle";

      const res = await fetchWithTimeout(url);
      if (!res.ok) return getOfflineStoreStatus();
      const data = await res.json();

      if (data.upToDate && allPlayersSorted.length >= 500) {
        const nextMeta = {
          version: data.version || BUNDLE_SCHEMA_VERSION,
          lastUpdatedAt: data.lastUpdatedAt || syncMeta?.lastUpdatedAt || new Date().toISOString(),
          nextUpdateAt:
            data.nextUpdateAt || new Date(Date.now() + SEVEN_DAYS_MS).toISOString(),
          totalStoredPlayers: allPlayersSorted.length,
          leagues: data.leagues || LEAGUE_ORDER,
          syncedAt: new Date().toISOString(),
        };
        syncMeta = nextMeta;
        saveFallbackMeta(nextMeta);
        await writeBundleToIdb([], nextMeta, false);
        scheduleNextAppointedSync();
        notifyListeners();
        return getOfflineStoreStatus();
      }

      if (Array.isArray(data.players) && data.players.length > 0) {
        // Merge any extra discovered World players that aren't in the bundle
        const bundleMap = new Map(data.players.map((p) => [p.id, p]));
        for (const existing of allPlayersSorted) {
          if (existing?.id && !bundleMap.has(existing.id) && existing.league === "World") {
            bundleMap.set(existing.id, existing);
          }
        }
        const mergedList = Array.from(bundleMap.values());
        rebuildMemoryIndexes(mergedList);

        const nextMeta = {
          version: data.version || BUNDLE_SCHEMA_VERSION,
          lastUpdatedAt: data.lastUpdatedAt || new Date().toISOString(),
          nextUpdateAt:
            data.nextUpdateAt || new Date(Date.now() + SEVEN_DAYS_MS).toISOString(),
          totalStoredPlayers: mergedList.length,
          leagues: data.leagues || LEAGUE_ORDER,
          syncedAt: new Date().toISOString(),
        };
        syncMeta = nextMeta;
        saveFallbackMeta(nextMeta);
        await writeBundleToIdb(mergedList, nextMeta, true);
        scheduleNextAppointedSync();
        notifyListeners();
      }
    } catch {
      // Offline mode: retain existing IndexedDB records gracefully
    } finally {
      syncPromise = null;
    }
    return getOfflineStoreStatus();
  })();

  return syncPromise;
}

export async function prewarmClubRostersAndPhotosOffline() {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  if (prewarmPromise) return prewarmPromise;

  prewarmPromise = (async () => {
    try {
      await initOfflinePhotoStore();
      const state = loadFollowState();
      const targetSet = new Set();
      if (state.favoriteClubId) targetSet.add(state.favoriteClubId);
      for (const cid of state.followedClubIds || []) {
        if (cid && !cid.startsWith("cup-")) targetSet.add(cid);
      }
      for (const cid of DEFAULT_PREWARM_CLUB_IDS) {
        targetSet.add(cid);
      }

      const targets = Array.from(targetSet);
      const needsRosterSync = targets.filter((cid) => {
        const list = playersByClubId.get(cid) || [];
        return list.length === 0 || !list.some((m) => Boolean(m.squadSyncedAt));
      });

      // Fetch enriched players + coaches + staff in compact batches of 6 clubs
      for (let i = 0; i < needsRosterSync.length; i += 6) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) break;
        const chunk = needsRosterSync.slice(i, i + 6);
        try {
          const res = await fetchWithTimeout("/api/players/clubs-prefetch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ clubIds: chunk }),
          });
          if (res.ok) {
            const data = await res.json();
            const players = Array.isArray(data?.players) ? data.players : [];
            if (players.length > 0) {
              upsertOfflinePlayers(players);
            }
          }
        } catch {
          // Stop gracefully if network drops mid-prewarm
          break;
        }
      }

      // Store & pre-decode ALL profile pictures for each prewarmed club into IndexedDB
      for (const cid of targets) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) break;
        const roster = getOfflineClubRoster(cid);
        if (roster.length > 0 && !hasAllRosterPhotosStored(roster)) {
          await ensureRosterPhotosOffline(roster);
        }
      }
    } finally {
      prewarmPromise = null;
    }
  })();

  return prewarmPromise;
}

export async function initOfflinePlayerStore() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    void initOfflinePhotoStore();

    if (!followSubAttached && typeof window !== "undefined") {
      followSubAttached = true;
      subscribeFollowState(() => {
        void prewarmClubRostersAndPhotosOffline();
      });
    }

    const { players, meta } = await readAllFromIdb();
    if (players.length > 0) {
      rebuildMemoryIndexes(players);
      if (meta) {
        syncMeta = meta;
        saveFallbackMeta(meta);
      }
      notifyListeners();
    }

    if (isSyncDue(syncMeta, allPlayersSorted.length)) {
      setTimeout(() => {
        void syncOfflinePlayersFromAgent(true);
      }, 1200);
    } else {
      scheduleNextAppointedSync();
    }

    // Only prewarm followed club rosters gently when idle
    const followState = loadFollowState();
    const hasCustomFollows = Boolean(
      followState.favoriteClubId || (followState.followedClubIds || []).length > 0
    );
    if (hasCustomFollows) {
      setTimeout(() => {
        void prewarmClubRostersAndPhotosOffline();
      }, 4500);
    }

    return getOfflineStoreStatus();
  })();

  return initPromise;
}

export function upsertOfflinePlayers(list = []) {
  if (!Array.isArray(list) || list.length === 0) return;
  let changed = false;
  const toPersist = [];

  for (const p of list) {
    if (!p?.id) continue;
    const prev = playersById.get(p.id);
    if (
      !prev ||
      prev.updatedAt !== p.updatedAt ||
      prev.clubId !== p.clubId ||
      prev.profileSyncedAt !== p.profileSyncedAt ||
      prev.squadSyncedAt !== p.squadSyncedAt ||
      prev.appearances !== p.appearances ||
      prev.goals !== p.goals ||
      prev.assists !== p.assists ||
      prev.saves !== p.saves ||
      prev.cleanSheets !== p.cleanSheets ||
      prev.injured !== p.injured ||
      prev.memberType !== p.memberType ||
      prev.staffRole !== p.staffRole ||
      prev.positionGroup !== p.positionGroup ||
      prev.rating !== p.rating ||
      prev.photoUrl !== p.photoUrl
    ) {
      const merged = prev ? { ...prev, ...p } : p;
      playersById.set(p.id, merged);
      toPersist.push(merged);
      changed = true;
    }
  }

  if (changed) {
    rebuildMemoryIndexes(Array.from(playersById.values()));
    void writeBundleToIdb(toPersist, syncMeta, false);
    notifyListeners();
  }
}

export async function refreshOfflineClubRoster(clubId, clubName = "") {
  if (!clubId && !clubName) return [];
  try {
    const params = new URLSearchParams();
    if (clubId) params.set("clubId", clubId);
    if (clubName) params.set("clubName", clubName);
    const res = await fetchWithTimeout(`/api/players/club?${params.toString()}`);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.players) ? data.players : [];
    if (list.length > 0) {
      upsertOfflinePlayers(list);
      void ensureRosterPhotosOffline(list);
    }
    return list;
  } catch {
    return [];
  }
}

export function getOfflineStoreStatus() {
  return {
    ready: allPlayersSorted.length > 0,
    totalPlayers: allPlayersSorted.length,
    lastUpdatedAt: syncMeta?.lastUpdatedAt || null,
    nextUpdateAt: syncMeta?.nextUpdateAt || null,
  };
}

export function subscribeOfflinePlayers(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function getOfflinePlayerById(playerId) {
  if (!playerId) return null;
  return playersById.get(playerId) || null;
}

export function getAllOfflinePlayers() {
  return [...allPlayersSorted];
}

export function findOfflinePlayerByName(name) {
  const q = normalizeText(name);
  if (!q) return null;
  return (
    allPlayersSorted.find(
      (p) => normalizeText(p.name) === q || normalizeText(p.shortName) === q
    ) || null
  );
}

// Strict club roster lookup: returns coaches, staff, and squad players belonging to that exact club
export function getOfflineClubRoster(clubId, clubName = "") {
  let matched = [];
  if (clubId && playersByClubId.has(clubId)) {
    matched = playersByClubId.get(clubId);
  } else if (clubName) {
    const key = normalizeText(clubName);
    if (playersByClubName.has(key)) {
      matched = playersByClubName.get(key);
    }
  }

  if (!matched || matched.length === 0) return [];
  const coaches = matched.filter(
    (p) => p.memberType === "coach" || (p.isManager && p.memberType !== "staff")
  );
  const staff = matched.filter((p) => p.memberType === "staff");
  const players = matched.filter(
    (p) => p.memberType !== "coach" && p.memberType !== "staff" && !p.isManager
  );
  return [...coaches, ...staff, ...players];
}

export function searchOfflinePlayers(query, limit = 72) {
  const q = normalizeText(query);
  if (!q || allPlayersSorted.length === 0) return [];
  const results = [];
  for (const p of allPlayersSorted) {
    if (
      normalizeText(p.name).includes(q) ||
      normalizeText(p.shortName).includes(q) ||
      normalizeText(p.clubName).includes(q) ||
      normalizeText(p.league).includes(q) ||
      normalizeText(p.position).includes(q)
    ) {
      results.push(p);
      if (results.length >= limit) break;
    }
  }
  return results;
}

function buildBalancedLeagueRosterFromList(league, selectedClubIds = []) {
  const leagueMembers = (playersByLeague.get(league) || []).filter(
    (m) => m.memberType !== "staff"
  );
  if (leagueMembers.length === 0) return [];

  const selectedSet = new Set(selectedClubIds);
  const byClub = new Map();

  for (const member of leagueMembers) {
    let bucket = byClub.get(member.clubId);
    if (!bucket) {
      bucket = { players: [], managers: [], topScore: 0 };
      byClub.set(member.clubId, bucket);
    }
    if (member.isManager) {
      bucket.managers.push(member);
    } else {
      bucket.players.push(member);
    }
    const score = (member.hotRank || 0) + Math.round((member.marketValue || 0) / 1_000_000);
    if (score > bucket.topScore) bucket.topScore = score;
  }

  const orderedClubs = Array.from(byClub.entries())
    .sort(([idA, a], [idB, b]) => {
      const aSel = selectedSet.has(idA) ? 1 : 0;
      const bSel = selectedSet.has(idB) ? 1 : 0;
      if (aSel !== bSel) return bSel - aSel;
      return b.topScore - a.topScore;
    })
    .map(([, bucket]) => bucket);

  const interleaved = [];
  const seen = new Set();
  const pushUnique = (p) => {
    if (!p || seen.has(p.id)) return;
    seen.add(p.id);
    interleaved.push(p);
  };

  for (const club of orderedClubs) pushUnique(club.players[0]);
  for (const club of orderedClubs) {
    for (const mgr of club.managers) pushUnique(mgr);
  }
  let maxLen = 0;
  for (const club of orderedClubs) {
    if (club.players.length > maxLen) maxLen = club.players.length;
  }
  for (let idx = 1; idx < maxLen; idx++) {
    for (const club of orderedClubs) pushUnique(club.players[idx]);
  }

  return interleaved;
}

export function buildOfflineFeed(selectedClubIds = []) {
  if (allPlayersSorted.length === 0) return null;

  const sections = [];
  const hotPlayers = allPlayersSorted.filter((p) => p.isHot).slice(0, 15);
  const fallbackHot = hotPlayers.length >= 9 ? hotPlayers : allPlayersSorted.slice(0, 15);
  if (fallbackHot.length > 0) {
    sections.push({
      id: "hot",
      title: "Hot",
      total: fallbackHot.length,
      players: fallbackHot,
    });
  }

  const cleanClubIds = (selectedClubIds || []).filter(
    (id) => Boolean(id) && !id.startsWith("cup-")
  );
  const availableLeagues = [];

  for (const league of LEAGUE_ORDER) {
    const roster = buildBalancedLeagueRosterFromList(league, cleanClubIds);
    if (roster.length > 0) {
      availableLeagues.push(league);
      sections.push({
        id: `league-${slugify(league)}`,
        title: league,
        league,
        total: roster.length,
        players: roster.slice(0, 18),
      });
    }
  }

  return {
    sections,
    leagues: availableLeagues,
    searchResults: [],
    totalStoredPlayers: allPlayersSorted.length,
    lastUpdatedAt: syncMeta?.lastUpdatedAt || null,
    nextUpdateAt: syncMeta?.nextUpdateAt || null,
    aiError: null,
  };
}

export function getOfflineLeagueRosterPage({
  league,
  selectedClubIds = [],
  offset = 0,
  limit = 36,
}) {
  if (allPlayersSorted.length === 0) return null;
  const ordered = buildBalancedLeagueRosterFromList(league, selectedClubIds);
  if (ordered.length === 0) return null;
  const slice = ordered.slice(offset, offset + limit);
  return {
    league,
    players: slice,
    total: ordered.length,
    hasMore: offset + limit < ordered.length,
  };
}
