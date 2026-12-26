import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Type } from "@google/genai";
import { generateCuratedJson, isAllGeminiModelsBlocked } from "./geminiAgentHelper.ts";
import { footballClubAgent } from "./clubAgent.ts";

import { clubStaffAgent } from "./staffAgent.ts";

export type PlayerLeagueId =
  | "EPL"
  | "La Liga"
  | "Serie A"
  | "Bundesliga"
  | "Ligue 1"
  | "Saudi Pro League"
  | "MLS"
  | "Süper Lig"
  | "Brasileirão"
  | "Liga Portugal"
  | "Eredivisie"
  | "Championship"
  | "Liga MX"
  | "Argentine Primera"
  | "Scottish Premiership"
  | "World";

export interface PlayerRecentMatch {
  id?: string;
  opponent: string;
  score: string;
  rating: number | null;
  minutesPlayed?: number;
  date?: string;
  competition?: string;
  isHome?: boolean;
}

export interface MemberSeasonStat {
  season: string;
  appearances: number;
  goals: number;
  assists: number;
  saves?: number;
  cleanSheets?: number;
  rating?: number | null;
  teamName?: string;
}

export interface MemberCareerEntry {
  season: string;
  team: string;
  role?: string;
  matches?: number;
  wins?: number;
  draws?: number;
  losses?: number;
  appearances?: number;
  goals?: number;
  assists?: number;
}

export interface FootballPlayer {
  id: string;
  externalId: string;
  name: string;
  shortName: string;
  clubId: string;
  clubName: string;
  clubColor: string;
  league: PlayerLeagueId;
  position: string;
  positionGroup?: "Coach" | "Staff" | "Attacker" | "Midfielder" | "Defender" | "Goalkeeper";
  memberType?: "player" | "coach" | "staff";
  staffRole?: string;
  isManager: boolean;
  shirtNumber: string;
  nationality: string;
  countryCode?: string;
  age?: number | null;
  height?: number | null;
  weight?: number | null;
  dateOfBirth?: string;
  preferredFoot?: string;
  contractEnd?: string;
  injured?: boolean;
  injuryText?: string;
  rating?: number | null;
  appearances?: number | null;
  goals?: number;
  assists?: number;
  saves?: number | null;
  cleanSheets?: number | null;
  yellowCards?: number;
  redCards?: number;
  bioSummary?: string;
  seasonStats?: Record<string, MemberSeasonStat>;
  careerHistory?: MemberCareerEntry[];
  coachStats?: {
    matches: number;
    wins: number;
    draws: number;
    losses: number;
    winPercentage?: number;
    pointsPerGame?: number;
  };
  recentMatches?: PlayerRecentMatch[];
  squadSyncedAt?: string;
  profileSyncedAt?: string;
  photoUrl: string;
  marketValue: number;
  isHot: boolean;
  isLocal: boolean;
  hotRank: number;
  previousClub?: string;
  transferredAt?: string;
  updatedAt: string;
}

interface PlayerDatabaseSchema {
  version: number;
  lastUpdatedAt: string;
  nextUpdateAt: string;
  aiCuratedAt: string | null;
  totalClubs: number;
  players: Record<string, FootballPlayer>;
}

interface LeagueSourceConfig {
  league: PlayerLeagueId;
  fotmobLeagueId: number;
  phase: 1 | 2;
}

// Phase 1: Core flagship global leagues (EPL, La Liga, Serie A, Bundesliga, Ligue 1, Saudi Pro League, MLS, Süper Lig)
// Phase 2: Rest of the world's popular leagues (Brasileirão, Liga Portugal, Eredivisie, Championship, Liga MX, Argentine Primera, Scottish Premiership)
const LEAGUE_SOURCES: LeagueSourceConfig[] = [
  { league: "EPL", fotmobLeagueId: 47, phase: 1 },
  { league: "La Liga", fotmobLeagueId: 87, phase: 1 },
  { league: "Serie A", fotmobLeagueId: 55, phase: 1 },
  { league: "Bundesliga", fotmobLeagueId: 54, phase: 1 },
  { league: "Ligue 1", fotmobLeagueId: 53, phase: 1 },
  { league: "Saudi Pro League", fotmobLeagueId: 536, phase: 1 },
  { league: "MLS", fotmobLeagueId: 130, phase: 1 },
  { league: "Süper Lig", fotmobLeagueId: 71, phase: 1 },
  { league: "Brasileirão", fotmobLeagueId: 268, phase: 2 },
  { league: "Liga Portugal", fotmobLeagueId: 61, phase: 2 },
  { league: "Eredivisie", fotmobLeagueId: 57, phase: 2 },
  { league: "Championship", fotmobLeagueId: 48, phase: 2 },
  { league: "Liga MX", fotmobLeagueId: 230, phase: 2 },
  { league: "Argentine Primera", fotmobLeagueId: 112, phase: 2 },
  { league: "Scottish Premiership", fotmobLeagueId: 64, phase: 2 },
];

const DB_VERSION = 7;
const DB_DIR = path.resolve(process.cwd(), ".cache");
const DB_FILE = path.join(DB_DIR, "players-db.json");
const PHOTO_CACHE_DIR = path.join(DB_DIR, "member-photos");
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const PHOTO_MISSING_TTL_MS = 15 * 60 * 1000;
const SQUAD_ENRICH_TTL_MS = 6 * 60 * 60 * 1000;
const SCHEDULER_CHECK_MS = 6 * 60 * 60 * 1000; // Check every 6 hours if 7 days have elapsed
const FETCH_TIMEOUT_MS = 3000;

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
};

const WIKI_PHOTO_UA =
  "MyFootballNewsBot/1.0 (https://myfootballnews.app; contact@myfootballnews.app)";

interface ClubIdentity {
  clubId: string;
  displayName: string;
  color: string;
  aliases: string[];
}

// Official club default primary colors and canonical app club IDs worldwide
const CLUB_IDENTITIES: ClubIdentity[] = [
  // EPL
  { clubId: "epl-man-utd", displayName: "Man Utd", color: "#DA291C", aliases: ["manchester united", "man united", "man utd"] },
  { clubId: "epl-man-city", displayName: "Man City", color: "#6CABDD", aliases: ["manchester city", "man city"] },
  { clubId: "epl-liverpool", displayName: "Liverpool", color: "#C8102E", aliases: ["liverpool"] },
  { clubId: "epl-arsenal", displayName: "Arsenal", color: "#EF0107", aliases: ["arsenal"] },
  { clubId: "epl-chelsea", displayName: "Chelsea", color: "#034694", aliases: ["chelsea"] },
  { clubId: "epl-tottenham", displayName: "Tottenham", color: "#132257", aliases: ["tottenham", "tottenham hotspur", "spurs"] },
  { clubId: "epl-newcastle", displayName: "Newcastle", color: "#241F20", aliases: ["newcastle", "newcastle united"] },
  { clubId: "epl-aston-villa", displayName: "Aston Villa", color: "#670E36", aliases: ["aston villa"] },
  { clubId: "epl-west-ham", displayName: "West Ham", color: "#7A263A", aliases: ["west ham", "west ham united"] },
  { clubId: "epl-brighton", displayName: "Brighton", color: "#0057B8", aliases: ["brighton", "brighton & hove albion", "brighton and hove albion"] },
  { clubId: "epl-fulham", displayName: "Fulham", color: "#333333", aliases: ["fulham"] },
  { clubId: "epl-everton", displayName: "Everton", color: "#003399", aliases: ["everton"] },
  { clubId: "epl-leicester", displayName: "Leicester", color: "#003090", aliases: ["leicester", "leicester city"] },
  { clubId: "epl-nottm-forest", displayName: "Nottm Forest", color: "#DD0000", aliases: ["nottingham forest", "nottm forest"] },
  { clubId: "epl-brentford", displayName: "Brentford", color: "#E30613", aliases: ["brentford"] },
  { clubId: "epl-bournemouth", displayName: "Bournemouth", color: "#DA291C", aliases: ["bournemouth", "afc bournemouth"] },
  { clubId: "epl-crystal-palace", displayName: "Crystal Palace", color: "#1B458F", aliases: ["crystal palace"] },
  { clubId: "epl-southampton", displayName: "Southampton", color: "#D71920", aliases: ["southampton"] },
  { clubId: "epl-wolves", displayName: "Wolves", color: "#FDB913", aliases: ["wolves", "wolverhampton", "wolverhampton wanderers"] },
  { clubId: "epl-ipswich-town", displayName: "Ipswich Town", color: "#0033A0", aliases: ["ipswich", "ipswich town"] },
  { clubId: "epl-leeds", displayName: "Leeds United", color: "#1D428A", aliases: ["leeds", "leeds united"] },
  { clubId: "epl-burnley", displayName: "Burnley", color: "#6C1D45", aliases: ["burnley"] },
  { clubId: "epl-sunderland", displayName: "Sunderland", color: "#EB172B", aliases: ["sunderland"] },

  // La Liga
  { clubId: "laliga-real-madrid", displayName: "Real Madrid", color: "#085098", aliases: ["real madrid"] },
  { clubId: "laliga-fc-barcelona", displayName: "FC Barcelona", color: "#A50044", aliases: ["barcelona", "fc barcelona"] },
  { clubId: "laliga-atletico-madrid", displayName: "Atlético Madrid", color: "#CB3524", aliases: ["atletico madrid", "atlético madrid", "club atletico de madrid"] },
  { clubId: "laliga-athletic-club", displayName: "Athletic Club", color: "#EE2523", aliases: ["athletic club", "athletic bilbao"] },
  { clubId: "laliga-real-sociedad", displayName: "Real Sociedad", color: "#0067B1", aliases: ["real sociedad"] },
  { clubId: "laliga-villarreal-cf", displayName: "Villarreal CF", color: "#FFE114", aliases: ["villarreal", "villarreal cf"] },
  { clubId: "laliga-real-betis", displayName: "Real Betis", color: "#00954C", aliases: ["real betis"] },
  { clubId: "laliga-sevilla-fc", displayName: "Sevilla FC", color: "#D40028", aliases: ["sevilla", "sevilla fc"] },
  { clubId: "laliga-valencia-cf", displayName: "Valencia CF", color: "#EE7600", aliases: ["valencia", "valencia cf"] },
  { clubId: "laliga-ca-osasuna", displayName: "CA Osasuna", color: "#C8102E", aliases: ["osasuna", "ca osasuna"] },
  { clubId: "laliga-celta-vigo", displayName: "Celta Vigo", color: "#8AC3EE", aliases: ["celta vigo", "celta de vigo", "rc celta"] },
  { clubId: "laliga-deportivo-alaves", displayName: "Deportivo Alavés", color: "#0057B8", aliases: ["alaves", "alavés", "deportivo alaves", "deportivo alavés"] },
  { clubId: "laliga-elche-cf", displayName: "Elche CF", color: "#009A44", aliases: ["elche", "elche cf"] },
  { clubId: "laliga-getafe-cf", displayName: "Getafe CF", color: "#005999", aliases: ["getafe", "getafe cf"] },
  { clubId: "laliga-levante-ud", displayName: "Levante UD", color: "#004C97", aliases: ["levante", "levante ud"] },
  { clubId: "laliga-rayo-vallecano", displayName: "Rayo Vallecano", color: "#E53027", aliases: ["rayo vallecano"] },
  { clubId: "laliga-rcd-espanyol", displayName: "RCD Espanyol", color: "#007FC8", aliases: ["espanyol", "rcd espanyol"] },
  { clubId: "laliga-girona", displayName: "Girona", color: "#CD2534", aliases: ["girona", "girona fc"] },
  { clubId: "laliga-mallorca", displayName: "Mallorca", color: "#E20613", aliases: ["mallorca", "rcd mallorca"] },

  // Serie A
  { clubId: "seriea-inter-milan", displayName: "Inter Milan", color: "#010E80", aliases: ["inter", "inter milan", "internazionale"] },
  { clubId: "seriea-ac-milan", displayName: "AC Milan", color: "#FB090B", aliases: ["milan", "ac milan"] },
  { clubId: "seriea-juventus", displayName: "Juventus", color: "#262626", aliases: ["juventus"] },
  { clubId: "seriea-napoli", displayName: "Napoli", color: "#008FD7", aliases: ["napoli", "ssc napoli"] },
  { clubId: "seriea-atalanta", displayName: "Atalanta", color: "#1E71B8", aliases: ["atalanta"] },
  { clubId: "seriea-roma", displayName: "Roma", color: "#8E1F2F", aliases: ["roma", "as roma"] },
  { clubId: "seriea-lazio", displayName: "Lazio", color: "#87D8F7", aliases: ["lazio", "ss lazio"] },
  { clubId: "seriea-fiorentina", displayName: "Fiorentina", color: "#482E92", aliases: ["fiorentina", "acf fiorentina"] },
  { clubId: "seriea-bologna", displayName: "Bologna", color: "#1A2F48", aliases: ["bologna"] },
  { clubId: "seriea-torino", displayName: "Torino", color: "#8A1E03", aliases: ["torino"] },
  { clubId: "seriea-udinese", displayName: "Udinese", color: "#2D2D2D", aliases: ["udinese"] },
  { clubId: "seriea-genoa", displayName: "Genoa", color: "#AD1919", aliases: ["genoa"] },
  { clubId: "seriea-cagliari", displayName: "Cagliari", color: "#002350", aliases: ["cagliari"] },
  { clubId: "seriea-como", displayName: "Como", color: "#0066B2", aliases: ["como", "como 1907"] },
  { clubId: "seriea-lecce", displayName: "Lecce", color: "#D40028", aliases: ["lecce", "us lecce"] },
  { clubId: "seriea-parma", displayName: "Parma", color: "#F7C600", aliases: ["parma", "parma calcio"] },
  { clubId: "seriea-sassuolo", displayName: "Sassuolo", color: "#00A752", aliases: ["sassuolo"] },
  { clubId: "seriea-pisa", displayName: "Pisa", color: "#004A99", aliases: ["pisa", "pisa sc"] },
  { clubId: "seriea-monza", displayName: "Monza", color: "#E3001B", aliases: ["monza", "ac monza"] },
  { clubId: "seriea-venezia", displayName: "Venezia", color: "#FF6600", aliases: ["venezia"] },

  // Bundesliga
  { clubId: "bl-bayern-munich", displayName: "Bayern Munich", color: "#DC052D", aliases: ["bayern munich", "bayern münchen", "fc bayern", "fc bayern münchen"] },
  { clubId: "bl-borussia-dortmund", displayName: "Borussia Dortmund", color: "#FDE100", aliases: ["borussia dortmund", "dortmund", "bvb"] },
  { clubId: "bl-rb-leipzig", displayName: "RB Leipzig", color: "#DD0741", aliases: ["rb leipzig", "leipzig"] },
  { clubId: "bl-bayer-leverkusen", displayName: "Bayer Leverkusen", color: "#E32221", aliases: ["bayer leverkusen", "leverkusen", "bayer 04 leverkusen"] },
  { clubId: "bl-eintracht-frankfurt", displayName: "Eintracht Frankfurt", color: "#E1000F", aliases: ["eintracht frankfurt", "frankfurt"] },
  { clubId: "bl-borussia-monchengladbach", displayName: "Borussia Mönchengladbach", color: "#008E46", aliases: ["borussia mönchengladbach", "borussia monchengladbach", "gladbach"] },
  { clubId: "bl-vfb-stuttgart", displayName: "VfB Stuttgart", color: "#E32219", aliases: ["vfb stuttgart", "stuttgart"] },
  { clubId: "bl-sc-freiburg", displayName: "SC Freiburg", color: "#C8102E", aliases: ["sc freiburg", "freiburg"] },
  { clubId: "bl-tsg-hoffenheim", displayName: "TSG Hoffenheim", color: "#1961B5", aliases: ["tsg hoffenheim", "hoffenheim"] },
  { clubId: "bl-fc-heidenheim", displayName: "1. FC Heidenheim", color: "#E30613", aliases: ["heidenheim", "1. fc heidenheim", "fc heidenheim"] },
  { clubId: "bl-fc-union-berlin", displayName: "1. FC Union Berlin", color: "#D4011D", aliases: ["union berlin", "1. fc union berlin", "fc union berlin"] },
  { clubId: "bl-werder-bremen", displayName: "Werder Bremen", color: "#1D9053", aliases: ["werder bremen", "bremen"] },
  { clubId: "bl-fc-koln", displayName: "1. FC Köln", color: "#ED1C24", aliases: ["1. fc köln", "fc köln", "fc koln", "köln", "cologne"] },
  { clubId: "bl-fsv-mainz-05", displayName: "FSV Mainz 05", color: "#C3141E", aliases: ["mainz", "mainz 05", "fsv mainz 05", "1. fsv mainz 05"] },
  { clubId: "bl-fc-augsburg", displayName: "FC Augsburg", color: "#BA3733", aliases: ["augsburg", "fc augsburg"] },
  { clubId: "bl-vfl-wolfsburg", displayName: "VfL Wolfsburg", color: "#65B32E", aliases: ["wolfsburg", "vfl wolfsburg"] },
  { clubId: "bl-sv-darmstadt-98", displayName: "SV Darmstadt 98", color: "#004E9E", aliases: ["darmstadt", "sv darmstadt 98"] },
  { clubId: "bl-fc-st-pauli", displayName: "FC St. Pauli", color: "#624A34", aliases: ["st. pauli", "fc st. pauli", "st pauli"] },

  // Ligue 1
  { clubId: "l1-psg", displayName: "Paris Saint-Germain", color: "#004170", aliases: ["paris saint-germain", "psg", "paris sg"] },
  { clubId: "l1-marseille", displayName: "Marseille", color: "#2FAEE0", aliases: ["marseille", "olympique de marseille", "om"] },
  { clubId: "l1-monaco", displayName: "Monaco", color: "#E51B22", aliases: ["monaco", "as monaco"] },
  { clubId: "l1-lyon", displayName: "Lyon", color: "#123482", aliases: ["lyon", "olympique lyonnais", "ol"] },
  { clubId: "l1-lille", displayName: "Lille", color: "#E01E13", aliases: ["lille", "losc lille", "losc"] },
  { clubId: "l1-nice", displayName: "Nice", color: "#CC0000", aliases: ["nice", "ogc nice"] },
  { clubId: "l1-rennes", displayName: "Rennes", color: "#C8102E", aliases: ["rennes", "stade rennais"] },
  { clubId: "l1-lens", displayName: "Lens", color: "#EC1C24", aliases: ["lens", "rc lens"] },
  { clubId: "l1-angers", displayName: "Angers", color: "#222222", aliases: ["angers", "angers sco"] },
  { clubId: "l1-toulouse", displayName: "Toulouse", color: "#582C83", aliases: ["toulouse", "toulouse fc"] },
  { clubId: "l1-brest", displayName: "Brest", color: "#E2001A", aliases: ["brest", "stade brestois", "stade brestois 29"] },
  { clubId: "l1-montpellier", displayName: "Montpellier", color: "#FF6600", aliases: ["montpellier", "montpellier hsc"] },
  { clubId: "l1-strasbourg", displayName: "Strasbourg", color: "#009FE3", aliases: ["strasbourg", "rc strasbourg", "rc strasbourg alsace"] },
  { clubId: "l1-metz", displayName: "Metz", color: "#7B1D2C", aliases: ["metz", "fc metz"] },
  { clubId: "l1-le-havre", displayName: "Le Havre", color: "#002B5C", aliases: ["le havre", "le havre ac"] },

  // Saudi Pro League
  { clubId: "spl-al-nassr", displayName: "Al Nassr", color: "#F7C600", aliases: ["al nassr", "al nassr fc", "al-nassr"] },
  { clubId: "spl-al-hilal", displayName: "Al Hilal", color: "#004C97", aliases: ["al hilal", "al-hilal", "al hilal sfc"] },
  { clubId: "spl-al-ittihad", displayName: "Al Ittihad", color: "#E5B80B", aliases: ["al ittihad", "al-ittihad"] },
  { clubId: "spl-al-ahli", displayName: "Al Ahli", color: "#007A3D", aliases: ["al ahli", "al-ahli", "al ahli saudi"] },
  { clubId: "spl-al-qadsiah", displayName: "Al Qadsiah", color: "#E31B23", aliases: ["al qadsiah", "al-qadsiah"] },
  { clubId: "spl-al-shabab", displayName: "Al Shabab", color: "#222222", aliases: ["al shabab", "al-shabab"] },
  { clubId: "spl-al-ettifaq", displayName: "Al-Ettifaq", color: "#008751", aliases: ["al-ettifaq", "al ettifaq"] },
  { clubId: "spl-neom-sc", displayName: "Neom SC", color: "#0EA5E9", aliases: ["neom sc", "neom"] },
  { clubId: "spl-al-diriyah", displayName: "Al Diriyah", color: "#8B5A2B", aliases: ["al diriyah", "al-diriyah"] },
  { clubId: "spl-al-khaleej", displayName: "Al Khaleej", color: "#FACC15", aliases: ["al khaleej", "al-khaleej"] },
  { clubId: "spl-al-kholood", displayName: "Al Kholood", color: "#D91A2A", aliases: ["al kholood", "al-kholood"] },
  { clubId: "spl-al-riyadh", displayName: "Al Riyadh", color: "#C8102E", aliases: ["al riyadh", "al-riyadh"] },
  { clubId: "spl-al-fayha", displayName: "Al-Fayha", color: "#F97316", aliases: ["al-fayha", "al fayha"] },
  { clubId: "spl-al-hazem", displayName: "Al Hazem", color: "#0047AB", aliases: ["al hazem", "al-hazem"] },
  { clubId: "spl-al-faisaly", displayName: "Al-Faisaly", color: "#7F1D1D", aliases: ["al-faisaly", "al faisaly"] },
  { clubId: "spl-al-fateh", displayName: "Al Fateh", color: "#15803D", aliases: ["al fateh", "al fateh fc", "al-fateh"] },
  { clubId: "spl-al-taawoun", displayName: "Al-Taawoun", color: "#EAB308", aliases: ["al-taawoun", "al taawoun"] },
  { clubId: "spl-abha", displayName: "Abha", color: "#DC2626", aliases: ["abha", "abha club"] },

  // Global Flagship Clubs (MLS, Turkey, Portugal, Netherlands, Brazil, Argentina, Scotland)
  { clubId: "mls-inter-miami", displayName: "Inter Miami", color: "#F7B5CD", aliases: ["inter miami", "inter miami cf"] },
  { clubId: "mls-lafc", displayName: "LAFC", color: "#C39E6D", aliases: ["lafc", "los angeles fc"] },
  { clubId: "mls-la-galaxy", displayName: "LA Galaxy", color: "#00245D", aliases: ["la galaxy", "los angeles galaxy"] },
  { clubId: "tr-galatasaray", displayName: "Galatasaray", color: "#A90432", aliases: ["galatasaray"] },
  { clubId: "tr-fenerbahce", displayName: "Fenerbahçe", color: "#002D72", aliases: ["fenerbahce", "fenerbahçe"] },
  { clubId: "tr-besiktas", displayName: "Beşiktaş", color: "#262626", aliases: ["besiktas", "beşiktaş"] },
  { clubId: "pt-sporting", displayName: "Sporting CP", color: "#008057", aliases: ["sporting cp", "sporting"] },
  { clubId: "pt-benfica", displayName: "Benfica", color: "#E83030", aliases: ["benfica", "sl benfica"] },
  { clubId: "pt-porto", displayName: "FC Porto", color: "#00428C", aliases: ["fc porto", "porto"] },
  { clubId: "nl-ajax", displayName: "Ajax", color: "#D2122E", aliases: ["ajax"] },
  { clubId: "nl-psv", displayName: "PSV", color: "#ED1C24", aliases: ["psv", "psv eindhoven"] },
  { clubId: "nl-feyenoord", displayName: "Feyenoord", color: "#E30613", aliases: ["feyenoord"] },
  { clubId: "br-santos", displayName: "Santos", color: "#D4AF37", aliases: ["santos", "santos fc"] },
  { clubId: "br-flamengo", displayName: "Flamengo", color: "#C8102E", aliases: ["flamengo"] },
  { clubId: "br-palmeiras", displayName: "Palmeiras", color: "#006437", aliases: ["palmeiras"] },
  { clubId: "br-corinthians", displayName: "Corinthians", color: "#262626", aliases: ["corinthians"] },
  { clubId: "ar-boca-juniors", displayName: "Boca Juniors", color: "#003594", aliases: ["boca juniors"] },
  { clubId: "ar-river-plate", displayName: "River Plate", color: "#DA291C", aliases: ["river plate"] },
  { clubId: "sco-celtic", displayName: "Celtic", color: "#018749", aliases: ["celtic"] },
  { clubId: "sco-rangers", displayName: "Rangers", color: "#1B458F", aliases: ["rangers"] },
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(value: string): string {
  return normalizeText(value).replace(/\s+/g, "-");
}

function sanitizeHexColor(raw: unknown, fallback = "#1D4ED8"): string {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    if (trimmed.toLowerCase() === "#ffffff" || trimmed.toLowerCase() === "#f5f5f5") {
      return "#D4AF37";
    }
    return trimmed.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return sanitizeHexColor(`#${trimmed}`, fallback);
  }
  return fallback;
}

function resolveClubIdentity(
  rawTeamName: string,
  league: PlayerLeagueId,
  liveHexColor?: string
): { clubId: string; clubName: string; clubColor: string } {
  const norm = normalizeText(rawTeamName);

  const prefixMap: Record<PlayerLeagueId, string> = {
    EPL: "epl",
    "La Liga": "laliga",
    "Serie A": "seriea",
    Bundesliga: "bl",
    "Ligue 1": "l1",
    "Saudi Pro League": "spl",
    MLS: "mls",
    "Süper Lig": "tr",
    Brasileirão: "br",
    "Liga Portugal": "pt",
    Eredivisie: "nl",
    Championship: "ch",
    "Liga MX": "mx",
    "Argentine Primera": "ar",
    "Scottish Premiership": "sco",
    World: "world",
  };
  const expectedPrefix = prefixMap[league] || "world";

  // Pass 1: Exact normalized alias match (prefers same league if ambiguous)
  for (const identity of CLUB_IDENTITIES) {
    if (
      (league === "World" || identity.clubId.startsWith(`${expectedPrefix}-`)) &&
      identity.aliases.some((alias) => normalizeText(alias) === norm)
    ) {
      return {
        clubId: identity.clubId,
        clubName: identity.displayName,
        clubColor: identity.color,
      };
    }
  }
  for (const identity of CLUB_IDENTITIES) {
    if (identity.aliases.some((alias) => normalizeText(alias) === norm)) {
      return {
        clubId: identity.clubId,
        clubName: identity.displayName,
        clubColor: identity.color,
      };
    }
  }

  // Pass 2: Same-league substring match only (prevents 'Inter Miami' matching 'Inter Milan' or 'Sporting KC' matching 'Sporting CP')
  for (const identity of CLUB_IDENTITIES) {
    if (league !== "World" && !identity.clubId.startsWith(`${expectedPrefix}-`)) {
      continue;
    }
    if (
      identity.aliases.some((alias) => {
        const a = normalizeText(alias);
        return a.length >= 6 && (norm.includes(a) || a.includes(norm));
      })
    ) {
      return {
        clubId: identity.clubId,
        clubName: identity.displayName,
        clubColor: identity.color,
      };
    }
  }

  return {
    clubId: `${expectedPrefix}-${slugify(rawTeamName)}`,
    clubName: rawTeamName.trim(),
    clubColor: sanitizeHexColor(liveHexColor, "#1D4ED8"),
  };
}

function makeShortName(fullName: string): string {
  const cleaned = fullName.trim();
  if (cleaned.length <= 18) return cleaned;
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    const firstLast = `${parts[0]} ${parts[parts.length - 1]}`;
    if (firstLast.length <= 18) return firstLast;
    const last = parts[parts.length - 1];
    if (last.length >= 4) return last;
  }
  return cleaned;
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: BROWSER_HEADERS,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function matchesPlayerPriorityName(normFullName: string, target: string): boolean {
  if (normFullName === target) return true;
  if (target.includes(" ")) {
    return normFullName.includes(target);
  }
  const tokens = normFullName.split(" ");
  return tokens.includes(target);
}

// Worldwide Hot Superstars (including Ronaldo, Messi, Osimhen, Mbappé, Haaland, Yamal, Salah, Neymar, Benzema, etc.)
const HOT_PRIORITY_NAMES = [
  "cristiano ronaldo",
  "lionel messi",
  "kylian mbappe",
  "victor osimhen",
  "erling haaland",
  "lamine yamal",
  "mohamed salah",
  "vinicius junior",
  "jude bellingham",
  "rodri",
  "cole palmer",
  "bukayo saka",
  "neymar",
  "harry kane",
  "florian wirtz",
  "jamal musiala",
  "julian alvarez",
  "karim benzema",
  "sadio mane",
  "lautaro martinez",
  "pedri",
  "robert lewandowski",
  "raphinha",
  "ousmane dembele",
  "bruno fernandes",
  "alexander isak",
  "viktor gyokeres",
  "phil foden",
  "declan rice",
  "virgil van dijk",
  "riyad mahrez",
  "luis suarez",
  "heung min son",
  "son heung min",
];

const LOCAL_PRIORITY_NAMES = [
  "victor osimhen",
  "mohamed salah",
  "antoine semenyo",
  "mohammed kudus",
  "ernest nuamah",
  "ademola lookman",
  "achraf hakimi",
  "omar marmoush",
  "bryan mbeumo",
  "nicolas jackson",
  "sadio mane",
  "alex iwobi",
  "victor boniface",
  "serhou guirassy",
  "carlos baleba",
  "yoane wissa",
  "calvin bassey",
  "pape matar sarr",
  "inaki williams",
  "riyad mahrez",
];

const FAMOUS_MANAGERS = [
  "pep guardiola",
  "mikel arteta",
  "arne slot",
  "carlo ancelotti",
  "hansi flick",
  "diego simeone",
  "xabi alonso",
  "luis enrique",
  "vincent kompany",
  "simone inzaghi",
  "antonio conte",
  "jose mourinho",
  "unai emery",
  "ruben amorim",
  "enzo maresca",
  "eddie howe",
  "thomas tuchel",
  "jurgen klopp",
  "jorge jesus",
  "stefano pioli",
  "roberto de zerbi",
  "gian piero gasperini",
  "massimiliano allegri",
  "andoni iraola",
  "oliver glasner",
  "thomas frank",
  "marco silva",
  "nuno espirito santo",
  "david moyes",
  "javier mascherano",
];

class FootballPlayerAgent {
  private players: Map<string, FootballPlayer> = new Map();
  private lastUpdatedAt = 0;
  private aiCuratedAt: string | null = null;
  private totalClubs = 0;
  private phase1Promise: Promise<void> | null = null;
  private phase2Running = false;
  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private appointedTimer: ReturnType<typeof setTimeout> | null = null;
  private lastAiError: string | null = null;
  private liveClubSyncCooldown = new Map<string, number>();
  private clubRosterSyncedAt = new Map<string, number>();
  private clubEnrichInFlight = new Map<string, Promise<void>>();
  private photoDataCache = new Map<string, { dataUrl: string | null; checkedAt: number }>();
  private photoFetchInFlight = new Map<string, Promise<string | null>>();
  private prewarmRunning = false;

  constructor() {
    this.loadDatabase();
  }

  private cleanStrayStaffName(name: string): string {
    const trimmed = String(name || "").trim();
    if (!trimmed) return "";
    // Strip unmatched trailing parenthesis left over from older scrapes (e.g. "Eduardo Saverin )")
    const openCount = (trimmed.match(/\(/g) || []).length;
    const closeCount = (trimmed.match(/\)/g) || []).length;
    if (closeCount > openCount) {
      return trimmed.replace(/\s*\)+$/, "").trim();
    }
    return trimmed;
  }

  private loadDatabase() {
    try {
      if (!fs.existsSync(DB_FILE)) return;
      const raw = fs.readFileSync(DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as PlayerDatabaseSchema;
      const clubLatestSync = new Map<string, number>();
      if (parsed.players && typeof parsed.players === "object") {
        for (const [id, player] of Object.entries(parsed.players)) {
          if (player && player.name && player.clubId) {
            if (player.memberType === "staff" || player.memberType === "coach") {
              const cleaned = this.cleanStrayStaffName(player.name);
              if (cleaned && cleaned !== player.name) {
                player.name = cleaned;
                player.shortName = makeShortName(cleaned);
              }
            }
            this.players.set(id, player);
            if (player.squadSyncedAt) {
              const ts = Date.parse(player.squadSyncedAt);
              if (!Number.isNaN(ts)) {
                const prev = clubLatestSync.get(player.clubId) || 0;
                if (ts > prev) clubLatestSync.set(player.clubId, ts);
              }
            }
          }
        }
      }
      for (const [cid, ts] of clubLatestSync.entries()) {
        if (Date.now() - ts < SQUAD_ENRICH_TTL_MS) {
          this.clubRosterSyncedAt.set(cid, ts);
        }
      }
      // If schema version upgraded (e.g. v5 -> v6), keep old players loaded for 0ms boot
      // while leaving lastUpdatedAt = 0 so the agent immediately enriches all records in background
      if (parsed.version === DB_VERSION && parsed.lastUpdatedAt) {
        const ts = Date.parse(parsed.lastUpdatedAt);
        if (!Number.isNaN(ts)) this.lastUpdatedAt = ts;
      }
      this.aiCuratedAt = parsed.aiCuratedAt || null;
      this.totalClubs = parsed.totalClubs || 0;
    } catch {
      // Ignore corrupt cache and rebuild
    }
  }

  private saveDatabase() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      const playersObj: Record<string, FootballPlayer> = {};
      for (const [id, player] of this.players.entries()) {
        playersObj[id] = player;
      }
      const nowTs = this.lastUpdatedAt || Date.now();
      const payload: PlayerDatabaseSchema = {
        version: DB_VERSION,
        lastUpdatedAt: new Date(nowTs).toISOString(),
        nextUpdateAt: new Date(nowTs + SEVEN_DAYS_MS).toISOString(),
        aiCuratedAt: this.aiCuratedAt,
        totalClubs: this.totalClubs,
        players: playersObj,
      };
      fs.writeFileSync(DB_FILE, JSON.stringify(payload), "utf8");
    } catch (err) {
      console.error("[FootballPlayerAgent] Failed to save player database:", err);
    }
  }

  private isDatabaseStale(): boolean {
    if (this.players.size < 500) return true;
    return Date.now() - this.lastUpdatedAt >= SEVEN_DAYS_MS;
  }

  private scheduleNextAppointedUpdate() {
    if (this.appointedTimer) {
      clearTimeout(this.appointedTimer);
      this.appointedTimer = null;
    }
    const baseTs = this.lastUpdatedAt || Date.now();
    const delay = Math.max(60_000, baseTs + SEVEN_DAYS_MS - Date.now());
    // Node setTimeout max is ~24.8 days; 7 days (~604,800,000 ms) fits safely within 32-bit int
    const safeDelay = Math.min(delay, 2_000_000_000);
    this.appointedTimer = setTimeout(() => {
      if (this.isDatabaseStale() && !this.phase1Promise) {
        this.phase1Promise = this.runFullLeagueSync(false).finally(() => {
          this.phase1Promise = null;
          this.scheduleNextAppointedUpdate();
        });
      } else {
        this.scheduleNextAppointedUpdate();
      }
    }, safeDelay);
  }

  public start(): void {
    const clubsNeedSeed = footballClubAgent.getOfflineClubBundle().totalStoredClubs < 20;
    // Run immediately on boot if database is empty, clubs DB is unseeded, or 7-day cycle has expired
    if ((this.isDatabaseStale() || clubsNeedSeed) && !this.phase1Promise) {
      this.phase1Promise = this.runFullLeagueSync(false).finally(() => {
        this.phase1Promise = null;
        this.scheduleNextAppointedUpdate();
        void this.startClubRosterPrewarm();
      });
    } else {
      this.scheduleNextAppointedUpdate();
      setTimeout(() => {
        void this.startClubRosterPrewarm();
      }, 2500);
    }

    // Autonomous 7-day refresh check scheduler
    if (!this.schedulerTimer) {
      this.schedulerTimer = setInterval(() => {
        if (this.isDatabaseStale() && !this.phase1Promise) {
          this.phase1Promise = this.runFullLeagueSync(false).finally(() => {
            this.phase1Promise = null;
            this.scheduleNextAppointedUpdate();
            void this.startClubRosterPrewarm();
          });
        }
      }, SCHEDULER_CHECK_MS);
    }
  }

  private async startClubRosterPrewarm(): Promise<void> {
    if (this.prewarmRunning || this.players.size === 0) return;
    this.prewarmRunning = true;
    try {
      const clubNamesById = new Map<string, string>();
      const syncedClubIds = new Set<string>();
      for (const p of this.players.values()) {
        if (!p.clubId) continue;
        if (!clubNamesById.has(p.clubId) && p.clubName) {
          clubNamesById.set(p.clubId, p.clubName);
        }
        if (p.squadSyncedAt) {
          const ts = Date.parse(p.squadSyncedAt);
          if (!Number.isNaN(ts) && Date.now() - ts < SQUAD_ENRICH_TTL_MS) {
            syncedClubIds.add(p.clubId);
          }
        }
      }

      // Prioritize all flagship CLUB_IDENTITIES clubs first so follow/club profile rosters are 100% enriched
      const queue: Array<{ clubId: string; clubName: string }> = [];
      const seen = new Set<string>();
      for (const identity of CLUB_IDENTITIES) {
        if (seen.has(identity.clubId) || syncedClubIds.has(identity.clubId)) continue;
        if (!clubNamesById.has(identity.clubId)) continue;
        seen.add(identity.clubId);
        queue.push({ clubId: identity.clubId, clubName: identity.displayName });
      }

      if (queue.length === 0) return;

      let idx = 0;
      while (idx < queue.length) {
        const batch = queue.slice(idx, idx + 2);
        idx += 2;
        await Promise.all(
          batch.map((c) => this.enrichClubRoster(c.clubId, c.clubName, false).catch(() => {}))
        );
        await new Promise((r) => setTimeout(r, 350));
      }
    } catch {
      // Keep prewarm silent on transient errors
    } finally {
      this.prewarmRunning = false;
    }
  }

  private async runWithConcurrency<T, R>(
    items: T[],
    limit: number,
    worker: (item: T) => Promise<R>
  ): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let idx = 0;
    const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (idx < items.length) {
        const current = idx++;
        results[current] = await worker(items[current]);
      }
    });
    await Promise.all(runners);
    return results;
  }

  private async fetchLeagueTeams(source: LeagueSourceConfig): Promise<
    Array<{ teamId: number; teamName: string; league: PlayerLeagueId }>
  > {
    interface FotmobTableTeam {
      id?: number;
      name?: string;
    }
    interface FotmobLeagueResponse {
      table?: Array<{
        data?: {
          table?: {
            all?: FotmobTableTeam[];
          };
          tables?: Array<{
            table?: {
              all?: FotmobTableTeam[];
            };
          }>;
        };
      }>;
    }

    const data = await fetchJsonWithTimeout<FotmobLeagueResponse>(
      `https://www.fotmob.com/api/data/leagues?id=${source.fotmobLeagueId}`
    );
    const tableData = data?.table?.[0]?.data;
    const rawTeams: FotmobTableTeam[] = [];

    if (tableData?.table?.all?.length) {
      rawTeams.push(...tableData.table.all);
    } else if (tableData?.tables?.length) {
      for (const sub of tableData.tables) {
        if (sub?.table?.all?.length) {
          rawTeams.push(...sub.table.all);
        }
      }
    }

    // Deduplicate teams (important for multi-conference leagues like MLS & Argentina)
    const unique = new Map<number, { teamId: number; teamName: string; league: PlayerLeagueId }>();
    for (const t of rawTeams) {
      if (typeof t.id === "number" && typeof t.name === "string" && !unique.has(t.id)) {
        unique.set(t.id, {
          teamId: t.id,
          teamName: t.name,
          league: source.league,
        });
      }
    }

    return Array.from(unique.values());
  }

  private async fetchTeamSquad(team: {
    teamId: number;
    teamName: string;
    league: PlayerLeagueId;
  }): Promise<FootballPlayer[]> {
    interface FotmobMember {
      id?: number;
      name?: string;
      shirtNumber?: number | string;
      cname?: string;
      ccode?: string;
      age?: number;
      height?: number;
      dateOfBirth?: string;
      injured?: boolean;
      injury?: { id?: string; expectedReturn?: string } | null;
      rating?: number | null;
      goals?: number;
      assists?: number;
      ycards?: number;
      rcards?: number;
      transferValue?: number;
      role?: { key?: string; fallback?: string };
      positionIdsDesc?: string;
    }
    interface FotmobTeamResponse {
      details?: { name?: string };
      overview?: {
        teamColors?: { darkMode?: string; lightMode?: string };
      };
      teamColors?: { darkMode?: string; lightMode?: string };
      squad?: {
        squad?: Array<{
          title?: string;
          members?: FotmobMember[];
        }>;
      };
    }

    const data = await fetchJsonWithTimeout<FotmobTeamResponse>(
      `https://www.fotmob.com/api/data/teams?id=${team.teamId}`
    );
    if (!data) return [];

    const officialName = data.details?.name || team.teamName;
    const liveColor =
      data.overview?.teamColors?.lightMode ||
      data.overview?.teamColors?.darkMode ||
      data.teamColors?.lightMode ||
      data.teamColors?.darkMode;

    const identity = resolveClubIdentity(officialName, team.league, liveColor);
    const groups = data.squad?.squad || [];
    const nowIso = new Date().toISOString();
    const list: FootballPlayer[] = [];

    for (const grp of groups) {
      const titleLower = (grp.title || "").toLowerCase();
      const groupIsCoach =
        titleLower === "coach" || titleLower === "coaches" || titleLower === "manager";
      const members = grp.members || [];
      for (const m of members) {
        if (!m.id || !m.name) continue;
        const isManager = groupIsCoach || m.role?.key === "coach";

        const externalId = String(m.id);
        const playerId = `p-${externalId}`;
        const existing = this.players.get(playerId);
        const normName = normalizeText(m.name);

        const hotIdx = HOT_PRIORITY_NAMES.findIndex((n) =>
          matchesPlayerPriorityName(normName, n)
        );
        const localIdx = LOCAL_PRIORITY_NAMES.findIndex((n) =>
          matchesPlayerPriorityName(normName, n)
        );
        const mgrIdx = isManager
          ? FAMOUS_MANAGERS.findIndex((n) => matchesPlayerPriorityName(normName, n))
          : -1;

        const transferred =
          existing && existing.clubId !== identity.clubId ? existing.clubName : existing?.previousClub;
        const transferredAt =
          existing && existing.clubId !== identity.clubId ? nowIso : existing?.transferredAt;

        const posGroup: FootballPlayer["positionGroup"] = isManager
          ? "Coach"
          : titleLower.includes("keep")
            ? "Goalkeeper"
            : titleLower.includes("def")
              ? "Defender"
              : titleLower.includes("mid")
                ? "Midfielder"
                : "Attacker";

        const posLabel = isManager
          ? "Manager"
          : m.positionIdsDesc ||
            m.role?.fallback ||
            (posGroup === "Goalkeeper"
              ? "GK"
              : posGroup === "Defender"
                ? "DEF"
                : posGroup === "Midfielder"
                  ? "MID"
                  : "FWD");

        const computedRank =
          hotIdx !== -1
            ? 2000 - hotIdx * 20
            : isManager
              ? mgrIdx !== -1
                ? 480 - mgrIdx * 8
                : 110
              : Math.round((m.transferValue || 0) / 1_000_000);

        const isInjured = Boolean(m.injured || m.injury);
        const injuryText = m.injury?.expectedReturn || "";

        list.push({
          id: playerId,
          externalId,
          name: m.name.trim(),
          shortName: makeShortName(m.name.trim()),
          clubId: identity.clubId,
          clubName: identity.clubName,
          clubColor: identity.clubColor,
          league: team.league,
          position: String(posLabel),
          positionGroup: posGroup,
          memberType: isManager ? "coach" : "player",
          staffRole: isManager ? existing?.staffRole || "Head Coach" : undefined,
          isManager,
          shirtNumber: m.shirtNumber != null ? String(m.shirtNumber) : "",
          nationality: m.cname || m.ccode || "",
          countryCode: m.ccode || existing?.countryCode || "",
          age: typeof m.age === "number" ? m.age : existing?.age ?? null,
          height: typeof m.height === "number" ? m.height : existing?.height ?? null,
          weight: existing?.weight ?? null,
          dateOfBirth: m.dateOfBirth || existing?.dateOfBirth || "",
          preferredFoot: existing?.preferredFoot || "",
          contractEnd: existing?.contractEnd || "",
          injured: isInjured,
          injuryText,
          rating: typeof m.rating === "number" ? m.rating : existing?.rating ?? null,
          appearances: existing?.appearances ?? null,
          goals: typeof m.goals === "number" ? m.goals : existing?.goals ?? 0,
          assists: typeof m.assists === "number" ? m.assists : existing?.assists ?? 0,
          saves: existing?.saves ?? null,
          cleanSheets: existing?.cleanSheets ?? null,
          yellowCards: typeof m.ycards === "number" ? m.ycards : existing?.yellowCards ?? 0,
          redCards: typeof m.rcards === "number" ? m.rcards : existing?.redCards ?? 0,
          bioSummary: existing?.bioSummary,
          seasonStats: existing?.seasonStats,
          careerHistory: existing?.careerHistory,
          coachStats: existing?.coachStats,
          recentMatches: existing?.recentMatches,
          squadSyncedAt: existing?.squadSyncedAt,
          profileSyncedAt: existing?.profileSyncedAt,
          photoUrl: `https://images.fotmob.com/image_resources/playerimages/${externalId}.png`,
          marketValue: typeof m.transferValue === "number" ? m.transferValue : 0,
          isHot: hotIdx !== -1,
          isLocal: localIdx !== -1,
          hotRank: computedRank,
          previousClub: transferred,
          transferredAt,
          updatedAt: nowIso,
        });
      }
    }

    const totalMarketValue = list.reduce((sum, p) => sum + (p.marketValue || 0), 0);
    footballClubAgent.ingestFotmobTeamData({
      clubId: identity.clubId,
      clubName: identity.clubName,
      clubColor: identity.clubColor,
      league: team.league,
      externalTeamId: team.teamId,
      totalMarketValue,
      fotmobData: data as unknown as Record<string, unknown>,
    });

    return list;
  }

  private async syncLeagueBatch(sources: LeagueSourceConfig[]): Promise<{
    teamsCount: number;
    playersCount: number;
  }> {
    const leagueTeamBatches = await Promise.all(
      sources.map((source) => this.fetchLeagueTeams(source))
    );
    const allTeams = leagueTeamBatches.flat();
    if (allTeams.length === 0) return { teamsCount: 0, playersCount: 0 };

    const squadBatches = await this.runWithConcurrency(allTeams, 14, (team) =>
      this.fetchTeamSquad(team)
    );
    const freshPlayers = squadBatches.flat();

    for (const p of freshPlayers) {
      this.players.set(p.id, p);
    }

    return { teamsCount: allTeams.length, playersCount: freshPlayers.length };
  }

  private async curatePlayersWithAI(): Promise<void> {
    if (isAllGeminiModelsBlocked()) {
      return;
    }

    try {
      const candidates = Array.from(this.players.values())
        .sort((a, b) => {
          if (a.isHot !== b.isHot) return a.isHot ? -1 : 1;
          return (b.hotRank || b.marketValue) - (a.hotRank || a.marketValue);
        })
        .slice(0, 120);

      if (candidates.length === 0) return;

      const compactInput = candidates.map((p) => ({
        id: p.id,
        name: p.name,
        club: p.clubName,
        league: p.league,
        nationality: p.nationality,
      }));

      const result = await generateCuratedJson({
        agentName: "FootballPlayerAgent",
        systemInstruction:
          "You are an autonomous worldwide football player scout & database curation AI agent. Return strictly valid JSON.",
        contents:
          "You are updating the My Football News worldwide player database across EPL, La Liga, Serie A, Bundesliga, Ligue 1, Saudi Pro League, MLS, Süper Lig, Brasileirão, Liga Portugal, Eredivisie, Liga MX, and more. " +
          "Identify the top 30 most famous global 'Hot' football superstars (definitely including Cristiano Ronaldo, Lionel Messi, Kylian Mbappé, Victor Osimhen, Erling Haaland, Lamine Yamal, Mohamed Salah, Vinicius Jr, Jude Bellingham, Rodri, Neymar, Cole Palmer, Bukayo Saka, Harry Kane, Karim Benzema, etc. if present) with popularityScore (1-100), " +
          "flag standout African / regional 'Local' stars, and return crisp mobile card shortName values.\n\n" +
          JSON.stringify(compactInput),
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              shortName: { type: Type.STRING },
              isHot: { type: Type.BOOLEAN },
              isLocal: { type: Type.BOOLEAN },
              popularityScore: { type: Type.INTEGER },
            },
            required: ["id", "shortName", "isHot", "isLocal", "popularityScore"],
          },
        },
      });

      if (!result.ok) {
        this.lastAiError = result.error;
        return;
      }

      const decisions = JSON.parse(result.text) as Array<{
        id: string;
        shortName: string;
        isHot: boolean;
        isLocal: boolean;
        popularityScore: number;
      }>;

      for (const d of decisions) {
        const player = this.players.get(d.id);
        if (!player) continue;
        if (d.shortName && d.shortName.trim().length >= 2) {
          player.shortName = d.shortName.trim().slice(0, 22);
        }
        if (d.isHot) {
          player.isHot = true;
          player.hotRank = Math.max(player.hotRank, 800 + (Number(d.popularityScore) || 50) * 5);
        }
        if (d.isLocal) {
          player.isLocal = true;
        }
      }

      this.aiCuratedAt = new Date().toISOString();
      this.lastAiError = null;
      this.saveDatabase();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastAiError = msg;
      console.warn("[FootballPlayerAgent] Curation parse error:", msg);
    }
  }

  public async runFullLeagueSync(forceAi = false): Promise<void> {
    try {
      // Phase 1: Core flagship 8 leagues (EPL, La Liga, Serie A, Bundesliga, Ligue 1, Saudi Pro League, MLS, Süper Lig)
      const phase1Sources = LEAGUE_SOURCES.filter((s) => s.phase === 1);
      const p1 = await this.syncLeagueBatch(phase1Sources);
      this.totalClubs = p1.teamsCount;
      this.lastUpdatedAt = Date.now();
      this.saveDatabase();
      console.log(
        `[FootballPlayerAgent] Phase 1 synced ${this.players.size} players across ${p1.teamsCount} flagship clubs (incl. SPL, MLS, Süper Lig).`
      );

      // Phase 2: Rest of worldwide popular leagues in background so API responds immediately
      if (!this.phase2Running) {
        this.phase2Running = true;
        const phase2Sources = LEAGUE_SOURCES.filter((s) => s.phase === 2);
        void this.syncLeagueBatch(phase2Sources)
          .then((p2) => {
            this.totalClubs = p1.teamsCount + p2.teamsCount;
            this.lastUpdatedAt = Date.now();
            this.saveDatabase();
            console.log(
              `[FootballPlayerAgent] Phase 2 complete: ${this.players.size} total worldwide players across ${this.totalClubs} clubs.`
            );

            const aiStale =
              !this.aiCuratedAt || Date.now() - Date.parse(this.aiCuratedAt) >= SEVEN_DAYS_MS;
            if (forceAi || aiStale) {
              void this.curatePlayersWithAI();
            }
          })
          .catch((err) => {
            console.error("[FootballPlayerAgent] Phase 2 sync error:", err);
          })
          .finally(() => {
            this.phase2Running = false;
          });
      }
    } catch (err) {
      console.error("[FootballPlayerAgent] Full league sync error:", err);
    }
  }

  // Live worldwide player search fallback so ANY footballer on Earth is searchable
  private async searchGlobalLive(query: string): Promise<FootballPlayer[]> {
    interface SuggestGroup {
      suggestions?: Array<{
        type?: string;
        id?: string;
        name?: string;
        isCoach?: boolean;
        teamId?: number;
        teamName?: string;
      }>;
    }

    const url = `https://www.fotmob.com/api/data/search/suggest?hits=15&lang=en&term=${encodeURIComponent(query)}`;
    const groups = await fetchJsonWithTimeout<SuggestGroup[]>(url);
    if (!Array.isArray(groups)) return [];

    const nowIso = new Date().toISOString();
    const discovered: FootballPlayer[] = [];
    const seen = new Set<string>();

    for (const grp of groups) {
      for (const s of grp.suggestions || []) {
        if (s.type !== "player" || !s.id || !s.name) continue;
        const playerId = `p-${s.id}`;
        if (seen.has(playerId)) continue;
        seen.add(playerId);

        const existing = this.players.get(playerId);
        if (existing) {
          discovered.push(existing);
          continue;
        }

        const teamName = s.teamName || "World Football";
        const identity = resolveClubIdentity(teamName, "World");
        const isManager = Boolean(s.isCoach);
        const player: FootballPlayer = {
          id: playerId,
          externalId: String(s.id),
          name: s.name.trim(),
          shortName: makeShortName(s.name.trim()),
          clubId: identity.clubId,
          clubName: identity.clubName,
          clubColor: identity.clubColor,
          league: "World",
          position: isManager ? "Manager" : "FWD",
          isManager,
          shirtNumber: "",
          nationality: "",
          photoUrl: `https://images.fotmob.com/image_resources/playerimages/${s.id}.png`,
          marketValue: 0,
          isHot: false,
          isLocal: false,
          hotRank: isManager ? 60 : 10,
          updatedAt: nowIso,
        };
        this.players.set(player.id, player);
        discovered.push(player);
      }
    }

    if (discovered.length > 0) {
      this.saveDatabase();
    }
    return discovered;
  }

  private async ensureReady(): Promise<void> {
    if (this.players.size > 0) {
      if (this.isDatabaseStale() && !this.phase1Promise) {
        this.phase1Promise = this.runFullLeagueSync(false).finally(() => {
          this.phase1Promise = null;
        });
      }
      return;
    }
    if (!this.phase1Promise) {
      this.phase1Promise = this.runFullLeagueSync(false).finally(() => {
        this.phase1Promise = null;
      });
    }
    await this.phase1Promise;
  }

  private rankPlayers(list: FootballPlayer[]): FootballPlayer[] {
    return [...list].sort((a, b) => {
      if (b.hotRank !== a.hotRank) return b.hotRank - a.hotRank;
      if (b.marketValue !== a.marketValue) return b.marketValue - a.marketValue;
      return a.name.localeCompare(b.name);
    });
  }

  private buildBalancedLeagueRoster(
    all: FootballPlayer[],
    league: PlayerLeagueId,
    selectedClubIds: string[] = []
  ): FootballPlayer[] {
    const leagueMembers = all.filter(
      (p) => p.league === league && p.memberType !== "staff"
    );
    if (leagueMembers.length === 0) return [];

    const selectedSet = new Set(selectedClubIds);
    const byClub = new Map<string, { players: FootballPlayer[]; managers: FootballPlayer[]; topScore: number }>();

    for (const member of leagueMembers) {
      let bucket = byClub.get(member.clubId);
      if (!bucket) {
        bucket = { players: [], managers: [], topScore: 0 };
        byClub.set(member.clubId, bucket);
      }
      if (member.isManager) {
        bucket.managers.push(member);
      } else {
        bucket.players.push(member);
      }
      const score = member.hotRank + Math.round((member.marketValue || 0) / 1_000_000);
      if (score > bucket.topScore) bucket.topScore = score;
    }

    // Sort each club's internal players & managers by prominence
    for (const bucket of byClub.values()) {
      bucket.players = this.rankPlayers(bucket.players);
      bucket.managers = this.rankPlayers(bucket.managers);
    }

    // Prioritize clubs followed by the user, then highest-profile clubs so every club in the league is represented
    const orderedClubs = Array.from(byClub.entries())
      .sort(([idA, a], [idB, b]) => {
        const aSel = selectedSet.has(idA) ? 1 : 0;
        const bSel = selectedSet.has(idB) ? 1 : 0;
        if (aSel !== bSel) return bSel - aSel;
        return b.topScore - a.topScore;
      })
      .map(([, bucket]) => bucket);

    const interleaved: FootballPlayer[] = [];
    const seen = new Set<string>();
    const pushUnique = (p?: FootballPlayer) => {
      if (!p || seen.has(p.id)) return;
      seen.add(p.id);
      interleaved.push(p);
    };

    // Round 1: Top star player from every club in the league
    for (const club of orderedClubs) {
      pushUnique(club.players[0]);
    }
    // Round 2: Manager from every club in the league
    for (const club of orderedClubs) {
      for (const mgr of club.managers) pushUnique(mgr);
    }
    // Round 3+: Remaining players across all clubs in the league
    let maxLen = 0;
    for (const club of orderedClubs) {
      if (club.players.length > maxLen) maxLen = club.players.length;
    }
    for (let idx = 1; idx < maxLen; idx++) {
      for (const club of orderedClubs) {
        pushUnique(club.players[idx]);
      }
    }

    return interleaved;
  }

  public async getLeaguePlayers(params: {
    league: PlayerLeagueId;
    selectedClubIds?: string[];
    offset?: number;
    limit?: number;
  }): Promise<{
    league: PlayerLeagueId;
    players: FootballPlayer[];
    total: number;
    hasMore: boolean;
  }> {
    await this.ensureReady();
    const all = Array.from(this.players.values());
    const ordered = this.buildBalancedLeagueRoster(
      all,
      params.league,
      params.selectedClubIds || []
    );
    const offset = Math.max(0, params.offset || 0);
    const limit = Math.min(90, Math.max(12, params.limit || 36));
    const slice = ordered.slice(offset, offset + limit);
    return {
      league: params.league,
      players: slice,
      total: ordered.length,
      hasMore: offset + limit < ordered.length,
    };
  }

  private async fetchEnrichedPlayerDataForSquad(player: FootballPlayer): Promise<FootballPlayer> {
    const extId = player.externalId || player.id.replace(/^p-/, "");
    if (!extId || !/^\d+$/.test(extId)) return player;

    interface FotmobStatsItem {
      title?: string;
      localizedTitleId?: string;
      statValue?: string | number;
    }
    interface FotmobStatsSectionGroup {
      items?: FotmobStatsItem[];
    }
    interface FotmobFullPlayerData {
      birthDate?: { utcTime?: string };
      contractEnd?: { utcTime?: string };
      playerInformation?: Array<{
        title?: string;
        value?: { fallback?: string | number; utcTime?: string };
      }>;
      mainLeague?: {
        stats?: Array<{
          localizedTitleId?: string;
          title?: string;
          value?: number | string;
        }>;
      };
      meta?: {
        personJSONLD?: {
          weight?: { value?: number | string };
          height?: { value?: number | string };
        };
      };
      careerHistory?: {
        careerItems?: {
          senior?: {
            seasonEntries?: Array<{
              seasonName?: string;
              appearances?: string | number;
              goals?: string | number;
              assists?: string | number;
              rating?: { rating?: string | number | null };
              team?: string;
            }>;
          };
        };
      };
      statSeasons?: Array<{
        seasonName?: string;
        tournaments?: Array<{
          name?: string;
          tournamentId?: number;
          entryId?: string;
        }>;
      }>;
      firstSeasonStats?: {
        statsSection?: {
          items?: FotmobStatsSectionGroup[];
        };
      };
      coachStats?: {
        activeCareerEntry?: {
          teamName?: string;
          matches?: number;
          wins?: number;
          draws?: number;
          losses?: number;
        };
        historicalCareerEntries?: Array<{
          teamName?: string;
          startDate?: { utcTime?: string };
          matches?: number;
          wins?: number;
          draws?: number;
          losses?: number;
        }>;
      };
      recentMatches?: Array<{
        id?: number;
        opponentTeamName?: string;
        homeScore?: number;
        awayScore?: number;
        isHomeTeam?: boolean;
        minutesPlayed?: number;
        matchDate?: { utcTime?: string };
        leagueName?: string;
        ratingProps?: { rating?: string | number };
      }>;
    }

    const data = await fetchJsonWithTimeout<FotmobFullPlayerData>(
      `https://www.fotmob.com/api/data/playerData?id=${encodeURIComponent(extId)}`
    );
    if (!data) return player;

    const nowIso = new Date().toISOString();
    const infoMap = new Map<string, string>();
    for (const item of data.playerInformation || []) {
      const title = (item.title || "").toLowerCase();
      const rawVal =
        item.value?.fallback != null
          ? String(item.value.fallback)
          : item.value?.utcTime
            ? String(item.value.utcTime).slice(0, 10)
            : "";
      if (title && rawVal) infoMap.set(title, rawVal);
    }

    const parseNum = (val: unknown): number | null => {
      if (typeof val === "number" && Number.isFinite(val)) return val;
      if (typeof val === "string") {
        const m = val.match(/(\d+(?:\.\d+)?)/);
        if (m) return Number(m[1]);
      }
      return null;
    };

    const seasonStats: Record<string, MemberSeasonStat> = { ...(player.seasonStats || {}) };
    const seasonEntries = data.careerHistory?.careerItems?.senior?.seasonEntries || [];
    for (const entry of seasonEntries) {
      const sName = String(entry.seasonName || "").trim();
      if (!sName) continue;
      const apps = Number(entry.appearances ?? 0) || 0;
      const goals = Number(entry.goals ?? 0) || 0;
      const assists = Number(entry.assists ?? 0) || 0;
      const ratingVal =
        entry.rating?.rating != null && !Number.isNaN(Number(entry.rating.rating))
          ? Number(entry.rating.rating)
          : null;
      const prev = seasonStats[sName];
      if (!prev) {
        seasonStats[sName] = {
          season: sName,
          appearances: apps,
          goals,
          assists,
          rating: ratingVal,
          teamName: entry.team || player.clubName,
        };
      } else {
        // Sum if a player played for multiple entries in the same season or keep same
        seasonStats[sName] = {
          ...prev,
          appearances: Math.max(prev.appearances, apps),
          goals: Math.max(prev.goals, goals),
          assists: Math.max(prev.assists, assists),
          rating: ratingVal ?? prev.rating,
        };
      }
    }

    const activeSeasonKey = "2026/2027";
    const activeStat = seasonStats[activeSeasonKey] || null;
    let saves: number | null = player.saves ?? null;
    let cleanSheets: number | null = player.cleanSheets ?? null;

    if (player.positionGroup === "Goalkeeper") {
      const extractGkStats = (groups?: FotmobStatsSectionGroup[]) => {
        let sv = 0;
        let cs = 0;
        for (const g of groups || []) {
          for (const it of g.items || []) {
            const k = String(it.localizedTitleId || it.title || "").toLowerCase();
            if (k === "saves") sv += Number(it.statValue || 0) || 0;
            if (k === "clean_sheet_team_title" || k === "clean sheets") {
              cs += Number(it.statValue || 0) || 0;
            }
          }
        }
        return { sv, cs };
      };

      const firstGk = extractGkStats(data.firstSeasonStats?.statsSection?.items);
      let totalSv = firstGk.sv;
      let totalCs = firstGk.cs;

      const s2627 = (data.statSeasons || []).find((s) => s.seasonName === activeSeasonKey);
      const extraClubTournaments = (s2627?.tournaments || []).filter(
        (t) =>
          t.entryId &&
          t.entryId !== "0-0" &&
          !/world cup|euro|nations league|qualif|copa america|afcon|friendly/i.test(t.name || "")
      );
      if (extraClubTournaments.length > 0) {
        const extras = await Promise.all(
          extraClubTournaments.slice(0, 3).map((t) =>
            fetchJsonWithTimeout<{ statsSection?: { items?: FotmobStatsSectionGroup[] } }>(
              `https://www.fotmob.com/api/data/playerStats?playerId=${encodeURIComponent(extId)}&seasonId=${encodeURIComponent(t.entryId!)}`
            )
          )
        );
        for (const ex of extras) {
          if (!ex?.statsSection?.items) continue;
          const add = extractGkStats(ex.statsSection.items);
          totalSv += add.sv;
          totalCs += add.cs;
        }
      }

      saves = totalSv;
      cleanSheets = totalCs;
      if (seasonStats[activeSeasonKey]) {
        seasonStats[activeSeasonKey] = {
          ...seasonStats[activeSeasonKey],
          saves,
          cleanSheets,
        };
      }
    }

    let coachStats = player.coachStats;
    let careerHistory: MemberCareerEntry[] | undefined = player.careerHistory;
    if (player.isManager && data.coachStats?.activeCareerEntry) {
      const a = data.coachStats.activeCareerEntry;
      const matches = Number(a.matches || 0);
      const wins = Number(a.wins || 0);
      const draws = Number(a.draws || 0);
      const losses = Number(a.losses || 0);
      coachStats = {
        matches,
        wins,
        draws,
        losses,
        winPercentage: matches > 0 ? Math.round((wins / matches) * 100) : undefined,
        pointsPerGame: matches > 0 ? Number(((wins * 3 + draws) / matches).toFixed(2)) : undefined,
      };
      careerHistory = (data.coachStats.historicalCareerEntries || []).slice(0, 8).map((h) => ({
        season: h.startDate?.utcTime ? String(h.startDate.utcTime).slice(0, 4) : "Spell",
        team: h.teamName || player.clubName,
        role: player.staffRole || "Head Coach",
        matches: h.matches,
        wins: h.wins,
        draws: h.draws,
        losses: h.losses,
      }));
    } else if (seasonEntries.length > 0) {
      careerHistory = seasonEntries.slice(0, 8).map((e) => ({
        season: e.seasonName || "",
        team: e.team || player.clubName,
        appearances: Number(e.appearances ?? 0) || 0,
        goals: Number(e.goals ?? 0) || 0,
        assists: Number(e.assists ?? 0) || 0,
      }));
    }

    const recentMatches: PlayerRecentMatch[] = (data.recentMatches || []).slice(0, 6).map((m) => ({
      id: m.id != null ? String(m.id) : undefined,
      opponent: m.opponentTeamName || "Opponent",
      score:
        typeof m.homeScore === "number" && typeof m.awayScore === "number"
          ? `${m.homeScore} - ${m.awayScore}`
          : "-",
      rating:
        m.ratingProps?.rating != null && !Number.isNaN(Number(m.ratingProps.rating))
          ? Number(m.ratingProps.rating)
          : null,
      minutesPlayed: m.minutesPlayed,
      date: m.matchDate?.utcTime ? String(m.matchDate.utcTime).slice(0, 10) : "",
      competition: m.leagueName || player.league || "",
      isHome: Boolean(m.isHomeTeam),
    }));

    return {
      ...player,
      age: parseNum(infoMap.get("age")) ?? player.age ?? null,
      height:
        parseNum(infoMap.get("height")) ??
        parseNum(data.meta?.personJSONLD?.height?.value) ??
        player.height ??
        null,
      weight:
        parseNum(data.meta?.personJSONLD?.weight?.value) ??
        parseNum(infoMap.get("weight")) ??
        player.weight ??
        null,
      preferredFoot: infoMap.get("preferred foot") || player.preferredFoot || "",
      contractEnd:
        infoMap.get("contract end") ||
        (data.contractEnd?.utcTime ? String(data.contractEnd.utcTime).slice(0, 10) : "") ||
        player.contractEnd ||
        "",
      dateOfBirth: data.birthDate?.utcTime
        ? String(data.birthDate.utcTime).slice(0, 10)
        : player.dateOfBirth || "",
      nationality: infoMap.get("country") || player.nationality || "",
      shirtNumber: infoMap.get("shirt") || player.shirtNumber || "",
      appearances: activeStat ? activeStat.appearances : 0,
      goals: activeStat ? activeStat.goals : 0,
      assists: activeStat ? activeStat.assists : 0,
      saves,
      cleanSheets,
      rating: activeStat?.rating ?? player.rating ?? null,
      seasonStats,
      careerHistory,
      coachStats,
      recentMatches: recentMatches.length > 0 ? recentMatches : player.recentMatches,
      squadSyncedAt: nowIso,
      profileSyncedAt: nowIso,
      updatedAt: nowIso,
    };
  }

  private async enrichClubRoster(clubId: string, clubName: string, force = false): Promise<void> {
    const key = clubId || normalizeText(clubName);
    if (!key) return;

    const existingClubMembers = Array.from(this.players.values()).filter(
      (p) =>
        (clubId && p.clubId === clubId) ||
        (clubName && normalizeText(p.clubName) === normalizeText(clubName))
    );
    const hasMissingStaffPhotos = existingClubMembers.some(
      (p) =>
        (p.memberType === "coach" || p.memberType === "staff" || p.isManager) &&
        !p.photoUrl
    );

    const lastSync = this.clubRosterSyncedAt.get(key) || 0;
    if (!force && !hasMissingStaffPhotos && Date.now() - lastSync < SQUAD_ENRICH_TTL_MS) {
      return;
    }
    if (this.clubEnrichInFlight.has(key)) {
      await this.clubEnrichInFlight.get(key);
      return;
    }

    const work = (async () => {
      try {
        const all = Array.from(this.players.values());
        let matched = clubId ? all.filter((p) => p.clubId === clubId) : [];
        const normName = normalizeText(clubName);
        if (matched.length === 0 && normName) {
          matched = all.filter((p) => normalizeText(p.clubName) === normName);
        }

        const resolvedClubId = clubId || matched[0]?.clubId || "";
        const resolvedClubName = clubName || matched[0]?.clubName || "";
        const resolvedClubColor = matched[0]?.clubColor || "#1D4ED8";
        const resolvedLeague: PlayerLeagueId = matched[0]?.league || "World";

        // Ensure team squad has fresh positionGroup, injured status, and members
        const needsSquadStructure =
          force ||
          matched.length < 10 ||
          matched.some((p) => !p.memberType && !p.positionGroup);
        if (needsSquadStructure && resolvedClubName) {
          let extTeamId = footballClubAgent.resolveExternalTeamId(resolvedClubId, resolvedClubName);
          if (!extTeamId) {
            const clubProf = await footballClubAgent.getClubProfile({
              clubId: resolvedClubId,
              clubName: resolvedClubName,
              league: resolvedLeague,
              clubColor: resolvedClubColor,
            });
            extTeamId = clubProf?.externalId || "";
          }
          if (extTeamId && /^\d+$/.test(extTeamId)) {
            const freshSquad = await this.fetchTeamSquad({
              teamId: Number(extTeamId),
              teamName: resolvedClubName,
              league: resolvedLeague,
            });
            for (const m of freshSquad) {
              this.players.set(m.id, m);
            }
            const staffMembers = matched.filter(
              (p) => p.memberType === "staff" || (p.memberType === "coach" && !p.id.startsWith("p-"))
            );
            matched = [...freshSquad, ...staffMembers];
          }
        }

        const nowIso = new Date().toISOString();
        const squadOnly = matched.filter((p) => !p.memberType || p.memberType === "player" || p.isManager);
        const needEnrich = squadOnly.filter(
          (p) =>
            force ||
            !p.squadSyncedAt ||
            Date.now() - Date.parse(p.squadSyncedAt) >= SQUAD_ENRICH_TTL_MS
        );

        const [enrichedSquad, discoveredStaff] = await Promise.all([
          needEnrich.length > 0
            ? this.runWithConcurrency(needEnrich, 10, (p) => this.fetchEnrichedPlayerDataForSquad(p))
            : Promise.resolve([]),
          clubStaffAgent.fetchClubStaffAndCoaches({
            clubId: resolvedClubId,
            clubName: resolvedClubName,
            headCoachName: matched.find((m) => m.isManager)?.name,
            force: force || hasMissingStaffPhotos,
          }),
        ]);

        for (const ep of enrichedSquad) {
          this.players.set(ep.id, ep);
        }

        // Prune stale synthetic coach/staff entries for this club if discoveredStaff returned fresh data
        if (discoveredStaff.length > 0) {
          const validIds = new Set(discoveredStaff.map((s) => s.id));
          for (const [pid, existing] of this.players.entries()) {
            if (
              existing.clubId === resolvedClubId &&
              (pid.startsWith("coach-") || pid.startsWith("staff-")) &&
              !validIds.has(pid)
            ) {
              this.players.delete(pid);
            }
          }
        }

        // Merge discovered Assistant Coaches, Technical Coaches & Executive Staff into players store
        for (const sm of discoveredStaff) {
          const normSmName = normalizeText(sm.name);
          const existingSame = Array.from(this.players.values()).find(
            (p) =>
              p.clubId === resolvedClubId &&
              (p.id === sm.id || normalizeText(p.name) === normSmName)
          );

          if (existingSame) {
            this.players.set(existingSame.id, {
              ...existingSame,
              memberType: sm.memberType,
              positionGroup: sm.memberType === "coach" ? "Coach" : "Staff",
              staffRole: sm.staffRole || existingSame.staffRole || "Head Coach",
              position: sm.staffRole || existingSame.position,
              isManager: sm.memberType === "coach",
              nationality: existingSame.nationality || sm.nationality,
              countryCode: existingSame.countryCode || sm.countryCode,
              age: existingSame.age ?? sm.age,
              dateOfBirth: existingSame.dateOfBirth || sm.dateOfBirth,
              photoUrl: sm.photoUrl || existingSame.photoUrl,
              bioSummary: sm.bioSummary || existingSame.bioSummary,
              coachStats: existingSame.coachStats || sm.coachStats,
              careerHistory: existingSame.careerHistory || sm.careerHistory,
              squadSyncedAt: nowIso,
              updatedAt: nowIso,
            });
          } else {
            this.players.set(sm.id, {
              id: sm.id,
              externalId: sm.externalId,
              name: sm.name,
              shortName: sm.shortName,
              clubId: resolvedClubId,
              clubName: resolvedClubName,
              clubColor: resolvedClubColor,
              league: resolvedLeague,
              position: sm.staffRole,
              positionGroup: sm.memberType === "coach" ? "Coach" : "Staff",
              memberType: sm.memberType,
              staffRole: sm.staffRole,
              isManager: sm.memberType === "coach",
              shirtNumber: "",
              nationality: sm.nationality,
              countryCode: sm.countryCode,
              age: sm.age,
              dateOfBirth: sm.dateOfBirth,
              bioSummary: sm.bioSummary,
              coachStats: sm.coachStats,
              careerHistory: sm.careerHistory,
              photoUrl: sm.photoUrl,
              marketValue: 0,
              isHot: false,
              isLocal: false,
              hotRank: sm.memberType === "coach" ? 120 : 90,
              squadSyncedAt: nowIso,
              profileSyncedAt: nowIso,
              updatedAt: nowIso,
            });
          }
        }

        // Verify all coaches/staff for this club actually have a valid reachable image; fallback to clubStaffAgent if broken/missing
        const finalClubStaffAndCoaches = Array.from(this.players.values()).filter(
          (p) =>
            p.clubId === resolvedClubId &&
            (p.memberType === "coach" || p.memberType === "staff" || p.isManager)
        );
        await this.runWithConcurrency(finalClubStaffAndCoaches, 6, async (member) => {
          let validData = member.photoUrl ? await this.getMemberPhotoDataUrl(member.photoUrl) : null;
          if (!validData) {
            const fallbackUrl = await clubStaffAgent.resolveBestPhotoForName(
              member.name,
              member.memberType === "staff" ? "staff" : "coach",
              resolvedClubName,
              "",
              member.staffRole || ""
            );
            if (fallbackUrl) {
              validData = await this.getMemberPhotoDataUrl(fallbackUrl);
              if (validData) {
                member.photoUrl = fallbackUrl;
                this.players.set(member.id, member);
              }
            }
          }
        });

        this.clubRosterSyncedAt.set(key, Date.now());
        this.saveDatabase();
      } catch (err) {
        console.warn("[FootballPlayerAgent] enrichClubRoster error:", err);
      } finally {
        this.clubEnrichInFlight.delete(key);
      }
    })();

    this.clubEnrichInFlight.set(key, work);
    await work;
  }

  public async getClubRoster(params: {
    clubId?: string;
    clubName?: string;
    force?: boolean;
  }): Promise<{
    clubId: string;
    clubName: string;
    players: FootballPlayer[];
    lastUpdatedAt: string | null;
    nextUpdateAt: string | null;
  }> {
    await this.ensureReady();
    const clubId = (params.clubId || "").trim();
    const clubName = (params.clubName || "").trim();

    await this.enrichClubRoster(clubId, clubName, Boolean(params.force));

    const normName = normalizeText(clubName);
    const all = Array.from(this.players.values());

    let matched = clubId ? all.filter((p) => p.clubId === clubId) : [];
    if (matched.length === 0 && normName) {
      matched = all.filter((p) => normalizeText(p.clubName) === normName);
    }

    const coaches = matched.filter(
      (p) => p.memberType === "coach" || (p.isManager && p.memberType !== "staff")
    );
    coaches.sort((a, b) => {
      const aRole = (a.staffRole || a.position || "").toLowerCase();
      const bRole = (b.staffRole || b.position || "").toLowerCase();
      const score = (r: string) =>
        r.includes("head coach") || r === "manager" ? 0 : r.includes("assistant") ? 1 : 2;
      return score(aRole) - score(bRole);
    });

    const staff = matched.filter((p) => p.memberType === "staff");
    const squad = this.rankPlayers(
      matched.filter((p) => p.memberType !== "coach" && p.memberType !== "staff" && !p.isManager)
    );

    return {
      clubId: clubId || matched[0]?.clubId || "",
      clubName: clubName || matched[0]?.clubName || "",
      players: [...coaches, ...staff, ...squad],
      lastUpdatedAt: this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : null,
      nextUpdateAt: this.lastUpdatedAt
        ? new Date(this.lastUpdatedAt + SEVEN_DAYS_MS).toISOString()
        : null,
    };
  }

  public async getOfflineBundle(sinceIso?: string): Promise<{
    upToDate: boolean;
    version: number;
    lastUpdatedAt: string | null;
    nextUpdateAt: string | null;
    totalStoredPlayers: number;
    totalClubs: number;
    leagues: PlayerLeagueId[];
    players: FootballPlayer[];
  }> {
    await this.ensureReady();

    const lastIso = this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : null;
    const nextIso = this.lastUpdatedAt
      ? new Date(this.lastUpdatedAt + SEVEN_DAYS_MS).toISOString()
      : null;

    const leagueOrder: PlayerLeagueId[] = [
      "EPL",
      "La Liga",
      "Serie A",
      "Bundesliga",
      "Ligue 1",
      "Saudi Pro League",
      "MLS",
      "Süper Lig",
      "Brasileirão",
      "Liga Portugal",
      "Eredivisie",
      "Championship",
      "Liga MX",
      "Argentine Primera",
      "Scottish Premiership",
    ];

    if (sinceIso && lastIso && sinceIso === lastIso && !this.isDatabaseStale()) {
      return {
        upToDate: true,
        version: DB_VERSION,
        lastUpdatedAt: lastIso,
        nextUpdateAt: nextIso,
        totalStoredPlayers: this.players.size,
        totalClubs: this.totalClubs,
        leagues: leagueOrder,
        players: [],
      };
    }

    const allRanked = this.rankPlayers(Array.from(this.players.values()));
    return {
      upToDate: false,
      version: DB_VERSION,
      lastUpdatedAt: lastIso,
      nextUpdateAt: nextIso,
      totalStoredPlayers: allRanked.length,
      totalClubs: this.totalClubs,
      leagues: leagueOrder,
      players: allRanked,
    };
  }

  public async getPlayerProfileDetails(playerId: string, force = false): Promise<FootballPlayer | null> {
    await this.ensureReady();
    const existing = this.players.get(playerId);
    const externalId = existing?.externalId || (playerId.startsWith("p-") ? playerId.replace(/^p-/, "") : "");
    if (!externalId || !/^\d+$/.test(externalId)) {
      return existing || null;
    }

    const staleProfile =
      force ||
      !existing?.profileSyncedAt ||
      !existing?.squadSyncedAt ||
      Date.now() - Date.parse(existing.profileSyncedAt) >= SEVEN_DAYS_MS;

    if (existing && !staleProfile) {
      return existing;
    }

    if (existing) {
      const enriched = await this.fetchEnrichedPlayerDataForSquad(existing);
      this.players.set(enriched.id, enriched);
      this.saveDatabase();
      return enriched;
    }

    interface FotmobPlayerDataResponse {
      name?: string;
      birthDate?: { utcTime?: string };
      contractEnd?: { utcTime?: string };
      primaryTeam?: { teamName?: string };
      playerInformation?: Array<{
        title?: string;
        value?: { fallback?: string | number; utcTime?: string };
      }>;
      mainLeague?: {
        stats?: Array<{
          localizedTitleId?: string;
          title?: string;
          value?: number | string;
        }>;
      };
      meta?: {
        personJSONLD?: {
          weight?: { value?: number | string };
          height?: { value?: number | string };
        };
      };
      recentMatches?: Array<{
        id?: number;
        opponentTeamName?: string;
        homeScore?: number;
        awayScore?: number;
        isHomeTeam?: boolean;
        minutesPlayed?: number;
        matchDate?: { utcTime?: string };
        leagueName?: string;
        ratingProps?: { rating?: string | number };
      }>;
    }

    const data = await fetchJsonWithTimeout<FotmobPlayerDataResponse>(
      `https://www.fotmob.com/api/data/playerData?id=${encodeURIComponent(externalId)}`
    );

    if (!data) {
      return null;
    }

    const infoMap = new Map<string, string>();
    for (const item of data.playerInformation || []) {
      const title = (item.title || "").toLowerCase();
      const rawVal =
        item.value?.fallback != null
          ? String(item.value.fallback)
          : item.value?.utcTime
            ? String(item.value.utcTime).slice(0, 10)
            : "";
      if (title && rawVal) infoMap.set(title, rawVal);
    }

    const parseDigits = (val: unknown): number | null => {
      if (typeof val === "number" && Number.isFinite(val)) return val;
      if (typeof val === "string") {
        const m = val.match(/(\d+(?:\.\d+)?)/);
        if (m) return Math.round(Number(m[1]));
      }
      return null;
    };

    const parsedAge = parseDigits(infoMap.get("age")) ?? null;
    const parsedHeight =
      parseDigits(infoMap.get("height")) ??
      parseDigits(data.meta?.personJSONLD?.height?.value) ??
      null;
    const parsedWeight =
      parseDigits(data.meta?.personJSONLD?.weight?.value) ??
      parseDigits(infoMap.get("weight")) ??
      null;
    const preferredFoot = infoMap.get("preferred foot") || "";
    const contractEnd =
      infoMap.get("contract end") ||
      (data.contractEnd?.utcTime ? String(data.contractEnd.utcTime).slice(0, 10) : "") ||
      "";
    const country = infoMap.get("country") || "";
    const shirt = infoMap.get("shirt") || "";
    const dob = data.birthDate?.utcTime
      ? String(data.birthDate.utcTime).slice(0, 10)
      : "";

    const leagueStatMap = new Map<string, number>();
    for (const s of data.mainLeague?.stats || []) {
      const k = String(s.localizedTitleId || s.title || "").toLowerCase();
      const num = Number(s.value);
      if (k && !Number.isNaN(num)) leagueStatMap.set(k, num);
    }

    const recentMatches: PlayerRecentMatch[] = (data.recentMatches || [])
      .slice(0, 6)
      .map((m) => ({
        id: m.id != null ? String(m.id) : undefined,
        opponent: m.opponentTeamName || "Opponent",
        score:
          typeof m.homeScore === "number" && typeof m.awayScore === "number"
            ? `${m.homeScore} - ${m.awayScore}`
            : "-",
        rating:
          m.ratingProps?.rating != null && !Number.isNaN(Number(m.ratingProps.rating))
            ? Number(m.ratingProps.rating)
            : null,
        minutesPlayed: m.minutesPlayed,
        date: m.matchDate?.utcTime ? String(m.matchDate.utcTime).slice(0, 10) : "",
        competition: m.leagueName || "",
        isHome: Boolean(m.isHomeTeam),
      }));

    const identity = resolveClubIdentity(data.primaryTeam?.teamName || "World Football", "World");
    const created: FootballPlayer = {
      id: `p-${externalId}`,
      externalId,
      name: (data.name || "Player").trim(),
      shortName: makeShortName((data.name || "Player").trim()),
      clubId: identity.clubId,
      clubName: identity.clubName,
      clubColor: identity.clubColor,
      league: "World",
      position: "FWD",
      isManager: false,
      shirtNumber: shirt,
      nationality: country,
      age: parsedAge,
      height: parsedHeight,
      weight: parsedWeight,
      dateOfBirth: dob,
      preferredFoot,
      contractEnd,
      recentMatches,
      profileSyncedAt: new Date().toISOString(),
      photoUrl: `https://images.fotmob.com/image_resources/playerimages/${externalId}.png`,
      marketValue: 0,
      isHot: false,
      isLocal: false,
      hotRank: 20,
      updatedAt: new Date().toISOString(),
    };
    this.players.set(created.id, created);
    this.saveDatabase();
    return created;
  }

  public async getPlayersFeed(params: {
    selectedClubIds?: string[];
    query?: string;
    limit?: number;
  }): Promise<{
    sections: Array<{
      id: string;
      title: string;
      league?: PlayerLeagueId;
      total: number;
      players: FootballPlayer[];
    }>;
    leagues: PlayerLeagueId[];
    searchResults: FootballPlayer[];
    totalStoredPlayers: number;
    totalClubs: number;
    lastUpdatedAt: string | null;
    nextUpdateAt: string | null;
    aiError: string | null;
  }> {
    await this.ensureReady();

    const all = Array.from(this.players.values());
    const rawQuery = (params.query || "").trim();
    const q = normalizeText(rawQuery);
    const leagueOrder: PlayerLeagueId[] = [
      "EPL",
      "La Liga",
      "Serie A",
      "Bundesliga",
      "Ligue 1",
      "Saudi Pro League",
      "MLS",
      "Süper Lig",
      "Brasileirão",
      "Liga Portugal",
      "Eredivisie",
      "Championship",
      "Liga MX",
      "Argentine Primera",
      "Scottish Premiership",
    ];

    if (q) {
      const limit = Math.min(120, Math.max(12, params.limit || 72));
      const matched = all.filter((p) => {
        const nName = normalizeText(p.name);
        const nShort = normalizeText(p.shortName);
        const nClub = normalizeText(p.clubName);
        const nLeague = normalizeText(p.league);
        const nPos = normalizeText(p.position);
        return (
          nName.includes(q) ||
          nShort.includes(q) ||
          nClub.includes(q) ||
          nLeague.includes(q) ||
          nPos.includes(q)
        );
      });

      let ranked = this.rankPlayers(matched);

      if (ranked.length < 6 && rawQuery.length >= 2) {
        const liveMatches = await this.searchGlobalLive(rawQuery);
        const merged = new Map<string, FootballPlayer>();
        for (const p of ranked) merged.set(p.id, p);
        for (const p of liveMatches) {
          if (!merged.has(p.id)) merged.set(p.id, p);
        }
        ranked = this.rankPlayers(Array.from(merged.values()));
      }

      return {
        sections: [],
        leagues: leagueOrder,
        searchResults: ranked.slice(0, limit),
        totalStoredPlayers: this.players.size,
        totalClubs: this.totalClubs,
        lastUpdatedAt: this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : null,
        nextUpdateAt: this.lastUpdatedAt
          ? new Date(this.lastUpdatedAt + SEVEN_DAYS_MS).toISOString()
          : null,
        aiError: this.lastAiError,
      };
    }

    const sections: Array<{
      id: string;
      title: string;
      league?: PlayerLeagueId;
      total: number;
      players: FootballPlayer[];
    }> = [];

    // 1. Hot section (top 15 global superstars)
    const hotPlayers = this.rankPlayers(all.filter((p) => p.isHot)).slice(0, 15);
    const fallbackHot = hotPlayers.length >= 9 ? hotPlayers : this.rankPlayers(all).slice(0, 15);
    if (fallbackHot.length > 0) {
      sections.push({
        id: "hot",
        title: "Hot",
        total: fallbackHot.length,
        players: fallbackHot,
      });
    }

    // 2. Strictly organized BY LEAGUE (collection of players & managers across all clubs in each league)
    const selectedClubIds = (params.selectedClubIds || []).filter(
      (id) => Boolean(id) && !id.startsWith("cup-")
    );

    const availableLeagues: PlayerLeagueId[] = [];
    for (const league of leagueOrder) {
      const roster = this.buildBalancedLeagueRoster(all, league, selectedClubIds);
      if (roster.length > 0) {
        availableLeagues.push(league);
        // Show 18 balanced players + managers across all clubs initially, with full pagination available
        sections.push({
          id: `league-${slugify(league)}`,
          title: league,
          league,
          total: roster.length,
          players: roster.slice(0, 18),
        });
      }
    }

    return {
      sections,
      leagues: availableLeagues,
      searchResults: [],
      totalStoredPlayers: this.players.size,
      totalClubs: this.totalClubs,
      lastUpdatedAt: this.lastUpdatedAt ? new Date(this.lastUpdatedAt).toISOString() : null,
      nextUpdateAt: this.lastUpdatedAt
        ? new Date(this.lastUpdatedAt + SEVEN_DAYS_MS).toISOString()
        : null,
      aiError: this.lastAiError,
    };
  }

  public async refreshClubsFromMatchEvent(
    targets: Array<{ clubId?: string; clubName: string; externalId?: string }>
  ): Promise<{ updatedClubIds: string[]; updatedClubNames: string[]; updatedPlayerCount: number }> {
    if (!Array.isArray(targets) || targets.length === 0) {
      return { updatedClubIds: [], updatedClubNames: [], updatedPlayerCount: 0 };
    }

    const now = Date.now();
    const COOLDOWN_MS = 60_000;
    const deduped = new Map<string, { clubId?: string; clubName: string; externalId?: string }>();
    for (const t of targets) {
      const key = normalizeText(t.clubName || t.clubId || "");
      if (!key) continue;
      const lastRun = this.liveClubSyncCooldown.get(key) || 0;
      if (now - lastRun < COOLDOWN_MS) continue;
      this.liveClubSyncCooldown.set(key, now);
      if (!deduped.has(key)) deduped.set(key, t);
    }

    if (deduped.size === 0) {
      return { updatedClubIds: [], updatedClubNames: [], updatedPlayerCount: 0 };
    }

    const updatedClubIds = new Set<string>();
    const updatedClubNames = new Set<string>();
    let updatedPlayerCount = 0;

    const items = Array.from(deduped.values()).slice(0, 8);
    await this.runWithConcurrency(items, 4, async (item) => {
      const identity = resolveClubIdentity(item.clubName, "World");
      let teamIdStr =
        footballClubAgent.resolveExternalTeamId(item.clubId || identity.clubId, item.clubName) ||
        "";

      if (!teamIdStr) {
        interface SuggestGroup {
          suggestions?: Array<{ type?: string; id?: string | number; name?: string }>;
        }
        const groups = await fetchJsonWithTimeout<SuggestGroup[]>(
          `https://www.fotmob.com/api/data/search/suggest?hits=5&lang=en&term=${encodeURIComponent(item.clubName)}`
        );
        if (Array.isArray(groups)) {
          for (const g of groups) {
            const hit = (g.suggestions || []).find((s) => s.type === "team" && s.id);
            if (hit?.id) {
              teamIdStr = String(hit.id);
              break;
            }
          }
        }
      }

      const teamId = Number(teamIdStr);
      if (!teamId || Number.isNaN(teamId)) return;

      const existingMember = Array.from(this.players.values()).find(
        (p) =>
          p.clubId === (item.clubId || identity.clubId) ||
          normalizeText(p.clubName) === normalizeText(item.clubName)
      );
      const league: PlayerLeagueId = existingMember?.league || "World";

      const squad = await this.fetchTeamSquad({
        teamId,
        teamName: item.clubName,
        league,
      });

      if (squad.length > 0) {
        for (const member of squad) {
          this.players.set(member.id, member);
        }
        this.clubRosterSyncedAt.delete(squad[0].clubId);
        updatedClubIds.add(squad[0].clubId);
        updatedClubNames.add(squad[0].clubName);
        updatedPlayerCount += squad.length;
      }
    });

    if (updatedPlayerCount > 0) {
      this.saveDatabase();
      footballClubAgent.saveDatabase();
      console.log(
        `[FootballPlayerAgent] Live match sync updated ${updatedPlayerCount} player/club records (${Array.from(updatedClubNames).join(", ")}).`
      );
    }

    return {
      updatedClubIds: Array.from(updatedClubIds),
      updatedClubNames: Array.from(updatedClubNames),
      updatedPlayerCount,
    };
  }

  public async getBatchClubRosters(
    targets: Array<{ clubId?: string; clubName?: string }>
  ): Promise<FootballPlayer[]> {
    await this.ensureReady();
    const cleanTargets = (targets || []).filter((t) => t?.clubId || t?.clubName).slice(0, 18);
    if (cleanTargets.length === 0) return [];

    const results = await this.runWithConcurrency(cleanTargets, 3, async (t) => {
      const roster = await this.getClubRoster({
        clubId: t.clubId,
        clubName: t.clubName,
        force: false,
      });
      return roster.players;
    });

    const deduped = new Map<string, FootballPlayer>();
    for (const list of results) {
      for (const p of list) {
        if (p?.id) deduped.set(p.id, p);
      }
    }
    return Array.from(deduped.values());
  }

  private getPhotoDiskPath(url: string): string {
    const hash = crypto.createHash("sha1").update(url).digest("hex");
    return path.join(PHOTO_CACHE_DIR, `${hash}.json`);
  }

  private async getMemberPhotoDataUrl(rawUrl: string): Promise<string | null> {
    const url = String(rawUrl || "").trim();
    if (!/^https?:\/\//i.test(url)) return null;

    const now = Date.now();
    const mem = this.photoDataCache.get(url);
    if (mem) {
      const ttl = mem.dataUrl ? SEVEN_DAYS_MS : PHOTO_MISSING_TTL_MS;
      if (now - mem.checkedAt < ttl) return mem.dataUrl;
    }

    const diskPath = this.getPhotoDiskPath(url);
    try {
      if (fs.existsSync(diskPath)) {
        const parsed = JSON.parse(fs.readFileSync(diskPath, "utf8")) as {
          dataUrl?: string | null;
          checkedAt?: number;
        };
        const checkedAt = Number(parsed.checkedAt || 0);
        const dataUrl = typeof parsed.dataUrl === "string" ? parsed.dataUrl : null;
        const ttl = dataUrl ? SEVEN_DAYS_MS : PHOTO_MISSING_TTL_MS;
        if (checkedAt > 0 && now - checkedAt < ttl) {
          this.photoDataCache.set(url, { dataUrl, checkedAt });
          return dataUrl;
        }
      }
    } catch {
      // Ignore corrupt single photo cache file
    }

    if (this.photoFetchInFlight.has(url)) {
      return this.photoFetchInFlight.get(url)!;
    }

    const fetchRawImageAsDataUrl = async (targetUrl: string): Promise<string | null> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const isWiki = /wikimedia\.org|wikipedia\.org/i.test(targetUrl);
        const res = await fetch(targetUrl, {
          signal: controller.signal,
          headers: isWiki
            ? { "User-Agent": WIKI_PHOTO_UA, Accept: "image/*,*/*;q=0.8" }
            : {
                "User-Agent": BROWSER_HEADERS["User-Agent"],
                Accept: "image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8",
              },
        });
        if (res.ok) {
          const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
          if (ct.startsWith("image/") && !ct.includes("svg")) {
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length >= 80 && buf.length <= 2_500_000) {
              return `data:${ct};base64,${buf.toString("base64")}`;
            }
          }
        }
      } catch {
        // ignore network/abort errors
      } finally {
        clearTimeout(timer);
      }
      return null;
    };

    const work = (async (): Promise<string | null> => {
      let result = await fetchRawImageAsDataUrl(url);

      // If primary URL (e.g. FotMob playerimages/{id}.png) returns 404, try multi-source portrait lookup for that player/coach
      if (!result && url.includes("images.fotmob.com/image_resources/playerimages/")) {
        const matchExtId = url.match(/playerimages\/(\d+)\.png/i)?.[1] || "";
        const owner =
          (matchExtId && this.players.get(`p-${matchExtId}`)) ||
          Array.from(this.players.values()).find((p) => p.photoUrl === url);

        if (owner?.name) {
          try {
            const altUrl = await clubStaffAgent.resolveBestPhotoForName(
              owner.name,
              owner.memberType === "staff"
                ? "staff"
                : owner.memberType === "coach" || owner.isManager
                  ? "coach"
                  : "player",
              owner.clubName || "",
              "",
              owner.staffRole || ""
            );
            if (altUrl && altUrl !== url) {
              const altData = await fetchRawImageAsDataUrl(altUrl);
              if (altData) {
                result = altData;
                owner.photoUrl = altUrl;
                this.players.set(owner.id, owner);
                this.photoDataCache.set(altUrl, { dataUrl: altData, checkedAt: Date.now() });
                this.saveDatabase();
              }
            }
          } catch {
            // fallback failed, cache missing briefly below
          }
        }
      }

      const checkedAt = Date.now();
      this.photoDataCache.set(url, { dataUrl: result, checkedAt });
      try {
        if (!fs.existsSync(PHOTO_CACHE_DIR)) {
          fs.mkdirSync(PHOTO_CACHE_DIR, { recursive: true });
        }
        fs.writeFileSync(
          diskPath,
          JSON.stringify({ url, dataUrl: result, checkedAt }),
          "utf8"
        );
      } catch {
        // Ignore disk cache write errors
      }
      this.photoFetchInFlight.delete(url);
      return result;
    })();

    this.photoFetchInFlight.set(url, work);
    return work;
  }

  public async packPhotos(urls: string[]): Promise<Record<string, string | null>> {
    const clean = Array.from(
      new Set(
        (Array.isArray(urls) ? urls : [])
          .map((u) => String(u || "").trim())
          .filter((u) => /^https?:\/\//i.test(u))
      )
    ).slice(0, 80);

    const out: Record<string, string | null> = {};
    if (clean.length === 0) return out;

    const entries = await this.runWithConcurrency(clean, 12, async (u) => {
      const dataUrl = await this.getMemberPhotoDataUrl(u);
      return [u, dataUrl] as const;
    });
    for (const [u, dataUrl] of entries) {
      out[u] = dataUrl;
    }
    return out;
  }

  public async getSinglePhotoBinary(
    rawUrl: string
  ): Promise<{ mime: string; buffer: Buffer } | null> {
    const dataUrl = await this.getMemberPhotoDataUrl(rawUrl);
    if (!dataUrl) return null;
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    return {
      mime: match[1],
      buffer: Buffer.from(match[2], "base64"),
    };
  }
}

export const footballPlayerAgent = new FootballPlayerAgent();
