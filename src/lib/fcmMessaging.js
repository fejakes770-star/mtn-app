import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  db,
  firebaseApp,
  handleFirestoreError,
  isDeviceOffline,
  isOfflineOrNetworkError,
  OperationType,
} from "@/src/lib/firebase";
import { loadFollowState } from "@/src/data/followStorage";
import { loadUserSettings } from "@/src/data/userActivityStore";

const FCM_TOKEN_LS_KEY = "mfn_fcm_token_v1";
const FCM_TOKEN_ID_LS_KEY = "mfn_fcm_token_id_v1";
const FCM_SYNC_STATUS_LS_KEY = "mfn_fcm_sync_status_v1";

function sanitizeId(raw = "") {
  const cleaned = String(raw || "")
    .replace(/[^a-zA-Z0-9_\-]/g, "_")
    .slice(0, 120);
  return cleaned || `web_${Date.now()}`;
}

function getOrCreateDeviceTokenId() {
  if (typeof window === "undefined") return "web_device";
  try {
    const existing = window.localStorage.getItem(FCM_TOKEN_ID_LS_KEY);
    if (existing && /^[a-zA-Z0-9_\-]{1,128}$/.test(existing)) {
      return existing;
    }
    const generated = sanitizeId(
      `web_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`
    );
    window.localStorage.setItem(FCM_TOKEN_ID_LS_KEY, generated);
    return generated;
  } catch {
    return "web_device";
  }
}

export function getSavedFcmToken() {
  if (typeof window === "undefined") return "";
  try {
    return String(window.localStorage.getItem(FCM_TOKEN_LS_KEY) || "");
  } catch {
    return "";
  }
}

function setSavedFcmToken(token) {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(FCM_TOKEN_LS_KEY, String(token));
    } else {
      window.localStorage.removeItem(FCM_TOKEN_LS_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getFcmSyncStatus() {
  if (typeof window === "undefined") {
    return { synced: false, hasToken: false, reason: "ssr", updatedAt: 0 };
  }
  try {
    const raw = window.localStorage.getItem(FCM_SYNC_STATUS_LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore parse errors
  }
  return {
    synced: false,
    hasToken: Boolean(getSavedFcmToken()),
    reason: "not_synced",
    updatedAt: 0,
  };
}

function saveFcmSyncStatus(patch) {
  const next = {
    ...getFcmSyncStatus(),
    ...(patch || {}),
    updatedAt: Date.now(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(FCM_SYNC_STATUS_LS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("mfn_fcm_status_changed", { detail: next }));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function subscribeFcmStatus(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("mfn_fcm_status_changed", callback);
  return () => window.removeEventListener("mfn_fcm_status_changed", callback);
}

export function getNotificationPermissionStatus() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return window.Notification.permission || "default";
}

export async function isFcmWebSupported() {
  if (
    typeof window === "undefined" ||
    !("serviceWorker" in navigator) ||
    !("Notification" in window)
  ) {
    return false;
  }
  try {
    const messagingMod = await import("firebase/messaging");
    return Boolean(await messagingMod.isSupported());
  } catch {
    return false;
  }
}

function getVapidKey() {
  try {
    return String(import.meta.env.VITE_FIREBASE_VAPID_KEY || "").trim();
  } catch {
    return "";
  }
}

export function resolveArticleTargetFromPayload(payload = {}) {
  const rawUrl = String(
    payload.article_url || payload.articleUrl || payload.url || payload.link || ""
  ).trim();
  if (!rawUrl) return "";

  try {
    const base = typeof window !== "undefined" ? window.location.origin : "https://example.com";
    const parsed = new URL(rawUrl, base);
    const qArticle = parsed.searchParams.get("article") || parsed.searchParams.get("news");
    if (qArticle) return qArticle.trim();
    const hashMatch = parsed.hash.match(/^#read-(.+)$/);
    if (hashMatch?.[1]) return decodeURIComponent(hashMatch[1]).trim();
    const slug = parsed.pathname.split("/").filter(Boolean).pop() || "";
    if (slug && slug !== "index.html") return decodeURIComponent(slug).trim();
  } catch {
    const hashMatch = rawUrl.match(/#read-([^&?#]+)/);
    if (hashMatch?.[1]) return decodeURIComponent(hashMatch[1]).trim();
    const qMatch = rawUrl.match(/[?&](?:article|news)=([^&#]+)/);
    if (qMatch?.[1]) return decodeURIComponent(qMatch[1]).trim();
  }
  return rawUrl;
}

export function normalizeFcmPayload(raw = {}) {
  const data = raw?.data && typeof raw.data === "object" ? raw.data : raw;
  const notification = raw?.notification && typeof raw.notification === "object" ? raw.notification : {};
  const headline = String(
    data.headline || data.title || notification.title || "Breaking Football News"
  ).trim();
  const matchTag = String(
    data.match_tag || data.matchTag || data.tag || data.category || notification.body || ""
  ).trim();
  const imageUrl = String(
    data.image_url || data.imageUrl || data.image || notification.image || ""
  ).trim();
  const articleUrl = String(
    data.article_url || data.articleUrl || data.url || data.link || ""
  ).trim();
  return {
    id: String(data.id || raw?.messageId || `fcm_${Date.now()}`),
    headline,
    match_tag: matchTag,
    image_url: imageUrl,
    article_url: articleUrl,
    articleId: resolveArticleTargetFromPayload({ article_url: articleUrl }),
    receivedAt: Date.now(),
  };
}

function buildPreferenceSnapshot(overrideSettings = null, overrideFollow = null) {
  const settings = overrideSettings || loadUserSettings();
  const follow = overrideFollow || loadFollowState();
  const favoriteClubId = String(
    follow?.favoriteClubId || (follow?.hasNoFavorite ? "none" : "")
  ).slice(0, 128);
  const followedClubIds = Array.isArray(follow?.followedClubIds)
    ? follow.followedClubIds
        .map((id) => String(id || "").slice(0, 128))
        .filter(Boolean)
        .slice(0, 120)
    : [];
  return {
    enabled: settings?.enabled !== false,
    followedTeamsOnly: Boolean(settings?.followedTeamsOnly),
    favoriteClubId,
    followedClubIds,
  };
}

async function persistFcmTokenDoc(uid, token, overrideSettings = null, overrideFollow = null) {
  if (!uid || !token || isDeviceOffline()) return false;
  const tokenId = getOrCreateDeviceTokenId();
  const docPath = `users/${uid}/fcm_tokens/${tokenId}`;
  const docRef = doc(db, "users", uid, "fcm_tokens", tokenId);
  const prefs = buildPreferenceSnapshot(overrideSettings, overrideFollow);
  const userAgent =
    typeof navigator !== "undefined" ? String(navigator.userAgent || "").slice(0, 300) : "";

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        uid,
        tokenId,
        token: String(token).slice(0, 4096),
        platform: "web",
        enabled: prefs.enabled,
        followedTeamsOnly: prefs.followedTeamsOnly,
        favoriteClubId: prefs.favoriteClubId,
        followedClubIds: prefs.followedClubIds,
        userAgent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        token: String(token).slice(0, 4096),
        platform: "web",
        enabled: prefs.enabled,
        followedTeamsOnly: prefs.followedTeamsOnly,
        favoriteClubId: prefs.favoriteClubId,
        followedClubIds: prefs.followedClubIds,
        userAgent,
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    }
    return false;
  }
}

export async function registerAndSyncFcmToken({
  user = null,
  settings = null,
  followState = null,
  requestPermission = false,
} = {}) {
  const uid = user?.uid || "";
  if (!uid) {
    return saveFcmSyncStatus({ synced: false, hasToken: false, reason: "signed_out" });
  }

  const supported = await isFcmWebSupported();
  if (!supported) {
    return saveFcmSyncStatus({ synced: false, hasToken: false, reason: "unsupported" });
  }

  let permission = getNotificationPermissionStatus();
  if (requestPermission && permission === "default") {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      permission = "denied";
    }
  }

  if (permission !== "granted") {
    // Still update an existing registered token's preferences if present
    const savedToken = getSavedFcmToken();
    if (savedToken) {
      await persistFcmTokenDoc(uid, savedToken, settings, followState);
    }
    return saveFcmSyncStatus({
      synced: Boolean(savedToken),
      hasToken: Boolean(savedToken),
      permission,
      reason: permission === "denied" ? "permission_denied" : "permission_default",
    });
  }

  const vapidKey = getVapidKey();
  if (!vapidKey) {
    return saveFcmSyncStatus({
      synced: false,
      hasToken: false,
      permission,
      reason: "missing_vapid_key",
    });
  }

  try {
    const swRegistration = await navigator.serviceWorker.register(
      "/firebase-messaging-sw.js",
      { scope: "/" }
    );
    const messagingMod = await import("firebase/messaging");
    const messaging = messagingMod.getMessaging(firebaseApp);
    const token = await messagingMod.getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    });

    if (!token) {
      return saveFcmSyncStatus({
        synced: false,
        hasToken: false,
        permission,
        reason: "empty_token",
      });
    }

    setSavedFcmToken(token);
    const savedOk = await persistFcmTokenDoc(uid, token, settings, followState);
    return saveFcmSyncStatus({
      synced: savedOk,
      hasToken: true,
      permission,
      reason: savedOk ? "ok" : "offline_pending",
    });
  } catch (err) {
    console.warn("FCM registration skipped:", err?.message || err);
    return saveFcmSyncStatus({
      synced: false,
      hasToken: Boolean(getSavedFcmToken()),
      permission,
      reason: "registration_error",
    });
  }
}

export async function syncFcmTokenPreferences({
  user = null,
  settings = null,
  followState = null,
} = {}) {
  const uid = user?.uid || "";
  const token = getSavedFcmToken();
  if (!uid || !token) return false;
  const ok = await persistFcmTokenDoc(uid, token, settings, followState);
  if (ok) {
    saveFcmSyncStatus({ synced: true, hasToken: true, reason: "ok" });
  }
  return ok;
}

export async function removeFcmTokenFromFirestore(uid) {
  if (!uid || isDeviceOffline()) return;
  const tokenId = getOrCreateDeviceTokenId();
  const docPath = `users/${uid}/fcm_tokens/${tokenId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "fcm_tokens", tokenId));
    setSavedFcmToken("");
    saveFcmSyncStatus({ synced: false, hasToken: false, reason: "removed" });
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
  }
}

export async function listenForegroundFcmMessages(onPayload) {
  if (typeof onPayload !== "function") return () => {};
  const supported = await isFcmWebSupported();
  if (!supported) return () => {};

  try {
    const messagingMod = await import("firebase/messaging");
    const messaging = messagingMod.getMessaging(firebaseApp);
    return messagingMod.onMessage(messaging, (rawPayload) => {
      const settings = loadUserSettings();
      // Respect the user's in-app notifications toggle
      if (settings?.enabled === false) return;
      onPayload(normalizeFcmPayload(rawPayload));
    });
  } catch {
    return () => {};
  }
}
