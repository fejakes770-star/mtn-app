import { ChevronRight, Flame } from "lucide-react";
import SectionHeader from "@/src/components/football/SectionHeader";
import ArticleRow from "@/src/components/football/ArticleRow";

export default function TrendingSection({ articles, onShowAll, readIds, onSelectArticle }) {
  if (!articles.length) return null;

  const visibleArticles = articles.slice(0, 6);

  return (
    <section
      id="trending"
      data-mfn-exact="true"
      className="mt-3 scroll-mt-28 border-t border-[#e2e8f0] bg-white dark:border-[#121212] dark:bg-[#1E1E1E]"
    >
      <SectionHeader
        icon={Flame}
        iconClass="text-orange-500"
        title="Trending"
        subtitle="24h Top News"
      />
      <div className="bg-white dark:bg-[#1E1E1E]">
        {visibleArticles.map((article) => (
          <ArticleRow
            key={article.id}
            article={article}
            isRead={readIds?.has(article.id)}
            showFires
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
          All Trending News
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

