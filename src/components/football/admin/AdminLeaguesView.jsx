import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Check,
  Cpu,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdminSectionHeader } from "@/src/components/football/admin/AdminDashboardView";
import {
  createAdminLeague,
  deleteAdminLeague,
  fetchAdminLeagues,
  lookupAdminLeague,
  resetAdminLeagues,
  syncAdminLeague,
  updateAdminLeague,
} from "@/src/data/adminStore";
import { getAllManagedLeagues } from "@/src/data/offlineLeaguesStore";

export default function AdminLeaguesView({ onBack }) {
  const [leagues, setLeagues] = useState(() => getAllManagedLeagues());
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [destFilter, setDestFilter] = useState("all"); // "all" | "stats" | "predictions"
  const [syncingId, setSyncingId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [suggestions, setSuggestions] = useState([]);

  const [form, setForm] = useState({
    label: "",
    fotmobId: "",
    livescoreCountry: "",
    livescoreSlug: "",
    analystSlug: "",
    uclSlots: 4,
    uelSlots: 5,
    relegationFrom: 18,
    showInStats: true,
    showInPredictions: true,
    active: true,
  });

  const refreshList = async () => {
    setLoading(true);
    try {
      const data = await fetchAdminLeagues();
      if (Array.isArray(data?.leagues)) {
        setLeagues(data.leagues);
      }
    } catch {
      // keep cached local leagues if offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshList();
  }, []);

  const filteredLeagues = useMemo(() => {
    return leagues.filter((lg) => {
      if (destFilter === "stats" && lg.showInStats === false) return false;
      if (destFilter === "predictions" && lg.showInPredictions === false) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        String(lg.label || "").toLowerCase().includes(q) ||
        String(lg.id || "").toLowerCase().includes(q) ||
        String(lg.livescoreCountry || "").toLowerCase().includes(q) ||
        String(lg.fotmobId || "").includes(q)
      );
    });
  }, [leagues, destFilter, search]);

  const counts = useMemo(() => {
    const total = leagues.length;
    const statsCount = leagues.filter((l) => l.active !== false && l.showInStats !== false).length;
    const predCount = leagues.filter(
      (l) => l.active !== false && l.showInPredictions !== false
    ).length;
    const activeCount = leagues.filter((l) => l.active !== false).length;
    return { total, statsCount, predCount, activeCount };
  }, [leagues]);

  const openAddModal = () => {
    setEditingId(null);
    setSuggestions([]);
    setForm({
      label: "",
      fotmobId: "",
      livescoreCountry: "",
      livescoreSlug: "",
      analystSlug: "",
      uclSlots: 4,
      uelSlots: 5,
      relegationFrom: 18,
      showInStats: true,
      showInPredictions: true,
      active: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (lg) => {
    setEditingId(lg.id);
    setSuggestions([]);
    setForm({
      label: lg.label || lg.id || "",
      fotmobId: lg.fotmobId ? String(lg.fotmobId) : "",
      livescoreCountry: lg.livescoreCountry || "",
      livescoreSlug: lg.livescoreSlug || "",
      analystSlug: lg.analystSlug || "",
      uclSlots: lg.uclSlots ?? 4,
      uelSlots: lg.uelSlots ?? 5,
      relegationFrom: lg.relegationFrom ?? 18,
      showInStats: lg.showInStats !== false,
      showInPredictions: lg.showInPredictions !== false,
      active: lg.active !== false,
    });
    setModalOpen(true);
  };

  const handleLookup = async () => {
    const q = form.label.trim();
    if (!q) {
      toast.error("Enter a league name first to auto-detect its live feed ID");
      return;
    }
    setLookingUp(true);
    try {
      const found = await lookupAdminLeague(q);
      setSuggestions(found);
      if (found.length === 0) {
        toast("No instant FotMob match found — you can still save and enter an ID manually");
      } else {
        setForm((prev) => ({
          ...prev,
          fotmobId: String(found[0].fotmobId),
          livescoreCountry:
            prev.livescoreCountry || String(found[0].country || "").toLowerCase(),
        }));
      }
    } catch (err) {
      toast.error(err?.message || "Lookup failed");
    } finally {
      setLookingUp(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.label.trim()) {
      toast.error("Please enter a league name");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        label: form.label.trim(),
        id: editingId || form.label.trim(),
        fotmobId: Number(form.fotmobId) || 0,
        livescoreCountry: form.livescoreCountry.trim(),
        livescoreSlug: form.livescoreSlug.trim(),
        analystSlug: form.analystSlug.trim(),
        uclSlots: Number(form.uclSlots) || 0,
        uelSlots: Number(form.uelSlots) || 0,
        relegationFrom: Number(form.relegationFrom) || 0,
        showInStats: Boolean(form.showInStats),
        showInPredictions: Boolean(form.showInPredictions),
        active: Boolean(form.active),
      };

      const res = editingId
        ? await updateAdminLeague(editingId, payload)
        : await createAdminLeague(payload);

      if (Array.isArray(res?.leagues)) setLeagues(res.leagues);
      toast.success(
        editingId
          ? `Updated "${payload.label}"`
          : `Added "${payload.label}" and started live AI agent fetch`
      );
      setModalOpen(false);
    } catch (err) {
      toast.error(err?.message || "Failed to save league");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (lg, field) => {
    const nextVal = !(lg[field] !== false);
    try {
      const res = await updateAdminLeague(lg.id, { [field]: nextVal });
      if (Array.isArray(res?.leagues)) setLeagues(res.leagues);
      const labelMap = {
        showInStats: "Statistics Page",
        showInPredictions: "Super Computer Prediction",
        active: "League active status",
      };
      toast.success(`${lg.label}: ${labelMap[field]} ${nextVal ? "enabled" : "disabled"}`);
    } catch (err) {
      toast.error(err?.message || "Update failed");
    }
  };

  const handleSyncOne = async (lg) => {
    setSyncingId(lg.id);
    try {
      const res = await syncAdminLeague(lg.id);
      if (Array.isArray(res?.leagues)) setLeagues(res.leagues);
      toast.success(
        `AI Agent synced "${lg.label}" (${res?.league?.summary?.teamsCount || 0} clubs · ${res?.league?.summary?.predictionsCount || 0} predictions)`
      );
    } catch (err) {
      toast.error(err?.message || `Failed to sync ${lg.label}`);
    } finally {
      setSyncingId("");
    }
  };

  const handleDelete = async (lg) => {
    try {
      const res = await deleteAdminLeague(lg.id);
      if (Array.isArray(res?.leagues)) setLeagues(res.leagues);
      toast.success(`Removed "${lg.label}"`);
    } catch (err) {
      toast.error(err?.message || "Failed to delete league");
    }
  };

  const handleResetDefaults = async () => {
    setLoading(true);
    try {
      const res = await resetAdminLeagues();
      if (Array.isArray(res?.leagues)) setLeagues(res.leagues);
      toast.success("Restored all 7 default leagues");
    } catch (err) {
      toast.error(err?.message || "Reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <AdminSectionHeader
        icon={Trophy}
        title="Football Management"
        subtitle="Manage leagues shown on Statistics & Match Super Computer Prediction — AI agent syncs every added league live"
        onBack={onBack}
        rightAction={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={loading}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[12.5px] font-semibold text-slate-700 shadow-2xs hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Defaults</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="flex h-9 items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 text-[12.5px] font-bold text-white shadow-xs transition-colors hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>Add League</span>
            </button>
          </div>
        }
      />

      {/* KPI Summary Bar matching Scoreline Studio GUI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Total Leagues
          </p>
          <p className="mt-1 text-[22px] font-extrabold text-slate-900 tabular-nums">
            {counts.total}
          </p>
          <p className="text-[11px] font-medium text-emerald-600">{counts.activeCount} active</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Statistics Page
          </p>
          <p className="mt-1 text-[22px] font-extrabold text-[#2563EB] tabular-nums">
            {counts.statsCount}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Tables, Positions, Players</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Super Computer
          </p>
          <p className="mt-1 text-[22px] font-extrabold text-emerald-600 tabular-nums">
            {counts.predCount}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Match Prediction Tabs</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            AI Live Watcher
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-[15px] font-extrabold text-slate-900">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Live Sync
          </p>
          <p className="text-[11px] font-medium text-slate-500">FotMob + LiveScore + Opta</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs">
        <div className="flex items-center gap-1.5">
          {[
            { id: "all", label: `All (${leagues.length})` },
            { id: "stats", label: "Stats Page" },
            { id: "predictions", label: "Super Computer" },
          ].map((tab) => {
            const active = destFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDestFilter(tab.id)}
                className={`rounded-xl px-3 py-1.5 text-[12px] font-bold transition-colors ${
                  active
                    ? "bg-[#2563EB] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[200px] flex-1 sm:max-w-[260px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leagues or ID..."
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-[12.5px] text-slate-800 outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>
      </div>

      {/* Leagues List */}
      <div className="space-y-2.5">
        {filteredLeagues.map((lg) => {
          const isSyncing = syncingId === lg.id;
          const summary = lg.summary || {};
          return (
            <div
              key={lg.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs transition-shadow hover:shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                      lg.active !== false
                        ? "bg-[#EEF4FF] text-[#2563EB]"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    <Trophy className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-[15px] font-bold text-slate-900">
                        {lg.label}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                          lg.active !== false
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            lg.active !== false ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {lg.active !== false ? "Active" : "Paused"}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-500">
                      <span>
                        ID: <strong className="text-slate-700">{lg.fotmobId || "Auto"}</strong>
                      </span>
                      {lg.livescoreCountry && (
                        <span>
                          Feed:{" "}
                          <strong className="text-slate-700">
                            {lg.livescoreCountry}/{lg.livescoreSlug}
                          </strong>
                        </span>
                      )}
                      {summary.teamsCount > 0 && (
                        <span className="text-emerald-700 font-semibold">
                          {summary.teamsCount} clubs · {summary.fixturesCount || 0} fixtures ·{" "}
                          {summary.predictionsCount || 0} predictions
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() => handleSyncOne(lg)}
                    title="Fetch live stats & predictions now"
                    className="flex h-8 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-2.5 text-[12px] font-bold text-[#2563EB] hover:bg-blue-100 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                    <span>{isSyncing ? "Syncing..." : "Sync AI"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(lg)}
                    aria-label={`Edit ${lg.label}`}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(lg)}
                    aria-label={`Delete ${lg.label}`}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Destination & Status Toggles */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => handleQuickToggle(lg, "showInStats")}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-bold transition-colors ${
                    lg.showInStats !== false
                      ? "border-blue-200 bg-blue-50 text-[#2563EB]"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Stats Page</span>
                  {lg.showInStats !== false && <Check className="h-3 w-3" />}
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickToggle(lg, "showInPredictions")}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-bold transition-colors ${
                    lg.showInPredictions !== false
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  <Cpu className="h-3.5 w-3.5" />
                  <span>Super Computer Prediction</span>
                  {lg.showInPredictions !== false && <Check className="h-3 w-3" />}
                </button>

                <button
                  type="button"
                  onClick={() => handleQuickToggle(lg, "active")}
                  className={`ml-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12px] font-bold transition-colors ${
                    lg.active !== false
                      ? "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                  }`}
                >
                  {lg.active !== false ? "Enabled" : "Disabled"}
                </button>
              </div>
            </div>
          );
        })}

        {filteredLeagues.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-[14px] font-bold text-slate-800">No leagues match this filter</p>
            <p className="mt-1 text-[12.5px] text-slate-500">
              Add a new league above and the AI agent will fetch its live standings, fixtures, and
              Super Computer predictions automatically.
            </p>
          </div>
        )}
      </div>

      {/* Add / Edit League Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 sm:items-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-[17px] font-extrabold text-slate-900">
                  {editingId ? `Edit ${form.label}` : "Add League for AI Agent"}
                </h3>
                <p className="text-[12px] text-slate-500">
                  Appears immediately on Stats &amp; Match Super Computer Prediction
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-[12px] font-bold text-slate-700">
                  League Name *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={form.label}
                    onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="e.g. Eredivisie, MLS, Primeira Liga, Championship"
                    className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    disabled={lookingUp}
                    onClick={handleLookup}
                    className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-[12px] font-bold text-[#2563EB] hover:bg-blue-100 disabled:opacity-60"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{lookingUp ? "Finding..." : "Auto-Detect ID"}</span>
                  </button>
                </div>

                {suggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {suggestions.map((s) => (
                      <button
                        key={s.fotmobId}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            label: f.label || s.name,
                            fotmobId: String(s.fotmobId),
                            livescoreCountry:
                              f.livescoreCountry || String(s.country || "").toLowerCase(),
                          }))
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                          String(form.fotmobId) === String(s.fotmobId)
                            ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {s.name} {s.country ? `(${s.country})` : ""} · #{s.fotmobId}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-700">
                    FotMob League ID (Optional)
                  </label>
                  <input
                    type="number"
                    value={form.fotmobId}
                    onChange={(e) => setForm((f) => ({ ...f, fotmobId: e.target.value }))}
                    placeholder="Auto-detected if blank"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-700">
                    TheAnalyst Slug / Keyword
                  </label>
                  <input
                    type="text"
                    value={form.analystSlug}
                    onChange={(e) => setForm((f) => ({ ...f, analystSlug: e.target.value }))}
                    placeholder="e.g. eredivisie-predictions"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-700">
                    LiveScore Country (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.livescoreCountry}
                    onChange={(e) => setForm((f) => ({ ...f, livescoreCountry: e.target.value }))}
                    placeholder="e.g. netherlands"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-700">
                    LiveScore Stage (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.livescoreSlug}
                    onChange={(e) => setForm((f) => ({ ...f, livescoreSlug: e.target.value }))}
                    placeholder="e.g. eredivisie"
                    className="h-10 w-full rounded-xl border border-slate-200 px-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Top Zone Spots
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="20"
                    value={form.uclSlots}
                    onChange={(e) => setForm((f) => ({ ...f, uclSlots: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-slate-200 px-2.5 text-[12.5px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    2nd Zone Cutoff
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="24"
                    value={form.uelSlots}
                    onChange={(e) => setForm((f) => ({ ...f, uelSlots: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-slate-200 px-2.5 text-[12.5px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-600">
                    Relegation From
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={form.relegationFrom}
                    onChange={(e) => setForm((f) => ({ ...f, relegationFrom: e.target.value }))}
                    className="h-9 w-full rounded-xl border border-slate-200 px-2.5 text-[12.5px] text-slate-900 outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <label className="flex cursor-pointer items-center justify-between text-[13px] font-semibold text-slate-800">
                  <span>Show in Statistics Page</span>
                  <input
                    type="checkbox"
                    checked={form.showInStats}
                    onChange={(e) => setForm((f) => ({ ...f, showInStats: e.target.checked }))}
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between text-[13px] font-semibold text-slate-800">
                  <span>Show in Matches Super Computer Prediction</span>
                  <input
                    type="checkbox"
                    checked={form.showInPredictions}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, showInPredictions: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between text-[13px] font-semibold text-slate-800">
                  <span>Active (AI Agent fetches live data)</span>
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-[#2563EB] text-[14px] font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>
                  {saving
                    ? "Saving & Syncing AI Agent..."
                    : editingId
                      ? "Save Changes"
                      : "Add League & Fetch Data"}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
