import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { LEAGUE_CATEGORIES, type LeagueCategory } from "./server/youtubeChannels.ts";
import { footballVideoAgent } from "./server/videoAgent.ts";
import { footballPlayerAgent, type PlayerLeagueId } from "./server/playerAgent.ts";
import { footballClubAgent } from "./server/clubAgent.ts";
import { footballMatchAgent } from "./server/matchAgent.ts";
import { footballStatsAgent, type StatsLeagueId } from "./server/statsAgent.ts";
import { analystAgent } from "./server/analystAgent.ts";
import { matchCenterAgent } from "./server/matchCenterAgent.ts";
import { matchChatStore } from "./server/matchChatStore.ts";
import { broadcastLiveUpdate, registerSseClient } from "./server/liveEvents.ts";
import { sourcesManager } from "./server/sourcesManager.ts";
import { leaguesManager } from "./server/leaguesManager.ts";
import {
  isAiCommentSyncConfigured,
  isAiCommentSyncLocallyEnabled,
  isSiteAcceptingAiComments,
  pushAiArticleReactionToSite,
  pushAiCommentReactionToSite,
  pushAiCommentToSite,
  setAiCommentSyncLocallyEnabled,
  type ArticleAiReaction,
  type CommentAiReaction,
} from "./server/aiCommentSync.ts";
import { aiCommentAgent } from "./server/aiCommentAgent.ts";
import { getProxiedImage } from "./server/mfnFeedCache.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json());

  // Wire autonomous LiveScore eye-watch propagation -> Club & Player stats + real-time SSE clients
  footballMatchAgent.setOnLiveChanges(async (event) => {
    const snapshotSync = footballClubAgent.syncClubMatchSnapshots(event.changedMatches);
    const affectedClubIds = new Set<string>(snapshotSync.affectedClubIds);
    const affectedClubNames = new Set<string>(snapshotSync.affectedClubNames);

    let statsChanged = false;
    if (event.statsImpactMatches.length > 0) {
      const clubTargets: Array<{ clubName: string; externalId?: string }> = [];
      for (const m of event.statsImpactMatches) {
        if (m.home?.name) clubTargets.push({ clubName: m.home.name, externalId: m.home.externalId });
        if (m.away?.name) clubTargets.push({ clubName: m.away.name, externalId: m.away.externalId });
      }
      const statResult = await footballPlayerAgent.refreshClubsFromMatchEvent(clubTargets);
      for (const cid of statResult.updatedClubIds) affectedClubIds.add(cid);
      for (const cname of statResult.updatedClubNames) affectedClubNames.add(cname);
      statsChanged = statResult.updatedPlayerCount > 0;
      void footballStatsAgent.syncAllCurrentLeagues(true);
    }

    broadcastLiveUpdate({
      type: statsChanged ? "stats_updated" : "matches_updated",
      changedDateKeys: event.changedDateKeys,
      changedMatchIds: event.changedMatches.map((m) => m.id),
      affectedClubIds: Array.from(affectedClubIds),
      affectedClubNames: Array.from(affectedClubNames),
      statsChanged,
      updatedAt: event.updatedAt,
    });
  });

  footballStatsAgent.setOnStatsUpdated((updatedLeagues, updatedAt) => {
    broadcastLiveUpdate({
      type: "stats_page_updated",
      updatedLeagues,
      statsChanged: true,
      updatedAt,
    });
  });

  analystAgent.setOnUpdated((updatedAt) => {
    broadcastLiveUpdate({
      type: "stats_page_updated",
      statsChanged: true,
      updatedAt,
    });
  });

  // Kick off autonomous YouTube monitoring + 7-day Player, 6-day Club, 20s/4m Match, LiveScore Stats & Opta Analyst AI Agents
  footballVideoAgent.start();
  footballClubAgent.start();
  footballPlayerAgent.start();
  footballMatchAgent.start();
  footballStatsAgent.start();
  analystAgent.start();
  sourcesManager.start();
  aiCommentAgent.start();

  const requireAdmin: express.RequestHandler = async (req, res, next) => {
    const authResult = await sourcesManager.verifyAdminToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error || "Unauthorized" });
      return;
    }
    next();
  };

  app.get("/api/live/events", (req, res) => {
    registerSseClient(req, res);
  });

  app.get("/api/news/live", (req, res) => {
    try {
      const limit = Math.min(80, Math.max(5, Number(req.query.limit) || 40));
      const articles = sourcesManager.getPublicLiveArticles(limit);
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json({ articles });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load live news";
      res.status(500).json({ error: message, articles: [] });
    }
  });

  // Fast local disk/memory cached image proxy (no external site API calls)
  app.get("/api/img-proxy", async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
      if (!rawUrl || rawUrl.length > 2048) {
        res.status(400).end();
        return;
      }
      const img = await getProxiedImage(rawUrl);
      if (!img) {
        res.status(404).end();
        return;
      }
      res.setHeader("Content-Type", img.contentType);
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      res.send(img.buffer);
    } catch {
      res.status(404).end();
    }
  });

  app.get("/api/admin/sources", requireAdmin, (_req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json(sourcesManager.getSnapshot());
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load AI sources";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/admin/sources", requireAdmin, (req, res) => {
    const created = sourcesManager.addSource(req.body || {});
    if (!created.ok) {
      res.status(400).json({ error: created.error || "Invalid data source" });
      return;
    }
    res.status(201).json({ source: created.source, snapshot: sourcesManager.getSnapshot() });
  });

  app.patch("/api/admin/sources/:id", requireAdmin, (req, res) => {
    const updated = sourcesManager.updateSource(req.params.id, req.body || {});
    if (!updated.ok) {
      res.status(updated.error === "Source not found" ? 404 : 400).json({ error: updated.error });
      return;
    }
    res.json({ source: updated.source, snapshot: sourcesManager.getSnapshot() });
  });

  app.delete("/api/admin/sources/:id", requireAdmin, (req, res) => {
    const removed = sourcesManager.deleteSource(req.params.id);
    if (!removed) {
      res.status(404).json({ error: "Source not found" });
      return;
    }
    res.json({ ok: true, snapshot: sourcesManager.getSnapshot() });
  });

  app.post("/api/admin/sources/sync", requireAdmin, async (req, res) => {
    try {
      const sourceId = typeof req.body?.sourceId === "string" ? req.body.sourceId.trim() : undefined;
      const scope =
        req.body?.scope === "website" || req.body?.scope === "youtube" ? req.body.scope : "all";
      const run = await sourcesManager.syncSources({ sourceId, scope, trigger: "manual" });
      res.json({ run, snapshot: sourcesManager.getSnapshot() });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Sync failed";
      res.status(500).json({ error: message });
    }
  });

  app.patch("/api/admin/automation", requireAdmin, (req, res) => {
    const automation = sourcesManager.updateAutomation(req.body || {});
    res.json({ automation, snapshot: sourcesManager.getSnapshot() });
  });

  // Local AI Comment & Reaction Sink (in-process host bridge)
  app.get("/api/admin/ai-comments/status", requireAdmin, async (req, res) => {
    const force = req.query.force === "1" || req.query.force === "true";
    const configured = isAiCommentSyncConfigured();
    const enabledLocally = isAiCommentSyncLocallyEnabled();
    const siteEnabled =
      configured && enabledLocally && force ? await isSiteAcceptingAiComments(true) : null;
    res.setHeader("Cache-Control", "no-store");
    res.json({
      configured,
      enabledLocally,
      siteEnabled,
      enabled: Boolean(configured && enabledLocally && siteEnabled !== false),
    });
  });

  app.patch("/api/admin/ai-comments/status", requireAdmin, (req, res) => {
    const requested = req.body?.enabled;
    if (typeof requested !== "boolean") {
      res.status(400).json({ error: "enabled boolean is required" });
      return;
    }
    const enabledLocally = setAiCommentSyncLocallyEnabled(requested);
    const configured = isAiCommentSyncConfigured();
    res.setHeader("Cache-Control", "no-store");
    res.json({
      configured,
      enabledLocally,
      siteEnabled: null,
      enabled: Boolean(configured && enabledLocally),
    });
  });

  app.post("/api/admin/ai-comments/sync", requireAdmin, async (req, res) => {
    const body = req.body || {};
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const articleId = typeof body.articleId === "string" ? body.articleId.trim() : "";
    const author = typeof body.author === "string" ? body.author.trim() : "";
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!/^[A-Za-z0-9_-]{4,80}$/.test(id) || !articleId || !author || !text) {
      res.status(400).json({ ok: false, error: "Invalid AI comment payload" });
      return;
    }
    const ok = await pushAiCommentToSite({
      id,
      articleId,
      author,
      text,
      personaId: typeof body.personaId === "string" ? body.personaId : undefined,
      clubBadge: typeof body.clubBadge === "string" ? body.clubBadge : undefined,
      badge: typeof body.badge === "string" ? body.badge : undefined,
      parentCommentId: typeof body.parentCommentId === "string" ? body.parentCommentId : undefined,
      createdAt: typeof body.createdAt === "string" ? body.createdAt : undefined,
    });
    res.json({ ok });
  });

  app.post("/api/admin/ai-comments/react-article", requireAdmin, async (req, res) => {
    const body = req.body || {};
    const articleId = typeof body.articleId === "string" ? body.articleId.trim() : "";
    const voterId = typeof body.voterId === "string" ? body.voterId.trim() : "";
    const reaction = typeof body.reaction === "string" ? body.reaction : "";
    if (!articleId || !voterId || !["fire", "goal", "shock", "applause"].includes(reaction)) {
      res.status(400).json({ ok: false, error: "Invalid article reaction payload" });
      return;
    }
    const ok = await pushAiArticleReactionToSite(articleId, voterId, reaction as ArticleAiReaction);
    res.json({ ok });
  });

  app.post("/api/admin/ai-comments/react-comment", requireAdmin, async (req, res) => {
    const body = req.body || {};
    const articleId = typeof body.articleId === "string" ? body.articleId.trim() : "";
    const commentId = typeof body.commentId === "string" ? body.commentId.trim() : "";
    const voterId = typeof body.voterId === "string" ? body.voterId.trim() : "";
    const reaction = typeof body.reaction === "string" ? body.reaction : "";
    if (
      !articleId ||
      !commentId ||
      !voterId ||
      !["like", "love", "haha", "wow", "sad", "angry"].includes(reaction)
    ) {
      res.status(400).json({ ok: false, error: "Invalid comment reaction payload" });
      return;
    }
    const ok = await pushAiCommentReactionToSite(
      articleId,
      commentId,
      voterId,
      reaction as CommentAiReaction
    );
    res.json({ ok });
  });

  // Public local AI Comment Agent read/like/mirror routes
  app.get("/api/articles/:id/ai-comments", (req, res) => {
    const articleId = decodeURIComponent(String(req.params.id || "")).trim();
    if (!articleId || articleId.length > 140) {
      res.status(400).json({ error: "Invalid article ID", comments: [], reactions: {} });
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.json(aiCommentAgent.getArticleComments(articleId));
  });

  app.post("/api/articles/:id/ai-comments/:commentId/like", (req, res) => {
    const articleId = decodeURIComponent(String(req.params.id || "")).trim();
    const commentId = decodeURIComponent(String(req.params.commentId || "")).trim();
    const voterId = typeof req.body?.voterId === "string" ? req.body.voterId.trim() : "";
    if (!articleId || !commentId || !voterId) {
      res.status(400).json({ error: "Invalid like request" });
      return;
    }
    const result = aiCommentAgent.toggleLocalCommentLike(articleId, commentId, voterId);
    if (!result) {
      res.status(404).json({ error: "Comment not found" });
      return;
    }
    res.json(result);
  });

  app.post("/api/articles/:id/ai-comments/mirror", (req, res) => {
    const articleId = decodeURIComponent(String(req.params.id || "")).trim();
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const author = typeof req.body?.author === "string" ? req.body.author.trim() : "Football Fan";
    if (!articleId || !text) {
      res.status(400).json({ error: "articleId and text are required" });
      return;
    }
    const comment = aiCommentAgent.recordUserCommentMirror(articleId, {
      id: typeof req.body?.id === "string" ? req.body.id : undefined,
      author,
      text,
      userId: typeof req.body?.userId === "string" ? req.body.userId : undefined,
      clubBadge: typeof req.body?.clubBadge === "string" ? req.body.clubBadge : undefined,
      parentCommentId:
        typeof req.body?.parentCommentId === "string" ? req.body.parentCommentId : null,
      createdAt: typeof req.body?.createdAt === "string" ? req.body.createdAt : undefined,
    });
    res.status(201).json({ ok: true, comment });
  });

  // Admin controls for the local Gemini AI Comment Agent
  app.get("/api/admin/ai-comments/agent", requireAdmin, (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(aiCommentAgent.getState());
  });

  app.patch("/api/admin/ai-comments/agent", requireAdmin, (req, res) => {
    const body = req.body || {};
    const state = aiCommentAgent.updateConfig({
      enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
      intervalMinutes: body.intervalMinutes !== undefined ? Number(body.intervalMinutes) : undefined,
      commentsPerArticle:
        body.commentsPerArticle !== undefined ? Number(body.commentsPerArticle) : undefined,
      includeReactions:
        typeof body.includeReactions === "boolean" ? body.includeReactions : undefined,
    });
    res.setHeader("Cache-Control", "no-store");
    res.json(state);
  });

  app.post("/api/admin/ai-comments/agent/run", requireAdmin, async (req, res) => {
    const body = req.body || {};
    const articles = Array.isArray(body.articles) ? body.articles.slice(0, 40) : undefined;
    const maxArticles = body.maxArticles !== undefined ? Number(body.maxArticles) : 2;
    const commentsPerArticle =
      body.commentsPerArticle !== undefined ? Number(body.commentsPerArticle) : undefined;
    const result = await aiCommentAgent.runBatch({
      articles,
      maxArticles,
      commentsPerArticle,
      source: "manual",
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  // Public & Admin Managed Leagues endpoints (synced across Stats Page + Matches Super Computer Prediction)
  const buildAdminLeaguesPayload = () => ({
    leagues: leaguesManager.getAllLeagues().map((l) => ({
      ...l,
      summary: footballStatsAgent.getLeagueSummary(l.id),
    })),
    statsLeagues: leaguesManager.getStatsLeagues(),
    predictionLeagues: leaguesManager.getPredictionLeagues(),
    updatedAt: leaguesManager.getUpdatedAt(),
  });

  app.get("/api/leagues", (_req, res) => {
    try {
      res.setHeader("Cache-Control", "no-cache");
      res.json({
        leagues: leaguesManager.getAllLeagues(),
        statsLeagues: leaguesManager.getStatsLeagues(),
        predictionLeagues: leaguesManager.getPredictionLeagues(),
        updatedAt: leaguesManager.getUpdatedAt(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load leagues";
      res.status(500).json({ error: message, leagues: [] });
    }
  });

  app.get("/api/admin/leagues", requireAdmin, (_req, res) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json(buildAdminLeaguesPayload());
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load admin leagues";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/admin/leagues/lookup", requireAdmin, async (req, res) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const suggestions = await leaguesManager.lookupFotmobLeagues(q);
      res.json({ suggestions });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "League lookup failed";
      res.status(500).json({ error: message, suggestions: [] });
    }
  });

  app.post("/api/admin/leagues", requireAdmin, async (req, res) => {
    try {
      const created = await leaguesManager.addLeague(req.body || {});
      if (!created.ok) {
        res.status(400).json({ error: created.error });
        return;
      }
      // Immediately trigger AI agent fetch for the newly added league (with 3s timeout protections inside)
      await Promise.race([
        Promise.allSettled([
          footballStatsAgent.syncSingleLeague(created.league.id, true),
          analystAgent.syncNow(false),
        ]),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
      broadcastLiveUpdate({
        type: "leagues_updated",
        leagueId: created.league.id,
        statsChanged: true,
        updatedAt: new Date().toISOString(),
      });
      res.status(201).json({
        league: {
          ...created.league,
          summary: footballStatsAgent.getLeagueSummary(created.league.id),
        },
        ...buildAdminLeaguesPayload(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to add league";
      res.status(500).json({ error: message });
    }
  });

  app.patch("/api/admin/leagues/:id", requireAdmin, async (req, res) => {
    try {
      const updated = await leaguesManager.updateLeague(req.params.id, req.body || {});
      if (!updated.ok) {
        res.status(updated.error === "League not found" ? 404 : 400).json({ error: updated.error });
        return;
      }
      if (updated.league.active) {
        void footballStatsAgent.syncSingleLeague(updated.league.id, false);
      }
      broadcastLiveUpdate({
        type: "leagues_updated",
        leagueId: updated.league.id,
        statsChanged: true,
        updatedAt: new Date().toISOString(),
      });
      res.json({
        league: {
          ...updated.league,
          summary: footballStatsAgent.getLeagueSummary(updated.league.id),
        },
        ...buildAdminLeaguesPayload(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update league";
      res.status(500).json({ error: message });
    }
  });

  app.delete("/api/admin/leagues/:id", requireAdmin, (req, res) => {
    const removed = leaguesManager.deleteLeague(req.params.id);
    if (!removed) {
      res.status(404).json({ error: "League not found" });
      return;
    }
    broadcastLiveUpdate({
      type: "leagues_updated",
      statsChanged: true,
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true, ...buildAdminLeaguesPayload() });
  });

  app.post("/api/admin/leagues/:id/sync", requireAdmin, async (req, res) => {
    try {
      const id = decodeURIComponent(String(req.params.id || "")).trim();
      const lg = leaguesManager.getLeagueById(id);
      if (!lg) {
        res.status(404).json({ error: "League not found" });
        return;
      }
      await Promise.allSettled([
        footballStatsAgent.syncSingleLeague(lg.id, true),
        analystAgent.syncNow(true),
      ]);
      broadcastLiveUpdate({
        type: "stats_page_updated",
        updatedLeagues: [lg.id],
        statsChanged: true,
        updatedAt: new Date().toISOString(),
      });
      res.json({
        ok: true,
        league: {
          ...lg,
          summary: footballStatsAgent.getLeagueSummary(lg.id),
        },
        ...buildAdminLeaguesPayload(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to sync league";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/admin/leagues/reset", requireAdmin, (_req, res) => {
    leaguesManager.resetToDefaults();
    void footballStatsAgent.syncAllCurrentLeagues(false);
    broadcastLiveUpdate({
      type: "leagues_updated",
      statsChanged: true,
      updatedAt: new Date().toISOString(),
    });
    res.json({ ok: true, ...buildAdminLeaguesPayload() });
  });

  app.get("/api/stats/offline-bundle", async (req, res) => {
    try {
      const since = typeof req.query.since === "string" ? req.query.since.trim() : undefined;
      const data = await footballStatsAgent.getOfflineBundle(since);
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to build offline stats bundle";
      res.status(500).json({ error: message, upToDate: false, bundles: {} });
    }
  });

  app.get("/api/stats/league", async (req, res) => {
    try {
      const league = (typeof req.query.league === "string" ? req.query.league.trim() : "EPL") as StatsLeagueId;
      const season = typeof req.query.season === "string" ? req.query.season.trim() : "26/27";
      const force = req.query.force === "1" || req.query.force === "true";
      const data = await footballStatsAgent.getLeagueStats({
        leagueId: league,
        season,
        force,
      });
      res.setHeader("Cache-Control", force ? "no-store" : "public, max-age=60");
      res.json({ bundle: data });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load league stats";
      res.status(500).json({ error: message, bundle: null });
    }
  });

  app.post("/api/stats/refresh", async (_req, res) => {
    try {
      const updatedLeagues = await footballStatsAgent.syncAllCurrentLeagues(true);
      const data = await footballStatsAgent.getOfflineBundle();
      res.json({ ...data, updatedLeagues });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to refresh stats";
      res.status(500).json({ error: message, upToDate: false, bundles: {} });
    }
  });

  app.get("/api/analyst/offline-bundle", (_req, res) => {
    try {
      const bundle = analystAgent.getPredictionsBundle();
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json(bundle);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to build analyst predictions bundle";
      res.status(500).json({ error: message, leagues: {} });
    }
  });

  app.get("/api/analyst/predictions", (req, res) => {
    try {
      const league = typeof req.query.league === "string" ? (req.query.league.trim() as StatsLeagueId) : undefined;
      const bundle = analystAgent.getPredictionsBundle(league);
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json(bundle);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load analyst predictions";
      res.status(500).json({ error: message, leagues: {} });
    }
  });

  app.post("/api/analyst/refresh", async (_req, res) => {
    try {
      await analystAgent.syncNow(true);
      await footballStatsAgent.syncAllCurrentLeagues(true);
      const bundle = analystAgent.getPredictionsBundle();
      res.json(bundle);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to refresh analyst predictions";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/players/league", async (req, res) => {
    try {
      const league = typeof req.query.league === "string" ? req.query.league.trim() : "";
      if (!league) {
        res.status(400).json({ error: "Missing league parameter", players: [], total: 0, hasMore: false });
        return;
      }
      const clubsParam = typeof req.query.clubs === "string" ? req.query.clubs : "";
      const selectedClubIds = clubsParam
        ? clubsParam.split(",").map((s) => s.trim()).filter(Boolean)
        : [];
      const offset = Number(req.query.offset) || 0;
      const limit = Number(req.query.limit) || 36;

      const data = await footballPlayerAgent.getLeaguePlayers({
        league: league as PlayerLeagueId,
        selectedClubIds,
        offset,
        limit,
      });
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load league players";
      res.status(500).json({ error: message, players: [], total: 0, hasMore: false });
    }
  });

  app.get("/api/players/club", async (req, res) => {
    try {
      const clubId = typeof req.query.clubId === "string" ? req.query.clubId.trim() : "";
      const clubName = typeof req.query.clubName === "string" ? req.query.clubName.trim() : "";
      const force = req.query.force === "1" || req.query.force === "true";
      if (!clubId && !clubName) {
        res.status(400).json({ error: "Missing clubId or clubName", players: [] });
        return;
      }
      const data = await footballPlayerAgent.getClubRoster({ clubId, clubName, force });
      res.setHeader("Cache-Control", force ? "no-store" : "public, max-age=120");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load club roster";
      res.status(500).json({ error: message, players: [] });
    }
  });

  app.get("/api/players/offline-bundle", async (req, res) => {
    try {
      const since = typeof req.query.since === "string" ? req.query.since.trim() : undefined;
      const data = await footballPlayerAgent.getOfflineBundle(since);
      res.setHeader("Cache-Control", "public, max-age=300");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to build offline player bundle";
      res.status(500).json({ error: message, upToDate: false, players: [] });
    }
  });

  app.post("/api/players/clubs-prefetch", async (req, res) => {
    try {
      const rawClubs = Array.isArray(req.body?.clubs) ? req.body.clubs : [];
      const rawIds = Array.isArray(req.body?.clubIds) ? req.body.clubIds : [];
      const targets: Array<{ clubId?: string; clubName?: string }> = [];
      for (const item of rawClubs) {
        if (item && typeof item === "object") {
          targets.push({
            clubId: typeof item.clubId === "string" ? item.clubId.trim() : undefined,
            clubName: typeof item.clubName === "string" ? item.clubName.trim() : undefined,
          });
        }
      }
      for (const id of rawIds) {
        if (typeof id === "string" && id.trim()) {
          targets.push({ clubId: id.trim() });
        }
      }
      const players = await footballPlayerAgent.getBatchClubRosters(targets);
      res.setHeader("Cache-Control", "no-store");
      res.json({ players });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to prefetch club rosters";
      res.status(500).json({ error: message, players: [] });
    }
  });

  app.post("/api/players/photos-pack", async (req, res) => {
    try {
      const urls = Array.isArray(req.body?.urls) ? req.body.urls : [];
      const photos = await footballPlayerAgent.packPhotos(urls);
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.json({ photos });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to pack member photos";
      res.status(500).json({ error: message, photos: {} });
    }
  });

  app.get("/api/players/photo", async (req, res) => {
    try {
      const url = typeof req.query.url === "string" ? req.query.url.trim() : "";
      if (!url) {
        res.status(400).end();
        return;
      }
      const img = await footballPlayerAgent.getSinglePhotoBinary(url);
      if (!img) {
        res.status(404).end();
        return;
      }
      res.setHeader("Content-Type", img.mime);
      res.setHeader("Cache-Control", "public, max-age=604800");
      res.send(img.buffer);
    } catch {
      res.status(404).end();
    }
  });

  app.get("/api/players/profile", async (req, res) => {
    try {
      const id = typeof req.query.id === "string" ? req.query.id.trim() : "";
      const force = req.query.force === "1" || req.query.force === "true";
      if (!id) {
        res.status(400).json({ error: "Missing id parameter", player: null });
        return;
      }
      const player = await footballPlayerAgent.getPlayerProfileDetails(id, force);
      res.setHeader("Cache-Control", force ? "no-store" : "public, max-age=300");
      res.json({ player });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load player profile";
      res.status(500).json({ error: message, player: null });
    }
  });

  app.get("/api/clubs/profile", async (req, res) => {
    try {
      const clubId = typeof req.query.clubId === "string" ? req.query.clubId.trim() : "";
      const clubName = typeof req.query.clubName === "string" ? req.query.clubName.trim() : "";
      const league = typeof req.query.league === "string" ? req.query.league.trim() : "";
      const clubColor = typeof req.query.clubColor === "string" ? req.query.clubColor.trim() : "";
      const force = req.query.force === "1" || req.query.force === "true";
      if (!clubId && !clubName) {
        res.status(400).json({ error: "Missing clubId or clubName", club: null });
        return;
      }
      const club = await footballClubAgent.getClubProfile({
        clubId,
        clubName,
        league,
        clubColor,
        force,
      });
      res.setHeader("Cache-Control", force ? "no-store" : "public, max-age=300");
      res.json({ club });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load club profile";
      res.status(500).json({ error: message, club: null });
    }
  });

  app.get("/api/clubs/offline-bundle", async (req, res) => {
    try {
      const since = typeof req.query.since === "string" ? req.query.since.trim() : undefined;
      const data = footballClubAgent.getOfflineClubBundle(since);
      res.setHeader("Cache-Control", "public, max-age=300");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to build offline club bundle";
      res.status(500).json({ error: message, upToDate: false, clubs: [] });
    }
  });

  app.get("/api/matches", async (req, res) => {
    try {
      const dateKey = typeof req.query.date === "string" ? req.query.date.trim() : undefined;
      const data = await footballMatchAgent.getDayMatches(dateKey);
      res.setHeader("Cache-Control", "no-cache");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load matches";
      res.status(500).json({ error: message, day: null });
    }
  });

  app.get("/api/matches/live", async (_req, res) => {
    try {
      const data = await footballMatchAgent.getInstantLiveMatches();
      res.setHeader("Cache-Control", "no-store");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load live matches";
      res.status(500).json({ error: message, liveCount: 0, topLiveCount: 0, days: {}, liveMatches: [] });
    }
  });

  app.get("/api/matches/range", async (req, res) => {
    try {
      const start = typeof req.query.start === "string" ? req.query.start.trim() : undefined;
      const count = Number(req.query.count) || 3;
      const dir = req.query.dir === "backward" ? "backward" : "forward";
      const data = await footballMatchAgent.getDateRangeMatches(start, count, dir);
      res.setHeader("Cache-Control", "no-cache");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load match range";
      res.status(500).json({ error: message, days: [] });
    }
  });

  app.get("/api/matches/club", async (req, res) => {
    try {
      const clubId = typeof req.query.clubId === "string" ? req.query.clubId.trim() : "";
      const clubName = typeof req.query.clubName === "string" ? req.query.clubName.trim() : "";
      const externalId = typeof req.query.externalId === "string" ? req.query.externalId.trim() : "";
      if (!clubId && !clubName && !externalId) {
        res.status(400).json({ error: "Missing club identifier", matches: [] });
        return;
      }
      const data = await footballMatchAgent.getMatchesForClub({
        clubId,
        clubName,
        externalId,
      });
      res.setHeader("Cache-Control", "no-store");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load club matches";
      res.status(500).json({ error: message, matches: [] });
    }
  });

  app.get("/api/matches/club/history", async (req, res) => {
    try {
      const clubId = typeof req.query.clubId === "string" ? req.query.clubId.trim() : "";
      const clubName = typeof req.query.clubName === "string" ? req.query.clubName.trim() : "";
      const externalId = typeof req.query.externalId === "string" ? req.query.externalId.trim() : "";
      const season = typeof req.query.season === "string" ? req.query.season.trim() : undefined;
      if (!clubId && !clubName && !externalId) {
        res.status(400).json({ error: "Missing club identifier", matches: [], nextOlderSeason: null });
        return;
      }
      const data = await footballMatchAgent.getOlderMatchesForClub({
        clubId,
        clubName,
        externalId,
        season,
      });
      res.setHeader("Cache-Control", "public, max-age=600");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load older club matches";
      res.status(500).json({ error: message, matches: [], nextOlderSeason: null });
    }
  });

  app.get("/api/matches/center", async (req, res) => {
    try {
      const matchId =
        typeof req.query.matchId === "string" && req.query.matchId.trim()
          ? req.query.matchId.trim()
          : typeof req.query.id === "string"
            ? req.query.id.trim()
            : "";
      const homeName = typeof req.query.homeName === "string" ? req.query.homeName.trim() : "";
      const awayName = typeof req.query.awayName === "string" ? req.query.awayName.trim() : "";
      const homeLogo = typeof req.query.homeLogo === "string" ? req.query.homeLogo.trim() : "";
      const awayLogo = typeof req.query.awayLogo === "string" ? req.query.awayLogo.trim() : "";
      const dateKey = typeof req.query.dateKey === "string" ? req.query.dateKey.trim() : "";
      const utcTime = typeof req.query.utcTime === "string" ? req.query.utcTime.trim() : "";
      const leagueName = typeof req.query.leagueName === "string" ? req.query.leagueName.trim() : "";
      const leagueLogo = typeof req.query.leagueLogo === "string" ? req.query.leagueLogo.trim() : "";
      const statusHint =
        typeof req.query.statusHint === "string" && req.query.statusHint.trim()
          ? req.query.statusHint.trim()
          : typeof req.query.status === "string"
            ? req.query.status.trim()
            : "";
      const force = req.query.force === "1" || req.query.force === "true";

      if (!matchId && (!homeName || !awayName)) {
        res.status(400).json({ error: "Missing match identifier", center: null });
        return;
      }

      const center = await matchCenterAgent.getMatchCenter({
        matchId,
        homeName,
        awayName,
        homeLogo,
        awayLogo,
        dateKey,
        utcTime,
        leagueName,
        leagueLogo,
        statusHint,
        force,
      });
      res.setHeader("Cache-Control", "no-store");
      res.json({ center });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load match center";
      res.status(500).json({ error: message, center: null });
    }
  });

  app.post("/api/matches/center-prefetch", async (req, res) => {
    try {
      const rawMatches = Array.isArray(req.body?.matches) ? req.body.matches : [];
      const list = rawMatches.slice(0, 8);
      const settled = await Promise.allSettled(
        list.map((m: Record<string, unknown>) =>
          matchCenterAgent.getMatchCenter({
            matchId: String(m.matchId || m.id || ""),
            homeName: String(m.homeName || ""),
            awayName: String(m.awayName || ""),
            homeLogo: String(m.homeLogo || ""),
            awayLogo: String(m.awayLogo || ""),
            dateKey: String(m.dateKey || ""),
            utcTime: String(m.utcTime || ""),
            leagueName: String(m.leagueName || m.competition || ""),
            leagueLogo: String(m.leagueLogo || ""),
            statusHint: String(m.statusHint || m.status || ""),
            force: false,
          })
        )
      );
      const centers: Record<string, unknown> = {};
      settled.forEach((item, idx) => {
        if (item.status === "fulfilled" && item.value) {
          const reqId = String(list[idx]?.matchId || list[idx]?.id || item.value.matchId);
          if (reqId) centers[reqId] = item.value;
        }
      });
      res.setHeader("Cache-Control", "public, max-age=30");
      res.json({ centers });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to prefetch match centers";
      res.status(500).json({ error: message, centers: {} });
    }
  });

  app.get("/api/matches/chat", (req, res) => {
    try {
      const matchId =
        typeof req.query.matchId === "string" && req.query.matchId.trim()
          ? req.query.matchId.trim()
          : "";
      if (!matchId) {
        res.status(400).json({ error: "Missing matchId", messages: [] });
        return;
      }
      res.setHeader("Cache-Control", "no-store");
      res.json(matchChatStore.getRoomSnapshot(matchId));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load match chat";
      res.status(500).json({ error: message, messages: [] });
    }
  });

  app.post("/api/matches/chat/message", (req, res) => {
    try {
      const matchId = typeof req.body?.matchId === "string" ? req.body.matchId.trim() : "";
      if (!matchId) {
        res.status(400).json({ error: "Missing matchId" });
        return;
      }
      const message = matchChatStore.postMessage(matchId, req.body || {});
      if (!message) {
        res.status(400).json({ error: "Message text is required" });
        return;
      }
      res.json({ message });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send message";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/matches/chat/message-react", (req, res) => {
    try {
      const matchId = typeof req.body?.matchId === "string" ? req.body.matchId.trim() : "";
      if (!matchId) {
        res.status(400).json({ error: "Missing matchId" });
        return;
      }
      const message = matchChatStore.reactToMessage(matchId, req.body || {});
      if (!message) {
        res.status(400).json({ error: "Invalid message or reaction emoji" });
        return;
      }
      res.json({ message });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update reaction";
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/matches/chat/reaction", (req, res) => {
    try {
      const matchId = typeof req.body?.matchId === "string" ? req.body.matchId.trim() : "";
      if (!matchId) {
        res.status(400).json({ error: "Missing matchId" });
        return;
      }
      const burst = matchChatStore.postMatchReaction(matchId, req.body || {});
      if (!burst) {
        res.status(400).json({ error: "Invalid match reaction" });
        return;
      }
      res.json(burst);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send match reaction";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/matches/incidents", async (req, res) => {
    try {
      const idsParam = typeof req.query.ids === "string" ? req.query.ids : "";
      const ids = idsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (ids.length === 0) {
        res.json({ incidents: {} });
        return;
      }
      const incidents = await footballMatchAgent.getIncidentsBatch(ids);
      res.setHeader("Cache-Control", "no-store");
      res.json({ incidents });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load match goal scorers";
      res.status(500).json({ error: message, incidents: {} });
    }
  });

  app.get("/api/matches/offline-bundle", async (req, res) => {
    try {
      const since = typeof req.query.since === "string" ? req.query.since.trim() : undefined;
      const data = await footballMatchAgent.getOfflineBundle(since);
      res.setHeader("Cache-Control", "no-store");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to build offline match bundle";
      res.status(500).json({ error: message, upToDate: false, days: {} });
    }
  });

  app.post("/api/matches/refresh", async (_req, res) => {
    try {
      const data = await footballMatchAgent.refreshNow();
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to refresh matches";
      res.status(500).json({ error: message, upToDate: false, days: {} });
    }
  });

  app.get("/api/players", async (req, res) => {
    try {
      const clubsParam = typeof req.query.clubs === "string" ? req.query.clubs : "";
      const selectedClubIds = clubsParam
        ? clubsParam
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      const query = typeof req.query.q === "string" ? req.query.q : "";
      const limit = Number(req.query.limit) || 60;

      const data = await footballPlayerAgent.getPlayersFeed({
        selectedClubIds,
        query,
        limit,
      });
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load players";
      res.status(500).json({ error: message, sections: [], searchResults: [] });
    }
  });

  app.post("/api/players/refresh", async (_req, res) => {
    try {
      await footballPlayerAgent.runFullLeagueSync(true);
      const data = await footballPlayerAgent.getPlayersFeed({});
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to refresh player database";
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/videos/offline-bundle", (req, res) => {
    try {
      const perLeague = Math.min(30, Math.max(6, Number(req.query.limit) || 18));
      const bundle = footballVideoAgent.getOfflineBundle(perLeague);
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json(bundle);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to build offline video bundle";
      res.status(500).json({ error: message, home: [], leagues: {} });
    }
  });

  app.get("/api/videos/home", async (req, res) => {
    try {
      const limit = Math.min(24, Math.max(3, Number(req.query.limit) || 12));
      const data = await footballVideoAgent.getHomeVideos(limit);
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to fetch home highlights";
      res.status(500).json({ error: message, videos: [] });
    }
  });

  app.get("/api/videos", async (req, res) => {
    try {
      const rawLeague = typeof req.query.league === "string" ? req.query.league : undefined;
      const league =
        rawLeague && LEAGUE_CATEGORIES.includes(rawLeague as LeagueCategory)
          ? (rawLeague as LeagueCategory)
          : undefined;
      const query = typeof req.query.q === "string" ? req.query.q : "";
      const offset = Number(req.query.offset) || 0;
      const limit = Number(req.query.limit) || 12;
      const expand = req.query.expand === "1" || req.query.expand === "true";

      const data = await footballVideoAgent.getCategoryVideos({
        league,
        query,
        offset,
        limit,
        expand,
      });
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to fetch football videos";
      res.status(500).json({ error: message, videos: [], total: 0, hasMore: false });
    }
  });

  app.post("/api/videos/refresh", async (req, res) => {
    try {
      const rawLeague = typeof req.body?.league === "string" ? req.body.league : undefined;
      const league =
        rawLeague && LEAGUE_CATEGORIES.includes(rawLeague as LeagueCategory)
          ? (rawLeague as LeagueCategory)
          : undefined;

      await footballVideoAgent.refreshLeague(league);
      const data = league
        ? await footballVideoAgent.getCategoryVideos({ league, offset: 0, limit: 12 })
        : await footballVideoAgent.getHomeVideos(12);
      res.json(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to refresh highlights";
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexPath = path.join(distDir, "index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Build output not found");
      }
    });
  }

  const httpServer = http.createServer(app);
  matchChatStore.attachWebSocketServer(httpServer);

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`My Football News server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
