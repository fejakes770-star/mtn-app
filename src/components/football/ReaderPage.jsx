import { useEffect, useMemo, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  Download,
  Forward,
  Heart,
  Maximize2,
  MessageSquareText,
  Pencil,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import OptimizedNewsImage from "@/src/components/football/OptimizedNewsImage";
import AdSlot from "@/src/components/football/AdSlot";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";
import CommentSystem from "@/src/components/football/CommentSystem";
import SocialEmbed, {
  detectSocialEmbed,
  extractSocialUrlsFromText,
} from "@/src/components/football/SocialEmbed";
import {
  getArticleDetails,
  getRelatedArticles,
} from "@/src/data/footballNews";
import {
  loadFollowState,
  subscribeFollowState,
  toggleFollowedClubId,
  toggleFollowedPlayerItem,
} from "@/src/data/followStorage";
import {
  findOfflinePlayerByName,
  getOfflinePlayerById,
  subscribeOfflinePlayers,
} from "@/src/data/offlinePlayerStore";
import { auth } from "@/src/lib/firebase";
import { loadFollowState as loadCurrentFollows } from "@/src/data/followStorage";
import {
  fetchWebsiteArticleComments,
  fetchWebsiteArticleDetail,
  getCachedArticleUserReaction,
  getCachedFullWebsiteArticle,
  getWebsiteAuthSession,
  loadCachedArticleComments,
  mergeWebsiteArticles,
  postWebsiteArticleComment,
  prefetchWebsiteArticle,
  preloadArticleImage,
  reactToWebsiteArticle,
  reactToWebsiteComment,
  safeHttpUrl,
  subscribeWebsiteSync,
} from "@/src/data/mfnWebsiteApi";
import {
  isArticleSaved,
  recordHistoryItem,
  toggleSaveArticle,
} from "@/src/data/userActivityStore";

const WEBSITE_REACTIONS = [
  { key: "fire", emoji: "⚡", label: "Hyped" },
  { key: "goal", emoji: "⚽", label: "Masterclass" },
  { key: "shock", emoji: "💔", label: "Shocker" },
  { key: "applause", emoji: "👏", label: "Respect" },
];

function parseInlineImageUrl(line) {
  const match = String(line || "").trim().match(/^!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)$/i);
  return match ? safeHttpUrl(match[1], "") : "";
}

function ArticleBodyBlock({ block, onExpandImage }) {
  const text = String(block || "").trim();
  if (!text) return null;

  const imageUrl = parseInlineImageUrl(text);
  if (imageUrl) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onExpandImage?.(imageUrl, "")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onExpandImage?.(imageUrl, "");
          }
        }}
        className="my-3 cursor-pointer overflow-hidden rounded-xl bg-secondary"
      >
        <OptimizedNewsImage
          src={imageUrl}
          alt=""
          kind="hero"
          eager
          className="aspect-[16/10] w-full object-cover"
        />
      </div>
    );
  }

  if (text.startsWith("## ")) {
    return (
      <h2 className="pt-2 font-heading text-[18px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
        {text.slice(3).trim()}
      </h2>
    );
  }

  if (text.startsWith("### ")) {
    return (
      <h3 className="pt-1 font-heading text-[16px] font-bold text-[#0f172a] dark:text-[#f5f5f5]">
        {text.slice(4).trim()}
      </h3>
    );
  }

  if (text.startsWith("> ")) {
    return (
      <blockquote className="rounded-r-lg border-l-2 border-[#16a34a] bg-[#f1f5f9] px-3.5 py-2.5 text-[14.5px] italic leading-[1.5] text-[#1e293b] dark:border-[#00e676] dark:bg-[#262626]/70 dark:text-[#f5f5f5]/90">
        {text.slice(2).trim()}
      </blockquote>
    );
  }

  const standaloneUrl = safeHttpUrl(text, "");
  if (/^https?:\/\/\S+$/i.test(text) && standaloneUrl) {
    if (detectSocialEmbed(standaloneUrl)) {
      return <SocialEmbed url={standaloneUrl} />;
    }
    return (
      <p className="truncate text-[13.5px]">
        <a
          href={standaloneUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#12a644] underline decoration-[#12a644]/40 hover:opacity-80 dark:text-[#00e676] dark:decoration-[#00e676]/40"
        >
          {standaloneUrl}
        </a>
      </p>
    );
  }

  const inlineSocialUrls = extractSocialUrlsFromText(text);
  if (inlineSocialUrls.length > 0) {
    return (
      <div>
        <p>{text}</p>
        {inlineSocialUrls.map((url) => (
          <SocialEmbed key={url} url={url} />
        ))}
      </div>
    );
  }

  return <p>{text}</p>;
}

function loadInitialComments(article) {
  const cached = loadCachedArticleComments(article?.id);
  if (cached.length > 0) return cached;
  return [];
}

function getLocalVoterKey(uid = "") {
  if (uid) return String(uid);
  try {
    const key = "mfn_local_voter_id";
    let existing = window.localStorage.getItem(key);
    if (!existing) {
      existing = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      window.localStorage.setItem(key, existing);
    }
    return existing;
  } catch {
    return "local_guest";
  }
}

function formatLocalAiComment(raw, voterKey = "") {
  const author = String(raw?.author || "Football Fan").trim() || "Football Fan";
  const likedBy = Array.isArray(raw?.likedBy) ? raw.likedBy.map(String) : [];
  const createdMs = raw?.createdAt ? new Date(raw.createdAt).getTime() : 0;
  const diffMin = createdMs ? Math.max(0, Math.floor((Date.now() - createdMs) / 60000)) : 0;
  const time =
    diffMin < 1
      ? "Just now"
      : diffMin < 60
        ? `${diffMin}m ago`
        : diffMin < 1440
          ? `${Math.floor(diffMin / 60)}h ago`
          : `${Math.floor(diffMin / 1440)}d ago`;

  return {
    id: String(raw?.id || `aic_${Math.random().toString(36).slice(2, 8)}`),
    uid: String(raw?.uid || ""),
    author,
    handle: String(raw?.handle || `@${author.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14) || "fan"}`),
    initials: String(raw?.initials || author.slice(0, 1).toUpperCase() || "F"),
    avatarBg: String(raw?.avatarBg || "#16a34a"),
    avatarImg: "",
    clubBadge: String(raw?.clubBadge || ""),
    source: raw?.source || "app_ai",
    parentCommentId: raw?.parentCommentId || null,
    time,
    createdAt: raw?.createdAt || null,
    text: String(raw?.text || "").trim(),
    likes: Math.max(0, Number(raw?.likes) || 0),
    liked: Boolean(voterKey && likedBy.includes(String(voterKey))),
    isOwn: false,
    edited: false,
    replies: [],
  };
}

function mergeArticleComments(remoteList = [], localList = []) {
  const byId = new Map();
  const merged = [];
  for (const item of [...remoteList, ...localList]) {
    if (!item || !item.id || byId.has(item.id)) continue;
    byId.set(item.id, item);
    merged.push(item);
  }
  return merged;
}

export default function ReaderPage({ article, readIds, onBack, onSelectArticle, onOpenTopic }) {
  const [liveArticle, setLiveArticle] = useState(
    () => getCachedFullWebsiteArticle(article?.id) || article
  );
  const [catalogVersion, setCatalogVersion] = useState(0);
  const [playerStoreVersion, setPlayerStoreVersion] = useState(0);
  const effectiveArticle = useMemo(() => {
    const cached = getCachedFullWebsiteArticle(article?.id);
    if (liveArticle?.id === article.id) {
      return mergeWebsiteArticles(cached, liveArticle);
    }
    return mergeWebsiteArticles(article, cached);
  }, [article, liveArticle]);
  const details = useMemo(() => {
    void playerStoreVersion;
    return getArticleDetails(effectiveArticle);
  }, [effectiveArticle, playerStoreVersion]);
  const related = useMemo(() => {
    void catalogVersion;
    return getRelatedArticles(effectiveArticle);
  }, [catalogVersion, effectiveArticle]);
  const isWebsiteArticle = Boolean(effectiveArticle?.isWebsiteArticle || String(effectiveArticle?.id || "").startsWith("art-"));

  const [selectedReaction, setSelectedReaction] = useState(
    () => effectiveArticle?.userReaction || getCachedArticleUserReaction(effectiveArticle?.id)
  );
  const [reactionCounts, setReactionCounts] = useState(() => ({
    fire: Math.max(0, Number(effectiveArticle?.reactions?.fire) || 0),
    goal: Math.max(0, Number(effectiveArticle?.reactions?.goal) || 0),
    shock: Math.max(0, Number(effectiveArticle?.reactions?.shock) || 0),
    applause: Math.max(0, Number(effectiveArticle?.reactions?.applause) || 0),
  }));
  const [saved, setSaved] = useState(() => isArticleSaved(article.id));
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [shareCount, setShareCount] = useState(2);
  const [followSnapshot, setFollowSnapshot] = useState(() => loadFollowState());
  const [comments, setComments] = useState(() => loadInitialComments(article));
  const [loadingComments, setLoadingComments] = useState(() => Boolean(isWebsiteArticle));
  const [composerOpen, setComposerOpen] = useState(false);
  const [viewerImage, setViewerImage] = useState(null);
  const [viewerZoom, setViewerZoom] = useState(1);

  useEffect(() => {
    return subscribeFollowState((next) => setFollowSnapshot(next));
  }, []);

  useEffect(() => {
    return subscribeOfflinePlayers(() => setPlayerStoreVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    return subscribeWebsiteSync((detail) => {
      if (detail?.type === "catalog_synced" || detail?.type === "latest_synced" || detail?.type === "deleted_ids") {
        setCatalogVersion((v) => v + 1);
      }
    });
  }, []);

  useEffect(() => {
    let active = true;
    const targetId = article.id;
    const cachedInitial = getCachedFullWebsiteArticle(targetId);
    const hydratedInitial = mergeWebsiteArticles(article, cachedInitial) || article;
    const webMode = Boolean(
      hydratedInitial?.isWebsiteArticle || String(targetId || "").startsWith("art-")
    );
    const currentUid = auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || "";

    setLiveArticle(hydratedInitial);
    setSelectedReaction(
      hydratedInitial?.userReaction || getCachedArticleUserReaction(targetId)
    );
    setReactionCounts({
      fire: Math.max(0, Number(hydratedInitial?.reactions?.fire) || 0),
      goal: Math.max(0, Number(hydratedInitial?.reactions?.goal) || 0),
      shock: Math.max(0, Number(hydratedInitial?.reactions?.shock) || 0),
      applause: Math.max(0, Number(hydratedInitial?.reactions?.applause) || 0),
    });
    setSaved(isArticleSaved(targetId));
    setLiked(false);
    setLikeCount(0);
    setShareCount(2);
    setComments(loadInitialComments(hydratedInitial));
    setComposerOpen(false);
    setViewerImage(null);
    setViewerZoom(1);
    window.scrollTo({ top: 0, behavior: "auto" });

    // Ensure hero image is warmed immediately
    if (hydratedInitial?.image) {
      preloadArticleImage(hydratedInitial.image, "hero");
    }

    const localAiTask = fetchWithTimeout(
      `/api/articles/${encodeURIComponent(targetId)}/ai-comments`,
      {},
      3000
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return [];
        const voterKey = getLocalVoterKey(currentUid);
        const rawList = Array.isArray(data.comments) ? data.comments : [];
        return rawList.map((c) => formatLocalAiComment(c, voterKey)).filter((c) => c.text);
      })
      .catch(() => []);

    if (webMode) {
      setLoadingComments(true);
      const detailTask = fetchWebsiteArticleDetail(targetId).then(({ deleted, article: fresh }) => {
        if (!active) return;
        if (deleted) {
          toast("This article has been removed.");
          onBack?.();
          return;
        }
        if (fresh) {
          setLiveArticle((prev) => mergeWebsiteArticles(prev?.id === targetId ? prev : hydratedInitial, fresh));
          if (fresh.reactions) {
            setReactionCounts({
              fire: Math.max(0, Number(fresh.reactions.fire) || 0),
              goal: Math.max(0, Number(fresh.reactions.goal) || 0),
              shock: Math.max(0, Number(fresh.reactions.shock) || 0),
              applause: Math.max(0, Number(fresh.reactions.applause) || 0),
            });
          }
          if (fresh.userReaction) setSelectedReaction(fresh.userReaction);
        }
      });

      const commentsTask = Promise.all([
        fetchWebsiteArticleComments(targetId, currentUid).catch(() => ({ comments: [] })),
        localAiTask,
      ]).then(([remoteRes, localComments]) => {
        if (!active) return;
        setComments(mergeArticleComments(remoteRes?.comments || [], localComments));
      });

      void Promise.allSettled([detailTask, commentsTask]).finally(() => {
        if (active) setLoadingComments(false);
      });
    } else {
      void localAiTask
        .then((localComments) => {
          if (!active || localComments.length === 0) return;
          setComments((prev) => mergeArticleComments(prev, localComments));
        })
        .finally(() => {
          if (active) setLoadingComments(false);
        });
    }

    return () => {
      active = false;
    };
  }, [article.id]);

  const openImageViewer = (src, caption) => {
    setViewerZoom(1);
    setViewerImage({ src, caption });
  };

  const handleArticleReaction = async (reactionKey) => {
    const prevSelected = selectedReaction;
    const prevCounts = reactionCounts;
    const nextSelected = prevSelected === reactionKey ? null : reactionKey;
    const nextCounts = { ...prevCounts };
    if (prevSelected && nextCounts[prevSelected] > 0) {
      nextCounts[prevSelected] = Math.max(0, nextCounts[prevSelected] - 1);
    }
    if (nextSelected) {
      nextCounts[nextSelected] = (nextCounts[nextSelected] || 0) + 1;
    }
    setSelectedReaction(nextSelected);
    setReactionCounts(nextCounts);

    if (!isWebsiteArticle) return;
    try {
      const uid = auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || null;
      const res = await reactToWebsiteArticle(effectiveArticle.id, reactionKey, uid);
      setReactionCounts(res.reactions);
      setSelectedReaction(res.userReaction);
    } catch {
      setSelectedReaction(prevSelected);
      setReactionCounts(prevCounts);
      toast.error("Could not save reaction. Please try again.");
    }
  };

  const handleCommentsChange = (nextComments) => {
    const prevTopCount = comments.length;
    const prevReplyCount = comments.reduce((s, c) => s + (c.replies?.length || 0), 0);
    const nextReplyCount = nextComments.reduce((s, c) => s + (c.replies?.length || 0), 0);
    if (nextComments.length > prevTopCount && nextComments[0]?.isOwn) {
      recordHistoryItem(
        {
          category: "comment_like",
          subType: "comment",
          targetId: `${article.id}_${nextComments[0].id}`,
          title: article.title,
          detail: `Commented: "${nextComments[0].text}"`,
          image: article.image || "",
          league: article.source || "News",
          payload: article,
        },
        auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || null
      );
    } else if (nextReplyCount > prevReplyCount) {
      recordHistoryItem(
        {
          category: "comment_like",
          subType: "comment",
          targetId: `${article.id}_reply_${Date.now()}`,
          title: article.title,
          detail: "Replied to a discussion thread",
          image: article.image || "",
          league: article.source || "News",
          payload: article,
        },
        auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || null
      );
    }
    setComments(nextComments);
    try {
      window.localStorage.setItem(`mfn_comments_${article.id}`, JSON.stringify(nextComments));
    } catch {
      // ignore storage errors
    }
  };

  const handlePostWebsiteComment = async ({ text, identity }) => {
    const uid = auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || "";
    const clubBadge = loadCurrentFollows()?.favoriteClub?.name || "";
    const authorName =
      identity?.author ||
      auth.currentUser?.displayName ||
      getWebsiteAuthSession().user?.displayName ||
      "Football Fan";
    const result = await postWebsiteArticleComment(effectiveArticle.id, {
      text,
      author: authorName,
      userId: uid,
      clubBadge,
    });
    const localAi = comments.filter((c) => c.source === "app_ai");
    setComments(mergeArticleComments(result.comments || [], localAi));
    void fetchWithTimeout(
      `/api/articles/${encodeURIComponent(effectiveArticle.id)}/ai-comments/mirror`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: result.comment?.id,
          author: authorName,
          text,
          userId: uid,
          clubBadge,
        }),
      },
      2500
    ).catch(() => {});
    recordHistoryItem(
      {
        category: "comment_like",
        subType: "comment",
        targetId: `${effectiveArticle.id}_${result.comment?.id || Date.now()}`,
        title: effectiveArticle.title,
        detail: `Commented: "${text}"`,
        image: effectiveArticle.image || "",
        league: effectiveArticle.source || "News",
        payload: effectiveArticle,
      },
      uid || null
    );
  };

  const handlePostWebsiteReply = async ({ text, parentCommentId, identity }) => {
    const uid = auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || "";
    const clubBadge = loadCurrentFollows()?.favoriteClub?.name || "";
    const result = await postWebsiteArticleComment(effectiveArticle.id, {
      text,
      author: identity?.author || auth.currentUser?.displayName || getWebsiteAuthSession().user?.displayName || "Football Fan",
      userId: uid,
      parentCommentId,
      clubBadge,
    });
    setComments(result.comments);
    recordHistoryItem(
      {
        category: "comment_like",
        subType: "comment",
        targetId: `${effectiveArticle.id}_reply_${Date.now()}`,
        title: effectiveArticle.title,
        detail: `Replied: "${text}"`,
        image: effectiveArticle.image || "",
        league: effectiveArticle.source || "News",
        payload: effectiveArticle,
      },
      uid || null
    );
  };

  const handleToggleWebsiteCommentLike = async (commentId, replyId = null) => {
    const targetId = replyId || commentId;
    const prevComments = comments;
    const optimistic = comments.map((c) => {
      if (replyId && c.id === commentId) {
        return {
          ...c,
          replies: (c.replies || []).map((r) =>
            r.id === replyId
              ? { ...r, liked: !r.liked, likes: r.liked ? Math.max(0, r.likes - 1) : r.likes + 1 }
              : r
          ),
        };
      }
      if (!replyId && c.id === commentId) {
        return { ...c, liked: !c.liked, likes: c.liked ? Math.max(0, c.likes - 1) : c.likes + 1 };
      }
      return c;
    });
    setComments(optimistic);
    if (!isWebsiteArticle) {
      try {
        window.localStorage.setItem(`mfn_comments_${article.id}`, JSON.stringify(optimistic));
      } catch {
        // ignore storage errors
      }
      return;
    }
    const targetComment = !replyId ? comments.find((c) => c.id === commentId) : null;
    if (targetComment?.source === "app_ai") {
      try {
        const uid = auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || "";
        await fetchWithTimeout(
          `/api/articles/${encodeURIComponent(effectiveArticle.id)}/ai-comments/${encodeURIComponent(targetId)}/like`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ voterId: getLocalVoterKey(uid) }),
          },
          2500
        );
      } catch {
        // optimistic local state already updated
      }
      return;
    }
    try {
      const uid = auth.currentUser?.uid || getWebsiteAuthSession().user?.uid || null;
      const res = await reactToWebsiteComment(effectiveArticle.id, targetId, uid);
      if (Array.isArray(res.comments)) {
        const localAi = prevComments.filter((c) => c.source === "app_ai");
        setComments(mergeArticleComments(res.comments, localAi));
      }
    } catch {
      setComments(prevComments);
      toast.error("Could not update like.");
    }
  };

  const totalCommentCount = useMemo(
    () =>
      comments.reduce(
        (sum, item) => sum + 1 + (item.replies ? item.replies.length : 0),
        0
      ),
    [comments]
  );

  const isTopicFollowed = (topic) => {
    if (topic.type === "club") {
      const cid = topic.clubId || topic.id;
      return followSnapshot.followedClubIds.has(cid) || followSnapshot.favoriteClubId === cid;
    }
    const pid = topic.playerId || topic.id;
    return followSnapshot.followedPlayerIds.has(pid);
  };

  const toggleTopicFollow = (topic) => {
    if (topic.type === "club") {
      const cid = topic.clubId || topic.id;
      const next = toggleFollowedClubId(cid);
      toast(next.has(cid) ? `Following ${topic.name}` : `Unfollowed ${topic.name}`);
      return;
    }

    const offlinePlayer =
      getOfflinePlayerById(topic.playerId || topic.id) ||
      findOfflinePlayerByName(topic.name);
    const pid = offlinePlayer?.id || topic.playerId || topic.id;
    const playerObj = offlinePlayer || topic.playerData || {
      id: pid,
      name: topic.name,
      shortName: topic.name,
      clubName: "Real Madrid",
      clubColor: topic.bg || "#374151",
      league: "La Liga",
      position: "MID",
      isManager: false,
      photoUrl: topic.avatar || "",
    };
    const res = toggleFollowedPlayerItem(playerObj);
    toast(
      res.followedPlayerIds.has(pid)
        ? `Following ${topic.name}`
        : `Unfollowed ${topic.name}`
    );
  };

  const handleToggleSave = () => {
    const res = toggleSaveArticle(article, auth.currentUser?.uid || null);
    setSaved(res.saved);
    toast(res.saved ? "Saved to your profile" : "Removed from saved");
  };

  const handleShare = async () => {
    setShareCount((prev) => prev + 1);
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: article.title, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    toast("Article link copied");
  };

  const handleDownloadImage = async (targetSrc = article.image) => {
    try {
      const response = await fetchWithTimeout(targetSrc, {}, 3000);
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = `${article.id}-my-football-news.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
      toast("Image downloaded");
    } catch {
      const link = document.createElement("a");
      link.href = targetSrc;
      link.download = `${article.id}-my-football-news.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast("Download started");
    }
  };

  const scrollToComments = (openInput = false) => {
    if (openInput) setComposerOpen(true);
    document.getElementById("comments")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const shareUrl = useMemo(() => {
    const webUrl = safeHttpUrl(effectiveArticle?.sourceUrl || "", "");
    if (typeof window !== "undefined") {
      try {
        const current = new URL(window.location.href);
        if (effectiveArticle?.id) {
          current.searchParams.set("article", String(effectiveArticle.id));
        }
        return current.toString();
      } catch {
        return webUrl || window.location.href;
      }
    }
    return webUrl;
  }, [effectiveArticle?.id, effectiveArticle?.sourceUrl]);

  const fallbackShareOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const encodedShareText = encodeURIComponent(`${article.title || "My Football News"}`);
  const encodedShareUrl = encodeURIComponent(shareUrl || fallbackShareOrigin);
  const encodedWhatsAppText = encodeURIComponent(
    `${article.title || "My Football News"}\n${shareUrl || fallbackShareOrigin}`
  );

  return (
    <div
      data-mfn-exact="true"
      className="min-h-screen bg-[#f1f5f9] text-[#0f172a] dark:bg-[#121212] dark:text-[#f5f5f5]"
    >
      <div className="mx-auto w-full max-w-[480px] pb-[calc(58px+env(safe-area-inset-bottom))]">
        <header
          data-mfn-exact="true"
          className="sticky top-0 z-30 border-b border-[#e2e8f0] bg-white pt-[env(safe-area-inset-top)] text-[#0f172a] dark:border-white/[0.08] dark:bg-[#1E1E1E] dark:text-white"
        >
          <div className="flex h-[52px] items-center justify-between gap-3 px-2.5">
            <div className="flex min-w-0 items-center gap-0.5">
              <button
                type="button"
                aria-label="Back"
                onClick={onBack}
                className="mfn-tap-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0f172a] transition-colors hover:bg-black/5 dark:text-white dark:hover:bg-white/10"
              >
                <ChevronLeft className="h-6 w-6" strokeWidth={2.8} />
              </button>

              <span className="truncate text-[20px] font-bold tracking-[-0.015em] text-[#0f172a] dark:text-white">
                My Football News
              </span>
            </div>

            <button
              type="button"
              aria-label={`Jump to comments (${totalCommentCount})`}
              onClick={() => scrollToComments(false)}
              className="mfn-tap-btn flex shrink-0 items-center gap-1.5 rounded-full border-[1.8px] border-[#00b636] bg-white px-3 py-1 text-[#00b636] transition-colors hover:bg-[#00b636]/5 dark:border-[#00e676] dark:bg-transparent dark:text-[#00e676] dark:hover:bg-[#00e676]/10"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-[17px] w-[17px] shrink-0"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 3.5c-4.7 0-8.5 3.4-8.5 7.6 0 1.9.8 3.6 2.1 4.9-.2 1.4-.7 2.8-1.3 3.7 1.7-.2 3.3-.8 4.4-1.5 1 .3 2.1.5 3.3.5 4.7 0 8.5-3.4 8.5-7.6S16.7 3.5 12 3.5Z"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinejoin="round"
                />
                <circle cx="8.5" cy="11.1" r="1.25" fill="currentColor" />
                <circle cx="12" cy="11.1" r="1.25" fill="currentColor" />
                <circle cx="15.5" cy="11.1" r="1.25" fill="currentColor" />
              </svg>
              <span className="font-mono text-[13.5px] font-bold leading-none tabular-nums">
                {totalCommentCount}
              </span>
            </button>
          </div>
        </header>

        {/* Top Section */}
        <article className="animate-mfn-reader-enter border-b-4 border-[#e5e7eb] bg-white px-4 pt-4 pb-6 text-[#0f172a] dark:border-[#121212] dark:bg-[#1E1E1E] dark:text-[#f5f5f5]">
          <h1 className="font-heading text-[22px] font-extrabold leading-[1.24] tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
            {effectiveArticle.title}
          </h1>

          <p className="mt-2.5 text-[13px] text-[#64748b] dark:text-[#94a3b8]">
            {details.timeAgo} / {details.author.toLowerCase()}
          </p>

          <p className="mt-4 text-[15.5px] leading-[1.55] text-[#1e293b] dark:text-[#f5f5f5]/95">
            {details.lead}
          </p>

          <div
            onClick={() =>
              openImageViewer(effectiveArticle.image, details.lead || effectiveArticle.title)
            }
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openImageViewer(effectiveArticle.image, details.lead || effectiveArticle.title);
              }
            }}
            data-preserve-dark="true"
            className="relative mt-4 cursor-pointer overflow-hidden rounded-2xl bg-[#1a1a1a]"
          >
            <OptimizedNewsImage
              src={effectiveArticle.image}
              alt={effectiveArticle.title}
              kind="hero"
              eager
              highPriority
              className="aspect-[16/10] w-full object-cover"
            />
            <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-sm">
              <Maximize2 className="h-3.5 w-3.5 text-[#00e676]" />
              Tap to expand &amp; download
            </span>
          </div>

          <div className="mt-5 space-y-4 text-[15.5px] leading-[1.6] text-[#1e293b] dark:text-[#e5e5e5]">
            {details.paragraphs.map((paragraph, index) => (
              <ArticleBodyBlock
                key={index}
                block={paragraph}
                onExpandImage={openImageViewer}
              />
            ))}
          </div>

          {Array.isArray(effectiveArticle?.keyTakeaways) && effectiveArticle.keyTakeaways.length > 0 && (
            <div className="mt-5 rounded-xl border border-[#16a34a]/30 bg-[#16a34a]/[0.06] p-3.5 dark:border-[#00e676]/25 dark:bg-[#00e676]/[0.06]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#12a644] dark:text-[#00e676]">
                Key Takeaways
              </p>
              <ul className="mt-2 space-y-1.5 text-[13.5px] leading-relaxed text-[#1e293b] dark:text-[#e5e5e5]">
                {effectiveArticle.keyTakeaways.map((point, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#12a644] dark:bg-[#00e676]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Reaction & Share Section */}
          <div data-mfn-exact="true" className="mt-6">
            <p className="font-mono text-[12px] font-medium uppercase tracking-[0.06em] text-[#64748b] dark:text-[#cbd5e1]">
              WHAT&apos;S YOUR REACTION TO THIS ANALYSIS?
            </p>

            <div className="mt-3.5 grid grid-cols-4 gap-2.5">
              {WEBSITE_REACTIONS.map((reaction) => {
                const active = selectedReaction === reaction.key;
                const count = isWebsiteArticle
                  ? reactionCounts[reaction.key] || 0
                  : (details.baseReactions[reaction.key] || 0) + (active ? 1 : 0);

                return (
                  <button
                    key={reaction.key}
                    type="button"
                    onClick={() => void handleArticleReaction(reaction.key)}
                    aria-pressed={active}
                    className={`mfn-tap-btn flex flex-col items-center justify-center rounded-2xl border px-1.5 py-3.5 transition-colors ${
                      active
                        ? "border-[#12a644] bg-[#12a644]/10 dark:border-[#00e676] dark:bg-[#00e676]/12"
                        : "border-[#e2e8f0] bg-[#f8f9fa] hover:border-[#cbd5e1] dark:border-[#242424] dark:bg-[#161616] dark:hover:border-[#363636]"
                    }`}
                  >
                    <span className="text-[24px] leading-none" role="img" aria-hidden="true">
                      {reaction.emoji}
                    </span>
                    <span className="mt-2.5 font-mono text-[14px] font-bold leading-none tabular-nums text-[#0f172a] dark:text-[#f5f5f5]">
                      {count}
                    </span>
                    <span className="mt-1.5 max-w-full truncate text-[11.5px] font-medium leading-none text-[#64748b] dark:text-[#94a3b8]">
                      {reaction.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Share to others */}
            <div className="mt-7">
              <p className="text-center text-[15px] font-medium text-[#0f172a] dark:text-[#f5f5f5]">
                Share to others
              </p>
              <div className="mt-4 flex items-center justify-around border-t border-[#e2e8f0] pt-5 dark:border-[#262626]">
                <a
                  href={`https://wa.me/?text=${encodedWhatsAppText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShareCount((prev) => prev + 1)}
                  className="mfn-tap-btn flex flex-col items-center gap-2"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f1f5f9] dark:bg-[#1c1c1c]">
                    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
                      <circle cx="16" cy="16" r="14" fill="#ffffff" />
                      <path
                        fill="#25D366"
                        d="M16 4C9.38 4 4 9.38 4 16c0 2.13.56 4.13 1.54 5.86L4 28l6.33-1.52A11.94 11.94 0 0 0 16 28c6.62 0 12-5.38 12-12S22.62 4 16 4Zm6.94 16.95c-.29.82-1.7 1.57-2.34 1.66-.6.08-1.35.12-2.18-.14-.5-.16-1.15-.37-1.97-.72-3.47-1.5-5.73-5.02-5.9-5.25-.17-.23-1.41-1.88-1.41-3.58s.89-2.54 1.21-2.89c.32-.35.69-.43.92-.43h.66c.21 0 .5-.08.78.59.29.69.98 2.4 1.07 2.57.09.17.14.37.03.6-.11.23-.17.37-.34.57-.17.2-.36.45-.52.6-.17.17-.35.36-.15.7.2.35.9 1.48 1.93 2.4 1.33 1.18 2.44 1.55 2.79 1.72.35.17.55.14.75-.09.2-.23.86-1 1.09-1.35.23-.35.46-.29.78-.17.32.11 2.02.95 2.36 1.12.35.17.58.26.66.4.09.14.09.82-.2 1.64Z"
                      />
                    </svg>
                  </span>
                  <span className="text-[12px] font-medium text-[#334155] dark:text-[#e5e5e5]">
                    Whatsapp
                  </span>
                </a>

                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodedShareUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShareCount((prev) => prev + 1)}
                  className="mfn-tap-btn flex flex-col items-center gap-2"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f1f5f9] dark:bg-[#1c1c1c]">
                    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
                      <rect x="3" y="3" width="26" height="26" rx="7" fill="#1877F2" />
                      <path
                        fill="#ffffff"
                        d="M20.4 16.9l.6-3.9h-3.7v-2.5c0-1.1.5-2.1 2.2-2.1h1.7V5.1s-1.5-.3-3-.3c-3.1 0-5.1 1.9-5.1 5.2V13H9.7v3.9h3.4v9.4a13.4 13.4 0 0 0 4.2 0v-9.4h3.1Z"
                      />
                    </svg>
                  </span>
                  <span className="text-[12px] font-medium text-[#334155] dark:text-[#e5e5e5]">
                    Facebook
                  </span>
                </a>

                <a
                  href={`https://t.me/share/url?url=${encodedShareUrl}&text=${encodedShareText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShareCount((prev) => prev + 1)}
                  className="mfn-tap-btn flex flex-col items-center gap-2"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f1f5f9] dark:bg-[#1c1c1c]">
                    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
                      <path
                        fill="#29B6F6"
                        d="M27.4 6.3 4.5 15.1c-1.5.6-1.5 1.5-.3 1.9l5.9 1.8 13.6-8.6c.6-.4 1.2-.2.7.2l-11 9.9-.4 6c.6 0 .9-.3 1.2-.6l2.9-2.8 6 4.4c1.1.6 1.9.3 2.2-1l3.9-18.4c.4-1.6-.6-2.3-1.8-1.6Z"
                      />
                    </svg>
                  </span>
                  <span className="text-[12px] font-medium text-[#334155] dark:text-[#e5e5e5]">
                    Telegram
                  </span>
                </a>

                <button
                  type="button"
                  onClick={handleShare}
                  className="mfn-tap-btn flex flex-col items-center gap-2"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f1f5f9] dark:bg-[#1c1c1c]">
                    <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
                      <circle cx="9.5" cy="16" r="2.1" className="fill-[#0f172a] dark:fill-white" />
                      <circle cx="16" cy="16" r="2.1" className="fill-[#0f172a] dark:fill-white" />
                      <circle cx="22.5" cy="16" r="2.1" className="fill-[#0f172a] dark:fill-white" />
                    </svg>
                  </span>
                  <span className="text-[12px] font-medium text-[#334155] dark:text-[#e5e5e5]">
                    More
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Topic Section (Only shown when this post tags or mentions a club/player) */}
          {details.topics.length > 0 && (
          <section className="mt-7 border-t border-[#e2e8f0] pt-5 dark:border-[#121212]">
            <h2 className="font-heading text-[20px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
              Topic
            </h2>
            <div className="mt-4 space-y-3.5">
              {details.topics.map((rawTopic) => {
                const offlinePlayer =
                  rawTopic.type === "player"
                    ? getOfflinePlayerById(rawTopic.playerId || rawTopic.id) ||
                      findOfflinePlayerByName(rawTopic.name)
                    : null;
                const topic = offlinePlayer
                  ? {
                      ...rawTopic,
                      playerId: offlinePlayer.id,
                      playerData: offlinePlayer,
                      avatar: offlinePlayer.photoUrl || rawTopic.avatar,
                      bg: offlinePlayer.clubColor || rawTopic.bg,
                    }
                  : rawTopic;
                const isFollowing = isTopicFollowed(topic);
                const handleOpenActiveTopic = () => {
                  if (topic.type !== "player" && !isFollowing) {
                    toggleTopicFollow(topic);
                  }
                  onOpenTopic?.(topic);
                };
                return (
                  <div key={topic.id} className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleOpenActiveTopic}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity hover:opacity-85"
                    >
                      {topic.logo ? (
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                          <img
                            src={topic.logo}
                            alt={topic.name}
                            className="h-9 w-9 object-contain"
                          />
                        </span>
                      ) : topic.avatar ? (
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#cbd5e1] dark:border-white/20"
                          style={{ backgroundColor: topic.bg || "#1E40AF" }}
                        >
                          <img
                            src={topic.avatar}
                            alt={topic.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top"
                          />
                        </span>
                      ) : (
                        <span
                          data-preserve-dark="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold"
                          style={{
                            backgroundColor: topic.bg,
                            color: topic.text || "#ffffff",
                          }}
                        >
                          {topic.short}
                        </span>
                      )}
                      <span className="truncate text-[15px] font-semibold text-[#0f172a] dark:text-[#f5f5f5]">
                        {topic.name}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleTopicFollow(topic)}
                      className={`shrink-0 rounded-lg px-5 py-1 text-[13px] leading-tight font-bold transition-colors ${
                        isFollowing
                          ? "border border-[#16a34a] bg-[#16a34a]/10 text-[#12a644] dark:border-[#00e676] dark:bg-[#00e676]/15 dark:text-[#00e676]"
                          : "border border-[#0f172a] bg-[#0f172a] text-white hover:bg-[#1e293b] dark:border-white/15 dark:bg-white dark:text-black dark:hover:bg-white/90"
                      }`}
                    >
                      {isFollowing ? "Following" : "Follow"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
          )}
        </article>

        {/* Admin Ad Placement Slot: Article Bottom */}
        <div className="border-b-4 border-[#e5e7eb] bg-[#f8f9fa] dark:border-[#121212] dark:bg-[#181818]">
          <AdSlot screen="Article" position="Bottom of Screen" />
        </div>

        {/* Two-Way Comments Section (Placed BEFORE Related Posts) */}
        <div className="border-b-4 border-[#e5e7eb] bg-white px-4 pt-4 pb-4 text-[#0f172a] dark:border-[#121212] dark:bg-[#1E1E1E] dark:text-white">
          <CommentSystem
            articleKey={effectiveArticle.id}
            totalCommentCount={totalCommentCount}
            comments={comments}
            loadingComments={loadingComments}
            onChangeComments={handleCommentsChange}
            onSubmitComment={isWebsiteArticle ? handlePostWebsiteComment : undefined}
            onSubmitReply={isWebsiteArticle ? handlePostWebsiteReply : undefined}
            onToggleLikeComment={isWebsiteArticle ? (cid) => handleToggleWebsiteCommentLike(cid, null) : undefined}
            onToggleLikeReply={isWebsiteArticle ? (cid, rid) => handleToggleWebsiteCommentLike(cid, rid) : undefined}
            composerOpen={composerOpen}
            onOpenComposer={() => setComposerOpen(true)}
            onCloseComposer={() => setComposerOpen(false)}
            onOpenClubProfile={(club) =>
              onOpenTopic?.({ ...club, type: "club", clubId: club.id })
            }
            onOpenPlayerProfile={(player) =>
              onOpenTopic?.({
                ...player,
                type: "player",
                playerId: player.id,
                playerData: player,
              })
            }
          />
        </div>

        {/* Related News Section */}
        {related.length > 0 && (
          <section className="border-b-4 border-[#e5e7eb] bg-white px-4 py-5 text-[#0f172a] dark:border-[#121212] dark:bg-[#1E1E1E] dark:text-[#f5f5f5]">
            <h2 className="font-heading text-[16px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
              You May Like
            </h2>
            <div className="mt-4">
              {related.map((item) => {
                const isRelatedRead = Boolean(readIds?.has(item.id));
                return (
                  <article
                    key={item.id}
                    onPointerEnter={() => prefetchWebsiteArticle(item)}
                    onTouchStart={() => prefetchWebsiteArticle(item)}
                    onClick={() => onSelectArticle(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectArticle(item);
                      }
                    }}
                    className="flex cursor-pointer gap-3 border-b border-[#e2e8f0] py-3.5 transition-opacity first:pt-0 last:border-b-0 last:pb-0 hover:opacity-85 dark:border-[#121212]"
                  >
                    <div className="h-[68px] w-[114px] shrink-0 overflow-hidden rounded-xl bg-[#f1f5f9] dark:bg-[#2a2a2a]">
                      <OptimizedNewsImage
                        src={item.image}
                        alt=""
                        kind="thumb"
                        eager
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                      <h3
                        data-read={isRelatedRead ? "true" : undefined}
                        className={`line-clamp-2 text-[14.5px] leading-snug ${
                          isRelatedRead
                            ? "font-light text-[#64748b] dark:text-[#f5f5f5]/65"
                            : "font-bold text-[#0f172a] dark:text-[#f5f5f5]"
                        }`}
                      >
                        {item.title}
                      </h3>
                      <span className="text-[12px] text-[#64748b] dark:text-[#94a3b8]">
                        {item.timeAgo}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Fixed Sticky Bottom Comment & Engagement Bar */}
      <div
        data-mfn-exact="true"
        className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-[#e2e8f0] bg-white px-3 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] text-[#0f172a] shadow-[0_-6px_20px_rgba(15,23,42,0.08)] dark:border-white/[0.14] dark:bg-[#1E1E1E] dark:text-white dark:shadow-[0_-6px_20px_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollToComments(true)}
            className="mfn-tap-btn flex h-9 flex-1 items-center gap-2.5 rounded-full border border-[#cbd5e1] bg-[#f1f5f9] px-3.5 text-left transition-colors hover:bg-[#e2e8f0] dark:border-white/[0.14] dark:bg-[#2a2a2a] dark:hover:bg-[#333333]"
          >
            <Pencil className="h-4 w-4 shrink-0 text-[#9333ea] dark:text-[#a855f7]" />
            <span className="h-3.5 border-l border-[#cbd5e1] dark:border-white/20" />
            <span className="text-[13px] font-semibold text-[#0f172a] dark:text-white">
              Comment
            </span>
          </button>

          <button
            type="button"
            onClick={() => scrollToComments(false)}
            className="mfn-tap-btn flex flex-col items-center gap-0.5"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#cbd5e1] bg-[#f1f5f9] transition-colors hover:bg-[#e2e8f0] dark:border-white/[0.14] dark:bg-[#2a2a2a] dark:hover:bg-[#333333]">
              <MessageSquareText className="h-4 w-4 text-[#16a34a] dark:text-[#00e676]" />
            </span>
            <span className="font-mono text-[10px] font-semibold leading-none tabular-nums text-[#16a34a] dark:text-[#00e676]">
              {totalCommentCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !liked;
              setLiked(next);
              setLikeCount((c) => (next ? c + 1 : Math.max(0, c - 1)));
              if (next) {
                recordHistoryItem(
                  {
                    category: "comment_like",
                    subType: "like",
                    targetId: `article_like_${article.id}`,
                    title: article.title,
                    detail: "Liked article",
                    image: article.image || "",
                    league: article.source || "News",
                    payload: article,
                  },
                  auth.currentUser?.uid || null
                );
              }
            }}
            className="flex flex-col items-center gap-0.5"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border border-[#cbd5e1] bg-[#f1f5f9] transition-colors hover:bg-[#e2e8f0] dark:border-white/[0.14] dark:bg-[#2a2a2a] dark:hover:bg-[#333333] ${
                liked ? "ring-1 ring-rose-500/70" : ""
              }`}
            >
              <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
            </span>
            <span className="font-mono text-[10px] font-semibold leading-none tabular-nums text-[#0f172a] dark:text-white/90">
              {likeCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleSave}
            className="mfn-tap-btn flex flex-col items-center gap-0.5"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#cbd5e1] bg-[#f1f5f9] transition-colors hover:bg-[#e2e8f0] dark:border-white/[0.14] dark:bg-[#2a2a2a] dark:hover:bg-[#333333]">
              <Bookmark
                className={`h-4 w-4 ${
                  saved
                    ? "fill-[#16a34a] text-[#16a34a] dark:fill-[#00e676] dark:text-[#00e676]"
                    : "text-[#0f172a] dark:text-white"
                }`}
              />
            </span>
            <span
              className={`text-[10px] font-semibold leading-none ${
                saved
                  ? "text-[#16a34a] dark:text-[#00e676]"
                  : "text-[#0f172a] dark:text-white/90"
              }`}
            >
              {saved ? "Saved" : "Save"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="mfn-tap-btn flex flex-col items-center gap-0.5"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#cbd5e1] bg-[#f1f5f9] transition-colors hover:bg-[#e2e8f0] dark:border-white/[0.14] dark:bg-[#2a2a2a] dark:hover:bg-[#333333]">
              <Forward className="h-4 w-4 text-[#0f172a] dark:text-white" />
            </span>
            <span className="font-mono text-[10px] font-semibold leading-none tabular-nums text-[#0f172a] dark:text-white/90">
              {shareCount}
            </span>
          </button>
        </div>
      </div>

      {/* Fullscreen Image Viewer Modal */}
      {viewerImage && (
        <div data-preserve-dark="true" className="fixed inset-0 z-50 flex flex-col bg-black text-white">
          <div className="mx-auto flex w-full max-w-[480px] items-center justify-between gap-2 px-3 py-3">
            <span className="rounded-md border border-primary/50 bg-primary/15 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
              IMAGE VIEWER
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={viewerZoom <= 0.5}
                onClick={() =>
                  setViewerZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
                }
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E1E1E] text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-40"
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <span className="min-w-[44px] text-center text-xs font-medium text-white/90">
                {Math.round(viewerZoom * 100)}%
              </span>

              <button
                type="button"
                aria-label="Zoom in"
                disabled={viewerZoom >= 3}
                onClick={() =>
                  setViewerZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))
                }
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E1E1E] text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-40"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Download image"
                onClick={() => handleDownloadImage(viewerImage.src)}
                className="flex h-10 w-14 items-center justify-center rounded-full bg-primary text-black transition-opacity hover:opacity-90"
              >
                <Download className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label="Close image viewer"
                onClick={() => setViewerImage(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1E1E1E] text-white transition-colors hover:bg-[#2a2a2a]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="mx-auto flex w-full max-w-[480px] flex-1 items-center justify-center overflow-auto px-3 py-4">
            <img
              src={viewerImage.src}
              alt={viewerImage.caption}
              onClick={() => setViewerZoom((z) => (z === 1 ? 1.5 : 1))}
              style={{ transform: `scale(${viewerZoom})` }}
              className="max-h-[60vh] w-full cursor-zoom-in object-contain transition-transform duration-150 ease-out"
            />
          </div>

          <div className="mx-auto w-full max-w-[480px] border-t border-white/10 bg-[#0d0d0d] px-5 py-4 text-center">
            <p className="text-[13.5px] leading-relaxed text-white/90">
              {viewerImage.caption}
            </p>
            <button
              type="button"
              onClick={() => handleDownloadImage(viewerImage.src)}
              className="mx-auto mt-3.5 flex items-center gap-2 rounded-full border border-white/15 bg-[#1E1E1E] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#2a2a2a]"
            >
              <Download className="h-4 w-4 text-primary" />
              Save Image
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
