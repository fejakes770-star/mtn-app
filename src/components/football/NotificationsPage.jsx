import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bell,
  CheckCheck,
  MessageSquare,
  Newspaper,
  Reply,
  Trash2,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import {
  buildNotifications,
  dismissNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from "@/src/data/notificationStore";
import { subscribeWebsiteSync } from "@/src/data/mfnWebsiteApi";
import { subscribeOfflineMatches } from "@/src/data/offlineMatchStore";

const CATEGORIES = [
  { key: "all", label: "All", icon: Bell },
  { key: "replies", label: "Replies", icon: Reply },
  { key: "comments", label: "Comments", icon: MessageSquare },
  { key: "favorite", label: "Favorite News", icon: Newspaper },
  { key: "matches", label: "Matches", icon: Trophy },
];

export default function NotificationsPage({
  readIds,
  followState,
  user,
  onBack,
  onSelectArticle,
  onSelectMatch,
}) {
  const [activeCategory, setActiveCategory] = useState("all");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    const unsubNotif = subscribeNotifications(() => setVersion((v) => v + 1));
    const unsubWeb = subscribeWebsiteSync(() => setVersion((v) => v + 1));
    const unsubMatch = subscribeOfflineMatches(() => setVersion((v) => v + 1));
    return () => {
      unsubNotif();
      unsubWeb();
      unsubMatch();
    };
  }, []);

  const notifications = useMemo(() => {
    void version;
    return buildNotifications({
      readArticleIds: readIds,
      followState,
      currentUser: user,
    });
  }, [followState, readIds, user, version]);

  const countsByCategory = useMemo(() => {
    const counts = { all: 0, replies: 0, comments: 0, favorite: 0, matches: 0 };
    for (const item of notifications) {
      if (!item.read) {
        counts.all += 1;
        if (counts[item.category] !== undefined) counts[item.category] += 1;
      }
    }
    return counts;
  }, [notifications]);

  const filtered = useMemo(() => {
    if (activeCategory === "all") return notifications;
    return notifications.filter((n) => n.category === activeCategory);
  }, [activeCategory, notifications]);

  const handleOpenNotification = (item) => {
    markNotificationRead(item.id);
    if (item.targetType === "article" && item.article) {
      onSelectArticle?.(item.article);
      return;
    }
    if (item.targetType === "match" && item.match) {
      onSelectMatch?.(item.match);
    }
  };

  const handleMarkAllRead = () => {
    const unreadIds = filtered.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    markAllNotificationsRead(unreadIds);
    toast("All caught up");
  };

  const handleClearRead = () => {
    const readList = filtered.filter((n) => n.read).map((n) => n.id);
    if (readList.length === 0) return;
    dismissNotifications(readList);
    toast("Cleared read notifications");
  };

  return (
    <div
      data-mfn-exact="true"
      className="min-h-screen bg-[#f1f5f9] text-[#0f172a] dark:bg-[#121212] dark:text-[#f5f5f5]"
    >
      <div className="mx-auto min-h-screen w-full max-w-[1280px] bg-white dark:bg-[#121212]">
        {/* Sticky Page Header with Back Button to Home */}
        <header className="sticky top-0 z-40 border-b border-[#e2e8f0] bg-white pt-[env(safe-area-inset-top)] text-[#0f172a] dark:border-[#2a2a2a] dark:bg-[#1E1E1E] dark:text-white">
          <div className="flex h-[52px] items-center justify-between gap-2 px-2 sm:px-4">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="Back to home"
                onClick={onBack}
                className="mfn-tap-btn flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full text-[#0f172a] hover:bg-black/5 dark:text-white dark:hover:bg-white/10"
              >
                <ArrowLeft className="h-5 w-5" strokeWidth={2.4} />
              </button>
              <h1 className="truncate text-[17px] font-bold tracking-tight text-[#0f172a] dark:text-white">
                Notifications
              </h1>
              {countsByCategory.all > 0 && (
                <span className="ml-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#ef4444] px-1.5 font-mono text-[11px] font-bold tabular-nums text-white">
                  {countsByCategory.all}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {filtered.some((n) => !n.read) && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="mfn-tap-btn inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-semibold text-[#12a644] hover:bg-black/5 dark:text-[#00e676] dark:hover:bg-white/10"
                >
                  <CheckCheck className="h-4 w-4" />
                  <span className="hidden sm:inline">Mark read</span>
                </button>
              )}
              {filtered.some((n) => n.read) && (
                <button
                  type="button"
                  onClick={handleClearRead}
                  aria-label="Clear read notifications"
                  className="mfn-tap-btn flex h-9 w-9 items-center justify-center rounded-full text-[#64748b] hover:bg-black/5 hover:text-[#0f172a] dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Notification Category Tabs */}
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-t border-[#e2e8f0] bg-[#f8f9fa] px-2 sm:px-4 dark:border-white/[0.06] dark:bg-[#1E1E1E]">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = activeCategory === cat.key;
              const unreadCount = countsByCategory[cat.key] || 0;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setActiveCategory(cat.key)}
                  className={`mfn-tap-btn relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-[13px] font-bold whitespace-nowrap transition-colors ${
                    active
                      ? "text-[#12a644] dark:text-[#00e676]"
                      : "text-[#64748b] hover:text-[#0f172a] dark:text-white/70 dark:hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{cat.label}</span>
                  {unreadCount > 0 && (
                    <span className="inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#ef4444] px-1 font-mono text-[10px] font-bold tabular-nums text-white">
                      {unreadCount}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#12a644] dark:bg-[#00e676]" />
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* Notifications Feed */}
        <main className="pb-16">
          {filtered.length === 0 ? (
            <div className="flex min-h-[55vh] flex-col items-center justify-center px-6 text-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f1f5f9] dark:bg-[#1E1E1E]">
                <Bell className="h-7 w-7 text-amber-400" />
              </span>
              <h2 className="mt-4 text-[16px] font-bold text-[#0f172a] dark:text-[#f5f5f5]">
                No {activeCategory === "all" ? "" : `${CATEGORIES.find((c) => c.key === activeCategory)?.label.toLowerCase()} `}notifications yet
              </h2>
              <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-[#64748b] dark:text-[#94a3b8]">
                {activeCategory === "favorite"
                  ? "Follow your favorite club or players to get notified about unread stories."
                  : activeCategory === "replies"
                    ? "Replies to your comments will appear here."
                    : activeCategory === "comments"
                      ? "New comments on stories you saved or joined will show up here."
                      : activeCategory === "matches"
                        ? "Tap the bell icon on any fixture in Matches to receive alerts here."
                        : "Replies, comments on your stories, unread favorite club news, and match alerts will appear here."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#e2e8f0] dark:divide-[#1f1f1f]">
              {filtered.map((item) => {
                const badgeMeta =
                  item.category === "replies"
                    ? { label: "Reply", cls: "bg-sky-500/15 text-sky-600 dark:text-sky-400" }
                    : item.category === "comments"
                      ? { label: "Comment", cls: "bg-emerald-500/15 text-emerald-700 dark:text-[#00e676]" }
                      : item.category === "favorite"
                        ? { label: "Favorite", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400" }
                        : { label: "Match", cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400" };

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenNotification(item)}
                    className={`mfn-tap-row flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                      item.read
                        ? "bg-white hover:bg-[#f8f9fa] dark:bg-[#121212] dark:hover:bg-[#1a1a1a]"
                        : "bg-[#f0fdf4] hover:bg-[#e7f9ed] dark:bg-[#1E1E1E] dark:hover:bg-[#252525]"
                    }`}
                  >
                    <div className="relative mt-0.5 shrink-0">
                      {item.image ? (
                        <img
                          src={item.image}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className={`h-11 w-11 rounded-lg bg-[#e2e8f0] dark:bg-[#2a2a2a] ${
                            item.targetType === "match" ? "object-contain p-1" : "object-cover"
                          }`}
                        />
                      ) : (
                        <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#e2e8f0] dark:bg-[#2a2a2a]">
                          <Bell className="h-5 w-5 text-amber-400" />
                        </span>
                      )}
                      {!item.read && (
                        <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#ef4444] dark:border-[#1E1E1E]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${badgeMeta.cls}`}>
                          {badgeMeta.label}
                        </span>
                        {item.timeLabel && (
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#64748b] dark:text-[#94a3b8]">
                            {item.timeLabel}
                          </span>
                        )}
                      </div>

                      <p
                        className={`mt-1 text-[13.5px] leading-snug ${
                          item.read
                            ? "font-medium text-[#334155] dark:text-[#cbd5e1]"
                            : "font-bold text-[#0f172a] dark:text-white"
                        }`}
                      >
                        {item.title}
                      </p>

                      {item.body && (
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-[#64748b] dark:text-[#94a3b8]">
                          {item.body}
                        </p>
                      )}

                      {item.subtitle && (
                        <p className="mt-1 truncate text-[11.5px] text-[#64748b]/80 dark:text-[#7a7a7a]">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
