import { useEffect, useMemo, useState } from "react";
import { deleteUser, signOut, updateProfile } from "firebase/auth";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Heart,
  History,
  LogOut,
  MessageSquare,
  Pencil,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  User,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { auth } from "@/src/lib/firebase";
import { clearWebsiteAuthSession } from "@/src/data/mfnWebsiteApi";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import {
  loadFollowState,
  subscribeFollowState,
} from "@/src/data/followStorage";
import {
  getOfflinePlayerById,
  subscribeOfflinePlayers,
} from "@/src/data/offlinePlayerStore";
import {
  getAllOfflineCartoons,
  getPlayerCartoonAvatar,
  subscribeOfflineCartoons,
} from "@/src/data/offlineCartoonStore";
import { getResolvedMemberPhoto } from "@/src/data/offlinePhotoStore";
import {
  clearHistoryCategory,
  deleteAllUserCloudData,
  deleteHistoryItem,
  loadHistoryItems,
  loadProfilePrefs,
  loadSavedArticlesMap,
  saveProfilePrefs,
  subscribeUserActivity,
  toggleSaveArticle,
} from "@/src/data/userActivityStore";

const PROFILE_TABS = ["Following", "Saved", "History"];
const HISTORY_FILTERS = [
  { key: "comment_like", label: "Comment & Like", icon: MessageSquare },
  { key: "video", label: "Video", icon: Video },
  { key: "view", label: "Views", icon: Eye },
];

const CLUBS_BY_ID = new Map(ALL_FOLLOW_CLUBS.map((c) => [c.id, c]));

function formatHistoryDate(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function buildDefaultHandle(displayName, email) {
  const base = (email ? email.split("@")[0] : displayName || "footballfan")
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, "")
    .slice(0, 24);
  return base || "footballfan";
}

export default function UserProfilePage({
  user,
  isAdmin = false,
  savedVideosList = [],
  onToggleSaveVideo,
  onBack,
  onOpenAuth,
  onOpenAdminPanel,
  onOpenFollowPage,
  onOpenClubProfile,
  onOpenPlayerProfile,
  onSelectArticle,
  onSelectVideo,
}) {
  const [activeTab, setActiveTab] = useState("Following");
  const [profilePrefs, setProfilePrefs] = useState(() => loadProfilePrefs());
  const [followState, setFollowState] = useState(() => loadFollowState());
  const [savedArticlesMap, setSavedArticlesMap] = useState(() => loadSavedArticlesMap());
  const [historyItems, setHistoryItems] = useState(() => loadHistoryItems());
  const [allCartoons, setAllCartoons] = useState(() => getAllOfflineCartoons());

  // Edit Profile Sheet / Inline Drawer State
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftHandle, setDraftHandle] = useState("");
  const [draftBio, setDraftBio] = useState("");
  const [avatarSearch, setAvatarSearch] = useState("");
  const [avatarScope, setAvatarScope] = useState("all"); // "all" | "followed"

  // Saved dropdown accordions
  const [newsDropOpen, setNewsDropOpen] = useState(true);
  const [videosDropOpen, setVideosDropOpen] = useState(true);

  // History sub-tab & search
  const [historyTab, setHistoryTab] = useState("comment_like");
  const [historySearch, setHistorySearch] = useState("");

  // Delete account confirmation modal/panel
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    const syncActivity = () => {
      setProfilePrefs(loadProfilePrefs());
      setSavedArticlesMap(loadSavedArticlesMap());
      setHistoryItems(loadHistoryItems());
    };
    const syncCartoons = () => {
      setAllCartoons(getAllOfflineCartoons());
    };
    const unsubActivity = subscribeUserActivity(syncActivity);
    const unsubFollow = subscribeFollowState((next) => setFollowState(next));
    const unsubCartoons = subscribeOfflineCartoons(syncCartoons);
    const unsubPlayers = subscribeOfflinePlayers(syncCartoons);

    return () => {
      unsubActivity();
      unsubFollow();
      unsubCartoons();
      unsubPlayers();
    };
  }, []);

  const followedClubs = useMemo(() => {
    const ids = new Set(followState.followedClubIds || []);
    if (followState.favoriteClubId) ids.add(followState.favoriteClubId);
    const list = [];
    for (const cid of ids) {
      const club = CLUBS_BY_ID.get(cid);
      if (club) list.push(club);
    }
    return list;
  }, [followState]);

  const followedPlayers = useMemo(() => {
    const list = [];
    for (const pid of followState.followedPlayerIds || []) {
      const p = getOfflinePlayerById(pid) || followState.playerMeta?.[pid];
      if (p) list.push(p);
    }
    return list;
  }, [followState]);

  const savedArticlesList = useMemo(
    () =>
      Object.values(savedArticlesMap).sort(
        (a, b) => (b.savedAt || 0) - (a.savedAt || 0)
      ),
    [savedArticlesMap]
  );

  const selectedCartoonPlayer =
    profilePrefs.avatarMode === "cartoon" && profilePrefs.cartoonPlayerId
      ? getOfflinePlayerById(profilePrefs.cartoonPlayerId) ||
        allCartoons.find((c) => c.player.id === profilePrefs.cartoonPlayerId)?.player
      : null;

  const activeAvatarUrl = selectedCartoonPlayer
    ? getPlayerCartoonAvatar(selectedCartoonPlayer)
    : user?.photoURL || "";

  const displayName =
    profilePrefs.displayName ||
    user?.displayName ||
    user?.email?.split("@")[0] ||
    "Guest Fan";

  const displayHandle =
    profilePrefs.handle || buildDefaultHandle(displayName, user?.email);

  const displayBio =
    profilePrefs.bio ||
    (followState.favoriteClub
      ? `Die-hard ${followState.favoriteClub.name} fan | Football enthusiast`
      : "Football supporter | Live scores, news & highlights");

  const filteredCartoons = useMemo(() => {
    let base = allCartoons;
    if (avatarScope === "followed") {
      const pIds = followState.followedPlayerIds || new Set();
      const cIds = followState.followedClubIds || new Set();
      base = base.filter(
        ({ player }) => pIds.has(player.id) || cIds.has(player.clubId)
      );
    }
    const q = avatarSearch.trim().toLowerCase();
    if (!q) return base.slice(0, 84);
    return base
      .filter(
        ({ player }) =>
          player.name?.toLowerCase().includes(q) ||
          player.clubName?.toLowerCase().includes(q) ||
          player.league?.toLowerCase().includes(q)
      )
      .slice(0, 84);
  }, [allCartoons, avatarScope, avatarSearch, followState]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return historyItems.filter((item) => {
      if (item.category !== historyTab) return false;
      if (!q) return true;
      return (
        item.title?.toLowerCase().includes(q) ||
        item.detail?.toLowerCase().includes(q) ||
        item.league?.toLowerCase().includes(q)
      );
    });
  }, [historyItems, historySearch, historyTab]);

  const historyCounts = useMemo(() => {
    const counts = { comment_like: 0, video: 0, view: 0 };
    for (const item of historyItems) {
      if (counts[item.category] !== undefined) counts[item.category] += 1;
    }
    return counts;
  }, [historyItems]);

  const openEditProfile = () => {
    setDraftName(displayName);
    setDraftHandle(displayHandle);
    setDraftBio(profilePrefs.bio || "");
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanName = draftName.trim().slice(0, 60) || displayName;
    const cleanHandle = draftHandle
      .trim()
      .replace(/^@+/, "")
      .replace(/[^a-zA-Z0-9_.]/g, "")
      .slice(0, 40);
    const cleanBio = draftBio.trim().slice(0, 160);

    saveProfilePrefs(
      {
        displayName: cleanName,
        handle: cleanHandle || buildDefaultHandle(cleanName, user?.email),
        bio: cleanBio,
      },
      user?.uid || null,
      user
    );

    if (user && cleanName !== user.displayName) {
      try {
        await updateProfile(user, { displayName: cleanName });
      } catch {
        // ignore if auth profile update fails
      }
    }
    setEditProfileOpen(false);
    toast.success("Profile updated");
  };

  const handleSelectCartoon = (player) => {
    saveProfilePrefs(
      {
        avatarMode: "cartoon",
        cartoonPlayerId: player.id,
        displayName,
      },
      user?.uid || null,
      user
    );
    toast.success(`Profile picture updated to ${player.shortName || player.name} cartoon`);
  };

  const handleUseProviderPhoto = () => {
    saveProfilePrefs(
      {
        avatarMode: "provider",
        cartoonPlayerId: "",
        displayName,
      },
      user?.uid || null,
      user
    );
    toast("Switched back to account photo");
  };

  const handleSignOut = async () => {
    try {
      clearWebsiteAuthSession();
      await signOut(auth).catch(() => {});
      toast("Signed out");
      onBack?.();
    } catch {
      toast.error("Failed to sign out");
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setDeletingAccount(true);
    try {
      await deleteAllUserCloudData(user.uid);
      await deleteUser(user);
      setConfirmDeleteOpen(false);
      toast.success("Your account and cloud data have been deleted");
      onBack?.();
    } catch (error) {
      if (error?.code === "auth/requires-recent-login") {
        toast.error(
          "For security, please log out and sign back in once before deleting your account."
        );
      } else {
        toast.error(error?.message || "Could not delete account");
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white">
      <div className="mx-auto w-full max-w-[480px] pb-16">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.06] bg-[#0A0A0A] px-3">
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/10"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="font-heading text-[18px] font-extrabold">Profile</h1>
          <div className="w-11" />
        </header>

        {/* Centered Profile Hero Section */}
        <section className="px-4 pt-6 pb-5 text-center">
          {/* Circular Avatar with Bright Green Border */}
          <button
            type="button"
            onClick={openEditProfile}
            aria-label="Edit profile and avatar"
            className="mx-auto block h-24 w-24 overflow-hidden rounded-full border-[2.5px] border-[#22c55e] bg-[#161616] transition active:scale-95"
          >
            {activeAvatarUrl ? (
              <img
                src={activeAvatarUrl}
                alt={displayName}
                decoding="sync"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#E2E4E8] text-[#9BA1AB]">
                <User className="h-12 w-12 fill-[#9BA1AB] text-[#9BA1AB]" />
              </div>
            )}
          </button>

          {/* Bold Name + Green Verified Badge */}
          <div className="mt-4 flex items-center justify-center gap-2">
            <h2
              data-no-translate="true"
              className="max-w-[300px] truncate font-heading text-[24px] font-extrabold tracking-tight text-white"
            >
              {displayName}
            </h2>
            <span
              data-verified-badge="true"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] bg-[#22c55e] text-white"
              aria-label="Verified profile"
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </span>
          </div>

          {/* @handle */}
          <p
            data-no-translate="true"
            className="mt-0.5 text-[14px] font-medium text-white/55"
          >
            @{displayHandle}
          </p>

          {/* Bio / Tagline */}
          <p className="mx-auto mt-2.5 max-w-[340px] text-[13.5px] leading-snug text-white/75">
            {displayBio}
          </p>
        </section>

        {/* Horizontal Underline Tabs: Following | Saved | History */}
        <nav className="sticky top-14 z-30 grid grid-cols-3 border-b border-white/[0.08] bg-[#0a0a0a]">
          {PROFILE_TABS.map((t) => {
            const active = activeTab === t;
            return (
              <button
                key={t}
                type="button"
                data-active-tab={active ? "true" : undefined}
                onClick={() => setActiveTab(t)}
                className={`relative flex min-h-[46px] w-full cursor-pointer select-none items-center justify-center touch-manipulation text-[14.5px] font-semibold transition ${
                  active ? "text-[#22c55e]" : "text-white/65 hover:text-white"
                }`}
              >
                <span className="pointer-events-none">{t}</span>
                {active && (
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#22c55e]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: FOLLOWING (Horizontal Card Strip matching reference) */}
        {activeTab === "Following" && (
          <section className="py-4">
            <div className="no-scrollbar flex items-stretch gap-2.5 overflow-x-auto px-4">
              {followedClubs.map((club) => (
                <button
                  key={`club-${club.id}`}
                  type="button"
                  onClick={() => onOpenClubProfile?.(club)}
                  className="flex min-h-[146px] w-[100px] shrink-0 flex-col justify-between rounded-xl border border-white/[0.1] bg-[#161616] p-2.5 text-left transition hover:border-[#22c55e]/60"
                >
                  <div className="flex h-14 w-full items-center justify-center">
                    <img
                      src={getResolvedMemberPhoto(club.logo) || club.logo}
                      alt={club.name}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 object-contain"
                    />
                  </div>
                  <div className="mt-2">
                    <p className="line-clamp-2 text-[12.5px] font-semibold leading-[1.2] text-white">
                      {club.name}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <span className="text-[11px] text-white/50">Club</span>
                      <span
                        data-verified-badge="true"
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#22c55e] text-white"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    </div>
                  </div>
                </button>
              ))}

              {followedPlayers.map((player) => {
                const photo =
                  (player.photoUrl && getResolvedMemberPhoto(player.photoUrl)) ||
                  player.photoUrl ||
                  getPlayerCartoonAvatar(player);
                return (
                  <button
                    key={`player-${player.id}`}
                    type="button"
                    onClick={() => onOpenPlayerProfile?.(player)}
                    className="flex min-h-[146px] w-[100px] shrink-0 flex-col justify-between rounded-xl border border-white/[0.1] bg-[#161616] p-2.5 text-left transition hover:border-[#22c55e]/60"
                  >
                    <div className="flex h-14 w-full items-center justify-center">
                      <img
                        src={photo}
                        alt={player.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-full bg-[#121212] object-cover object-top"
                      />
                    </div>
                    <div className="mt-2">
                      <p className="line-clamp-2 text-[12.5px] font-semibold leading-[1.2] text-white">
                        {player.shortName || player.name}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <span className="text-[11px] text-white/50">Player</span>
                        <span
                          data-verified-badge="true"
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#22c55e] text-white"
                        >
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* Add / Manage Followed Teams & Players Card */}
              <button
                type="button"
                onClick={onOpenFollowPage}
                className="flex min-h-[146px] w-[96px] shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-[#161616] p-2.5 text-center transition hover:border-[#22c55e]/70"
              >
                <span
                  data-pill-surface="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#222222] text-[#22c55e]"
                >
                  <Plus className="h-5 w-5" />
                </span>
                <span className="text-[12px] font-semibold text-white/80">
                  {followedClubs.length === 0 && followedPlayers.length === 0
                    ? "Follow Teams"
                    : "Manage"}
                </span>
              </button>
            </div>
          </section>
        )}

        {/* TAB 2: SAVED (Saved News + Saved Videos) */}
        {activeTab === "Saved" && (
          <div className="mt-2">
            {/* Saved News Dropdown */}
            <section className="border-b-4 border-[#121212] bg-[#161616]">
              <button
                type="button"
                onClick={() => setNewsDropOpen((v) => !v)}
                className="flex min-h-[52px] w-full items-center justify-between border-b border-[#121212] px-4 py-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Bookmark className="h-4 w-4 text-[#22c55e]" />
                  <span className="font-heading text-[15px] font-extrabold text-white">
                    Saved News
                  </span>
                  <span
                    data-pill-surface="true"
                    className="rounded-full border border-white/[0.08] bg-[#121212] px-2 py-0.5 text-[11px] font-bold text-[#22c55e] tabular-nums"
                  >
                    {savedArticlesList.length}
                  </span>
                </div>
                {newsDropOpen ? (
                  <ChevronUp className="h-4 w-4 text-white/65" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-white/65" />
                )}
              </button>

              {newsDropOpen && (
                <div>
                  {savedArticlesList.length === 0 ? (
                    <div className="px-4 py-7 text-center text-[13px] text-white/55">
                      Tap Save on any news article to find it here anytime.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#121212]">
                      {savedArticlesList.map((article) => (
                        <div
                          key={article.id}
                          className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03]"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectArticle?.(article)}
                            className="flex min-w-0 flex-1 items-start gap-3 text-left"
                          >
                            {article.image && (
                              <img
                                src={article.image}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="h-[68px] w-[108px] shrink-0 rounded-xl bg-[#121212] object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <h4 className="line-clamp-2 text-[14.5px] font-bold leading-snug text-white">
                                {article.title}
                              </h4>
                              <p className="mt-1.5 text-[11.5px] text-white/55">
                                {article.source || "My Football News"} · {article.timeAgo || "Saved"}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label="Remove saved news"
                            onClick={() => {
                              toggleSaveArticle(article, user?.uid || null);
                              toast("Removed from saved news");
                            }}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Saved Videos Dropdown */}
            <section className="border-b-4 border-[#121212] bg-[#161616]">
              <button
                type="button"
                onClick={() => setVideosDropOpen((v) => !v)}
                className="flex min-h-[52px] w-full items-center justify-between border-b border-[#121212] px-4 py-3 text-left"
              >
                <div className="flex items-center gap-2.5">
                  <Play className="h-4 w-4 text-[#22c55e]" />
                  <span className="font-heading text-[15px] font-extrabold text-white">
                    Saved Videos
                  </span>
                  <span
                    data-pill-surface="true"
                    className="rounded-full border border-white/[0.08] bg-[#121212] px-2 py-0.5 text-[11px] font-bold text-[#22c55e] tabular-nums"
                  >
                    {savedVideosList.length}
                  </span>
                </div>
                {videosDropOpen ? (
                  <ChevronUp className="h-4 w-4 text-white/65" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-white/65" />
                )}
              </button>

              {videosDropOpen && (
                <div>
                  {savedVideosList.length === 0 ? (
                    <div className="px-4 py-7 text-center text-[13px] text-white/55">
                      Tap Save on any match highlight video to keep it in this list.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#121212]">
                      {savedVideosList.map((video) => (
                        <div
                          key={video.id}
                          className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.03]"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectVideo?.(video, savedVideosList)}
                            className="flex min-w-0 flex-1 items-start gap-3 text-left"
                          >
                            <div
                              data-preserve-dark="true"
                              className="relative h-[68px] w-[114px] shrink-0 overflow-hidden rounded-xl bg-[#121212]"
                            >
                              {video.image && (
                                <img
                                  src={getResolvedMemberPhoto(video.image) || video.image}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              )}
                              <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                                <Play className="h-5 w-5 fill-white text-white" />
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="line-clamp-2 text-[14px] font-bold leading-snug text-white">
                                {video.title}
                              </h4>
                              <p className="mt-1 text-[11.5px] text-white/55">
                                {video.channel || "Highlights"}
                                {video.views ? ` · ${video.views}` : ""}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            aria-label="Remove saved video"
                            onClick={() => onToggleSaveVideo?.(video)}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: HISTORY */}
        {activeTab === "History" && (
          <div className="mt-2 bg-[#161616]">
            {/* Search & Clear Bar */}
            <div className="border-b border-[#121212] px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Search history..."
                    className="min-h-[42px] w-full rounded-xl bg-[#121212] pl-9 pr-8 text-[13px] text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
                  />
                  {historySearch && (
                    <button
                      type="button"
                      onClick={() => setHistorySearch("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-white/55 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {filteredHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = clearHistoryCategory(historyTab, user?.uid || null);
                      setHistoryItems(next);
                      toast("Cleared section history");
                    }}
                    data-text-danger="true"
                    className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 text-[12px] font-bold text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {/* Sub-Tabs: Comment & Like | Video | Views */}
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-[#121212] bg-[#121212] px-2">
              {HISTORY_FILTERS.map(({ key, label, icon: Icon }) => {
                const active = historyTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    data-active-tab={active ? "true" : undefined}
                    onClick={() => setHistoryTab(key)}
                    className={`relative flex min-h-[44px] flex-1 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center gap-1.5 px-2.5 text-[12.5px] font-bold whitespace-nowrap transition ${
                      active ? "text-[#22c55e]" : "text-white/70 hover:text-white"
                    }`}
                  >
                    <Icon className="pointer-events-none h-3.5 w-3.5 shrink-0" />
                    <span className="pointer-events-none">{label}</span>
                    <span className="pointer-events-none text-[11px] opacity-75 tabular-nums">
                      ({historyCounts[key]})
                    </span>
                    {active && (
                      <span className="pointer-events-none absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-[#22c55e]" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* History List */}
            {filteredHistory.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <History className="h-7 w-7 text-white/35" />
                <p className="mt-2.5 text-[14px] font-bold text-white">
                  {historySearch ? "No matching history entries" : "No history recorded here yet"}
                </p>
                <p className="mt-1 text-[12px] text-white/55">
                  {historyTab === "comment_like"
                    ? "Comments and likes on articles or videos will appear here."
                    : historyTab === "video"
                      ? "Highlights you watch will appear here automatically."
                      : "Articles, matches, clubs, and players you open will appear here."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#121212]">
                {filteredHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (item.subType === "video" && item.payload) {
                          onSelectVideo?.(item.payload, [item.payload]);
                        } else if (item.payload && item.subType === "article") {
                          onSelectArticle?.(item.payload);
                        }
                      }}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      {item.image ? (
                        <img
                          src={getResolvedMemberPhoto(item.image) || item.image}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="h-12 w-16 shrink-0 rounded-lg bg-[#121212] object-cover"
                        />
                      ) : (
                        <span
                          data-pill-surface="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#121212] text-[#22c55e]"
                        >
                          {item.subType === "like" ? (
                            <Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
                          ) : item.category === "comment_like" ? (
                            <MessageSquare className="h-4 w-4" />
                          ) : item.category === "video" ? (
                            <Video className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[13.5px] font-bold leading-snug text-white">
                          {item.title}
                        </p>
                        {item.detail && (
                          <p className="mt-0.5 line-clamp-2 text-[12px] text-white/70">
                            {item.detail}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] font-medium text-white/45 tabular-nums">
                          {item.league ? `${item.league} · ` : ""}
                          {formatHistoryDate(item.timestamp)}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label="Delete history entry"
                      onClick={() => {
                        const next = deleteHistoryItem(item.id, user?.uid || null);
                        setHistoryItems(next);
                        toast("Removed from history");
                      }}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Inline Edit Profile & Avatar Drawer (Triggered by Edit Profile or Avatar) */}
        {editProfileOpen && (
          <section className="mx-4 mt-4 rounded-2xl border border-white/[0.12] bg-[#161616] p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-[15.5px] font-extrabold text-white">
                Edit Profile
              </h3>
              <button
                type="button"
                aria-label="Close edit profile"
                onClick={() => setEditProfileOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-white/75"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-3.5 space-y-3">
              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-white/60">
                  Display Name
                </label>
                <input
                  type="text"
                  value={draftName}
                  maxLength={60}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Your name"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#121212] px-3 text-[13.5px] font-semibold text-white focus:border-[#22c55e] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-white/60">
                  Handle
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13.5px] font-semibold text-white/45">
                    @
                  </span>
                  <input
                    type="text"
                    value={draftHandle}
                    maxLength={40}
                    onChange={(e) => setDraftHandle(e.target.value.replace(/^@+/, ""))}
                    placeholder="username"
                    className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#121212] pl-7 pr-3 text-[13.5px] text-white focus:border-[#22c55e] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11.5px] font-semibold text-white/60">
                  Bio
                </label>
                <input
                  type="text"
                  value={draftBio}
                  maxLength={160}
                  onChange={(e) => setDraftBio(e.target.value)}
                  placeholder="e.g. Die-hard Real Madrid fan | Football analyst"
                  className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#121212] px-3 text-[13px] text-white focus:border-[#22c55e] focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditProfileOpen(false)}
                  data-pill-surface="true"
                  className="min-h-[42px] flex-1 rounded-xl border border-white/[0.08] bg-[#222222] text-[13px] font-bold text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] flex-1 rounded-xl bg-[#16a34a] text-[13px] font-bold text-white"
                >
                  Save Profile
                </button>
              </div>
            </form>

            {/* Offline Player Cartoon Avatar Picker */}
            <div className="mt-5 border-t border-white/[0.08] pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-heading text-[13.5px] font-bold text-white">
                    Choose Avatar
                  </h4>
                  <p className="text-[11px] text-white/55">
                    {allCartoons.length} offline player cartoons available
                  </p>
                </div>
                {user?.photoURL && (
                  <button
                    type="button"
                    onClick={handleUseProviderPhoto}
                    data-pill-surface="true"
                    className="min-h-[34px] shrink-0 rounded-lg border border-white/[0.08] bg-[#262626] px-2.5 text-[11.5px] font-bold text-white"
                  >
                    Account Photo
                  </button>
                )}
              </div>

              <div className="relative mt-2.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                <input
                  type="text"
                  value={avatarSearch}
                  onChange={(e) => setAvatarSearch(e.target.value)}
                  placeholder="Search player or club cartoon..."
                  className="min-h-[40px] w-full rounded-xl bg-[#121212] pl-9 pr-3 text-[12.5px] text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
                />
              </div>

              <div className="mt-2 flex gap-2">
                {[
                  { key: "all", label: "All Players" },
                  { key: "followed", label: "Followed" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAvatarScope(opt.key)}
                    data-pill-surface={avatarScope === opt.key ? undefined : "true"}
                    className={`min-h-[34px] rounded-lg px-3 text-[11.5px] font-bold transition ${
                      avatarScope === opt.key
                        ? "bg-[#16a34a] text-white"
                        : "border border-white/[0.08] bg-[#121212] text-white/70"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 grid max-h-[240px] grid-cols-4 gap-2 overflow-y-auto pr-1">
                {filteredCartoons.map(({ player, cartoonUrl }) => {
                  const isSelected =
                    profilePrefs.avatarMode === "cartoon" &&
                    profilePrefs.cartoonPlayerId === player.id;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => handleSelectCartoon(player)}
                      className={`flex flex-col items-center rounded-xl p-1.5 transition ${
                        isSelected
                          ? "bg-[#16a34a]/25 ring-2 ring-[#22c55e]"
                          : "border border-white/[0.08] bg-[#121212] hover:bg-[#242424]"
                      }`}
                    >
                      <img
                        src={cartoonUrl}
                        alt={player.name}
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-12 rounded-full object-cover"
                      />
                      <span className="mt-1 w-full truncate text-center text-[10px] font-bold text-white">
                        {player.shortName || player.name}
                      </span>
                    </button>
                  );
                })}
                {filteredCartoons.length === 0 && (
                  <p className="col-span-4 py-5 text-center text-[12px] text-white/55">
                    No player cartoons match that filter yet.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Stacked Full-Width Action Buttons (matching uploaded reference layout) */}
        <section className="mt-3 space-y-3 px-4">
          <button
            type="button"
            onClick={() => {
              if (editProfileOpen) {
                setEditProfileOpen(false);
              } else {
                openEditProfile();
              }
            }}
            data-pill-surface="true"
            className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.12] bg-[#161616] px-4 text-[15px] font-semibold text-white transition hover:bg-[#1E1E1E]"
          >
            <Pencil className="h-[18px] w-[18px]" />
            <span>Edit Profile</span>
          </button>

          {user ? (
            <>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdminPanel}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#2563eb] px-4 text-[15px] font-bold text-white transition hover:bg-[#1d4ed8]"
                >
                  <ShieldCheck className="h-[18px] w-[18px]" />
                  <span>Admin Panel</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSignOut}
                data-pill-surface="true"
                className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.12] bg-[#161616] px-4 text-[15px] font-semibold text-white transition hover:bg-[#1E1E1E]"
              >
                <LogOut className="h-[18px] w-[18px]" />
                <span>Sign Out</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeleteOpen((v) => !v)}
                data-pill-surface="true"
                data-text-danger="true"
                className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl border border-white/[0.12] bg-[#161616] px-4 text-[15px] font-semibold text-[#ef4444] transition hover:bg-[#1E1E1E]"
              >
                <Trash2 className="h-[18px] w-[18px] text-[#ef4444]" />
                <span>Delete Account</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth?.("signin")}
              className="flex min-h-[50px] w-full items-center justify-center rounded-xl bg-[#16a34a] px-4 text-[15px] font-extrabold text-white transition hover:bg-[#15803d]"
            >
              Sign In / Create Account
            </button>
          )}
        </section>

        {/* Delete Account Confirmation Dialog Box */}
        {user && confirmDeleteOpen && (
          <section className="mx-4 mt-3 rounded-2xl border border-rose-500/40 bg-[#161616] p-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <div>
                <p className="text-[13.5px] font-bold text-white">
                  Permanently delete your account?
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-white/70">
                  This removes your sign-in access and saved cloud profile data. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-3.5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                data-pill-surface="true"
                className="min-h-[42px] flex-1 rounded-xl border border-white/[0.08] bg-[#242424] text-[13px] font-bold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
                className="min-h-[42px] flex-1 rounded-xl bg-rose-600 text-[13px] font-bold text-white disabled:opacity-60"
              >
                {deletingAccount ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
