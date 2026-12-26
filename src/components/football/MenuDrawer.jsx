import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Info,
  Mail,
  MessageSquare,
  Moon,
  Palette,
  Settings,
  Shield,
  ShieldCheck,
  Star,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { PWAInstallButton } from "@/src/components/football/PWAInstallButton";
import { getOfflinePlayerById } from "@/src/data/offlinePlayerStore";
import { getPlayerCartoonAvatar } from "@/src/data/offlineCartoonStore";
import {
  loadProfilePrefs,
  submitFeedbackEntry,
} from "@/src/data/userActivityStore";
import { SUPPORTED_LANGUAGES } from "@/src/data/translationCatalog";
import { useAppearance } from "@/src/lib/appearance";
import { useTranslation } from "@/src/lib/i18n";

const HEADER_STYLE_OPTIONS = [
  { value: "default", label: "Default", dotClass: "bg-neutral-500" },
  { value: "green", label: "Green", dotClass: "bg-[#16a34a]" },
  { value: "red", label: "Red", dotClass: "bg-[#dc2626]" },
];

function MenuRow({
  icon: Icon,
  label,
  rightText,
  onClick,
  showArrow = true,
  rightControl = null,
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
      className={`flex min-h-[54px] w-full items-center gap-3.5 bg-white px-4 py-3 text-left transition-colors dark:bg-[#1B1B1B] ${
        onClick
          ? "cursor-pointer hover:bg-[#f8f9fa] active:bg-[#f1f5f9] dark:hover:bg-[#232323] dark:active:bg-[#282828]"
          : ""
      }`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-[#0f172a] dark:bg-white/[0.06] dark:text-white/90">
        <Icon className="h-[18px] w-[18px]" />
      </span>

      <span className="min-w-0 flex-1 text-[15px] font-medium text-[#0f172a] dark:text-white">
        {label}
      </span>

      {rightText && (
        <span className="text-[13px] font-medium text-[#64748b] dark:text-white/55">
          {rightText}
        </span>
      )}

      {rightControl}

      {showArrow && (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-[#475569] dark:bg-white/[0.07] dark:text-white/75">
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}

export default function MenuDrawer({
  open,
  onOpenChange,
  user,
  isAdmin = false,
  onOpenAuth,
  onOpenProfile,
  onOpenSettings,
  onOpenAdminPanel,
}) {
  const [subPanel, setSubPanel] = useState(null); // null | "language" | "rate" | "feedback" | "about" | "contact" | "privacy"
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [dragX, setDragX] = useState(0);
  const dragRef = useRef(null);

  const { language, setLanguage, t } = useTranslation();
  const { isLight, toggleTheme, headerStyle, setHeaderStyle } = useAppearance();
  const [rating, setRating] = useState(5);
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [contactSubject, setContactSubject] = useState("");
  const [contactMsg, setContactMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    let closeTimer = 0;

    if (open) {
      setMounted(true);
      setDragX(0);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
    } else {
      setVisible(false);
      setDragX(0);
      closeTimer = window.setTimeout(() => {
        setMounted(false);
        setSubPanel(null);
      }, 310);
    }

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (closeTimer) window.clearTimeout(closeTimer);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const profilePrefs = loadProfilePrefs();
  const cartoonPlayer =
    profilePrefs.avatarMode === "cartoon" && profilePrefs.cartoonPlayerId
      ? getOfflinePlayerById(profilePrefs.cartoonPlayerId)
      : null;
  const resolvedAvatar = cartoonPlayer
    ? getPlayerCartoonAvatar(cartoonPlayer)
    : user?.photoURL || "";
  const resolvedName =
    profilePrefs.displayName ||
    user?.displayName ||
    user?.email?.split("@")[0] ||
    "Supporter";

  const activeHeaderLabel =
    HEADER_STYLE_OPTIONS.find((opt) => opt.value === headerStyle)?.label || "Default";

  const handleCloseChange = (nextOpen) => {
    if (!nextOpen) setDragX(0);
    onOpenChange(nextOpen);
  };

  const handleDrawerTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    dragRef.current = {
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      locked: null,
    };
  };

  const handleDrawerTouchMove = (e) => {
    const state = dragRef.current;
    if (!state || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - state.startX;
    const dy = e.touches[0].clientY - state.startY;
    if (!state.locked) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        state.locked = "vertical";
        return;
      }
      if (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.locked = "horizontal";
      } else {
        return;
      }
    }
    if (state.locked === "horizontal") {
      setDragX(Math.min(0, dx));
    }
  };

  const handleDrawerTouchEnd = () => {
    const state = dragRef.current;
    dragRef.current = null;
    if (state?.locked === "horizontal" && dragX < -68) {
      handleCloseChange(false);
    } else {
      setDragX(0);
    }
  };

  const handleSelectLanguage = (lang) => {
    setLanguage(lang, user?.uid || null);
    toast(`${t("Language")}: ${lang}`);
    setSubPanel(null);
  };

  const handleToggleDarkTheme = () => {
    const nextIsLight = !isLight;
    toggleTheme(user?.uid || null);
    toast(nextIsLight ? t("Light theme") : t("Dark theme"));
  };

  const handleSelectHeaderStyle = (styleValue, styleLabel) => {
    setHeaderStyle(styleValue, user?.uid || null);
    toast(`${t("Header Style")}: ${t(styleLabel)}`);
  };

  const handleSubmitRating = async () => {
    setSubmitting(true);
    try {
      await submitFeedbackEntry(
        { kind: "rating", rating, message: `Rated ${rating}/5 stars` },
        user?.uid || null
      );
      toast.success(`Thank you for rating My Football News ${rating}/5!`);
      setSubPanel(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackMsg.trim()) return;
    setSubmitting(true);
    try {
      await submitFeedbackEntry(
        { kind: "feedback", message: feedbackMsg.trim() },
        user?.uid || null
      );
      setFeedbackMsg("");
      toast.success("Feedback sent. Thank you!");
      setSubPanel(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitContact = async (e) => {
    e.preventDefault();
    if (!contactMsg.trim()) return;
    setSubmitting(true);
    try {
      await submitFeedbackEntry(
        {
          kind: "contact",
          subject: contactSubject.trim() || "Support Inquiry",
          message: contactMsg.trim(),
        },
        user?.uid || null
      );
      setContactSubject("");
      setContactMsg("");
      toast.success("Support message sent!");
      setSubPanel(null);
    } finally {
      setSubmitting(false);
    }
  };

  if (!mounted) return null;

  const darkEnabled = !isLight;
  const panelTransform = visible
    ? `translate3d(${dragX}px, 0, 0)`
    : "translate3d(-100%, 0, 0)";
  const isActivelyDragging = dragX < 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App Menu"
      className="fixed inset-0 z-50 flex"
    >
      {/* Dimmed Backdrop */}
      <div
        onClick={() => handleCloseChange(false)}
        style={{
          opacity: visible ? 1 : 0,
          transition: "opacity 300ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="fixed inset-0 bg-black/60"
      />

      {/* Left Slide-Out Panel */}
      <aside
        data-mfn-exact="true"
        onTouchStart={handleDrawerTouchStart}
        onTouchMove={handleDrawerTouchMove}
        onTouchEnd={handleDrawerTouchEnd}
        onTouchCancel={handleDrawerTouchEnd}
        style={{
          transform: panelTransform,
          transition: isActivelyDragging
            ? "none"
            : "transform 300ms cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "transform",
        }}
        className="relative z-10 flex h-full w-[84%] max-w-[332px] flex-col border-r border-[#e2e8f0] bg-white text-[#0f172a] shadow-2xl dark:border-white/[0.08] dark:bg-[#121212] dark:text-white"
      >
        {subPanel ? (
          <div className="flex h-full flex-col bg-white dark:bg-[#121212]">
            <header className="flex h-14 items-center gap-2 border-b border-[#e2e8f0] bg-white px-3 text-[#0f172a] dark:border-white/[0.07] dark:bg-[#181818] dark:text-white">
              <button
                type="button"
                onClick={() => setSubPanel(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#0f172a] hover:bg-black/5 dark:text-white dark:hover:bg-white/10"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="min-w-0 flex-1 font-heading text-[16px] font-bold capitalize">
                {subPanel === "privacy"
                  ? "Privacy/Policy"
                  : subPanel === "rate"
                    ? "Rate us"
                    : subPanel === "about"
                      ? "About us"
                      : subPanel === "contact"
                        ? "Contact us"
                        : subPanel === "language"
                          ? "Language"
                          : subPanel === "feedback"
                            ? "Feedback"
                            : subPanel}
              </span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => handleCloseChange(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0f172a] transition-colors hover:bg-black/5 dark:text-white dark:hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto bg-[#f8f9fa] p-4 dark:bg-transparent">
              {subPanel === "language" && (
                <div
                  data-no-translate="true"
                  className="divide-y divide-[#e2e8f0] overflow-hidden rounded-xl border border-[#e2e8f0] bg-white dark:divide-[#121212] dark:border-transparent dark:bg-[#1B1B1B]"
                >
                  {SUPPORTED_LANGUAGES.map((item) => {
                    const active = language === item.label;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => handleSelectLanguage(item.label)}
                        className="flex min-h-[50px] w-full items-center justify-between gap-2 px-4 py-2 text-left text-[14px] font-medium text-[#0f172a] hover:bg-[#f1f5f9] dark:text-white dark:hover:bg-[#242424]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="text-[16px] leading-none">{item.flag}</span>
                          <div className="min-w-0">
                            <span className="block truncate font-semibold text-[#0f172a] dark:text-white">
                              {item.label}
                            </span>
                            <span className="block truncate text-[11px] text-[#64748b] dark:text-white/50">
                              {item.native}
                            </span>
                          </div>
                        </div>
                        {active && (
                          <Check className="h-4 w-4 shrink-0 text-[#12a644] dark:text-[#22c55e]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {subPanel === "rate" && (
                <div className="rounded-2xl border border-[#e2e8f0] bg-white p-4 text-center dark:border-transparent dark:bg-[#1B1B1B]">
                  <p className="text-[15px] font-bold text-[#0f172a] dark:text-white">
                    Enjoying My Football News?
                  </p>
                  <p className="mt-1 text-[12.5px] text-[#64748b] dark:text-white/65">
                    Tap a star rating below to share how we are doing.
                  </p>
                  <div className="my-5 flex items-center justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        data-pill-surface="true"
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-[#e2e8f0] bg-[#f8f9fa] dark:border-white/10 dark:bg-[#121212]"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            n <= rating
                              ? "fill-amber-400 text-amber-400"
                              : "text-[#cbd5e1] dark:text-white/35"
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmitRating}
                    className="min-h-[44px] w-full rounded-xl bg-[#16a34a] text-[13.5px] font-bold text-white"
                  >
                    {submitting ? "Submitting..." : `Submit ${rating}-Star Rating`}
                  </button>
                </div>
              )}

              {subPanel === "feedback" && (
                <form onSubmit={handleSubmitFeedback} className="space-y-3">
                  <p className="text-[13px] text-[#475569] dark:text-white/70">
                    Share feature ideas or report a match/news issue.
                  </p>
                  <textarea
                    rows={5}
                    value={feedbackMsg}
                    onChange={(e) => setFeedbackMsg(e.target.value)}
                    placeholder="Write your feedback here..."
                    className="w-full rounded-xl border border-[#e2e8f0] bg-white p-3 text-[13.5px] text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-1 focus:ring-[#12a644] dark:border-white/10 dark:bg-[#1B1B1B] dark:text-white dark:placeholder:text-white/40 dark:focus:ring-[#22c55e]"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !feedbackMsg.trim()}
                    className="min-h-[46px] w-full rounded-xl bg-[#16a34a] text-[14px] font-bold text-white disabled:opacity-50"
                  >
                    {submitting ? "Sending..." : "Send Feedback"}
                  </button>
                </form>
              )}

              {subPanel === "about" && (
                <div className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-[13px] leading-relaxed text-[#334155] dark:border-transparent dark:bg-[#1B1B1B] dark:text-white/80">
                  <h3 className="font-heading text-[16px] font-extrabold text-[#0f172a] dark:text-white">
                    My Football News
                  </h3>
                  <p>
                    Real-time football scores, match center analytics, club squads, league tables, and official highlights built for fast offline and live matchday access.
                  </p>
                  <p className="text-[12px] text-[#64748b] dark:text-white/55">
                    Coverage includes Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Champions League, and global competitions.
                  </p>
                </div>
              )}

              {subPanel === "contact" && (
                <form onSubmit={handleSubmitContact} className="space-y-3">
                  <div className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-[12.5px] text-[#475569] dark:border-transparent dark:bg-[#1B1B1B] dark:text-white/75">
                    <p className="font-bold text-[#0f172a] dark:text-white">Support Desk</p>
                    <p className="mt-0.5 text-[#12a644] dark:text-[#22c55e]">
                      support@myfootballnews.app
                    </p>
                  </div>
                  <input
                    type="text"
                    value={contactSubject}
                    onChange={(e) => setContactSubject(e.target.value)}
                    placeholder="Subject"
                    className="min-h-[44px] w-full rounded-xl border border-[#e2e8f0] bg-white px-3 text-[13.5px] text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-1 focus:ring-[#12a644] dark:border-white/10 dark:bg-[#1B1B1B] dark:text-white dark:placeholder:text-white/40 dark:focus:ring-[#22c55e]"
                  />
                  <textarea
                    rows={4}
                    value={contactMsg}
                    onChange={(e) => setContactMsg(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full rounded-xl border border-[#e2e8f0] bg-white p-3 text-[13.5px] text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-1 focus:ring-[#12a644] dark:border-white/10 dark:bg-[#1B1B1B] dark:text-white dark:placeholder:text-white/40 dark:focus:ring-[#22c55e]"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !contactMsg.trim()}
                    className="min-h-[46px] w-full rounded-xl bg-[#16a34a] text-[14px] font-bold text-white disabled:opacity-50"
                  >
                    {submitting ? "Sending..." : "Send Message"}
                  </button>
                </form>
              )}

              {subPanel === "privacy" && (
                <div className="space-y-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 text-[12.5px] leading-relaxed text-[#334155] dark:border-transparent dark:bg-[#1B1B1B] dark:text-white/75">
                  <h3 className="font-heading text-[15px] font-bold text-[#0f172a] dark:text-white">
                    Privacy &amp; Data Policy
                  </h3>
                  <p>
                    Your account credentials and private email are isolated and protected by Firebase Authentication and strict owner-only Firestore security rules.
                  </p>
                  <p>
                    Followed teams, saved articles/videos, and reading history can be managed or permanently deleted at any time from your User Profile page.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col overflow-y-auto bg-white dark:bg-[#121212]">
            {/* Top Profile / Log in Header + Close Menu Button */}
            <div className="flex items-center gap-2 bg-white px-4 pt-6 pb-5 dark:bg-[#121212]">
              <button
                type="button"
                onClick={() => {
                  handleCloseChange(false);
                  if (user) {
                    onOpenProfile?.();
                  } else {
                    onOpenAuth?.("signin");
                  }
                }}
                className="flex min-w-0 flex-1 items-center gap-3.5 rounded-xl py-1 pr-1 text-left transition-colors hover:bg-[#f8f9fa] dark:hover:bg-[#191919]"
              >
                {user && resolvedAvatar ? (
                  <img
                    src={resolvedAvatar}
                    alt={resolvedName}
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 shrink-0 rounded-full border border-[#cbd5e1] bg-[#f1f5f9] object-cover dark:border-white/15 dark:bg-[#1E1E1E]"
                  />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#e2e8f0] text-[#64748b] dark:bg-[#E2E4E8] dark:text-[#9BA1AB]">
                    <User className="h-9 w-9 fill-[#64748b] text-[#64748b] dark:fill-[#9BA1AB] dark:text-[#9BA1AB]" />
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <span
                    data-no-translate={user ? "true" : undefined}
                    className="block truncate font-heading text-[19px] font-extrabold text-[#0f172a] dark:text-white"
                  >
                    {user ? resolvedName : "Log in"}
                  </span>
                  {user && (
                    <span className="mt-0.5 block truncate text-[12px] font-medium text-[#12a644] dark:text-[#22c55e]">
                      View profile · Saved &amp; History
                    </span>
                  )}
                </div>

                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-[#475569] dark:bg-white/[0.08] dark:text-white/80">
                  <ChevronRight className="h-4 w-4" />
                </span>
              </button>

              <button
                type="button"
                aria-label="Close menu"
                onClick={() => handleCloseChange(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-[#0f172a] transition-colors hover:bg-[#e2e8f0] dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.16]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Admin Panel Shortcut (Authorized Admins Only) */}
            {isAdmin && (
              <div className="border-t-4 border-[#f1f5f9] dark:border-[#0A0A0A]">
                <MenuRow
                  icon={ShieldCheck}
                  label="Admin Panel"
                  rightText="Super Admin"
                  onClick={() => {
                    handleCloseChange(false);
                    onOpenAdminPanel?.();
                  }}
                />
              </div>
            )}

            {/* Group 1: Language, Dark theme, Header Style Dropdown, Settings */}
            <div className="divide-y divide-[#e2e8f0] border-t-4 border-[#f1f5f9] dark:divide-[#121212] dark:border-[#0A0A0A]">
              <MenuRow
                icon={Globe}
                label="Language"
                rightText={<span data-no-translate="true">{language}</span>}
                onClick={() => setSubPanel("language")}
              />
              <MenuRow
                icon={Moon}
                label="Dark theme"
                showArrow={false}
                onClick={handleToggleDarkTheme}
                rightControl={
                  <span
                    role="switch"
                    aria-checked={darkEnabled}
                    aria-label="Dark theme"
                    data-preserve-dark="true"
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${
                      darkEnabled ? "bg-[#16a34a]" : "bg-[#CBD5E1]"
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                        darkEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </span>
                }
              />

              {/* Header Style Dropdown Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Header Style"
                    className="flex min-h-[54px] w-full items-center gap-3.5 bg-white px-4 py-3 text-left transition-colors hover:bg-[#f8f9fa] active:bg-[#f1f5f9] dark:bg-[#1B1B1B] dark:hover:bg-[#232323] dark:active:bg-[#282828]"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-[#0f172a] dark:bg-white/[0.06] dark:text-white/90">
                      <Palette className="h-[18px] w-[18px]" />
                    </span>

                    <span className="min-w-0 flex-1 text-[15px] font-medium text-[#0f172a] dark:text-white">
                      Header Style
                    </span>

                    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#475569] dark:text-white/75">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          headerStyle === "green"
                            ? "bg-[#16a34a]"
                            : headerStyle === "red"
                              ? "bg-[#dc2626]"
                              : "bg-neutral-400"
                        }`}
                      />
                      <span>{activeHeaderLabel}</span>
                    </span>

                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1f5f9] text-[#475569] dark:bg-white/[0.07] dark:text-white/75">
                      <ChevronDown className="h-4 w-4" />
                    </span>
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent
                  align="end"
                  sideOffset={6}
                  data-mfn-exact="true"
                  className="z-[70] min-w-[170px] rounded-xl border border-[#e2e8f0] bg-white p-1 text-[#0f172a] shadow-xl dark:border-white/10 dark:bg-[#1E1E1E] dark:text-white"
                >
                  {HEADER_STYLE_OPTIONS.map((opt) => {
                    const active = headerStyle === opt.value;
                    return (
                      <DropdownMenuItem
                        key={opt.value}
                        onClick={() => handleSelectHeaderStyle(opt.value, opt.label)}
                        className="flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13.5px] font-semibold focus:bg-[#f1f5f9] focus:text-[#0f172a] dark:focus:bg-white/10 dark:focus:text-white"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className={`h-3 w-3 rounded-full ${opt.dotClass}`} />
                          <span>{opt.label}</span>
                        </span>
                        {active && (
                          <Check className="h-4 w-4 text-[#12a644] dark:text-[#22c55e]" />
                        )}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>

              <MenuRow
                icon={Settings}
                label="Settings"
                onClick={() => {
                  handleCloseChange(false);
                  onOpenSettings?.();
                }}
              />
            </div>

            {/* Group 2: Rate us, Feedback */}
            <div className="divide-y divide-[#e2e8f0] border-t-[6px] border-[#f1f5f9] dark:divide-[#121212] dark:border-[#0A0A0A]">
              <MenuRow
                icon={Star}
                label="Rate us"
                onClick={() => setSubPanel("rate")}
              />
              <MenuRow
                icon={MessageSquare}
                label="Feedback"
                onClick={() => setSubPanel("feedback")}
              />
            </div>

            {/* Group 3: About us, Contact us, Privacy/Policy */}
            <div className="divide-y divide-[#e2e8f0] border-t-[6px] border-[#f1f5f9] dark:divide-[#121212] dark:border-[#0A0A0A]">
              <MenuRow
                icon={Info}
                label="About us"
                onClick={() => setSubPanel("about")}
              />
              <MenuRow
                icon={Mail}
                label="Contact us"
                onClick={() => setSubPanel("contact")}
              />
              <MenuRow
                icon={Shield}
                label="Privacy/Policy"
                onClick={() => setSubPanel("privacy")}
              />
            </div>

            {/* Install App Action (when supported) */}
            <div className="mt-auto px-4 py-4">
              <PWAInstallButton compact />
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
