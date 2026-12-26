import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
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
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { applyCloudFollowState, loadFollowState } from "@/src/data/followStorage";
import { getPlayerCartoonAvatar } from "@/src/data/offlineCartoonStore";
import { getOfflinePlayerById } from "@/src/data/offlinePlayerStore";
import { normalizeLanguageLabel } from "@/src/data/translationCatalog";

const SETTINGS_LS_KEY = "mfn_user_settings_v1";
const PROFILE_PREFS_LS_KEY = "mfn_user_profile_prefs_v1";
const SAVED_ARTICLES_LS_KEY = "mfn_saved_articles_v1";
const SAVED_VIDEOS_LS_KEY = "mfn_saved_videos_v2";
const HISTORY_LS_KEY = "mfn_user_history_v1";
const USER_ACTIVITY_EVENT = "mfn_user_activity_changed";

export const DEFAULT_USER_SETTINGS = {
  enabled: true,
  followedTeamsOnly: true,
  goalsAndKickoff: true,
  matchReminders: true,
  breakingNews: true,
  videoHighlights: false,
  chatAlerts: true,
  defaultMatchTab: "Top",
  offlineAutoSync: true,
  language: "Ghana (EN)",
  theme: "dark", // "dark" | "light"
  headerStyle: "default", // "default" | "green" | "red"
};

export const DEFAULT_PROFILE_PREFS = {
  displayName: "",
  handle: "",
  bio: "",
  avatarMode: "provider", // "provider" | "cartoon"
  cartoonPlayerId: "",
};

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
    // ignore quota errors
  }
}

function emitChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(USER_ACTIVITY_EVENT));
}

function sanitizeId(raw = "") {
  const cleaned = String(raw || "").replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 120);
  return cleaned || `item_${Date.now()}`;
}

export function loadUserSettings() {
  const stored = safeReadJson(SETTINGS_LS_KEY, {});
  const merged = { ...DEFAULT_USER_SETTINGS, ...(stored || {}) };
  merged.language = normalizeLanguageLabel(merged.language);
  merged.theme = merged.theme === "light" ? "light" : "dark";
  merged.headerStyle = ["default", "green", "red"].includes(merged.headerStyle)
    ? merged.headerStyle
    : "default";
  return merged;
}

/** @param {Record<string, any>} patch @param {string | null} [uid] */
export function saveUserSettings(patch, uid = null) {
  const next = { ...loadUserSettings(), ...(patch || {}) };
  next.language = normalizeLanguageLabel(next.language);
  next.theme = next.theme === "light" ? "light" : "dark";
  next.headerStyle = ["default", "green", "red"].includes(next.headerStyle)
    ? next.headerStyle
    : "default";
  safeWriteJson(SETTINGS_LS_KEY, next);
  emitChanged();
  if (uid) {
    void persistSettingsToFirestore(uid, next);
  }
  return next;
}

export function loadProfilePrefs() {
  const stored = safeReadJson(PROFILE_PREFS_LS_KEY, {});
  return { ...DEFAULT_PROFILE_PREFS, ...(stored || {}) };
}

/** @param {Record<string, any>} patch @param {string | null} [uid] @param {any} [user] */
export function saveProfilePrefs(patch, uid = null, user = null) {
  const next = { ...loadProfilePrefs(), ...(patch || {}) };
  safeWriteJson(PROFILE_PREFS_LS_KEY, next);
  emitChanged();
  if (uid) {
    void persistProfilePrefsToFirestore(uid, next, user);
  }
  return next;
}

export function loadSavedArticlesMap() {
  const stored = safeReadJson(SAVED_ARTICLES_LS_KEY, {});
  return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}

export function isArticleSaved(articleId) {
  if (!articleId) return false;
  return Boolean(loadSavedArticlesMap()[articleId]);
}

export function toggleSaveArticle(article, uid = null) {
  if (!article?.id) return { saved: false, map: loadSavedArticlesMap() };
  const map = loadSavedArticlesMap();
  const exists = Boolean(map[article.id]);
  const next = { ...map };
  if (exists) {
    delete next[article.id];
  } else {
    next[article.id] = {
      id: article.id,
      title: article.title || "",
      snippet: article.snippet || "",
      image: article.image || "",
      source: article.source || article.club || "My Football News",
      timeAgo: article.timeAgo || "Recently",
      section: article.section || "news",
      savedAt: Date.now(),
    };
  }
  safeWriteJson(SAVED_ARTICLES_LS_KEY, next);
  emitChanged();

  if (uid && !isDeviceOffline()) {
    const itemId = sanitizeId(`news_${article.id}`);
    const ref = doc(db, "users", uid, "saved_items", itemId);
    if (exists) {
      deleteDoc(ref).catch((err) => {
        if (!isOfflineOrNetworkError(err)) {
          handleFirestoreError(err, OperationType.DELETE, `users/${uid}/saved_items/${itemId}`);
        }
      });
    } else {
      setDoc(ref, {
        uid,
        itemId,
        kind: "news",
        title: String(article.title || "News").slice(0, 300),
        subtitle: String(article.source || article.club || "My Football News").slice(0, 200),
        image: String(article.image || "").slice(0, 2048),
        category: String(article.section || "news").slice(0, 80),
        timeLabel: String(article.timeAgo || "Just now").slice(0, 80),
        savedAt: serverTimestamp(),
      }).catch((err) => {
        if (!isOfflineOrNetworkError(err)) {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}/saved_items/${itemId}`);
        }
      });
    }
  }
  return { saved: !exists, map: next };
}

export function syncSavedVideoToCloud(video, isSaved, uid = null) {
  if (!uid || !video?.id || isDeviceOffline()) return;
  const itemId = sanitizeId(`video_${video.id}`);
  const ref = doc(db, "users", uid, "saved_items", itemId);
  if (!isSaved) {
    deleteDoc(ref).catch((err) => {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/saved_items/${itemId}`);
      }
    });
  } else {
    setDoc(ref, {
      uid,
      itemId,
      kind: "video",
      title: String(video.title || "Video").slice(0, 300),
      subtitle: String(video.channel || "Highlights").slice(0, 200),
      image: String(video.image || "").slice(0, 2048),
      category: String(video.league || "Highlights").slice(0, 80),
      timeLabel: String(video.ago || "Recent").slice(0, 80),
      youtubeId: String(video.youtubeId || video.id || "").slice(0, 64),
      channel: String(video.channel || "").slice(0, 120),
      views: String(video.views || "").slice(0, 40),
      league: String(video.league || "").slice(0, 80),
      savedAt: serverTimestamp(),
    }).catch((err) => {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/saved_items/${itemId}`);
      }
    });
  }
}

export function loadHistoryItems() {
  const arr = safeReadJson(HISTORY_LS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export function recordHistoryItem(entry, uid = null) {
  if (!entry?.title) return;
  const list = loadHistoryItems();
  const dedupeKey = `${entry.category}_${entry.subType || ""}_${entry.targetId || entry.title}`;
  const filtered = list.filter(
    (item) => `${item.category}_${item.subType || ""}_${item.targetId || item.title}` !== dedupeKey
  );
  const newItem = {
    id: sanitizeId(`h_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
    category: entry.category || "view", // "comment_like" | "video" | "view"
    subType: entry.subType || "article",
    targetId: String(entry.targetId || ""),
    title: String(entry.title || "").slice(0, 300),
    detail: String(entry.detail || "").slice(0, 500),
    image: String(entry.image || "").slice(0, 2048),
    league: String(entry.league || "").slice(0, 80),
    payload: entry.payload || null,
    timestamp: Date.now(),
  };
  const next = [newItem, ...filtered].slice(0, 250);
  safeWriteJson(HISTORY_LS_KEY, next);
  emitChanged();

  if (uid && !isDeviceOffline()) {
    const ref = doc(db, "users", uid, "history_items", newItem.id);
    setDoc(ref, {
      uid,
      historyId: newItem.id,
      category: newItem.category,
      subType: newItem.subType.slice(0, 40),
      targetId: newItem.targetId.slice(0, 128),
      title: newItem.title,
      detail: newItem.detail,
      image: newItem.image,
      league: newItem.league,
      createdAt: serverTimestamp(),
    }).catch((err) => {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/history_items/${newItem.id}`);
      }
    });
  }
  return newItem;
}

export function deleteHistoryItem(historyId, uid = null) {
  const next = loadHistoryItems().filter((item) => item.id !== historyId);
  safeWriteJson(HISTORY_LS_KEY, next);
  emitChanged();
  if (uid && historyId && !isDeviceOffline()) {
    const cleanId = sanitizeId(historyId);
    deleteDoc(doc(db, "users", uid, "history_items", cleanId)).catch((err) => {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/history_items/${cleanId}`);
      }
    });
  }
  return next;
}

export function clearHistoryCategory(category, uid = null) {
  const current = loadHistoryItems();
  const toDelete = current.filter((item) => !category || item.category === category);
  const next = category ? current.filter((item) => item.category !== category) : [];
  safeWriteJson(HISTORY_LS_KEY, next);
  emitChanged();

  if (uid && toDelete.length > 0 && !isDeviceOffline()) {
    const batch = writeBatch(db);
    for (const item of toDelete.slice(0, 200)) {
      batch.delete(doc(db, "users", uid, "history_items", sanitizeId(item.id)));
    }
    batch.commit().catch((err) => {
      if (!isOfflineOrNetworkError(err)) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/history_items`);
      }
    });
  }
  return next;
}

async function persistSettingsToFirestore(uid, settings) {
  if (isDeviceOffline()) return;
  const userPath = `users/${uid}`;
  try {
    const ref = doc(db, "users", uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const { language, ...notifFields } = settings;
    await updateDoc(ref, {
      language: String(language || "Ghana (EN)").slice(0, 40),
      notificationSettings: {
        enabled: Boolean(notifFields.enabled),
        followedTeamsOnly: Boolean(notifFields.followedTeamsOnly),
        goalsAndKickoff: Boolean(notifFields.goalsAndKickoff),
        matchReminders: Boolean(notifFields.matchReminders),
        breakingNews: Boolean(notifFields.breakingNews),
        videoHighlights: Boolean(notifFields.videoHighlights),
        chatAlerts: Boolean(notifFields.chatAlerts),
        defaultMatchTab: ["All", "Follow", "Top"].includes(notifFields.defaultMatchTab)
          ? notifFields.defaultMatchTab
          : "Top",
        offlineAutoSync: Boolean(notifFields.offlineAutoSync),
      },
      updatedAt: serverTimestamp(),
    });
    import("@/src/lib/fcmMessaging")
      .then((m) => m.syncFcmTokenPreferences({ user: { uid }, settings }))
      .catch(() => {});
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }
}

const PUBLIC_SEED_PROFILES = {
  "paddy johnson": {
    handle: "paddyj_fut",
    bio: "International football follower | Tactics & tournament debates",
    favoriteClubId: "epl-arsenal",
    followedClubIds: ["epl-arsenal", "epl-liverpool"],
    followedPlayerIds: [],
  },
  "marco silva": {
    handle: "marcosilva_pt",
    bio: "Portuguese football & Liga Portugal watcher | Youth talent scout",
    favoriteClubId: "epl-man-utd",
    followedClubIds: ["epl-man-utd", "esp-real-madrid"],
    followedPlayerIds: ["p-1077894"],
  },
  wolvesfanatic: {
    handle: "wolvesfanatic",
    bio: "Molineux faithful | Premier League matchday regular",
    favoriteClubId: "epl-wolves",
    followedClubIds: ["epl-wolves"],
    followedPlayerIds: [],
  },
  ajaxamsterdam9: {
    handle: "ajaxamsterdam9",
    bio: "Amsterdam total football | Eredivisie & UCL follower",
    favoriteClubId: "ned-ajax",
    followedClubIds: ["ned-ajax", "esp-barcelona"],
    followedPlayerIds: [],
  },
};

function sanitizePublicHandle(raw = "", fallbackName = "fan") {
  const base = String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .split("@")[0]
    .replace(/[^a-zA-Z0-9_.]/g, "")
    .slice(0, 40);
  if (base) return base;
  const fromName = String(fallbackName || "fan")
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, "")
    .slice(0, 24);
  return fromName || "fan";
}

function sanitizeSafeDisplayName(raw = "", fallback = "Football Fan") {
  const s = String(raw || "").trim();
  if (!s) return fallback;
  const safe = s.includes("@") ? s.split("@")[0].trim() : s;
  return safe.slice(0, 60) || fallback;
}

function sanitizePublicAvatarUrl(raw = "") {
  const url = String(raw || "").trim();
  if (!url) return "";
  if (url.startsWith("/") || url.startsWith("https://") || url.startsWith("http://") || url.startsWith("data:image/")) {
    return url.slice(0, 2048);
  }
  return "";
}

function findClubIdByLabel(label = "") {
  const q = String(label || "").trim().toLowerCase();
  if (!q) return "";
  const match = ALL_FOLLOW_CLUBS.find(
    (c) =>
      c.name?.toLowerCase() === q ||
      c.short?.toLowerCase() === q ||
      c.name?.toLowerCase().includes(q)
  );
  return match?.id || "";
}

function buildPublicProfilePayload(uid, user = null, overrideFollow = null, overridePrefs = null) {
  const prefs = overridePrefs || loadProfilePrefs();
  const follow = overrideFollow || loadFollowState();
  const displayName = sanitizeSafeDisplayName(
    prefs.displayName || user?.displayName || user?.email?.split("@")[0] || "",
    "Football Fan"
  );
  const handle = sanitizePublicHandle(prefs.handle, displayName);
  const bio = String(prefs.bio || "").trim().slice(0, 160);
  const avatarMode = prefs.avatarMode === "cartoon" ? "cartoon" : "provider";
  const cartoonPlayerId = String(prefs.cartoonPlayerId || "").slice(0, 128);
  const photoUrl = String(user?.photoURL || "").slice(0, 2048);
  const favoriteClubId = String(
    follow.favoriteClubId || (follow.hasNoFavorite ? "none" : "")
  ).slice(0, 128);
  const followedClubIds = Array.isArray(follow.followedClubIds)
    ? follow.followedClubIds.map((id) => String(id || "").slice(0, 128)).filter(Boolean).slice(0, 120)
    : [];
  const followedPlayerIds = Array.isArray(follow.followedPlayerIds)
    ? follow.followedPlayerIds.map((id) => String(id || "").slice(0, 128)).filter(Boolean).slice(0, 200)
    : [];

  return {
    uid,
    displayName,
    handle,
    bio,
    avatarMode,
    cartoonPlayerId,
    photoUrl,
    favoriteClubId,
    followedClubIds,
    followedPlayerIds,
  };
}

export async function syncPublicProfileToFirestore(
  uid,
  user = null,
  overrideFollow = null,
  overridePrefs = null
) {
  if (!uid || !/^[a-zA-Z0-9_\-]{1,128}$/.test(uid) || isDeviceOffline()) return;
  const pubPath = `public_profiles/${uid}`;
  const pubRef = doc(db, "public_profiles", uid);
  const payload = buildPublicProfilePayload(uid, user || auth?.currentUser || null, overrideFollow, overridePrefs);
  try {
    const snap = await getDoc(pubRef);
    if (!snap.exists()) {
      await setDoc(pubRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      const { uid: _omitUid, ...updatable } = payload;
      await updateDoc(pubRef, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.WRITE, pubPath);
    }
  }
}

export function getCurrentCommenterIdentity(user = null) {
  const activeUser = user || auth?.currentUser || null;
  const prefs = loadProfilePrefs();
  const follow = loadFollowState();
  const fallbackRaw = activeUser?.displayName || (activeUser?.email ? activeUser.email.split("@")[0] : "");
  const author = sanitizeSafeDisplayName(prefs.displayName || fallbackRaw, activeUser ? "Football Fan" : "You");
  const handle = sanitizePublicHandle(prefs.handle, author === "You" ? "footballfan" : author);
  const cartoonPlayer =
    prefs.avatarMode === "cartoon" && prefs.cartoonPlayerId
      ? getOfflinePlayerById(prefs.cartoonPlayerId)
      : null;
  const avatarImg = cartoonPlayer
    ? getPlayerCartoonAvatar(cartoonPlayer)
    : sanitizePublicAvatarUrl(activeUser?.photoURL || "");
  const parts = author.split(/\s+/).filter(Boolean);
  const initials = parts.length > 1
    ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    : (author[0] || "Y").toUpperCase();

  return {
    uid: activeUser?.uid || "",
    author,
    handle,
    initials,
    avatarBg: "#00c853",
    avatarImg,
    favoriteClubId: follow.favoriteClubId || "",
  };
}

function buildFallbackPublicProfile(target = {}) {
  const displayName = sanitizeSafeDisplayName(target.author || target.displayName, "Football Fan");
  const key = displayName.toLowerCase();
  const seed = PUBLIC_SEED_PROFILES[key];
  const matchedTeamClubId = target.teamLabel ? findClubIdByLabel(target.teamLabel) : "";

  const favoriteClubId = seed?.favoriteClubId || matchedTeamClubId || "";
  const followedClubIds = seed?.followedClubIds
    ? seed.followedClubIds
    : matchedTeamClubId
      ? [matchedTeamClubId]
      : [];

  return {
    uid: target.uid || "",
    displayName,
    handle: target.handle
      ? sanitizePublicHandle(target.handle, displayName)
      : seed?.handle || sanitizePublicHandle("", displayName),
    bio:
      seed?.bio ||
      (target.teamLabel && target.teamSide !== "neutral"
        ? `Matchday supporter · ${target.teamLabel}`
        : "Football supporter | Live scores, news & comments"),
    avatarMode: "provider",
    cartoonPlayerId: "",
    avatarUrl: sanitizePublicAvatarUrl(target.avatarImg || target.avatarUrl || ""),
    avatarBg: target.avatarBg || "#16a34a",
    initials: target.initials || displayName[0]?.toUpperCase() || "F",
    favoriteClubId,
    followedClubIds,
    followedPlayerIds: seed?.followedPlayerIds || [],
    teamLabel: target.teamLabel || "",
    teamSide: target.teamSide || "neutral",
    verified: Boolean(target.uid),
    isSelf: false,
  };
}

export async function fetchPublicUserProfile(target = {}) {
  const currentUser = auth?.currentUser || null;
  const cleanUid = typeof target.uid === "string" ? target.uid.trim() : "";
  const isSelf =
    Boolean(target.isOwn && !cleanUid) ||
    Boolean(cleanUid && currentUser?.uid && cleanUid === currentUser.uid);

  if (isSelf) {
    const prefs = loadProfilePrefs();
    const follow = loadFollowState();
    const displayName = sanitizeSafeDisplayName(
      prefs.displayName || currentUser?.displayName || currentUser?.email?.split("@")[0] || target.author,
      "Football Fan"
    );
    const cartoonPlayer =
      prefs.avatarMode === "cartoon" && prefs.cartoonPlayerId
        ? getOfflinePlayerById(prefs.cartoonPlayerId)
        : null;
    const avatarUrl = cartoonPlayer
      ? getPlayerCartoonAvatar(cartoonPlayer)
      : sanitizePublicAvatarUrl(currentUser?.photoURL || target.avatarImg || target.avatarUrl || "");

    return {
      uid: currentUser?.uid || "",
      displayName,
      handle: sanitizePublicHandle(prefs.handle, displayName),
      bio:
        String(prefs.bio || "").trim() ||
        (follow.favoriteClub
          ? `Die-hard ${follow.favoriteClub.name} fan | Football enthusiast`
          : "Football supporter | Live scores, news & highlights"),
      avatarMode: prefs.avatarMode === "cartoon" ? "cartoon" : "provider",
      cartoonPlayerId: prefs.cartoonPlayerId || "",
      avatarUrl,
      avatarBg: target.avatarBg || "#00c853",
      initials: displayName[0]?.toUpperCase() || "U",
      favoriteClubId: follow.favoriteClubId || "",
      followedClubIds: [...(follow.followedClubIds || [])],
      followedPlayerIds: [...(follow.followedPlayerIds || [])],
      teamLabel: target.teamLabel || "",
      teamSide: target.teamSide || "neutral",
      verified: Boolean(currentUser?.uid),
      isSelf: true,
    };
  }

  if (cleanUid && /^[a-zA-Z0-9_\-]{1,128}$/.test(cleanUid) && !isDeviceOffline()) {
    const pubPath = `public_profiles/${cleanUid}`;
    try {
      const snap = await getDoc(doc(db, "public_profiles", cleanUid));
      if (snap.exists()) {
        const d = snap.data() || {};
        const displayName = sanitizeSafeDisplayName(d.displayName || target.author, "Football Fan");
        const cartoonPlayer =
          d.avatarMode === "cartoon" && d.cartoonPlayerId
            ? getOfflinePlayerById(d.cartoonPlayerId)
            : null;
        const avatarUrl = cartoonPlayer
          ? getPlayerCartoonAvatar(cartoonPlayer)
          : sanitizePublicAvatarUrl(d.photoUrl || target.avatarImg || target.avatarUrl || "");

        return {
          uid: cleanUid,
          displayName,
          handle: sanitizePublicHandle(d.handle, displayName),
          bio:
            String(d.bio || "").trim() ||
            "Football supporter | Live scores, news & comments",
          avatarMode: d.avatarMode === "cartoon" ? "cartoon" : "provider",
          cartoonPlayerId: String(d.cartoonPlayerId || ""),
          avatarUrl,
          avatarBg: target.avatarBg || "#16a34a",
          initials: displayName[0]?.toUpperCase() || "F",
          favoriteClubId: d.favoriteClubId && d.favoriteClubId !== "none" ? String(d.favoriteClubId) : "",
          followedClubIds: Array.isArray(d.followedClubIds) ? d.followedClubIds.filter(Boolean) : [],
          followedPlayerIds: Array.isArray(d.followedPlayerIds) ? d.followedPlayerIds.filter(Boolean) : [],
          teamLabel: target.teamLabel || "",
          teamSide: target.teamSide || "neutral",
          verified: true,
          isSelf: false,
        };
      }
    } catch (err) {
      if (!isOfflineOrNetworkError(err)) {
        try {
          handleFirestoreError(err, OperationType.GET, pubPath);
        } catch {
          // Return safe non-contact fallback instead of crashing viewer modal
        }
      }
    }
  }

  return buildFallbackPublicProfile(target);
}

export async function persistFollowStateToFirestore(uid, followSnapshot = null) {
  if (!uid || isDeviceOffline()) return;
  const userPath = `users/${uid}`;
  const state = followSnapshot || loadFollowState();
  try {
    const ref = doc(db, "users", uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      favoriteClubId: String(
        state.favoriteClubId || (state.hasNoFavorite ? "none" : "")
      ).slice(0, 128),
      followSetupCompleted: Boolean(state.setupCompleted),
      followedClubIds: [...(state.followedClubIds || [])].slice(0, 120),
      followedPlayerIds: [...(state.followedPlayerIds || [])].slice(0, 200),
      updatedAt: serverTimestamp(),
    });
    await syncPublicProfileToFirestore(uid, null, state, null);
    import("@/src/lib/fcmMessaging")
      .then((m) => m.syncFcmTokenPreferences({ user: { uid }, followState: state }))
      .catch(() => {});
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }
}

async function persistProfilePrefsToFirestore(uid, prefs, user = null) {
  if (isDeviceOffline()) return;
  const userPath = `users/${uid}`;
  try {
    const ref = doc(db, "users", uid);
    const snap = await getDoc(ref);
    const cleanName =
      String(prefs.displayName || user?.displayName || "Football Fan").trim().slice(0, 60) ||
      "Football Fan";
    const cleanHandle = String(prefs.handle || "")
      .trim()
      .replace(/^@+/, "")
      .replace(/[^a-zA-Z0-9_.]/g, "")
      .slice(0, 40);
    const cleanBio = String(prefs.bio || "").trim().slice(0, 160);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      displayName: cleanName,
      handle: cleanHandle,
      bio: cleanBio,
      avatarMode: prefs.avatarMode === "cartoon" ? "cartoon" : "provider",
      cartoonPlayerId: String(prefs.cartoonPlayerId || "").slice(0, 128),
      photoUrl: String(user?.photoURL || "").slice(0, 2048),
      updatedAt: serverTimestamp(),
    });
    await syncPublicProfileToFirestore(uid, user, null, prefs);
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }
}

export async function syncUserSessionToFirestore(user) {
  if (!user?.uid) return;
  if (isDeviceOffline()) {
    if (typeof window !== "undefined") {
      window.addEventListener(
        "online",
        () => {
          void syncUserSessionToFirestore(user);
        },
        { once: true }
      );
    }
    return;
  }
  const uid = user.uid;
  const userRef = doc(db, "users", uid);
  const privateRef = doc(db, "users", uid, "private", "account");
  const localSettings = loadUserSettings();
  const localPrefs = loadProfilePrefs();
  const localFollow = loadFollowState();

  try {
    const userSnap = await getDoc(userRef);
    const { language, ...notifFields } = localSettings;
    const notifPayload = {
      enabled: Boolean(notifFields.enabled),
      followedTeamsOnly: Boolean(notifFields.followedTeamsOnly),
      goalsAndKickoff: Boolean(notifFields.goalsAndKickoff),
      matchReminders: Boolean(notifFields.matchReminders),
      breakingNews: Boolean(notifFields.breakingNews),
      videoHighlights: Boolean(notifFields.videoHighlights),
      chatAlerts: Boolean(notifFields.chatAlerts),
      defaultMatchTab: ["All", "Follow", "Top"].includes(notifFields.defaultMatchTab)
        ? notifFields.defaultMatchTab
        : "Top",
      offlineAutoSync: Boolean(notifFields.offlineAutoSync),
    };

    if (!userSnap.exists()) {
      const displayName =
        String(localPrefs.displayName || user.displayName || user.email?.split("@")[0] || "Football Fan")
          .trim()
          .slice(0, 60) || "Football Fan";
      const cleanHandle = String(localPrefs.handle || "")
        .trim()
        .replace(/^@+/, "")
        .replace(/[^a-zA-Z0-9_.]/g, "")
        .slice(0, 40);
      const cleanBio = String(localPrefs.bio || "").trim().slice(0, 160);

      await setDoc(userRef, {
        uid,
        displayName,
        handle: cleanHandle,
        bio: cleanBio,
        avatarMode: localPrefs.avatarMode === "cartoon" ? "cartoon" : "provider",
        cartoonPlayerId: String(localPrefs.cartoonPlayerId || "").slice(0, 128),
        photoUrl: String(user.photoURL || "").slice(0, 2048),
        language: String(language || "Ghana (EN)").slice(0, 40),
        favoriteClubId: String(
          localFollow.favoriteClubId || (localFollow.hasNoFavorite ? "none" : "")
        ).slice(0, 128),
        followSetupCompleted: Boolean(localFollow.setupCompleted),
        followedClubIds: [...(localFollow.followedClubIds || [])].slice(0, 120),
        followedPlayerIds: [...(localFollow.followedPlayerIds || [])].slice(0, 200),
        notificationSettings: notifPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const cloud = userSnap.data();
      if (cloud?.notificationSettings || cloud?.language) {
        const mergedSettings = {
          ...localSettings,
          ...(cloud.notificationSettings || {}),
          language: cloud.language || localSettings.language,
        };
        safeWriteJson(SETTINGS_LS_KEY, mergedSettings);
      }
      if (cloud?.displayName || cloud?.avatarMode || cloud?.handle !== undefined || cloud?.bio !== undefined) {
        const mergedPrefs = {
          displayName: cloud.displayName || localPrefs.displayName || user.displayName || "",
          handle: cloud.handle || localPrefs.handle || "",
          bio: cloud.bio || localPrefs.bio || "",
          avatarMode: cloud.avatarMode === "cartoon" ? "cartoon" : "provider",
          cartoonPlayerId: cloud.cartoonPlayerId || "",
        };
        safeWriteJson(PROFILE_PREFS_LS_KEY, mergedPrefs);
      }
      applyCloudFollowState({
        favoriteClubId: cloud?.favoriteClubId,
        followedClubIds: cloud?.followedClubIds,
        followedPlayerIds: cloud?.followedPlayerIds,
        followSetupCompleted: cloud?.followSetupCompleted,
      });
    }

    await syncPublicProfileToFirestore(uid, user, loadFollowState(), loadProfilePrefs());

    const privateSnap = await getDoc(privateRef);
    const providerId = user.providerData?.[0]?.providerId || "password";
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid,
        email: String(user.email || "").slice(0, 256),
        providerId: String(providerId).slice(0, 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email: String(user.email || "").slice(0, 256),
        providerId: String(providerId).slice(0, 64),
        updatedAt: serverTimestamp(),
      });
    }

    // Hydrate cloud saved items
    try {
      const savedSnap = await getDocs(collection(db, "users", uid, "saved_items"));
      const localArticles = loadSavedArticlesMap();
      const localVideos = safeReadJson(SAVED_VIDEOS_LS_KEY, {});
      let articlesChanged = false;
      let videosChanged = false;
      savedSnap.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.kind === "news") {
          const origId = d.itemId.replace(/^news_/, "");
          if (!localArticles[origId]) {
            localArticles[origId] = {
              id: origId,
              title: d.title,
              snippet: "",
              image: d.image || "",
              source: d.subtitle || "My Football News",
              timeAgo: d.timeLabel || "Saved",
              section: d.category || "news",
              savedAt: Date.now(),
            };
            articlesChanged = true;
          }
        } else if (d.kind === "video") {
          const origId = d.youtubeId || d.itemId.replace(/^video_/, "");
          if (!localVideos[origId]) {
            localVideos[origId] = {
              id: origId,
              youtubeId: origId,
              title: d.title,
              channel: d.channel || d.subtitle || "Highlights",
              image: d.image || "",
              league: d.league || d.category || "Highlights",
              views: d.views || "",
              ago: d.timeLabel || "",
            };
            videosChanged = true;
          }
        }
      });
      if (articlesChanged) safeWriteJson(SAVED_ARTICLES_LS_KEY, localArticles);
      if (videosChanged) safeWriteJson(SAVED_VIDEOS_LS_KEY, localVideos);
    } catch {
      // ignore read errors on initial sync
    }

    emitChanged();
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }
}

export async function deleteAllUserCloudData(uid) {
  if (!uid) return;
  try {
    const batch = writeBatch(db);
    const savedDocs = await getDocs(collection(db, "users", uid, "saved_items"));
    savedDocs.forEach((d) => batch.delete(d.ref));
    const historyDocs = await getDocs(collection(db, "users", uid, "history_items"));
    historyDocs.forEach((d) => batch.delete(d.ref));
    const tokenDocs = await getDocs(collection(db, "users", uid, "fcm_tokens"));
    tokenDocs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, "users", uid, "private", "account"));
    batch.delete(doc(db, "public_profiles", uid));
    batch.delete(doc(db, "users", uid));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

export async function submitFeedbackEntry({ kind, rating = 0, subject = "", message = "" }, uid = null) {
  if (!uid) {
    return { savedCloud: false };
  }
  const fbId = sanitizeId(`fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  try {
    await setDoc(doc(db, "feedback_submissions", fbId), {
      uid,
      kind,
      rating: Number(rating) || 0,
      subject: String(subject || "").slice(0, 160),
      message: String(message || "").slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    return { savedCloud: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `feedback_submissions/${fbId}`);
    return { savedCloud: false };
  }
}

export function subscribeUserActivity(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(USER_ACTIVITY_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(USER_ACTIVITY_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
