import { ChevronRight } from "lucide-react";
import ArticleRow from "@/src/components/football/ArticleRow";

export default function ClubNewsSection({
  articles,
  club,
  onShowAll,
  onOpenClub,
  readIds,
  onSelectArticle,
}) {
  if (!articles.length) return null;

  const visibleArticles = articles.slice(0, 6);

  return (
    <section
      id="club"
      data-mfn-exact="true"
      className="mt-3 scroll-mt-28 border-t border-[#e2e8f0] bg-white dark:border-[#121212] dark:bg-[#1E1E1E]"
    >
      <button
        type="button"
        onClick={() => onOpenClub?.(club)}
        className="mfn-tap-row flex w-full items-center gap-2 border-b border-[#e2e8f0] bg-[#f8f9fa] px-3.5 py-2.5 text-left transition-colors hover:bg-[#f1f5f9] dark:border-[#121212] dark:bg-[#1E1E1E] dark:hover:bg-white/[0.03]"
      >
        {club.logo ? (
          <img
            src={club.logo}
            alt={club.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-5 w-5 shrink-0 object-contain"
          />
        ) : (
          <span
            className="flex h-5 w-5 items-center justify-center rounded-full text-[8px] font-bold text-white"
            style={{ backgroundColor: club.color }}
          >
            {club.short}
          </span>
        )}
        <h2 className="text-[16px] font-bold tracking-tight text-[#0f172a] dark:text-[#f5f5f5]">
          {club.name}
        </h2>
      </button>

      <div className="bg-white dark:bg-[#1E1E1E]">
        {visibleArticles.map((article) => (
          <ArticleRow
            key={article.id}
            article={article}
            isRead={readIds?.has(article.id)}
            onSelect={onSelectArticle}
          />
        ))}
      </div>

      <div data-box-track="true" className="bg-white dark:bg-[#1E1E1E]">
        <button
          type="button"
          onClick={onShowAll}
          className="mfn-tap-btn flex w-full items-center justify-center gap-1 border-b border-[#e2e8f0] bg-[#f8f9fa] py-3 text-[13.5px] font-bold text-[#12a644] transition-opacity hover:opacity-80 dark:border-[#121212] dark:bg-[#1E1E1E] dark:text-[#00e676]"
        >
          See all {club.name} news
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

