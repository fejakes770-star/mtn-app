import React, { memo } from "react";
import { Clock, MessageSquare } from "lucide-react";
import OptimizedNewsImage from "./OptimizedNewsImage";
import { formatArticleTimeAgo, prefetchWebsiteArticle } from "@/src/data/mfnWebsiteApi";
import { recordBlockedPostId, usePostSettings } from "@/src/data/postSettingsStore";

const ArticleRow = memo(function ArticleRow({
  article,
  isRead = false,
  eager = false,
  highPriority = false,
  onSelect,
}) {
  const { showCommentCounts, showTimeAgo, hideDefaultImagePosts } = usePostSettings();
  if (!article) return null;

  const timeLabel = formatArticleTimeAgo(article);
  const commentCount =
    Number(
      article.commentCount ??
        article.commentsCount ??
        (Array.isArray(article.comments) ? article.comments.length : 0)
    ) || 0;

  const handlePrefetch = () => {
    prefetchWebsiteArticle(article);
  };

  return (
    <button
      type="button"
      data-mfn-exact="true"
      onPointerEnter={handlePrefetch}
      onTouchStart={handlePrefetch}
      onFocus={handlePrefetch}
      onClick={() => onSelect?.(article)}
      className="article-row-contain mfn-tap-row flex w-full cursor-pointer items-center gap-3 border-b border-[#e2e8f0] bg-white px-[14px] py-3 text-left dark:border-[#121212] dark:bg-[#1E1E1E]"
    >
      <div className="aspect-video w-[128px] shrink-0 overflow-hidden rounded-[4px] bg-[#e2e8f0] sm:w-[148px] dark:bg-[#2a2a2a]">
        <OptimizedNewsImage
          src={article.image || article.imageUrl || ""}
          alt=""
          kind="thumb"
          eager={eager}
          highPriority={highPriority}
          className="h-full w-full object-cover"
          onPermanentError={
            hideDefaultImagePosts && article?.id
              ? () => recordBlockedPostId(article.id)
              : undefined
          }
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
        <h3
          className={`line-clamp-3 text-[14px] leading-[1.35] sm:text-[14.5px] ${
            isRead
              ? "font-normal text-[#64748b] dark:text-[#94a3b8]"
              : "font-medium text-[#1e293b] dark:text-[#f5f5f5]"
          }`}
        >
          {article.title}
        </h3>

        {(showTimeAgo || showCommentCounts) && (
          <div className="mt-1.5 flex items-center justify-between gap-2">
            {showTimeAgo ? (
              <span className="inline-flex min-w-0 items-center gap-1 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                <Clock className="h-[12px] w-[12px] shrink-0" strokeWidth={2} />
                <span className="truncate">{timeLabel}</span>
              </span>
            ) : (
              <span />
            )}

            {showCommentCounts ? (
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-bold tabular-nums text-[#16a34a] dark:text-[#00e676]">
                <span>{commentCount}</span>
                <MessageSquare className="h-[12px] w-[12px]" strokeWidth={2.2} />
              </span>
            ) : null}
          </div>
        )}
      </div>
    </button>
  );
});

export default ArticleRow;
