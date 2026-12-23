import { NextResponse } from "next/server";
import { getOpenSlots } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const slots = await getOpenSlots();
    return NextResponse.json({ slots });
  } catch {
    return NextResponse.json({ slots: [] });
  }
}
