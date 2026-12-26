import { doc, getDoc } from "firebase/firestore";
import { db, isDeviceOffline } from "@/src/lib/firebase";

export const SUPER_ADMIN_EMAIL = "fejakes770@gmail.com";

export function isSuperAdminEmail(email) {
  return String(email || "").toLowerCase().trim() === SUPER_ADMIN_EMAIL;
}

export function isSuperAdminUser(user) {
  if (!user || user.isAnonymous) return false;
  return isSuperAdminEmail(user.email);
}

/**
 * Checks whether the signed-in Firebase user is authorized as an Admin:
 * 1) Always grants Super Admin when email matches fejakes770@gmail.com
 * 2) Otherwise checks /admins/{uid} in Firestore when online
 */
export async function checkIsAdminUser(user) {
  if (!user || user.isAnonymous) return false;
  if (isSuperAdminUser(user)) return true;
  if (isDeviceOffline()) return false;
  try {
    const snap = await getDoc(doc(db, "admins", user.uid));
    return snap.exists() && snap.data()?.active === true;
  } catch {
    return false;
  }
}
