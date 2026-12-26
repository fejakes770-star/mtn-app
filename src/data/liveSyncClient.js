import { forceSyncOfflineMatches, formatLocalDateKey } from "@/src/data/offlineMatchStore";
import { refreshOfflineClubProfile } from "@/src/data/offlineClubStore";
import { refreshOfflineClubRoster } from "@/src/data/offlinePlayerStore";
import { forceSyncOfflineStats } from "@/src/data/offlineStatsStore";
import { syncManagedLeagues } from "@/src/data/offlineLeaguesStore";
import { syncOfflineAnalystBundle } from "@/src/data/offlineAnalystStore";

let eventSource = null;
let started = false;
let fallbackInterval = null;
let lastSseActivityAt = 0;
let sseConnected = false;
const liveSyncListeners = new Set();

function notifyLiveSyncListeners(payload) {
  for (const cb of liveSyncListeners) {
    try {
      cb(payload);
    } catch {
      // ignore subscriber error
    }
  }
}

async function handleLiveSyncPayload(payload) {
  if (!payload || typeof payload !== "object") return;
  lastSseActivityAt = Date.now();

  if (payload.type === "leagues_updated" || payload.type === "stats_page_updated") {
    await Promise.allSettled([
      syncManagedLeagues(),
      forceSyncOfflineStats(),
      syncOfflineAnalystBundle(),
    ]);
    notifyLiveSyncListeners(payload);
    return;
  }

  // 1. Immediately update Match Store (which drives MatchesPage, ClubProfile, Following, PlayerProfile)
  await forceSyncOfflineMatches(payload.changedDateKeys || []);

  // 2. If match goals/completion impacted club/player/league stats, refresh affected stores
  const clubIds = Array.isArray(payload.affectedClubIds) ? payload.affectedClubIds : [];
  const clubNames = Array.isArray(payload.affectedClubNames) ? payload.affectedClubNames : [];
  const count = Math.max(clubIds.length, clubNames.length);

  if (count > 0 || payload.statsChanged) {
    const tasks = [];
    if (payload.statsChanged) {
      tasks.push(forceSyncOfflineStats());
    }
    for (let i = 0; i < Math.min(count, 8); i++) {
      const cid = clubIds[i] || "";
      const cname = clubNames[i] || "";
      tasks.push(refreshOfflineClubProfile(cid, cname));
      if (payload.statsChanged) {
        tasks.push(refreshOfflineClubRoster(cid, cname));
      }
    }
    await Promise.allSettled(tasks);
  }

  notifyLiveSyncListeners(payload);
}

export function initLiveSyncClient() {
  if (typeof window === "undefined" || started) return;
  started = true;

  if (typeof window.EventSource !== "undefined") {
    try {
      eventSource = new window.EventSource("/api/live/events");
      eventSource.onopen = () => {
        sseConnected = true;
      };
      eventSource.addEventListener("live_sync", (evt) => {
        sseConnected = true;
        try {
          const payload = JSON.parse(evt.data);
          void handleLiveSyncPayload(payload);
        } catch {
          // ignore malformed event payload
        }
      });
      eventSource.onerror = () => {
        sseConnected = false;
      };
    } catch {
      sseConnected = false;
    }
  }

  // Fallback live check while visible: 15s if SSE disconnected, 45s safety check when SSE is connected
  if (!fallbackInterval) {
    fallbackInterval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const minGap = sseConnected ? 42_000 : 14_000;
      if (Date.now() - lastSseActivityAt < minGap) return;
      lastSseActivityAt = Date.now();
      const todayKey = formatLocalDateKey(new Date());
      void forceSyncOfflineMatches([todayKey]);
    }, 15_000);
  }
}

export function subscribeLiveSyncEvents(callback) {
  liveSyncListeners.add(callback);
  return () => liveSyncListeners.delete(callback);
}
