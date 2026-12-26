import fs from "fs";
import path from "path";

export interface MatchGoalScorer {
  playerName: string;
  minute: number;
  minuteAdded: number;
  minuteLabel: string;
  teamSide: "home" | "away";
  isPenalty?: boolean;
  isOwnGoal?: boolean;
}

export interface ClubMatchSummary {
  id: string;
  competition: string;
  roundLabel: string;
  dateLabel: string;
  timeLabel: string;
  utcTime: string;
  dateKey?: string;
  timestamp?: number;
  status: "FT" | "Upcoming" | "Live";
  statusLabel?: string;
  homeId: string;
  homeName: string;
  homeShort: string;
  homeLogo: string;
  homeScore: number | null;
  awayId: string;
  awayName: string;
  awayShort: string;
  awayLogo: string;
  awayScore: number | null;
  goalScorers?: MatchGoalScorer[];
}

export interface ClubTopPlayerStat {
  id: string;
  externalId: string;
  name: string;
  value: string;
  photoUrl: string;
  countryCode?: string;
}

export interface ClubTransferItem {
  name: string;
  playerId: string;
  position: string;
  fromClub: string;
  toClub: string;
  feeText: string;
  date: string;
  onLoan: boolean;
  contractExtension: boolean;
}

export interface FootballClubProfile {
  id: string;
  externalId: string;
  name: string;
  clubColor: string;
  logoUrl: string;
  league: string;
  country: string;
  worldRank: number;
  totalMarketValue: number;
  leaguePosition: number | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  last5: string[];
  lastMatch: ClubMatchSummary | null;
  nextMatch: ClubMatchSummary | null;
  fixtures: ClubMatchSummary[];
  venue: {
    name: string;
    city: string;
    country: string;
    capacity: number | null;
    opened: number | null;
    surface: string;
  };
  teamStats: {
    goalsPerMatch: string;
    goalsConcededPerMatch: string;
    averageStarterAge: string;
    goalDiff: string;
    pointsPerGame: string;
    leaguePoints: string;
  };
  topPlayers: {
    rating: ClubTopPlayerStat[];
    goals: ClubTopPlayerStat[];
    assists: ClubTopPlayerStat[];
  };
  transfers: {
    playersIn: ClubTransferItem[];
    playersOut: ClubTransferItem[];
    extensions: ClubTransferItem[];
  };
  updatedAt: string;
  profileSyncedAt: string;
}

interface ClubDatabaseSchema {
  version: number;
  lastUpdatedAt: string;
  nextUpdateAt: string;
  clubs: Record<string, FootballClubProfile>;
}

const CLUB_DB_VERSION = 1;
const DB_DIR = path.resolve(process.cwd(), ".cache");
const CLUB_DB_FILE = path.join(DB_DIR, "clubs-db.json");
export const SIX_DAYS_MS = 6 * 24 * 60 * 60 * 1000;
const SCHEDULER_CHECK_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
};

function normalizeClubText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CLUB_ALIAS_CANONICAL: Record<string, string> = {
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
  leeds: "leeds united",
  "leeds united": "leeds united",
  "west ham": "west ham united",
  "west ham united": "west ham united",
  "aston villa": "aston villa",
  "crystal palace": "crystal palace",
  "sheffield united": "sheffield united",
  "sheffield utd": "sheffield united",
};

function canonicalClubName(value: string): string {
  const norm = normalizeClubText(value);
  return CLUB_ALIAS_CANONICAL[norm] || norm;
}

function makeShortClubName(name: string): string {
  const cleaned = String(name || "").trim();
  if (cleaned.length <= 13) return cleaned;
  return `${cleaned.slice(0, 11).trim()}...`;
}

function formatDayLabel(utcTime: string): string {
  if (!utcTime) return "";
  const ts = Date.parse(utcTime);
  if (Number.isNaN(ts)) return "";
  const now = new Date();
  const target = new Date(ts);
  const diffDays = Math.round(
    (new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      (24 * 60 * 60 * 1000)
  );
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tmrw";
  if (diffDays === -1) return "Yest";
  return target.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatTimeLabel(utcTime: string): string {
  if (!utcTime) return "";
  const ts = Date.parse(utcTime);
  if (Number.isNaN(ts)) return "";
  return new Date(ts)
    .toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true })
    .toLowerCase();
}

function teamLogoUrl(teamId?: number | string): string {
  if (!teamId) return "";
  return `https://images.fotmob.com/image_resources/logo/teamlogo/${teamId}.png`;
}

async function fetchJsonTimeout<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: BROWSER_HEADERS });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface RawFotmobMatch {
  id?: number | string;
  opponent?: { id?: number; name?: string; score?: number };
  home?: { id?: number; name?: string; score?: number };
  away?: { id?: number; name?: string; score?: number };
  notStarted?: boolean;
  tournament?: { name?: string; stage?: string; leagueId?: number };
  status?: {
    utcTime?: string;
    finished?: boolean;
    started?: boolean;
    scoreStr?: string;
    reason?: { short?: string };
  };
}

function parseFotmobMatch(m?: RawFotmobMatch | null): ClubMatchSummary | null {
  if (!m || !m.home?.name || !m.away?.name) return null;
  const utc = m.status?.utcTime || "";
  const finished = Boolean(m.status?.finished);
  const started = Boolean(m.status?.started);
  let homeScore: number | null =
    typeof m.home.score === "number" ? m.home.score : null;
  let awayScore: number | null =
    typeof m.away.score === "number" ? m.away.score : null;

  if ((homeScore === null || awayScore === null) && m.status?.scoreStr) {
    const parts = m.status.scoreStr.split("-").map((s) => Number(s.trim()));
    if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      homeScore = parts[0];
      awayScore = parts[1];
    }
  }

  const ts = utc ? Date.parse(utc) || 0 : 0;
  const dateKey = utc && /^\d{4}-\d{2}-\d{2}/.test(utc) ? utc.slice(0, 10).replace(/-/g, "") : "";
  const status: "FT" | "Live" | "Upcoming" = finished ? "FT" : started ? "Live" : "Upcoming";
  const statusLabel = finished
    ? m.status?.reason?.short && m.status.reason.short !== "FT"
      ? `Full Time · ${m.status.reason.short}`
      : "Full Time"
    : started
      ? m.status?.reason?.short || "LIVE"
      : formatTimeLabel(utc);

  return {
    id: String(m.id || `${m.home.name}-${m.away.name}-${utc}`),
    competition: m.tournament?.name || "League",
    roundLabel: m.tournament?.stage || "",
    dateLabel: formatDayLabel(utc),
    timeLabel: formatTimeLabel(utc),
    utcTime: utc,
    dateKey,
    timestamp: ts,
    status,
    statusLabel,
    homeId: m.home.id != null ? String(m.home.id) : "",
    homeName: m.home.name,
    homeShort: makeShortClubName(m.home.name),
    homeLogo: teamLogoUrl(m.home.id),
    homeScore,
    awayId: m.away.id != null ? String(m.away.id) : "",
    awayName: m.away.name,
    awayShort: makeShortClubName(m.away.name),
    awayLogo: teamLogoUrl(m.away.id),
    awayScore,
  };
}

class FootballClubAgent {
  private clubs: Map<string, FootballClubProfile> = new Map();
  private lastUpdatedAt = 0;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private appointedTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshRunning = false;

  constructor() {
    this.loadDatabase();
  }

  private loadDatabase() {
    try {
      if (!fs.existsSync(CLUB_DB_FILE)) return;
      const raw = fs.readFileSync(CLUB_DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as ClubDatabaseSchema;
      if (parsed.clubs && typeof parsed.clubs === "object") {
        for (const [id, club] of Object.entries(parsed.clubs)) {
          if (club && club.id && club.name) {
            this.clubs.set(id, club);
          }
        }
      }
      if (parsed.version === CLUB_DB_VERSION && parsed.lastUpdatedAt) {
        const ts = Date.parse(parsed.lastUpdatedAt);
        if (!Number.isNaN(ts)) this.lastUpdatedAt = ts;
      }
    } catch {
      // Ignore corrupt cache and rebuild on sync
    }
  }

  private scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveDatabase();
    }, 600);
  }

  public saveDatabase() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      this.recomputeWorldRanks();
      const clubsObj: Record<string, FootballClubProfile> = {};
      for (const [id, club] of this.clubs.entries()) {
        clubsObj[id] = club;
      }
      const nowTs = this.lastUpdatedAt || Date.now();
      const payload: ClubDatabaseSchema = {
        version: CLUB_DB_VERSION,
        lastUpdatedAt: new Date(nowTs).toISOString(),
        nextUpdateAt: new Date(nowTs + SIX_DAYS_MS).toISOString(),
        clubs: clubsObj,
      };
      fs.writeFileSync(CLUB_DB_FILE, JSON.stringify(payload), "utf8");
    } catch (err) {
      console.error("[FootballClubAgent] Failed to save clubs database:", err);
    }
  }

  private isClubStale(club?: FootballClubProfile | null): boolean {
    if (!club || !club.profileSyncedAt) return true;
    const ts = Date.parse(club.profileSyncedAt);
    if (Number.isNaN(ts)) return true;
    return Date.now() - ts >= SIX_DAYS_MS;
  }

  private isDatabaseStale(): boolean {
    if (this.clubs.size === 0) return true;
    if (!this.lastUpdatedAt) return true;
    return Date.now() - this.lastUpdatedAt >= SIX_DAYS_MS;
  }

  private scheduleNextAppointedUpdate() {
    if (this.appointedTimer) {
      clearTimeout(this.appointedTimer);
      this.appointedTimer = null;
    }
    const baseTs = this.lastUpdatedAt || Date.now();
    const delay = Math.max(60_000, baseTs + SIX_DAYS_MS - Date.now());
    const safeDelay = Math.min(delay, 2_000_000_000);
    this.appointedTimer = setTimeout(() => {
      if (this.isDatabaseStale() && !this.refreshRunning) {
        void this.runSixDayRefreshCycle();
      } else {
        this.scheduleNextAppointedUpdate();
      }
    }, safeDelay);
  }

  public start(): void {
    this.scheduleNextAppointedUpdate();
    if (!this.schedulerTimer) {
      this.schedulerTimer = setInterval(() => {
        if (this.isDatabaseStale() && !this.refreshRunning) {
          void this.runSixDayRefreshCycle();
        }
      }, SCHEDULER_CHECK_MS);
    }
  }

  private recomputeWorldRanks() {
    const list = Array.from(this.clubs.values());
    const leagueWeight = (league: string): number => {
      if (league === "EPL" || league === "La Liga") return 1.15;
      if (league === "Bundesliga" || league === "Serie A" || league === "Ligue 1") return 1.05;
      return 0.85;
    };
    list.sort((a, b) => {
      const scoreA = (a.totalMarketValue || 0) * leagueWeight(a.league) + (a.points || 0) * 2_500_000;
      const scoreB = (b.totalMarketValue || 0) * leagueWeight(b.league) + (b.points || 0) * 2_500_000;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.name.localeCompare(b.name);
    });
    list.forEach((club, idx) => {
      club.worldRank = idx + 1;
    });
  }

  public ingestFotmobTeamData(params: {
    clubId: string;
    clubName: string;
    clubColor: string;
    league: string;
    externalTeamId: number | string;
    totalMarketValue: number;
    fotmobData: Record<string, unknown>;
  }): FootballClubProfile {
    const existing = this.clubs.get(params.clubId);
    const data = params.fotmobData as {
      details?: {
        country?: string;
        primaryLeagueName?: string;
        sportsTeamJSONLD?: {
          location?: { name?: string; address?: { addressLocality?: string; addressCountry?: string } };
        };
      };
      overview?: {
        table?: Array<{
          data?: {
            table?: {
              all?: Array<{
                id?: number;
                name?: string;
                played?: number;
                wins?: number;
                draws?: number;
                losses?: number;
                scoresStr?: string;
                goalConDiff?: number;
                pts?: number;
                idx?: number;
              }>;
            };
          };
        }>;
        teamForm?: Array<{ resultString?: string }>;
        lastMatch?: RawFotmobMatch;
        nextMatch?: RawFotmobMatch & {
          stats?: {
            stats?: Array<{ title?: string; stats?: Array<number | string> }>;
          };
        };
        overviewFixtures?: RawFotmobMatch[];
        lastLineupStats?: { averageStarterAge?: number };
        venue?: {
          widget?: { name?: string; city?: string };
          statPairs?: Array<[string, string | number]>;
        };
        topPlayers?: {
          byRating?: { players?: Array<{ id?: number; name?: string; ccode?: string; value?: number | string }> };
          byGoals?: { players?: Array<{ id?: number; name?: string; ccode?: string; value?: number | string }> };
          byAssists?: { players?: Array<{ id?: number; name?: string; ccode?: string; value?: number | string }> };
        };
        transfers?: {
          data?: Record<
            string,
            Array<{
              name?: string;
              playerId?: number;
              position?: { label?: string };
              transferDate?: string;
              fromClub?: string;
              toClub?: string;
              fee?: { feeText?: string; value?: number };
              amountEuroEstimated?: number | null;
              contractExtension?: boolean;
              onLoan?: boolean;
            }>
          >;
        };
      };
      fixtures?: {
        allFixtures?: {
          fixtures?: RawFotmobMatch[];
        };
      };
    };

    const overview = data.overview || {};
    const teamIdNum = Number(params.externalTeamId);
    const tableAll = overview.table?.[0]?.data?.table?.all || [];
    const tableRow =
      tableAll.find((r) => r.id === teamIdNum) ||
      tableAll.find(
        (r) => normalizeClubText(r.name || "") === normalizeClubText(params.clubName)
      );

    let goalsFor = existing?.goalsFor ?? 0;
    let goalsAgainst = existing?.goalsAgainst ?? 0;
    if (tableRow?.scoresStr) {
      const parts = tableRow.scoresStr.split("-").map((s) => Number(s.trim()));
      if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
        goalsFor = parts[0];
        goalsAgainst = parts[1];
      }
    }

    const played = tableRow?.played ?? existing?.played ?? 0;
    const wins = tableRow?.wins ?? existing?.wins ?? 0;
    const draws = tableRow?.draws ?? existing?.draws ?? 0;
    const losses = tableRow?.losses ?? existing?.losses ?? 0;
    const points = tableRow?.pts ?? existing?.points ?? 0;
    const leaguePosition = tableRow?.idx ?? existing?.leaguePosition ?? null;

    const last5 = (overview.teamForm || [])
      .slice(0, 5)
      .map((f) => String(f.resultString || "").toUpperCase())
      .filter(Boolean);

    const lastMatch = parseFotmobMatch(overview.lastMatch) || existing?.lastMatch || null;
    const nextMatch = parseFotmobMatch(overview.nextMatch) || existing?.nextMatch || null;

    const allSeasonRaw = data.fixtures?.allFixtures?.fixtures || [];
    const rawFixtures = allSeasonRaw.length > 0 ? allSeasonRaw : overview.overviewFixtures || [];
    const parsedFixtures: ClubMatchSummary[] = [];
    const seenFx = new Set<string>();
    const existingById = new Map((existing?.fixtures || []).map((fx) => [String(fx.id), fx]));

    const addFx = (fx: ClubMatchSummary | null) => {
      if (!fx || seenFx.has(fx.id)) return;
      seenFx.add(fx.id);
      const prev = existingById.get(String(fx.id));
      if (prev?.goalScorers?.length && !fx.goalScorers?.length) {
        fx.goalScorers = prev.goalScorers;
      }
      parsedFixtures.push(fx);
    };

    for (const r of rawFixtures) {
      addFx(parseFotmobMatch(r));
    }
    // Preserve any fresher LiveScore matches already stored on the club
    for (const prevFx of existing?.fixtures || []) {
      if (String(prevFx.id).startsWith("ls-")) {
        const prevCanonH = canonicalClubName(prevFx.homeName);
        const prevCanonA = canonicalClubName(prevFx.awayName);
        const prevTs = prevFx.timestamp || (prevFx.utcTime ? Date.parse(prevFx.utcTime) || 0 : 0);
        const idxOverlap = parsedFixtures.findIndex((fx) => {
          if (canonicalClubName(fx.homeName) !== prevCanonH || canonicalClubName(fx.awayName) !== prevCanonA) {
            return false;
          }
          const fxTs = fx.timestamp || (fx.utcTime ? Date.parse(fx.utcTime) || 0 : 0);
          return (
            (fx.dateKey && prevFx.dateKey && fx.dateKey === prevFx.dateKey) ||
            (fxTs > 0 && prevTs > 0 && Math.abs(fxTs - prevTs) <= 36 * 60 * 60 * 1000)
          );
        });
        if (idxOverlap >= 0) {
          parsedFixtures[idxOverlap] = prevFx;
        } else {
          addFx(prevFx);
        }
      }
    }
    if (nextMatch) addFx(nextMatch);
    if (lastMatch) addFx(lastMatch);

    parsedFixtures.sort((a, b) => {
      const tsA = a.timestamp || (a.utcTime ? Date.parse(a.utcTime) || 0 : 0);
      const tsB = b.timestamp || (b.utcTime ? Date.parse(b.utcTime) || 0 : 0);
      return tsA - tsB;
    });

    const statPairs = new Map<string, string | number>();
    for (const pair of overview.venue?.statPairs || []) {
      if (Array.isArray(pair) && pair.length >= 2) {
        statPairs.set(String(pair[0]).toLowerCase(), pair[1]);
      }
    }

    const venue = {
      name:
        overview.venue?.widget?.name ||
        data.details?.sportsTeamJSONLD?.location?.name ||
        existing?.venue?.name ||
        `${params.clubName} Stadium`,
      city:
        overview.venue?.widget?.city ||
        data.details?.sportsTeamJSONLD?.location?.address?.addressLocality ||
        existing?.venue?.city ||
        "",
      country:
        data.details?.sportsTeamJSONLD?.location?.address?.addressCountry ||
        data.details?.country ||
        existing?.venue?.country ||
        "",
      capacity:
        statPairs.has("capacity") && !Number.isNaN(Number(statPairs.get("capacity")))
          ? Number(statPairs.get("capacity"))
          : existing?.venue?.capacity ?? null,
      opened:
        statPairs.has("opened") && !Number.isNaN(Number(statPairs.get("opened")))
          ? Number(statPairs.get("opened"))
          : existing?.venue?.opened ?? null,
      surface: statPairs.has("surface")
        ? String(statPairs.get("surface"))
        : existing?.venue?.surface || "Grass",
    };

    const nextStats = overview.nextMatch?.stats?.stats || [];
    const isNextHome = nextMatch?.homeId === String(params.externalTeamId);
    const findMatchStat = (titleNeedle: string): string => {
      const found = nextStats.find((s) =>
        (s.title || "").toLowerCase().includes(titleNeedle)
      );
      if (!found?.stats?.length) return "";
      const val = found.stats[isNextHome ? 0 : 1];
      return val != null ? String(val) : "";
    };

    const goalsPerMatch =
      findMatchStat("goals per match") ||
      (played > 0 ? (goalsFor / played).toFixed(2) : "—");
    const goalsConcededPerMatch =
      findMatchStat("conceded per match") ||
      (played > 0 ? (goalsAgainst / played).toFixed(2) : "—");
    const avgAge = overview.lastLineupStats?.averageStarterAge
      ? String(overview.lastLineupStats.averageStarterAge)
      : existing?.teamStats?.averageStarterAge || "—";

    const mapTop = (
      arr?: Array<{ id?: number; name?: string; ccode?: string; value?: number | string }>
    ): ClubTopPlayerStat[] =>
      (arr || []).slice(0, 3).map((item) => ({
        id: item.id != null ? `p-${item.id}` : "",
        externalId: item.id != null ? String(item.id) : "",
        name: item.name || "",
        value: item.value != null ? String(item.value) : "—",
        photoUrl: item.id
          ? `https://images.fotmob.com/image_resources/playerimages/${item.id}.png`
          : "",
        countryCode: item.ccode || "",
      }));

    const mapTransfers = (key: string): ClubTransferItem[] => {
      const rows = overview.transfers?.data?.[key] || [];
      return rows.slice(0, 8).map((t) => {
        const feeVal = t.fee?.value ?? t.amountEuroEstimated ?? 0;
        const feeText = t.contractExtension
          ? "Extension"
          : t.onLoan
            ? "Loan"
            : feeVal > 0
              ? `€${(feeVal / 1_000_000).toFixed(1)}M`
              : t.fee?.feeText || "Free";
        return {
          name: t.name || "",
          playerId: t.playerId != null ? `p-${t.playerId}` : "",
          position: t.position?.label || "",
          fromClub: t.fromClub || "",
          toClub: t.toClub || "",
          feeText,
          date: t.transferDate ? String(t.transferDate).slice(0, 10) : "",
          onLoan: Boolean(t.onLoan),
          contractExtension: Boolean(t.contractExtension),
        };
      });
    };

    const nowIso = new Date().toISOString();
    const record: FootballClubProfile = {
      id: params.clubId,
      externalId: String(params.externalTeamId),
      name: params.clubName,
      clubColor: params.clubColor,
      logoUrl: teamLogoUrl(params.externalTeamId),
      league: params.league || data.details?.primaryLeagueName || existing?.league || "League",
      country: data.details?.country || venue.country || existing?.country || "",
      worldRank: existing?.worldRank || 0,
      totalMarketValue:
        params.totalMarketValue > 0
          ? params.totalMarketValue
          : existing?.totalMarketValue || 0,
      leaguePosition,
      played,
      wins,
      draws,
      losses,
      points,
      goalsFor,
      goalsAgainst,
      last5: last5.length > 0 ? last5 : existing?.last5 || [],
      lastMatch,
      nextMatch,
      fixtures: parsedFixtures.length > 0 ? parsedFixtures : existing?.fixtures || [],
      venue,
      teamStats: {
        goalsPerMatch,
        goalsConcededPerMatch,
        averageStarterAge: avgAge,
        goalDiff: `${goalsFor - goalsAgainst >= 0 ? "+" : ""}${goalsFor - goalsAgainst}`,
        pointsPerGame: played > 0 ? (points / played).toFixed(2) : "—",
        leaguePoints: String(points),
      },
      topPlayers: {
        rating: mapTop(overview.topPlayers?.byRating?.players),
        goals: mapTop(overview.topPlayers?.byGoals?.players),
        assists: mapTop(overview.topPlayers?.byAssists?.players),
      },
      transfers: {
        playersIn: mapTransfers("Players in"),
        playersOut: mapTransfers("Players out"),
        extensions: mapTransfers("Contract extension"),
      },
      updatedAt: nowIso,
      profileSyncedAt: nowIso,
    };

    this.clubs.set(record.id, record);
    this.lastUpdatedAt = Date.now();
    this.scheduleSave();
    return record;
  }

  public async runSixDayRefreshCycle(): Promise<void> {
    if (this.refreshRunning) return;
    this.refreshRunning = true;
    try {
      const clubsList = Array.from(this.clubs.values()).filter(
        (c) => Boolean(c.externalId) && this.isClubStale(c)
      );
      if (clubsList.length === 0) {
        this.lastUpdatedAt = Date.now();
        this.saveDatabase();
        return;
      }

      const concurrency = 10;
      let idx = 0;
      const workers = Array.from({ length: Math.min(concurrency, clubsList.length) }, async () => {
        while (idx < clubsList.length) {
          const current = clubsList[idx++];
          const data = await fetchJsonTimeout<Record<string, unknown>>(
            `https://www.fotmob.com/api/data/teams?id=${encodeURIComponent(current.externalId)}`
          );
          if (data) {
            this.ingestFotmobTeamData({
              clubId: current.id,
              clubName: current.name,
              clubColor: current.clubColor,
              league: current.league,
              externalTeamId: current.externalId,
              totalMarketValue: current.totalMarketValue,
              fotmobData: data,
            });
          }
        }
      });
      await Promise.all(workers);
      this.lastUpdatedAt = Date.now();
      this.saveDatabase();
      console.log(`[FootballClubAgent] Refreshed ${clubsList.length} club profiles (6-day cycle).`);
    } catch (err) {
      console.error("[FootballClubAgent] 6-day refresh error:", err);
    } finally {
      this.refreshRunning = false;
      this.scheduleNextAppointedUpdate();
    }
  }

  public findByIdOrName(clubId?: string, clubName?: string): FootballClubProfile | null {
    if (clubId && this.clubs.has(clubId)) {
      return this.clubs.get(clubId) || null;
    }
    const norm = normalizeClubText(clubName || "");
    const canon = canonicalClubName(clubName || "");
    if (!norm) return null;
    for (const c of this.clubs.values()) {
      const cn = normalizeClubText(c.name);
      if (cn === norm || canonicalClubName(c.name) === canon) return c;
    }
    for (const c of this.clubs.values()) {
      const cn = normalizeClubText(c.name);
      if (cn.length >= 4 && norm.length >= 4 && (cn.includes(norm) || norm.includes(cn))) return c;
    }
    return null;
  }

  public resolveExternalTeamId(clubId?: string, clubName?: string): string {
    return this.findByIdOrName(clubId, clubName)?.externalId || "";
  }

  public syncClubMatchSnapshots(
    matches: Array<{
      id: string;
      leagueName: string;
      country?: string;
      region?: string;
      roundLabel: string;
      dateKey: string;
      utcTime: string;
      timestamp: number;
      timeLabel: string;
      status: "live" | "finished" | "upcoming";
      statusLabel: string;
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
      goalScorers?: MatchGoalScorer[];
    }>
  ): { affectedClubIds: string[]; affectedClubNames: string[] } {
    if (!Array.isArray(matches) || matches.length === 0) {
      return { affectedClubIds: [], affectedClubNames: [] };
    }

    const byExtId = new Map<string, FootballClubProfile>();
    const byCanonName = new Map<string, FootballClubProfile>();
    for (const c of this.clubs.values()) {
      if (c.externalId) byExtId.set(String(c.externalId), c);
      byCanonName.set(canonicalClubName(c.name), c);
      byCanonName.set(normalizeClubText(c.name), c);
    }

    const EURO_LEAGUE_HINT =
      /\b(epl|eng|esp|ita|ger|fra|por|ned|sco|bel|tur)\b|premier league|la liga|laliga|serie a|bundesliga|ligue 1|eredivisie|primeira liga|champions league|europa league/i;
    const INTERCONTINENTAL_HINT =
      /club world cup|intercontinental|friendly|friendlies/i;

    const isCompatibleRegion = (
      club: FootballClubProfile,
      matchRegion?: string,
      matchCountry?: string,
      leagueName?: string
    ): boolean => {
      if (!matchRegion && !matchCountry) return true;
      if (INTERCONTINENTAL_HINT.test(leagueName || "")) return true;
      const clubMeta = `${club.league || ""} ${club.country || ""}`;
      if (/saudi|\bspl\b|\bksa\b/i.test(clubMeta)) {
        return !matchRegion || matchRegion === "Asia/Africa";
      }
      const isEuroClub =
        EURO_LEAGUE_HINT.test(clubMeta) ||
        /england|spain|italy|germany|france|portugal|netherlands|scotland|belgium/i.test(
          clubMeta
        );
      if (isEuroClub && matchRegion && matchRegion !== "Europe") {
        return false;
      }
      return true;
    };

    const findMatchingClub = (
      team: { externalId?: string; name?: string },
      matchRegion?: string,
      matchCountry?: string,
      leagueName?: string
    ) => {
      if (team.externalId && byExtId.has(String(team.externalId))) {
        const hit = byExtId.get(String(team.externalId)) || null;
        if (hit && isCompatibleRegion(hit, matchRegion, matchCountry, leagueName)) {
          return hit;
        }
      }
      const norm = normalizeClubText(team.name || "");
      const canon = canonicalClubName(team.name || "");
      const hit = byCanonName.get(canon) || byCanonName.get(norm) || null;
      if (hit && !isCompatibleRegion(hit, matchRegion, matchCountry, leagueName)) {
        return null;
      }
      return hit;
    };

    const touchedIds = new Set<string>();
    const touchedNames = new Set<string>();

    for (const m of matches) {
      const homeClub = findMatchingClub(m.home, m.region, m.country, m.leagueName);
      const awayClub = findMatchingClub(m.away, m.region, m.country, m.leagueName);
      const targets = [homeClub, awayClub].filter(Boolean) as FootballClubProfile[];
      if (targets.length === 0) continue;

      const summary: ClubMatchSummary = {
        id: m.id,
        competition: m.leagueName,
        roundLabel: m.roundLabel || "",
        dateLabel: m.utcTime ? formatDayLabel(m.utcTime) : m.dateKey,
        timeLabel: m.timeLabel || (m.utcTime ? formatTimeLabel(m.utcTime) : ""),
        utcTime: m.utcTime || "",
        dateKey: m.dateKey,
        timestamp: m.timestamp || (m.utcTime ? Date.parse(m.utcTime) || 0 : 0),
        status: m.status === "live" ? "Live" : m.status === "finished" ? "FT" : "Upcoming",
        statusLabel:
          m.status === "finished"
            ? m.statusLabel && m.statusLabel !== "FT"
              ? `Full Time · ${m.statusLabel}`
              : "Full Time"
            : m.status === "live"
              ? m.statusLabel === "LIVE"
                ? "LIVE"
                : `LIVE · ${m.statusLabel}`
              : m.timeLabel || "",
        homeId: m.home.externalId || m.home.id,
        homeName: m.home.name,
        homeShort: m.home.shortName || makeShortClubName(m.home.name),
        homeLogo: m.home.logo || teamLogoUrl(m.home.externalId),
        homeScore: m.home.score,
        awayId: m.away.externalId || m.away.id,
        awayName: m.away.name,
        awayShort: m.away.shortName || makeShortClubName(m.away.name),
        awayLogo: m.away.logo || teamLogoUrl(m.away.externalId),
        awayScore: m.away.score,
        goalScorers: m.goalScorers,
      };

      for (const targetClub of targets) {
        const club = this.clubs.get(targetClub.id) || targetClub;
        const existingFixtures = Array.isArray(club.fixtures) ? [...club.fixtures] : [];
        const matchCanonHome = canonicalClubName(summary.homeName);
        const matchCanonAway = canonicalClubName(summary.awayName);
        const matchDatePrefix = (summary.utcTime || "").slice(0, 10) || summary.dateKey || "";
        const summaryTs = summary.timestamp || (summary.utcTime ? Date.parse(summary.utcTime) || 0 : 0);

        let inheritedScorers = summary.goalScorers;
        const filtered = existingFixtures.filter((fx) => {
          const isSameId = fx.id === summary.id;
          const fxDatePrefix = (fx.utcTime || "").slice(0, 10) || fx.dateKey || "";
          const fxTs = fx.timestamp || (fx.utcTime ? Date.parse(fx.utcTime) || 0 : 0);
          const sameTeams =
            canonicalClubName(fx.homeName) === matchCanonHome &&
            canonicalClubName(fx.awayName) === matchCanonAway;
          const nearDate =
            (matchDatePrefix && fxDatePrefix === matchDatePrefix) ||
            (summaryTs > 0 && fxTs > 0 && Math.abs(summaryTs - fxTs) <= 36 * 60 * 60 * 1000);
          if (isSameId || (sameTeams && nearDate)) {
            if (!inheritedScorers?.length && fx.goalScorers?.length && fx.homeScore === summary.homeScore && fx.awayScore === summary.awayScore) {
              inheritedScorers = fx.goalScorers;
            }
            return false;
          }
          return true;
        });

        filtered.push({ ...summary, goalScorers: inheritedScorers });
        filtered.sort((a, b) => {
          const tsA = a.timestamp || (a.utcTime ? Date.parse(a.utcTime) || 0 : 0);
          const tsB = b.timestamp || (b.utcTime ? Date.parse(b.utcTime) || 0 : 0);
          return tsA - tsB;
        });

        const liveMatch = filtered.find((fx) => fx.status === "Live") || null;
        const finishedMatches = filtered.filter((fx) => fx.status === "FT");
        const upcomingMatches = filtered.filter((fx) => fx.status === "Upcoming");

        const latestResult =
          liveMatch ||
          (finishedMatches.length > 0 ? finishedMatches[finishedMatches.length - 1] : club.lastMatch);
        const nextFixture =
          upcomingMatches.length > 0 ? upcomingMatches[0] : club.nextMatch;

        const updatedClub: FootballClubProfile = {
          ...club,
          lastMatch: latestResult || null,
          nextMatch: nextFixture || null,
          fixtures: filtered,
          updatedAt: new Date().toISOString(),
        };
        this.clubs.set(club.id, updatedClub);
        touchedIds.add(club.id);
        touchedNames.add(club.name);
      }
    }

    if (touchedIds.size > 0) {
      this.scheduleSave();
    }

    return {
      affectedClubIds: Array.from(touchedIds),
      affectedClubNames: Array.from(touchedNames),
    };
  }

  public async getClubProfile(params: {
    clubId?: string;
    clubName?: string;
    league?: string;
    clubColor?: string;
    force?: boolean;
  }): Promise<FootballClubProfile | null> {
    const existing = this.findByIdOrName(params.clubId, params.clubName);
    const hasFullSeasonFixtures = Boolean(existing?.fixtures && existing.fixtures.length > 18);
    if (existing && !params.force && !this.isClubStale(existing) && hasFullSeasonFixtures) {
      return existing;
    }

    let teamId = existing?.externalId || "";
    if (!teamId && params.clubName) {
      interface SuggestGroup {
        suggestions?: Array<{ type?: string; id?: string | number; name?: string }>;
      }
      const groups = await fetchJsonTimeout<SuggestGroup[]>(
        `https://www.fotmob.com/api/data/search/suggest?hits=6&lang=en&term=${encodeURIComponent(params.clubName)}`
      );
      if (Array.isArray(groups)) {
        for (const grp of groups) {
          const teamHit = (grp.suggestions || []).find((s) => s.type === "team" && s.id);
          if (teamHit?.id) {
            teamId = String(teamHit.id);
            break;
          }
        }
      }
    }

    if (!teamId) {
      return existing || null;
    }

    const live = await fetchJsonTimeout<Record<string, unknown>>(
      `https://www.fotmob.com/api/data/teams?id=${encodeURIComponent(teamId)}`
    );
    if (!live) {
      return existing || null;
    }

    const stored = this.ingestFotmobTeamData({
      clubId: existing?.id || params.clubId || `club-${teamId}`,
      clubName: existing?.name || params.clubName || "Club",
      clubColor: existing?.clubColor || params.clubColor || "#085098",
      league: existing?.league || params.league || "League",
      externalTeamId: teamId,
      totalMarketValue: existing?.totalMarketValue || 0,
      fotmobData: live,
    });
    this.saveDatabase();
    return this.clubs.get(stored.id) || stored;
  }

  public getOfflineClubBundle(sinceIso?: string): {
    upToDate: boolean;
    version: number;
    lastUpdatedAt: string | null;
    nextUpdateAt: string | null;
    totalStoredClubs: number;
    clubs: FootballClubProfile[];
  } {
    this.recomputeWorldRanks();
    const lastIso = this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : null;
    const nextIso = this.lastUpdatedAt
      ? new Date(this.lastUpdatedAt + SIX_DAYS_MS).toISOString()
      : null;

    if (sinceIso && lastIso && sinceIso === lastIso && !this.isDatabaseStale() && this.clubs.size > 0) {
      return {
        upToDate: true,
        version: CLUB_DB_VERSION,
        lastUpdatedAt: lastIso,
        nextUpdateAt: nextIso,
        totalStoredClubs: this.clubs.size,
        clubs: [],
      };
    }

    const clubs = Array.from(this.clubs.values()).sort((a, b) => (a.worldRank || 999) - (b.worldRank || 999));
    return {
      upToDate: false,
      version: CLUB_DB_VERSION,
      lastUpdatedAt: lastIso,
      nextUpdateAt: nextIso,
      totalStoredClubs: clubs.length,
      clubs,
    };
  }
}

export const footballClubAgent = new FootballClubAgent();
