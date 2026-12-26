import provisionedConfig from "./firebase-applet-config.json";

/**
 * Paste your own Firebase Web App keys below to use your custom Firebase project.
 * If left as placeholder strings, the app automatically uses the connected
 * project configuration from firebase-applet-config.json.
 */
export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_FIREBASE_AUTH_DOMAIN",
  projectId: "YOUR_FIREBASE_PROJECT_ID",
  storageBucket: "YOUR_FIREBASE_STORAGE_BUCKET",
  messagingSenderId: "YOUR_FIREBASE_MESSAGING_SENDER_ID",
  appId: "YOUR_FIREBASE_APP_ID",
};

export function isCustomConfigPopulated() {
  return (
    typeof firebaseConfig.apiKey === "string" &&
    firebaseConfig.apiKey.trim().length > 0 &&
    !firebaseConfig.apiKey.startsWith("YOUR_FIREBASE_")
  );
}

export function getActiveFirebaseConfig() {
  if (isCustomConfigPopulated()) {
    return firebaseConfig;
  }
  return provisionedConfig;
}
