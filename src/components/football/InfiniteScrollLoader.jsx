import { useEffect, useRef } from "react";
import AppBallLoader from "@/src/components/football/AppBallLoader";

export default function InfiniteScrollLoader({
  loading,
  onLoadMore,
  disabled = false,
  hasMore = true,
}) {
  const sentinelRef = useRef(null);
  const triggeredRef = useRef(false);
  const loadingRef = useRef(loading);
  const onLoadMoreRef = useRef(onLoadMore);
  const cooldownTimerRef = useRef(null);

  loadingRef.current = loading;
  onLoadMoreRef.current = onLoadMore;

  useEffect(() => {
    if (!loading) {
      triggeredRef.current = false;
    }
  }, [loading]);

  useEffect(() => {
    if (disabled || !hasMore) return;

    const trigger = () => {
      if (triggeredRef.current || loadingRef.current) return;
      triggeredRef.current = true;
      onLoadMoreRef.current?.();
      if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = setTimeout(() => {
        if (!loadingRef.current) {
          triggeredRef.current = false;
        }
      }, 220);
    };

    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          trigger();
        }
      },
      { rootMargin: "900px" }
    );

    observer.observe(node);

    let rafId = 0;
    const checkBottom = () => {
      rafId = 0;
      if (triggeredRef.current || loadingRef.current) return;
      const scrollBottom = window.innerHeight + window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight - scrollBottom <= 900) {
        trigger();
      }
    };

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(checkBottom);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
      observer.disconnect();
      window.removeEventListener("scroll", handleScroll);
    };
  }, [disabled, hasMore]);

  if (disabled) return null;

  if (!hasMore) {
    return (
      <div
        data-mfn-exact="true"
        className="border-b border-[#e2e8f0] bg-white px-4 py-5 text-center dark:border-[#121212] dark:bg-[#1E1E1E]"
      >
        <span className="font-mono text-[12px] font-medium text-[#64748b] dark:text-[#94a3b8]">
          You&apos;re all caught up
        </span>
      </div>
    );
  }

  return (
    <div
      ref={sentinelRef}
      data-mfn-exact="true"
      className={`flex items-center justify-center bg-white dark:bg-[#1E1E1E] ${
        loading
          ? "min-h-[56px] border-b border-[#e2e8f0] px-4 py-4 dark:border-[#121212]"
          : "h-4"
      }`}
    >
      {loading && <AppBallLoader size="match" label="Loading...." />}
    </div>
  );
}
