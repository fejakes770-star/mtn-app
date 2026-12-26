import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Info, Sparkles, Volume2, VolumeX, X } from "lucide-react";

const PROMPTS = [
  "create a 3D miniature horizontal cluster of landmark",
  "build a live football match predictor & tactical radar",
  "design an interactive penalty shootout arcade game",
];

function parseHostname(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "aistudio.google.com";
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return "aistudio.google.com";
  }
}

export default function VideoScreenCoverAd({ placement, onClose }) {
  const [muted, setMuted] = useState(true);
  const [promptIndex, setPromptIndex] = useState(0);
  const [charCount, setCharCount] = useState(28);
  const [infoOpen, setInfoOpen] = useState(false);

  const currentPrompt = PROMPTS[promptIndex % PROMPTS.length];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCharCount((prev) => {
        if (prev < currentPrompt.length + 6) return prev + 1;
        setPromptIndex((idx) => (idx + 1) % PROMPTS.length);
        return 6;
      });
    }, 65);
    return () => window.clearInterval(timer);
  }, [currentPrompt.length]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const title = placement?.brandTitle || "Create Apps & Games with Text";
  const ctaLabel = placement?.ctaLabel || "Learn More";
  const targetUrl = useMemo(() => {
    const raw = placement?.targetUrl || "https://aistudio.google.com";
    return /^https?:\/\//i.test(raw) ? raw : "https://aistudio.google.com";
  }, [placement?.targetUrl]);
  const domainLabel = useMemo(() => parseHostname(targetUrl), [targetUrl]);
  const progressPct = Math.min(
    100,
    Math.round((Math.min(charCount, currentPrompt.length) / currentPrompt.length) * 100)
  );

  return (
    <div
      data-preserve-dark="true"
      className="fixed inset-0 z-[95] flex flex-col justify-between overflow-hidden bg-[#262528] text-white"
      style={{
        backgroundImage:
          "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.04) 1px, transparent 1px)",
        backgroundSize: "34px 34px",
        backgroundPosition: "0 0, 17px 17px",
      }}
    >
      {/* Top Bar */}
      <div className="mx-auto flex w-full max-w-[480px] items-center justify-between px-4 pt-4">
        <button
          type="button"
          aria-label="Back from ad"
          onClick={onClose}
          className="flex h-10 w-10 touch-manipulation items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/10 active:scale-95"
        >
          <ChevronLeft className="h-7 w-7" />
        </button>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-black/35 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/75">
            {placement?.network || "AdMob"} · Video Ad
          </span>
          <button
            type="button"
            aria-label="Cancel video ad"
            title="Cancel ad (Esc)"
            onClick={onClose}
            className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full border border-white/30 bg-black/50 text-white transition-colors hover:bg-black/80 active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col justify-center px-6 py-4">
        <div>
          <h2 className="text-[31px] font-semibold leading-[1.14] tracking-tight text-white">
            {title}
          </h2>
          <p className="mt-1.5 text-[15px] text-white/60">{domainLabel}</p>

          <p className="mt-7 text-[18px] font-normal leading-snug text-white/90">
            Unlock your creativity and build custom websites, tools and games. No
            experience needed.
          </p>
        </div>

        {/* Interactive Video Ad Preview Frame */}
        <div className="relative mt-7 aspect-video w-full overflow-hidden rounded-sm border border-emerald-400/35 bg-[#050706] shadow-[0_0_32px_rgba(34,197,94,0.18)]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(34,197,94,0.16),transparent_55%),radial-gradient(circle_at_80%_90%,rgba(234,179,8,0.16),transparent_50%)]"
          />

          <button
            type="button"
            aria-label={muted ? "Unmute ad audio" : "Mute ad audio"}
            onClick={() => setMuted((prev) => !prev)}
            className="relative z-10 m-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <div className="relative z-10 mx-3 mt-1 rounded-xl border border-amber-300/35 bg-black/80 p-3.5 shadow-inner">
            <p className="truncate font-mono text-[13px] text-white/95">
              &rsaquo; {currentPrompt.slice(0, charCount)}
              <span className="animate-pulse text-emerald-400">|</span>
            </p>

            <div className="mt-5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300/85">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Generating interactive preview...</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[13px] font-medium text-white">
                <span>Build</span>
                <span className="text-[11px] text-white/75">⌘ ↵</span>
              </span>
            </div>
          </div>

          {/* Video Ad Progress Strip */}
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
            <div
              className="h-full bg-emerald-400 transition-all duration-100"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* CTA Button */}
        <div className="mt-9 flex justify-center">
          <a
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-w-[230px] items-center justify-center rounded-md bg-white px-8 py-3.5 text-[16px] font-medium text-[#222] shadow-md transition-opacity hover:opacity-95"
          >
            {ctaLabel}
          </a>
        </div>
      </div>

      {/* Bottom AdChoices Badge */}
      <div className="relative mx-auto flex w-full max-w-[480px] items-center justify-between px-3 pb-3">
        <button
          type="button"
          aria-label="Ad placement details"
          onClick={() => setInfoOpen((prev) => !prev)}
          className="flex h-6 w-6 items-center justify-center rounded-sm bg-white/85 text-[#0891b2] transition-opacity hover:opacity-90"
        >
          <Info className="h-4 w-4" />
        </button>

        {infoOpen && (
          <div className="absolute bottom-11 left-3 z-20 max-w-[290px] rounded-lg border border-white/15 bg-black/90 p-3 text-[11px] text-white/85 shadow-xl">
            <p className="font-semibold text-white">
              {placement?.name || "Video Cover Ad (Every 5 Videos)"}
            </p>
            <p className="mt-0.5 text-white/70">
              {placement?.network || "AdMob"} · {placement?.position || "Full Screen"} ·{" "}
              {placement?.format || "Video"}
            </p>
            {placement?.unitId && (
              <p className="mt-1 font-mono text-[10px] text-emerald-300">
                {placement.unitId}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
