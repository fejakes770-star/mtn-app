import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  Edit3,
  MessageSquare,
  Send,
  SmilePlus,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  createMatchChatConnection,
  getCachedMatchChat,
  loadChatProfile,
  loadMyMessageReactions,
  MATCH_REACTION_OPTIONS,
  MESSAGE_REACT_EMOJIS,
  saveChatProfile,
  saveMyMessageReactions,
} from "@/src/data/matchChatClient";
import PublicUserProfileModal from "@/src/components/football/PublicUserProfileModal";
import { getCurrentCommenterIdentity } from "@/src/data/userActivityStore";

function getAuthorInitials(name = "Fan") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "F";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatMessageTime(isoString) {
  if (!isoString) return "";
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function MatchChatSection({
  matchId,
  homeTeam,
  awayTeam,
  matchState,
  onOpenClubProfile,
  onOpenPlayerProfile,
}) {
  const initialSnapshot = useMemo(() => getCachedMatchChat(matchId), [matchId]);
  const [chatState, setChatState] = useState(initialSnapshot);
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [profile, setProfile] = useState(() => {
    const saved = loadChatProfile();
    if (saved.author === "Fan") {
      const id = getCurrentCommenterIdentity();
      if (id.uid && id.author && id.author !== "You") {
        return { ...saved, author: id.author.slice(0, 28) };
      }
    }
    return saved;
  });
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(() => profile.author);
  const [draftSide, setDraftSide] = useState(() => profile.teamSide);
  const [messageText, setMessageText] = useState("");
  const [myMsgReacts, setMyMsgReacts] = useState(() => loadMyMessageReactions());
  const [openPickerForMsgId, setOpenPickerForMsgId] = useState(null);
  const [bursts, setBursts] = useState([]);
  const [viewingProfileTarget, setViewingProfileTarget] = useState(null);

  const connectionRef = useRef(null);
  const feedRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(initialSnapshot.messages.length);

  // Sync local profile teamLabel when switching match sides
  const resolveTeamLabel = (side) => {
    if (side === "home") return homeTeam?.shortName || homeTeam?.name || "Home";
    if (side === "away") return awayTeam?.shortName || awayTeam?.name || "Away";
    return "Neutral";
  };

  useEffect(() => {
    if (!matchId) return undefined;
    setChatState(getCachedMatchChat(matchId));
    setConnectionStatus("connecting");

    const conn = createMatchChatConnection(matchId, {
      onStateChange: (next) => {
        setChatState(next);
      },
      onConnectionChange: (status) => {
        setConnectionStatus(status);
      },
      onMatchReactionBurst: (burst) => {
        if (!burst?.reactionKey) return;
        const opt = MATCH_REACTION_OPTIONS.find((o) => o.key === burst.reactionKey);
        if (!opt) return;
        const burstId = `${burst.eventId || Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const laneOffset = Math.round((Math.random() - 0.5) * 180);
        setBursts((prev) => [
          ...prev.slice(-14),
          {
            id: burstId,
            emoji: opt.emoji,
            label: opt.label,
            author: burst.author || "Fan",
            teamSide: burst.teamSide || "neutral",
            x: laneOffset,
          },
        ]);
        setTimeout(() => {
          setBursts((prev) => prev.filter((item) => item.id !== burstId));
        }, 1600);
      },
    });

    connectionRef.current = conn;
    return () => {
      conn.disconnect();
      if (connectionRef.current === conn) {
        connectionRef.current = null;
      }
    };
  }, [matchId]);

  useEffect(() => {
    const count = chatState.messages.length;
    if (count > prevMsgCountRef.current && isNearBottomRef.current && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
    prevMsgCountRef.current = count;
  }, [chatState.messages.length]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 96;
  };

  const handleSaveProfile = (e) => {
    e?.preventDefault();
    const cleanName = String(draftName || "").trim().slice(0, 28) || "Fan";
    const nextSide =
      draftSide === "home" || draftSide === "away" ? draftSide : "neutral";
    const nextProfile = {
      author: cleanName,
      teamSide: nextSide,
      teamLabel: resolveTeamLabel(nextSide),
    };
    setProfile(nextProfile);
    saveChatProfile(nextProfile);
    setEditingProfile(false);
  };

  const handleQuickSideSelect = (side) => {
    setDraftSide(side);
    const nextProfile = {
      author: profile.author || "Fan",
      teamSide: side,
      teamLabel: resolveTeamLabel(side),
    };
    setProfile(nextProfile);
    saveChatProfile(nextProfile);
  };

  const handleSendMessage = async (e) => {
    e?.preventDefault();
    const clean = messageText.trim();
    if (!clean || !connectionRef.current) return;
    setMessageText("");
    isNearBottomRef.current = true;
    const identity = getCurrentCommenterIdentity();
    const authorName =
      profile.author && profile.author !== "Fan"
        ? profile.author
        : identity.uid && identity.author !== "You"
          ? identity.author.slice(0, 28)
          : "Fan";
    await connectionRef.current.sendMessage({
      uid: identity.uid || "",
      handle: identity.handle || "",
      avatarUrl: identity.avatarImg || "",
      author: authorName,
      teamSide: profile.teamSide || "neutral",
      teamLabel: resolveTeamLabel(profile.teamSide || "neutral"),
      text: clean,
    });
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  };

  const handleMatchReaction = async (reactionKey) => {
    if (!connectionRef.current) return;
    await connectionRef.current.sendMatchReaction({
      reactionKey,
      author: profile.author || "Fan",
      teamSide: profile.teamSide || "neutral",
      teamLabel: resolveTeamLabel(profile.teamSide || "neutral"),
    });
  };

  const handleToggleMessageReaction = async (messageId, emoji) => {
    if (!connectionRef.current) return;
    const currentForMsg = Array.isArray(myMsgReacts[messageId])
      ? myMsgReacts[messageId]
      : [];
    const alreadyReacted = currentForMsg.includes(emoji);
    const delta = alreadyReacted ? -1 : 1;

    const updatedForMsg = alreadyReacted
      ? currentForMsg.filter((item) => item !== emoji)
      : [...currentForMsg, emoji];
    const nextMap = {
      ...myMsgReacts,
      [messageId]: updatedForMsg,
    };
    if (updatedForMsg.length === 0) delete nextMap[messageId];
    setMyMsgReacts(nextMap);
    saveMyMessageReactions(nextMap);
    setOpenPickerForMsgId(null);

    await connectionRef.current.toggleMessageReaction(messageId, emoji, delta);
  };

  const totalReactions = useMemo(() => {
    return Object.values(chatState.matchReactions || {}).reduce(
      (sum, val) => sum + Number(val || 0),
      0
    );
  }, [chatState.matchReactions]);

  const statusText =
    connectionStatus === "connected"
      ? "Live room"
      : connectionStatus === "reconnecting"
        ? "Reconnecting..."
        : connectionStatus === "offline"
          ? "Offline cache"
          : "Connecting...";

  const stateHeadline =
    matchState === "live"
      ? "Live Match Crowd"
      : matchState === "played"
        ? "Post-Match Fan Room"
        : "Pre-Match Fan Room";

  return (
    <div className="flex flex-col bg-[#121212]">
      {/* Room Header & Fan Allegiance Strip (Frameless) */}
      <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#121212] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-4.5 w-4.5 shrink-0 text-[#22c55e]" />
            <div>
              <h2 className="font-heading text-[14.5px] font-extrabold leading-tight text-white">
                {stateHeadline}
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-white/60">
                {connectionStatus === "connected" ? (
                  <Wifi className="h-3 w-3 text-[#22c55e]" />
                ) : (
                  <WifiOff className="h-3 w-3 text-amber-400" />
                )}
                <span>{statusText}</span>
                <span>·</span>
                <span className="tabular-nums">
                  {chatState.messages.length} messages
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              data-pill-surface="true"
              className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121212] px-2.5 text-[11.5px] font-bold text-white/90 tabular-nums"
            >
              <Users className="h-3.5 w-3.5 text-[#22c55e]" />
              <span>{Math.max(chatState.onlineCount || 0, connectionStatus === "connected" ? 1 : 0)} watching</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraftName(profile.author || "Fan");
                setDraftSide(profile.teamSide || "neutral");
                setEditingProfile((v) => !v);
              }}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#2A2A2A] px-3 text-[12px] font-bold text-white transition hover:bg-[#333333] active:scale-[0.98]"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#22c55e]" />
              <span className="max-w-[90px] truncate">{profile.author || "Fan"}</span>
            </button>
          </div>
        </div>

        {/* Inline Fan Profile Editor */}
        {editingProfile && (
          <form
            onSubmit={handleSaveProfile}
            data-no-swipe="true"
            className="space-y-3 border-b border-[#121212] bg-[#161616] px-4 py-3"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={draftName}
                maxLength={28}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Your fan display name"
                aria-label="Your fan display name"
                className="min-h-[44px] flex-1 bg-[#121212] px-3 text-[13px] font-semibold text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
              />
              <button
                type="submit"
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 bg-[#22c55e] px-4 text-[12.5px] font-extrabold text-black transition hover:bg-[#16a34a] active:scale-[0.98]"
              >
                <Check className="h-4 w-4" />
                <span>Save</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                {
                  key: "home",
                  label: homeTeam?.shortName || homeTeam?.name || "Home",
                  color: homeTeam?.color || "#ef4444",
                },
                {
                  key: "neutral",
                  label: "Neutral",
                  color: "#64748b",
                },
                {
                  key: "away",
                  label: awayTeam?.shortName || awayTeam?.name || "Away",
                  color: awayTeam?.color || "#3b82f6",
                },
              ].map((side) => {
                const selected = draftSide === side.key;
                return (
                  <button
                    key={side.key}
                    type="button"
                    onClick={() => handleQuickSideSelect(side.key)}
                    data-pill-surface={selected ? undefined : "true"}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-[12px] font-bold transition ${
                      selected
                        ? "bg-[#22c55e]/20 text-[#22c55e] ring-1 ring-[#22c55e]"
                        : "border border-white/[0.08] bg-[#121212] text-white/75 hover:text-white"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: side.color }}
                    />
                    <span className="truncate">{side.label}</span>
                  </button>
                );
              })}
            </div>
          </form>
        )}

        {/* Live Match Reactions Bar + Floating Reaction Bursts */}
        <div className="relative overflow-hidden px-4 py-3" data-no-swipe="true">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-white/55">
              Match Reactions
            </span>
            <span className="text-[11.5px] font-bold text-white/65 tabular-nums">
              {totalReactions.toLocaleString()} total
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {MATCH_REACTION_OPTIONS.map((item) => {
              const count = Number(chatState.matchReactions?.[item.key] || 0);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => void handleMatchReaction(item.key)}
                  data-pill-surface="true"
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121212] px-2 text-white transition hover:bg-[#2A2A2A] active:scale-95"
                >
                  <span className="text-[16px] leading-none">{item.emoji}</span>
                  <span className="text-[11.5px] font-bold text-white/85">
                    {item.label}
                  </span>
                  {count > 0 && (
                    <span className="text-[11px] font-extrabold text-[#22c55e] tabular-nums">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Animated floating bursts overlay */}
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
            <AnimatePresence>
              {bursts.map((b) => (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0.95, y: 0, x: b.x, scale: 0.8 }}
                  animate={{ opacity: 0, y: -64, x: b.x, scale: 1.25 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1.35, ease: "easeOut" }}
                  data-preserve-dark="true"
                  className="absolute flex items-center gap-1 rounded-full bg-[#121212]/90 px-2.5 py-1 text-[13px] font-extrabold text-white shadow-lg"
                >
                  <span>{b.emoji}</span>
                  <span className="text-[10.5px] text-white/80">{b.author}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Live Messages Feed */}
      <section className="border-b-4 border-[#121212] bg-[#1E1E1E]">
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          className="max-h-[380px] min-h-[240px] divide-y divide-[#121212] overflow-y-auto"
        >
          {chatState.messages.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center px-6 py-10 text-center">
              <MessageSquare className="h-7 w-7 text-white/35" />
              <p className="mt-2.5 text-[14px] font-bold text-white">
                No match chat messages yet
              </p>
              <p className="mt-1 max-w-[260px] text-[12px] text-white/55">
                Start the conversation or tap a match reaction above to cheer on{" "}
                {homeTeam?.shortName || "Home"} vs {awayTeam?.shortName || "Away"}.
              </p>
            </div>
          ) : (
            chatState.messages.map((msg) => {
              const avatarBg =
                msg.teamSide === "home"
                  ? homeTeam?.color || "#ef4444"
                  : msg.teamSide === "away"
                    ? awayTeam?.color || "#3b82f6"
                    : "#334155";
              const msgReacts = msg.reactions || {};
              const reactedEntries = Object.entries(msgReacts).filter(
                ([, cnt]) => Number(cnt) > 0
              );
              const myReactList = myMsgReacts[msg.id] || [];
              const pickerOpen = openPickerForMsgId === msg.id;

              const openMsgAuthorProfile = () =>
                setViewingProfileTarget({
                  uid: msg.uid || "",
                  author: msg.author || "Fan",
                  handle: msg.handle || "",
                  avatarUrl: msg.avatarUrl || "",
                  avatarBg,
                  initials: getAuthorInitials(msg.author),
                  teamLabel: msg.teamLabel || "",
                  teamSide: msg.teamSide || "neutral",
                });

              return (
                <div key={msg.id} className="px-4 py-3">
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={openMsgAuthorProfile}
                      aria-label={`View ${msg.author}'s profile`}
                      data-preserve-dark="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-[11px] font-black text-white transition-opacity hover:opacity-85"
                      style={{ backgroundColor: avatarBg }}
                    >
                      {msg.avatarUrl ? (
                        <img
                          src={msg.avatarUrl}
                          alt={msg.author}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getAuthorInitials(msg.author)
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={openMsgAuthorProfile}
                          className="text-left text-[12.5px] font-extrabold text-white transition-colors hover:text-[#22c55e]"
                        >
                          {msg.author}
                        </button>
                        {msg.teamLabel && (
                          <span
                            data-preserve-dark="true"
                            className="rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white"
                            style={{ backgroundColor: `${avatarBg}CC` }}
                          >
                            {msg.teamLabel}
                          </span>
                        )}
                        <span className="ml-auto text-[10.5px] font-medium text-white/45 tabular-nums">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                      </div>

                      <p className="mt-1 break-words text-[13.5px] leading-snug text-white/95">
                        {msg.text}
                      </p>

                      {/* Message Reactions Row */}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {reactedEntries.map(([emoji, count]) => {
                          const mine = myReactList.includes(emoji);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() =>
                                void handleToggleMessageReaction(msg.id, emoji)
                              }
                              data-pill-surface={mine ? undefined : "true"}
                              className={`flex min-h-[30px] items-center gap-1 rounded-lg px-2 text-[11.5px] font-bold transition ${
                                mine
                                  ? "bg-[#22c55e]/20 text-[#22c55e] ring-1 ring-[#22c55e]"
                                  : "border border-white/[0.08] bg-[#121212] text-white/80 hover:bg-[#2A2A2A]"
                              }`}
                            >
                              <span>{emoji}</span>
                              <span className="tabular-nums">{count}</span>
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          onClick={() =>
                            setOpenPickerForMsgId((curr) =>
                              curr === msg.id ? null : msg.id
                            )
                          }
                          aria-label="React to message"
                          data-pill-surface="true"
                          className="flex min-h-[30px] items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121212] px-2 text-[11px] font-semibold text-white/55 transition hover:bg-[#2A2A2A] hover:text-white"
                        >
                          <SmilePlus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {pickerOpen && (
                        <div
                          data-pill-surface="true"
                          className="mt-1.5 flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#121212] p-1.5"
                        >
                          {MESSAGE_REACT_EMOJIS.map((emoji) => {
                            const mine = myReactList.includes(emoji);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() =>
                                  void handleToggleMessageReaction(msg.id, emoji)
                                }
                                className={`flex min-h-[36px] min-w-[36px] items-center justify-center text-[16px] transition ${
                                  mine
                                    ? "bg-[#22c55e]/25 ring-1 ring-[#22c55e]"
                                    : "hover:bg-[#2A2A2A]"
                                }`}
                              >
                                {emoji}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Message Composer */}
      <form
        onSubmit={handleSendMessage}
        data-no-swipe="true"
        className="border-b-4 border-[#121212] bg-[#1E1E1E] px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))]"
      >
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-white/60">
          <span>
            Posting as{" "}
            <strong className="text-white">{profile.author || "Fan"}</strong> ·{" "}
            <span className="text-[#22c55e]">
              {resolveTeamLabel(profile.teamSide || "neutral")}
            </span>
          </span>
          {messageText.length > 300 && (
            <span className="tabular-nums text-amber-400">
              {400 - messageText.length} left
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={messageText}
            maxLength={400}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder={`Share your reaction on ${homeTeam?.shortName || "Home"} vs ${awayTeam?.shortName || "Away"}...`}
            aria-label="Write a match chat message"
            className="min-h-[46px] min-w-0 flex-1 bg-[#121212] px-3.5 text-[13.5px] font-medium text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-[#22c55e]"
          />
          <button
            type="submit"
            disabled={!messageText.trim()}
            aria-label="Send chat message"
            className="flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-lg bg-[#22c55e] px-4 text-[13px] font-extrabold text-black transition hover:bg-[#16a34a] active:scale-[0.98] disabled:border disabled:border-white/[0.08] disabled:bg-[#2A2A2A] disabled:text-white/40"
          >
            <Send className="h-4 w-4" />
            <span>Send</span>
          </button>
        </div>
      </form>

      <PublicUserProfileModal
        target={viewingProfileTarget}
        onClose={() => setViewingProfileTarget(null)}
        onOpenClubProfile={onOpenClubProfile}
        onOpenPlayerProfile={onOpenPlayerProfile}
      />
    </div>
  );
}
