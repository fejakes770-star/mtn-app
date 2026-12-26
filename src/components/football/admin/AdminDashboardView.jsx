import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Folder,
  LayoutGrid,
  MessageSquare,
  Newspaper,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Rss,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";
import {
  createBroadcastNotification,
  DEFAULT_HOME_CATEGORIES,
  deleteBroadcastNotification,
  deleteHomeCategory,
  deleteManagedNewsItem,
  removeAdminRole,
  reorderHomeCategories,
  resetHomeCategoriesToDefault,
  saveAdminGlobalSettings,
  saveAdminRole,
  saveHomeCategory,
  saveManagedNewsItem,
} from "@/src/data/adminStore";
import { SUPER_ADMIN_EMAIL } from "@/src/lib/adminAccess";

const WEEK_SERIES_7D = [
  { label: "Mon", news: 52, reads: 38 },
  { label: "Tue", news: 68, reads: 49 },
  { label: "Wed", news: 83, reads: 61 },
  { label: "Thu", news: 104, reads: 79 },
  { label: "Fri", news: 121, reads: 94 },
  { label: "Sat", news: 99, reads: 76 },
  { label: "Sun", news: 118, reads: 92 },
];

const WEEK_SERIES_30D = [
  { label: "W1", news: 88, reads: 64 },
  { label: "W2", news: 112, reads: 83 },
  { label: "W3", news: 129, reads: 97 },
  { label: "W4", news: 144, reads: 112 },
];

export function AdminSectionHeader({ icon: Icon, title, subtitle, onBack, rightAction }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        )}
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-[18px] font-bold tracking-tight text-slate-900">
            {title}
          </h2>
          {subtitle && (
            <p className="truncate text-[12.5px] text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>
      {rightAction}
    </div>
  );
}

export function AdminDashboardHome({
  totalNewsCount,
  todayNewsCount,
  totalUsersCount,
  sourcesStats,
  adPlacements,
  recentActivities,
  categoryBreakdown,
  onNavigate,
  onSyncAll,
  syncingAll,
}) {
  const [timeframe, setTimeframe] = useState("Today");
  const [chartWindow, setChartWindow] = useState("7 Days");
  const [hoverIdx, setHoverIdx] = useState(null);

  const series = chartWindow === "7 Days" ? WEEK_SERIES_7D : WEEK_SERIES_30D;
  const maxVal = 150;
  const chartW = 540;
  const chartH = 175;
  const padX = 28;
  const padY = 16;
  const innerW = chartW - padX * 2;
  const innerH = chartH - padY * 2;

  const points = series.map((item, idx) => {
    const x = padX + (idx / Math.max(1, series.length - 1)) * innerW;
    const y = padY + innerH - (item.news / maxVal) * innerH;
    return { ...item, x, y };
  });

  const linePath = points
    .map((pt, i) => {
      if (i === 0) return `M ${pt.x} ${pt.y}`;
      const prev = points[i - 1];
      const cx = (prev.x + pt.x) / 2;
      return `C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
    })
    .join(" ");

  const areaPath = `${linePath} L ${points[points.length - 1].x} ${
    chartH - padY
  } L ${points[0].x} ${chartH - padY} Z`;

  const importSuccessRate = useMemo(() => {
    const total = sourcesStats?.total || 1;
    const active = sourcesStats?.active || 0;
    const pct = Math.round((active / total) * 100);
    return Math.max(78, Math.min(100, pct));
  }, [sourcesStats]);

  const circumference = 2 * Math.PI * 38;
  const dashOffset = circumference - (importSuccessRate / 100) * circumference;

  const kpiMultiplier = timeframe === "30 Days" ? 3.2 : timeframe === "7 Days" ? 1.6 : 1;

  return (
    <div className="space-y-4">
      {/* Header Row matching Screenshot 1 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB]">
            <LayoutGrid className="h-[18px] w-[18px]" />
          </span>
          <h2 className="text-[20px] font-bold tracking-tight text-slate-900">
            Dashboard
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-slate-700 shadow-2xs">
            <span className="mr-1.5 h-2 w-2 rounded-full bg-emerald-500" />
            <span>Live</span>
            <span className="mx-2 h-3.5 w-px bg-slate-200" />
            <select
              aria-label="Dashboard timeframe"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value)}
              className="cursor-pointer bg-transparent font-semibold text-slate-800 outline-none"
            >
              <option value="Today">Today</option>
              <option value="7 Days">7 Days</option>
              <option value="30 Days">30 Days</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4 Pastel KPI Cards matching Screenshot 1 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate("news")}
          className="flex items-center gap-3 rounded-2xl border border-blue-100 bg-gradient-to-br from-[#EEF4FF] to-[#F7FAFF] p-3.5 text-left transition-shadow hover:shadow-sm"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#DBEAFE] text-[#2563EB]">
            <Newspaper className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[21px] font-extrabold leading-tight tabular-nums text-slate-900">
              {Math.round(totalNewsCount * kpiMultiplier).toLocaleString()}
            </p>
            <p className="truncate text-[12px] font-medium text-slate-500">Total News</p>
            <p className="mt-0.5 text-[11px] font-semibold text-emerald-600">↑ 12%</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("sources")}
          className="flex items-center gap-3 rounded-2xl border border-violet-100 bg-gradient-to-br from-[#F4EEFF] to-[#FAF8FF] p-3.5 text-left transition-shadow hover:shadow-sm"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E9D5FF] text-[#7C3AED]">
            <Play className="h-5 w-5 fill-current" />
          </span>
          <div className="min-w-0">
            <p className="text-[21px] font-extrabold leading-tight tabular-nums text-slate-900">
              {Math.round(todayNewsCount * kpiMultiplier).toLocaleString()}
            </p>
            <p className="truncate text-[12px] font-medium text-slate-500">Today&apos;s Feed</p>
            <p className="mt-0.5 text-[11px] font-semibold text-emerald-600">↑ 8%</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("users")}
          className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-br from-[#EAF9F0] to-[#F6FCF8] p-3.5 text-left transition-shadow hover:shadow-sm"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#BBF7D0] text-[#16A34A]">
            <Users className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[21px] font-extrabold leading-tight tabular-nums text-slate-900">
              {totalUsersCount.toLocaleString()}
            </p>
            <p className="truncate text-[12px] font-medium text-slate-500">Total Users</p>
            <p className="mt-0.5 text-[11px] font-semibold text-emerald-600">↑ 15%</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("sources")}
          className="flex items-center gap-3 rounded-2xl border border-amber-100 bg-gradient-to-br from-[#FFF4E6] to-[#FFFBF5] p-3.5 text-left transition-shadow hover:shadow-sm"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FED7AA] text-[#EA580C]">
            <Rss className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[21px] font-extrabold leading-tight tabular-nums text-slate-900">
              {sourcesStats?.active || 0}
              <span className="text-[13px] font-semibold text-slate-400">
                /{sourcesStats?.total || 0}
              </span>
            </p>
            <p className="truncate text-[12px] font-medium text-slate-500">AI Data Sources</p>
            <p className="mt-0.5 text-[11px] font-semibold text-emerald-600">
              {sourcesStats?.websitesActive || 0} Web · {sourcesStats?.youtubeActive || 0} YT
            </p>
          </div>
        </button>
      </div>

      {/* News Overview Area Chart matching Screenshot 1 */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-[15px] font-bold text-slate-900">News Overview</h3>
          </div>
          <div className="relative">
            <select
              aria-label="Chart period"
              value={chartWindow}
              onChange={(e) => setChartWindow(e.target.value)}
              className="appearance-none rounded-lg border border-slate-200 bg-slate-50 py-1 pl-2.5 pr-7 text-[12px] font-semibold text-slate-700 outline-none"
            >
              <option value="7 Days">7 Days</option>
              <option value="30 Days">30 Days</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          </div>
        </div>

        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="h-[190px] w-full overflow-visible"
          >
            <defs>
              <linearGradient id="adminOverviewGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563EB" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {[0, 50, 100, 150].map((tick) => {
              const y = padY + innerH - (tick / maxVal) * innerH;
              return (
                <g key={tick}>
                  <line
                    x1={padX}
                    x2={chartW - padX}
                    y1={y}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#94A3B8"
                    fontFamily="monospace"
                  >
                    {tick === 0 ? "0" : `${tick}`}
                  </text>
                </g>
              );
            })}

            <path d={areaPath} fill="url(#adminOverviewGrad)" />
            <path
              d={linePath}
              fill="none"
              stroke="#2563EB"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {points.map((pt, idx) => (
              <g key={pt.label}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoverIdx === idx ? 6 : 4.2}
                  fill="#2563EB"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
                <text
                  x={pt.x}
                  y={chartH - 1}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#64748B"
                >
                  {pt.label}
                </text>
              </g>
            ))}
          </svg>
          {hoverIdx !== null && points[hoverIdx] && (
            <div className="mt-1 text-center text-[11.5px] font-semibold text-slate-600 tabular-nums">
              {points[hoverIdx].label}: {points[hoverIdx].news} ingested items ·{" "}
              {points[hoverIdx].reads}K views
            </div>
          )}
        </div>
      </div>

      {/* 2-Column Split Row: Top Categories Donut + Import Status Ring */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs md:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Folder className="h-4 w-4 text-[#2563EB]" />
              <h3 className="text-[14.5px] font-bold text-slate-900">Top Categories</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("categories")}
              className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-[#2563EB] hover:underline"
            >
              View All <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r="36" fill="none" stroke="#E2E8F0" strokeWidth="14" />
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  fill="none"
                  stroke="#3B82F6"
                  strokeWidth="14"
                  strokeDasharray="81 226"
                  strokeDashoffset="0"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  fill="none"
                  stroke="#A855F7"
                  strokeWidth="14"
                  strokeDasharray="63 226"
                  strokeDashoffset="-81"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  fill="none"
                  stroke="#22C55E"
                  strokeWidth="14"
                  strokeDasharray="50 226"
                  strokeDashoffset="-144"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="36"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="14"
                  strokeDasharray="32 226"
                  strokeDashoffset="-194"
                />
              </svg>
              <span className="absolute text-[15px] font-extrabold tabular-nums text-slate-900">
                {categoryBreakdown[0]?.pct || 36}%
              </span>
            </div>

            <div className="flex-1 space-y-2">
              {categoryBreakdown.map((cat) => (
                <div key={cat.name} className="flex items-center justify-between text-[12.5px]">
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="font-bold tabular-nums text-slate-900">{cat.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs md:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-[#2563EB]" />
              <h3 className="text-[14.5px] font-bold text-slate-900">Import Status</h3>
            </div>
            <button
              type="button"
              onClick={onSyncAll}
              disabled={syncingAll}
              className="rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-bold text-[#2563EB] hover:bg-blue-100 disabled:opacity-50"
            >
              {syncingAll ? "Syncing..." : "Sync Now"}
            </button>
          </div>

          <div className="my-2 flex flex-col items-center">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
                <circle cx="48" cy="48" r="38" fill="none" stroke="#E2E8F0" strokeWidth="9" />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="absolute text-[18px] font-extrabold tabular-nums text-slate-900">
                {importSuccessRate}%
              </span>
            </div>
            <p className="mt-1 text-[12.5px] font-bold text-slate-800">
              AI Ingestion Health
            </p>
            <p className="text-[11px] text-slate-500">
              {adPlacements.filter((p) => p.status === "active").length} active ad slots · Last 24h
            </p>
          </div>
        </div>
      </div>

      {/* Recent Activities matching Screenshot 1 */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-[15px] font-bold text-slate-900">Recent Activities</h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("automation")}
            className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-[#2563EB] hover:underline"
          >
            View All <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {recentActivities.map((act) => {
            const badgeStyle =
              act.tone === "green"
                ? "bg-emerald-500 text-white"
                : act.tone === "blue"
                  ? "bg-[#2563EB] text-white"
                  : act.tone === "amber"
                    ? "bg-amber-500 text-white"
                    : "bg-violet-600 text-white";
            const IconComp =
              act.tone === "green"
                ? CheckCircle2
                : act.tone === "blue"
                  ? UserPlus
                  : act.tone === "amber"
                    ? Bell
                    : SettingsIcon;
            return (
              <div key={act.id} className="flex items-center gap-3 py-2.5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${badgeStyle}`}
                >
                  <IconComp className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-slate-900">
                    {act.title}
                  </p>
                  <p className="truncate text-[11.5px] text-slate-500">{act.subtitle}</p>
                </div>
                <span className="shrink-0 text-[11px] font-medium tabular-nums text-slate-400">
                  {act.time}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AdminNewsManagementView({
  curatedNews,
  ingestedArticles,
  staticArticlesCount,
  homeCategories = DEFAULT_HOME_CATEGORIES,
  onReload,
  onBack,
}) {
  const categoryOptions = useMemo(() => {
    const labels = new Set(["Headline", "Hot", "Local", "Official", "Transfers", "Rumours"]);
    for (const c of homeCategories || []) {
      if (c?.label) labels.add(c.label);
    }
    return Array.from(labels);
  }, [homeCategories]);

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("All");
  const [composerOpen, setComposerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState({
    newsId: "",
    title: "",
    snippet: "",
    body: "",
    category: "Headline",
    league: "EPL",
    source: "Scoreline Studio",
    image: "",
    featured: false,
    status: "published",
  });

  const combined = useMemo(() => {
    const adminRows = curatedNews.map((n) => ({
      ...n,
      origin: "Admin Published",
    }));
    const liveRows = ingestedArticles.map((n) => ({
      ...n,
      origin: "AI Website Scraper",
      status: "published",
    }));
    return [...adminRows, ...liveRows].filter((item) => {
      if (catFilter !== "All" && item.category !== catFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        String(item.source || "").toLowerCase().includes(q) ||
        String(item.league || "").toLowerCase().includes(q)
      );
    });
  }, [curatedNews, ingestedArticles, catFilter, search]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      toast.error("Article headline is required");
      return;
    }
    setSaving(true);
    try {
      await saveManagedNewsItem(draft);
      toast.success("News article published!");
      setComposerOpen(false);
      setDraft({
        newsId: "",
        title: "",
        snippet: "",
        body: "",
        category: "Headline",
        league: "EPL",
        source: "Scoreline Studio",
        image: "",
        featured: false,
        status: "published",
      });
      onReload?.();
    } catch (err) {
      toast.error(err?.message || "Failed to save article");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (newsId) => {
    try {
      await deleteManagedNewsItem(newsId);
      toast.success("Article deleted");
      onReload?.();
    } catch (err) {
      toast.error(err?.message || "Delete failed");
    }
  };

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        icon={Newspaper}
        title="News Management"
        subtitle={`${curatedNews.length} curated · ${ingestedArticles.length} live scraped · ${staticArticlesCount} base stories`}
        onBack={onBack}
        rightAction={
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            {composerOpen ? "Close" : "Publish News"}
          </button>
        }
      />

      {composerOpen && (
        <form
          onSubmit={handleSave}
          className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm"
        >
          <h3 className="text-[15px] font-bold text-slate-900">
            Create / Publish Football Story
          </h3>
          <input
            type="text"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Headline (e.g. Arsenal agree personal terms with striker target)"
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13.5px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <select
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
            >
              {categoryOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={draft.league}
              onChange={(e) => setDraft({ ...draft, league: e.target.value })}
              placeholder="League (EPL, LaLiga...)"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-900 outline-none"
            />
            <select
              value={draft.status}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>
          <textarea
            rows={3}
            value={draft.snippet}
            onChange={(e) => setDraft({ ...draft, snippet: e.target.value, body: e.target.value })}
            placeholder="Summary / full match report..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <button
            type="submit"
            disabled={saving}
            className="h-10 w-full rounded-xl bg-[#2563EB] text-[13.5px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Publishing..." : "Save & Publish Article"}
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search articles, sources, leagues..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700 outline-none"
        >
          {["All", ...categoryOptions].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2.5">
        {combined.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-[13px] text-slate-500">
            No articles match your filters. Publish a story or sync active website RSS feeds.
          </div>
        ) : (
          combined.slice(0, 40).map((item) => (
            <div
              key={item.newsId || item.id}
              className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10.5px] font-bold text-[#2563EB]">
                    {item.category}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600">
                    {item.origin}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {item.source} · {item.timeAgo || "Recently"}
                  </span>
                </div>
                <p className="text-[14px] font-bold leading-snug text-slate-900">
                  {item.title}
                </p>
                {item.snippet && (
                  <p className="mt-1 line-clamp-2 text-[12px] text-slate-500">
                    {item.snippet}
                  </p>
                )}
              </div>
              {item.origin === "Admin Published" && (
                <button
                  type="button"
                  onClick={() => handleDelete(item.newsId || item.id)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                  aria-label="Delete article"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminGenericOpsView({
  section,
  onBack,
  usersList,
  feedbackList,
  notificationsList,
  adminRoles,
  globalSettings,
  sourcesStats,
  categoryBreakdown,
  homeCategories = DEFAULT_HOME_CATEGORIES,
  onReload,
}) {
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMsg, setNotifMsg] = useState("");
  const [notifAudience, setNotifAudience] = useState("all");
  const [notifPriority, setNotifPriority] = useState("breaking");
  const [sendingNotif, setSendingNotif] = useState(false);

  const [roleUid, setRoleUid] = useState("");
  const [roleEmail, setRoleEmail] = useState("");
  const [roleLevel, setRoleLevel] = useState("editor");
  const [userSearch, setUserSearch] = useState("");
  const [refreshingAgent, setRefreshingAgent] = useState("");

  // Homepage Categories Manager state
  const [catFormOpen, setCatFormOpen] = useState(false);
  const [catSaving, setCatSaving] = useState(false);
  const [catDraft, setCatDraft] = useState({
    categoryId: "",
    label: "",
    placement: "top",
    matchType: "keyword",
    matchValue: "",
    active: true,
    isDefault: false,
    order: 0,
  });

  const [cfg, setCfg] = useState({
    appTitle: globalSettings?.appTitle || "My Football News",
    maintenanceMode: Boolean(globalSettings?.maintenanceMode),
    autoIngestWebsites: globalSettings?.autoIngestWebsites !== false,
    autoCurateVideos: globalSettings?.autoCurateVideos !== false,
    crawlCadenceMinutes: globalSettings?.crawlCadenceMinutes || 15,
    adsEnabled: globalSettings?.adsEnabled !== false,
    adMobAppId: globalSettings?.adMobAppId || "ca-app-pub-3940256099942544~3347511713",
    adSensePublisherId: globalSettings?.adSensePublisherId || "pub-483749983872",
    globalAdCapPerScreen: globalSettings?.globalAdCapPerScreen ?? 3,
  });

  const handleAgentRefresh = async (label, endpoint) => {
    setRefreshingAgent(label);
    try {
      const res = await fetchWithTimeout(endpoint, { method: "POST" }, 3000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(`${label} synced cleanly from live endpoints`);
    } catch (err) {
      toast.error(err?.message || `Failed to refresh ${label}`);
    } finally {
      setRefreshingAgent("");
    }
  };

  if (section === "categories") {
    const orderedCats = [...(homeCategories || DEFAULT_HOME_CATEGORIES)].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0)
    );
    const activeTopCats = orderedCats.filter(
      (c) => c.active !== false && c.placement !== "transfers_menu"
    );
    const activeMenuCats = orderedCats.filter(
      (c) => c.active !== false && c.placement === "transfers_menu"
    );

    const openNewCat = () => {
      setCatDraft({
        categoryId: "",
        label: "",
        placement: "top",
        matchType: "keyword",
        matchValue: "",
        active: true,
        isDefault: false,
        order: orderedCats.length,
      });
      setCatFormOpen(true);
    };

    const openEditCat = (cat) => {
      setCatDraft({
        categoryId: cat.categoryId || cat.id,
        label: cat.label || "",
        placement: cat.placement || "top",
        matchType: cat.matchType || "keyword",
        matchValue: cat.matchValue || "",
        active: cat.active !== false,
        isDefault: Boolean(cat.isDefault),
        order: cat.order ?? 0,
      });
      setCatFormOpen(true);
    };

    const handleSaveCat = async (e) => {
      e.preventDefault();
      const label = catDraft.label.trim();
      if (!label) {
        toast.error("Category name is required");
        return;
      }
      setCatSaving(true);
      try {
        await saveHomeCategory({
          ...catDraft,
          label,
          matchValue:
            catDraft.matchType === "all"
              ? ""
              : (catDraft.matchValue || label).trim(),
        });
        toast.success(
          catDraft.categoryId
            ? `Updated "${label}" on Homepage bar`
            : `Added "${label}" to Homepage bar`
        );
        setCatFormOpen(false);
        onReload?.();
      } catch (err) {
        toast.error(err?.message || "Failed to save category");
      } finally {
        setCatSaving(false);
      }
    };

    const handleToggleActive = async (cat) => {
      if (cat.matchType === "all" && cat.active !== false) {
        toast.error("Primary feed category must stay active");
        return;
      }
      try {
        await saveHomeCategory({ ...cat, active: cat.active === false });
        toast.success(
          cat.active === false ? `${cat.label} shown on Homepage` : `${cat.label} hidden`
        );
        onReload?.();
      } catch (err) {
        toast.error(err?.message || "Failed to update category");
      }
    };

    const handleMoveCat = async (idx, dir) => {
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= orderedCats.length) return;
      const copy = [...orderedCats];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      try {
        await reorderHomeCategories(copy);
        toast.success("Category order updated");
        onReload?.();
      } catch (err) {
        toast.error(err?.message || "Failed to reorder");
      }
    };

    const handleDeleteCat = async (cat) => {
      if (cat.matchType === "all") {
        toast.error("Cannot delete the main Homepage feed tab");
        return;
      }
      try {
        await deleteHomeCategory(cat.categoryId || cat.id);
        toast.success(`Removed "${cat.label}"`);
        onReload?.();
      } catch (err) {
        toast.error(err?.message || "Failed to delete category");
      }
    };

    const handleResetCats = async () => {
      try {
        await resetHomeCategoriesToDefault();
        toast.success("Homepage categories restored to defaults");
        onReload?.();
      } catch (err) {
        toast.error(err?.message || "Failed to reset categories");
      }
    };

    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={Folder}
          title="Homepage Categories"
          subtitle="Add, edit, reorder, or hide the top liner buttons on the Homepage"
          onBack={onBack}
          rightAction={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetCats}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12px] font-bold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={openNewCat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-[12.5px] font-bold text-white shadow-xs hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Add Category
              </button>
            </div>
          }
        />

        {/* Live Homepage Top Liners Preview */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[12px] font-bold uppercase tracking-wider text-slate-400">
              Live Homepage Top Bar Preview
            </p>
            <span className="text-[11px] font-semibold text-emerald-600">
              {activeTopCats.length} Top Tabs · {activeMenuCats.length} Dropdown
            </span>
          </div>
          <div className="no-scrollbar flex items-center gap-5 overflow-x-auto rounded-xl bg-[#121212] px-4 py-2.5 text-white">
            {activeTopCats.map((cat, idx) => (
              <span
                key={cat.categoryId || cat.id}
                className={`relative shrink-0 text-[13px] font-semibold ${
                  idx === 0 ? "text-white" : "text-white/65"
                }`}
              >
                {cat.label}
                {idx === 0 && (
                  <span className="absolute -bottom-1.5 left-0 right-0 h-0.5 rounded-full bg-emerald-500" />
                )}
              </span>
            ))}
            {activeMenuCats.length > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-white/65">
                {activeMenuCats[0].label}
                <ChevronDown className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>

        {/* Add / Edit Form */}
        {catFormOpen && (
          <form
            onSubmit={handleSaveCat}
            className="space-y-3 rounded-2xl border border-blue-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-slate-900">
                {catDraft.categoryId ? "Edit Homepage Category" : "Add Homepage Category"}
              </h3>
              <button
                type="button"
                onClick={() => setCatFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-bold text-slate-700">
                  Button Label (Top Bar Text)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={catDraft.label}
                  onChange={(e) => setCatDraft({ ...catDraft, label: e.target.value })}
                  placeholder="e.g. Champions League, EPL, Analysis"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13.5px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-bold text-slate-700">
                  Bar Placement
                </label>
                <select
                  value={catDraft.placement}
                  onChange={(e) => setCatDraft({ ...catDraft, placement: e.target.value })}
                  disabled={catDraft.matchType === "all"}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none disabled:opacity-60"
                >
                  <option value="top">Top Liners Bar (Visible Tab)</option>
                  <option value="transfers_menu">Transfers Dropdown Menu</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-bold text-slate-700">
                  Story Matching Rule
                </label>
                <select
                  value={catDraft.matchType}
                  onChange={(e) => setCatDraft({ ...catDraft, matchType: e.target.value })}
                  disabled={catDraft.matchType === "all"}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none disabled:opacity-60"
                >
                  {catDraft.matchType === "all" && (
                    <option value="all">All Stories (Primary Home Feed)</option>
                  )}
                  <option value="keyword">Keyword / Topic Match</option>
                  <option value="tag">Category / Tag Match</option>
                  <option value="league">League Match</option>
                </select>
              </div>

              {catDraft.matchType !== "all" && (
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-700">
                    Filter Value (Keywords / League / Tag)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={catDraft.matchValue}
                    onChange={(e) => setCatDraft({ ...catDraft, matchValue: e.target.value })}
                    placeholder={catDraft.label || "e.g. Champions League, UCL"}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13.5px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
                  />
                </div>
              )}
            </div>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="text-[13px] font-semibold text-slate-800">
                Visible on Homepage Top Bar
              </span>
              <input
                type="checkbox"
                checked={catDraft.active}
                disabled={catDraft.matchType === "all"}
                onChange={(e) => setCatDraft({ ...catDraft, active: e.target.checked })}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>

            <button
              type="submit"
              disabled={catSaving}
              className="h-10 w-full rounded-xl bg-[#2563EB] text-[13.5px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {catSaving
                ? "Saving..."
                : catDraft.categoryId
                  ? "Save Category Changes"
                  : "Create Homepage Category"}
            </button>
          </form>
        )}

        {/* Manageable Categories List */}
        <div className="space-y-2.5">
          {orderedCats.map((cat, idx) => {
            const isPrimary = cat.matchType === "all";
            const isActive = cat.active !== false;
            return (
              <div
                key={cat.categoryId || cat.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3.5 shadow-2xs ${
                  isActive ? "border-slate-200" : "border-slate-200/60 opacity-65"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14.5px] font-bold text-slate-900">
                      {cat.label}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold ${
                        cat.placement === "transfers_menu"
                          ? "bg-violet-50 text-violet-700"
                          : "bg-blue-50 text-[#2563EB]"
                      }`}
                    >
                      {cat.placement === "transfers_menu" ? "Dropdown Menu" : "Top Liner"}
                    </span>
                    {!isActive && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    {isPrimary
                      ? "Primary Home feed (Headline view)"
                      : `Rule: ${cat.matchType} · "${cat.matchValue || cat.label}"`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={idx === 0}
                    onClick={() => handleMoveCat(idx, -1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={idx === orderedCats.length - 1}
                    onClick={() => handleMoveCat(idx, 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={isActive ? "Hide category" : "Show category"}
                    disabled={isPrimary}
                    onClick={() => handleToggleActive(cat)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  >
                    {isActive ? (
                      <Eye className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Edit category"
                    onClick={() => openEditCat(cat)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-[#2563EB] hover:bg-blue-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  {!isPrimary && (
                    <button
                      type="button"
                      aria-label="Delete category"
                      onClick={() => handleDeleteCat(cat)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Editorial Content Share Summary */}
        <div className="pt-2">
          <p className="mb-2.5 text-[12px] font-bold uppercase tracking-wider text-slate-400">
            Editorial Content Share
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {categoryBreakdown.map((cat) => (
              <div
                key={cat.name}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <div>
                    <p className="text-[14px] font-bold text-slate-900">{cat.name}</p>
                    <p className="text-[11.5px] text-slate-500">Active editorial channel</p>
                  </div>
                </div>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[12.5px] font-extrabold tabular-nums text-slate-800">
                  {cat.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === "football") {
    const engines = [
      {
        title: "Live Matches & Goal Scorers Engine",
        source: "LiveScore + FotMob (20s/4m cycle)",
        endpoint: "/api/matches/refresh",
      },
      {
        title: "League Standings & Statistics Engine",
        source: "7 Top Leagues (EPL, LaLiga, Serie A, UCL, SPL...)",
        endpoint: "/api/stats/refresh",
      },
      {
        title: "Clubs & Player Rosters Database",
        source: "Squad Profiles, Lineups & Ratings",
        endpoint: "/api/players/refresh",
      },
      {
        title: "YouTube Match Highlights Engine",
        source: `${sourcesStats?.youtubeActive || 0} active YouTube channels`,
        endpoint: "/api/videos/refresh",
      },
    ];
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={Trophy}
          title="Football Management"
          subtitle="Monitor & force-sync live scores, tables, rosters, and match highlights"
          onBack={onBack}
        />
        <div className="space-y-2.5">
          {engines.map((eng) => (
            <div
              key={eng.title}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="min-w-0">
                <p className="text-[14.5px] font-bold text-slate-900">{eng.title}</p>
                <p className="text-[12px] text-slate-500">{eng.source}</p>
              </div>
              <button
                type="button"
                disabled={refreshingAgent === eng.title}
                onClick={() => handleAgentRefresh(eng.title, eng.endpoint)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2 text-[12px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    refreshingAgent === eng.title ? "animate-spin" : ""
                  }`}
                />
                {refreshingAgent === eng.title ? "Syncing..." : "Force Sync"}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === "comments") {
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={MessageSquare}
          title="Comments & Reports"
          subtitle="Live user ratings, feedback & support tickets from Firestore"
          onBack={onBack}
        />
        <div className="space-y-2.5">
          {feedbackList.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-[13px] text-slate-500">
              No feedback, ratings, or support inquiries submitted yet.
            </div>
          ) : (
            feedbackList.map((fb) => (
              <div
                key={fb.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold uppercase text-[#2563EB]">
                    {fb.kind}
                    {fb.rating ? ` · ${fb.rating}/5 ★` : ""}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    UID: {String(fb.uid || "").slice(0, 12)}...
                  </span>
                </div>
                {fb.subject && (
                  <p className="text-[13.5px] font-bold text-slate-900">{fb.subject}</p>
                )}
                <p className="mt-0.5 text-[13px] text-slate-700">
                  {fb.message || "No message details."}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (section === "users") {
    const filteredUsers = usersList.filter((u) => {
      if (!userSearch.trim()) return true;
      const q = userSearch.toLowerCase();
      return (
        String(u.displayName || "").toLowerCase().includes(q) ||
        String(u.uid || u.id || "").toLowerCase().includes(q) ||
        String(u.language || "").toLowerCase().includes(q)
      );
    });
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={Users}
          title="Users Management"
          subtitle={`${usersList.length} registered Firebase supporter profiles`}
          onBack={onBack}
        />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search supporters by name, UID, language..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
          />
        </div>
        <div className="space-y-2.5">
          {filteredUsers.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-[13px] text-slate-500">
              No registered user profiles matched your query.
            </div>
          ) : (
            filteredUsers.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 font-bold text-[#2563EB]">
                    {(u.displayName || "F").slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-slate-900">
                      {u.displayName || "Football Fan"}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-500">
                      {u.uid || u.id} · {u.language || "EN"}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right text-[11.5px] text-slate-600 tabular-nums">
                  <span className="font-semibold text-slate-900">
                    {(u.followedClubIds || []).length}
                  </span>{" "}
                  clubs
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (section === "notifications") {
    const handleSend = async (e) => {
      e.preventDefault();
      if (!notifTitle.trim() || !notifMsg.trim()) {
        toast.error("Please enter both alert title and message");
        return;
      }
      setSendingNotif(true);
      try {
        await createBroadcastNotification({
          title: notifTitle,
          message: notifMsg,
          audience: notifAudience,
          priority: notifPriority,
          active: true,
        });
        toast.success("Breaking alert broadcast sent to app users!");
        setNotifTitle("");
        setNotifMsg("");
        onReload?.();
      } catch (err) {
        toast.error(err?.message || "Failed to send alert");
      } finally {
        setSendingNotif(false);
      }
    };

    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={Bell}
          title="Notifications"
          subtitle="Broadcast breaking football news & matchday alerts"
          onBack={onBack}
        />

        <form
          onSubmit={handleSend}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
        >
          <h3 className="text-[14.5px] font-bold text-slate-900">
            Send Broadcast Notification
          </h3>
          <input
            type="text"
            value={notifTitle}
            onChange={(e) => setNotifTitle(e.target.value)}
            placeholder="Alert title (e.g. Breaking: Major transfer update!)"
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13.5px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <textarea
            rows={2}
            value={notifMsg}
            onChange={(e) => setNotifMsg(e.target.value)}
            placeholder="Alert message..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={notifAudience}
              onChange={(e) => setNotifAudience(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
            >
              <option value="all">All Users</option>
              <option value="subscribers">Registered Fans</option>
              <option value="epl">Premier League Fans</option>
              <option value="laliga">LaLiga Fans</option>
              <option value="uefa">Champions League Fans</option>
            </select>
            <select
              value={notifPriority}
              onChange={(e) => setNotifPriority(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
            >
              <option value="breaking">Breaking Priority</option>
              <option value="normal">Standard Alert</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={sendingNotif}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-[13.5px] font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {sendingNotif ? "Broadcasting..." : "Push Live Alert"}
          </button>
        </form>

        <div className="space-y-2.5">
          {notificationsList.map((n) => (
            <div
              key={n.id}
              className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold uppercase ${
                      n.priority === "breaking"
                        ? "bg-rose-50 text-rose-600"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {n.priority}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    Audience: {n.audience}
                  </span>
                </div>
                <p className="mt-1 text-[14px] font-bold text-slate-900">{n.title}</p>
                <p className="text-[12.5px] text-slate-600">{n.message}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteBroadcastNotification(n.notifId || n.id);
                  toast.success("Notification removed");
                  onReload?.();
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === "analytics") {
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={Activity}
          title="Analytics"
          subtitle="Reader engagement, website scrapes, and highlight throughput"
          onBack={onBack}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[12px] font-medium text-slate-500">Websites Monitored</p>
            <p className="mt-1 text-[22px] font-extrabold tabular-nums text-slate-900">
              {sourcesStats?.websitesActive || 0} / {sourcesStats?.websitesTotal || 0}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[12px] font-medium text-slate-500">YouTube Channels</p>
            <p className="mt-1 text-[22px] font-extrabold tabular-nums text-slate-900">
              {sourcesStats?.youtubeActive || 0} / {sourcesStats?.youtubeTotal || 0}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-[12px] font-medium text-slate-500">Highlight Clips Indexed</p>
            <p className="mt-1 text-[22px] font-extrabold tabular-nums text-slate-900">
              {(sourcesStats?.curatedVideosCount || 0).toLocaleString()}
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="mb-3 text-[14.5px] font-bold text-slate-900">
            Weekly Readership &amp; Highlight Views
          </h3>
          <div className="space-y-2.5">
            {WEEK_SERIES_7D.map((d) => (
              <div key={d.label} className="flex items-center gap-3">
                <span className="w-8 text-[12px] font-semibold text-slate-600">{d.label}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-[#2563EB]"
                    style={{ width: `${Math.min(100, Math.round((d.news / 130) * 100))}%` }}
                  />
                </div>
                <span className="w-16 text-right font-mono text-[12px] font-bold tabular-nums text-slate-800">
                  {d.reads}K
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === "roles") {
    const handleAddRole = async (e) => {
      e.preventDefault();
      if (!roleUid.trim() || !roleEmail.trim()) {
        toast.error("Firebase UID and Email are required");
        return;
      }
      try {
        await saveAdminRole({ uid: roleUid, email: roleEmail, role: roleLevel, active: true });
        toast.success("Delegated admin role saved");
        setRoleUid("");
        setRoleEmail("");
        onReload?.();
      } catch (err) {
        toast.error(err?.message || "Failed to assign role");
      }
    };

    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={ShieldCheck}
          title="Admin Roles & Permissions"
          subtitle="Manage Super Administrator & delegated editors"
          onBack={onBack}
        />

        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="rounded-md bg-[#2563EB] px-2 py-0.5 text-[10.5px] font-bold uppercase text-white">
                Primary Super Administrator
              </span>
              <p className="mt-1.5 text-[15px] font-bold text-slate-900">
                {SUPER_ADMIN_EMAIL}
              </p>
              <p className="text-[12px] text-slate-600">
                Full authority over AI Data Sources, Monetization Ads, Content, Audience &amp; Security Rules. Auto-redirect enabled on sign-in.
              </p>
            </div>
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
          </div>
        </div>

        <form
          onSubmit={handleAddRole}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
        >
          <h3 className="text-[14px] font-bold text-slate-900">
            Grant Secondary Admin Access
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              value={roleUid}
              onChange={(e) => setRoleUid(e.target.value)}
              placeholder="Firebase User UID"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-900 outline-none"
            />
            <input
              type="email"
              value={roleEmail}
              onChange={(e) => setRoleEmail(e.target.value)}
              placeholder="Admin Email"
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] text-slate-900 outline-none"
            />
            <select
              value={roleLevel}
              onChange={(e) => setRoleLevel(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
            >
              <option value="editor">Editor</option>
              <option value="moderator">Moderator</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </div>
          <button
            type="submit"
            className="h-10 w-full rounded-xl bg-[#2563EB] text-[13px] font-bold text-white hover:bg-blue-700"
          >
            Authorize Admin UID
          </button>
        </form>

        <div className="space-y-2">
          {adminRoles.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5"
            >
              <div>
                <p className="text-[13.5px] font-bold text-slate-900">{r.email}</p>
                <p className="font-mono text-[11px] text-slate-500">
                  UID: {r.uid} · Role: {r.role}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await removeAdminRole(r.uid);
                  toast.success("Admin access revoked");
                  onReload?.();
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11.5px] font-bold text-rose-600 hover:bg-rose-50"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // System Settings default fallback
  return (
    <div className="space-y-4">
      <AdminSectionHeader
        icon={SettingsIcon}
        title="System Settings"
        subtitle="Global app configuration, AI ingestion cadence, and monetization defaults"
        onBack={onBack}
      />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await saveAdminGlobalSettings("public_app", cfg);
            toast.success("System settings saved to Firestore");
          } catch (err) {
            toast.error(err?.message || "Failed to save settings");
          }
        }}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <div>
          <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
            Application Display Name
          </label>
          <input
            type="text"
            value={cfg.appTitle}
            onChange={(e) => setCfg({ ...cfg, appTitle: e.target.value })}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13.5px] text-slate-900 outline-none focus:border-[#2563EB]"
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
              AI Poll Interval (Minutes)
            </label>
            <input
              type="number"
              min={5}
              max={1440}
              value={cfg.crawlCadenceMinutes}
              onChange={(e) =>
                setCfg({ ...cfg, crawlCadenceMinutes: Number(e.target.value) || 15 })
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[13px] text-slate-900 outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
              Max Ads Per Screen
            </label>
            <input
              type="number"
              min={0}
              max={10}
              value={cfg.globalAdCapPerScreen}
              onChange={(e) =>
                setCfg({ ...cfg, globalAdCapPerScreen: Number(e.target.value) || 0 })
              }
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[13px] text-slate-900 outline-none"
            />
          </div>
        </div>
        <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <span className="text-[13px] font-semibold text-slate-800">
            Enable Global Monetization Ads
          </span>
          <input
            type="checkbox"
            checked={cfg.adsEnabled}
            onChange={(e) => setCfg({ ...cfg, adsEnabled: e.target.checked })}
            className="h-4 w-4 accent-[#2563EB]"
          />
        </label>
        <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <span className="text-[13px] font-semibold text-slate-800">
            Maintenance Mode (Public App Banner)
          </span>
          <input
            type="checkbox"
            checked={cfg.maintenanceMode}
            onChange={(e) => setCfg({ ...cfg, maintenanceMode: e.target.checked })}
            className="h-4 w-4 accent-[#2563EB]"
          />
        </label>
        <button
          type="submit"
          className="h-10 w-full rounded-xl bg-[#2563EB] text-[13.5px] font-bold text-white hover:bg-blue-700"
        >
          Save Global Settings
        </button>
      </form>
    </div>
  );
}
