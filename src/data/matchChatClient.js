import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const LOCAL_CHAT_CACHE_KEY = "mfn_match_chat_cache_v1";
const LOCAL_CHAT_PROFILE_KEY = "mfn_chat_profile_v1";
const LOCAL_MSG_REACTIONS_KEY = "mfn_chat_msg_reacts_v1";

export const MATCH_REACTION_OPTIONS = [
  { key: "goal", emoji: "⚽", label: "Goal!" },
  { key: "fire", emoji: "🔥", label: "Fire" },
  { key: "clap", emoji: "👏", label: "Clap" },
  { key: "shock", emoji: "😱", label: "Wow" },
  { key: "heart", emoji: "❤️", label: "Love" },
  { key: "trophy", emoji: "🏆", label: "Clutch" },
];

export const MESSAGE_REACT_EMOJIS = ["👍", "🔥", "👏", "😂", "⚽", "❤️"];

const DEFAULT_REACTIONS = {
  goal: 0,
  fire: 0,
  clap: 0,
  shock: 0,
  heart: 0,
  trophy: 0,
};

function makeClientId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `mc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function readAllCachedRooms() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_CHAT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function getCachedMatchChat(matchId) {
  if (!matchId) {
    return {
      matchId: "",
      messages: [],
      matchReactions: { ...DEFAULT_REACTIONS },
      onlineCount: 0,
    };
  }
  const all = readAllCachedRooms();
  const room = all[matchId];
  if (room && typeof room === "object") {
    return {
      matchId,
      messages: Array.isArray(room.messages) ? room.messages : [],
      matchReactions: { ...DEFAULT_REACTIONS, ...(room.matchReactions || {}) },
      onlineCount: 0,
    };
  }
  return {
    matchId,
    messages: [],
    matchReactions: { ...DEFAULT_REACTIONS },
    onlineCount: 0,
  };
}

function saveCachedMatchChat(matchId, snapshot) {
  if (typeof window === "undefined" || !matchId || !snapshot) return;
  try {
    const all = readAllCachedRooms();
    all[matchId] = {
      savedAt: Date.now(),
      messages: Array.isArray(snapshot.messages) ? snapshot.messages.slice(-120) : [],
      matchReactions: { ...DEFAULT_REACTIONS, ...(snapshot.matchReactions || {}) },
    };
    const trimmed = Object.fromEntries(
      Object.entries(all)
        .sort((a, b) => (b[1]?.savedAt || 0) - (a[1]?.savedAt || 0))
        .slice(0, 20)
    );
    window.localStorage.setItem(LOCAL_CHAT_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadChatProfile(defaultClubName = "") {
  if (typeof window === "undefined") {
    return { author: "Fan", teamSide: "neutral", teamLabel: defaultClubName || "" };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_CHAT_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        author: String(parsed?.author || "").trim() || "Fan",
        teamSide:
          parsed?.teamSide === "home" || parsed?.teamSide === "away"
            ? parsed.teamSide
            : "neutral",
        teamLabel: String(parsed?.teamLabel || "").trim(),
      };
    }
  } catch {
    // Ignore malformed JSON
  }
  return {
    author: "Fan",
    teamSide: "neutral",
    teamLabel: defaultClubName || "",
  };
}

export function saveChatProfile(profile) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      LOCAL_CHAT_PROFILE_KEY,
      JSON.stringify({
        author: String(profile?.author || "").trim().slice(0, 28) || "Fan",
        teamSide:
          profile?.teamSide === "home" || profile?.teamSide === "away"
            ? profile.teamSide
            : "neutral",
        teamLabel: String(profile?.teamLabel || "").trim().slice(0, 18),
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMyMessageReactions() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_MSG_REACTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMyMessageReactions(map) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_MSG_REACTIONS_KEY, JSON.stringify(map || {}));
  } catch {
    // Ignore storage quota errors
  }
}

export function createMatchChatConnection(matchId, handlers = {}) {
  let ws = null;
  let closed = false;
  let reconnectTimer = null;
  let attempt = 0;

  let state = getCachedMatchChat(matchId);

  const emitState = () => {
    saveCachedMatchChat(matchId, state);
    handlers.onStateChange?.({
      ...state,
      messages: [...state.messages],
      matchReactions: { ...state.matchReactions },
    });
  };

  const upsertMessage = (incomingMsg) => {
    if (!incomingMsg?.id) return;
    const idx = state.messages.findIndex((m) => m.id === incomingMsg.id);
    if (idx === -1) {
      state = {
        ...state,
        messages: [...state.messages, incomingMsg].slice(-200),
      };
    } else {
      const next = [...state.messages];
      next[idx] = incomingMsg;
      state = { ...state, messages: next };
    }
    emitState();
  };

  // HTTP hydration ensures instant authoritative sync even before WS handshake settles
  const fetchRestSnapshot = async () => {
    if (closed || !matchId) return;
    try {
      const res = await fetchWithTimeout(
        `/api/matches/chat?matchId=${encodeURIComponent(matchId)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (closed) return;
      state = {
        matchId,
        messages: Array.isArray(data.messages) ? data.messages : state.messages,
        matchReactions: {
          ...DEFAULT_REACTIONS,
          ...(data.matchReactions || state.matchReactions),
        },
        onlineCount:
          typeof data.onlineCount === "number" ? data.onlineCount : state.onlineCount,
      };
      emitState();
    } catch {
      // Offline fallback already loaded from cache
    }
  };

  const connectWs = () => {
    if (closed || typeof window === "undefined" || !matchId) return;
    try {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${proto}//${window.location.host}/ws/match-chat?matchId=${encodeURIComponent(
        matchId
      )}`;
      ws = new window.WebSocket(url);

      ws.onopen = () => {
        attempt = 0;
        handlers.onConnectionChange?.("connected");
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          const eventName = parsed?.event;
          const data = parsed?.data || {};

          if (eventName === "chat:init") {
            state = {
              matchId,
              messages: Array.isArray(data.messages) ? data.messages : [],
              matchReactions: { ...DEFAULT_REACTIONS, ...(data.matchReactions || {}) },
              onlineCount: Number(data.onlineCount || 0),
            };
            emitState();
          } else if (eventName === "chat:presence") {
            state = {
              ...state,
              onlineCount: Number(data.onlineCount ?? state.onlineCount),
            };
            handlers.onStateChange?.({
              ...state,
              messages: [...state.messages],
              matchReactions: { ...state.matchReactions },
            });
          } else if (eventName === "chat:message" && data.message) {
            upsertMessage(data.message);
          } else if (eventName === "chat:message_updated" && data.message) {
            upsertMessage(data.message);
          } else if (eventName === "chat:match_reaction") {
            if (data.matchReactions) {
              state = {
                ...state,
                matchReactions: { ...DEFAULT_REACTIONS, ...data.matchReactions },
              };
              emitState();
            }
            handlers.onMatchReactionBurst?.(data);
          }
        } catch {
          // Ignore malformed messages
        }
      };

      const scheduleReconnect = () => {
        ws = null;
        if (closed) return;
        handlers.onConnectionChange?.("reconnecting");
        const delay = Math.min(8000, 1000 * Math.pow(1.6, attempt));
        attempt += 1;
        reconnectTimer = setTimeout(() => {
          void fetchRestSnapshot();
          connectWs();
        }, delay);
      };

      ws.onclose = scheduleReconnect;
      ws.onerror = () => {
        try {
          ws?.close();
        } catch {
          // Ignore close error
        }
      };
    } catch {
      handlers.onConnectionChange?.("offline");
    }
  };

  void fetchRestSnapshot();
  connectWs();

  const sendMessage = async ({ uid, handle, avatarUrl, author, teamSide, teamLabel, text }) => {
    const cleanText = String(text || "").trim();
    if (!cleanText || !matchId) return false;
    const msgId = makeClientId();
    const optimistic = {
      id: msgId,
      matchId,
      ...(uid ? { uid: String(uid).trim() } : {}),
      ...(handle ? { handle: String(handle).trim() } : {}),
      ...(avatarUrl ? { avatarUrl: String(avatarUrl).trim() } : {}),
      author: String(author || "Fan").trim() || "Fan",
      teamSide: teamSide === "home" || teamSide === "away" ? teamSide : "neutral",
      teamLabel: String(teamLabel || "").trim(),
      text: cleanText,
      createdAt: new Date().toISOString(),
      reactions: {},
    };
    upsertMessage(optimistic);

    if (ws && ws.readyState === window.WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          event: "chat:send",
          data: optimistic,
        })
      );
      return true;
    }

    try {
      const res = await fetchWithTimeout("/api/matches/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, ...optimistic }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.message) upsertMessage(data.message);
        return true;
      }
    } catch {
      // Keep optimistic entry queued until reconnect
    }
    return false;
  };

  const toggleMessageReaction = async (messageId, emoji, delta) => {
    if (!matchId || !messageId || !emoji) return;
    // Optimistic reaction update
    const idx = state.messages.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      const target = state.messages[idx];
      const nextCount = Math.max(0, Number(target.reactions?.[emoji] || 0) + delta);
      const nextReacts = { ...(target.reactions || {}) };
      if (nextCount === 0) delete nextReacts[emoji];
      else nextReacts[emoji] = nextCount;
      upsertMessage({ ...target, reactions: nextReacts });
    }

    if (ws && ws.readyState === window.WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          event: "chat:message_react",
          data: { messageId, emoji, delta },
        })
      );
      return;
    }

    try {
      await fetchWithTimeout("/api/matches/chat/message-react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, messageId, emoji, delta }),
      });
    } catch {
      // Ignore transient offline error
    }
  };

  const sendMatchReaction = async ({ reactionKey, author, teamSide, teamLabel }) => {
    if (!matchId || !reactionKey) return;
    const eventId = makeClientId();

    // Optimistic increment + immediate local burst
    const nextTotals = {
      ...state.matchReactions,
      [reactionKey]: (state.matchReactions[reactionKey] || 0) + 1,
    };
    state = { ...state, matchReactions: nextTotals };
    emitState();

    const payload = {
      eventId,
      reactionKey,
      author: String(author || "Fan").trim() || "Fan",
      teamSide: teamSide === "home" || teamSide === "away" ? teamSide : "neutral",
      teamLabel: String(teamLabel || "").trim(),
      matchReactions: nextTotals,
      createdAt: new Date().toISOString(),
    };
    handlers.onMatchReactionBurst?.(payload);

    if (ws && ws.readyState === window.WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          event: "chat:match_react",
          data: payload,
        })
      );
      return;
    }

    try {
      const res = await fetchWithTimeout("/api/matches/chat/reaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, ...payload }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.matchReactions) {
          state = {
            ...state,
            matchReactions: { ...DEFAULT_REACTIONS, ...data.matchReactions },
          };
          emitState();
        }
      }
    } catch {
      // Ignore offline error
    }
  };

  const disconnect = () => {
    closed = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) {
      try {
        ws.close();
      } catch {
        // Ignore close error
      }
      ws = null;
    }
  };

  return {
    sendMessage,
    toggleMessageReaction,
    sendMatchReaction,
    disconnect,
  };
}
