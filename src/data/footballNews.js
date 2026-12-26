import { getAllCachedWebsiteArticles } from "@/src/data/mfnWebsiteApi";
import { ALL_FOLLOW_CLUBS } from "@/src/data/followClubs";
import { getAllOfflinePlayers } from "@/src/data/offlinePlayerStore";

const IMG = {
  stadium: "https://media.base44.com/images/public/6af8add573a9324f724228da/84441d5d6_generated_image.png",
  striker: "https://media.base44.com/images/public/6af8add573a9324f724228da/d02554269_generated_image.png",
  trophy: "https://media.base44.com/images/public/6af8add573a9324f724228da/a9baaaf09_generated_image.png",
  net: "https://media.base44.com/images/public/6af8add573a9324f724228da/6f995e83d_generated_image.png",
  manager: "https://media.base44.com/images/public/6af8add573a9324f724228da/06ab6be60_generated_image.png",
};

export const MATCHES = [
  {
    id: "m1",
    league: "EPL",
    round: "R10",
    day: "Today",
    time: "01:30 pm",
    teams: [
      { name: "Leeds United", short: "LU", color: "#f5c542", flag: "🏴" },
      { name: "Tottenham", short: "TOT", color: "#e8e8e8", flag: "🏴" },
    ],
  },
  {
    id: "m2",
    league: "EPL",
    round: "R10",
    day: "Today",
    time: "04:00 pm",
    teams: [
      { name: "Arsenal", short: "ARS", color: "#ef4444", flag: "🏴" },
      { name: "Hull City", short: "HUL", color: "#f97316", flag: "🏴" },
    ],
  },
  {
    id: "m3",
    league: "LaLiga",
    round: "R12",
    day: "Today",
    time: "08:00 pm",
    teams: [
      { name: "Real Madrid", short: "RMA", color: "#e8e8e8", flag: "🇪🇸" },
      { name: "Barcelona", short: "BAR", color: "#3b82f6", flag: "🇪🇸" },
    ],
  },
];

export const VIDEOS = [
  {
    id: "v1",
    league: "UEFA",
    title: "Borussia Dortmund Yellow Wall",
    subtitle: "Sensational Signal Iduna Park European Night",
    channel: "My Football News",
    views: "3.4K",
    ago: "3 hours ago",
    duration: "6:50",
    durationSeconds: 410,
    likes: 110000,
    dislikes: 9200,
    image: IMG.stadium,
  },
  {
    id: "v2",
    league: "EPL",
    title: "Arsenal's Set-Piece Mastery",
    subtitle: "Two goals from corners at the Emirates",
    channel: "My Football News",
    views: "1.2K",
    ago: "5 hours ago",
    duration: "4:18",
    durationSeconds: 258,
    likes: 48200,
    dislikes: 1800,
    image: IMG.striker,
  },
  {
    id: "v3",
    league: "LaLiga",
    title: "Real Madrid 2 - 1 Barcelona Highlights",
    subtitle: "Every big moment from a wild El Clasico night",
    channel: "My Football News",
    views: "8.7K",
    ago: "8 hours ago",
    duration: "1:34:00",
    durationSeconds: 5640,
    likes: 110000,
    dislikes: 9200,
    image: IMG.trophy,
  },
];

export const HIGHLIGHT_LEAGUES = [
  "EPL",
  "UEFA",
  "LaLiga",
  "Serie A",
  "Bundesliga",
  "Ligue 1",
  "MLS",
  "SPL",
];

export const HIGHLIGHT_VIDEOS = [
  {
    id: "hv-epl-1",
    league: "EPL",
    title: "Man City vs Arsenal Highlights",
    subtitle: "Title rivals clash in a thrilling tactical battle at the Etihad",
    channel: "My Football News",
    views: "4.8M views",
    ago: "1 day ago",
    duration: "12:34",
    durationSeconds: 754,
    likes: 110000,
    dislikes: 9200,
    image: IMG.stadium,
  },
  {
    id: "hv-epl-2",
    league: "EPL",
    title: "Liverpool vs Chelsea Highlights",
    subtitle: "End-to-end action under the Anfield floodlights",
    channel: "My Football News",
    views: "3.2M views",
    ago: "2 days ago",
    duration: "10:22",
    durationSeconds: 622,
    likes: 94000,
    dislikes: 4100,
    image: IMG.striker,
  },
  {
    id: "hv-epl-3",
    league: "EPL",
    title: "Man Utd vs Tottenham Highlights",
    subtitle: "Clinical counter-attacks settle a massive Premier League clash",
    channel: "My Football News",
    views: "2.7M views",
    ago: "3 days ago",
    duration: "11:15",
    durationSeconds: 675,
    likes: 86500,
    dislikes: 3900,
    image: IMG.net,
  },
  {
    id: "hv-epl-4",
    league: "EPL",
    title: "Arsenal vs Man City Highlights",
    subtitle: "Set-piece precision and late drama at the Emirates",
    channel: "My Football News",
    views: "3.1M views",
    ago: "6 days ago",
    duration: "8:38",
    durationSeconds: 518,
    likes: 73400,
    dislikes: 2800,
    image: IMG.trophy,
  },
  {
    id: "hv-epl-5",
    league: "EPL",
    title: "Aston Villa vs Newcastle Highlights",
    subtitle: "Six-goal thriller in race for Champions League places",
    channel: "My Football News",
    views: "1.9M views",
    ago: "4 days ago",
    duration: "9:50",
    durationSeconds: 590,
    likes: 52000,
    dislikes: 1900,
    image: IMG.manager,
  },
  {
    id: "hv-epl-6",
    league: "EPL",
    title: "Chelsea vs Brighton Highlights",
    subtitle: "Cole Palmer inspires dazzling second-half turnaround",
    channel: "My Football News",
    views: "2.1M views",
    ago: "5 days ago",
    duration: "10:05",
    durationSeconds: 605,
    likes: 61200,
    dislikes: 2400,
    image: IMG.stadium,
  },
  {
    id: "hv-uefa-1",
    league: "UEFA",
    title: "Real Madrid vs Man City UCL Highlights",
    subtitle: "Bernabeu magic in another unforgettable European quarter-final",
    channel: "My Football News",
    views: "6.4M views",
    ago: "1 day ago",
    duration: "14:12",
    durationSeconds: 852,
    likes: 145000,
    dislikes: 6400,
    image: IMG.trophy,
  },
  {
    id: "hv-uefa-2",
    league: "UEFA",
    title: "Borussia Dortmund Yellow Wall Night",
    subtitle: "Sensational Signal Iduna Park European Night",
    channel: "My Football News",
    views: "3.4M views",
    ago: "2 days ago",
    duration: "6:50",
    durationSeconds: 410,
    likes: 79000,
    dislikes: 2100,
    image: IMG.stadium,
  },
  {
    id: "hv-uefa-3",
    league: "UEFA",
    title: "PSG vs Barcelona Champions League",
    subtitle: "Five goals and non-stop drama in Paris",
    channel: "My Football News",
    views: "4.5M views",
    ago: "3 days ago",
    duration: "11:40",
    durationSeconds: 700,
    likes: 102000,
    dislikes: 5300,
    image: IMG.striker,
  },
  {
    id: "hv-uefa-4",
    league: "UEFA",
    title: "Bayern Munich vs Arsenal Highlights",
    subtitle: "Tight tactical battle decided by a second-half header",
    channel: "My Football News",
    views: "2.9M views",
    ago: "4 days ago",
    duration: "9:18",
    durationSeconds: 558,
    likes: 67800,
    dislikes: 3100,
    image: IMG.manager,
  },
  {
    id: "hv-laliga-1",
    league: "LaLiga",
    title: "Real Madrid vs Barcelona Highlights",
    subtitle: "Every big moment from a wild El Clasico night",
    channel: "My Football News",
    views: "5.1M views",
    ago: "4 days ago",
    duration: "13:20",
    durationSeconds: 800,
    likes: 110000,
    dislikes: 9200,
    image: IMG.trophy,
  },
  {
    id: "hv-laliga-2",
    league: "LaLiga",
    title: "Atletico Madrid vs Girona Highlights",
    subtitle: "Griezmann masterclass powers home comeback at Metropolitano",
    channel: "My Football News",
    views: "1.6M views",
    ago: "2 days ago",
    duration: "8:45",
    durationSeconds: 525,
    likes: 43200,
    dislikes: 1500,
    image: IMG.net,
  },
  {
    id: "hv-laliga-3",
    league: "LaLiga",
    title: "Barcelona vs Sevilla Highlights",
    subtitle: "Lamine Yamal curler steals the show at Montjuic",
    channel: "My Football News",
    views: "2.8M views",
    ago: "5 days ago",
    duration: "10:14",
    durationSeconds: 614,
    likes: 88900,
    dislikes: 3200,
    image: IMG.striker,
  },
  {
    id: "hv-laliga-4",
    league: "LaLiga",
    title: "Athletic Bilbao vs Real Sociedad",
    subtitle: "Basque derby intensity from kickoff to stoppage time",
    channel: "My Football News",
    views: "1.1M views",
    ago: "6 days ago",
    duration: "7:52",
    durationSeconds: 472,
    likes: 34500,
    dislikes: 980,
    image: IMG.stadium,
  },
  {
    id: "hv-seriea-1",
    league: "Serie A",
    title: "Inter Milan vs AC Milan Highlights",
    subtitle: "Derby della Madonnina decided by late stoppage-time winner",
    channel: "My Football News",
    views: "2.3M views",
    ago: "5 days ago",
    duration: "9:45",
    durationSeconds: 585,
    likes: 76000,
    dislikes: 3100,
    image: IMG.striker,
  },
  {
    id: "hv-seriea-2",
    league: "Serie A",
    title: "Roma 4-2 Cagliari Highlights",
    subtitle: "Mora & Malen score quick-fire two goals in last moment",
    channel: "My Football News",
    views: "1.4M views",
    ago: "1 day ago",
    duration: "8:19",
    durationSeconds: 499,
    likes: 41200,
    dislikes: 1200,
    image: IMG.net,
  },
  {
    id: "hv-seriea-3",
    league: "Serie A",
    title: "Juventus vs Napoli Highlights",
    subtitle: "Tactical stalemate broken by sensational long-range strike",
    channel: "My Football News",
    views: "1.8M views",
    ago: "3 days ago",
    duration: "9:10",
    durationSeconds: 550,
    likes: 53400,
    dislikes: 2200,
    image: IMG.manager,
  },
  {
    id: "hv-seriea-4",
    league: "Serie A",
    title: "Atalanta vs Lazio Highlights",
    subtitle: "High-tempo attacking football in Bergamo",
    channel: "My Football News",
    views: "980K views",
    ago: "6 days ago",
    duration: "7:40",
    durationSeconds: 460,
    likes: 29800,
    dislikes: 850,
    image: IMG.stadium,
  },
  {
    id: "hv-bundes-1",
    league: "Bundesliga",
    title: "Bayern Munich vs Dortmund Highlights",
    subtitle: "Der Klassiker delivers fireworks at the Allianz Arena",
    channel: "My Football News",
    views: "3.9M views",
    ago: "2 days ago",
    duration: "11:28",
    durationSeconds: 688,
    likes: 98000,
    dislikes: 4100,
    image: IMG.stadium,
  },
  {
    id: "hv-bundes-2",
    league: "Bundesliga",
    title: "Bayer Leverkusen vs RB Leipzig",
    subtitle: "Xabi Alonso's side extend remarkable unbeaten home run",
    channel: "My Football News",
    views: "1.7M views",
    ago: "4 days ago",
    duration: "8:55",
    durationSeconds: 535,
    likes: 49200,
    dislikes: 1400,
    image: IMG.manager,
  },
  {
    id: "hv-bundes-3",
    league: "Bundesliga",
    title: "Stuttgart vs Frankfurt Highlights",
    subtitle: "Five goals and blistering pace in Bundesliga showcase",
    channel: "My Football News",
    views: "890K views",
    ago: "5 days ago",
    duration: "7:22",
    durationSeconds: 442,
    likes: 26700,
    dislikes: 760,
    image: IMG.net,
  },
  {
    id: "hv-spl-1",
    league: "SPL",
    title: "Al Hilal vs Al Nassr Highlights",
    subtitle: "Riyadh derby thriller packed with superstar moments",
    channel: "My Football News",
    views: "4.2M views",
    ago: "1 day ago",
    duration: "12:04",
    durationSeconds: 724,
    likes: 124000,
    dislikes: 5800,
    image: IMG.trophy,
  },
  {
    id: "hv-spl-2",
    league: "SPL",
    title: "Al Ittihad vs Al Ahli Highlights",
    subtitle: "Jeddah derby atmosphere and clinical finishing",
    channel: "My Football News",
    views: "2.1M views",
    ago: "3 days ago",
    duration: "9:35",
    durationSeconds: 575,
    likes: 64300,
    dislikes: 2100,
    image: IMG.striker,
  },
  {
    id: "hv-spl-3",
    league: "SPL",
    title: "Al Nassr vs Al Shabab Highlights",
    subtitle: "Late free-kick seals dramatic three points in Riyadh",
    channel: "My Football News",
    views: "1.9M views",
    ago: "5 days ago",
    duration: "8:48",
    durationSeconds: 528,
    likes: 57100,
    dislikes: 1900,
    image: IMG.net,
  },
];

const EXTRA_VIDEO_TOPICS = [
  "Extended Match Highlights",
  "Tactical Masterclass & Goals",
  "All Goals & Key Moments",
  "Last-Minute Winner Drama",
  "Derby Day Full Highlights",
  "Title Race Thriller",
];

export function getMoreHighlightVideos(league, batchIndex) {
  const pool = HIGHLIGHT_VIDEOS.filter((v) => v.league === league);
  const source = pool.length > 0 ? pool : HIGHLIGHT_VIDEOS;
  const results = [];
  for (let i = 0; i < 6; i++) {
    const base = source[(i + (batchIndex - 1) * 2) % source.length];
    const suffix = EXTRA_VIDEO_TOPICS[(batchIndex + i) % EXTRA_VIDEO_TOPICS.length];
    const matchName = base.title.replace(/\s*Highlights$/i, "");
    results.push({
      ...base,
      id: `${league.toLowerCase().replace(/\s+/g, "-")}-inf-${batchIndex}-${i}`,
      title: `${matchName} — ${suffix}`,
      ago: `${batchIndex + i + 1} days ago`,
    });
  }
  return results;
}

export const CLUB = { name: "Manchester United News", short: "MU", color: "#da291c" };

export const ARTICLES = [];

export const LOGO_SRC =
  "https://base44.app/api/apps/6af8add573a9324f724228da/files/mp/public/6af8add573a9324f724228da/8a43eba54_my-football-news-logo.png";

const EXTRA_ARTICLES = { trending: [], club: [], latest: [] };

export function matchesCategoryRule(article, categoryOrLabel) {
  if (!article) return false;
  if (!categoryOrLabel) return true;
  if (typeof categoryOrLabel === "string") {
    const label = categoryOrLabel.trim();
    if (!label || label === "Headline") return true;
    const lower = label.toLowerCase();
    return (
      (article.tags || []).some((t) => String(t).toLowerCase() === lower) ||
      String(article.category || "").toLowerCase() === lower ||
      String(article.league || "").toLowerCase().includes(lower) ||
      String(article.title || "").toLowerCase().includes(lower)
    );
  }

  const matchType = categoryOrLabel.matchType || "keyword";
  if (matchType === "all") return true;

  const rawRule = String(categoryOrLabel.matchValue || categoryOrLabel.label || "").trim();
  if (!rawRule) return true;
  const terms = rawRule
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (terms.length === 0) return true;

  const tagsLower = (article.tags || []).map((t) => String(t).toLowerCase());
  const catLower = String(article.category || "").toLowerCase();
  const leagueLower = String(article.league || "").toLowerCase();
  const titleLower = String(article.title || "").toLowerCase();
  const snippetLower = String(article.snippet || "").toLowerCase();
  const sourceLower = String(article.source || "").toLowerCase();
  const labelLower = String(categoryOrLabel.label || "").trim().toLowerCase();

  if (tagsLower.includes(labelLower) || catLower === labelLower) return true;

  if (matchType === "tag") {
    return terms.some((term) => tagsLower.includes(term) || catLower === term);
  }
  if (matchType === "league") {
    return terms.some(
      (term) =>
        leagueLower.includes(term) ||
        titleLower.includes(term) ||
        snippetLower.includes(term) ||
        tagsLower.some((t) => t.includes(term))
    );
  }
  return terms.some(
    (term) =>
      tagsLower.some((t) => t.includes(term)) ||
      catLower.includes(term) ||
      leagueLower.includes(term) ||
      titleLower.includes(term) ||
      snippetLower.includes(term) ||
      sourceLower.includes(term)
  );
}

export function getMoreArticles(sectionOrTab, batchIndex, clubTopic = null, categoryObj = null) {
  const pool =
    sectionOrTab === "club" && clubTopic
      ? getClubNewsArticles(clubTopic, Number.MAX_SAFE_INTEGER)
      : sectionOrTab === "trending"
        ? getAllCachedWebsiteArticles().filter((a) => a.isTrending || a.isFeatured || a.section === "trending")
        : sectionOrTab === "latest"
          ? getAllCachedWebsiteArticles()
          : getTabArticles(categoryObj || sectionOrTab);

  const pageSize = 20;
  const start = Math.max(0, Number(batchIndex) || 1) * pageSize;
  return pool.slice(start, start + pageSize);
}

export function getTabArticles(tabOrCategory) {
  const live = getAllCachedWebsiteArticles();
  if (!tabOrCategory || tabOrCategory === "Headline" || tabOrCategory === "All" || tabOrCategory?.matchType === "all") {
    return live;
  }
  return live.filter((article) => matchesCategoryRule(article, tabOrCategory));
}

export function filterArticles(articles, tab, query) {
  const q = query.trim().toLowerCase();
  return articles.filter((article) => {
    const inTab =
      tab === "Headline" ||
      tab?.matchType === "all" ||
      matchesCategoryRule(article, tab);
    const clubTerms = article.section === "club" ? "manchester united man utd mu" : "";
    const inQuery =
      !q ||
      article.title.toLowerCase().includes(q) ||
      (article.snippet || "").toLowerCase().includes(q) ||
      (article.tags || []).some((tag) => tag.toLowerCase().includes(q)) ||
      clubTerms.includes(q);
    return inTab && inQuery;
  });
}

const DEFAULT_AUTHORS = ["Henry Winter", "Fabrizio Romano", "David Ornstein", "Sam Lee", "Laurie Whitwell"];
const DEFAULT_TIMES = [
  "45s ago",
  "6m ago",
  "19m ago",
  "48m ago",
  "1h ago",
  "2h ago",
  "4h ago",
  "7h ago",
  "1d ago",
  "3d ago",
  "1mo ago",
];

function formatSecondsDuration(diffSec) {
  const sec = Math.max(1, Math.floor(diffSec));
  if (sec < 60) return `${sec}s ago`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${Math.max(1, years)}y ago`;
}

function parseTimestampMs(value) {
  if (!value) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value === "object" && typeof value.seconds === "number") {
    return value.seconds * 1000;
  }
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

export function formatNewsTimeAgo(article) {
  if (!article) return "1h ago";

  const nowPlusGrace = Date.now() + 10 * 60_000;
  const explicit = [
    parseTimestampMs(article.publishedAt),
    parseTimestampMs(article.created_at),
    parseTimestampMs(article.createdAtMs),
    parseTimestampMs(article.createdAt),
  ].filter((n) => n !== null && n <= nowPlusGrace);

  const tsMs =
    explicit.length > 0
      ? Math.min(...explicit)
      : (() => {
          const fallback =
            parseTimestampMs(article.publishedTimestamp) ?? parseTimestampMs(article.updatedAt);
          return fallback !== null && fallback <= nowPlusGrace ? fallback : null;
        })();

  if (tsMs !== null) {
    return formatSecondsDuration((Date.now() - tsMs) / 1000);
  }

  const raw = String(article.timeAgo || article.ago || "").trim();
  if (raw && !/^(live|recently|saved)$/i.test(raw)) {
    if (/^just now$/i.test(raw)) return "15s ago";
    const match = raw.match(/^(\d+)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|mo|mon|month|months|y|yr|yrs|year|years)(?:\s+ago)?$/i);
    if (match) {
      const n = Number(match[1]);
      const unit = match[2].toLowerCase();
      if (unit.startsWith("s")) return `${n}s ago`;
      if (unit === "m" || unit.startsWith("min")) return `${n}m ago`;
      if (unit.startsWith("h")) return `${n}h ago`;
      if (unit.startsWith("d")) return `${n}d ago`;
      if (unit.startsWith("mo")) return `${n}mo ago`;
      if (unit.startsWith("y")) return `${n}y ago`;
    }
    return raw;
  }

  const hash = hashString(article.id || article.title || "news");
  return DEFAULT_TIMES[hash % DEFAULT_TIMES.length];
}

export const TOPIC_CATALOG = [
  { id: "epl-chelsea", clubId: "epl-chelsea", name: "Chelsea", short: "CHE", bg: "#034694", logo: "/assets/clubs/chelsea.png?v=3", type: "club" },
  { id: "laliga-real-madrid", clubId: "laliga-real-madrid", name: "Real Madrid", short: "RMA", bg: "#f5c542", text: "#111", logo: "/assets/clubs/real-madrid.png?v=3", type: "club" },
  { id: "bl-bayern-munich", clubId: "bl-bayern-munich", name: "Bayern Munich", short: "FCB", bg: "#dc052d", logo: "/assets/clubs/bayern-munich.png?v=3", type: "club" },
  { id: "epl-man-utd", clubId: "epl-man-utd", name: "Man Utd", short: "MU", bg: "#da291c", logo: "/assets/clubs/man-utd.png?v=3", type: "club" },
  { id: "epl-arsenal", clubId: "epl-arsenal", name: "Arsenal", short: "ARS", bg: "#ef0107", logo: "/assets/clubs/arsenal.png?v=3", type: "club" },
  { id: "p-bellingham", playerId: "p-1077894", name: "Jude Bellingham", short: "JB", bg: "#374151", avatar: IMG.striker, type: "player" },
];

export const DEFAULT_COMMENTS = [];

function hashString(value = "") {
  return String(value)
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
}

function buildEntitySearchTerms(rawName = "", extraAliases = []) {
  const clean = String(rawName || "")
    .replace(/\s+News$/i, "")
    .trim()
    .toLowerCase();
  const terms = new Set();
  if (clean && clean.length >= 2) terms.add(clean);
  if (clean.includes("manchester united")) {
    terms.add("man utd");
    terms.add("man united");
    terms.add("united");
  } else if (clean.includes("manchester city")) {
    terms.add("man city");
  } else if (clean.includes("tottenham")) {
    terms.add("spurs");
  } else if (clean.includes("fc barcelona")) {
    terms.add("barcelona");
    terms.add("barca");
  } else if (clean.includes("paris saint-germain") || clean === "psg") {
    terms.add("psg");
    terms.add("paris");
  } else if (clean.includes("bayern munich")) {
    terms.add("bayern");
  } else if (clean.includes("wolverhampton")) {
    terms.add("wolves");
  } else if (clean.includes("atletico madrid")) {
    terms.add("atletico");
  } else if (clean.includes("borussia dortmund")) {
    terms.add("dortmund");
  }
  for (const a of extraAliases) {
    const t = String(a || "").trim().toLowerCase();
    if (t.length >= 2) terms.add(t);
  }
  return Array.from(terms);
}

function matchArticlesByTerms(articles, terms) {
  if (!terms.length) return [];
  return articles.filter((art) => {
    const haystack = [
      art.title,
      art.subtitle,
      art.snippet,
      art.category,
      ...(art.clubs || []),
      ...(art.tags || []),
    ]
      .join(" ")
      .toLowerCase();
    return terms.some((t) => haystack.includes(t));
  });
}

export function getClubNewsArticles(club, limit = 12) {
  if (!club) return [];
  const all = getAllCachedWebsiteArticles();
  const terms = buildEntitySearchTerms(club.name, [club.shortName, club.short]);
  const matches = matchArticlesByTerms(all, terms);
  return matches.slice(0, limit).map((art) => ({ ...art, clubTopic: club }));
}

export function getPlayerNewsArticles(player, limit = 12) {
  if (!player) return [];
  const all = getAllCachedWebsiteArticles();
  const fullName = String(player.name || player.shortName || "").trim();
  const parts = fullName.split(/\s+/).filter((p) => p.length >= 4);
  const lastName = parts.length > 1 ? parts[parts.length - 1] : "";
  const directTerms = buildEntitySearchTerms(fullName, [player.shortName, lastName]);
  const directMatches = matchArticlesByTerms(all, directTerms);
  if (directMatches.length > 0) {
    return directMatches.slice(0, limit).map((art) => ({ ...art, playerTopic: player }));
  }
  // If no direct player headline yet, surface real articles mentioning the player's current club
  const clubTerms = buildEntitySearchTerms(player.clubName);
  return matchArticlesByTerms(all, clubTerms)
    .slice(0, limit)
    .map((art) => ({ ...art, playerTopic: player }));
}

export function getMoreClubNewsArticles(club, batch = 1) {
  if (!club) return [];
  const all = getAllCachedWebsiteArticles();
  const terms = buildEntitySearchTerms(club.name, [club.shortName, club.short]);
  const matches = matchArticlesByTerms(all, terms);
  const start = Math.max(0, Number(batch) || 1) * 12;
  return matches.slice(start, start + 12).map((art) => ({ ...art, clubTopic: club }));
}

export function getMorePlayerNewsArticles(player, batch = 1) {
  if (!player) return [];
  const all = getAllCachedWebsiteArticles();
  const fullName = String(player.name || player.shortName || "").trim();
  const parts = fullName.split(/\s+/).filter((p) => p.length >= 4);
  const lastName = parts.length > 1 ? parts[parts.length - 1] : "";
  const directTerms = buildEntitySearchTerms(fullName, [player.shortName, lastName]);
  let matches = matchArticlesByTerms(all, directTerms);
  if (matches.length === 0) {
    matches = matchArticlesByTerms(all, buildEntitySearchTerms(player.clubName));
  }
  const start = Math.max(0, Number(batch) || 1) * 12;
  return matches.slice(start, start + 12).map((art) => ({ ...art, playerTopic: player }));
}

export function getClubMatchesAndStats(club) {
  const seed = hashString(club?.id || club?.name || "club");
  const rivals = [
    "Arsenal",
    "Liverpool",
    "Real Madrid",
    "FC Barcelona",
    "Bayern Munich",
    "AC Milan",
    "PSG",
    "Al Hilal",
  ].filter((n) => n.toLowerCase() !== (club?.name || "").toLowerCase());

  const opp1 = rivals[seed % rivals.length];
  const opp2 = rivals[(seed + 2) % rivals.length];
  const opp3 = rivals[(seed + 4) % rivals.length];

  const wins = 11 + (seed % 8);
  const draws = 3 + (seed % 4);
  const losses = 2 + (seed % 4);
  const played = wins + draws + losses;

  return {
    position: 1 + (seed % 6),
    points: wins * 3 + draws,
    form: ["W", "W", "D", "W", seed % 2 === 0 ? "W" : "L"],
    fixtures: [
      {
        id: "fx-1",
        status: "FT",
        home: club.name,
        away: opp1,
        score: `${2 + (seed % 2)} - ${seed % 2}`,
        competition: club.league || "League",
        date: "Last Match",
      },
      {
        id: "fx-2",
        status: "Upcoming",
        home: opp2,
        away: club.name,
        score: "vs",
        competition: club.league || "League",
        date: "Sat · 15:00",
      },
      {
        id: "fx-3",
        status: "Upcoming",
        home: club.name,
        away: opp3,
        score: "vs",
        competition: "Cup Tie",
        date: "Wed · 20:00",
      },
    ],
    stats: [
      { label: "Played", value: String(played) },
      { label: "Wins", value: String(wins) },
      { label: "Draws / Losses", value: `${draws} / ${losses}` },
      { label: "Goals Scored", value: String(wins * 2 + 8) },
      { label: "Clean Sheets", value: String(6 + (seed % 6)) },
      { label: "Avg Possession", value: `${52 + (seed % 12)}%` },
    ],
  };
}

export function getPlayerStatsAndProfile(player) {
  const seed = hashString(player?.id || player?.name || "player");
  if (player?.memberType === "staff") {
    const clubName = player.clubName || "Club";
    return {
      stats: [
        { label: "Role", value: player.staffRole || "Club Executive" },
        { label: "Club", value: clubName },
        { label: "League", value: player.league || "Top Flight" },
        { label: "Department", value: "Executive & Board" },
        { label: "Nationality", value: player.nationality || "International" },
        { label: "Status", value: "Active" },
      ],
      bio: [
        { label: "Role", value: player.staffRole || "Club Executive" },
        { label: "Club", value: clubName },
        { label: "League", value: player.league || "Top Flight" },
        { label: "Nationality", value: player.nationality || "International" },
      ],
    };
  }
  if (player?.isManager || player?.memberType === "coach") {
    const cs = player?.coachStats;
    const matches = cs?.matches || 28 + (seed % 14);
    const wins = cs?.wins ?? 16 + (seed % 9);
    const draws = cs?.draws ?? Math.max(2, Math.round((matches - wins) * 0.45));
    const losses = cs?.losses ?? Math.max(0, matches - wins - draws);
    const winPct =
      cs?.winPercentage != null ? `${Math.round(cs.winPercentage)}%` : `${Math.round((wins / Math.max(1, matches)) * 100)}%`;
    const ppg =
      cs?.pointsPerGame != null ? Number(cs.pointsPerGame).toFixed(2) : ((wins * 3 + draws) / Math.max(1, matches)).toFixed(2);

    return {
      stats: [
        { label: "Matches", value: String(matches) },
        { label: "Wins", value: String(wins) },
        { label: "Draws / Losses", value: `${draws} / ${losses}` },
        { label: "Win Rate", value: winPct },
        { label: "Points / Game", value: ppg },
        { label: "Role", value: player.staffRole || "Head Coach" },
      ],
      bio: [
        { label: "Role", value: player.staffRole || "Head Coach" },
        { label: "Club", value: player.clubName || "First Team" },
        { label: "League", value: player.league || "Top Flight" },
        { label: "Nationality", value: player.nationality || "International" },
      ],
    };
  }

  const apps = 20 + (seed % 14);
  const goals = player?.position === "GK" ? 0 : 4 + (seed % 16);
  const assists = player?.position === "GK" ? 1 : 2 + (seed % 9);
  return {
    stats: [
      { label: "Appearances", value: String(apps) },
      { label: "Goals", value: String(goals) },
      { label: "Assists", value: String(assists) },
      { label: "Avg Rating", value: (7.1 + ((seed % 8) * 0.1)).toFixed(1) },
      { label: "Minutes", value: String(apps * 78) },
      { label: "Key Passes", value: String(18 + (seed % 26)) },
    ],
    bio: [
      { label: "Position", value: player?.position || "Forward" },
      { label: "Club", value: player?.clubName || "First Team" },
      { label: "League", value: player?.league || "Top Flight" },
      { label: "Shirt Number", value: player?.shirtNumber ? `#${player.shirtNumber}` : "First Team" },
      { label: "Nationality", value: player?.nationality || "International" },
    ],
  };
}

function sanitizePublicationLabel(raw) {
  const value = String(raw || "").trim();
  if (!value || /ai\s*news\s*desk/i.test(value)) {
    return "My Football News";
  }
  return value;
}

function normalizeTopicText(raw = "") {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-–—_./'’]+/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countNormalizedOccurrences(normHaystack, normTerm, cap = 5) {
  if (!normHaystack || !normTerm || normTerm.length < 3) return 0;
  const re = new RegExp(`\\b${escapeRegex(normTerm)}\\b`, "g");
  let count = 0;
  while (re.exec(normHaystack) !== null) {
    count += 1;
    if (count >= cap) break;
  }
  return count;
}

const NON_FOOTBALL_SOURCE_RE =
  /boxingscene|ringmagazine|mmafighting|sherdog|espn\s*mma|\bufc\b|\bnba\b|\bnfl\b|\bmlb\b|\bnhl\b|formula\s*1|\bf1\b|cricket|tennis|golf|rugby/i;

const COMBAT_OR_OTHER_SPORT_RE =
  /\b(boxing|boxer|welterweight|heavyweight|middleweight|lightweight|featherweight|cruiserweight|super middleweight|knockout|ko|tko|uppercut|wbc|wba|ibf|wbo|bout|title fight|ringside|promoter|unification|mma|ufc|octagon|grand prix|wicket|inning|touchdown|slam dunk|quarterback|home run)\b/;

const FOOTBALL_CONTEXT_RE =
  /\b(football|soccer|premier league|epl|champions league|ucl|europa league|conference league|la liga|serie a|bundesliga|ligue 1|saudi pro league|super cup|world cup|fa cup|carabao|efl|copa del rey|mls|striker|midfielder|defender|goalkeeper|winger|full back|penalty|free kick|hat trick|clean sheet|transfer window|signed for|loan deal|manager|head coach|fixture|kick off|goals?)\b/;

function isNonFootballArticle(article, normTitle, normLead) {
  const meta = `${article?.sourceName || ""} ${article?.source || ""} ${article?.sourceUrl || ""} ${article?.category || ""}`;
  if (NON_FOOTBALL_SOURCE_RE.test(meta)) return true;
  const head = `${normTitle} ${normLead}`;
  return COMBAT_OR_OTHER_SPORT_RE.test(head) && !FOOTBALL_CONTEXT_RE.test(head);
}

// Clubs whose bare normalized name is a common English word or ambiguous substring
const AMBIGUOUS_SINGLE_WORD_CLUBS = new Set(["nice"]);

const CLUB_SAFE_ALIAS_MAP = new Map([
  ["manchester united", ["manchester united", "man utd", "man united"]],
  ["man utd", ["man utd", "man united", "manchester united"]],
  ["manchester city", ["manchester city", "man city"]],
  ["man city", ["man city", "manchester city"]],
  ["tottenham", ["tottenham", "tottenham hotspur", "spurs"]],
  ["tottenham hotspur", ["tottenham", "tottenham hotspur", "spurs"]],
  ["fc barcelona", ["fc barcelona", "barcelona", "barca"]],
  ["barcelona", ["barcelona", "fc barcelona", "barca"]],
  ["paris saint germain", ["paris saint germain", "psg"]],
  ["psg", ["psg", "paris saint germain"]],
  ["bayern munich", ["bayern munich", "bayern"]],
  ["wolverhampton", ["wolverhampton", "wolverhampton wanderers", "wolves"]],
  ["wolves", ["wolves", "wolverhampton", "wolverhampton wanderers"]],
  ["atletico madrid", ["atletico madrid", "atletico"]],
  ["borussia dortmund", ["borussia dortmund", "dortmund"]],
  ["juventus", ["juventus", "juve"]],
  ["inter milan", ["inter milan", "internazionale"]],
  ["ac milan", ["ac milan"]],
  ["nottingham forest", ["nottingham forest", "nottm forest"]],
  ["west ham", ["west ham", "west ham united"]],
  ["west ham united", ["west ham", "west ham united"]],
  ["crystal palace", ["crystal palace"]],
  ["aston villa", ["aston villa"]],
  ["newcastle", ["newcastle", "newcastle united"]],
  ["newcastle united", ["newcastle", "newcastle united"]],
  ["brighton", ["brighton", "brighton hove albion"]],
  ["leeds united", ["leeds united", "leeds"]],
  ["nice", ["ogc nice"]],
  ["al nassr", ["al nassr", "al nassr fc"]],
  ["al ahli", ["al ahli", "al ahli sfc", "al ahli saudi"]],
  ["al hilal", ["al hilal", "al hilal sfc"]],
  ["al ittihad", ["al ittihad", "al ittihad club"]],
  ["al shabab", ["al shabab"]],
  ["al ettifaq", ["al ettifaq"]],
  ["sporting cp", ["sporting cp", "sporting lisbon"]],
  ["atletico", ["atletico madrid", "atletico"]],
  ["athletic club", ["athletic club", "athletic bilbao"]],
  ["real betis", ["real betis", "betis"]],
  ["real sociedad", ["real sociedad"]],
  ["rb leipzig", ["rb leipzig", "leipzig"]],
  ["bayer leverkusen", ["bayer leverkusen", "leverkusen"]],
  ["eintracht frankfurt", ["eintracht frankfurt", "frankfurt"]],
  ["inter miami", ["inter miami"]],
]);

function buildSafeClubAliases(club) {
  const normName = normalizeTopicText(club?.name || "");
  const normShort = normalizeTopicText(club?.shortName || "");
  const terms = new Set();
  if (CLUB_SAFE_ALIAS_MAP.has(normName)) {
    for (const a of CLUB_SAFE_ALIAS_MAP.get(normName)) terms.add(a);
  } else if (normName && !AMBIGUOUS_SINGLE_WORD_CLUBS.has(normName)) {
    terms.add(normName);
    const stripped = normName.replace(/^(fc|cf|sc|afc|ac|as|ssc|rc|rcd|cd|ud|sd)\s+/, "");
    if (
      stripped.length >= 5 &&
      stripped !== "milan" &&
      stripped !== "madrid" &&
      stripped !== "united" &&
      stripped !== "city" &&
      !AMBIGUOUS_SINGLE_WORD_CLUBS.has(stripped)
    ) {
      terms.add(stripped);
    }
  }
  if (normShort && normShort.length >= 5 && !AMBIGUOUS_SINGLE_WORD_CLUBS.has(normShort)) {
    terms.add(normShort);
  }
  return Array.from(terms).filter((t) => t.length >= 3);
}

// Fallback index of globally recognized footballers (used seamlessly before IndexedDB finishes hydrating)
const STAR_PLAYERS_FALLBACK = [
  { id: "p-cristiano-ronaldo", name: "Cristiano Ronaldo", short: "CR", bg: "#facc15", aliases: ["cristiano ronaldo", "ronaldo"] },
  { id: "p-lionel-messi", name: "Lionel Messi", short: "LM", bg: "#ec4899", aliases: ["lionel messi", "messi"] },
  { id: "p-kylian-mbappe", name: "Kylian Mbappé", short: "KM", bg: "#1e293b", aliases: ["kylian mbappe", "mbappe"] },
  { id: "p-erling-haaland", name: "Erling Haaland", short: "EH", bg: "#38bdf8", aliases: ["erling haaland", "haaland"] },
  { id: "p-jude-bellingham", name: "Jude Bellingham", short: "JB", bg: "#374151", aliases: ["jude bellingham", "bellingham"] },
  { id: "p-vinicius-jr", name: "Vinicius Jr", short: "VJ", bg: "#1e293b", aliases: ["vinicius jr", "vinicius junior", "vinicius"] },
  { id: "p-lamine-yamal", name: "Lamine Yamal", short: "LY", bg: "#a50044", aliases: ["lamine yamal", "yamal"] },
  { id: "p-mohamed-salah", name: "Mohamed Salah", short: "MS", bg: "#dc2626", aliases: ["mohamed salah", "mo salah", "salah"] },
  { id: "p-sadio-mane", name: "Sadio Mané", short: "SM", bg: "#facc15", aliases: ["sadio mane"] },
  { id: "p-neymar-jr", name: "Neymar Jr", short: "NJ", bg: "#1e293b", aliases: ["neymar jr", "neymar"] },
  { id: "p-harry-kane", name: "Harry Kane", short: "HK", bg: "#dc052d", aliases: ["harry kane"] },
  { id: "p-bukayo-saka", name: "Bukayo Saka", short: "BS", bg: "#ef0107", aliases: ["bukayo saka", "saka"] },
  { id: "p-cole-palmer", name: "Cole Palmer", short: "CP", bg: "#034694", aliases: ["cole palmer"] },
  { id: "p-victor-osimhen", name: "Victor Osimhen", short: "VO", bg: "#dc2626", aliases: ["victor osimhen", "osimhen"] },
  { id: "p-karim-benzema", name: "Karim Benzema", short: "KB", bg: "#f59e0b", aliases: ["karim benzema", "benzema"] },
  { id: "p-robert-lewandowski", name: "Robert Lewandowski", short: "RL", bg: "#a50044", aliases: ["robert lewandowski", "lewandowski"] },
  { id: "p-luka-modric", name: "Luka Modrić", short: "LM", bg: "#1e293b", aliases: ["luka modric", "modric"] },
  { id: "p-bruno-fernandes", name: "Bruno Fernandes", short: "BF", bg: "#da291c", aliases: ["bruno fernandes"] },
  { id: "p-marcus-rashford", name: "Marcus Rashford", short: "MR", bg: "#da291c", aliases: ["marcus rashford", "rashford"] },
  { id: "p-phil-foden", name: "Phil Foden", short: "PF", bg: "#38bdf8", aliases: ["phil foden", "foden"] },
  { id: "p-rodri", name: "Rodri", short: "RO", bg: "#38bdf8", aliases: ["rodri"] },
  { id: "p-kevin-de-bruyne", name: "Kevin De Bruyne", short: "KD", bg: "#38bdf8", aliases: ["kevin de bruyne", "de bruyne"] },
  { id: "p-martin-odegaard", name: "Martin Ødegaard", short: "MO", bg: "#ef0107", aliases: ["martin odegaard", "odegaard"] },
  { id: "p-declan-rice", name: "Declan Rice", short: "DR", bg: "#ef0107", aliases: ["declan rice"] },
  { id: "p-pedri", name: "Pedri", short: "PE", bg: "#a50044", aliases: ["pedri"] },
  { id: "p-gavi", name: "Gavi", short: "GA", bg: "#a50044", aliases: ["gavi"] },
  { id: "p-raphinha", name: "Raphinha", short: "RA", bg: "#a50044", aliases: ["raphinha"] },
  { id: "p-jamal-musiala", name: "Jamal Musiala", short: "JM", bg: "#dc052d", aliases: ["jamal musiala", "musiala"] },
  { id: "p-florian-wirtz", name: "Florian Wirtz", short: "FW", bg: "#dc052d", aliases: ["florian wirtz", "wirtz"] },
  { id: "p-ousmane-dembele", name: "Ousmane Dembélé", short: "OD", bg: "#004170", aliases: ["ousmane dembele", "dembele"] },
  { id: "p-alexander-isak", name: "Alexander Isak", short: "AI", bg: "#111827", aliases: ["alexander isak", "isak"] },
  { id: "p-antoine-griezmann", name: "Antoine Griezmann", short: "AG", bg: "#cb3524", aliases: ["antoine griezmann", "griezmann"] },
  { id: "p-paulo-dybala", name: "Paulo Dybala", short: "PD", bg: "#8e1f2f", aliases: ["paulo dybala", "dybala"] },
  { id: "p-ivan-toney", name: "Ivan Toney", short: "IT", bg: "#047857", aliases: ["ivan toney"] },
  { id: "p-marquinhos", name: "Marquinhos", short: "MA", bg: "#004170", aliases: ["marquinhos"] },
  { id: "p-trent-alexander-arnold", name: "Trent Alexander-Arnold", short: "TA", bg: "#dc2626", aliases: ["trent alexander arnold", "alexander arnold"] },
  { id: "p-virgil-van-dijk", name: "Virgil van Dijk", short: "VD", bg: "#dc2626", aliases: ["virgil van dijk", "van dijk"] },
  { id: "p-son-heung-min", name: "Son Heung-min", short: "SH", bg: "#132257", aliases: ["son heung min"] },
  { id: "p-lautaro-martinez", name: "Lautaro Martínez", short: "LM", bg: "#010e80", aliases: ["lautaro martinez"] },
  { id: "p-rafael-leao", name: "Rafael Leão", short: "RL", bg: "#fb090b", aliases: ["rafael leao"] },
  { id: "p-michael-olise", name: "Michael Olise", short: "MO", bg: "#dc052d", aliases: ["michael olise", "olise"] },
  { id: "p-nico-williams", name: "Nico Williams", short: "NW", bg: "#ee2523", aliases: ["nico williams"] },
  { id: "p-viktor-gyokeres", name: "Viktor Gyökeres", short: "VG", bg: "#008057", aliases: ["viktor gyokeres", "gyokeres"] },
  { id: "p-marcus-thuram", name: "Marcus Thuram", short: "MT", bg: "#010e80", aliases: ["marcus thuram"] },
  { id: "p-enrique", name: "Luis Enrique", short: "LE", bg: "#004170", aliases: ["luis enrique"] },
  { id: "p-endrick", name: "Endrick", short: "EN", bg: "#1e293b", aliases: ["endrick"] },
  { id: "p-bernardo-silva", name: "Bernardo Silva", short: "BS", bg: "#38bdf8", aliases: ["bernardo silva"] },
  { id: "p-julian-alvarez", name: "Julián Álvarez", short: "JA", bg: "#cb3524", aliases: ["julian alvarez"] },
  { id: "p-omar-marmoush", name: "Omar Marmoush", short: "OM", bg: "#38bdf8", aliases: ["omar marmoush", "marmoush"] },
  { id: "p-khvicha-kvaratskhelia", name: "Khvicha Kvaratskhelia", short: "KK", bg: "#004170", aliases: ["kvaratskhelia"] },
  { id: "p-achraf-hakimi", name: "Achraf Hakimi", short: "AH", bg: "#004170", aliases: ["achraf hakimi", "hakimi"] },
  { id: "p-alejandro-garnacho", name: "Alejandro Garnacho", short: "AG", bg: "#da291c", aliases: ["alejandro garnacho", "garnacho"] },
  { id: "p-dominic-solanke", name: "Dominic Solanke", short: "DS", bg: "#132257", aliases: ["dominic solanke", "solanke"] },
];

const UNAMBIGUOUS_STAR_ALIASES = new Map();
for (const sp of STAR_PLAYERS_FALLBACK) {
  for (const al of sp.aliases) {
    UNAMBIGUOUS_STAR_ALIASES.set(al, normalizeTopicText(sp.name));
  }
}

let cachedClubAliases = null;
function getIndexedClubAliases() {
  if (cachedClubAliases) return cachedClubAliases;
  cachedClubAliases = ALL_FOLLOW_CLUBS.map((club) => ({
    club,
    aliases: buildSafeClubAliases(club),
  })).filter((entry) => entry.aliases.length > 0);
  return cachedClubAliases;
}

let cachedPlayerIndexSize = -1;
let cachedPlayerIndex = [];
function getIndexedPlayersForTopics() {
  let offlineList = [];
  try {
    offlineList = getAllOfflinePlayers() || [];
  } catch {
    offlineList = [];
  }
  if (offlineList.length === cachedPlayerIndexSize && cachedPlayerIndex.length > 0) {
    return cachedPlayerIndex;
  }

  const byNormName = new Map();

  // Seed canonical star fallback first so famous players always match even before IDB hydrates
  for (const sp of STAR_PLAYERS_FALLBACK) {
    const normFull = normalizeTopicText(sp.name);
    byNormName.set(normFull, {
      id: sp.id,
      playerId: sp.id,
      playerData: null,
      name: sp.name,
      short: sp.short,
      bg: sp.bg,
      avatar: "",
      type: "player",
      aliases: sp.aliases.map(normalizeTopicText).filter((a) => a.length >= 4),
      hotRank: 500,
    });
  }

  // Upgrade & expand with real player profiles from offlinePlayerStore
  for (const p of offlineList) {
    if (!p || !p.id || !p.name) continue;
    const normFull = normalizeTopicText(p.name);
    if (!normFull || normFull.length < 5) continue;
    const parts = normFull.split(" ").filter(Boolean);
    const existing = byNormName.get(normFull);
    const aliasSet = new Set(existing?.aliases || []);
    aliasSet.add(normFull);
    // Allow full name + any canonical safe alias bound to this star
    for (const [starAlias, starTarget] of UNAMBIGUOUS_STAR_ALIASES.entries()) {
      if (starTarget === normFull) {
        aliasSet.add(starAlias);
      }
    }
    const shortName = String(p.shortName || "").trim();
    const normShort = normalizeTopicText(shortName);
    if (normShort.length >= 6 && parts.length >= 2) {
      aliasSet.add(normShort);
    }

    // Only index players who have a two-word+ name or are a known single-name star
    if (parts.length < 2 && !existing) continue;

    byNormName.set(normFull, {
      id: p.id,
      playerId: p.id,
      playerData: p,
      name: p.name,
      short: (shortName || p.name || "PL").slice(0, 2).toUpperCase(),
      bg: p.clubColor || existing?.bg || "#1E40AF",
      avatar: p.photoUrl || existing?.avatar || "",
      type: "player",
      aliases: Array.from(aliasSet).filter((a) => a.length >= 4),
      hotRank: Number(p.hotRank) || (existing?.hotRank || 0),
    });
  }

  cachedPlayerIndexSize = offlineList.length;
  cachedPlayerIndex = Array.from(byNormName.values());
  return cachedPlayerIndex;
}

function scoreAliasesAgainstArticle(aliases, normTitle, normLead, normBody, explicitTagSet, isExplicitClubOrPlayerTag = false) {
  let titleHits = 0;
  let leadHits = 0;
  let bodyHits = 0;
  let tagMatched = false;

  for (const alias of aliases) {
    if (countNormalizedOccurrences(normTitle, alias, 1) > 0) titleHits = 1;
    if (countNormalizedOccurrences(normLead, alias, 1) > 0) leadHits = 1;
    bodyHits = Math.max(bodyHits, countNormalizedOccurrences(normBody, alias, 5));
    if (isExplicitClubOrPlayerTag && explicitTagSet.has(alias)) tagMatched = true;
  }

  const mentionedInText = titleHits > 0 || leadHits > 0 || bodyHits > 0;
  // Never emit a topic solely from an API tag unless it is actually mentioned in the article text
  if (!mentionedInText) return 0;

  let score = 0;
  if (titleHits > 0) score += 10;
  if (leadHits > 0) score += 6;
  score += bodyHits * 2;
  if (tagMatched) score += 3;
  return score;
}

function resolveArticleTopics(article, lead, paragraphs) {
  const normTitle = normalizeTopicText(article?.title || "");
  const normLead = normalizeTopicText(lead || "");
  const normBody = normalizeTopicText(
    (Array.isArray(paragraphs) ? paragraphs : []).join(" ")
  );

  // Strictly block football clubs/players from appearing under non-football news (e.g. BoxingScene)
  if (isNonFootballArticle(article, normTitle, normLead)) {
    return [];
  }

  const explicitClubTagSet = new Set(
    [
      ...(Array.isArray(article?.clubs) ? article.clubs : []),
      ...(Array.isArray(article?.tags) ? article.tags : []),
    ]
      .map(normalizeTopicText)
      .filter(Boolean)
  );

  const explicitPlayerTagSet = new Set(
    (Array.isArray(article?.players) ? article.players : [])
      .map((p) => normalizeTopicText(typeof p === "string" ? p : p?.name || ""))
      .filter(Boolean)
  );

  const scoredTopics = [];
  const seenIds = new Set();

  const pushScored = (topic, score) => {
    if (!topic || !topic.id || seenIds.has(topic.id)) return;
    seenIds.add(topic.id);
    scoredTopics.push({ topic, score });
  };

  // Honour explicit navigation context topic only if mentioned in the text
  if (article?.clubTopic?.id && article?.clubTopic?.name) {
    const c = article.clubTopic;
    const clubAliases = buildSafeClubAliases(c);
    const s = scoreAliasesAgainstArticle(
      clubAliases,
      normTitle,
      normLead,
      normBody,
      explicitClubTagSet,
      true
    );
    if (s >= 6) {
      pushScored(
        {
          id: c.id,
          clubId: c.id,
          name: c.name,
          short: (c.short || c.name || "CL").slice(0, 3).toUpperCase(),
          bg: c.color || "#1E1E1E",
          logo: c.logo,
          type: "club",
        },
        s + 2
      );
    }
  }

  if (article?.playerTopic?.id && (article?.playerTopic?.name || article?.playerTopic?.shortName)) {
    const p = article.playerTopic;
    const pName = String(p.name || p.shortName || "").trim();
    const normP = normalizeTopicText(pName);
    const s = scoreAliasesAgainstArticle(
      normP ? [normP] : [],
      normTitle,
      normLead,
      normBody,
      explicitPlayerTagSet,
      true
    );
    if (s >= 6) {
      pushScored(
        {
          id: p.id,
          playerId: p.id,
          playerData: p,
          name: pName,
          short: (p.shortName || pName || "PL").slice(0, 2).toUpperCase(),
          bg: p.clubColor || "#1E40AF",
          avatar: p.photoUrl,
          type: "player",
        },
        s + 2
      );
    }
  }

  // Score all clubs across ALL_FOLLOW_CLUBS (no league-order bias!)
  const clubCandidates = [];
  for (const { club, aliases } of getIndexedClubAliases()) {
    if (seenIds.has(club.id)) continue;
    const score = scoreAliasesAgainstArticle(
      aliases,
      normTitle,
      normLead,
      normBody,
      explicitClubTagSet,
      true
    );
    if (score >= 6) {
      clubCandidates.push({
        score,
        topic: {
          id: club.id,
          clubId: club.id,
          name: club.name,
          short: (club.short || club.name || "CL").slice(0, 3).toUpperCase(),
          bg: club.color || "#1E1E1E",
          logo: club.logo,
          type: "club",
        },
      });
    }
  }
  clubCandidates.sort((a, b) => b.score - a.score);
  for (const c of clubCandidates.slice(0, 4)) {
    pushScored(c.topic, c.score);
  }

  // Score all players from offlinePlayerStore + curated global star fallback
  const playerCandidates = [];
  const indexedPlayers = getIndexedPlayersForTopics();
  for (const entry of indexedPlayers) {
    if (seenIds.has(entry.id)) continue;
    const score = scoreAliasesAgainstArticle(
      entry.aliases,
      normTitle,
      normLead,
      normBody,
      explicitPlayerTagSet,
      true
    );
    if (score >= 6) {
      playerCandidates.push({
        score,
        hotRank: entry.hotRank || 0,
        topic: {
          id: entry.id,
          playerId: entry.playerId,
          playerData: entry.playerData,
          name: entry.name,
          short: entry.short,
          bg: entry.bg,
          avatar: entry.avatar,
          type: "player",
        },
      });
    }
  }

  // Include explicit article.players entries that are actually mentioned in the text
  if (Array.isArray(article?.players)) {
    for (const p of article.players) {
      const pName = typeof p === "string" ? p.trim() : String(p?.name || "").trim();
      const normP = normalizeTopicText(pName);
      if (!pName || normP.length < 4) continue;
      const pid =
        typeof p === "object" && p?.id
          ? p.id
          : `p-${normP.replace(/\s+/g, "-")}`;
      if (seenIds.has(pid)) continue;
      const score = scoreAliasesAgainstArticle(
        [normP],
        normTitle,
        normLead,
        normBody,
        explicitPlayerTagSet,
        true
      );
      if (score >= 6) {
        playerCandidates.push({
          score,
          hotRank: 0,
          topic: {
            id: pid,
            playerId: pid,
            playerData: typeof p === "object" ? p : { id: pid, name: pName },
            name: pName,
            short: pName.slice(0, 2).toUpperCase(),
            bg: (typeof p === "object" && p?.clubColor) || "#1E40AF",
            avatar: typeof p === "object" ? p?.photoUrl || p?.avatar : "",
            type: "player",
          },
        });
      }
    }
  }

  playerCandidates.sort((a, b) => b.score - a.score || b.hotRank - a.hotRank);
  for (const p of playerCandidates.slice(0, 4)) {
    pushScored(p.topic, p.score);
  }

  // Final sort by relevance score descending, capped at 6 topics
  scoredTopics.sort((a, b) => b.score - a.score);
  return scoredTopics.slice(0, 6).map((x) => x.topic);
}

export function getArticleDetails(article) {
  const hash = hashString(article?.id || "");
  const rawAuthor = article?.author || article?.source || "";
  const author = sanitizePublicationLabel(rawAuthor);
  const timeAgo = formatNewsTimeAgo(article);
  const lead =
    article?.snippet && article.snippet.trim().length > 0
      ? article.snippet
      : "";

  const paragraphs = Array.isArray(article?.paragraphs)
    ? article.paragraphs.filter((p) => typeof p === "string" && p.trim().length > 0)
    : Array.isArray(article?.body)
      ? article.body.filter((p) => typeof p === "string" && p.trim().length > 0)
      : [];

  const topics = resolveArticleTopics(article || {}, lead, paragraphs);

  const baseReactions = {
    fiery: 890 + (hash % 90),
    masterclass: 410 + (hash % 60),
    shocker: 120 + (hash % 40),
    love: 620 + (hash % 80),
    respect: 750 + (hash % 70),
  };

  return {
    author,
    timeAgo,
    lead,
    paragraphs,
    topics,
    baseReactions,
  };
}

export function getRelatedArticles(currentArticle) {
  const pool = getAllCachedWebsiteArticles().filter(
    (a) => a && a.id && a.id !== currentArticle?.id
  );
  const targetCat = String(currentArticle?.category || "").toLowerCase();
  const sameCategory = targetCat
    ? pool.filter((a) => String(a.category || "").toLowerCase() === targetCat)
    : [];
  const sameSection = pool.filter(
    (a) => a.section === currentArticle?.section && !sameCategory.includes(a)
  );
  const others = pool.filter((a) => !sameCategory.includes(a) && !sameSection.includes(a));
  return [...sameCategory, ...sameSection, ...others].slice(0, 4);
}

export function getEntityInfoRows(entity, isPlayer = false) {
  if (!entity) return [];
  const seed = hashString(entity.id || entity.name || "entity");
  if (isPlayer) {
    if (entity.memberType === "staff") {
      return [
        { label: "Full Name", value: entity.name || entity.shortName },
        { label: "Role", value: entity.staffRole || "Club Executive" },
        { label: "Current Club", value: entity.clubName || "First Team" },
        { label: "Competition", value: entity.league || "Top Flight" },
        { label: "Department", value: "Board & Leadership" },
        { label: "Nationality", value: entity.nationality || "International" },
        { label: "Status", value: "Active" },
      ];
    }
    const isCoach = Boolean(entity.isManager || entity.memberType === "coach");
    return [
      { label: "Full Name", value: entity.name || entity.shortName },
      { label: "Role", value: isCoach ? entity.staffRole || "Head Coach" : entity.position || "Forward" },
      { label: "Current Club", value: entity.clubName || "First Team" },
      { label: "Competition", value: entity.league || "Top Flight" },
      {
        label: isCoach ? "Department" : "Shirt Number",
        value: isCoach ? "Technical Staff" : entity.shirtNumber ? `#${entity.shirtNumber}` : "First Team",
      },
      { label: "Nationality", value: entity.nationality || "International" },
      { label: "Availability", value: entity.injured ? "Injured" : seed % 5 === 0 ? "Match Fit" : "Active" },
    ];
  }

  const clubInfo = getClubMatchesAndStats(entity);
  return [
    { label: "Club", value: entity.name },
    { label: "League", value: entity.league || "Top Flight" },
    { label: "League Position", value: `#${clubInfo.position} (${clubInfo.points} pts)` },
    { label: "Home Ground", value: `${entity.name} Stadium` },
    { label: "Matches Played", value: clubInfo.stats[0]?.value || "18" },
    { label: "Recent Form", value: clubInfo.form.join(" · ") },
  ];
}

export function getEntityTransferData(entity, isPlayer = false) {
  if (!entity) return { summary: [], articles: [] };
  const seed = hashString(entity.id || entity.name || "transfer");
  const name = entity.name || entity.shortName;

  if (isPlayer) {
    const clubName = entity.clubName || "Current Club";
    const expiryYear = 2027 + (seed % 4);
    const isNonPlayer = entity.memberType === "staff" || entity.memberType === "coach" || entity.isManager;
    const valuation = entity.marketValue > 0 ? `€${Math.round(entity.marketValue / 1_000_000)}M` : `€${35 + (seed % 85)}M`;
    return {
      summary: [
        { label: entity.memberType === "staff" ? "Governance Term" : "Contract Until", value: `June ${expiryYear}` },
        {
          label: isNonPlayer ? "Role" : "Estimated Value",
          value: isNonPlayer ? entity.staffRole || "Coaching Staff" : valuation,
        },
        {
          label: isNonPlayer ? "Department" : "Transfer Status",
          value: entity.memberType === "staff" ? "Club Executive" : isNonPlayer ? "Technical Area" : "First-Team Squad",
        },
        { label: "Club Stance", value: `${clubName} Core Member` },
      ],
      articles: [
        {
          id: `tr-p-${entity.id}-0`,
          section: "club",
          title: isNonPlayer
            ? `Club Direction: ${name}'s ongoing work behind the scenes at ${clubName}`
            : `Transfer Watch: Where ${name} stands ahead of the upcoming window at ${clubName}`,
          snippet: `Senior decision-makers at ${clubName} have outlined their long-term plans with ${name}.`,
          image: IMG.trophy,
          comments: 41 + (seed % 37),
          fires: 4,
          tags: ["Transfers", "Official"],
          playerTopic: entity,
        },
        {
          id: `tr-p-${entity.id}-1`,
          section: "club",
          title: isNonPlayer
            ? `${clubName} Planning: ${name} aligns strategy for domestic and European targets`
            : `Contract & Valuation Update: ${name} drawing scouting interest across top leagues`,
          snippet: `Club officials remain aligned over future priorities and squad stability.`,
          image: IMG.striker,
          comments: 28 + (seed % 26),
          fires: 3,
          tags: ["Transfers"],
          playerTopic: entity,
        },
      ],
    };
  }

  const targets = ["Midfield Anchor", "Left-Sided Defender", "Wide Forward", "No. 9 Striker"];
  const targetRole = targets[seed % targets.length];
  return {
    summary: [
      { label: "Top Priority", value: targetRole },
      { label: "Window Focus", value: "2-3 First-Team Additions" },
      { label: "Contract Talks", value: "2 Core Extensions Active" },
      { label: "Scout Activity", value: `${entity.league || "Europe"} & South America` },
    ],
    articles: [
      {
        id: `tr-c-${entity.id}-0`,
        section: "club",
        title: `${name} shortlist ${targetRole.toLowerCase()} options as recruitment chiefs finalize targets`,
        snippet: `Sporting directors at ${name} are accelerating background checks ahead of transfer talks.`,
        image: IMG.striker,
        comments: 56 + (seed % 44),
        fires: 4,
        tags: ["Transfers", "Rumours"],
        clubTopic: entity,
      },
      {
        id: `tr-c-${entity.id}-1`,
        section: "club",
        title: `Inside ${name}'s window strategy: Squad balance, outgoings, and academy promotions`,
        snippet: `Boardroom sources indicate disciplined spending paired with key renewals.`,
        image: IMG.stadium,
        comments: 34 + (seed % 29),
        fires: 3,
        tags: ["Transfers", "Official"],
        clubTopic: entity,
      },
    ],
  };
}
