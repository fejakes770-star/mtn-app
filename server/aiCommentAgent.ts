// aiCommentAgent.ts — Autonomous local Gemini AI Fan Comment Agent
// Stores & serves comments locally (.cache/ai-comments-db.json) with zero external site API calls.
// Optionally delivers each newly generated comment to an in-process host sink when embedded in a parent project.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import {
  isAiCommentSyncConfigured,
  isAiCommentSyncLocallyEnabled,
  pushAiArticleReactionToSite,
  pushAiCommentToSite,
  type ArticleAiReaction,
} from "./aiCommentSync.ts";

const MODEL_NAME = "gemini-helium";
const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const DB_FILE = path.join(CACHE_DIR, "ai-comments-db.json");
const MAX_ARTICLES_STORED = 200;
const MAX_COMMENTS_PER_ARTICLE_STORED = 40;
const MAX_CACHED_ARTICLES = 80;

export interface FanPersona {
  id: string;
  author: string;
  handle: string;
  clubBadge: string;
  badge: string;
  avatarBg: string;
  style: string;
}

export interface StoredAiComment {
  id: string;
  articleId: string;
  author: string;
  handle: string;
  initials: string;
  avatarBg: string;
  personaId: string;
  clubBadge: string;
  badge: string;
  parentCommentId: string | null;
  text: string;
  createdAt: string;
  likes: number;
  likedBy: string[];
  source: "app_ai" | "app_user";
  syncedToSite: boolean;
  syncedAt: string | null;
  syncError: string | null;
}

export interface CachedArticleSummary {
  id: string;
  title: string;
  snippet: string;
  category: string;
  league?: string;
  publishedAt?: string;
}

export interface AiCommentAgentConfig {
  enabled: boolean;
  intervalMinutes: number;
  commentsPerArticle: number;
  includeReactions: boolean;
}

interface AiCommentDb {
  config: AiCommentAgentConfig;
  commentsByArticle: Record<string, StoredAiComment[]>;
  articleReactions: Record<string, Record<ArticleAiReaction, number>>;
  cachedArticles: CachedArticleSummary[];
  lastRemoteFetchAt: number;
  stats: {
    totalGenerated: number;
    totalSynced: number;
    lastRunAt: string | null;
    lastRunStatus: "idle" | "ok" | "error";
    lastError: string | null;
    lastBatchCount: number;
  };
}

const FAN_PERSONAS: FanPersona[] = [
  {
    id: "persona_chidi",
    author: "Chidi Okafor",
    handle: "@chidi_ball",
    clubBadge: "Arsenal",
    badge: "Matchday Regular",
    avatarBg: "#DC2626",
    style: "Passionate Premier League watcher, sharp tactical eye, concise and natural.",
  },
  {
    id: "persona_tunde",
    author: "Tunde Adeyemi",
    handle: "@tunde_fc",
    clubBadge: "Chelsea",
    badge: "Top Fan",
    avatarBg: "#1D4ED8",
    style: "Direct and energetic football fan, loves transfer talk and big-game mentality.",
  },
  {
    id: "persona_kemi",
    author: "Kemi Balogun",
    handle: "@kemi_pitch",
    clubBadge: "Barcelona",
    badge: "La Liga Fan",
    avatarBg: "#7C3AED",
    style: "Thoughtful, appreciates technical players and youth academy talent.",
  },
  {
    id: "persona_mateo",
    author: "Mateo Silva",
    handle: "@mateo_90min",
    clubBadge: "Real Madrid",
    badge: "UCL Watcher",
    avatarBg: "#0F766E",
    style: "Calm, confident about big trophies and decisive knockout moments.",
  },
  {
    id: "persona_dan",
    author: "Daniel Mensah",
    handle: "@dan_mensah",
    clubBadge: "Liverpool",
    badge: "Kop Voice",
    avatarBg: "#B91C1C",
    style: "Focuses on pressing, work rate, and squad depth over the full season.",
  },
  {
    id: "persona_sam",
    author: "Samira Hassan",
    handle: "@samira_fut",
    clubBadge: "Man City",
    badge: "Stats Fan",
    avatarBg: "#0284C7",
    style: "Measured and analytical, notices squad rotation and consistency.",
  },
  {
    id: "persona_ibrahim",
    author: "Ibrahim Musa",
    handle: "@ibrahim_utd",
    clubBadge: "Man United",
    badge: "Red Devil",
    avatarBg: "#991B1B",
    style: "Honest and expressive, quick to demand higher standards from players and coaches.",
  },
  {
    id: "persona_lucas",
    author: "Lucas Moretti",
    handle: "@lucas_calcio",
    clubBadge: "AC Milan",
    badge: "Serie A Fan",
    avatarBg: "#374151",
    style: "Enjoys European football storylines, managers, and defensive discipline.",
  },
  {
    id: "persona_emeka",
    author: "Emeka Nwosu",
    handle: "@emeka_goals",
    clubBadge: "Bayern Munich",
    badge: "Goal Hunter",
    avatarBg: "#BE123C",
    style: "Upbeat and punchy, reacts to strikers, records, and clinical finishing.",
  },
  {
    id: "persona_amara",
    author: "Amara Diallo",
    handle: "@amara_footy",
    clubBadge: "PSG",
    badge: "Rising Voice",
    avatarBg: "#1E40AF",
    style: "Modern football fan, follows stars across Europe and Saudi Pro League.",
  },
  {
    id: "persona_ben",
    author: "Ben Carter",
    handle: "@bencarter_ft",
    clubBadge: "Tottenham",
    badge: "Premier Fan",
    avatarBg: "#0F172A",
    style: "Witty and grounded, realistic about fixture congestion and injuries.",
  },
  {
    id: "persona_yusuf",
    author: "Yusuf Bello",
    handle: "@yusuf_tactics",
    clubBadge: "Al-Nassr",
    badge: "Global Fan",
    avatarBg: "#CA8A04",
    style: "Follows top European stars and Ronaldo closely, supportive and conversational.",
  },
];

const DEFAULT_DB: AiCommentDb = {
  config: {
    enabled: false,
    intervalMinutes: 25,
    commentsPerArticle: 3,
    includeReactions: true,
  },
  commentsByArticle: {},
  articleReactions: {},
  cachedArticles: [],
  lastRemoteFetchAt: 0,
  stats: {
    totalGenerated: 0,
    totalSynced: 0,
    lastRunAt: null,
    lastRunStatus: "idle",
    lastError: null,
    lastBatchCount: 0,
  },
};

function sanitizeArticleId(raw: string): string {
  return String(raw || "").trim().slice(0, 140);
}

function sanitizeCommentId(prefix = "aic"): string {
  const rand = crypto.randomBytes(6).toString("hex");
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, 72);
}

function safeReactions(raw?: Partial<Record<ArticleAiReaction, number>>): Record<ArticleAiReaction, number> {
  return {
    fire: Math.max(0, Number(raw?.fire) || 0),
    goal: Math.max(0, Number(raw?.goal) || 0),
    shock: Math.max(0, Number(raw?.shock) || 0),
    applause: Math.max(0, Number(raw?.applause) || 0),
  };
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = String(process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

class AiCommentAgent {
  private db: AiCommentDb = structuredClone(DEFAULT_DB);
  private loaded = false;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (fs.existsSync(DB_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Partial<AiCommentDb>;
        this.db = {
          config: {
            enabled: parsed.config?.enabled === true,
            intervalMinutes: Math.max(5, Math.min(240, Number(parsed.config?.intervalMinutes) || 25)),
            commentsPerArticle: Math.max(1, Math.min(6, Number(parsed.config?.commentsPerArticle) || 3)),
            includeReactions: parsed.config?.includeReactions !== false,
          },
          commentsByArticle:
            parsed.commentsByArticle && typeof parsed.commentsByArticle === "object"
              ? parsed.commentsByArticle
              : {},
          articleReactions:
            parsed.articleReactions && typeof parsed.articleReactions === "object"
              ? parsed.articleReactions
              : {},
          cachedArticles: Array.isArray(parsed.cachedArticles) ? parsed.cachedArticles : [],
          lastRemoteFetchAt: Number(parsed.lastRemoteFetchAt) || 0,
          stats: {
            totalGenerated: Math.max(0, Number(parsed.stats?.totalGenerated) || 0),
            totalSynced: Math.max(0, Number(parsed.stats?.totalSynced) || 0),
            lastRunAt: parsed.stats?.lastRunAt || null,
            lastRunStatus:
              parsed.stats?.lastRunStatus === "ok" || parsed.stats?.lastRunStatus === "error"
                ? parsed.stats.lastRunStatus
                : "idle",
            lastError: parsed.stats?.lastError || null,
            lastBatchCount: Math.max(0, Number(parsed.stats?.lastBatchCount) || 0),
          },
        };
      }
    } catch {
      this.db = structuredClone(DEFAULT_DB);
    }
  }

  private save(): void {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      // Bound stored article buckets to keep disk usage tidy
      const keys = Object.keys(this.db.commentsByArticle);
      if (keys.length > MAX_ARTICLES_STORED) {
        const sorted = keys.sort((a, b) => {
          const lastA = this.db.commentsByArticle[a]?.[0]?.createdAt || "";
          const lastB = this.db.commentsByArticle[b]?.[0]?.createdAt || "";
          return lastB.localeCompare(lastA);
        });
        for (const dropKey of sorted.slice(MAX_ARTICLES_STORED)) {
          delete this.db.commentsByArticle[dropKey];
        }
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.db, null, 2), "utf8");
    } catch {
      // keep in-memory state if disk write fails
    }
  }

  start(): void {
    this.ensureLoaded();
    this.reschedule();
  }

  private reschedule(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (!this.db.config.enabled) return;
    const ms = Math.max(5, this.db.config.intervalMinutes) * 60_000;
    this.timer = setInterval(() => {
      if (!this.db.config.enabled || this.running) return;
      void this.runBatch({ maxArticles: 2, source: "scheduled" });
    }, ms);
    if (typeof this.timer.unref === "function") {
      this.timer.unref();
    }
  }

  updateCachedArticles(list: CachedArticleSummary[]): void {
    this.ensureLoaded();
    if (!Array.isArray(list) || list.length === 0) return;
    const byId = new Map<string, CachedArticleSummary>();
    for (const item of list) {
      const id = sanitizeArticleId(item?.id || "");
      const title = String(item?.title || "").trim().slice(0, 260);
      if (!id || !title) continue;
      byId.set(id, {
        id,
        title,
        snippet: String(item?.snippet || "").trim().slice(0, 500),
        category: String(item?.category || "Football").trim().slice(0, 60),
        league: item?.league ? String(item.league).trim().slice(0, 60) : undefined,
        publishedAt: item?.publishedAt ? String(item.publishedAt).trim().slice(0, 60) : undefined,
      });
    }
    for (const existing of this.db.cachedArticles) {
      if (!byId.has(existing.id)) byId.set(existing.id, existing);
    }
    this.db.cachedArticles = Array.from(byId.values()).slice(0, MAX_CACHED_ARTICLES);
    this.save();
  }

  getState() {
    this.ensureLoaded();
    let localTotal = 0;
    let unsyncedTotal = 0;
    const recentComments: StoredAiComment[] = [];
    for (const list of Object.values(this.db.commentsByArticle)) {
      for (const c of list) {
        if (c.source === "app_ai") {
          localTotal += 1;
          if (!c.syncedToSite) unsyncedTotal += 1;
          recentComments.push(c);
        }
      }
    }
    recentComments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      config: { ...this.db.config },
      geminiConfigured: Boolean(String(process.env.GEMINI_API_KEY || "").trim()),
      syncKeyConfigured: isAiCommentSyncConfigured(),
      syncEnabledLocally: isAiCommentSyncLocallyEnabled(),
      running: this.running,
      cachedArticleCount: this.db.cachedArticles.length,
      stats: {
        ...this.db.stats,
        storedAiComments: localTotal,
        unsyncedAiComments: unsyncedTotal,
        articlesWithComments: Object.keys(this.db.commentsByArticle).length,
      },
      recentComments: recentComments.slice(0, 8),
    };
  }

  updateConfig(patch: Partial<AiCommentAgentConfig>) {
    this.ensureLoaded();
    if (typeof patch.enabled === "boolean") {
      this.db.config.enabled = patch.enabled;
    }
    if (patch.intervalMinutes !== undefined) {
      const n = Number(patch.intervalMinutes);
      if (Number.isFinite(n)) {
        this.db.config.intervalMinutes = Math.max(5, Math.min(240, Math.round(n)));
      }
    }
    if (patch.commentsPerArticle !== undefined) {
      const n = Number(patch.commentsPerArticle);
      if (Number.isFinite(n)) {
        this.db.config.commentsPerArticle = Math.max(1, Math.min(6, Math.round(n)));
      }
    }
    if (typeof patch.includeReactions === "boolean") {
      this.db.config.includeReactions = patch.includeReactions;
    }
    this.save();
    this.reschedule();
    return this.getState();
  }

  getArticleComments(articleId: string) {
    this.ensureLoaded();
    const id = sanitizeArticleId(articleId);
    const list = this.db.commentsByArticle[id] || [];
    const reactions = safeReactions(this.db.articleReactions[id]);
    return {
      articleId: id,
      comments: list.map((c) => ({
        id: c.id,
        uid: c.personaId || "",
        author: c.author,
        handle: c.handle,
        initials: c.initials,
        avatarBg: c.avatarBg,
        clubBadge: c.clubBadge,
        badge: c.badge,
        source: c.source,
        parentCommentId: c.parentCommentId,
        createdAt: c.createdAt,
        text: c.text,
        likes: Math.max(0, Number(c.likes) || 0),
        likedBy: Array.isArray(c.likedBy) ? c.likedBy : [],
        syncedToSite: c.syncedToSite,
      })),
      reactions,
    };
  }

  recordUserCommentMirror(
    articleId: string,
    payload: {
      id?: string;
      author: string;
      text: string;
      userId?: string;
      clubBadge?: string;
      parentCommentId?: string | null;
      createdAt?: string;
    }
  ): StoredAiComment {
    this.ensureLoaded();
    const cleanArticleId = sanitizeArticleId(articleId);
    const author = String(payload.author || "Football Fan").trim().slice(0, 80) || "Football Fan";
    const text = String(payload.text || "").trim().slice(0, 2000);
    const id =
      payload.id && /^[A-Za-z0-9_-]{4,80}$/.test(payload.id)
        ? payload.id
        : sanitizeCommentId("usr");
    const comment: StoredAiComment = {
      id,
      articleId: cleanArticleId,
      author,
      handle: `@${author.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16) || "fan"}`,
      initials: author.slice(0, 1).toUpperCase() || "F",
      avatarBg: "#16a34a",
      personaId: String(payload.userId || "").slice(0, 80),
      clubBadge: String(payload.clubBadge || "").slice(0, 60),
      badge: "",
      parentCommentId: payload.parentCommentId ? String(payload.parentCommentId).slice(0, 120) : null,
      text,
      createdAt: payload.createdAt || new Date().toISOString(),
      likes: 0,
      likedBy: [],
      source: "app_user",
      syncedToSite: true,
      syncedAt: new Date().toISOString(),
      syncError: null,
    };
    const existing = this.db.commentsByArticle[cleanArticleId] || [];
    if (!existing.some((c) => c.id === comment.id)) {
      this.db.commentsByArticle[cleanArticleId] = [comment, ...existing].slice(
        0,
        MAX_COMMENTS_PER_ARTICLE_STORED
      );
      this.save();
    }
    return comment;
  }

  toggleLocalCommentLike(articleId: string, commentId: string, voterId: string) {
    this.ensureLoaded();
    const cleanArticleId = sanitizeArticleId(articleId);
    const cleanVoter = String(voterId || "").trim().slice(0, 120);
    const list = this.db.commentsByArticle[cleanArticleId];
    if (!list || !cleanVoter) return null;
    const target = list.find((c) => c.id === commentId);
    if (!target) return null;
    const idx = target.likedBy.indexOf(cleanVoter);
    if (idx >= 0) {
      target.likedBy.splice(idx, 1);
      target.likes = Math.max(0, target.likes - 1);
    } else {
      target.likedBy.push(cleanVoter);
      target.likes += 1;
    }
    this.save();
    return {
      commentId: target.id,
      likes: target.likes,
      liked: idx < 0,
    };
  }

  private async maybeFetchArticlesOnce(): Promise<void> {
    // No external site API calls: articles are supplied directly by the host feed or admin UI.
  }

  private pickPersonas(count: number, usedIds: Set<string>): FanPersona[] {
    const available = FAN_PERSONAS.filter((p) => !usedIds.has(p.id));
    const pool = available.length >= count ? [...available] : [...FAN_PERSONAS];
    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, count);
  }

  private async generateForArticle(
    ai: GoogleGenAI,
    article: CachedArticleSummary,
    targetCount: number
  ): Promise<{ comments: StoredAiComment[]; reaction?: ArticleAiReaction }> {
    const existing = this.db.commentsByArticle[article.id] || [];
    const usedPersonas = new Set(existing.map((c) => c.personaId));
    const chosenPersonas = this.pickPersonas(targetCount, usedPersonas);

    const personaBrief = chosenPersonas
      .map((p) => `- personaId: "${p.id}", name: "${p.author}", club: "${p.clubBadge}", tone: "${p.style}"`)
      .join("\n");

    const prompt = [
      `You are generating natural, realistic, short football fan comments for a sports news article in a mobile football news app.`,
      `Keep every comment strictly grounded in the article headline and summary below. No hashtags, no spam, no robotic phrases, no mentioning AI.`,
      `Vary sentence length naturally (8 to 28 words each). Some can briefly react or agree/disagree naturally.`,
      ``,
      `Article Category: ${article.category}`,
      `Headline: ${article.title}`,
      `Summary: ${article.snippet || article.title}`,
      ``,
      `Write exactly ${chosenPersonas.length} comments, one for each persona below:`,
      personaBrief,
      ``,
      `Also pick one overall article reaction emoji key from: "fire", "goal", "shock", "applause".`,
    ].join("\n");

    const schema = {
      type: "object",
      properties: {
        comments: {
          type: "array",
          items: {
            type: "object",
            properties: {
              personaId: { type: "string" },
              text: { type: "string" },
            },
            required: ["personaId", "text"],
          },
        },
        reaction: {
          type: "string",
          enum: ["fire", "goal", "shock", "applause"],
        },
      },
      required: ["comments", "reaction"],
    };

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      input: prompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema,
      },
    });

    const rawText = String(interaction.output_text || "").trim();
    if (!rawText) {
      throw new Error("Empty response from Gemini model");
    }

    const parsed = JSON.parse(rawText) as {
      comments?: Array<{ personaId?: string; text?: string }>;
      reaction?: string;
    };

    const personaMap = new Map(chosenPersonas.map((p) => [p.id, p]));
    const nowMs = Date.now();
    const out: StoredAiComment[] = [];

    (parsed.comments || []).slice(0, targetCount).forEach((entry, idx) => {
      const text = String(entry?.text || "").trim().replace(/^["']|["']$/g, "").slice(0, 600);
      if (!text || text.length < 4) return;
      const persona =
        personaMap.get(String(entry?.personaId || "")) || chosenPersonas[idx % chosenPersonas.length];
      if (!persona) return;
      // Stagger timestamps slightly so comments feel organic
      const createdAt = new Date(nowMs - (chosenPersonas.length - idx) * 60_000).toISOString();
      out.push({
        id: sanitizeCommentId("aic"),
        articleId: article.id,
        author: persona.author,
        handle: persona.handle,
        initials: persona.author.slice(0, 1).toUpperCase() || "F",
        avatarBg: persona.avatarBg,
        personaId: persona.id,
        clubBadge: persona.clubBadge,
        badge: persona.badge,
        parentCommentId: null,
        text,
        createdAt,
        likes: 0,
        likedBy: [],
        source: "app_ai",
        syncedToSite: false,
        syncedAt: null,
        syncError: null,
      });
    });

    const reaction =
      parsed.reaction === "fire" ||
      parsed.reaction === "goal" ||
      parsed.reaction === "shock" ||
      parsed.reaction === "applause"
        ? (parsed.reaction as ArticleAiReaction)
        : undefined;

    return { comments: out, reaction };
  }

  async runBatch(options?: {
    articles?: CachedArticleSummary[];
    maxArticles?: number;
    commentsPerArticle?: number;
    source?: "manual" | "scheduled";
  }) {
    this.ensureLoaded();
    if (this.running) {
      return {
        ok: false,
        error: "AI Comment Agent is already running a batch.",
        generatedCount: 0,
        syncedCount: 0,
        state: this.getState(),
      };
    }

    const ai = createGeminiClient();
    if (!ai) {
      const errMsg = "GEMINI_API_KEY is not configured on the server.";
      this.db.stats.lastRunAt = new Date().toISOString();
      this.db.stats.lastRunStatus = "error";
      this.db.stats.lastError = errMsg;
      this.save();
      return {
        ok: false,
        error: errMsg,
        generatedCount: 0,
        syncedCount: 0,
        state: this.getState(),
      };
    }

    this.running = true;
    try {
      if (Array.isArray(options?.articles) && options.articles.length > 0) {
        this.updateCachedArticles(options.articles);
      } else {
        await this.maybeFetchArticlesOnce();
      }

      const maxArticles = Math.max(1, Math.min(3, Number(options?.maxArticles) || 2));
      const desiredPerArticle = Math.max(
        1,
        Math.min(6, Number(options?.commentsPerArticle) || this.db.config.commentsPerArticle)
      );

      // Prefer articles that have fewer than desiredPerArticle AI comments
      const candidates = this.db.cachedArticles.filter((art) => {
        const existingAiCount = (this.db.commentsByArticle[art.id] || []).filter(
          (c) => c.source === "app_ai"
        ).length;
        return existingAiCount < desiredPerArticle;
      });

      const targets = (candidates.length > 0 ? candidates : this.db.cachedArticles).slice(0, maxArticles);

      if (targets.length === 0) {
        const errMsg = "No cached articles available yet. Open or sync Posts first.";
        this.db.stats.lastRunAt = new Date().toISOString();
        this.db.stats.lastRunStatus = "error";
        this.db.stats.lastError = errMsg;
        this.save();
        return {
          ok: false,
          error: errMsg,
          generatedCount: 0,
          syncedCount: 0,
          state: this.getState(),
        };
      }

      let generatedCount = 0;
      let syncedCount = 0;
      const canPushToSite = isAiCommentSyncLocallyEnabled() && isAiCommentSyncConfigured();

      for (const art of targets) {
        const existing = this.db.commentsByArticle[art.id] || [];
        const existingAiCount = existing.filter((c) => c.source === "app_ai").length;
        const needed = Math.max(1, Math.min(desiredPerArticle, desiredPerArticle - existingAiCount || 1));

        const { comments: created, reaction } = await this.generateForArticle(ai, art, needed);

        if (created.length > 0) {
          this.db.commentsByArticle[art.id] = [...created, ...existing].slice(
            0,
            MAX_COMMENTS_PER_ARTICLE_STORED
          );
          generatedCount += created.length;
          this.db.stats.totalGenerated += created.length;

          // Single event-driven push per comment ONLY if Admin enabled site sync AND secret is present
          if (canPushToSite) {
            for (const c of created) {
              const pushed = await pushAiCommentToSite({
                id: c.id,
                articleId: c.articleId,
                author: c.author,
                text: c.text,
                personaId: c.personaId,
                clubBadge: c.clubBadge,
                badge: c.badge,
                parentCommentId: c.parentCommentId || undefined,
                createdAt: c.createdAt,
              });
              if (pushed) {
                c.syncedToSite = true;
                c.syncedAt = new Date().toISOString();
                syncedCount += 1;
                this.db.stats.totalSynced += 1;
              } else {
                c.syncError = "Host sink skipped or paused";
              }
            }
          }
        }

        if (this.db.config.includeReactions && reaction) {
          const rx = safeReactions(this.db.articleReactions[art.id]);
          rx[reaction] += 1;
          this.db.articleReactions[art.id] = rx;
          if (canPushToSite) {
            await pushAiArticleReactionToSite(art.id, `ai_voter_${art.id.slice(0, 24)}`, reaction);
          }
        }
      }

      this.db.stats.lastRunAt = new Date().toISOString();
      this.db.stats.lastRunStatus = "ok";
      this.db.stats.lastError = null;
      this.db.stats.lastBatchCount = generatedCount;
      this.save();

      return {
        ok: true,
        generatedCount,
        syncedCount,
        state: this.getState(),
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate AI comments";
      this.db.stats.lastRunAt = new Date().toISOString();
      this.db.stats.lastRunStatus = "error";
      this.db.stats.lastError = msg.slice(0, 260);
      this.save();
      return {
        ok: false,
        error: this.db.stats.lastError,
        generatedCount: 0,
        syncedCount: 0,
        state: this.getState(),
      };
    } finally {
      this.running = false;
    }
  }
}

export const aiCommentAgent = new AiCommentAgent();
