import { BarChart3, Globe, Home as HomeIcon, Play, PlusSquare } from "lucide-react";
import { toast } from "sonner";

const ITEMS = [
  { key: "news", label: "News", icon: HomeIcon },
  { key: "stats", label: "Stats", icon: BarChart3 },
  { key: "following", label: "Following", icon: PlusSquare },
  { key: "play", label: "Play", icon: Play },
  { key: "matches", label: "Matches", icon: Globe, dot: true },
];

export default function BottomNav({
  activeTab = "news",
  favoriteClub = null,
  onSelectNews,
  onSelectStats,
  onSelectFollowing,
  onSelectPlay,
  onSelectMatches,
}) {
  return (
    <nav className="fixed bottom-0 left-1/2 z-40 w-full max-w-[480px] -translate-x-1/2 border-t border-[#e2e8f0] bg-white dark:border-white/10 dark:bg-[#1E1E1E]">
      <ul className="grid grid-cols-5">
        {ITEMS.map(({ key, label, icon: Icon, dot }) => {
          const isActive = activeTab === key;
          const useClubLogo = key === "following" && Boolean(favoriteClub?.logo);
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => {
                  if (key === "news") {
                    onSelectNews?.();
                  } else if (key === "stats") {
                    onSelectStats?.();
                  } else if (key === "following") {
                    onSelectFollowing?.();
                  } else if (key === "play") {
                    onSelectPlay?.();
                  } else if (key === "matches") {
                    onSelectMatches?.();
                  } else {
                    toast(`${label} is coming soon`);
                  }
                }}
                className={`flex w-full flex-col items-center gap-1 py-2.5 transition-colors ${
                  isActive
                    ? "text-[#12a644] dark:text-[#00e676]"
                    : "text-[#475569] hover:text-[#0f172a] dark:text-[#f1f5f9] dark:hover:text-white"
                }`}
              >
                <span className="relative flex h-5 w-5 items-center justify-center">
                  {useClubLogo ? (
                    <img
                      src={favoriteClub.logo}
                      alt={favoriteClub.name}
                      className="h-5 w-5 object-contain"
                    />
                  ) : (
                    <Icon
                      className="h-5 w-5"
                      strokeWidth={isActive ? 2.4 : 2.15}
                    />
                  )}
                  {dot && (
                    <span className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-[#12a644] dark:bg-[#00e676]" />
                  )}
                </span>
                <span className="text-[9.5px] font-bold uppercase tracking-wide">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
