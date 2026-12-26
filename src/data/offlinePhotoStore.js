import { fetchWithTimeout } from "@/src/lib/fetchWithTimeout";

const IDB_NAME = "mfn_offline_member_photos_db";
const IDB_VERSION = 1;
const STORE_PHOTOS = "photos";
const MISSING_TTL_MS = 24 * 60 * 60 * 1000;

const MAX_MEMORY_PHOTOS = 180;
const MAX_MEMORY_BYTES = 12 * 1024 * 1024; // ~12 MB cap in JS heap
const MAX_RETAINED_IMAGES = 44;
const MAX_WARMED_STATIC = 120;

let dbPromise = null;
let initPromise = null;
let totalMemoryBytes = 0;
let notifyTimer = null;

// Fast bounded LRU RAM store hydrated from IndexedDB
const memoryPhotoMap = new Map(); // url -> { status: "ok" | "missing", dataUrl: string, updatedAt: number }
const decodedUrls = new Set(); // urls whose Image bitmap is already decoded in memory
const retainedImages = new Map(); // url -> HTMLImageElement
const inFlightUrlPromises = new Map(); // url -> Promise<void>
const warmedStaticImages = new Map(); // url -> HTMLImageElement
const staticWarmPromises = new Map(); // url -> Promise<void>
const listeners = new Set();

function notifyListeners() {
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    for (const cb of listeners) {
      try {
        cb();
      } catch {
        // ignore subscriber errors
      }
    }
  }, 90);
}

function estimateRecBytes(rec) {
  return typeof rec?.dataUrl === "string" ? rec.dataUrl.length : 0;
}

function setMemoryPhoto(url, rec) {
  if (!url || !rec) return;
  const prev = memoryPhotoMap.get(url);
  if (prev) {
    totalMemoryBytes = Math.max(0, totalMemoryBytes - estimateRecBytes(prev));
    memoryPhotoMap.delete(url);
  }
  const bytes = estimateRecBytes(rec);
  memoryPhotoMap.set(url, rec);
  totalMemoryBytes += bytes;

  while (memoryPhotoMap.size > MAX_MEMORY_PHOTOS || totalMemoryBytes > MAX_MEMORY_BYTES) {
    const oldestKey = memoryPhotoMap.keys().next().value;
    if (oldestKey === undefined || oldestKey === url) break;
    const oldestRec = memoryPhotoMap.get(oldestKey);
    totalMemoryBytes = Math.max(0, totalMemoryBytes - estimateRecBytes(oldestRec));
    memoryPhotoMap.delete(oldestKey);
    retainedImages.delete(oldestKey);
    decodedUrls.delete(oldestKey);
  }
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
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
          db.createObjectStore(STORE_PHOTOS, { keyPath: "url" });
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

async function readBoundedPhotosFromIdb() {
  const db = await openDatabase();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_PHOTOS], "readonly");
      const req = tx.objectStore(STORE_PHOTOS).openCursor();
      const items = [];
      let bytes = 0;

      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const rec = cursor.value;
        if (rec?.url) {
          const recBytes = estimateRecBytes(rec);
          if (items.length < MAX_MEMORY_PHOTOS && bytes + recBytes <= MAX_MEMORY_BYTES) {
            items.push(rec);
            bytes += recBytes;
            cursor.continue();
            return;
          }
        }
        // Stop scanning once RAM budget is reached
      };
      tx.oncomplete = () => resolve(items);
      tx.onerror = () => resolve(items);
    } catch {
      resolve([]);
    }
  });
}

async function persistPhotosToIdb(records = []) {
  if (!records || records.length === 0) return;
  const db = await openDatabase();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_PHOTOS], "readwrite");
      const store = tx.objectStore(STORE_PHOTOS);
      for (const rec of records) {
        if (rec?.url) store.put(rec);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function retainDecodedImage(url, img) {
  if (retainedImages.has(url)) {
    retainedImages.delete(url);
  }
  retainedImages.set(url, img);
  while (retainedImages.size > MAX_RETAINED_IMAGES) {
    const oldestKey = retainedImages.keys().next().value;
    if (oldestKey === undefined) break;
    retainedImages.delete(oldestKey);
    decodedUrls.delete(oldestKey);
  }
}

function decodeDataUrl(url, dataUrl) {
  if (typeof window === "undefined" || !dataUrl) {
    decodedUrls.add(url);
    return Promise.resolve();
  }
  if (decodedUrls.has(url) && retainedImages.has(url)) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.decoding = "async";
    retainDecodedImage(url, img);

    const finish = () => {
      decodedUrls.add(url);
      resolve();
    };

    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.src = dataUrl;

    if (img.complete) {
      if (typeof img.decode === "function") {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    }
  });
}

export async function initOfflinePhotoStore() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const records = await readBoundedPhotosFromIdb();
    const now = Date.now();
    for (const rec of records) {
      if (!rec?.url) continue;
      if (rec.status === "missing") {
        if (now - (rec.updatedAt || 0) < MISSING_TTL_MS) {
          setMemoryPhoto(rec.url, rec);
          decodedUrls.add(rec.url);
        }
        continue;
      }
      if (rec.status === "ok" && typeof rec.dataUrl === "string" && rec.dataUrl.startsWith("data:")) {
        setMemoryPhoto(rec.url, rec);
      }
    }
    if (records.length > 0) {
      notifyListeners();
    }
  })();

  return initPromise;
}

/**
 * Returns:
 * - "data:..." string if cached in IndexedDB/RAM
 * - "" (empty string) if confirmed missing (404/403) so initials render immediately
 * - null if not cached yet
 */
export function getResolvedMemberPhoto(url) {
  const clean = String(url || "").trim();
  if (!clean) return "";
  const entry = memoryPhotoMap.get(clean);
  if (!entry) return null;
  if (entry.status === "missing") {
    if (Date.now() - (entry.updatedAt || 0) < MISSING_TTL_MS) {
      return "";
    }
    return null;
  }
  return entry.dataUrl || null;
}

export function hasAllRosterPhotosCached(members = []) {
  if (!Array.isArray(members) || members.length === 0) return false;
  for (const m of members) {
    const url = String(m?.photoUrl || "").trim();
    if (!url) continue;
    const entry = memoryPhotoMap.get(url);
    if (!entry) return false;
    if (entry.status === "ok" && !decodedUrls.has(url)) return false;
  }
  return true;
}

export function hasAllRosterPhotosStored(members = []) {
  if (!Array.isArray(members) || members.length === 0) return false;
  for (const m of members) {
    const url = String(m?.photoUrl || "").trim();
    if (!url) continue;
    if (!memoryPhotoMap.has(url)) return false;
  }
  return true;
}

async function fetchAndStorePhotoBatch(urls) {
  if (!urls || urls.length === 0) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;

  const chunks = [];
  for (let i = 0; i < urls.length; i += 35) {
    chunks.push(urls.slice(i, i + 35));
  }

  for (const chunk of chunks) {
    try {
      const res = await fetchWithTimeout("/api/players/photos-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls: chunk }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const map = data?.photos && typeof data.photos === "object" ? data.photos : {};
      const now = Date.now();
      const toPersist = [];

      for (const u of chunk) {
        const val = map[u];
        if (typeof val === "string" && val.startsWith("data:")) {
          const rec = { url: u, status: "ok", dataUrl: val, updatedAt: now };
          setMemoryPhoto(u, rec);
          toPersist.push(rec);
        } else if (u in map && val === null) {
          const rec = { url: u, status: "missing", dataUrl: "", updatedAt: now };
          setMemoryPhoto(u, rec);
          decodedUrls.add(u);
          toPersist.push(rec);
        }
      }

      if (toPersist.length > 0) {
        await persistPhotosToIdb(toPersist);
        notifyListeners();
      }
    } catch {
      // Offline or transient network failure; keep cached records untouched
    }
  }
}

/**
 * Fetches & stores bounded image URLs into IndexedDB and optionally decodes
 * visible roster images without overwhelming RAM.
 */
export async function ensureImageUrlsOffline(rawUrls = [], options = {}) {
  if (typeof window === "undefined" || !Array.isArray(rawUrls) || rawUrls.length === 0) {
    return;
  }

  await initOfflinePhotoStore();

  const maxUrls = Number(options?.maxUrls || 36);
  const urls = Array.from(
    new Set(
      rawUrls
        .map((u) => String(u || "").trim())
        .filter((u) => /^https?:\/\//i.test(u))
    )
  ).slice(0, maxUrls);
  if (urls.length === 0) return;

  const work = (async () => {
    const missing = [];
    const waitPromises = [];

    for (const u of urls) {
      const existing = memoryPhotoMap.get(u);
      const expiredMissing =
        existing?.status === "missing" && Date.now() - (existing.updatedAt || 0) >= MISSING_TTL_MS;

      if (!existing || expiredMissing) {
        if (inFlightUrlPromises.has(u)) {
          waitPromises.push(inFlightUrlPromises.get(u));
        } else {
          missing.push(u);
        }
      }
    }

    if (missing.length > 0) {
      const batchPromise = fetchAndStorePhotoBatch(missing).finally(() => {
        for (const u of missing) {
          inFlightUrlPromises.delete(u);
        }
      });
      for (const u of missing) {
        inFlightUrlPromises.set(u, batchPromise);
      }
      waitPromises.push(batchPromise);
    }

    if (waitPromises.length > 0) {
      await Promise.allSettled(waitPromises);
    }

    if (options?.skipDecode) return;

    // Decode only a small active slice so RAM bitmaps stay bounded
    const decodeTargets = [];
    for (const u of urls.slice(0, MAX_RETAINED_IMAGES)) {
      const entry = memoryPhotoMap.get(u);
      if (entry?.status === "ok" && entry.dataUrl && !decodedUrls.has(u)) {
        decodeTargets.push({ u, dataUrl: entry.dataUrl });
      } else if (!entry) {
        decodedUrls.add(u);
      }
    }
    for (let i = 0; i < decodeTargets.length; i += 4) {
      const slice = decodeTargets.slice(i, i + 4);
      await Promise.allSettled(slice.map((item) => decodeDataUrl(item.u, item.dataUrl)));
    }
  })();

  const maxWaitMs = Number(options?.maxWaitMs || 0);
  if (maxWaitMs > 0) {
    await Promise.race([
      work,
      new Promise((resolve) => setTimeout(resolve, maxWaitMs)),
    ]);
  } else {
    await work;
  }
}

/**
 * Fetches & stores member profile pictures for a roster into IndexedDB.
 */
export async function ensureRosterPhotosOffline(members = [], options = {}) {
  if (!Array.isArray(members) || members.length === 0) return;
  const urls = members.map((m) => String(m?.photoUrl || "").trim()).filter(Boolean);
  return ensureImageUrlsOffline(urls, { maxUrls: 36, ...options });
}

export function areStaticImagesWarm(urls = []) {
  if (!Array.isArray(urls) || urls.length === 0) return true;
  for (const raw of urls) {
    const u = String(raw || "").trim();
    if (!u) continue;
    if (warmedStaticImages.has(u) || decodedUrls.has(u)) continue;
    return false;
  }
  return true;
}

function retainWarmedStatic(url, img) {
  if (warmedStaticImages.has(url)) {
    warmedStaticImages.delete(url);
  }
  warmedStaticImages.set(url, img);
  while (warmedStaticImages.size > MAX_WARMED_STATIC) {
    const oldestKey = warmedStaticImages.keys().next().value;
    if (oldestKey === undefined) break;
    warmedStaticImages.delete(oldestKey);
  }
}

export async function warmStaticImages(rawUrls = [], maxWaitMs = 1200) {
  if (typeof window === "undefined" || !Array.isArray(rawUrls) || rawUrls.length === 0) {
    return;
  }
  const urls = Array.from(
    new Set(rawUrls.map((u) => String(u || "").trim()).filter(Boolean))
  ).slice(0, 44);
  if (urls.length === 0) return;

  const jobs = urls.map((u) => {
    if (warmedStaticImages.has(u) || decodedUrls.has(u)) {
      return Promise.resolve();
    }
    if (staticWarmPromises.has(u)) {
      return staticWarmPromises.get(u);
    }

    const p = new Promise((resolve) => {
      const img = new window.Image();
      img.decoding = "sync";
      img.referrerPolicy = "no-referrer";
      retainWarmedStatic(u, img);

      const done = () => {
        staticWarmPromises.delete(u);
        resolve();
      };

      img.onload = () => {
        if (typeof img.decode === "function") {
          img.decode().then(done, done);
        } else {
          done();
        }
      };
      img.onerror = done;

      const resolved = getResolvedMemberPhoto(u);
      img.src = resolved && resolved.startsWith("data:") ? resolved : u;

      if (img.complete) {
        if (typeof img.decode === "function") {
          img.decode().then(done, done);
        } else {
          done();
        }
      }
    });

    staticWarmPromises.set(u, p);
    return p;
  });

  const allDone = Promise.allSettled(jobs);
  if (maxWaitMs > 0) {
    await Promise.race([
      allDone,
      new Promise((resolve) => setTimeout(resolve, maxWaitMs)),
    ]);
  } else {
    await allDone;
  }
}

export function subscribeOfflinePhotos(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}
