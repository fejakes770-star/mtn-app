import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { signOut } from "firebase/auth";
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Folder,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Network,
  Newspaper,
  RefreshCw,
  Rss,
  Settings,
  ShieldCheck,
  Sliders,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { auth } from "@/src/lib/firebase";
import { clearWebsiteAuthSession } from "@/src/data/mfnWebsiteApi";
import { ARTICLES } from "@/src/data/footballNews";
import {
  fetchAdPlacements,
  fetchAdminGlobalSettings,
  fetchAdminNewsList,
  fetchAdminRolesList,
  fetchAdminSourcesSnapshot,
  fetchBroadcastNotifications,
  fetchFeedbackSubmissionsForAdmin,
  fetchHomeCategories,
  fetchRegisteredUsersForAdmin,
  loadCachedAdPlacements,
  loadCachedAdminNews,
  loadCachedBroadcastNotifications,
  loadCachedHomeCategories,
  subscribeAdminData,
  triggerAdminSourceSync,
} from "@/src/data/adminStore";

const AdminDashboardHome = lazy(() =>
  import("@/src/components/football/admin/AdminDashboardView").then((m) => ({
    default: m.AdminDashboardHome,
  }))
);
const AdminGenericOpsView = lazy(() =>
  import("@/src/components/football/admin/AdminDashboardView").then((m) => ({
    default: m.AdminGenericOpsView,
  }))
);
const AdminNewsManagementView = lazy(() =>
  import("@/src/components/football/admin/AdminDashboardView").then((m) => ({
    default: m.AdminNewsManagementView,
  }))
);
const AdminSourcesView = lazy(() =>
  import("@/src/components/football/admin/AdminSourcesView")
);
const AdminAdsView = lazy(() =>
  import("@/src/components/football/admin/AdminAdsView")
);
const AdminLeaguesView = lazy(() =>
  import("@/src/components/football/admin/AdminLeaguesView")
);
const AdminPostsView = lazy(() =>
  import("@/src/components/football/admin/AdminPostsView")
);

const DRAWER_GROUPS = [
  {
    title: "OVERVIEW",
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutGrid }],
  },
  {
    title: "CONTENT",
    items: [
      { id: "posts", label: "Posts", icon: Newspaper },
      { id: "news", label: "News Management", icon: Newspaper },
      { id: "categories", label: "Categories", icon: Folder },
      { id: "football", label: "Football Management", icon: Trophy },
      { id: "comments", label: "Comments & Reports", icon: MessageSquare },
    ],
  },
  {
    title: "AUTOMATION",
    items: [
      { id: "sources", label: "News Sources", icon: Rss },
      { id: "automation", label: "News Automation", icon: RefreshCw },
    ],
  },
  {
    title: "MONETIZATION",
    items: [
      { id: "ads_dashboard", label: "Ads Dashboard", icon: Megaphone },
      { id: "ad_placements", label: "Ad Placements", icon: LayoutGrid },
      { id: "ad_management", label: "Ad Management", icon: Sliders },
      { id: "ad_networks", label: "Ad Networks", icon: Network },
      { id: "advertisers", label: "Advertisers", icon: Briefcase },
      { id: "ad_campaigns", label: "Ad Campaigns", icon: Calendar },
      { id: "ad_analytics", label: "Ad Analytics", icon: BarChart3 },
      { id: "ad_settings", label: "Ad Settings", icon: Settings },
    ],
  },
  {
    title: "AUDIENCE",
    items: [
      { id: "users", label: "Users Management", icon: Users },
      { id: "notifications", label: "Notifications", icon: Bell },
      { id: "analytics", label: "Analytics", icon: Activity },
    ],
  },
  {
    title: "SYSTEM",
    items: [
      { id: "settings", label: "Settings", icon: Settings },
      { id: "roles", label: "Admin Roles & Permissions", icon: ShieldCheck },
    ],
  },
];

export default function AdminPanelPage({ user, onExitToApp, onLoggedOut }) {
  const [section, setSection] = useState("dashboard");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [snapshot, setSnapshot] = useState(null);
  const [adPlacements, setAdPlacements] = useState(() => loadCachedAdPlacements());
  const [curatedNews, setCuratedNews] = useState(() => loadCachedAdminNews());
  const [notificationsList, setNotificationsList] = useState(() =>
    loadCachedBroadcastNotifications()
  );
  const [usersList, setUsersList] = useState([]);
  const [feedbackList, setFeedbackList] = useState([]);
  const [adminRoles, setAdminRoles] = useState([]);
  const [globalSettings, setGlobalSettings] = useState(null);
  const [homeCategories, setHomeCategories] = useState(() => loadCachedHomeCategories());
  const [syncingAll, setSyncingAll] = useState(false);

  const loadAllAdminData = useCallback(async () => {
    const [
      srcSnap,
      ads,
      news,
      notifs,
      users,
      feedback,
      roles,
      appCfg,
      cats,
    ] = await Promise.all([
      fetchAdminSourcesSnapshot().catch(() => null),
      fetchAdPlacements().catch(() => loadCachedAdPlacements()),
      fetchAdminNewsList().catch(() => loadCachedAdminNews()),
      fetchBroadcastNotifications().catch(() => loadCachedBroadcastNotifications()),
      fetchRegisteredUsersForAdmin().catch(() => []),
      fetchFeedbackSubmissionsForAdmin().catch(() => []),
      fetchAdminRolesList().catch(() => []),
      fetchAdminGlobalSettings("public_app").catch(() => null),
      fetchHomeCategories().catch(() => loadCachedHomeCategories()),
    ]);

    if (srcSnap) setSnapshot(srcSnap);
    if (Array.isArray(ads)) setAdPlacements(ads);
    if (Array.isArray(news)) setCuratedNews(news);
    if (Array.isArray(notifs)) setNotificationsList(notifs);
    if (Array.isArray(users)) setUsersList(users);
    if (Array.isArray(feedback)) setFeedbackList(feedback);
    if (Array.isArray(roles)) setAdminRoles(roles);
    if (appCfg) setGlobalSettings(appCfg);
    if (Array.isArray(cats)) setHomeCategories(cats);
  }, []);

  useEffect(() => {
    void loadAllAdminData();
    return subscribeAdminData(() => {
      setHomeCategories(loadCachedHomeCategories());
    });
  }, [loadAllAdminData]);

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await triggerAdminSourceSync({ scope: "all" });
      if (res.snapshot) setSnapshot(res.snapshot);
      toast.success(res.run?.summary || "All active Websites & YouTube channels synced!");
    } catch (err) {
      toast.error(err?.message || "Sync failed");
    } finally {
      setSyncingAll(false);
    }
  };

  const handleLogout = async () => {
    try {
      clearWebsiteAuthSession();
      await signOut(auth);
      toast("Signed out from Admin Panel");
      onLoggedOut?.();
    } catch (err) {
      toast.error(err?.message || "Failed to sign out");
    }
  };

  const ingestedArticles = snapshot?.articles || [];
  const totalNewsCount = ARTICLES.length + curatedNews.length + ingestedArticles.length;
  const todayNewsCount =
    ingestedArticles.length + curatedNews.length + (snapshot?.stats?.curatedVideosCount || 0);
  const totalUsersCount = Math.max(usersList.length, 1);

  const categoryBreakdown = useMemo(() => {
    const all = [...ARTICLES, ...curatedNews, ...ingestedArticles];
    const counts = {
      Transfers: 0,
      "Premier League": 0,
      "Champions League": 0,
      Others: 0,
    };
    for (const a of all) {
      const cat = String(a.category || "").toLowerCase();
      const lg = String(a.league || "").toLowerCase();
      if (cat === "transfers" || cat === "rumours") counts.Transfers++;
      else if (lg.includes("epl") || lg.includes("premier")) counts["Premier League"]++;
      else if (lg.includes("uefa") || lg.includes("champions")) counts["Champions League"]++;
      else counts.Others++;
    }
    const sum = Math.max(1, Object.values(counts).reduce((x, y) => x + y, 0));
    return [
      { name: "Transfers", pct: Math.round((counts.Transfers / sum) * 100), color: "#3B82F6" },
      { name: "Premier League", pct: Math.round((counts["Premier League"] / sum) * 100), color: "#A855F7" },
      { name: "Champions League", pct: Math.round((counts["Champions League"] / sum) * 100), color: "#22C55E" },
      { name: "Others", pct: Math.round((counts.Others / sum) * 100), color: "#F59E0B" },
    ];
  }, [curatedNews, ingestedArticles]);

  const recentActivities = useMemo(() => {
    const list = [];
    for (const run of snapshot?.runs?.slice(0, 3) || []) {
      list.push({
        id: run.id,
        tone: "green",
        title: `AI Agent synced ${run.sourcesScanned} sources`,
        subtitle: run.summary,
        time: run.createdAt
          ? new Date(run.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "Just now",
      });
    }
    if (usersList[0]) {
      list.push({
        id: `usr_${usersList[0].id}`,
        tone: "blue",
        title: "Supporter profile active",
        subtitle: `${usersList[0].displayName || "Football Fan"} · ${usersList[0].language || "EN"}`,
        time: "Recent",
      });
    }
    if (notificationsList[0]) {
      list.push({
        id: `ntf_${notificationsList[0].id}`,
        tone: "amber",
        title: "Notification sent",
        subtitle: notificationsList[0].title,
        time: "Active",
      });
    }
    if (adPlacements[0]) {
      list.push({
        id: `ad_${adPlacements[0].placementId || adPlacements[0].id}`,
        tone: "purple",
        title: "Ad placement configured",
        subtitle: `${adPlacements[0].name} (${adPlacements[0].network})`,
        time: adPlacements[0].status === "active" ? "Live" : "Paused",
      });
    }
    return list.slice(0, 5);
  }, [snapshot?.runs, usersList, notificationsList, adPlacements]);

  const isAdsSection = [
    "ads_dashboard",
    "ad_placements",
    "ad_management",
    "ad_networks",
    "advertisers",
    "ad_campaigns",
    "ad_analytics",
    "ad_settings",
  ].includes(section);

  return (
    <div
      data-admin-panel="true"
      className="min-h-screen bg-[#F7F9FC] text-slate-900 antialiased"
    >
      {/* Top Admin Header matching Screenshot 1 */}
      <div className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open admin menu"
              onClick={() => setDrawerOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-2xs">
              <span className="text-[20px] leading-none" aria-hidden="true">
                ⚽
              </span>
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-extrabold leading-tight tracking-tight text-slate-900">
                Scoreline Studio
              </h1>
              <p className="truncate text-[12px] font-medium text-slate-500">
                Admin Panel
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExitToApp}
              className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-bold text-slate-700 hover:bg-slate-50 sm:inline-flex"
            >
              <span>Live App</span>
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 p-1 pr-2.5 hover:bg-slate-100"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#DBEAFE] text-[#2563EB]">
                  <User className="h-4 w-4" />
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="text-[13px] font-bold text-slate-900">
                      Super Administrator
                    </p>
                    <p className="truncate text-[11.5px] font-medium text-[#2563EB]">
                      {user?.email || "fejakes770@gmail.com"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onExitToApp?.();
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4 text-slate-400" />
                    View Football App
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void handleLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-5 pb-12">
        <Suspense fallback={null}>
        {section === "dashboard" && (
          <AdminDashboardHome
            totalNewsCount={totalNewsCount}
            todayNewsCount={todayNewsCount}
            totalUsersCount={totalUsersCount}
            sourcesStats={snapshot?.stats}
            adPlacements={adPlacements}
            recentActivities={recentActivities}
            categoryBreakdown={categoryBreakdown}
            onNavigate={setSection}
            onSyncAll={handleSyncAll}
            syncingAll={syncingAll}
          />
        )}

        {(section === "sources" || section === "automation") && (
          <AdminSourcesView
            mode={section === "automation" ? "automation" : "sources"}
            snapshot={snapshot}
            onSnapshotUpdate={(next) => {
              if (next) setSnapshot(next);
            }}
            onBack={() => setSection("dashboard")}
          />
        )}

        {section === "posts" && (
          <AdminPostsView
            onReload={loadAllAdminData}
            onBack={() => setSection("dashboard")}
          />
        )}

        {section === "news" && (
          <AdminNewsManagementView
            curatedNews={curatedNews}
            ingestedArticles={ingestedArticles}
            staticArticlesCount={ARTICLES.length}
            homeCategories={homeCategories}
            onReload={loadAllAdminData}
            onBack={() => setSection("dashboard")}
          />
        )}

        {section === "football" && (
          <AdminLeaguesView onBack={() => setSection("dashboard")} />
        )}

        {isAdsSection && (
          <AdminAdsView
            section={section}
            placements={adPlacements}
            globalSettings={globalSettings}
            onReload={loadAllAdminData}
            onBack={() => setSection("dashboard")}
          />
        )}

        {!["dashboard", "sources", "automation", "posts", "news", "football"].includes(section) &&
          !isAdsSection && (
            <AdminGenericOpsView
              section={section}
              onBack={() => setSection("dashboard")}
              usersList={usersList}
              feedbackList={feedbackList}
              notificationsList={notificationsList}
              adminRoles={adminRoles}
              globalSettings={globalSettings}
              sourcesStats={snapshot?.stats}
              categoryBreakdown={categoryBreakdown}
              homeCategories={homeCategories}
              onReload={loadAllAdminData}
            />
          )}
        </Suspense>
      </main>

      {/* Slide-Over Admin Navigation Drawer matching Screenshot 2 */}
      {drawerOpen && (
        <div
          data-admin-panel="true"
          className="fixed inset-0 z-50 flex bg-slate-900/45 backdrop-blur-[1px]"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="flex h-full w-[82%] max-w-[310px] flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Brand Row */}
            <div className="flex items-center justify-between px-4 pt-5 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#2563EB] text-[19px] shadow-xs">
                  ⚽
                </span>
                <div>
                  <p className="text-[17px] font-extrabold leading-tight text-slate-900">
                    Scoreline <span className="text-[#2563EB]">Studio</span>
                  </p>
                  <p className="text-[11.5px] font-medium text-slate-500">
                    Admin Panel
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={() => setDrawerOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Admin Profile Card */}
            <div className="px-4 pb-3">
              <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#DBEAFE] text-[#2563EB]">
                    <User className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-bold text-slate-900">
                      Admin
                    </p>
                    <p className="truncate text-[11.5px] font-medium text-slate-500">
                      Super Administrator
                    </p>
                  </div>
                </div>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  Verified
                </span>
              </div>
            </div>

            {/* Grouped Navigation Items */}
            <div className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
              {DRAWER_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="mb-1 px-2 text-[10.5px] font-extrabold tracking-wider text-slate-400">
                    {group.title}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const IconC = item.icon;
                      const active = section === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSection(item.id);
                            setDrawerOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13.5px] font-semibold transition-colors ${
                            active
                              ? "border-l-[3px] border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <IconC
                              className={`h-4 w-4 shrink-0 ${
                                active ? "text-[#2563EB]" : "text-[#2563EB]/85"
                              }`}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Actions: View App + Logout matching Screenshot 2 */}
            <div className="space-y-2 border-t border-slate-200 p-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onExitToApp?.();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-[13px] font-bold text-slate-700 hover:bg-slate-100"
              >
                <ExternalLink className="h-4 w-4" />
                Back to Live App
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2.5 text-[13.5px] font-bold text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
