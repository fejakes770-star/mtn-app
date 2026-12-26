import fs from "fs";
import path from "path";

export interface DiscoveredStaffMember {
  id: string;
  externalId: string;
  name: string;
  shortName: string;
  memberType: "coach" | "staff";
  staffRole: string;
  nationality: string;
  countryCode: string;
  age: number | null;
  dateOfBirth: string;
  photoUrl: string;
  bioSummary: string;
  coachStats?: {
    matches: number;
    wins: number;
    draws: number;
    losses: number;
    winPercentage?: number;
    pointsPerGame?: number;
  };
  careerHistory?: Array<{
    season: string;
    team: string;
    role?: string;
    matches?: number;
    wins?: number;
    draws?: number;
    losses?: number;
  }>;
}

interface StaffCacheEntry {
  parserVersion?: number;
  syncedAt: string;
  photoBackfilledAt?: string;
  wikiTitle: string;
  members: DiscoveredStaffMember[];
}

const STAFF_PARSER_VERSION = 3;
const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const STAFF_CACHE_FILE = path.join(CACHE_DIR, "staff-cache.json");
const SIX_DAYS_MS = 6 * 24 * 60 * 60 * 1000;
const PHOTO_RETRY_MS = 2 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;

const WIKI_UA = "MyFootballNewsBot/1.0 (https://myfootballnews.app; contact@myfootballnews.app)";
const FOTMOB_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
};

const CLUB_WIKI_SLUG_ALIASES: Record<string, string> = {
  "epl-man-utd": "Manchester_United_F.C.",
  "epl-man-city": "Manchester_City_F.C.",
  "epl-liverpool": "Liverpool_F.C.",
  "epl-arsenal": "Arsenal_F.C.",
  "epl-chelsea": "Chelsea_F.C.",
  "epl-tottenham": "Tottenham_Hotspur_F.C.",
  "epl-newcastle": "Newcastle_United_F.C.",
  "epl-aston-villa": "Aston_Villa_F.C.",
  "epl-west-ham": "West_Ham_United_F.C.",
  "epl-brighton": "Brighton_&_Hove_Albion_F.C.",
  "epl-fulham": "Fulham_F.C.",
  "epl-everton": "Everton_F.C.",
  "epl-leicester": "Leicester_City_F.C.",
  "epl-nottm-forest": "Nottingham_Forest_F.C.",
  "epl-brentford": "Brentford_F.C.",
  "epl-bournemouth": "AFC_Bournemouth",
  "epl-crystal-palace": "Crystal_Palace_F.C.",
  "epl-southampton": "Southampton_F.C.",
  "epl-wolves": "Wolverhampton_Wanderers_F.C.",
  "epl-ipswich-town": "Ipswich_Town_F.C.",
  "epl-leeds": "Leeds_United_F.C.",
  "epl-burnley": "Burnley_F.C.",
  "epl-sunderland": "Sunderland_A.F.C.",
  "laliga-real-madrid": "Real_Madrid_CF",
  "laliga-fc-barcelona": "FC_Barcelona",
  "laliga-atletico-madrid": "Atlético_Madrid",
  "laliga-athletic-club": "Athletic_Bilbao",
  "laliga-real-sociedad": "Real_Sociedad",
  "laliga-villarreal-cf": "Villarreal_CF",
  "laliga-real-betis": "Real_Betis",
  "laliga-sevilla-fc": "Sevilla_FC",
  "laliga-valencia-cf": "Valencia_CF",
  "seriea-inter-milan": "Inter_Milan",
  "seriea-ac-milan": "AC_Milan",
  "seriea-juventus": "Juventus_FC",
  "seriea-napoli": "SSC_Napoli",
  "seriea-atalanta": "Atalanta_BC",
  "seriea-roma": "AS_Roma",
  "seriea-lazio": "SS_Lazio",
  "bl-bayern-munich": "FC_Bayern_Munich",
  "bl-borussia-dortmund": "Borussia_Dortmund",
  "bl-rb-leipzig": "RB_Leipzig",
  "bl-bayer-leverkusen": "Bayer_04_Leverkusen",
  "bl-eintracht-frankfurt": "Eintracht_Frankfurt",
  "l1-psg": "Paris_Saint-Germain_F.C.",
  "l1-marseille": "Olympique_de_Marseille",
  "l1-monaco": "AS_Monaco_FC",
  "l1-lyon": "Olympique_Lyonnais",
  "spl-al-nassr": "Al-Nassr_FC",
  "spl-al-hilal": "Al-Hilal_SFC",
  "spl-al-ittihad": "Al-Ittihad_Club_(Jeddah)",
  "spl-al-ahli": "Al-Ahli_Saudi_FC",
  "mls-inter-miami": "Inter_Miami_CF",
  "tr-galatasaray": "Galatasaray_S.K._(football)",
  "tr-fenerbahce": "Fenerbahçe_S.K._(football)",
  "pt-benfica": "S.L._Benfica",
  "pt-porto": "FC_Porto",
  "pt-sporting": "Sporting_CP",
  "nl-ajax": "AFC_Ajax",
  "nl-psv": "PSV_Eindhoven",
};

const DEMONYM_TO_COUNTRY: Record<string, { country: string; code: string }> = {
  spanish: { country: "Spain", code: "ESP" },
  portuguese: { country: "Portugal", code: "POR" },
  german: { country: "Germany", code: "GER" },
  english: { country: "England", code: "ENG" },
  british: { country: "England", code: "ENG" },
  scottish: { country: "Scotland", code: "SCO" },
  welsh: { country: "Wales", code: "WAL" },
  french: { country: "France", code: "FRA" },
  italian: { country: "Italy", code: "ITA" },
  dutch: { country: "Netherlands", code: "NED" },
  belgian: { country: "Belgium", code: "BEL" },
  brazilian: { country: "Brazil", code: "BRA" },
  argentine: { country: "Argentina", code: "ARG" },
  argentinian: { country: "Argentina", code: "ARG" },
  american: { country: "United States", code: "USA" },
  mexican: { country: "Mexico", code: "MEX" },
  turkish: { country: "Turkey", code: "TUR" },
  saudi: { country: "Saudi Arabia", code: "KSA" },
  emirati: { country: "UAE", code: "UAE" },
  qatari: { country: "Qatar", code: "QAT" },
  egyptian: { country: "Egypt", code: "EGY" },
  nigerian: { country: "Nigeria", code: "NGA" },
  moroccan: { country: "Morocco", code: "MAR" },
  swedish: { country: "Sweden", code: "SWE" },
  norwegian: { country: "Norway", code: "NOR" },
  danish: { country: "Denmark", code: "DEN" },
  croatian: { country: "Croatia", code: "CRO" },
  polish: { country: "Poland", code: "POL" },
  ukrainian: { country: "Ukraine", code: "UKR" },
  swiss: { country: "Switzerland", code: "SUI" },
  austrian: { country: "Austria", code: "AUT" },
  irish: { country: "Ireland", code: "IRL" },
  japanese: { country: "Japan", code: "JPN" },
  south_korean: { country: "South Korea", code: "KOR" },
  uruguayan: { country: "Uruguay", code: "URU" },
  colombian: { country: "Colombia", code: "COL" },
  chilean: { country: "Chile", code: "CHI" },
  australian: { country: "Australia", code: "AUS" },
};

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  spain: "ESP",
  portugal: "POR",
  germany: "GER",
  england: "ENG",
  "united kingdom": "ENG",
  scotland: "SCO",
  wales: "WAL",
  france: "FRA",
  italy: "ITA",
  netherlands: "NED",
  belgium: "BEL",
  brazil: "BRA",
  argentina: "ARG",
  "united states": "USA",
  mexico: "MEX",
  turkey: "TUR",
  türkiye: "TUR",
  "saudi arabia": "KSA",
  "united arab emirates": "UAE",
  uae: "UAE",
  qatar: "QAT",
  egypt: "EGY",
  nigeria: "NGA",
  morocco: "MAR",
  tunisia: "TUN",
  senegal: "SEN",
  cameroon: "CMR",
  sweden: "SWE",
  norway: "NOR",
  denmark: "DEN",
  croatia: "CRO",
  poland: "POL",
  ukraine: "UKR",
  switzerland: "SUI",
  austria: "AUT",
  ireland: "IRL",
  "republic of ireland": "IRL",
  japan: "JPN",
  "south korea": "KOR",
  uruguay: "URU",
  colombia: "COL",
  chile: "CHI",
  australia: "AUS",
  greece: "GRE",
  serbia: "SRB",
  russia: "RUS",
  canada: "CAN",
};

const NON_PERSON_ROLE_REGEX =
  /coordinator|director|chairman|president|ceo|chief|officer|manager|coach|owner|analyst|physio|doctor|scout|head of|secretary|representative/i;

function normalizeNameKey(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(value: string): string {
  return normalizeNameKey(value).replace(/\s+/g, "-");
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html)
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\[\d+\]|\[note \d+\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function computeAge(dobStr?: string): number | null {
  if (!dobStr) return null;
  const ts = Date.parse(dobStr);
  if (Number.isNaN(ts)) return null;
  const dob = new Date(ts);
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const mDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 16 && age <= 99 ? age : null;
}

function parseBornDateFromText(extract: string): string {
  const dmy = extract.match(
    /\bborn\s+(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i
  );
  if (dmy) {
    const parsed = Date.parse(`${dmy[2]} ${dmy[1]}, ${dmy[3]} UTC`);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  }
  const mdy = extract.match(
    /\bborn\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i
  );
  if (mdy) {
    const parsed = Date.parse(`${mdy[1]} ${mdy[2]}, ${mdy[3]} UTC`);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  }
  return "";
}

function parseCountryFromText(text: string): { country: string; code: string } {
  const lower = text.toLowerCase();
  for (const [demonym, meta] of Object.entries(DEMONYM_TO_COUNTRY)) {
    const token = demonym.replace("_", " ");
    if (
      new RegExp(
        `\\bis an?\\s+${token}\\b|\\b${token}\\s+(?:former|football|soccer|businessman|executive|coach|manager)`,
        "i"
      ).test(lower)
    ) {
      return meta;
    }
  }
  for (const [countryName, code] of Object.entries(COUNTRY_NAME_TO_CODE)) {
    if (lower.includes(countryName)) {
      const titled = countryName.replace(/\b\w/g, (c) => c.toUpperCase());
      return { country: titled, code };
    }
  }
  return { country: "", code: "" };
}

function cleanWikiPersonName(raw: string): string {
  return decodeHtmlEntities(raw)
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[()[\]]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isLikelyHumanName(name: string): boolean {
  const clean = name.trim();
  if (clean.length < 3 || clean.length > 52) return false;
  const lower = clean.toLowerCase();
  const banned = [
    "vacant",
    "tbc",
    "tbd",
    "none",
    "unknown",
    "n/a",
    "last updated",
    "updated",
    "limited",
    "holdings",
    "group",
    "corporation",
    "company",
    "foundation",
    "city of",
    "government",
    "supporters",
    "consortium",
    "investment",
    "sports",
    "management",
    "inc.",
    "llc",
    "ltd",
    "s.a.",
    "plc",
    "gmbh",
    "family",
    "blueco",
    "red football",
    "shareholder",
    "partners",
    "fenway",
    "ineos",
    "suning",
    "oaktree",
    "elliott",
    "redbird",
    "clearlake",
    "katar",
    "qatar",
    "pif",
  ];
  if (banned.some((b) => lower.includes(b))) return false;
  if (NON_PERSON_ROLE_REGEX.test(lower)) return false;
  if (/^\d/.test(clean)) return false;
  if (
    /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(
      lower
    ) &&
    /\d/.test(lower)
  ) {
    return false;
  }
  return /[a-zA-Z\u00C0-\u024F]/.test(clean);
}

function matchesPersonName(candidateTitle: string, targetName: string): boolean {
  const normCand = normalizeNameKey(candidateTitle.replace(/\([^)]*\)/g, ""));
  const normTarget = normalizeNameKey(targetName);
  if (!normCand || !normTarget) return false;
  if (normCand === normTarget) return true;
  const targetTokens = normTarget.split(" ").filter((t) => t.length >= 2);
  if (targetTokens.length === 0) return false;
  if (targetTokens.length === 1) return normCand.split(" ").includes(targetTokens[0]);
  return (
    targetTokens.every((t) => normCand.split(" ").includes(t)) ||
    (normCand.includes(targetTokens[0]) && normCand.includes(targetTokens[targetTokens.length - 1]))
  );
}

function isCoachRoleText(roleText: string): boolean {
  const lower = roleText.toLowerCase();
  if (/head of|director|scout|talent|recruitment|operations|commercial/i.test(lower)) {
    return false;
  }
  return (
    /\b(?:head coach|first[- ]team manager|caretaker manager|interim manager|assistant|goalkeep|fitness|condition|set[- ]piece|technical coach|first[- ]team coach|coach|physio|doctor|sports?\s*science|analyst)\b/i.test(
      lower
    ) || /^manager$/i.test(lower.trim())
  );
}

function normalizeStaffRole(rawRole: string, kindHint: "coach" | "staff"): string {
  const clean = rawRole.replace(/[:\-]+$/, "").replace(/\s+/g, " ").trim();
  const lower = clean.toLowerCase();
  if (kindHint === "coach") {
    if (
      (/\bhead coach\b/i.test(lower) || /^(?:first[- ]team )?manager$/i.test(lower)) &&
      !/assistant/i.test(lower)
    ) {
      return "Head Coach";
    }
    if (/first[- ]team coach/i.test(lower)) return "First-Team Coach";
    if (/assistant/i.test(lower)) return "Assistant Coach";
    if (/goalkeep/i.test(lower)) return "Goalkeeper Coach";
    if (/fitness|condition|physical|strength/i.test(lower)) return "Fitness Coach";
    if (/set[- ]piece/i.test(lower)) return "Set-Piece Coach";
    if (/sports?\s*science/i.test(lower)) return "Sports Sciences";
    if (/analyst/i.test(lower)) return "Head Analyst";
    if (/doctor|medic|physio/i.test(lower)) return "Medical Staff";
    if (/technical/i.test(lower)) return "Technical Coach";
    return clean.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/Coaches$/i, "Coach");
  }
  if (/chairman|chairperson/i.test(lower)) return "Chairman";
  if (/president/i.test(lower)) return "Chairman";
  if (/chief executive|\bceo\b/i.test(lower)) return "Chief Executive";
  if (/sporting director/i.test(lower)) return "Sporting Director";
  if (/director of football|football director/i.test(lower)) return "Director of Football";
  if (/technical director/i.test(lower)) return "Technical Director";
  if (/managing director/i.test(lower)) return "Managing Director";
  if (/general director|general manager/i.test(lower)) return "General Director";
  if (/coordinator/i.test(lower)) return "Football Coordinator";
  if (/owner/i.test(lower)) return "Principal Owner";
  return clean.replace(/\b\w/g, (c) => c.toUpperCase());
}

async function fetchTextTimeout(url: string, headers: Record<string, string>): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal, headers, redirect: "follow" });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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

async function checkImageOk(url: string): Promise<boolean> {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (/\.svg(?:\?|$)/i.test(url)) return false;
  const isWiki = /wikimedia\.org|wikipedia\.org/i.test(url);
  const headers = isWiki
    ? { "User-Agent": WIKI_UA, Accept: "image/*,*/*;q=0.8" }
    : { ...FOTMOB_HEADERS, Accept: "image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8" };

  const inspectRes = (res: Response): boolean => {
    if (!res.ok) return false;
    const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    return ct.startsWith("image/") && !ct.includes("svg");
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const headRes = await fetch(url, {
      method: "HEAD",
      signal: controller.signal,
      headers,
      redirect: "follow",
    });
    if (inspectRes(headRes)) return true;
    if (headRes.status === 405 || headRes.status === 403 || headRes.ok) {
      const getRes = await fetch(url, {
        method: "GET",
        signal: controller.signal,
        headers: { ...headers, Range: "bytes=0-1024" },
        redirect: "follow",
      });
      return inspectRes(getRes);
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

interface RawParsedMember {
  name: string;
  role: string;
  memberType: "coach" | "staff";
  wikiHref: string;
  countryHint: string;
}

class ClubStaffAgent {
  private cache: Map<string, StaffCacheEntry> = new Map();
  private inFlight: Map<string, Promise<DiscoveredStaffMember[]>> = new Map();
  private photoLookupInFlight: Map<string, Promise<string>> = new Map();

  constructor() {
    this.loadCache();
  }

  private loadCache() {
    try {
      if (!fs.existsSync(STAFF_CACHE_FILE)) return;
      const raw = fs.readFileSync(STAFF_CACHE_FILE, "utf8");
      const parsed = JSON.parse(raw) as Record<string, StaffCacheEntry>;
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (v && Array.isArray(v.members)) {
            this.cache.set(k, v);
          }
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  private saveCache() {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      const obj: Record<string, StaffCacheEntry> = {};
      for (const [k, v] of this.cache.entries()) {
        obj[k] = v;
      }
      fs.writeFileSync(STAFF_CACHE_FILE, JSON.stringify(obj), "utf8");
    } catch {
      // Ignore write error
    }
  }

  private async resolveClubWikiTitle(clubId: string, clubName: string): Promise<string | null> {
    if (clubId && CLUB_WIKI_SLUG_ALIASES[clubId]) {
      return CLUB_WIKI_SLUG_ALIASES[clubId];
    }

    const candidates = [
      clubName.replace(/\s+/g, "_"),
      `${clubName.replace(/\s+/g, "_")}_F.C.`,
      `FC_${clubName.replace(/\s+/g, "_")}`,
      `${clubName.replace(/\s+/g, "_")}_FC`,
    ];

    for (const slug of candidates) {
      interface WikiSummary {
        title?: string;
        description?: string;
        extract?: string;
        type?: string;
      }
      const summary = await fetchJsonTimeout<WikiSummary>(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`,
        { "User-Agent": WIKI_UA }
      );
      if (!summary || summary.type === "disambiguation") continue;
      const desc = `${summary.description || ""} ${summary.extract || ""}`.toLowerCase();
      if (/football|soccer|club|la liga|premier league|serie a|bundesliga|ligue 1/i.test(desc)) {
        return summary.title ? summary.title.replace(/\s+/g, "_") : slug;
      }
    }
    return null;
  }

  private extractFlagCountryFromHtml(fragment: string): string {
    const altMatch = fragment.match(/\balt="([^"]{2,40})"/i);
    if (altMatch?.[1] && COUNTRY_NAME_TO_CODE[altMatch[1].trim().toLowerCase()]) {
      return altMatch[1].trim();
    }
    const titleMatch = fragment.match(/\btitle="([^"]{2,40})"/i);
    if (titleMatch?.[1] && COUNTRY_NAME_TO_CODE[titleMatch[1].trim().toLowerCase()]) {
      return titleMatch[1].trim();
    }
    const flagIconMatch = fragment.match(/\{\{flag\s*icon\|([A-Z]{2,3})/i);
    if (flagIconMatch?.[1]) {
      return flagIconMatch[1].toUpperCase();
    }
    return "";
  }

  private parseClubHtmlForStaff(html: string): RawParsedMember[] {
    const results: RawParsedMember[] = [];
    const seen = new Set<string>();

    const pushMember = (raw: RawParsedMember) => {
      let role = raw.role;
      let candidateName = raw.name;

      // Handle reversed cells like name="Football coordinator (Bojan Krkić)"
      const parenMatch = candidateName.match(/^([^()]{4,45})\s*\(([^()]{3,45})\)$/);
      if (parenMatch && NON_PERSON_ROLE_REGEX.test(parenMatch[1]) && isLikelyHumanName(parenMatch[2])) {
        role = normalizeStaffRole(parenMatch[1], raw.memberType);
        candidateName = parenMatch[2];
      }

      const cleaned = cleanWikiPersonName(candidateName);
      if (!isLikelyHumanName(cleaned)) return;
      const key = `${raw.memberType}:${normalizeNameKey(cleaned)}`;
      if (seen.has(key)) return;
      seen.add(key);
      results.push({ ...raw, name: cleaned, role });
    };

    // 1. Parse Infobox for Chairman / President / CEO / Sporting Director / Principal Owner
    const infoboxMatch = html.match(/<table[^>]*class="[^"]*infobox[^"]*"[^>]*>[\s\S]*?<\/table>/i);
    if (infoboxMatch) {
      const rows = [...infoboxMatch[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
      for (const r of rows) {
        const th = stripTags(r[1].match(/<th[^>]*>([\s\S]*?)<\/th>/i)?.[1] || "");
        const tdHtml = r[1].match(/<td[^>]*>([\s\S]*?)<\/td>/i)?.[1] || "";
        if (!th || !tdHtml) continue;
        if (!/chairman|president|owner|chief executive|\bceo\b|sporting director|director of football/i.test(th)) {
          continue;
        }
        const links = [...tdHtml.matchAll(/<a[^>]+href="\.\/([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
        if (links.length > 0) {
          for (const lk of links) {
            const href = decodeURIComponent(lk[1]);
            const name = stripTags(lk[2]);
            if (isLikelyHumanName(name)) {
              pushMember({
                name,
                role: normalizeStaffRole(th, "staff"),
                memberType: "staff",
                wikiHref: href,
                countryHint: "",
              });
            }
          }
        } else {
          const text = stripTags(tdHtml);
          for (const part of text.split(/[,/•\n]+/)) {
            if (isLikelyHumanName(part)) {
              pushMember({
                name: part,
                role: normalizeStaffRole(th, "staff"),
                memberType: "staff",
                wikiHref: "",
                countryHint: "",
              });
            }
          }
        }
      }
    }

    // Helper: parse a <table class="wikitable"> block handling rowspan cleanly
    const parseWikitable = (tableHtml: string, memberType: "coach" | "staff") => {
      const trs = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
      let carriedRole = "";
      let remainingRowspan = 0;

      for (let i = 0; i < trs.length; i++) {
        const rowInner = trs[i][1];
        if (rowInner.includes("<th") && !rowInner.includes("<td")) continue;
        const cells = [...rowInner.matchAll(/<t[dh]((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/t[dh]>/gi)];
        if (cells.length === 0) continue;

        let roleText = "";
        let personCellHtml = "";

        if (remainingRowspan > 0 && cells.length === 1) {
          roleText = carriedRole;
          personCellHtml = cells[0][2];
          remainingRowspan -= 1;
        } else if (cells.length >= 2) {
          const c0Attrs = cells[0][1] || "";
          const c0Text = stripTags(cells[0][2]);
          const c1Text = stripTags(cells[1][2]);
          const c0LooksRole = NON_PERSON_ROLE_REGEX.test(c0Text);
          const c1LooksRole = NON_PERSON_ROLE_REGEX.test(c1Text);
          if ((c0LooksRole && !c1LooksRole) || !c1Text) {
            roleText = c0Text;
            personCellHtml = cells[1][2];
            const rs = c0Attrs.match(/rowspan="(\d+)"/i);
            if (rs) {
              carriedRole = roleText;
              remainingRowspan = Math.max(0, Number(rs[1]) - 1);
            }
          } else {
            roleText = c1Text;
            personCellHtml = cells[0][2];
          }
        }

        if (!roleText || !personCellHtml) continue;
        if (/last updated|updated|source/i.test(roleText)) continue;

        let resolvedType: "coach" | "staff" = memberType;
        if (isCoachRoleText(roleText)) {
          resolvedType = "coach";
        } else if (/chairman|president|director|ceo|owner|chief|managing|coordinator/i.test(roleText)) {
          resolvedType = "staff";
        }

        const fragments = personCellHtml.split(/<br\s*\/?>/i);
        for (const frag of fragments) {
          const countryHint =
            this.extractFlagCountryFromHtml(frag) || this.extractFlagCountryFromHtml(personCellHtml);
          let wikiHref = "";
          let personName = "";
          for (const lk of frag.matchAll(/<a[^>]+href="\.\/([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
            const href = decodeURIComponent(lk[1]);
            const txt = stripTags(lk[2]);
            if (href.startsWith("File:") || txt.length < 2) continue;
            wikiHref = href;
            personName = txt;
            break;
          }
          if (!personName) {
            personName = stripTags(frag);
          }

          pushMember({
            name: personName,
            role: normalizeStaffRole(roleText, resolvedType),
            memberType: resolvedType,
            wikiHref,
            countryHint,
          });
        }
      }
    };

    const parseSectionListsAndDataMw = (sectionHtml: string, defaultType: "coach" | "staff") => {
      for (const li of sectionHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
        const inner = li[1];
        const plain = stripTags(inner);
        const colonIdx = plain.indexOf(":");
        if (colonIdx <= 1 || colonIdx > 55) continue;
        const rolePart = plain.slice(0, colonIdx).trim();
        const namePart = plain.slice(colonIdx + 1).trim();
        if (/ambassador|source|website|last updated|updated|note/i.test(rolePart)) continue;
        const kind: "coach" | "staff" = isCoachRoleText(rolePart)
          ? "coach"
          : /director|chairman|president|ceo|chief|owner|coordinator/i.test(rolePart)
            ? "staff"
            : defaultType;
        let wikiHref = "";
        let linkText = "";
        for (const lk of inner.matchAll(/<a[^>]+href="\.\/([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
          const href = decodeURIComponent(lk[1]);
          const txt = stripTags(lk[2]);
          if (href.startsWith("File:") || txt.length < 2) continue;
          wikiHref = href;
          linkText = txt;
          break;
        }
        const countryHint = this.extractFlagCountryFromHtml(inner);
        for (const piece of namePart.split(/,\s*(?=[A-Z])|;\s*/)) {
          pushMember({
            name: piece,
            role: normalizeStaffRole(rolePart, kind),
            memberType: kind,
            wikiHref: linkText && piece.includes(linkText) ? wikiHref : "",
            countryHint,
          });
        }
      }

      for (const mwAttr of sectionHtml.matchAll(/data-mw='([^']+)'/gi)) {
        const rawMw = decodeHtmlEntities(mwAttr[1]);
        if (!rawMw.includes("* ")) continue;
        const lines = rawMw.split(/\\n|\n/);
        for (const line of lines) {
          const m = line.match(/^\*\s*([^:]+):\s*(.+)$/);
          if (!m) continue;
          const rolePart = m[1].trim();
          if (/ambassador|source|website|owner\b/i.test(rolePart) && !/principal owner/i.test(rolePart)) {
            continue;
          }
          const kind: "coach" | "staff" = isCoachRoleText(rolePart)
            ? "coach"
            : /director|chairman|president|ceo|chief|owner|coordinator/i.test(rolePart)
              ? "staff"
              : defaultType;
          const valRaw = m[2].replace(/&lt;ref[\s\S]*$/i, "").replace(/<ref[\s\S]*$/i, "");
          const wikiLinks = [...valRaw.matchAll(/\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g)];
          if (wikiLinks.length > 0) {
            for (const wl of wikiLinks) {
              const target = wl[1].trim().replace(/\s+/g, "_");
              const label = (wl[2] || wl[1]).trim();
              pushMember({
                name: label,
                role: normalizeStaffRole(rolePart, kind),
                memberType: kind,
                wikiHref: target,
                countryHint: "",
              });
            }
          } else {
            const plainVal = valRaw.replace(/\[[^\]]+\]/g, "").trim();
            if (isLikelyHumanName(plainVal)) {
              pushMember({
                name: plainVal,
                role: normalizeStaffRole(rolePart, kind),
                memberType: kind,
                wikiHref: "",
                countryHint: "",
              });
            }
          }
        }
      }
    };

    const sectionHeadingRegex =
      /<h[234][^>]*>(?:<[^>]+>)*([^<]*(?:technical|coaching|medical|club officials|management|board|front office)[^<]*)(?:<\/[^>]+>)*<\/h[234]>/gi;
    const matches = [...html.matchAll(sectionHeadingRegex)];
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const heading = m[1].toLowerCase();
      const start = (m.index || 0) + m[0].length;
      const rest = html.slice(start, start + 14000);
      const nextH2 = rest.search(/<h2[^>]*>/i);
      const chunk = nextH2 >= 0 ? rest.slice(0, nextH2) : rest;
      const defaultType: "coach" | "staff" = /official|board|management|front office/i.test(heading)
        ? "staff"
        : "coach";

      for (const tbl of chunk.matchAll(/<table[^>]*class="[^"]*wikitable[^"]*"[^>]*>([\s\S]*?)<\/table>/gi)) {
        parseWikitable(tbl[0], defaultType);
      }
      parseSectionListsAndDataMw(chunk, defaultType);
    }

    return results;
  }

  private async lookupFotmobPerson(
    name: string,
    memberType: "coach" | "staff",
    clubName: string,
    role: string
  ): Promise<{
    externalId: string;
    photoUrl: string;
    age: number | null;
    dateOfBirth: string;
    nationality: string;
    countryCode: string;
    coachStats?: DiscoveredStaffMember["coachStats"];
    careerHistory?: DiscoveredStaffMember["careerHistory"];
  } | null> {
    interface SuggestGroup {
      suggestions?: Array<{
        type?: string;
        id?: string;
        name?: string;
        isCoach?: boolean;
        teamName?: string;
      }>;
    }
    interface FotmobPersonData {
      birthDate?: { utcTime?: string };
      playerInformation?: Array<{ title?: string; value?: { fallback?: string | number } }>;
      coachStats?: {
        activeCareerEntry?: {
          teamName?: string;
          matches?: number;
          wins?: number;
          draws?: number;
          losses?: number;
        };
        historicalCareerEntries?: Array<{
          teamName?: string;
          startDate?: { utcTime?: string };
          matches?: number;
          wins?: number;
          draws?: number;
          losses?: number;
          winPercentage?: number;
          pointsPerGame?: number;
        }>;
      };
    }

    const groups = await fetchJsonTimeout<SuggestGroup[]>(
      `https://www.fotmob.com/api/data/search/suggest?hits=8&lang=en&term=${encodeURIComponent(name)}`,
      FOTMOB_HEADERS
    );
    if (!Array.isArray(groups)) return null;

    const candidates = groups
      .flatMap((g) => g.suggestions || [])
      .filter((s) => s.type === "player" && s.id && matchesPersonName(s.name || "", name));

    if (candidates.length === 0) return null;

    const ordered = [
      ...candidates.filter((c) => Boolean(c.isCoach)),
      ...candidates.filter((c) => !c.isCoach),
    ];

    for (const cand of ordered.slice(0, 3)) {
      const extId = String(cand.id);
      const pd = await fetchJsonTimeout<FotmobPersonData>(
        `https://www.fotmob.com/api/data/playerData?id=${encodeURIComponent(extId)}`,
        FOTMOB_HEADERS
      );

      let age: number | null = null;
      let dateOfBirth = "";
      let nationality = "";
      let countryCode = "";
      if (pd?.birthDate?.utcTime) {
        dateOfBirth = String(pd.birthDate.utcTime).slice(0, 10);
        age = computeAge(dateOfBirth);
      }
      for (const info of pd?.playerInformation || []) {
        const t = (info.title || "").toLowerCase();
        const v = info.value?.fallback != null ? String(info.value.fallback) : "";
        if (!age && t === "age" && /^\d+$/.test(v)) age = Number(v);
        if (!nationality && t === "country" && v) {
          nationality = v;
          countryCode = COUNTRY_NAME_TO_CODE[v.toLowerCase()] || "";
        }
      }

      // Guard: if candidate isn't marked as coach and has no coachStats, only accept retired/senior former players (age >= 29)
      if (!cand.isCoach && !pd?.coachStats && age !== null && age < 29) {
        continue;
      }

      const candidatePhoto = `https://images.fotmob.com/image_resources/playerimages/${extId}.png`;
      const photoOk = await checkImageOk(candidatePhoto);

      let coachStats: DiscoveredStaffMember["coachStats"] = undefined;
      let careerHistory: DiscoveredStaffMember["careerHistory"] = undefined;

      if (pd?.coachStats?.activeCareerEntry) {
        const a = pd.coachStats.activeCareerEntry;
        const matches = Number(a.matches || 0);
        const wins = Number(a.wins || 0);
        const draws = Number(a.draws || 0);
        const losses = Number(a.losses || 0);
        coachStats = {
          matches,
          wins,
          draws,
          losses,
          winPercentage: matches > 0 ? Math.round((wins / matches) * 100) : undefined,
          pointsPerGame: matches > 0 ? Number(((wins * 3 + draws) / matches).toFixed(2)) : undefined,
        };
      }
      if (Array.isArray(pd?.coachStats?.historicalCareerEntries)) {
        careerHistory = pd.coachStats.historicalCareerEntries.slice(0, 8).map((h) => ({
          season: h.startDate?.utcTime ? String(h.startDate.utcTime).slice(0, 4) : "Spell",
          team: h.teamName || clubName,
          role,
          matches: h.matches,
          wins: h.wins,
          draws: h.draws,
          losses: h.losses,
        }));
      }

      if (photoOk || memberType === "coach") {
        return {
          externalId: extId,
          photoUrl: photoOk ? candidatePhoto : "",
          age,
          dateOfBirth,
          nationality,
          countryCode,
          coachStats,
          careerHistory,
        };
      }
    }
    return null;
  }

  private async lookupWikipediaPhotoAndMeta(
    name: string,
    wikiHref: string,
    clubName: string
  ): Promise<{
    photoUrl: string;
    bioSummary: string;
    dateOfBirth: string;
    age: number | null;
    nationality: string;
    countryCode: string;
  }> {
    let photoUrl = "";
    let bioSummary = "";
    let dateOfBirth = "";
    let age: number | null = null;
    let nationality = "";
    let countryCode = "";

    const clubToken = normalizeNameKey(clubName)
      .split(" ")
      .filter((t) => t.length >= 4 && !/club|real|city|united|athletic|sporting/i.test(t))[0];

    const isRelevantPersonSummary = (
      title: string,
      desc: string,
      extract: string,
      trustedSlug: boolean
    ): boolean => {
      if (!trustedSlug && !matchesPersonName(title, name)) return false;
      const haystack = `${desc} ${extract}`.toLowerCase();
      if (/album|song|film|television|politician|mayor|poet|painter|chemist|physics|river|village|municipality|station/i.test(desc.toLowerCase())) {
        return false;
      }
      return (
        trustedSlug ||
        /football|soccer|coach|manager|goalkeeper|defender|midfielder|forward|chairman|president|executive|director|businessman|billionaire|financier|entrepreneur|fútbol|futbol|entrena|entraîneur|allenatore|fußball|futebol/i.test(
          haystack
        ) ||
        (clubToken ? haystack.includes(clubToken) : false)
      );
    };

    const extractInfoboxPortraitFromHtml = async (lang: string, slug: string): Promise<string> => {
      const pHtml = await fetchTextTimeout(
        `https://${lang}.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(slug)}`,
        { "User-Agent": WIKI_UA }
      );
      if (!pHtml) return "";

      if (!dateOfBirth) {
        const bday = pHtml.match(/class="bday"[^>]*>(\d{4}-\d{2}-\d{2})</)?.[1];
        if (bday) {
          dateOfBirth = bday;
          age = computeAge(bday);
        }
      }

      const infobox = pHtml.match(/<table[^>]*class="[^"]*infobox[^"]*"[^>]*>[\s\S]*?<\/table>/i)?.[0];
      if (!infobox) return "";
      for (const imgMatch of infobox.matchAll(/<img[^>]+src="([^"]+)"[^>]*>/gi)) {
        const rawSrc = imgMatch[1] || "";
        const fullTag = imgMatch[0] || "";
        if (
          /\.svg|flag_of|commons-logo|question_book|ambox|padlock|edit-icon|crystal_clear|star_icon|nuvola|kit_/i.test(
            rawSrc
          )
        ) {
          continue;
        }
        const widthMatch = fullTag.match(/\bwidth="(\d+)"/i);
        if (widthMatch && Number(widthMatch[1]) < 60) continue;
        const normalized = rawSrc.startsWith("//")
          ? `https:${rawSrc}`
          : rawSrc.startsWith("http")
            ? rawSrc
            : "";
        if (normalized && (await checkImageOk(normalized))) {
          return normalized;
        }
      }
      return "";
    };

    const inspectWikiLang = async (lang: string, slugCandidate: string, trustedSlug: boolean) => {
      interface WikiSummary {
        title?: string;
        description?: string;
        thumbnail?: { source?: string };
        extract?: string;
        type?: string;
      }
      const wSum = await fetchJsonTimeout<WikiSummary>(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slugCandidate)}`,
        { "User-Agent": WIKI_UA }
      );
      if (!wSum || wSum.type === "disambiguation") return;
      const desc = wSum.description || "";
      const extract = wSum.extract || "";
      if (!isRelevantPersonSummary(wSum.title || slugCandidate, desc, extract, trustedSlug)) return;

      if (!bioSummary && extract && lang === "en") bioSummary = extract;
      if (!dateOfBirth && extract && lang === "en") {
        const born = parseBornDateFromText(extract);
        if (born) {
          dateOfBirth = born;
          age = computeAge(born);
        }
      }
      if (!nationality && extract && lang === "en") {
        const parsedCountry = parseCountryFromText(extract);
        if (parsedCountry.country) {
          nationality = parsedCountry.country;
          countryCode = parsedCountry.code || countryCode;
        }
      }

      if (!photoUrl && wSum.thumbnail?.source) {
        const src = wSum.thumbnail.source;
        if (!/\.svg/i.test(src) && (await checkImageOk(src))) {
          photoUrl = src;
        }
      }
      if (!photoUrl) {
        const infoboxPhoto = await extractInfoboxPortraitFromHtml(lang, slugCandidate);
        if (infoboxPhoto) photoUrl = infoboxPhoto;
      }
    };

    const initialSlug = wikiHref || name.replace(/\s+/g, "_");
    await inspectWikiLang("en", initialSlug, Boolean(wikiHref));

    if (!photoUrl) {
      // Search Wikipedia via MediaWiki search across English & club-region languages
      const langsToCheck = ["en", "es", "pt", "ca", "de", "fr", "it", "nl", "tr"];
      for (const lang of langsToCheck) {
        interface MwSearchRes {
          query?: { search?: Array<{ title?: string; snippet?: string }> };
        }
        const searchTerms =
          lang === "en" ? [`${name} football`, `${name} ${clubName}`, name] : [name];
        for (const term of searchTerms) {
          const sr = await fetchJsonTimeout<MwSearchRes>(
            `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srlimit=3&format=json&srsearch=${encodeURIComponent(term)}`,
            { "User-Agent": WIKI_UA }
          );
          const hits = sr?.query?.search || [];
          for (const h of hits) {
            if (!h.title || !matchesPersonName(h.title, name)) continue;
            await inspectWikiLang(lang, h.title.replace(/\s+/g, "_"), false);
            if (photoUrl) break;
          }
          if (photoUrl) break;
        }
        if (photoUrl) break;
      }
    }

    return { photoUrl, bioSummary, dateOfBirth, age, nationality, countryCode };
  }

  private async lookupTheSportsDbPerson(name: string, clubName = ""): Promise<string> {
    interface TsdbResponse {
      player?: Array<{
        strPlayer?: string;
        strTeam?: string;
        strSport?: string;
        strCutout?: string | null;
        strThumb?: string | null;
        strRender?: string | null;
      }> | null;
    }
    const cleanName = String(name || "").trim();
    if (!cleanName) return "";
    const res = await fetchJsonTimeout<TsdbResponse>(
      `https://www.thesportsdb.com/api/v1/json/3/searchplayers.php?p=${encodeURIComponent(cleanName)}`,
      FOTMOB_HEADERS
    );
    const list = Array.isArray(res?.player) ? res.player : [];
    const normClub = normalizeNameKey(clubName);
    const ordered = list
      .filter((p) => matchesPersonName(p.strPlayer || "", cleanName) && (!p.strSport || /soccer|football/i.test(p.strSport)))
      .sort((a, b) => {
        const aTeam = normClub && normalizeNameKey(a.strTeam || "").includes(normClub) ? 1 : 0;
        const bTeam = normClub && normalizeNameKey(b.strTeam || "").includes(normClub) ? 1 : 0;
        return bTeam - aTeam;
      });

    for (const p of ordered.slice(0, 3)) {
      const candidates = [p.strCutout, p.strThumb, p.strRender].filter(
        (u): u is string => typeof u === "string" && /^https?:\/\//i.test(u)
      );
      for (const candidate of candidates) {
        if (await checkImageOk(candidate)) {
          return candidate;
        }
      }
    }
    return "";
  }

  private async lookupWikidataPhoto(name: string): Promise<string> {
    interface WdSearch {
      search?: Array<{ id?: string; label?: string; description?: string }>;
    }
    interface WdEntities {
      entities?: Record<
        string,
        {
          claims?: {
            P31?: Array<{ mainsnak?: { datavalue?: { value?: { id?: string } } } }>;
            P18?: Array<{ mainsnak?: { datavalue?: { value?: string } } }>;
          };
        }
      >;
    }

    const sr = await fetchJsonTimeout<WdSearch>(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&limit=6&format=json`,
      { "User-Agent": WIKI_UA }
    );
    const hits = (sr?.search || []).filter((h) => {
      if (!h.id || !matchesPersonName(h.label || "", name)) return false;
      const desc = (h.description || "").toLowerCase();
      if (!desc) return true;
      if (/football|soccer|coach|manager|chairman|president|executive|director|businessman|businessperson|entrepreneur|investor|financier|owner|sport|athletic/i.test(desc)) {
        return true;
      }
      if (/singer|actor|actress|poet|painter|chemist|physics|composer|novelist|historian|cricketer|baseball|basketball|ice hockey|rugby/i.test(desc)) {
        return false;
      }
      return true;
    });
    if (hits.length === 0) return "";

    const ids = hits.map((h) => h.id).join("|");
    const ent = await fetchJsonTimeout<WdEntities>(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(ids)}&props=claims&format=json`,
      { "User-Agent": WIKI_UA }
    );
    if (!ent?.entities) return "";

    for (const h of hits) {
      const entity = ent.entities[h.id!];
      const p31 = entity?.claims?.P31 || [];
      const isHuman = p31.some((c) => c.mainsnak?.datavalue?.value?.id === "Q5");
      if (!isHuman) continue;
      const p18File = entity?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      if (p18File && !/\.svg$/i.test(p18File)) {
        const candidateUrl = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p18File)}?width=320`;
        if (await checkImageOk(candidateUrl)) {
          return candidateUrl;
        }
      }
    }
    return "";
  }

  private async lookupWikimediaCommonsPortrait(name: string): Promise<string> {
    const tokens = normalizeNameKey(name)
      .split(" ")
      .filter((t) => t.length >= 3);
    if (tokens.length < 2) return "";

    interface CommonsQuery {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              mime?: string;
              width?: number;
              height?: number;
            }>;
          }
        >;
      };
    }

    const res = await fetchJsonTimeout<CommonsQuery>(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(name)}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=320&format=json`,
      { "User-Agent": WIKI_UA }
    );
    const pages = Object.values(res?.query?.pages || {});
    for (const page of pages) {
      const title = page.title || "";
      const normTitle = normalizeNameKey(title.replace(/^File:/i, ""));
      if (!tokens.every((tok) => normTitle.includes(tok))) continue;
      if (/grave|tomb|memorial|signature|street|building|stadium|map|coat|crest|logo|monument/i.test(normTitle)) {
        continue;
      }
      const info = page.imageinfo?.[0];
      if (!info) continue;
      if (
        info.mime !== "image/jpeg" &&
        info.mime !== "image/png" &&
        info.mime !== "image/webp"
      ) {
        continue;
      }
      if ((info.width || 0) < 120 || (info.height || 0) < 120) continue;
      const imgUrl = info.thumburl || info.url || "";
      if (imgUrl && (await checkImageOk(imgUrl))) {
        return imgUrl;
      }
    }
    return "";
  }

  public async resolveBestPhotoForName(
    name: string,
    memberType: "player" | "coach" | "staff",
    clubName: string,
    wikiHref = "",
    role = ""
  ): Promise<string> {
    const key = `${normalizeNameKey(name)}:${memberType}`;
    if (this.photoLookupInFlight.has(key)) {
      return this.photoLookupInFlight.get(key)!;
    }

    const work = (async (): Promise<string> => {
      try {
        if (memberType !== "player") {
          const fotmob = await this.lookupFotmobPerson(name, memberType, clubName, role);
          if (fotmob?.photoUrl) return fotmob.photoUrl;
        }

        const tsdbPhoto = await this.lookupTheSportsDbPerson(name, clubName);
        if (tsdbPhoto) return tsdbPhoto;

        const wiki = await this.lookupWikipediaPhotoAndMeta(name, wikiHref, clubName);
        if (wiki.photoUrl) return wiki.photoUrl;

        const wdPhoto = await this.lookupWikidataPhoto(name);
        if (wdPhoto) return wdPhoto;

        const commonsPhoto = await this.lookupWikimediaCommonsPortrait(name);
        if (commonsPhoto) return commonsPhoto;

        return "";
      } finally {
        this.photoLookupInFlight.delete(key);
      }
    })();

    this.photoLookupInFlight.set(key, work);
    return work;
  }

  private async enrichSingleMember(
    raw: RawParsedMember,
    clubName: string
  ): Promise<DiscoveredStaffMember> {
    let externalId = "";
    let photoUrl = "";
    let age: number | null = null;
    let dateOfBirth = "";
    let nationality = raw.countryHint || "";
    let countryCode = COUNTRY_NAME_TO_CODE[nationality.toLowerCase()] || "";
    let bioSummary = "";
    let coachStats: DiscoveredStaffMember["coachStats"] = undefined;
    let careerHistory: DiscoveredStaffMember["careerHistory"] = undefined;

    // Step 1: FotMob search for BOTH coaches & former players in executive/staff positions
    const fotmob = await this.lookupFotmobPerson(raw.name, raw.memberType, clubName, raw.role);
    if (fotmob) {
      externalId = fotmob.externalId;
      photoUrl = fotmob.photoUrl;
      age = fotmob.age ?? age;
      dateOfBirth = fotmob.dateOfBirth || dateOfBirth;
      nationality = fotmob.nationality || nationality;
      countryCode = fotmob.countryCode || countryCode;
      coachStats = fotmob.coachStats;
      careerHistory = fotmob.careerHistory;
    }

    // Step 2: Multilingual Wikipedia summary + infobox photo
    const wiki = await this.lookupWikipediaPhotoAndMeta(raw.name, raw.wikiHref, clubName);
    if (!photoUrl && wiki.photoUrl) photoUrl = wiki.photoUrl;
    if (!bioSummary && wiki.bioSummary) bioSummary = wiki.bioSummary;
    if (!dateOfBirth && wiki.dateOfBirth) {
      dateOfBirth = wiki.dateOfBirth;
      age = wiki.age ?? computeAge(dateOfBirth);
    }
    if (!nationality && wiki.nationality) {
      nationality = wiki.nationality;
      countryCode = wiki.countryCode || countryCode;
    }

    // Step 3: Wikidata P18 photo
    if (!photoUrl) {
      photoUrl = await this.lookupWikidataPhoto(raw.name);
    }

    // Step 4: Wikimedia Commons strict filename match
    if (!photoUrl) {
      photoUrl = await this.lookupWikimediaCommonsPortrait(raw.name);
    }

    if (nationality && !countryCode) {
      countryCode = COUNTRY_NAME_TO_CODE[nationality.toLowerCase()] || "";
    }

    const shortParts = raw.name.split(/\s+/).filter(Boolean);
    const shortName =
      raw.name.length <= 18
        ? raw.name
        : shortParts.length >= 2
          ? `${shortParts[0]} ${shortParts[shortParts.length - 1]}`.slice(0, 18)
          : raw.name.slice(0, 18);

    const id = externalId
      ? `p-${externalId}`
      : `${raw.memberType}-${slugify(clubName)}-${slugify(raw.name)}`;

    return {
      id,
      externalId,
      name: raw.name,
      shortName,
      memberType: raw.memberType,
      staffRole: raw.role,
      nationality: nationality || "International",
      countryCode,
      age,
      dateOfBirth,
      photoUrl,
      bioSummary,
      coachStats,
      careerHistory,
    };
  }

  public async fetchClubStaffAndCoaches(params: {
    clubId: string;
    clubName: string;
    headCoachName?: string;
    force?: boolean;
  }): Promise<DiscoveredStaffMember[]> {
    const cacheKey = params.clubId || slugify(params.clubName);
    const cached = this.cache.get(cacheKey);
    const isFreshV2 =
      cached &&
      !params.force &&
      cached.parserVersion === STAFF_PARSER_VERSION &&
      cached.syncedAt &&
      Date.now() - Date.parse(cached.syncedAt) < SIX_DAYS_MS;

    if (isFreshV2) {
      const missingPhotos = cached.members.filter(
        (m) => !m.photoUrl && isLikelyHumanName(m.name)
      );
      const needsBackfill =
        missingPhotos.length > 0 &&
        (!cached.photoBackfilledAt ||
          Date.now() - Date.parse(cached.photoBackfilledAt) >= PHOTO_RETRY_MS);

      if (!needsBackfill) {
        return cached.members;
      }
      // Backfill only missing portraits asynchronously in this call
      await Promise.all(
        missingPhotos.map(async (m) => {
          const found = await this.resolveBestPhotoForName(
            m.name,
            m.memberType,
            params.clubName,
            "",
            m.staffRole
          );
          if (found) m.photoUrl = found;
        })
      );
      cached.photoBackfilledAt = new Date().toISOString();
      this.saveCache();
      return cached.members;
    }

    if (this.inFlight.has(cacheKey)) {
      return this.inFlight.get(cacheKey)!;
    }

    const work = (async (): Promise<DiscoveredStaffMember[]> => {
      try {
        const wikiTitle = await this.resolveClubWikiTitle(params.clubId, params.clubName);
        if (!wikiTitle) return cached?.members || [];

        const html = await fetchTextTimeout(
          `https://en.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(wikiTitle)}`,
          { "User-Agent": WIKI_UA }
        );
        if (!html) return cached?.members || [];

        const rawMembers = this.parseClubHtmlForStaff(html);
        const coachesRaw = rawMembers.filter((m) => m.memberType === "coach").slice(0, 12);
        const staffRaw = rawMembers.filter((m) => m.memberType === "staff").slice(0, 6);
        const combinedRaw = [...coachesRaw, ...staffRaw];

        const enriched: DiscoveredStaffMember[] = [];
        const concurrency = 4;
        let idx = 0;
        await Promise.all(
          Array.from({ length: Math.min(concurrency, combinedRaw.length) }, async () => {
            while (idx < combinedRaw.length) {
              const item = combinedRaw[idx++];
              const res = await this.enrichSingleMember(item, params.clubName);
              enriched.push(res);
            }
          })
        );

        const rolePriority = (m: DiscoveredStaffMember): number => {
          const r = m.staffRole.toLowerCase();
          if (m.memberType === "coach") {
            if (r.includes("head coach") || r === "manager") return 0;
            if (r.includes("assistant")) return 1;
            if (r.includes("goalkeep")) return 2;
            if (r.includes("fitness") || r.includes("condition")) return 3;
            return 4;
          }
          if (r.includes("chairman") || r.includes("president")) return 0;
          if (r.includes("chief executive") || r.includes("ceo")) return 1;
          if (r.includes("sporting director") || r.includes("director of football")) return 2;
          return 3;
        };
        enriched.sort((a, b) => rolePriority(a) - rolePriority(b));

        this.cache.set(cacheKey, {
          parserVersion: STAFF_PARSER_VERSION,
          syncedAt: new Date().toISOString(),
          photoBackfilledAt: new Date().toISOString(),
          wikiTitle,
          members: enriched,
        });
        this.saveCache();
        return enriched;
      } catch {
        return cached?.members || [];
      } finally {
        this.inFlight.delete(cacheKey);
      }
    })();

    this.inFlight.set(cacheKey, work);
    return work;
  }
}

export const clubStaffAgent = new ClubStaffAgent();
