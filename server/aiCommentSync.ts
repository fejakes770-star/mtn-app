// aiCommentSync.ts — In-process host sink for sharing local AI comments with a parent host app (zero external API calls)
import fs from "fs";
import path from "path";

const MAX_SYNCED_IDS = 5000;
const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const CONFIG_FILE = path.join(CACHE_DIR, "ai-comment-sync-config.json");

const VALID_COMMENT_ID_RE = /^[A-Za-z0-9_-]{4,80}$/;
const VALID_ARTICLE_REACTIONS = new Set(["fire", "goal", "shock", "applause"]);
const VALID_COMMENT_REACTIONS = new Set(["like", "love", "haha", "wow", "sad", "angry"]);

let localEnabledCache: boolean | null = null;
const syncedIds = new Set<string>();

export type ArticleAiReaction = "fire" | "goal" | "shock" | "applause";
export type CommentAiReaction = "like" | "love" | "haha" | "wow" | "sad" | "angry";

export interface AppAiCommentPayload {
  id: string;
  articleId: string;
  author: string;
  text: string;
  personaId?: string;
  clubBadge?: string;
  badge?: string;
  parentCommentId?: string;
  createdAt?: string;
}

export interface HostAiCommentSink {
  isAcceptingAiComments?: () => boolean | Promise<boolean>;
  onAiComment?: (payload: AppAiCommentPayload) => boolean | Promise<boolean>;
  onAiArticleReaction?: (
    articleId: string,
    voterId: string,
    reaction: ArticleAiReaction
  ) => boolean | Promise<boolean>;
  onAiCommentReaction?: (
    articleId: string,
    commentId: string,
    voterId: string,
    reaction: CommentAiReaction
  ) => boolean | Promise<boolean>;
}

let hostSink: HostAiCommentSink | null = null;

/** Register a direct in-process callback sink when embedded in the parent site project. */
export function registerServerAiCommentSink(sink: HostAiCommentSink | null): void {
  hostSink = sink;
}

function rememberSyncedId(id: string): void {
  if (syncedIds.size >= MAX_SYNCED_IDS) {
    const oldest = syncedIds.values().next().value;
    if (oldest) syncedIds.delete(oldest);
  }
  syncedIds.add(id);
}

export function isAiCommentSyncConfigured(): boolean {
  return Boolean(hostSink);
}

export function isAiCommentSyncLocallyEnabled(): boolean {
  if (localEnabledCache !== null) return localEnabledCache;
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")) as { enabled?: boolean };
      localEnabledCache = parsed?.enabled === true;
      return localEnabledCache;
    }
  } catch {
    // default safely to disabled
  }
  localEnabledCache = false;
  return false;
}

export function setAiCommentSyncLocallyEnabled(enabled: boolean): boolean {
  const next = Boolean(enabled);
  localEnabledCache = next;
  try {
    if (!fs.existsSync(CACHE_DIR)) {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
    }
    fs.writeFileSync(
      CONFIG_FILE,
      JSON.stringify({ enabled: next, updatedAt: new Date().toISOString() }, null, 2),
      "utf8"
    );
  } catch {
    // keep in-memory state even if disk write fails
  }
  return next;
}

export async function isSiteAcceptingAiComments(_force = false): Promise<boolean> {
  if (!isAiCommentSyncLocallyEnabled() || !hostSink) return false;
  if (typeof hostSink.isAcceptingAiComments === "function") {
    try {
      return Boolean(await hostSink.isAcceptingAiComments());
    } catch {
      return false;
    }
  }
  return true;
}

export async function pushAiCommentToSite(payload: AppAiCommentPayload): Promise<boolean> {
  const id = String(payload?.id || "").trim();
  const articleId = String(payload?.articleId || "").trim();
  const author = String(payload?.author || "").trim().slice(0, 80);
  const text = String(payload?.text || "").trim().slice(0, 2000);

  if (!hostSink?.onAiComment || !VALID_COMMENT_ID_RE.test(id) || !articleId || !author || !text) {
    return false;
  }
  if (syncedIds.has(id)) return false;
  if (!(await isSiteAcceptingAiComments())) return false;

  try {
    const ok = Boolean(await hostSink.onAiComment({ ...payload, id, articleId, author, text }));
    if (ok) rememberSyncedId(id);
    return ok;
  } catch {
    return false;
  }
}

export async function pushAiArticleReactionToSite(
  articleId: string,
  voterId: string,
  reaction: ArticleAiReaction
): Promise<boolean> {
  const cleanArticleId = String(articleId || "").trim();
  const cleanVoterId = String(voterId || "").trim().slice(0, 120);
  if (
    !hostSink?.onAiArticleReaction ||
    !cleanArticleId ||
    !cleanVoterId ||
    !VALID_ARTICLE_REACTIONS.has(reaction)
  ) {
    return false;
  }
  if (!(await isSiteAcceptingAiComments())) return false;
  try {
    return Boolean(await hostSink.onAiArticleReaction(cleanArticleId, cleanVoterId, reaction));
  } catch {
    return false;
  }
}

export async function pushAiCommentReactionToSite(
  articleId: string,
  commentId: string,
  voterId: string,
  reaction: CommentAiReaction
): Promise<boolean> {
  const cleanArticleId = String(articleId || "").trim();
  const cleanCommentId = String(commentId || "").trim();
  const cleanVoterId = String(voterId || "").trim().slice(0, 120);
  if (
    !hostSink?.onAiCommentReaction ||
    !cleanArticleId ||
    !cleanCommentId ||
    !cleanVoterId ||
    !VALID_COMMENT_REACTIONS.has(reaction)
  ) {
    return false;
  }
  if (!(await isSiteAcceptingAiComments())) return false;
  try {
    return Boolean(
      await hostSink.onAiCommentReaction(cleanArticleId, cleanCommentId, cleanVoterId, reaction)
    );
  } catch {
    return false;
  }
}
