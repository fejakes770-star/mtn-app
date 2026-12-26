import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Enables native 1:1 finger-tracking horizontal swipe between tabs
 * via GPU translate3d offsets updated on requestAnimationFrame,
 * while preserving smooth vertical scrolling (`touch-action: pan-y`).
 */
export function useHorizontalTabSwipe(tabs, activeTab, onChangeTab, containerRef = null) {
  const touchRef = useRef(null);
  const rafRef = useRef(0);
  const settleTimerRef = useRef(0);
  const latestOffsetRef = useRef(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isSettling, setIsSettling] = useState(false);

  const scheduleOffset = useCallback((nextOffset) => {
    latestOffsetRef.current = nextOffset;
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      setDragOffset(latestOffsetRef.current);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const onTouchStart = useCallback(
    (event) => {
      if (event.touches.length !== 1) return;
      const target = event.target;
      if (target?.closest?.("input, textarea, select, [data-no-swipe='true']")) {
        touchRef.current = null;
        return;
      }
      const scroller = target?.closest?.(".no-scrollbar");
      if (scroller && scroller.scrollWidth > scroller.clientWidth + 4) {
        touchRef.current = null;
        return;
      }
      const touch = event.touches[0];
      const currentIdx = tabs.indexOf(activeTab);
      touchRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        currentIdx,
        locked: null, // "horizontal" | "vertical" | null
      };
    },
    [activeTab, tabs]
  );

  const onTouchMove = useCallback(
    (event) => {
      const state = touchRef.current;
      if (!state || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;

      if (!state.locked) {
        if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
          state.locked = "vertical";
          setIsDragging(false);
          scheduleOffset(0);
          return;
        }
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          state.locked = "horizontal";
          if (settleTimerRef.current) {
            window.clearTimeout(settleTimerRef.current);
            settleTimerRef.current = 0;
          }
          setIsSettling(false);
          setIsDragging(true);
        } else {
          return;
        }
      }

      if (state.locked === "horizontal") {
        const atFirstEdge = state.currentIdx <= 0 && dx > 0;
        const atLastEdge = state.currentIdx >= tabs.length - 1 && dx < 0;
        const width =
          containerRef?.current?.clientWidth ||
          (typeof window !== "undefined" ? Math.min(window.innerWidth, 480) : 390);
        const damped = atFirstEdge || atLastEdge ? dx * 0.25 : dx;
        const clamped = Math.max(-width, Math.min(width, damped));
        scheduleOffset(clamped);
      }
    },
    [containerRef, scheduleOffset, tabs.length]
  );

  const finishGesture = useCallback(
    (event) => {
      const state = touchRef.current;
      touchRef.current = null;
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }

      const wasHorizontal = state?.locked === "horizontal";
      setIsDragging(false);
      setDragOffset(0);

      if (wasHorizontal) {
        setIsSettling(true);
        if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = window.setTimeout(() => {
          settleTimerRef.current = 0;
          setIsSettling(false);
        }, 290);
      }

      if (!wasHorizontal) return;
      if (!event.changedTouches || event.changedTouches.length !== 1) return;

      const touch = event.changedTouches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;
      const elapsed = Date.now() - state.startTime;

      const width =
        containerRef?.current?.clientWidth ||
        (typeof window !== "undefined" ? Math.min(window.innerWidth, 480) : 390);
      const distanceThreshold = Math.max(52, width * 0.18);
      const isFastFlick =
        elapsed < 260 && Math.abs(dx) >= 28 && Math.abs(dx) > Math.abs(dy) * 1.2;
      const isFullSwipe =
        Math.abs(dx) >= distanceThreshold && Math.abs(dx) > Math.abs(dy) * 1.15;

      if (!isFastFlick && !isFullSwipe) return;

      const currentIdx = state.currentIdx;
      if (currentIdx === -1) return;

      if (dx < 0 && currentIdx < tabs.length - 1) {
        onChangeTab(tabs[currentIdx + 1]);
      } else if (dx > 0 && currentIdx > 0) {
        onChangeTab(tabs[currentIdx - 1]);
      }
    },
    [containerRef, onChangeTab, tabs]
  );

  const width =
    containerRef?.current?.clientWidth ||
    (typeof window !== "undefined" ? Math.min(window.innerWidth, 480) : 390);

  return {
    dragOffset,
    isDragging,
    isSettling,
    dragProgress: width > 0 ? -dragOffset / width : 0,
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: finishGesture,
      onTouchCancel: finishGesture,
    },
  };
}
