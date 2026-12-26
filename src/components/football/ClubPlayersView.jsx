import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import {
  areStaticImagesWarm,
  ensureRosterPhotosOffline,
  getResolvedMemberPhoto,
  hasAllRosterPhotosCached,
  subscribeOfflinePhotos,
  warmStaticImages,
} from "@/src/data/offlinePhotoStore";

const COUNTRY_FLAG_MAP = {
  ARG: "🇦🇷",
  argentina: "🇦🇷",
  BRA: "🇧🇷",
  brazil: "🇧🇷",
  ENG: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  england: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  SCO: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  scotland: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  WAL: "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
  wales: "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
  NIR: "🇬🇧",
  "northern ireland": "🇬🇧",
  GBR: "🇬🇧",
  uk: "🇬🇧",
  "united kingdom": "🇬🇧",
  ESP: "🇪🇸",
  spain: "🇪🇸",
  FRA: "🇫🇷",
  france: "🇫🇷",
  GER: "🇩🇪",
  germany: "🇩🇪",
  POR: "🇵🇹",
  portugal: "🇵🇹",
  URU: "🇺🇾",
  uruguay: "🇺🇾",
  NED: "🇳🇱",
  netherlands: "🇳🇱",
  BEL: "🇧🇪",
  belgium: "🇧🇪",
  ITA: "🇮🇹",
  italy: "🇮🇹",
  NGA: "🇳🇬",
  nigeria: "🇳🇬",
  GHA: "🇬🇭",
  ghana: "🇬🇭",
  EGY: "🇪🇬",
  egypt: "🇪🇬",
  SEN: "🇸🇳",
  senegal: "🇸🇳",
  MAR: "🇲🇦",
  morocco: "🇲🇦",
  CIV: "🇨🇮",
  "ivory coast": "🇨🇮",
  "côte d'ivoire": "🇨🇮",
  CMR: "🇨🇲",
  cameroon: "🇨🇲",
  ALG: "🇩🇿",
  algeria: "🇩🇿",
  TUN: "🇹🇳",
  tunisia: "🇹🇳",
  NOR: "🇳🇴",
  norway: "🇳🇴",
  SWE: "🇸🇪",
  sweden: "🇸🇪",
  DEN: "🇩🇰",
  denmark: "🇩🇰",
  CRO: "🇭🇷",
  croatia: "🇭🇷",
  COL: "🇨🇴",
  colombia: "🇨🇴",
  ECU: "🇪🇨",
  ecuador: "🇪🇨",
  CHI: "🇨🇱",
  chile: "🇨🇱",
  USA: "🇺🇸",
  "united states": "🇺🇸",
  MEX: "🇲🇽",
  mexico: "🇲🇽",
  CAN: "🇨🇦",
  canada: "🇨🇦",
  JPN: "🇯🇵",
  japan: "🇯🇵",
  KOR: "🇰🇷",
  "south korea": "🇰🇷",
  KSA: "🇸🇦",
  "saudi arabia": "🇸🇦",
  TUR: "🇹🇷",
  turkey: "🇹🇷",
  türkiye: "🇹🇷",
  SUI: "🇨🇭",
  switzerland: "🇨🇭",
  AUT: "🇦🇹",
  austria: "🇦🇹",
  POL: "🇵🇱",
  poland: "🇵🇱",
  UKR: "🇺🇦",
  ukraine: "🇺🇦",
  SRB: "🇷🇸",
  serbia: "🇷🇸",
  HUN: "🇭🇺",
  hungary: "🇭🇺",
  IRL: "🇮🇪",
  ireland: "🇮🇪",
  "republic of ireland": "🇮🇪",
  AUS: "🇦🇺",
  australia: "🇦🇺",
  CZE: "🇨🇿",
  czechia: "🇨🇿",
  "czech republic": "🇨🇿",
  SVK: "🇸🇰",
  slovakia: "🇸🇰",
  SVN: "🇸🇮",
  slovenia: "🇸🇮",
  GRE: "🇬🇷",
  greece: "🇬🇷",
  ROU: "🇷🇴",
  romania: "🇷🇴",
  MLI: "🇲🇱",
  mali: "🇲🇱",
  GUI: "🇬🇳",
  guinea: "🇬🇳",
  COD: "🇨🇩",
  "dr congo": "🇨🇩",
  PAR: "🇵🇾",
  paraguay: "🇵🇾",
  PER: "🇵🇪",
  peru: "🇵🇪",
  VEN: "🇻🇪",
  venezuela: "🇻🇪",
  CRC: "🇨🇷",
  "costa rica": "🇨🇷",
  JAM: "🇯🇲",
  jamaica: "🇯🇲",
  FIN: "🇫🇮",
  finland: "🇫🇮",
  ISL: "🇮🇸",
  iceland: "🇮🇸",
  BIH: "🇧🇦",
  "bosnia and herzegovina": "🇧🇦",
  GEO: "🇬🇪",
  georgia: "🇬🇪",
  ALB: "🇦🇱",
  albania: "🇦🇱",
  MNE: "🇲🇪",
  montenegro: "🇲🇪",
  MKD: "🇲🇰",
  "north macedonia": "🇲🇰",
  RSA: "🇿🇦",
  "south africa": "🇿🇦",
  NZL: "🇳🇿",
  "new zealand": "🇳🇿",
  IRN: "🇮🇷",
  iran: "🇮🇷",
  ISR: "🇮🇱",
  israel: "🇮🇱",
  RUS: "🇷🇺",
  russia: "🇷🇺",
};

const ISO2_FLAG_OVERRIDES = {
  GB: "🇬🇧",
};

function iso2ToEmoji(code = "") {
  const upper = String(code || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "";
  if (ISO2_FLAG_OVERRIDES[upper]) return ISO2_FLAG_OVERRIDES[upper];
  const base = 127397;
  return String.fromCodePoint(upper.charCodeAt(0) + base, upper.charCodeAt(1) + base);
}

function getFlagEmoji(countryCode = "", nationality = "") {
  const codeUpper = String(countryCode || "").trim().toUpperCase();
  if (COUNTRY_FLAG_MAP[codeUpper]) return COUNTRY_FLAG_MAP[codeUpper];
  if (/^[A-Z]{2}$/.test(codeUpper)) return iso2ToEmoji(codeUpper);

  const rawNat = String(nationality || "").trim();
  if (rawNat) {
    const primary = rawNat.split("/")[0].trim().toLowerCase();
    if (COUNTRY_FLAG_MAP[primary]) return COUNTRY_FLAG_MAP[primary];
    const fullLower = rawNat.toLowerCase();
    if (COUNTRY_FLAG_MAP[fullLower]) return COUNTRY_FLAG_MAP[fullLower];
  }
  return "🌍";
}

function computeAgeFromDob(dob = "") {
  if (!dob) return null;
  const parsed = Date.parse(dob);
  if (Number.isNaN(parsed)) return null;
  const diff = Date.now() - parsed;
  const ageDate = new Date(diff);
  const years = Math.abs(ageDate.getUTCFullYear() - 1970);
  return years > 14 && years < 95 ? years : null;
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMarketValueCompact(mv = 0) {
  const val = Number(mv) || 0;
  if (val <= 0) return "-";
  if (val >= 1_000_000) {
    const millions = val / 1_000_000;
    const rounded = millions >= 10 ? Math.round(millions) : Number(millions.toFixed(1));
    return `${rounded}m`;
  }
  if (val >= 1_000) {
    return `${Math.round(val / 1_000)}k`;
  }
  return "-";
}

function resolvePositionGroup(member) {
  const pg = member?.positionGroup;
  if (pg === "Attacker" || pg === "Midfielder" || pg === "Defender" || pg === "Goalkeeper") {
    return pg;
  }
  const pos = String(member?.position || "").toUpperCase();
  if (pos === "GK" || pos.includes("KEEP")) return "Goalkeeper";
  if (
    pos === "DEF" ||
    pos.includes("CB") ||
    pos.includes("LB") ||
    pos.includes("RB") ||
    pos.includes("WB") ||
    pos.includes("BACK") ||
    pos.includes("DEFEND")
  ) {
    return "Defender";
  }
  if (
    pos === "MID" ||
    pos.includes("CM") ||
    pos.includes("DM") ||
    pos.includes("AM") ||
    pos.includes("MIDFIELD")
  ) {
    return "Midfielder";
  }
  return "Attacker";
}

function getCoachRoleSortRank(member) {
  const role = String(member?.staffRole || member?.position || "").toLowerCase();
  if (role.includes("head coach") || role === "manager") return 0;
  if (role.includes("assistant")) return 1;
  if (role.includes("goalkeeper")) return 2;
  if (role.includes("fitness") || role.includes("conditioning")) return 3;
  return 4;
}

function getStaffRoleSortRank(member) {
  const role = String(member?.staffRole || member?.position || "").toLowerCase();
  if (role.includes("chairman") || role.includes("president")) return 0;
  if (role.includes("owner")) return 1;
  if (role.includes("chief executive") || role === "ceo") return 2;
  if (role.includes("sporting") || role.includes("director of football")) return 3;
  return 4;
}

function MemberRoundAvatar({ member, fallbackColor = "#085098", sizeClass = "h-11 w-11", revealMedia = true }) {
  const [failed, setFailed] = useState(false);

  const cachedSrc = getResolvedMemberPhoto(member?.photoUrl);
  const resolvedSrc = cachedSrc === null ? member?.photoUrl || "" : cachedSrc;

  useEffect(() => {
    setFailed(false);
  }, [member?.photoUrl, resolvedSrc]);

  const bg = member?.clubColor || fallbackColor;

  return (
    <span
      className={`relative flex ${sizeClass} shrink-0 items-end justify-center overflow-hidden rounded-full border border-white/15`}
      style={{ backgroundColor: bg }}
    >
      {revealMedia && !failed && resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={member.name}
          loading="eager"
          decoding="sync"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full scale-[1.06] object-cover object-top"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[12px] font-extrabold text-white">
          {getInitials(member?.shortName || member?.name)}
        </span>
      )}
    </span>
  );
}

function CoachSectionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-[19px] w-[19px] text-white" aria-hidden="true">
      <circle cx="12" cy="6.2" r="3.4" />
      <path d="M5.2 20c.3-4.1 3.1-6.5 6.8-6.5s6.5 2.4 6.8 6.5H5.2Zm6.8-5.5-1.1 2.2 1.1 2.1 1.1-2.1-1.1-2.2Z" />
    </svg>
  );
}

function StaffSectionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-[19px] w-[19px] text-white" aria-hidden="true">
      <circle cx="12" cy="7.2" r="2.7" />
      <circle cx="6.2" cy="9.2" r="2.1" />
      <circle cx="17.8" cy="9.2" r="2.1" />
      <path d="M7.6 19.5c.3-3.1 2-5 4.4-5s4.1 1.9 4.4 5H7.6Zm-5 0c.2-2.3 1.4-3.7 3.2-3.7.7 0 1.4.2 1.9.6a5.8 5.8 0 0 0-.9 3.1H2.6Zm14.6 0a5.8 5.8 0 0 0-.9-3.1c.5-.4 1.2-.6 1.9-.6 1.8 0 3 1.4 3.2 3.7h-4.2Z" />
    </svg>
  );
}

function AttackerSectionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-[19px] w-[19px] text-white" aria-hidden="true">
      <circle cx="15" cy="4.8" r="2" />
      <path d="M13.6 7.8 9.2 10l1.1 1.8 2.6-1-1.6 3.5-4.4 2.4 1 1.8 5.1-2.7 1.4-2.8 2.1 2-.5 4.5h2l.7-5.5-2.7-2.6 1.4-2.4 2.6 1.2.8-1.8-3.8-1.9a1.8 1.8 0 0 0-1.6.1l-2.8 1.2Z" />
    </svg>
  );
}

function MidfielderSectionIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-[19px] w-[19px] text-white"
      aria-hidden="true"
    >
      <rect x="2.5" y="5" width="19" height="14" rx="1.8" />
      <line x1="12" y1="5" x2="12" y2="19" />
      <circle cx="12" cy="12" r="2.7" />
      <rect x="2.5" y="8.8" width="3" height="6.4" />
      <rect x="18.5" y="8.8" width="3" height="6.4" />
    </svg>
  );
}

function DefenderSectionIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      className="h-[18px] w-[18px] text-white"
      aria-hidden="true"
    >
      <path d="M12 3.2 4.5 6.3v5.4c0 4.6 3.2 8.1 7.5 9.3 4.3-1.2 7.5-4.7 7.5-9.3V6.3L12 3.2Z" />
      <path d="M9.5 12h5M12 9.5v5" />
    </svg>
  );
}

function GoalkeeperSectionIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-[19px] w-[19px] text-white" aria-hidden="true">
      <path d="M15.4 4.2a1.1 1.1 0 0 1 1.1 1.1v4.9l1.3-1.2a1.1 1.1 0 1 1 1.5 1.6l-3.4 3.4-.3 3.4a2.3 2.3 0 0 1-2.3 2.1H9.7a2.4 2.4 0 0 1-2.4-2.4V8.4a1 1 0 0 1 2 0v3.3h.6V5.5a1 1 0 0 1 2 0v5.6h.6V4.5a1 1 0 0 1 2 0v6.6h.6V5.3a1.1 1.1 0 0 1 1.1-1.1h.2Z" />
    </svg>
  );
}

function InjuryMedicalBadge({ title }) {
  return (
    <span
      title={title ? `Injured (${title})` : "Injured"}
      aria-label="Injured"
      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border border-black/15 bg-white shadow-sm"
    >
      <svg viewBox="0 0 16 16" className="h-3 w-3 text-[#dc2626]" fill="currentColor" aria-hidden="true">
        <path d="M6.5 2.5h3v4h4v3h-4v4h-3v-4h-4v-3h4v-4Z" />
      </svg>
    </span>
  );
}

export default function ClubPlayersView({
  roster = [],
  club,
  loading = false,
  onSelectMember,
  activeSelectedId = null,
}) {
  const clubColor = club?.clubColor || roster[0]?.clubColor || "#085098";
  const clubIdentity = club?.id || club?.name || "club";

  const availableSeasons = useMemo(() => {
    const set = new Set(["2026/2027"]);
    for (const member of roster) {
      if (member?.seasonStats && typeof member.seasonStats === "object") {
        for (const sKey of Object.keys(member.seasonStats)) {
          if (/^\d{4}\/\d{4}$/.test(sKey)) {
            set.add(sKey);
          }
        }
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [roster]);

  const [selectedSeason, setSelectedSeason] = useState("2026/2027");
  const [showSeasonMenu, setShowSeasonMenu] = useState(false);
  const [expandCoaches, setExpandCoaches] = useState(false);
  const [photosReady, setPhotosReady] = useState(() => {
    if (!roster || roster.length === 0) return false;
    const urls = roster.slice(0, 44).map((m) => m?.photoUrl).filter(Boolean);
    return hasAllRosterPhotosCached(roster) || areStaticImagesWarm(urls);
  });
  const [, setPhotoStoreVersion] = useState(0);

  useEffect(() => {
    return subscribeOfflinePhotos(() => setPhotoStoreVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    if (!roster || roster.length === 0) {
      setPhotosReady(false);
      return;
    }
    const urls = roster.slice(0, 44).map((m) => m?.photoUrl).filter(Boolean);
    if (hasAllRosterPhotosCached(roster) || areStaticImagesWarm(urls)) {
      setPhotosReady(true);
      return;
    }
    let cancelled = false;
    setPhotosReady(false);
    Promise.allSettled([
      ensureRosterPhotosOffline(roster, { maxUrls: 44, maxWaitMs: 2400 }),
      warmStaticImages(urls, 2000),
    ]).finally(() => {
      if (!cancelled) {
        setPhotosReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [roster]);

  useEffect(() => {
    setSelectedSeason(availableSeasons[0] || "2026/2027");
    setShowSeasonMenu(false);
    setExpandCoaches(false);
  }, [clubIdentity]);

  useEffect(() => {
    if (!availableSeasons.includes(selectedSeason)) {
      setSelectedSeason(availableSeasons[0] || "2026/2027");
    }
  }, [availableSeasons, selectedSeason]);

  const seasonIdx = availableSeasons.indexOf(selectedSeason);
  const hasPrevSeason = seasonIdx !== -1 && seasonIdx < availableSeasons.length - 1;
  const hasNextSeason = seasonIdx > 0;

  const handlePrevSeason = useCallback(() => {
    if (!hasPrevSeason) return;
    setSelectedSeason(availableSeasons[seasonIdx + 1]);
    setShowSeasonMenu(false);
  }, [availableSeasons, hasPrevSeason, seasonIdx]);

  const handleNextSeason = useCallback(() => {
    if (!hasNextSeason) return;
    setSelectedSeason(availableSeasons[seasonIdx - 1]);
    setShowSeasonMenu(false);
  }, [availableSeasons, hasNextSeason, seasonIdx]);

  const { coaches, staff, attackers, midfielders, defenders, goalkeepers } = useMemo(() => {
    const coachList = [];
    const staffList = [];
    const posBuckets = {
      Attacker: [],
      Midfielder: [],
      Defender: [],
      Goalkeeper: [],
    };

    const getSortStats = (p) => {
      const seasonEntry = p?.seasonStats?.[selectedSeason];
      const apps = seasonEntry ? seasonEntry.appearances ?? 0 : p?.appearances ?? 0;
      return {
        apps: Number(apps) || 0,
        mv: Number(p?.marketValue) || 0,
      };
    };

    for (const member of roster) {
      if (!member) continue;
      if (member.memberType === "staff") {
        staffList.push(member);
      } else if (member.memberType === "coach" || member.isManager) {
        coachList.push(member);
      } else {
        const grp = resolvePositionGroup(member);
        posBuckets[grp].push(member);
      }
    }

    coachList.sort((a, b) => {
      const diff = getCoachRoleSortRank(a) - getCoachRoleSortRank(b);
      if (diff !== 0) return diff;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });

    staffList.sort((a, b) => {
      const diff = getStaffRoleSortRank(a) - getStaffRoleSortRank(b);
      if (diff !== 0) return diff;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });

    const sortPositionBucket = (arr) =>
      arr.sort((a, b) => {
        const sa = getSortStats(a);
        const sb = getSortStats(b);
        if (sb.apps !== sa.apps) return sb.apps - sa.apps;
        if (sb.mv !== sa.mv) return sb.mv - sa.mv;
        return (Number(a.shirtNumber) || 999) - (Number(b.shirtNumber) || 999);
      });

    return {
      coaches: coachList,
      staff: staffList,
      attackers: sortPositionBucket(posBuckets.Attacker),
      midfielders: sortPositionBucket(posBuckets.Midfielder),
      defenders: sortPositionBucket(posBuckets.Defender),
      goalkeepers: sortPositionBucket(posBuckets.Goalkeeper),
    };
  }, [roster, selectedSeason]);

  const visibleCoaches = expandCoaches ? coaches : coaches.slice(0, 4);

  const getSeasonMetrics = useCallback(
    (player, isGoalkeeper) => {
      const seasonMap = player?.seasonStats;
      if (seasonMap && typeof seasonMap === "object" && Object.keys(seasonMap).length > 0) {
        const entry = seasonMap[selectedSeason];
        if (!entry || !entry.appearances || entry.appearances <= 0) {
          return { apps: "-", col2: "-", col3: "-", mv: formatMarketValueCompact(player.marketValue) };
        }
        return {
          apps: String(entry.appearances),
          col2: isGoalkeeper ? String(entry.saves ?? 0) : String(entry.goals ?? 0),
          col3: isGoalkeeper ? String(entry.cleanSheets ?? 0) : String(entry.assists ?? 0),
          mv: formatMarketValueCompact(player.marketValue),
        };
      }

      // Un-enriched fallback for current season only
      if (selectedSeason === availableSeasons[0]) {
        const apps = Number(player?.appearances ?? 0);
        if (apps > 0) {
          return {
            apps: String(apps),
            col2: isGoalkeeper ? String(player?.saves ?? 0) : String(player?.goals ?? 0),
            col3: isGoalkeeper ? String(player?.cleanSheets ?? 0) : String(player?.assists ?? 0),
            mv: formatMarketValueCompact(player?.marketValue),
          };
        }
      }

      return { apps: "-", col2: "-", col3: "-", mv: formatMarketValueCompact(player?.marketValue) };
    },
    [availableSeasons, selectedSeason]
  );

  const positionSections = [
    { key: "Attacker", label: "Attacker", icon: AttackerSectionIcon, list: attackers, isGK: false },
    { key: "Midfielder", label: "Midfielder", icon: MidfielderSectionIcon, list: midfielders, isGK: false },
    { key: "Defender", label: "Defender", icon: DefenderSectionIcon, list: defenders, isGK: false },
    { key: "Goalkeeper", label: "Goalkeeper", icon: GoalkeeperSectionIcon, list: goalkeepers, isGK: true },
  ];

  if (loading && roster.length === 0) {
    return (
      <div className="bg-[#121212]">
        <div className="flex items-center justify-between px-3 pt-2.5 pb-2">
          <div className="h-8 w-24 animate-pulse rounded-full bg-[#1E1E1E]" />
          <div className="h-6 w-28 animate-pulse rounded bg-[#1E1E1E]" />
          <div className="h-8 w-20 animate-pulse rounded-full bg-[#1E1E1E]" />
        </div>
        <div data-box-track="true" className="grid grid-cols-2 gap-[1px] bg-[#121212]">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex h-[76px] items-center gap-2.5 bg-[#1E1E1E] px-3">
              <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-white/10" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-24 animate-pulse rounded bg-white/10" />
                <div className="h-2.5 w-16 animate-pulse rounded bg-white/10" />
              </div>
            </div>
          ))}
        </div>
        <div data-box-track="true" className="mt-4 space-y-[1px] bg-[#121212]">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex h-[76px] items-center justify-between bg-[#1E1E1E] px-3">
              <div className="flex items-center gap-2.5">
                <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-white/10" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-white/10" />
                  <div className="h-2.5 w-20 animate-pulse rounded bg-white/10" />
                </div>
              </div>
              <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (roster.length === 0) {
    return (
      <div className="bg-[#1E1E1E] px-4 py-8 text-center text-[13px] text-white/65">
        Squad &amp; staff data for {club?.name || "this club"} is syncing.
      </div>
    );
  }

  return (
    <div className="bg-[#121212] pb-4">
      {/* Season Switcher Bar: < Previous | 2026/2027 ▾ | Next > */}
      <div className="relative flex items-center justify-between border-b border-[#121212] bg-[#121212] px-3 pt-2.5 pb-2">
        <button
          type="button"
          disabled={!hasPrevSeason}
          onClick={handlePrevSeason}
          data-pill-surface="true"
          className="flex min-h-[36px] items-center gap-1 rounded-full border border-white/[0.08] bg-[#1E1E1E] px-3 text-[12px] font-bold text-white/90 transition-colors hover:bg-[#262626] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowSeasonMenu((v) => !v)}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 text-[16px] font-extrabold tracking-tight text-white hover:bg-white/[0.05]"
          >
            <span className="tabular-nums">{selectedSeason}</span>
            <ChevronDown className="h-3.5 w-3.5 text-white/80" />
          </button>

          {showSeasonMenu && (
            <div
              data-dropdown-surface="true"
              className="absolute left-1/2 top-full z-40 mt-1 w-40 -translate-x-1/2 overflow-hidden rounded-xl border border-white/10 bg-[#1E1E1E] py-1 shadow-xl"
            >
              {availableSeasons.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSelectedSeason(s);
                    setShowSeasonMenu(false);
                  }}
                  className={`flex w-full items-center justify-between px-3.5 py-2.5 text-[12.5px] font-bold tabular-nums ${
                    selectedSeason === s
                      ? "bg-[#16a34a]/20 text-[#22c55e]"
                      : "text-white/85 hover:bg-white/[0.04]"
                  }`}
                >
                  <span>{s}</span>
                  {s === availableSeasons[0] && (
                    <span className="text-[10px] font-semibold text-white/50">Current</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={!hasNextSeason}
          onClick={handleNextSeason}
          data-pill-surface="true"
          className="flex min-h-[36px] items-center gap-1 rounded-full border border-white/[0.08] bg-[#1E1E1E] px-3 text-[12px] font-bold text-white/90 transition-colors hover:bg-[#262626] disabled:opacity-40"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Coach Section (2-column grid + Expand all) */}
      {coaches.length > 0 && (
        <section>
          <div className="flex items-center gap-2 bg-[#121212] px-3.5 pt-3 pb-2">
            <CoachSectionIcon />
            <h3 className="font-heading text-[16.5px] font-extrabold tracking-tight text-white">
              Coach
            </h3>
          </div>

          <div data-box-track="true" className="grid auto-rows-[76px] grid-cols-2 gap-[1px] bg-[#121212]">
            {visibleCoaches.map((coach) => {
              const age =
                typeof coach.age === "number" && coach.age > 0
                  ? coach.age
                  : computeAgeFromDob(coach.dateOfBirth);
              const flag = getFlagEmoji(coach.countryCode, coach.nationality);
              const isSelected = activeSelectedId && activeSelectedId === coach.id;
              return (
                <button
                  key={coach.id}
                  type="button"
                  onClick={() => onSelectMember?.(coach)}
                  className={`flex h-[76px] w-full items-center gap-2.5 overflow-hidden bg-[#1E1E1E] px-3 text-left transition-colors hover:bg-[#252525] ${
                    isSelected ? "ring-1 ring-inset ring-[#22c55e]" : ""
                  }`}
                >
                  <MemberRoundAvatar
                    member={coach}
                    fallbackColor={clubColor}
                    sizeClass="h-11 w-11"
                    revealMedia={photosReady}
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold leading-tight text-white">
                      {coach.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] font-medium text-white/75">
                      {coach.staffRole || "Head Coach"}
                    </span>
                    {(age || coach.nationality) && (
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-tight text-white/60">
                        <span className="shrink-0 text-[12px] leading-none">{flag}</span>
                        <span className="truncate">
                          {[age ? `Age ${age}` : "", coach.nationality].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {coaches.length > 4 && (
            <button
              type="button"
              onClick={() => setExpandCoaches((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 bg-[#121212] py-2.5 text-[13px] font-bold text-white/90 transition-colors hover:text-white"
            >
              <span>{expandCoaches ? "Show less" : "Expand all"}</span>
              {expandCoaches ? (
                <ChevronUp className="h-3.5 w-3.5 text-white/80" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-white/80" />
              )}
            </button>
          )}
        </section>
      )}

      {/* Executive / Club Staff Section */}
      {staff.length > 0 && (
        <section>
          <div className="flex items-center gap-2 bg-[#121212] px-3.5 pt-3.5 pb-2">
            <StaffSectionIcon />
            <h3 className="font-heading text-[16.5px] font-extrabold tracking-tight text-white">
              Staff
            </h3>
          </div>

          <div className="bg-[#121212]">
            {staff.map((person) => {
              const age =
                typeof person.age === "number" && person.age > 0
                  ? person.age
                  : computeAgeFromDob(person.dateOfBirth);
              const flag = getFlagEmoji(person.countryCode, person.nationality);
              const isSelected = activeSelectedId && activeSelectedId === person.id;
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => onSelectMember?.(person)}
                  className={`flex h-[76px] w-full items-center gap-3 overflow-hidden border-b border-[#121212] bg-[#1E1E1E] px-3.5 text-left transition-colors last:border-b-0 hover:bg-[#252525] ${
                    isSelected ? "ring-1 ring-inset ring-[#22c55e]" : ""
                  }`}
                >
                  <MemberRoundAvatar
                    member={person}
                    fallbackColor={clubColor}
                    sizeClass="h-11 w-11"
                    revealMedia={photosReady}
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold leading-tight text-white">
                      {person.name}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] font-medium text-white/75">
                      {person.staffRole || person.position || "Club Staff"}
                    </span>
                    {(age || person.nationality) && (
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-tight text-white/60">
                        <span className="shrink-0 text-[12px] leading-none">{flag}</span>
                        <span className="truncate">
                          {[age ? `Age ${age}` : "", person.nationality].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Position-Grouped Squad Sections: Attacker, Midfielder, Defender, Goalkeeper */}
      {positionSections.map(({ key, label, icon: Icon, list, isGK }) => {
        if (list.length === 0) return null;
        return (
          <section key={key}>
            <div className="flex items-center justify-between bg-[#121212] px-3.5 pt-4 pb-2">
              <div className="flex items-center gap-2">
                <Icon />
                <h3 className="font-heading text-[16.5px] font-extrabold tracking-tight text-white">
                  {label}
                </h3>
              </div>

              <div className="grid w-[176px] shrink-0 grid-cols-4 text-center text-[11.5px] font-semibold text-white/85">
                <span>Apps</span>
                <span>{isGK ? "SV" : "G"}</span>
                <span>{isGK ? "CLR" : "A"}</span>
                <span>MV(€)</span>
              </div>
            </div>

            <div className="bg-[#121212]">
              {list.map((player) => {
                const age =
                  typeof player.age === "number" && player.age > 0
                    ? player.age
                    : computeAgeFromDob(player.dateOfBirth);
                const flag = getFlagEmoji(player.countryCode, player.nationality);
                const metrics = getSeasonMetrics(player, isGK);
                const isSelected = activeSelectedId && activeSelectedId === player.id;

                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => onSelectMember?.(player)}
                    className={`flex h-[76px] w-full items-center justify-between overflow-hidden border-b border-[#121212] bg-[#1E1E1E] px-3 text-left transition-colors last:border-b-0 hover:bg-[#252525] ${
                      isSelected ? "ring-1 ring-inset ring-[#22c55e]" : ""
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 pr-2">
                      <span className="w-6 shrink-0 text-center text-[13.5px] font-bold text-white/90 tabular-nums">
                        {player.shirtNumber || "–"}
                      </span>

                      <MemberRoundAvatar
                        member={player}
                        fallbackColor={clubColor}
                        sizeClass="h-11 w-11"
                        revealMedia={photosReady}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-bold leading-tight text-white">
                            {player.name}
                          </span>
                          {player.injured && <InjuryMedicalBadge title={player.injuryText} />}
                        </div>

                        {(age || player.nationality) && (
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] leading-tight text-white/60">
                            <span className="shrink-0 text-[12px] leading-none">{flag}</span>
                            <span className="truncate">
                              {[age ? `Age ${age}` : "", player.nationality]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid w-[176px] shrink-0 grid-cols-4 items-center text-center text-[13px] font-semibold text-white/90 tabular-nums">
                      <span className="border-l border-white/[0.08] py-1">{metrics.apps}</span>
                      <span className="border-l border-white/[0.08] py-1">{metrics.col2}</span>
                      <span className="border-l border-white/[0.08] py-1">{metrics.col3}</span>
                      <span className="border-l border-white/[0.08] py-1">{metrics.mv}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
