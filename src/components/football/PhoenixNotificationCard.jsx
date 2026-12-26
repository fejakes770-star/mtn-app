import { useState } from "react";
import { ChevronDown, ExternalLink, RefreshCw, X } from "lucide-react";

const APP_LOGO_SRC = "/pwa-192x192.png";

/**
 * Recreates the compact dark Phoenix-style lock-screen notification card:
 * - Rounded dark charcoal pill container
 * - Left: rounded-square My Football News app icon badge
 * - Middle-left: crisp white headline text
 * - Middle-right: rounded-rectangle article thumbnail
 * - Right: circular blue refresh icon + downward expand chevron
 */
export default function PhoenixNotificationCard({
  headline = "Breaking football update",
  matchTag = "",
  imageUrl = "",
  articleUrl = "",
  timestampLabel = "now",
  onOpen,
  onRefresh,
  onDismiss,
  floating = false,
  className = "",
}) {
  const [expanded, setExpanded] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleRefresh = (e) => {
    e.stopPropagation();
    setSpinning(true);
    setImgFailed(false);
    try {
      onRefresh?.();
    } finally {
      window.setTimeout(() => setSpinning(false), 500);
    }
  };

  const handleToggleExpand = (e) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  };

  const handleOpen = () => {
    onOpen?.({ headline, match_tag: matchTag, image_url: imageUrl, article_url: articleUrl });
  };

  const handleDismiss = (e) => {
    e.stopPropagation();
    onDismiss?.();
  };

  return (
    <div
      data-preserve-dark="true"
      data-no-translate="false"
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleOpen();
        }
      }}
      className={`group w-full select-none rounded-[22px] border border-white/[0.08] bg-[#2e2f32] px-3.5 py-3 text-left text-white transition-colors hover:bg-[#34363a] active:scale-[0.995] ${
        floating ? "shadow-[0_14px_38px_rgba(0,0,0,0.62)]" : "shadow-[0_8px_22px_rgba(0,0,0,0.35)]"
      } ${className}`}
    >
      <div className="flex items-center gap-2.5">
        {/* Left: rounded-square My Football News logo badge */}
        <div className="flex h-[28px] w-[28px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[#0a0c0d] ring-1 ring-white/15">
          <img
            src={APP_LOGO_SRC}
            alt="My Football News"
            className="h-full w-full object-cover"
            draggable={false}
          />
        </div>

        {/* Middle-left: headline */}
        <div className="min-w-0 flex-1 pr-0.5">
          <p className="line-clamp-3 text-[13.5px] font-semibold leading-[1.24] tracking-[-0.01em] text-white">
            {headline}
          </p>
        </div>

        {/* Middle-right: rounded thumbnail image */}
        {imageUrl && !imgFailed ? (
          <img
            src={imageUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-[44px] w-[70px] shrink-0 rounded-[8px] bg-[#1a1b1d] object-cover ring-1 ring-white/[0.06]"
            draggable={false}
          />
        ) : (
          <div className="flex h-[44px] w-[70px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-[#1a1b1d] ring-1 ring-white/[0.06]">
            <img
              src={APP_LOGO_SRC}
              alt=""
              className="h-8 w-8 object-contain opacity-90"
              draggable={false}
            />
          </div>
        )}

        {/* Right: circular blue refresh icon + expand chevron */}
        <div className="flex shrink-0 items-center gap-1.5 pl-0.5">
          <button
            type="button"
            aria-label="Refresh notification"
            onClick={handleRefresh}
            className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-[#3f67ff] text-white shadow-sm transition hover:bg-[#5277ff] active:scale-95"
          >
            <RefreshCw
              className={`h-[14px] w-[14px] ${spinning ? "animate-spin" : ""}`}
              strokeWidth={2.5}
            />
          </button>

          <button
            type="button"
            aria-label={expanded ? "Collapse notification" : "Expand notification"}
            onClick={handleToggleExpand}
            className="flex h-[24px] w-[20px] items-center justify-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white"
          >
            <ChevronDown
              className={`h-[16px] w-[16px] transition-transform duration-200 ${
                expanded ? "rotate-180" : ""
              }`}
              strokeWidth={2.2}
            />
          </button>
        </div>
      </div>

      {/* Expanded Details */}
      {expanded && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-2.5 pl-[38px]">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11.5px] font-medium text-white/75">
              {matchTag ? `${matchTag} · ` : ""}
              My Football News · {timestampLabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#3f67ff]/20 px-2.5 py-1 text-[11px] font-semibold text-[#9bb4ff]">
              <ExternalLink className="h-3 w-3" />
              Read story
            </span>
            {onDismiss && (
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={handleDismiss}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.08] text-white/75 hover:bg-white/[0.16] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
