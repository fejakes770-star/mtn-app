import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";

export const FOLLOWED_CLUBS_KEY = "mfn_followed_clubs_v1";
export const FOLLOWED_PLAYERS_KEY = "mfn_followed_players_v1";
export const FOLLOWED_PLAYERS_META_KEY = "mfn_followed_players_meta_v1";
export const FAVORITE_CLUB_KEY = "mfn_favorite_club_v1";
export const FOLLOW_SETUP_COMPLETED_KEY = "mfn_follow_setup_completed_v1";
export const FOLLOW_STATE_EVENT = "mfn_follow_state_changed";

const CLUBS_BY_ID = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c]));

function safeReadJson(key, fallback) {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJson(key, value) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function notifyFollowChanged() {
  if (typeof window === "undefined") return;
  const emit = () => window.dispatchEvent(new CustomEvent(FOLLOW_STATE_EVENT));
  if (typeof queueMicrotask === "function") {
    queueMicrotask(emit);
  } else {
    Promise.resolve().then(emit);
  }
}

export function getClubById(clubId) {
  if (!clubId || clubId === "none") return null;
  return CLUBS_BY_ID.get(clubId) || null;
}

export function loadFollowState() {
  const clubsArr = safeReadJson(FOLLOWED_CLUBS_KEY, []);
  const playersArr = safeReadJson(FOLLOWED_PLAYERS_KEY, []);
  const playerMetaRaw = safeReadJson(FOLLOWED_PLAYERS_META_KEY, {});
  const rawFavorite =
    typeof window !== "undefined" ? window.localStorage.getItem(FAVORITE_CLUB_KEY) : null;
  const hasExplicitSetupFlag =
    typeof window !== "undefined" &&
    window.localStorage.getItem(FOLLOW_SETUP_COMPLETED_KEY) === "true";

  const favoriteClubId =
    rawFavorite && rawFavorite !== "none" && CLUBS_BY_ID.has(rawFavorite)
      ? rawFavorite
      : null;

  const hasAnyFollowed =
    (Array.isArray(clubsArr) && clubsArr.length > 0) ||
    (Array.isArray(playersArr) && playersArr.length > 0);

  const setupCompleted =
    hasExplicitSetupFlag ||
    rawFavorite === "none" ||
    Boolean(favoriteClubId) ||
    hasAnyFollowed;

  return {
    followedClubIds: new Set(Array.isArray(clubsArr) ? clubsArr : []),
    followedPlayerIds: new Set(Array.isArray(playersArr) ? playersArr : []),
    playerMeta:
      playerMetaRaw && typeof playerMetaRaw === "object" && !Array.isArray(playerMetaRaw)
        ? playerMetaRaw
        : {},
    favoriteClubId,
    favoriteClub: favoriteClubId ? CLUBS_BY_ID.get(favoriteClubId) || null : null,
    hasNoFavorite: rawFavorite === "none" || (setupCompleted && !favoriteClubId),
    setupCompleted,
  };
}

export function saveFollowedClubIds(clubIds) {
  const arr = [...clubIds];
  safeWriteJson(FOLLOWED_CLUBS_KEY, arr);
  notifyFollowChanged();
}

export function toggleFollowedClubId(clubId) {
  const state = loadFollowState();
  const next = new Set(state.followedClubIds);
  if (next.has(clubId)) {
    next.delete(clubId);
  } else {
    next.add(clubId);
  }
  safeWriteJson(FOLLOWED_CLUBS_KEY, [...next]);
  notifyFollowChanged();
  return next;
}

export function toggleFollowedPlayerItem(player) {
  if (!player?.id) return loadFollowState();
  const state = loadFollowState();
  const nextIds = new Set(state.followedPlayerIds);
  const nextMeta = { ...state.playerMeta };

  if (nextIds.has(player.id)) {
    nextIds.delete(player.id);
  } else {
    nextIds.add(player.id);
    nextMeta[player.id] = player;
  }
  safeWriteJson(FOLLOWED_PLAYERS_KEY, [...nextIds]);
  safeWriteJson(FOLLOWED_PLAYERS_META_KEY, nextMeta);
  notifyFollowChanged();
  return { followedPlayerIds: nextIds, playerMeta: nextMeta };
}

export function saveFollowedPlayerMeta(players = []) {
  if (!Array.isArray(players) || players.length === 0) return;
  const current = safeReadJson(FOLLOWED_PLAYERS_META_KEY, {});
  const nextMeta =
    current && typeof current === "object" && !Array.isArray(current) ? { ...current } : {};
  let changed = false;
  for (const p of players) {
    if (p?.id) {
      nextMeta[p.id] = p;
      changed = true;
    }
  }
  if (changed) {
    safeWriteJson(FOLLOWED_PLAYERS_META_KEY, nextMeta);
  }
}

export function completeFollowSetup({ clubIds, playerIds, playerMeta, favoriteClubId }) {
  if (typeof window === "undefined") return;
  const finalClubs = new Set(clubIds || []);
  if (favoriteClubId && favoriteClubId !== "none") {
    finalClubs.add(favoriteClubId);
  }

  safeWriteJson(FOLLOWED_CLUBS_KEY, [...finalClubs]);
  safeWriteJson(FOLLOWED_PLAYERS_KEY, [...(playerIds || [])]);
  if (playerMeta && typeof playerMeta === "object") {
    safeWriteJson(FOLLOWED_PLAYERS_META_KEY, playerMeta);
  }
  window.localStorage.setItem(
    FAVORITE_CLUB_KEY,
    favoriteClubId && favoriteClubId !== "none" ? favoriteClubId : "none"
  );
  window.localStorage.setItem(FOLLOW_SETUP_COMPLETED_KEY, "true");
  notifyFollowChanged();
}

export function applyCloudFollowState({
  favoriteClubId,
  followedClubIds,
  followedPlayerIds,
  followSetupCompleted,
} = {}) {
  if (typeof window === "undefined") return;
  const current = loadFollowState();
  let changed = false;

  if (Array.isArray(followedClubIds) && followedClubIds.length > 0 && current.followedClubIds.size === 0) {
    safeWriteJson(FOLLOWED_CLUBS_KEY, followedClubIds);
    changed = true;
  }
  if (Array.isArray(followedPlayerIds) && followedPlayerIds.length > 0 && current.followedPlayerIds.size === 0) {
    safeWriteJson(FOLLOWED_PLAYERS_KEY, followedPlayerIds);
    changed = true;
  }
  if (!current.setupCompleted && (followSetupCompleted || favoriteClubId === "none" || (favoriteClubId && CLUBS_BY_ID.has(favoriteClubId)))) {
    if (favoriteClubId) {
      window.localStorage.setItem(
        FAVORITE_CLUB_KEY,
        favoriteClubId === "none" ? "none" : CLUBS_BY_ID.has(favoriteClubId) ? favoriteClubId : "none"
      );
    }
    window.localStorage.setItem(FOLLOW_SETUP_COMPLETED_KEY, "true");
    changed = true;
  }
  if (changed) notifyFollowChanged();
}

export function subscribeFollowState(callback) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback(loadFollowState());
  window.addEventListener(FOLLOW_STATE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(FOLLOW_STATE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
