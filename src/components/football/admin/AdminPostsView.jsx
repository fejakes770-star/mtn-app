import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  FileText,
  ImageOff,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchWebsiteArticles,
  getAllCachedWebsiteArticles,
  getDeletedArticleIds,
  pruneDeletedArticleIds,
} from "@/src/data/mfnWebsiteApi";
import {
  clearAutoBlockedPosts,
  getPostBlockReason,
  hidePostById,
  isMfeatures24Article,
  restoreAllHiddenPosts,
  restorePostById,
  savePostSettings,
  usePostSettings,
} from "@/src/data/postSettingsStore";
import {
  fetchAiCommentAgentState,
  fetchAiCommentSyncStatus,
  runAiCommentAgentNow,
  setAiCommentSyncEnabled,
  updateAiCommentAgentConfig,
} from "@/src/data/adminStore";

function ToggleRow({ title, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[13.5px] font-bold text-slate-900">{title}</p>
        <p className="mt-0.5 text-[12px] text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
          checked ? "bg-[#2563EB]" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5.5" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

function getReasonLabel(reason) {
  if (reason === "default_image") return { text: "Default image", cls: "bg-rose-50 text-rose-700" };
  if (reason === "broken_fetch") return { text: "Fetch error", cls: "bg-rose-50 text-rose-700" };
  if (reason === "blocked") return { text: "Auto-blocked", cls: "bg-rose-50 text-rose-700" };
  if (reason === "hidden") return { text: "Hidden", cls: "bg-amber-50 text-amber-700" };
  return null;
}

export default function AdminPostsView({ onBack, onReload }) {
  const settings = usePostSettings();
  const [tab, setTab] = useState("posts");
  const [articles, setArticles] = useState(() =>
    getAllCachedWebsiteArticles({ includeBlocked: true }).filter(isMfeatures24Article)
  );
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [aiSync, setAiSync] = useState({
    loaded: false,
    configured: false,
    enabledLocally: false,
    siteEnabled: null,
    checking: false,
  });
  const [aiAgent, setAiAgent] = useState({
    loaded: false,
    enabled: false,
    intervalMinutes: 25,
    commentsPerArticle: 3,
    includeReactions: true,
    geminiConfigured: false,
    running: false,
    storedAiComments: 0,
    unsyncedAiComments: 0,
    totalSynced: 0,
    lastRunStatus: "idle",
    lastError: null,
    lastRunAt: null,
  });
  const [generatingAi, setGeneratingAi] = useState(false);

  const applyAgentState = useCallback((data) => {
    if (!data) return;
    setAiAgent({
      loaded: true,
      enabled: Boolean(data?.config?.enabled),
      intervalMinutes: Number(data?.config?.intervalMinutes) || 25,
      commentsPerArticle: Number(data?.config?.commentsPerArticle) || 3,
      includeReactions: data?.config?.includeReactions !== false,
      geminiConfigured: Boolean(data?.geminiConfigured),
      running: Boolean(data?.running),
      storedAiComments: Number(data?.stats?.storedAiComments) || 0,
      unsyncedAiComments: Number(data?.stats?.unsyncedAiComments) || 0,
      totalSynced: Number(data?.stats?.totalSynced) || 0,
      lastRunStatus: data?.stats?.lastRunStatus || "idle",
      lastError: data?.stats?.lastError || null,
      lastRunAt: data?.stats?.lastRunAt || null,
    });
  }, []);

  const loadAiSyncState = useCallback(async (checkRemote = false) => {
    setAiSync((prev) => ({ ...prev, checking: checkRemote }));
    try {
      const [syncRes, agentRes] = await Promise.allSettled([
        fetchAiCommentSyncStatus(checkRemote),
        fetchAiCommentAgentState(),
      ]);
      if (syncRes.status === "fulfilled") {
        const data = syncRes.value;
        setAiSync({
          loaded: true,
          configured: Boolean(data?.configured),
          enabledLocally: Boolean(data?.enabledLocally),
          siteEnabled: data?.siteEnabled ?? null,
          checking: false,
        });
        if (checkRemote) {
          if (!data?.configured) {
            toast("No host comment sink registered yet");
          } else if (!data?.enabledLocally) {
            toast("Host forwarding is disabled in this app");
          } else if (data?.siteEnabled === false) {
            toast("Host site currently has AI comments paused");
          } else {
            toast.success("Host site is accepting AI comments");
          }
        }
      } else {
        setAiSync((prev) => ({ ...prev, loaded: true, checking: false }));
        if (checkRemote) toast.error("Could not check site sync status");
      }
      if (agentRes.status === "fulfilled") {
        applyAgentState(agentRes.value);
      } else {
        setAiAgent((prev) => ({ ...prev, loaded: true }));
      }
    } catch {
      setAiSync((prev) => ({ ...prev, loaded: true, checking: false }));
      setAiAgent((prev) => ({ ...prev, loaded: true }));
    }
  }, [applyAgentState]);

  const handleToggleAiSync = async (nextEnabled) => {
    setAiSync((prev) => ({ ...prev, enabledLocally: nextEnabled }));
    try {
      const data = await setAiCommentSyncEnabled(nextEnabled);
      setAiSync({
        loaded: true,
        configured: Boolean(data?.configured),
        enabledLocally: Boolean(data?.enabledLocally),
        siteEnabled: null,
        checking: false,
      });
      toast.success(
        nextEnabled
          ? "Forwarding to host site enabled"
          : "Forwarding to host site disabled (comments stay local)"
      );
    } catch {
      setAiSync((prev) => ({ ...prev, enabledLocally: !nextEnabled }));
      toast.error("Failed to update website push setting");
    }
  };

  const handleToggleAiAgent = async (nextEnabled) => {
    setAiAgent((prev) => ({ ...prev, enabled: nextEnabled }));
    try {
      const data = await updateAiCommentAgentConfig({ enabled: nextEnabled });
      applyAgentState(data);
      toast.success(
        nextEnabled
          ? "Local AI Comment Agent enabled"
          : "Local AI Comment Agent paused"
      );
    } catch {
      setAiAgent((prev) => ({ ...prev, enabled: !nextEnabled }));
      toast.error("Failed to update AI Comment Agent");
    }
  };

  const handleUpdateAgentNumber = async (patch) => {
    try {
      const data = await updateAiCommentAgentConfig(patch);
      applyAgentState(data);
    } catch {
      toast.error("Could not save agent setting");
    }
  };

  const handleGenerateAiCommentsNow = async () => {
    setGeneratingAi(true);
    try {
      const summaries = articles
        .filter((a) => a?.id && a?.title && !getPostBlockReason(a, settings))
        .slice(0, 20)
        .map((a) => ({
          id: String(a.id),
          title: String(a.title),
          snippet: String(a.snippet || a.excerpt || ""),
          category: String(a.category || "Football"),
        }));
      const res = await runAiCommentAgentNow({
        articles: summaries,
        maxArticles: 2,
        commentsPerArticle: aiAgent.commentsPerArticle,
      });
      if (res?.state) applyAgentState(res.state);
      if (res?.ok) {
        const pushNote =
          res.syncedCount > 0
            ? ` and forwarded ${res.syncedCount} to host site`
            : " (stored locally)";
        toast.success(`Generated ${res.generatedCount} AI fan comments${pushNote}`);
      } else {
        toast.error(res?.error || "Could not generate AI comments");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to generate AI comments");
    } finally {
      setGeneratingAi(false);
    }
  };

  const refreshPosts = useCallback(async (bustCache = false) => {
    setLoading(true);
    try {
      const res = await fetchWebsiteArticles({
        category: "All",
        limit: 100,
        bustCache,
        includeBlocked: true,
      });
      const cached = getAllCachedWebsiteArticles({ includeBlocked: true });
      const source =
        Array.isArray(res?.articles) && res.articles.length > 0 ? res.articles : cached;
      const mergedMap = new Map();
      for (const art of [...source, ...cached]) {
        if (art?.id && isMfeatures24Article(art) && !mergedMap.has(String(art.id))) {
          mergedMap.set(String(art.id), art);
        }
      }
      setArticles(Array.from(mergedMap.values()));
      if (bustCache) toast.success("Posts refreshed from host feed");
    } catch {
      toast.error("Could not refresh posts right now");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPosts(false);
    void loadAiSyncState(false);
  }, [loadAiSyncState, refreshPosts]);

  const hiddenSet = useMemo(
    () => new Set(settings.hiddenPostIds || []),
    [settings.hiddenPostIds]
  );
  const deletedSet = useMemo(() => getDeletedArticleIds(), [articles]);

  const categories = useMemo(() => {
    const set = new Set();
    for (const a of articles) {
      const cat = String(a.category || "").trim();
      if (cat) set.add(cat);
    }
    return ["all", ...Array.from(set).sort()];
  }, [articles]);

  const annotatedPosts = useMemo(() => {
    return articles
      .filter((a) => !deletedSet.has(String(a.id)))
      .map((a) => ({
        post: a,
        reason: getPostBlockReason(a, settings),
      }));
  }, [articles, deletedSet, settings]);

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return annotatedPosts.filter(({ post: a, reason }) => {
      if (statusFilter === "visible" && reason !== null) return false;
      if (statusFilter === "blocked" && (reason === null || reason === "hidden")) return false;
      if (statusFilter === "hidden" && reason !== "hidden") return false;
      if (categoryFilter !== "all" && String(a.category || "") !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${a.title || ""} ${a.snippet || ""} ${a.category || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [annotatedPosts, categoryFilter, query, statusFilter]);

  const visibleCount = useMemo(
    () => annotatedPosts.filter((x) => x.reason === null).length,
    [annotatedPosts]
  );
  const blockedPosts = useMemo(
    () => annotatedPosts.filter((x) => x.reason !== null && x.reason !== "hidden"),
    [annotatedPosts]
  );
  const hiddenCount = useMemo(
    () => annotatedPosts.filter((x) => x.reason === "hidden").length,
    [annotatedPosts]
  );

  const handleToggleHide = (post) => {
    const id = String(post.id);
    if (hiddenSet.has(id)) {
      restorePostById(id);
      toast.success("Post restored to feed");
    } else {
      hidePostById(id);
      toast("Post hidden from feed");
    }
  };

  const handleDeletePost = (post) => {
    const id = String(post.id);
    hidePostById(id);
    pruneDeletedArticleIds([id]);
    setArticles((prev) => prev.filter((item) => String(item.id) !== id));
    toast.success("Post deleted");
    onReload?.();
  };

  const handlePurgeBlocked = () => {
    if (blockedPosts.length === 0) return;
    const ids = blockedPosts.map((x) => String(x.post.id));
    pruneDeletedArticleIds(ids);
    setArticles((prev) => prev.filter((item) => !ids.includes(String(item.id))));
    toast.success(`Removed ${ids.length} blocked ${ids.length === 1 ? "post" : "posts"}`);
    onReload?.();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-[19px] font-extrabold text-slate-900">Posts</h1>
            <p className="text-[12px] font-medium text-slate-500">
              All host-feed articles and post blocking rules
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refreshPosts(true)}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-3.5 py-2 text-[12.5px] font-bold text-white shadow-xs hover:bg-[#1d4ed8] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Host Feed
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-1.5">
        <button
          type="button"
          onClick={() => setTab("posts")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold transition-colors ${
            tab === "posts"
              ? "bg-[#EFF6FF] text-[#2563EB]"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <FileText className="h-4 w-4" />
          Posts ({visibleCount})
        </button>
        <button
          type="button"
          onClick={() => setTab("settings")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-[13px] font-bold transition-colors ${
            tab === "settings"
              ? "bg-[#EFF6FF] text-[#2563EB]"
              : "text-slate-600 hover:bg-slate-50"
          }`}
        >
          <Settings className="h-4 w-4" />
          Post Settings
        </button>
      </div>

      {tab === "posts" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Total Stored
              </p>
              <p className="mt-1 text-[22px] font-extrabold text-slate-900">
                {annotatedPosts.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-600">
                Visible
              </p>
              <p className="mt-1 text-[22px] font-extrabold text-emerald-600">
                {visibleCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-rose-600">
                Blocked
              </p>
              <p className="mt-1 text-[22px] font-extrabold text-rose-600">
                {blockedPosts.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-600">
                Hidden
              </p>
              <p className="mt-1 text-[22px] font-extrabold text-amber-600">
                {hiddenCount}
              </p>
            </div>
          </div>

          {blockedPosts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 px-4 py-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <p className="text-[13px] font-bold text-rose-900">
                    {blockedPosts.length} {blockedPosts.length === 1 ? "post" : "posts"} blocked by rules
                  </p>
                  <p className="text-[11.5px] text-rose-700">
                    Already excluded from the app feed because of default/missing images or fetch errors.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handlePurgeBlocked}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete All Blocked
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search collected posts..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-[13px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-semibold text-slate-700 outline-none"
            >
              <option value="all">All Status</option>
              <option value="visible">Visible</option>
              <option value="blocked">Blocked by Rules</option>
              <option value="hidden">Hidden</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] font-semibold text-slate-700 outline-none"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "all" ? "All Categories" : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {filteredPosts.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <p className="text-[14px] font-bold text-slate-700">
                  {loading ? "Loading posts..." : "No matching host-feed posts"}
                </p>
                <p className="mt-1 text-[12px] text-slate-500">
                  Connect the host news bridge or click Refresh Host Feed above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredPosts.map(({ post, reason }) => {
                  const id = String(post.id);
                  const isHidden = hiddenSet.has(id);
                  const badge = getReasonLabel(reason);
                  const isBadImg = reason === "default_image";
                  const commentsCount =
                    Number(
                      post.commentCount ??
                        post.commentsCount ??
                        (Array.isArray(post.comments) ? post.comments.length : 0)
                    ) || 0;
                  return (
                    <div
                      key={id}
                      className={`flex items-center gap-3 p-3.5 transition-colors hover:bg-slate-50/70 ${
                        reason ? "opacity-70" : ""
                      }`}
                    >
                      {isBadImg ? (
                        <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-500">
                          <ImageOff className="h-5 w-5" />
                        </div>
                      ) : (
                        <img
                          src={post.image || "/pwa-192x192.png"}
                          alt=""
                          className="h-14 w-20 shrink-0 rounded-lg bg-slate-100 object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[13.5px] font-bold text-slate-900">
                          {post.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-slate-500">
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 font-semibold text-[#2563EB]">
                            {post.category || "News"}
                          </span>
                          <span>Host feed</span>
                          {post.timeAgo ? <span>· {post.timeAgo}</span> : null}
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                            <MessageSquare className="h-3 w-3" />
                            {commentsCount}
                          </span>
                          {badge ? (
                            <span className={`rounded px-1.5 py-0.5 font-bold ${badge.cls}`}>
                              {badge.text}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleHide(post)}
                          title={isHidden ? "Restore post" : "Hide post"}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        >
                          {isHidden ? (
                            <Eye className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <EyeOff className="h-4 w-4 text-amber-600" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post)}
                          title="Delete post"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div>
            <h2 className="text-[15px] font-extrabold text-slate-900">
              Filtering Rules &amp; Display Settings
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-500">
              Changes apply immediately across the Home feed, Hero banner, search, and Reader Mode.
            </p>
          </div>

          <div className="space-y-3">
            <ToggleRow
              title="Block posts with default or missing stadium picture"
              description="Automatically hide posts missing a real image, using fallback-pitch.svg, or failing image load."
              checked={settings.hideDefaultImagePosts}
              onChange={(val) => {
                savePostSettings({ hideDefaultImagePosts: val });
                toast.success(
                  val
                    ? "Default-image posts are now blocked"
                    : "Default-image blocking rule turned off"
                );
              }}
            />

            <ToggleRow
              title="Block failed-to-fetch &amp; error posts"
              description="Automatically hide bot-check pages (e.g. Verifying Device), unavailable blogs, and fetch-error posts."
              checked={settings.hideBrokenFetchPosts}
              onChange={(val) => {
                savePostSettings({ hideBrokenFetchPosts: val });
                toast.success(
                  val
                    ? "Fetch-error posts are now blocked"
                    : "Fetch-error blocking rule turned off"
                );
              }}
            />

            <ToggleRow
              title="Show comment count in news boxes"
              description="Turn on or off the green comment count badge on Home feed rows and hero banners."
              checked={settings.showCommentCounts}
              onChange={(val) => {
                savePostSettings({ showCommentCounts: val });
                toast.success(
                  val
                    ? "Comment counts enabled on news boxes"
                    : "Comment counts hidden on news boxes"
                );
              }}
            />

            <ToggleRow
              title="Show published time in news boxes"
              description="Display relative timestamps (e.g. 12m ago, 2h ago) inside news cards."
              checked={settings.showTimeAgo}
              onChange={(val) => {
                savePostSettings({ showTimeAgo: val });
                toast.success(val ? "Timestamps enabled" : "Timestamps hidden");
              }}
            />

            <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold text-slate-900">
                  Comments shown before &ldquo;View All&rdquo;
                </p>
                <p className="mt-0.5 text-[12px] text-slate-500">
                  Reader Mode displays this many comments initially before showing the View All button.
                </p>
              </div>
              <input
                type="number"
                min={1}
                max={200}
                value={settings.initialCommentsLimit}
                onChange={(e) => {
                  const n = Math.max(1, Math.min(200, Number(e.target.value) || 12));
                  savePostSettings({ initialCommentsLimit: n });
                }}
                className="w-20 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-center text-[13.5px] font-bold text-slate-900 outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-[#2563EB]" />
                    <p className="text-[13.5px] font-bold text-slate-900">
                      Local AI Comment Agent (This App)
                    </p>
                  </div>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    Generates realistic football fan comments directly on this app&apos;s server and stores them locally with zero external polling.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiAgent.enabled}
                  onClick={() => void handleToggleAiAgent(!aiAgent.enabled)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    aiAgent.enabled ? "bg-[#2563EB]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                      aiAgent.enabled ? "translate-x-5.5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-slate-600">
                    Comments per article
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={aiAgent.commentsPerArticle}
                    onChange={(e) => {
                      const n = Math.max(1, Math.min(6, Number(e.target.value) || 3));
                      setAiAgent((prev) => ({ ...prev, commentsPerArticle: n }));
                      void handleUpdateAgentNumber({ commentsPerArticle: n });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold text-slate-600">
                    Run interval (minutes)
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={aiAgent.intervalMinutes}
                    onChange={(e) => {
                      const n = Math.max(5, Math.min(240, Number(e.target.value) || 25));
                      setAiAgent((prev) => ({ ...prev, intervalMinutes: n }));
                      void handleUpdateAgentNumber({ intervalMinutes: n });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                <div className="text-[11.5px] font-semibold text-slate-600">
                  <p>
                    Stored locally: <span className="font-bold text-slate-900">{aiAgent.storedAiComments}</span>
                    {" · "}Pushed to site: <span className="font-bold text-slate-900">{aiAgent.totalSynced}</span>
                  </p>
                  {aiAgent.lastError ? (
                    <p className="mt-0.5 text-rose-600">{aiAgent.lastError}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void handleGenerateAiCommentsNow()}
                  disabled={generatingAi || aiAgent.running}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-[12px] font-bold text-white hover:bg-[#1d4ed8] disabled:opacity-55"
                >
                  <Sparkles className={`h-3.5 w-3.5 ${generatingAi ? "animate-pulse" : ""}`} />
                  {generatingAi ? "Generating..." : "Generate Comments Now"}
                </button>
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-slate-900">
                      Forward new AI comments to host site
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-500">
                      In-process host sink only: passes each new comment directly to your parent site with zero HTTP API requests.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={aiSync.enabledLocally}
                    onClick={() => void handleToggleAiSync(!aiSync.enabledLocally)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      aiSync.enabledLocally ? "bg-[#2563EB]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
                        aiSync.enabledLocally ? "translate-x-5.5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11.5px] font-semibold text-slate-600">
                    {!aiSync.loaded
                      ? "Loading sync status..."
                      : !aiSync.enabledLocally
                        ? "Host forwarding: Off — comments stay local only."
                        : !aiSync.configured
                          ? "Host forwarding: Register a server sink (registerServerAiCommentSink) to activate."
                          : aiSync.siteEnabled === false
                            ? "Host forwarding: Paused by host site."
                            : aiSync.siteEnabled === true
                              ? "Host forwarding: Connected and accepting AI comments."
                              : "Host forwarding: Enabled locally."}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadAiSyncState(true)}
                    disabled={aiSync.checking || !aiSync.enabledLocally || !aiSync.configured}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${aiSync.checking ? "animate-spin" : ""}`} />
                    Check Site Status
                  </button>
                </div>
              </div>
            </div>

            {Array.isArray(settings.blockedPostIds) && settings.blockedPostIds.length > 0 && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5">
                <div>
                  <p className="text-[13px] font-bold text-rose-900">
                    {settings.blockedPostIds.length} auto-blocked{" "}
                    {settings.blockedPostIds.length === 1 ? "post" : "posts"}
                  </p>
                  <p className="text-[11.5px] text-rose-700">
                    Posts caught automatically after a 404 or permanently failed image load.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    clearAutoBlockedPosts();
                    toast.success("Auto-blocked list cleared");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-rose-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear List
                </button>
              </div>
            )}

            {hiddenCount > 0 && (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3.5">
                <div>
                  <p className="text-[13px] font-bold text-amber-900">
                    {hiddenCount} hidden {hiddenCount === 1 ? "post" : "posts"}
                  </p>
                  <p className="text-[11.5px] text-amber-700">
                    Restore all hidden posts back to the live app feed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    restoreAllHiddenPosts();
                    toast.success("All hidden posts restored");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-amber-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore All
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
