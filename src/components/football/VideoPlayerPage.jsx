import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  ChevronsDown,
  ChevronsUp,
  Heart,
  HeartCrack,
  MessageSquare,
  Play,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { toast } from "sonner";
import AdSlot from "@/src/components/football/AdSlot";
import CommentSystem from "@/src/components/football/CommentSystem";
import VideoScreenCoverAd from "@/src/components/football/VideoScreenCoverAd";
import {
  fetchAdPlacements,
  loadCachedAdPlacements,
  subscribeAdminData,
} from "@/src/data/adminStore";
import { getResolvedMemberPhoto } from "@/src/data/offlinePhotoStore";
import { auth } from "@/src/lib/firebase";
import { recordHistoryItem } from "@/src/data/userActivityStore";

const VIDEOS_WATCHED_COUNT_KEY = "mfn_videos_watched_count_v1";

function readWatchedCount() {
  if (typeof window === "undefined") return 0;
  try {
    const val = Number(window.localStorage.getItem(VIDEOS_WATCHED_COUNT_KEY) || 0);
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function writeWatchedCount(next) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VIDEOS_WATCHED_COUNT_KEY, String(next));
  } catch {
    // ignore storage errors
  }
}

function formatCompactCount(num) {
  if (!Number.isFinite(num) || num <= 0) return "0";
  if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num);
}

function loadVideoComments(videoId) {
  if (typeof window === "undefined" || !videoId) return [];
  try {
    const raw = window.localStorage.getItem(`mfn_video_comments_${videoId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveVideoComments(videoId, comments) {
  if (typeof window === "undefined" || !videoId) return;
  try {
    window.localStorage.setItem(
      `mfn_video_comments_${videoId}`,
      JSON.stringify(comments || [])
    );
  } catch {
    // ignore storage errors
  }
}

let ytApiPromise = null;

function loadYouTubeIframeApi() {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"));
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === "function") prevCallback();
      resolve(window.YT);
    };

    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export default function VideoPlayerPage({
  video,
  playlist = [],
  onBack,
  onSelectVideo,
  savedVideoIds,
  onToggleSaveVideo,
  onOpenClubProfile,
  onOpenPlayerProfile,
}) {
  const youtubeId = video.youtubeId || video.id;

  const [heartReaction, setHeartReaction] = useState(null); // "love" | "broken" | null
  const [thumbReaction, setThumbReaction] = useState(null); // "like" | "dislike" | null
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [comments, setComments] = useState(() => loadVideoComments(youtubeId));
  const [adDismissed, setAdDismissed] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);

  const [adPlacements, setAdPlacements] = useState(() => loadCachedAdPlacements());
  const [coverAdOpen, setCoverAdOpen] = useState(false);
  const [switchNonce, setSwitchNonce] = useState(0);

  // Sweep-screen horizontal gesture state
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const iframeHostRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const hasAutoAdvancedRef = useRef(false);
  const lastCountedSessionRef = useRef(null);
  const goNextRef = useRef(null);
  const coverAdOpenRef = useRef(false);
  const prevCommentCountRef = useRef(comments.length);
  const sweepTouchRef = useRef(null);
  const sweepRafRef = useRef(0);
  const latestDragRef = useRef(0);
  const shellRef = useRef(null);

  useEffect(() => {
    coverAdOpenRef.current = coverAdOpen;
  }, [coverAdOpen]);

  // Keep AdMob placement configuration synced with Admin Panel
  useEffect(() => {
    let active = true;
    fetchAdPlacements().then((list) => {
      if (active && Array.isArray(list)) setAdPlacements(list);
    });
    const unsub = subscribeAdminData(() => {
      setAdPlacements(loadCachedAdPlacements());
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const coverAdPlacement = useMemo(
    () =>
      adPlacements.find(
        (p) =>
          p.status === "active" &&
          p.screen === "Videos" &&
          (p.position === "Full Screen" || p.format === "Video")
      ) || null,
    [adPlacements]
  );

  const currentIndex = useMemo(
    () => playlist.findIndex((item) => item.id === video.id),
    [playlist, video.id]
  );

  const nextVideo = useMemo(() => {
    if (!playlist.length) return null;
    if (playlist.length === 1) return playlist[0];
    const idx = currentIndex >= playlist.length - 1 ? 0 : currentIndex + 1;
    return playlist[idx];
  }, [currentIndex, playlist]);

  const selectVideoInPlayer = useCallback(
    (targetVideo, isAuto = false) => {
      if (!targetVideo) return;
      if (playlist.length <= 1 && targetVideo.id === video.id) {
        if (ytPlayerRef.current?.seekTo) {
          ytPlayerRef.current.seekTo(0, true);
          ytPlayerRef.current.playVideo?.();
        }
        return;
      }
      setSwitchNonce((n) => n + 1);
      setQueueOpen(false);
      if (isAuto) {
        toast("Playing next video", { duration: 1800 });
      }
      onSelectVideo?.(targetVideo);
    },
    [onSelectVideo, playlist.length, video.id]
  );

  const goPrev = useCallback(() => {
    if (!playlist.length) return;
    const prevIdx = currentIndex <= 0 ? playlist.length - 1 : currentIndex - 1;
    selectVideoInPlayer(playlist[prevIdx], false);
  }, [currentIndex, playlist, selectVideoInPlayer]);

  const goNext = useCallback(
    (opts = {}) => {
      if (!playlist.length) return;
      const nextIdx = currentIndex >= playlist.length - 1 ? 0 : currentIndex + 1;
      selectVideoInPlayer(playlist[nextIdx], Boolean(opts?.isAuto));
    },
    [currentIndex, playlist, selectVideoInPlayer]
  );

  useEffect(() => {
    goNextRef.current = goNext;
  }, [goNext]);

  // Finger-tracking Sweep Screen handlers (swipe left = Next, swipe right = Previous)
  const scheduleDragOffset = useCallback((nextOffset) => {
    latestDragRef.current = nextOffset;
    if (sweepRafRef.current) return;
    sweepRafRef.current = window.requestAnimationFrame(() => {
      sweepRafRef.current = 0;
      setDragOffset(latestDragRef.current);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (sweepRafRef.current) window.cancelAnimationFrame(sweepRafRef.current);
    };
  }, []);

  const handleSweepTouchStart = useCallback((event) => {
    if (coverAdOpenRef.current) return;
    if (event.touches.length !== 1) return;
    const target = event.target;
    if (target?.closest?.("input, textarea, select, [data-no-swipe='true']")) {
      sweepTouchRef.current = null;
      return;
    }
    const scroller = target?.closest?.(".no-scrollbar");
    if (scroller && scroller.scrollWidth > scroller.clientWidth + 8) {
      sweepTouchRef.current = null;
      return;
    }
    const touch = event.touches[0];
    sweepTouchRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      locked: null,
    };
  }, []);

  const handleSweepTouchMove = useCallback(
    (event) => {
      const state = sweepTouchRef.current;
      if (!state || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;

      if (!state.locked) {
        if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) {
          state.locked = "vertical";
          setIsDragging(false);
          scheduleDragOffset(0);
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.12) {
          state.locked = "horizontal";
          setIsDragging(true);
        } else {
          return;
        }
      }

      if (state.locked === "horizontal") {
        const width =
          shellRef.current?.clientWidth ||
          (typeof window !== "undefined" ? Math.min(window.innerWidth, 480) : 390);
        const damped = playlist.length <= 1 ? dx * 0.25 : dx;
        const clamped = Math.max(-width * 0.55, Math.min(width * 0.55, damped));
        scheduleDragOffset(clamped);
      }
    },
    [playlist.length, scheduleDragOffset]
  );

  const finishSweepTouch = useCallback(
    (event) => {
      const state = sweepTouchRef.current;
      sweepTouchRef.current = null;
      if (sweepRafRef.current) {
        window.cancelAnimationFrame(sweepRafRef.current);
        sweepRafRef.current = 0;
      }
      setIsDragging(false);
      setDragOffset(0);

      if (!state || state.locked !== "horizontal") return;
      if (!event.changedTouches || event.changedTouches.length !== 1) return;

      const touch = event.changedTouches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      const elapsed = Date.now() - state.startTime;

      const width =
        shellRef.current?.clientWidth ||
        (typeof window !== "undefined" ? Math.min(window.innerWidth, 480) : 390);
      const distanceThreshold = Math.max(48, width * 0.16);
      const isFastFlick =
        elapsed < 270 && Math.abs(dx) >= 26 && Math.abs(dx) > Math.abs(dy) * 1.15;
      const isFullSwipe =
        Math.abs(dx) >= distanceThreshold && Math.abs(dx) > Math.abs(dy) * 1.12;

      if (!isFastFlick && !isFullSwipe) return;

      if (dx < 0) {
        goNext({ isAuto: false });
      } else {
        goPrev();
      }
    },
    [goNext, goPrev]
  );

  // Track every video watched (auto-switch or manual) & trigger full-screen ad every 5th video
  useEffect(() => {
    const sessionKey = `${youtubeId}__${switchNonce}`;
    if (lastCountedSessionRef.current === sessionKey) return;
    lastCountedSessionRef.current = sessionKey;

    hasAutoAdvancedRef.current = false;
    setHeartReaction(null);
    setThumbReaction(null);
    setAdDismissed(false);
    setCommentsOpen(false);
    setComposerOpen(false);
    const loadedComments = loadVideoComments(youtubeId);
    setComments(loadedComments);
    prevCommentCountRef.current = loadedComments.length;

    if (switchNonce > 0) {
      recordHistoryItem(
        {
          category: "video",
          subType: "video",
          targetId: `video_${video.id}`,
          title: video.title,
          detail: `${video.channel || "Highlights"}${video.views ? ` · ${video.views}` : ""}`,
          image: video.image || "",
          league: video.league || "Videos",
          payload: video,
        },
        auth.currentUser?.uid || null
      );
    }

    const nextCount = readWatchedCount() + 1;
    writeWatchedCount(nextCount);

    if (nextCount > 0 && nextCount % 5 === 0 && coverAdPlacement) {
      setCoverAdOpen(true);
    }
  }, [coverAdPlacement, switchNonce, video, youtubeId]);

  // Keyboard navigation + Escape key cancelation for video ads
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") {
        if (coverAdOpen) {
          setCoverAdOpen(false);
          return;
        }
        if (!adDismissed) {
          setAdDismissed(true);
          return;
        }
      }
      if (coverAdOpen) return;
      if (e.key === "ArrowRight") goNext({ isAuto: false });
      if (e.key === "ArrowLeft") goPrev();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [adDismissed, coverAdOpen, goNext, goPrev]);

  const triggerAutoNextOnce = useCallback(() => {
    if (hasAutoAdvancedRef.current) return;
    hasAutoAdvancedRef.current = true;
    goNextRef.current?.({ isAuto: true });
  }, []);

  // Mount & control YouTube IFrame Player with reliable completion detection
  useEffect(() => {
    let cancelled = false;
    setPlayerReady(false);

    const mountPlayer = async () => {
      try {
        const YT = await loadYouTubeIframeApi();
        if (cancelled || !iframeHostRef.current) return;

        if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === "function") {
          if (coverAdOpenRef.current && typeof ytPlayerRef.current.cueVideoById === "function") {
            ytPlayerRef.current.cueVideoById(youtubeId);
          } else {
            ytPlayerRef.current.loadVideoById(youtubeId);
          }
          setPlayerReady(true);
          return;
        }

        iframeHostRef.current.innerHTML = "";
        const targetEl = document.createElement("div");
        targetEl.className = "h-full w-full";
        iframeHostRef.current.appendChild(targetEl);

        ytPlayerRef.current = new YT.Player(targetEl, {
          width: "100%",
          height: "100%",
          videoId: youtubeId,
          playerVars: {
            autoplay: coverAdOpenRef.current ? 0 : 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            controls: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              const iframe = event.target.getIframe?.();
              if (iframe) {
                iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
                iframe.setAttribute(
                  "allow",
                  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                );
                iframe.setAttribute("allowfullscreen", "true");
                iframe.style.width = "100%";
                iframe.style.height = "100%";
              }
              if (coverAdOpenRef.current) {
                event.target.pauseVideo?.();
              } else {
                event.target.playVideo?.();
              }
              setPlayerReady(true);
            },
            onStateChange: (event) => {
              if (cancelled) return;
              if (event.data === YT.PlayerState.ENDED || event.data === 0) {
                triggerAutoNextOnce();
              }
            },
          },
        });
      } catch {
        // Fallback handled visually if YouTube iframe script is blocked
      }
    };

    void mountPlayer();

    return () => {
      cancelled = true;
    };
  }, [triggerAutoNextOnce, youtubeId]);

  // Listen to YouTube postMessage ENDED events + playback-time completion watchdog
  useEffect(() => {
    const handlePostMessage = (event) => {
      if (
        typeof event.origin === "string" &&
        !event.origin.includes("youtube.com") &&
        !event.origin.includes("youtube-nocookie.com")
      ) {
        return;
      }
      try {
        const parsed =
          typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (
          parsed &&
          parsed.event === "infoDelivery" &&
          parsed.info &&
          parsed.info.playerState === 0
        ) {
          triggerAutoNextOnce();
        }
      } catch {
        // ignore non-JSON messages
      }
    };

    window.addEventListener("message", handlePostMessage);

    const watchdog = window.setInterval(() => {
      if (coverAdOpenRef.current || hasAutoAdvancedRef.current) return;
      const player = ytPlayerRef.current;
      if (!player) return;
      try {
        const state = player.getPlayerState?.();
        if (state === 0) {
          triggerAutoNextOnce();
          return;
        }
        const duration = Number(player.getDuration?.() || 0);
        const currentTime = Number(player.getCurrentTime?.() || 0);
        if (duration > 4 && currentTime >= duration - 0.65) {
          triggerAutoNextOnce();
        }
      } catch {
        // player not ready
      }
    }, 500);

    return () => {
      window.removeEventListener("message", handlePostMessage);
      window.clearInterval(watchdog);
    };
  }, [triggerAutoNextOnce]);

  // Pause underlying video while screen-cover ad is shown; resume once closed
  useEffect(() => {
    const player = ytPlayerRef.current;
    if (!player || !playerReady) return;
    try {
      if (coverAdOpen) {
        player.pauseVideo?.();
      } else {
        player.playVideo?.();
      }
    } catch {
      // ignore player state errors
    }
  }, [coverAdOpen, playerReady]);

  // Clean up YT.Player on unmount
  useEffect(() => {
    return () => {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === "function") {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore destroy errors
        }
        ytPlayerRef.current = null;
      }
    };
  }, []);

  const handleCommentsChange = (nextComments) => {
    setComments(nextComments);
    saveVideoComments(youtubeId, nextComments);
    if (nextComments.length > prevCommentCountRef.current) {
      const newest = nextComments[0];
      recordHistoryItem(
        {
          category: "comment_like",
          subType: "comment",
          targetId: `video_comment_${youtubeId}_${newest?.id || Date.now()}`,
          title: video.title,
          detail: newest?.text || "Commented on highlight video",
          image: video.image || "",
          league: video.league || "Videos",
          payload: video,
        },
        auth.currentUser?.uid || null
      );
    }
    prevCommentCountRef.current = nextComments.length;
  };

  const baseLikes = Number(video.likes) || 4200;
  const likeDisplay = formatCompactCount(baseLikes + (thumbReaction === "like" ? 1 : 0));
  const isSaved = savedVideoIds?.has(video.id);

  return (
    <div
      data-no-header-tint="true"
      className="min-h-screen overflow-x-hidden bg-[#0a0a0a] text-foreground"
      style={{ touchAction: "pan-y" }}
      onTouchStart={handleSweepTouchStart}
      onTouchMove={handleSweepTouchMove}
      onTouchEnd={finishSweepTouch}
      onTouchCancel={finishSweepTouch}
    >
      {coverAdOpen && (
        <VideoScreenCoverAd
          placement={coverAdPlacement}
          onClose={() => setCoverAdOpen(false)}
        />
      )}

      {/* Visual Sweep Direction Pill Indicator */}
      {isDragging && Math.abs(dragOffset) > 14 && playlist.length > 1 && (
        <div
          data-preserve-dark="true"
          className={`pointer-events-none fixed top-1/2 z-50 -translate-y-1/2 rounded-full border border-emerald-500/40 bg-black/85 px-3.5 py-1.5 text-xs font-bold text-white shadow-xl backdrop-blur-sm ${
            dragOffset < 0 ? "right-3" : "left-3"
          }`}
        >
          {dragOffset < 0 ? "Next video →" : "← Previous video"}
        </div>
      )}

      <div
        ref={shellRef}
        className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col will-change-transform"
        style={{
          transform: dragOffset !== 0 ? `translate3d(${dragOffset}px, 0, 0)` : undefined,
          transition: isDragging
            ? "none"
            : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* Flush Top Video Player — No Header */}
        <div
          data-preserve-dark="true"
          data-no-swipe="true"
          className="relative aspect-video w-full overflow-hidden bg-black"
        >
          <div ref={iframeHostRef} className="relative z-10 h-full w-full" />

          {!playerReady && (
            <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center bg-black">
              <img
                src={getResolvedMemberPhoto(video.image) || video.image}
                alt={video.title}
                decoding="sync"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover opacity-65"
              />
              <span className="absolute flex h-14 w-14 items-center justify-center rounded-full bg-black/70 shadow-lg">
                <Play className="ml-1 h-6 w-6 fill-white text-white" />
              </span>
            </div>
          )}

          {/* Top-left Circular Back Button */}
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="absolute left-3 top-3 z-20 flex h-9 w-9 touch-manipulation items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/80"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {/* Bottom-right Duration Pill */}
          {video.duration && (
            <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-20 rounded-md bg-black/80 px-2 py-0.5 text-[11px] font-bold text-white">
              {video.duration}
            </span>
          )}
        </div>

        {/* Title, Competition Pill, Metadata & Action Bar */}
        <div className="px-3.5 pt-3">
          <div className="flex items-start justify-between gap-2.5">
            <h1 className="line-clamp-2 min-w-0 flex-1 text-[16.5px] font-bold leading-snug text-foreground">
              {video.title}
            </h1>
            <span
              data-pill-surface="true"
              className="mt-0.5 shrink-0 rounded-full border border-emerald-500/20 bg-[#17221b] px-3 py-1 text-[11px] font-bold text-[#22c55e]"
            >
              {video.league || "EPL"}
            </span>
          </div>

          <p className="mt-1 text-[12px] text-muted-foreground">
            {video.channel || "Match Highlights"} · {video.views || "120K views"} ·{" "}
            {video.ago || "Today"}
          </p>

          {/* 6-Action Strip with Vertical Dividers */}
          <div className="mt-3 flex w-full items-center justify-between gap-1 pb-1">
            <button
              type="button"
              aria-label="Love video"
              onClick={() => {
                setHeartReaction((prev) => (prev === "love" ? null : "love"));
              }}
              data-pill-surface="true"
              className={`flex h-9 shrink-0 items-center justify-center rounded-full border px-2.5 transition-colors ${
                heartReaction === "love"
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-500"
                  : "border-white/[0.08] bg-[#1E1E1E] text-foreground hover:bg-[#272727]"
              }`}
            >
              <Heart
                className={`h-4 w-4 ${heartReaction === "love" ? "fill-rose-500" : ""}`}
              />
            </button>

            <span className="h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

            <button
              type="button"
              aria-label="Dislike vibe"
              onClick={() => {
                setHeartReaction((prev) => (prev === "broken" ? null : "broken"));
              }}
              data-pill-surface="true"
              className={`flex h-9 shrink-0 items-center justify-center rounded-full border px-2.5 transition-colors ${
                heartReaction === "broken"
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                  : "border-white/[0.08] bg-[#1E1E1E] text-foreground hover:bg-[#272727]"
              }`}
            >
              <HeartCrack className="h-4 w-4" />
            </button>

            <span className="h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

            <button
              type="button"
              aria-label="Comments"
              onClick={() => {
                setCommentsOpen((prev) => !prev);
                setComposerOpen(true);
              }}
              data-pill-surface="true"
              className={`flex h-9 shrink-0 items-center justify-center gap-1 rounded-full border px-2.5 text-[12px] font-semibold transition-colors ${
                commentsOpen
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-white/[0.08] bg-[#1E1E1E] text-foreground hover:bg-[#272727]"
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              {comments.length > 0 && <span>{comments.length}</span>}
            </button>

            <span className="h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

            <button
              type="button"
              aria-label="Like video"
              onClick={() =>
                setThumbReaction((prev) => {
                  const next = prev === "like" ? null : "like";
                  if (next === "like") {
                    recordHistoryItem(
                      {
                        category: "comment_like",
                        subType: "like",
                        targetId: `video_like_${video.id}`,
                        title: video.title,
                        detail: "Liked highlight video",
                        image: video.image || "",
                        league: video.league || video.channel || "Videos",
                        payload: video,
                      },
                      auth.currentUser?.uid || null
                    );
                  }
                  return next;
                })
              }
              data-pill-surface="true"
              className={`flex h-9 shrink-0 items-center justify-center gap-1 rounded-full border px-2.5 text-[12px] font-bold transition-colors ${
                thumbReaction === "like"
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-white/[0.08] bg-[#1E1E1E] text-foreground hover:bg-[#272727]"
              }`}
            >
              <ThumbsUp
                className={`h-4 w-4 ${thumbReaction === "like" ? "fill-primary" : ""}`}
              />
              <span>{likeDisplay}</span>
            </button>

            <span className="h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

            <button
              type="button"
              aria-label="Thumbs down"
              onClick={() =>
                setThumbReaction((prev) => (prev === "dislike" ? null : "dislike"))
              }
              data-pill-surface="true"
              className={`flex h-9 shrink-0 items-center justify-center rounded-full border px-2.5 transition-colors ${
                thumbReaction === "dislike"
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
                  : "border-white/[0.08] bg-[#1E1E1E] text-foreground hover:bg-[#272727]"
              }`}
            >
              <ThumbsDown
                className={`h-4 w-4 ${thumbReaction === "dislike" ? "fill-rose-400" : ""}`}
              />
            </button>

            <span className="h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

            <button
              type="button"
              aria-label={isSaved ? "Saved" : "Save"}
              onClick={() => onToggleSaveVideo?.(video)}
              data-pill-surface="true"
              className={`flex h-9 shrink-0 items-center justify-center gap-1 rounded-full border px-2.5 text-[12px] font-bold transition-colors ${
                isSaved
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-white/[0.08] bg-[#1E1E1E] text-foreground hover:bg-[#272727]"
              }`}
            >
              <Bookmark className={`h-4 w-4 ${isSaved ? "fill-primary" : ""}`} />
              <span>{isSaved ? "Saved" : "Save"}</span>
            </button>
          </div>
        </div>

        {/* Expandable Comments Section */}
        {commentsOpen && (
          <div className="mx-3.5 mt-3 rounded-2xl border border-white/[0.08] bg-[#141414] px-3.5 py-3">
            <CommentSystem
              comments={comments}
              onChangeComments={handleCommentsChange}
              composerOpen={composerOpen}
              onOpenComposer={() => setComposerOpen(true)}
              onCloseComposer={() => setComposerOpen(false)}
              onOpenClubProfile={onOpenClubProfile}
              onOpenPlayerProfile={onOpenPlayerProfile}
            />
          </div>
        )}

        {/* Inline AdMob Video Banner Placement */}
        {!adDismissed && (
          <div className="mt-2">
            <AdSlot
              screen="Videos"
              position="Inline Feed"
              variant="video-inline"
              onDismiss={() => setAdDismissed(true)}
            />
          </div>
        )}

        {/* Bottom Expandable "Next video" Tray */}
        <div className="mt-auto px-3 pb-3 pt-2">
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#161616]">
            <button
              type="button"
              onClick={() => setQueueOpen((prev) => !prev)}
              className="flex w-full items-center gap-3 p-2.5 text-left transition-colors hover:bg-white/[0.03]"
            >
              {nextVideo ? (
                <div
                  data-preserve-dark="true"
                  className="relative h-[60px] w-[106px] shrink-0 overflow-hidden rounded-xl bg-black"
                >
                  <img
                    src={getResolvedMemberPhoto(nextVideo.image) || nextVideo.image}
                    alt={nextVideo.title}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {nextVideo.duration && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {nextVideo.duration}
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex h-[60px] w-[106px] shrink-0 items-center justify-center rounded-xl bg-black/50">
                  <Play className="h-5 w-5 text-white/70" />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  {queueOpen ? (
                    <ChevronsDown className="h-4 w-4 shrink-0 text-foreground" />
                  ) : (
                    <ChevronsUp className="h-4 w-4 shrink-0 text-foreground" />
                  )}
                  <span className="text-[14.5px] font-bold text-foreground">
                    Next video
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                  {nextVideo?.title || "Videos you might be interested..."}
                </p>
              </div>
            </button>

            {queueOpen && (
              <div className="border-t border-white/[0.08] px-2.5 pb-2.5 pt-2">
                <div className="mb-2 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={playlist.length <= 1}
                    onClick={goPrev}
                    data-pill-surface="true"
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.08] bg-[#1E1E1E] text-xs font-bold text-foreground transition-colors hover:bg-[#272727] disabled:opacity-40"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    disabled={playlist.length <= 1}
                    onClick={() => goNext({ isAuto: false })}
                    data-pill-surface="true"
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.08] bg-[#1E1E1E] text-xs font-bold text-foreground transition-colors hover:bg-[#272727] disabled:opacity-40"
                  >
                    <span>Play Next</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="max-h-60 space-y-1.5 overflow-y-auto pr-0.5">
                  {playlist.map((item) => {
                    const isCurrent = item.id === video.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectVideoInPlayer(item, false)}
                        className={`flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors ${
                          isCurrent
                            ? "bg-primary/15 ring-1 ring-primary/40"
                            : "hover:bg-white/[0.04]"
                        }`}
                      >
                        <div
                          data-preserve-dark="true"
                          className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg bg-black"
                        >
                          <img
                            src={getResolvedMemberPhoto(item.image) || item.image}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          {item.duration && (
                            <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 text-[9px] font-bold text-white">
                              {item.duration}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`line-clamp-2 text-[12.5px] font-semibold leading-snug ${
                              isCurrent ? "text-primary" : "text-foreground"
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
                            {item.channel}
                            {isCurrent ? " · Playing now" : ""}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
