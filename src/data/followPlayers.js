import {
  buildOfflineFeed,
  getOfflineClubRoster,
  getOfflineLeagueRosterPage,
  initOfflinePlayerStore,
  searchOfflinePlayers,
  upsertOfflinePlayers,
} from "@/src/data/offlinePlayerStore";
import {
  ensureRosterPhotosOffline,
  initOfflinePhotoStore,
} from "@/src/data/offlinePhotoStore";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const feedCache = new Map();
const preloadedPhotoUrls = new Set();
const retainedImages = [];

function normalizeClubKey(selectedClubIds = []) {
  return [...selectedClubIds].filter(Boolean).sort().join(",");
}

export function preloadPlayerPhotos(players = [], maxCount = 60) {
  if (typeof window === "undefined" || !Array.isArray(players) || players.length === 0) return;
  const slice = maxCount > 0 ? players.slice(0, maxCount) : players;
  void ensureRosterPhotosOffline(slice);
  for (const player of slice) {
    if (!player?.photoUrl || preloadedPhotoUrls.has(player.photoUrl)) continue;
    preloadedPhotoUrls.add(player.photoUrl);
    const img = new window.Image();
    img.referrerPolicy = "no-referrer";
    img.decoding = "async";
    img.src = player.photoUrl;
    retainedImages.push(img);
  }
}

export function getCachedPlayersFeed(selectedClubIds = []) {
  const key = normalizeClubKey(selectedClubIds);
  const offline = buildOfflineFeed(selectedClubIds);
  if (offline) {
    feedCache.set(key, offline);
    return offline;
  }
  return feedCache.get(key) || null;
}

export async function fetchFollowPlayersFeed(selectedClubIds = []) {
  const key = normalizeClubKey(selectedClubIds);

  // 1. Check offline IndexedDB store synchronously first
  const offlineReady = buildOfflineFeed(selectedClubIds);
  if (offlineReady) {
    feedCache.set(key, offlineReady);
    const visible = (offlineReady.sections || []).flatMap((sec) => sec.players || []);
    preloadPlayerPhotos(visible, 48);
    // Still check appointed 7-day update silently in background
    void initOfflinePlayerStore();
    return offlineReady;
  }

  // 2. If IndexedDB hasn't hydrated yet on cold boot, await store init first
  await initOfflinePlayerStore();
  const afterInit = buildOfflineFeed(selectedClubIds);
  if (afterInit) {
    feedCache.set(key, afterInit);
    const visible = (afterInit.sections || []).flatMap((sec) => sec.players || []);
    preloadPlayerPhotos(visible, 48);
    return afterInit;
  }

  if (feedCache.has(key)) {
    return feedCache.get(key);
  }

  // 3. Fallback to API if IndexedDB was unavailable
  const params = new URLSearchParams();
  if (key) params.set("clubs", key);

  const res = await fetchWithTimeout(`/api/players${params.toString() ? `?${params.toString()}` : ""}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch players (${res.status})`);
  }
  const data = await res.json();
  feedCache.set(key, data);

  const visiblePlayers = (data.sections || []).flatMap((sec) => sec.players || []);
  upsertOfflinePlayers(visiblePlayers);
  preloadPlayerPhotos(visiblePlayers, 48);

  return data;
}

export async function searchFollowPlayers(query, signal) {
  const trimmed = (query || "").trim();
  if (!trimmed) return [];

  // Instant offline database search across all stored players worldwide
  const offlineMatches = searchOfflinePlayers(trimmed, 72);
  if (offlineMatches.length >= 6) {
    preloadPlayerPhotos(offlineMatches, 36);
    return offlineMatches;
  }

  // Live fallback if offline DB isn't synced yet or query needs global suggest
  const params = new URLSearchParams({ q: trimmed, limit: "72" });
  const res = await fetchWithTimeout(`/api/players?${params.toString()}`, { signal });
  if (!res.ok) {
    if (offlineMatches.length > 0) return offlineMatches;
    throw new Error(`Player search failed (${res.status})`);
  }
  const data = await res.json();
  const list = data.searchResults || [];
  upsertOfflinePlayers(list);
  preloadPlayerPhotos(list, 36);
  return list.length > 0 ? list : offlineMatches;
}

export async function fetchLeaguePlayersPage({
  league,
  selectedClubIds = [],
  offset = 0,
  limit = 36,
  signal,
}) {
  // Instant offline roster lookup
  const offlinePage = getOfflineLeagueRosterPage({
    league,
    selectedClubIds,
    offset,
    limit,
  });
  if (offlinePage) {
    preloadPlayerPhotos(offlinePage.players || [], 24);
    return offlinePage;
  }

  const params = new URLSearchParams({
    league,
    offset: String(offset),
    limit: String(limit),
  });
  const clubsKey = normalizeClubKey(selectedClubIds);
  if (clubsKey) params.set("clubs", clubsKey);

  const res = await fetchWithTimeout(`/api/players/league?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${league} roster (${res.status})`);
  }
  const data = await res.json();
  upsertOfflinePlayers(data.players || []);
  preloadPlayerPhotos(data.players || [], 24);
  return data;
}

// Strict club roster lookup (offline-first, strictly filtered to the exact club)
export function getClubRosterInstant(clubId, clubName = "") {
  const roster = getOfflineClubRoster(clubId, clubName);
  if (roster.length > 0) {
    void ensureRosterPhotosOffline(roster);
  }
  return roster;
}

export async function fetchClubRosterStrict(clubId, clubName = "", signal, force = false) {
  const instant = getClubRosterInstant(clubId, clubName);
  const hasEnrichedSquad =
    !force &&
    instant.length > 0 &&
    instant.some((m) => Boolean(m.squadSyncedAt));
  if (hasEnrichedSquad) {
    void ensureRosterPhotosOffline(instant);
    return instant;
  }

  if (!instant.length) {
    await Promise.all([initOfflinePhotoStore(), initOfflinePlayerStore()]);
    const afterInit = getClubRosterInstant(clubId, clubName);
    if (!force && afterInit.length > 0 && afterInit.some((m) => Boolean(m.squadSyncedAt))) {
      void ensureRosterPhotosOffline(afterInit);
      return afterInit;
    }
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return instant;
  }

  const params = new URLSearchParams();
  if (clubId) params.set("clubId", clubId);
  if (clubName) params.set("clubName", clubName);
  if (force) params.set("force", "1");

  try {
    const res = await fetchWithTimeout(`/api/players/club?${params.toString()}`, { signal });
    if (!res.ok) {
      if (instant.length > 0) return instant;
      throw new Error(`Failed to fetch roster for ${clubName || clubId}`);
    }
    const data = await res.json();
    const players = data.players || [];
    if (players.length > 0) {
      upsertOfflinePlayers(players);
      void ensureRosterPhotosOffline(players);
      return players;
    }
  } catch (err) {
    if (instant.length > 0) return instant;
    throw err;
  }
  return instant;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export async function fetchAndCachePlayerProfile(playerOrId, signal, force = false) {
  const id = typeof playerOrId === "string" ? playerOrId : playerOrId?.id;
  if (!id) return null;

  const existing = typeof playerOrId === "object" ? playerOrId : null;
  const isStale =
    force ||
    !existing?.profileSyncedAt ||
    Date.now() - Date.parse(existing.profileSyncedAt) >= SEVEN_DAYS_MS;

  if (existing && !isStale) {
    return existing;
  }

  try {
    const url = force
      ? `/api/players/profile?id=${encodeURIComponent(id)}&force=1`
      : `/api/players/profile?id=${encodeURIComponent(id)}`;
    const res = await fetchWithTimeout(url, { signal });
    if (!res.ok) return existing;
    const data = await res.json();
    if (data?.player) {
      upsertOfflinePlayers([data.player]);
      void ensureRosterPhotosOffline([data.player]);
      return data.player;
    }
  } catch {
    // Offline fallback: return locally stored player record
  }
  return existing;
}

export function preloadDefaultPlayersFeed() {
  if (typeof window === "undefined") return;
  void initOfflinePhotoStore();
  void initOfflinePlayerStore();
}
