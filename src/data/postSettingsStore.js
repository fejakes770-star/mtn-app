import { useEffect, useState } from "react";

const STORAGE_KEY = "mfn_post_settings_v1";
const CHANGE_EVENT = "mfn_post_settings_changed";

export const DEFAULT_STADIUM_IMAGE_FRAGMENT = "84441d5d6_generated_image.png";

export const DEFAULT_POST_SETTINGS = {
  showCommentCounts: true,
  showTimeAgo: true,
  initialCommentsLimit: 12,
  hiddenPostIds: [],
  hideDefaultImagePosts: true,
  hideBrokenFetchPosts: true,
  blockedPostIds: [],
};

const BROKEN_TITLE_PATTERNS = [
  /^(verifying device|just a moment|attention required|access denied|403 forbidden|404 not found|500 internal server error|503 service unavailable|page not found|blocked|error)\b/i,
  /\b(something went wrong|cloudflare|captcha|verify you are human|bot check|enable javascript)\b/i,
];

const BROKEN_TEXT_PATTERNS = [
  /something went wrong/i,
  /automated access\s*\(\s*robots,\s*crawlers/i,
  /sorry,\s*this blog is currently unavailable/i,
  /checking your browser/i,
  /verify you are human/i,
  /enable javascript and cookies/i,
  /content is (currently )?unavailable/i,
  /temporarily unavailable/i,
  /this page isn['’]t available/i,
  /failed to (load|fetch)\s+(this\s+)?(article|story|content|page)/i,
  /could not (load|fetch)\s+(this\s+)?(article|story|content|page)/i,
  /error (loading|fetching)\s+(this\s+)?(article|story|content|page)/i,
  /access to this page has been denied/i,
];

const BOILERPLATE_ONLY_LINES = [
  /^#+\s*match center\s*&?\s*official where to watch$/i,
  /^#+\s*around sky$/i,
  /^#+\s*upgrade to get all of sky sports/i,
  /^verifying device\.?$/i,
];

const listeners = new Set();

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

export function loadPostSettings() {
  if (typeof window === "undefined") return { ...DEFAULT_POST_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_POST_SETTINGS };
    const parsed = JSON.parse(raw);
    const limitNum = Number(parsed?.initialCommentsLimit);
    return {
      showCommentCounts:
        typeof parsed?.showCommentCounts === "boolean"
          ? parsed.showCommentCounts
          : DEFAULT_POST_SETTINGS.showCommentCounts,
      showTimeAgo:
        typeof parsed?.showTimeAgo === "boolean"
          ? parsed.showTimeAgo
          : DEFAULT_POST_SETTINGS.showTimeAgo,
      initialCommentsLimit:
        Number.isFinite(limitNum) && limitNum >= 1 && limitNum <= 200
          ? Math.round(limitNum)
          : DEFAULT_POST_SETTINGS.initialCommentsLimit,
      hiddenPostIds: Array.isArray(parsed?.hiddenPostIds)
        ? parsed.hiddenPostIds.map((id) => String(id))
        : [],
      hideDefaultImagePosts:
        typeof parsed?.hideDefaultImagePosts === "boolean"
          ? parsed.hideDefaultImagePosts
          : DEFAULT_POST_SETTINGS.hideDefaultImagePosts,
      hideBrokenFetchPosts:
        typeof parsed?.hideBrokenFetchPosts === "boolean"
          ? parsed.hideBrokenFetchPosts
          : DEFAULT_POST_SETTINGS.hideBrokenFetchPosts,
      blockedPostIds: Array.isArray(parsed?.blockedPostIds)
        ? parsed.blockedPostIds.map((id) => String(id))
        : [],
    };
  } catch {
    return { ...DEFAULT_POST_SETTINGS };
  }
}

export function savePostSettings(patch) {
  const current = loadPostSettings();
  const next = {
    ...current,
    ...(patch || {}),
    hiddenPostIds: Array.isArray(patch?.hiddenPostIds)
      ? Array.from(new Set(patch.hiddenPostIds.map((id) => String(id))))
      : current.hiddenPostIds,
    blockedPostIds: Array.isArray(patch?.blockedPostIds)
      ? Array.from(new Set(patch.blockedPostIds.map((id) => String(id)))).slice(-1000)
      : current.blockedPostIds,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  notifyListeners();
  return next;
}

export function hidePostById(postId) {
  if (!postId) return loadPostSettings();
  const current = loadPostSettings();
  const idStr = String(postId);
  if (current.hiddenPostIds.includes(idStr)) return current;
  return savePostSettings({ hiddenPostIds: [...current.hiddenPostIds, idStr] });
}

export function restorePostById(postId) {
  if (!postId) return loadPostSettings();
  const current = loadPostSettings();
  const idStr = String(postId);
  return savePostSettings({
    hiddenPostIds: current.hiddenPostIds.filter((id) => id !== idStr),
  });
}

export function restoreAllHiddenPosts() {
  return savePostSettings({ hiddenPostIds: [] });
}

export function recordBlockedPostId(postId) {
  if (!postId) return loadPostSettings();
  const current = loadPostSettings();
  const idStr = String(postId).trim();
  if (!idStr || current.blockedPostIds.includes(idStr)) return current;
  return savePostSettings({ blockedPostIds: [...current.blockedPostIds, idStr] });
}

export function clearAutoBlockedPosts() {
  return savePostSettings({ blockedPostIds: [] });
}

export function subscribePostSettings(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  const onStorage = (e) => {
    if (!e || e.key === STORAGE_KEY) listener();
  };
  const onEvent = () => listener();
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
    window.addEventListener(CHANGE_EVENT, onEvent);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(CHANGE_EVENT, onEvent);
    }
  };
}

export function usePostSettings() {
  const [settings, setSettings] = useState(() => loadPostSettings());
  useEffect(() => {
    return subscribePostSettings(() => {
      setSettings(loadPostSettings());
    });
  }, []);
  return settings;
}

export function isDefaultOrMissingImageUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return true;
  const lower = value.toLowerCase();
  if (
    lower.includes(DEFAULT_STADIUM_IMAGE_FRAGMENT) ||
    lower.includes("fallback-pitch") ||
    lower.includes("default-stadium") ||
    lower.includes("default_stadium") ||
    lower.includes("placeholder-pitch") ||
    lower.includes("/assets/fallback") ||
    lower.endsWith("/fallback.svg") ||
    lower.endsWith("/fallback.png") ||
    lower.endsWith("/placeholder.png") ||
    lower.endsWith("/placeholder.jpg")
  ) {
    return true;
  }
  // External API articles returning relative "/assets/..." or "/images/..." do not exist in this app
  if (lower.startsWith("/assets/") || lower.startsWith("/images/")) {
    return true;
  }
  if (lower.startsWith("data:image/")) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol !== "https:" && parsed.protocol !== "http:";
  } catch {
    // Allow app-local bundled root images like "/pwa-192x192.png" only if not a fallback
    if (lower.startsWith("/") && /\.(png|jpe?g|webp|avif)(\?|$)/i.test(lower)) {
      return false;
    }
    return true;
  }
}

export function isBrokenOrErrorArticle(article) {
  if (!article) return true;
  if (article.fetchFailed === true) return true;

  const title = String(article.title || "").trim();
  if (!title || title.length < 4) return true;
  if (BROKEN_TITLE_PATTERNS.some((re) => re.test(title))) {
    return true;
  }

  const subtitle = String(article.subtitle || article.snippet || "").trim();
  const bodyArr = Array.isArray(article.paragraphs)
    ? article.paragraphs
    : Array.isArray(article.body)
      ? article.body
      : typeof article.body === "string"
        ? article.body.split(/\n+/)
        : [];
  const cleanedLines = bodyArr.map((l) => String(l || "").trim()).filter(Boolean);
  const bodyJoined = cleanedLines.join(" ");

  if (subtitle && BROKEN_TEXT_PATTERNS.some((re) => re.test(subtitle))) {
    return true;
  }
  if (bodyJoined && BROKEN_TEXT_PATTERNS.some((re) => re.test(bodyJoined))) {
    return true;
  }

  // Filter out stub articles whose entire body consists solely of boilerplate headings / markdown images
  if (cleanedLines.length > 0) {
    const substantiveLines = cleanedLines.filter((line) => {
      if (BOILERPLATE_ONLY_LINES.some((re) => re.test(line))) return false;
      if (/^!\[[^\]]*\]\([^)]+\)$/.test(line)) return false;
      return true;
    });
    if (substantiveLines.length === 0) {
      return true;
    }
  }

  return false;
}

export function getPostBlockReason(article, settings = null) {
  if (!article || !article.id) return "broken_fetch";
  const cfg = settings || loadPostSettings();
  const idStr = String(article.id);

  if (Array.isArray(cfg.hiddenPostIds) && cfg.hiddenPostIds.includes(idStr)) {
    return "hidden";
  }
  if (cfg.hideBrokenFetchPosts !== false) {
    if (Array.isArray(cfg.blockedPostIds) && cfg.blockedPostIds.includes(idStr)) {
      return "blocked";
    }
    if (isBrokenOrErrorArticle(article)) {
      return "broken_fetch";
    }
  }
  if (cfg.hideDefaultImagePosts !== false) {
    const rawImg =
      article.rawImageUrl !== undefined
        ? article.rawImageUrl
        : article.imageUrl || article.image || "";
    if (isDefaultOrMissingImageUrl(rawImg)) {
      return "default_image";
    }
  }
  return null;
}

export function shouldDisplayPost(article, settings = null, deletedIdsSet = null) {
  if (!article || !article.id) return false;
  if (deletedIdsSet && deletedIdsSet.has(String(article.id))) return false;
  return getPostBlockReason(article, settings) === null;
}

export function isMfeatures24Article(article) {
  if (!article) return false;
  const id = String(article.id || "").toLowerCase();
  if (id.startsWith("live_fallback_") || id.startsWith("live_")) {
    return false;
  }
  return true;
}
