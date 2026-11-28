import { getAuth, type Auth } from "firebase-admin/auth";
import { adminApp } from "@/lib/store/firestore";

export function adminAuth(): Auth {
  return getAuth(adminApp());
}
