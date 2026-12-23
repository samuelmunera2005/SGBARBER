/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isAdminAuthed, adminCookieName } from "@/lib/adminAuth";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getMunicipalities, getSettings } from "@/lib/data";
import { formatCOP, STATUS_LABELS, whatsappLink, mapsLink, getBirthdayPromo, computeTotal } from "@/lib/config";
import { formatDateTimeCO, ymdInBogota, addMinutes, overlaps, bogotaDateLabel } from "@/lib/time";
import { getRequestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Panel | SG Barber" };

function requireAdmin() {
  if (!isAdminAuthed()) redirect("/admin");
}
function sbOrThrow() {
  const sb = getSupabaseAdmin();
  if (!sb) throw new Error("Supabase no configurado");
  return sb;
}

async function getData() {
  const settings = await getSettings();
  const municipalities = await getMunicipalities(false);
  let bookings: any[] = [];
  let slots: any[] = [];
  let clients: any[] = [];
  let dbError: string | null = null;
  if (isSupabaseConfigured()) {
    const sb = getSupabaseAdmin()!;
    const { data: b, error: bErr } = await sb
      .from("bookings")
      .select("*, clients(total_cuts, full_name, phone)")
      .order("start_at", { ascending: true })
      .limit(400);
    if (bErr) dbError = bErr.message;
    bookings = b || [];
    const { data: s } = await sb.from("slots").select("*").order("start_at", { ascending: true }).limit(600);
    slots = s || [];
    const { data: c } = await sb.from("clients").select("*").order("updated_at", { ascending: false }).limit(200);
    clients = c || [];
  } else {
    dbError = "Supabase no está configurado. Puedes ver la web pública, pero el panel necesita la base de datos.";
  }
  return { settings, municipalities, bookings, slots, clients, dbError };
}

export default async function AdminPanel({
  searchParams,
}: {
  searchParams: { msg?: string; err?: string; date?: string; view?: string; wa?: string };
}) {
  requireAdmin();
  const dateFilter = searchParams.date || ymdInBogota(new Date());
  const view = searchParams.view || "day"; // day | week | all
  const { settings, municipalities, bookings, slots, clients, dbError } = await getData();
  const selectedDate = dateFilter;

  // week range (Mon-Sun)
  const [yy, mm, dd] = selectedDate.split("-").map(Number);
  const base = new Date(Date.UTC(yy, mm - 1, dd, 12, 0, 0));
  const dayOfWeek = base.getUTCDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(base); monday.setUTCDate(base.getUTCDate() + mondayOffset);
  const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
  const mondayYmd = monday.toISOString().slice(0, 10);
  const sundayYmd = sunday.toISOString().slice(0, 10);

  const filteredBookings = bookings.filter((b) => {
    const ymd = ymdInBogota(new Date(b.start_at));
    if (view === "all") return true;
    if (view === "week") return ymd >= mondayYmd && ymd <= sundayYmd;
    return ymd === selectedDate;
  });
  const todaysSlots = slots.filter((s) => ymdInBogota(new Date(s.start_at)) === selectedDate);
  const availableSlots = slots.filter((s: any) => {
    if (!s.is_open || new Date(s.start_at) < new Date()) return false;
    return !bookings.some((b: any) => b.slot_id === s.id && ["pending","confirmed","completed"].includes(b.status));
  });
  const pendingCount = bookings.filter((b) => b.status === "pending").length;
  const todayCount = bookings.filter((b) => ymdInBogota(new Date(b.start_at)) === selectedDate && ["pending","confirmed","completed"].includes(b.status)).length;

  async function logout() {
    "use server";
    cookies().delete(adminCookieName());
    redirect("/admin");
  }

  async function createSlot(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const date = String(formData.get("date") || "");
    const time = String(formData.get("time") || "");
    const duration = Number(formData.get("duration") || 60);
    if (!date || !time) redirect(`/admin/panel?err=${encodeURIComponent("Falta fecha u hora")}&date=${date}&view=${view}`);
    const startAt = new Date(`${date}T${time}:00-05:00`).toISOString();
    const endAt = new Date(new Date(startAt).getTime() + duration * 60000).toISOString();
    const { data: existingSlots } = await sb.from("slots").select("id,start_at,end_at").gte("start_at", `${date}T00:00:00-05:00`).lte("start_at", `${date}T23:59:59-05:00`);
    const { data: dayBookings } = await sb.from("bookings").select("id,start_at,end_at,travel_buffer_min,status").gte("start_at", `${date}T00:00:00-05:00`).lte("start_at", `${date}T23:59:59-05:00`).in("status", ["pending","confirmed"]);
    const settingsNow = await getSettings();
    const buffer = settingsNow.buffer_min;
    const newEndWithBuffer = addMinutes(endAt, buffer);
    const conflict = (dayBookings || []).some((b: any) => overlaps(startAt, newEndWithBuffer, b.start_at, addMinutes(b.end_at, Number(b.travel_buffer_min || 0))))
      || (existingSlots || []).some((s: any) => overlaps(startAt, endAt, s.start_at, s.end_at));
    if (conflict) redirect(`/admin/panel?err=${encodeURIComponent("Esa hora se cruza con otro turno/espacio.")}&date=${date}&view=${view}`);
    const { error } = await sb.from("slots").insert({ start_at: startAt, end_at: endAt, is_open: true });
    if (error) redirect(`/admin/panel?err=${encodeURIComponent(error.message)}&date=${date}&view=${view}`);
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent("Hora abierta.")}&date=${date}&view=${view}`);
  }

  async function createSlotsBulk(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const date = String(formData.get("date") || "");
    const startTime = String(formData.get("startTime") || "");
    const endTime = String(formData.get("endTime") || "");
    const duration = Number(formData.get("duration") || 60);
    const breakMin = Number(formData.get("breakMin") || 0);
    if (!date || !startTime || !endTime) redirect(`/admin/panel?err=${encodeURIComponent("Falta fecha u horas")}&date=${date}&view=${view}`);
    const start = new Date(`${date}T${startTime}:00-05:00`);
    const end = new Date(`${date}T${endTime}:00-05:00`);
    if (end <= start) redirect(`/admin/panel?err=${encodeURIComponent("La hora final debe ser mayor a la inicial")}&date=${date}&view=${view}`);
    const rows: any[] = [];
    let cursor = new Date(start);
    while (cursor.getTime() + duration * 60000 <= end.getTime()) {
      const s = new Date(cursor); const e = new Date(cursor.getTime() + duration * 60000);
      rows.push({ start_at: s.toISOString(), end_at: e.toISOString(), is_open: true });
      cursor = new Date(e.getTime() + breakMin * 60000);
    }
    if (rows.length === 0) redirect(`/admin/panel?err=${encodeURIComponent("No se generó ninguna hora con ese rango.")}&date=${date}&view=${view}`);
    const { data: existingSlots } = await sb.from("slots").select("start_at,end_at").gte("start_at", `${date}T00:00:00-05:00`).lte("start_at", `${date}T23:59:59-05:00`);
    const filtered = rows.filter(r => !(existingSlots || []).some((s: any) => overlaps(r.start_at, r.end_at, s.start_at, s.end_at)));
    if (filtered.length === 0) redirect(`/admin/panel?err=${encodeURIComponent("Todas esas horas ya existen o se cruzan.")}&date=${date}&view=${view}`);
    const { error } = await sb.from("slots").insert(filtered);
    if (error) redirect(`/admin/panel?err=${encodeURIComponent(error.message)}&date=${date}&view=${view}`);
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent(`${filtered.length} hora(s) abiertas.`)}&date=${date}&view=${view}`);
  }

  async function toggleSlot(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const id = String(formData.get("id") || "");
    const open = String(formData.get("open") || "") === "true";
    const date = String(formData.get("date") || selectedDate);
    await sb.from("slots").update({ is_open: open }).eq("id", id);
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent(open ? "Hora abierta." : "Hora bloqueada.")}&date=${date}&view=${view}`);
  }

  async function deleteSlot(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const id = String(formData.get("id") || "");
    const date = String(formData.get("date") || selectedDate);
    const { data: b } = await sb.from("bookings").select("id").eq("slot_id", id).in("status", ["pending","confirmed","completed"]).maybeSingle();
    if (b) redirect(`/admin/panel?err=${encodeURIComponent("No puedes borrar una hora con un turno activo.")}&date=${date}&view=${view}`);
    await sb.from("slots").delete().eq("id", id);
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent("Hora eliminada.")}&date=${date}&view=${view}`);
  }

  async function setBookingStatus(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const id = String(formData.get("id") || "");
    const status = String(formData.get("status") || "");
    const date = String(formData.get("date") || selectedDate);
    const allowed = ["pending","confirmed","completed","cancelled","no_show","rejected"];
    if (!allowed.includes(status)) redirect(`/admin/panel?err=Estado+inválido&date=${date}&view=${view}`);
    const { data: booking } = await sb.from("bookings").select("*, clients(id,total_cuts,free_earned,birthday_year_used)").eq("id", id).maybeSingle();
    if (!booking) redirect(`/admin/panel?err=Reserva+no+encontrada&date=${date}&view=${view}`);
    const prevStatus = booking.status;
    const patch: any = { status, updated_at: new Date().toISOString() };

    if (status === "completed" && !booking.cut_counted && booking.counts_as_cut) {
      const client = Array.isArray(booking.clients) ? booking.clients[0] : booking.clients;
      if (client) {
        const newTotal = Number(client.total_cuts || 0) + 1;
        const settingsNow = await getSettings();
        const earnedFree = newTotal % (settingsNow.loyalty_every || 10) === 0;
        const clientPatch: any = { total_cuts: newTotal, updated_at: new Date().toISOString() };
        if (earnedFree) clientPatch.free_earned = Number(client.free_earned || 0) + 1;
        if (booking.promo_type === "birthday") {
          const y = Number(ymdInBogota(new Date(booking.start_at)).slice(0, 4));
          clientPatch.birthday_year_used = y;
        }
        await sb.from("clients").update(clientPatch).eq("id", client.id);
        patch.cut_counted = true;
      }
    }
    if (prevStatus === "completed" && booking.cut_counted && ["cancelled","no_show","rejected","pending","confirmed"].includes(status)) {
      const client = Array.isArray(booking.clients) ? booking.clients[0] : booking.clients;
      if (client) {
        const newTotal = Math.max(0, Number(client.total_cuts || 0) - 1);
        const clientPatch: any = { total_cuts: newTotal, updated_at: new Date().toISOString() };
        if (booking.promo_type === "birthday") clientPatch.birthday_year_used = null;
        await sb.from("clients").update(clientPatch).eq("id", client.id);
        patch.cut_counted = false;
      }
    }
    await sb.from("bookings").update(patch).eq("id", id);

    if (["cancelled","rejected"].includes(status) && booking.slot_id) {
      const { data: other } = await sb.from("bookings").select("id").eq("slot_id", booking.slot_id).in("status", ["pending","confirmed","completed"]).neq("id", id).maybeSingle();
      if (!other) await sb.from("slots").update({ is_open: true }).eq("id", booking.slot_id);
    }
    if (["pending","confirmed","completed"].includes(status) && booking.slot_id) {
      await sb.from("slots").update({ is_open: false }).eq("id", booking.slot_id);
    }
    revalidatePath("/"); revalidatePath("/admin/panel"); revalidatePath(`/mi-cita/${booking.code}`);
    redirect(`/admin/panel?msg=${encodeURIComponent("Estado actualizado.")}&date=${date}&view=${view}`);
  }

  async function saveSettings(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const payload = {
      service_name: String(formData.get("service_name") || "Corte completo"),
      service_price: Number(formData.get("service_price") || 30000),
      service_duration_min: Number(formData.get("service_duration_min") || 60),
      birthday_price: Number(formData.get("birthday_price") || 15000),
      loyalty_every: Number(formData.get("loyalty_every") || 10),
      buffer_min: Number(formData.get("buffer_min") || 30),
      admin_whatsapp: String(formData.get("admin_whatsapp") || "573043004442").replace(/\D/g, ""),
      updated_at: new Date().toISOString(),
    };
    await sb.from("settings").upsert({ id: true, ...payload });
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent("Configuración guardada.")}&date=${selectedDate}&view=${view}`);
  }

  async function saveMunicipalities(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const ids = formData.getAll("muni_id").map(String);
    const names = formData.getAll("muni_name").map(String);
    const fees = formData.getAll("muni_fee").map(String);
    const sorts = formData.getAll("muni_sort").map(String);
    const actives = formData.getAll("muni_active").map(String);
    for (let i = 0; i < names.length; i++) {
      const name = names[i]?.trim();
      if (!name) continue;
      const fee = Number(fees[i] || 0);
      const sort_order = Number(sorts[i] || i + 1);
      const active = String(actives[i] || "false") === "true";
      const id = ids[i];
      if (id && id !== "new") {
        await sb.from("municipalities").update({ name, fee, sort_order, active }).eq("id", Number(id));
      }
    }
    const newName = String(formData.get("new_muni_name") || "").trim();
    const newFee = Number(formData.get("new_muni_fee") || 0);
    if (newName) {
      await sb.from("municipalities").insert({ name: newName, fee: newFee, active: true, sort_order: 99 });
    }
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent("Municipios guardados.")}&date=${selectedDate}&view=${view}`);
  }

  async function createManualCut(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const fullName = String(formData.get("full_name") || "").trim();
    const phoneRaw = String(formData.get("phone") || "").trim();
    const birthday = String(formData.get("birthday") || "") || null;
    const municipality = String(formData.get("municipality") || "Medellín");
    const neighborhood = String(formData.get("neighborhood") || "").trim() || "N/A";
    const address = String(formData.get("address") || "").trim() || "N/A";
    const date = String(formData.get("date") || selectedDate);
    const time = String(formData.get("time") || "12:00");
    const servicePrice = Number(formData.get("service_price") || settings.service_price);
    const travelFee = Number(formData.get("travel_fee") || 0);
    const discount = Number(formData.get("discount") || 0);
    const notes = String(formData.get("notes") || "Registrado manualmente");
    if (!fullName || !phoneRaw) redirect(`/admin/panel?err=${encodeURIComponent("Nombre y celular son obligatorios.")}&date=${selectedDate}&view=${view}`);
    const phone = phoneRaw.replace(/\D/g, "");
    const startAt = new Date(`${date}T${time}:00-05:00`).toISOString();
    const endAt = new Date(new Date(startAt).getTime() + (settings.service_duration_min || 60) * 60000).toISOString();
    let { data: client } = await sb.from("clients").select("*").eq("phone", phone).maybeSingle();
    let clientId: string;
    if (client) {
      clientId = client.id;
      await sb.from("clients").update({ full_name: fullName, birthday: birthday || client.birthday, updated_at: new Date().toISOString() }).eq("id", clientId);
    } else {
      const { data: nc, error } = await sb.from("clients").insert({ phone, full_name: fullName, birthday, default_municipality: municipality, default_neighborhood: neighborhood, default_address: address }).select("id").single();
      if (error || !nc) redirect(`/admin/panel?err=${encodeURIComponent("No se pudo crear cliente.")}&date=${selectedDate}&view=${view}`);
      clientId = nc.id;
      client = { id: clientId, total_cuts: 0, free_earned: 0 };
    }
    const { error: bErr } = await sb.from("bookings").insert({
      client_id: clientId, slot_id: null, full_name: fullName, phone, birthday, municipality, neighborhood, address, notes,
      start_at: startAt, end_at: endAt, travel_buffer_min: settings.buffer_min,
      service_price: servicePrice, travel_fee: travelFee, discount,
      total: Math.max(0, servicePrice - discount + travelFee),
      promo_type: discount >= servicePrice ? "loyalty" : (discount > 0 ? "birthday" : null),
      status: "completed", counts_as_cut: true, cut_counted: true,
    });
    if (bErr) redirect(`/admin/panel?err=${encodeURIComponent(bErr.message)}&date=${selectedDate}&view=${view}`);
    const newTotal = Number(client?.total_cuts || 0) + 1;
    const settingsNow = await getSettings();
    const earnedFree = newTotal % (settingsNow.loyalty_every || 10) === 0;
    const clientPatch: any = { total_cuts: newTotal, updated_at: new Date().toISOString() };
    if (earnedFree) clientPatch.free_earned = Number(client?.free_earned || 0) + 1;
    await sb.from("clients").update(clientPatch).eq("id", clientId);
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent("Corte manual registrado.")}&date=${selectedDate}&view=${view}`);
  }

  async function createWhatsappBooking(formData: FormData) {
    "use server";
    requireAdmin();
    const sb = sbOrThrow();
    const fullName = String(formData.get("full_name") || "").trim();
    const phoneRaw = String(formData.get("phone") || "").trim();
    const birthday = String(formData.get("birthday") || "") || null;
    const municipality = String(formData.get("municipality") || "Medellín");
    const neighborhood = String(formData.get("neighborhood") || "").trim();
    const address = String(formData.get("address") || "").trim();
    const notes = String(formData.get("notes") || "").trim();
    const slotId = String(formData.get("slot_id") || "").trim();
    const date = String(formData.get("date") || selectedDate);
    const time = String(formData.get("time") || "09:00");
    const duration = Number(formData.get("duration") || settings.service_duration_min || 60);
    const status = String(formData.get("status") || "confirmed") === "pending" ? "pending" : "confirmed";
    const consentWa = String(formData.get("consent_whatsapp") || "") === "on";
    const errUrl = (e: string) => `/admin/panel?err=${encodeURIComponent(e)}&date=${date}&view=${view}`;
    if (!fullName || !phoneRaw) redirect(errUrl("Nombre y celular son obligatorios."));
    if (!address || !neighborhood) redirect(errUrl("Barrio y dirección son obligatorios."));
    if (!consentWa) redirect(errUrl("Confirma que el cliente autorizó el tratamiento de datos por WhatsApp."));
    const phone = phoneRaw.replace(/\D/g, "");
    if (phone.length < 10) redirect(errUrl("El celular no es válido."));

    let targetSlot: any = null;
    if (slotId) {
      const { data: s } = await sb.from("slots").select("id,start_at,end_at,is_open").eq("id", slotId).maybeSingle();
      if (!s || !s.is_open || new Date(s.start_at) < new Date()) redirect(errUrl("La hora seleccionada ya no está disponible."));
      const { data: taken } = await sb.from("bookings").select("id").eq("slot_id", slotId).in("status", ["pending","confirmed","completed"]).maybeSingle();
      if (taken) redirect(errUrl("Esa hora ya está reservada."));
      targetSlot = s;
    } else {
      if (!date || !time) redirect(errUrl("Selecciona una hora o escribe fecha y hora."));
      const startAt = new Date(`${date}T${time}:00-05:00`).toISOString();
      const endAt = new Date(new Date(startAt).getTime() + duration * 60000).toISOString();
      if (isNaN(new Date(startAt).getTime()) || new Date(startAt) < new Date()) redirect(errUrl("La fecha/hora debe ser futura."));
      const settingsNow = await getSettings();
      const { data: dayBookings } = await sb.from("bookings").select("id,start_at,end_at,travel_buffer_min,status").gte("start_at", startAt).lte("start_at", endAt).in("status", ["pending","confirmed"]);
      const conflict = (dayBookings || []).some((b: any) => overlaps(startAt, addMinutes(endAt, settingsNow.buffer_min), b.start_at, addMinutes(b.end_at, Number(b.travel_buffer_min || 0))));
      if (conflict) redirect(errUrl("Esa hora se cruza con otro turno o desplazamiento."));
      const { data: createdSlot, error: slErr } = await sb.from("slots").insert({ start_at: startAt, end_at: endAt, is_open: true }).select("id,start_at,end_at").single();
      if (slErr || !createdSlot) redirect(errUrl("No se pudo crear la hora: " + (slErr?.message || "")));
      targetSlot = createdSlot;
    }

    const { data: muni } = await sb.from("municipalities").select("name,fee").eq("name", municipality).eq("active", true).maybeSingle();
    if (!muni) redirect(errUrl("Municipio no válido."));

    let { data: client } = await sb.from("clients").select("*").eq("phone", phone).maybeSingle();
    let clientId: string;
    if (client) {
      clientId = client.id;
      await sb.from("clients").update({ full_name: fullName, birthday: birthday || client.birthday, default_municipality: municipality, default_neighborhood: neighborhood, default_address: address, updated_at: new Date().toISOString() }).eq("id", clientId);
    } else {
      const { data: nc, error: cErr } = await sb.from("clients").insert({ phone, full_name: fullName, birthday, default_municipality: municipality, default_neighborhood: neighborhood, default_address: address }).select("id").single();
      if (cErr || !nc) redirect(errUrl("No se pudo crear el cliente."));
      clientId = nc.id;
      client = { id: clientId, total_cuts: 0, free_earned: 0, birthday_year_used: null };
    }

    const settingsNow = await getSettings();
    const appointmentYmd = ymdInBogota(new Date(targetSlot.start_at));
    const year = Number(appointmentYmd.slice(0, 4));
    const { count: pendingCutCount } = await sb.from("bookings").select("id", { count: "exact", head: true }).eq("client_id", clientId).in("status", ["pending","confirmed"]).eq("counts_as_cut", true).eq("cut_counted", false);
    const projectedCuts = Number(client.total_cuts || 0) + (pendingCutCount || 0);
    const loyaltyApplies = (projectedCuts + 1) % (settingsNow.loyalty_every || 10) === 0;
    const { data: bDayUsed } = await sb.from("bookings").select("id").eq("client_id", clientId).eq("promo_type", "birthday").in("status", ["pending","confirmed","completed"]).gte("start_at", `${year}-01-01T00:00:00`).lt("start_at", `${year + 1}-01-01T00:00:00`).maybeSingle();
    const bPromo = getBirthdayPromo({ birthday, appointmentDate: appointmentYmd, birthdayYearUsed: client.birthday_year_used === year || !!bDayUsed ? year : client.birthday_year_used, servicePrice: settingsNow.service_price, birthdayPrice: settingsNow.birthday_price });
    const calc = computeTotal({ servicePrice: settingsNow.service_price, travelFee: muni.fee, loyaltyApplies, birthdayDiscount: bPromo.applies ? bPromo.discount : 0 });

    const { data: booking, error: bkErr } = await sb.from("bookings").insert({
      client_id: clientId, slot_id: targetSlot.id, full_name: fullName, phone, birthday, municipality, neighborhood, address, notes,
      start_at: targetSlot.start_at, end_at: targetSlot.end_at, travel_buffer_min: settingsNow.buffer_min,
      service_price: settingsNow.service_price, travel_fee: muni.fee, discount: calc.discount, total: calc.total, promo_type: calc.promoType,
      status, counts_as_cut: true, cut_counted: false,
    }).select("id,code").single();
    if (bkErr || !booking) redirect(errUrl("No se pudo crear el turno: " + (bkErr?.message || "")));
    await sb.from("slots").update({ is_open: false }).eq("id", targetSlot.id);
    await sb.from("data_consents").insert({ client_id: clientId, phone, full_name: fullName, accepted: true, policy_version: "v1-2026-whatsapp" });

    const when = formatDateTimeCO(targetSlot.start_at);
    const origin = getRequestOrigin();
    const manageUrl = `${origin}/mi-cita/${booking.code}`;
    const msg = [
      `Hola ${firstName(fullName)}, te confirmo tu turno en SG Barber:`,
      ``,
      `*Cuando:* ${when}`,
      `*Servicio:* ${settingsNow.service_name}`,
      `*Direccion:* ${address}, ${neighborhood}, ${municipality}`,
      notes ? `*Indicaciones:* ${notes}` : "",
      ``,
      `*Domicilio:* ${formatCOP(muni.fee)}`,
      calc.discount > 0 ? `*Descuento:* -${formatCOP(calc.discount)} (${calc.promoLabel})` : "",
      `*TOTAL A COBRAR:* ${formatCOP(calc.total)}`,
      ``,
      `*Codigo para consultar o cancelar tu turno:* ${booking.code}`,
      manageUrl ? `*Enlace privado:* ${manageUrl}` : "",
      `El domicilio siempre se cobra. Si necesitas cambiar o cancelar, por favor avisame.`,
      manageUrl ? `*Gestionar mi turno:* ${manageUrl}` : "",
      `— Samuel, SG Barber`,
    ].filter(Boolean).join("\n");
    const waUrl = whatsappLink(phone, msg);
    revalidatePath("/"); revalidatePath("/admin/panel");
    redirect(`/admin/panel?msg=${encodeURIComponent(`Turno ${status === "confirmed" ? "confirmado" : "pendiente"} creado para ${fullName}.`)}&wa=${encodeURIComponent(waUrl)}&date=${ymdInBogota(new Date(targetSlot.start_at))}&view=${view}`);
  }

  const totalToCollect = filteredBookings.filter(b => ["confirmed","completed","pending"].includes(b.status)).reduce((s,b)=>s+Number(b.total||0),0);
  const totalCollectedDone = filteredBookings.filter(b => b.status === "completed").reduce((s,b)=>s+Number(b.total||0),0);

  return (
    <main className="min-h-screen px-4 sm:px-6 py-6 max-w-7xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="section-kicker">SG Barber</p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#F5EFE3] mt-2">Panel de Samuel</h1>
          <p className="small mt-2">Abre horas, confirma turnos y controla la agenda.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/" className="btn-ghost !min-h-[44px]">Ver web</Link>
          <form action={logout}><button className="btn-ghost !min-h-[44px]" type="submit">Salir</button></form>
        </div>
      </div>

      {searchParams.msg && <div className="notice notice-ok mt-5">{searchParams.msg}</div>}
      {searchParams.wa && searchParams.wa.startsWith("https://wa.me/") && (
        <div className="notice notice-ok mt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold">Ahora envíale el turno al cliente por WhatsApp</p>
            <p className="small mt-1">El turno ya quedó registrado en la agenda y la hora fue bloqueada. Falta enviar el mensaje.</p>
          </div>
          <a href={searchParams.wa} target="_blank" rel="noopener noreferrer" className="btn-primary whitespace-nowrap">Abrir WhatsApp y enviar</a>
        </div>
      )}
      {searchParams.err && <div className="notice notice-error mt-5">{searchParams.err}</div>}
      {dbError && <div className="notice notice-error mt-5">{dbError}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
        <Stat label="Pendientes" value={String(pendingCount)} />
        <Stat label="Turnos del día" value={String(todayCount)} />
        <Stat label="A cobrar (filtro)" value={formatCOP(totalToCollect)} />
        <Stat label="Cobrado (atendidos)" value={formatCOP(totalCollectedDone)} />
      </div>

      <div className="card p-4 mt-6 flex flex-col sm:flex-row gap-3 sm:items-end">
        <form className="flex flex-wrap gap-3 items-end" action="/admin/panel" method="get">
          <div>
            <label className="field-label">Fecha</label>
            <input type="date" name="date" defaultValue={selectedDate} className="field-input !min-h-[46px]" />
          </div>
          <div>
            <label className="field-label">Vista</label>
            <select name="view" defaultValue={view} className="field-input !min-h-[46px]">
              <option value="day">Día</option>
              <option value="week">Semana</option>
              <option value="all">Todas</option>
            </select>
          </div>
          <button className="btn-primary !min-h-[46px]" type="submit">Ver</button>
        </form>
        <div className="small sm:ml-auto">
          {view === "week" ? `Semana: ${bogotaDateLabel(mondayYmd)} â€” ${bogotaDateLabel(sundayYmd)}` : view === "day" ? `Día: ${bogotaDateLabel(selectedDate)}` : "Mostrando todas las reservas"}
        </div>
      </div>

      <section className="card p-5 mt-6 border-[rgba(201,164,92,0.35)]">
        <h2 className="font-display text-xl text-[#E8D9B5]">Dar turno por WhatsApp</h2>
        <p className="small mt-1">Cuando un cliente te escribe, dale una hora aquí. El turno queda registrado, la hora se bloquea y se prepara el mensaje de confirmación para WhatsApp.</p>
        <form action={createWhatsappBooking} className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="field-label">Nombre del cliente</label>
            <input name="full_name" className="field-input" required />
          </div>
          <div>
            <label className="field-label">Celular / WhatsApp</label>
            <input name="phone" className="field-input" placeholder="300 123 4567" required />
          </div>
          <div>
            <label className="field-label">Cumpleaños (para promo)</label>
            <input name="birthday" type="date" className="field-input" />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label">Hora disponible (o crea una abajo)</label>
            <select name="slot_id" className="field-input">
              <option value="">-- Crear hora nueva con fecha/hora --</option>
              {availableSlots.slice(0, 60).map((s: any) => (
                <option key={s.id} value={s.id}>{formatDateTimeCO(s.start_at)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Fecha (si creas hora)</label>
            <input name="date" type="date" defaultValue={selectedDate} className="field-input" />
          </div>
          <div>
            <label className="field-label">Hora (si creas hora)</label>
            <input name="time" type="time" className="field-input" />
          </div>
          <div>
            <label className="field-label">Municipio</label>
            <select name="municipality" className="field-input" defaultValue="Medellín">
              {municipalities.map((m: any) => <option key={m.name} value={m.name}>{m.name} (+{formatCOP(m.fee)})</option>)}
            </select>
          </div>
          <div>
            <label className="field-label">Barrio</label>
            <input name="neighborhood" className="field-input" required />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label">Dirección</label>
            <input name="address" className="field-input" required />
          </div>
          <div>
            <label className="field-label">Estado</label>
            <select name="status" className="field-input" defaultValue="confirmed">
              <option value="confirmed">Confirmado</option>
              <option value="pending">Pendiente</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="field-label">Indicaciones (opcional)</label>
            <input name="notes" className="field-input" placeholder="Portería, referencias..." />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="flex gap-3 items-start cursor-pointer text-sm text-[#CFC3AE]">
              <input type="checkbox" name="consent_whatsapp" className="mt-1 w-5 h-5 accent-[#C9A45C] flex-shrink-0" required />
              <span>El cliente autorizó por WhatsApp el tratamiento de sus datos para agendar el turno y recibir la confirmación (Ley 1581).</span>
            </label>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <button className="btn-primary w-full" type="submit">Crear turno y preparar WhatsApp</button>
          </div>
        </form>
      </section>

      <div className="grid xl:grid-cols-2 gap-6 mt-6">
        <section className="card p-5">
          <h2 className="font-display text-xl text-[#E8D9B5]">Abrir horas</h2>
          <p className="small mt-1">Crea horas disponibles para que los clientes reserven (hora Colombia).</p>
          <form action={createSlot} className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            <div className="col-span-2 sm:col-span-1">
              <label className="field-label">Fecha</label>
              <input type="date" name="date" defaultValue={selectedDate} className="field-input" required />
            </div>
            <div>
              <label className="field-label">Hora</label>
              <input type="time" name="time" className="field-input" required />
            </div>
            <div>
              <label className="field-label">Duración (min)</label>
              <input type="number" name="duration" defaultValue={settings.service_duration_min} min={15} step={5} className="field-input" />
            </div>
            <button className="btn-primary" type="submit">Abrir hora</button>
          </form>

          <details className="mt-5">
            <summary className="cursor-pointer text-sm text-[#C9A45C] font-semibold">Abrir varias horas seguidas</summary>
            <form action={createSlotsBulk} className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
              <div className="col-span-2 sm:col-span-1">
                <label className="field-label">Fecha</label>
                <input type="date" name="date" defaultValue={selectedDate} className="field-input" required />
              </div>
              <div>
                <label className="field-label">Desde</label>
                <input type="time" name="startTime" defaultValue="09:00" className="field-input" required />
              </div>
              <div>
                <label className="field-label">Hasta</label>
                <input type="time" name="endTime" defaultValue="18:00" className="field-input" required />
              </div>
              <div>
                <label className="field-label">Descanso (min)</label>
                <input type="number" name="breakMin" defaultValue={settings.buffer_min} min={0} step={5} className="field-input" />
              </div>
              <div>
                <label className="field-label">Duración</label>
                <input type="number" name="duration" defaultValue={settings.service_duration_min} min={15} step={5} className="field-input" />
              </div>
              <button className="btn-outline col-span-2 sm:col-span-5" type="submit">Generar horas</button>
            </form>
          </details>

          <div className="mt-6">
            <h3 className="text-sm font-bold text-[#E8D9B5] mb-3">Horas del día ({todaysSlots.length})</h3>
            {todaysSlots.length === 0 ? (
              <p className="small">No hay horas creadas para este día.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-auto pr-1">
                {todaysSlots.map((s: any) => {
                  const slotBooking = bookings.find((b: any) => b.slot_id === s.id && ["pending","confirmed","completed"].includes(b.status));
                  return (
                    <div key={s.id} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-black/20 border border-[rgba(232,217,181,0.08)]">
                      <div>
                        <p className="text-sm text-[#F0E8D8] font-semibold">{formatDateTimeCO(s.start_at)}</p>
                        <p className="text-xs text-[#AFA695]">
                          {slotBooking ? `Reservada: ${slotBooking.full_name} (${STATUS_LABELS[slotBooking.status] || slotBooking.status})` : s.is_open ? "Disponible" : "Bloqueada"}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {!slotBooking && (
                          <form action={toggleSlot}>
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="open" value={s.is_open ? "false" : "true"} />
                            <input type="hidden" name="date" value={selectedDate} />
                            <button className="btn-ghost !min-h-[38px] !px-3 !text-xs" type="submit">{s.is_open ? "Bloquear" : "Abrir"}</button>
                          </form>
                        )}
                        {!slotBooking && (
                          <form action={deleteSlot}>
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="date" value={selectedDate} />
                            <button className="btn-ghost !min-h-[38px] !px-3 !text-xs !text-[#F2A0A0]" type="submit">Borrar</button>
                          </form>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-display text-xl text-[#E8D9B5]">Registrar corte hecho por fuera</h2>
          <p className="small mt-1">Para cortes que no se reservaron por la web. Suma al conteo de fidelidad.</p>
          <form action={createManualCut} className="mt-4 grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2"><label className="field-label">Nombre</label><input name="full_name" className="field-input" required /></div>
            <div><label className="field-label">Celular</label><input name="phone" className="field-input" required /></div>
            <div><label className="field-label">Cumpleaños (opcional)</label><input name="birthday" type="date" className="field-input" /></div>
            <div>
              <label className="field-label">Municipio</label>
              <select name="municipality" className="field-input" defaultValue="Medellín">
                {municipalities.map((m: any) => <option key={m.name} value={m.name}>{m.name}</option>)}
              </select>
            </div>
            <div><label className="field-label">Barrio</label><input name="neighborhood" className="field-input" placeholder="Opcional" /></div>
            <div className="sm:col-span-2"><label className="field-label">Dirección</label><input name="address" className="field-input" placeholder="Opcional" /></div>
            <div><label className="field-label">Fecha</label><input name="date" type="date" className="field-input" defaultValue={selectedDate} required /></div>
            <div><label className="field-label">Hora</label><input name="time" type="time" className="field-input" defaultValue="12:00" required /></div>
            <div><label className="field-label">Precio servicio</label><input name="service_price" type="number" className="field-input" defaultValue={settings.service_price} /></div>
            <div><label className="field-label">Domicilio</label><input name="travel_fee" type="number" className="field-input" defaultValue={5000} /></div>
            <div><label className="field-label">Descuento</label><input name="discount" type="number" className="field-input" defaultValue={0} /></div>
            <div><label className="field-label">Notas</label><input name="notes" className="field-input" placeholder="Ej: corte por fuera" /></div>
            <div className="sm:col-span-2"><button className="btn-primary w-full" type="submit">Registrar corte atendido</button></div>
          </form>
        </section>
      </div>

      <section className="card p-5 mt-6">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-display text-xl text-[#E8D9B5]">Turnos / agenda</h2>
            <p className="small mt-1">Confirma, rechaza, marca atendido o no asistió. También puedes avisar por WhatsApp.</p>
          </div>
          <p className="small">{filteredBookings.length} turno(s) en esta vista</p>
        </div>

        {filteredBookings.length === 0 ? (
          <p className="small mt-5">No hay turnos para esta vista.</p>
        ) : (
          <div className="table-wrap mt-4">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Cuándo</th>
                  <th>Cliente</th>
                  <th>Ubicación</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.map((b: any) => {
                  const manageUrl = `${getRequestOrigin()}/mi-cita/${b.code}`;
                  const waConfirm = whatsappLink(b.phone, `Hola ${firstName(b.full_name)}, tu turno en SG Barber fue CONFIRMADO para ${formatDateTimeCO(b.start_at)}. Total: ${formatCOP(b.total)} (${b.municipality}, ${b.address}).\n\n*Codigo para consultar o cancelar:* ${b.code}\n*Enlace privado:* ${manageUrl}\n\nTe veo pronto. — Samuel`);
                  const waReject = whatsappLink(b.phone, `Hola ${firstName(b.full_name)}, no pude confirmar tu turno en SG Barber para ${formatDateTimeCO(b.start_at)}. ¿Quieres que busquemos otra hora? â€” Samuel`);
                  const clientCuts = (Array.isArray(b.clients) ? b.clients[0]?.total_cuts : b.clients?.total_cuts) ?? 0;
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="font-semibold text-[#F0E8D8] whitespace-nowrap">{formatDateTimeCO(b.start_at)}</div>
                        <div className="text-xs text-[#AFA695] mt-1">Buffer: {b.travel_buffer_min || 0} min</div>
                        {b.promo_type && <div className="text-xs text-[#D9C28A] mt-1">Promo: {b.promo_type === "loyalty" ? "10º gratis" : "Cumpleaños"}</div>}
                      </td>
                      <td>
                        <div className="font-semibold text-[#F0E8D8]">{b.full_name}</div>
                        <div className="text-xs text-[#CFC3AE] mt-1"><a className="underline underline-offset-2" href={`https://wa.me/${String(b.phone).replace(/\D/g,"")}`} target="_blank" rel="noreferrer">{b.phone}</a></div>
                        <div className="text-xs text-[#AFA695] mt-1">Cortes: {clientCuts} · Cumple: {b.birthday || "-"}</div>
                        {b.notes && <div className="text-xs text-[#AFA695] mt-1">Nota: {b.notes}</div>}
                      </td>
                      <td>
                        <div className="text-sm text-[#E8DCC8]">{b.municipality} · {b.neighborhood}</div>
                        <div className="text-xs text-[#AFA695] mt-1">{b.address}</div>
                        <a className="text-xs text-[#C9A45C] underline underline-offset-2 mt-1 inline-block" href={mapsLink(b.address, b.municipality)} target="_blank" rel="noreferrer">Abrir mapa</a>
                      </td>
                      <td>
                        <div className="font-semibold text-[#E8D9B5] whitespace-nowrap">{formatCOP(b.total)}</div>
                        <div className="text-xs text-[#AFA695] mt-1">Serv. {formatCOP(b.service_price)} + Dom. {formatCOP(b.travel_fee)}</div>
                        {Number(b.discount) > 0 && <div className="text-xs text-[#9DD7A7]">Desc. -{formatCOP(b.discount)}</div>}
                      </td>
                      <td><span className={`badge badge-${b.status}`}>{STATUS_LABELS[b.status] || b.status}</span></td>
                      <td>
                        <div className="flex flex-wrap gap-2 min-w-[240px]">
                          {b.status === "pending" && (
                            <>
                              <form action={setBookingStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value="confirmed" /><input type="hidden" name="date" value={selectedDate} /><input type="hidden" name="view" value={view} /><button className="btn-ghost !min-h-[34px] !px-2 !text-xs" type="submit">Confirmar</button></form>
                              <form action={setBookingStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value="rejected" /><input type="hidden" name="date" value={selectedDate} /><input type="hidden" name="view" value={view} /><button className="btn-ghost !min-h-[34px] !px-2 !text-xs !text-[#F2A0A0]" type="submit">Rechazar</button></form>
                            </>
                          )}
                          {b.status === "confirmed" && (
                            <>
                              <form action={setBookingStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value="completed" /><input type="hidden" name="date" value={selectedDate} /><input type="hidden" name="view" value={view} /><button className="btn-ghost !min-h-[34px] !px-2 !text-xs" type="submit">Atendido</button></form>
                              <form action={setBookingStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value="no_show" /><input type="hidden" name="date" value={selectedDate} /><input type="hidden" name="view" value={view} /><button className="btn-ghost !min-h-[34px] !px-2 !text-xs !text-[#F2A0A0]" type="submit">No asistió</button></form>
                              <form action={setBookingStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value="cancelled" /><input type="hidden" name="date" value={selectedDate} /><input type="hidden" name="view" value={view} /><button className="btn-ghost !min-h-[34px] !px-2 !text-xs !text-[#F2A0A0]" type="submit">Cancelar</button></form>
                            </>
                          )}
                          {b.status === "pending" && <a className="btn-ghost !min-h-[34px] !px-2 !text-xs" href={waConfirm} target="_blank" rel="noreferrer">WA confirmar</a>}
                          {(b.status === "pending" || b.status === "confirmed") && <a className="btn-ghost !min-h-[34px] !px-2 !text-xs" href={waReject} target="_blank" rel="noreferrer">WA rechazar</a>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid xl:grid-cols-2 gap-6 mt-6">
        <section className="card p-5">
          <h2 className="font-display text-xl text-[#E8D9B5]">Configuración</h2>
          <p className="small mt-1">Ajusta precio, duración, buffer de desplazamiento y WhatsApp.</p>
          <form action={saveSettings} className="mt-4 grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2"><label className="field-label">Nombre del servicio</label><input name="service_name" className="field-input" defaultValue={settings.service_name} /></div>
            <div><label className="field-label">Precio servicio (COP)</label><input name="service_price" type="number" className="field-input" defaultValue={settings.service_price} /></div>
            <div><label className="field-label">Precio cumpleaños (COP)</label><input name="birthday_price" type="number" className="field-input" defaultValue={settings.birthday_price} /></div>
            <div><label className="field-label">Duración (min)</label><input name="service_duration_min" type="number" className="field-input" defaultValue={settings.service_duration_min} /></div>
            <div><label className="field-label">Buffer desplazamiento (min)</label><input name="buffer_min" type="number" className="field-input" defaultValue={settings.buffer_min} /></div>
            <div><label className="field-label">Cada cuántos cortes hay gratis</label><input name="loyalty_every" type="number" className="field-input" defaultValue={settings.loyalty_every} /></div>
            <div><label className="field-label">WhatsApp (con indicativo)</label><input name="admin_whatsapp" className="field-input" defaultValue={settings.admin_whatsapp} /></div>
            <div className="sm:col-span-2"><button className="btn-primary w-full" type="submit">Guardar configuración</button></div>
          </form>
        </section>

        <section className="card p-5">
          <h2 className="font-display text-xl text-[#E8D9B5]">Municipios y domicilios</h2>
          <p className="small mt-1">Edita tarifas o desactiva municipios. Para agregar uno nuevo, usa la fila final.</p>
          <form action={saveMunicipalities} className="mt-4 space-y-3">
            {municipalities.map((m: any, idx: number) => (
              <div key={m.id || m.name} className="grid grid-cols-12 gap-2 items-center">
                <input type="hidden" name="muni_id" value={m.id ?? "new"} />
                <input name="muni_name" defaultValue={m.name} className="field-input col-span-5 !min-h-[44px]" />
                <input name="muni_fee" type="number" defaultValue={m.fee} className="field-input col-span-3 !min-h-[44px]" />
                <input name="muni_sort" type="number" defaultValue={m.sort_order ?? idx + 1} className="field-input col-span-2 !min-h-[44px]" />
                <select name="muni_active" defaultValue={m.active ? "true" : "false"} className="field-input col-span-2 !min-h-[44px]">
                  <option value="true">Activo</option>
                  <option value="false">Oculto</option>
                </select>
              </div>
            ))}
            <div className="soft-divider !my-2" />
            <p className="text-sm text-[#CFC3AE]">Agregar municipio nuevo</p>
            <div className="grid grid-cols-12 gap-2 items-center">
              <input name="new_muni_name" placeholder="Nombre" className="field-input col-span-7 !min-h-[44px]" />
              <input name="new_muni_fee" type="number" placeholder="Domicilio" className="field-input col-span-5 !min-h-[44px]" />
            </div>
            <button className="btn-primary w-full mt-2" type="submit">Guardar municipios</button>
          </form>
        </section>
      </div>

      <section className="card p-5 mt-6 mb-10">
        <h2 className="font-display text-xl text-[#E8D9B5]">Clientes</h2>
        <p className="small mt-1">Historial básico y conteo de cortes por celular.</p>
        {clients.length === 0 ? <p className="small mt-4">Aún no hay clientes.</p> : (
          <div className="table-wrap mt-4">
            <table className="admin-table">
              <thead><tr><th>Cliente</th><th>Celular</th><th>Cortes</th><th>Gratis ganados</th><th>Cumpleaños</th><th>Ãšltima dirección</th></tr></thead>
              <tbody>
                {clients.map((c: any) => (
                  <tr key={c.id}>
                    <td className="text-[#F0E8D8] font-semibold">{c.full_name}</td>
                    <td><a className="underline underline-offset-2 text-[#CFC3AE]" href={`https://wa.me/${String(c.phone).replace(/\D/g,"")}`} target="_blank" rel="noreferrer">{c.phone}</a></td>
                    <td>{c.total_cuts}</td>
                    <td>{c.free_earned || 0}</td>
                    <td>{c.birthday || "-"}</td>
                    <td className="text-xs text-[#AFA695]">{[c.default_municipality, c.default_neighborhood, c.default_address].filter(Boolean).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-[0.12em] text-[#AFA695] font-bold">{label}</p>
      <p className="mt-2 font-display text-2xl text-[#F2E8D2]">{value}</p>
    </div>
  );
}
function firstName(name: string) {
  return (name || "").trim().split(/\s+/)[0] || "cliente";
}

