import { useEffect, useRef, useState } from "react";
import {
  getMediaProxyUrl,
  isImageUrlLoaded,
  markImageUrlLoaded,
  optimizeImageUrl,
} from "@/src/data/mfnWebsiteApi";

export default function OptimizedNewsImage({
  src,
  alt = "",
  kind = "thumb",
  eager = false,
  highPriority = false,
  className = "",
  onPermanentError,
}) {
  const optimized = optimizeImageUrl(src, kind) || "";
  const thumbFallback = kind === "hero" ? optimizeImageUrl(src, "thumb") : "";
  const imgRef = useRef(null);

  const resolveInitialSrc = () => {
    if (
      thumbFallback &&
      thumbFallback !== optimized &&
      !isImageUrlLoaded(optimized) &&
      isImageUrlLoaded(thumbFallback)
    ) {
      return thumbFallback;
    }
    return optimized;
  };

  const [currentSrc, setCurrentSrc] = useState(resolveInitialSrc);
  const [loaded, setLoaded] = useState(() => Boolean(currentSrc && isImageUrlLoaded(currentSrc)));
  const [failed, setFailed] = useState(() => !optimized);
  const [retriedProxy, setRetriedProxy] = useState(false);

  useEffect(() => {
    const nextOptimized = optimizeImageUrl(src, kind) || "";
    setRetriedProxy(false);
    setFailed(!nextOptimized);

    if (!nextOptimized) {
      setCurrentSrc("");
      setLoaded(false);
      return;
    }

    if (
      kind === "hero" &&
      thumbFallback &&
      thumbFallback !== nextOptimized &&
      !isImageUrlLoaded(nextOptimized) &&
      isImageUrlLoaded(thumbFallback)
    ) {
      setCurrentSrc(thumbFallback);
      setLoaded(true);
      const hi = new window.Image();
      hi.decoding = "async";
      hi.referrerPolicy = "no-referrer";
      hi.onload = () => {
        markImageUrlLoaded(nextOptimized);
        setCurrentSrc(nextOptimized);
        setLoaded(true);
      };
      hi.src = nextOptimized;
      return;
    }

    setCurrentSrc(nextOptimized);
    setLoaded(isImageUrlLoaded(nextOptimized));
  }, [kind, src, thumbFallback]);

  useEffect(() => {
    // Handle browser-cached images that already finished decoding before onLoad attaches
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0 && currentSrc) {
      markImageUrlLoaded(currentSrc);
      setLoaded(true);
    }
  }, [currentSrc]);

  const handleLoad = () => {
    if (currentSrc) markImageUrlLoaded(currentSrc);
    setLoaded(true);
    setFailed(false);
  };

  const handleError = () => {
    if (!retriedProxy && src) {
      const proxy = getMediaProxyUrl(src);
      if (proxy && proxy !== currentSrc) {
        setRetriedProxy(true);
        setLoaded(false);
        setCurrentSrc(proxy);
        return;
      }
    }
    setFailed(true);
    setLoaded(false);
    if (
      typeof onPermanentError === "function" &&
      (typeof navigator === "undefined" || navigator.onLine !== false)
    ) {
      onPermanentError(src);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-gradient-to-br from-[#e2e8f0] via-[#f1f5f9] to-[#e2e8f0] dark:from-[#232323] dark:via-[#2c2c2c] dark:to-[#232323]">
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/10"
        />
      )}
      {failed ? (
        <div
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#0f172a] text-white/30"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6">
            <rect x="3" y="5" width="18" height="14" rx="2" />
            <circle cx="9" cy="10" r="1.5" />
            <path d="m21 15-4.5-4.5L7 20" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      ) : currentSrc ? (
        <img
          ref={imgRef}
          src={currentSrc}
          alt={alt}
          loading={eager || highPriority ? "eager" : "lazy"}
          decoding={highPriority ? "sync" : "async"}
          fetchPriority={highPriority ? "high" : undefined}
          referrerPolicy="no-referrer"
          onLoad={handleLoad}
          onError={handleError}
          className={`${className} transition-opacity duration-200 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      ) : null}
    </div>
  );
}
