import fs from "fs";
import path from "path";
import { footballClubAgent, type MatchGoalScorer } from "./clubAgent.ts";

export type MatchCenterState = "scheduled" | "live" | "finished";

export interface MatchCenterPlayerNode {
  id: string;
  name: string;
  shortName: string;
  shirtNumber: string;
  position: string;
  x: number; // 0..100 pitch percentage (left to right for horizontal live pitch)
  y: number; // 0..100 pitch percentage (top to bottom for horizontal live pitch)
  vx: number; // 0..100 vertical half-pitch X (left to right across width)
  vy: number; // 0..100 vertical half-pitch Y (GK near 10% top -> FWD near 86% bottom)
  rating: string;
  isCaptain: boolean;
  isMotm: boolean;
  subMinute: number | null;
  goals: number;
  assists: number;
  yellowCards: number;
  redCard: boolean;
  subbedOut: boolean;
  subbedIn: boolean;
  photoUrl: string;
}

export interface MatchCenterUnavailablePlayer {
  id: string;
  name: string;
  reason: string;
  photoUrl: string;
}

export interface MatchCenterWeather {
  condition: string;
  tempC: number;
  elevationM: number | null;
}

export interface MatchCenterEvent {
  id: string;
  minute: number;
  minuteAdded: number;
  minuteLabel: string;
  type: "goal" | "yellow" | "red" | "sub" | "var" | "pen_miss" | "kickoff" | "period";
  teamSide: "home" | "away" | "neutral";
  playerName: string;
  assistName?: string;
  subOutName?: string;
  text: string;
}

export interface MatchCenterStatRow {
  key: string;
  label: string;
  homeVal: string;
  awayVal: string;
  homeNum: number;
  awayNum: number;
  homePct: number;
  awayPct: number;
}

export interface MatchCenterCommentaryItem {
  id: string;
  sequence: number;
  minuteLabel: string;
  text: string;
  type: string;
  teamSide: "home" | "away" | "neutral";
  period: number;
}

export interface MatchCenterShot {
  id: string;
  minute: number;
  minuteLabel: string;
  playerName: string;
  teamSide: "home" | "away";
  x: number; // 0..105 FotMob normalized -> mapped 0..100
  y: number; // 0..68 FotMob normalized -> mapped 0..100
  isGoal: boolean;
  isOnTarget: boolean;
  expectedGoals: number;
  eventType: string;
}

export interface MatchCenterOdds {
  provider: string;
  details: string;
  homeMoneyline: string;
  drawMoneyline: string;
  awayMoneyline: string;
  homeWinProb: number | null;
  drawWinProb: number | null;
  awayWinProb: number | null;
  overUnder: string;
  overOdds: string;
  underOdds: string;
  spread: string;
}

export interface MatchCenterLiveGraphics {
  possessionSide: "home" | "away" | "contested";
  attackZone: "left" | "center" | "right";
  phase: "kickoff" | "buildup" | "attack" | "shot" | "goal" | "corner" | "freekick" | "halftime" | "fulltime";
  ballTarget: { x: number; y: number };
  activePlayerName: string;
  lastPlayText: string;
  homeAttackPct: { left: number; center: number; right: number };
  awayAttackPct: { left: number; center: number; right: number };
  momentumSeries: Array<{ minute: number; value: number }>;
  shots: MatchCenterShot[];
}

export interface MatchCenterPayload {
  matchId: string;
  fotmobId: string;
  espnId: string;
  sourcesUsed: Array<"fotmob" | "espn">;
  fetchedAt: string;
  state: MatchCenterState;
  statusBadge: string;
  clockDisplay: string;
  minute: number;
  utcTime: string;
  dateFormatted: string;
  kickoffFormatted: string;
  competition: string;
  roundLabel: string;
  leagueLogo: string;
  venue: {
    name: string;
    city: string;
    country: string;
    capacity: number | null;
    attendance: number | null;
    surface: string;
  };
  weather: MatchCenterWeather | null;
  referee: string;
  home: {
    id: string;
    externalId: string;
    name: string;
    shortName: string;
    logo: string;
    score: number | null;
    color: string;
    formation: string;
    form: string[];
  };
  away: {
    id: string;
    externalId: string;
    name: string;
    shortName: string;
    logo: string;
    score: number | null;
    color: string;
    formation: string;
    form: string[];
  };
  goalScorers: MatchGoalScorer[];
  events: MatchCenterEvent[];
  stats: MatchCenterStatRow[];
  commentary: MatchCenterCommentaryItem[];
  lineups: {
    homeFormation: string;
    awayFormation: string;
    homeCoach: string;
    awayCoach: string;
    homeCoachPhoto: string;
    awayCoachPhoto: string;
    homeRating: string;
    awayRating: string;
    homeAvgAge: number | null;
    awayAvgAge: number | null;
    homeMarketValue: string;
    awayMarketValue: string;
    homeStarters: MatchCenterPlayerNode[];
    awayStarters: MatchCenterPlayerNode[];
    homeSubs: MatchCenterPlayerNode[];
    awaySubs: MatchCenterPlayerNode[];
    homeUnavailable: MatchCenterUnavailablePlayer[];
    awayUnavailable: MatchCenterUnavailablePlayer[];
  };
  odds: MatchCenterOdds | null;
  h2h: {
    summary: [number, number, number];
    matches: Array<{
      date: string;
      league: string;
      homeName: string;
      awayName: string;
      homeScore: number;
      awayScore: number;
    }>;
  };
  insights: string[];
  liveGraphics: MatchCenterLiveGraphics;
}

const DB_DIR = path.resolve(process.cwd(), ".cache");
const CENTER_CACHE_FILE = path.join(DB_DIR, "match-center-cache.json");
const FETCH_TIMEOUT_MS = 3000;

const FOTMOB_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

const ESPN_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

const CLUB_ALIASES: Record<string, string> = {
  "manchester united": "man utd",
  "man united": "man utd",
  "manchester city": "man city",
  "fc barcelona": "barcelona",
  "fc bayern munchen": "bayern munich",
  "bayern munchen": "bayern munich",
  "paris saint germain": "psg",
  "paris saint-germain": "psg",
  "atletico madrid": "atletico madrid",
  "club atletico de madrid": "atletico madrid",
  "tottenham hotspur": "tottenham",
  spurs: "tottenham",
  "wolverhampton wanderers": "wolves",
  "newcastle united": "newcastle",
  "nottingham forest": "nottm forest",
  "brighton hove albion": "brighton",
  "brighton and hove albion": "brighton",
  "inter milan": "inter",
  internazionale: "inter",
  "ac milan": "milan",
};

function normText(v: string): string {
  return String(v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function canonTeam(v: string): string {
  const n = normText(v);
  const stripped = n
    .replace(/\b(fc|cf|sc|ac|afc|cd|rc|ud|sd|ca|fk|sk|if|bk|nk)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return CLUB_ALIASES[n] || CLUB_ALIASES[stripped] || stripped || n;
}

const GENERIC_CLUB_TOKENS = new Set([
  "club",
  "city",
  "real",
  "united",
  "town",
  "sport",
  "athletic",
  "atletico",
  "sporting",
  "olympic",
  "nacional",
  "central",
  "saint",
  "fc",
  "cf",
]);

function teamsMatchFuzzy(a: string, b: string): boolean {
  const ca = canonTeam(a);
  const cb = canonTeam(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  if (ca.length >= 4 && cb.length >= 4 && (ca.includes(cb) || cb.includes(ca))) return true;
  const tokA = ca.split(" ").filter((t) => t.length >= 4 && !GENERIC_CLUB_TOKENS.has(t));
  const tokB = new Set(cb.split(" ").filter((t) => t.length >= 4 && !GENERIC_CLUB_TOKENS.has(t)));
  return tokA.some((t) => tokB.has(t));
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

function formatDateHeading(utcTime: string): string {
  const ts = utcTime ? Date.parse(utcTime) : NaN;
  if (Number.isNaN(ts)) return "";
  return new Date(ts).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatKickoffClock(utcTime: string): string {
  const ts = utcTime ? Date.parse(utcTime) : NaN;
  if (Number.isNaN(ts)) return "TBD";
  return new Date(ts).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatMinuteLabel(min: number, added = 0): string {
  if (!min && !added) return "0'";
  return added > 0 ? `${min}+${added}'` : `${min}'`;
}

// Formation grid synthesis when FotMob coordinates aren't available (e.g. ESPN-only match)
function buildFormationPositions(count: number, side: "home" | "away", formationStr = "4-3-3"): Array<{ x: number; y: number }> {
  const lines = formationStr
    .split("-")
    .map((n) => parseInt(n.trim(), 10))
    .filter((n) => !Number.isNaN(n) && n > 0);
  const validLines = lines.length >= 2 && lines.reduce((a, b) => a + b, 0) === count - 1 ? lines : [4, 3, 3];
  const coords: Array<{ x: number; y: number }> = [];
  // GK
  coords.push({ x: side === "home" ? 7 : 93, y: 50 });
  const totalLines = validLines.length;
  validLines.forEach((playersInLine, lineIdx) => {
    const depthPct = 17 + ((lineIdx + 1) / (totalLines + 1)) * 28; // 17..45 on home side
    const x = side === "home" ? depthPct : 100 - depthPct;
    for (let i = 0; i < playersInLine; i++) {
      const y = ((i + 1) / (playersInLine + 1)) * 84 + 8;
      coords.push({ x, y });
    }
  });
  return coords.slice(0, count);
}

interface CacheEntry {
  payload: MatchCenterPayload;
  cachedAt: number;
}

class MatchCenterAgent {
  private cache: Map<string, CacheEntry> = new Map();
  private idLookupCache: Map<string, { fotmobId?: string; espnId?: string; savedAt: number }> = new Map();
  private dayIndexCache: Map<string, { fotmobDay?: unknown; espnDay?: unknown; fetchedAt: number }> = new Map();
  private inflight: Map<string, Promise<MatchCenterPayload | null>> = new Map();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.loadDiskCache();
  }

  private loadDiskCache() {
    try {
      if (!fs.existsSync(CENTER_CACHE_FILE)) return;
      const raw = JSON.parse(fs.readFileSync(CENTER_CACHE_FILE, "utf8")) as {
        matches?: Record<string, CacheEntry>;
        idMap?: Record<string, { fotmobId?: string; espnId?: string; savedAt: number }>;
      };
      if (raw.matches) {
        for (const [k, v] of Object.entries(raw.matches)) {
          if (v?.payload) this.cache.set(k, v);
        }
      }
      if (raw.idMap) {
        for (const [k, v] of Object.entries(raw.idMap)) {
          if (v) this.idLookupCache.set(k, v);
        }
      }
    } catch {
      // ignore corrupt cache
    }
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try {
        if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
        const entries = Array.from(this.cache.entries())
          .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
          .slice(0, 80);
        const idEntries = Array.from(this.idLookupCache.entries())
          .sort((a, b) => b[1].savedAt - a[1].savedAt)
          .slice(0, 200);
        fs.writeFileSync(
          CENTER_CACHE_FILE,
          JSON.stringify({
            matches: Object.fromEntries(entries),
            idMap: Object.fromEntries(idEntries),
          }),
          "utf8"
        );
      } catch {
        // ignore write errors
      }
    }, 800);
  }

  private async getDayScoreboards(dateKey: string): Promise<{
    fotmobMatches: Array<{ id: number | string; homeName: string; awayName: string }>;
    espnEvents: Array<{ id: string; homeName: string; awayName: string; leagueSlug?: string }>;
  }> {
    const cleanDate = dateKey.replace(/-/g, "");
    const existing = this.dayIndexCache.get(cleanDate);
    if (existing && Date.now() - existing.fetchedAt < 120_000) {
      return {
        fotmobMatches: (existing.fotmobDay as Array<{ id: number | string; homeName: string; awayName: string }>) || [],
        espnEvents: (existing.espnDay as Array<{ id: string; homeName: string; awayName: string; leagueSlug?: string }>) || [],
      };
    }

    const [fmDay, espnDay] = await Promise.all([
      fetchJsonTimeout<{
        leagues?: Array<{
          matches?: Array<{ id?: number | string; home?: { name?: string }; away?: { name?: string } }>;
        }>;
      }>(`https://www.fotmob.com/api/data/matches?date=${encodeURIComponent(cleanDate)}`, FOTMOB_HEADERS),
      fetchJsonTimeout<{
        events?: Array<{
          id?: string;
          competitions?: Array<{
            competitors?: Array<{ homeAway?: string; team?: { displayName?: string; shortDisplayName?: string } }>;
          }>;
        }>;
      }>(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${encodeURIComponent(cleanDate)}`, ESPN_HEADERS),
    ]);

    const fotmobMatches: Array<{ id: number | string; homeName: string; awayName: string }> = [];
    for (const lg of fmDay?.leagues || []) {
      for (const m of lg.matches || []) {
        if (m.id && m.home?.name && m.away?.name) {
          fotmobMatches.push({ id: m.id, homeName: m.home.name, awayName: m.away.name });
        }
      }
    }

    const espnEvents: Array<{ id: string; homeName: string; awayName: string }> = [];
    for (const ev of espnDay?.events || []) {
      const comp = ev.competitions?.[0];
      const homeComp = comp?.competitors?.find((c) => c.homeAway === "home");
      const awayComp = comp?.competitors?.find((c) => c.homeAway === "away");
      if (ev.id && homeComp?.team && awayComp?.team) {
        espnEvents.push({
          id: ev.id,
          homeName: homeComp.team.displayName || homeComp.team.shortDisplayName || "",
          awayName: awayComp.team.displayName || awayComp.team.shortDisplayName || "",
        });
      }
    }

    this.dayIndexCache.set(cleanDate, {
      fotmobDay: fotmobMatches,
      espnDay: espnEvents,
      fetchedAt: Date.now(),
    });

    return { fotmobMatches, espnEvents };
  }

  private async resolveExternalIds(params: {
    matchId: string;
    homeName: string;
    awayName: string;
    dateKey: string;
  }): Promise<{ fotmobId: string; espnId: string }> {
    const lookupKey =
      params.matchId ||
      (params.homeName && params.awayName
        ? `${params.dateKey}:${normText(params.homeName)}:${normText(params.awayName)}`
        : "");
    const cached = lookupKey ? this.idLookupCache.get(lookupKey) : undefined;
    let fotmobId =
      cached?.fotmobId ||
      (params.matchId.startsWith("fm-")
        ? params.matchId.slice(3)
        : /^\d+$/.test(params.matchId)
          ? params.matchId
          : "");
    let espnId = cached?.espnId || (params.matchId.startsWith("espn-") ? params.matchId.slice(5) : "");

    if (fotmobId && espnId) {
      return { fotmobId, espnId };
    }

    const dateCandidates: string[] = [];
    const baseDate = params.dateKey?.replace(/-/g, "");
    if (/^\d{8}$/.test(baseDate)) {
      dateCandidates.push(baseDate);
      const y = Number(baseDate.slice(0, 4));
      const m = Number(baseDate.slice(4, 6)) - 1;
      const d = Number(baseDate.slice(6, 8));
      const dt = new Date(Date.UTC(y, m, d));
      const prev = new Date(dt.getTime() - 86400000).toISOString().slice(0, 10).replace(/-/g, "");
      const next = new Date(dt.getTime() + 86400000).toISOString().slice(0, 10).replace(/-/g, "");
      dateCandidates.push(prev, next);
    } else {
      dateCandidates.push(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
    }

    for (const dKey of dateCandidates) {
      if (fotmobId && espnId) break;
      const { fotmobMatches, espnEvents } = await this.getDayScoreboards(dKey);
      if (!fotmobId && params.homeName && params.awayName) {
        const hit = fotmobMatches.find(
          (m) => teamsMatchFuzzy(m.homeName, params.homeName) && teamsMatchFuzzy(m.awayName, params.awayName)
        );
        if (hit) fotmobId = String(hit.id);
      }
      if (!espnId && params.homeName && params.awayName) {
        const hit = espnEvents.find(
          (ev) => teamsMatchFuzzy(ev.homeName, params.homeName) && teamsMatchFuzzy(ev.awayName, params.awayName)
        );
        if (hit) espnId = String(hit.id);
      }
    }

    if (lookupKey && (fotmobId || espnId)) {
      this.idLookupCache.set(lookupKey, {
        fotmobId: fotmobId || undefined,
        espnId: espnId || undefined,
        savedAt: Date.now(),
      });
    }
    return { fotmobId, espnId };
  }

  public async getMatchCenter(params: {
    matchId: string;
    homeName?: string;
    awayName?: string;
    homeLogo?: string;
    awayLogo?: string;
    dateKey?: string;
    utcTime?: string;
    leagueName?: string;
    leagueLogo?: string;
    statusHint?: string;
    force?: boolean;
  }): Promise<MatchCenterPayload | null> {
    const key = params.matchId || `${params.dateKey}:${params.homeName}:${params.awayName}`;
    const existing = this.cache.get(key);
    if (existing && !params.force) {
      const age = Date.now() - existing.cachedAt;
      const st = existing.payload.state;
      const ttl = st === "live" ? 7000 : st === "scheduled" ? 10 * 60 * 1000 : 6 * 60 * 60 * 1000;
      if (age < ttl) {
        return existing.payload;
      }
    }

    const activePromise = this.inflight.get(key);
    if (activePromise) return activePromise;

    const work = this.fetchAndAssemble(key, params, existing?.payload || null).finally(() => {
      this.inflight.delete(key);
    });
    this.inflight.set(key, work);
    return work;
  }

  private async fetchAndAssemble(
    cacheKey: string,
    params: {
      matchId: string;
      homeName?: string;
      awayName?: string;
      homeLogo?: string;
      awayLogo?: string;
      dateKey?: string;
      utcTime?: string;
      leagueName?: string;
      leagueLogo?: string;
      statusHint?: string;
    },
    previousPayload: MatchCenterPayload | null
  ): Promise<MatchCenterPayload | null> {
    const resolved = await this.resolveExternalIds({
      matchId: params.matchId,
      homeName: params.homeName || "",
      awayName: params.awayName || "",
      dateKey: params.dateKey || "",
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fmPromise: Promise<any | null> = resolved.fotmobId
      ? fetchJsonTimeout(`https://www.fotmob.com/api/data/matchDetails?matchId=${encodeURIComponent(resolved.fotmobId)}`, FOTMOB_HEADERS)
      : Promise.resolve(null);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const espnPromise: Promise<any | null> = resolved.espnId
      ? fetchJsonTimeout(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary?event=${encodeURIComponent(resolved.espnId)}`, ESPN_HEADERS)
      : Promise.resolve(null);

    const [fm, espn] = await Promise.all([fmPromise, espnPromise]);
    if (!fm && !espn) {
      return previousPayload;
    }

    const sourcesUsed: Array<"fotmob" | "espn"> = [];
    if (fm) sourcesUsed.push("fotmob");
    if (espn) sourcesUsed.push("espn");

    // 1. General & Header State
    const fmHeader = fm?.header || {};
    const fmStatus = fmHeader?.status || {};
    const fmTeams = Array.isArray(fmHeader?.teams) ? fmHeader.teams : [];
    const fmHomeTeam = fmTeams[0] || {};
    const fmAwayTeam = fmTeams[1] || {};

    const espnComp = espn?.header?.competitions?.[0] || {};
    const espnCompetitors = Array.isArray(espnComp?.competitors) ? espnComp.competitors : [];
    const espnHome = espnCompetitors.find((c: { homeAway?: string }) => c.homeAway === "home") || espnCompetitors[0] || {};
    const espnAway = espnCompetitors.find((c: { homeAway?: string }) => c.homeAway === "away") || espnCompetitors[1] || {};
    const espnStateStr = String(espnComp?.status?.type?.state || "").toLowerCase();

    const isFinished =
      Boolean(fmStatus?.finished) ||
      espnStateStr === "post" ||
      (!fmStatus?.started && !espnStateStr && params.statusHint === "finished");
    const isLive =
      !isFinished &&
      (Boolean(fm?.ongoing) ||
        (Boolean(fmStatus?.started) && !fmStatus?.finished) ||
        espnStateStr === "in" ||
        params.statusHint === "live");
    const state: MatchCenterState = isFinished ? "finished" : isLive ? "live" : "scheduled";

    const utcTime =
      fmStatus?.utcTime ||
      fm?.content?.matchFacts?.infoBox?.["Match Date"]?.utcTime ||
      espnComp?.date ||
      params.utcTime ||
      "";

    const liveClockRaw =
      fmStatus?.liveTime?.long ||
      fmStatus?.liveTime?.short ||
      espnComp?.status?.displayClock ||
      fmStatus?.reason?.short ||
      "";
    const parsedMinute =
      parseInt(String(liveClockRaw || "").replace(/[^0-9]/g, ""), 10) ||
      (state === "finished" ? 90 : 0);

    const statusBadge =
      state === "finished"
        ? fmStatus?.reason?.short || espnComp?.status?.type?.shortDetail || "FT"
        : state === "live"
          ? "Live"
          : "Scheduled";

    const clockDisplay =
      state === "finished"
        ? fmStatus?.reason?.long || "Full Time"
        : state === "live"
          ? liveClockRaw || "LIVE"
          : `Kick-off: ${formatKickoffClock(utcTime)}`;

    const homeName =
      fmHomeTeam?.name ||
      espnHome?.team?.displayName ||
      params.homeName ||
      "Home";
    const awayName =
      fmAwayTeam?.name ||
      espnAway?.team?.displayName ||
      params.awayName ||
      "Away";

    const homeScore =
      state === "scheduled"
        ? null
        : typeof fmHomeTeam?.score === "number"
          ? fmHomeTeam.score
          : espnHome?.score != null
            ? Number(espnHome.score)
            : null;
    const awayScore =
      state === "scheduled"
        ? null
        : typeof fmAwayTeam?.score === "number"
          ? fmAwayTeam.score
          : espnAway?.score != null
            ? Number(espnAway.score)
            : null;

    const homeClubMeta = footballClubAgent.findByIdOrName(undefined, homeName);
    const awayClubMeta = footballClubAgent.findByIdOrName(undefined, awayName);

    const homeColor =
      fm?.general?.teamColors?.darkMode?.home ||
      fm?.content?.lineup?.homeTeam?.teamColor ||
      homeClubMeta?.clubColor ||
      (espnHome?.team?.color ? `#${espnHome.team.color}` : "#dc2626");
    const awayColor =
      fm?.general?.teamColors?.darkMode?.away ||
      fm?.content?.lineup?.awayTeam?.teamColor ||
      awayClubMeta?.clubColor ||
      (espnAway?.team?.color ? `#${espnAway.team.color}` : "#2563eb");

    const homeLogo =
      fmHomeTeam?.imageUrl ||
      (fmHomeTeam?.id ? `https://images.fotmob.com/image_resources/logo/teamlogo/${fmHomeTeam.id}.png` : "") ||
      espnHome?.team?.logos?.[0]?.href ||
      params.homeLogo ||
      "";
    const awayLogo =
      fmAwayTeam?.imageUrl ||
      (fmAwayTeam?.id ? `https://images.fotmob.com/image_resources/logo/teamlogo/${fmAwayTeam.id}.png` : "") ||
      espnAway?.team?.logos?.[0]?.href ||
      params.awayLogo ||
      "";

    // 2. Venue, Tournament, Referee
    const infoBox = fm?.content?.matchFacts?.infoBox || {};
    const stadium = infoBox?.Stadium || {};
    const espnVenue = espn?.gameInfo?.venue || {};
    const tournament = infoBox?.Tournament || {};
    const roundVal = tournament?.roundName || tournament?.round || "";
    const roundLabel = roundVal
      ? /^\d+$/.test(String(roundVal))
        ? `Round ${roundVal}`
        : String(roundVal)
      : "";

    const venue = {
      name: stadium?.name || espnVenue?.fullName || espnVenue?.shortName || "Stadium TBD",
      city: stadium?.city || espnVenue?.address?.city || "",
      country: stadium?.country || espnVenue?.address?.country || "",
      capacity: typeof stadium?.capacity === "number" ? stadium.capacity : null,
      attendance:
        typeof infoBox?.Attendance === "number"
          ? infoBox.Attendance
          : typeof espn?.gameInfo?.attendance === "number"
            ? espn.gameInfo.attendance
            : null,
      surface: stadium?.surface || "Grass",
    };

    const referee =
      infoBox?.Referee?.text ||
      espn?.gameInfo?.officials?.[0]?.fullName ||
      "";

    // Optional real stadium weather & elevation from Open-Meteo if lat/long available
    let weather: MatchCenterWeather | null = previousPayload?.weather || null;
    if (!weather && typeof stadium?.lat === "number" && typeof stadium?.long === "number") {
      try {
        const wCtrl = new AbortController();
        const wTimer = setTimeout(() => wCtrl.abort(), 1600);
        const wRes = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${stadium.lat}&longitude=${stadium.long}&current=temperature_2m,weather_code`,
          { signal: wCtrl.signal }
        );
        clearTimeout(wTimer);
        if (wRes.ok) {
          const wJson = (await wRes.json()) as {
            elevation?: number;
            current?: { temperature_2m?: number; weather_code?: number };
          };
          const code = Number(wJson?.current?.weather_code ?? -1);
          const temp = wJson?.current?.temperature_2m;
          if (typeof temp === "number") {
            const conditionMap: Record<number, string> = {
              0: "Clear Sky",
              1: "Mainly Clear",
              2: "Partly Cloudy",
              3: "Overcast",
              45: "Foggy",
              48: "Frost Fog",
              51: "Light Drizzle",
              53: "Drizzle",
              55: "Heavy Drizzle",
              61: "Light Rain",
              63: "Rain",
              65: "Heavy Rain",
              71: "Light Snow",
              73: "Snow",
              75: "Heavy Snow",
              80: "Rain Showers",
              81: "Showers",
              82: "Heavy Showers",
              95: "Thunderstorm",
            };
            weather = {
              condition: conditionMap[code] || (code >= 50 ? "Rain" : "Cloudy"),
              tempC: Math.round(temp),
              elevationM: typeof wJson.elevation === "number" ? Math.round(wJson.elevation) : null,
            };
          }
        }
      } catch {
        // Weather is non-critical; continue seamlessly
      }
    }

    // 3. Events & Goal Scorers (Merged FotMob + ESPN)
    const events: MatchCenterEvent[] = [];
    const goalScorers: MatchGoalScorer[] = [];
    const fmEvents = Array.isArray(fm?.content?.matchFacts?.events?.events)
      ? fm.content.matchFacts.events.events
      : [];

    for (let i = 0; i < fmEvents.length; i++) {
      const ev = fmEvents[i];
      if (!ev || ev.type === "AddedTime") continue;
      const min = Number(ev.time ?? 0);
      const added = Number(ev.overloadTime ?? 0);
      const mLabel = formatMinuteLabel(min, added);
      const side: "home" | "away" | "neutral" = ev.isHome === true ? "home" : ev.isHome === false ? "away" : "neutral";
      const pName = ev.player?.name || ev.nameStr || "";

      if (ev.type === "Goal" || ev.isGoal) {
        const isPen = Boolean(ev.isPenalty || /pen/i.test(ev.goalDescription || ""));
        const isOg = Boolean(ev.ownGoal || ev.isOwnGoal);
        const assist = ev.assistInput || ev.assistStr || "";
        events.push({
          id: `fm-ev-${i}-${min}`,
          minute: min,
          minuteAdded: added,
          minuteLabel: mLabel,
          type: "goal",
          teamSide: side === "neutral" ? "home" : side,
          playerName: pName || "Goal",
          assistName: assist || undefined,
          text: `${pName}${isPen ? " (Pen)" : isOg ? " (OG)" : ""}${assist ? ` · Assist: ${assist}` : ""}`,
        });
        goalScorers.push({
          playerName: pName || "Goal",
          minute: min,
          minuteAdded: added,
          minuteLabel: mLabel,
          teamSide: side === "neutral" ? "home" : side,
          isPenalty: isPen,
          isOwnGoal: isOg,
        });
      } else if (ev.type === "Card") {
        const cardStr = String(ev.card || "").toLowerCase();
        const cardType = cardStr.includes("red") ? "red" : "yellow";
        events.push({
          id: `fm-ev-${i}-${min}`,
          minute: min,
          minuteAdded: added,
          minuteLabel: mLabel,
          type: cardType,
          teamSide: side,
          playerName: pName,
          text: `${pName} (${cardType === "red" ? "Red Card" : "Yellow Card"})`,
        });
      } else if (ev.type === "Substitution") {
        const swap = Array.isArray(ev.swap) ? ev.swap : [];
        const onName = swap[0]?.name || pName || "Sub In";
        const offName = swap[1]?.name || "";
        events.push({
          id: `fm-ev-${i}-${min}`,
          minute: min,
          minuteAdded: added,
          minuteLabel: mLabel,
          type: "sub",
          teamSide: side,
          playerName: onName,
          subOutName: offName || undefined,
          text: offName ? `${onName} replaces ${offName}` : onName,
        });
      }
    }

    // Fallback/supplement events from ESPN keyEvents if FotMob events empty
    if (events.length === 0 && Array.isArray(espn?.keyEvents)) {
      const homeTeamIdEspn = String(espnHome?.team?.id || "");
      for (let i = 0; i < espn.keyEvents.length; i++) {
        const ke = espn.keyEvents[i];
        const tType = String(ke.type?.type || ke.type?.text || "").toLowerCase();
        if (tType.includes("kickoff") || tType.includes("end") || tType.includes("halftime")) continue;
        const clockDisp = ke.clock?.displayValue || "";
        const min = parseInt(clockDisp, 10) || 0;
        const side: "home" | "away" | "neutral" = ke.team?.id
          ? String(ke.team.id) === homeTeamIdEspn
            ? "home"
            : "away"
          : "neutral";
        const pName = ke.participants?.[0]?.athlete?.displayName || ke.shortText || ke.text || "";
        const mappedType: MatchCenterEvent["type"] =
          ke.scoringPlay || tType.includes("goal")
            ? "goal"
            : tType.includes("red")
              ? "red"
              : tType.includes("yellow")
                ? "yellow"
                : tType.includes("sub")
                  ? "sub"
                  : "period";
        events.push({
          id: `espn-ev-${i}`,
          minute: min,
          minuteAdded: 0,
          minuteLabel: clockDisp || `${min}'`,
          type: mappedType,
          teamSide: side,
          playerName: pName,
          text: ke.shortText || ke.text || pName,
        });
        if (mappedType === "goal") {
          goalScorers.push({
            playerName: pName,
            minute: min,
            minuteAdded: 0,
            minuteLabel: clockDisp || `${min}'`,
            teamSide: side === "neutral" ? "home" : side,
          });
        }
      }
    }

    events.sort((a, b) => (a.minute !== b.minute ? a.minute - b.minute : a.minuteAdded - b.minuteAdded));
    goalScorers.sort((a, b) => (a.minute !== b.minute ? a.minute - b.minute : a.minuteAdded - b.minuteAdded));

    // 4. Match Statistics (ONLY for Live or Played matches; never fake stats on Scheduled!)
    const stats: MatchCenterStatRow[] = [];
    if (state !== "scheduled") {
      const fmPeriodsAll = fm?.content?.stats?.Periods?.All?.stats || [];
      const wantedKeys = new Set([
        "BallPossesion",
        "expected_goals",
        "total_shots",
        "ShotsOnTarget",
        "corners",
        "fouls",
        "big_chance",
        "accurate_passes",
        "keeper_saves",
        "tackles_succeeded",
        "Offsides",
      ]);

      const seenStatKeys = new Set<string>();
      for (const grp of fmPeriodsAll) {
        for (const st of grp?.stats || []) {
          if (!st?.stats || st.stats.length < 2) continue;
          const statKey = String(st.key || st.title || "").trim();
          if (!statKey || seenStatKeys.has(statKey)) continue;
          if (!wantedKeys.has(st.key) && stats.length >= 10) continue;
          const rawH = st.stats[0];
          const rawA = st.stats[1];
          if (rawH == null || rawA == null) continue;
          seenStatKeys.add(statKey);
          const hNum = Number(String(rawH).replace(/[^0-9.]/g, "")) || 0;
          const aNum = Number(String(rawA).replace(/[^0-9.]/g, "")) || 0;
          const sum = hNum + aNum;
          const homePct = sum > 0 ? Math.round((hNum / sum) * 100) : 50;
          const awayPct = sum > 0 ? 100 - homePct : 50;
          const isPoss = st.key === "BallPossesion";
          stats.push({
            key: statKey,
            label: st.title === "Ball possession" ? "Possession" : st.title,
            homeVal: isPoss ? `${hNum}%` : String(rawH),
            awayVal: isPoss ? `${aNum}%` : String(rawA),
            homeNum: hNum,
            awayNum: aNum,
            homePct,
            awayPct,
          });
        }
      }

      // Supplement from ESPN boxscore if FotMob stats weren't populated
      if (stats.length === 0 && Array.isArray(espn?.boxscore?.teams) && espn.boxscore.teams.length >= 2) {
        const tHome = espn.boxscore.teams.find((t: { homeAway?: string }) => t.homeAway === "home") || espn.boxscore.teams[0];
        const tAway = espn.boxscore.teams.find((t: { homeAway?: string }) => t.homeAway === "away") || espn.boxscore.teams[1];
        const awayMap = new Map<string, string>(
          (tAway?.statistics || []).map((s: { name: string; displayValue: string }) => [s.name, s.displayValue])
        );
        const espnWanted = new Set(["possessionPct", "totalShots", "shotsOnTarget", "wonCorners", "foulsCommitted", "offsides", "saves"]);
        for (const s of tHome?.statistics || []) {
          if (!espnWanted.has(s.name)) continue;
          const aDisp = awayMap.get(s.name);
          if (aDisp == null) continue;
          const hNum = Number(String(s.displayValue).replace(/[^0-9.]/g, "")) || 0;
          const aNum = Number(String(aDisp).replace(/[^0-9.]/g, "")) || 0;
          const sum = hNum + aNum;
          stats.push({
            key: s.name,
            label: s.label || s.name,
            homeVal: s.name === "possessionPct" ? `${s.displayValue}%` : String(s.displayValue),
            awayVal: s.name === "possessionPct" ? `${aDisp}%` : String(aDisp),
            homeNum: hNum,
            awayNum: aNum,
            homePct: sum > 0 ? Math.round((hNum / sum) * 100) : 50,
            awayPct: sum > 0 ? 100 - Math.round((hNum / sum) * 100) : 50,
          });
        }
      }
    }

    // 5. Commentary (Real ESPN Minute-by-Minute Play-by-Play)
    const commentary: MatchCenterCommentaryItem[] = [];
    const espnHomeTeamId = String(espnHome?.team?.id || "");
    if (Array.isArray(espn?.commentary)) {
      for (let i = 0; i < espn.commentary.length; i++) {
        const c = espn.commentary[i];
        if (!c?.text) continue;
        const playTeamId = c.play?.team?.id ? String(c.play.team.id) : "";
        const side: "home" | "away" | "neutral" = playTeamId
          ? playTeamId === espnHomeTeamId
            ? "home"
            : "away"
          : "neutral";
        commentary.push({
          id: `comm-${c.sequence ?? i}`,
          sequence: Number(c.sequence ?? i),
          minuteLabel: c.time?.displayValue || "",
          text: c.text,
          type: c.play?.type?.text || "Update",
          teamSide: side,
          period: Number(c.play?.period?.number ?? 1),
        });
      }
      commentary.sort((a, b) => b.sequence - a.sequence);
    }

    // 6. Lineups & Tactical Coordinates (22 players + Vertical Pitch + Captains + Ratings + Market Values)
    const motmId = String(fm?.content?.matchFacts?.playerOfTheMatch?.id || "");
    const formatMarketEur = (val?: number | null): string => {
      if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) return "";
      if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(2).replace(/\.00$/, "")}B €`;
      if (val >= 1_000_000) return `${Math.round(val / 1_000_000)}M €`;
      return `${Math.round(val / 1_000)}K €`;
    };

    const parseFotmobPlayer = (
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      p: any,
      side: "home" | "away"
    ): MatchCenterPlayerNode => {
      const hl = p.horizontalLayout || {};
      const vl = p.verticalLayout || {};
      const rawX = typeof hl.x === "number" ? hl.x : 0.25;
      const rawY = typeof hl.y === "number" ? hl.y : 0.5;
      // FotMob horizontalLayout.x is team-relative (0.10 = GK .. 0.87 = Striker for both teams)
      const depth01 = Math.max(0.05, Math.min(0.95, rawX));
      const normX = side === "home" ? 6 + depth01 * 42 : 94 - depth01 * 42;
      const normY = rawY * 100;

      // Vertical half-pitch coordinates (0.10 = GK at top -> 0.87 = Striker near bottom)
      const normVx = typeof vl.x === "number" ? vl.x * 100 : normY;
      const normVy = typeof vl.y === "number" ? vl.y * 100 : depth01 * 100;

      const evts = Array.isArray(p.performance?.events) ? p.performance.events : [];
      const subsArr = Array.isArray(p.performance?.substitutionEvents) ? p.performance.substitutionEvents : [];
      const firstSub = subsArr[0];
      const fullName = String(p.name || "Player");
      const parts = fullName.trim().split(/\s+/);
      const pid = String(p.id || fullName);
      return {
        id: pid,
        name: fullName,
        shortName: parts.length > 1 ? parts[parts.length - 1] : fullName,
        shirtNumber: String(p.shirtNumber || ""),
        position: String(p.positionId ?? ""),
        x: Math.max(4, Math.min(96, normX)),
        y: Math.max(8, Math.min(92, normY)),
        vx: Math.max(10, Math.min(90, normVx)),
        vy: Math.max(10, Math.min(87, normVy)),
        rating: typeof p.performance?.rating === "number" ? p.performance.rating.toFixed(1) : "",
        isCaptain: Boolean(p.isCaptain),
        isMotm: Boolean(p.performance?.playerOfTheMatch || (motmId && pid === motmId)),
        subMinute: typeof firstSub?.time === "number" ? firstSub.time : null,
        goals: evts.filter((e: { type?: string }) => e.type === "goal").length,
        assists: evts.filter((e: { type?: string }) => e.type === "assist").length,
        yellowCards: evts.filter((e: { type?: string }) => e.type === "yellowCard").length,
        redCard: evts.some((e: { type?: string }) => e.type === "redCard"),
        subbedOut: Boolean(subsArr.some((s: { type?: string }) => s.type === "subOut")),
        subbedIn: Boolean(subsArr.some((s: { type?: string }) => s.type === "subIn")),
        photoUrl: p.id ? `https://images.fotmob.com/image_resources/playerimages/${p.id}.png` : "",
      };
    };

    const fmLineup = fm?.content?.lineup;
    const homeFormation = fmLineup?.homeTeam?.formation || espn?.rosters?.[0]?.formation || "4-3-3";
    const awayFormation = fmLineup?.awayTeam?.formation || espn?.rosters?.[1]?.formation || "4-2-3-1";

    let homeStarters: MatchCenterPlayerNode[] = (fmLineup?.homeTeam?.starters || []).map((p: unknown) =>
      parseFotmobPlayer(p, "home")
    );
    let awayStarters: MatchCenterPlayerNode[] = (fmLineup?.awayTeam?.starters || []).map((p: unknown) =>
      parseFotmobPlayer(p, "away")
    );
    const homeSubs: MatchCenterPlayerNode[] = (fmLineup?.homeTeam?.subs || []).map((p: unknown) =>
      parseFotmobPlayer(p, "home")
    );
    const awaySubs: MatchCenterPlayerNode[] = (fmLineup?.awayTeam?.subs || []).map((p: unknown) =>
      parseFotmobPlayer(p, "away")
    );

    const parseUnavailable = (arr: unknown): MatchCenterUnavailablePlayer[] => {
      if (!Array.isArray(arr)) return [];
      return arr
        .map((u: { id?: string | number; name?: string; unavailability?: { type?: string; expectedReturn?: string } }) => ({
          id: String(u?.id || u?.name || ""),
          name: String(u?.name || "Player"),
          reason: String(u?.unavailability?.type || "Unavailable"),
          photoUrl: u?.id ? `https://images.fotmob.com/image_resources/playerimages/${u.id}.png` : "",
        }))
        .filter((u) => u.name);
    };
    const homeUnavailable = parseUnavailable(fmLineup?.homeTeam?.unavailable);
    const awayUnavailable = parseUnavailable(fmLineup?.awayTeam?.unavailable);

    // Fallback to ESPN rosters if FotMob lineups aren't published yet
    if (homeStarters.length === 0 && Array.isArray(espn?.rosters)) {
      const espnHomeRoster = espn.rosters.find((r: { homeAway?: string }) => r.homeAway === "home") || espn.rosters[0];
      const espnAwayRoster = espn.rosters.find((r: { homeAway?: string }) => r.homeAway === "away") || espn.rosters[1];
      const mapEspnRoster = (
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        rosterArr: any[],
        side: "home" | "away",
        formationStr: string
      ): MatchCenterPlayerNode[] => {
        const starters = (rosterArr || []).filter((r) => r.starter).slice(0, 11);
        const coords = buildFormationPositions(starters.length, side, formationStr);
        return starters.map((r, idx) => {
          const hx = coords[idx]?.x ?? (side === "home" ? 25 : 75);
          const hy = coords[idx]?.y ?? 50;
          const vyApprox = side === "home" ? ((hx - 5) / 44) * 76 + 10 : ((95 - hx) / 44) * 76 + 10;
          return {
            id: String(r.athlete?.id || idx),
            name: r.athlete?.displayName || r.athlete?.fullName || `Player ${idx + 1}`,
            shortName: r.athlete?.lastName || r.athlete?.shortName || `P${idx + 1}`,
            shirtNumber: String(r.jersey || idx + 1),
            position: r.position?.abbreviation || "",
            x: hx,
            y: hy,
            vx: Math.max(10, Math.min(90, hy)),
            vy: Math.max(10, Math.min(87, vyApprox)),
            rating: "",
            isCaptain: false,
            isMotm: false,
            subMinute: null,
            goals: 0,
            assists: 0,
            yellowCards: 0,
            redCard: false,
            subbedOut: false,
            subbedIn: false,
            photoUrl: "",
          };
        });
      };
      if (espnHomeRoster?.roster) homeStarters = mapEspnRoster(espnHomeRoster.roster, "home", homeFormation);
      if (espnAwayRoster?.roster) awayStarters = mapEspnRoster(espnAwayRoster.roster, "away", awayFormation);
    }

    // 7. Odds (ESPN odds + pickcenter)
    let odds: MatchCenterOdds | null = null;
    const espnOddsObj = Array.isArray(espn?.odds) && espn.odds.length > 0 ? espn.odds[0] : Array.isArray(espn?.pickcenter) ? espn.pickcenter[0] : null;
    if (espnOddsObj) {
      const formatMl = (ml?: number | string) => {
        if (ml == null || ml === "") return "—";
        const n = Number(ml);
        if (Number.isNaN(n)) return String(ml);
        return n > 0 ? `+${n}` : String(n);
      };
      const probFromMl = (ml?: number | string): number | null => {
        const n = Number(ml);
        if (Number.isNaN(n) || n === 0) return null;
        return n < 0 ? Math.round((-n / (-n + 100)) * 100) : Math.round((100 / (n + 100)) * 100);
      };
      const hProb = probFromMl(espnOddsObj.homeTeamOdds?.moneyLine);
      const aProb = probFromMl(espnOddsObj.awayTeamOdds?.moneyLine);
      const dProb = probFromMl(espnOddsObj.drawOdds?.moneyLine);
      odds = {
        provider: espnOddsObj.provider?.name || "ESPN Bet",
        details: espnOddsObj.details || "",
        homeMoneyline: formatMl(espnOddsObj.homeTeamOdds?.moneyLine),
        drawMoneyline: formatMl(espnOddsObj.drawOdds?.moneyLine),
        awayMoneyline: formatMl(espnOddsObj.awayTeamOdds?.moneyLine),
        homeWinProb: hProb,
        drawWinProb: dProb,
        awayWinProb: aProb,
        overUnder: espnOddsObj.overUnder != null ? String(espnOddsObj.overUnder) : "2.5",
        overOdds: formatMl(espnOddsObj.overOdds),
        underOdds: formatMl(espnOddsObj.underOdds),
        spread: espnOddsObj.spread != null ? String(espnOddsObj.spread) : "—",
      };
    }

    // 8. Pre-Match H2H & Insights
    const h2hSummaryRaw = fm?.content?.h2h?.summary;
    const h2hSummary: [number, number, number] =
      Array.isArray(h2hSummaryRaw) && h2hSummaryRaw.length >= 3
        ? [Number(h2hSummaryRaw[0]) || 0, Number(h2hSummaryRaw[1]) || 0, Number(h2hSummaryRaw[2]) || 0]
        : [0, 0, 0];

    const h2hMatches = (fm?.content?.h2h?.matches || []).slice(0, 6).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (m: any) => ({
        date: m.time?.utcTime ? formatDateHeading(m.time.utcTime) : "",
        league: m.league?.name || "",
        homeName: m.home?.name || "",
        awayName: m.away?.name || "",
        homeScore: Number(m.home?.score ?? 0),
        awayScore: Number(m.away?.score ?? 0),
      })
    );

    const insights: string[] = (fm?.content?.matchFacts?.insights || [])
      .map((ins: { text?: string }) => ins?.text || "")
      .filter(Boolean)
      .slice(0, 6);

    const teamFormRaw = fm?.content?.matchFacts?.teamForm || [];
    const extractForm = (idx: number, fallbackClubForm: string[] = []) => {
      const arr = Array.isArray(teamFormRaw[idx]) ? teamFormRaw[idx] : [];
      const mapped = arr.slice(0, 5).map((item: { resultString?: string }) => String(item?.resultString || "").toUpperCase()).filter(Boolean);
      return mapped.length > 0 ? mapped : fallbackClubForm;
    };

    // 9. Live Graphics Telemetry (Real Shots, Momentum, Attacking Zones, Active Phase)
    const homeExtStr = String(fmHomeTeam?.id || homeClubMeta?.externalId || "");
    const rawShots = Array.isArray(fm?.content?.shotmap?.shots) ? fm.content.shotmap.shots : [];
    const shots: MatchCenterShot[] = rawShots.slice(-24).map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (s: any, idx: number) => {
        const isHomeShot = homeExtStr ? String(s.teamId) === homeExtStr : idx % 2 === 0;
        const normX = typeof s.x === "number" ? Math.max(0, Math.min(100, (s.x / 105) * 100)) : 80;
        const normY = typeof s.y === "number" ? Math.max(0, Math.min(100, (s.y / 68) * 100)) : 50;
        return {
          id: String(s.id || idx),
          minute: Number(s.min ?? 0),
          minuteLabel: formatMinuteLabel(Number(s.min ?? 0), Number(s.minAdded ?? 0)),
          playerName: s.playerName || "Player",
          teamSide: isHomeShot ? "home" : "away",
          x: isHomeShot ? normX : 100 - normX,
          y: normY,
          isGoal: s.eventType === "Goal",
          isOnTarget: Boolean(s.isOnTarget || s.eventType === "Goal"),
          expectedGoals: typeof s.expectedGoals === "number" ? s.expectedGoals : 0,
          eventType: s.eventType || "Shot",
        };
      }
    );

    const momentumSeries: Array<{ minute: number; value: number }> = (fm?.content?.momentum?.main?.data || [])
      .map((pt: { minute?: number; value?: number }) => ({
        minute: Number(pt.minute ?? 0),
        value: Number(pt.value ?? 0),
      }));

    const az = fm?.content?.attackingZones || {};
    const homeAttackPct = {
      left: Number(az?.home?.total?.left ?? 34),
      center: Number(az?.home?.total?.center ?? 33),
      right: Number(az?.home?.total?.right ?? 33),
    };
    const awayAttackPct = {
      left: Number(az?.away?.total?.left ?? 34),
      center: Number(az?.away?.total?.center ?? 33),
      right: Number(az?.away?.total?.right ?? 33),
    };

    // Determine live possession, attacking zone, phase, and ball coordinate from live ESPN commentary + FotMob momentum/shots
    const latestComm = commentary[0];
    const latestShot = shots[shots.length - 1];
    const latestMom = momentumSeries[momentumSeries.length - 1];
    const latestEvent = events[events.length - 1];

    let possessionSide: "home" | "away" | "contested" = "contested";
    if (latestComm && latestComm.teamSide !== "neutral") {
      possessionSide = latestComm.teamSide;
    } else if (latestMom && Math.abs(latestMom.value) >= 8) {
      possessionSide = latestMom.value > 0 ? "home" : "away";
    } else if (latestShot) {
      possessionSide = latestShot.teamSide;
    }

    let phase: MatchCenterLiveGraphics["phase"] =
      state === "finished" ? "fulltime" : state === "scheduled" ? "kickoff" : "buildup";
    const commTxt = String(latestComm?.text || "").toLowerCase();
    if (state === "live") {
      if (liveClockRaw.toUpperCase() === "HT") phase = "halftime";
      else if (/goal!/.test(commTxt) || (latestEvent?.type === "goal" && Math.abs(latestEvent.minute - parsedMinute) <= 2)) phase = "goal";
      else if (/corner/.test(commTxt)) phase = "corner";
      else if (/free kick|foul/.test(commTxt)) phase = "freekick";
      else if (/attempt|shot|saved|header|hits the|bar|post/.test(commTxt)) phase = "shot";
      else if (latestMom && Math.abs(latestMom.value) > 25) phase = "attack";
      else phase = "buildup";
    }

    const attackZone: "left" | "center" | "right" =
      /left wing|left side|left flank/.test(commTxt)
        ? "left"
        : /right wing|right side|right flank/.test(commTxt)
          ? "right"
          : latestShot
            ? latestShot.y < 36
              ? "left"
              : latestShot.y > 64
                ? "right"
                : "center"
            : "center";

    let ballTarget = { x: 50, y: 50 };
    if (phase === "goal" || phase === "shot") {
      ballTarget = latestShot
        ? { x: latestShot.x, y: latestShot.y }
        : { x: possessionSide === "home" ? 88 : 12, y: 50 };
    } else if (phase === "corner") {
      ballTarget = { x: possessionSide === "home" ? 95 : 5, y: attackZone === "left" ? 10 : 90 };
    } else if (phase === "attack") {
      ballTarget = {
        x: possessionSide === "home" ? 76 : 24,
        y: attackZone === "left" ? 24 : attackZone === "right" ? 76 : 50,
      };
    } else if (possessionSide !== "contested") {
      ballTarget = {
        x: possessionSide === "home" ? 60 : 40,
        y: attackZone === "left" ? 30 : attackZone === "right" ? 70 : 50,
      };
    }

    const payload: MatchCenterPayload = {
      matchId: cacheKey,
      fotmobId: resolved.fotmobId,
      espnId: resolved.espnId,
      sourcesUsed,
      fetchedAt: new Date().toISOString(),
      state,
      statusBadge,
      clockDisplay,
      minute: parsedMinute,
      utcTime,
      dateFormatted: formatDateHeading(utcTime),
      kickoffFormatted: formatKickoffClock(utcTime),
      competition: tournament?.leagueName || params.leagueName || "Competition",
      roundLabel,
      leagueLogo: params.leagueLogo || "",
      venue,
      weather,
      referee,
      home: {
        id: homeClubMeta?.id || String(fmHomeTeam?.id || ""),
        externalId: String(fmHomeTeam?.id || ""),
        name: homeName,
        shortName: fmHomeTeam?.shortName || espnHome?.team?.shortDisplayName || homeName,
        logo: homeLogo,
        score: homeScore,
        color: homeColor,
        formation: homeFormation,
        form: extractForm(0, homeClubMeta?.last5 || []),
      },
      away: {
        id: awayClubMeta?.id || String(fmAwayTeam?.id || ""),
        externalId: String(fmAwayTeam?.id || ""),
        name: awayName,
        shortName: fmAwayTeam?.shortName || espnAway?.team?.shortDisplayName || awayName,
        logo: awayLogo,
        score: awayScore,
        color: awayColor,
        formation: awayFormation,
        form: extractForm(1, awayClubMeta?.last5 || []),
      },
      goalScorers,
      events,
      stats,
      commentary,
      lineups: {
        homeFormation,
        awayFormation,
        homeCoach: fmLineup?.homeTeam?.coach?.name || "",
        awayCoach: fmLineup?.awayTeam?.coach?.name || "",
        homeCoachPhoto: fmLineup?.homeTeam?.coach?.id
          ? `https://images.fotmob.com/image_resources/playerimages/${fmLineup.homeTeam.coach.id}.png`
          : "",
        awayCoachPhoto: fmLineup?.awayTeam?.coach?.id
          ? `https://images.fotmob.com/image_resources/playerimages/${fmLineup.awayTeam.coach.id}.png`
          : "",
        homeRating: typeof fmLineup?.homeTeam?.rating === "number" ? fmLineup.homeTeam.rating.toFixed(1) : "",
        awayRating: typeof fmLineup?.awayTeam?.rating === "number" ? fmLineup.awayTeam.rating.toFixed(1) : "",
        homeAvgAge:
          typeof fmLineup?.homeTeam?.averageStarterAge === "number"
            ? Number(fmLineup.homeTeam.averageStarterAge.toFixed(1))
            : null,
        awayAvgAge:
          typeof fmLineup?.awayTeam?.averageStarterAge === "number"
            ? Number(fmLineup.awayTeam.averageStarterAge.toFixed(1))
            : null,
        homeMarketValue: formatMarketEur(
          fmLineup?.homeTeam?.totalStarterMarketValue || homeClubMeta?.totalMarketValue
        ),
        awayMarketValue: formatMarketEur(
          fmLineup?.awayTeam?.totalStarterMarketValue || awayClubMeta?.totalMarketValue
        ),
        homeStarters,
        awayStarters,
        homeSubs,
        awaySubs,
        homeUnavailable,
        awayUnavailable,
      },
      odds,
      h2h: {
        summary: h2hSummary,
        matches: h2hMatches,
      },
      insights,
      liveGraphics: {
        possessionSide,
        attackZone,
        phase,
        ballTarget,
        activePlayerName: latestShot?.playerName || latestEvent?.playerName || "",
        lastPlayText: latestComm?.text || latestEvent?.text || (state === "live" ? "Play in progress" : ""),
        homeAttackPct,
        awayAttackPct,
        momentumSeries,
        shots,
      },
    };

    this.cache.set(cacheKey, { payload, cachedAt: Date.now() });
    this.scheduleSave();
    return payload;
  }
}

export const matchCenterAgent = new MatchCenterAgent();
