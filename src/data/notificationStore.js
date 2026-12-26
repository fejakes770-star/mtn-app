import { getAllCachedWebsiteArticles } from "@/src/data/mfnWebsiteApi";
import { loadFollowState } from "@/src/data/followStorage";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import {
  getAllOfflineMatchDays,
  loadMatchAlerts,
} from "@/src/data/offlineMatchStore";
import {
  getCurrentCommenterIdentity,
  loadHistoryItems,
  loadSavedArticlesMap,
} from "@/src/data/userActivityStore";

const READ_NOTIFS_KEY = "mfn_notifications_read_v1";
const DISMISSED_NOTIFS_KEY = "mfn_notifications_dismissed_v1";

const listeners = new Set();

function safeLoadSet(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function safeSaveSet(key, set) {
  try {
    const arr = Array.from(set).slice(-500);
    window.localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // ignore quota errors
  }
}

function emit() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeNotifications(callback) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function getReadNotificationIds() {
  return safeLoadSet(READ_NOTIFS_KEY);
}

export function getDismissedNotificationIds() {
  return safeLoadSet(DISMISSED_NOTIFS_KEY);
}

export function markNotificationRead(id) {
  if (!id) return;
  const set = safeLoadSet(READ_NOTIFS_KEY);
  const key = String(id);
  if (set.has(key)) return;
  set.add(key);
  safeSaveSet(READ_NOTIFS_KEY, set);
  emit();
}

export function markAllNotificationsRead(ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const set = safeLoadSet(READ_NOTIFS_KEY);
  let changed = false;
  for (const id of ids) {
    const key = String(id);
    if (!set.has(key)) {
      set.add(key);
      changed = true;
    }
  }
  if (changed) {
    safeSaveSet(READ_NOTIFS_KEY, set);
    emit();
  }
}

export function dismissNotifications(ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const set = safeLoadSet(DISMISSED_NOTIFS_KEY);
  let changed = false;
  for (const id of ids) {
    const key = String(id);
    if (!set.has(key)) {
      set.add(key);
      changed = true;
    }
  }
  if (changed) {
    safeSaveSet(DISMISSED_NOTIFS_KEY, set);
    emit();
  }
}

function normalizeText(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatRelativeTime(ts) {
  if (!ts || !Number.isFinite(ts) || ts <= 0) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function loadCachedCommentsForArticle(articleId) {
  try {
    const raw = window.localStorage.getItem(`mfn_comments_${articleId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getArticleTimestamp(art) {
  if (typeof art?.publishedTimestamp === "number" && Number.isFinite(art.publishedTimestamp)) {
    return art.publishedTimestamp;
  }
  if (art?.publishedAt) {
    const p = Date.parse(art.publishedAt);
    if (Number.isFinite(p)) return p;
  }
  return 0;
}

export function buildNotifications({
  readArticleIds = new Set(),
  followState = null,
  currentUser = null,
} = {}) {
  const readNotifSet = getReadNotificationIds();
  const dismissedSet = getDismissedNotificationIds();
  const identity = getCurrentCommenterIdentity(currentUser);
  const myUid = currentUser?.uid || identity?.uid || "";
  const myAuthorLower = normalizeText(identity?.author || "");
  const effectiveFollow = followState || loadFollowState();
  const savedMap = loadSavedArticlesMap();
  const historyItems = loadHistoryItems();
  const allArticles = getAllCachedWebsiteArticles();
  const articlesById = new Map(allArticles.map((a) => [String(a.id), a]));

  const commentedArticleIds = new Set();
  for (const h of historyItems) {
    if (h?.category === "comment_like" && h?.subType === "comment" && h?.payload?.id) {
      commentedArticleIds.add(String(h.payload.id));
    }
  }
  const savedIds = new Set(Object.keys(savedMap).map(String));

  const items = [];

  // 1. REPLIES & COMMENTS on articles the user interacted with / saved / read
  const candidateArticleIds = new Set([
    ...savedIds,
    ...commentedArticleIds,
    ...Array.from(readArticleIds || []).map(String).slice(-40),
  ]);

  for (const artId of candidateArticleIds) {
    const article = articlesById.get(artId) || savedMap[artId]?.payload || null;
    if (!article) continue;
    const cachedComments = loadCachedCommentsForArticle(artId);

    for (const c of cachedComments) {
      const isMyComment =
        Boolean(c?.isOwn) ||
        (myUid && c?.uid && String(c.uid) === String(myUid)) ||
        (myAuthorLower && normalizeText(c?.author) === myAuthorLower);

      // Replies to user's own comments
      if (isMyComment && Array.isArray(c?.replies)) {
        for (const r of c.replies) {
          const isMyReply =
            Boolean(r?.isOwn) ||
            (myUid && r?.uid && String(r.uid) === String(myUid)) ||
            (myAuthorLower && normalizeText(r?.author) === myAuthorLower);
          if (isMyReply) continue;
          const notifId = `reply_${artId}_${r.id}`;
          if (dismissedSet.has(notifId)) continue;
          const ts = Number(r.createdAt || r.timestamp) || getArticleTimestamp(article);
          items.push({
            id: notifId,
            category: "replies",
            title: `${r.author || "Someone"} replied to your comment`,
            body: r.text || "",
            subtitle: article.title || "",
            image: article.image || "",
            timeLabel: r.time || formatRelativeTime(ts),
            timestamp: ts,
            read: readNotifSet.has(notifId),
            targetType: "article",
            article,
          });
        }
      } else if (!isMyComment && (savedIds.has(artId) || commentedArticleIds.has(artId))) {
        const notifId = `comment_${artId}_${c.id}`;
        if (dismissedSet.has(notifId)) continue;
        const ts = Number(c.createdAt || c.timestamp) || getArticleTimestamp(article);
        items.push({
          id: notifId,
          category: "comments",
          title: `${c.author || "A fan"} commented on a story you follow`,
          body: c.text || "",
          subtitle: article.title || "",
          image: article.image || "",
          timeLabel: c.time || formatRelativeTime(ts),
          timestamp: ts,
          read: readNotifSet.has(notifId),
          targetType: "article",
          article,
        });
      }
    }

    // If article has comments reported by server on a saved/commented story
    const serverCount = Number(article.commentCount ?? article.commentsCount ?? 0);
    if (
      serverCount > 0 &&
      cachedComments.length === 0 &&
      (savedIds.has(artId) || commentedArticleIds.has(artId))
    ) {
      const notifId = `comment_sum_${artId}_${serverCount}`;
      if (!dismissedSet.has(notifId)) {
        const ts = getArticleTimestamp(article);
        items.push({
          id: notifId,
          category: "comments",
          title: `${serverCount} comment${serverCount === 1 ? "" : "s"} on your saved story`,
          body: article.title || "",
          subtitle: article.category || "News",
          image: article.image || "",
          timeLabel: article.timeAgo || formatRelativeTime(ts),
          timestamp: ts,
          read: readNotifSet.has(notifId),
          targetType: "article",
          article,
        });
      }
    }
  }

  // 2. UNREAD FAVORITE NEWS (followed clubs & players not yet read by the user)
  const followedClubNames = [];
  if (effectiveFollow?.favoriteClub?.name) {
    followedClubNames.push(normalizeText(effectiveFollow.favoriteClub.name));
  }
  if (effectiveFollow?.followedClubIds) {
    for (const cid of effectiveFollow.followedClubIds) {
      const found = ALL_FOLLOW_CLUBS.find((c) => c.id === cid);
      if (found?.name) {
        const n = normalizeText(found.name);
        if (!followedClubNames.includes(n)) followedClubNames.push(n);
      }
    }
  }
  const followedPlayerNames = [];
  if (Array.isArray(effectiveFollow?.followedPlayers)) {
    for (const p of effectiveFollow.followedPlayers) {
      if (p?.name) followedPlayerNames.push(normalizeText(p.name));
    }
  }

  const favKeywords = [...followedClubNames, ...followedPlayerNames].filter((k) => k.length >= 3);
  if (favKeywords.length > 0) {
    let addedFav = 0;
    for (const article of allArticles) {
      if (addedFav >= 15) break;
      const artId = String(article?.id || "");
      if (!artId || readArticleIds?.has(artId)) continue;
      const hay = normalizeText(
        `${article.title || ""} ${article.subtitle || ""} ${(article.clubs || []).join(" ")} ${(article.tags || []).join(" ")}`
      );
      const matched = favKeywords.find((kw) => hay.includes(kw));
      if (!matched) continue;
      const notifId = `favnews_${artId}`;
      if (dismissedSet.has(notifId)) continue;
      const ts = getArticleTimestamp(article);
      addedFav += 1;
      items.push({
        id: notifId,
        category: "favorite",
        title: `Unread ${article.category || "Favorite"} story`,
        body: article.title || "",
        subtitle: article.subtitle || article.sourceName || "My Football News",
        image: article.image || "",
        timeLabel: article.timeAgo || formatRelativeTime(ts),
        timestamp: ts,
        read: readNotifSet.has(notifId),
        targetType: "article",
        article,
      });
    }
  }

  // 3. MATCH ALERTS (live/upcoming matches the user set bell alerts on)
  const alertSet = loadMatchAlerts();
  if (alertSet && alertSet.size > 0) {
    for (const day of getAllOfflineMatchDays()) {
      for (const lg of day.leagues || []) {
        for (const m of lg.matches || []) {
          if (!m?.id || !alertSet.has(String(m.id))) continue;
          const status = String(m.status || "").toLowerCase();
          const notifId = `match_${m.id}_${status}`;
          if (dismissedSet.has(notifId)) continue;
          const ts = m.utcTime ? Date.parse(m.utcTime) || 0 : 0;
          items.push({
            id: notifId,
            category: "matches",
            title:
              status === "live"
                ? `LIVE: ${m.home?.name || "Home"} vs ${m.away?.name || "Away"}`
                : status === "finished"
                  ? `Full Time: ${m.home?.name || "Home"} ${m.home?.score ?? 0} - ${m.away?.score ?? 0} ${m.away?.name || "Away"}`
                  : `Upcoming: ${m.home?.name || "Home"} vs ${m.away?.name || "Away"}`,
            body: lg.name || m.leagueName || "Match Alert",
            subtitle: m.statusLabel || m.timeLabel || "",
            image: m.home?.logo || "",
            timeLabel: status === "live" ? m.statusLabel || "LIVE" : m.timeLabel || "",
            timestamp: ts || Date.now(),
            read: readNotifSet.has(notifId),
            targetType: "match",
            match: { ...m, leagueName: m.leagueName || lg.name || "" },
          });
        }
      }
    }
  }

  items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  return items;
}

export function getUnreadNotificationCount(options = {}) {
  return buildNotifications(options).filter((n) => !n.read).length;
}
