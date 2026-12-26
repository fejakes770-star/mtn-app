import { useMemo, useState } from "react";
import { ExternalLink, Play } from "lucide-react";
import { useTheme } from "next-themes";

const PLATFORM_META = {
  x: {
    label: "X (Twitter)",
    accent: "text-[#0f172a] dark:text-white",
    bg: "bg-slate-100 dark:bg-white/10",
  },
  youtube: {
    label: "YouTube",
    accent: "text-[#dc2626] dark:text-[#f87171]",
    bg: "bg-red-50 dark:bg-red-500/15",
  },
  instagram: {
    label: "Instagram",
    accent: "text-[#c026d3] dark:text-[#e879f9]",
    bg: "bg-fuchsia-50 dark:bg-fuchsia-500/15",
  },
  tiktok: {
    label: "TikTok",
    accent: "text-[#0f172a] dark:text-white",
    bg: "bg-slate-100 dark:bg-white/10",
  },
  facebook: {
    label: "Facebook",
    accent: "text-[#1877f2] dark:text-[#60a5fa]",
    bg: "bg-blue-50 dark:bg-blue-500/15",
  },
  vimeo: {
    label: "Vimeo",
    accent: "text-[#0284c7] dark:text-[#38bdf8]",
    bg: "bg-sky-50 dark:bg-sky-500/15",
  },
  threads: {
    label: "Threads",
    accent: "text-[#0f172a] dark:text-white",
    bg: "bg-slate-100 dark:bg-white/10",
  },
};

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const NUMERIC_ID_RE = /^\d{5,25}$/;
const IG_CODE_RE = /^[A-Za-z0-9_-]{5,30}$/;

function parseSafeHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u;
  } catch {
    return null;
  }
}

function getYouTubeVideoId(u) {
  const host = u.hostname.replace(/^www\./i, "").replace(/^m\./i, "").toLowerCase();
  if (host === "youtu.be") {
    const seg = u.pathname.split("/").filter(Boolean)[0] || "";
    return YOUTUBE_ID_RE.test(seg) ? { id: seg, isShort: false } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") {
      const v = u.searchParams.get("v") || "";
      return YOUTUBE_ID_RE.test(v) ? { id: v, isShort: false } : null;
    }
    const shortsMatch = u.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
    if (shortsMatch) return { id: shortsMatch[1], isShort: true };
    const embedMatch = u.pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})/);
    if (embedMatch) return { id: embedMatch[1], isShort: false };
    const liveMatch = u.pathname.match(/^\/live\/([A-Za-z0-9_-]{11})/);
    if (liveMatch) return { id: liveMatch[1], isShort: false };
  }
  return null;
}

export function detectSocialEmbed(rawUrl, options = {}) {
  const u = parseSafeHttpUrl(rawUrl);
  if (!u) return null;

  const host = u.hostname.replace(/^www\./i, "").replace(/^m\./i, "").replace(/^mobile\./i, "").toLowerCase();
  const canonicalUrl = u.toString();
  const theme = options.theme === "dark" ? "dark" : "light";

  // 1. YouTube (watch, youtu.be, shorts, embed, live)
  const yt = getYouTubeVideoId(u);
  if (yt) {
    return {
      platform: "youtube",
      label: yt.isShort ? "YouTube Shorts" : "YouTube",
      url: canonicalUrl,
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt.id}?rel=0&modestbranding=1`,
      aspectClass: yt.isShort ? "aspect-[9/14] max-h-[540px]" : "aspect-video",
      sandbox: "allow-scripts allow-same-origin allow-presentation allow-popups",
    };
  }

  // 2. X / Twitter status post
  if (host === "x.com" || host === "twitter.com" || host === "fxtwitter.com" || host === "vxtwitter.com") {
    const tweetMatch = u.pathname.match(/\/status(?:es)?\/(\d{5,25})/);
    if (tweetMatch && NUMERIC_ID_RE.test(tweetMatch[1])) {
      const tweetId = tweetMatch[1];
      return {
        platform: "x",
        label: "X (Twitter)",
        url: canonicalUrl,
        embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${tweetId}&theme=${theme}&dnt=true&hideCard=false&hideThread=false`,
        aspectClass: "h-[460px]",
        sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox",
      };
    }
  }

  // 3. Instagram (post, reel, tv)
  if (host === "instagram.com") {
    const igMatch = u.pathname.match(/^\/(?:[^/]+\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,30})/);
    if (igMatch && IG_CODE_RE.test(igMatch[2])) {
      const rawKind = igMatch[1] === "reels" ? "reel" : igMatch[1];
      const code = igMatch[2];
      return {
        platform: "instagram",
        label: rawKind === "reel" ? "Instagram Reel" : "Instagram",
        url: canonicalUrl,
        embedUrl: `https://www.instagram.com/${rawKind}/${code}/embed/`,
        aspectClass: rawKind === "reel" ? "h-[540px]" : "h-[480px]",
        sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox",
      };
    }
  }

  // 4. TikTok video
  if (host === "tiktok.com") {
    const ttMatch = u.pathname.match(/\/video\/(\d{5,25})/) || u.pathname.match(/\/embed\/v2\/(\d{5,25})/);
    if (ttMatch && NUMERIC_ID_RE.test(ttMatch[1])) {
      const videoId = ttMatch[1];
      return {
        platform: "tiktok",
        label: "TikTok",
        url: canonicalUrl,
        embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
        aspectClass: "h-[540px]",
        sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox",
      };
    }
  }

  // 5. Facebook (posts, videos, watch, reels, fb.watch)
  if (host === "facebook.com" || host === "fb.watch" || host === "web.facebook.com") {
    const isVideo =
      host === "fb.watch" ||
      u.pathname.includes("/videos/") ||
      u.pathname.includes("/reel/") ||
      u.pathname.startsWith("/watch");
    const isPost =
      u.pathname.includes("/posts/") ||
      u.pathname.includes("/permalink") ||
      u.pathname.includes("/photos/") ||
      u.searchParams.has("story_fbid");
    if (isVideo || isPost) {
      const pluginPath = isVideo ? "video.php" : "post.php";
      return {
        platform: "facebook",
        label: isVideo ? "Facebook Video" : "Facebook",
        url: canonicalUrl,
        embedUrl: `https://www.facebook.com/plugins/${pluginPath}?href=${encodeURIComponent(canonicalUrl)}&show_text=true&width=440`,
        aspectClass: isVideo ? "aspect-video" : "h-[460px]",
        sandbox: "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox",
      };
    }
  }

  // 6. Vimeo
  if (host === "vimeo.com") {
    const vimeoMatch = u.pathname.match(/^\/(\d{5,15})/);
    if (vimeoMatch) {
      return {
        platform: "vimeo",
        label: "Vimeo",
        url: canonicalUrl,
        embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
        aspectClass: "aspect-video",
        sandbox: "allow-scripts allow-same-origin allow-presentation allow-popups",
      };
    }
  }

  // 7. Threads (clean link card fallback since direct iframe embedding is blocked by Threads)
  if (host === "threads.net" || host === "threads.com") {
    return {
      platform: "threads",
      label: "Threads",
      url: canonicalUrl,
      embedUrl: "",
      aspectClass: "",
      sandbox: "",
    };
  }

  return null;
}

export function extractSocialUrlsFromText(text) {
  const raw = String(text || "");
  const matches = raw.match(/https?:\/\/[^\s)>"']+/gi) || [];
  const seen = new Set();
  const found = [];
  for (const candidate of matches) {
    const cleaned = candidate.replace(/[.,;!?]+$/, "");
    if (seen.has(cleaned)) continue;
    const detected = detectSocialEmbed(cleaned);
    if (detected) {
      seen.add(cleaned);
      found.push(cleaned);
    }
  }
  return found;
}

function PlatformIcon({ platform }) {
  if (platform === "x") {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  if (platform === "youtube") {
    return <Play className="h-3.5 w-3.5 fill-current" />;
  }
  if (platform === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (platform === "facebook") {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
        <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
      </svg>
    );
  }
  if (platform === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
      </svg>
    );
  }
  return <ExternalLink className="h-3.5 w-3.5" />;
}

export default function SocialEmbed({ url }) {
  const { resolvedTheme } = useTheme();
  const [loaded, setLoaded] = useState(false);

  const embed = useMemo(
    () => detectSocialEmbed(url, { theme: resolvedTheme === "dark" ? "dark" : "light" }),
    [url, resolvedTheme]
  );

  if (!embed) return null;

  const meta = PLATFORM_META[embed.platform] || PLATFORM_META.x;

  return (
    <div className="my-4 overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xs dark:border-white/[0.1] dark:bg-[#181818]">
      <div className="flex items-center justify-between gap-2 border-b border-[#e2e8f0] px-3.5 py-2.5 dark:border-white/[0.08]">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${meta.bg} ${meta.accent}`}>
            <PlatformIcon platform={embed.platform} />
          </span>
          <span className="truncate text-[12.5px] font-bold text-[#0f172a] dark:text-[#f5f5f5]">
            {embed.label}
          </span>
        </div>

        <a
          href={embed.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f1f5f9] px-2.5 py-1 text-[11px] font-bold text-[#0f172a] transition-colors hover:bg-[#e2e8f0] dark:bg-white/[0.08] dark:text-white/90 dark:hover:bg-white/[0.14]"
        >
          Open
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {embed.embedUrl ? (
        <div className={`relative w-full overflow-hidden bg-[#f8fafc] dark:bg-[#121212] ${embed.aspectClass}`}>
          {!loaded && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-[#64748b] dark:text-[#94a3b8]">
                <span className={`flex h-9 w-9 animate-pulse items-center justify-center rounded-full ${meta.bg} ${meta.accent}`}>
                  <PlatformIcon platform={embed.platform} />
                </span>
                <span className="text-[11.5px] font-medium">Loading {embed.label}...</span>
              </div>
            </div>
          )}
          <iframe
            src={embed.embedUrl}
            title={`${embed.label} embed`}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox={embed.sandbox}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            onLoad={() => setLoaded(true)}
            className={`h-full w-full border-0 transition-opacity duration-300 ${
              loaded ? "opacity-100" : "opacity-0"
            }`}
          />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <p className="truncate text-[12.5px] text-[#475569] dark:text-[#cbd5e1]">{embed.url}</p>
          <a
            href={embed.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-lg bg-[#0f172a] px-3 py-1.5 text-[12px] font-bold text-white dark:bg-white dark:text-black"
          >
            View Post
          </a>
        </div>
      )}
    </div>
  );
}
