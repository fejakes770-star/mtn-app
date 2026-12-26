import React from "react";
import { MessageSquare } from "lucide-react";
import OptimizedNewsImage from "./OptimizedNewsImage";
import { formatArticleTimeAgo } from "@/src/data/mfnWebsiteApi";
import { recordBlockedPostId, usePostSettings } from "@/src/data/postSettingsStore";

export default function HeroArticleBanner({ article, onSelect }) {
  const { showCommentCounts, showTimeAgo, hideDefaultImagePosts } = usePostSettings();
  if (!article) return null;

  const category = article.category || article.kicker || "News";
  const timeLabel = formatArticleTimeAgo(article);
  const commentCount = Number(article.commentCount ?? article.commentsCount ?? (Array.isArray(article.comments) ? article.comments.length : 0)) || 0;

  return (
    <div
      data-mfn-exact="true"
      className="w-full border-b border-[#e2e8f0] bg-white dark:border-[#121212] dark:bg-[#1E1E1E]"
    >
      <div className="mx-auto max-w-5xl sm:px-3.5 sm:pt-3 sm:pb-2.5">
        <button
          type="button"
          onClick={() => onSelect?.(article)}
          className="mfn-tap-row relative block aspect-video w-full overflow-hidden bg-[#171717] text-left sm:rounded-xl"
        >
          <OptimizedNewsImage
            src={article.image || article.imageUrl || ""}
            alt={article.title || "Featured news"}
            kind="hero"
            eager
            highPriority
            className="h-full w-full object-cover"
            onPermanentError={
              hideDefaultImagePosts && article?.id
                ? () => recordBlockedPostId(article.id)
                : undefined
            }
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent"
          />

          <div className="absolute inset-x-0 bottom-0 p-3.5 text-white sm:p-5">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold uppercase tabular-nums">
              <span className="text-[#00e676]">{category}</span>
              {showTimeAgo && timeLabel ? (
                <>
                  <span aria-hidden="true" className="text-white/50">·</span>
                  <span className="text-white/80">{timeLabel}</span>
                </>
              ) : null}
              {showCommentCounts ? (
                <>
                  <span aria-hidden="true" className="text-white/50">·</span>
                  <span className="inline-flex items-center gap-1 text-[#00e676]">
                    <MessageSquare className="h-[12px] w-[12px]" strokeWidth={2.2} />
                    <span>{commentCount}</span>
                  </span>
                </>
              ) : null}
            </div>

            <h1 className="mt-1.5 line-clamp-2 text-[17px] font-bold leading-snug text-white sm:text-[20px] lg:text-[24px]">
              {article.title}
            </h1>
          </div>
        </button>
      </div>
    </div>
  );
}
