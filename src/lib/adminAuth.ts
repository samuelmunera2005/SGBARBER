import { cookies } from "next/headers";
import crypto from "crypto";

const COOKIE = "sg_admin";

function secret() {
  return process.env.ADMIN_PASSWORD || "sgbarber2026";
}

export function isAdminAuthed() {
  const c = cookies().get(COOKIE)?.value;
  if (!c) return false;
  const expected = crypto.createHash("sha256").update(`sg:${secret()}`).digest("hex");
  return c === expected;
}

export function adminCookieValue() {
  return crypto.createHash("sha256").update(`sg:${secret()}`).digest("hex");
}

export function adminCookieName() {
  return COOKIE;
}
