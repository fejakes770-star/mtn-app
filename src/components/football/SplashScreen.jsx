import { useEffect, useRef, useState } from "react";
import { BRAND_ASSETS, SPLASH_META } from "@/src/components/football/brandAssets";
import { syncDocumentStatusBarColor, useAppearance } from "@/src/lib/appearance";

export default function SplashScreen({ onDone }) {
  const { isLight } = useAppearance();
  const [fadingOut, setFadingOut] = useState(false);
  const doneCalledRef = useRef(false);

  const variant = isLight ? "light" : "dark";
  const meta = SPLASH_META[variant];
  const assets = BRAND_ASSETS[variant];
  const bgHex = isLight ? "#FFFFFF" : "#000000";

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.__MFN_SPLASH_ACTIVE__ = true;
    }
    syncDocumentStatusBarColor(bgHex);
    return () => {
      if (typeof window !== "undefined") {
        window.__MFN_SPLASH_ACTIVE__ = false;
      }
      syncDocumentStatusBarColor();
    };
  }, [bgHex]);

  useEffect(() => {
    let cancelled = false;

    const finish = () => {
      if (cancelled || doneCalledRef.current) return;
      doneCalledRef.current = true;
      setFadingOut(true);
      window.setTimeout(() => {
        if (cancelled) return;
        if (typeof window !== "undefined") {
          window.__MFN_SPLASH_ACTIVE__ = false;
        }
        syncDocumentStatusBarColor();
        onDone?.();
      }, 200);
    };

    const timer = window.setTimeout(finish, 2350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onDone]);

  return (
    <div
      data-preserve-dark={!isLight ? "true" : undefined}
      style={{ backgroundColor: bgHex }}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-6 select-none ${
        fadingOut
          ? "pointer-events-none opacity-0 transition-opacity duration-200 ease-out"
          : "opacity-100"
      }`}
    >
      <div className="flex w-full max-w-[175px] flex-col items-center">
        <div
          className="animate-splash-logo-pop relative w-full"
          style={{ aspectRatio: `${meta.markW} / ${meta.markH}` }}
        >
          {/* Shining gold ball enters smoothly from the right, then rotates after meeting the M */}
          <div
            className="animate-splash-ball-in pointer-events-none absolute overflow-hidden rounded-full will-change-transform"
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
              className="animate-splash-gold-spin h-full w-full rounded-full object-contain will-change-transform"
            />
          </div>

          {/* Green M + blue swoosh enters smoothly from the left to form the logo */}
          <img
            src={assets.frame}
            alt="My Football News"
            draggable={false}
            decoding="sync"
            loading="eager"
            className="animate-splash-m-in pointer-events-none relative z-10 h-full w-full object-contain will-change-transform"
          />
        </div>

        {/* Wordmark writes in smoothly left-to-right */}
        <img
          src={assets.wordmark}
          alt="My Football News"
          draggable={false}
          decoding="sync"
          loading="eager"
          className="animate-splash-wordmark-write pointer-events-none mt-2 w-[82%] object-contain will-change-transform"
        />
      </div>
    </div>
  );
}
