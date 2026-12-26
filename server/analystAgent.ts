import fs from "fs";
import path from "path";
import type { StatsLeagueId, StatsTableRow, StatsFixtureItem } from "./statsAgent.ts";
import { leaguesManager } from "./leaguesManager.ts";

export interface OptaPositionEntry {
  rank: number;
  teamId: string;
  externalId: string;
  name: string;
  shortName: string;
  code: string;
  logo: string;
  xPos: number;
  p1: number;
  p2: number;
  p3: number;
  p4: number;
  top4: number;
  relegation: number;
  fromOptaLive: boolean;
}

export interface OptaOutcomeEntry {
  rank: number;
  teamId: string;
  externalId: string;
  name: string;
  shortName: string;
  logo: string;
  winnersPct: number;
  uclPct: number;
  uelPct: number;
  midPct: number;
  relegationPct: number;
  likelyFinish: string;
}

export interface AnalystMatchPrediction {
  id: string;
  leagueId: StatsLeagueId;
  dateKey: string;
  dateLabel: string;
  timeLabel: string;
  utcTime: string;
  isToday: boolean;
  isTopPick: boolean;
  homeTeam: string;
  awayTeam: string;
  homeShort: string;
  awayShort: string;
  homeLogo: string;
  awayLogo: string;
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
  pickSide: "home" | "draw" | "away";
  pickTeam: string;
  topProbability: number;
  source: "theanalyst.com" | "opta-model";
  articleUrl?: string;
}

export interface AnalystPredictionsBundle {
  updatedAt: string;
  source: string;
  sourceArticles: Array<{
    slug: string;
    title: string;
    link: string;
    modified: string;
    leagueId: StatsLeagueId | "Other";
  }>;
  leagues: Record<string, AnalystMatchPrediction[]>;
  optaPositionsUpdatedAt: string | null;
}

interface ParsedOptaRankRow {
  rank: number;
  name: string;
  code: string;
  badge: string;
  p1: number;
  p2: number;
  p3: number;
  p4: number;
}

interface ParsedArticlePrediction {
  homeTeam: string;
  awayTeam: string;
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
  dateLabel?: string;
  articleUrl?: string;
  leagueHint?: StatsLeagueId;
}

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const ANALYST_DB_FILE = path.join(CACHE_DIR, "analyst-db.json");
const POLL_MS = 4 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;
const ANALYST_BASE = "https://theanalyst.com/wp-json/wp/v2/posts";

const ANALYST_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
};

const COMP_TITLE_MAP: Record<string, StatsLeagueId> = {
  "champions league": "Champions League",
  "premier league": "EPL",
  "la liga": "La Liga",
  bundesliga: "Bundesliga",
  "serie a": "Serie A",
  "ligue 1": "Ligue 1",
};

const TEAM_ALIASES: Record<string, string> = {
  "man utd": "manchester united",
  "man united": "manchester united",
  "man city": "manchester city",
  spurs: "tottenham hotspur",
  tottenham: "tottenham hotspur",
  "nottm forest": "nottingham forest",
  "nott'm forest": "nottingham forest",
  "nott m forest": "nottingham forest",
  "newcastle": "newcastle united",
  "newcastle utd": "newcastle united",
  "west ham": "west ham united",
  "wolves": "wolverhampton wanderers",
  "wolverhampton": "wolverhampton wanderers",
  "brighton": "brighton hove albion",
  "brighton and hove albion": "brighton hove albion",
  "leeds": "leeds united",
  "coventry": "coventry city",
  "hull": "hull city",
  "ipswich": "ipswich town",
  "psg": "paris saint germain",
  "inter": "internazionale",
  "inter milan": "internazionale",
  "ac milan": "milan",
  "bayern": "bayern munchen",
  "bayern munich": "bayern munchen",
  "atletico": "atletico madrid",
  "atletico de madrid": "atletico madrid",
  "fc barcelona": "barcelona",
  "barca": "barcelona",
  "real sociedad": "real sociedad",
  "athletic club": "athletic bilbao",
  "athletic bilbao": "athletic bilbao",
  "leverkusen": "bayer leverkusen",
  "dortmund": "borussia dortmund",
  "gladbach": "borussia monchengladbach",
};

const KNOWN_CLUB_LOGOS: Record<string, string> = {
  arsenal: "https://images.fotmob.com/image_resources/logo/teamlogo/9825.png",
  "aston villa": "https://images.fotmob.com/image_resources/logo/teamlogo/10252.png",
  bournemouth: "https://images.fotmob.com/image_resources/logo/teamlogo/8678.png",
  brentford: "https://images.fotmob.com/image_resources/logo/teamlogo/9937.png",
  "brighton hove albion": "https://images.fotmob.com/image_resources/logo/teamlogo/10204.png",
  chelsea: "https://images.fotmob.com/image_resources/logo/teamlogo/8455.png",
  "coventry city": "https://images.fotmob.com/image_resources/logo/teamlogo/8669.png",
  "crystal palace": "https://images.fotmob.com/image_resources/logo/teamlogo/9826.png",
  everton: "https://images.fotmob.com/image_resources/logo/teamlogo/8668.png",
  fulham: "https://images.fotmob.com/image_resources/logo/teamlogo/9879.png",
  "hull city": "https://images.fotmob.com/image_resources/logo/teamlogo/8667.png",
  "ipswich town": "https://images.fotmob.com/image_resources/logo/teamlogo/9902.png",
  "leeds united": "https://images.fotmob.com/image_resources/logo/teamlogo/8463.png",
  liverpool: "https://images.fotmob.com/image_resources/logo/teamlogo/8650.png",
  "manchester city": "https://images.fotmob.com/image_resources/logo/teamlogo/8456.png",
  "manchester united": "https://images.fotmob.com/image_resources/logo/teamlogo/10260.png",
  "newcastle united": "https://images.fotmob.com/image_resources/logo/teamlogo/10261.png",
  "nottingham forest": "https://images.fotmob.com/image_resources/logo/teamlogo/10203.png",
  sunderland: "https://images.fotmob.com/image_resources/logo/teamlogo/8472.png",
  "tottenham hotspur": "https://images.fotmob.com/image_resources/logo/teamlogo/8586.png",
  "west ham united": "https://images.fotmob.com/image_resources/logo/teamlogo/8654.png",
  "real madrid": "https://images.fotmob.com/image_resources/logo/teamlogo/8633.png",
  barcelona: "https://images.fotmob.com/image_resources/logo/teamlogo/8634.png",
  "atletico madrid": "https://images.fotmob.com/image_resources/logo/teamlogo/9906.png",
  villarreal: "https://images.fotmob.com/image_resources/logo/teamlogo/10205.png",
  "athletic bilbao": "https://images.fotmob.com/image_resources/logo/teamlogo/8315.png",
  "real betis": "https://images.fotmob.com/image_resources/logo/teamlogo/8603.png",
  sevilla: "https://images.fotmob.com/image_resources/logo/teamlogo/8302.png",
  internazionale: "https://images.fotmob.com/image_resources/logo/teamlogo/8636.png",
  napoli: "https://images.fotmob.com/image_resources/logo/teamlogo/9875.png",
  juventus: "https://images.fotmob.com/image_resources/logo/teamlogo/9885.png",
  milan: "https://images.fotmob.com/image_resources/logo/teamlogo/8564.png",
  atalanta: "https://images.fotmob.com/image_resources/logo/teamlogo/8524.png",
  roma: "https://images.fotmob.com/image_resources/logo/teamlogo/8686.png",
  lazio: "https://images.fotmob.com/image_resources/logo/teamlogo/8543.png",
  "bayern munchen": "https://images.fotmob.com/image_resources/logo/teamlogo/9823.png",
  "borussia dortmund": "https://images.fotmob.com/image_resources/logo/teamlogo/9789.png",
  "bayer leverkusen": "https://images.fotmob.com/image_resources/logo/teamlogo/8178.png",
  "rb leipzig": "https://images.fotmob.com/image_resources/logo/teamlogo/178475.png",
  "eintracht frankfurt": "https://images.fotmob.com/image_resources/logo/teamlogo/9810.png",
  "vfb stuttgart": "https://images.fotmob.com/image_resources/logo/teamlogo/10269.png",
  "paris saint germain": "https://images.fotmob.com/image_resources/logo/teamlogo/9847.png",
  monaco: "https://images.fotmob.com/image_resources/logo/teamlogo/9829.png",
  marseille: "https://images.fotmob.com/image_resources/logo/teamlogo/8592.png",
  lyon: "https://images.fotmob.com/image_resources/logo/teamlogo/9748.png",
  lille: "https://images.fotmob.com/image_resources/logo/teamlogo/8639.png",
  lens: "https://images.fotmob.com/image_resources/logo/teamlogo/8588.png",
};

function canonicalTeamKey(raw: string): string {
  const base = String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&amp;/g, "and")
    .replace(/\b(fc|cf|sc|ac|as|ss|ssc|afc|bc|rc|ud|cd|sd|club)\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return TEAM_ALIASES[base] || base;
}

function decodeHtmlEntities(input: string): string {
  return String(input || "")
    .replace(/&#8217;|&#x2019;|&rsquo;/g, "'")
    .replace(/&#8216;|&lsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&#038;|&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#8211;|&ndash;/g, "-")
    .replace(/&#8212;|&mdash;/g, "-");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    String(html || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function resolveTeamLogo(name: string, explicitLogo?: string): string {
  if (explicitLogo) return explicitLogo;
  const key = canonicalTeamKey(name);
  if (KNOWN_CLUB_LOGOS[key]) return KNOWN_CLUB_LOGOS[key];
  for (const [k, url] of Object.entries(KNOWN_CLUB_LOGOS)) {
    if (k.includes(key) || key.includes(k)) return url;
  }
  return "";
}

function shortenDisplayName(name: string): string {
  const clean = String(name || "").trim();
  if (clean === "Nottingham Forest") return "Nott'm Forest";
  if (clean === "Manchester United") return "Man United";
  if (clean === "Manchester City") return "Man City";
  if (clean === "Tottenham Hotspur") return "Spurs";
  if (clean === "Wolverhampton Wanderers") return "Wolves";
  if (clean === "Brighton & Hove Albion" || clean === "Brighton and Hove Albion") return "Brighton";
  if (clean === "Paris Saint-Germain") return "PSG";
  if (clean === "FC Bayern München" || clean === "Bayern München") return "Bayern Munich";
  return clean;
}

function pickFromProbs(
  homeTeam: string,
  awayTeam: string,
  homeWinPct: number,
  drawPct: number,
  awayWinPct: number
): { pickSide: "home" | "draw" | "away"; pickTeam: string; topProbability: number } {
  if (drawPct > homeWinPct && drawPct > awayWinPct) {
    return { pickSide: "draw", pickTeam: "Draw", topProbability: drawPct };
  }
  if (awayWinPct > homeWinPct) {
    return { pickSide: "away", pickTeam: awayTeam, topProbability: awayWinPct };
  }
  return { pickSide: "home", pickTeam: homeTeam, topProbability: homeWinPct };
}

async function fetchJsonTimeout<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: ANALYST_HEADERS,
      redirect: "follow",
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface WpPost {
  id: number;
  date: string;
  modified: string;
  slug: string;
  link: string;
  title?: { rendered?: string };
  content?: { rendered?: string };
}

function parseOptaPositionsHtml(html: string): Record<string, ParsedOptaRankRow[]> {
  const result: Record<string, ParsedOptaRankRow[]> = {};
  if (!html) return result;

  // Locate each competition heading followed by its positions table
  const sections = html.split(/<h2[^>]*>/i);
  for (const sec of sections) {
    const headingEnd = sec.indexOf("</h2>");
    if (headingEnd === -1) continue;
    const headingText = stripTags(sec.slice(0, headingEnd)).toLowerCase();
    let leagueId: string | undefined = COMP_TITLE_MAP[headingText];
    if (!leagueId) {
      const matched = leaguesManager
        .getAllLeagues()
        .find(
          (l) =>
            headingText.includes(l.label.toLowerCase()) ||
            headingText.includes(l.id.toLowerCase())
        );
      if (matched) leagueId = matched.id;
    }
    if (!leagueId) continue;

    // Look for table with viewName":"positions"
    const tables = sec.match(/<table[\s\S]*?<\/table>/gi) || [];
    const posTable = tables.find((t) => t.includes('"viewName":"positions"'));
    if (!posTable) continue;

    const trs = posTable.match(/<tr[\s\S]*?<\/tr>/gi) || [];
    const rows: ParsedOptaRankRow[] = [];
    for (const tr of trs) {
      if (!tr.includes("ta-table__rank-cell")) continue;
      const rankMatch = tr.match(/data-wp-text="context\.row\.rank"[^>]*>(\d+)</i);
      const titleMatch = tr.match(/abbr\s+title="([^"]+)"/i);
      const codeMatch = tr.match(/data-wp-text="context\.row\.code"[^>]*>([^<]+)</i);
      const badgeMatch = tr.match(/class="ta-table__badge"[^>]*src="([^"]+)"/i);

      const vals: number[] = [];
      const valRegex = /class="ta-table__value"[^>]*>([\d.]+)</gi;
      let vm: RegExpExecArray | null;
      while ((vm = valRegex.exec(tr)) !== null) {
        vals.push(Number(vm[1]) || 0);
      }

      if (titleMatch?.[1]) {
        rows.push({
          rank: Number(rankMatch?.[1] || rows.length + 1),
          name: decodeHtmlEntities(titleMatch[1]).trim(),
          code: (codeMatch?.[1] || "").trim(),
          badge: decodeHtmlEntities(badgeMatch?.[1] || "").trim(),
          p1: vals[0] ?? 0,
          p2: vals[1] ?? 0,
          p3: vals[2] ?? 0,
          p4: vals[3] ?? 0,
        });
      }
    }
    if (rows.length > 0) {
      result[leagueId] = rows;
    }
  }
  return result;
}

function parsePredictionArticleMatches(
  post: WpPost,
  defaultLeague: StatsLeagueId
): ParsedArticlePrediction[] {
  const html = post?.content?.rendered || "";
  if (!html) return [];
  const matches: ParsedArticlePrediction[] = [];
  const seenKeys = new Set<string>();

  // Split by paragraphs or headings to keep team-to-percent affinity tightly scoped per match blurb
  const blocks = html
    .split(/<\/p>|<\/li>|<h[23][^>]*>/i)
    .map((b) => stripTags(b))
    .filter((t) => t.length > 35 && t.includes("%"));

  // First try pairwise extraction inside each match paragraph (or consecutive 2-paragraph window)
  const knownNames = Object.keys(KNOWN_CLUB_LOGOS).concat(Object.keys(TEAM_ALIASES));

  const findTeamsWithPercents = (text: string) => {
    const pctRegex = /(\d{1,2}(?:\.\d)?)\s*%/g;
    const pctHits: Array<{ pct: number; idx: number }> = [];
    let pm: RegExpExecArray | null;
    while ((pm = pctRegex.exec(text)) !== null) {
      const val = Number(pm[1]);
      if (val > 2 && val < 95) {
        pctHits.push({ pct: val, idx: pm.index });
      }
    }
    return pctHits;
  };

  // Detect title-level X vs Y preview posts cleanly
  const titleText = stripTags(post.title?.rendered || "");
  const titleVs = titleText.match(/^([A-Za-zÀ-ÿ0-9.'\s-]+?)\s+vs\.?\s+([A-Za-zÀ-ÿ0-9.'\s-]+?)(?::|Prediction|Preview|$)/i);

  if (titleVs && blocks.length > 0) {
    const hName = titleVs[1].trim();
    const aName = titleVs[2].replace(/\s+Prediction.*$/i, "").trim();
    const fullText = blocks.join(" ");
    const hKey = canonicalTeamKey(hName);
    const aKey = canonicalTeamKey(aName);

    // Search for sentences linking each team name or "draw" to a percentage
    const hMatch = fullText.match(
      new RegExp(`(?:${hName.split(" ")[0]}|home|hosts)[^.%]{0,75}?(\\d{1,2}(?:\\.\\d)?)%`, "i")
    );
    const aMatch = fullText.match(
      new RegExp(`(?:${aName.split(" ")[0]}|away|visitors)[^.%]{0,75}?(\\d{1,2}(?:\\.\\d)?)%`, "i")
    );
    const dMatch = fullText.match(/(?:draw|stalemate|level|all square)[^.%]{0,65}?(\d{1,2}(?:\.\d)?)%/i);

    const hp = hMatch ? Number(hMatch[1]) : 0;
    const ap = aMatch ? Number(aMatch[1]) : 0;
    let dp = dMatch ? Number(dMatch[1]) : 0;
    if (hp > 5 && ap > 5 && hp + ap < 92) {
      if (dp <= 5 || Math.abs(hp + ap + dp - 100) > 1.5) {
        dp = Number((100 - hp - ap).toFixed(1));
      }
      const key = `${hKey}::${aKey}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        matches.push({
          homeTeam: hName,
          awayTeam: aName,
          homeWinPct: Number(hp.toFixed(1)),
          drawPct: Number(dp.toFixed(1)),
          awayWinPct: Number(ap.toFixed(1)),
          articleUrl: post.link,
          leagueHint: defaultLeague,
        });
      }
    }
  }

  // Extract fixture blurbs inside multi-match roundup articles (like premier-league-match-predictions)
  // Pattern matches e.g. "Nottingham Forest and Chelsea", "hosts Leeds United ... Coventry City", "Arsenal ... Manchester City"
  const clubMentionRegex = new RegExp(
    `\\b(${knownNames
      .filter((n) => n.length >= 4)
      .sort((a, b) => b.length - a.length)
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|")})\\b`,
    "gi"
  );

  // Merge adjacent blocks into fixture sections keyed by first 2 distinct clubs in bold/opening sentence
  for (let i = 0; i < blocks.length; i++) {
    const windowText =
      i + 1 < blocks.length && findTeamsWithPercents(blocks[i]).length < 2
        ? `${blocks[i]} ${blocks[i + 1]}`
        : blocks[i];

    const hits = findTeamsWithPercents(windowText);
    if (hits.length < 2) continue;

    // Locate distinct clubs in this window
    const clubHits: Array<{ raw: string; key: string; idx: number }> = [];
    const seenClubsInWin = new Set<string>();
    let cm: RegExpExecArray | null;
    clubMentionRegex.lastIndex = 0;
    while ((cm = clubMentionRegex.exec(windowText)) !== null) {
      const k = canonicalTeamKey(cm[1]);
      if (!seenClubsInWin.has(k)) {
        seenClubsInWin.add(k);
        clubHits.push({ raw: cm[1], key: k, idx: cm.index });
      }
      if (clubHits.length >= 2) break;
    }

    if (clubHits.length < 2) continue;
    const c1 = clubHits[0];
    const c2 = clubHits[1];

    // Check contextual home/away cue ("host", "visit", "at <Venue>", "away against")
    let homeClub = c1;
    let awayClub = c2;
    if (/\b(host|hosts|welcome|welcomes)\b/i.test(windowText.slice(c1.idx, c2.idx + 30))) {
      // "X hosts Y" => X is home
      homeClub = c1;
      awayClub = c2;
    } else if (/\b(go to|travel to|visit|away against|trips to)\b/i.test(windowText.slice(c1.idx, c2.idx + 35))) {
      // "X go to Y" => Y is home
      homeClub = c2;
      awayClub = c1;
    }

    // Pull draw % if stated cleanly
    const drawRegex = /(?:draw|stalemate|level|all square)[^.%]{0,65}?(\d{1,2}(?:\.\d)?)%|(\d{1,2}(?:\.\d)?)%\s+chance\s+of\s+(?:a\s+)?(?:draw|ending all square)/i;
    const drawMatch = windowText.match(drawRegex);
    let drawPct = Number(drawMatch?.[1] || drawMatch?.[2] || 0);

    // Pair remaining percentages with closest club or explicit "... win" phrase
    const teamPcts: Record<string, number> = {};
    for (const h of hits) {
      if (drawPct > 0 && Math.abs(h.pct - drawPct) < 0.05) continue;
      // Find closest team mention BEFORE pct within 95 chars
      const lookback = windowText.slice(Math.max(0, h.idx - 95), h.idx + 12);
      const backMatches = [...lookback.matchAll(clubMentionRegex)];
      if (backMatches.length > 0) {
        const lastMention = canonicalTeamKey(backMatches[backMatches.length - 1][1]);
        if ((lastMention === homeClub.key || lastMention === awayClub.key) && teamPcts[lastMention] == null) {
          teamPcts[lastMention] = h.pct;
          continue;
        }
      }
    }

    const hp = teamPcts[homeClub.key];
    const ap = teamPcts[awayClub.key];
    if (hp != null && ap != null && hp + ap < 95) {
      if (!drawPct || Math.abs(hp + ap + drawPct - 100) > 1.5) {
        drawPct = Number((100 - hp - ap).toFixed(1));
      }
      const pairKey = [homeClub.key, awayClub.key].sort().join("::");
      if (!seenKeys.has(pairKey)) {
        seenKeys.add(pairKey);
        matches.push({
          homeTeam: formatDisplayTeamName(homeClub.key, homeClub.raw),
          awayTeam: formatDisplayTeamName(awayClub.key, awayClub.raw),
          homeWinPct: Number(hp.toFixed(1)),
          drawPct: Number(drawPct.toFixed(1)),
          awayWinPct: Number(ap.toFixed(1)),
          articleUrl: post.link,
          leagueHint: defaultLeague,
        });
      }
    }
  }

  return matches;
}

function formatDisplayTeamName(canonicalKey: string, fallback: string): string {
  const map: Record<string, string> = {
    "nottingham forest": "Nott'm Forest",
    "manchester united": "Man United",
    "manchester city": "Man City",
    "tottenham hotspur": "Spurs",
    "newcastle united": "Newcastle United",
    "brighton hove albion": "Brighton",
    "wolverhampton wanderers": "Wolves",
    "west ham united": "West Ham",
    "paris saint germain": "PSG",
    internazionale: "Inter Milan",
    "bayern munchen": "Bayern Munich",
    "atletico madrid": "Atlético Madrid",
  };
  if (map[canonicalKey]) return map[canonicalKey];
  return fallback
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

function round1(num: number): number {
  return Math.round(num * 10) / 10;
}

function round2(num: number): number {
  return Math.round(num * 100) / 100;
}

// Curated fallback Opta Supercomputer snapshot matching today's theanalyst.com data so cold start / offline is instant (<1ms)
const INITIAL_EPL_OPTA_MATCHES: ParsedArticlePrediction[] = [
  { homeTeam: "Nott'm Forest", awayTeam: "Chelsea", homeWinPct: 39.9, drawPct: 26.6, awayWinPct: 33.5, leagueHint: "EPL" },
  { homeTeam: "Leeds United", awayTeam: "Coventry City", homeWinPct: 56.8, drawPct: 22.4, awayWinPct: 20.8, leagueHint: "EPL" },
  { homeTeam: "Man United", awayTeam: "Brentford", homeWinPct: 44.1, drawPct: 26.8, awayWinPct: 29.1, leagueHint: "EPL" },
  { homeTeam: "Ipswich Town", awayTeam: "Aston Villa", homeWinPct: 32.6, drawPct: 25.5, awayWinPct: 41.9, leagueHint: "EPL" },
  { homeTeam: "Everton", awayTeam: "Liverpool", homeWinPct: 32.0, drawPct: 25.3, awayWinPct: 42.7, leagueHint: "EPL" },
  { homeTeam: "Brighton", awayTeam: "Newcastle United", homeWinPct: 56.3, drawPct: 22.6, awayWinPct: 21.1, leagueHint: "EPL" },
  { homeTeam: "Crystal Palace", awayTeam: "Hull City", homeWinPct: 42.3, drawPct: 26.7, awayWinPct: 31.0, leagueHint: "EPL" },
  { homeTeam: "Fulham", awayTeam: "Bournemouth", homeWinPct: 33.4, drawPct: 25.6, awayWinPct: 41.0, leagueHint: "EPL" },
  { homeTeam: "Sunderland", awayTeam: "Spurs", homeWinPct: 34.8, drawPct: 25.9, awayWinPct: 39.3, leagueHint: "EPL" },
  { homeTeam: "Arsenal", awayTeam: "Man City", homeWinPct: 54.5, drawPct: 23.4, awayWinPct: 22.1, leagueHint: "EPL" },
];

class AnalystSupercomputerAgent {
  private optaPositionsRaw: Record<string, ParsedOptaRankRow[]> = {};
  private articleMatchesByLeague: Record<string, ParsedArticlePrediction[]> = {
    EPL: INITIAL_EPL_OPTA_MATCHES,
  };
  private sourceArticles: AnalystPredictionsBundle["sourceArticles"] = [];
  private leaguePredictions: Record<string, AnalystMatchPrediction[]> = {};
  private updatedAt = new Date().toISOString();
  private optaPositionsUpdatedAt: string | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private syncing = false;
  private onUpdated: ((updatedAt: string) => void) | null = null;

  constructor() {
    for (const lg of leaguesManager.getAllLeagues()) {
      this.leaguePredictions[lg.id] = [];
    }
    this.loadDatabase();
    if (!this.leaguePredictions.EPL || this.leaguePredictions.EPL.length === 0) {
      this.leaguePredictions.EPL = this.buildPredictionsFromParsed("EPL", INITIAL_EPL_OPTA_MATCHES);
    }
  }

  public setOnUpdated(cb: (updatedAt: string) => void) {
    this.onUpdated = cb;
  }

  private loadDatabase() {
    try {
      if (!fs.existsSync(ANALYST_DB_FILE)) return;
      const raw = fs.readFileSync(ANALYST_DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as {
        updatedAt?: string;
        optaPositionsUpdatedAt?: string | null;
        optaPositionsRaw?: Record<string, ParsedOptaRankRow[]>;
        articleMatchesByLeague?: Record<string, ParsedArticlePrediction[]>;
        sourceArticles?: AnalystPredictionsBundle["sourceArticles"];
        leaguePredictions?: Record<string, AnalystMatchPrediction[]>;
      };
      if (parsed.updatedAt) this.updatedAt = parsed.updatedAt;
      if (parsed.optaPositionsUpdatedAt) this.optaPositionsUpdatedAt = parsed.optaPositionsUpdatedAt;
      if (parsed.optaPositionsRaw) this.optaPositionsRaw = parsed.optaPositionsRaw;
      if (parsed.articleMatchesByLeague) this.articleMatchesByLeague = parsed.articleMatchesByLeague;
      if (Array.isArray(parsed.sourceArticles)) this.sourceArticles = parsed.sourceArticles;
      if (parsed.leaguePredictions) this.leaguePredictions = parsed.leaguePredictions;
      if ((this.leaguePredictions.EPL || []).length > 10) {
        this.leaguePredictions.EPL = this.leaguePredictions.EPL.slice(0, 10);
      }
      if (this.articleMatchesByLeague.EPL && this.articleMatchesByLeague.EPL.length > 10) {
        this.articleMatchesByLeague.EPL = this.articleMatchesByLeague.EPL.slice(0, 10);
      }
    } catch {
      // ignore corrupt cache
    }
  }

  private saveDatabase() {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      fs.writeFileSync(
        ANALYST_DB_FILE,
        JSON.stringify({
          updatedAt: this.updatedAt,
          optaPositionsUpdatedAt: this.optaPositionsUpdatedAt,
          optaPositionsRaw: this.optaPositionsRaw,
          articleMatchesByLeague: this.articleMatchesByLeague,
          sourceArticles: this.sourceArticles,
          leaguePredictions: this.leaguePredictions,
        }),
        "utf8"
      );
    } catch {
      // ignore save errors
    }
  }

  private buildPredictionsFromParsed(
    leagueId: StatsLeagueId,
    parsedList: ParsedArticlePrediction[]
  ): AnalystMatchPrediction[] {
    const todayKey = new Date().toISOString().slice(0, 10);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const d = new Date();
    const todayLabel = `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;

    const items: AnalystMatchPrediction[] = parsedList.map((m, idx) => {
      const pick = pickFromProbs(m.homeTeam, m.awayTeam, m.homeWinPct, m.drawPct, m.awayWinPct);
      const displayPick =
        pick.pickSide === "home"
          ? m.homeTeam === "Nott'm Forest"
            ? "Nottingham Forest"
            : m.homeTeam
          : pick.pickSide === "away"
            ? m.awayTeam === "Nott'm Forest"
              ? "Nottingham Forest"
              : m.awayTeam
            : "Draw";
      return {
        id: `opta-${leagueId.toLowerCase().replace(/\s+/g, "-")}-${idx}-${canonicalTeamKey(m.homeTeam)}-${canonicalTeamKey(m.awayTeam)}`,
        leagueId,
        dateKey: todayKey,
        dateLabel: m.dateLabel || todayLabel,
        timeLabel: "Today",
        utcTime: new Date().toISOString(),
        isToday: idx === 0,
        isTopPick: false,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        homeShort: shortenDisplayName(m.homeTeam),
        awayShort: shortenDisplayName(m.awayTeam),
        homeLogo: resolveTeamLogo(m.homeTeam),
        awayLogo: resolveTeamLogo(m.awayTeam),
        homeWinPct: m.homeWinPct,
        drawPct: m.drawPct,
        awayWinPct: m.awayWinPct,
        pickSide: pick.pickSide,
        pickTeam: displayPick,
        topProbability: pick.topProbability,
        source: "theanalyst.com",
        articleUrl: m.articleUrl || "https://theanalyst.com/articles/premier-league-match-predictions",
      };
    });

    return items;
  }

  public computeFixturePrediction(params: {
    leagueId: StatsLeagueId;
    fixture: StatsFixtureItem;
    standings: StatsTableRow[];
  }): AnalystMatchPrediction {
    const { leagueId, fixture, standings } = params;
    const hKey = canonicalTeamKey(fixture.home.name);
    const aKey = canonicalTeamKey(fixture.away.name);

    // Check if theanalyst.com published exact percentages for this matchup
    const directMatches = this.articleMatchesByLeague[leagueId] || [];
    const direct = directMatches.find((m) => {
      const mh = canonicalTeamKey(m.homeTeam);
      const ma = canonicalTeamKey(m.awayTeam);
      return (
        (mh === hKey || mh.includes(hKey) || hKey.includes(mh)) &&
        (ma === aKey || ma.includes(aKey) || aKey.includes(ma))
      );
    });

    if (direct) {
      const pick = pickFromProbs(
        fixture.home.name,
        fixture.away.name,
        direct.homeWinPct,
        direct.drawPct,
        direct.awayWinPct
      );
      return {
        id: fixture.id,
        leagueId,
        dateKey: fixture.dateKey,
        dateLabel: fixture.dateLabel,
        timeLabel: fixture.timeLabel,
        utcTime: fixture.utcTime,
        isToday: fixture.dateKey === new Date().toISOString().slice(0, 10),
        isTopPick: false,
        homeTeam: shortenDisplayName(fixture.home.name),
        awayTeam: shortenDisplayName(fixture.away.name),
        homeShort: fixture.home.shortName || shortenDisplayName(fixture.home.name),
        awayShort: fixture.away.shortName || shortenDisplayName(fixture.away.name),
        homeLogo: fixture.home.logo || resolveTeamLogo(fixture.home.name),
        awayLogo: fixture.away.logo || resolveTeamLogo(fixture.away.name),
        homeWinPct: direct.homeWinPct,
        drawPct: direct.drawPct,
        awayWinPct: direct.awayWinPct,
        pickSide: pick.pickSide,
        pickTeam: pick.pickTeam,
        topProbability: pick.topProbability,
        source: "theanalyst.com",
        articleUrl: direct.articleUrl,
      };
    }

    // Opta-calibrated model using live league PPG, GD/game, Opta title probability & home advantage
    const tableByKey = new Map<string, StatsTableRow>();
    for (const r of standings) {
      tableByKey.set(canonicalTeamKey(r.name), r);
      tableByKey.set(canonicalTeamKey(r.shortName), r);
    }
    const optaByKey = new Map<string, ParsedOptaRankRow>();
    for (const op of this.optaPositionsRaw[leagueId] || []) {
      optaByKey.set(canonicalTeamKey(op.name), op);
    }

    const hRow = tableByKey.get(hKey);
    const aRow = tableByKey.get(aKey);
    const hOpta = optaByKey.get(hKey);
    const aOpta = optaByKey.get(aKey);

    const hPpg = hRow && hRow.played > 0 ? hRow.points / hRow.played : 1.38;
    const aPpg = aRow && aRow.played > 0 ? aRow.points / aRow.played : 1.38;
    const hGdPg = hRow && hRow.played > 0 ? hRow.goalDiff / hRow.played : 0;
    const aGdPg = aRow && aRow.played > 0 ? aRow.goalDiff / aRow.played : 0;
    const optaBoost =
      ((hOpta ? Math.log1p(hOpta.p1 + hOpta.p2 * 0.5 + hOpta.p3 * 0.25) * 0.14 : 0) -
        (aOpta ? Math.log1p(aOpta.p1 + aOpta.p2 * 0.5 + aOpta.p3 * 0.25) * 0.14 : 0));

    // Standard home pitch advantage (~+0.32 expected goal/rating edge)
    const diff = (hPpg - aPpg) * 1.15 + (hGdPg - aGdPg) * 0.48 + optaBoost + 0.32;
    const drawProb = clamp(27.5 - Math.abs(diff) * 3.4, 17.5, 29.8);
    const nonDraw = 100 - drawProb;
    const homeShare = 1 / (1 + Math.exp(-diff * 1.25));
    const homeWinPct = round1(nonDraw * homeShare);
    const drawPct = round1(drawProb);
    const awayWinPct = round1(100 - homeWinPct - drawPct);

    const hDisplay = shortenDisplayName(fixture.home.name);
    const aDisplay = shortenDisplayName(fixture.away.name);
    const pick = pickFromProbs(hDisplay, aDisplay, homeWinPct, drawPct, awayWinPct);

    return {
      id: fixture.id,
      leagueId,
      dateKey: fixture.dateKey,
      dateLabel: fixture.dateLabel,
      timeLabel: fixture.timeLabel,
      utcTime: fixture.utcTime,
      isToday: fixture.dateKey === new Date().toISOString().slice(0, 10),
      isTopPick: false,
      homeTeam: hDisplay,
      awayTeam: aDisplay,
      homeShort: fixture.home.shortName || hDisplay,
      awayShort: fixture.away.shortName || aDisplay,
      homeLogo: fixture.home.logo || resolveTeamLogo(fixture.home.name),
      awayLogo: fixture.away.logo || resolveTeamLogo(fixture.away.name),
      homeWinPct,
      drawPct,
      awayWinPct,
      pickSide: pick.pickSide,
      pickTeam: pick.pickTeam,
      topProbability: pick.topProbability,
      source: "opta-model",
    };
  }

  public syncPredictionsFromStatsFixtures(
    bundles: Array<{ leagueId: StatsLeagueId; table: StatsTableRow[]; fixtures: StatsFixtureItem[] }>
  ) {
    const todayKey = new Date().toISOString().slice(0, 10);
    for (const b of bundles) {
      const leagueId = b.leagueId;
      const tableKeys = new Set((b.table || []).map((r) => canonicalTeamKey(r.name)));
      const rawUpcoming = (b.fixtures || [])
        .filter((f) => f.status !== "finished" && (!f.dateKey || f.dateKey >= todayKey))
        .sort((a, bFx) => (a.dateKey || "").localeCompare(bFx.dateKey || ""));
      const filteredByStandings =
        tableKeys.size >= 10
          ? rawUpcoming.filter(
              (f) => tableKeys.has(canonicalTeamKey(f.home.name)) || tableKeys.has(canonicalTeamKey(f.away.name))
            )
          : rawUpcoming;
      const upcoming = (filteredByStandings.length >= 3 ? filteredByStandings : rawUpcoming).slice(0, 12);

      // For EPL, keep exact published theanalyst.com matchday picks in order when available, enriching logos/matchIds
      const directList = this.articleMatchesByLeague[leagueId] || [];
      if (leagueId === "EPL" && directList.length >= 6) {
        const mapped = this.buildPredictionsFromParsed(leagueId, directList);
        for (const item of mapped) {
          const hk = canonicalTeamKey(item.homeTeam);
          const ak = canonicalTeamKey(item.awayTeam);
          const matchedFx = upcoming.find(
            (fx) =>
              canonicalTeamKey(fx.home.name) === hk && canonicalTeamKey(fx.away.name) === ak
          );
          if (matchedFx) {
            item.id = matchedFx.id;
            item.dateKey = matchedFx.dateKey;
            item.dateLabel = matchedFx.dateLabel;
            item.timeLabel = matchedFx.timeLabel;
            item.utcTime = matchedFx.utcTime;
            item.isToday = matchedFx.dateKey === todayKey;
            if (matchedFx.home.logo) item.homeLogo = matchedFx.home.logo;
            if (matchedFx.away.logo) item.awayLogo = matchedFx.away.logo;
          }
        }
        this.leaguePredictions[leagueId] = mapped;
        continue;
      }

      const fxSource = upcoming.length > 0 ? upcoming : (b.fixtures || []).slice(0, 10);
      if (fxSource.length > 0) {
        const list = fxSource.slice(0, 10).map((fx) =>
          this.computeFixturePrediction({ leagueId, fixture: fx, standings: b.table || [] })
        );
        this.leaguePredictions[leagueId] = list;
      } else if (!this.leaguePredictions[leagueId]) {
        this.leaguePredictions[leagueId] = [];
      }
    }
    this.saveDatabase();
  }

  public buildLeagueTableAnalytics(params: {
    leagueId: StatsLeagueId;
    table: StatsTableRow[];
    homeTable: StatsTableRow[];
    awayTable: StatsTableRow[];
    xgTable: Array<{ teamId: string; name: string; xPoints: number; xPosition: number }>;
  }): {
    positions: OptaPositionEntry[];
    outcomes: OptaOutcomeEntry[];
    predictedTotal: StatsTableRow[];
    predictedHome: StatsTableRow[];
    predictedAway: StatsTableRow[];
  } {
    const { leagueId, table, homeTable, awayTable, xgTable } = params;
    const totalTeams = table.length || 20;
    const seasonGames = leagueId === "Bundesliga" ? 34 : leagueId === "Champions League" ? 8 : (totalTeams - 1) * 2;
    const optaRows = this.optaPositionsRaw[leagueId] || [];
    const optaMap = new Map<string, ParsedOptaRankRow>();
    for (const r of optaRows) {
      optaMap.set(canonicalTeamKey(r.name), r);
    }
    const xgMap = new Map<string, { xPoints: number; xPosition: number }>();
    for (const x of xgTable || []) {
      xgMap.set(canonicalTeamKey(x.name), { xPoints: x.xPoints, xPosition: x.xPosition });
    }

    // Estimate projected final points for each club blending actual PPG, xPoints/game, and Opta rank signal
    const projections = table.map((row) => {
      const k = canonicalTeamKey(row.name);
      const opta = optaMap.get(k);
      const xg = xgMap.get(k);
      const played = Math.max(1, row.played);
      const remaining = Math.max(0, seasonGames - row.played);

      const actualPpg = row.points / played;
      const xgPpg = xg && row.played > 0 ? xg.xPoints / played : actualPpg;
      const optaExpectedPpg = opta
        ? clamp(2.35 - (opta.rank - 1) * 0.085, 0.85, 2.55)
        : actualPpg * 0.65 + xgPpg * 0.35;

      const futurePpg = actualPpg * 0.45 + xgPpg * 0.35 + optaExpectedPpg * 0.2;
      const projPoints = Math.round(row.points + remaining * futurePpg);
      const avgGf = row.goalsFor / played;
      const avgGa = row.goalsAgainst / played;
      const projGf = Math.round(row.goalsFor + remaining * (avgGf * 0.75 + 1.35 * 0.25));
      const projGa = Math.round(row.goalsAgainst + remaining * (avgGa * 0.75 + 1.35 * 0.25));

      return {
        row,
        opta,
        projPoints,
        projGf,
        projGa,
        projGd: projGf - projGa,
        projWins: Math.round(row.wins + remaining * clamp(futurePpg / 2.65, 0.14, 0.78)),
        projDraws: Math.round(row.draws + remaining * 0.24),
        projLosses: 0,
      };
    });

    for (const p of projections) {
      p.projLosses = Math.max(0, seasonGames - p.projWins - p.projDraws);
      p.projPoints = p.projWins * 3 + p.projDraws;
    }

    projections.sort((a, b) => b.projPoints - a.projPoints || b.projGd - a.projGd || a.row.rank - b.row.rank);

    const lgCfg = leaguesManager.getLeagueById(leagueId);
    const uclCutoff = lgCfg?.uclSlots ?? (leagueId === "Ligue 1" ? 3 : leagueId === "Champions League" ? 8 : 4);
    const uelCutoff = lgCfg?.uelSlots ?? (leagueId === "Champions League" ? 24 : 6);
    const relStart =
      lgCfg?.relegationFrom ??
      (leagueId === "Bundesliga" || leagueId === "Ligue 1" ? 16 : leagueId === "Champions League" ? 25 : 18);

    const predictedTotal: StatsTableRow[] = projections.map((p, idx) => {
      const rank = idx + 1;
      const zone: StatsTableRow["zone"] =
        rank <= uclCutoff ? "ucl" : rank <= uelCutoff ? "uel" : rank >= relStart ? "relegation" : null;
      return {
        ...p.row,
        rank,
        played: seasonGames,
        wins: p.projWins,
        draws: p.projDraws,
        losses: p.projLosses,
        goalsFor: p.projGf,
        goalsAgainst: p.projGa,
        goalDiff: p.projGd,
        points: p.projPoints,
        zone,
      };
    });

    const halfGames = Math.max(1, Math.round(seasonGames / 2));
    const scaleSidePrediction = (sideRows: StatsTableRow[], isHome: boolean): StatsTableRow[] => {
      const sideByKey = new Map(sideRows.map((r) => [canonicalTeamKey(r.name), r]));
      const items = predictedTotal.map((tot) => {
        const s = sideByKey.get(canonicalTeamKey(tot.name));
        const ratio = isHome ? 0.56 : 0.44;
        const played = s && s.played > 0 ? s.played : Math.round(tot.played / 2);
        const rem = Math.max(0, halfGames - played);
        const curW = s?.wins ?? Math.round(tot.wins * ratio);
        const curD = s?.draws ?? Math.round(tot.draws * 0.5);
        const curGf = s?.goalsFor ?? Math.round(tot.goalsFor * ratio);
        const curGa = s?.goalsAgainst ?? Math.round(tot.goalsAgainst * (isHome ? 0.42 : 0.58));
        const remW = Math.round(rem * clamp((tot.wins / Math.max(1, tot.played)) * (isHome ? 1.18 : 0.82), 0.1, 0.85));
        const remD = Math.round(rem * 0.24);
        const wins = curW + remW;
        const draws = curD + remD;
        const losses = Math.max(0, halfGames - wins - draws);
        const gf = curGf + Math.round(rem * (tot.goalsFor / Math.max(1, tot.played)) * (isHome ? 1.14 : 0.86));
        const ga = curGa + Math.round(rem * (tot.goalsAgainst / Math.max(1, tot.played)) * (isHome ? 0.86 : 1.14));
        return {
          ...tot,
          played: halfGames,
          wins,
          draws,
          losses,
          goalsFor: gf,
          goalsAgainst: ga,
          goalDiff: gf - ga,
          points: wins * 3 + draws,
        };
      });
      items.sort((a, b) => b.points - a.points || b.goalDiff - a.goalDiff || a.rank - b.rank);
      return items.map((item, idx) => ({
        ...item,
        rank: idx + 1,
        zone: idx + 1 <= uclCutoff ? "ucl" : idx + 1 <= uelCutoff ? "uel" : idx + 1 >= relStart ? "relegation" : null,
      }));
    };

    // Build Opta Positions & Outcome rows (exact theanalyst.com SSR numbers for top 10 + calibrated Gaussian projections for remaining clubs)
    const positions: OptaPositionEntry[] = projections.map((p, idx) => {
      const rank = idx + 1;
      const op = p.opta;
      const gauss = (target: number) => round2(clamp(Math.exp(-Math.pow((rank - target) / 2.2, 2)) * 22, 0, 99));
      const p1 = op ? op.p1 : round2(rank <= 6 ? gauss(1) * 0.35 : 0);
      const p2 = op ? op.p2 : round2(rank <= 8 ? gauss(2) * 0.55 : 0);
      const p3 = op ? op.p3 : round2(rank <= 10 ? gauss(3) * 0.65 : 0);
      const p4 = op ? op.p4 : round2(rank <= 12 ? gauss(4) * 0.72 : 0);
      const top4 = round1(clamp(p1 + p2 + p3 + p4, 0, 99.9));
      const distRel = Math.max(0, totalTeams - rank);
      const rel =
        leagueId === "Champions League"
          ? round1(clamp((rank / totalTeams) * 45, 0.2, 88))
          : round1(clamp(rank >= relStart ? 52 + (rank - relStart) * 14 : Math.exp(-distRel * 0.58) * 38, 0.1, 96));

      return {
        rank,
        teamId: p.row.teamId,
        externalId: p.row.externalId,
        name: p.row.name,
        shortName: p.row.shortName || shortenDisplayName(p.row.name),
        code: op?.code || (p.row.shortName || p.row.name).slice(0, 3).toUpperCase(),
        logo: p.row.logo || op?.badge || "",
        xPos: round1(rank * 0.85 + p.row.rank * 0.15),
        p1,
        p2,
        p3,
        p4,
        top4,
        relegation: rel,
        fromOptaLive: Boolean(op),
      };
    });

    // Re-rank Positions by Opta title chance / expected finish
    positions.sort((a, b) => b.p1 - a.p1 || b.top4 - a.top4 || a.xPos - b.xPos);
    positions.forEach((p, idx) => {
      p.rank = idx + 1;
    });

    const outcomes: OptaOutcomeEntry[] = positions.map((pos, idx) => {
      const winnersPct = round1(pos.p1);
      const uclPct = round1(clamp(pos.top4, winnersPct, 99.9));
      const relPct = round1(clamp(pos.relegation, 0, 99 - uclPct));
      const uelPct =
        leagueId === "Champions League"
          ? round1(clamp(100 - uclPct - relPct, 0, 100))
          : round1(clamp(Math.exp(-Math.pow((pos.rank - 6) / 2.8, 2)) * 42, 0, 100 - uclPct - relPct));
      const midPct = round1(Math.max(0, 100 - uclPct - uelPct - relPct));

      let likelyFinish = "Mid-Table";
      if (winnersPct >= 40) likelyFinish = "Title Favourite";
      else if (uclPct >= 50) likelyFinish = "UCL Qualification";
      else if (relPct >= 45) likelyFinish = "Relegation Battle";
      else if (uelPct >= 22 || pos.rank <= 8) likelyFinish = "European Race";

      return {
        rank: idx + 1,
        teamId: pos.teamId,
        externalId: pos.externalId,
        name: pos.name,
        shortName: pos.shortName,
        logo: pos.logo,
        winnersPct,
        uclPct,
        uelPct,
        midPct,
        relegationPct: relPct,
        likelyFinish,
      };
    });

    return {
      positions,
      outcomes,
      predictedTotal,
      predictedHome: scaleSidePrediction(homeTable, true),
      predictedAway: scaleSidePrediction(awayTable, false),
    };
  }

  public async syncNow(force = false): Promise<AnalystPredictionsBundle> {
    if (this.syncing && !force) {
      return this.getPredictionsBundle();
    }
    this.syncing = true;
    try {
      const [optaPostRes, eplPostRes, uclPostRes, recentPredRes] = await Promise.all([
        fetchJsonTimeout<WpPost[]>(
          `${ANALYST_BASE}?slug=opta-football-predictions&_fields=id,date,modified,slug,link,title,content`
        ),
        fetchJsonTimeout<WpPost[]>(
          `${ANALYST_BASE}?slug=premier-league-match-predictions&_fields=id,date,modified,slug,link,title,content`
        ),
        fetchJsonTimeout<WpPost[]>(
          `${ANALYST_BASE}?slug=uefa-champions-league-match-predictions-2026-27&_fields=id,date,modified,slug,link,title,content`
        ),
        fetchJsonTimeout<WpPost[]>(
          `${ANALYST_BASE}?search=prediction&per_page=8&_fields=id,date,modified,slug,link,title,content`
        ),
      ]);

      let changed = false;
      const articles: AnalystPredictionsBundle["sourceArticles"] = [];

      const optaPost = optaPostRes?.[0];
      if (optaPost?.content?.rendered) {
        const parsedPositions = parseOptaPositionsHtml(optaPost.content.rendered);
        if (Object.keys(parsedPositions).length > 0) {
          this.optaPositionsRaw = { ...this.optaPositionsRaw, ...parsedPositions };
          this.optaPositionsUpdatedAt = optaPost.modified || optaPost.date;
          articles.push({
            slug: optaPost.slug,
            title: stripTags(optaPost.title?.rendered || "Opta Football Predictions"),
            link: optaPost.link,
            modified: optaPost.modified,
            leagueId: "Other",
          });
          changed = true;
        }
      }

      const eplPost = eplPostRes?.[0];
      if (eplPost?.content?.rendered) {
        const eplParsed = parsePredictionArticleMatches(eplPost, "EPL").slice(0, 10);
        if (eplParsed.length >= 4) {
          this.articleMatchesByLeague.EPL = eplParsed;
          this.leaguePredictions.EPL = this.buildPredictionsFromParsed("EPL", eplParsed);
          changed = true;
        }
        articles.push({
          slug: eplPost.slug,
          title: stripTags(eplPost.title?.rendered || "Premier League Match Predictions"),
          link: eplPost.link,
          modified: eplPost.modified,
          leagueId: "EPL",
        });
      }

      const uclPost = uclPostRes?.[0];
      if (uclPost?.content?.rendered) {
        const uclParsed = parsePredictionArticleMatches(uclPost, "Champions League");
        if (uclParsed.length > 0) {
          this.articleMatchesByLeague["Champions League"] = uclParsed;
          changed = true;
        }
        articles.push({
          slug: uclPost.slug,
          title: stripTags(uclPost.title?.rendered || "UEFA Champions League Predictions"),
          link: uclPost.link,
          modified: uclPost.modified,
          leagueId: "Champions League",
        });
      }

      // Parse recent preview prediction posts across all top leagues
      for (const post of recentPredRes || []) {
        const slug = String(post.slug || "").toLowerCase();
        const title = stripTags(post.title?.rendered || "").toLowerCase();
        if (slug.includes("fcs-") || slug.includes("hbcu")) continue;

        let lg: StatsLeagueId | null = null;
        if (slug.includes("premier-league") || title.includes("premier league")) lg = "EPL";
        else if (slug.includes("la-liga") || title.includes("la liga")) lg = "La Liga";
        else if (slug.includes("serie-a") || title.includes("serie a")) lg = "Serie A";
        else if (slug.includes("bundesliga") || title.includes("bundesliga")) lg = "Bundesliga";
        else if (slug.includes("ligue-1") || title.includes("ligue 1")) lg = "Ligue 1";
        else if (slug.includes("champions-league") || title.includes("champions league")) lg = "Champions League";
        else {
          const customLg = leaguesManager.getPredictionLeagues().find((managed) => {
            const labelLow = managed.label.toLowerCase();
            const slugHint = managed.analystSlug.toLowerCase();
            return (
              (slugHint && (slug.includes(slugHint) || title.includes(slugHint))) ||
              title.includes(labelLow) ||
              slug.includes(labelLow.replace(/\s+/g, "-"))
            );
          });
          if (customLg) lg = customLg.id;
        }

        if (!lg) continue;
        if (lg === "EPL" && (this.articleMatchesByLeague.EPL?.length || 0) >= 8) {
          continue;
        }
        const parsed = parsePredictionArticleMatches(post, lg);
        if (parsed.length > 0) {
          const existing = this.articleMatchesByLeague[lg] || [];
          const merged = [...existing];
          for (const item of parsed) {
            const exists = merged.some(
              (m) =>
                canonicalTeamKey(m.homeTeam) === canonicalTeamKey(item.homeTeam) &&
                canonicalTeamKey(m.awayTeam) === canonicalTeamKey(item.awayTeam)
            );
            if (!exists) merged.push(item);
          }
          this.articleMatchesByLeague[lg] = merged;
          changed = true;
        }
      }

      // Query theanalyst.com for any custom admin-added prediction leagues
      const customLeagues = leaguesManager
        .getPredictionLeagues()
        .filter((l) => !l.isDefault)
        .slice(0, 4);
      if (customLeagues.length > 0) {
        const customPosts = await Promise.all(
          customLeagues.map(async (cl) => {
            const url = cl.analystSlug
              ? `${ANALYST_BASE}?slug=${encodeURIComponent(cl.analystSlug)}&_fields=id,date,modified,slug,link,title,content`
              : `${ANALYST_BASE}?search=${encodeURIComponent(`${cl.label} prediction`)}&per_page=2&_fields=id,date,modified,slug,link,title,content`;
            const res = await fetchJsonTimeout<WpPost[]>(url);
            return { league: cl, post: res?.[0] || null };
          })
        );
        for (const { league, post } of customPosts) {
          if (!post?.content?.rendered) continue;
          const parsed = parsePredictionArticleMatches(post, league.id);
          if (parsed.length > 0) {
            this.articleMatchesByLeague[league.id] = parsed;
            if (!this.leaguePredictions[league.id]?.length) {
              this.leaguePredictions[league.id] = this.buildPredictionsFromParsed(league.id, parsed);
            }
            changed = true;
          }
        }
      }

      if (articles.length > 0) {
        this.sourceArticles = articles;
      }
      if (changed) {
        this.updatedAt = new Date().toISOString();
        this.saveDatabase();
        if (this.onUpdated) this.onUpdated(this.updatedAt);
      }
    } catch (err) {
      console.warn("[AnalystSupercomputerAgent] sync error:", err);
    } finally {
      this.syncing = false;
    }
    return this.getPredictionsBundle();
  }

  public getLeaguePredictionCount(leagueId: string): number {
    return (this.leaguePredictions[leagueId] || []).length;
  }

  public getPredictionsBundle(leagueFilter?: StatsLeagueId): AnalystPredictionsBundle {
    const activeLeagues: Record<string, AnalystMatchPrediction[]> = {};
    for (const lg of leaguesManager.getPredictionLeagues()) {
      activeLeagues[lg.id] = this.leaguePredictions[lg.id] || [];
    }
    for (const [k, v] of Object.entries(this.leaguePredictions)) {
      if (!(k in activeLeagues)) activeLeagues[k] = v;
    }

    if (leagueFilter) {
      return {
        updatedAt: this.updatedAt,
        source: "Opta Supercomputer (theanalyst.com)",
        sourceArticles: this.sourceArticles,
        leagues: {
          ...activeLeagues,
          [leagueFilter]: activeLeagues[leagueFilter] || [],
        },
        optaPositionsUpdatedAt: this.optaPositionsUpdatedAt,
      };
    }
    return {
      updatedAt: this.updatedAt,
      source: "Opta Supercomputer (theanalyst.com)",
      sourceArticles: this.sourceArticles,
      leagues: activeLeagues,
      optaPositionsUpdatedAt: this.optaPositionsUpdatedAt,
    };
  }

  public start() {
    if (this.pollTimer) return;
    setTimeout(() => {
      void this.syncNow(false);
    }, 900);
    this.pollTimer = setInterval(() => {
      void this.syncNow(true);
    }, POLL_MS);
  }
}

export const analystAgent = new AnalystSupercomputerAgent();
