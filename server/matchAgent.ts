import fs from "fs";
import path from "path";
import { footballClubAgent, type MatchGoalScorer } from "./clubAgent.ts";

export type MatchRegion = "Europe" | "Americas" | "Asia/Africa";
export type MatchStatusType = "live" | "finished" | "upcoming";
export type GoalScorerItem = MatchGoalScorer;

export interface MatchTeamInfo {
  id: string;
  externalId: string;
  name: string;
  shortName: string;
  abbr: string;
  logo: string;
  rank: number | null;
  color: string;
  score: number | null;
}

export interface MatchItem {
  id: string;
  stageId: string;
  leagueName: string;
  leagueLogo: string;
  country: string;
  region: MatchRegion;
  isTop: boolean;
  roundLabel: string;
  dateKey: string; // YYYYMMDD
  utcTime: string;
  timestamp: number;
  timeLabel: string;
  status: MatchStatusType;
  statusLabel: string; // e.g. "55'", "HT", "FT", "2:00 pm"
  home: MatchTeamInfo;
  away: MatchTeamInfo;
  tvChannels: string[];
  goalScorers?: MatchGoalScorer[];
  goalScorersScoreKey?: string;
}

export interface MatchLeagueGroup {
  stageId: string;
  name: string;
  country: string;
  region: MatchRegion;
  isTop: boolean;
  priority: number;
  logo: string;
  matches: MatchItem[];
}

export interface MatchDayData {
  dateKey: string;
  fetchedAt: string;
  totalMatches: number;
  liveCount: number;
  leagues: MatchLeagueGroup[];
}

interface MatchDatabaseSchema {
  version: number;
  source: string;
  lastUpdatedAt: string;
  nextUpdateAt: string;
  days: Record<string, MatchDayData>;
}

const MATCH_DB_VERSION = 1;
const DB_DIR = path.resolve(process.cwd(), ".cache");
const MATCH_DB_FILE = path.join(DB_DIR, "matches-db.json");
export const FOUR_MINUTES_MS = 4 * 60 * 1000;
export const LIVE_WATCH_INTERVAL_MS = 8 * 1000; // Ultra-fast 8s LiveScore live eye watch
const DAY_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;

export interface MatchLiveChangeEvent {
  changedDateKeys: string[];
  changedMatches: MatchItem[];
  statsImpactMatches: MatchItem[];
  updatedAt: string;
}

const LIVESCORE_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  Origin: "https://www.livescore.com",
  Referer: "https://www.livescore.com/",
};

const FOTMOB_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

function formatDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

function parseDateKeyToUtc(dateKey: string): Date {
  const y = Number(dateKey.slice(0, 4));
  const m = Number(dateKey.slice(4, 6)) - 1;
  const d = Number(dateKey.slice(6, 8));
  return new Date(Date.UTC(y, m, d));
}

function addDaysToKey(dateKey: string, delta: number): string {
  const dt = parseDateKeyToUtc(dateKey);
  return formatDateKey(new Date(dt.getTime() + delta * DAY_MS));
}

function getWindowDateKeys(startOffset = -7, endOffset = 14): string[] {
  const now = Date.now();
  const keys: string[] = [];
  for (let offset = startOffset; offset <= endOffset; offset++) {
    keys.push(formatDateKey(new Date(now + offset * DAY_MS)));
  }
  return keys;
}

function normalizeText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MATCH_CLUB_ALIASES: Record<string, string> = {
  "manchester united": "man utd",
  "man united": "man utd",
  "manchester city": "man city",
  "fc barcelona": "fc barcelona",
  barcelona: "fc barcelona",
  "atletico madrid": "atletico madrid",
  "club atletico de madrid": "atletico madrid",
  "bayern munchen": "bayern munich",
  "fc bayern munchen": "bayern munich",
  "paris saint germain": "paris saint germain",
  psg: "paris saint germain",
  "inter milan": "inter milan",
  inter: "inter milan",
  internazionale: "inter milan",
  "ac milan": "ac milan",
  "tottenham hotspur": "tottenham",
  spurs: "tottenham",
  "newcastle united": "newcastle",
  "wolverhampton wanderers": "wolves",
  "nottingham forest": "nottm forest",
  "brighton hove albion": "brighton",
  "brighton and hove albion": "brighton",
  "celta de vigo": "celta vigo",
  celta: "celta vigo",
  "rc celta": "celta vigo",
  "deportivo alaves": "deportivo alaves",
  alaves: "deportivo alaves",
  "real betis": "real betis",
  betis: "real betis",
  "sevilla fc": "sevilla fc",
  sevilla: "sevilla fc",
  "valencia cf": "valencia cf",
  valencia: "valencia cf",
};

function canonicalTeamKey(name: string): string {
  const n = normalizeText(name);
  return MATCH_CLUB_ALIASES[n] || n;
}

function parseEsdToDate(esd?: number | string): Date | null {
  if (!esd) return null;
  const s = String(esd).trim();
  if (!/^\d{14}$/.test(s)) return null;
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(4, 6)) - 1;
  const d = Number(s.slice(6, 8));
  const hh = Number(s.slice(8, 10));
  const mm = Number(s.slice(10, 12));
  const ss = Number(s.slice(12, 14));
  return new Date(Date.UTC(y, m, d, hh, mm, ss));
}

function formatClockLabel(date: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return "TBD";
  return date
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "UTC",
    })
    .toLowerCase();
}

const EUROPE_COUNTRIES = new Set([
  "england", "spain", "italy", "germany", "france", "portugal", "netherlands",
  "belgium", "scotland", "wales", "ireland", "northern ireland", "turkey",
  "turkiye", "greece", "austria", "switzerland", "denmark", "norway", "sweden",
  "finland", "poland", "czech republic", "czechia", "croatia", "serbia",
  "ukraine", "romania", "hungary", "bulgaria", "slovakia", "slovenia",
  "russia", "cyprus", "israel", "iceland", "international", "europe",
  "champions league", "europa league", "conference league",
]);

const AMERICAS_COUNTRIES = new Set([
  "usa", "united states", "canada", "mexico", "brazil", "argentina",
  "colombia", "chile", "uruguay", "ecuador", "peru", "paraguay", "bolivia",
  "venezuela", "costa rica", "jamaica", "panama", "honduras", "guatemala",
  "el salvador", "south america", "north america", "concacaf", "conmebol",
]);

function classifyRegion(country: string, leagueName: string): MatchRegion {
  const c = normalizeText(country);
  const l = normalizeText(leagueName);
  if (AMERICAS_COUNTRIES.has(c) || l.includes("mls") || l.includes("libertadores") || l.includes("sudamericana") || l.includes("brasileiro") || l.includes("liga mx")) {
    return "Americas";
  }
  if (
    EUROPE_COUNTRIES.has(c) ||
    l.includes("uefa") ||
    l.includes("champions league") ||
    l.includes("europa league") ||
    l.includes("conference league") ||
    l.includes("premier league") ||
    l.includes("laliga") ||
    l.includes("la liga") ||
    l.includes("bundesliga") ||
    l.includes("serie a") ||
    l.includes("ligue 1")
  ) {
    return "Europe";
  }
  return "Asia/Africa";
}

interface TopRule {
  match: (leagueNorm: string, countryNorm: string) => boolean;
  priority: number;
  localLogo?: string;
}

const TOP_LEAGUE_RULES: TopRule[] = [
  {
    match: (l) => l.includes("champions league") && !l.includes("afc") && !l.includes("caf") && !l.includes("concacaf") && !l.includes("women"),
    priority: 1,
    localLogo: "/assets/cups/champions-league.png",
  },
  {
    match: (l, c) => l === "premier league" && c === "england",
    priority: 2,
    localLogo: "/assets/leagues/epl.png?v=3",
  },
  {
    match: (l, c) => (l === "laliga" || l === "la liga" || l === "laliga ea sports") && c === "spain",
    priority: 3,
    localLogo: "/assets/leagues/laliga.png?v=3",
  },
  {
    match: (l, c) => l === "serie a" && c === "italy",
    priority: 4,
    localLogo: "/assets/leagues/seriea.png?v=3",
  },
  {
    match: (l, c) => l === "bundesliga" && c === "germany",
    priority: 5,
    localLogo: "/assets/leagues/bundesliga.png?v=3",
  },
  {
    match: (l, c) => l === "ligue 1" && c === "france",
    priority: 6,
    localLogo: "/assets/leagues/ligue1.png?v=3",
  },
  {
    match: (l) => l.includes("europa league") && !l.includes("women"),
    priority: 7,
    localLogo: "/assets/cups/europa-league.png",
  },
  {
    match: (l) => l.includes("conference league"),
    priority: 8,
    localLogo: "/assets/cups/conference-league.png",
  },
  {
    match: (l, c) => (l.includes("saudi") || l.includes("roshn")) && c.includes("saudi"),
    priority: 9,
    localLogo: "/assets/leagues/spl.png?v=3",
  },
  {
    match: (l, c) => (l.includes("npfl") || l.includes("premier football league") || l === "premier league") && c === "nigeria",
    priority: 10,
  },
  {
    match: (l, c) => (l.includes("fa cup") && c === "england"),
    priority: 11,
    localLogo: "/assets/cups/fa-cup.png",
  },
  {
    match: (l, c) => l.includes("efl cup") || l.includes("carabao"),
    priority: 12,
    localLogo: "/assets/cups/carabao-cup.png",
  },
  {
    match: (l) => l.includes("copa del rey"),
    priority: 13,
    localLogo: "/assets/cups/copa-del-rey.png",
  },
  {
    match: (l) => l.includes("dfb pokal"),
    priority: 14,
    localLogo: "/assets/cups/dfb-pokal.png",
  },
  {
    match: (l) => l.includes("coppa italia"),
    priority: 15,
    localLogo: "/assets/cups/coppa-italia.png",
  },
  {
    match: (l) => l.includes("coupe de france"),
    priority: 16,
    localLogo: "/assets/cups/coupe-de-france.png",
  },
  {
    match: (l) => l.includes("world cup") && !l.includes("women"),
    priority: 17,
    localLogo: "/assets/cups/world-cup.png",
  },
  {
    match: (l) => l.includes("nations league"),
    priority: 18,
    localLogo: "/assets/cups/nations-league.png",
  },
  {
    match: (l, c) => l === "championship" && c === "england",
    priority: 19,
  },
  {
    match: (l, c) => l === "eredivisie" && c === "netherlands",
    priority: 20,
  },
  {
    match: (l, c) => (l.includes("liga portugal") || l.includes("primeira liga")) && c === "portugal",
    priority: 21,
  },
  {
    match: (l, c) => (l.includes("mls") || l.includes("major league soccer")) && (c === "usa" || c === "united states"),
    priority: 22,
  },
  {
    match: (l) => l.includes("copa libertadores"),
    priority: 23,
    localLogo: "/assets/cups/copa-libertadores.png",
  },
  {
    match: (l) => l.includes("afc champions league"),
    priority: 24,
    localLogo: "/assets/cups/afc-champions-league.png",
  },
  {
    match: (l, c) => l.includes("serie a") && c === "brazil",
    priority: 25,
  },
  {
    match: (l, c) => l.includes("liga mx") && c === "mexico",
    priority: 26,
  },
  {
    match: (l, c) => l.includes("super lig") && (c === "turkey" || c === "turkiye"),
    priority: 27,
  },
];

function evaluateTopLeague(leagueName: string, country: string): { isTop: boolean; priority: number; localLogo?: string } {
  const l = normalizeText(leagueName);
  const c = normalizeText(country);
  for (const rule of TOP_LEAGUE_RULES) {
    if (rule.match(l, c)) {
      return { isTop: true, priority: rule.priority, localLogo: rule.localLogo };
    }
  }
  return { isTop: false, priority: 100 };
}

function displayLeagueName(rawName: string, country: string): string {
  const l = normalizeText(rawName);
  const c = normalizeText(country);
  if (l === "laliga" || l === "laliga ea sports") return "La Liga";
  if (c === "nigeria" && (l.includes("premier") || l.includes("npfl"))) return "Nigeria PFL";
  return rawName;
}

function buildTeamLogoUrl(imgPath?: string, teamId?: string | number): string {
  if (imgPath && imgPath.trim().length > 0) {
    return `https://lsm-static-prod.livescore.com/medium/${imgPath.replace(/^\/+/, "")}`;
  }
  if (teamId) {
    return `https://images.fotmob.com/image_resources/logo/teamlogo/${teamId}.png`;
  }
  return "";
}

function extractEnetTeamId(imgPath?: string, fallbackId?: string | number): string {
  if (imgPath) {
    const m = imgPath.match(/enet\/(\d+)/i);
    if (m?.[1]) return m[1];
  }
  return String(fallbackId || "");
}

function makeShortTeamName(name: string): string {
  const n = String(name || "").trim();
  const map: Record<string, string> = {
    "Manchester United": "Man Utd",
    "Manchester City": "Man City",
    "Deportivo Alaves": "Alavés",
    "Deportivo Alavés": "Alavés",
    "Celta Vigo": "Celta",
    "RC Celta": "Celta",
    "Real Betis": "Betis",
    "Atletico Madrid": "Atlético",
    "Atlético Madrid": "Atlético",
    "FC Barcelona": "Barcelona",
    "Tottenham Hotspur": "Tottenham",
    "Newcastle United": "Newcastle",
    "Wolverhampton Wanderers": "Wolves",
    "Nottingham Forest": "Nottm Forest",
    "Brighton & Hove Albion": "Brighton",
    "Paris Saint-Germain": "PSG",
  };
  if (map[n]) return map[n];
  return n;
}

async function fetchJsonTimeout<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface RawLiveScoreTeam {
  ID?: string | number;
  Nm?: string;
  Img?: string;
  Abr?: string;
  Fc?: string;
}

interface RawLiveScoreEvent {
  Eid?: string | number;
  T1?: RawLiveScoreTeam[];
  T2?: RawLiveScoreTeam[];
  Tr1?: string | number;
  Tr2?: string | number;
  Eps?: string;
  Esid?: number;
  Epr?: number;
  ErnInf?: string;
  Esd?: number | string;
  Media?: Record<string, Array<{ eventId?: string; type?: string }>>;
}

interface RawLiveScoreStage {
  Sid?: string | number;
  Snm?: string;
  Scd?: string;
  Cnm?: string;
  CompN?: string;
  CompId?: string | number;
  Events?: RawLiveScoreEvent[];
}

interface RawLiveScoreResponse {
  Stages?: RawLiveScoreStage[];
}

interface RawFotmobMatch {
  id?: number | string;
  home?: { id?: number; name?: string; shortName?: string; score?: number };
  away?: { id?: number; name?: string; shortName?: string; score?: number };
  tournamentStage?: string;
  status?: {
    utcTime?: string;
    started?: boolean;
    finished?: boolean;
    cancelled?: boolean;
    liveTime?: { short?: string };
    scoreStr?: string;
  };
}

interface RawFotmobLeague {
  id?: number;
  primaryId?: number;
  name?: string;
  ccode?: string;
  matches?: RawFotmobMatch[];
}

interface RawFotmobResponse {
  leagues?: RawFotmobLeague[];
}

interface RawLiveScoreIncidentItem {
  Min?: number;
  MinEx?: number;
  Nm?: number;
  IT?: number;
  Sor?: number;
  Fn?: string;
  Ln?: string;
  Snm?: string;
  Pn?: string;
  Incs?: RawLiveScoreIncidentItem[];
}

interface RawLiveScoreIncidentsResponse {
  Incs?: Record<string, RawLiveScoreIncidentItem[]>;
}

interface RawFotmobMatchEvent {
  type?: string;
  isGoal?: boolean;
  time?: number;
  overloadTime?: number;
  isHome?: boolean;
  nameStr?: string;
  ownGoal?: boolean;
  isOwnGoal?: boolean;
  isPenalty?: boolean;
  goalDescription?: string;
  player?: { name?: string };
}

interface RawFotmobMatchDetailsResponse {
  content?: {
    matchFacts?: {
      events?: {
        events?: RawFotmobMatchEvent[];
      };
    };
  };
}

class FootballMatchAgent {
  private days: Map<string, MatchDayData> = new Map();
  private matchFingerprints: Map<string, string> = new Map();
  private scorersCache: Map<string, { scoreKey: string; scorers: MatchGoalScorer[]; fetchedAt: number }> = new Map();
  private scorerInflight: Map<string, Promise<MatchGoalScorer[]>> = new Map();
  private lastUpdatedAt = 0;
  private syncing = false;
  private eyeWatching = false;
  private liveFetchInflight: Promise<{
    updatedAt: string;
    todayKey: string;
    yesterdayKey: string;
    liveCount: number;
    topLiveCount: number;
    days: Record<string, MatchDayData>;
    liveMatches: MatchItem[];
  }> | null = null;
  private lastInstantLiveAt = 0;
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private liveWatchTimer: ReturnType<typeof setInterval> | null = null;
  private onLiveChangesHandler: ((event: MatchLiveChangeEvent) => void | Promise<void>) | null = null;

  constructor() {
    this.ensureDbDir();
    this.loadDatabase();
  }

  public setOnLiveChanges(handler: (event: MatchLiveChangeEvent) => void | Promise<void>) {
    this.onLiveChangesHandler = handler;
  }

  private ensureDbDir() {
    if (!fs.existsSync(DB_DIR)) {
      fs.mkdirSync(DB_DIR, { recursive: true });
    }
  }

  private buildMatchFingerprint(m: MatchItem): string {
    return `${m.status}|${m.statusLabel}|${m.home.score ?? ""}|${m.away.score ?? ""}`;
  }

  private buildStatsFingerprint(m: MatchItem): string {
    return `${m.status}|${m.home.score ?? ""}|${m.away.score ?? ""}`;
  }

  private recordDayFingerprints(day: MatchDayData) {
    for (const lg of day.leagues || []) {
      for (const m of lg.matches || []) {
        this.matchFingerprints.set(m.id, this.buildMatchFingerprint(m));
      }
    }
  }

  private loadDatabase() {
    try {
      if (!fs.existsSync(MATCH_DB_FILE)) return;
      const raw = fs.readFileSync(MATCH_DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as MatchDatabaseSchema;
      if (parsed && parsed.version === MATCH_DB_VERSION && parsed.days) {
        for (const [key, day] of Object.entries(parsed.days)) {
          if (day?.dateKey) {
            this.days.set(key, day);
            this.recordDayFingerprints(day);
          }
        }
        this.lastUpdatedAt = parsed.lastUpdatedAt ? Date.parse(parsed.lastUpdatedAt) || 0 : 0;
      }
    } catch {
      // Ignore corrupt cache and start fresh
    }
  }

  private saveDatabase() {
    try {
      this.ensureDbDir();
      const validKeys = new Set(getWindowDateKeys(-45, 45));
      const daysObj: Record<string, MatchDayData> = {};
      for (const [k, v] of this.days.entries()) {
        if (validKeys.has(k)) {
          daysObj[k] = v;
        }
      }
      const nowIso = this.lastUpdatedAt
        ? new Date(this.lastUpdatedAt).toISOString()
        : new Date().toISOString();
      const nextIso = new Date((this.lastUpdatedAt || Date.now()) + FOUR_MINUTES_MS).toISOString();

      const payload: MatchDatabaseSchema = {
        version: MATCH_DB_VERSION,
        source: "https://www.livescore.com/en/ + FotMob",
        lastUpdatedAt: nowIso,
        nextUpdateAt: nextIso,
        days: daysObj,
      };
      fs.writeFileSync(MATCH_DB_FILE, JSON.stringify(payload), "utf8");
    } catch (err) {
      console.error("[FootballMatchAgent] Failed to save match database:", err);
    }
  }

  private isStale(): boolean {
    if (!this.lastUpdatedAt || this.days.size === 0) return true;
    return Date.now() - this.lastUpdatedAt >= FOUR_MINUTES_MS;
  }

  private buildClubRankLookups(): { byExt: Map<string, number>; byName: Map<string, number> } {
    const byExt = new Map<string, number>();
    const byName = new Map<string, number>();
    try {
      const bundle = footballClubAgent.getOfflineClubBundle();
      for (const c of bundle.clubs) {
        if (typeof c.leaguePosition === "number" && c.leaguePosition > 0) {
          if (c.externalId) byExt.set(String(c.externalId), c.leaguePosition);
          if (c.name) byName.set(normalizeText(c.name), c.leaguePosition);
        }
      }
    } catch {
      // ignore if club agent not yet hydrated
    }
    return { byExt, byName };
  }

  private async fetchLiveScoreGoalScorers(eid: string): Promise<MatchGoalScorer[]> {
    if (!eid) return [];
    const data = await fetchJsonTimeout<RawLiveScoreIncidentsResponse>(
      `https://prod-public-api.livescore.com/v1/api/app/incidents/soccer/${encodeURIComponent(eid)}`,
      LIVESCORE_HEADERS
    );
    if (!data?.Incs || typeof data.Incs !== "object") return [];

    const collected: Array<MatchGoalScorer & { period: number; sor: number }> = [];
    const periodKeys = Object.keys(data.Incs)
      .filter((k) => k !== "4") // Exclude penalty shootouts from regular/ET goal list
      .sort((a, b) => Number(a) - Number(b));

    for (const pKey of periodKeys) {
      const periodNum = Number(pKey) || 1;
      const entries = Array.isArray(data.Incs[pKey]) ? data.Incs[pKey] : [];
      for (const entry of entries) {
        const subItems =
          Array.isArray(entry.Incs) && entry.Incs.length > 0 ? entry.Incs : [entry];
        for (const item of subItems) {
          const it = Number(item.IT);
          // 36 = Regular Goal, 37 = Penalty Goal, 39 = Own Goal (ignore 38 Missed Pen & 63 Assist)
          if (it !== 36 && it !== 37 && it !== 39) continue;

          const minute = Number(item.Min ?? entry.Min ?? 0);
          const minuteAdded = Number(item.MinEx ?? entry.MinEx ?? 0);
          const nm = Number(item.Nm ?? entry.Nm ?? 1);
          const full =
            item.Fn && item.Ln
              ? `${item.Fn} ${item.Ln}`.trim()
              : item.Snm || item.Pn || entry.Snm || entry.Pn || "Goal";

          collected.push({
            playerName: full,
            minute,
            minuteAdded,
            minuteLabel: minuteAdded > 0 ? `${minute}+${minuteAdded}'` : `${minute}'`,
            teamSide: nm === 2 ? "away" : "home",
            isPenalty: it === 37,
            isOwnGoal: it === 39,
            period: periodNum,
            sor: Number(item.Sor ?? entry.Sor ?? 0),
          });
        }
      }
    }

    collected.sort((a, b) => {
      if (a.period !== b.period) return a.period - b.period;
      if (a.minute !== b.minute) return a.minute - b.minute;
      if (a.minuteAdded !== b.minuteAdded) return a.minuteAdded - b.minuteAdded;
      return a.sor - b.sor;
    });

    return collected.map(({ period: _p, sor: _s, ...scorer }) => scorer);
  }

  private async fetchFotmobGoalScorers(fmMatchId: string): Promise<MatchGoalScorer[]> {
    if (!fmMatchId) return [];
    const data = await fetchJsonTimeout<RawFotmobMatchDetailsResponse>(
      `https://www.fotmob.com/api/data/matchDetails?matchId=${encodeURIComponent(fmMatchId)}`,
      FOTMOB_HEADERS
    );
    const events = data?.content?.matchFacts?.events?.events;
    if (!Array.isArray(events)) return [];

    const collected: MatchGoalScorer[] = [];
    for (const ev of events) {
      if (ev.type !== "Goal" && !ev.isGoal) continue;
      const minute = Number(ev.time ?? 0);
      const minuteAdded = Number(ev.overloadTime ?? 0);
      const playerName = ev.player?.name || ev.nameStr || "Goal";
      collected.push({
        playerName,
        minute,
        minuteAdded,
        minuteLabel: minuteAdded > 0 ? `${minute}+${minuteAdded}'` : `${minute}'`,
        teamSide: ev.isHome ? "home" : "away",
        isPenalty: Boolean(ev.isPenalty || /pen/i.test(ev.goalDescription || "")),
        isOwnGoal: Boolean(ev.ownGoal || ev.isOwnGoal),
      });
    }

    collected.sort((a, b) => {
      if (a.minute !== b.minute) return a.minute - b.minute;
      return a.minuteAdded - b.minuteAdded;
    });

    return collected;
  }

  public async ensureMatchGoalScorers(match: MatchItem): Promise<MatchGoalScorer[]> {
    if (!match || (match.status !== "live" && match.status !== "finished")) {
      return [];
    }
    const hScore = match.home.score ?? 0;
    const aScore = match.away.score ?? 0;
    const scoreKey = `${hScore}-${aScore}`;

    if (hScore + aScore <= 0) {
      match.goalScorers = [];
      match.goalScorersScoreKey = scoreKey;
      return [];
    }

    if (Array.isArray(match.goalScorers) && match.goalScorersScoreKey === scoreKey) {
      return match.goalScorers;
    }

    const cached = this.scorersCache.get(match.id);
    if (
      cached &&
      cached.scoreKey === scoreKey &&
      (match.status === "finished" || Date.now() - cached.fetchedAt < 25_000)
    ) {
      match.goalScorers = cached.scorers;
      match.goalScorersScoreKey = scoreKey;
      return cached.scorers;
    }

    const inflightKey = `${match.id}:${scoreKey}`;
    const existingPromise = this.scorerInflight.get(inflightKey);
    if (existingPromise) {
      const scorers = await existingPromise;
      match.goalScorers = scorers;
      match.goalScorersScoreKey = scoreKey;
      return scorers;
    }

    const fetchPromise = (async (): Promise<MatchGoalScorer[]> => {
      let scorers: MatchGoalScorer[] = [];
      if (match.id.startsWith("ls-")) {
        scorers = await this.fetchLiveScoreGoalScorers(match.id.slice(3));
      } else if (match.id.startsWith("fm-")) {
        scorers = await this.fetchFotmobGoalScorers(match.id.slice(3));
      }
      this.scorersCache.set(match.id, {
        scoreKey,
        scorers,
        fetchedAt: Date.now(),
      });
      return scorers;
    })().finally(() => {
      this.scorerInflight.delete(inflightKey);
    });

    this.scorerInflight.set(inflightKey, fetchPromise);
    const result = await fetchPromise;
    match.goalScorers = result;
    match.goalScorersScoreKey = scoreKey;
    return result;
  }

  public async enrichScorersBatch(matches: MatchItem[], concurrency = 6): Promise<boolean> {
    const candidates = matches.filter((m) => {
      if (m.status !== "live" && m.status !== "finished") return false;
      const total = (m.home.score ?? 0) + (m.away.score ?? 0);
      if (total <= 0) return false;
      const scoreKey = `${m.home.score ?? 0}-${m.away.score ?? 0}`;
      return m.goalScorersScoreKey !== scoreKey || !Array.isArray(m.goalScorers);
    });
    if (candidates.length === 0) return false;

    let idx = 0;
    let updated = false;
    const workerCount = Math.min(concurrency, candidates.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (idx < candidates.length) {
          const m = candidates[idx++];
          const beforeLen = m.goalScorers?.length ?? -1;
          const res = await this.ensureMatchGoalScorers(m);
          if (res.length > 0 || beforeLen !== res.length) {
            updated = true;
          }
        }
      })
    );
    return updated;
  }

  public async getIncidentsBatch(matchIds: string[]): Promise<Record<string, MatchGoalScorer[]>> {
    const requested = Array.from(new Set(matchIds.map((id) => String(id || "").trim()).filter(Boolean))).slice(0, 40);
    if (requested.length === 0) return {};

    const matchById = new Map<string, MatchItem>();
    for (const day of this.days.values()) {
      for (const lg of day.leagues || []) {
        for (const m of lg.matches || []) {
          if (requested.includes(m.id)) {
            matchById.set(m.id, m);
          }
        }
      }
    }

    const targets: MatchItem[] = [];
    const directFetches: Array<{ id: string; promise: Promise<MatchGoalScorer[]> }> = [];

    for (const id of requested) {
      const hit = matchById.get(id);
      if (hit) {
        targets.push(hit);
      } else {
        const cached = this.scorersCache.get(id);
        if (cached) {
          directFetches.push({ id, promise: Promise.resolve(cached.scorers) });
        } else if (id.startsWith("ls-")) {
          directFetches.push({ id, promise: this.fetchLiveScoreGoalScorers(id.slice(3)) });
        } else if (id.startsWith("fm-")) {
          directFetches.push({ id, promise: this.fetchFotmobGoalScorers(id.slice(3)) });
        }
      }
    }

    const dirty = await this.enrichScorersBatch(targets, 8);
    if (dirty) {
      this.saveDatabase();
    }

    const result: Record<string, MatchGoalScorer[]> = {};
    for (const t of targets) {
      result[t.id] = t.goalScorers || [];
    }
    if (directFetches.length > 0) {
      await Promise.all(
        directFetches.map(async (df) => {
          const scorers = await df.promise;
          result[df.id] = scorers;
        })
      );
    }
    return result;
  }

  private async fetchAndIngestDay(
    dateKey: string,
    liveEventsMap?: Map<string, RawLiveScoreEvent>,
    appendLiveStages?: RawLiveScoreStage[]
  ): Promise<MatchDayData | null> {
    const prevDay = this.days.get(dateKey);
    const prevScorersByMatch = new Map<string, { scoreKey: string; scorers: MatchGoalScorer[] }>();
    for (const lg of prevDay?.leagues || []) {
      for (const pm of lg.matches || []) {
        if (Array.isArray(pm.goalScorers) && pm.goalScorersScoreKey) {
          prevScorersByMatch.set(pm.id, {
            scoreKey: pm.goalScorersScoreKey,
            scorers: pm.goalScorers,
          });
        }
      }
    }

    const [lsData, fmData] = await Promise.all([
      fetchJsonTimeout<RawLiveScoreResponse>(
        `https://prod-public-api.livescore.com/v1/api/app/date/soccer/${dateKey}/0?MD=1`,
        LIVESCORE_HEADERS
      ),
      fetchJsonTimeout<RawFotmobResponse>(
        `https://www.fotmob.com/api/data/matches?date=${dateKey}`,
        FOTMOB_HEADERS
      ),
    ]);

    const { byExt, byName } = this.buildClubRankLookups();

    // Index FotMob league logos and match pairs for logo/rank enrichment
    const fmLeagueLogoByKey = new Map<string, string>();
    const fmLeagueById = new Map<number, string>();
    const fmMatchesByPair = new Map<string, RawFotmobMatch>();

    if (fmData?.leagues) {
      for (const fl of fmData.leagues) {
        const lid = fl.primaryId || fl.id;
        if (lid) {
          const logoUrl = `https://images.fotmob.com/image_resources/logo/leaguelogo/dark/${lid}.png`;
          fmLeagueById.set(lid, logoUrl);
          if (fl.name) {
            fmLeagueLogoByKey.set(normalizeText(fl.name), logoUrl);
          }
        }
        for (const fm of fl.matches || []) {
          const hn = normalizeText(fm.home?.name || "");
          const an = normalizeText(fm.away?.name || "");
          if (hn && an) {
            fmMatchesByPair.set(`${hn}|${an}`, fm);
          }
        }
      }
    }

    const leagues: MatchLeagueGroup[] = [];
    const leagueIndexByStageId = new Map<string, MatchLeagueGroup>();
    let totalMatches = 0;
    let liveCount = 0;
    const seenMatchIds = new Set<string>();

    const ingestLiveScoreStage = (st: RawLiveScoreStage, onlyLiveFallback: boolean) => {
      const rawLeagueName = st.Snm || st.CompN || "League";
      const country = st.Cnm || "International";
      const leagueName = displayLeagueName(rawLeagueName, country);
      const region = classifyRegion(country, leagueName);
      const { isTop, priority, localLogo } = evaluateTopLeague(rawLeagueName, country);
      const fmLogo =
        fmLeagueLogoByKey.get(normalizeText(rawLeagueName)) ||
        fmLeagueLogoByKey.get(normalizeText(leagueName)) ||
        "";
      const leagueLogo = localLogo || fmLogo;
      const stageKey = String(st.Sid || leagueName);

      const parsedMatches: MatchItem[] = [];
      for (const rawEv of st.Events || []) {
        const eid = String(rawEv.Eid || "");
        const liveOverride = eid && liveEventsMap?.get(eid);
        const ev = liveOverride ? { ...rawEv, ...liveOverride } : rawEv;

        const h = ev.T1?.[0];
        const a = ev.T2?.[0];
        if (!h?.Nm || !a?.Nm) continue;

        const matchId = eid ? `ls-${eid}` : `ls-${dateKey}-${normalizeText(h.Nm)}-${normalizeText(a.Nm)}`;
        if (seenMatchIds.has(matchId)) continue;

        const startDate = parseEsdToDate(ev.Esd);
        const timeLabel = formatClockLabel(startDate);

        const eps = String(ev.Eps || "NS").trim();
        let status: MatchStatusType = "upcoming";
        let statusLabel = timeLabel;

        if (
          ev.Epr === 1 ||
          ev.Esid === 2 ||
          ev.Esid === 3 ||
          ev.Esid === 10 ||
          eps === "HT" ||
          eps === "1H" ||
          eps === "2H" ||
          eps === "ET" ||
          eps === "BT" ||
          eps === "Pen." ||
          /^\d+\+?['′]?$/.test(eps)
        ) {
          status = "live";
          statusLabel = eps === "NS" ? "LIVE" : eps;
        } else if (
          ev.Epr === 2 ||
          ev.Esid === 6 ||
          eps === "FT" ||
          eps === "AET" ||
          eps === "AP"
        ) {
          status = "finished";
          statusLabel = eps || "FT";
        } else if (eps === "Postp." || eps === "Canc.") {
          status = "upcoming";
          statusLabel = eps;
        }

        if (onlyLiveFallback && status !== "live") {
          continue;
        }

        seenMatchIds.add(matchId);

        const homeScore =
          ev.Tr1 !== undefined && ev.Tr1 !== null && ev.Tr1 !== "" && !Number.isNaN(Number(ev.Tr1))
            ? Number(ev.Tr1)
            : null;
        const awayScore =
          ev.Tr2 !== undefined && ev.Tr2 !== null && ev.Tr2 !== "" && !Number.isNaN(Number(ev.Tr2))
            ? Number(ev.Tr2)
            : null;

        const homeExtId = extractEnetTeamId(h.Img, h.ID);
        const awayExtId = extractEnetTeamId(a.Img, a.ID);

        const homeRank =
          byExt.get(homeExtId) ?? byName.get(normalizeText(h.Nm)) ?? null;
        const awayRank =
          byExt.get(awayExtId) ?? byName.get(normalizeText(a.Nm)) ?? null;

        const roundRaw = String(ev.ErnInf || "").trim();
        const roundLabel = roundRaw
          ? /^\d+$/.test(roundRaw)
            ? `R${roundRaw}`
            : roundRaw
          : "";

        const tvChannels: string[] = [];
        const media112 = ev.Media?.["112"];
        if (Array.isArray(media112)) {
          for (const m of media112) {
            if (m.type === "TV_CHANNEL" && m.eventId && !tvChannels.includes(m.eventId)) {
              tvChannels.push(m.eventId);
            }
          }
        }

        if (status === "live") liveCount += 1;

        const scoreKey =
          status === "upcoming" ? "" : `${homeScore ?? 0}-${awayScore ?? 0}`;
        const cachedScorer =
          (scoreKey && prevScorersByMatch.get(matchId)) ||
          (scoreKey && this.scorersCache.get(matchId));
        const inheritedScorers =
          cachedScorer && cachedScorer.scoreKey === scoreKey ? cachedScorer.scorers : undefined;

        parsedMatches.push({
          id: matchId,
          stageId: stageKey,
          leagueName,
          leagueLogo,
          country,
          region,
          isTop,
          roundLabel,
          dateKey,
          utcTime: startDate ? startDate.toISOString() : "",
          timestamp: startDate ? startDate.getTime() : 0,
          timeLabel,
          status,
          statusLabel,
          home: {
            id: homeExtId,
            externalId: homeExtId,
            name: h.Nm,
            shortName: makeShortTeamName(h.Nm),
            abbr: h.Abr || h.Nm.slice(0, 3).toUpperCase(),
            logo: buildTeamLogoUrl(h.Img, homeExtId),
            rank: homeRank,
            color: h.Fc ? `#${h.Fc.replace("#", "")}` : "#1E1E1E",
            score: status === "upcoming" ? null : homeScore,
          },
          away: {
            id: awayExtId,
            externalId: awayExtId,
            name: a.Nm,
            shortName: makeShortTeamName(a.Nm),
            abbr: a.Abr || a.Nm.slice(0, 3).toUpperCase(),
            logo: buildTeamLogoUrl(a.Img, awayExtId),
            rank: awayRank,
            color: a.Fc ? `#${a.Fc.replace("#", "")}` : "#1E1E1E",
            score: status === "upcoming" ? null : awayScore,
          },
          tvChannels: tvChannels.slice(0, 4),
          ...(inheritedScorers ? { goalScorers: inheritedScorers, goalScorersScoreKey: scoreKey } : {}),
        });
      }

      if (parsedMatches.length > 0) {
        totalMatches += parsedMatches.length;
        const existingGroup = leagueIndexByStageId.get(stageKey);
        if (existingGroup) {
          existingGroup.matches.push(...parsedMatches);
        } else {
          const group: MatchLeagueGroup = {
            stageId: stageKey,
            name: leagueName,
            country,
            region,
            isTop,
            priority,
            logo: leagueLogo,
            matches: parsedMatches,
          };
          leagueIndexByStageId.set(stageKey, group);
          leagues.push(group);
        }
      }
    };

    if (lsData?.Stages && Array.isArray(lsData.Stages)) {
      for (const st of lsData.Stages) {
        ingestLiveScoreStage(st, false);
      }
    }

    if (Array.isArray(appendLiveStages) && appendLiveStages.length > 0) {
      for (const st of appendLiveStages) {
        ingestLiveScoreStage(st, true);
      }
    }

    if (leagues.length === 0 && fmData?.leagues && Array.isArray(fmData.leagues)) {
      // Fallback directly to FotMob if LiveScore temporarily unavailable
      for (const fl of fmData.leagues) {
        const rawLeagueName = fl.name || "League";
        const country = fl.ccode || "International";
        const leagueName = displayLeagueName(rawLeagueName, country);
        const region = classifyRegion(country, leagueName);
        const { isTop, priority, localLogo } = evaluateTopLeague(rawLeagueName, country);
        const lid = fl.primaryId || fl.id;
        const leagueLogo =
          localLogo ||
          (lid ? `https://images.fotmob.com/image_resources/logo/leaguelogo/dark/${lid}.png` : "");

        const parsedMatches: MatchItem[] = [];
        for (const fm of fl.matches || []) {
          if (!fm.home?.name || !fm.away?.name) continue;
          const matchId = `fm-${fm.id || `${fm.home.name}-${fm.away.name}`}`;
          if (seenMatchIds.has(matchId)) continue;
          seenMatchIds.add(matchId);

          const utc = fm.status?.utcTime || "";
          const dt = utc ? new Date(utc) : null;
          const timeLabel = formatClockLabel(dt);
          const finished = Boolean(fm.status?.finished);
          const started = Boolean(fm.status?.started);
          const status: MatchStatusType = finished ? "finished" : started ? "live" : "upcoming";
          const statusLabel = finished
            ? "FT"
            : started
              ? fm.status?.liveTime?.short || "LIVE"
              : timeLabel;

          if (status === "live") liveCount += 1;
          const hId = String(fm.home.id || "");
          const aId = String(fm.away.id || "");
          const roundRaw = String(fm.tournamentStage || "").trim();

          parsedMatches.push({
            id: matchId,
            stageId: String(fl.id || leagueName),
            leagueName,
            leagueLogo,
            country,
            region,
            isTop,
            roundLabel: roundRaw && /^\d+$/.test(roundRaw) ? `R${roundRaw}` : roundRaw,
            dateKey,
            utcTime: utc,
            timestamp: dt ? dt.getTime() : 0,
            timeLabel,
            status,
            statusLabel,
            home: {
              id: hId,
              externalId: hId,
              name: fm.home.name,
              shortName: makeShortTeamName(fm.home.shortName || fm.home.name),
              abbr: (fm.home.shortName || fm.home.name).slice(0, 3).toUpperCase(),
              logo: hId ? `https://images.fotmob.com/image_resources/logo/teamlogo/${hId}.png` : "",
              rank: byExt.get(hId) ?? byName.get(normalizeText(fm.home.name)) ?? null,
              color: "#1E1E1E",
              score: status === "upcoming" ? null : fm.home.score ?? null,
            },
            away: {
              id: aId,
              externalId: aId,
              name: fm.away.name,
              shortName: makeShortTeamName(fm.away.shortName || fm.away.name),
              abbr: (fm.away.shortName || fm.away.name).slice(0, 3).toUpperCase(),
              logo: aId ? `https://images.fotmob.com/image_resources/logo/teamlogo/${aId}.png` : "",
              rank: byExt.get(aId) ?? byName.get(normalizeText(fm.away.name)) ?? null,
              color: "#1E1E1E",
              score: status === "upcoming" ? null : fm.away.score ?? null,
            },
            tvChannels: [],
          });
        }

        if (parsedMatches.length > 0) {
          totalMatches += parsedMatches.length;
          leagues.push({
            stageId: String(fl.id || leagueName),
            name: leagueName,
            country,
            region,
            isTop,
            priority,
            logo: leagueLogo,
            matches: parsedMatches,
          });
        }
      }
    }

    if (leagues.length === 0) return null;

    leagues.sort((a, b) => {
      if (a.isTop !== b.isTop) return a.isTop ? -1 : 1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return b.matches.length - a.matches.length;
    });

    const dayData: MatchDayData = {
      dateKey,
      fetchedAt: new Date().toISOString(),
      totalMatches,
      liveCount,
      leagues,
    };

    this.days.set(dateKey, dayData);
    return dayData;
  }

  private collectDayDiffs(prevDay: MatchDayData | undefined, nextDay: MatchDayData): {
    changedMatches: MatchItem[];
    statsImpactMatches: MatchItem[];
  } {
    const prevById = new Map<string, MatchItem>();
    for (const lg of prevDay?.leagues || []) {
      for (const m of lg.matches || []) {
        prevById.set(m.id, m);
      }
    }

    const changedMatches: MatchItem[] = [];
    const statsImpactMatches: MatchItem[] = [];

    for (const lg of nextDay.leagues || []) {
      for (const m of lg.matches || []) {
        const prev = prevById.get(m.id);
        const prevFp = prev ? this.buildMatchFingerprint(prev) : this.matchFingerprints.get(m.id);
        const nextFp = this.buildMatchFingerprint(m);

        if (prevFp !== nextFp) {
          this.matchFingerprints.set(m.id, nextFp);
          changedMatches.push(m);

          const prevStatsFp = prev ? this.buildStatsFingerprint(prev) : "";
          const nextStatsFp = this.buildStatsFingerprint(m);
          if (prev && prevStatsFp !== nextStatsFp && (m.status === "live" || m.status === "finished")) {
            statsImpactMatches.push(m);
          }
        }
      }
    }

    return { changedMatches, statsImpactMatches };
  }

  private async emitChangesIfAny(
    changedDateKeys: Set<string>,
    changedMatches: MatchItem[],
    statsImpactMatches: MatchItem[]
  ) {
    if (changedMatches.length === 0 || !this.onLiveChangesHandler) return;
    try {
      await this.onLiveChangesHandler({
        changedDateKeys: Array.from(changedDateKeys),
        changedMatches,
        statsImpactMatches,
        updatedAt: new Date(this.lastUpdatedAt || Date.now()).toISOString(),
      });
    } catch (err) {
      console.error("[FootballMatchAgent] Live change handler error:", err);
    }
  }

  private collectInstantLiveSummary(todayKey: string, yesterdayKey: string) {
    const days: Record<string, MatchDayData> = {};
    const liveMatches: MatchItem[] = [];
    const seenIds = new Set<string>();
    let liveCount = 0;
    let topLiveCount = 0;

    for (const k of [yesterdayKey, todayKey]) {
      const day = this.days.get(k);
      if (!day) continue;
      if (k === todayKey || (day.liveCount || 0) > 0) {
        days[k] = day;
      }
      for (const lg of day.leagues || []) {
        for (const m of lg.matches || []) {
          if (m.status === "live" && !seenIds.has(m.id)) {
            seenIds.add(m.id);
            liveMatches.push(m);
            liveCount += 1;
            if (lg.isTop) topLiveCount += 1;
          }
        }
      }
    }

    return {
      updatedAt: new Date(this.lastUpdatedAt || Date.now()).toISOString(),
      todayKey,
      yesterdayKey,
      liveCount,
      topLiveCount,
      days,
      liveMatches,
    };
  }

  public async getInstantLiveMatches(): Promise<{
    updatedAt: string;
    todayKey: string;
    yesterdayKey: string;
    liveCount: number;
    topLiveCount: number;
    days: Record<string, MatchDayData>;
    liveMatches: MatchItem[];
  }> {
    const todayKey = formatDateKey(new Date());
    const yesterdayKey = addDaysToKey(todayKey, -1);

    if (this.liveFetchInflight) {
      return this.liveFetchInflight;
    }

    if (Date.now() - this.lastInstantLiveAt < 2500 && this.days.has(todayKey)) {
      return this.collectInstantLiveSummary(todayKey, yesterdayKey);
    }

    const runner = (async () => {
      try {
        const liveResp = await fetchJsonTimeout<RawLiveScoreResponse>(
          "https://prod-public-api.livescore.com/v1/api/app/live/soccer/0?MD=1",
          LIVESCORE_HEADERS
        );
        const liveEventsMap = new Map<string, RawLiveScoreEvent>();
        let hasYesterdayLiveEvent = false;
        for (const st of liveResp?.Stages || []) {
          for (const ev of st.Events || []) {
            if (ev.Eid) liveEventsMap.set(String(ev.Eid), ev);
            const esd = String(ev.Esd || "");
            if (esd.startsWith(yesterdayKey)) {
              hasYesterdayLiveEvent = true;
            }
          }
        }

        const prevToday = this.days.get(todayKey);
        const prevYesterday = this.days.get(yesterdayKey);
        const shouldRefreshYesterday =
          hasYesterdayLiveEvent || Boolean(prevYesterday?.liveCount && prevYesterday.liveCount > 0);
        const keysToWatch = shouldRefreshYesterday ? [yesterdayKey, todayKey] : [todayKey];

        const fetchedDays = await Promise.all(
          keysToWatch.map((k) =>
            this.fetchAndIngestDay(
              k,
              liveEventsMap,
              k === todayKey ? liveResp?.Stages : undefined
            )
          )
        );

        const changedDateKeys = new Set<string>();
        const changedMatches: MatchItem[] = [];
        const statsImpactMatches: MatchItem[] = [];

        keysToWatch.forEach((k, idx) => {
          const nextDay = fetchedDays[idx];
          if (!nextDay) return;
          const prevSnapshot = k === todayKey ? prevToday : prevYesterday;
          const diff = this.collectDayDiffs(prevSnapshot, nextDay);
          if (diff.changedMatches.length > 0) {
            changedDateKeys.add(k);
            changedMatches.push(...diff.changedMatches);
            statsImpactMatches.push(...diff.statsImpactMatches);
          }
        });

        const liveScoredTargets = keysToWatch
          .flatMap((k) => this.days.get(k)?.leagues || [])
          .flatMap((lg) =>
            (lg.matches || []).filter(
              (m) => m.status === "live" && (m.home.score ?? 0) + (m.away.score ?? 0) > 0
            )
          );
        const scorerTargets = [...changedMatches, ...liveScoredTargets];
        const scorersUpdated = await this.enrichScorersBatch(scorerTargets, 8);

        if (changedMatches.length > 0 || scorersUpdated) {
          this.lastUpdatedAt = Date.now();
          this.saveDatabase();
          if (changedMatches.length > 0) {
            await this.emitChangesIfAny(changedDateKeys, changedMatches, statsImpactMatches);
          }
        }
        this.lastInstantLiveAt = Date.now();
      } catch {
        // Fallback smoothly to cached days if upstream fails momentarily
      }
      return this.collectInstantLiveSummary(todayKey, yesterdayKey);
    })().finally(() => {
      if (this.liveFetchInflight === runner) {
        this.liveFetchInflight = null;
      }
    });

    this.liveFetchInflight = runner;
    return runner;
  }

  public async runLiveEyeWatch(): Promise<void> {
    if (this.eyeWatching || this.syncing) return;
    this.eyeWatching = true;
    try {
      const liveResp = await fetchJsonTimeout<RawLiveScoreResponse>(
        "https://prod-public-api.livescore.com/v1/api/app/live/soccer/0?MD=1",
        LIVESCORE_HEADERS
      );
      const todayKey = formatDateKey(new Date());
      const yesterdayKey = addDaysToKey(todayKey, -1);

      const liveEventsMap = new Map<string, RawLiveScoreEvent>();
      let hasYesterdayLiveEvent = false;
      for (const st of liveResp?.Stages || []) {
        for (const ev of st.Events || []) {
          if (ev.Eid) liveEventsMap.set(String(ev.Eid), ev);
          if (String(ev.Esd || "").startsWith(yesterdayKey)) {
            hasYesterdayLiveEvent = true;
          }
        }
      }

      const prevToday = this.days.get(todayKey);
      const prevYesterday = this.days.get(yesterdayKey);

      const yesterdayHasLive =
        hasYesterdayLiveEvent || Boolean(prevYesterday?.liveCount && prevYesterday.liveCount > 0);
      const keysToWatch = yesterdayHasLive ? [yesterdayKey, todayKey] : [todayKey];

      const changedDateKeys = new Set<string>();
      const changedMatches: MatchItem[] = [];
      const statsImpactMatches: MatchItem[] = [];

      for (const k of keysToWatch) {
        const prevSnapshot = k === todayKey ? prevToday : prevYesterday;
        const nextDay = await this.fetchAndIngestDay(
          k,
          liveEventsMap,
          k === todayKey ? liveResp?.Stages : undefined
        );
        if (!nextDay) continue;
        const diff = this.collectDayDiffs(prevSnapshot, nextDay);
        if (diff.changedMatches.length > 0) {
          changedDateKeys.add(k);
          changedMatches.push(...diff.changedMatches);
          statsImpactMatches.push(...diff.statsImpactMatches);
        }
      }

      // Hydrate live & scored changed matches with chronological goal scorers
      const liveTodayMatches = keysToWatch
        .flatMap((k) => this.days.get(k)?.leagues || [])
        .flatMap((lg) =>
          (lg.matches || []).filter((m) => m.status === "live" && (m.home.score ?? 0) + (m.away.score ?? 0) > 0)
        );
      const scorerTargets = [...changedMatches, ...liveTodayMatches];
      const scorersUpdated = await this.enrichScorersBatch(scorerTargets, 6);

      if (changedMatches.length > 0 || scorersUpdated) {
        this.lastUpdatedAt = Date.now();
        this.saveDatabase();
        if (changedMatches.length > 0) {
          console.log(
            `[FootballMatchAgent] LiveScore eye-watch detected ${changedMatches.length} match update(s) (${statsImpactMatches.length} stats-impacting).`
          );
          await this.emitChangesIfAny(changedDateKeys, changedMatches, statsImpactMatches);
        }
      } else {
        // Ensure active LiveScore matches stay reconciled into Club Profiles even if scores didn't tick this cycle
        const todayDay = this.days.get(todayKey);
        const liveNow = (todayDay?.leagues || []).flatMap((lg) =>
          (lg.matches || []).filter((m) => m.status === "live")
        );
        if (liveNow.length > 0) {
          footballClubAgent.syncClubMatchSnapshots(liveNow);
        }
      }
      this.lastInstantLiveAt = Date.now();
    } catch {
      // Keep previous cached data on transient LiveScore poll failures
    } finally {
      this.eyeWatching = false;
    }
  }

  public async syncAllDays(force = false): Promise<void> {
    if (this.syncing) return;
    if (!force && !this.isStale()) return;

    this.syncing = true;
    try {
      // Also monitor LiveScore active live scoreboard for real-time minute/score freshness
      const liveResp = await fetchJsonTimeout<RawLiveScoreResponse>(
        "https://prod-public-api.livescore.com/v1/api/app/live/soccer/0?MD=1",
        LIVESCORE_HEADERS
      );
      const liveEventsMap = new Map<string, RawLiveScoreEvent>();
      for (const st of liveResp?.Stages || []) {
        for (const ev of st.Events || []) {
          if (ev.Eid) liveEventsMap.set(String(ev.Eid), ev);
        }
      }

      const coreKeys = getWindowDateKeys(-1, 2); // Yesterday, Today, Tomorrow, +2d (always synced)
      const prevByKey = new Map<string, MatchDayData | undefined>(
        coreKeys.map((k) => [k, this.days.get(k)])
      );

      await Promise.all(
        coreKeys.map((k) => this.fetchAndIngestDay(k, liveEventsMap))
      );

      const changedDateKeys = new Set<string>();
      const changedMatches: MatchItem[] = [];
      const statsImpactMatches: MatchItem[] = [];
      for (const k of coreKeys) {
        const nextDay = this.days.get(k);
        if (!nextDay) continue;
        const diff = this.collectDayDiffs(prevByKey.get(k), nextDay);
        if (diff.changedMatches.length > 0) {
          changedDateKeys.add(k);
          changedMatches.push(...diff.changedMatches);
          statsImpactMatches.push(...diff.statsImpactMatches);
        }
      }

      // Extended previous & upcoming month window (-14d through +21d)
      const extendedKeys = getWindowDateKeys(-14, 21).filter((k) => !coreKeys.includes(k));
      const staleExtended = extendedKeys.filter((k) => {
        const existing = this.days.get(k);
        if (!existing?.fetchedAt) return true;
        return Date.now() - Date.parse(existing.fetchedAt) >= 60 * 60 * 1000;
      });

      this.lastUpdatedAt = Date.now();
      this.saveDatabase();

      // Reconcile full LiveScore window (-7d..+14d) into Club Profiles unconditionally
      try {
        const coreMatches: MatchItem[] = [];
        for (const k of getWindowDateKeys(-7, 14)) {
          const d = this.days.get(k);
          for (const lg of d?.leagues || []) {
            for (const m of lg.matches || []) coreMatches.push(m);
          }
        }
        if (coreMatches.length > 0) {
          footballClubAgent.syncClubMatchSnapshots(coreMatches);
        }
      } catch {
        // ignore snapshot sync error
      }

      if (changedMatches.length > 0) {
        void this.emitChangesIfAny(changedDateKeys, changedMatches, statsImpactMatches);
      }

      if (staleExtended.length > 0) {
        void (async () => {
          for (let i = 0; i < staleExtended.length; i += 4) {
            const batch = staleExtended.slice(i, i + 4);
            await Promise.all(batch.map((k) => this.fetchAndIngestDay(k, liveEventsMap)));
          }
          this.saveDatabase();
        })();
      }
    } catch (err) {
      console.error("[FootballMatchAgent] Sync failed:", err);
    } finally {
      this.syncing = false;
    }
  }

  public start() {
    if (this.syncTimer) return;
    // Reconcile cached LiveScore snapshots (-7d..+14d) into club profiles immediately on boot
    try {
      const bootCoreMatches: MatchItem[] = [];
      for (const k of getWindowDateKeys(-7, 14)) {
        const d = this.days.get(k);
        for (const lg of d?.leagues || []) {
          for (const m of lg.matches || []) bootCoreMatches.push(m);
        }
      }
      if (bootCoreMatches.length > 0) {
        footballClubAgent.syncClubMatchSnapshots(bootCoreMatches);
      }
    } catch {
      // ignore boot snapshot sync error
    }
    // Initial check & background hydration
    void this.syncAllDays(this.isStale());
    // Immediate boot eye-watch after 5s to pick up any currently live LiveScore changes
    setTimeout(() => {
      void this.runLiveEyeWatch();
    }, 5000);
    // Autonomous 4-minute full multi-day LiveScore monitoring loop
    this.syncTimer = setInterval(() => {
      void this.syncAllDays(true);
    }, FOUR_MINUTES_MS);
    // Autonomous 20-second LiveScore live-eye watch loop for instant score/FT/live detection
    this.liveWatchTimer = setInterval(() => {
      void this.runLiveEyeWatch();
    }, LIVE_WATCH_INTERVAL_MS);
  }

  public async getDayMatches(dateKey?: string): Promise<{
    dateKey: string;
    lastUpdatedAt: string;
    nextUpdateAt: string;
    day: MatchDayData | null;
  }> {
    const targetKey = dateKey && /^\d{8}$/.test(dateKey) ? dateKey : formatDateKey(new Date());
    if (!this.days.has(targetKey)) {
      await this.fetchAndIngestDay(targetKey);
      this.saveDatabase();
    } else if (this.isStale() && !this.syncing) {
      void this.syncAllDays(true);
    }

    const day = this.days.get(targetKey) || null;
    if (day) {
      const priorityScorerTargets = day.leagues
        .flatMap((lg) =>
          (lg.matches || []).filter(
            (m) =>
              (lg.isTop || m.status === "live") &&
              (m.status === "live" || m.status === "finished") &&
              (m.home.score ?? 0) + (m.away.score ?? 0) > 0
          )
        )
        .slice(0, 20);
      const enriched = await this.enrichScorersBatch(priorityScorerTargets, 8);
      if (enriched) this.saveDatabase();
    }

    const lastIso = this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : new Date().toISOString();
    const nextIso = new Date((this.lastUpdatedAt || Date.now()) + FOUR_MINUTES_MS).toISOString();

    return {
      dateKey: targetKey,
      lastUpdatedAt: lastIso,
      nextUpdateAt: nextIso,
      day,
    };
  }

  public async getDateRangeMatches(
    startDateKey?: string,
    count = 3,
    dir: "forward" | "backward" = "forward"
  ): Promise<{
    days: MatchDayData[];
    lastUpdatedAt: string;
    nextUpdateAt: string;
  }> {
    const baseKey =
      startDateKey && /^\d{8}$/.test(startDateKey) ? startDateKey : formatDateKey(new Date());
    const clampedCount = Math.min(7, Math.max(1, Number(count) || 3));
    const keys: string[] = [];
    for (let i = 0; i < clampedCount; i++) {
      keys.push(addDaysToKey(baseKey, dir === "backward" ? -i : i));
    }

    const missing = keys.filter((k) => !this.days.has(k));
    if (missing.length > 0) {
      await Promise.all(missing.map((k) => this.fetchAndIngestDay(k)));
      this.saveDatabase();
    }

    const resultDays: MatchDayData[] = [];
    for (const k of keys) {
      const d = this.days.get(k);
      if (d) {
        resultDays.push(d);
      } else {
        resultDays.push({
          dateKey: k,
          fetchedAt: new Date().toISOString(),
          totalMatches: 0,
          liveCount: 0,
          leagues: [],
        });
      }
    }
    resultDays.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    const rangeTargets = resultDays
      .flatMap((d) =>
        d.leagues.flatMap((lg) =>
          (lg.matches || []).filter(
            (m) =>
              (lg.isTop || m.status === "live") &&
              (m.status === "live" || m.status === "finished") &&
              (m.home.score ?? 0) + (m.away.score ?? 0) > 0
          )
        )
      )
      .slice(0, 24);
    const enriched = await this.enrichScorersBatch(rangeTargets, 8);
    if (enriched) this.saveDatabase();

    const lastIso = this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : new Date().toISOString();
    const nextIso = new Date((this.lastUpdatedAt || Date.now()) + FOUR_MINUTES_MS).toISOString();

    return {
      days: resultDays,
      lastUpdatedAt: lastIso,
      nextUpdateAt: nextIso,
    };
  }

  public async getOfflineBundle(sinceIso?: string): Promise<{
    upToDate: boolean;
    version: number;
    intervalMs: number;
    lastUpdatedAt: string;
    nextUpdateAt: string;
    days: Record<string, MatchDayData>;
  }> {
    if (this.days.size === 0) {
      await this.syncAllDays(true);
    } else if (this.isStale() && !this.syncing) {
      void this.syncAllDays(true);
    }

    const lastIso = this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : new Date().toISOString();
    const nextIso = new Date((this.lastUpdatedAt || Date.now()) + FOUR_MINUTES_MS).toISOString();

    if (sinceIso && sinceIso === lastIso && !this.isStale() && this.days.size > 0) {
      return {
        upToDate: true,
        version: MATCH_DB_VERSION,
        intervalMs: FOUR_MINUTES_MS,
        lastUpdatedAt: lastIso,
        nextUpdateAt: nextIso,
        days: {},
      };
    }

    const daysObj: Record<string, MatchDayData> = {};
    for (const [k, v] of this.days.entries()) {
      daysObj[k] = v;
    }

    return {
      upToDate: false,
      version: MATCH_DB_VERSION,
      intervalMs: FOUR_MINUTES_MS,
      lastUpdatedAt: lastIso,
      nextUpdateAt: nextIso,
      days: daysObj,
    };
  }

  public async getMatchesForClub(params: {
    clubId?: string;
    clubName?: string;
    externalId?: string;
  }): Promise<{
    matches: MatchItem[];
    lastUpdatedAt: string;
  }> {
    if (this.days.size === 0) {
      await this.syncAllDays(true);
    }

    let clubRecord = footballClubAgent.findByIdOrName(params.clubId, params.clubName);
    if (!clubRecord || !clubRecord.fixtures || clubRecord.fixtures.length <= 18) {
      try {
        const refreshed = await footballClubAgent.getClubProfile({
          clubId: params.clubId,
          clubName: params.clubName,
          force: Boolean(clubRecord && clubRecord.fixtures.length <= 18),
        });
        if (refreshed) clubRecord = refreshed;
      } catch {
        // Continue with cached or LiveScore matches if FotMob lookup fails transiently
      }
    }
    const resolvedExtId = String(params.externalId || "").trim() || clubRecord?.externalId || "";
    const targetNorm = normalizeText(params.clubName || clubRecord?.name || "");
    const targetCanon = canonicalTeamKey(params.clubName || clubRecord?.name || "");

    const targetLeague = clubRecord?.league || "";
    const targetCountry = clubRecord?.country || "";
    const clubMeta = `${targetLeague} ${targetCountry}`;
    const isSaudiClub = /saudi|\bspl\b|\bksa\b/i.test(clubMeta);
    const isEuroClub =
      !isSaudiClub &&
      (/\b(epl|eng|esp|ita|ger|fra|por|ned|sco|bel|tur)\b|premier league|la liga|laliga|serie a|bundesliga|ligue 1|eredivisie|primeira liga|champions league|europa league|england|spain|italy|germany|france|portugal|netherlands|scotland|belgium/i.test(
        clubMeta
      ));

    const stripAffixes = (s: string) =>
      s
        .replace(/\b(fc|cf|sc|ac|afc|cd|rc|ud|sd|ca|fk|sk|if|bk|nk)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const targetStripped = stripAffixes(targetNorm);

    const squadVariantRegex =
      /\b(w|women|femenino|feminines|frauen|femminile|b|c|ii|iii|castilla|jong|u18|u19|u21|u23|youth)\b/i;
    const targetHasVariant = squadVariantRegex.test(targetNorm);

    const targetTokens = new Set(targetNorm.split(" ").filter((t) => t.length >= 3));
    const sharesTokenWithTarget = (nameStr: string): boolean => {
      if (targetTokens.size === 0) return false;
      const parts = normalizeText(nameStr).split(" ").filter((t) => t.length >= 3);
      return parts.some((p) => targetTokens.has(p));
    };

    const matchesTeam = (team: MatchTeamInfo): boolean => {
      const n = normalizeText(team.name);
      const sn = normalizeText(team.shortName);
      if (!targetHasVariant && (squadVariantRegex.test(n) || squadVariantRegex.test(sn))) {
        return false;
      }
      if (
        resolvedExtId &&
        team.externalId &&
        String(team.externalId) === resolvedExtId &&
        (sharesTokenWithTarget(team.name) || sharesTokenWithTarget(team.shortName))
      ) {
        return true;
      }
      const cn = canonicalTeamKey(team.name);
      const csn = canonicalTeamKey(team.shortName);
      if (targetCanon && (cn === targetCanon || csn === targetCanon)) return true;
      if (targetNorm && (n === targetNorm || sn === targetNorm)) return true;
      if (
        targetStripped.length >= 4 &&
        (stripAffixes(n) === targetStripped || stripAffixes(sn) === targetStripped)
      ) {
        return true;
      }
      return false;
    };

    const isCompatibleMatchRegion = (m: MatchItem): boolean => {
      if (/club world cup|intercontinental|friendly|friendlies/i.test(m.leagueName || "")) {
        return true;
      }
      if (isEuroClub && m.region !== "Europe") return false;
      if (isSaudiClub && m.region !== "Asia/Africa") return false;
      return true;
    };

    const liveScoreMatches: MatchItem[] = [];
    const sortedDays = Array.from(this.days.values()).sort((a, b) =>
      a.dateKey.localeCompare(b.dateKey)
    );

    for (const day of sortedDays) {
      for (const lg of day.leagues || []) {
        for (const m of lg.matches || []) {
          if (!isCompatibleMatchRegion(m)) continue;
          if (matchesTeam(m.home) || matchesTeam(m.away)) {
            liveScoreMatches.push(m);
          }
        }
      }
    }

    // Build full-season MatchItems from clubRecord.fixtures (covers Jul 2026 -> May 2027)
    const merged: MatchItem[] = [...liveScoreMatches];
    const isSameMatchPairAndWindow = (a: MatchItem, b: MatchItem): boolean => {
      if (a.id === b.id) return true;
      const samePair =
        canonicalTeamKey(a.home.name) === canonicalTeamKey(b.home.name) &&
        canonicalTeamKey(a.away.name) === canonicalTeamKey(b.away.name);
      if (!samePair) return false;
      if (a.dateKey && b.dateKey && a.dateKey === b.dateKey) return true;
      if (a.timestamp > 0 && b.timestamp > 0) {
        return Math.abs(a.timestamp - b.timestamp) <= 36 * 60 * 60 * 1000;
      }
      return false;
    };

    for (const fx of clubRecord?.fixtures || []) {
      const rawId = String(fx.id || "");
      const normId = rawId.startsWith("ls-") || rawId.startsWith("fm-")
        ? rawId
        : /^\d+$/.test(rawId)
          ? `fm-${rawId}`
          : rawId;
      const ts = fx.timestamp || (fx.utcTime ? Date.parse(fx.utcTime) || 0 : 0);
      const dKey =
        fx.dateKey ||
        (fx.utcTime && /^\d{4}-\d{2}-\d{2}/.test(fx.utcTime)
          ? fx.utcTime.slice(0, 10).replace(/-/g, "")
          : "");
      const st: MatchStatusType =
        fx.status === "Live" ? "live" : fx.status === "FT" ? "finished" : "upcoming";
      const lgEval = evaluateTopLeague(fx.competition || "League", targetCountry || "Europe");
      const region = classifyRegion(targetCountry || "Europe", fx.competition || "League");
      const scoreKey = st === "upcoming" ? "" : `${fx.homeScore ?? 0}-${fx.awayScore ?? 0}`;

      const candidate: MatchItem = {
        id: normId,
        stageId: fx.competition || "League",
        leagueName: displayLeagueName(fx.competition || "League", targetCountry || ""),
        leagueLogo: lgEval.localLogo || "",
        country: targetCountry || "",
        region,
        isTop: lgEval.isTop,
        roundLabel: fx.roundLabel || "",
        dateKey: dKey,
        utcTime: fx.utcTime || "",
        timestamp: ts,
        timeLabel: fx.timeLabel || formatClockLabel(ts ? new Date(ts) : null),
        status: st,
        statusLabel: fx.statusLabel || (st === "finished" ? "Full Time" : fx.timeLabel || ""),
        home: {
          id: fx.homeId || "",
          externalId: fx.homeId || "",
          name: fx.homeName,
          shortName: fx.homeShort || makeShortTeamName(fx.homeName),
          abbr: fx.homeName.slice(0, 3).toUpperCase(),
          logo: fx.homeLogo || "",
          rank: null,
          color: "#1E1E1E",
          score: st === "upcoming" ? null : fx.homeScore,
        },
        away: {
          id: fx.awayId || "",
          externalId: fx.awayId || "",
          name: fx.awayName,
          shortName: fx.awayShort || makeShortTeamName(fx.awayName),
          abbr: fx.awayName.slice(0, 3).toUpperCase(),
          logo: fx.awayLogo || "",
          rank: null,
          color: "#1E1E1E",
          score: st === "upcoming" ? null : fx.awayScore,
        },
        tvChannels: [],
        ...(fx.goalScorers ? { goalScorers: fx.goalScorers, goalScorersScoreKey: scoreKey } : {}),
      };

      const overlapIdx = merged.findIndex((existing) => isSameMatchPairAndWindow(existing, candidate));
      if (overlapIdx >= 0) {
        // LiveScore / already-ingested match keeps precedence on status & score,
        // while inheriting competition/roundLabel if missing
        const existing = merged[overlapIdx];
        if (!existing.roundLabel && candidate.roundLabel) {
          existing.roundLabel = candidate.roundLabel;
        }
        if (!existing.leagueLogo && candidate.leagueLogo) {
          existing.leagueLogo = candidate.leagueLogo;
        }
      } else {
        merged.push(candidate);
      }
    }

    merged.sort((a, b) => {
      if (a.timestamp && b.timestamp && a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp;
      }
      return a.dateKey.localeCompare(b.dateKey);
    });

    // Hydrate chronological goal scorers for all live & finished club matches that have goals
    const scoredMatches = merged.filter(
      (m) =>
        (m.status === "live" || m.status === "finished") &&
        (m.home.score ?? 0) + (m.away.score ?? 0) > 0
    );
    if (scoredMatches.length > 0) {
      const didEnrich = await this.enrichScorersBatch(scoredMatches, 16);
      if (didEnrich && clubRecord) {
        // Persist scorers back into clubRecord fixtures so future loads are instant
        const scorerById = new Map(
          scoredMatches.filter((m) => m.goalScorers?.length).map((m) => [m.id, m.goalScorers!])
        );
        for (const fx of clubRecord.fixtures) {
          const rawId = String(fx.id || "");
          const normId = rawId.startsWith("ls-") || rawId.startsWith("fm-")
            ? rawId
            : /^\d+$/.test(rawId)
              ? `fm-${rawId}`
              : rawId;
          const sc = scorerById.get(normId) || scorerById.get(rawId);
          if (sc) fx.goalScorers = sc;
        }
        footballClubAgent.saveDatabase();
      }
    }

    const lastIso = this.lastUpdatedAt
      ? new Date(this.lastUpdatedAt).toISOString()
      : new Date().toISOString();

    return {
      matches: merged,
      lastUpdatedAt: lastIso,
    };
  }

  private clubHistoryCache: Map<
    string,
    {
      matches: MatchItem[];
      season: string;
      nextOlderSeason: string | null;
      cachedAt: number;
    }
  > = new Map();

  public async getOlderMatchesForClub(params: {
    clubId?: string;
    clubName?: string;
    externalId?: string;
    season?: string;
  }): Promise<{
    matches: MatchItem[];
    season: string;
    nextOlderSeason: string | null;
  }> {
    let clubRecord = footballClubAgent.findByIdOrName(params.clubId, params.clubName);
    if (!clubRecord && (params.clubId || params.clubName)) {
      try {
        clubRecord = await footballClubAgent.getClubProfile({
          clubId: params.clubId,
          clubName: params.clubName,
        });
      } catch {
        // continue with available identifiers
      }
    }

    const resolvedExtId = String(params.externalId || "").trim() || clubRecord?.externalId || "";
    const targetName = params.clubName || clubRecord?.name || "";
    const targetNorm = normalizeText(targetName);
    const targetCanon = canonicalTeamKey(targetName);
    const targetSeason = (params.season || "2025/2026").trim();

    const cacheKey = `${resolvedExtId || targetCanon || targetNorm}:${targetSeason}`;
    const cached = this.clubHistoryCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < 24 * 60 * 60 * 1000) {
      return {
        matches: cached.matches,
        season: cached.season,
        nextOlderSeason: cached.nextOlderSeason,
      };
    }

    const leagueNameHint = normalizeText(clubRecord?.league || "");
    const fallbackLeagueMap: Record<string, number> = {
      epl: 47,
      "premier league": 47,
      "la liga": 87,
      laliga: 87,
      "serie a": 55,
      bundesliga: 54,
      "ligue 1": 53,
      "saudi pro league": 536,
      spl: 536,
      eredivisie: 57,
      "primeira liga": 61,
      championship: 48,
      "super lig": 71,
      mls: 130,
      npfl: 9298,
    };

    let primaryLeagueId: number | null = fallbackLeagueMap[leagueNameHint] ?? null;
    if (!primaryLeagueId && resolvedExtId) {
      const teamData = await fetchJsonTimeout<{
        details?: { primaryLeagueId?: number };
        fixtures?: { primaryTournamentId?: number };
      }>(
        `https://www.fotmob.com/api/data/teams?id=${encodeURIComponent(resolvedExtId)}`,
        FOTMOB_HEADERS
      );
      primaryLeagueId =
        teamData?.details?.primaryLeagueId ||
        teamData?.fixtures?.primaryTournamentId ||
        null;
    }

    const leagueIdsToQuery: number[] = [];
    if (primaryLeagueId) leagueIdsToQuery.push(primaryLeagueId);
    const clubMeta = `${clubRecord?.league || ""} ${clubRecord?.country || ""}`;
    const isEuroClub =
      !/saudi|\bspl\b|\bksa\b/i.test(clubMeta) &&
      /\b(epl|eng|esp|ita|ger|fra|por|ned|sco|bel|tur)\b|premier league|la liga|laliga|serie a|bundesliga|ligue 1|eredivisie|primeira liga|champions league|england|spain|italy|germany|france|portugal|netherlands|scotland|belgium/i.test(
        clubMeta
      );
    if (isEuroClub && primaryLeagueId !== 42) {
      leagueIdsToQuery.push(42); // UEFA Champions League
    }

    if (leagueIdsToQuery.length === 0) {
      return { matches: [], season: targetSeason, nextOlderSeason: null };
    }

    interface FotmobLeagueSeasonResp {
      details?: { id?: number; name?: string; country?: string };
      allAvailableSeasons?: string[];
      fixtures?: {
        allMatches?: Array<{
          id?: string | number;
          round?: string | number;
          roundName?: string | number;
          home?: { id?: string | number; name?: string; shortName?: string };
          away?: { id?: string | number; name?: string; shortName?: string };
          status?: {
            utcTime?: string;
            finished?: boolean;
            started?: boolean;
            scoreStr?: string;
            reason?: { short?: string };
          };
        }>;
      };
    }

    const responses = await Promise.all(
      leagueIdsToQuery.map((lid) =>
        fetchJsonTimeout<FotmobLeagueSeasonResp>(
          `https://www.fotmob.com/api/data/leagues?id=${lid}&season=${encodeURIComponent(targetSeason)}`,
          FOTMOB_HEADERS
        )
      )
    );

    const teamMatchesSide = (side?: { id?: string | number; name?: string; shortName?: string }): boolean => {
      if (!side) return false;
      if (resolvedExtId && side.id != null && String(side.id) === resolvedExtId) return true;
      const sn = canonicalTeamKey(side.name || "");
      const ssn = canonicalTeamKey(side.shortName || "");
      return Boolean(targetCanon && (sn === targetCanon || ssn === targetCanon));
    };

    const collected: MatchItem[] = [];
    const seenIds = new Set<string>();
    let availableSeasons: string[] = [];

    for (const resp of responses) {
      if (!resp) continue;
      if (availableSeasons.length === 0 && Array.isArray(resp.allAvailableSeasons)) {
        availableSeasons = resp.allAvailableSeasons;
      }
      const lgRawName = resp.details?.name || clubRecord?.league || "League";
      const lgCountry = resp.details?.country || clubRecord?.country || "";
      const lgEval = evaluateTopLeague(lgRawName, lgCountry);
      const region = classifyRegion(lgCountry, lgRawName);

      for (const m of resp.fixtures?.allMatches || []) {
        if (!m?.status?.finished) continue;
        if (!teamMatchesSide(m.home) && !teamMatchesSide(m.away)) continue;

        const matchId = m.id != null ? `fm-${m.id}` : "";
        if (!matchId || seenIds.has(matchId)) continue;
        seenIds.add(matchId);

        const utc = m.status?.utcTime || "";
        const ts = utc ? Date.parse(utc) || 0 : 0;
        const dKey =
          utc && /^\d{4}-\d{2}-\d{2}/.test(utc) ? utc.slice(0, 10).replace(/-/g, "") : "";
        const scoreParts = String(m.status?.scoreStr || "")
          .split("-")
          .map((s) => Number(s.trim()));
        const homeScore =
          scoreParts.length === 2 && !Number.isNaN(scoreParts[0]) ? scoreParts[0] : 0;
        const awayScore =
          scoreParts.length === 2 && !Number.isNaN(scoreParts[1]) ? scoreParts[1] : 0;
        const roundVal = m.roundName ?? m.round;
        const roundLabel =
          roundVal != null && String(roundVal).trim() !== ""
            ? /^\d+$/.test(String(roundVal).trim())
              ? `R${roundVal}`
              : String(roundVal)
            : "";

        collected.push({
          id: matchId,
          stageId: lgRawName,
          leagueName: displayLeagueName(lgRawName, lgCountry),
          leagueLogo: lgEval.localLogo || "",
          country: lgCountry,
          region,
          isTop: lgEval.isTop,
          roundLabel,
          dateKey: dKey,
          utcTime: utc,
          timestamp: ts,
          timeLabel: formatClockLabel(ts ? new Date(ts) : null),
          status: "finished",
          statusLabel:
            m.status?.reason?.short && m.status.reason.short !== "FT"
              ? m.status.reason.short
              : "FT",
          home: {
            id: m.home?.id != null ? String(m.home.id) : "",
            externalId: m.home?.id != null ? String(m.home.id) : "",
            name: m.home?.name || "Home",
            shortName: m.home?.shortName || makeShortTeamName(m.home?.name || "Home"),
            abbr: (m.home?.name || "HOM").slice(0, 3).toUpperCase(),
            logo: buildTeamLogoUrl(undefined, m.home?.id),
            rank: null,
            color: "#1E1E1E",
            score: homeScore,
          },
          away: {
            id: m.away?.id != null ? String(m.away.id) : "",
            externalId: m.away?.id != null ? String(m.away.id) : "",
            name: m.away?.name || "Away",
            shortName: m.away?.shortName || makeShortTeamName(m.away?.name || "Away"),
            abbr: (m.away?.name || "AWY").slice(0, 3).toUpperCase(),
            logo: buildTeamLogoUrl(undefined, m.away?.id),
            rank: null,
            color: "#1E1E1E",
            score: awayScore,
          },
          tvChannels: [],
        });
      }
    }

    collected.sort((a, b) => {
      if (a.timestamp && b.timestamp && a.timestamp !== b.timestamp) {
        return b.timestamp - a.timestamp;
      }
      return b.dateKey.localeCompare(a.dateKey);
    });

    if (collected.length > 0) {
      await this.enrichScorersBatch(collected, 10);
    }

    let nextOlderSeason: string | null = null;
    if (availableSeasons.length > 0) {
      const idx = availableSeasons.indexOf(targetSeason);
      if (idx >= 0 && idx + 1 < availableSeasons.length) {
        nextOlderSeason = availableSeasons[idx + 1];
      }
    } else {
      const yearMatch = targetSeason.match(/^(\d{4})\/(\d{4})$/);
      if (yearMatch) {
        const y1 = Number(yearMatch[1]) - 1;
        const y2 = Number(yearMatch[2]) - 1;
        if (y1 >= 2018) nextOlderSeason = `${y1}/${y2}`;
      }
    }

    this.clubHistoryCache.set(cacheKey, {
      matches: collected,
      season: targetSeason,
      nextOlderSeason,
      cachedAt: Date.now(),
    });

    return {
      matches: collected,
      season: targetSeason,
      nextOlderSeason,
    };
  }

  public async refreshNow() {
    await this.syncAllDays(true);
    return this.getOfflineBundle();
  }
}

export const footballMatchAgent = new FootballMatchAgent();
