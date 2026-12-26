import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Briefcase,
  Calendar,
  Check,
  DollarSign,
  Eye,
  Filter,
  Home,
  LayoutGrid,
  Megaphone,
  MoreVertical,
  MousePointerClick,
  Network,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteAdPlacement,
  saveAdPlacement,
  saveAdminGlobalSettings,
} from "@/src/data/adminStore";
import { AdminSectionHeader } from "@/src/components/football/admin/AdminDashboardView";

const SCREENS = ["Home", "News Feed", "Article", "Matches", "Videos", "Stats"];
const FORMATS = ["Banner", "Native", "Video"];
const POSITIONS = [
  "Top of Screen",
  "Inline Feed",
  "Bottom of Screen",
  "Sticky Footer",
  "Full Screen",
];
const NETWORKS = ["AdMob", "Google AdSense", "Meta Audience Network", "Direct Sponsor"];

function formatCompact(num) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(num || 0);
}

function MiniPhoneThumbnail({ format }) {
  return (
    <div className="flex h-14 w-12 shrink-0 flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-slate-900 p-1 shadow-2xs">
      <div className="flex items-center justify-between px-0.5">
        <span className="h-1 w-2 rounded-full bg-white/50" />
        <span className="h-1 w-1 rounded-full bg-white/50" />
      </div>
      {format === "Banner" ? (
        <div className="h-3.5 rounded bg-gradient-to-r from-violet-600 to-indigo-500" />
      ) : format === "Native" ? (
        <div className="space-y-1">
          <div className="h-2.5 rounded bg-emerald-500/80" />
          <div className="h-1.5 w-3/4 rounded bg-white/30" />
        </div>
      ) : (
        <div className="flex h-5 items-center justify-center rounded bg-rose-600/85">
          <span className="h-0 w-0 border-y-[3px] border-l-[5px] border-y-transparent border-l-white" />
        </div>
      )}
      <div className="space-y-0.5">
        <div className="h-1 rounded bg-white/25" />
        <div className="h-1 w-2/3 rounded bg-white/15" />
      </div>
    </div>
  );
}

export default function AdminAdsView({
  section = "ad_placements",
  placements = [],
  globalSettings,
  onReload,
  onBack,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "active" | "inactive"
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    placementId: "",
    name: "Home Feed Banner",
    screen: "Home",
    format: "Banner",
    position: "Top of Screen",
    network: "AdMob",
    unitId: "ca-app-pub-3940256099942544/6300978111",
    brandTitle: "Your Brand Here",
    ctaLabel: "Learn More",
    targetUrl: "",
    status: "active",
    impressions: 0,
    clicks: 0,
    revenue: 0,
  });

  const [adMobAppId, setAdMobAppId] = useState(
    globalSettings?.adMobAppId || "ca-app-pub-3940256099942544~3347511713"
  );
  const [adSensePubId, setAdSensePubId] = useState(
    globalSettings?.adSensePublisherId || "pub-483749983872"
  );
  const [adsEnabled, setAdsEnabled] = useState(globalSettings?.adsEnabled !== false);
  const [adCap, setAdCap] = useState(globalSettings?.globalAdCapPerScreen ?? 3);

  useEffect(() => {
    if (!globalSettings) return;
    if (globalSettings.adMobAppId) setAdMobAppId(globalSettings.adMobAppId);
    if (globalSettings.adSensePublisherId) {
      setAdSensePubId(globalSettings.adSensePublisherId);
    }
    setAdsEnabled(globalSettings.adsEnabled !== false);
    if (globalSettings.globalAdCapPerScreen !== undefined) {
      setAdCap(globalSettings.globalAdCapPerScreen);
    }
  }, [globalSettings]);

  const totals = useMemo(() => {
    const impressions = placements.reduce((s, p) => s + (Number(p.impressions) || 0), 0);
    const clicks = placements.reduce((s, p) => s + (Number(p.clicks) || 0), 0);
    const revenue = placements.reduce((s, p) => s + (Number(p.revenue) || 0), 0);
    const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : "0.0";
    return { impressions, clicks, revenue, ctr };
  }, [placements]);

  const filtered = useMemo(() => {
    return placements.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.placementId || "").toLowerCase().includes(q) ||
        String(p.screen || "").toLowerCase().includes(q) ||
        String(p.network || "").toLowerCase().includes(q)
      );
    });
  }, [placements, statusFilter, search]);

  const openCreateSheet = () => {
    setForm({
      placementId: "",
      name: "Home Feed Banner",
      screen: "Home",
      format: "Banner",
      position: "Top of Screen",
      network: "AdMob",
      unitId: "ca-app-pub-3940256099942544/6300978111",
      brandTitle: "Your Brand Here",
      ctaLabel: "Learn More",
      targetUrl: "",
      status: "active",
      impressions: 0,
      clicks: 0,
      revenue: 0,
    });
    setSheetOpen(true);
  };

  const openEditSheet = (p) => {
    setForm({
      placementId: p.placementId || p.id,
      name: p.name || "",
      screen: p.screen || "Home",
      format: p.format || "Banner",
      position: p.position || "Top of Screen",
      network: p.network || "AdMob",
      unitId: p.unitId || "",
      brandTitle: p.brandTitle || "Your Brand Here",
      ctaLabel: p.ctaLabel || "Learn More",
      targetUrl: p.targetUrl || "",
      status: p.status === "inactive" ? "inactive" : "active",
      impressions: Number(p.impressions) || 0,
      clicks: Number(p.clicks) || 0,
      revenue: Number(p.revenue) || 0,
    });
    setSheetOpen(true);
  };

  const handleNameChange = (value) => {
    const autoSlug = value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    setForm((prev) => ({
      ...prev,
      name: value,
      placementId: prev.placementId ? prev.placementId : autoSlug,
    }));
  };

  const handleSubmitPlacement = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Placement Name is required");
      return;
    }
    setSaving(true);
    try {
      await saveAdPlacement({
        ...form,
        placementId:
          form.placementId ||
          form.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, ""),
      });
      toast.success(`Ad placement "${form.name}" saved`);
      setSheetOpen(false);
      onReload?.();
    } catch (err) {
      toast.error(err?.message || "Failed to save ad placement");
    } finally {
      setSaving(false);
    }
  };

  if (section === "ad_networks") {
    const nets = [
      {
        name: "Google AdMob",
        status: "Connected",
        fillRate: "98.2%",
        ecpm: "$4.80",
        slots: placements.filter((p) => p.network === "AdMob").length,
      },
      {
        name: "Google AdSense",
        status: "Connected",
        fillRate: "96.4%",
        ecpm: "$4.15",
        slots: placements.filter((p) => p.network === "Google AdSense").length,
      },
      {
        name: "Meta Audience Network",
        status: "Ready",
        fillRate: "91.0%",
        ecpm: "$3.90",
        slots: placements.filter((p) => p.network === "Meta Audience Network").length,
      },
      {
        name: "Direct Sponsor",
        status: "Active",
        fillRate: "100%",
        ecpm: "$12.50",
        slots: placements.filter((p) => p.network === "Direct Sponsor").length,
      },
    ];
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={Network}
          title="Ad Networks"
          subtitle="Mediation partners connected to active app placements"
          onBack={onBack}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {nets.map((n) => (
            <div
              key={n.name}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <p className="text-[15px] font-bold text-slate-900">{n.name}</p>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  {n.status}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 p-2">
                  <p className="text-[14px] font-extrabold tabular-nums text-slate-900">
                    {n.slots}
                  </p>
                  <p className="text-[10.5px] text-slate-500">Slots</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2">
                  <p className="text-[14px] font-extrabold tabular-nums text-slate-900">
                    {n.fillRate}
                  </p>
                  <p className="text-[10.5px] text-slate-500">Fill Rate</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2">
                  <p className="text-[14px] font-extrabold tabular-nums text-slate-900">
                    {n.ecpm}
                  </p>
                  <p className="text-[10.5px] text-slate-500">eCPM</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === "ad_settings") {
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={Settings}
          title="Ad Settings"
          subtitle="Configure AdMob App ID, AdSense Publisher ID, and frequency caps"
          onBack={onBack}
        />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await saveAdminGlobalSettings("public_ads", {
                adsEnabled,
                adMobAppId,
                adSensePublisherId: adSensePubId,
                globalAdCapPerScreen: Number(adCap) || 3,
              });
              toast.success("Monetization settings saved");
            } catch (err) {
              toast.error(err?.message || "Failed to save ad settings");
            }
          }}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
        >
          <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <span className="text-[13.5px] font-bold text-slate-800">
              Global Monetization Enabled
            </span>
            <input
              type="checkbox"
              checked={adsEnabled}
              onChange={(e) => setAdsEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#2563EB]"
            />
          </label>
          <div>
            <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
              Google AdMob App ID
            </label>
            <input
              type="text"
              value={adMobAppId}
              onChange={(e) => setAdMobAppId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[12.5px] text-slate-900 outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
              Google AdSense Publisher ID
            </label>
            <input
              type="text"
              value={adSensePubId}
              onChange={(e) => setAdSensePubId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[12.5px] text-slate-900 outline-none focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-bold text-slate-700">
              Max Ad Slots Per Screen
            </label>
            <input
              type="number"
              min={0}
              max={10}
              value={adCap}
              onChange={(e) => setAdCap(Number(e.target.value) || 0)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[13px] text-slate-900 outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-10 w-full rounded-xl bg-[#2563EB] text-[13.5px] font-bold text-white hover:bg-blue-700"
          >
            Save Ad Configuration
          </button>
        </form>
      </div>
    );
  }

  if (section === "advertisers" || section === "ad_campaigns") {
    const isCampaigns = section === "ad_campaigns";
    return (
      <div className="space-y-4">
        <AdminSectionHeader
          icon={isCampaigns ? Calendar : Briefcase}
          title={isCampaigns ? "Ad Campaigns" : "Advertisers"}
          subtitle={
            isCampaigns
              ? "Active sponsor & programmatic campaigns"
              : "Direct & programmatic advertiser accounts"
          }
          onBack={onBack}
        />
        <div className="space-y-2.5">
          {placements.map((p) => (
            <div
              key={p.placementId || p.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div>
                <p className="text-[14.5px] font-bold text-slate-900">
                  {p.brandTitle || p.name}
                </p>
                <p className="text-[12px] text-slate-500">
                  {p.network} · {p.screen} ({p.format})
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  p.status === "active"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {p.status === "active" ? "Running" : "Paused"}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const sectionTitle =
    section === "ads_dashboard"
      ? "Ads Dashboard"
      : section === "ad_management"
        ? "Ad Management"
        : section === "ad_analytics"
          ? "Ad Analytics"
          : "Ad Placements";

  const SectionIcon =
    section === "ad_analytics"
      ? BarChart3
      : section === "ads_dashboard"
        ? Megaphone
        : LayoutGrid;

  return (
    <div className="space-y-4">
      {/* Header matching Screenshot 3 */}
      <AdminSectionHeader
        icon={SectionIcon}
        title={sectionTitle}
        subtitle="Manage where ads appear in your app"
        onBack={onBack}
        rightAction={
          <button
            type="button"
            onClick={openCreateSheet}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-[13px] font-bold text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Create Placement
          </button>
        }
      />

      {/* 4-column Summary Metric Strip matching Screenshot 3 */}
      <div className="grid grid-cols-2 divide-x divide-slate-100 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs sm:grid-cols-4">
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-[#2563EB]">
            <Eye className="h-3.5 w-3.5" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            {formatCompact(totals.impressions)}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Impressions</p>
        </div>
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-violet-50 text-violet-600">
            <MousePointerClick className="h-3.5 w-3.5" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            {formatCompact(totals.clicks)}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Clicks</p>
        </div>
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <Activity className="h-3.5 w-3.5" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            {totals.ctr}%
          </p>
          <p className="text-[11px] font-medium text-slate-500">CTR</p>
        </div>
        <div className="px-2 text-center">
          <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <DollarSign className="h-3.5 w-3.5" />
          </div>
          <p className="text-[18px] font-extrabold tabular-nums text-slate-900">
            ${totals.revenue.toLocaleString()}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Revenue</p>
        </div>
      </div>

      {/* Search & Filter Row matching Screenshot 3 */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search placements..."
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] text-slate-900 outline-none focus:border-[#2563EB]"
          />
        </div>
        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) =>
              prev === "all" ? "active" : prev === "active" ? "inactive" : "all"
            )
          }
          title={`Filter: ${statusFilter}`}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[12px] font-bold text-slate-700 hover:bg-slate-50"
        >
          <Filter className="h-4 w-4 text-slate-500" />
          <span className="capitalize">{statusFilter}</span>
        </button>
      </div>

      {/* Placement Cards matching Screenshot 3 */}
      <div className="space-y-2.5">
        {filtered.map((item) => {
          const itemCtr =
            item.impressions > 0
              ? ((item.clicks / item.impressions) * 100).toFixed(1)
              : "0.0";
          const isActive = item.status === "active";
          return (
            <div
              key={item.placementId || item.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-2xs"
            >
              <div className="flex min-w-0 items-center gap-3">
                <MiniPhoneThumbnail format={item.format} />
                <div className="min-w-0">
                  <p className="truncate text-[14.5px] font-bold text-slate-900">
                    {item.name}
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-500">
                    {item.placementId}
                    {item.unitId ? ` · ${item.unitId}` : ""}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {item.screen} · {item.position} · {item.format}
                    </span>
                    <span className="inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[10.5px] font-bold text-[#2563EB]">
                      {item.network}
                    </span>
                    {item.placementId === "videos_screen_cover_ad" && (
                      <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-700">
                        Every 5 Videos Cover
                      </span>
                    )}
                    {item.placementId === "videos_inline_ad" && (
                      <span className="inline-block rounded-md bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                        Below Video Actions
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                <div className="text-right">
                  <button
                    type="button"
                    onClick={async () => {
                      await saveAdPlacement({
                        ...item,
                        status: isActive ? "inactive" : "active",
                      });
                      toast.success(
                        `${item.name} ${isActive ? "paused" : "activated"}`
                      );
                      onReload?.();
                    }}
                    className="inline-flex items-center gap-1.5 text-[12px] font-bold"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isActive ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                    />
                    <span className={isActive ? "text-emerald-600" : "text-slate-500"}>
                      {isActive ? "Active" : "Inactive"}
                    </span>
                  </button>
                  <p className="mt-1 text-[11px] tabular-nums text-slate-500">
                    {formatCompact(item.impressions)} imp · {itemCtr}% CTR
                  </p>
                </div>

                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => openEditSheet(item)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    aria-label="Edit placement"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAdPlacement(item.placementId || item.id);
                      toast.success("Ad placement removed");
                      onReload?.();
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50"
                    aria-label="Delete placement"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Ad Placement Bottom Sheet with Live Mobile Preview (Screenshot 3) */}
      {sheetOpen && (
        <div
          data-admin-panel="true"
          className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-200 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[18px] font-bold text-slate-900">
                {form.placementId && placements.some((p) => p.placementId === form.placementId)
                  ? "Edit Ad Placement"
                  : "Create Ad Placement"}
              </h3>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPlacement}>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                {/* Left Form Fields */}
                <div className="space-y-3 md:col-span-7">
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700">
                      Placement Name
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="Home Feed Banner"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13.5px] font-medium text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700">
                      Placement ID
                    </label>
                    <input
                      type="text"
                      value={form.placementId}
                      onChange={(e) =>
                        setForm({ ...form, placementId: e.target.value })
                      }
                      placeholder="home_feed_banner"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-[12.5px] text-slate-900 outline-none focus:border-[#2563EB] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700">
                      App Screen
                    </label>
                    <div className="relative">
                      <Home className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <select
                        value={form.screen}
                        onChange={(e) => setForm({ ...form, screen: e.target.value })}
                        className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-[13px] font-medium text-slate-900 outline-none"
                      >
                        {SCREENS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-slate-700">
                      Ad Format
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {FORMATS.map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setForm({ ...form, format: fmt })}
                          className={`rounded-xl py-2 text-[12.5px] font-bold transition-colors ${
                            form.format === fmt
                              ? "bg-[#2563EB] text-white"
                              : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700">
                      Display Position
                    </label>
                    <select
                      value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value })}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-900 outline-none"
                    >
                      {POSITIONS.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700">
                      Advertising Network
                    </label>
                    <select
                      value={form.network}
                      onChange={(e) => setForm({ ...form, network: e.target.value })}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-900 outline-none"
                    >
                      {NETWORKS.map((net) => (
                        <option key={net} value={net}>
                          {net}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={form.brandTitle}
                      onChange={(e) => setForm({ ...form, brandTitle: e.target.value })}
                      placeholder="Banner Title"
                      className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[12.5px] text-slate-900 outline-none"
                    />
                    <input
                      type="text"
                      value={form.ctaLabel}
                      onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                      placeholder="CTA Label"
                      className="h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[12.5px] text-slate-900 outline-none"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[13px] font-bold text-slate-800">Status</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={form.status === "active"}
                        onClick={() =>
                          setForm({
                            ...form,
                            status: form.status === "active" ? "inactive" : "active",
                          })
                        }
                        className={`relative inline-flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${
                          form.status === "active" ? "bg-[#2563EB]" : "bg-slate-300"
                        }`}
                      >
                        <span
                          className={`h-5 w-5 rounded-full bg-white shadow-2xs transition-transform ${
                            form.status === "active" ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                      <span className="text-[12.5px] font-semibold text-slate-700">
                        {form.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Live Mobile App Preview matching Screenshot 3 */}
                <div className="md:col-span-5">
                  <p className="mb-1.5 text-[12.5px] font-bold text-slate-800">
                    Preview
                  </p>
                  <div className="overflow-hidden rounded-[22px] border-[3px] border-slate-900 bg-[#121212] text-white shadow-lg">
                    <div className="flex items-center justify-between px-3 pt-2 text-[10px] font-semibold text-white/80">
                      <span>9:41</span>
                      <span>••• 5G</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                      <span className="flex items-center gap-1.5 text-[12px] font-extrabold">
                        <span className="text-[13px]">⚽</span> Scoreline Live
                      </span>
                      <Search className="h-3.5 w-3.5 text-white/75" />
                    </div>

                    <div className="space-y-2 p-2.5">
                      {form.position === "Full Screen" ? (
                        <div className="rounded-xl border border-emerald-400/40 bg-[#26262a] p-2.5 text-white">
                          <p className="text-[9px] font-bold uppercase text-emerald-400">
                            {form.network} · Every 5 Videos Cover
                          </p>
                          <p className="mt-1 text-[12px] font-bold leading-tight">
                            {form.brandTitle || "Your Brand Here"}
                          </p>
                          <div className="my-2 flex h-16 items-center justify-center rounded border border-emerald-400/50 bg-black text-[10px] text-white/75">
                            Fullscreen Video Ad Preview
                          </div>
                          <div className="rounded bg-white py-1 text-center text-[10px] font-bold text-slate-900">
                            {form.ctaLabel || "Learn More"}
                          </div>
                        </div>
                      ) : (
                        <>
                          {form.position === "Top of Screen" && (
                            <div className="rounded-xl bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#4F46E5] p-2.5 text-white">
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[9px] font-bold uppercase text-white/75">
                                    {form.network} · {form.format}
                                  </p>
                                  <p className="truncate text-[11px] font-extrabold">
                                    {form.brandTitle || "Your Brand Here"}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[9.5px] font-bold text-[#4F46E5]">
                                  {form.ctaLabel || "Learn More"}
                                </span>
                              </div>
                            </div>
                          )}

                          <div className="overflow-hidden rounded-xl bg-[#1E1E1E]">
                            <img
                              src="https://media.base44.com/images/public/6af8add573a9324f724228da/d02554269_generated_image.png"
                              alt="Matchday preview"
                              className="h-20 w-full object-cover"
                            />
                            <div className="p-2">
                              <p className="text-[11px] font-bold leading-snug text-white">
                                Man City eye summer reinforcements
                              </p>
                              <p className="mt-0.5 text-[9.5px] text-white/60">
                                2h ago · {form.screen}
                              </p>
                            </div>
                          </div>

                          {form.position !== "Top of Screen" && (
                            <div className="rounded-xl bg-gradient-to-r from-[#5B21B6] via-[#6D28D9] to-[#4F46E5] p-2.5 text-white">
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[9px] font-bold uppercase text-white/75">
                                    {form.network} · {form.format}
                                  </p>
                                  <p className="truncate text-[11px] font-extrabold">
                                    {form.brandTitle || "Your Brand Here"}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[9.5px] font-bold text-[#4F46E5]">
                                  {form.ctaLabel || "Learn More"}
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] text-[14px] font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {saving ? "Saving Placement..." : "Create Placement"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
