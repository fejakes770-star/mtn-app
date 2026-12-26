import crypto from "crypto";
import fs from "fs";
import type http from "http";
import path from "path";
import { WebSocket, WebSocketServer } from "ws";

export const MATCH_REACTION_KEYS = [
  "goal",
  "fire",
  "clap",
  "shock",
  "heart",
  "trophy",
] as const;

export type MatchReactionKey = (typeof MATCH_REACTION_KEYS)[number];

export const MESSAGE_REACT_EMOJIS = ["👍", "🔥", "👏", "😂", "⚽", "❤️"] as const;

export interface MatchChatMessage {
  id: string;
  matchId: string;
  uid?: string;
  handle?: string;
  avatarUrl?: string;
  author: string;
  teamSide: "home" | "away" | "neutral";
  teamLabel: string;
  text: string;
  createdAt: string;
  reactions: Record<string, number>;
}

export interface MatchReactionTotals {
  goal: number;
  fire: number;
  clap: number;
  shock: number;
  heart: number;
  trophy: number;
}

interface MatchChatRoom {
  matchId: string;
  messages: MatchChatMessage[];
  matchReactions: MatchReactionTotals;
  updatedAt: string;
}

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const CHAT_STORE_FILE = path.join(CACHE_DIR, "match-chat-store.json");
const MAX_MESSAGES_PER_ROOM = 200;

function defaultMatchReactions(): MatchReactionTotals {
  return {
    goal: 0,
    fire: 0,
    clap: 0,
    shock: 0,
    heart: 0,
    trophy: 0,
  };
}

function sanitizeRoomId(raw: unknown): string {
  return String(raw || "")
    .trim()
    .slice(0, 120);
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeTeamSide(raw: unknown): "home" | "away" | "neutral" {
  const s = String(raw || "").toLowerCase();
  if (s === "home" || s === "away") return s;
  return "neutral";
}

function sanitizeOptionalUid(raw: unknown): string | undefined {
  const s = String(raw || "").trim();
  if (!s) return undefined;
  return /^[a-zA-Z0-9_\-]{1,128}$/.test(s) ? s : undefined;
}

function sanitizeOptionalHandle(raw: unknown): string | undefined {
  const s = String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .split("@")[0]
    .replace(/[^a-zA-Z0-9_.]/g, "")
    .slice(0, 40);
  return s || undefined;
}

function sanitizeOptionalAvatarUrl(raw: unknown): string | undefined {
  const s = String(raw || "").trim();
  if (!s || s.length > 512) return undefined;
  if (s.startsWith("/") || s.startsWith("https://") || s.startsWith("http://")) {
    return s;
  }
  return undefined;
}

interface MatchChatSocket extends WebSocket {
  isAlive?: boolean;
  matchId?: string;
}

class MatchChatStore {
  private rooms = new Map<string, MatchChatRoom>();
  private roomClients = new Map<string, Set<MatchChatSocket>>();
  private saveTimer: NodeJS.Timeout | null = null;
  private wss: WebSocketServer | null = null;
  private recentReactionIds = new Set<string>();

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (!fs.existsSync(CHAT_STORE_FILE)) return;
      const raw = fs.readFileSync(CHAT_STORE_FILE, "utf8");
      const parsed = JSON.parse(raw) as Record<string, MatchChatRoom>;
      if (!parsed || typeof parsed !== "object") return;
      for (const [id, room] of Object.entries(parsed)) {
        if (!room || !id) continue;
        this.rooms.set(id, {
          matchId: id,
          messages: Array.isArray(room.messages) ? room.messages.slice(-MAX_MESSAGES_PER_ROOM) : [],
          matchReactions: {
            ...defaultMatchReactions(),
            ...(room.matchReactions || {}),
          },
          updatedAt: room.updatedAt || new Date().toISOString(),
        });
      }
    } catch {
      // Ignore corrupt/missing cache on cold start
    }
  }

  private scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try {
        if (!fs.existsSync(CACHE_DIR)) {
          fs.mkdirSync(CACHE_DIR, { recursive: true });
        }
        const obj: Record<string, MatchChatRoom> = {};
        for (const [id, room] of this.rooms.entries()) {
          obj[id] = room;
        }
        fs.writeFileSync(CHAT_STORE_FILE, JSON.stringify(obj), "utf8");
      } catch {
        // Ignore disk write failure
      }
    }, 500);
  }

  private getOrCreateRoom(matchId: string): MatchChatRoom {
    const cleanId = sanitizeRoomId(matchId);
    let room = this.rooms.get(cleanId);
    if (!room) {
      room = {
        matchId: cleanId,
        messages: [],
        matchReactions: defaultMatchReactions(),
        updatedAt: new Date().toISOString(),
      };
      this.rooms.set(cleanId, room);
    }
    return room;
  }

  private getOnlineCount(matchId: string): number {
    const set = this.roomClients.get(matchId);
    if (!set) return 0;
    let active = 0;
    for (const sock of set) {
      if (sock.readyState === WebSocket.OPEN) active += 1;
    }
    return active;
  }

  private broadcastToRoom(matchId: string, eventName: string, data: unknown) {
    const set = this.roomClients.get(matchId);
    if (!set || set.size === 0) return;
    const payload = JSON.stringify({ event: eventName, data });
    for (const sock of set) {
      if (sock.readyState === WebSocket.OPEN) {
        try {
          sock.send(payload);
        } catch {
          // Ignore individual client send error
        }
      }
    }
  }

  public getRoomSnapshot(rawMatchId: string) {
    const matchId = sanitizeRoomId(rawMatchId);
    const room = this.getOrCreateRoom(matchId);
    return {
      matchId,
      messages: room.messages,
      matchReactions: room.matchReactions,
      onlineCount: this.getOnlineCount(matchId),
      updatedAt: room.updatedAt,
    };
  }

  public postMessage(
    rawMatchId: string,
    input: {
      id?: unknown;
      uid?: unknown;
      handle?: unknown;
      avatarUrl?: unknown;
      author?: unknown;
      teamSide?: unknown;
      teamLabel?: unknown;
      text?: unknown;
    }
  ): MatchChatMessage | null {
    const matchId = sanitizeRoomId(rawMatchId);
    if (!matchId) return null;
    const text = sanitizeText(input.text, 400);
    if (!text) return null;

    const room = this.getOrCreateRoom(matchId);
    const requestedId = sanitizeText(input.id, 80);
    if (requestedId) {
      const existing = room.messages.find((m) => m.id === requestedId);
      if (existing) {
        return existing; // Idempotent replay protection
      }
    }

    const uid = sanitizeOptionalUid(input.uid);
    const handle = sanitizeOptionalHandle(input.handle);
    const avatarUrl = sanitizeOptionalAvatarUrl(input.avatarUrl);

    const msg: MatchChatMessage = {
      id: requestedId || crypto.randomUUID(),
      matchId,
      ...(uid ? { uid } : {}),
      ...(handle ? { handle } : {}),
      ...(avatarUrl ? { avatarUrl } : {}),
      author: sanitizeText(input.author, 28) || "Fan",
      teamSide: sanitizeTeamSide(input.teamSide),
      teamLabel: sanitizeText(input.teamLabel, 18),
      text,
      createdAt: new Date().toISOString(),
      reactions: {},
    };

    room.messages.push(msg);
    if (room.messages.length > MAX_MESSAGES_PER_ROOM) {
      room.messages = room.messages.slice(-MAX_MESSAGES_PER_ROOM);
    }
    room.updatedAt = msg.createdAt;
    this.scheduleSave();

    this.broadcastToRoom(matchId, "chat:message", { message: msg });
    return msg;
  }

  public reactToMessage(
    rawMatchId: string,
    input: {
      messageId?: unknown;
      emoji?: unknown;
      delta?: unknown;
    }
  ): MatchChatMessage | null {
    const matchId = sanitizeRoomId(rawMatchId);
    const messageId = sanitizeText(input.messageId, 80);
    const emoji = String(input.emoji || "").trim();
    if (!matchId || !messageId) return null;
    if (!(MESSAGE_REACT_EMOJIS as readonly string[]).includes(emoji)) return null;

    const room = this.getOrCreateRoom(matchId);
    const msg = room.messages.find((m) => m.id === messageId);
    if (!msg) return null;

    const delta = Number(input.delta) < 0 ? -1 : 1;
    const current = Number(msg.reactions?.[emoji] || 0);
    const next = Math.max(0, current + delta);
    const nextReactions = { ...(msg.reactions || {}) };
    if (next === 0) {
      delete nextReactions[emoji];
    } else {
      nextReactions[emoji] = next;
    }
    msg.reactions = nextReactions;
    room.updatedAt = new Date().toISOString();
    this.scheduleSave();

    this.broadcastToRoom(matchId, "chat:message_updated", { message: msg });
    return msg;
  }

  public postMatchReaction(
    rawMatchId: string,
    input: {
      eventId?: unknown;
      reactionKey?: unknown;
      author?: unknown;
      teamSide?: unknown;
      teamLabel?: unknown;
    }
  ) {
    const matchId = sanitizeRoomId(rawMatchId);
    const reactionKey = String(input.reactionKey || "").trim() as MatchReactionKey;
    if (!matchId || !MATCH_REACTION_KEYS.includes(reactionKey)) return null;

    const eventId = sanitizeText(input.eventId, 80) || crypto.randomUUID();
    const room = this.getOrCreateRoom(matchId);

    // Prevent duplicate application if retried
    if (!this.recentReactionIds.has(eventId)) {
      this.recentReactionIds.add(eventId);
      if (this.recentReactionIds.size > 1500) {
        const first = this.recentReactionIds.values().next().value;
        if (first) this.recentReactionIds.delete(first);
      }
      room.matchReactions[reactionKey] = (room.matchReactions[reactionKey] || 0) + 1;
      room.updatedAt = new Date().toISOString();
      this.scheduleSave();
    }

    const burst = {
      matchId,
      eventId,
      reactionKey,
      author: sanitizeText(input.author, 28) || "Fan",
      teamSide: sanitizeTeamSide(input.teamSide),
      teamLabel: sanitizeText(input.teamLabel, 18),
      matchReactions: { ...room.matchReactions },
      createdAt: new Date().toISOString(),
    };

    this.broadcastToRoom(matchId, "chat:match_reaction", burst);
    return burst;
  }

  public attachWebSocketServer(server: http.Server) {
    if (this.wss) return;
    const wss = new WebSocketServer({ noServer: true });
    this.wss = wss;

    server.on("upgrade", (req, socket, head) => {
      try {
        const parsedUrl = new URL(req.url || "", "http://localhost");
        if (parsedUrl.pathname !== "/ws/match-chat") {
          return;
        }
        const matchId = sanitizeRoomId(parsedUrl.searchParams.get("matchId"));
        if (!matchId) {
          socket.destroy();
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          const client = ws as MatchChatSocket;
          client.matchId = matchId;
          client.isAlive = true;
          wss.emit("connection", client, req);
        });
      } catch {
        socket.destroy();
      }
    });

    wss.on("connection", (ws: MatchChatSocket) => {
      const matchId = ws.matchId;
      if (!matchId) {
        ws.close();
        return;
      }

      if (!this.roomClients.has(matchId)) {
        this.roomClients.set(matchId, new Set());
      }
      const clients = this.roomClients.get(matchId)!;
      clients.add(ws);

      // Initial authoritative state sync
      const snapshot = this.getRoomSnapshot(matchId);
      try {
        ws.send(JSON.stringify({ event: "chat:init", data: snapshot }));
      } catch {
        // Ignore send failure on immediate disconnect
      }

      this.broadcastToRoom(matchId, "chat:presence", {
        matchId,
        onlineCount: this.getOnlineCount(matchId),
      });

      ws.on("pong", () => {
        ws.isAlive = true;
      });

      ws.on("message", (raw) => {
        ws.isAlive = true;
        try {
          const parsed = JSON.parse(String(raw || "")) as {
            event?: string;
            data?: Record<string, unknown>;
          };
          const evt = parsed?.event;
          const data = parsed?.data || {};
          if (evt === "ping") {
            ws.send(JSON.stringify({ event: "pong", data: { ts: Date.now() } }));
            return;
          }
          if (evt === "chat:send") {
            this.postMessage(matchId, data);
            return;
          }
          if (evt === "chat:message_react") {
            this.reactToMessage(matchId, data);
            return;
          }
          if (evt === "chat:match_react") {
            this.postMatchReaction(matchId, data);
          }
        } catch {
          // Ignore malformed JSON frames
        }
      });

      const handleDisconnect = () => {
        const set = this.roomClients.get(matchId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            this.roomClients.delete(matchId);
          } else {
            this.broadcastToRoom(matchId, "chat:presence", {
              matchId,
              onlineCount: this.getOnlineCount(matchId),
            });
          }
        }
      };

      ws.on("close", handleDisconnect);
      ws.on("error", handleDisconnect);
    });

    const heartbeat = setInterval(() => {
      for (const client of wss.clients) {
        const sock = client as MatchChatSocket;
        if (sock.isAlive === false) {
          sock.terminate();
          continue;
        }
        sock.isAlive = false;
        try {
          sock.ping();
        } catch {
          // Ignore ping errors
        }
      }
    }, 30_000);

    wss.on("close", () => clearInterval(heartbeat));
  }
}

export const matchChatStore = new MatchChatStore();
