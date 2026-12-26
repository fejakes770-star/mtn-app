import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Database,
  Globe,
  MessageSquare,
  Moon,
  Newspaper,
  Palette,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import {
  loadUserSettings,
  saveUserSettings,
} from "@/src/data/userActivityStore";
import { getAllCachedWebsiteArticles } from "@/src/data/mfnWebsiteApi";
import { SUPPORTED_LANGUAGES } from "@/src/data/translationCatalog";
import { PWAInstallButton } from "@/src/components/football/PWAInstallButton";
import PhoenixNotificationCard from "@/src/components/football/PhoenixNotificationCard";
import {
  getFcmSyncStatus,
  getNotificationPermissionStatus,
  registerAndSyncFcmToken,
  subscribeFcmStatus,
} from "@/src/lib/fcmMessaging";
import { useAppearance } from "@/src/lib/appearance";
import { useTranslation } from "@/src/lib/i18n";

function ToggleSwitch({ checked, onChange, disabled = false, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      data-preserve-dark="true"
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
        disabled ? "cursor-not-allowed opacity-45" : "cursor-pointer"
      } ${checked ? "bg-[#16a34a]" : "toggle-track-off bg-[#2C2C2C]"}`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

function SettingRow({
  icon: Icon,
  title,
  description,
  checked,
  onChange,
  disabled = false,
}) {
  return (
    <div className="flex min-h-[60px] items-center justify-between gap-3 bg-[#1E1E1E] px-4 py-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-[#22c55e]">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-bold text-white">{title}</p>
          {description && (
            <p className="mt-0.5 text-[12px] leading-snug text-white/60">
              {description}
            </p>
          )}
        </div>
      </div>
      <ToggleSwitch
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        label={title}
      />
    </div>
  );
}

export default function SettingsPage({ user, onBack, onSelectArticle }) {
  const { language, setLanguage, t } = useTranslation();
  const { isLight, setTheme, headerStyle, setHeaderStyle } = useAppearance();
  const [settings, setSettings] = useState(() => loadUserSettings());
  const [browserPermission, setBrowserPermission] = useState(() =>
    getNotificationPermissionStatus()
  );
  const [fcmStatus, setFcmStatus] = useState(() => getFcmSyncStatus());
  const [syncingFcm, setSyncingFcm] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);

  useEffect(() => {
    const unsub = subscribeFcmStatus(() => {
      setFcmStatus(getFcmSyncStatus());
      setBrowserPermission(getNotificationPermissionStatus());
    });
    return unsub;
  }, []);

  const previewArticles = useMemo(() => {
    const list = getAllCachedWebsiteArticles().filter((a) => a?.title);
    if (list.length > 0) return list.slice(0, 12);
    return [
      {
        id: "",
        title: "Matchday breaking alerts and transfer news appear in this style",
        category: "Breaking News",
        image: "",
        timeAgo: "now",
      },
    ];
  }, []);

  const activePreview = previewArticles[previewIdx % previewArticles.length];

  const updateSetting = (key, value, message) => {
    const next = saveUserSettings({ [key]: value }, user?.uid || null);
    setSettings(next);
    if (message) toast(message);
  };

  const handleRequestBrowserPush = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      toast("Browser notifications are not supported on this device");
      return;
    }
    setSyncingFcm(true);
    try {
      const result = await registerAndSyncFcmToken({
        user,
        settings,
        requestPermission: true,
      });
      setFcmStatus(result);
      setBrowserPermission(getNotificationPermissionStatus());
      if (result.reason === "ok") {
        toast.success("Push alerts enabled and synced to Firestore!");
      } else if (result.reason === "missing_vapid_key") {
        toast("Permission allowed. Add VITE_FIREBASE_VAPID_KEY to issue web FCM tokens.");
      } else if (result.reason === "signed_out") {
        toast("Sign in to sync push preferences and device tokens to Firestore.");
      } else if (result.reason === "permission_denied") {
        toast("Notification permission was not granted.");
      } else {
        toast("Notification preferences updated.");
      }
    } catch {
      toast("Could not update notification permission.");
    } finally {
      setSyncingFcm(false);
    }
  };

  const handleClearMediaCaches = async () => {
    try {
      if (typeof window !== "undefined" && "caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      toast.success("Temporary browser caches cleared (your profile & saved items were kept)");
    } catch {
      toast("Cache cleared");
    }
  };

  return (
    <div className="min-h-screen bg-[#121212] text-white">
      <div className="mx-auto w-full max-w-[480px] pb-16">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.06] bg-[#121212] px-3">
          <button
            type="button"
            aria-label="Back"
            onClick={onBack}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white transition hover:bg-white/10"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="font-heading text-[18px] font-extrabold">Settings</h1>
          <div className="w-11" />
        </header>

        {/* Appearance: White / Dark Screen Mode & Header Style */}
        <section className="border-b-4 border-[#121212]">
          <div className="bg-[#161616] px-4 py-2.5">
            <h2 className="text-[11.5px] font-extrabold uppercase tracking-wider text-white/60">
              Appearance
            </h2>
          </div>

          <div className="divide-y divide-[#121212]">
            <SettingRow
              icon={Moon}
              title="Dark theme"
              description="Switch between Dark mode and crisp White screen mode across the entire app"
              checked={!isLight}
              onChange={(checked) => {
                setTheme(checked ? "dark" : "light", user?.uid || null);
                setSettings(loadUserSettings());
                toast(checked ? t("Dark theme") : t("Light theme"));
              }}
            />

            <div className="bg-[#1E1E1E] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <Palette className="h-4 w-4 text-[#22c55e]" />
                <p className="text-[14px] font-bold text-white">Header Style</p>
              </div>
              <p className="mt-0.5 text-[12px] text-white/60">
                Choose Default, Green, or Red for all app headers
              </p>
              <div
                data-pill-surface="true"
                className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#121212] p-1"
              >
                {[
                  { value: "default", label: "Default", activeClass: "bg-[#16a34a] text-white" },
                  { value: "green", label: "Green", activeClass: "bg-[#16a34a] text-white" },
                  { value: "red", label: "Red", activeClass: "bg-[#dc2626] text-white" },
                ].map((opt) => {
                  const active = headerStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setHeaderStyle(opt.value, user?.uid || null);
                        setSettings(loadUserSettings());
                        toast(`${t("Header Style")}: ${t(opt.label)}`);
                      }}
                      className={`min-h-[40px] rounded-lg text-[13px] font-bold transition ${
                        active ? opt.activeClass : "text-white/75 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Language & Instant Translation */}
        <section className="border-b-4 border-[#121212]">
          <div className="flex items-center justify-between bg-[#161616] px-4 py-2.5">
            <h2 className="text-[11.5px] font-extrabold uppercase tracking-wider text-white/60">
              Language &amp; Translation
            </h2>
            <span data-no-translate="true" className="text-[11.5px] font-bold text-[#22c55e]">
              {language}
            </span>
          </div>

          <div className="bg-[#1E1E1E] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-[#22c55e]" />
              <p className="text-[13.5px] font-bold text-white">
                Instant App &amp; News Language
              </p>
            </div>
            <p className="mt-0.5 text-[12px] text-white/60">
              Selecting any language translates all news stories and text across the app immediately.
            </p>
            <div
              data-no-translate="true"
              className="mt-3 grid max-h-[210px] grid-cols-2 gap-1.5 overflow-y-auto pr-1"
            >
              {SUPPORTED_LANGUAGES.map((item) => {
                const active = language === item.label;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setLanguage(item.label, user?.uid || null);
                      setSettings(loadUserSettings());
                      toast(`${t("Language")}: ${item.label}`);
                    }}
                    className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[12.5px] font-bold transition ${
                      active
                        ? "bg-[#16a34a] text-white"
                        : "border border-white/[0.08] bg-[#121212] text-white/80 hover:bg-[#262626]"
                    }`}
                    data-pill-surface={active ? undefined : "true"}
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <span>{item.flag}</span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Notifications Master & Followed-Teams Filter */}
        <section className="border-b-4 border-[#121212]">
          <div className="bg-[#161616] px-4 py-2.5">
            <h2 className="text-[11.5px] font-extrabold uppercase tracking-wider text-white/60">
              Notifications
            </h2>
          </div>

          <div className="divide-y divide-[#121212]">
            <SettingRow
              icon={Bell}
              title="Enable Notifications"
              description="Master toggle for live goals, kick-off reminders, news, and chat alerts"
              checked={settings.enabled}
              onChange={(val) =>
                updateSetting(
                  "enabled",
                  val,
                  val ? "Notifications enabled" : "All notifications paused"
                )
              }
            />

            <SettingRow
              icon={Shield}
              title="Followed Teams Only"
              description="Only receive match & news notifications for clubs and players' clubs you follow"
              checked={settings.followedTeamsOnly}
              disabled={!settings.enabled}
              onChange={(val) =>
                updateSetting(
                  "followedTeamsOnly",
                  val,
                  val
                    ? "Notifications restricted to followed teams only"
                    : "Receiving notifications for all top matches"
                )
              }
            />
          </div>

          <div className="border-t border-[#121212] bg-[#1E1E1E] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-white">
                  Device Push &amp; FCM Sync
                </p>
                <p className="text-[11.5px] text-white/60">
                  Permission:{" "}
                  <span className="font-semibold text-[#22c55e]">
                    {browserPermission === "granted"
                      ? "Allowed"
                      : browserPermission === "denied"
                        ? "Blocked in browser"
                        : browserPermission === "default"
                          ? "Not requested"
                          : "In-app alerts only"}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-white/50">
                  Cloud status:{" "}
                  {fcmStatus.synced
                    ? "Token & preferences synced to Firestore"
                    : fcmStatus.reason === "missing_vapid_key"
                      ? "Preferences synced (add VITE_FIREBASE_VAPID_KEY for web push)"
                      : fcmStatus.reason === "signed_out"
                        ? "Sign in to sync device token to Firestore"
                        : "Ready to sync"}
                </p>
              </div>
              {browserPermission !== "unsupported" && (
                <button
                  type="button"
                  disabled={syncingFcm}
                  onClick={handleRequestBrowserPush}
                  className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#16a34a] px-3.5 text-[12px] font-bold text-white disabled:opacity-60"
                >
                  {browserPermission === "granted" ? (
                    <>
                      <RefreshCw className={`h-3.5 w-3.5 ${syncingFcm ? "animate-spin" : ""}`} />
                      <span>Sync</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Allow</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="mt-3.5 border-t border-white/[0.06] pt-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-white/55">
                Notification Card Preview
              </p>
              <PhoenixNotificationCard
                headline={activePreview.title}
                matchTag={activePreview.category || activePreview.sourceName || "Breaking News"}
                imageUrl={activePreview.image || ""}
                timestampLabel={activePreview.timeAgo || "now"}
                onRefresh={() => setPreviewIdx((i) => i + 1)}
                onOpen={() => {
                  if (activePreview?.id && onSelectArticle) {
                    onSelectArticle(activePreview);
                  } else {
                    toast("Latest breaking stories will open right inside the reader.");
                  }
                }}
              />
            </div>
          </div>
        </section>

        {/* Alert Categories */}
        <section className="border-b-4 border-[#121212]">
          <div className="bg-[#161616] px-4 py-2.5">
            <h2 className="text-[11.5px] font-extrabold uppercase tracking-wider text-white/60">
              Alert Categories
            </h2>
          </div>

          <div className="divide-y divide-[#121212]">
            <SettingRow
              icon={BellRing}
              title="Goals & Live Score Alerts"
              description="Instant alerts for goals, red cards, half-time, and full-time"
              checked={settings.goalsAndKickoff}
              disabled={!settings.enabled}
              onChange={(val) => updateSetting("goalsAndKickoff", val)}
            />
            <SettingRow
              icon={Bell}
              title="Match Kick-off Reminders"
              description="Notify 15 minutes before followed or bell-starred matches kick off"
              checked={settings.matchReminders}
              disabled={!settings.enabled}
              onChange={(val) => updateSetting("matchReminders", val)}
            />
            <SettingRow
              icon={Newspaper}
              title="Breaking News & Transfers"
              description="Major transfer confirmations and headline breaking stories"
              checked={settings.breakingNews}
              disabled={!settings.enabled}
              onChange={(val) => updateSetting("breakingNews", val)}
            />
            <SettingRow
              icon={Video}
              title="Highlight Videos"
              description="New match highlights uploaded for your leagues"
              checked={settings.videoHighlights}
              disabled={!settings.enabled}
              onChange={(val) => updateSetting("videoHighlights", val)}
            />
            <SettingRow
              icon={MessageSquare}
              title="Match Chat & Reactions"
              description="Activity alerts for matchday chat rooms you joined"
              checked={settings.chatAlerts}
              disabled={!settings.enabled}
              onChange={(val) => updateSetting("chatAlerts", val)}
            />
          </div>
        </section>

        {/* Match Feed & Offline Preferences */}
        <section className="border-b-4 border-[#121212]">
          <div className="bg-[#161616] px-4 py-2.5">
            <h2 className="text-[11.5px] font-extrabold uppercase tracking-wider text-white/60">
              Match Feed & Offline Data
            </h2>
          </div>

          <div className="bg-[#1E1E1E] px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <Sliders className="h-4 w-4 text-[#22c55e]" />
              <p className="text-[14px] font-bold text-white">Default Matches Tab</p>
            </div>
            <p className="mt-0.5 text-[12px] text-white/60">
              Choose which match list opens first when tapping Matches
            </p>
            <div
              data-pill-surface="true"
              className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.08] bg-[#121212] p-1"
            >
              {["All", "Follow", "Top"].map((tabName) => {
                const active = settings.defaultMatchTab === tabName;
                return (
                  <button
                    key={tabName}
                    type="button"
                    onClick={() =>
                      updateSetting("defaultMatchTab", tabName, `Default match tab set to ${tabName}`)
                    }
                    className={`min-h-[40px] rounded-lg text-[13px] font-bold transition ${
                      active ? "bg-[#16a34a] text-white" : "text-white/75 hover:text-white"
                    }`}
                  >
                    {tabName}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[#121212] border-t border-[#121212]">
            <SettingRow
              icon={Database}
              title="Automatic Offline Sync"
              description="Preload squad rosters, match centers, and cartoon avatars for fast offline browsing"
              checked={settings.offlineAutoSync}
              onChange={(val) => updateSetting("offlineAutoSync", val)}
            />
            <div className="flex items-center justify-between gap-3 bg-[#1E1E1E] px-4 py-3.5">
              <div>
                <p className="text-[14px] font-bold text-white">Clear Temporary Cache</p>
                <p className="text-[12px] text-white/60">
                  Keeps your account, followed clubs, saved items, and history
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearMediaCaches}
                className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#2A2A2A] px-3.5 text-[12.5px] font-bold text-white hover:bg-[#333333]"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                <span>Clear</span>
              </button>
            </div>
            <div className="bg-[#1E1E1E] px-4 py-3.5">
              <PWAInstallButton />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
