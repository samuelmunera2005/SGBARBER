import { BUSINESS, DEFAULT_MUNICIPALITIES } from "./config";
import { getSupabaseAdmin, getSupabasePublic, isSupabaseConfigured } from "./supabase";

export type Settings = {
  service_name: string;
  service_price: number;
  service_duration_min: number;
  birthday_price: number;
  loyalty_every: number;
  buffer_min: number;
  admin_whatsapp: string;
};

export type Municipality = { id?: number; name: string; fee: number; active: boolean; sort_order: number };

const DEFAULT_SETTINGS: Settings = {
  service_name: BUSINESS.serviceName,
  service_price: BUSINESS.servicePrice,
  service_duration_min: BUSINESS.serviceDurationMin,
  birthday_price: BUSINESS.birthdayPrice,
  loyalty_every: BUSINESS.loyaltyEvery,
  buffer_min: BUSINESS.travelBufferMin,
  admin_whatsapp: BUSINESS.whatsapp,
};

export async function getSettings(): Promise<Settings> {
  if (!isSupabaseConfigured()) return DEFAULT_SETTINGS;
  const sb = getSupabasePublic();
  if (!sb) return DEFAULT_SETTINGS;
  const { data } = await sb.from("settings").select("*").eq("id", true).maybeSingle();
  if (!data) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...data } as Settings;
}

export async function getMunicipalities(activeOnly = true): Promise<Municipality[]> {
  if (!isSupabaseConfigured()) {
    return DEFAULT_MUNICIPALITIES.map((m, i) => ({ ...m, active: true, id: i + 1 }));
  }
  // Use admin for full list, public for active-only (also works)
  const sb = activeOnly ? getSupabasePublic() : getSupabaseAdmin();
  if (!sb) return DEFAULT_MUNICIPALITIES.map((m, i) => ({ ...m, active: true, id: i + 1 }));
  let q = sb.from("municipalities").select("*").order("sort_order", { ascending: true }).order("name");
  if (activeOnly) q = q.eq("active", true);
  const { data } = await q;
  if (!data || data.length === 0) return DEFAULT_MUNICIPALITIES.map((m, i) => ({ ...m, active: true, id: i + 1 }));
  return data as Municipality[];
}

export async function getOpenSlots() {
  if (!isSupabaseConfigured()) return [];
  const sb = getSupabasePublic();
  if (!sb) return [];
  const now = new Date().toISOString();
  const { data } = await sb
    .from("slots")
    .select("id,start_at,end_at,is_open")
    .eq("is_open", true)
    .gte("start_at", now)
    .order("start_at", { ascending: true })
    .limit(200);
  return (data || []) as { id: string; start_at: string; end_at: string; is_open: boolean }[];
}
