import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getRequestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const target = url.searchParams.get("url") || getRequestOrigin() || "http://localhost:3000";
  // Solo permitir http/https
  let safe = target;
  try {
    const parsed = new URL(target);
    if (!["http:", "https:"].includes(parsed.protocol)) safe = "http://localhost:3000";
  } catch {
    safe = "http://localhost:3000";
  }

  const png = await QRCode.toBuffer(safe, {
    errorCorrectionLevel: "H",
    width: 1000,
    margin: 3,
    color: { dark: "#0A0A0A", light: "#E8D9B5" },
  });

  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      ...(url.searchParams.get("download") === "1"
        ? { "Content-Disposition": 'attachment; filename="QR-SG-Barber.png"' }
        : {}),
    },
  });
}
