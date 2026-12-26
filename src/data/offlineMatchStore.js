import { ensureImageUrlsOffline } from "@/src/data/offlinePhotoStore";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const IDB_NAME = "mfn_offline_matches_db";
const IDB_VERSION = 1;
const STORE_DAYS = "days";
const STORE_META = "meta";
const META_KEY = "sync_state";
const LOCAL_META_LS_KEY = "mfn_matches_offline_meta_v1";
const LOCAL_ALERTS_LS_KEY = "mfn_match_alerts_v1";
const LOCAL_DAYS_FALLBACK_KEY = "mfn_matches_days_snapshot_v1";
const LOCAL_CLUB_FIXTURES_KEY = "mfn_club_matches_v1";
export const FOUR_MINUTES_MS = 4 * 60 * 1000;
const BUNDLE_SCHEMA_VERSION = 1;

let dbPromise = null;
let initPromise = null;
let syncPromise = null;
let instantLivePromise = null;
let appointedInterval = null;

let daysMap = new Map();
let syncMeta = loadFallbackMeta();
const listeners = new Set();
const alertListeners = new Set();

const CLUB_MATCH_ALIASES = {
  "manchester united": "man utd",
  "man united": "man utd",
  "manchester city": "man city",
  "fc barcelona": "fc barcelona",
  barcelona: "fc barcelona",
  "atletico madrid": "atletico madrid",
  "club atletico de madrid": "atletico madrid",
  "bayern munchen": "bayern munich",
  "fc bayern munchen": "bayern munich",
  "paris saint germain": "paris saint germain",
  psg: "paris saint germain",
  "inter milan": "inter milan",
  inter: "inter milan",
  internazionale: "inter milan",
  "ac milan": "ac milan",
  "tottenham hotspur": "tottenham",
  spurs: "tottenham",
  "newcastle united": "newcastle",
  "wolverhampton wanderers": "wolves",
  "nottingham forest": "nottm forest",
  "brighton hove albion": "brighton",
  "brighton and hove albion": "brighton",
  "celta de vigo": "celta vigo",
  celta: "celta vigo",
  "rc celta": "celta vigo",
  "deportivo alaves": "deportivo alaves",
  alaves: "deportivo alaves",
  "real betis": "real betis",
  betis: "real betis",
  "sevilla fc": "sevilla fc",
  sevilla: "sevilla fc",
  "valencia cf": "valencia cf",
  valencia: "valencia cf",
};

function normalizeClubKey(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function canonicalClubKey(value = "") {
  const n = normalizeClubKey(value);
  return CLUB_MATCH_ALIASES[n] || n;
}

export function formatMatchLocalTime(match) {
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

export function getMatchDisplayStatus(match) {
  const rawStatus = String(match?.status || "").toLowerCase();
  const rawLabel = String(match?.statusLabel || "").trim();
  const isLive = rawStatus === "live";
  const isFullTime = rawStatus === "finished" || rawStatus === "ft";

  if (isLive) {
    const minuteText =
      rawLabel && rawLabel.toUpperCase() !== "LIVE" && rawLabel.toUpperCase() !== "NS"
        ? rawLabel
        : "";
    return {
      isLive: true,
      isFullTime: false,
      isUpcoming: false,
      badgeText: "LIVE",
      minuteText,
      combinedText: minuteText ? `LIVE · ${minuteText}` : "LIVE",
    };
  }

  if (isFullTime) {
    const extra = rawLabel && !["FT", "FULL TIME"].includes(rawLabel.toUpperCase()) ? rawLabel : "";
    return {
      isLive: false,
      isFullTime: true,
      isUpcoming: false,
      badgeText: extra ? `Full Time · ${extra}` : "Full Time",
      minuteText: "",
      combinedText: extra ? `Full Time · ${extra}` : "Full Time",
    };
  }

  const kickoff = formatMatchLocalTime(match);
  return {
    isLive: false,
    isFullTime: false,
    isUpcoming: true,
    badgeText: kickoff,
    minuteText: "",
    combinedText: kickoff,
  };
}

export function formatLocalDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function parseDateKey(dateKey) {
  const y = Number(String(dateKey).slice(0, 4));
  const m = Number(String(dateKey).slice(4, 6)) - 1;
  const d = Number(String(dateKey).slice(6, 8));
  return new Date(Date.UTC(y, m, d));
}

export function addDaysToDateKey(dateKey, delta) {
  const dt = parseDateKey(dateKey);
  return formatLocalDateKey(new Date(dt.getTime() + delta * 24 * 60 * 60 * 1000));
}

export function buildDateMeta(dateKey, todayKey = formatLocalDateKey(new Date())) {
  const dt = parseDateKey(dateKey);
  const todayDt = parseDateKey(todayKey);
  const offset = Math.round((dt.getTime() - todayDt.getTime()) / (24 * 60 * 60 * 1000));
  const baseLabel = dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const rel =
    offset === -1
      ? "Yesterday"
      : offset === 0
        ? "Today"
        : offset === 1
          ? "Tomorrow"
          : "";
  return {
    dateKey,
    offset,
    shortDay: dt.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
    dayNum: dt.getUTCDate(),
    headerLabel: rel ? `${baseLabel} · ${rel}` : baseLabel,
    shortTabLabel: offset === 0 ? "Today" : offset === 1 ? "Tmrw" : offset === -1 ? "Yest" : baseLabel,
  };
}

export function getDateWindowList(minOffset = -30, maxOffset = 30) {
  const todayKey = formatLocalDateKey(new Date());
  const list = [];
  for (let offset = minOffset; offset <= maxOffset; offset++) {
    list.push(buildDateMeta(addDaysToDateKey(todayKey, offset), todayKey));
  }
  return list;
}

function loadFallbackMeta() {
  if (typeof window === "undefined") {
    return { version: 0, lastUpdatedAt: null, nextUpdateAt: null, totalDays: 0 };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_META_LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage error
  }
  return { version: 0, lastUpdatedAt: null, nextUpdateAt: null, totalDays: 0 };
}

function saveFallbackMeta(meta) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_META_LS_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage error
  }
}

function saveFallbackDaysSnapshot(daysObj) {
  if (typeof window === "undefined") return;
  try {
    // Store slimmed/compact snapshot of today & tomorrow in localStorage as ultra-fast backup
    const todayKey = formatLocalDateKey(new Date());
    const tomorrowKey = formatLocalDateKey(new Date(Date.now() + 24 * 60 * 60 * 1000));
    const subset = {};
    if (daysObj[todayKey]) subset[todayKey] = daysObj[todayKey];
    if (daysObj[tomorrowKey]) subset[tomorrowKey] = daysObj[tomorrowKey];
    window.localStorage.setItem(LOCAL_DAYS_FALLBACK_KEY, JSON.stringify(subset));
  } catch {
    // ignore quota error
  }
}

function loadFallbackDaysSnapshot() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_DAYS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? Object.values(parsed) : [];
  } catch {
    return [];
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
        if (!db.objectStoreNames.contains(STORE_DAYS)) {
          db.createObjectStore(STORE_DAYS, { keyPath: "dateKey" });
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
  if (!db) return { days: loadFallbackDaysSnapshot(), meta: null };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_DAYS, STORE_META], "readonly");
      const dReq = tx.objectStore(STORE_DAYS).getAll();
      const mReq = tx.objectStore(STORE_META).get(META_KEY);

      let days = [];
      let meta = null;

      dReq.onsuccess = () => {
        days = Array.isArray(dReq.result) ? dReq.result : [];
      };
      mReq.onsuccess = () => {
        meta = mReq.result || null;
      };
      tx.oncomplete = () => resolve({ days, meta });
      tx.onerror = () => resolve({ days: loadFallbackDaysSnapshot(), meta: null });
    } catch {
      resolve({ days: loadFallbackDaysSnapshot(), meta: null });
    }
  });
}

async function writeDaysToIdb(daysList, meta, replaceAll = false) {
  const db = await openDatabase();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_DAYS, STORE_META], "readwrite");
      const dStore = tx.objectStore(STORE_DAYS);
      const mStore = tx.objectStore(STORE_META);

      if (replaceAll) {
        dStore.clear();
      }
      for (const d of daysList) {
        if (d?.dateKey) dStore.put(d);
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

function isSyncDue(meta) {
  if (daysMap.size === 0) return true;
  if (!meta || meta.version !== BUNDLE_SCHEMA_VERSION) return true;
  if (!meta.nextUpdateAt) return true;
  const nextTs = Date.parse(meta.nextUpdateAt);
  if (Number.isNaN(nextTs)) return true;
  return Date.now() >= nextTs;
}

function startFourMinuteAutoLoop() {
  if (typeof window === "undefined" || appointedInterval) return;
  appointedInterval = setInterval(() => {
    if (isSyncDue(syncMeta)) {
      void syncOfflineMatchesFromAgent(true);
    }
  }, FOUR_MINUTES_MS);

  window.addEventListener("online", () => {
    void syncOfflineMatchesFromAgent(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && isSyncDue(syncMeta)) {
      void syncOfflineMatchesFromAgent(true);
    }
  });
}

function applyBundlePayload(data) {
  if (!data || typeof data !== "object") return;

  if (data.upToDate && daysMap.size > 0) {
    const nextMeta = {
      version: data.version || BUNDLE_SCHEMA_VERSION,
      lastUpdatedAt: data.lastUpdatedAt || syncMeta?.lastUpdatedAt || new Date().toISOString(),
      nextUpdateAt: data.nextUpdateAt || new Date(Date.now() + FOUR_MINUTES_MS).toISOString(),
      totalDays: daysMap.size,
      syncedAt: new Date().toISOString(),
    };
    syncMeta = nextMeta;
    saveFallbackMeta(nextMeta);
    void writeDaysToIdb([], nextMeta, false);
    notifyListeners();
    return;
  }

  if (data.days && typeof data.days === "object") {
    const entries = Object.values(data.days).filter((d) => d?.dateKey);
    if (entries.length > 0) {
      const nextMap = new Map(daysMap);
      for (const d of entries) {
        nextMap.set(d.dateKey, d);
      }
      daysMap = nextMap;

      const nextMeta = {
        version: data.version || BUNDLE_SCHEMA_VERSION,
        lastUpdatedAt: data.lastUpdatedAt || new Date().toISOString(),
        nextUpdateAt: data.nextUpdateAt || new Date(Date.now() + FOUR_MINUTES_MS).toISOString(),
        totalDays: daysMap.size,
        syncedAt: new Date().toISOString(),
      };
      syncMeta = nextMeta;
      saveFallbackMeta(nextMeta);
      saveFallbackDaysSnapshot(data.days);
      void writeDaysToIdb(Array.from(daysMap.values()), nextMeta, true);
      notifyListeners();
    }
  }
}

export async function syncOfflineMatchesFromAgent(forceCheck = false) {
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    try {
      const needSync = forceCheck || isSyncDue(syncMeta);
      if (!needSync) return;

      const since = daysMap.size > 0 && syncMeta?.lastUpdatedAt ? syncMeta.lastUpdatedAt : "";
      const url = since
        ? `/api/matches/offline-bundle?since=${encodeURIComponent(since)}`
        : "/api/matches/offline-bundle";

      const res = await fetchWithTimeout(url);
      if (!res.ok) return;
      const data = await res.json();
      applyBundlePayload(data);
    } catch {
      // Offline mode: preserve previously stored matches in IndexedDB
    } finally {
      syncPromise = null;
    }
  })();

  return syncPromise;
}

export async function forceSyncOfflineMatches(changedDateKeys = []) {
  try {
    if (Array.isArray(changedDateKeys) && changedDateKeys.length > 0 && changedDateKeys.length <= 4) {
      const results = await Promise.all(
        changedDateKeys.map(async (dateKey) => {
          const res = await fetchWithTimeout(`/api/matches?date=${encodeURIComponent(dateKey)}`);
          if (!res.ok) return null;
          return res.json();
        })
      );
      const nextMap = new Map(daysMap);
      let updatedCount = 0;
      let latestLastUpdated = syncMeta?.lastUpdatedAt || new Date().toISOString();
      let latestNextUpdate = syncMeta?.nextUpdateAt || new Date(Date.now() + FOUR_MINUTES_MS).toISOString();
      const updatedDaysObj = {};

      for (const payload of results) {
        if (payload?.day?.dateKey) {
          nextMap.set(payload.day.dateKey, payload.day);
          updatedDaysObj[payload.day.dateKey] = payload.day;
          updatedCount += 1;
          if (payload.lastUpdatedAt) latestLastUpdated = payload.lastUpdatedAt;
          if (payload.nextUpdateAt) latestNextUpdate = payload.nextUpdateAt;
        }
      }

      if (updatedCount > 0) {
        daysMap = nextMap;
        const nextMeta = {
          version: BUNDLE_SCHEMA_VERSION,
          lastUpdatedAt: latestLastUpdated,
          nextUpdateAt: latestNextUpdate,
          totalDays: daysMap.size,
          syncedAt: new Date().toISOString(),
        };
        syncMeta = nextMeta;
        saveFallbackMeta(nextMeta);
        saveFallbackDaysSnapshot(updatedDaysObj);
        void writeDaysToIdb(Object.values(updatedDaysObj), nextMeta, false);
        notifyListeners();
        return true;
      }
    }

    const res = await fetchWithTimeout("/api/matches/offline-bundle");
    if (!res.ok) return false;
    const data = await res.json();
    applyBundlePayload(data);
    return true;
  } catch {
    return false;
  }
}

export async function refreshOfflineMatchesNow() {
  try {
    const res = await fetchWithTimeout("/api/matches/refresh", { method: "POST" });
    if (!res.ok) return false;
    const data = await res.json();
    applyBundlePayload(data);
    return true;
  } catch {
    return false;
  }
}

export async function syncInstantLiveMatches() {
  if (instantLivePromise) return instantLivePromise;

  instantLivePromise = (async () => {
    try {
      const res = await fetchWithTimeout("/api/matches/live", { cache: "no-store" }, 4500);
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.days && typeof data.days === "object") {
        const entries = Object.values(data.days).filter((d) => d?.dateKey);
        if (entries.length > 0) {
          const nextMap = new Map(daysMap);
          const updatedDaysObj = {};
          for (const d of entries) {
            nextMap.set(d.dateKey, d);
            updatedDaysObj[d.dateKey] = d;
          }
          daysMap = nextMap;
          const nextMeta = {
            ...(syncMeta || {}),
            version: BUNDLE_SCHEMA_VERSION,
            lastUpdatedAt: data.updatedAt || new Date().toISOString(),
            totalDays: daysMap.size,
            syncedAt: new Date().toISOString(),
          };
          syncMeta = nextMeta;
          saveFallbackMeta(nextMeta);
          saveFallbackDaysSnapshot(updatedDaysObj);
          void writeDaysToIdb(entries, nextMeta, false);
          notifyListeners();
        }
      }
      return data;
    } catch {
      return null;
    } finally {
      instantLivePromise = null;
    }
  })();

  return instantLivePromise;
}

export async function fetchAndCacheMatchDay(dateKey) {
  if (!dateKey) return null;
  try {
    const res = await fetchWithTimeout(`/api/matches?date=${encodeURIComponent(dateKey)}`);
    if (!res.ok) return daysMap.get(dateKey) || null;
    const data = await res.json();
    if (data?.day?.dateKey) {
      const nextMap = new Map(daysMap);
      nextMap.set(data.day.dateKey, data.day);
      daysMap = nextMap;
      void writeDaysToIdb([data.day], syncMeta, false);
      notifyListeners();
      return data.day;
    }
  } catch {
    // Offline fallback
  }
  return daysMap.get(dateKey) || null;
}

export async function fetchAndCacheMatchRange(startDateKey, count = 3, dir = "forward") {
  if (!startDateKey) return [];
  const requestedKeys = [];
  for (let i = 0; i < count; i++) {
    requestedKeys.push(addDaysToDateKey(startDateKey, dir === "backward" ? -i : i));
  }

  // If all requested days are already cached with non-empty or valid records, return them immediately
  const missing = requestedKeys.filter((k) => !daysMap.has(k));
  if (missing.length === 0) {
    return requestedKeys.map((k) => daysMap.get(k)).filter(Boolean);
  }

  try {
    const params = new URLSearchParams({
      start: startDateKey,
      count: String(count),
      dir,
    });
    const res = await fetchWithTimeout(`/api/matches/range?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const incoming = Array.isArray(data.days) ? data.days.filter((d) => d?.dateKey) : [];
    if (incoming.length > 0) {
      const nextMap = new Map(daysMap);
      for (const d of incoming) {
        nextMap.set(d.dateKey, d);
      }
      daysMap = nextMap;
      void writeDaysToIdb(incoming, syncMeta, false);
      notifyListeners();
      return incoming;
    }
  } catch {
    // Offline fallback: return whatever days exist in IndexedDB
  }
  return requestedKeys.map((k) => daysMap.get(k)).filter(Boolean);
}

export async function initOfflineMatchStore() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    // 1. Fast memory hydration from localStorage snapshot
    const fallbackDays = loadFallbackDaysSnapshot();
    if (fallbackDays.length > 0 && daysMap.size === 0) {
      const m = new Map();
      for (const d of fallbackDays) {
        if (d?.dateKey) m.set(d.dateKey, d);
      }
      daysMap = m;
      notifyListeners();
    }

    // 2. Full IndexedDB hydration
    const { days, meta } = await readAllFromIdb();
    if (days.length > 0) {
      const nextMap = new Map();
      for (const d of days) {
        if (d?.dateKey) nextMap.set(d.dateKey, d);
      }
      daysMap = nextMap;
      if (meta) {
        syncMeta = meta;
        saveFallbackMeta(meta);
      }
      notifyListeners();
    }

    // 3. Start autonomous 4-minute client sync & pull if due
    startFourMinuteAutoLoop();
    if (isSyncDue(syncMeta)) {
      await syncOfflineMatchesFromAgent(true);
    }
  })();

  return initPromise;
}

export function getOfflineMatchDay(dateKey) {
  return daysMap.get(dateKey) || null;
}

export function getAllOfflineMatchDays() {
  return Array.from(daysMap.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

export function getOfflineMatchSyncMeta() {
  return syncMeta;
}

export function subscribeOfflineMatches(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

const SQUAD_VARIANT_REGEX = /\b(w|women|femenino|feminines|frauen|femminile|b|c|ii|iii|castilla|jong|u18|u19|u21|u23|youth)\b/i;

function stripClubAffixes(name = "") {
  return name
    .replace(/\b(fc|cf|sc|ac|afc|cd|rc|ud|sd|ca|fk|sk|if|bk|nk)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isCompatibleClubMatchRegion(club, match) {
  if (!club || !match) return true;
  if (/club world cup|intercontinental|friendly|friendlies/i.test(match.leagueName || "")) {
    return true;
  }
  const leagueOrCountry = `${club.league || ""} ${club.country || ""}`;
  if (/saudi|\bspl\b|\bksa\b/i.test(leagueOrCountry)) {
    return !match.region || match.region === "Asia/Africa";
  }
  const isEuroClub =
    /\b(epl|eng|esp|ita|ger|fra|por|ned|sco|bel|tur)\b|premier league|la liga|laliga|serie a|bundesliga|ligue 1|eredivisie|primeira liga|england|spain|italy|germany|france|portugal|netherlands|scotland|belgium/i.test(
      leagueOrCountry
    );
  if (isEuroClub && match.region && match.region !== "Europe") {
    return false;
  }
  return true;
}

function teamMatchesClubTarget(team, club) {
  if (!team || !club) return false;
  const targetName = normalizeClubKey(club.name || "");
  const targetCanon = canonicalClubKey(club.name || "");
  const tName = normalizeClubKey(team.name || "");
  const tShort = normalizeClubKey(team.shortName || "");

  if (
    targetName &&
    !SQUAD_VARIANT_REGEX.test(targetName) &&
    (SQUAD_VARIANT_REGEX.test(tName) || SQUAD_VARIANT_REGEX.test(tShort))
  ) {
    return false;
  }

  const targetExtId = String(club.externalId || "").trim();
  if (targetExtId && team.externalId && String(team.externalId) === targetExtId) {
    const targetTokens = targetName.split(" ").filter((w) => w.length >= 3);
    const teamWords = new Set([...tName.split(" "), ...tShort.split(" ")].filter((w) => w.length >= 3));
    if (targetTokens.some((w) => teamWords.has(w))) {
      return true;
    }
  }

  const cName = canonicalClubKey(team.name || "");
  const cShort = canonicalClubKey(team.shortName || "");

  if (targetCanon && (cName === targetCanon || cShort === targetCanon)) return true;
  if (targetName && (tName === targetName || tShort === targetName)) return true;

  const targetStripped = stripClubAffixes(targetName);
  if (
    targetStripped.length >= 4 &&
    (stripClubAffixes(tName) === targetStripped || stripClubAffixes(tShort) === targetStripped)
  ) {
    return true;
  }
  return false;
}

export function normalizeMatchToClubFixture(m, todayKey = formatLocalDateKey(new Date())) {
  if (!m) return null;
  const dateMeta = m.dateKey ? buildDateMeta(m.dateKey, todayKey) : null;
  const timeLabel = formatMatchLocalTime(m);
  const displayStatus = getMatchDisplayStatus(m);
  const dateLabel =
    dateMeta?.offset === 0
      ? "Today"
      : dateMeta?.offset === 1
        ? "Tmrw"
        : dateMeta?.offset === -1
          ? "Yest"
          : dateMeta
            ? dateMeta.shortTabLabel
            : "";

  return {
    id: m.id,
    competition: m.leagueName,
    leagueLogo: m.leagueLogo || "",
    roundLabel: m.roundLabel || "",
    dateKey: m.dateKey || "",
    dateLabel,
    timeLabel,
    utcTime: m.utcTime || "",
    timestamp: m.timestamp || (m.utcTime ? Date.parse(m.utcTime) || 0 : 0),
    status: m.status, // "live" | "finished" | "upcoming"
    statusLabel: m.statusLabel || "",
    displayBadge: displayStatus.badgeText,
    minuteText: displayStatus.minuteText,
    homeId: m.home?.externalId || m.home?.id || "",
    homeName: m.home?.name || "",
    homeShort: m.home?.shortName || m.home?.name || "",
    homeLogo: m.home?.logo || "",
    homeScore: m.home?.score ?? null,
    homeRank: m.home?.rank ?? null,
    awayId: m.away?.externalId || m.away?.id || "",
    awayName: m.away?.name || "",
    awayShort: m.away?.shortName || m.away?.name || "",
    awayLogo: m.away?.logo || "",
    awayScore: m.away?.score ?? null,
    awayRank: m.away?.rank ?? null,
    tvChannels: m.tvChannels || [],
    goalScorers: Array.isArray(m.goalScorers) ? m.goalScorers : undefined,
    goalScorersScoreKey: m.goalScorersScoreKey || "",
    rawMatch: m,
    fromMatchStore: true,
  };
}

function statusProgressRank(status) {
  const s = String(status || "").toLowerCase();
  if (s === "finished" || s === "ft") return 3;
  if (s === "live") return 2;
  return 1;
}

function pickFresherFixture(current, incoming, preferIncoming = false) {
  if (!current) return incoming;
  if (!incoming) return current;
  const curRank = statusProgressRank(current.status);
  const incRank = statusProgressRank(incoming.status);
  let winner;
  if (incRank > curRank) winner = incoming;
  else if (curRank > incRank) winner = current;
  else winner = preferIncoming ? incoming : current;

  const loser = winner === current ? incoming : current;
  if (
    (!winner.goalScorers || winner.goalScorers.length === 0) &&
    Array.isArray(loser.goalScorers) &&
    loser.goalScorers.length > 0 &&
    winner.homeScore === loser.homeScore &&
    winner.awayScore === loser.awayScore
  ) {
    return { ...winner, goalScorers: loser.goalScorers, goalScorersScoreKey: loser.goalScorersScoreKey };
  }
  return winner;
}

export function mergeClubMatchBundles(storeBundle, agentBundle) {
  const byId = new Map();
  const byPairDate = new Map();

  const makePairDateKey = (fx) => {
    const h = canonicalClubKey(fx.homeName || "");
    const a = canonicalClubKey(fx.awayName || "");
    return `${fx.dateKey || ""}:${h}:${a}`;
  };

  for (const fx of storeBundle?.fixtures || []) {
    if (!fx?.id) continue;
    byId.set(fx.id, fx);
    if (fx.dateKey) byPairDate.set(makePairDateKey(fx), fx.id);
  }

  for (const fx of agentBundle?.fixtures || []) {
    if (!fx?.id) continue;
    const existingId = byId.has(fx.id)
      ? fx.id
      : fx.dateKey
        ? byPairDate.get(makePairDateKey(fx))
        : null;
    if (existingId && byId.has(existingId)) {
      const winner = pickFresherFixture(byId.get(existingId), fx, true);
      byId.delete(existingId);
      byId.set(winner.id, winner);
      if (winner.dateKey) byPairDate.set(makePairDateKey(winner), winner.id);
    } else {
      byId.set(fx.id, fx);
      if (fx.dateKey) byPairDate.set(makePairDateKey(fx), fx.id);
    }
  }

  const chronological = Array.from(byId.values()).sort((a, b) => {
    if (a.timestamp && b.timestamp && a.timestamp !== b.timestamp) {
      return a.timestamp - b.timestamp;
    }
    return String(a.dateKey || "").localeCompare(String(b.dateKey || ""));
  });

  const liveMatches = chronological.filter((fx) => fx.status === "live");
  const finishedMatches = chronological.filter((fx) => fx.status === "finished");
  const upcomingMatches = chronological.filter((fx) => fx.status === "upcoming");
  const ordered = [...liveMatches, ...chronological.filter((fx) => fx.status !== "live")];

  return {
    fixtures: ordered,
    liveMatch: liveMatches[0] || null,
    lastMatch:
      liveMatches[0] ||
      (finishedMatches.length > 0 ? finishedMatches[finishedMatches.length - 1] : null),
    nextMatch: upcomingMatches.length > 0 ? upcomingMatches[0] : null,
  };
}

function patchDaysMapWithClubMatches(rawMatches) {
  if (!Array.isArray(rawMatches) || rawMatches.length === 0 || daysMap.size === 0) return;
  const byId = new Map(rawMatches.filter((m) => m?.id).map((m) => [m.id, m]));
  let dirty = false;
  const nextMap = new Map(daysMap);
  const changedDays = [];

  for (const [dKey, day] of daysMap.entries()) {
    let dayChanged = false;
    const nextLeagues = (day.leagues || []).map((lg) => {
      let lgChanged = false;
      const nextMatches = (lg.matches || []).map((m) => {
        const fresh = byId.get(m.id);
        if (!fresh) return m;
        if (
          fresh.status !== m.status ||
          fresh.statusLabel !== m.statusLabel ||
          fresh.home?.score !== m.home?.score ||
          fresh.away?.score !== m.away?.score ||
          (Array.isArray(fresh.goalScorers) &&
            fresh.goalScorers.length > 0 &&
            (m.goalScorers?.length || 0) !== fresh.goalScorers.length)
        ) {
          lgChanged = true;
          dayChanged = true;
          return {
            ...fresh,
            goalScorers: fresh.goalScorers || m.goalScorers,
            goalScorersScoreKey: fresh.goalScorersScoreKey || m.goalScorersScoreKey,
          };
        }
        return m;
      });
      return lgChanged ? { ...lg, matches: nextMatches } : lg;
    });

    if (dayChanged) {
      dirty = true;
      const liveCount = nextLeagues.reduce(
        (acc, lg) => acc + (lg.matches || []).filter((m) => m.status === "live").length,
        0
      );
      const nextDay = { ...day, liveCount, leagues: nextLeagues };
      nextMap.set(dKey, nextDay);
      changedDays.push(nextDay);
    }
  }

  if (dirty) {
    daysMap = nextMap;
    void writeDaysToIdb(changedDays, syncMeta, false);
  }
}

const fetchedScorerSignature = new Set();

export async function fetchMatchGoalScorersBatch(matches = []) {
  const need = [];
  for (const m of matches) {
    if (!m?.id) continue;
    if (m.status !== "live" && m.status !== "finished") continue;
    const total = (m.home?.score ?? 0) + (m.away?.score ?? 0);
    if (total <= 0) continue;
    const scoreKey = `${m.home?.score ?? 0}-${m.away?.score ?? 0}`;
    if (Array.isArray(m.goalScorers) && m.goalScorersScoreKey === scoreKey) continue;
    const sig = `${m.id}:${scoreKey}`;
    if (fetchedScorerSignature.has(sig)) continue;
    fetchedScorerSignature.add(sig);
    need.push(m.id);
  }
  if (need.length === 0) return {};

  try {
    const chunks = [];
    for (let i = 0; i < need.length; i += 30) {
      chunks.push(need.slice(i, i + 30));
    }
    const combined = {};
    await Promise.all(
      chunks.map(async (chunk) => {
        const res = await fetchWithTimeout(`/api/matches/incidents?ids=${encodeURIComponent(chunk.join(","))}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data?.incidents && typeof data.incidents === "object") {
          Object.assign(combined, data.incidents);
        }
      })
    );

    if (Object.keys(combined).length > 0 && daysMap.size > 0) {
      const nextMap = new Map(daysMap);
      const changedDays = [];
      let dirty = false;

      for (const [dKey, day] of daysMap.entries()) {
        let dayChanged = false;
        const nextLeagues = (day.leagues || []).map((lg) => {
          let lgChanged = false;
          const nextMatches = (lg.matches || []).map((m) => {
            if (!(m.id in combined)) return m;
            const scorers = Array.isArray(combined[m.id]) ? combined[m.id] : [];
            const scoreKey = `${m.home?.score ?? 0}-${m.away?.score ?? 0}`;
            if (m.goalScorersScoreKey === scoreKey && (m.goalScorers?.length || 0) === scorers.length) {
              return m;
            }
            lgChanged = true;
            dayChanged = true;
            return { ...m, goalScorers: scorers, goalScorersScoreKey: scoreKey };
          });
          return lgChanged ? { ...lg, matches: nextMatches } : lg;
        });

        if (dayChanged) {
          dirty = true;
          const nextDay = { ...day, leagues: nextLeagues };
          nextMap.set(dKey, nextDay);
          changedDays.push(nextDay);
        }
      }

      if (dirty) {
        daysMap = nextMap;
        void writeDaysToIdb(changedDays, syncMeta, false);
        notifyListeners();
      }
    }
    return combined;
  } catch {
    return {};
  }
}

const clubCacheMemory = new Map();

function buildClubCacheKey(club) {
  if (!club) return "";
  if (club.id) return `id:${String(club.id).trim()}`;
  if (club.externalId) return `ext:${String(club.externalId).trim()}`;
  const canon = canonicalClubKey(club.name || "");
  return canon ? `name:${canon}` : "";
}

function readAllCachedClubBundles() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_CLUB_FIXTURES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function getCachedClubFixtures(club) {
  const key = buildClubCacheKey(club);
  if (!key) return [];
  if (clubCacheMemory.has(key)) {
    return clubCacheMemory.get(key) || [];
  }
  const all = readAllCachedClubBundles();
  const entry = all[key];
  if (Array.isArray(entry?.fixtures)) {
    clubCacheMemory.set(key, entry.fixtures);
    return entry.fixtures;
  }
  return [];
}

function saveCachedClubFixtures(club, incomingFixtures = []) {
  const key = buildClubCacheKey(club);
  if (!key || !Array.isArray(incomingFixtures) || incomingFixtures.length === 0) return;

  const existing = getCachedClubFixtures(club);
  const compactIncoming = incomingFixtures.map((fx) => {
    const { rawMatch: _omit, ...rest } = fx;
    return rest;
  });
  const merged = mergeClubMatchBundles(
    { fixtures: existing },
    { fixtures: compactIncoming }
  ).fixtures;

  clubCacheMemory.set(key, merged);
  if (typeof window === "undefined") return;
  try {
    const all = readAllCachedClubBundles();
    all[key] = { updatedAt: Date.now(), fixtures: merged };
    const entries = Object.entries(all).sort(
      (a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0)
    );
    const trimmed = Object.fromEntries(entries.slice(0, 24));
    window.localStorage.setItem(LOCAL_CLUB_FIXTURES_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

function normalizeClubSummaryFixture(fx, todayKey) {
  if (!fx) return null;
  const rawSt = String(fx.status || "").toLowerCase();
  const normStatus =
    rawSt === "live"
      ? "live"
      : rawSt === "ft" || rawSt === "finished"
        ? "finished"
        : "upcoming";
  const dKey =
    fx.dateKey ||
    (fx.utcTime && /^\d{4}-\d{2}-\d{2}/.test(fx.utcTime)
      ? fx.utcTime.slice(0, 10).replace(/-/g, "")
      : "");
  const ts = fx.timestamp || (fx.utcTime ? Date.parse(fx.utcTime) || 0 : 0);
  const rawId = String(fx.id || "");
  const normId =
    rawId.startsWith("ls-") || rawId.startsWith("fm-")
      ? rawId
      : /^\d+$/.test(rawId)
        ? `fm-${rawId}`
        : rawId;

  return {
    id: normId || `${fx.homeName}-${fx.awayName}-${dKey}`,
    competition: fx.competition || "League",
    leagueLogo: fx.leagueLogo || "",
    roundLabel: fx.roundLabel || "",
    dateKey: dKey,
    dateLabel: fx.dateLabel || (dKey ? buildDateMeta(dKey, todayKey)?.shortTabLabel || "" : ""),
    timeLabel: fx.timeLabel || "",
    utcTime: fx.utcTime || "",
    timestamp: ts,
    status: normStatus,
    statusLabel: fx.statusLabel || (normStatus === "finished" ? "Full Time" : fx.timeLabel || ""),
    homeId: fx.homeId || "",
    homeName: fx.homeName || "",
    homeShort: fx.homeShort || fx.homeName || "",
    homeLogo: fx.homeLogo || "",
    homeScore: normStatus === "upcoming" ? null : (fx.homeScore ?? null),
    awayId: fx.awayId || "",
    awayName: fx.awayName || "",
    awayShort: fx.awayShort || fx.awayName || "",
    awayLogo: fx.awayLogo || "",
    awayScore: normStatus === "upcoming" ? null : (fx.awayScore ?? null),
    goalScorers: Array.isArray(fx.goalScorers) ? fx.goalScorers : undefined,
    goalScorersScoreKey:
      normStatus === "upcoming" ? "" : `${fx.homeScore ?? 0}-${fx.awayScore ?? 0}`,
  };
}

export function getClubMatchesFromMatchStore(club) {
  if (!club?.name && !club?.externalId && !club?.id) {
    return { fixtures: [], liveMatch: null, lastMatch: null, nextMatch: null };
  }
  const todayKey = formatLocalDateKey(new Date());
  const matched = [];
  const sortedDays = Array.from(daysMap.values()).sort((a, b) =>
    a.dateKey.localeCompare(b.dateKey)
  );

  for (const day of sortedDays) {
    for (const lg of day.leagues || []) {
      for (const m of lg.matches || []) {
        if (!isCompatibleClubMatchRegion(club, m)) continue;
        if (teamMatchesClubTarget(m.home, club) || teamMatchesClubTarget(m.away, club)) {
          const fx = normalizeMatchToClubFixture(m, todayKey);
          if (fx) matched.push(fx);
        }
      }
    }
  }

  const profileFixtures = Array.isArray(club?.fixtures)
    ? club.fixtures.map((fx) => normalizeClubSummaryFixture(fx, todayKey)).filter(Boolean)
    : [];
  const cachedClubFixtures = getCachedClubFixtures(club);

  const combinedBase = mergeClubMatchBundles(
    { fixtures: [...profileFixtures, ...cachedClubFixtures] },
    { fixtures: matched }
  );
  return combinedBase;
}

export async function fetchClubMatchesFromAgent(club, signal) {
  if (!club?.name && !club?.id && !club?.externalId) {
    return { fixtures: [], liveMatch: null, lastMatch: null, nextMatch: null };
  }
  try {
    const params = new URLSearchParams();
    if (club.id) params.set("clubId", club.id);
    if (club.name) params.set("clubName", club.name);
    if (club.externalId) params.set("externalId", club.externalId);
    const res = await fetchWithTimeout(`/api/matches/club?${params.toString()}`, { signal });
    if (!res.ok) return getClubMatchesFromMatchStore(club);
    const data = await res.json();
    const rawMatches = Array.isArray(data.matches) ? data.matches : [];
    patchDaysMapWithClubMatches(rawMatches);
    const todayKey = formatLocalDateKey(new Date());
    const fixtures = rawMatches
      .map((m) => normalizeMatchToClubFixture(m, todayKey))
      .filter(Boolean);
    if (fixtures.length === 0) return getClubMatchesFromMatchStore(club);
    saveCachedClubFixtures(club, fixtures);
    const merged = mergeClubMatchBundles(
      { fixtures: getCachedClubFixtures(club) },
      { fixtures }
    );
    return merged;
  } catch {
    return getClubMatchesFromMatchStore(club);
  }
}

export async function fetchClubOlderResultsFromAgent(club, season = "2025/2026", signal) {
  if (!club?.name && !club?.id && !club?.externalId) {
    return { fixtures: [], season, nextOlderSeason: null };
  }
  try {
    const params = new URLSearchParams();
    if (club.id) params.set("clubId", club.id);
    if (club.name) params.set("clubName", club.name);
    if (club.externalId) params.set("externalId", club.externalId);
    if (season) params.set("season", season);
    const res = await fetchWithTimeout(`/api/matches/club/history?${params.toString()}`, { signal });
    if (!res.ok) return { fixtures: [], season, nextOlderSeason: null };
    const data = await res.json();
    const rawMatches = Array.isArray(data.matches) ? data.matches : [];
    const todayKey = formatLocalDateKey(new Date());
    const fixtures = rawMatches
      .map((m) => normalizeMatchToClubFixture(m, todayKey))
      .filter(Boolean);
    if (fixtures.length > 0) {
      saveCachedClubFixtures(club, fixtures);
    }
    return {
      fixtures,
      season: data.season || season,
      nextOlderSeason: data.nextOlderSeason || null,
    };
  } catch {
    return { fixtures: [], season, nextOlderSeason: null };
  }
}

// Match notification bells persisted offline
export function loadMatchAlerts() {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_ALERTS_LS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function toggleMatchAlert(matchId) {
  const current = loadMatchAlerts();
  if (current.has(matchId)) {
    current.delete(matchId);
  } else {
    current.add(matchId);
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_ALERTS_LS_KEY, JSON.stringify([...current]));
    } catch {
      // ignore storage quota errors
    }
  }
  for (const cb of alertListeners) {
    try {
      cb(current);
    } catch {
      // ignore
    }
  }
  return current;
}

export function subscribeMatchAlerts(callback) {
  alertListeners.add(callback);
  return () => alertListeners.delete(callback);
}

// Match Center offline cache & dual-source agent fetcher
const LOCAL_MATCH_CENTER_KEY = "mfn_match_center_v1";
const matchCenterMemory = new Map();
const prefetchedCenterIds = new Set();

function collectMatchCenterImageUrls(payload) {
  if (!payload || typeof payload !== "object") return [];
  const urls = [];
  if (payload.home?.logo) urls.push(payload.home.logo);
  if (payload.away?.logo) urls.push(payload.away.logo);
  if (payload.leagueLogo) urls.push(payload.leagueLogo);
  const lu = payload.lineups;
  if (lu) {
    if (lu.homeCoachPhoto) urls.push(lu.homeCoachPhoto);
    if (lu.awayCoachPhoto) urls.push(lu.awayCoachPhoto);
    const lists = [
      lu.homeStarters,
      lu.awayStarters,
      lu.homeSubs,
      lu.awaySubs,
      lu.homeUnavailable,
      lu.awayUnavailable,
    ];
    for (const arr of lists) {
      if (!Array.isArray(arr)) continue;
      for (const p of arr) {
        if (p?.photoUrl) urls.push(p.photoUrl);
      }
    }
  }
  return urls;
}

export function warmMatchCenterImages(centerPayload) {
  const urls = collectMatchCenterImageUrls(centerPayload);
  if (urls.length > 0) {
    void ensureImageUrlsOffline(urls);
  }
}

export function normalizeMatchCenterInput(match) {
  if (!match) return null;
  const homeObj = match.home || (Array.isArray(match.teams) ? match.teams[0] : null);
  const awayObj = match.away || (Array.isArray(match.teams) ? match.teams[1] : null);

  const rawStatus = String(match.status || "").toLowerCase();
  const state =
    rawStatus === "live"
      ? "live"
      : rawStatus === "finished" || rawStatus === "ft"
        ? "finished"
        : "upcoming";

  const homeName = match.homeName || homeObj?.name || homeObj?.shortName || "Home";
  const awayName = match.awayName || awayObj?.name || awayObj?.shortName || "Away";
  const homeShort = match.homeShort || homeObj?.shortName || homeName;
  const awayShort = match.awayShort || awayObj?.shortName || awayName;
  const homeLogo = match.homeLogo || homeObj?.logo || "";
  const awayLogo = match.awayLogo || awayObj?.logo || "";
  const homeScore = state === "upcoming" ? null : (match.homeScore ?? homeObj?.score ?? null);
  const awayScore = state === "upcoming" ? null : (match.awayScore ?? awayObj?.score ?? null);
  const competition = match.competition || match.leagueName || match.league || "Match";
  const roundLabel = match.roundLabel || match.round || "";
  const leagueLogo = match.leagueLogo || "";
  const utcTime = match.utcTime || "";
  const dateKey =
    match.dateKey ||
    (utcTime && /^\d{4}-\d{2}-\d{2}/.test(utcTime)
      ? utcTime.slice(0, 10).replace(/-/g, "")
      : formatLocalDateKey(new Date()));
  const id =
    String(match.id || "").trim() ||
    `${dateKey}:${canonicalClubKey(homeName)}:${canonicalClubKey(awayName)}`;

  return {
    id,
    homeName,
    awayName,
    homeShort,
    awayShort,
    homeLogo,
    awayLogo,
    homeScore,
    awayScore,
    competition,
    roundLabel,
    leagueLogo,
    utcTime,
    dateKey,
    status: state,
    statusLabel: match.statusLabel || match.minuteText || match.timeLabel || "",
    goalScorers: Array.isArray(match.goalScorers) ? match.goalScorers : [],
    tvChannels: Array.isArray(match.tvChannels) ? match.tvChannels : [],
  };
}

function readMatchCenterStorage() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_MATCH_CENTER_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function getCachedMatchCenter(matchOrId) {
  const id =
    typeof matchOrId === "string"
      ? matchOrId
      : normalizeMatchCenterInput(matchOrId)?.id || "";
  if (!id) return null;
  if (matchCenterMemory.has(id)) {
    const hit = matchCenterMemory.get(id);
    warmMatchCenterImages(hit);
    return hit;
  }
  const all = readMatchCenterStorage();
  const entry = all[id];
  if (entry?.payload) {
    matchCenterMemory.set(id, entry.payload);
    warmMatchCenterImages(entry.payload);
    return entry.payload;
  }
  return null;
}

function saveCachedMatchCenter(id, payload) {
  if (!id || !payload) return;
  matchCenterMemory.set(id, payload);
  warmMatchCenterImages(payload);
  if (typeof window === "undefined") return;
  try {
    const all = readMatchCenterStorage();
    all[id] = { savedAt: Date.now(), payload };
    const trimmed = Object.fromEntries(
      Object.entries(all)
        .sort((a, b) => (b[1]?.savedAt || 0) - (a[1]?.savedAt || 0))
        .slice(0, 30)
    );
    window.localStorage.setItem(LOCAL_MATCH_CENTER_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchMatchCenterData(match, force = false, signal) {
  const norm = normalizeMatchCenterInput(match);
  if (!norm) return null;

  try {
    const params = new URLSearchParams();
    params.set("matchId", norm.id);
    if (norm.homeName) params.set("homeName", norm.homeName);
    if (norm.awayName) params.set("awayName", norm.awayName);
    if (norm.homeLogo) params.set("homeLogo", norm.homeLogo);
    if (norm.awayLogo) params.set("awayLogo", norm.awayLogo);
    if (norm.dateKey) params.set("dateKey", norm.dateKey);
    if (norm.utcTime) params.set("utcTime", norm.utcTime);
    if (norm.competition) params.set("leagueName", norm.competition);
    if (norm.leagueLogo) params.set("leagueLogo", norm.leagueLogo);
    if (norm.status) params.set("statusHint", norm.status);
    if (force) params.set("force", "1");

    const res = await fetchWithTimeout(`/api/matches/center?${params.toString()}`, { signal });
    if (!res.ok) return getCachedMatchCenter(norm.id);
    const data = await res.json();
    if (data?.center) {
      saveCachedMatchCenter(norm.id, data.center);
      return data.center;
    }
  } catch {
    // Offline fallback
  }
  return getCachedMatchCenter(norm.id);
}

/**
 * Automatically prefetches visible/priority match centers and warms their logos & lineup images
 * so tapping any match opens Match Center instantaneously.
 */
export async function preloadVisibleMatchCenters(matches = []) {
  if (typeof window === "undefined" || !Array.isArray(matches) || matches.length === 0) {
    return;
  }

  const normalized = [];
  const crestUrls = [];
  for (const m of matches.slice(0, 8)) {
    const norm = normalizeMatchCenterInput(m);
    if (!norm || !norm.id) continue;
    if (norm.homeLogo) crestUrls.push(norm.homeLogo);
    if (norm.awayLogo) crestUrls.push(norm.awayLogo);
    if (norm.leagueLogo) crestUrls.push(norm.leagueLogo);
    if (prefetchedCenterIds.has(norm.id) && getCachedMatchCenter(norm.id)) {
      continue;
    }
    prefetchedCenterIds.add(norm.id);
    normalized.push({
      matchId: norm.id,
      homeName: norm.homeName,
      awayName: norm.awayName,
      homeLogo: norm.homeLogo,
      awayLogo: norm.awayLogo,
      dateKey: norm.dateKey,
      utcTime: norm.utcTime,
      leagueName: norm.competition,
      leagueLogo: norm.leagueLogo,
      statusHint: norm.status,
    });
  }

  if (normalized.length === 0) return;
  if (crestUrls.length > 0) {
    void ensureImageUrlsOffline(crestUrls, { maxUrls: 24 });
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  try {
    const res = await fetchWithTimeout("/api/matches/center-prefetch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matches: normalized }),
    });
    if (!res.ok) return;
    const data = await res.json();
    const centers = data?.centers && typeof data.centers === "object" ? data.centers : {};
    for (const [id, center] of Object.entries(centers)) {
      if (center && typeof center === "object") {
        saveCachedMatchCenter(id, center);
      }
    }
  } catch {
    // Offline or transient network error; leave cached entries untouched
  }
}

