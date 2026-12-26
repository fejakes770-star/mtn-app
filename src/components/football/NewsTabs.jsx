import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { INITIAL_WEBSITE_CATEGORIES } from "@/src/data/mfnWebsiteApi";

export default function NewsTabs({
  active,
  onChange,
  categories = INITIAL_WEBSITE_CATEGORIES,
  tabSequence = [],
  dragProgress = 0,
  isDragging = false,
}) {
  const topTabs = useMemo(() => {
    const source =
      Array.isArray(categories) && categories.length > 0
        ? categories
        : INITIAL_WEBSITE_CATEGORIES;
    return [...source]
      .filter((c) => c && c.active !== false && String(c.label || c.name || "").trim())
      .map((c, idx) => ({
        ...c,
        label: String(c.label || c.name).trim(),
        order: Number.isFinite(Number(c.order)) ? Number(c.order) : idx,
      }))
      .sort((a, b) => a.order - b.order);
  }, [categories]);

  const tabRefs = useRef({});
  const railRef = useRef(null);
  const [indicatorStyle, setIndicatorStyle] = useState(null);

  useEffect(() => {
    const target = tabRefs.current[active];
    target?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
  }, [active]);

  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    const currentEl = tabRefs.current[active];
    if (!currentEl) return;

    let left = currentEl.offsetLeft;
    let width = currentEl.offsetWidth;

    if (dragProgress !== 0 && tabSequence.length > 0) {
      const idx = tabSequence.indexOf(active);
      const nextIdx = dragProgress > 0 ? idx + 1 : idx - 1;
      if (idx !== -1 && nextIdx >= 0 && nextIdx < tabSequence.length) {
        const nextEl = tabRefs.current[tabSequence[nextIdx]];
        if (nextEl) {
          const factor = Math.min(1, Math.abs(dragProgress));
          left = left + (nextEl.offsetLeft - left) * factor;
          width = width + (nextEl.offsetWidth - width) * factor;
        }
      }
    }

    setIndicatorStyle({ left, width });
  }, [active, dragProgress, tabSequence, topTabs]);

  return (
    <nav
      data-mfn-exact="true"
      className="sticky top-[calc(52px+env(safe-area-inset-top))] z-30 w-full border-b border-[#e2e8f0] bg-[#f8f9fa] dark:border-[#121212] dark:bg-[#1E1E1E]"
    >
      <div
        ref={railRef}
        className="no-scrollbar relative mx-auto flex max-w-[1280px] items-center gap-5 overflow-x-auto px-3 sm:gap-7 sm:px-6"
      >
        {topTabs.map((cat) => {
          const isSelected = active === cat.label;
          return (
            <button
              key={cat.categoryId || cat.id || cat.slug || cat.label}
              ref={(el) => {
                tabRefs.current[cat.label] = el;
              }}
              type="button"
              onClick={() => onChange(cat.label)}
              className={`mfn-tap-btn relative shrink-0 whitespace-nowrap py-2.5 text-[14px] font-bold transition-colors md:text-[14.5px] ${
                isSelected
                  ? "text-emerald-700 dark:text-[#00e676]"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {cat.label}
              {!indicatorStyle && isSelected && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-emerald-700 dark:bg-[#00e676]" />
              )}
            </button>
          );
        })}

        {indicatorStyle && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-emerald-700 dark:bg-[#00e676]"
            style={{
              width: `${indicatorStyle.width}px`,
              transform: `translate3d(${indicatorStyle.left}px, 0, 0)`,
              transition: isDragging
                ? "none"
                : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), width 220ms cubic-bezier(0.22, 1, 0.36, 1)",
              willChange: "transform, width",
            }}
          />
        )}
      </div>
    </nav>
  );
}
