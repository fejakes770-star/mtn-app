import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { getAllCachedWebsiteArticles } from "@/src/data/mfnWebsiteApi";
import { getHomeStripMatchesFromOfflineStore } from "@/src/components/football/MatchWidget";
import { loadProfilePrefs } from "@/src/data/userActivityStore";
import { getOfflinePlayerById } from "@/src/data/offlinePlayerStore";
import { getPlayerCartoonAvatar } from "@/src/data/offlineCartoonStore";

function ShiningGoldBell({ className = "h-[26px] w-[26px]" }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      style={{ filter: "drop-shadow(0 1px 4px rgba(255, 200, 0, 0.45))" }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="mfnGoldBody" x1="18%" y1="6%" x2="86%" y2="92%">
          <stop offset="0%" stopColor="#FFF7B0" />
          <stop offset="22%" stopColor="#FFE14D" />
          <stop offset="48%" stopColor="#FFC107" />
          <stop offset="76%" stopColor="#E69500" />
          <stop offset="100%" stopColor="#B86B00" />
        </linearGradient>
        <linearGradient id="mfnGoldRim" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#C97C00" />
          <stop offset="30%" stopColor="#FFE97D" />
          <stop offset="55%" stopColor="#FFF5B8" />
          <stop offset="80%" stopColor="#F5A600" />
          <stop offset="100%" stopColor="#A86100" />
        </linearGradient>
        <radialGradient id="mfnGoldHighlight" cx="34%" cy="30%" r="48%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
          <stop offset="45%" stopColor="#FFF3A1" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#FFD000" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mfnGoldClapper" cx="38%" cy="32%" r="65%">
          <stop offset="0%" stopColor="#FFF6B8" />
          <stop offset="45%" stopColor="#FFC400" />
          <stop offset="100%" stopColor="#9E5B00" />
        </radialGradient>
      </defs>

      {/* Top knob */}
      <circle cx="24" cy="7.5" r="3.4" fill="url(#mfnGoldClapper)" />

      {/* Main bell dome */}
      <path
        d="M24 9.5c-7.6 0-12.5 5.4-12.5 13.6 0 6.2-1.8 9.9-4.2 12.1-.9.8-.3 2.3.9 2.3h31.6c1.2 0 1.8-1.5.9-2.3-2.4-2.2-4.2-5.9-4.2-12.1C36.5 14.9 31.6 9.5 24 9.5Z"
        fill="url(#mfnGoldBody)"
      />

      {/* Specular shine sweep on dome */}
      <path
        d="M21 12.2c-4.5 1-7.2 4.9-7.4 11.4-.1 3.6-1 6.7-2.7 9.1h5.8c1.1-2.8 1.5-5.8 1.6-9.5.1-4.8 1.1-8.5 2.7-11Z"
        fill="url(#mfnGoldHighlight)"
      />

      {/* Glossy lower rim */}
      <rect x="6.5" y="34.2" width="35" height="3.9" rx="1.95" fill="url(#mfnGoldRim)" />

      {/* Clapper */}
      <circle cx="24" cy="40.8" r="4.1" fill="url(#mfnGoldClapper)" />
      {/* Tiny bright gleam */}
      <circle cx="19" cy="18.2" r="1.4" fill="#FFFFFF" opacity="0.88" />
    </svg>
  );
}

function DefaultAvatarCircle() {
  return (
    <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#cbd5e1] bg-[#e9edf2] dark:border-[#363636] dark:bg-[#f1f3f5]">
      <svg viewBox="0 0 40 40" className="h-[34px] w-[34px]" aria-hidden="true">
        <path
          d="M20 9.5c-2.6 0-5.4 1.6-5.4 4.8 0 1.2.4 2.7.7 3.8-.5.2-.6 1.2-.2 2 .3.5.7.8 1 .8.4 1.5 1.3 2.7 2.2 3.3v1.9c-2.6.9-7.8 2.4-10.3 6.2A16.5 16.5 0 0 0 20 37.5a16.5 16.5 0 0 0 12-5.2c-2.5-3.8-7.7-5.3-10.3-6.2v-1.9c.9-.6 1.8-1.8 2.2-3.3.3 0 .7-.3 1-.8.4-.8.3-1.8-.2-2 .3-.9.7-2.2.8-3.4.9-.5 1.7-1.4 2.1-2.5-.9.3-1.7.1-2.3-.4.6-.9.8-1.8.8-2.6-1.1.7-2.1.7-2.9.2-.7-.8-1.9-1.9-3.2-1.9Z"
          fill="#c4c9d0"
        />
      </svg>
    </span>
  );
}

export default function AppHeader({
  query,
  onQueryChange,
  onOpenMenu,
  onLogoClick,
  onOpenNotifications,
  unreadNotifications = 0,
  user,
  onSelectArticle,
  onSelectMatch,
  onSelectTeam,
  resetSignal,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [localQuery, setLocalQuery] = useState(query || "");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    setLocalQuery(query || "");
  }, [query]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.photoURL, user?.uid]);

  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (resetSignal) setSearchOpen(false);
  }, [resetSignal]);

  const resolvedAvatar = useMemo(() => {
    if (!user) return "";
    const prefs = loadProfilePrefs();
    const cartoonPlayer =
      prefs?.avatarMode === "cartoon" && prefs?.cartoonPlayerId
        ? getOfflinePlayerById(prefs.cartoonPlayerId)
        : null;
    if (cartoonPlayer) {
      const cAvatar = getPlayerCartoonAvatar(cartoonPlayer);
      if (cAvatar) return cAvatar;
    }
    return user.photoURL || "";
  }, [user]);

  const trimmed = localQuery.trim().toLowerCase();

  const searchGroups = useMemo(() => {
    if (!searchOpen || trimmed.length < 1) {
      return { matches: [], teams: [], news: [] };
    }
    const stripMatches = getHomeStripMatchesFromOfflineStore(60).matches || [];
    const matches = stripMatches
      .filter((m) => {
        const hay = `${m.home?.name || ""} ${m.away?.name || ""} ${m.leagueName || ""}`.toLowerCase();
        return hay.includes(trimmed);
      })
      .slice(0, 4);

    const teamMap = new Map();
    for (const m of stripMatches) {
      const hName = m.home?.name;
      if (hName && hName.toLowerCase().includes(trimmed)) {
        const key = hName.toLowerCase();
        if (!teamMap.has(key)) {
          teamMap.set(key, {
            id: m.home?.externalId || m.home?.shortName || hName,
            name: hName,
            logo: m.home?.logo || "",
            league: m.leagueName || "League",
          });
        }
      }
      const aName = m.away?.name;
      if (aName && aName.toLowerCase().includes(trimmed)) {
        const key = aName.toLowerCase();
        if (!teamMap.has(key)) {
          teamMap.set(key, {
            id: m.away?.externalId || m.away?.shortName || aName,
            name: aName,
            logo: m.away?.logo || "",
            league: m.leagueName || "League",
          });
        }
      }
    }
    const teams = Array.from(teamMap.values()).slice(0, 4);

    const news = getAllCachedWebsiteArticles()
      .filter((a) => {
        const hay = `${a.title || ""} ${a.subtitle || ""} ${a.category || ""} ${(a.clubs || []).join(" ")}`.toLowerCase();
        return hay.includes(trimmed);
      })
      .slice(0, 6);

    return { matches, teams, news };
  }, [searchOpen, trimmed]);

  const handleToggleSearch = () => {
    if (searchOpen) {
      setSearchOpen(false);
      setLocalQuery("");
      onQueryChange?.("");
    } else {
      setSearchOpen(true);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    onQueryChange?.(localQuery);
  };

  const displayBadgeCount =
    unreadNotifications > 99 ? "99+" : unreadNotifications > 0 ? String(unreadNotifications) : "";

  return (
    <header
      data-mfn-exact="true"
      className="sticky top-0 z-40 w-full border-b border-[#e2e8f0] bg-white pt-[env(safe-area-inset-top)] text-[#0f172a] dark:border-white/[0.08] dark:bg-[#1E1E1E] dark:text-white"
    >
      <div className="flex h-[52px] items-center justify-between px-2.5 sm:px-5 lg:px-8">
        {/* Left Zone: User Profile Icon (opens Menu) + "My Football News" Wordmark */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            aria-label={user ? "Open profile and menu" : "Open menu"}
            onClick={onOpenMenu}
            className="mfn-tap-btn flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full"
          >
            {user && resolvedAvatar && !avatarFailed ? (
              <img
                src={resolvedAvatar}
                alt={user.displayName || "Profile"}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-[34px] w-[34px] rounded-full border-2 border-[#cbd5e1] bg-[#f1f5f9] object-cover dark:border-white/25 dark:bg-[#2a2a2a]"
              />
            ) : (
              <DefaultAvatarCircle />
            )}
          </button>

          <button
            type="button"
            onClick={() => onLogoClick?.()}
            className="mfn-tap-btn flex min-h-[40px] min-w-0 items-center text-left"
          >
            <span className="truncate text-[19px] font-extrabold tracking-[-0.02em] text-[#0f172a] sm:text-[21px] dark:text-white">
              My Football News
            </span>
          </button>
        </div>

        {/* Right Zone: Pure Shining Gold Notification Bell + Search Icon */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label={
              unreadNotifications > 0
                ? `Notifications (${unreadNotifications} unread)`
                : "Notifications"
            }
            onClick={() => onOpenNotifications?.()}
            className="mfn-tap-btn relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ShiningGoldBell className="h-[27px] w-[27px]" />
            {displayBadgeCount && (
              <span className="absolute right-[4px] top-[5px] flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#ff1111] px-1 font-mono text-[10px] font-extrabold leading-none tabular-nums text-white shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
                {displayBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label={searchOpen ? "Close search" : "Search"}
            onClick={handleToggleSearch}
            className="mfn-tap-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-[#0f172a] hover:bg-black/5 dark:text-white dark:hover:bg-white/10"
          >
            {searchOpen ? (
              <X className="h-[22px] w-[22px]" strokeWidth={2.2} />
            ) : (
              <Search className="h-[23px] w-[23px]" strokeWidth={2.1} />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Inline Search Panel directly below 52px header */}
      {searchOpen && (
        <div className="border-t border-[#e2e8f0] bg-white px-3 py-3 text-[#0f172a] dark:border-white/[0.08] dark:bg-[#161616] dark:text-white">
          <form onSubmit={handleSubmit} className="mx-auto flex max-w-3xl items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b] dark:text-[#94a3b8]" />
              <input
                ref={inputRef}
                type="search"
                value={localQuery}
                onChange={(e) => {
                  setLocalQuery(e.target.value);
                  onQueryChange?.(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") handleToggleSearch();
                }}
                placeholder="Search matches, teams, news..."
                className="h-[40px] w-full rounded-lg border border-[#e2e8f0] bg-[#f8f9fa] pl-9 pr-3 text-[14px] text-[#0f172a] outline-none placeholder:text-[#64748b] focus:border-[#12a644] dark:border-[#2a2a2a] dark:bg-[#0a0a0a] dark:text-[#f5f5f5] dark:placeholder:text-[#7a7a7a] dark:focus:border-[#00e676]"
              />
            </div>
            <button
              type="submit"
              className="mfn-tap-btn h-[40px] shrink-0 rounded-lg bg-[#12a644] px-4 text-[13px] font-bold text-white hover:bg-[#0e8a38]"
            >
              Search
            </button>
          </form>

          {trimmed.length > 0 && (
            <div className="mx-auto mt-3 max-h-[60vh] max-w-3xl space-y-3 overflow-y-auto pb-1">
              {searchGroups.matches.length > 0 && (
                <div>
                  <p className="mb-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                    Matches
                  </p>
                  <div className="divide-y divide-[#e2e8f0] overflow-hidden rounded-lg border border-[#e2e8f0] dark:divide-[#1f1f1f] dark:border-[#1f1f1f]">
                    {searchGroups.matches.map((m) => {
                      const status = String(m.status || "").toLowerCase();
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            onSelectMatch?.(m);
                          }}
                          className="mfn-tap-row flex w-full items-center justify-between bg-[#f8f9fa] px-3 py-2 text-left text-[13px] hover:bg-[#f1f5f9] dark:bg-[#0a0a0a] dark:hover:bg-[#141414]"
                        >
                          <span className="truncate font-medium text-[#0f172a] dark:text-[#f5f5f5]">
                            {m.home?.name} vs {m.away?.name}
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-[11px] tabular-nums text-[#64748b] dark:text-[#94a3b8]">
                            {status === "live"
                              ? m.statusLabel || "LIVE"
                              : status === "finished"
                                ? `${m.home?.score ?? 0}-${m.away?.score ?? 0}`
                                : m.timeLabel || ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {searchGroups.teams.length > 0 && (
                <div>
                  <p className="mb-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                    Teams
                  </p>
                  <div className="divide-y divide-[#e2e8f0] overflow-hidden rounded-lg border border-[#e2e8f0] dark:divide-[#1f1f1f] dark:border-[#1f1f1f]">
                    {searchGroups.teams.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          onSelectTeam?.(t);
                        }}
                        className="mfn-tap-row flex w-full items-center gap-2.5 bg-[#f8f9fa] px-3 py-2 text-left hover:bg-[#f1f5f9] dark:bg-[#0a0a0a] dark:hover:bg-[#141414]"
                      >
                        {t.logo ? (
                          <img
                            src={t.logo}
                            alt=""
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="h-5 w-5 shrink-0 object-contain"
                          />
                        ) : (
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#e2e8f0] text-[9px] font-bold text-[#0f172a] dark:bg-[#222] dark:text-white">
                            {t.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span className="truncate text-[13px] font-medium text-[#0f172a] dark:text-[#f5f5f5]">
                          {t.name}
                        </span>
                        <span className="ml-auto shrink-0 text-[11px] text-[#64748b] dark:text-[#7a7a7a]">
                          {t.league}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchGroups.news.length > 0 && (
                <div>
                  <p className="mb-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#64748b] dark:text-[#94a3b8]">
                    News
                  </p>
                  <div className="divide-y divide-[#e2e8f0] overflow-hidden rounded-lg border border-[#e2e8f0] dark:divide-[#1f1f1f] dark:border-[#1f1f1f]">
                    {searchGroups.news.map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          onSelectArticle?.(art);
                        }}
                        className="mfn-tap-row flex w-full items-center justify-between gap-2 bg-[#f8f9fa] px-3 py-2 text-left hover:bg-[#f1f5f9] dark:bg-[#0a0a0a] dark:hover:bg-[#141414]"
                      >
                        <span className="line-clamp-2 text-[13px] font-medium text-[#0f172a] dark:text-[#f5f5f5]">
                          {art.title}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] font-bold uppercase text-[#12a644] dark:text-[#00e676]">
                          {art.category}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchGroups.matches.length === 0 &&
                searchGroups.teams.length === 0 &&
                searchGroups.news.length === 0 && (
                  <p className="py-3 text-center text-[12.5px] text-[#64748b] dark:text-[#94a3b8]">
                    No matching results for &ldquo;{localQuery.trim()}&rdquo;
                  </p>
                )}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
