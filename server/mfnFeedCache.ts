// mfnFeedCache.ts — SSRF-safe local image cache proxy (no external site API communication)
import fs from "fs";
import path from "path";
import crypto from "crypto";
import net from "net";
import dns from "dns/promises";

const CACHE_DIR = path.resolve(process.cwd(), ".cache");
const IMG_CACHE_DIR = path.join(CACHE_DIR, "img-cache");

const IMG_TIMEOUT_MS = 7500;
const MAX_IMG_BYTES = 6 * 1024 * 1024; // 6 MB cap
const MAX_MEM_IMG_ENTRIES = 120;
const MAX_DISK_IMG_FILES = 350;

interface ImgCacheEntry {
  buffer: Buffer;
  contentType: string;
  updatedAt: number;
}

const memImgCache = new Map<string, ImgCacheEntry>();
const inflightImg = new Map<string, Promise<ImgCacheEntry | null>>();

function ensureDir(dir: string): void {
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // ignore mkdir errors
  }
}

function hashKey(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 32);
}

function isBlockedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    if (clean === "::" || clean === "::1") return true;
    if (clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("fe80")) return true;
    if (clean.startsWith("::ffff:")) {
      return isBlockedIp(clean.slice(7));
    }
    return false;
  }
  return true;
}

async function isSafePublicUrl(rawUrl: string): Promise<URL | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.trim().toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return null;
  }
  if (net.isIP(host)) {
    return isBlockedIp(host) ? null : parsed;
  }
  try {
    const resolved = await dns.lookup(host, { all: true, verbatim: true });
    if (!resolved.length) return null;
    for (const addr of resolved) {
      if (isBlockedIp(addr.address)) return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function pruneDiskImgCache(): void {
  try {
    if (!fs.existsSync(IMG_CACHE_DIR)) return;
    const files = fs.readdirSync(IMG_CACHE_DIR);
    if (files.length <= MAX_DISK_IMG_FILES) return;
    const withTime = files
      .map((f) => {
        const full = path.join(IMG_CACHE_DIR, f);
        try {
          return { full, mtime: fs.statSync(full).mtimeMs };
        } catch {
          return null;
        }
      })
      .filter((x): x is { full: string; mtime: number } => Boolean(x))
      .sort((a, b) => a.mtime - b.mtime);
    const dropCount = withTime.length - MAX_DISK_IMG_FILES;
    for (let i = 0; i < dropCount; i += 1) {
      try {
        fs.unlinkSync(withTime[i].full);
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

function rememberMemImg(key: string, entry: ImgCacheEntry): void {
  if (memImgCache.size >= MAX_MEM_IMG_ENTRIES) {
    const oldest = memImgCache.keys().next().value;
    if (oldest) memImgCache.delete(oldest);
  }
  memImgCache.set(key, entry);
}

export async function getProxiedImage(rawUrl: string): Promise<ImgCacheEntry | null> {
  const safeUrl = await isSafePublicUrl(rawUrl);
  if (!safeUrl) return null;

  const key = hashKey(safeUrl.toString());
  const mem = memImgCache.get(key);
  if (mem) return mem;

  const binPath = path.join(IMG_CACHE_DIR, `${key}.bin`);
  const metaPath = path.join(IMG_CACHE_DIR, `${key}.meta`);
  try {
    if (fs.existsSync(binPath) && fs.existsSync(metaPath)) {
      const contentType = fs.readFileSync(metaPath, "utf8").trim() || "image/jpeg";
      const buffer = fs.readFileSync(binPath);
      if (buffer.length > 100 && contentType.startsWith("image/")) {
        const entry: ImgCacheEntry = { buffer, contentType, updatedAt: Date.now() };
        rememberMemImg(key, entry);
        return entry;
      }
    }
  } catch {
    // fall through to network fetch
  }

  const existing = inflightImg.get(key);
  if (existing) return existing;

  const task = (async (): Promise<ImgCacheEntry | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), IMG_TIMEOUT_MS);
    try {
      const res = await fetch(safeUrl.toString(), {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; MyFootballNews/1.0)",
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
        redirect: "follow",
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const finalUrlSafe = await isSafePublicUrl(res.url || safeUrl.toString());
      if (!finalUrlSafe) return null;
      const ct = String(res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!ct.startsWith("image/")) return null;
      const contentLen = Number(res.headers.get("content-length") || 0);
      if (contentLen > MAX_IMG_BYTES) return null;

      const ab = await res.arrayBuffer();
      if (ab.byteLength < 64 || ab.byteLength > MAX_IMG_BYTES) return null;
      const buffer = Buffer.from(ab);
      const entry: ImgCacheEntry = { buffer, contentType: ct, updatedAt: Date.now() };
      rememberMemImg(key, entry);

      try {
        ensureDir(IMG_CACHE_DIR);
        fs.writeFileSync(binPath, buffer);
        fs.writeFileSync(metaPath, ct, "utf8");
        pruneDiskImgCache();
      } catch {
        // ignore disk write failures
      }
      return entry;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      inflightImg.delete(key);
    }
  })();

  inflightImg.set(key, task);
  return task;
}
