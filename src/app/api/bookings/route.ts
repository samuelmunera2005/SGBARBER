import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { getMunicipalities, getSettings } from "@/lib/data";
import {
  BUSINESS,
  computeTotal,
  getBirthdayPromo,
  normalizePhone,
  isValidPhone,
  whatsappLink,
} from "@/lib/config";
import { formatDateTimeCO, ymdInBogota, addMinutes, overlaps } from "@/lib/time";
import { getRequestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";

const Body = z.object({
  slotId: z.string().min(10),
  fullName: z.string().min(2).max(120),
  phone: z.string().min(7).max(20),
  birthday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  municipality: z.string().min(2).max(80),
  neighborhood: z.string().min(2).max(120),
  address: z.string().min(5).max(200),
  notes: z.string().max(500).optional().default(""),
  consent: z.boolean(),
  website: z.string().optional().default(""), // honeypot
});

export async function POST(req: Request) {
  try {
    const json = await req.json().catch(() => null);
    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Revisa los datos del formulario." }, { status: 400 });
    }
    const body = parsed.data;

    // honeypot
    if (body.website && body.website.trim().length > 0) {
      return NextResponse.json({ ok: true });
    }

    if (!body.consent) {
      return NextResponse.json({ error: "Debes autorizar el tratamiento de datos." }, { status: 400 });
    }
    if (!isValidPhone(body.phone)) {
      return NextResponse.json({ error: "El número de celular no parece válido." }, { status: 400 });
    }

    const [settings, municipalities] = await Promise.all([getSettings(), getMunicipalities(true)]);
    const muni = municipalities.find((m) => m.name.toLowerCase() === body.municipality.toLowerCase());
    if (!muni) {
      return NextResponse.json({ error: "El municipio seleccionado no es válido." }, { status: 400 });
    }

    const phone = normalizePhone(body.phone);
    const fullName = body.fullName.trim();
    const neighborhood = body.neighborhood.trim();
    const address = body.address.trim();
    const notes = (body.notes || "").trim();

    if (!isSupabaseConfigured()) {
      // Fallback: no DB configured. Return a WhatsApp link so the business is still usable.
      const fakeCode = "LOCAL";
      const total = settings.service_price + muni.fee;
      const text =
        `Hola Samuel, quiero agendar un corte a domicilio (SG Barber).\n\n` +
        `Nombre: ${fullName}\n` +
        `Celular: ${body.phone}\n` +
        `Cumpleaños: ${body.birthday}\n` +
        `Municipio: ${muni.name}\n` +
        `Barrio: ${neighborhood}\n` +
        `Dirección: ${address}\n` +
        `Indicaciones: ${notes || "N/A"}\n` +
        `Total estimado: $${total.toLocaleString("es-CO")} COP (servicio + domicilio)\n\n` +
        `(La web aún no tiene base de datos conectada; por favor confírmame la hora por aquí.)`;
      return NextResponse.json({
        ok: true,
        offline: true,
        code: fakeCode,
        manageUrl: "/",
        whatsappUrl: whatsappLink(settings.admin_whatsapp || BUSINESS.whatsapp, text),
        summary: "Por confirmar por WhatsApp",
        total,
        discount: 0,
        promoLabel: null,
        message: "La base de datos no está configurada. Se generó el mensaje de WhatsApp.",
      });
    }

    const sb = getSupabaseAdmin();
    if (!sb) return NextResponse.json({ error: "No se pudo conectar a la base de datos." }, { status: 500 });

    // 1) Load slot
    const { data: slot, error: slotErr } = await sb
      .from("slots")
      .select("id,start_at,end_at,is_open")
      .eq("id", body.slotId)
      .maybeSingle();
    if (slotErr || !slot) return NextResponse.json({ error: "La hora seleccionada no existe." }, { status: 400 });
    if (!slot.is_open) return NextResponse.json({ error: "Esa hora ya no está disponible.", code: "SLOT_TAKEN" }, { status: 409 });
    if (new Date(slot.start_at) < new Date()) return NextResponse.json({ error: "Esa hora ya pasó. Elige otra." }, { status: 400 });

    // 2) Ensure slot not already taken by an active booking
    const { data: existingBooking } = await sb
      .from("bookings")
      .select("id,status")
      .eq("slot_id", slot.id)
      .in("status", ["pending", "confirmed", "completed"])
      .maybeSingle();
    if (existingBooking) {
      // also close slot defensively
      await sb.from("slots").update({ is_open: false }).eq("id", slot.id);
      return NextResponse.json({ error: "Esa hora ya fue reservada. Elige otra.", code: "SLOT_TAKEN" }, { status: 409 });
    }

    // 3) Overlap check (includes travel buffer) against active bookings
    const dayStart = new Date(slot.start_at);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(slot.start_at);
    dayEnd.setHours(23, 59, 59, 999);
    const { data: dayBookings } = await sb
      .from("bookings")
      .select("id,start_at,end_at,travel_buffer_min,status")
      .gte("start_at", dayStart.toISOString())
      .lte("start_at", dayEnd.toISOString())
      .in("status", ["pending", "confirmed"]);

    const newStart = slot.start_at;
    const newEnd = addMinutes(slot.end_at, settings.buffer_min);
    const conflict = (dayBookings || []).some((b) => {
      const bStart = b.start_at as string;
      const bEnd = addMinutes(b.end_at as string, Number(b.travel_buffer_min || 0));
      return overlaps(newStart, newEnd, bStart, bEnd);
    });
    if (conflict) {
      return NextResponse.json({ error: "Esa hora se cruza con otro turno/desplazamiento. Elige otra." }, { status: 409 });
    }

    // 4) Upsert client by phone
    const { data: existingClient } = await sb
      .from("clients")
      .select("*")
      .eq("phone", phone)
      .maybeSingle();

    let clientId: string;
    let totalCuts = 0;
    let birthdayYearUsed: number | null = null;

    if (existingClient) {
      clientId = existingClient.id;
      totalCuts = Number(existingClient.total_cuts || 0);
      birthdayYearUsed = existingClient.birthday_year_used ?? null;
      await sb
        .from("clients")
        .update({
          full_name: fullName,
          birthday: body.birthday,
          default_municipality: muni.name,
          default_neighborhood: neighborhood,
          default_address: address,
          updated_at: new Date().toISOString(),
        })
        .eq("id", clientId);
    } else {
      const { data: created, error: cErr } = await sb
        .from("clients")
        .insert({
          phone,
          full_name: fullName,
          birthday: body.birthday,
          default_municipality: muni.name,
          default_neighborhood: neighborhood,
          default_address: address,
          total_cuts: 0,
          free_earned: 0,
          birthday_year_used: null,
        })
        .select("id")
        .single();
      if (cErr || !created) {
        console.error("client create error", cErr);
        return NextResponse.json({ error: "No se pudo guardar el cliente." }, { status: 500 });
      }
      clientId = created.id;
      totalCuts = 0;
      birthdayYearUsed = null;
    }

    // 5) Promo calculation (final, on server)
    const appointmentYmd = ymdInBogota(new Date(slot.start_at));
    const year = Number(appointmentYmd.slice(0, 4));

    // Count active bookings that will count as cuts but are not counted yet (pending/confirmed)
    const { count: pendingCutCount } = await sb
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .in("status", ["pending", "confirmed"])
      .eq("counts_as_cut", true)
      .eq("cut_counted", false);
    const projectedCuts = totalCuts + (pendingCutCount || 0);
    const loyaltyApplies = (projectedCuts + 1) % settings.loyalty_every === 0; // nth cut is free

    // Birthday: also block if another booking this year already claimed birthday promo
    const { data: birthdayUsedBooking } = await sb
      .from("bookings")
      .select("id")
      .eq("client_id", clientId)
      .eq("promo_type", "birthday")
      .in("status", ["pending", "confirmed", "completed"])
      .gte("start_at", `${year}-01-01T00:00:00`)
      .lt("start_at", `${year + 1}-01-01T00:00:00`)
      .maybeSingle();
    const birthdayYearUsedEffective = birthdayYearUsed === year || !!birthdayUsedBooking ? year : birthdayYearUsed;

    const bPromo = getBirthdayPromo({
      birthday: body.birthday,
      appointmentDate: appointmentYmd,
      birthdayYearUsed: birthdayYearUsedEffective,
      servicePrice: settings.service_price,
      birthdayPrice: settings.birthday_price,
    });
    const { discount, total, promoType, promoLabel } = computeTotal({
      servicePrice: settings.service_price,
      travelFee: muni.fee,
      loyaltyApplies,
      birthdayDiscount: bPromo.applies ? bPromo.discount : 0,
    });

    // 6) Create booking (pending)
    const { data: booking, error: bErr } = await sb
      .from("bookings")
      .insert({
        client_id: clientId,
        slot_id: slot.id,
        full_name: fullName,
        phone,
        birthday: body.birthday,
        municipality: muni.name,
        neighborhood,
        address,
        notes,
        start_at: slot.start_at,
        end_at: slot.end_at,
        travel_buffer_min: settings.buffer_min,
        service_price: settings.service_price,
        travel_fee: muni.fee,
        discount,
        total,
        promo_type: promoType,
        status: "pending",
        counts_as_cut: true,
        cut_counted: false,
      })
      .select("id,code")
      .single();

    if (bErr || !booking) {
      console.error("booking create error", bErr);
      return NextResponse.json({ error: "No se pudo crear la reserva. Intenta otra vez." }, { status: 500 });
    }

    // 7) Mark slot as taken (closed for public)
    await sb.from("slots").update({ is_open: false }).eq("id", slot.id);

    // 8) Save consent
    await sb.from("data_consents").insert({
      client_id: clientId,
      phone,
      full_name: fullName,
      accepted: true,
      policy_version: "v1-2026",
    });

    // 9) Build WhatsApp message for the barber
    const when = formatDateTimeCO(slot.start_at);
    const origin = req.headers.get("origin") || getRequestOrigin();
    const manageUrl = `${origin}/mi-cita/${booking.code}`;

    const lines = [
      `Hola Samuel, quiero confirmar este turno en SG Barber:`,
      ``,
      `*Cliente:* ${fullName}`,
      `*Celular:* ${body.phone}`,
      `*Cumpleaños:* ${body.birthday}`,
      `*Cuando:* ${when}`,
      `*Municipio:* ${muni.name}`,
      `*Barrio:* ${neighborhood}`,
      `*Dirección:* ${address}`,
      `*Indicaciones:* ${notes || "N/A"}`,
      ``,
      `*Servicio:* ${settings.service_name} (${formatCOP(settings.service_price)})`,
      `*Domicilio:* ${formatCOP(muni.fee)}`,
      `*Descuento:* ${discount > 0 ? `- ${formatCOP(discount)} (${promoLabel || "promo"})` : "No aplica"}`,
      `*TOTAL A COBRAR:* ${formatCOP(total)}`,
      ``,
      `*Estado:* Pendiente de confirmación`,
      `*Código:* ${booking.code}`,
      `*Gestionar turno:* ${manageUrl}`,
    ];

    const whatsappUrl = whatsappLink(settings.admin_whatsapp || BUSINESS.whatsapp, lines.join("\n"));

    return NextResponse.json({
      ok: true,
      code: booking.code,
      manageUrl,
      whatsappUrl,
      summary: when,
      total,
      discount,
      promoLabel,
    });
  } catch (e) {
    console.error("booking POST error", e);
    return NextResponse.json({ error: "Ocurrió un error inesperado. Intenta de nuevo." }, { status: 500 });
  }
}

function formatCOP(n: number) {
  return n.toLocaleString("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
}
