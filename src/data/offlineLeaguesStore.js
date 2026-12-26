import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const LS_MANAGED_LEAGUES_KEY = "mfn_managed_leagues_v1";

export const DEFAULT_MANAGED_LEAGUES = [
  {
    id: "EPL",
    label: "EPL",
    livescoreCountry: "england",
    livescoreSlug: "premier-league",
    fotmobId: 47,
    uclSlots: 4,
    uelSlots: 5,
    relegationFrom: 18,
    analystSlug: "premier-league-match-predictions",
    showInStats: true,
    showInPredictions: true,
    active: true,
    order: 0,
    isDefault: true,
  },
  {
    id: "La Liga",
    label: "La Liga",
    livescoreCountry: "spain",
    livescoreSlug: "laliga",
    fotmobId: 87,
    uclSlots: 4,
    uelSlots: 5,
    relegationFrom: 18,
    analystSlug: "la-liga-predictions",
    showInStats: true,
    showInPredictions: true,
    active: true,
    order: 1,
    isDefault: true,
  },
  {
    id: "Serie A",
    label: "Serie A",
    livescoreCountry: "italy",
    livescoreSlug: "serie-a",
    fotmobId: 55,
    uclSlots: 4,
    uelSlots: 5,
    relegationFrom: 18,
    analystSlug: "serie-a-predictions",
    showInStats: true,
    showInPredictions: true,
    active: true,
    order: 2,
    isDefault: true,
  },
  {
    id: "Bundesliga",
    label: "Bundesliga",
    livescoreCountry: "germany",
    livescoreSlug: "bundesliga",
    fotmobId: 54,
    uclSlots: 4,
    uelSlots: 5,
    relegationFrom: 16,
    analystSlug: "bundesliga-predictions",
    showInStats: true,
    showInPredictions: true,
    active: true,
    order: 3,
    isDefault: true,
  },
  {
    id: "Ligue 1",
    label: "Ligue 1",
    livescoreCountry: "france",
    livescoreSlug: "ligue-1",
    fotmobId: 53,
    uclSlots: 3,
    uelSlots: 5,
    relegationFrom: 16,
    analystSlug: "ligue-1-predictions",
    showInStats: true,
    showInPredictions: true,
    active: true,
    order: 4,
    isDefault: true,
  },
  {
    id: "Champions League",
    label: "Champions League",
    livescoreCountry: "champions-league",
    livescoreSlug: "league-stage",
    fotmobId: 42,
    uclSlots: 8,
    uelSlots: 24,
    relegationFrom: 25,
    analystSlug: "uefa-champions-league-match-predictions-2026-27",
    showInStats: true,
    showInPredictions: true,
    active: true,
    order: 5,
    isDefault: true,
  },
  {
    id: "Saudi Pro League",
    label: "Saudi Pro League",
    livescoreCountry: "saudi-arabia",
    livescoreSlug: "pro-league",
    fotmobId: 536,
    uclSlots: 3,
    uelSlots: 0,
    relegationFrom: 16,
    analystSlug: "",
    showInStats: true,
    showInPredictions: true,
    active: true,
    order: 6,
    isDefault: true,
  },
];

let cachedLeagues = DEFAULT_MANAGED_LEAGUES.map((l) => ({ ...l }));
const listeners = new Set();
let initPromise = null;

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb(cachedLeagues);
    } catch {
      // ignore subscriber errors
    }
  }
}

(function hydrateSync() {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(LS_MANAGED_LEAGUES_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      cachedLeagues = parsed.filter((l) => l && l.id && l.label);
    }
  } catch {
    // ignore corrupt snapshot
  }
})();

export function setManagedLeaguesLocal(leaguesList) {
  if (!Array.isArray(leaguesList) || leaguesList.length === 0) return;
  cachedLeagues = leaguesList
    .filter((l) => l && l.id && l.label)
    .map((l, idx) => ({
      ...l,
      order: typeof l.order === "number" ? l.order : idx,
      showInStats: l.showInStats !== false,
      showInPredictions: l.showInPredictions !== false,
      active: l.active !== false,
    }))
    .sort((a, b) => a.order - b.order);

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LS_MANAGED_LEAGUES_KEY, JSON.stringify(cachedLeagues));
    } catch {
      // ignore quota
    }
  }
  notifyListeners();
}

export function getAllManagedLeagues() {
  return cachedLeagues;
}

export function getStatsLeagues() {
  const list = cachedLeagues
    .filter((l) => l.active !== false && l.showInStats !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return list.length > 0 ? list : DEFAULT_MANAGED_LEAGUES;
}

export function getPredictionLeagues() {
  const list = cachedLeagues
    .filter((l) => l.active !== false && l.showInPredictions !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return list.length > 0 ? list : DEFAULT_MANAGED_LEAGUES;
}

export async function syncManagedLeagues() {
  if (typeof window === "undefined") return cachedLeagues;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return cachedLeagues;
  try {
    const res = await fetchWithTimeout("/api/leagues", {}, 3000);
    if (!res.ok) return cachedLeagues;
    const data = await res.json();
    if (Array.isArray(data?.leagues) && data.leagues.length > 0) {
      setManagedLeaguesLocal(data.leagues);
    }
  } catch {
    // keep cached/fallback snapshot silently
  }
  return cachedLeagues;
}

export function initManagedLeaguesStore() {
  if (typeof window === "undefined") return Promise.resolve(cachedLeagues);
  if (!initPromise) {
    initPromise = syncManagedLeagues();
  }
  return initPromise;
}

export function subscribeManagedLeagues(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
