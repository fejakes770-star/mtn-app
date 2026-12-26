import { BRAND_ASSETS } from "@/src/components/football/brandAssets";
import { useAppearance } from "@/src/lib/appearance";

export default function AppBallLoader({
  size = "default",
  label = "Loading....",
  fullscreen = false,
  className = "",
}) {
  const { isLight } = useAppearance();
  const isFeed = size === "feed";
  const isMatch = size === "match";
  const ballPx = isFeed || fullscreen ? 46 : isMatch ? 30 : 44;
  const displayLabel = label === undefined ? "Loading...." : label;
  const ballSrc = isLight ? BRAND_ASSETS.light.ball : BRAND_ASSETS.dark.ball;

  const wrapperClass = fullscreen
    ? "fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f1f5f9] px-4 dark:bg-[#121212]"
    : isFeed
      ? "flex min-h-[55vh] w-full flex-col items-center justify-center px-4"
      : isMatch
        ? "flex w-full flex-col items-center justify-center py-2.5"
        : "flex w-full flex-col items-center justify-center py-6";

  return (
    <div
      data-mfn-exact="true"
      className={`${wrapperClass} ${className}`}
      role="status"
      aria-live="polite"
    >
      <img
        src={ballSrc}
        alt=""
        width={ballPx}
        height={ballPx}
        draggable={false}
        decoding="sync"
        loading="eager"
        style={{ width: ballPx, height: ballPx }}
        className="animate-mfn-ball-loader block shrink-0 rounded-full object-contain drop-shadow-[0_2px_6px_rgba(234,179,8,0.35)] will-change-transform"
        aria-hidden="true"
      />
      {displayLabel && (
        <span className="mt-[10px] text-[12px] font-semibold tracking-tight text-slate-600 dark:text-neutral-300">
          {displayLabel}
        </span>
      )}
    </div>
  );
}
