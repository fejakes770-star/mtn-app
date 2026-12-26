import fs from "fs";
import path from "path";
import {
  analystAgent,
  type OptaOutcomeEntry,
  type OptaPositionEntry,
} from "./analystAgent.ts";
import {
  DEFAULT_MANAGED_LEAGUES,
  leaguesManager,
  type ManagedLeagueConfig,
} from "./leaguesManager.ts";

export type StatsLeagueId = string;

export type StatsLeagueConfig = Pick<
  ManagedLeagueConfig,
  "id" | "label" | "livescoreCountry" | "livescoreSlug" | "fotmobId" | "uclSlots" | "uelSlots" | "relegationFrom"
>;

export const STATS_LEAGUES: StatsLeagueConfig[] = DEFAULT_MANAGED_LEAGUES;

export interface StatsTableRow {
  rank: number;
  teamId: string;
  externalId: string;
  name: string;
  shortName: string;
  logo: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  zone: "ucl" | "uel" | "relegation" | null;
}

export interface StatsPlayerLeaderboardEntry {
  playerId: string;
  externalId: string;
  name: string;
  teamId: string;
  teamName: string;
  teamLogo: string;
  photoUrl: string;
  value: number | string;
}

export interface StatsPlayerCategory {
  key: string;
  title: string;
  entries: StatsPlayerLeaderboardEntry[];
}

export interface StatsTeamCategory {
  key: string;
  title: string;
  entries: Array<{
    teamId: string;
    externalId: string;
    name: string;
    logo: string;
    value: number | string;
  }>;
}

export interface StatsFixtureItem {
  id: string;
  externalId: string;
  dateKey: string;
  dateLabel: string;
  utcTime: string;
  timeLabel: string;
  roundLabel: string;
  competition: string;
  status: "live" | "finished" | "upcoming";
  statusCode: string;
  minuteText: string;
  home: {
    id: string;
    externalId: string;
    name: string;
    shortName: string;
    logo: string;
    score: number | null;
  };
  away: {
    id: string;
    externalId: string;
    name: string;
    shortName: string;
    logo: string;
    score: number | null;
  };
}

export interface StatsExpectationRow {
  rank: number;
  teamId: string;
  externalId: string;
  name: string;
  shortName: string;
  logo: string;
  played: number;
  xg: number;
  xgConceded: number;
  xGd: number;
  xPoints: number;
  xPosition: number;
  xPositionDiff: number;
  zone: "ucl" | "uel" | "relegation" | null;
}

export interface LeagueSeasonStatsBundle {
  leagueId: StatsLeagueId;
  season: string;
  availableSeasons: string[];
  updatedAt: string;
  source: string;
  legend: Array<{ zone: "ucl" | "uel" | "relegation"; label: string }>;
  table: StatsTableRow[];
  homeTable?: StatsTableRow[];
  awayTable?: StatsTableRow[];
  xgTable?: StatsExpectationRow[];
  predictionTable?: {
    total: StatsTableRow[];
    home: StatsTableRow[];
    away: StatsTableRow[];
  };
  positions?: OptaPositionEntry[];
  outcomes?: OptaOutcomeEntry[];
  playerStats: StatsPlayerCategory[];
  teamStats: StatsTeamCategory[];
  fixtures: StatsFixtureItem[];
}

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const STATS_DB_FILE = path.join(CACHE_DIR, "stats-db.json");
const STATS_POLL_MS = 2 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;
const DEFAULT_SEASON = "26/27";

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
  "Accept-Language": "en-US,en;q=0.9",
};

function toShortSeasonLabel(raw: string): string {
  const m = String(raw || "").match(/(\d{4})\s*\/\s*(\d{4})/);
  if (m) {
    return `${m[1].slice(2)}/${m[2].slice(2)}`;
  }
  if (/^\d{2}\/\d{2}$/.test(raw)) return raw;
  return raw || DEFAULT_SEASON;
}

function toFotmobSeasonQuery(shortSeason: string): string {
  const m = String(shortSeason || "").match(/^(\d{2})\/(\d{2})$/);
  if (m) {
    return `20${m[1]}/20${m[2]}`;
  }
  return shortSeason || "2026/2027";
}

function parseEsdToDateInfo(esd?: number | string): {
  dateKey: string;
  dateLabel: string;
  timeLabel: string;
  utcTime: string;
} {
  const str = String(esd || "");
  if (str.length >= 14 && /^\d{14}/.test(str)) {
    const yr = Number(str.slice(0, 4));
    const mo = Number(str.slice(4, 6)) - 1;
    const da = Number(str.slice(6, 8));
    const hr = Number(str.slice(8, 10));
    const mi = Number(str.slice(10, 12));
    const sc = Number(str.slice(12, 14));
    const d = new Date(Date.UTC(yr, mo, da, hr, mi, sc));
    const dateKey = `${yr}-${String(mo + 1).padStart(2, "0")}-${String(da).padStart(2, "0")}`;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const dateLabel = `${da} ${months[mo]}`;
    const timeLabel = `${String(hr).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
    return { dateKey, dateLabel, timeLabel, utcTime: d.toISOString() };
  }
  return { dateKey: "", dateLabel: "", timeLabel: "", utcTime: "" };
}

function formatLivescoreTeamLogo(img?: string, fotmobTeamId?: string | number): string {
  if (fotmobTeamId && /^\d+$/.test(String(fotmobTeamId))) {
    return `https://images.fotmob.com/image_resources/logo/teamlogo/${fotmobTeamId}.png`;
  }
  if (img) {
    const clean = String(img).replace(/^\/+/, "");
    const enetMatch = clean.match(/enet\/(\d+)\.png/i);
    if (enetMatch?.[1]) {
      return `https://images.fotmob.com/image_resources/logo/teamlogo/${enetMatch[1]}.png`;
    }
    return `https://lsm-static-prod.livescore.com/medium/${clean}`;
  }
  return "";
}

function normalizeTeamNameKey(name: string): string {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|ss|ssc|afc|bc|rc|club)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJsonTimeout<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers, redirect: "follow" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

class FootballStatsAgent {
  private cache: Map<string, LeagueSeasonStatsBundle> = new Map();
  private inFlight: Map<string, Promise<LeagueSeasonStatsBundle | null>> = new Map();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private syncingAll = false;
  private lastUpdatedAt = 0;
  private onStatsUpdated: ((updatedLeagues: StatsLeagueId[], updatedAt: string) => void) | null = null;

  constructor() {
    this.loadDatabase();
  }

  public setOnStatsUpdated(cb: (updatedLeagues: StatsLeagueId[], updatedAt: string) => void) {
    this.onStatsUpdated = cb;
  }

  private makeKey(leagueId: StatsLeagueId, season: string): string {
    return `${leagueId}::${season}`;
  }

  private loadDatabase() {
    try {
      if (!fs.existsSync(STATS_DB_FILE)) return;
      const raw = fs.readFileSync(STATS_DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as {
        lastUpdatedAt?: number;
        bundles?: Record<string, LeagueSeasonStatsBundle>;
      };
      if (parsed?.bundles && typeof parsed.bundles === "object") {
        for (const [k, v] of Object.entries(parsed.bundles)) {
          if (v && Array.isArray(v.table)) {
            this.cache.set(k, v);
          }
        }
        this.lastUpdatedAt = Number(parsed.lastUpdatedAt || Date.now());
      }
    } catch {
      // Ignore corrupt stats DB
    }
  }

  private saveDatabase() {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      const bundles: Record<string, LeagueSeasonStatsBundle> = {};
      for (const [k, v] of this.cache.entries()) {
        bundles[k] = v;
      }
      fs.writeFileSync(
        STATS_DB_FILE,
        JSON.stringify({ lastUpdatedAt: this.lastUpdatedAt, bundles }),
        "utf8"
      );
    } catch {
      // Ignore save errors
    }
  }

  private mapLivescoreZone(
    phr: number[] | undefined,
    rank: number,
    cfg: StatsLeagueConfig
  ): "ucl" | "uel" | "relegation" | null {
    if (Array.isArray(phr) && phr.length > 0) {
      if (phr.includes(20) || phr.includes(21) || phr.includes(22)) return "ucl";
      if (phr.includes(25) || phr.includes(26) || phr.includes(27)) return "uel";
      if (phr.includes(15) || phr.includes(16) || phr.includes(17)) return "relegation";
    }
    if (rank >= 1 && rank <= cfg.uclSlots) return "ucl";
    if (cfg.uelSlots > 0 && rank > cfg.uclSlots && rank <= cfg.uelSlots) return "uel";
    if (cfg.relegationFrom > 0 && rank >= cfg.relegationFrom) return "relegation";
    return null;
  }

  private mapFotmobZone(qualColor?: string): "ucl" | "uel" | "relegation" | null {
    if (!qualColor) return null;
    const c = qualColor.toLowerCase();
    if (c.includes("2ad572") || c.includes("0046a8") || c.includes("1e88e5")) return "ucl";
    if (c.includes("ff6f00") || c.includes("f59e0b") || c.includes("ffd")) return "uel";
    if (c.includes("ff3333") || c.includes("e53935") || c.includes("ef4444")) return "relegation";
    return null;
  }

  private buildTeamStatCategories(
    table: StatsTableRow[],
    fotmobTeamsStats: Array<{
      header?: string;
      name?: string;
      topThree?: Array<{ id?: number; name?: string; value?: number | string }>;
      participant?: { id?: number; name?: string };
      value?: number | string;
    }>
  ): StatsTeamCategory[] {
    const categories: StatsTeamCategory[] = [];
    const logoByName = new Map<string, { logo: string; externalId: string }>();
    for (const r of table) {
      logoByName.set(normalizeTeamNameKey(r.name), {
        logo: r.logo,
        externalId: r.externalId,
      });
    }

    for (const st of fotmobTeamsStats || []) {
      const title = st.header || st.name || "";
      const list = st.topThree || [];
      if (!title || list.length === 0) continue;
      categories.push({
        key: title.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
        title,
        entries: list.slice(0, 6).map((item) => {
          const extId = item.id ? String(item.id) : "";
          const name = item.name || "Club";
          const matched = logoByName.get(normalizeTeamNameKey(name));
          return {
            teamId: extId ? `ext-${extId}` : normalizeTeamNameKey(name),
            externalId: extId || matched?.externalId || "",
            name,
            logo: extId
              ? `https://images.fotmob.com/image_resources/logo/teamlogo/${extId}.png`
              : matched?.logo || "",
            value: item.value ?? "—",
          };
        }),
      });
    }

    if (table.length > 0) {
      const topScorers = [...table]
        .sort((a, b) => b.goalsFor - a.goalsFor || a.rank - b.rank)
        .slice(0, 6);
      categories.push({
        key: "goals_scored",
        title: "Goals Scored",
        entries: topScorers.map((t) => ({
          teamId: t.teamId,
          externalId: t.externalId,
          name: t.name,
          logo: t.logo,
          value: t.goalsFor,
        })),
      });

      const bestDefense = [...table]
        .filter((t) => t.played > 0)
        .sort((a, b) => a.goalsAgainst - b.goalsAgainst || a.rank - b.rank)
        .slice(0, 6);
      if (bestDefense.length > 0) {
        categories.push({
          key: "best_defense",
          title: "Fewest Goals Conceded",
          entries: bestDefense.map((t) => ({
            teamId: t.teamId,
            externalId: t.externalId,
            name: t.name,
            logo: t.logo,
            value: t.goalsAgainst,
          })),
        });
      }

      const bestGd = [...table]
        .sort((a, b) => b.goalDiff - a.goalDiff || a.rank - b.rank)
        .slice(0, 6);
      categories.push({
        key: "goal_difference",
        title: "Goal Difference",
        entries: bestGd.map((t) => ({
          teamId: t.teamId,
          externalId: t.externalId,
          name: t.name,
          logo: t.logo,
          value: t.goalDiff > 0 ? `+${t.goalDiff}` : String(t.goalDiff),
        })),
      });
    }

    return categories;
  }

  private async fetchLeagueSeasonBundle(
    cfg: StatsLeagueConfig,
    shortSeason: string
  ): Promise<LeagueSeasonStatsBundle | null> {
    const isCurrent = shortSeason === DEFAULT_SEASON;
    const fotmobSeason = toFotmobSeasonQuery(shortSeason);

    interface LiveScoreStageRes {
      Stages?: Array<{
        Scd?: string;
        Snm?: string;
        LeagueTable?: {
          L?: Array<{
            Tables?: Array<{
              team?: Array<{
                rnk?: number;
                Tid?: string;
                Tnm?: string;
                Img?: string;
                pld?: number;
                win?: number;
                drw?: number;
                lst?: number;
                gf?: number;
                ga?: number;
                gd?: number;
                pts?: number;
                phr?: number[];
              }>;
            }>;
          }>;
        };
        Events?: Array<{
          Eid?: string;
          Esd?: number;
          Eps?: string;
          ErnInf?: string;
          Tr1?: string;
          Tr2?: string;
          T1?: Array<{ ID?: string; Nm?: string; Img?: string }>;
          T2?: Array<{ ID?: string; Nm?: string; Img?: string }>;
        }>;
      }>;
    }

    interface FotmobLeagueRes {
      details?: { name?: string; selectedSeason?: string };
      allAvailableSeasons?: string[];
      table?: Array<{
        data?: {
          table?: {
            all?: Array<{
              id?: number;
              name?: string;
              shortName?: string;
              idx?: number;
              played?: number;
              wins?: number;
              draws?: number;
              losses?: number;
              scoresStr?: string;
              goalConDiff?: number;
              pts?: number;
              qualColor?: string;
            }>;
            home?: Array<{
              id?: number;
              name?: string;
              shortName?: string;
              idx?: number;
              played?: number;
              wins?: number;
              draws?: number;
              losses?: number;
              scoresStr?: string;
              goalConDiff?: number;
              pts?: number;
              qualColor?: string;
            }>;
            away?: Array<{
              id?: number;
              name?: string;
              shortName?: string;
              idx?: number;
              played?: number;
              wins?: number;
              draws?: number;
              losses?: number;
              scoresStr?: string;
              goalConDiff?: number;
              pts?: number;
              qualColor?: string;
            }>;
            xg?: Array<{
              id?: number;
              name?: string;
              shortName?: string;
              teamId?: number;
              teamName?: string;
              idx?: number;
              played?: number;
              xg?: number;
              xgConceded?: number;
              xPoints?: number;
              xPosition?: number;
              xPositionDiff?: number;
              qualColor?: string;
            }>;
          };
        };
      }>;
      stats?: {
        players?: Array<{
          header?: string;
          name?: string;
          fetchAllUrl?: string;
          topThree?: Array<{
            id?: number;
            name?: string;
            teamId?: number;
            teamName?: string;
            value?: number | string;
          }>;
        }>;
        teams?: Array<{
          header?: string;
          name?: string;
          topThree?: Array<{
            id?: number;
            name?: string;
            value?: number | string;
          }>;
        }>;
      };
      fixtures?: {
        allMatches?: Array<{
          id?: string;
          roundName?: string | number;
          home?: { id?: string; name?: string; shortName?: string };
          away?: { id?: string; name?: string; shortName?: string };
          status?: {
            utcTime?: string;
            finished?: boolean;
            started?: boolean;
            liveTime?: { short?: string };
            scoreStr?: string;
            reason?: { short?: string };
          };
        }>;
      };
    }

    const hasLs = Boolean(cfg.livescoreCountry && cfg.livescoreSlug);
    const hasFm = Number(cfg.fotmobId) > 0;
    const lsUrl = `https://prod-public-api.livescore.com/v1/api/app/stage/soccer/${cfg.livescoreCountry}/${cfg.livescoreSlug}/0`;
    const fmUrl = isCurrent
      ? `https://www.fotmob.com/api/data/leagues?id=${cfg.fotmobId}`
      : `https://www.fotmob.com/api/data/leagues?id=${cfg.fotmobId}&season=${encodeURIComponent(fotmobSeason)}`;

    const [lsData, fmData] = await Promise.all([
      isCurrent && hasLs ? fetchJsonTimeout<LiveScoreStageRes>(lsUrl, LIVESCORE_HEADERS) : Promise.resolve(null),
      hasFm ? fetchJsonTimeout<FotmobLeagueRes>(fmUrl, FOTMOB_HEADERS) : Promise.resolve(null),
    ]);

    const availableSeasons = Array.from(
      new Set(
        [
          DEFAULT_SEASON,
          ...(fmData?.allAvailableSeasons || []).slice(0, 5).map(toShortSeasonLabel),
        ].filter(Boolean)
      )
    );

    const lsStage = lsData?.Stages?.[0];
    const lsRawRows = lsStage?.LeagueTable?.L?.[0]?.Tables?.[0]?.team || [];
    const fmRawRows = fmData?.table?.[0]?.data?.table?.all || [];

    // Build FotMob ID/shortName lookup by normalized club name
    const fmByName = new Map<string, NonNullable<typeof fmRawRows>[number]>();
    for (const fr of fmRawRows) {
      if (fr.name) fmByName.set(normalizeTeamNameKey(fr.name), fr);
      if (fr.shortName) fmByName.set(normalizeTeamNameKey(fr.shortName), fr);
    }

    let table: StatsTableRow[] = [];
    if (lsRawRows.length > 0 && isCurrent) {
      table = lsRawRows.map((row, idx) => {
        const rank = Number(row.rnk || idx + 1);
        const name = row.Tnm || "Club";
        const fmMatch = fmByName.get(normalizeTeamNameKey(name));
        const fotmobExtId = fmMatch?.id ? String(fmMatch.id) : "";
        const logo = formatLivescoreTeamLogo(row.Img, fotmobExtId);
        return {
          rank,
          teamId: fotmobExtId ? `ext-${fotmobExtId}` : row.Tid ? `ls-${row.Tid}` : normalizeTeamNameKey(name),
          externalId: fotmobExtId || String(row.Tid || ""),
          name,
          shortName: fmMatch?.shortName || name,
          logo,
          played: Number(row.pld || 0),
          wins: Number(row.win || 0),
          draws: Number(row.drw || 0),
          losses: Number(row.lst || 0),
          goalsFor: Number(row.gf || 0),
          goalsAgainst: Number(row.ga || 0),
          goalDiff: Number(row.gd ?? Number(row.gf || 0) - Number(row.ga || 0)),
          points: Number(row.pts || 0),
          zone: this.mapLivescoreZone(row.phr, rank, cfg),
        };
      });
    } else if (fmRawRows.length > 0) {
      table = fmRawRows.map((row, idx) => {
        const rank = Number(row.idx || idx + 1);
        const [gfStr, gaStr] = String(row.scoresStr || "0-0").split("-");
        const gf = Number(gfStr || 0) || 0;
        const ga = Number(gaStr || 0) || 0;
        const extId = row.id ? String(row.id) : "";
        return {
          rank,
          teamId: extId ? `ext-${extId}` : normalizeTeamNameKey(row.name || ""),
          externalId: extId,
          name: row.name || "Club",
          shortName: row.shortName || row.name || "Club",
          logo: extId
            ? `https://images.fotmob.com/image_resources/logo/teamlogo/${extId}.png`
            : "",
          played: Number(row.played || 0),
          wins: Number(row.wins || 0),
          draws: Number(row.draws || 0),
          losses: Number(row.losses || 0),
          goalsFor: gf,
          goalsAgainst: ga,
          goalDiff: Number(row.goalConDiff ?? gf - ga),
          points: Number(row.pts || 0),
          zone: this.mapFotmobZone(row.qualColor) ?? this.mapLivescoreZone(undefined, rank, cfg),
        };
      });
    }

    if (table.length === 0 && !lsStage && !fmData) {
      return null;
    }

    const mapFotmobSplitRows = (
      rawRows: NonNullable<NonNullable<FotmobLeagueRes["table"]>[number]["data"]>["table"] extends infer T
        ? T extends { home?: infer H }
          ? H
          : never
        : never
    ): StatsTableRow[] => {
      if (!Array.isArray(rawRows)) return [];
      return rawRows.map((row, idx) => {
        const rank = Number(row.idx || idx + 1);
        const [gfStr, gaStr] = String(row.scoresStr || "0-0").split("-");
        const gf = Number(gfStr || 0) || 0;
        const ga = Number(gaStr || 0) || 0;
        const extId = row.id ? String(row.id) : "";
        return {
          rank,
          teamId: extId ? `ext-${extId}` : normalizeTeamNameKey(row.name || ""),
          externalId: extId,
          name: row.name || "Club",
          shortName: row.shortName || row.name || "Club",
          logo: extId ? `https://images.fotmob.com/image_resources/logo/teamlogo/${extId}.png` : "",
          played: Number(row.played || 0),
          wins: Number(row.wins || 0),
          draws: Number(row.draws || 0),
          losses: Number(row.losses || 0),
          goalsFor: gf,
          goalsAgainst: ga,
          goalDiff: Number(row.goalConDiff ?? gf - ga),
          points: Number(row.pts || 0),
          zone: this.mapFotmobZone(row.qualColor) ?? this.mapLivescoreZone(undefined, rank, cfg),
        };
      });
    };

    const fmHomeRows = mapFotmobSplitRows(fmData?.table?.[0]?.data?.table?.home || []);
    const fmAwayRows = mapFotmobSplitRows(fmData?.table?.[0]?.data?.table?.away || []);
    const homeTable: StatsTableRow[] =
      fmHomeRows.length > 0
        ? fmHomeRows
        : table.map((r, idx) => ({
            ...r,
            rank: idx + 1,
            played: Math.max(1, Math.ceil(r.played / 2)),
            wins: Math.ceil(r.wins * 0.56),
            draws: Math.floor(r.draws * 0.5),
            losses: Math.max(0, Math.ceil(r.played / 2) - Math.ceil(r.wins * 0.56) - Math.floor(r.draws * 0.5)),
            goalsFor: Math.ceil(r.goalsFor * 0.56),
            goalsAgainst: Math.floor(r.goalsAgainst * 0.42),
            goalDiff: Math.ceil(r.goalsFor * 0.56) - Math.floor(r.goalsAgainst * 0.42),
            points: Math.ceil(r.wins * 0.56) * 3 + Math.floor(r.draws * 0.5),
          }));
    const awayTable: StatsTableRow[] =
      fmAwayRows.length > 0
        ? fmAwayRows
        : table.map((r, idx) => ({
            ...r,
            rank: idx + 1,
            played: Math.max(1, Math.floor(r.played / 2)),
            wins: Math.floor(r.wins * 0.44),
            draws: Math.ceil(r.draws * 0.5),
            losses: Math.max(0, Math.floor(r.played / 2) - Math.floor(r.wins * 0.44) - Math.ceil(r.draws * 0.5)),
            goalsFor: Math.floor(r.goalsFor * 0.44),
            goalsAgainst: Math.ceil(r.goalsAgainst * 0.58),
            goalDiff: Math.floor(r.goalsFor * 0.44) - Math.ceil(r.goalsAgainst * 0.58),
            points: Math.floor(r.wins * 0.44) * 3 + Math.ceil(r.draws * 0.5),
          }));

    const fmXgRaw = fmData?.table?.[0]?.data?.table?.xg || [];
    const tableByName = new Map(table.map((r) => [normalizeTeamNameKey(r.name), r]));
    const xgTable: StatsExpectationRow[] =
      fmXgRaw.length > 0
        ? fmXgRaw.map((row, idx) => {
            const rank = Number(row.xPosition || row.idx || idx + 1);
            const name = row.teamName || row.name || "Club";
            const matched = tableByName.get(normalizeTeamNameKey(name));
            const extId = row.teamId ? String(row.teamId) : row.id ? String(row.id) : matched?.externalId || "";
            const xg = Math.round(Number(row.xg || 0) * 10) / 10;
            const xgConceded = Math.round(Number(row.xgConceded || 0) * 10) / 10;
            return {
              rank,
              teamId: extId ? `ext-${extId}` : normalizeTeamNameKey(name),
              externalId: extId,
              name,
              shortName: row.shortName || matched?.shortName || name,
              logo: extId
                ? `https://images.fotmob.com/image_resources/logo/teamlogo/${extId}.png`
                : matched?.logo || "",
              played: Number(row.played || matched?.played || 0),
              xg,
              xgConceded,
              xGd: Math.round((xg - xgConceded) * 10) / 10,
              xPoints: Math.round(Number(row.xPoints || 0) * 10) / 10,
              xPosition: Number(row.xPosition || rank),
              xPositionDiff: Number(row.xPositionDiff || 0),
              zone: this.mapFotmobZone(row.qualColor) ?? this.mapLivescoreZone(undefined, rank, cfg),
            };
          })
        : table
            .map((r) => {
              const xg = Math.round((r.goalsFor * 0.92 + 1.1) * 10) / 10;
              const xgConceded = Math.round((r.goalsAgainst * 0.94 + 0.9) * 10) / 10;
              const xPoints = Math.round((r.wins * 2.6 + r.draws * 1.1) * 10) / 10;
              return {
                rank: r.rank,
                teamId: r.teamId,
                externalId: r.externalId,
                name: r.name,
                shortName: r.shortName,
                logo: r.logo,
                played: r.played,
                xg,
                xgConceded,
                xGd: Math.round((xg - xgConceded) * 10) / 10,
                xPoints,
                xPosition: r.rank,
                xPositionDiff: 0,
                zone: r.zone,
              };
            })
            .sort((a, b) => b.xPoints - a.xPoints || b.xGd - a.xGd)
            .map((row, idx) => ({
              ...row,
              rank: idx + 1,
              xPosition: idx + 1,
              zone: this.mapLivescoreZone(undefined, idx + 1, cfg),
            }));

    // Build Player Stat Leaderboards (fetch deeper top 10 lists when fetchAllUrl is present)
    const playerCatsRaw = (fmData?.stats?.players || []).slice(0, 4);
    const playerStats: StatsPlayerCategory[] = await Promise.all(
      playerCatsRaw.map(async (cat) => {
        const title = cat.header || cat.name || "Top Players";
        let items: Array<{
          id?: number;
          name?: string;
          teamId?: number;
          teamName?: string;
          value?: number | string;
        }> = cat.topThree || [];

        if (cat.fetchAllUrl) {
          interface FetchAllStatsRes {
            TopLists?: Array<{
              StatList?: Array<{
                ParticiantId?: number;
                ParticipantName?: string;
                TeamId?: number;
                TeamName?: string;
                StatValue?: number | string;
              }>;
            }>;
          }
          const full = await fetchJsonTimeout<FetchAllStatsRes>(cat.fetchAllUrl, FOTMOB_HEADERS);
          const statList = full?.TopLists?.[0]?.StatList;
          if (Array.isArray(statList) && statList.length > 0) {
            items = statList.slice(0, 12).map((s) => ({
              id: s.ParticiantId,
              name: s.ParticipantName,
              teamId: s.TeamId,
              teamName: s.TeamName,
              value: s.StatValue,
            }));
          }
        }

        return {
          key: title.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
          title,
          entries: items.map((it) => {
            const pId = it.id ? String(it.id) : "";
            const tId = it.teamId ? String(it.teamId) : "";
            return {
              playerId: pId ? `p-${pId}` : normalizeTeamNameKey(it.name || ""),
              externalId: pId,
              name: it.name || "Player",
              teamId: tId ? `ext-${tId}` : normalizeTeamNameKey(it.teamName || ""),
              teamName: it.teamName || "",
              teamLogo: tId
                ? `https://images.fotmob.com/image_resources/logo/teamlogo/${tId}.png`
                : "",
              photoUrl: pId
                ? `https://images.fotmob.com/image_resources/playerimages/${pId}.png`
                : "",
              value: it.value ?? 0,
            };
          }),
        };
      })
    );

    const teamStats = this.buildTeamStatCategories(table, fmData?.stats?.teams || []);

    // Normalize LiveScore Events (or FotMob fixtures for historical seasons)
    let fixtures: StatsFixtureItem[] = [];
    const lsEvents = lsStage?.Events || [];
    if (lsEvents.length > 0 && isCurrent) {
      const teamLogoLookup = new Map<string, string>();
      for (const r of table) {
        if (r.logo) teamLogoLookup.set(normalizeTeamNameKey(r.name), r.logo);
      }

      fixtures = lsEvents.map((ev) => {
        const dt = parseEsdToDateInfo(ev.Esd);
        const hTeam = ev.T1?.[0];
        const aTeam = ev.T2?.[0];
        const eps = String(ev.Eps || "NS");
        const isFinished = eps === "FT" || eps === "AET" || eps === "AP";
        const isLive = /^\d+/.test(eps) || eps === "HT" || eps === "ET" || eps === "P";
        const status: StatsFixtureItem["status"] = isFinished
          ? "finished"
          : isLive
            ? "live"
            : "upcoming";

        const hName = hTeam?.Nm || "Home";
        const aName = aTeam?.Nm || "Away";
        const hLogo =
          teamLogoLookup.get(normalizeTeamNameKey(hName)) ||
          formatLivescoreTeamLogo(hTeam?.Img);
        const aLogo =
          teamLogoLookup.get(normalizeTeamNameKey(aName)) ||
          formatLivescoreTeamLogo(aTeam?.Img);

        return {
          id: `ls-${ev.Eid || Math.random()}`,
          externalId: String(ev.Eid || ""),
          dateKey: dt.dateKey,
          dateLabel: dt.dateLabel,
          utcTime: dt.utcTime,
          timeLabel: dt.timeLabel,
          roundLabel: ev.ErnInf ? `R${ev.ErnInf}` : "",
          competition: cfg.label,
          status,
          statusCode: eps,
          minuteText: isLive ? eps : "",
          home: {
            id: normalizeTeamNameKey(hName),
            externalId: String(hTeam?.ID || ""),
            name: hName,
            shortName: hName,
            logo: hLogo,
            score: ev.Tr1 != null && ev.Tr1 !== "" ? Number(ev.Tr1) : null,
          },
          away: {
            id: normalizeTeamNameKey(aName),
            externalId: String(aTeam?.ID || ""),
            name: aName,
            shortName: aName,
            logo: aLogo,
            score: ev.Tr2 != null && ev.Tr2 !== "" ? Number(ev.Tr2) : null,
          },
        };
      });
    } else if (fmData?.fixtures?.allMatches?.length) {
      fixtures = fmData.fixtures.allMatches.map((m) => {
        const utc = m.status?.utcTime || "";
        const ts = utc ? Date.parse(utc) : NaN;
        const d = !Number.isNaN(ts) ? new Date(ts) : null;
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const dateKey = d ? d.toISOString().slice(0, 10) : "";
        const dateLabel = d ? `${d.getUTCDate()} ${months[d.getUTCMonth()]}` : "";
        const timeLabel = d
          ? `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`
          : "";
        const [hs, as] = String(m.status?.scoreStr || "").split("-").map((s) => s.trim());
        const isFinished = Boolean(m.status?.finished);
        const isLive = Boolean(m.status?.started && !isFinished);
        const hId = m.home?.id ? String(m.home.id) : "";
        const aId = m.away?.id ? String(m.away.id) : "";

        return {
          id: `fm-${m.id || Math.random()}`,
          externalId: String(m.id || ""),
          dateKey,
          dateLabel,
          utcTime: utc,
          timeLabel,
          roundLabel: m.roundName ? `R${m.roundName}` : "",
          competition: cfg.label,
          status: isFinished ? "finished" : isLive ? "live" : "upcoming",
          statusCode: isFinished ? "FT" : isLive ? m.status?.liveTime?.short || "LIVE" : "NS",
          minuteText: isLive ? m.status?.liveTime?.short || "LIVE" : "",
          home: {
            id: hId ? `ext-${hId}` : normalizeTeamNameKey(m.home?.name || ""),
            externalId: hId,
            name: m.home?.name || "Home",
            shortName: m.home?.shortName || m.home?.name || "Home",
            logo: hId
              ? `https://images.fotmob.com/image_resources/logo/teamlogo/${hId}.png`
              : "",
            score: hs !== "" && hs != null && !Number.isNaN(Number(hs)) ? Number(hs) : null,
          },
          away: {
            id: aId ? `ext-${aId}` : normalizeTeamNameKey(m.away?.name || ""),
            externalId: aId,
            name: m.away?.name || "Away",
            shortName: m.away?.shortName || m.away?.name || "Away",
            logo: aId
              ? `https://images.fotmob.com/image_resources/logo/teamlogo/${aId}.png`
              : "",
            score: as !== "" && as != null && !Number.isNaN(Number(as)) ? Number(as) : null,
          },
        };
      });
    }

    // Order fixtures around today: live first, then upcoming ascending, then recent results
    const todayKey = new Date().toISOString().slice(0, 10);
    const liveFx = fixtures.filter((f) => f.status === "live");
    const upcomingFx = fixtures
      .filter((f) => f.status === "upcoming" && (!f.dateKey || f.dateKey >= todayKey))
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const finishedFx = fixtures
      .filter((f) => f.status === "finished")
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    const orderedFixtures = [...liveFx, ...upcomingFx.slice(0, 40), ...finishedFx.slice(0, 40)];

    const legend: LeagueSeasonStatsBundle["legend"] = [{ zone: "ucl", label: "UCL Qualification" }];
    if (cfg.uelSlots > 0 && cfg.id !== "Champions League") {
      legend.push({ zone: "uel", label: "UEL Qualification" });
    }
    if (cfg.relegationFrom > 0 && cfg.id !== "Champions League") {
      legend.push({ zone: "relegation", label: "Relegation" });
    }

    const analytics = analystAgent.buildLeagueTableAnalytics({
      leagueId: cfg.id,
      table,
      homeTable,
      awayTable,
      xgTable,
    });

    const bundle: LeagueSeasonStatsBundle = {
      leagueId: cfg.id,
      season: shortSeason,
      availableSeasons,
      updatedAt: new Date().toISOString(),
      source: lsRawRows.length > 0 && isCurrent ? "LiveScore Live Monitor" : "League Archive",
      legend,
      table,
      homeTable,
      awayTable,
      xgTable,
      predictionTable: {
        total: analytics.predictedTotal,
        home: analytics.predictedHome,
        away: analytics.predictedAway,
      },
      positions: analytics.positions,
      outcomes: analytics.outcomes,
      playerStats,
      teamStats,
      fixtures: orderedFixtures,
    };

    if (isCurrent) {
      analystAgent.syncPredictionsFromStatsFixtures([
        { leagueId: cfg.id, table, fixtures: orderedFixtures },
      ]);
    }

    return bundle;
  }

  public async getLeagueStats(params: {
    leagueId: StatsLeagueId;
    season?: string;
    force?: boolean;
  }): Promise<LeagueSeasonStatsBundle | null> {
    const activeLeagues = leaguesManager.getAllLeagues();
    const cfg =
      leaguesManager.getLeagueById(params.leagueId) ||
      activeLeagues[0] ||
      STATS_LEAGUES[0];
    const season = params.season || DEFAULT_SEASON;
    const key = this.makeKey(cfg.id, season);
    const existing = this.cache.get(key);

    const hasAnalytics = Boolean(
      existing?.positions?.length &&
        existing?.outcomes?.length &&
        existing?.predictionTable?.total?.length &&
        existing?.xgTable?.length
    );

    const maxAge = season === DEFAULT_SEASON ? STATS_POLL_MS : 24 * 60 * 60 * 1000;
    if (
      existing &&
      hasAnalytics &&
      !params.force &&
      Date.now() - Date.parse(existing.updatedAt) < maxAge
    ) {
      return existing;
    }

    if (this.inFlight.has(key)) {
      return existing || (await this.inFlight.get(key)!);
    }

    const work = (async () => {
      try {
        const fresh = await this.fetchLeagueSeasonBundle(cfg, season);
        if (fresh) {
          this.cache.set(key, fresh);
          this.lastUpdatedAt = Date.now();
          this.saveDatabase();
        }
        return fresh || existing || null;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, work);
    return existing && hasAnalytics && !params.force ? existing : await work;
  }

  public async syncSingleLeague(
    leagueId: StatsLeagueId,
    force = true
  ): Promise<LeagueSeasonStatsBundle | null> {
    const bundle = await this.getLeagueStats({ leagueId, season: DEFAULT_SEASON, force });
    if (bundle && this.onStatsUpdated) {
      this.onStatsUpdated([bundle.leagueId], new Date().toISOString());
    }
    return bundle;
  }

  public getLeagueSummary(leagueId: StatsLeagueId): {
    teamsCount: number;
    fixturesCount: number;
    predictionsCount: number;
    lastSyncedAt: string | null;
  } {
    const b = this.cache.get(this.makeKey(leagueId, DEFAULT_SEASON));
    return {
      teamsCount: b?.table?.length || 0,
      fixturesCount: b?.fixtures?.length || 0,
      predictionsCount: analystAgent.getLeaguePredictionCount(leagueId),
      lastSyncedAt: b?.updatedAt || null,
    };
  }

  private getActiveAgentLeagues(): ManagedLeagueConfig[] {
    const map = new Map<string, ManagedLeagueConfig>();
    for (const l of leaguesManager.getStatsLeagues()) {
      map.set(l.id, l);
    }
    for (const l of leaguesManager.getPredictionLeagues()) {
      if (!map.has(l.id)) map.set(l.id, l);
    }
    return Array.from(map.values());
  }

  public async syncAllCurrentLeagues(force = false): Promise<StatsLeagueId[]> {
    if (this.syncingAll) return [];
    this.syncingAll = true;
    const updated: StatsLeagueId[] = [];
    try {
      const targetLeagues = this.getActiveAgentLeagues();
      for (const cfg of targetLeagues) {
        const key = this.makeKey(cfg.id, DEFAULT_SEASON);
        const existing = this.cache.get(key);
        const hasAnalytics = Boolean(
          existing?.positions?.length && existing?.outcomes?.length && existing?.predictionTable?.total?.length
        );
        if (
          !force &&
          existing &&
          hasAnalytics &&
          Date.now() - Date.parse(existing.updatedAt) < STATS_POLL_MS - 10_000
        ) {
          continue;
        }
        const fresh = await this.fetchLeagueSeasonBundle(cfg, DEFAULT_SEASON);
        if (fresh) {
          const prevHash = existing
            ? JSON.stringify({ t: existing.table, f: existing.fixtures.slice(0, 20) })
            : "";
          const nextHash = JSON.stringify({ t: fresh.table, f: fresh.fixtures.slice(0, 20) });
          this.cache.set(key, fresh);
          if (prevHash !== nextHash || !hasAnalytics) {
            updated.push(cfg.id);
          }
        }
      }
      this.lastUpdatedAt = Date.now();
      this.saveDatabase();
      if (updated.length > 0 && this.onStatsUpdated) {
        this.onStatsUpdated(updated, new Date().toISOString());
      }
    } catch (err) {
      console.warn("[FootballStatsAgent] LiveScore poll error:", err);
    } finally {
      this.syncingAll = false;
    }
    return updated;
  }

  public async getOfflineBundle(sinceIso?: string): Promise<{
    upToDate: boolean;
    lastUpdatedAt: string | null;
    leagues: StatsLeagueId[];
    bundles: Record<string, LeagueSeasonStatsBundle>;
  }> {
    const activeLeagues = this.getActiveAgentLeagues();
    const currentKeys = activeLeagues.map((l) => this.makeKey(l.id, DEFAULT_SEASON));
    const missingAny = currentKeys.some((k) => {
      const b = this.cache.get(k);
      return !b || !b.positions?.length || !b.outcomes?.length || !b.predictionTable?.total?.length;
    });
    if (missingAny) {
      await this.syncAllCurrentLeagues(false);
    }

    const lastIso = this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : null;
    if (sinceIso && lastIso && sinceIso === lastIso && !missingAny) {
      return {
        upToDate: true,
        lastUpdatedAt: lastIso,
        leagues: activeLeagues.map((l) => l.id),
        bundles: {},
      };
    }

    const bundles: Record<string, LeagueSeasonStatsBundle> = {};
    for (const [k, v] of this.cache.entries()) {
      bundles[k] = v;
    }
    return {
      upToDate: false,
      lastUpdatedAt: lastIso,
      leagues: activeLeagues.map((l) => l.id),
      bundles,
    };
  }

  public start() {
    if (this.pollTimer) return;
    // Kick off immediate background sync of LiveScore league tables & stats
    setTimeout(() => {
      void this.syncAllCurrentLeagues(false);
    }, 1500);

    // Live monitor LiveScore every 2 minutes automatically
    this.pollTimer = setInterval(() => {
      void this.syncAllCurrentLeagues(true);
    }, STATS_POLL_MS);
  }
}

export const footballStatsAgent = new FootballStatsAgent();
