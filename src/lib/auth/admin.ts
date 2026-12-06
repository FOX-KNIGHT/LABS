import type { Auth } from "firebase-admin/auth";

export async function adminAuth(): Promise<Auth> {
  const [{ getAuth }, { adminApp }] = await Promise.all([
    import("firebase-admin/auth"),
    import("@/lib/store/firestore"),
  ]);
  return getAuth(adminApp());
}
