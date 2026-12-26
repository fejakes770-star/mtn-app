import { useAppearance } from "@/src/lib/appearance";
import { BRAND_ASSETS, SPLASH_META } from "@/src/components/football/brandAssets";

export default function AppLogo({ className = "h-[28px] w-auto shrink-0" }) {
  const { isLight, headerStyle } = useAppearance();
  const useLightVariant = isLight && headerStyle === "default";
  const variant = useLightVariant ? "light" : "dark";
  const meta = SPLASH_META[variant];
  const assets = BRAND_ASSETS[variant];

  return (
    <span
      className={`${className} relative inline-block select-none`}
      style={{ aspectRatio: `${meta.markW} / ${meta.markH}` }}
    >
      <span
        className="pointer-events-none absolute overflow-hidden rounded-full"
        style={{
          left: `${meta.ballLeftPct}%`,
          top: `${meta.ballTopPct}%`,
          width: `${meta.ballWidthPct}%`,
          height: `${meta.ballHeightPct}%`,
        }}
      >
        <img
          src={assets.ball}
          alt=""
          draggable={false}
          decoding="sync"
          loading="eager"
          className="animate-ball-spin h-full w-full object-contain will-change-transform"
        />
      </span>

      <img
        src={assets.frame}
        alt="My Football News"
        draggable={false}
        decoding="sync"
        loading="eager"
        className="pointer-events-none relative z-10 h-full w-full object-contain"
      />
    </span>
  );
}
