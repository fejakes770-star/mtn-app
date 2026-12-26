import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Globe,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Rss,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createAdminSource,
  deleteAdminSource,
  triggerAdminSourceSync,
  updateAdminAutomationConfig,
  updateAdminSource,
} from "@/src/data/adminStore";
import { AdminSectionHeader } from "@/src/components/football/admin/AdminDashboardView";

const LEAGUE_OPTIONS = [
  "All Leagues",
  "EPL",
  "UEFA",
  "LaLiga",
  "Serie A",
  "Bundesliga",
  "Ligue 1",
  "MLS",
  "SPL",
];

const NEWS_CATEGORIES = [
  "Headline",
  "Transfers",
  "Hot",
  "Official",
  "Rumours",
  "Local",
  "Matches & Live Scores",
  "Stats & Player Data",
  "Highlights",
];

export default function AdminSourcesView({
  mode = "sources", // "sources" | "automation"
  snapshot,
  onSnapshotUpdate,
  onBack,
}) {
  const sources = snapshot?.sources || [];
  const stats = snapshot?.stats || {
    total: 0,
    active: 0,
    websitesTotal: 0,
    websitesActive: 0,
    youtubeTotal: 0,
    youtubeActive: 0,
    ingestedArticlesCount: 0,
    curatedVideosCount: 0,
  };
  const automation = snapshot?.automation || {
    autoIngestWebsites: true,
    autoCurateVideos: true,
    crawlCadenceMinutes: 15,
    maxArticlesPerSource: 12,
    deduplicateStories: true,
    aiCategorizeNews: true,
  };
  const runs = snapshot?.runs || [];

  const [kindTab, setKindTab] = useState("all"); // "all" | "website" | "youtube"
  const [leagueFilter, setLeagueFilter] = useState("All Leagues");
  const [search, setSearch] = useState("");
  const [syncingId, setSyncingId] = useState("");
  const [syncingScope, setSyncingScope] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    kind: "website",
    name: "",
    url: "",
    league: "EPL",
    category: "Headline",
    priority: 1,
    pollIntervalMinutes: 15,
    active: true,
    aiCurate: true,
    notes: "",
  });

  const filteredSources = useMemo(() => {
    return sources.filter((src) => {
      if (kindTab !== "all" && src.kind !== kindTab) return false;
      if (leagueFilter !== "All Leagues" && src.league !== leagueFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        String(src.name || "").toLowerCase().includes(q) ||
        String(src.url || "").toLowerCase().includes(q) ||
        String(src.league || "").toLowerCase().includes(q) ||
        String(src.category || "").toLowerCase().includes(q)
      );
    });
  }, [sources, kindTab, leagueFilter, search]);

  const openAddModal = (defaultKind = "website") => {
    setEditingId(null);
    setForm({
      kind: defaultKind,
      name: "",
      url: "",
      league: defaultKind === "youtube" ? "EPL" : "All Leagues",
      category: defaultKind === "youtube" ? "Highlights" : "Headline",
      priority: 1,
      pollIntervalMinutes: defaultKind === "youtube" ? 10 : 15,
      active: true,
      aiCurate: true,
      notes: "",
    });
    setModalOpen(true);
  };

  const openEditModal = (src) => {
    setEditingId(src.id);
    setForm({
      kind: src.kind,
      name: src.name,
      url: src.url,
      league: src.league || "EPL",
      category: src.category || "Headline",
      priority: src.priority || 2,
      pollIntervalMinutes: src.pollIntervalMinutes || 15,
      active: src.active !== false,
      aiCurate: src.aiCurate !== false,
      notes: src.notes || "",
    });
    setModalOpen(true);
  };

  const handleSaveSource = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.url.trim()) {
      toast.error("Please enter both a source name and public URL");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const res = await updateAdminSource(editingId, form);
        onSnapshotUpdate?.(res.snapshot);
        toast.success(`Updated "${form.name}"`);
      } else {
        const res = await createAdminSource(form);
        onSnapshotUpdate?.(res.snapshot);
        toast.success(`Added "${form.name}" to AI Agent sources`);
      }
      setModalOpen(false);
    } catch (err) {
      toast.error(err?.message || "Failed to save data source");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (src) => {
    try {
      const res = await updateAdminSource(src.id, { active: !src.active });
      onSnapshotUpdate?.(res.snapshot);
      toast.success(`${src.name} ${!src.active ? "activated" : "paused"}`);
    } catch (err) {
      toast.error(err?.message || "Failed to update source status");
    }
  };

  const handleDelete = async (src) => {
    try {
      const res = await deleteAdminSource(src.id);
      onSnapshotUpdate?.(res.snapshot);
      toast.success(`Removed "${src.name}"`);
    } catch (err) {
      toast.error(err?.message || "Delete failed");
    }
  };

  const handleSyncSingle = async (src) => {
    setSyncingId(src.id);
    try {
      const res = await triggerAdminSourceSync({ sourceId: src.id });
      onSnapshotUpdate?.(res.snapshot);
      toast.success(res.run?.summary || `Synced ${src.name}`);
    } catch (err) {
      toast.error(err?.message || "Source sync failed");
    } finally {
      setSyncingId("");
    }
  };

  const handleSyncScope = async (scope) => {
    setSyncingScope(scope);
    try {
      const res = await triggerAdminSourceSync({ scope });
      onSnapshotUpdate?.(res.snapshot);
      toast.success(res.run?.summary || "AI Agent sync completed!");
    } catch (err) {
      toast.error(err?.message || "Sync failed");
    } finally {
      setSyncingScope("");
    }
  };

  if (mode === "automation") {
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={RefreshCw}
          title="News & AI Agent Automation"
          subtitle="Control automatic website RSS crawling and Gemini YouTube highlight curation"
          onBack={onBack}
          rightAction={
            <button
              type="button"
              disabled={Boolean(syncingScope)}
              onClick={() => handleSyncScope("all")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${syncingScope === "all" ? "animate-spin" : ""}`}
              />
              {syncingScope === "all" ? "Running AI Cycle..." : "Run AI Cycle Now"}
            </button>
          }
        />

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#2563EB]" />
              <h3 className="text-[14.5px] font-bold text-slate-900">
                Autonomous Agent Rules
              </h3>
            </div>

            {[
              {
                key: "autoIngestWebsites",
                label: "Auto-Crawl Active News & Stats Websites",
                desc: "Polls BBC Sport, Sky Sports, ESPN, Guardian & custom RSS feeds.",
              },
              {
                key: "autoCurateVideos",
                label: "Gemini AI YouTube Highlight Filtering",
                desc: "Scores highlight relevance & filters out pressers/training clips.",
              },
              {
                key: "deduplicateStories",
                label: "Deduplicate Overlapping Headlines",
                desc: "Prevents duplicate stories across multi-site feeds.",
              },
              {
                key: "aiCategorizeNews",
                label: "Smart Tagging (Transfers / Official / Hot)",
                desc: "Automatically routes scraped articles into app news tabs.",
              },
            ].map((toggleItem) => {
              const checked = Boolean(automation[toggleItem.key]);
              return (
                <div
                  key={toggleItem.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-slate-900">
                      {toggleItem.label}
                    </p>
                    <p className="text-[11.5px] text-slate-500">{toggleItem.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={async () => {
                      try {
                        const res = await updateAdminAutomationConfig({
                          [toggleItem.key]: !checked,
                        });
                        onSnapshotUpdate?.(res.snapshot);
                        toast.success("Automation rule updated");
                      } catch (err) {
                        toast.error(err?.message || "Update failed");
                      }
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                      checked ? "bg-[#2563EB]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        checked ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              );
            })}

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-slate-600">
                  Crawl Interval (min)
                </label>
                <select
                  value={automation.crawlCadenceMinutes || 15}
                  onChange={async (e) => {
                    const res = await updateAdminAutomationConfig({
                      crawlCadenceMinutes: Number(e.target.value),
                    });
                    onSnapshotUpdate?.(res.snapshot);
                    toast.success("Crawl interval saved");
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-[13px] font-semibold text-slate-800 outline-none"
                >
                  {[5, 10, 15, 30, 60].map((m) => (
                    <option key={m} value={m}>
                      Every {m} min
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] font-bold text-slate-600">
                  Max Stories / Website
                </label>
                <select
                  value={automation.maxArticlesPerSource || 12}
                  onChange={async (e) => {
                    const res = await updateAdminAutomationConfig({
                      maxArticlesPerSource: Number(e.target.value),
                    });
                    onSnapshotUpdate?.(res.snapshot);
                    toast.success("Batch limit updated");
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-[13px] font-semibold text-slate-800 outline-none"
                >
                  {[6, 12, 18, 25].map((n) => (
                    <option key={n} value={n}>
                      Up to {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Automation Run Logs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-[14.5px] font-bold text-slate-900">
                  Recent AI Sync Runs
                </h3>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={Boolean(syncingScope)}
                  onClick={() => handleSyncScope("website")}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11.5px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Sync Websites
                </button>
                <button
                  type="button"
                  disabled={Boolean(syncingScope)}
                  onClick={() => handleSyncScope("youtube")}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11.5px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Sync YouTube
                </button>
              </div>
            </div>

            <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {runs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-[12.5px] text-slate-500">
                  No manual runs logged yet. Tap &quot;Run AI Cycle Now&quot; to test active websites &amp; YouTube channels.
                </div>
              ) : (
                runs.map((run) => (
                  <div
                    key={run.id}
                    className="flex items-start justify-between gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            run.status === "success"
                              ? "bg-emerald-500"
                              : run.status === "partial"
                                ? "bg-amber-500"
                                : "bg-rose-500"
                          }`}
                        />
                        <span className="text-[12px] font-bold uppercase text-slate-700">
                          {run.scope} · {run.trigger}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12.5px] font-medium text-slate-900">
                        {run.summary}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
                      {run.createdAt ? new Date(run.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Main Websites + YouTube Data Sources Manager (matching Screenshot 3 header + KPI strip + list + sheet)
  return (
    <div className="space-y-4">
      <AdminSectionHeader
        icon={Rss}
        title="News & AI Data Sources"
        subtitle="Manage every Website & YouTube Channel the AI Agent fetches from"
        onBack={onBack}
        rightAction={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={Boolean(syncingScope)}
              onClick={() => handleSyncScope("all")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12.5px] font-bold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingScope === "all" ? "animate-spin" : ""}`}
              />
              Sync Agent
            </button>
            <button
              type="button"
              onClick={() => openAddModal(kindTab === "youtube" ? "youtube" : "website")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Source
            </button>
          </div>
        }
      />

      {/* 4-column Summary Metric Bar matching Screenshot 3 */}
      <div className="grid grid-cols-2 divide-x divide-slate-100 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs sm:grid-cols-4">
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-[#2563EB]">
            <Rss className="h-3.5 w-3.5" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            {stats.total}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Total Sources</p>
        </div>
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <Globe className="h-3.5 w-3.5" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            {stats.websitesActive}
            <span className="text-[12px] font-semibold text-slate-400">
              /{stats.websitesTotal}
            </span>
          </p>
          <p className="text-[11px] font-medium text-slate-500">Websites</p>
        </div>
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <Play className="h-3.5 w-3.5 fill-current" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            {stats.youtubeActive}
            <span className="text-[12px] font-semibold text-slate-400">
              /{stats.youtubeTotal}
            </span>
          </p>
          <p className="text-[11px] font-medium text-slate-500">YouTube Channels</p>
        </div>
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-3.5 w-3.5" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            {stats.ingestedArticlesCount + stats.curatedVideosCount}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Indexed Items</p>
        </div>
      </div>

      {/* Type Segmented Control + Search + League Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {[
            { id: "all", label: `All (${stats.total})` },
            { id: "website", label: `Websites (${stats.websitesTotal})` },
            { id: "youtube", label: `YouTube (${stats.youtubeTotal})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setKindTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-[12px] font-bold transition-colors ${
                kindTab === t.id
                  ? "bg-[#2563EB] text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search websites, YouTube @handles, leagues..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
          />
        </div>

        <select
          value={leagueFilter}
          onChange={(e) => setLeagueFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-[12.5px] font-semibold text-slate-700 outline-none"
        >
          {LEAGUE_OPTIONS.map((lg) => (
            <option key={lg} value={lg}>
              {lg}
            </option>
          ))}
        </select>
      </div>

      {/* Sources List Cards */}
      <div className="space-y-2.5">
        {filteredSources.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-[14px] font-bold text-slate-900">No sources matched</p>
            <p className="mt-1 text-[12.5px] text-slate-500">
              Add a Website URL or YouTube Channel to expand what the AI Agent fetches.
            </p>
            <button
              type="button"
              onClick={() => openAddModal("website")}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-[12.5px] font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Add First Source
            </button>
          </div>
        ) : (
          filteredSources.slice(0, 60).map((src) => {
            const isYt = src.kind === "youtube";
            return (
              <div
                key={src.id}
                className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      isYt
                        ? "bg-rose-50 text-rose-600"
                        : "bg-blue-50 text-[#2563EB]"
                    }`}
                  >
                    {isYt ? (
                      <Play className="h-5 w-5 fill-current" />
                    ) : (
                      <Globe className="h-5 w-5" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[14.5px] font-bold text-slate-900">
                        {src.name}
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            src.active ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        <span className={src.active ? "text-emerald-600" : "text-slate-500"}>
                          {src.active ? "Active" : "Paused"}
                        </span>
                      </span>
                    </div>

                    <p className="truncate font-mono text-[11.5px] text-slate-500">
                      {src.url}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {isYt ? "YouTube" : "Website"} · {src.league}
                      </span>
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                        {src.category}
                      </span>
                      <span className="text-[11px] tabular-nums text-slate-400">
                        P{src.priority} · Every {src.pollIntervalMinutes}m
                        {src.itemsFetched > 0 ? ` · ${src.itemsFetched} fetched` : ""}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Controls */}
                <div className="flex shrink-0 items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={syncingId === src.id || !src.active}
                    onClick={() => handleSyncSingle(src)}
                    title="Sync this source now"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11.5px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        syncingId === src.id ? "animate-spin text-[#2563EB]" : ""
                      }`}
                    />
                    Sync
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={src.active}
                    onClick={() => handleToggleActive(src)}
                    title={src.active ? "Pause AI fetching" : "Resume AI fetching"}
                    className={`relative inline-flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${
                      src.active ? "bg-[#2563EB]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full bg-white shadow-2xs transition-transform ${
                        src.active ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditModal(src)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    aria-label="Edit source"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(src)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                    aria-label="Delete source"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Data Source Sheet matching Screenshot 3 Modal Aesthetic */}
      {modalOpen && (
        <div
          data-admin-panel="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
        >
          <div className="w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[18px] font-bold text-slate-900">
                {editingId ? "Edit AI Data Source" : "Add Website or YouTube Source"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSource} className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-bold text-slate-700">
                  Source Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "website", label: "Website (News / RSS / API)", icon: Globe },
                    { id: "youtube", label: "YouTube Channel", icon: Play },
                  ].map((opt) => {
                    const IconC = opt.icon;
                    const selected = form.kind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            kind: opt.id,
                            category: opt.id === "youtube" ? "Highlights" : "Headline",
                          })
                        }
                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[12.5px] font-bold transition-colors ${
                          selected
                            ? "border-[#2563EB] bg-[#2563EB] text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <IconC className="h-4 w-4" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
                  Source Name
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={
                    form.kind === "youtube"
                      ? "e.g. Fabrizio Romano or Official UEFA"
                      : "e.g. BBC Sport Football or Fabrizio News RSS"
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13.5px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
                  {form.kind === "youtube" ? "YouTube Channel URL" : "Website / RSS Feed URL"}
                </label>
                <input
                  type="url"
                  value={form.url}
                  onChange={(e) => setForm({ ...form, url: e.target.value })}
                  placeholder={
                    form.kind === "youtube"
                      ? "https://www.youtube.com/@premierleague"
                      : "https://feeds.bbci.co.uk/sport/football/rss.xml"
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[12.5px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
                    League Scope
                  </label>
                  <select
                    value={form.league}
                    onChange={(e) => setForm({ ...form, league: e.target.value })}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
                  >
                    {LEAGUE_OPTIONS.map((lg) => (
                      <option key={lg} value={lg}>
                        {lg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
                    Content Category
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
                  >
                    {NEWS_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
                    Agent Priority
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-800 outline-none"
                  >
                    <option value={1}>Priority 1 (Always Hot)</option>
                    <option value={2}>Priority 2 (Standard)</option>
                    <option value={3}>Priority 3 (Rolling)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
                    Poll Interval (Min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={form.pollIntervalMinutes}
                    onChange={(e) =>
                      setForm({ ...form, pollIntervalMinutes: Number(e.target.value) || 15 })
                    }
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[13px] text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <span className="text-[13px] font-bold text-slate-800">
                  Active for AI Agent Ingestion
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.active}
                  onClick={() => setForm({ ...form, active: !form.active })}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${
                    form.active ? "bg-[#2563EB]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white shadow-2xs transition-transform ${
                      form.active ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-[14px] font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {saving
                  ? "Saving Source..."
                  : editingId
                    ? "Save Source Changes"
                    : "Add Data Source"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
