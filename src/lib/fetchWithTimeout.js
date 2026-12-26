export const DEFAULT_FETCH_TIMEOUT_MS = 3000;

/**
 * Wraps browser fetch() with a strict timeout (default 3000ms) while preserving
 * any caller-provided AbortSignal.
 */
export async function fetchWithTimeout(
  input,
  init = {},
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
) {
  if (typeof AbortController === "undefined") {
    return fetch(input, init);
  }

  const controller = new AbortController();
  const externalSignal = init?.signal;

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      const onExternalAbort = () => controller.abort(externalSignal.reason);
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      const timer = setTimeout(() => {
        controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      try {
        return await fetch(input, { ...init, signal: controller.signal });
      } finally {
        clearTimeout(timer);
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  const timer = setTimeout(() => {
    controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Races any promise against a strict timeout so slow SDK/network calls fall back fast.
 */
export async function withTimeout(promise, timeoutMs = DEFAULT_FETCH_TIMEOUT_MS, fallbackValue = undefined) {
  let timer = null;
  try {
    return await Promise.race([
      promise,
      new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          if (fallbackValue !== undefined) {
            resolve(fallbackValue);
          } else {
            reject(new Error(`Operation timed out after ${timeoutMs}ms`));
          }
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
