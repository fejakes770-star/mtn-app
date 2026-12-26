import { AlarmClock } from "lucide-react";
import SectionHeader from "@/src/components/football/SectionHeader";
import ArticleRow from "@/src/components/football/ArticleRow";

export default function LatestNewsSection({ articles, readIds, onSelectArticle }) {
  if (!articles.length) return null;

  return (
    <section id="latest" className="mt-6 scroll-mt-28 border-t-4 border-[#121212]">
      <SectionHeader icon={AlarmClock} iconClass="text-sky-400" title="Latest News" />
      <div className="bg-[#121212]">
        {articles.map((article) => (
          <ArticleRow
            key={article.id}
            article={article}
            isRead={readIds?.has(article.id)}
            onSelect={onSelectArticle}
          />
        ))}
      </div>
    </section>
  );
}
