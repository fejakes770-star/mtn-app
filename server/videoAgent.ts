import fs from "fs";
import path from "path";
import { Type } from "@google/genai";
import { generateCuratedJson, isAllGeminiModelsBlocked } from "./geminiAgentHelper.ts";
import {
  LEAGUE_CATEGORIES,
  YOUTUBE_CHANNELS,
  type LeagueCategory,
  type YouTubeChannelSource,
} from "./youtubeChannels.ts";

export interface FootballVideo {
  id: string;
  youtubeId: string;
  league: LeagueCategory;
  sourceLeagues: LeagueCategory[];
  title: string;
  subtitle: string;
  channel: string;
  channelUrl: string;
  viewsCount: number;
  views: string;
  likes: number;
  dislikes: number;
  publishedAt: string;
  ago: string;
  duration: string;
  image: string;
  youtubeUrl: string;
  embedUrl: string;
  isHighlight: boolean;
  highlightScore: number;
  aiCurated: boolean;
}

interface AgentCacheData {
  channelIdMap: Record<string, string>;
  videos: Record<string, FootballVideo>;
  channelLastFetched: Record<string, number>;
  updatedAt: string;
}

interface RawFeedVideo {
  youtubeId: string;
  title: string;
  description: string;
  channel: string;
  channelUrl: string;
  publishedAt: string;
  viewsCount: number;
  likes: number;
  isShort: boolean;
  sourceLeague: LeagueCategory;
}

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const CACHE_FILE = path.join(CACHE_DIR, "video-agent-cache.json");
const MONITOR_INTERVAL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3000;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const HIGHLIGHT_POSITIVE =
  /\b(highlights?|extended highlights?|all goals|goals?\s*&\s*highlights?|full match|match recap|mini match|penalty shootout|shootout|resumen|résumé|sintesi|zusammenfassung|melhores momentos)\b|ملخص|أهداف/i;

const HIGHLIGHT_NEGATIVE =
  /\b(interview|press conference|post-match press|pre-match|training|warm-?up|preview|podcast|quiz|challenge|behind the scenes|unboxing|esports|fc\s*2[456]|live stream)\b|تمرين|تدريب|مؤتمر/i;

function isHeuristicHighlight(title: string): boolean {
  if (HIGHLIGHT_NEGATIVE.test(title)) return false;
  return HIGHLIGHT_POSITIVE.test(title);
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .trim();
}

function formatViews(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "New";
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M views`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}K views`;
  }
  return `${count} views`;
}

export function formatRelativeTime(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return "Recently";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "1 day ago";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months === 1) return "1 month ago";
  if (months < 12) return `${months} months ago`;
  const years = Math.floor(months / 12);
  return years === 1 ? "1 year ago" : `${years} years ago`;
}

function cleanDescription(desc: string, fallbackTitle: string): string {
  const lines = desc
    .split(/\r?\n/)
    .map((line) => line.replace(/https?:\/\/\S+/g, "").trim())
    .filter((line) => line.length > 15 && !/^(subscribe|follow us|download|shop|tickets|#|►)/i.test(line));
  const best = lines[0] || fallbackTitle;
  return best.length > 110 ? `${best.slice(0, 107).trim()}...` : best;
}

async function fetchWithTimeout(url: string, headers: Record<string, string> = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
        ...headers,
      },
      redirect: "follow",
    });
  } finally {
    clearTimeout(timeout);
  }
}

function parseAtomFeed(xml: string, source: YouTubeChannelSource): RawFeedVideo[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
  const parsed: RawFeedVideo[] = [];

  for (const entry of entries) {
    const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
    if (!videoId) continue;

    const rawTitle = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "";
    const title = decodeXmlEntities(rawTitle);
    if (!title) continue;

    const linkHref = entry.match(/<link[^>]+href="([^"]+)"/)?.[1] || "";
    const isShort = linkHref.includes("/shorts/");
    const authorName = decodeXmlEntities(
      entry.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/)?.[1] || source.name
    );
    const publishedAt =
      entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || new Date().toISOString();
    const rawDesc = entry.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] || "";
    const description = decodeXmlEntities(rawDesc);
    const viewsCount = Number(entry.match(/<media:statistics[^>]+views="(\d+)"/)?.[1] || 0);
    const likes = Number(entry.match(/<media:starRating[^>]+count="(\d+)"/)?.[1] || 0);

    parsed.push({
      youtubeId: videoId,
      title,
      description,
      channel: authorName || source.name,
      channelUrl: source.url,
      publishedAt,
      viewsCount,
      likes,
      isShort,
      sourceLeague: source.league,
    });
  }

  return parsed;
}

class FootballVideoAgent {
  private channelIdMap: Record<string, string> = {};
  private videos: Map<string, FootballVideo> = new Map();
  private channelLastFetched: Record<string, number> = {};
  private isBootstrapping = false;
  private bootstrapPromise: Promise<void> | null = null;
  private monitorTimer: ReturnType<typeof setInterval> | null = null;
  private backgroundCursor = 0;
  private lastAiError: string | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private aiInFlight = false;
  private aiNextAllowedAt = 0;
  private dynamicChannelsProvider: (() => YouTubeChannelSource[]) | null = null;

  constructor() {
    this.loadCache();
  }

  public setChannelsProvider(provider: () => YouTubeChannelSource[]): void {
    this.dynamicChannelsProvider = provider;
  }

  private getActiveChannels(): YouTubeChannelSource[] {
    const dynamicList = this.dynamicChannelsProvider ? this.dynamicChannelsProvider() : null;
    return Array.isArray(dynamicList) && dynamicList.length > 0 ? dynamicList : YOUTUBE_CHANNELS;
  }

  public async syncSingleSource(source: YouTubeChannelSource, runAi = true): Promise<number> {
    return this.syncChannels([source], runAi, false);
  }

  public getVideoCount(): number {
    return this.videos.size;
  }

  public getLastAiError(): string | null {
    return this.lastAiError;
  }

  private loadCache() {
    try {
      if (!fs.existsSync(CACHE_FILE)) return;
      const raw = fs.readFileSync(CACHE_FILE, "utf8");
      const data = JSON.parse(raw) as AgentCacheData;
      if (data.channelIdMap) this.channelIdMap = data.channelIdMap;
      if (data.channelLastFetched) this.channelLastFetched = data.channelLastFetched;
      if (data.videos) {
        for (const [id, vid] of Object.entries(data.videos)) {
          if (vid && vid.youtubeId) {
            this.videos.set(id, vid);
          }
        }
      }
    } catch {
      // ignore corrupted cache and rebuild fresh
    }
  }

  private scheduleSaveCache() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try {
        if (!fs.existsSync(CACHE_DIR)) {
          fs.mkdirSync(CACHE_DIR, { recursive: true });
        }
        const videosObj: Record<string, FootballVideo> = {};
        // Keep newest 1200 videos in cache
        const sorted = Array.from(this.videos.values())
          .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
          .slice(0, 1200);
        for (const v of sorted) {
          videosObj[v.youtubeId] = v;
        }
        const payload: AgentCacheData = {
          channelIdMap: this.channelIdMap,
          videos: videosObj,
          channelLastFetched: this.channelLastFetched,
          updatedAt: new Date().toISOString(),
        };
        fs.writeFileSync(CACHE_FILE, JSON.stringify(payload), "utf8");
      } catch {
        // ignore disk write errors
      }
    }, 1500);
  }

  private async resolveChannelId(source: YouTubeChannelSource): Promise<string | null> {
    if (source.channelId) return source.channelId;
    const key = (source.handle || source.url).toLowerCase();
    if (this.channelIdMap[key]) return this.channelIdMap[key];

    try {
      const res = await fetchWithTimeout(source.url);
      if (!res.ok) return null;
      const html = await res.text();
      const match =
        html.match(/channel_id=(UC[A-Za-z0-9_-]{22})/) ||
        html.match(/"externalId":"(UC[A-Za-z0-9_-]{22})"/) ||
        html.match(/"browseId":"(UC[A-Za-z0-9_-]{22})"/);
      if (match?.[1]) {
        this.channelIdMap[key] = match[1];
        this.scheduleSaveCache();
        return match[1];
      }
    } catch {
      // network/timeout error for individual channel
    }
    return null;
  }

  private async fetchChannelVideos(source: YouTubeChannelSource): Promise<RawFeedVideo[]> {
    const channelId = await this.resolveChannelId(source);
    if (!channelId) return [];

    try {
      const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
      const res = await fetchWithTimeout(feedUrl);
      if (!res.ok) return [];
      const xml = await res.text();
      const entries = parseAtomFeed(xml, source);
      const nonShorts = entries.filter((e) => !e.isShort);
      this.channelLastFetched[source.url.toLowerCase()] = Date.now();
      return nonShorts.length > 0 ? nonShorts : entries.slice(0, 4);
    } catch {
      return [];
    }
  }

  private async runWithConcurrency<T, R>(
    items: T[],
    limit: number,
    worker: (item: T) => Promise<R>
  ): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let idx = 0;

    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (idx < items.length) {
        const current = idx++;
        results[current] = await worker(items[current]);
      }
    });

    await Promise.all(runners);
    return results;
  }

  private upsertRawVideos(rawList: RawFeedVideo[]): FootballVideo[] {
    const newlyAddedOrUncurated: FootballVideo[] = [];

    for (const raw of rawList) {
      const existing = this.videos.get(raw.youtubeId);
      if (existing) {
        if (!existing.sourceLeagues.includes(raw.sourceLeague)) {
          existing.sourceLeagues.push(raw.sourceLeague);
        }
        if (raw.viewsCount > existing.viewsCount) {
          existing.viewsCount = raw.viewsCount;
          existing.views = formatViews(raw.viewsCount);
        }
        if (raw.likes > existing.likes) {
          existing.likes = raw.likes;
        }
        continue;
      }

      const heuristicHighlight = isHeuristicHighlight(raw.title);
      const video: FootballVideo = {
        id: raw.youtubeId,
        youtubeId: raw.youtubeId,
        league: raw.sourceLeague,
        sourceLeagues: [raw.sourceLeague],
        title: raw.title,
        subtitle: cleanDescription(raw.description, raw.title),
        channel: raw.channel,
        channelUrl: raw.channelUrl,
        viewsCount: raw.viewsCount,
        views: formatViews(raw.viewsCount),
        likes: raw.likes,
        dislikes: Math.max(0, Math.round(raw.likes * 0.03)),
        publishedAt: raw.publishedAt,
        ago: formatRelativeTime(raw.publishedAt),
        duration: heuristicHighlight ? "HIGHLIGHT" : "VIDEO",
        image: `https://i.ytimg.com/vi/${raw.youtubeId}/hqdefault.jpg`,
        youtubeUrl: `https://www.youtube.com/watch?v=${raw.youtubeId}`,
        embedUrl: `https://www.youtube.com/embed/${raw.youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1`,
        isHighlight: heuristicHighlight,
        highlightScore: heuristicHighlight ? 78 : 35,
        aiCurated: false,
      };

      this.videos.set(video.youtubeId, video);
      newlyAddedOrUncurated.push(video);
    }

    if (newlyAddedOrUncurated.length > 0) {
      this.scheduleSaveCache();
    }

    return newlyAddedOrUncurated;
  }

  private async curateVideosWithAI(candidates: FootballVideo[]): Promise<void> {
    if (candidates.length === 0 || this.aiInFlight) return;
    if (Date.now() < this.aiNextAllowedAt || isAllGeminiModelsBlocked()) return;

    this.aiInFlight = true;
    try {
      // Curate up to 60 newest uncurated videos in a single structured Gemini call
      const batch = candidates
        .filter((v) => !v.aiCurated)
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, 60);

      if (batch.length === 0) return;

      const inputPayload = batch.map((v) => ({
        id: v.youtubeId,
        title: v.title,
        channel: v.channel,
        sourceLeague: v.league,
        description: v.subtitle,
      }));

      const result = await generateCuratedJson({
        agentName: "FootballVideoAgent",
        systemInstruction:
          "You are an autonomous football highlights curation AI agent. Prioritize real match highlights and accurate league categorization.",
        contents:
          "Analyze these football YouTube videos from official league and club channels. " +
          "Determine whether each video is a match highlight (full/extended highlights, goals & highlights, match recap, shootout, classic match highlights), " +
          "score its match-highlight relevance from 0 to 100 (90-100 for official match highlights, 70-89 for goals/recaps, 40-69 for matchday cam/reactions, 0-39 for training/pressers/challenges), " +
          "assign the single best league category from [EPL, UEFA, LaLiga, Serie A, Bundesliga, Ligue 1, MLS, SPL] (e.g., Champions League/UCL/UEL matches go to UEFA even when uploaded by a domestic club), " +
          "and write a crisp 1-sentence subtitle (max 85 chars) describing the match or clip.\n\n" +
          JSON.stringify(inputPayload),
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              isHighlight: { type: Type.BOOLEAN },
              highlightScore: { type: Type.INTEGER },
              league: { type: Type.STRING },
              subtitle: { type: Type.STRING },
            },
            required: ["id", "isHighlight", "highlightScore", "league", "subtitle"],
          },
        },
      });

      if (!result.ok) {
        this.lastAiError = result.error;
        this.aiNextAllowedAt = Date.now() + (result.rateLimited ? 30 * 60_000 : 5 * 60_000);
        return;
      }

      const decisions = JSON.parse(result.text) as Array<{
        id: string;
        isHighlight: boolean;
        highlightScore: number;
        league: string;
        subtitle: string;
      }>;

      for (const item of decisions) {
        const target = this.videos.get(item.id);
        if (!target) continue;
        const validLeague = LEAGUE_CATEGORIES.includes(item.league as LeagueCategory)
          ? (item.league as LeagueCategory)
          : target.league;
        target.isHighlight = Boolean(item.isHighlight);
        target.highlightScore = Math.max(0, Math.min(100, Number(item.highlightScore) || 0));
        target.league = validLeague;
        if (!target.sourceLeagues.includes(validLeague)) {
          target.sourceLeagues.push(validLeague);
        }
        if (item.subtitle && item.subtitle.trim().length > 4) {
          target.subtitle = item.subtitle.trim().slice(0, 110);
        }
        target.duration = target.isHighlight ? "HIGHLIGHT" : "VIDEO";
        target.aiCurated = true;
      }

      this.lastAiError = null;
      // Space out AI curation cycles to at least 30 minutes to conserve API quota
      this.aiNextAllowedAt = Date.now() + 30 * 60_000;
      this.scheduleSaveCache();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.lastAiError = message;
      this.aiNextAllowedAt = Date.now() + 10 * 60_000;
      console.warn("[FootballVideoAgent] Curation parse error:", message);
    } finally {
      this.aiInFlight = false;
    }
  }

  public async syncChannels(
    channels: YouTubeChannelSource[],
    runAi = true,
    awaitAi = false
  ): Promise<number> {
    const rawBatches = await this.runWithConcurrency(channels, 10, (src) =>
      this.fetchChannelVideos(src)
    );
    const flatRaw = rawBatches.flat();
    const fresh = this.upsertRawVideos(flatRaw);

    if (runAi && Date.now() >= this.aiNextAllowedAt && !isAllGeminiModelsBlocked()) {
      const uncurated = fresh.length >= 6
        ? fresh
        : Array.from(this.videos.values())
            .filter((v) => !v.aiCurated)
            .slice(0, 60);
      if (uncurated.length >= 6 || (awaitAi && uncurated.length > 0)) {
        const aiTask = this.curateVideosWithAI(uncurated);
        if (awaitAi) {
          await aiTask;
        } else {
          void aiTask;
        }
      }
    }

    return fresh.length;
  }

  public start(): void {
    if (!this.bootstrapPromise) {
      this.bootstrapPromise = this.bootstrap();
    }

    if (!this.monitorTimer) {
      this.monitorTimer = setInterval(() => {
        this.runMonitoringCycle().catch((err) => {
          console.error("[FootballVideoAgent] Monitor cycle error:", err);
        });
      }, MONITOR_INTERVAL_MS);
    }
  }

  private async bootstrap(): Promise<void> {
    if (this.isBootstrapping) return;
    this.isBootstrapping = true;
    try {
      const channels = this.getActiveChannels();
      // Phase 1: Official league channels first for instant home + all 8 league tabs
      const officialChannels = channels.filter((c) => c.priority === 1);
      await this.syncChannels(officialChannels, true);

      // Phase 2: Flagship clubs + all 8 leagues top channels in background so every tab stays hot
      const topClubs = channels.filter((c) => c.priority === 2);
      const uniqueTopClubs = Array.from(
        new Map(topClubs.map((c) => [c.url.toLowerCase(), c])).values()
      );
      void this.syncChannels(uniqueTopClubs, true).catch((err) => {
        console.error("[FootballVideoAgent] Top clubs sync error:", err);
      });
    } finally {
      this.isBootstrapping = false;
    }
  }

  private async runMonitoringCycle(): Promise<void> {
    const channels = this.getActiveChannels();
    // Always re-check official league channels for brand-new highlights
    const officialChannels = channels.filter((c) => c.priority === 1);
    await this.syncChannels(officialChannels, true);

    // Also scan a rolling batch of 18 club channels across all 8 leagues
    const clubChannels = channels.filter((c) => c.priority > 1);
    const batch: YouTubeChannelSource[] = [];
    for (let i = 0; i < 18 && clubChannels.length > 0; i++) {
      batch.push(clubChannels[(this.backgroundCursor + i) % clubChannels.length]);
    }
    this.backgroundCursor = (this.backgroundCursor + 18) % Math.max(1, clubChannels.length);
    await this.syncChannels(batch, true);
  }

  public async ensureLeagueReady(league: LeagueCategory, expandMore = false): Promise<void> {
    const existingCount = Array.from(this.videos.values()).filter(
      (v) => v.league === league || v.sourceLeagues.includes(league)
    ).length;

    // Never block on external YouTube RSS fetches if we already have videos cached for this league!
    if (this.bootstrapPromise && existingCount === 0) {
      await this.bootstrapPromise;
    }

    const leagueChannels = this.getActiveChannels().filter((c) => c.league === league);
    const now = Date.now();
    const staleThreshold = expandMore ? 3 * 60 * 1000 : 12 * 60 * 1000;

    const toFetch = leagueChannels
      .filter((c) => {
        const last = this.channelLastFetched[c.url.toLowerCase()] || 0;
        return now - last > staleThreshold;
      })
      .sort((a, b) => a.priority - b.priority)
      .slice(0, expandMore ? 8 : 6);

    if (toFetch.length > 0) {
      if (!expandMore && existingCount >= 6) {
        // Return instant cached videos while refreshing silently in background
        void this.syncChannels(toFetch, true).catch(() => {});
      } else {
        await this.syncChannels(toFetch, true);
      }
    }
  }

  public async refreshLeague(league?: LeagueCategory): Promise<void> {
    const channelsList = this.getActiveChannels();
    if (league) {
      const channels = channelsList
        .filter((c) => c.league === league)
        .sort((a, b) => a.priority - b.priority)
        .slice(0, 12);
      await this.syncChannels(channels, true);
      return;
    }
    const official = channelsList.filter((c) => c.priority <= 2);
    const unique = Array.from(new Map(official.map((c) => [c.url.toLowerCase(), c])).values()).slice(0, 24);
    await this.syncChannels(unique, true);
  }

  private sortByHighlightThenNewest(list: FootballVideo[]): FootballVideo[] {
    return list.sort((a, b) => {
      const aIsHighlight = a.isHighlight || a.highlightScore >= 65;
      const bIsHighlight = b.isHighlight || b.highlightScore >= 65;
      if (aIsHighlight !== bIsHighlight) {
        return aIsHighlight ? -1 : 1;
      }
      return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
  }

  private hydrateAgo(video: FootballVideo): FootballVideo {
    return {
      ...video,
      ago: formatRelativeTime(video.publishedAt),
    };
  }

  public async getHomeVideos(limit = 12): Promise<{
    videos: FootballVideo[];
    aiError: string | null;
  }> {
    if (this.bootstrapPromise && this.videos.size < limit) {
      await this.bootstrapPromise;
    }

    const all = Array.from(this.videos.values());
    // Prioritize newest match highlights across all leagues for homepage
    const highlights = all
      .filter((v) => v.isHighlight || v.highlightScore >= 65)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

    const nonHighlights = all
      .filter((v) => !(v.isHighlight || v.highlightScore >= 65))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

    const combined = [...highlights, ...nonHighlights]
      .slice(0, limit)
      .map((v) => this.hydrateAgo(v));

    return {
      videos: combined,
      aiError: this.lastAiError,
    };
  }

  public getOfflineBundle(perLeagueLimit = 18): {
    updatedAt: string;
    home: FootballVideo[];
    leagues: Record<string, { videos: FootballVideo[]; total: number; hasMore: boolean }>;
  } {
    const all = Array.from(this.videos.values());
    const highlights = all
      .filter((v) => v.isHighlight || v.highlightScore >= 65)
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const nonHighlights = all
      .filter((v) => !(v.isHighlight || v.highlightScore >= 65))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const home = [...highlights, ...nonHighlights]
      .slice(0, 12)
      .map((v) => this.hydrateAgo(v));

    const leagues: Record<string, { videos: FootballVideo[]; total: number; hasMore: boolean }> = {};
    for (const lg of LEAGUE_CATEGORIES) {
      const matching = all.filter(
        (v) => v.league === lg || v.sourceLeagues.includes(lg)
      );
      const sorted = this.sortByHighlightThenNewest(matching);
      const sliced = sorted.slice(0, perLeagueLimit).map((v) => this.hydrateAgo(v));
      const unvisitedInLeague = this.getActiveChannels().some(
        (c) => c.league === lg && !this.channelLastFetched[c.url.toLowerCase()]
      );
      leagues[lg] = {
        videos: sliced,
        total: sorted.length,
        hasMore: perLeagueLimit < sorted.length || unvisitedInLeague,
      };
    }

    return {
      updatedAt: new Date().toISOString(),
      home,
      leagues,
    };
  }

  public async getCategoryVideos(params: {
    league?: LeagueCategory;
    query?: string;
    offset?: number;
    limit?: number;
    expand?: boolean;
  }): Promise<{
    videos: FootballVideo[];
    total: number;
    hasMore: boolean;
    aiError: string | null;
  }> {
    const league = params.league;
    const query = (params.query || "").trim().toLowerCase();
    const offset = Math.max(0, params.offset || 0);
    const limit = Math.min(40, Math.max(1, params.limit || 12));

    if (league && !query) {
      await this.ensureLeagueReady(league, Boolean(params.expand || offset > 0));
    } else if (this.bootstrapPromise) {
      await this.bootstrapPromise;
    }

    let list = Array.from(this.videos.values());

    if (query) {
      list = list.filter(
        (v) =>
          v.title.toLowerCase().includes(query) ||
          v.subtitle.toLowerCase().includes(query) ||
          v.channel.toLowerCase().includes(query) ||
          v.league.toLowerCase().includes(query)
      );
    } else if (league) {
      list = list.filter(
        (v) => v.league === league || v.sourceLeagues.includes(league)
      );
    }

    const sorted = this.sortByHighlightThenNewest(list);
    const sliced = sorted.slice(offset, offset + limit).map((v) => this.hydrateAgo(v));

    const unvisitedInLeague = league
      ? this.getActiveChannels().some(
          (c) => c.league === league && !this.channelLastFetched[c.url.toLowerCase()]
        )
      : false;

    return {
      videos: sliced,
      total: sorted.length,
      hasMore: offset + limit < sorted.length || (!query && unvisitedInLeague),
      aiError: this.lastAiError,
    };
  }
}

export const footballVideoAgent = new FootballVideoAgent();
