import { getAllOfflinePlayers, subscribeOfflinePlayers } from "@/src/data/offlinePlayerStore";

const IDB_NAME = "mfn_offline_cartoon_avatars_v1";
const IDB_VERSION = 1;
const STORE_NAME = "cartoons";
const CARTOON_SCHEMA_VERSION = 2;

const SKIN_TONES = [
  { base: "#F7C8A6", shadow: "#E0A57E", blush: "#F29C85" },
  { base: "#E9B28B", shadow: "#CE8F66", blush: "#DE8A73" },
  { base: "#CE8E63", shadow: "#B17045", blush: "#BD7259" },
  { base: "#A96E47", shadow: "#8B5330", blush: "#9C5B42" },
  { base: "#7E4C2F", shadow: "#62371E", blush: "#73402A" },
  { base: "#5B3420", shadow: "#412314", blush: "#522E1E" },
];

const HAIR_COLORS = [
  "#18181B",
  "#27272A",
  "#451A03",
  "#713F12",
  "#CA8A04",
  "#9A3412",
  "#52525B",
];

let dbPromise = null;
let initPromise = null;
let playersSubAttached = false;
const cartoonMemoryMap = new Map(); // playerId -> { playerId, version, dataUrl, updatedAt }
const listeners = new Set();

function notifyListeners() {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  }
}

function hashSeed(input = "") {
  let h = 2166136261;
  const s = String(input || "player");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function escapeXml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeHex(hex, fallback = "#16a34a") {
  if (typeof hex === "string" && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return fallback;
}

function darkenHex(hex, factor = 0.65) {
  const clean = normalizeHex(hex).slice(1);
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function lightenHex(hex, amount = 0.25) {
  const clean = normalizeHex(hex).slice(1);
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * amount));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * amount));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * amount));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function buildPlayerCartoonDataUrl(player) {
  if (!player) return "";
  const idStr = String(player.id || player.name || "player");
  const seed = hashSeed(`${idStr}-${player.clubName || ""}-${player.position || ""}`);
  const skin = SKIN_TONES[seed % SKIN_TONES.length];
  const hairIdx = (seed >> 3) % 7;
  const hairColor = player.isManager
    ? (seed % 3 === 0 ? "#9CA3AF" : "#27272A")
    : HAIR_COLORS[(seed >> 6) % HAIR_COLORS.length];
  const hasBeard = player.isManager ? seed % 2 === 0 : (seed >> 9) % 4 === 0;
  const hasHeadband = !player.isManager && (seed >> 11) % 7 === 0;
  const eyeSmile = (seed >> 13) % 3 === 0;

  const jerseyColor = normalizeHex(player.clubColor, "#16a34a");
  const jerseyDark = darkenHex(jerseyColor, 0.58);
  const jerseyTrim = lightenHex(jerseyColor, 0.45);
  const bgTop = darkenHex(jerseyColor, 0.45);
  const bgBottom = "#0F172A";

  const shortInitials = escapeXml(
    (player.shortName || player.name || "MFN")
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0] || "")
      .join("")
      .toUpperCase()
      .slice(0, 2)
  );
  const kitNumber = player.number && Number(player.number) > 0 ? `#${escapeXml(String(player.number))}` : "";

  let hairBack = "";
  let hairFront = "";
  if (hairIdx === 0) {
    // High fade
    hairFront = `<path d="M36 46 C36 24, 84 24, 84 46 C82 36, 72 32, 60 32 C48 32, 38 36, 36 46 Z" fill="${hairColor}" />
      <path d="M40 36 C44 20, 76 20, 80 36 Z" fill="${hairColor}" />`;
  } else if (hairIdx === 1) {
    // Curly top
    hairFront = `<g fill="${hairColor}">
      <circle cx="44" cy="34" r="9"/><circle cx="55" cy="29" r="10"/><circle cx="67" cy="29" r="10"/><circle cx="77" cy="35" r="8"/>
      <circle cx="38" cy="42" r="6"/><circle cx="82" cy="42" r="6"/>
    </g>`;
  } else if (hairIdx === 2) {
    // Afro / volume
    hairBack = `<circle cx="60" cy="44" r="30" fill="${hairColor}" />`;
    hairFront = `<path d="M36 45 C40 31, 80 31, 84 45 C74 37, 46 37, 36 45 Z" fill="${hairColor}" />`;
  } else if (hairIdx === 3) {
    // Side sweep
    hairFront = `<path d="M35 50 C34 25, 86 22, 85 48 C79 37, 64 33, 44 41 Z" fill="${hairColor}" />`;
  } else if (hairIdx === 4) {
    // Braids / locs
    hairBack = `<rect x="33" y="34" width="10" height="32" rx="5" fill="${hairColor}"/>
      <rect x="77" y="34" width="10" height="32" rx="5" fill="${hairColor}"/>`;
    hairFront = `<path d="M36 44 C38 24, 82 24, 84 44 C73 34, 47 34, 36 44 Z" fill="${hairColor}" />`;
  } else if (hairIdx === 5) {
    // Spiky athletic cut
    hairFront = `<path d="M36 46 L41 28 L49 34 L56 22 L63 32 L72 24 L79 34 L84 46 C74 36, 46 36, 36 46 Z" fill="${hairColor}" />`;
  } else {
    // Short neat buzz
    hairFront = `<path d="M36 47 C36 27, 84 27, 84 47 C74 37, 46 37, 36 47 Z" fill="${hairColor}" />`;
  }

  const headbandSvg = hasHeadband
    ? `<path d="M36 45 Q60 39 84 45 L84 49 Q60 43 36 49 Z" fill="${jerseyTrim}" />`
    : "";

  const beardSvg = hasBeard
    ? `<path d="M39 62 C39 78, 48 87, 60 87 C72 87, 81 78, 81 62 C77 69, 70 72, 60 72 C50 72, 43 69, 39 62 Z" fill="${hairColor}" opacity="0.88" />`
    : "";

  const mouthSvg = eyeSmile
    ? `<path d="M51 72 Q60 80 69 72 Z" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.3" stroke-linejoin="round" />`
    : `<path d="M52 73 Q60 79 68 73" fill="none" stroke="#3F2418" stroke-width="2.4" stroke-linecap="round" />`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
    <defs>
      <radialGradient id="bg" cx="50%" cy="32%" r="72%">
        <stop offset="0%" stop-color="${jerseyTrim}" stop-opacity="0.48" />
        <stop offset="55%" stop-color="${bgTop}" />
        <stop offset="100%" stop-color="${bgBottom}" />
      </radialGradient>
    </defs>
    <rect width="120" height="120" rx="60" fill="url(#bg)" />
    <circle cx="60" cy="48" r="40" fill="#FFFFFF" opacity="0.06" />
    ${hairBack}
    <!-- Neck -->
    <rect x="51" y="76" width="18" height="20" rx="7" fill="${skin.shadow}" />
    <!-- Jersey Shoulders -->
    <path d="M18 120 C21 96, 37 89, 60 89 C83 89, 99 96, 102 120 Z" fill="${jerseyColor}" />
    <path d="M46 90 L60 103 L74 90 L67 88 L60 96 L53 88 Z" fill="${jerseyTrim}" />
    <path d="M22 118 L34 96 L40 97 L30 119 Z" fill="${jerseyDark}" opacity="0.45" />
    <path d="M98 118 L86 96 L80 97 L90 119 Z" fill="${jerseyDark}" opacity="0.45" />
    <!-- Ears -->
    <circle cx="37" cy="58" r="5.5" fill="${skin.shadow}" />
    <circle cx="83" cy="58" r="5.5" fill="${skin.shadow}" />
    <!-- Face -->
    <rect x="38" y="34" width="44" height="51" rx="22" fill="${skin.base}" />
    <!-- Cheeks -->
    <ellipse cx="45" cy="64" rx="4.5" ry="2.6" fill="${skin.blush}" opacity="0.35" />
    <ellipse cx="75" cy="64" rx="4.5" ry="2.6" fill="${skin.blush}" opacity="0.35" />
    <!-- Brows -->
    <path d="M44 50 Q49 47 54 49" fill="none" stroke="#18181B" stroke-width="2.3" stroke-linecap="round" />
    <path d="M66 49 Q71 47 76 50" fill="none" stroke="#18181B" stroke-width="2.3" stroke-linecap="round" />
    <!-- Eyes -->
    <circle cx="49" cy="57" r="3.4" fill="#18181B" />
    <circle cx="71" cy="57" r="3.4" fill="#18181B" />
    <circle cx="50.2" cy="55.7" r="1.15" fill="#FFFFFF" />
    <circle cx="72.2" cy="55.7" r="1.15" fill="#FFFFFF" />
    <!-- Nose -->
    <path d="M59 58 Q61 64 58 66" fill="none" stroke="${skin.shadow}" stroke-width="2" stroke-linecap="round" />
    ${beardSvg}
    ${mouthSvg}
    ${hairFront}
    ${headbandSvg}
    ${
      kitNumber
        ? `<rect x="78" y="96" width="26" height="15" rx="7.5" fill="#0F172A" opacity="0.88" stroke="${jerseyTrim}" stroke-width="1.2" />
           <text x="91" y="106.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="9" font-weight="800" fill="#FFFFFF">${kitNumber}</text>`
        : `<rect x="46" y="103" width="28" height="13" rx="6.5" fill="#0F172A" opacity="0.72" />
           <text x="60" y="112.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="8.5" font-weight="800" fill="#FFFFFF">${shortInitials}</text>`
    }
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function openDatabase() {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "playerId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function readAllFromIdb() {
  const db = await openDatabase();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_NAME], "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      let rows = [];
      req.onsuccess = () => {
        rows = Array.isArray(req.result) ? req.result : [];
      };
      tx.oncomplete = () => resolve(rows);
      tx.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function persistBatchToIdb(records = []) {
  if (!records.length) return;
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_NAME], "readwrite");
      const store = tx.objectStore(STORE_NAME);
      for (const rec of records) {
        if (rec?.playerId) store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

const MAX_CARTOON_CACHE = 80;

function setCartoonMemory(playerId, rec) {
  if (!playerId || !rec) return;
  if (cartoonMemoryMap.has(playerId)) {
    cartoonMemoryMap.delete(playerId);
  }
  cartoonMemoryMap.set(playerId, rec);
  while (cartoonMemoryMap.size > MAX_CARTOON_CACHE) {
    const oldest = cartoonMemoryMap.keys().next().value;
    if (oldest === undefined || oldest === playerId) break;
    cartoonMemoryMap.delete(oldest);
  }
}

export async function generateAllPlayerCartoons(players = []) {
  if (!Array.isArray(players) || players.length === 0) return;
  const toPersist = [];
  const now = Date.now();
  for (const player of players.slice(0, 36)) {
    if (!player?.id) continue;
    const existing = cartoonMemoryMap.get(player.id);
    if (existing && existing.version === CARTOON_SCHEMA_VERSION && existing.dataUrl) {
      continue;
    }
    const dataUrl = buildPlayerCartoonDataUrl(player);
    const rec = {
      playerId: player.id,
      version: CARTOON_SCHEMA_VERSION,
      dataUrl,
      updatedAt: now,
    };
    setCartoonMemory(player.id, rec);
    toPersist.push(rec);
  }
  if (toPersist.length > 0) {
    await persistBatchToIdb(toPersist);
    notifyListeners();
  }
}

export async function initOfflineCartoonStore() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const existing = await readAllFromIdb();
    for (const rec of existing.slice(0, MAX_CARTOON_CACHE)) {
      if (rec?.playerId && rec.version === CARTOON_SCHEMA_VERSION && rec.dataUrl) {
        setCartoonMemory(rec.playerId, rec);
      }
    }

    const storedPlayers = getAllOfflinePlayers();
    if (storedPlayers.length > 0 && cartoonMemoryMap.size === 0) {
      await generateAllPlayerCartoons(storedPlayers.slice(0, 24));
    }

    if (!playersSubAttached) {
      playersSubAttached = true;
      subscribeOfflinePlayers(() => {
        if (cartoonMemoryMap.size === 0) {
          const latest = getAllOfflinePlayers();
          if (latest.length > 0) {
            void generateAllPlayerCartoons(latest.slice(0, 24));
          }
        }
      });
    }

    notifyListeners();
  })();

  return initPromise;
}

export function getPlayerCartoonAvatar(player) {
  if (!player?.id) return buildPlayerCartoonDataUrl(player);
  const hit = cartoonMemoryMap.get(player.id);
  if (hit?.dataUrl) return hit.dataUrl;
  const dataUrl = buildPlayerCartoonDataUrl(player);
  const rec = {
    playerId: player.id,
    version: CARTOON_SCHEMA_VERSION,
    dataUrl,
    updatedAt: Date.now(),
  };
  setCartoonMemory(player.id, rec);
  return dataUrl;
}

export function getAllOfflineCartoons(limit = 36) {
  const players = getAllOfflinePlayers().slice(0, limit);
  return players.map((player) => ({
    player,
    cartoonUrl: getPlayerCartoonAvatar(player),
  }));
}

export function subscribeOfflineCartoons(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
