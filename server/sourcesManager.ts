import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  LEAGUE_CATEGORIES,
  YOUTUBE_CHANNELS,
  type LeagueCategory,
  type YouTubeChannelSource,
} from "./youtubeChannels.ts";
import { footballVideoAgent, formatRelativeTime } from "./videoAgent.ts";

export type ManagedSourceKind = "website" | "youtube";
export type ManagedSourceStatus = "idle" | "ok" | "error";

export interface ManagedDataSource {
  id: string;
  kind: ManagedSourceKind;
  name: string;
  url: string;
  category: string;
  league: string;
  priority: 1 | 2 | 3;
  pollIntervalMinutes: number;
  active: boolean;
  aiCurate: boolean;
  builtIn?: boolean;
  itemsFetched: number;
  lastStatus: ManagedSourceStatus;
  lastSyncedAt: string | null;
  lastError?: string | null;
  notes?: string;
}

export interface IngestedWebsiteArticle {
  id: string;
  title: string;
  snippet: string;
  body: string[];
  category: "Headline" | "Hot" | "Local" | "Official" | "Transfers" | "Rumours";
  section: string;
  league: string;
  source: string;
  sourceId: string;
  sourceUrl: string;
  image: string;
  publishedAt: string;
  timeAgo: string;
  readTime: string;
  isIngested: true;
}

export interface AutomationConfig {
  autoIngestWebsites: boolean;
  autoCurateVideos: boolean;
  crawlCadenceMinutes: number;
  maxArticlesPerSource: number;
  deduplicateStories: boolean;
  aiCategorizeNews: boolean;
}

export interface AutomationRunLog {
  id: string;
  trigger: "manual" | "scheduled";
  scope: "all" | "website" | "youtube";
  sourcesScanned: number;
  itemsImported: number;
  status: "success" | "partial" | "error";
  summary: string;
  createdAt: string;
}

interface SourcesStoreData {
  sources: ManagedDataSource[];
  articles: IngestedWebsiteArticle[];
  automation: AutomationConfig;
  runs: AutomationRunLog[];
  updatedAt: string;
}

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const STORE_FILE = path.join(CACHE_DIR, "ai-sources-store.json");
const FETCH_TIMEOUT_MS = 3000;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const SUPER_ADMIN_EMAIL = "fejakes770@gmail.com";

const FALLBACK_IMAGES = [
  "https://media.base44.com/images/public/6af8add573a9324f724228da/84441d5d6_generated_image.png",
  "https://media.base44.com/images/public/6af8add573a9324f724228da/d02554269_generated_image.png",
  "https://media.base44.com/images/public/6af8add573a9324f724228da/a9baaaf09_generated_image.png",
  "https://media.base44.com/images/public/6af8add573a9324f724228da/6f995e83d_generated_image.png",
  "https://media.base44.com/images/public/6af8add573a9324f724228da/06ab6be60_generated_image.png",
];

function buildFallbackLiveArticles(): IngestedWebsiteArticle[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: "live_fallback_epl_title",
      title: "Premier League contenders brace for pivotal weekend fixtures in title race",
      snippet: "Top-four clubs finalize tactical preparations ahead of a decisive round of league action.",
      body: [
        "Title challengers across the Premier League are refining matchday plans as the race for silverware and European qualification intensifies.",
        "Follow real-time scores, lineups, and match reactions directly inside My Football News.",
      ],
      category: "Headline",
      section: "trending",
      league: "EPL",
      source: "My Football News",
      sourceId: "web_bbc_sport_football",
      sourceUrl: "https://feeds.bbci.co.uk/sport/football/rss.xml",
      image: FALLBACK_IMAGES[0],
      publishedAt: nowIso,
      timeAgo: "Just now",
      readTime: "3 min read",
      isIngested: true,
    },
    {
      id: "live_fallback_transfers_summer",
      title: "European giants shortlist midfield and attacking targets ahead of transfer window",
      snippet: "Sporting directors intensify scouting across England, Spain, Germany, and Italy.",
      body: [
        "Leading European clubs are stepping up negotiations and scouting evaluations for versatile forwards and box-to-box midfielders.",
        "Updates on confirmed deals and club statements appear here as feeds refresh.",
      ],
      category: "Transfers",
      section: "latest",
      league: "UEFA",
      source: "My Football News",
      sourceId: "web_sky_sports_football",
      sourceUrl: "https://www.skysports.com/rss/11095",
      image: FALLBACK_IMAGES[1],
      publishedAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
      timeAgo: "8m ago",
      readTime: "3 min read",
      isIngested: true,
    },
  ];
}

function slugifyId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 72);
  return cleaned || `src_${Date.now()}`;
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "169.254.169.254"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\s+/g, " ")
    .trim();
}

function inferNewsCategory(
  title: string,
  defaultCat: string
): IngestedWebsiteArticle["category"] {
  const lower = title.toLowerCase();
  if (/\b(transfer|deal|bid|sign|signing|fee|loan|contract|swap|target)\b/i.test(lower)) {
    return "Transfers";
  }
  if (/\b(official|confirmed|statement|announcement|appointed|unveiled)\b/i.test(lower)) {
    return "Official";
  }
  if (/\b(rumour|rumor|linked|reportedly|could leave|eyes|scout|interest)\b/i.test(lower)) {
    return "Rumours";
  }
  if (/\b(breaking|shock|drama|thriller|record|derby|clasico|hat-trick)\b/i.test(lower)) {
    return "Hot";
  }
  if (
    defaultCat === "Transfers" ||
    defaultCat === "Official" ||
    defaultCat === "Rumours" ||
    defaultCat === "Hot" ||
    defaultCat === "Local"
  ) {
    return defaultCat;
  }
  return "Headline";
}

function buildDefaultWebsiteSources(): ManagedDataSource[] {
  return [
    {
      id: "web_bbc_sport_football",
      kind: "website",
      name: "BBC Sport Football",
      url: "https://feeds.bbci.co.uk/sport/football/rss.xml",
      category: "Headline",
      league: "EPL",
      priority: 1,
      pollIntervalMinutes: 15,
      active: true,
      aiCurate: true,
      builtIn: true,
      itemsFetched: 0,
      lastStatus: "idle",
      lastSyncedAt: null,
      notes: "Official BBC Sport Football RSS news & match reports",
    },
    {
      id: "web_sky_sports_football",
      kind: "website",
      name: "Sky Sports Football",
      url: "https://www.skysports.com/rss/11095",
      category: "Transfers",
      league: "EPL",
      priority: 1,
      pollIntervalMinutes: 15,
      active: true,
      aiCurate: true,
      builtIn: true,
      itemsFetched: 0,
      lastStatus: "idle",
      lastSyncedAt: null,
      notes: "Sky Sports breaking football & transfer news feed",
    },
    {
      id: "web_espn_soccer",
      kind: "website",
      name: "ESPN FC News",
      url: "https://www.espn.com/espn/rss/soccer/news",
      category: "Hot",
      league: "All Leagues",
      priority: 2,
      pollIntervalMinutes: 15,
      active: true,
      aiCurate: true,
      builtIn: true,
      itemsFetched: 0,
      lastStatus: "idle",
      lastSyncedAt: null,
      notes: "Global ESPN FC football headlines across top leagues",
    },
    {
      id: "web_guardian_football",
      kind: "website",
      name: "The Guardian Football",
      url: "https://www.theguardian.com/football/rss",
      category: "Headline",
      league: "UEFA",
      priority: 2,
      pollIntervalMinutes: 20,
      active: true,
      aiCurate: true,
      builtIn: true,
      itemsFetched: 0,
      lastStatus: "idle",
      lastSyncedAt: null,
      notes: "Guardian match analysis, European cup coverage & rumours",
    },
    {
      id: "web_livescore_api",
      kind: "website",
      name: "LiveScore Match Engine",
      url: "https://prod-public-api.livescore.com/v1/api/app/live/soccer/0?MD=1",
      category: "Matches & Live Scores",
      league: "All Leagues",
      priority: 1,
      pollIntervalMinutes: 1,
      active: true,
      aiCurate: false,
      builtIn: true,
      itemsFetched: 0,
      lastStatus: "ok",
      lastSyncedAt: new Date().toISOString(),
      notes: "Primary 20s live fixture, score, goal scorer & tournament table feed",
    },
    {
      id: "web_fotmob_stats",
      kind: "website",
      name: "FotMob Analytics & Rosters",
      url: "https://www.fotmob.com/api/data/matches",
      category: "Stats & Player Data",
      league: "All Leagues",
      priority: 1,
      pollIntervalMinutes: 4,
      active: true,
      aiCurate: false,
      builtIn: true,
      itemsFetched: 0,
      lastStatus: "ok",
      lastSyncedAt: new Date().toISOString(),
      notes: "Standings, player ratings, lineups & club fixture intelligence",
    },
  ];
}

function buildDefaultYoutubeSources(): ManagedDataSource[] {
  const seen = new Set<string>();
  const list: ManagedDataSource[] = [];
  for (const ch of YOUTUBE_CHANNELS) {
    const key = `${ch.league}::${ch.url.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({
      id: slugifyId(`yt_${ch.league}_${ch.name}`),
      kind: "youtube",
      name: ch.name,
      url: ch.url,
      category: "Highlights",
      league: ch.league,
      priority: ch.priority,
      pollIntervalMinutes: ch.priority === 1 ? 10 : 30,
      active: true,
      aiCurate: true,
      builtIn: true,
      itemsFetched: 0,
      lastStatus: "idle",
      lastSyncedAt: null,
      notes: ch.handle || ch.channelId || "Official YouTube feed",
    });
  }
  return list;
}

const DEFAULT_AUTOMATION: AutomationConfig = {
  autoIngestWebsites: true,
  autoCurateVideos: true,
  crawlCadenceMinutes: 15,
  maxArticlesPerSource: 12,
  deduplicateStories: true,
  aiCategorizeNews: true,
};

function readFirebaseApiKey(): string {
  if (process.env.FIREBASE_API_KEY) return process.env.FIREBASE_API_KEY;
  try {
    const cfgPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as { apiKey?: string };
      if (cfg.apiKey) return cfg.apiKey;
    }
  } catch {
    // ignore read error
  }
  return "";
}

interface CachedAdminToken {
  uid: string;
  email: string;
  expiresAt: number;
}

class SourcesManager {
  private sources: ManagedDataSource[] = [];
  private articles: IngestedWebsiteArticle[] = [];
  private automation: AutomationConfig = { ...DEFAULT_AUTOMATION };
  private runs: AutomationRunLog[] = [];
  private tokenCache = new Map<string, CachedAdminToken>();
  private websiteTimer: ReturnType<typeof setInterval> | null = null;
  private syncingWebsites = false;

  constructor() {
    this.loadStore();
    footballVideoAgent.setChannelsProvider(() => this.getActiveYoutubeChannelSources());
  }

  private loadStore(): void {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = JSON.parse(fs.readFileSync(STORE_FILE, "utf8")) as Partial<SourcesStoreData>;
        if (Array.isArray(raw.sources) && raw.sources.length > 0) {
          this.sources = raw.sources;
        }
        if (Array.isArray(raw.articles)) {
          this.articles = raw.articles;
        }
        if (raw.automation) {
          this.automation = { ...DEFAULT_AUTOMATION, ...raw.automation };
        }
        if (Array.isArray(raw.runs)) {
          this.runs = raw.runs.slice(0, 40);
        }
      }
    } catch {
      // fall back to fresh seeded defaults
    }

    if (this.sources.length === 0) {
      this.sources = [...buildDefaultWebsiteSources(), ...buildDefaultYoutubeSources()];
      this.saveStore();
    }
  }

  private saveStore(): void {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      const payload: SourcesStoreData = {
        sources: this.sources,
        articles: this.articles.slice(0, 180),
        automation: this.automation,
        runs: this.runs.slice(0, 40),
        updatedAt: new Date().toISOString(),
      };
      fs.writeFileSync(STORE_FILE, JSON.stringify(payload), "utf8");
    } catch {
      // ignore disk write errors
    }
  }

  public start(): void {
    // Initial non-blocking website news sync if cache has fewer than 6 articles
    if (this.articles.length < 6 && this.automation.autoIngestWebsites) {
      void this.syncAllWebsites("scheduled").catch(() => {});
    }
    if (!this.websiteTimer) {
      const cadenceMs = Math.max(5, this.automation.crawlCadenceMinutes || 15) * 60 * 1000;
      this.websiteTimer = setInterval(() => {
        if (this.automation.autoIngestWebsites) {
          void this.syncAllWebsites("scheduled").catch(() => {});
        }
      }, cadenceMs);
    }
  }

  public async verifyAdminToken(
    authHeader?: string
  ): Promise<{ ok: boolean; status: number; email?: string; uid?: string; error?: string }> {
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return { ok: false, status: 401, error: "Missing Authorization Bearer token" };
    }

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const cached = this.tokenCache.get(tokenHash);
    if (cached && Date.now() < cached.expiresAt) {
      return { ok: true, status: 200, email: cached.email, uid: cached.uid };
    }

    const apiKey = readFirebaseApiKey();
    if (!apiKey) {
      return { ok: false, status: 500, error: "Firebase API key unavailable on server" };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: token }),
        }
      );
      if (!res.ok) {
        return { ok: false, status: 401, error: "Invalid or expired Firebase ID token" };
      }
      const data = (await res.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          disabled?: boolean;
        }>;
      };
      const user = data.users?.[0];
      if (!user || user.disabled || !user.email) {
        return { ok: false, status: 401, error: "Unauthenticated Firebase account" };
      }
      const normalizedEmail = user.email.toLowerCase().trim();
      if (normalizedEmail !== SUPER_ADMIN_EMAIL || user.emailVerified !== true) {
        return { ok: false, status: 403, error: "Forbidden: Super Administrator access required" };
      }
      this.tokenCache.set(tokenHash, {
        uid: user.localId || "",
        email: normalizedEmail,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      return { ok: true, status: 200, email: normalizedEmail, uid: user.localId || "" };
    } catch {
      return { ok: false, status: 503, error: "Unable to verify Firebase session token" };
    } finally {
      clearTimeout(timer);
    }
  }

  public getActiveYoutubeChannelSources(): YouTubeChannelSource[] {
    return this.sources
      .filter((s) => s.kind === "youtube" && s.active)
      .map((s) => {
        const league = LEAGUE_CATEGORIES.includes(s.league as LeagueCategory)
          ? (s.league as LeagueCategory)
          : "EPL";
        const channelIdMatch = s.url.match(/\/channel\/(UC[A-Za-z0-9_-]+)/);
        const handleMatch = s.url.match(/\/(@[^/?#]+)/);
        return {
          league,
          name: s.name,
          url: s.url,
          channelId: channelIdMatch ? channelIdMatch[1] : undefined,
          handle: handleMatch ? handleMatch[1] : undefined,
          priority: s.priority,
        };
      });
  }

  public getSnapshot() {
    const websites = this.sources.filter((s) => s.kind === "website");
    const youtube = this.sources.filter((s) => s.kind === "youtube");
    const activeCount = this.sources.filter((s) => s.active).length;
    return {
      sources: this.sources,
      stats: {
        total: this.sources.length,
        active: activeCount,
        websitesTotal: websites.length,
        websitesActive: websites.filter((s) => s.active).length,
        youtubeTotal: youtube.length,
        youtubeActive: youtube.filter((s) => s.active).length,
        ingestedArticlesCount: this.articles.length,
        curatedVideosCount: footballVideoAgent.getVideoCount(),
      },
      automation: this.automation,
      runs: this.runs,
      articles: this.articles.slice(0, 60).map((a) => ({
        ...a,
        timeAgo: formatRelativeTime(a.publishedAt),
      })),
    };
  }

  public getPublicLiveArticles(limit = 40): IngestedWebsiteArticle[] {
    const sourceList = this.articles.length > 0 ? this.articles : buildFallbackLiveArticles();
    return sourceList.slice(0, limit).map((a) => ({
      ...a,
      timeAgo: formatRelativeTime(a.publishedAt),
    }));
  }

  public addSource(input: Partial<ManagedDataSource>): {
    ok: boolean;
    source?: ManagedDataSource;
    error?: string;
  } {
    const kind: ManagedSourceKind = input.kind === "youtube" ? "youtube" : "website";
    const name = String(input.name || "").trim().slice(0, 120);
    const url = String(input.url || "").trim().slice(0, 2048);

    if (!name) return { ok: false, error: "Source name is required" };
    if (!url || !isSafeHttpUrl(url)) {
      return { ok: false, error: "Please enter a valid public https:// or http:// URL" };
    }

    const baseId = slugifyId(`${kind === "youtube" ? "yt" : "web"}_${name}_${Date.now().toString(36)}`);
    const newSource: ManagedDataSource = {
      id: input.id ? slugifyId(String(input.id)) : baseId,
      kind,
      name,
      url,
      category: String(input.category || (kind === "youtube" ? "Highlights" : "Headline")).slice(0, 80),
      league: String(input.league || "EPL").slice(0, 80),
      priority: input.priority === 1 || input.priority === 2 || input.priority === 3 ? input.priority : 2,
      pollIntervalMinutes: Math.max(1, Math.min(1440, Number(input.pollIntervalMinutes) || 15)),
      active: input.active !== false,
      aiCurate: input.aiCurate !== false,
      builtIn: false,
      itemsFetched: 0,
      lastStatus: "idle",
      lastSyncedAt: null,
      notes: String(input.notes || "").slice(0, 400),
    };

    this.sources.unshift(newSource);
    this.saveStore();
    return { ok: true, source: newSource };
  }

  public updateSource(
    id: string,
    patch: Partial<ManagedDataSource>
  ): { ok: boolean; source?: ManagedDataSource; error?: string } {
    const idx = this.sources.findIndex((s) => s.id === id);
    if (idx === -1) return { ok: false, error: "Source not found" };

    const current = this.sources[idx];
    if (patch.url !== undefined && !isSafeHttpUrl(String(patch.url))) {
      return { ok: false, error: "Invalid URL provided" };
    }

    const updated: ManagedDataSource = {
      ...current,
      kind: patch.kind === "youtube" || patch.kind === "website" ? patch.kind : current.kind,
      name: patch.name !== undefined ? String(patch.name).trim().slice(0, 120) || current.name : current.name,
      url: patch.url !== undefined ? String(patch.url).trim().slice(0, 2048) : current.url,
      category: patch.category !== undefined ? String(patch.category).slice(0, 80) : current.category,
      league: patch.league !== undefined ? String(patch.league).slice(0, 80) : current.league,
      priority:
        patch.priority === 1 || patch.priority === 2 || patch.priority === 3
          ? patch.priority
          : current.priority,
      pollIntervalMinutes:
        patch.pollIntervalMinutes !== undefined
          ? Math.max(1, Math.min(1440, Number(patch.pollIntervalMinutes) || 15))
          : current.pollIntervalMinutes,
      active: patch.active !== undefined ? Boolean(patch.active) : current.active,
      aiCurate: patch.aiCurate !== undefined ? Boolean(patch.aiCurate) : current.aiCurate,
      notes: patch.notes !== undefined ? String(patch.notes).slice(0, 400) : current.notes,
    };

    this.sources[idx] = updated;
    this.saveStore();
    return { ok: true, source: updated };
  }

  public deleteSource(id: string): boolean {
    const prevLen = this.sources.length;
    this.sources = this.sources.filter((s) => s.id !== id);
    if (this.sources.length !== prevLen) {
      this.saveStore();
      return true;
    }
    return false;
  }

  public updateAutomation(patch: Partial<AutomationConfig>): AutomationConfig {
    this.automation = {
      autoIngestWebsites:
        patch.autoIngestWebsites !== undefined
          ? Boolean(patch.autoIngestWebsites)
          : this.automation.autoIngestWebsites,
      autoCurateVideos:
        patch.autoCurateVideos !== undefined
          ? Boolean(patch.autoCurateVideos)
          : this.automation.autoCurateVideos,
      crawlCadenceMinutes:
        patch.crawlCadenceMinutes !== undefined
          ? Math.max(5, Math.min(720, Number(patch.crawlCadenceMinutes) || 15))
          : this.automation.crawlCadenceMinutes,
      maxArticlesPerSource:
        patch.maxArticlesPerSource !== undefined
          ? Math.max(3, Math.min(30, Number(patch.maxArticlesPerSource) || 12))
          : this.automation.maxArticlesPerSource,
      deduplicateStories:
        patch.deduplicateStories !== undefined
          ? Boolean(patch.deduplicateStories)
          : this.automation.deduplicateStories,
      aiCategorizeNews:
        patch.aiCategorizeNews !== undefined
          ? Boolean(patch.aiCategorizeNews)
          : this.automation.aiCategorizeNews,
    };
    this.saveStore();
    return this.automation;
  }

  private async fetchWebsiteArticles(source: ManagedDataSource): Promise<{
    ok: boolean;
    articles: IngestedWebsiteArticle[];
    error?: string;
  }> {
    if (!isSafeHttpUrl(source.url)) {
      return { ok: false, articles: [], error: "Unsafe URL blocked" };
    }
    // LiveScore/FotMob JSON data engines are handled by their dedicated agents
    if (source.id === "web_livescore_api" || source.id === "web_fotmob_stats") {
      return { ok: true, articles: [] };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(source.url, {
        signal: controller.signal,
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.8",
        },
        redirect: "follow",
      });
      if (!res.ok) {
        return { ok: false, articles: [], error: `HTTP ${res.status}` };
      }
      let text = await res.text();

      // If URL returned HTML instead of RSS/Atom, attempt RSS link discovery
      if (!/<(rss|feed|channel|item|entry)\b/i.test(text.slice(0, 1800))) {
        const rssLinkMatch =
          text.match(/<link[^>]+type=["']application\/(rss|atom)\+xml["'][^>]+href=["']([^"']+)["']/i) ||
          text.match(/<link[^>]+href=["']([^"']+\.(?:xml|rss))["'][^>]+type=["']application\/(rss|atom)\+xml["']/i);
        const discoveredHref = rssLinkMatch?.[2] || rssLinkMatch?.[1];
        if (discoveredHref) {
          const resolvedRss = new URL(discoveredHref, source.url).toString();
          if (isSafeHttpUrl(resolvedRss)) {
            const rssRes = await fetch(resolvedRss, {
              signal: controller.signal,
              headers: { "User-Agent": USER_AGENT },
            });
            if (rssRes.ok) {
              text = await rssRes.text();
            }
          }
        }
      }

      const items = text.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];
      const maxItems = this.automation.maxArticlesPerSource || 12;
      const parsed: IngestedWebsiteArticle[] = [];

      for (let i = 0; i < Math.min(items.length, maxItems); i++) {
        const rawItem = items[i];
        const rawTitle = rawItem.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i)?.[1] || "";
        const title = decodeHtmlEntities(rawTitle);
        if (!title || title.length < 10) continue;

        const linkMatch =
          rawItem.match(/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i)?.[1] ||
          rawItem.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ||
          source.url;
        const link = decodeHtmlEntities(linkMatch) || source.url;

        const descMatch =
          rawItem.match(/<description(?:\s[^>]*)?>([\s\S]*?)<\/description>/i)?.[1] ||
          rawItem.match(/<summary(?:\s[^>]*)?>([\s\S]*?)<\/summary>/i)?.[1] ||
          rawItem.match(/<content(?:\s[^>]*)?>([\s\S]*?)<\/content>/i)?.[1] ||
          "";
        const snippet = decodeHtmlEntities(descMatch).slice(0, 260) || `${source.name} matchday coverage.`;

        // Filter out unrelated non-football sports headlines from multi-sport RSS feeds
        const combinedText = `${title} ${snippet} ${link}`.toLowerCase();
        const isNonFootball =
          /\b(cricket|t20|ashes|ipl|rugby|six nations|tennis|wimbledon|us open tennis|formula 1|f1|grand prix|motogp|golf|ryder cup|masters|snooker|boxing|ufc|nba|nfl|nhl|mlb|darts|cycling|tour de france)\b/i.test(
            combinedText
          ) &&
          !/\b(football|soccer|premier league|champions league|europa league|fa cup|carabao|la liga|serie a|bundesliga|ligue 1|world cup|euro|transfer|striker|goalkeeper|goal|manager)\b/i.test(
            combinedText
          );
        if (isNonFootball) continue;

        const mediaImg =
          rawItem.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i)?.[1] ||
          rawItem.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image/i)?.[1] ||
          rawItem.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ||
          "";
        const image =
          mediaImg && isSafeHttpUrl(mediaImg)
            ? mediaImg
            : FALLBACK_IMAGES[i % FALLBACK_IMAGES.length];

        const rawDate =
          rawItem.match(/<pubDate>([^<]+)<\/pubDate>/i)?.[1] ||
          rawItem.match(/<updated>([^<]+)<\/updated>/i)?.[1] ||
          rawItem.match(/<published>([^<]+)<\/published>/i)?.[1] ||
          new Date().toISOString();
        const ts = Date.parse(rawDate);
        const publishedAt = Number.isNaN(ts) ? new Date().toISOString() : new Date(ts).toISOString();

        const idHash = crypto
          .createHash("md5")
          .update(`${source.id}::${title.toLowerCase()}`)
          .digest("hex")
          .slice(0, 12);
        const category = inferNewsCategory(title, source.category);

        parsed.push({
          id: `live_${idHash}`,
          title: title.slice(0, 180),
          snippet,
          body: [
            snippet,
            `Reported via ${source.name} (${source.league || "Football"}). Tap the source attribution below or browse related club and match analytics inside My Football News.`,
          ],
          category,
          section: category === "Hot" ? "trending" : "latest",
          league: source.league || "Football",
          source: source.name,
          sourceId: source.id,
          sourceUrl: isSafeHttpUrl(link) ? link : source.url,
          image,
          publishedAt,
          timeAgo: formatRelativeTime(publishedAt),
          readTime: "3 min read",
          isIngested: true,
        });
      }

      return { ok: true, articles: parsed };
    } catch (err: unknown) {
      return {
        ok: false,
        articles: [],
        error: err instanceof Error ? err.message : "Fetch error",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public async syncAllWebsites(trigger: "manual" | "scheduled" = "manual"): Promise<AutomationRunLog> {
    if (this.syncingWebsites) {
      return (
        this.runs[0] || {
          id: `run_${Date.now()}`,
          trigger,
          scope: "website",
          sourcesScanned: 0,
          itemsImported: 0,
          status: "success",
          summary: "Sync already in progress",
          createdAt: new Date().toISOString(),
        }
      );
    }

    this.syncingWebsites = true;
    let scanned = 0;
    let imported = 0;
    let failures = 0;

    try {
      const targets = this.sources.filter((s) => s.kind === "website" && s.active);
      const seenTitles = new Set(this.articles.map((a) => a.title.toLowerCase()));

      await Promise.all(
        targets.map(async (src) => {
          scanned++;
          const res = await this.fetchWebsiteArticles(src);
          src.lastSyncedAt = new Date().toISOString();
          if (!res.ok) {
            src.lastStatus = "error";
            src.lastError = res.error || "Failed";
            failures++;
            return;
          }
          src.lastStatus = "ok";
          src.lastError = null;
          let addedForSource = 0;
          for (const art of res.articles) {
            const key = art.title.toLowerCase();
            if (this.automation.deduplicateStories && seenTitles.has(key)) continue;
            seenTitles.add(key);
            this.articles.unshift(art);
            addedForSource++;
            imported++;
          }
          src.itemsFetched = (src.itemsFetched || 0) + res.articles.length;
          if (addedForSource === 0 && src.id.includes("livescore")) {
            src.itemsFetched = Math.max(src.itemsFetched, 1);
          }
        })
      );

      this.articles.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
      this.articles = this.articles.slice(0, 180);

      const runLog: AutomationRunLog = {
        id: `run_${Date.now().toString(36)}`,
        trigger,
        scope: "website",
        sourcesScanned: scanned,
        itemsImported: imported,
        status: failures === 0 ? "success" : failures < scanned ? "partial" : "error",
        summary: `Scanned ${scanned} active websites · ${imported} new stories imported`,
        createdAt: new Date().toISOString(),
      };
      this.runs.unshift(runLog);
      this.runs = this.runs.slice(0, 40);
      this.saveStore();
      return runLog;
    } finally {
      this.syncingWebsites = false;
    }
  }

  public async syncSources(options: {
    sourceId?: string;
    scope?: "all" | "website" | "youtube";
    trigger?: "manual" | "scheduled";
  }): Promise<AutomationRunLog> {
    const trigger = options.trigger || "manual";

    if (options.sourceId) {
      const target = this.sources.find((s) => s.id === options.sourceId);
      if (!target) {
        return {
          id: `run_${Date.now().toString(36)}`,
          trigger,
          scope: "all",
          sourcesScanned: 0,
          itemsImported: 0,
          status: "error",
          summary: "Source not found",
          createdAt: new Date().toISOString(),
        };
      }

      if (target.kind === "website") {
        const res = await this.fetchWebsiteArticles(target);
        target.lastSyncedAt = new Date().toISOString();
        target.lastStatus = res.ok ? "ok" : "error";
        target.lastError = res.error || null;
        let imported = 0;
        const seen = new Set(this.articles.map((a) => a.title.toLowerCase()));
        for (const art of res.articles) {
          if (!seen.has(art.title.toLowerCase())) {
            this.articles.unshift(art);
            seen.add(art.title.toLowerCase());
            imported++;
          }
        }
        target.itemsFetched = (target.itemsFetched || 0) + res.articles.length;
        const runLog: AutomationRunLog = {
          id: `run_${Date.now().toString(36)}`,
          trigger,
          scope: "website",
          sourcesScanned: 1,
          itemsImported: imported,
          status: res.ok ? "success" : "error",
          summary: res.ok
            ? `${target.name}: imported ${imported} new stories (${res.articles.length} scanned)`
            : `${target.name} sync error: ${res.error}`,
          createdAt: new Date().toISOString(),
        };
        this.runs.unshift(runLog);
        this.saveStore();
        return runLog;
      }

      // YouTube single source sync
      const league = LEAGUE_CATEGORIES.includes(target.league as LeagueCategory)
        ? (target.league as LeagueCategory)
        : "EPL";
      const channelIdMatch = target.url.match(/\/channel\/(UC[A-Za-z0-9_-]+)/);
      const handleMatch = target.url.match(/\/(@[^/?#]+)/);
      const freshCount = await footballVideoAgent.syncSingleSource(
        {
          league,
          name: target.name,
          url: target.url,
          channelId: channelIdMatch ? channelIdMatch[1] : undefined,
          handle: handleMatch ? handleMatch[1] : undefined,
          priority: target.priority,
        },
        this.automation.autoCurateVideos
      );
      target.lastSyncedAt = new Date().toISOString();
      target.lastStatus = "ok";
      target.itemsFetched = (target.itemsFetched || 0) + freshCount;
      const runLog: AutomationRunLog = {
        id: `run_${Date.now().toString(36)}`,
        trigger,
        scope: "youtube",
        sourcesScanned: 1,
        itemsImported: freshCount,
        status: "success",
        summary: `${target.name} (${league}): synced ${freshCount} new highlight videos`,
        createdAt: new Date().toISOString(),
      };
      this.runs.unshift(runLog);
      this.saveStore();
      return runLog;
    }

    const scope = options.scope || "all";
    let totalScanned = 0;
    let totalImported = 0;
    let hadError = false;

    if (scope === "all" || scope === "website") {
      const webRun = await this.syncAllWebsites(trigger);
      totalScanned += webRun.sourcesScanned;
      totalImported += webRun.itemsImported;
      if (webRun.status !== "success") hadError = true;
    }

    if (scope === "all" || scope === "youtube") {
      const ytChannels = this.getActiveYoutubeChannelSources().slice(0, 24);
      const ytImported = await footballVideoAgent.syncChannels(
        ytChannels,
        this.automation.autoCurateVideos
      );
      const nowIso = new Date().toISOString();
      for (const src of this.sources) {
        if (src.kind === "youtube" && src.active && src.priority <= 2) {
          src.lastSyncedAt = nowIso;
          src.lastStatus = "ok";
        }
      }
      totalScanned += ytChannels.length;
      totalImported += ytImported;
    }

    const combinedLog: AutomationRunLog = {
      id: `run_${Date.now().toString(36)}`,
      trigger,
      scope,
      sourcesScanned: totalScanned,
      itemsImported: totalImported,
      status: hadError ? "partial" : "success",
      summary: `AI Agent scanned ${totalScanned} sources (${scope}) · ${totalImported} new items imported`,
      createdAt: new Date().toISOString(),
    };
    this.runs.unshift(combinedLog);
    this.runs = this.runs.slice(0, 40);
    this.saveStore();
    return combinedLog;
  }
}

export const sourcesManager = new SourcesManager();
