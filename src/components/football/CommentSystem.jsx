import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Flag,
  Heart,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Input } from "@/src/components/ui/input";
import PublicUserProfileModal from "@/src/components/football/PublicUserProfileModal";
import { getCurrentCommenterIdentity } from "@/src/data/userActivityStore";
import { usePostSettings } from "@/src/data/postSettingsStore";

const REPORT_REASONS = [
  "Spam or misleading",
  "Harassment or hate speech",
  "Inappropriate language",
  "Off-topic content",
];

function CommentAvatar({ item, size = "md" }) {
  const dim = size === "sm" ? "h-7 w-7 text-[11px]" : "h-8 w-8 text-xs";
  if (item.avatarImg) {
    return (
      <img
        src={item.avatarImg}
        alt={item.author}
        className={`${dim} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span
      data-preserve-dark="true"
      className={`flex ${dim} shrink-0 items-center justify-center rounded-full font-bold text-white`}
      style={{ backgroundColor: item.avatarBg || "#00e676" }}
    >
      {item.initials || item.author?.[0]?.toUpperCase() || "U"}
    </span>
  );
}

export default function CommentSystem({
  articleKey = "",
  totalCommentCount,
  comments,
  onChangeComments,
  onSubmitComment,
  onSubmitReply,
  onToggleLikeComment,
  onToggleLikeReply,
  loadingComments = false,
  composerOpen,
  onOpenComposer,
  onCloseComposer,
  onOpenClubProfile,
  onOpenPlayerProfile,
}) {
  const { initialCommentsLimit } = usePostSettings();
  const limit = Math.max(1, Number(initialCommentsLimit) || 12);
  const [showAllComments, setShowAllComments] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [editingTarget, setEditingTarget] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [reportingTarget, setReportingTarget] = useState(null);
  const [reportedIds, setReportedIds] = useState(() => new Set());
  const [viewingProfileTarget, setViewingProfileTarget] = useState(null);
  const [postingComment, setPostingComment] = useState(false);
  const [postingReplyId, setPostingReplyId] = useState(null);
  const composerRef = useRef(null);
  const replyRef = useRef(null);

  useEffect(() => {
    setShowAllComments(false);
  }, [articleKey]);

  const computedTotalCount =
    Number.isFinite(Number(totalCommentCount)) && Number(totalCommentCount) > 0
      ? Number(totalCommentCount)
      : comments.reduce((acc, c) => acc + 1 + (Array.isArray(c.replies) ? c.replies.length : 0), 0);
  const hasMoreComments = !showAllComments && comments.length > limit;
  const visibleComments = hasMoreComments ? comments.slice(0, limit) : comments;
  const remainingCount = Math.max(comments.length - limit, computedTotalCount - limit);

  useEffect(() => {
    if (composerOpen) {
      composerRef.current?.focus();
    }
  }, [composerOpen]);

  useEffect(() => {
    if (replyingTo) {
      replyRef.current?.focus();
    }
  }, [replyingTo]);

  const currentIdentity = getCurrentCommenterIdentity();

  const openAuthorProfile = (item) => {
    if (!item) return;
    setViewingProfileTarget({
      uid: item.uid || "",
      author: item.author || "Football Fan",
      handle: item.handle || "",
      avatarImg: item.avatarImg || "",
      avatarBg: item.avatarBg || "#16a34a",
      initials: item.initials || "",
      isOwn: Boolean(item.isOwn),
    });
  };

  const submitComment = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || postingComment) return;
    const identity = getCurrentCommenterIdentity();
    if (typeof onSubmitComment === "function") {
      setPostingComment(true);
      try {
        await onSubmitComment({ text, identity });
        setDraft("");
        onCloseComposer?.();
        toast("Comment posted");
      } catch (err) {
        toast.error(err?.message || "Could not post comment. Please try again.");
      } finally {
        setPostingComment(false);
      }
      return;
    }
    const newComment = {
      id: `c-${Date.now()}`,
      uid: identity.uid || "",
      author: identity.author,
      handle: identity.handle,
      initials: identity.initials,
      avatarBg: identity.avatarBg,
      avatarImg: identity.avatarImg || "",
      time: "Just now",
      text,
      likes: 0,
      liked: false,
      isOwn: true,
      replies: [],
    };
    onChangeComments([newComment, ...comments]);
    setDraft("");
    onCloseComposer?.();
    toast("Comment posted");
  };

  const toggleLikeComment = (commentId) => {
    if (typeof onToggleLikeComment === "function") {
      void onToggleLikeComment(commentId);
      return;
    }
    onChangeComments(
      comments.map((c) =>
        c.id === commentId
          ? { ...c, liked: !c.liked, likes: c.liked ? Math.max(0, c.likes - 1) : c.likes + 1 }
          : c
      )
    );
  };

  const toggleLikeReply = (commentId, replyId) => {
    if (typeof onToggleLikeReply === "function") {
      void onToggleLikeReply(commentId, replyId);
      return;
    }
    onChangeComments(
      comments.map((c) =>
        c.id === commentId
          ? {
              ...c,
              replies: (c.replies || []).map((r) =>
                r.id === replyId
                  ? {
                      ...r,
                      liked: !r.liked,
                      likes: r.liked ? Math.max(0, r.likes - 1) : r.likes + 1,
                    }
                  : r
              ),
            }
          : c
      )
    );
  };

  const submitReply = async (event, parentId) => {
    event.preventDefault();
    const text = replyDraft.trim();
    if (!text || postingReplyId) return;
    const identity = getCurrentCommenterIdentity();
    if (typeof onSubmitReply === "function") {
      setPostingReplyId(parentId);
      try {
        await onSubmitReply({ text, parentCommentId: parentId, identity });
        setReplyDraft("");
        setReplyingTo(null);
        toast("Reply posted");
      } catch (err) {
        toast.error(err?.message || "Could not post reply. Please try again.");
      } finally {
        setPostingReplyId(null);
      }
      return;
    }
    const newReply = {
      id: `r-${Date.now()}`,
      uid: identity.uid || "",
      author: identity.author,
      handle: identity.handle,
      initials: identity.initials,
      avatarBg: identity.avatarBg,
      avatarImg: identity.avatarImg || "",
      time: "Just now",
      text,
      likes: 0,
      liked: false,
      isOwn: true,
    };
    onChangeComments(
      comments.map((c) =>
        c.id === parentId ? { ...c, replies: [...(c.replies || []), newReply] } : c
      )
    );
    setReplyDraft("");
    setReplyingTo(null);
    toast("Reply posted");
  };

  const saveEdit = (event) => {
    event.preventDefault();
    const text = editDraft.trim();
    if (!text || !editingTarget) return;
    if (editingTarget.replyId) {
      onChangeComments(
        comments.map((c) =>
          c.id === editingTarget.commentId
            ? {
                ...c,
                replies: (c.replies || []).map((r) =>
                  r.id === editingTarget.replyId ? { ...r, text, edited: true } : r
                ),
              }
            : c
        )
      );
    } else {
      onChangeComments(
        comments.map((c) =>
          c.id === editingTarget.commentId ? { ...c, text, edited: true } : c
        )
      );
    }
    setEditingTarget(null);
    setEditDraft("");
    toast("Comment updated");
  };

  const deleteComment = (commentId) => {
    onChangeComments(comments.filter((c) => c.id !== commentId));
    toast("Comment deleted");
  };

  const deleteReply = (commentId, replyId) => {
    onChangeComments(
      comments.map((c) =>
        c.id === commentId
          ? { ...c, replies: (c.replies || []).filter((r) => r.id !== replyId) }
          : c
      )
    );
    toast("Reply deleted");
  };

  const submitReport = (reason) => {
    if (!reportingTarget) return;
    const targetKey = reportingTarget.replyId || reportingTarget.commentId;
    setReportedIds((prev) => {
      const next = new Set(prev);
      next.add(targetKey);
      return next;
    });
    setReportingTarget(null);
    toast(`Comment reported (${reason})`);
  };

  const copyCommentText = (text) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    toast("Comment copied");
  };

  return (
    <section
      id="comments"
      data-mfn-exact="true"
      className="scroll-mt-16 bg-white text-[#0f172a] dark:bg-[#1E1E1E] dark:text-white"
    >
      <div className="flex items-center">
        <h2 className="font-heading text-[16px] font-bold tracking-tight text-[#0f172a] dark:text-white">
          All comments
        </h2>
      </div>

      {composerOpen && (
        <form
          onSubmit={submitComment}
          className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#e2e8f0] bg-[#f8f9fa] p-3 dark:border-white/10 dark:bg-[#262626]"
        >
          {currentIdentity.avatarImg ? (
            <img
              src={currentIdentity.avatarImg}
              alt={currentIdentity.author}
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#16a34a] text-xs font-bold text-white dark:bg-[#00e676] dark:text-black">
              {currentIdentity.initials}
            </span>
          )}
          <Input
            ref={composerRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Write a comment..."
            className="h-9 flex-1 border border-[#cbd5e1] bg-white text-sm text-[#0f172a] placeholder:text-[#64748b] focus-visible:ring-1 focus-visible:ring-[#16a34a] dark:border-transparent dark:bg-[#181818] dark:text-white dark:placeholder:text-white/45 dark:focus-visible:ring-[#00e676]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || postingComment}
            aria-label="Post comment"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#16a34a] text-white transition-opacity disabled:opacity-40 dark:bg-[#00e676] dark:text-black"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      )}

      {loadingComments && comments.length === 0 ? (
        <div className="mt-4 py-4 text-center text-xs text-[#64748b] dark:text-white/60">
          Loading....
        </div>
      ) : !loadingComments && comments.length === 0 ? (
        <div className="mt-4 rounded-xl border border-[#e2e8f0] bg-[#f8f9fa] px-4 py-5 text-center text-xs text-[#475569] dark:border-white/[0.08] dark:bg-[#262626] dark:text-white/65">
          No comments yet. Be the first to join the discussion!
        </div>
      ) : null}

      {comments.length > 0 && (
        <div className="mt-4 space-y-4">
          {visibleComments.map((comment) => {
          const isReported = reportedIds.has(comment.id);
          const isEditing =
            editingTarget?.commentId === comment.id && !editingTarget?.replyId;

          return (
            <div
              key={comment.id}
              className="border-b border-[#e2e8f0] pb-4 last:border-b-0 last:pb-0 dark:border-white/[0.08]"
            >
              {isReported ? (
                <div className="flex items-center justify-between rounded-lg bg-[#f1f5f9] px-3 py-2.5 text-xs text-[#475569] dark:bg-[#262626] dark:text-white/65">
                  <span>Comment hidden after report.</span>
                  <button
                    type="button"
                    onClick={() =>
                      setReportedIds((prev) => {
                        const next = new Set(prev);
                        next.delete(comment.id);
                        return next;
                      })
                    }
                    className="font-semibold text-[#16a34a] dark:text-[#00e676]"
                  >
                    Undo
                  </button>
                </div>
              ) : (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => openAuthorProfile(comment)}
                    aria-label={`View ${comment.author}'s profile`}
                    className="h-8 w-8 shrink-0 rounded-full transition-opacity hover:opacity-85"
                  >
                    <CommentAvatar item={comment} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openAuthorProfile(comment)}
                        className="truncate text-left text-[14.5px] font-semibold text-[#0f172a] transition-colors hover:text-[#16a34a] dark:text-[#f5f5f5] dark:hover:text-[#00e676]"
                      >
                        {comment.author}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLikeComment(comment.id)}
                        className={`flex shrink-0 items-center gap-1 text-xs transition-colors ${
                          comment.liked
                            ? "text-rose-500"
                            : "text-[#64748b] hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${comment.liked ? "fill-rose-500" : ""}`} />
                        <span>{comment.likes}</span>
                      </button>
                    </div>

                    {isEditing ? (
                      <form onSubmit={saveEdit} className="mt-2 flex items-center gap-2">
                        <Input
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          className="h-8 flex-1 border border-[#cbd5e1] bg-[#f8f9fa] text-sm text-[#0f172a] dark:border-white/10 dark:bg-[#121212] dark:text-white"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="rounded-md bg-[#16a34a] px-2.5 py-1 text-xs font-semibold text-white dark:bg-[#00e676] dark:text-black"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTarget(null)}
                          className="text-xs text-[#64748b] dark:text-[#94a3b8]"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <p className="mt-0.5 text-[14px] leading-[1.45] text-[#1e293b] dark:text-white/95">
                        {comment.text}
                        {comment.edited && (
                          <span className="ml-1.5 text-[11px] text-[#64748b] dark:text-[#94a3b8]">
                            (edited)
                          </span>
                        )}
                      </p>
                    )}

                    <div className="mt-1.5 flex items-center gap-4 text-[12px] text-[#64748b] dark:text-[#94a3b8]">
                      <span>{comment.time}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo({ commentId: comment.id, author: comment.author });
                          setReplyDraft(`@${comment.author} `);
                        }}
                        className="font-medium transition-colors hover:text-[#0f172a] dark:hover:text-white"
                      >
                        Reply
                      </button>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label="Comment options"
                            className="flex items-center text-[#64748b] transition-colors hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="start"
                          data-mfn-exact="true"
                          className="w-40 border border-[#e2e8f0] bg-white text-[#0f172a] dark:border-white/10 dark:bg-[#1E1E1E] dark:text-white"
                        >
                          <DropdownMenuItem
                            onClick={() => copyCommentText(comment.text)}
                            className="focus:bg-[#f1f5f9] focus:text-[#0f172a] dark:focus:bg-white/10 dark:focus:text-white"
                          >
                            <Copy className="mr-2 h-3.5 w-3.5" />
                            Copy
                          </DropdownMenuItem>
                          {comment.isOwn && (
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingTarget({ commentId: comment.id });
                                setEditDraft(comment.text);
                              }}
                              className="focus:bg-[#f1f5f9] focus:text-[#0f172a] dark:focus:bg-white/10 dark:focus:text-white"
                            >
                              <Pencil className="mr-2 h-3.5 w-3.5" />
                              Edit
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() =>
                              setReportingTarget({ commentId: comment.id, author: comment.author })
                            }
                            className="focus:bg-[#f1f5f9] focus:text-[#0f172a] dark:focus:bg-white/10 dark:focus:text-white"
                          >
                            <Flag className="mr-2 h-3.5 w-3.5" />
                            Report
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => deleteComment(comment.id)}
                            className="text-rose-600 focus:bg-rose-50 focus:text-rose-600 dark:text-rose-400 dark:focus:bg-rose-500/15 dark:focus:text-rose-400"
                          >
                            <Trash2 className="mr-2 h-3.5 w-3.5" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {replyingTo?.commentId === comment.id && (
                      <form
                        onSubmit={(e) => submitReply(e, comment.id)}
                        className="mt-3 flex items-center gap-2"
                      >
                        <Input
                          ref={replyRef}
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          placeholder={`Reply to ${replyingTo.author}...`}
                          className="h-8 flex-1 border border-[#cbd5e1] bg-[#f8f9fa] text-xs text-[#0f172a] placeholder:text-[#64748b] focus-visible:ring-1 focus-visible:ring-[#16a34a] dark:border-white/10 dark:bg-[#121212] dark:text-white dark:placeholder:text-white/45 dark:focus-visible:ring-[#00e676]"
                        />
                        <button
                          type="submit"
                          disabled={!replyDraft.trim() || postingReplyId === comment.id}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#16a34a] text-white disabled:opacity-40 dark:bg-[#00e676] dark:text-black"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    )}

                    {(comment.replies || []).length > 0 && (
                      <div className="mt-3 space-y-3 border-l-2 border-[#cbd5e1] pl-3 dark:border-white/15">
                        {comment.replies.map((reply) => {
                          const replyReported = reportedIds.has(reply.id);
                          const isEditingReply =
                            editingTarget?.commentId === comment.id &&
                            editingTarget?.replyId === reply.id;

                          if (replyReported) {
                            return (
                              <div
                                key={reply.id}
                                className="flex items-center justify-between rounded bg-[#f1f5f9] px-2.5 py-1.5 text-[11px] text-[#475569] dark:bg-[#262626] dark:text-white/65"
                              >
                                <span>Reply hidden after report.</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportedIds((prev) => {
                                      const next = new Set(prev);
                                      next.delete(reply.id);
                                      return next;
                                    })
                                  }
                                  className="font-semibold text-[#16a34a] dark:text-[#00e676]"
                                >
                                  Undo
                                </button>
                              </div>
                            );
                          }

                          return (
                            <div key={reply.id} className="flex gap-2.5">
                              <button
                                type="button"
                                onClick={() => openAuthorProfile(reply)}
                                aria-label={`View ${reply.author}'s profile`}
                                className="h-7 w-7 shrink-0 rounded-full transition-opacity hover:opacity-85"
                              >
                                <CommentAvatar item={reply} size="sm" />
                              </button>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => openAuthorProfile(reply)}
                                    className="truncate text-left text-[13.5px] font-semibold text-[#0f172a] transition-colors hover:text-[#16a34a] dark:text-[#f5f5f5] dark:hover:text-[#00e676]"
                                  >
                                    {reply.author}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleLikeReply(comment.id, reply.id)}
                                    className={`flex shrink-0 items-center gap-1 text-[11px] transition-colors ${
                                      reply.liked
                                        ? "text-rose-500"
                                        : "text-[#64748b] hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
                                    }`}
                                  >
                                    <Heart
                                      className={`h-3.5 w-3.5 ${reply.liked ? "fill-rose-500" : ""}`}
                                    />
                                    <span>{reply.likes}</span>
                                  </button>
                                </div>

                                {isEditingReply ? (
                                  <form onSubmit={saveEdit} className="mt-1.5 flex items-center gap-2">
                                    <Input
                                      value={editDraft}
                                      onChange={(e) => setEditDraft(e.target.value)}
                                      className="h-7 flex-1 border border-[#cbd5e1] bg-[#f8f9fa] text-xs text-[#0f172a] dark:border-white/10 dark:bg-[#121212] dark:text-white"
                                      autoFocus
                                    />
                                    <button
                                      type="submit"
                                      className="rounded bg-[#16a34a] px-2 py-0.5 text-[11px] font-semibold text-white dark:bg-[#00e676] dark:text-black"
                                    >
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingTarget(null)}
                                      className="text-[11px] text-[#64748b] dark:text-[#94a3b8]"
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                ) : (
                                  <p className="mt-0.5 text-[13.5px] leading-[1.4] text-[#1e293b] dark:text-white/95">
                                    {reply.text}
                                    {reply.edited && (
                                      <span className="ml-1 text-[10px] text-[#64748b] dark:text-[#94a3b8]">
                                        (edited)
                                      </span>
                                    )}
                                  </p>
                                )}

                                <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#64748b] dark:text-[#94a3b8]">
                                  <span>{reply.time}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyingTo({ commentId: comment.id, author: reply.author });
                                      setReplyDraft(`@${reply.author} `);
                                    }}
                                    className="font-medium hover:text-[#0f172a] dark:hover:text-white"
                                  >
                                    Reply
                                  </button>
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        aria-label="Reply options"
                                        className="flex items-center hover:text-[#0f172a] dark:hover:text-white"
                                      >
                                        <MoreHorizontal className="h-3.5 w-3.5" />
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                      align="start"
                                      data-mfn-exact="true"
                                      className="w-36 border border-[#e2e8f0] bg-white text-[#0f172a] dark:border-white/10 dark:bg-[#1E1E1E] dark:text-white"
                                    >
                                      <DropdownMenuItem
                                        onClick={() => copyCommentText(reply.text)}
                                        className="focus:bg-[#f1f5f9] focus:text-[#0f172a] dark:focus:bg-white/10 dark:focus:text-white"
                                      >
                                        <Copy className="mr-2 h-3.5 w-3.5" />
                                        Copy
                                      </DropdownMenuItem>
                                      {reply.isOwn && (
                                        <DropdownMenuItem
                                          onClick={() => {
                                            setEditingTarget({
                                              commentId: comment.id,
                                              replyId: reply.id,
                                            });
                                            setEditDraft(reply.text);
                                          }}
                                          className="focus:bg-[#f1f5f9] focus:text-[#0f172a] dark:focus:bg-white/10 dark:focus:text-white"
                                        >
                                          <Pencil className="mr-2 h-3.5 w-3.5" />
                                          Edit
                                        </DropdownMenuItem>
                                      )}
                                      <DropdownMenuItem
                                        onClick={() =>
                                          setReportingTarget({
                                            commentId: comment.id,
                                            replyId: reply.id,
                                            author: reply.author,
                                          })
                                        }
                                        className="focus:bg-[#f1f5f9] focus:text-[#0f172a] dark:focus:bg-white/10 dark:focus:text-white"
                                      >
                                        <Flag className="mr-2 h-3.5 w-3.5" />
                                        Report
                                      </DropdownMenuItem>
                                      <DropdownMenuItem
                                        onClick={() => deleteReply(comment.id, reply.id)}
                                        className="text-rose-600 focus:bg-rose-50 focus:text-rose-600 dark:text-rose-400 dark:focus:bg-rose-500/15 dark:focus:text-rose-400"
                                      >
                                        <Trash2 className="mr-2 h-3.5 w-3.5" />
                                        Delete
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
          {hasMoreComments && (
            <button
              type="button"
              onClick={() => setShowAllComments(true)}
              className="mt-2 w-full rounded-xl border border-[#e2e8f0] bg-[#f8f9fa] py-2.5 text-[13px] font-bold text-[#12a644] transition-colors hover:bg-[#f1f5f9] dark:border-white/10 dark:bg-[#262626] dark:text-[#00e676] dark:hover:bg-[#303030]"
            >
              View All {remainingCount} Comments
            </button>
          )}
        </div>
      )}

      {reportingTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center">
          <div className="w-full max-w-[440px] rounded-t-2xl border border-[#e2e8f0] bg-white p-5 text-[#0f172a] sm:rounded-2xl dark:border-white/10 dark:bg-[#1E1E1E] dark:text-white">
            <h3 className="font-heading text-base font-bold text-[#0f172a] dark:text-white">
              Report {reportingTarget.author}&apos;s comment
            </h3>
            <p className="mt-1 text-xs text-[#64748b] dark:text-[#94a3b8]">
              Select a reason for reporting this comment.
            </p>
            <div className="mt-4 space-y-2">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => submitReport(reason)}
                  className="flex w-full items-center justify-between rounded-xl border border-[#e2e8f0] bg-[#f8f9fa] px-4 py-3 text-left text-sm font-medium text-[#0f172a] transition-colors hover:bg-[#f1f5f9] dark:border-white/[0.08] dark:bg-[#262626] dark:text-white dark:hover:bg-[#303030]"
                >
                  <span>{reason}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setReportingTarget(null)}
              className="mt-3 w-full rounded-xl py-2.5 text-sm font-semibold text-[#64748b] hover:text-[#0f172a] dark:text-[#94a3b8] dark:hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <PublicUserProfileModal
        target={viewingProfileTarget}
        onClose={() => setViewingProfileTarget(null)}
        onOpenClubProfile={onOpenClubProfile}
        onOpenPlayerProfile={onOpenPlayerProfile}
      />
    </section>
  );
}
