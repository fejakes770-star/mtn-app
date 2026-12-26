import fs from "fs";
import path from "path";

export interface ManagedLeagueConfig {
  id: string;
  label: string;
  livescoreCountry: string;
  livescoreSlug: string;
  fotmobId: number;
  uclSlots: number;
  uelSlots: number;
  relegationFrom: number;
  analystSlug: string;
  showInStats: boolean;
  showInPredictions: boolean;
  active: boolean;
  order: number;
  isDefault?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const DEFAULT_MANAGED_LEAGUES: ManagedLeagueConfig[] = [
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

export interface FotmobLeagueSuggestion {
  fotmobId: number;
  name: string;
  country: string;
}

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const LEAGUES_DB_FILE = path.join(CACHE_DIR, "managed-leagues.json");
const LOOKUP_TIMEOUT_MS = 3000;

const FOTMOB_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
};

function sanitizeSlug(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

class LeaguesManager {
  private leagues: ManagedLeagueConfig[] = DEFAULT_MANAGED_LEAGUES.map((l) => ({ ...l }));
  private updatedAt = new Date().toISOString();

  constructor() {
    this.loadDatabase();
  }

  private loadDatabase() {
    try {
      if (!fs.existsSync(LEAGUES_DB_FILE)) {
        this.saveDatabase();
        return;
      }
      const raw = fs.readFileSync(LEAGUES_DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as {
        updatedAt?: string;
        leagues?: ManagedLeagueConfig[];
      };
      if (Array.isArray(parsed?.leagues) && parsed.leagues.length > 0) {
        this.leagues = parsed.leagues
          .filter((l) => l && l.id && l.label)
          .map((l, idx) => ({
            id: String(l.id).trim(),
            label: String(l.label).trim(),
            livescoreCountry: String(l.livescoreCountry || "").trim(),
            livescoreSlug: String(l.livescoreSlug || "").trim(),
            fotmobId: Number(l.fotmobId) || 0,
            uclSlots: Number(l.uclSlots ?? 4),
            uelSlots: Number(l.uelSlots ?? 5),
            relegationFrom: Number(l.relegationFrom ?? 18),
            analystSlug: String(l.analystSlug || "").trim(),
            showInStats: l.showInStats !== false,
            showInPredictions: l.showInPredictions !== false,
            active: l.active !== false,
            order: typeof l.order === "number" ? l.order : idx,
            isDefault: Boolean(l.isDefault),
            createdAt: l.createdAt,
            updatedAt: l.updatedAt,
          }))
          .sort((a, b) => a.order - b.order);
        if (parsed.updatedAt) this.updatedAt = parsed.updatedAt;
      }
    } catch {
      this.leagues = DEFAULT_MANAGED_LEAGUES.map((l) => ({ ...l }));
    }
  }

  private saveDatabase() {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      this.updatedAt = new Date().toISOString();
      fs.writeFileSync(
        LEAGUES_DB_FILE,
        JSON.stringify({ updatedAt: this.updatedAt, leagues: this.leagues }, null, 2),
        "utf8"
      );
    } catch {
      // ignore disk write errors
    }
  }

  public getAllLeagues(): ManagedLeagueConfig[] {
    return [...this.leagues].sort((a, b) => a.order - b.order);
  }

  public getStatsLeagues(): ManagedLeagueConfig[] {
    const active = this.leagues
      .filter((l) => l.active && l.showInStats)
      .sort((a, b) => a.order - b.order);
    return active.length > 0 ? active : DEFAULT_MANAGED_LEAGUES;
  }

  public getPredictionLeagues(): ManagedLeagueConfig[] {
    const active = this.leagues
      .filter((l) => l.active && l.showInPredictions)
      .sort((a, b) => a.order - b.order);
    return active.length > 0 ? active : DEFAULT_MANAGED_LEAGUES;
  }

  public getLeagueById(idOrLabel: string): ManagedLeagueConfig | undefined {
    const clean = String(idOrLabel || "").trim().toLowerCase();
    if (!clean) return undefined;
    return this.leagues.find(
      (l) => l.id.toLowerCase() === clean || l.label.toLowerCase() === clean
    );
  }

  public getUpdatedAt(): string {
    return this.updatedAt;
  }

  public async lookupFotmobLeagues(query: string): Promise<FotmobLeagueSuggestion[]> {
    const q = String(query || "").trim();
    if (!q) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
    try {
      const url = `https://www.fotmob.com/api/search/suggest?term=${encodeURIComponent(q)}`;
      const res = await fetch(url, { signal: controller.signal, headers: FOTMOB_HEADERS });
      if (!res.ok) return [];
      const data = (await res.json()) as Array<{
        leagueModel?: { id?: number; name?: string; ccode?: string };
        suggestions?: Array<{
          type?: string;
          id?: string | number;
          name?: string;
          country?: string;
        }>;
      }>;
      const results: FotmobLeagueSuggestion[] = [];
      const seen = new Set<number>();

      if (Array.isArray(data)) {
        for (const group of data) {
          if (group?.leagueModel?.id) {
            const id = Number(group.leagueModel.id);
            if (id > 0 && !seen.has(id)) {
              seen.add(id);
              results.push({
                fotmobId: id,
                name: String(group.leagueModel.name || q),
                country: String(group.leagueModel.ccode || ""),
              });
            }
          }
          if (Array.isArray(group?.suggestions)) {
            for (const s of group.suggestions) {
              if (s?.type === "league" && s.id) {
                const id = Number(s.id);
                if (id > 0 && !seen.has(id)) {
                  seen.add(id);
                  results.push({
                    fotmobId: id,
                    name: String(s.name || q),
                    country: String(s.country || ""),
                  });
                }
              }
            }
          }
        }
      }
      return results.slice(0, 8);
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  public async addLeague(
    input: Partial<ManagedLeagueConfig>
  ): Promise<{ ok: true; league: ManagedLeagueConfig } | { ok: false; error: string }> {
    const label = String(input.label || input.id || "").trim();
    if (!label) {
      return { ok: false, error: "League name is required" };
    }
    const id = String(input.id || label).trim();
    const existing = this.getLeagueById(id) || this.getLeagueById(label);
    if (existing) {
      return { ok: false, error: `League "${existing.label}" already exists` };
    }

    let fotmobId = Number(input.fotmobId) || 0;
    let resolvedCountry = String(input.livescoreCountry || "").trim();
    if (!fotmobId) {
      const suggestions = await this.lookupFotmobLeagues(label);
      if (suggestions.length > 0) {
        fotmobId = suggestions[0].fotmobId;
        if (!resolvedCountry && suggestions[0].country) {
          resolvedCountry = sanitizeSlug(suggestions[0].country);
        }
      }
    }

    const livescoreSlug = String(input.livescoreSlug || "").trim() || sanitizeSlug(label);
    const maxOrder = this.leagues.reduce((m, l) => Math.max(m, l.order), -1);
    const now = new Date().toISOString();

    const league: ManagedLeagueConfig = {
      id,
      label,
      livescoreCountry: resolvedCountry,
      livescoreSlug,
      fotmobId,
      uclSlots: Number.isFinite(Number(input.uclSlots)) ? Number(input.uclSlots) : 4,
      uelSlots: Number.isFinite(Number(input.uelSlots)) ? Number(input.uelSlots) : 5,
      relegationFrom: Number.isFinite(Number(input.relegationFrom))
        ? Number(input.relegationFrom)
        : 18,
      analystSlug: String(input.analystSlug || "").trim(),
      showInStats: input.showInStats !== false,
      showInPredictions: input.showInPredictions !== false,
      active: input.active !== false,
      order: typeof input.order === "number" ? input.order : maxOrder + 1,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    };

    this.leagues.push(league);
    this.saveDatabase();
    return { ok: true, league };
  }

  public async updateLeague(
    id: string,
    patch: Partial<ManagedLeagueConfig>
  ): Promise<{ ok: true; league: ManagedLeagueConfig } | { ok: false; error: string }> {
    const cleanId = decodeURIComponent(String(id || "")).trim().toLowerCase();
    const idx = this.leagues.findIndex((l) => l.id.toLowerCase() === cleanId);
    if (idx === -1) {
      return { ok: false, error: "League not found" };
    }

    const current = this.leagues[idx];
    const nextLabel = patch.label !== undefined ? String(patch.label).trim() : current.label;
    if (!nextLabel) {
      return { ok: false, error: "League label cannot be empty" };
    }

    let nextFotmobId =
      patch.fotmobId !== undefined ? Number(patch.fotmobId) || 0 : current.fotmobId;
    if (!nextFotmobId && patch.label && patch.label !== current.label) {
      const suggestions = await this.lookupFotmobLeagues(nextLabel);
      if (suggestions.length > 0) nextFotmobId = suggestions[0].fotmobId;
    }

    const updated: ManagedLeagueConfig = {
      ...current,
      label: nextLabel,
      livescoreCountry:
        patch.livescoreCountry !== undefined
          ? String(patch.livescoreCountry).trim()
          : current.livescoreCountry,
      livescoreSlug:
        patch.livescoreSlug !== undefined
          ? String(patch.livescoreSlug).trim()
          : current.livescoreSlug,
      fotmobId: nextFotmobId,
      uclSlots:
        patch.uclSlots !== undefined && Number.isFinite(Number(patch.uclSlots))
          ? Number(patch.uclSlots)
          : current.uclSlots,
      uelSlots:
        patch.uelSlots !== undefined && Number.isFinite(Number(patch.uelSlots))
          ? Number(patch.uelSlots)
          : current.uelSlots,
      relegationFrom:
        patch.relegationFrom !== undefined && Number.isFinite(Number(patch.relegationFrom))
          ? Number(patch.relegationFrom)
          : current.relegationFrom,
      analystSlug:
        patch.analystSlug !== undefined
          ? String(patch.analystSlug).trim()
          : current.analystSlug,
      showInStats:
        patch.showInStats !== undefined ? Boolean(patch.showInStats) : current.showInStats,
      showInPredictions:
        patch.showInPredictions !== undefined
          ? Boolean(patch.showInPredictions)
          : current.showInPredictions,
      active: patch.active !== undefined ? Boolean(patch.active) : current.active,
      order: typeof patch.order === "number" ? patch.order : current.order,
      updatedAt: new Date().toISOString(),
    };

    this.leagues[idx] = updated;
    this.leagues.sort((a, b) => a.order - b.order);
    this.saveDatabase();
    return { ok: true, league: updated };
  }

  public deleteLeague(id: string): boolean {
    const cleanId = decodeURIComponent(String(id || "")).trim().toLowerCase();
    const before = this.leagues.length;
    this.leagues = this.leagues.filter((l) => l.id.toLowerCase() !== cleanId);
    if (this.leagues.length === before) return false;
    this.saveDatabase();
    return true;
  }

  public resetToDefaults(): ManagedLeagueConfig[] {
    this.leagues = DEFAULT_MANAGED_LEAGUES.map((l) => ({ ...l }));
    this.saveDatabase();
    return this.getAllLeagues();
  }
}

export const leaguesManager = new LeaguesManager();
