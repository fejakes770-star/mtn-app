import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const LS_ANALYST_KEY = "mfn_offline_analyst_predictions_v1";

export const PREDICTION_LEAGUES = [
  { id: "EPL", label: "EPL" },
  { id: "La Liga", label: "La Liga" },
  { id: "Serie A", label: "Serie A" },
  { id: "Bundesliga", label: "Bundesliga" },
  { id: "Ligue 1", label: "Ligue 1" },
  { id: "Champions League", label: "Champions League" },
  { id: "Saudi Pro League", label: "Saudi Pro League" },
];

const FALLBACK_EPL_PREDICTIONS = [
  {
    id: "opta-epl-0",
    leagueId: "EPL",
    isToday: true,
    isTopPick: true,
    homeTeam: "Nott'm Forest",
    awayTeam: "Chelsea",
    homeShort: "Nott'm Forest",
    awayShort: "Chelsea",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/10203.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8455.png",
    homeWinPct: 39.9,
    drawPct: 26.6,
    awayWinPct: 33.5,
    pickSide: "home",
    pickTeam: "Nottingham Forest",
    topProbability: 39.9,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-1",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Leeds United",
    awayTeam: "Coventry City",
    homeShort: "Leeds United",
    awayShort: "Coventry City",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8463.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8669.png",
    homeWinPct: 56.8,
    drawPct: 22.4,
    awayWinPct: 20.8,
    pickSide: "home",
    pickTeam: "Leeds United",
    topProbability: 56.8,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-2",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Man United",
    awayTeam: "Brentford",
    homeShort: "Man United",
    awayShort: "Brentford",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/10260.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/9937.png",
    homeWinPct: 44.1,
    drawPct: 26.8,
    awayWinPct: 29.1,
    pickSide: "home",
    pickTeam: "Man United",
    topProbability: 44.1,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-3",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Ipswich Town",
    awayTeam: "Aston Villa",
    homeShort: "Ipswich Town",
    awayShort: "Aston Villa",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/9902.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/10252.png",
    homeWinPct: 32.6,
    drawPct: 25.5,
    awayWinPct: 41.9,
    pickSide: "away",
    pickTeam: "Aston Villa",
    topProbability: 41.9,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-4",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Everton",
    awayTeam: "Liverpool",
    homeShort: "Everton",
    awayShort: "Liverpool",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8668.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8650.png",
    homeWinPct: 32.0,
    drawPct: 25.3,
    awayWinPct: 42.7,
    pickSide: "away",
    pickTeam: "Liverpool",
    topProbability: 42.7,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-5",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Brighton",
    awayTeam: "Newcastle United",
    homeShort: "Brighton",
    awayShort: "Newcastle United",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/10204.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/10261.png",
    homeWinPct: 56.3,
    drawPct: 22.6,
    awayWinPct: 21.1,
    pickSide: "home",
    pickTeam: "Brighton",
    topProbability: 56.3,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-6",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Crystal Palace",
    awayTeam: "Hull City",
    homeShort: "Crystal Palace",
    awayShort: "Hull City",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/9826.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8667.png",
    homeWinPct: 42.3,
    drawPct: 26.7,
    awayWinPct: 31.0,
    pickSide: "home",
    pickTeam: "Crystal Palace",
    topProbability: 42.3,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-7",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Fulham",
    awayTeam: "Bournemouth",
    homeShort: "Fulham",
    awayShort: "Bournemouth",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/9879.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8678.png",
    homeWinPct: 33.4,
    drawPct: 25.6,
    awayWinPct: 41.0,
    pickSide: "away",
    pickTeam: "Bournemouth",
    topProbability: 41.0,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-8",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Sunderland",
    awayTeam: "Spurs",
    homeShort: "Sunderland",
    awayShort: "Spurs",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8472.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8586.png",
    homeWinPct: 34.8,
    drawPct: 25.9,
    awayWinPct: 39.3,
    pickSide: "away",
    pickTeam: "Spurs",
    topProbability: 39.3,
    source: "theanalyst.com",
  },
  {
    id: "opta-epl-9",
    leagueId: "EPL",
    isToday: false,
    isTopPick: false,
    homeTeam: "Arsenal",
    awayTeam: "Man City",
    homeShort: "Arsenal",
    awayShort: "Man City",
    homeLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/9825.png",
    awayLogo: "https://images.fotmob.com/image_resources/logo/teamlogo/8456.png",
    homeWinPct: 54.5,
    drawPct: 23.4,
    awayWinPct: 22.1,
    pickSide: "home",
    pickTeam: "Arsenal",
    topProbability: 54.5,
    source: "theanalyst.com",
  },
];

let memoryBundle = {
  updatedAt: new Date().toISOString(),
  source: "Opta Supercomputer (theanalyst.com)",
  sourceArticles: [],
  leagues: {
    EPL: FALLBACK_EPL_PREDICTIONS,
    "La Liga": [],
    "Serie A": [],
    Bundesliga: [],
    "Ligue 1": [],
    "Champions League": [],
    "Saudi Pro League": [],
  },
};

const listeners = new Set();
let initPromise = null;

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore
    }
  }
}

(function hydrateSync() {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LS_ANALYST_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.leagues && typeof parsed.leagues === "object") {
      memoryBundle = {
        ...memoryBundle,
        ...parsed,
        leagues: {
          ...memoryBundle.leagues,
          ...parsed.leagues,
        },
      };
      if (!memoryBundle.leagues.EPL || memoryBundle.leagues.EPL.length === 0) {
        memoryBundle.leagues.EPL = FALLBACK_EPL_PREDICTIONS;
      }
    }
  } catch {
    // ignore corrupt snapshot
  }
})();

function saveSnapshot() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LS_ANALYST_KEY, JSON.stringify(memoryBundle));
  } catch {
    // ignore quota
  }
}

export function getOfflineAnalystBundle() {
  return memoryBundle;
}

export function getOfflineLeaguePredictions(leagueId = "EPL") {
  return memoryBundle?.leagues?.[leagueId] || [];
}

export async function syncOfflineAnalystBundle() {
  if (typeof window === "undefined") return memoryBundle;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return memoryBundle;
  try {
    const res = await fetchWithTimeout("/api/analyst/offline-bundle", {}, 3000);
    if (!res.ok) return memoryBundle;
    const data = await res.json();
    if (data && data.leagues && typeof data.leagues === "object") {
      memoryBundle = {
        ...memoryBundle,
        ...data,
        leagues: {
          ...memoryBundle.leagues,
          ...data.leagues,
        },
      };
      if (!memoryBundle.leagues.EPL || memoryBundle.leagues.EPL.length === 0) {
        memoryBundle.leagues.EPL = FALLBACK_EPL_PREDICTIONS;
      }
      saveSnapshot();
      notifyListeners();
    }
  } catch {
    // keep cached/fallback snapshot silently
  }
  return memoryBundle;
}

export function initOfflineAnalystStore() {
  if (typeof window === "undefined") return Promise.resolve(memoryBundle);
  if (!initPromise) {
    initPromise = syncOfflineAnalystBundle();
  }
  return initPromise;
}

export function subscribeAnalystPredictions(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
