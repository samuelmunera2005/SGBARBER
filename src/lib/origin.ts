import { headers } from "next/headers";

/** URL pública del sitio detectada desde la petición (funciona en local y en producción). */
export function getRequestOrigin() {
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || (host?.includes("localhost") || host?.includes("127.0.0.1") ? "http" : "https");
  if (!host) return process.env.NEXT_PUBLIC_BASE_URL || "";
  return `${proto}://${host}`;
}
