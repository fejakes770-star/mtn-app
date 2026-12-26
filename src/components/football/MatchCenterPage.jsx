import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  BarChart3,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudSun,
  FileText,
  Landmark,
  MessageSquare,
  MessagesSquare,
  Mountain,
  Play,
  Shield,
  Sparkles,
  Star,
  Thermometer,
  Trophy,
  User,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import stadiumNightBg from "@/src/assets/images/match_stadium_night_1795440157643.jpg";
import LiveMatchPitchCanvas from "@/src/components/football/LiveMatchPitchCanvas";
import MatchChatSection from "@/src/components/football/MatchChatSection";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { subscribeLiveSyncEvents } from "@/src/data/liveSyncClient";
import {
  fetchMatchCenterData,
  getCachedMatchCenter,
  loadMatchAlerts,
  normalizeMatchCenterInput,
  subscribeMatchAlerts,
  toggleMatchAlert,
  warmMatchCenterImages,
} from "@/src/data/offlineMatchStore";
import {
  areStaticImagesWarm,
  ensureImageUrlsOffline,
  getResolvedMemberPhoto,
  subscribeOfflinePhotos,
  warmStaticImages,
} from "@/src/data/offlinePhotoStore";
import { useHorizontalTabSwipe } from "@/src/hooks/useHorizontalTabSwipe";
import { useStatusBarSplash } from "@/src/hooks/useStatusBarSplash";

const CENTER_TABS = [
  { key: "Game cast", label: "Game cast", icon: Play },
  { key: "Lineups", label: "Lineups", icon: Users },
  { key: "Chat", label: "Chat", icon: MessagesSquare },
  { key: "Team stats", label: "Team stats", icon: BarChart3 },
  { key: "Commentary", label: "Commentary", icon: MessageSquare },
  { key: "Odds", label: "Odds", icon: FileText },
];

const TAB_KEYS = CENTER_TABS.map((t) => t.key);

const DEFAULT_STADIUM_NIGHT_HEX = "#081216";
const LIVE_PITCH_TOP_HEX = "#10280b";

const CLUBS_BY_NAME = new Map(
  ALL_FOLLOW_CLUBS.map((c) => [c.name.toLowerCase().trim(), c])
);

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function CrestImage({ logo, name, className = "h-14 w-14" }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [logo]);

  const resolvedLogo = logo ? getResolvedMemberPhoto(logo) || logo : "";

  if (!resolvedLogo || failed) {
    return (
      <span
        className={`flex ${className} shrink-0 items-center justify-center rounded-full bg-white/15 text-[15px] font-extrabold text-white`}
      >
        {getInitials(name)}
      </span>
    );
  }
  return (
    <img
      src={resolvedLogo}
      alt={name}
      loading="eager"
      decoding="sync"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} shrink-0 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]`}
    />
  );
}

function resolveClubForNavigation(teamObj, competition) {
  if (!teamObj?.name) return null;
  const lower = teamObj.name.toLowerCase().trim();
  const matched =
    CLUBS_BY_NAME.get(lower) ||
    ALL_FOLLOW_CLUBS.find(
      (c) =>
        lower.includes(c.name.toLowerCase()) || c.name.toLowerCase().includes(lower)
    );
  if (matched) return matched;
  return {
    id:
      teamObj.id ||
      (teamObj.externalId
        ? `ext-${teamObj.externalId}`
        : `club-${lower.replace(/[^a-z0-9]+/g, "-")}`),
    externalId: teamObj.externalId || "",
    name: teamObj.name,
    logo: teamObj.logo || "",
    league: competition || "League",
    clubColor: teamObj.color || "#085098",
  };
}

function formatFallbackDate(norm) {
  if (norm?.utcTime) {
    const ts = Date.parse(norm.utcTime);
    if (!Number.isNaN(ts)) {
      return new Date(ts).toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
  }
  if (norm?.dateKey && /^\d{8}$/.test(norm.dateKey)) {
    const y = Number(norm.dateKey.slice(0, 4));
    const m = Number(norm.dateKey.slice(4, 6)) - 1;
    const d = Number(norm.dateKey.slice(6, 8));
    return new Date(Date.UTC(y, m, d)).toLocaleDateString("en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  return "Matchday";
}

function formatFallbackKickoff(norm) {
  if (norm?.utcTime) {
    const ts = Date.parse(norm.utcTime);
    if (!Number.isNaN(ts)) {
      return new Date(ts).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    }
  }
  return norm?.statusLabel || "TBD";
}

function SoccerBallIcon({ className = "h-3.5 w-3.5 text-white" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <polygon
        points="12,7.2 15.8,9.9 14.3,14.4 9.7,14.4 8.2,9.9"
        fill="currentColor"
      />
      <path
        d="M12 2.5v4.7M21.1 9.1l-5.3.8M17.6 19.8l-3.3-5.4M6.4 19.8l3.3-5.4M2.9 9.1l5.3.8"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function FormChip({ code }) {
  const c = String(code || "").toUpperCase();
  const color =
    c === "W"
      ? "bg-[#16a34a] text-white"
      : c === "L"
        ? "bg-[#dc2626] text-white"
        : "bg-[#64748b] text-white";
  return (
    <span
      data-preserve-dark="true"
      className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-extrabold ${color}`}
    >
      {c || "-"}
    </span>
  );
}

function StatComparisonSection({ stats, title = "Match Statistics" }) {
  if (!Array.isArray(stats) || stats.length === 0) return null;
  const uniqueStats = [];
  const seen = new Set();
  for (const st of stats) {
    const k = String(st?.key || st?.label || "");
    if (!k || seen.has(k)) continue;
    seen.add(k);
    uniqueStats.push(st);
  }
  if (uniqueStats.length === 0) return null;
  return (
    <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
      <div className="flex items-center gap-2.5 border-b border-[#121212] px-4 py-3">
        <BarChart3 className="h-4.5 w-4.5 text-[#22c55e]" />
        <h2 className="font-heading text-[15px] font-extrabold text-white">
          {title}
        </h2>
      </div>

      <div className="divide-y divide-[#121212]/70 px-4 py-1">
        {uniqueStats.map((st, idx) => (
          <div key={`${st.key || st.label}-${idx}`} className="py-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px] font-bold tabular-nums">
              <span className="min-w-[46px] text-left text-white">{st.homeVal}</span>
              <span className="truncate text-center text-[12px] font-medium text-white/80">
                {st.label}
              </span>
              <span className="min-w-[46px] text-right text-white">{st.awayVal}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div data-stat-track="true" className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="ml-auto h-full rounded-full bg-[#22c55e] transition-all duration-500"
                  style={{ width: `${Math.max(4, st.homePct ?? 50)}%` }}
                />
              </div>
              <div data-stat-track="true" className="h-2 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="stat-bar-away h-full rounded-full bg-white/85 transition-all duration-500"
                  style={{ width: `${Math.max(4, st.awayPct ?? 50)}%` }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function getPitchRatingBadgeClass(ratingStr, isMotm = false) {
  const val = parseFloat(ratingStr);
  if (isMotm) return "bg-[#f59e0b] text-white ring-1 ring-[#fde047]";
  if (Number.isNaN(val)) return "bg-[#1f2937]/90 text-white";
  if (val >= 8.0) return "bg-[#f59e0b] text-white";
  if (val >= 6.0) return "bg-[#1f2937]/90 text-white";
  return "bg-[#6b7280]/90 text-white";
}

function PitchAvatar({ photoUrl, name, shirtNumber, teamColor, sizeClass = "h-11 w-11", revealMedia = true }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  const resolvedPhoto = photoUrl ? getResolvedMemberPhoto(photoUrl) : "";
  const srcToUse = resolvedPhoto === "" ? "" : resolvedPhoto || photoUrl;

  if (!revealMedia || !srcToUse || failed) {
    return (
      <span
        className={`flex ${sizeClass} items-center justify-center rounded-full border-[2.5px] bg-[#1e293b] text-[12px] font-extrabold text-white shadow-md`}
        style={{ borderColor: teamColor || "#dc2626" }}
      >
        {shirtNumber || getInitials(name)}
      </span>
    );
  }

  return (
    <img
      src={srcToUse}
      alt={name}
      loading="eager"
      decoding="sync"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} rounded-full border-[2.5px] bg-white object-cover object-top shadow-md`}
      style={{ borderColor: teamColor || "#dc2626" }}
    />
  );
}

function VerticalPitchNode({ player, teamColor, onClick, topPct, leftPct, revealMedia = true }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ left: `${leftPct}%`, top: `${topPct}%` }}
      className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none"
    >
      <div className="relative">
        <PitchAvatar
          photoUrl={player.photoUrl}
          name={player.name}
          shirtNumber={player.shirtNumber}
          teamColor={teamColor}
          revealMedia={revealMedia}
        />

        {/* Captain yellow C badge (top-left) */}
        {player.isCaptain && (
          <span className="absolute -left-1 -top-1 flex h-[17px] w-[17px] items-center justify-center rounded-full bg-[#facc15] text-[9.5px] font-black text-black shadow">
            C
          </span>
        )}

        {/* Right-side red sub-off arrow + minute */}
        {player.subbedOut && (
          <span className="absolute -right-9 top-0.5 flex items-center gap-0.5 rounded-full bg-black/45 px-1 py-0.5 text-[10px] font-bold text-white tabular-nums backdrop-blur-[1px]">
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#ef4444] text-white">
              <ArrowDown className="h-2.5 w-2.5 stroke-[3]" />
            </span>
            {player.subMinute ? `${player.subMinute}'` : ""}
          </span>
        )}

        {/* Bottom-left Goal / Assist / Card indicator */}
        {(player.goals > 0 || player.assists > 0 || player.yellowCards > 0 || player.redCard) && (
          <div className="absolute -bottom-0.5 -left-1.5 flex items-center gap-0.5">
            {player.goals > 0 && (
              <span className="relative flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white text-black shadow">
                <SoccerBallIcon className="h-3.5 w-3.5 text-black" />
                {player.goals > 1 && (
                  <span className="ml-[1px] text-[8.5px] font-black leading-none">
                    {player.goals}
                  </span>
                )}
              </span>
            )}
            {player.assists > 0 && (
              <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-white/95 px-1 text-[8.5px] font-black text-[#0f172a] shadow">
                A{player.assists > 1 ? player.assists : ""}
              </span>
            )}
            {player.redCard ? (
              <span className="h-3.5 w-2.5 rounded-[2px] border border-white bg-[#dc2626] shadow" />
            ) : player.yellowCards > 0 ? (
              <span className="h-3.5 w-2.5 rounded-[2px] border border-white bg-[#eab308] shadow" />
            ) : null}
          </div>
        )}

        {/* Bottom-right black circular shirt number */}
        {player.shirtNumber && (
          <span className="absolute -bottom-0.5 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-white/90 bg-[#111111] text-[9.5px] font-extrabold text-white tabular-nums shadow">
            {player.shirtNumber}
          </span>
        )}
      </div>

      {/* Player Name */}
      <span className="mt-1 max-w-[78px] truncate text-[11px] font-bold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
        {player.shortName || player.name}
      </span>

      {/* Rating Pill (Gold w/ star for MOTM, amber >=8, dark slate >=6) */}
      {player.rating && (
        <span
          className={`mt-0.5 inline-flex items-center gap-0.5 rounded-full px-2 py-[1px] text-[10.5px] font-extrabold leading-tight tabular-nums shadow ${getPitchRatingBadgeClass(
            player.rating,
            player.isMotm
          )}`}
        >
          {player.isMotm && <Star className="h-2.5 w-2.5 fill-white text-white" />}
          {player.rating}
        </span>
      )}
    </button>
  );
}

function LineupPlayerRow({ player, teamColor, onClick, revealMedia = true }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [player?.photoUrl]);

  const resolvedPhoto = player?.photoUrl ? getResolvedMemberPhoto(player.photoUrl) : "";
  const srcToUse = resolvedPhoto === "" ? "" : resolvedPhoto || player?.photoUrl;

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.03]"
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="w-6 shrink-0 text-center text-[12.5px] font-extrabold text-white/60 tabular-nums">
          {player.shirtNumber || "—"}
        </span>

        <span
          className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10"
          style={
            !revealMedia || !srcToUse || imgFailed
              ? { backgroundColor: teamColor || "#262626" }
              : undefined
          }
        >
          {revealMedia && srcToUse && !imgFailed ? (
            <img
              src={srcToUse}
              alt={player.name}
              loading="eager"
              decoding="sync"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full bg-white object-cover object-top"
            />
          ) : (
            <span className="text-[11px] font-extrabold text-white">
              {getInitials(player.name)}
            </span>
          )}
        </span>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[13.5px] font-bold text-white">
              {player.name}
            </span>
            {player.isCaptain && (
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#facc15] text-[9px] font-black text-black">
                C
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-white/55">
            {player.position && <span>Pos {player.position}</span>}
            {player.goals > 0 && (
              <span className="inline-flex items-center gap-0.5 font-bold text-[#4ade80]">
                <SoccerBallIcon className="h-3 w-3 text-[#22c55e]" />
                {player.goals > 1 ? `×${player.goals}` : "Goal"}
              </span>
            )}
            {player.assists > 0 && (
              <span className="font-bold text-sky-300">
                {player.assists > 1 ? `${player.assists} Assists` : "Assist"}
              </span>
            )}
            {player.yellowCards > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <span className="h-2.5 w-2 rounded-[1px] bg-[#eab308]" />
                Yellow
              </span>
            )}
            {player.redCard && (
              <span className="inline-flex items-center gap-1 text-red-400">
                <span className="h-2.5 w-2 rounded-[1px] bg-[#dc2626]" />
                Red
              </span>
            )}
            {player.subbedOut && (
              <span className="inline-flex items-center gap-0.5 text-red-300/90 tabular-nums">
                <ArrowDown className="h-3 w-3" />
                {player.subMinute ? `${player.subMinute}'` : "Off"}
              </span>
            )}
            {player.subbedIn && (
              <span className="inline-flex items-center gap-0.5 text-[#4ade80] tabular-nums">
                <ArrowUp className="h-3 w-3" />
                {player.subMinute ? `${player.subMinute}'` : "On"}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {player.rating ? (
          <span
            data-preserve-dark="true"
            className={`inline-flex min-w-[36px] items-center justify-center gap-0.5 rounded-full px-2 py-0.5 text-center text-[11.5px] font-extrabold tabular-nums ${getPitchRatingBadgeClass(
              player.rating,
              player.isMotm
            )}`}
          >
            {player.isMotm && <Star className="h-2.5 w-2.5 fill-white text-white" />}
            {player.rating}
          </span>
        ) : null}
        <ChevronRight className="h-4 w-4 text-white/30" />
      </div>
    </button>
  );
}

export default function MatchCenterPage({
  match,
  onBack,
  onOpenClubProfile,
  onOpenPlayerProfile,
}) {
  const norm = useMemo(() => normalizeMatchCenterInput(match), [match]);
  const [activeTab, setActiveTab] = useState("Game cast");
  const [pitchViewSide, setPitchViewSide] = useState("home"); // "home" | "away" | "full"
  const [stadiumTopHex, setStadiumTopHex] = useState(DEFAULT_STADIUM_NIGHT_HEX);
  const [photoVersion, setPhotoVersion] = useState(0);
  const [centerData, setCenterData] = useState(() =>
    norm ? getCachedMatchCenter(norm.id) : null
  );
  const [loading, setLoading] = useState(() =>
    norm ? !getCachedMatchCenter(norm.id) : false
  );
  const [matchAlerts, setMatchAlerts] = useState(() => loadMatchAlerts());
  const [heroMediaReady, setHeroMediaReady] = useState(() =>
    areStaticImagesWarm(
      [stadiumNightBg, norm?.homeLogo, norm?.awayLogo].filter(Boolean)
    )
  );
  const [lineupMediaReady, setLineupMediaReady] = useState(false);

  const heroRef = useRef(null);
  const tabRefs = useRef({});

  useEffect(() => {
    const unsubAlerts = subscribeMatchAlerts((next) => setMatchAlerts(new Set(next)));
    const unsubPhotos = subscribeOfflinePhotos(() => setPhotoVersion((v) => v + 1));
    return () => {
      unsubAlerts();
      unsubPhotos();
    };
  }, []);

  useEffect(() => {
    setActiveTab("Game cast");
    setPitchViewSide("home");
    if (!norm) return undefined;
    const cached = getCachedMatchCenter(norm.id);
    setCenterData(cached);
    if (cached) warmMatchCenterImages(cached);
    setLoading(!cached);

    const controller = new AbortController();
    fetchMatchCenterData(match, false, controller.signal)
      .then((fresh) => {
        if (fresh) {
          setCenterData(fresh);
          warmMatchCenterImages(fresh);
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [match, norm]);

  void photoVersion;

  const effectiveState =
    centerData?.state ||
    (norm?.status === "live"
      ? "live"
      : norm?.status === "finished"
        ? "finished"
        : "scheduled");

  // Sample top sky/stadium pixels from stadiumNightBg so the device status bar matches accurately
  const handleStadiumImageLoad = useCallback((e) => {
    try {
      const img = e.currentTarget;
      const canvas = document.createElement("canvas");
      canvas.width = 16;
      canvas.height = 4;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 16, 4);
      const data = ctx.getImageData(0, 0, 16, 4).data;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      const count = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        rSum += data[i];
        gSum += data[i + 1];
        bSum += data[i + 2];
      }
      // Blend with dark top scrim (approx 72% top darkness) to match visible top edge
      const blend = 0.28;
      const r = Math.round((rSum / count) * blend + 7 * (1 - blend));
      const g = Math.round((gSum / count) * blend + 15 * (1 - blend));
      const b = Math.round((bSum / count) * blend + 20 * (1 - blend));
      const hex = `#${r.toString(16).padStart(2, "0")}${g
        .toString(16)
        .padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
      setStadiumTopHex(hex);
    } catch {
      // Fallback to DEFAULT_STADIUM_NIGHT_HEX
    }
  }, []);

  const stadiumStatusBarColor =
    effectiveState === "live" ? LIVE_PITCH_TOP_HEX : stadiumTopHex;

  // Deflect stadium background color to the installed device's status bar (theme-color)
  const { isPinned } = useStatusBarSplash(heroRef, stadiumStatusBarColor);

  // Live monitoring loop (ESPN + FotMob) every 8 seconds while match is live
  useEffect(() => {
    if (!norm || effectiveState !== "live") return undefined;
    const pollId = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden")
        return;
      void fetchMatchCenterData(match, true).then((fresh) => {
        if (fresh) setCenterData(fresh);
      });
    }, 8000);

    const unsubSync = subscribeLiveSyncEvents(() => {
      void fetchMatchCenterData(match, true).then((fresh) => {
        if (fresh) setCenterData(fresh);
      });
    });

    return () => {
      clearInterval(pollId);
      unsubSync();
    };
  }, [effectiveState, match, norm]);

  // Keep active linear tab button scrolled into view on tab changes / swipes
  useEffect(() => {
    const btn = tabRefs.current[activeTab];
    if (btn && typeof btn.scrollIntoView === "function") {
      btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [activeTab]);

  const { dragOffset, swipeHandlers } = useHorizontalTabSwipe(
    TAB_KEYS,
    activeTab,
    setActiveTab
  );

  const handleToggleAlert = useCallback(() => {
    if (!norm) return;
    const next = toggleMatchAlert(norm.id);
    toast(
      next.has(norm.id)
        ? `Match alerts enabled: ${norm.homeShort} vs ${norm.awayShort}`
        : "Match alert removed"
    );
  }, [norm]);

  if (!norm) return null;

  const homeTeam = centerData?.home || {
    name: norm.homeName,
    shortName: norm.homeShort,
    logo: norm.homeLogo,
    score: norm.homeScore,
    color: "#dc2626",
    form: [],
    formation: "",
  };
  const awayTeam = centerData?.away || {
    name: norm.awayName,
    shortName: norm.awayShort,
    logo: norm.awayLogo,
    score: norm.awayScore,
    color: "#2563eb",
    form: [],
    formation: "",
  };

  const competitionText = centerData?.competition || norm.competition;
  const roundText = centerData?.roundLabel || norm.roundLabel;
  const dateText = centerData?.dateFormatted || formatFallbackDate(norm);
  const kickoffText = centerData?.kickoffFormatted || formatFallbackKickoff(norm);
  const venueName = centerData?.venue?.name || "";
  const venueCity = centerData?.venue?.city || "";
  const refereeName = centerData?.referee || "";
  const goalScorers =
    centerData?.goalScorers?.length > 0
      ? centerData.goalScorers
      : norm.goalScorers || [];
  const homeScorers = goalScorers.filter((g) => g.teamSide === "home");
  const awayScorers = goalScorers.filter((g) => g.teamSide === "away");
  const events = centerData?.events || [];
  const stats = centerData?.stats || [];
  const commentary = centerData?.commentary || [];
  const odds = centerData?.odds || null;
  const h2h = centerData?.h2h || { summary: [0, 0, 0], matches: [] };
  const insights = centerData?.insights || [];
  const lineups = centerData?.lineups || null;
  const isAlerted = matchAlerts.has(norm.id);

  const hasLineups = Boolean(
    lineups &&
      (lineups.homeStarters?.length > 0 ||
        lineups.awayStarters?.length > 0 ||
        lineups.homeSubs?.length > 0 ||
        lineups.awaySubs?.length > 0)
  );

  // Simultaneously preload & decode stadium backdrop + home & away club crests
  useEffect(() => {
    const urls = [stadiumNightBg, homeTeam?.logo, awayTeam?.logo].filter(Boolean);
    if (areStaticImagesWarm(urls)) {
      setHeroMediaReady(true);
      return undefined;
    }
    let cancelled = false;
    setHeroMediaReady(false);
    Promise.allSettled([
      warmStaticImages(urls, 900),
      ensureImageUrlsOffline([homeTeam?.logo, awayTeam?.logo].filter(Boolean), {
        maxUrls: 4,
        maxWaitMs: 900,
      }),
    ]).finally(() => {
      if (!cancelled) setHeroMediaReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [awayTeam?.logo, homeTeam?.logo]);

  // Simultaneously preload & decode lineup player/coach photos so they reveal together
  useEffect(() => {
    if (!lineups) {
      setLineupMediaReady(false);
      return undefined;
    }
    const urls = [
      lineups.homeCoachPhoto,
      lineups.awayCoachPhoto,
      ...(lineups.homeStarters || []).map((p) => p?.photoUrl),
      ...(lineups.awayStarters || []).map((p) => p?.photoUrl),
      ...(lineups.homeSubs || []).map((p) => p?.photoUrl),
      ...(lineups.awaySubs || []).map((p) => p?.photoUrl),
    ].filter(Boolean);
    if (urls.length === 0 || areStaticImagesWarm(urls.slice(0, 26))) {
      setLineupMediaReady(true);
      return undefined;
    }
    let cancelled = false;
    setLineupMediaReady(false);
    Promise.allSettled([
      ensureImageUrlsOffline(urls, { maxUrls: 40, maxWaitMs: 1800 }),
      warmStaticImages(urls.slice(0, 40), 1600),
    ]).finally(() => {
      if (!cancelled) setLineupMediaReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [lineups]);

  const openClub = (teamSide) => {
    if (!onOpenClubProfile) return;
    const target = resolveClubForNavigation(
      teamSide === "home" ? homeTeam : awayTeam,
      competitionText
    );
    if (target) onOpenClubProfile(target);
  };

  const openLineupPlayer = (node, teamSide) => {
    if (!onOpenPlayerProfile || !node) return;
    const team = teamSide === "home" ? homeTeam : awayTeam;
    onOpenPlayerProfile({
      id: `fm-p-${node.id}`,
      externalId: node.id,
      name: node.name,
      shortName: node.shortName || node.name,
      clubId: team.id || "",
      clubName: team.name,
      clubColor: team.color || "#085098",
      league: competitionText,
      position: node.position || "",
      shirtNumber: node.shirtNumber ? Number(node.shirtNumber) : undefined,
      rating: node.rating ? Number(node.rating) : undefined,
      photoUrl: node.photoUrl || "",
    });
  };

  return (
    <div data-no-header-tint="true" className="min-h-screen bg-[#121212] text-white" {...swipeHandlers}>
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-[#121212] pb-12">
        {/* CONDITIONAL HERO SECTION: Live Pitch Graphics OR Scheduled/Played Stadium Header */}
        {effectiveState === "live" ? (
          <div ref={heroRef} data-preserve-dark="true" className="relative bg-[#10280b]">
            <LiveMatchPitchCanvas
              center={centerData}
              onBack={onBack}
              homeName={homeTeam.shortName || homeTeam.name}
              awayName={awayTeam.shortName || awayTeam.name}
              homeLogo={homeTeam.logo}
              awayLogo={awayTeam.logo}
            />
            {goalScorers.length > 0 && (
              <div className="grid grid-cols-2 gap-3 border-b border-white/[0.06] bg-[#161616] px-4 py-2 text-[11px] font-medium text-white/85">
                <div className="space-y-0.5 text-left">
                  {homeScorers.map((g, idx) => (
                    <div key={`lh-${idx}`} className="flex items-center gap-1.5 truncate">
                      <SoccerBallIcon className="h-3 w-3 shrink-0 text-[#22c55e]" />
                      <span className="truncate tabular-nums">
                        {g.minuteLabel} {g.playerName}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-0.5 text-right">
                  {awayScorers.map((g, idx) => (
                    <div
                      key={`la-${idx}`}
                      className="flex items-center justify-end gap-1.5 truncate"
                    >
                      <span className="truncate tabular-nums">
                        {g.playerName} {g.minuteLabel}
                      </span>
                      <SoccerBallIcon className="h-3 w-3 shrink-0 text-[#22c55e]" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <section
            ref={heroRef}
            data-preserve-dark="true"
            className="relative overflow-hidden"
            style={{ backgroundColor: stadiumTopHex }}
          >
            <img
              src={stadiumNightBg}
              alt="Match stadium backdrop"
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              onLoad={handleStadiumImageLoad}
              className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-150 ${
                heroMediaReady ? "opacity-85" : "opacity-0"
              }`}
            />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(to bottom, ${stadiumTopHex}cc 0%, rgba(0,0,0,0.42) 52%, rgba(18,18,18,0.96) 100%)`,
              }}
            />

            <div className="relative z-10 px-3 pt-[max(10px,env(safe-area-inset-top))] pb-3">
              {/* Top Nav Row + Center Status Text */}
              <div
                data-app-top-bar="true"
                className="-mx-3 -mt-[max(10px,env(safe-area-inset-top))] mb-2 flex items-center justify-between gap-2 px-3 pt-[max(10px,env(safe-area-inset-top))] pb-2 transition-colors"
              >
                <button
                  type="button"
                  aria-label="Back"
                  onClick={onBack}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/70"
                >
                  <ChevronLeft className="h-6 w-6 stroke-[2.5]" />
                </button>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3.5 py-1 text-[13px] font-bold text-white backdrop-blur">
                  {effectiveState === "scheduled" && (
                    <Calendar className="h-3.5 w-3.5 text-white/90" />
                  )}
                  <span>
                    {effectiveState === "finished"
                      ? centerData?.statusBadge || "FT"
                      : "Scheduled"}
                  </span>
                </span>

                <button
                  type="button"
                  aria-label="Toggle match reminder"
                  onClick={handleToggleAlert}
                  className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur transition-colors ${
                    isAlerted
                      ? "bg-[#16a34a] text-white"
                      : "bg-black/45 text-white/90 hover:bg-black/70"
                  }`}
                >
                  <Bell className={`h-4.5 w-4.5 ${isAlerted ? "fill-white" : ""}`} />
                </button>
              </div>

              {effectiveState === "scheduled" ? (
                <>
                  {/* Scheduled Date & Kick-off Header */}
                  <div className="mx-auto mt-2 text-center">
                    <p className="text-[12.5px] font-bold text-white drop-shadow">
                      {dateText}
                    </p>
                    <p className="text-[11.5px] font-semibold text-white/85 tabular-nums drop-shadow">
                      Kick-off: {kickoffText}
                    </p>
                  </div>

                  {/* Teams Row: Crest — VS — Crest */}
                  <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-2">
                    <button
                      type="button"
                      onClick={() => openClub("home")}
                      className="flex flex-col items-center gap-1.5 text-center"
                    >
                      <div className={`transition-opacity duration-150 ${heroMediaReady ? "opacity-100" : "opacity-0"}`}>
                        <CrestImage
                          logo={homeTeam.logo}
                          name={homeTeam.name}
                          className="h-16 w-16"
                        />
                      </div>
                      <span className="line-clamp-2 text-[15px] font-extrabold leading-tight text-white">
                        {homeTeam.shortName || homeTeam.name}
                      </span>
                    </button>

                    <div className="flex items-center gap-2.5 text-[19px] font-black tracking-wider text-white/95">
                      <span className="h-px w-6 bg-white/35" />
                      <span>VS</span>
                      <span className="h-px w-6 bg-white/35" />
                    </div>

                    <button
                      type="button"
                      onClick={() => openClub("away")}
                      className="flex flex-col items-center gap-1.5 text-center"
                    >
                      <div className={`transition-opacity duration-150 ${heroMediaReady ? "opacity-100" : "opacity-0"}`}>
                        <CrestImage
                          logo={awayTeam.logo}
                          name={awayTeam.name}
                          className="h-16 w-16"
                        />
                      </div>
                      <span className="line-clamp-2 text-[15px] font-extrabold leading-tight text-white">
                        {awayTeam.shortName || awayTeam.name}
                      </span>
                    </button>
                  </div>

                  {/* Venue Row */}
                  <div className="mt-3 flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-white/90">
                    <Landmark className="h-3.5 w-3.5 text-white/80" />
                    <span className="truncate">
                      {venueName || `${homeTeam.shortName} Home Ground`}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  {/* Played (FT) Teams & Final Score */}
                  <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-2">
                    <button
                      type="button"
                      onClick={() => openClub("home")}
                      className="flex flex-col items-center gap-1.5 text-center"
                    >
                      <div className={`transition-opacity duration-150 ${heroMediaReady ? "opacity-100" : "opacity-0"}`}>
                        <CrestImage
                          logo={homeTeam.logo}
                          name={homeTeam.name}
                          className="h-16 w-16"
                        />
                      </div>
                      <span className="line-clamp-2 text-[15px] font-extrabold leading-tight text-white">
                        {homeTeam.shortName || homeTeam.name}
                      </span>
                    </button>

                    <div className="text-center tabular-nums">
                      <span className="block font-heading text-[40px] font-black leading-none tracking-tight text-white">
                        {homeTeam.score ?? 0} - {awayTeam.score ?? 0}
                      </span>
                      <span className="mt-1.5 block text-[13px] font-semibold text-white/85">
                        {centerData?.clockDisplay || "Full Time"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openClub("away")}
                      className="flex flex-col items-center gap-1.5 text-center"
                    >
                      <div className={`transition-opacity duration-150 ${heroMediaReady ? "opacity-100" : "opacity-0"}`}>
                        <CrestImage
                          logo={awayTeam.logo}
                          name={awayTeam.name}
                          className="h-16 w-16"
                        />
                      </div>
                      <span className="line-clamp-2 text-[15px] font-extrabold leading-tight text-white">
                        {awayTeam.shortName || awayTeam.name}
                      </span>
                    </button>
                  </div>

                  {/* Goal Scorers beneath Home & Away */}
                  {goalScorers.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-3 px-2 text-[11.5px] font-medium text-white/90">
                      <div className="space-y-1 text-left">
                        {homeScorers.map((g, idx) => (
                          <div key={`fh-${idx}`} className="flex items-center gap-1.5">
                            <SoccerBallIcon className="h-3.5 w-3.5 shrink-0 text-white" />
                            <span className="tabular-nums text-white/80">
                              {g.minuteLabel}
                            </span>
                            <span className="truncate font-semibold text-white">
                              {g.playerName}
                              {g.isPenalty ? " (P)" : g.isOwnGoal ? " (OG)" : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="space-y-1 text-right">
                        {awayScorers.map((g, idx) => (
                          <div
                            key={`fa-${idx}`}
                            className="flex items-center justify-end gap-1.5"
                          >
                            <span className="truncate font-semibold text-white">
                              {g.playerName}
                              {g.isPenalty ? " (P)" : g.isOwnGoal ? " (OG)" : ""}
                            </span>
                            <span className="tabular-nums text-white/80">
                              {g.minuteLabel}
                            </span>
                            <SoccerBallIcon className="h-3.5 w-3.5 shrink-0 text-white" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>
        )}

        {/* Linear Tab Strip: Game cast | Lineups | Team stats | Commentary | Odds */}
        <nav
          className={`sticky top-0 z-30 flex items-center gap-1 overflow-x-auto no-scrollbar border-y border-white/[0.06] bg-[#121212] px-2 transition-all ${
            isPinned
              ? "pt-[max(6px,env(safe-area-inset-top))] shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
              : ""
          }`}
        >
          {CENTER_TABS.map(({ key, label, icon: Icon }) => {
            const isActive = activeTab === key;
            return (
              <button
                key={key}
                ref={(el) => {
                  tabRefs.current[key] = el;
                }}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`relative flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 px-3 text-[12.5px] font-bold whitespace-nowrap transition-colors ${
                  isActive
                    ? "text-[#22c55e]"
                    : "text-white/75 hover:text-white"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? "text-[#22c55e]" : "text-white/70"
                  }`}
                />
                <span>{label}</span>
                {isActive && (
                  <span className="absolute inset-x-1.5 bottom-0 h-[3px] rounded-full bg-[#22c55e]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Frameless Flush Body Content (Swipeable between the 5 linear tabs) */}
        <main
          className="flex-1 bg-[#121212] transition-transform duration-150 ease-out"
          style={dragOffset ? { transform: `translateX(${dragOffset}px)` } : undefined}
        >
          {loading && !centerData && (
            <div className="divide-y divide-[#121212] bg-[#1E1E1E]">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-20 animate-pulse bg-[#1E1E1E]" />
              ))}
            </div>
          )}

          {/* TAB 1: GAME CAST */}
          {activeTab === "Game cast" && (
            <div>
              {/* Match Info Section (Frameless) */}
              <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                <div className="flex items-center gap-2.5 border-b border-[#121212] px-4 py-3">
                  <Trophy className="h-4.5 w-4.5 shrink-0 text-white" />
                  <span className="truncate text-[14.5px] font-extrabold text-white">
                    {competitionText}
                    {roundText ? ` · ${roundText}` : ""}
                  </span>
                </div>
                <div className="divide-y divide-[#121212] text-[13px] font-medium text-white/90">
                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <Calendar className="h-4 w-4 shrink-0 text-white/65" />
                    <span>
                      {dateText}
                      {effectiveState === "scheduled" ? ` · ${kickoffText}` : ""}
                    </span>
                  </div>
                  {venueName && (
                    <div className="flex items-center gap-3 px-4 py-2.5">
                      <Landmark className="h-4 w-4 shrink-0 text-white/65" />
                      <span className="truncate">
                        {venueName}
                        {venueCity ? `, ${venueCity}` : ""}
                      </span>
                    </div>
                  )}
                  {refereeName && (
                    <div className="flex items-center gap-3 px-4 py-2.5">
                      <User className="h-4 w-4 shrink-0 text-white/65" />
                      <span className="truncate">Referee: {refereeName}</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Scheduled Condition: Pre-Match Form, Insights, H2H, Win Probability (All Frameless) */}
              {effectiveState === "scheduled" ? (
                <>
                  {(homeTeam.form?.length > 0 || awayTeam.form?.length > 0) && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-3.5">
                      <div className="mb-3 flex items-center gap-2">
                        <Activity className="h-4 w-4 text-[#22c55e]" />
                        <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                          Recent Form (Last 5)
                        </h2>
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <CrestImage
                              logo={homeTeam.logo}
                              name={homeTeam.name}
                              className="h-5 w-5"
                            />
                            <span className="truncate text-[13px] font-bold text-white">
                              {homeTeam.shortName || homeTeam.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {(homeTeam.form?.length
                              ? homeTeam.form
                              : ["-", "-", "-", "-", "-"]
                            ).map((f, idx) => (
                              <FormChip key={`hf-${idx}`} code={f} />
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <CrestImage
                              logo={awayTeam.logo}
                              name={awayTeam.name}
                              className="h-5 w-5"
                            />
                            <span className="truncate text-[13px] font-bold text-white">
                              {awayTeam.shortName || awayTeam.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {(awayTeam.form?.length
                              ? awayTeam.form
                              : ["-", "-", "-", "-", "-"]
                            ).map((f, idx) => (
                              <FormChip key={`af-${idx}`} code={f} />
                            ))}
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  {insights.length > 0 && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                      <div className="flex items-center gap-2 border-b border-[#121212] px-4 py-3">
                        <Sparkles className="h-4 w-4 text-[#22c55e]" />
                        <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                          Match Preview & Key Facts
                        </h2>
                      </div>
                      <ul className="divide-y divide-[#121212] text-[12.5px] leading-relaxed text-white/85">
                        {insights.map((txt, idx) => (
                          <li key={idx} className="px-4 py-2.5">
                            {txt}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {h2h.matches?.length > 0 && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                      <div className="flex items-center justify-between border-b border-[#121212] px-4 py-3">
                        <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                          Head to Head
                        </h2>
                        <span className="text-[11.5px] font-bold text-white/70 tabular-nums">
                          {homeTeam.shortName} {h2h.summary[0]}W · {h2h.summary[1]}D ·{" "}
                          {awayTeam.shortName} {h2h.summary[2]}W
                        </span>
                      </div>
                      <div className="divide-y divide-[#121212]">
                        {h2h.matches.map((hm, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 px-4 py-2.5 text-[12.5px]"
                          >
                            <span className="min-w-0 flex-1 truncate text-right font-semibold text-white">
                              {hm.homeName}
                            </span>
                            <span
                              data-pill-surface="true"
                              className="shrink-0 rounded-md border border-white/[0.08] bg-[#121212] px-2.5 py-0.5 font-extrabold text-white tabular-nums"
                            >
                              {hm.homeScore} - {hm.awayScore}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-left font-semibold text-white">
                              {hm.awayName}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {odds && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                      <div className="flex items-center justify-between border-b border-[#121212] px-4 py-3">
                        <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                          Win Probability ({odds.provider})
                        </h2>
                      </div>
                      <div className="grid grid-cols-3 divide-x divide-[#121212] text-center">
                        <div className="px-2 py-3">
                          <span className="block truncate text-[11px] text-white/65">
                            {homeTeam.shortName}
                          </span>
                          <span className="mt-1 block text-[15px] font-extrabold text-[#22c55e] tabular-nums">
                            {odds.homeMoneyline}
                          </span>
                        </div>
                        <div className="px-2 py-3">
                          <span className="block text-[11px] text-white/65">Draw</span>
                          <span className="mt-1 block text-[15px] font-extrabold text-white tabular-nums">
                            {odds.drawMoneyline}
                          </span>
                        </div>
                        <div className="px-2 py-3">
                          <span className="block truncate text-[11px] text-white/65">
                            {awayTeam.shortName}
                          </span>
                          <span className="mt-1 block text-[15px] font-extrabold text-white tabular-nums">
                            {odds.awayMoneyline}
                          </span>
                        </div>
                      </div>
                    </section>
                  )}
                </>
              ) : (
                <>
                  {/* Live & Played Condition: Real Match Events (Frameless) */}
                  <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                    <div className="flex items-center gap-2.5 border-b border-[#121212] px-4 py-3">
                      <SoccerBallIcon className="h-4.5 w-4.5 text-white" />
                      <h2 className="font-heading text-[15px] font-extrabold text-white">
                        Match Events
                      </h2>
                    </div>

                    {events.length === 0 ? (
                      <div className="px-4 py-5 text-center text-[13px] text-white/60">
                        No match events recorded yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#121212]">
                        {events.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-center gap-3 px-4 py-2.5 text-[13px]"
                          >
                            <span className="w-10 shrink-0 font-bold text-white/75 tabular-nums">
                              {ev.minuteLabel}
                            </span>

                            <span className="flex w-6 shrink-0 items-center justify-center">
                              {ev.type === "goal" ? (
                                <SoccerBallIcon className="h-4 w-4 text-[#22c55e]" />
                              ) : ev.type === "yellow" ? (
                                <span className="h-3.5 w-2.5 rounded-[2px] bg-[#eab308]" />
                              ) : ev.type === "red" ? (
                                <span className="h-3.5 w-2.5 rounded-[2px] bg-[#dc2626]" />
                              ) : (
                                <ArrowLeftRight className="h-3.5 w-3.5 text-[#38bdf8]" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <span className="block truncate font-bold text-white">
                                {ev.playerName}
                              </span>
                              {(ev.assistName || ev.subOutName) && (
                                <span className="block truncate text-[11px] text-white/55">
                                  {ev.assistName
                                    ? `Assist: ${ev.assistName}`
                                    : `Replaces: ${ev.subOutName}`}
                                </span>
                              )}
                            </div>

                            <span className="shrink-0 text-[10.5px] font-bold text-white/50">
                              {ev.teamSide === "home"
                                ? homeTeam.shortName
                                : ev.teamSide === "away"
                                  ? awayTeam.shortName
                                  : ""}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Real Match Statistics (Frameless) */}
                  <StatComparisonSection stats={stats} title="Match Statistics" />

                  {/* Quick Jump Row to Full Lineups Tab */}
                  {hasLineups && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("Lineups")}
                      className="flex min-h-[48px] w-full items-center justify-between border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-3 text-left transition-colors hover:bg-white/[0.03]"
                    >
                      <div className="flex items-center gap-2.5">
                        <Users className="h-4.5 w-4.5 text-[#22c55e]" />
                        <div>
                          <span className="block text-[14px] font-extrabold text-white">
                            Starting Lineups & Bench
                          </span>
                          <span className="block text-[11.5px] text-white/60 tabular-nums">
                            {homeTeam.shortName} ({lineups.homeFormation}) ·{" "}
                            {awayTeam.shortName} ({lineups.awayFormation})
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4.5 w-4.5 text-white/50" />
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 2: LINEUPS (Vertical Tactical Pitch + Ratings/Captains/Subs + Coaches & Unavailable) */}
          {activeTab === "Lineups" && (
            <div>
              {hasLineups ? (
                <>
                  {/* Turf Green Header Strip + Referee/Stadium Split Bar + Team Pitch Switcher */}
                  <section className="border-b-4 border-[#121212]">
                    <div data-preserve-dark="true" className="bg-[#2a7d3e]">
                    {/* Top Row: "Lineups" + Weather / Temp / Elevation */}
                    <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
                      <h2 className="font-heading text-[17px] font-bold text-white">
                        Lineups
                      </h2>

                      {centerData?.weather ? (
                        <div className="flex items-center gap-2.5 text-[11.5px] font-semibold text-white/95 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <CloudSun className="h-3.5 w-3.5 text-white/90" />
                            <span>{centerData.weather.condition}</span>
                          </span>
                          <span className="inline-flex items-center gap-0.5 border-l border-white/25 pl-2">
                            <Thermometer className="h-3.5 w-3.5 text-white/85" />
                            <span>{centerData.weather.tempC}°C</span>
                          </span>
                          {centerData.weather.elevationM != null && (
                            <span className="inline-flex items-center gap-0.5 border-l border-white/25 pl-2">
                              <Mountain className="h-3.5 w-3.5 text-white/85" />
                              <span>{centerData.weather.elevationM}m</span>
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11.5px] font-semibold text-white/85 tabular-nums">
                          {lineups.homeFormation} · {lineups.awayFormation}
                        </span>
                      )}
                    </div>

                    {/* Referee & Stadium Translucent Split Capsule */}
                    {(refereeName || venueName) && (
                      <div className="px-3 pb-2.5">
                        <div className="grid grid-cols-2 divide-x divide-white/15 rounded-xl border border-white/15 bg-black/20 text-[12px] font-semibold text-white">
                          <div className="flex min-w-0 items-center justify-center gap-1.5 px-3 py-2">
                            <User className="h-3.5 w-3.5 shrink-0 text-white/85" />
                            <span className="truncate">{refereeName || "Referee TBD"}</span>
                            {refereeName && (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/70" />
                            )}
                          </div>
                          <div className="flex min-w-0 items-center justify-center gap-1.5 px-3 py-2">
                            <Landmark className="h-3.5 w-3.5 shrink-0 text-white/85" />
                            <span className="truncate">{venueName || "Stadium TBD"}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Clean Team Pitch Switcher: Home XI | Away XI | Full 22 */}
                    <div className="border-t border-white/15 bg-black/15 px-3 py-2">
                      <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/25 p-0.5">
                        {[
                          {
                            id: "home",
                            label: `${homeTeam.shortName} · ${lineups.homeFormation}`,
                          },
                          {
                            id: "away",
                            label: `${awayTeam.shortName} · ${lineups.awayFormation}`,
                          },
                          {
                            id: "full",
                            label: "Full 22",
                          },
                        ].map((opt) => {
                          const active = pitchViewSide === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setPitchViewSide(opt.id)}
                              className={`min-h-[34px] truncate rounded-md px-2 text-[11.5px] font-bold transition-colors tabular-nums ${
                                active
                                  ? "bg-white text-[#14532d] shadow-sm"
                                  : "text-white/85 hover:text-white"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Vertical Half-Pitch OR Stacked Full-22 Pitch */}
                    {pitchViewSide === "full" ? (
                      <div className="relative h-[620px] w-full overflow-hidden border-t border-white/25 bg-[#257339]">
                        {/* Top Penalty Area (Home) */}
                        <div className="pointer-events-none absolute left-1/2 top-0 h-[15%] w-[56%] -translate-x-1/2 border-x border-b border-white/30" />
                        <div className="pointer-events-none absolute left-1/2 top-0 h-[6%] w-[26%] -translate-x-1/2 border-x border-b border-white/30" />
                        {/* Halfway Line & Center Circle */}
                        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/30" />
                        <div className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/30" />
                        {/* Bottom Penalty Area (Away) */}
                        <div className="pointer-events-none absolute bottom-0 left-1/2 h-[15%] w-[56%] -translate-x-1/2 border-x border-t border-white/30" />
                        <div className="pointer-events-none absolute bottom-0 left-1/2 h-[6%] w-[26%] -translate-x-1/2 border-x border-t border-white/30" />

                        {lineups.homeStarters.map((p) => {
                          const vy = typeof p.vy === "number" ? p.vy : ((p.x - 5) / 44) * 76 + 10;
                          const vx = typeof p.vx === "number" ? p.vx : p.y;
                          const topHalf = 4 + ((vy - 8) / 82) * 42;
                          return (
                            <VerticalPitchNode
                              key={`f22-h-${p.id}`}
                              player={p}
                              teamColor={homeTeam.color}
                              leftPct={vx}
                              topPct={Math.max(6, Math.min(46, topHalf))}
                              revealMedia={lineupMediaReady}
                              onClick={() => openLineupPlayer(p, "home")}
                            />
                          );
                        })}

                        {lineups.awayStarters.map((p) => {
                          const vy = typeof p.vy === "number" ? p.vy : ((95 - p.x) / 44) * 76 + 10;
                          const vx = typeof p.vx === "number" ? p.vx : p.y;
                          const botHalf = 94 - ((vy - 8) / 82) * 42;
                          return (
                            <VerticalPitchNode
                              key={`f22-a-${p.id}`}
                              player={p}
                              teamColor={awayTeam.color}
                              leftPct={100 - vx}
                              topPct={Math.max(54, Math.min(93, botHalf))}
                              revealMedia={lineupMediaReady}
                              onClick={() => openLineupPlayer(p, "away")}
                            />
                          );
                        })}
                      </div>
                    ) : (
                      (() => {
                        const isHome = pitchViewSide === "home";
                        const activeTeam = isHome ? homeTeam : awayTeam;
                        const activeStarters = isHome
                          ? lineups.homeStarters
                          : lineups.awayStarters;
                        const activeFormation = isHome
                          ? lineups.homeFormation
                          : lineups.awayFormation;
                        const activeValue = isHome
                          ? lineups.homeMarketValue
                          : lineups.awayMarketValue;
                        const activeAvgAge = isHome
                          ? lineups.homeAvgAge
                          : lineups.awayAvgAge;
                        const activeRating = isHome
                          ? lineups.homeRating
                          : lineups.awayRating;

                        return (
                          <div className="relative flex flex-col border-t border-white/30 bg-[#257339]">
                            {/* Spacious Vertical Half-Pitch Canvas */}
                            <div className="relative h-[438px] w-full overflow-hidden">
                              {/* Corner Arcs */}
                              <div className="pointer-events-none absolute -left-3 -top-3 h-6 w-6 rounded-full border border-white/30" />
                              <div className="pointer-events-none absolute -right-3 -top-3 h-6 w-6 rounded-full border border-white/30" />

                              {/* 18-Yard Box, 6-Yard Goal Box & Penalty Arc */}
                              <div className="pointer-events-none absolute left-1/2 top-0 h-[12%] w-[28%] -translate-x-1/2 border-x border-b border-white/30" />
                              <div className="pointer-events-none absolute left-1/2 top-0 h-[28%] w-[60%] -translate-x-1/2 border-x border-b border-white/30" />
                              <div className="pointer-events-none absolute left-1/2 top-[28%] h-10 w-24 -translate-x-1/2 overflow-hidden">
                                <div className="mx-auto -mt-6 h-12 w-20 rounded-full border border-white/30" />
                              </div>

                              {/* Center Circle Halfway Arc at Bottom */}
                              <div className="pointer-events-none absolute bottom-0 left-1/2 h-14 w-28 -translate-x-1/2 overflow-hidden">
                                <div className="mx-auto mt-1 h-28 w-28 rounded-full border border-white/30" />
                              </div>

                              {activeStarters.map((p) => {
                                const vy =
                                  typeof p.vy === "number"
                                    ? p.vy
                                    : isHome
                                      ? ((p.x - 5) / 44) * 76 + 10
                                      : ((95 - p.x) / 44) * 76 + 10;
                                const vx =
                                  typeof p.vx === "number"
                                    ? p.vx
                                    : isHome
                                      ? p.y
                                      : 100 - p.y;
                                return (
                                  <VerticalPitchNode
                                    key={`vp-${pitchViewSide}-${p.id}`}
                                    player={p}
                                    teamColor={activeTeam.color}
                                    leftPct={vx}
                                    topPct={vy}
                                    revealMedia={lineupMediaReady}
                                    onClick={() =>
                                      openLineupPlayer(p, isHome ? "home" : "away")
                                    }
                                  />
                                );
                              })}
                            </div>

                            {/* Bottom Pitch Footer: Crest + Formation | Team Avg Rating / Value / Avg Age */}
                            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[12px] font-bold text-white">
                              <div className="flex items-center gap-2">
                                <CrestImage
                                  logo={activeTeam.logo}
                                  name={activeTeam.name}
                                  className="h-5 w-5"
                                />
                                <span className="tabular-nums">{activeFormation}</span>
                                {activeRating && (
                                  <span className="rounded-full bg-black/30 px-1.5 py-0.5 text-[10.5px] font-extrabold tabular-nums">
                                    {activeRating}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 text-right text-[11.5px] font-semibold text-white/90 tabular-nums">
                                {activeValue && <span>Value {activeValue}</span>}
                                {activeValue && activeAvgAge && <span>·</span>}
                                {activeAvgAge && <span>Avg {activeAvgAge} yrs</span>}
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    )}
                    </div>
                  </section>

                  {/* Coaches / Managers (Frameless with Real Photos) */}
                  {(lineups.homeCoach || lineups.awayCoach) && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                      <div className="border-b border-[#121212] px-4 py-2.5">
                        <h3 className="font-heading text-[13.5px] font-extrabold text-white">
                          Managers
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 divide-x divide-[#121212]">
                        {[
                          {
                            label: `${homeTeam.shortName} Coach`,
                            name: lineups.homeCoach,
                            photo: lineups.homeCoachPhoto,
                            color: homeTeam.color,
                          },
                          {
                            label: `${awayTeam.shortName} Coach`,
                            name: lineups.awayCoach,
                            photo: lineups.awayCoachPhoto,
                            color: awayTeam.color,
                          },
                        ].map((coach, idx) => {
                          const resolvedCoachPhoto = coach.photo
                            ? getResolvedMemberPhoto(coach.photo) || coach.photo
                            : "";
                          return (
                            <div key={idx} className="flex items-center gap-2.5 px-3.5 py-3">
                              {resolvedCoachPhoto ? (
                                <img
                                  src={resolvedCoachPhoto}
                                  alt={coach.name || coach.label}
                                  decoding="sync"
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-9 shrink-0 rounded-full border border-white/20 bg-white object-cover object-top"
                                />
                              ) : (
                                <span
                                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                                  style={{ backgroundColor: coach.color || "#333" }}
                                >
                                  {getInitials(coach.name || coach.label)}
                                </span>
                              )}
                              <div className="min-w-0">
                                <span className="block truncate text-[10px] font-semibold uppercase tracking-wide text-white/50">
                                  {coach.label}
                                </span>
                                <span className="mt-0.5 block truncate text-[12.5px] font-bold text-white">
                                  {coach.name || "—"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* Selected / Both Team Squad Sections */}
                  {(() => {
                    const showHome = pitchViewSide !== "away";
                    const showAway = pitchViewSide !== "home";
                    return (
                      <>
                        {/* Home Substitutes */}
                        {showHome && lineups.homeSubs?.length > 0 && (
                          <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                            <div className="flex items-center gap-2 border-b border-[#121212] px-4 py-2.5">
                              <CrestImage
                                logo={homeTeam.logo}
                                name={homeTeam.name}
                                className="h-4.5 w-4.5"
                              />
                              <h3 className="font-heading text-[13px] font-extrabold text-white/90">
                                {homeTeam.shortName} · Substitutes
                              </h3>
                            </div>
                            <div className="divide-y divide-[#121212]">
                              {lineups.homeSubs.map((p) => (
                                <LineupPlayerRow
                                  key={`hb-${p.id}`}
                                  player={p}
                                  teamColor={homeTeam.color}
                                  revealMedia={lineupMediaReady}
                                  onClick={() => openLineupPlayer(p, "home")}
                                />
                              ))}
                            </div>
                          </section>
                        )}

                        {/* Away Substitutes */}
                        {showAway && lineups.awaySubs?.length > 0 && (
                          <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                            <div className="flex items-center gap-2 border-b border-[#121212] px-4 py-2.5">
                              <CrestImage
                                logo={awayTeam.logo}
                                name={awayTeam.name}
                                className="h-4.5 w-4.5"
                              />
                              <h3 className="font-heading text-[13px] font-extrabold text-white/90">
                                {awayTeam.shortName} · Substitutes
                              </h3>
                            </div>
                            <div className="divide-y divide-[#121212]">
                              {lineups.awaySubs.map((p) => (
                                <LineupPlayerRow
                                  key={`ab-${p.id}`}
                                  player={p}
                                  teamColor={awayTeam.color}
                                  revealMedia={lineupMediaReady}
                                  onClick={() => openLineupPlayer(p, "away")}
                                />
                              ))}
                            </div>
                          </section>
                        )}

                        {/* Home Starting XI List */}
                        {showHome && lineups.homeStarters?.length > 0 && (
                          <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                            <div className="flex items-center justify-between border-b border-[#121212] px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <CrestImage
                                  logo={homeTeam.logo}
                                  name={homeTeam.name}
                                  className="h-5 w-5"
                                />
                                <h3 className="font-heading text-[13.5px] font-extrabold text-white">
                                  {homeTeam.name} · Starting XI
                                </h3>
                              </div>
                              <span className="text-[11.5px] font-bold text-white/60 tabular-nums">
                                {lineups.homeFormation}
                              </span>
                            </div>
                            <div className="divide-y divide-[#121212]">
                              {lineups.homeStarters.map((p) => (
                                <LineupPlayerRow
                                  key={`hs-${p.id}`}
                                  player={p}
                                  teamColor={homeTeam.color}
                                  revealMedia={lineupMediaReady}
                                  onClick={() => openLineupPlayer(p, "home")}
                                />
                              ))}
                            </div>
                          </section>
                        )}

                        {/* Away Starting XI List */}
                        {showAway && lineups.awayStarters?.length > 0 && (
                          <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                            <div className="flex items-center justify-between border-b border-[#121212] px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <CrestImage
                                  logo={awayTeam.logo}
                                  name={awayTeam.name}
                                  className="h-5 w-5"
                                />
                                <h3 className="font-heading text-[13.5px] font-extrabold text-white">
                                  {awayTeam.name} · Starting XI
                                </h3>
                              </div>
                              <span className="text-[11.5px] font-bold text-white/60 tabular-nums">
                                {lineups.awayFormation}
                              </span>
                            </div>
                            <div className="divide-y divide-[#121212]">
                              {lineups.awayStarters.map((p) => (
                                <LineupPlayerRow
                                  key={`as-${p.id}`}
                                  player={p}
                                  teamColor={awayTeam.color}
                                  revealMedia={lineupMediaReady}
                                  onClick={() => openLineupPlayer(p, "away")}
                                />
                              ))}
                            </div>
                          </section>
                        )}

                        {/* Unavailable / Injured Players */}
                        {((showHome && lineups.homeUnavailable?.length > 0) ||
                          (showAway && lineups.awayUnavailable?.length > 0)) && (
                          <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                            <div className="flex items-center gap-2 border-b border-[#121212] px-4 py-2.5">
                              <AlertCircle className="h-4 w-4 text-rose-400" />
                              <h3 className="font-heading text-[13px] font-extrabold text-white/90">
                                Unavailable / Injured
                              </h3>
                            </div>
                            <div className="divide-y divide-[#121212]">
                              {[
                                ...(showHome
                                  ? (lineups.homeUnavailable || []).map((u) => ({
                                      ...u,
                                      teamShort: homeTeam.shortName,
                                    }))
                                  : []),
                                ...(showAway
                                  ? (lineups.awayUnavailable || []).map((u) => ({
                                      ...u,
                                      teamShort: awayTeam.shortName,
                                    }))
                                  : []),
                              ].map((u) => {
                                const resolvedU = u.photoUrl
                                  ? getResolvedMemberPhoto(u.photoUrl) || u.photoUrl
                                  : "";
                                return (
                                  <div
                                    key={`unav-${u.id}`}
                                    className="flex items-center justify-between gap-3 px-4 py-2.5"
                                  >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                      {resolvedU ? (
                                        <img
                                          src={resolvedU}
                                          alt={u.name}
                                          decoding="sync"
                                          referrerPolicy="no-referrer"
                                          className="h-8 w-8 shrink-0 rounded-full bg-white object-cover object-top"
                                        />
                                      ) : (
                                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-white">
                                          {getInitials(u.name)}
                                        </span>
                                      )}
                                      <div className="min-w-0">
                                        <span className="block truncate text-[13px] font-bold text-white">
                                          {u.name}
                                        </span>
                                        <span className="block truncate text-[11px] text-rose-300/85">
                                          {u.reason}
                                        </span>
                                      </div>
                                    </div>
                                    <span className="shrink-0 text-[10.5px] font-bold text-white/50">
                                      {u.teamShort}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        )}
                      </>
                    );
                  })()}
                </>
              ) : (
                <section className="border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-8 text-center">
                  <Users className="mx-auto h-7 w-7 text-[#22c55e]" />
                  <p className="mt-2 text-[14.5px] font-bold text-white">
                    {effectiveState === "scheduled"
                      ? "Lineups will be announced before kick-off"
                      : "Lineup details unavailable"}
                  </p>
                  <p className="mt-1 text-[12px] text-white/60">
                    {effectiveState === "scheduled"
                      ? `Official starting XIs and formations from ESPN & FotMob appear here approximately 1 hour prior to kick-off (${kickoffText}).`
                      : "Team sheets could not be retrieved for this fixture."}
                  </p>
                </section>
              )}
            </div>
          )}

          {/* TAB 3: TEAM STATS */}
          {activeTab === "Team stats" && (
            <div>
              {effectiveState === "scheduled" ? (
                <div>
                  <section className="border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-6 text-center">
                    <Clock className="mx-auto h-7 w-7 text-[#22c55e]" />
                    <p className="mt-2 text-[14.5px] font-bold text-white">
                      Match stats begin at kick-off
                    </p>
                    <p className="mt-1 text-[12px] text-white/60">
                      Live ESPN & FotMob statistics, attacking zones, and shot map will
                      stream here as soon as the match kicks off ({kickoffText}).
                    </p>
                  </section>

                  {h2h.matches?.length > 0 && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                      <div className="flex items-center justify-between border-b border-[#121212] px-4 py-3">
                        <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                          Head-to-Head History
                        </h2>
                        <span className="text-[11.5px] font-bold text-white/70 tabular-nums">
                          {h2h.summary[0]}W - {h2h.summary[1]}D - {h2h.summary[2]}W
                        </span>
                      </div>
                      <div className="divide-y divide-[#121212]">
                        {h2h.matches.map((hm, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 px-4 py-2.5 text-[12.5px]"
                          >
                            <span className="min-w-0 flex-1 truncate text-right font-semibold text-white">
                              {hm.homeName}
                            </span>
                            <span
                              data-pill-surface="true"
                              className="shrink-0 rounded-md border border-white/[0.08] bg-[#121212] px-2.5 py-0.5 font-extrabold text-white tabular-nums"
                            >
                              {hm.homeScore} - {hm.awayScore}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-left font-semibold text-white">
                              {hm.awayName}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              ) : (
                <>
                  <StatComparisonSection stats={stats} title="Full Team Statistics" />

                  {/* Attacking Zones (Frameless) */}
                  {centerData?.liveGraphics?.homeAttackPct && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-3.5">
                      <h2 className="mb-3 font-heading text-[14.5px] font-extrabold text-white">
                        Attacking Zones
                      </h2>
                      <div className="space-y-3">
                        <div>
                          <div className="mb-1 flex justify-between text-[11.5px] font-bold text-white/80">
                            <span>{homeTeam.shortName}</span>
                            <span className="tabular-nums">
                              L {centerData.liveGraphics.homeAttackPct.left}% · C{" "}
                              {centerData.liveGraphics.homeAttackPct.center}% · R{" "}
                              {centerData.liveGraphics.homeAttackPct.right}%
                            </span>
                          </div>
                          <div data-stat-track="true" className="flex h-2.5 overflow-hidden rounded-full bg-[#121212]">
                            <div
                              className="bg-[#16a34a]"
                              style={{
                                width: `${centerData.liveGraphics.homeAttackPct.left}%`,
                              }}
                            />
                            <div
                              className="bg-[#22c55e]"
                              style={{
                                width: `${centerData.liveGraphics.homeAttackPct.center}%`,
                              }}
                            />
                            <div
                              className="bg-[#4ade80]"
                              style={{
                                width: `${centerData.liveGraphics.homeAttackPct.right}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="mb-1 flex justify-between text-[11.5px] font-bold text-white/80">
                            <span>{awayTeam.shortName}</span>
                            <span className="tabular-nums">
                              L {centerData.liveGraphics.awayAttackPct.left}% · C{" "}
                              {centerData.liveGraphics.awayAttackPct.center}% · R{" "}
                              {centerData.liveGraphics.awayAttackPct.right}%
                            </span>
                          </div>
                          <div data-stat-track="true" className="flex h-2.5 overflow-hidden rounded-full bg-[#121212]">
                            <div
                              className="stat-bar-away-1 bg-white/40"
                              style={{
                                width: `${centerData.liveGraphics.awayAttackPct.left}%`,
                              }}
                            />
                            <div
                              className="stat-bar-away-2 bg-white/75"
                              style={{
                                width: `${centerData.liveGraphics.awayAttackPct.center}%`,
                              }}
                            />
                            <div
                              className="stat-bar-away-3 bg-white"
                              style={{
                                width: `${centerData.liveGraphics.awayAttackPct.right}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </section>
                  )}

                  {/* Interactive Shot Map (Frameless) */}
                  {centerData?.liveGraphics?.shots?.length > 0 && (
                    <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                      <div className="flex items-center justify-between border-b border-[#121212] px-4 py-3">
                        <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                          Shot Map
                        </h2>
                        <span className="text-[11px] font-semibold text-white/65">
                          Green = Goal · White = On Target
                        </span>
                      </div>
                      <div
                        data-preserve-dark="true"
                        className="relative h-[176px] w-full overflow-hidden bg-[#1d4c19]"
                      >
                        <div className="absolute inset-y-0 left-1/2 w-px bg-white/30" />
                        <div className="absolute left-0 top-[20%] h-[60%] w-[16%] border-y border-r border-white/30" />
                        <div className="absolute right-0 top-[20%] h-[60%] w-[16%] border-y border-l border-white/30" />
                        {centerData.liveGraphics.shots.map((sh) => (
                          <div
                            key={sh.id}
                            title={`${sh.minuteLabel} ${sh.playerName} (${sh.eventType})`}
                            style={{ left: `${sh.x}%`, top: `${sh.y}%` }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border ${
                              sh.isGoal
                                ? "h-3.5 w-3.5 border-white bg-[#22c55e] shadow-[0_0_8px_rgba(34,197,94,0.85)]"
                                : sh.isOnTarget
                                  ? "h-2.5 w-2.5 border-black bg-white"
                                  : "h-2 w-2 border-white/40 bg-white/40"
                            }`}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 4: COMMENTARY */}
          {activeTab === "Commentary" && (
            <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
              <div className="flex items-center gap-2 border-b border-[#121212] px-4 py-3">
                <MessageSquare className="h-4 w-4 text-[#22c55e]" />
                <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                  Live Play-by-Play Commentary
                </h2>
              </div>
              {commentary.length === 0 ? (
                <div className="px-4 py-8 text-center text-[13px] text-white/60">
                  {effectiveState === "scheduled"
                    ? `Live commentary from ESPN will start automatically when ${homeTeam.shortName} vs ${awayTeam.shortName} kicks off.`
                    : "Commentary feed is currently unavailable for this match."}
                </div>
              ) : (
                <div className="divide-y divide-[#121212]">
                  {commentary.map((item) => (
                    <div key={item.id} className="flex items-start gap-3 px-4 py-3">
                      <span
                        data-preserve-dark="true"
                        className="mt-0.5 w-11 shrink-0 rounded-md bg-[#161616] py-1 text-center text-[11px] font-extrabold text-[#22c55e] tabular-nums"
                      >
                        {item.minuteLabel || "—"}
                      </span>
                      <div className="min-w-0 flex-1">
                        {item.type && item.type !== "Update" && (
                          <span className="mb-0.5 block text-[10.5px] font-extrabold uppercase tracking-wider text-white/55">
                            {item.type}
                          </span>
                        )}
                        <p className="text-[13px] leading-snug text-white/90">
                          {item.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 5: ODDS */}
          {activeTab === "Odds" && (
            <div>
              {odds ? (
                <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                  <div className="flex items-center justify-between border-b border-[#121212] px-4 py-3">
                    <h2 className="font-heading text-[15px] font-extrabold text-white">
                      Match Odds · {odds.provider}
                    </h2>
                    {odds.details && (
                      <span className="text-[11.5px] font-semibold text-white/65">
                        {odds.details}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-[#121212] text-center">
                    <div className="px-2 py-3.5">
                      <span className="block truncate text-[11px] font-semibold text-white/65">
                        {homeTeam.shortName}
                      </span>
                      <span className="mt-1 block text-[17px] font-black text-[#22c55e] tabular-nums">
                        {odds.homeMoneyline}
                      </span>
                      {odds.homeWinProb != null && (
                        <span className="mt-0.5 block text-[10.5px] text-white/55 tabular-nums">
                          {odds.homeWinProb}% implied
                        </span>
                      )}
                    </div>
                    <div className="px-2 py-3.5">
                      <span className="block text-[11px] font-semibold text-white/65">
                        Draw
                      </span>
                      <span className="mt-1 block text-[17px] font-black text-white tabular-nums">
                        {odds.drawMoneyline}
                      </span>
                      {odds.drawWinProb != null && (
                        <span className="mt-0.5 block text-[10.5px] text-white/55 tabular-nums">
                          {odds.drawWinProb}% implied
                        </span>
                      )}
                    </div>
                    <div className="px-2 py-3.5">
                      <span className="block truncate text-[11px] font-semibold text-white/65">
                        {awayTeam.shortName}
                      </span>
                      <span className="mt-1 block text-[17px] font-black text-white tabular-nums">
                        {odds.awayMoneyline}
                      </span>
                      {odds.awayWinProb != null && (
                        <span className="mt-0.5 block text-[10.5px] text-white/55 tabular-nums">
                          {odds.awayWinProb}% implied
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 divide-x divide-[#121212] border-t border-[#121212]">
                    <div className="px-4 py-3">
                      <span className="block text-[10.5px] font-semibold text-white/55">
                        Total Goals (O/U {odds.overUnder})
                      </span>
                      <span className="mt-0.5 block text-[13.5px] font-bold text-white tabular-nums">
                        Over {odds.overOdds} / Under {odds.underOdds}
                      </span>
                    </div>
                    <div className="px-4 py-3">
                      <span className="block text-[10.5px] font-semibold text-white/55">
                        Handicap Spread
                      </span>
                      <span className="mt-0.5 block text-[13.5px] font-bold text-white tabular-nums">
                        {odds.spread}
                      </span>
                    </div>
                  </div>
                </section>
              ) : (
                <section className="border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-7 text-center">
                  <FileText className="mx-auto h-7 w-7 text-white/45" />
                  <p className="mt-2 text-[14px] font-bold text-white">
                    Odds unavailable for this fixture
                  </p>
                  <p className="mt-1 text-[12px] text-white/60">
                    Sportsbook lines are published closer to kick-off on ESPN.
                  </p>
                </section>
              )}

              {insights.length > 0 && (
                <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
                  <div className="flex items-center gap-2 border-b border-[#121212] px-4 py-3">
                    <Sparkles className="h-4 w-4 text-[#22c55e]" />
                    <h2 className="font-heading text-[14.5px] font-extrabold text-white">
                      Pre-Match Form Insights
                    </h2>
                  </div>
                  <ul className="divide-y divide-[#121212] text-[12.5px] text-white/85">
                    {insights.map((txt, idx) => (
                      <li key={idx} className="px-4 py-2.5">
                        {txt}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* TAB 6: LIVE MATCH CHAT & REACTIONS */}
          {activeTab === "Chat" && (
            <MatchChatSection
              matchId={centerData?.matchId || norm.id}
              homeTeam={homeTeam}
              awayTeam={awayTeam}
              matchState={effectiveState}
              onOpenClubProfile={onOpenClubProfile}
              onOpenPlayerProfile={onOpenPlayerProfile}
            />
          )}
        </main>
      </div>
    </div>
  );
}
