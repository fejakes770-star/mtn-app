import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getCachedTranslation,
  getLanguageCode,
  isExactDictionaryHit,
  normalizeLanguageLabel,
  setCachedTranslation,
  SUPPORTED_LANGUAGES,
  translateTextInstant,
} from "@/src/data/translationCatalog";
import {
  loadUserSettings,
  saveUserSettings,
  subscribeUserActivity,
} from "@/src/data/userActivityStore";
import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

interface TranslationContextValue {
  language: string;
  langCode: string;
  setLanguage: (nextLang: string, uid?: string | null) => void;
  t: (text: string) => string;
}

const TranslationContext = createContext<TranslationContextValue>({
  language: "Ghana (EN)",
  langCode: "en",
  setLanguage: () => {},
  t: (text) => text,
});

export function useTranslation() {
  return useContext(TranslationContext);
}

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "SVG",
  "PATH",
  "CODE",
  "PRE",
  "TEXTAREA",
]);

function shouldSkipText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 2) return true;
  // Pure numbers, scores, clocks, percentages, formations, currencies
  if (/^[\d\s.,:%+\-–—/'°€$£@#()·|]+$/.test(trimmed)) return true;
  // URLs or emails
  if (/^https?:\/\//i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return true;
  }
  // Short uppercase club/match codes like ARS, RMA, MU, FT, HT, GD
  if (
    /^[A-Z0-9]{1,3}$/.test(trimmed) &&
    trimmed !== "ALL" &&
    trimmed !== "TOP" &&
    trimmed !== "RED"
  ) {
    return true;
  }
  return false;
}

function isElementSkipped(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.getAttribute("data-no-translate") === "true") return true;
    if (cur.getAttribute("contenteditable") === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

export function TranslationProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<string>(() =>
    normalizeLanguageLabel(loadUserSettings().language || "Ghana (EN)")
  );
  const langCode = useMemo<string>(() => getLanguageCode(language) || "en", [language]);

  const textOriginalsRef = useRef<WeakMap<Text, { original: string; lastApplied: string }>>(
    new WeakMap()
  );
  const placeholderOriginalsRef = useRef<
    WeakMap<Element, { original: string; lastApplied: string }>
  >(new WeakMap());
  const isApplyingRef = useRef(false);
  const pendingRemoteRef = useRef<Map<string, Set<Text>>>(new Map());
  const inFlightRef = useRef<Set<string>>(new Set());
  const remoteDisabledUntilRef = useRef<number>(0);
  const hasTranslatedRef = useRef<boolean>(false);

  useEffect(() => {
    return subscribeUserActivity(() => {
      const latest = normalizeLanguageLabel(loadUserSettings().language || "Ghana (EN)");
      setLanguageState((prev) => (prev === latest ? prev : latest));
    });
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = langCode;
    }
  }, [langCode]);

  const setLanguage = useCallback((nextLang: string, uid: string | null = null) => {
    const clean =
      SUPPORTED_LANGUAGES.find((l) => l.label === nextLang)?.label ||
      normalizeLanguageLabel(nextLang);
    saveUserSettings({ language: clean }, uid);
    setLanguageState(clean);
  }, []);

  const t = useCallback(
    (text: string) => translateTextInstant(text, langCode),
    [langCode]
  );

  // Silent optional background enrichment for dynamic UI labels and headlines when online
  const flushRemoteQueue = useCallback(async (targetCode: string) => {
    if (
      targetCode === "en" ||
      typeof window === "undefined" ||
      (typeof navigator !== "undefined" && navigator.onLine === false) ||
      Date.now() < remoteDisabledUntilRef.current
    ) {
      return;
    }

    const entries = Array.from(pendingRemoteRef.current.entries()).slice(0, 18);
    if (entries.length === 0) return;

    for (const [orig] of entries) {
      if (inFlightRef.current.has(`${targetCode}::${orig}`)) continue;
      inFlightRef.current.add(`${targetCode}::${orig}`);
      try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
          targetCode
        )}&dt=t&q=${encodeURIComponent(orig)}`;
        const res = await fetchWithTimeout(url, {}, 3000);
        if (res.status === 429 || res.status === 403) {
          remoteDisabledUntilRef.current = Date.now() + 5 * 60 * 1000;
          inFlightRef.current.delete(`${targetCode}::${orig}`);
          pendingRemoteRef.current.clear();
          break;
        }
        if (res.ok) {
          const json = await res.json();
          const translated = Array.isArray(json?.[0])
            ? json[0].map((seg: unknown[]) => String(seg?.[0] || "")).join("").trim()
            : "";
          if (translated && translated.toLowerCase() !== orig.toLowerCase()) {
            setCachedTranslation(targetCode, orig, translated);
            const nodes = pendingRemoteRef.current.get(orig);
            if (
              nodes &&
              getLanguageCode(loadUserSettings().language || "Ghana (EN)") === targetCode
            ) {
              isApplyingRef.current = true;
              try {
                nodes.forEach((node) => {
                  const meta = textOriginalsRef.current.get(node);
                  if (meta && meta.original.trim() === orig && node.isConnected) {
                    const nextVal = meta.original.replace(orig, translated);
                    if (node.nodeValue !== nextVal) {
                      node.nodeValue = nextVal;
                    }
                    meta.lastApplied = nextVal;
                  }
                });
              } finally {
                isApplyingRef.current = false;
              }
            }
          }
        }
      } catch {
        // Silent fallback: built-in glossary/pattern translation remains active
      } finally {
        pendingRemoteRef.current.delete(orig);
        inFlightRef.current.delete(`${targetCode}::${orig}`);
      }
    }
  }, []);

  // Instant DOM translation sweep across document.body (skipped completely in default English mode)
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (langCode === "en" && !hasTranslatedRef.current) {
      return;
    }
    if (langCode !== "en") {
      hasTranslatedRef.current = true;
    }
    const root = document.body;
    if (!root) return;

    pendingRemoteRef.current.clear();
    let flushTimer: ReturnType<typeof setTimeout> | null = null;

    const processTextNode = (node: Text) => {
      const parent = node.parentElement;
      if (!parent || isElementSkipped(parent)) return;

      const currentVal = node.nodeValue || "";
      if (shouldSkipText(currentVal)) return;

      let meta = textOriginalsRef.current.get(node);
      if (!meta || currentVal !== meta.lastApplied) {
        meta = { original: currentVal, lastApplied: currentVal };
        textOriginalsRef.current.set(node, meta);
      }

      const source = meta.original;
      const targetVal =
        langCode === "en" ? source : translateTextInstant(source, langCode);

      if (currentVal !== targetVal) {
        node.nodeValue = targetVal;
      }
      meta.lastApplied = targetVal;

      const trimmedSource = source.trim();
      if (
        langCode !== "en" &&
        trimmedSource.length >= 3 &&
        /[a-zA-Z]/.test(trimmedSource) &&
        !isExactDictionaryHit(trimmedSource, langCode) &&
        !getCachedTranslation(langCode, trimmedSource) &&
        Date.now() >= remoteDisabledUntilRef.current
      ) {
        let set = pendingRemoteRef.current.get(trimmedSource);
        if (!set) {
          set = new Set();
          pendingRemoteRef.current.set(trimmedSource, set);
        }
        set.add(node);
      }
    };

    const processPlaceholder = (el: Element) => {
      if (isElementSkipped(el)) return;
      const currentPh = el.getAttribute("placeholder");
      if (!currentPh || shouldSkipText(currentPh)) return;

      let meta = placeholderOriginalsRef.current.get(el);
      if (!meta || currentPh !== meta.lastApplied) {
        meta = { original: currentPh, lastApplied: currentPh };
        placeholderOriginalsRef.current.set(el, meta);
      }

      const targetPh =
        langCode === "en"
          ? meta.original
          : translateTextInstant(meta.original, langCode);

      if (currentPh !== targetPh) {
        el.setAttribute("placeholder", targetPh);
      }
      meta.lastApplied = targetPh;
    };

    const sweepSubtree = (target: Node) => {
      isApplyingRef.current = true;
      try {
        if (target.nodeType === Node.TEXT_NODE) {
          processTextNode(target as Text);
          return;
        }
        if (target.nodeType === Node.ELEMENT_NODE) {
          const el = target as Element;
          if (isElementSkipped(el)) return;
          if (el.hasAttribute("placeholder")) processPlaceholder(el);
          el.querySelectorAll("[placeholder]").forEach(processPlaceholder);
        }
        const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
        let next = walker.nextNode();
        while (next) {
          processTextNode(next as Text);
          next = walker.nextNode();
        }
      } finally {
        isApplyingRef.current = false;
      }
    };

    // Initial synchronous instant pass across the entire document body
    sweepSubtree(root);
    if (langCode === "en") {
      hasTranslatedRef.current = false;
      return;
    }

    if (pendingRemoteRef.current.size > 0) {
      flushTimer = setTimeout(() => {
        void flushRemoteQueue(langCode);
      }, 150);
    }

    const observer = new MutationObserver((mutations) => {
      if (isApplyingRef.current) return;
      for (const m of mutations) {
        if (m.type === "characterData") {
          sweepSubtree(m.target);
        } else if (m.type === "childList") {
          m.addedNodes.forEach((added) => sweepSubtree(added));
        } else if (m.type === "attributes" && m.target instanceof Element) {
          isApplyingRef.current = true;
          try {
            processPlaceholder(m.target);
          } finally {
            isApplyingRef.current = false;
          }
        }
      }
      if (pendingRemoteRef.current.size > 0) {
        if (flushTimer) clearTimeout(flushTimer);
        flushTimer = setTimeout(() => {
          void flushRemoteQueue(langCode);
        }, 180);
      }
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["placeholder"],
    });

    return () => {
      observer.disconnect();
      if (flushTimer) clearTimeout(flushTimer);
    };
  }, [langCode, flushRemoteQueue]);

  const value = useMemo(
    () => ({ language, langCode, setLanguage, t }),
    [language, langCode, setLanguage, t]
  );

  return (
    <TranslationContext.Provider value={value}>
      {children}
    </TranslationContext.Provider>
  );
}
