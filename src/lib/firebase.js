import { initializeApp, getApps, getApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  OAuthProvider,
  setPersistence,
} from "firebase/auth";
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
} from "firebase/firestore";
import { getActiveFirebaseConfig } from "../../firebaseConfig.js";

const activeConfig = getActiveFirebaseConfig();

export const firebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(activeConfig);

function createAuthInstance() {
  try {
    return initializeAuth(firebaseApp, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    });
  } catch {
    const existing = getAuth(firebaseApp);
    setPersistence(existing, browserLocalPersistence).catch(() => {});
    return existing;
  }
}

export const auth = createAuthInstance();

function createFirestoreInstance() {
  const databaseId = activeConfig.firestoreDatabaseId || undefined;

  try {
    return initializeFirestore(
      firebaseApp,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
        localCache: memoryLocalCache(),
      },
      databaseId
    );
  } catch {
    return databaseId
      ? getFirestore(firebaseApp, databaseId)
      : getFirestore(firebaseApp);
  }
}

export const db = createFirestoreInstance();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export const appleProvider = new OAuthProvider("apple.com");
appleProvider.addScope("email");
appleProvider.addScope("name");

export const OperationType = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
};

export function isDeviceOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function isOfflineOrNetworkError(error) {
  const code = String(error?.code || "").toLowerCase();
  const message = String(error?.message || error || "").toLowerCase();
  return (
    code === "unavailable" ||
    code === "auth/network-request-failed" ||
    message.includes("the client is offline") ||
    message.includes("network-request-failed") ||
    message.includes("failed to get document because the client is offline") ||
    message.includes("could not reach cloud firestore backend")
  );
}

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function verifyFirestoreRestConfig() {
  const { projectId, apiKey, firestoreDatabaseId } = activeConfig || {};
  if (
    !projectId ||
    !apiKey ||
    String(apiKey).startsWith("YOUR_FIREBASE_") ||
    String(projectId).startsWith("YOUR_FIREBASE_")
  ) {
    return { ok: false, reason: "config" };
  }
  const dbId = firestoreDatabaseId || "(default)";
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(
    dbId
  )}/documents/test/connection?key=${encodeURIComponent(apiKey)}`;

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 3000) : null;

  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller ? controller.signal : undefined,
    });
    if (res.status === 200) return { ok: true, reason: "ok" };
    if (res.status === 404) {
      const bodyText = await res.text().catch(() => "");
      // Document not found means the project, databaseId, and rules are valid.
      const validDb =
        !bodyText.toLowerCase().includes("database") ||
        bodyText.includes("documents/test/connection");
      return validDb ? { ok: true, reason: "ok" } : { ok: false, reason: "config" };
    }
    if (res.status === 400 || res.status === 403) {
      return { ok: false, reason: "config" };
    }
    return { ok: true, reason: "ok" };
  } catch {
    // Browser is offline, timed out, or blocked from reaching googleapis.com (not a config error)
    return { ok: false, reason: "network" };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

let onlineRetryBound = false;
function scheduleConnectionTestOnOnline() {
  if (typeof window === "undefined" || onlineRetryBound) return;
  onlineRetryBound = true;
  window.addEventListener(
    "online",
    () => {
      onlineRetryBound = false;
      void testConnection();
    },
    { once: true }
  );
}

async function testConnection() {
  if (isDeviceOffline()) {
    scheduleConnectionTestOnOnline();
    return;
  }

  // Verify reachability and configuration via fast REST probe first so we don't
  // open a hanging 10s Firestore Watch stream when the device has no healthy internet.
  const preflight = await verifyFirestoreRestConfig();
  if (!preflight.ok) {
    if (preflight.reason === "config") {
      console.error("Please check your Firebase configuration.");
    } else {
      scheduleConnectionTestOnOnline();
    }
    return;
  }

  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("the client is offline")
    ) {
      if (!isDeviceOffline()) {
        const recheck = await verifyFirestoreRestConfig();
        if (!recheck.ok && recheck.reason === "config") {
          console.error("Please check your Firebase configuration.");
        } else {
          scheduleConnectionTestOnOnline();
        }
      } else {
        scheduleConnectionTestOnOnline();
      }
    }
  }
}

if (typeof window !== "undefined") {
  void testConnection();
}
