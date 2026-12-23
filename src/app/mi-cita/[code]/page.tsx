import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import { formatCOP, STATUS_LABELS, whatsappLink, BUSINESS, mapsLink } from "@/lib/config";
import { formatDateTimeCO } from "@/lib/time";
import { getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mi turno | SG Barber" };

async function getBooking(code: string) {
  if (!isSupabaseConfigured()) return null;
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const { data } = await sb
    .from("bookings")
    .select("*, clients(total_cuts, free_earned, full_name)")
    .eq("code", code)
    .maybeSingle();
  return data;
}

export default async function MiCitaPage({
  params,
  searchParams,
}: {
  params: { code: string };
  searchParams: { msg?: string; err?: string };
}) {
  const code = params.code;
  const booking = await getBooking(code);
  if (!booking) {
    if (!isSupabaseConfigured()) {
      return (
        <main className="min-h-screen px-5 py-10 max-w-xl mx-auto">
          <Link href="/" className="text-sm text-[#C9A45C] underline underline-offset-4">← Inicio</Link>
          <div className="card p-6 mt-8">
            <h1 className="font-display text-2xl text-[#F5EFE3]">Consulta no disponible</h1>
            <p className="mt-3 text-[#CFC3AE]">La base de datos aún no está configurada. Si ya reservaste, escríbele a Samuel por WhatsApp.</p>
            <a className="btn-primary w-full mt-5" href={whatsappLink(BUSINESS.whatsapp, "Hola Samuel, quiero consultar mi turno en SG Barber.")} target="_blank" rel="noopener noreferrer">Hablar por WhatsApp</a>
          </div>
        </main>
      );
    }
    notFound();
  }

  const settings = await getSettings();
  const client = Array.isArray(booking.clients) ? booking.clients[0] : booking.clients;
  const totalCuts = Number(client?.total_cuts || 0);
  const loyaltyEvery = settings.loyalty_every || 10;
  const cutsInCycle = totalCuts % loyaltyEvery;
  const cutsToFree = cutsInCycle === 0 ? (totalCuts === 0 ? loyaltyEvery : 0) : loyaltyEvery - cutsInCycle;
  const status = String(booking.status);
  const canCancel = status === "pending" || status === "confirmed";

  async function cancelBooking() {
    "use server";
    if (!isSupabaseConfigured()) return;
    const sb = getSupabaseAdmin();
    if (!sb) return;
    const { data: b } = await sb.from("bookings").select("id,status,slot_id,code").eq("code", code).maybeSingle();
    if (!b) return;
    if (!["pending", "confirmed"].includes(b.status)) return;
    await sb.from("bookings").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", b.id);
    // Reopen slot if no other active booking points to it
    if (b.slot_id) {
      const { data: other } = await sb
        .from("bookings")
        .select("id")
        .eq("slot_id", b.slot_id)
        .in("status", ["pending", "confirmed", "completed"])
        .maybeSingle();
      if (!other) {
        await sb.from("slots").update({ is_open: true }).eq("id", b.slot_id);
      }
    }
    revalidatePath(`/mi-cita/${code}`);
    redirect(`/mi-cita/${code}?msg=Tu+turno+fue+cancelado.`);
  }

  const waMsg = whatsappLink(
    settings.admin_whatsapp || BUSINESS.whatsapp,
    `Hola Samuel, soy ${booking.full_name}. Te escribo por mi turno (${booking.code}) del ${formatDateTimeCO(booking.start_at)}.`
  );

  const statusBadge = `badge badge-${status}`;

  return (
    <main className="min-h-screen px-5 py-10 max-w-2xl mx-auto">
      <Link href="/" className="text-sm text-[#C9A45C] underline underline-offset-4">← Volver al inicio</Link>

      <div className="mt-8 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="section-kicker">Tu turno</p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#F5EFE3] mt-2">Hola, {firstName(booking.full_name)}</h1>
        </div>
        <span className={statusBadge}>{STATUS_LABELS[status] || status}</span>
      </div>

      {searchParams.msg && <div className="notice notice-ok mt-5">{searchParams.msg}</div>}
      {searchParams.err && <div className="notice notice-error mt-5">{searchParams.err}</div>}

      <div className="card p-6 mt-6 space-y-3">
        <h2 className="font-display text-xl text-[#E8D9B5]">Detalle de la cita</h2>
        <Info label="Cuándo" value={formatDateTimeCO(booking.start_at)} />
        <Info label="Servicio" value={`${settings.service_name} (${formatCOP(settings.service_price)})`} />
        <Info label="Municipio" value={booking.municipality} />
        <Info label="Barrio" value={booking.neighborhood} />
        <Info label="Dirección" value={booking.address} />
        {booking.notes && <Info label="Indicaciones" value={booking.notes} />}
        <div className="soft-divider !my-3" />
        <Info label="Domicilio" value={formatCOP(booking.travel_fee)} />
        <Info label="Descuento" value={booking.discount > 0 ? `- ${formatCOP(booking.discount)}${booking.promo_type === "loyalty" ? " (10º corte gratis)" : booking.promo_type === "birthday" ? " (cumpleaños)" : ""}` : "No aplica"} />
        <div className="flex justify-between gap-4 py-1 text-lg">
          <span className="text-[#F5EFE3] font-semibold">Total</span>
          <span className="text-[#E8D9B5] font-display text-2xl">{formatCOP(booking.total)}</span>
        </div>
        <p className="small">El domicilio siempre se cobra. El total final lo confirma Samuel al atenderte.</p>
      </div>

      <div className="card p-6 mt-5">
        <h2 className="font-display text-xl text-[#E8D9B5]">Tus cortes con SG Barber</h2>
        <div className="mt-4 flex items-end gap-3">
          <span className="font-display text-5xl text-[#F5EFE3]">{totalCuts}</span>
          <span className="text-[#B9AFA0] mb-2">corte{totalCuts === 1 ? "" : "s"} atendido{totalCuts === 1 ? "" : "s"}</span>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-sm text-[#CFC3AE] mb-2">
            <span>Progreso hacia tu corte gratis</span>
            <span>{cutsInCycle}/{loyaltyEvery}</span>
          </div>
          <div className="h-3 rounded-full bg-black/40 border border-[rgba(232,217,181,0.10)] overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-[#C9A45C] to-[#D9781E]" style={{ width: `${Math.min(100, (cutsInCycle / loyaltyEvery) * 100)}%` }} />
          </div>
          <p className="small mt-3">
            {totalCuts > 0 && cutsInCycle === 0
              ? "¡Ya completaste un ciclo! Tu próximo corte que aplique será gratis (solo pagas domicilio)."
              : `Te faltan ${cutsToFree} corte${cutsToFree === 1 ? "" : "s"} para que el próximo sea gratis.`}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-col sm:flex-row gap-3">
        <a href={waMsg} target="_blank" rel="noopener noreferrer" className="btn-outline w-full">
          Escribir a Samuel
        </a>
        <a href={mapsLink(booking.address, booking.municipality)} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full">
          Ver dirección en mapa
        </a>
      </div>

      {canCancel && (
        <div className="card p-6 mt-5 border-[rgba(216,92,92,0.25)]">
          <h3 className="font-semibold text-[#F2CACA]">¿Necesitas cancelar?</h3>
          <p className="small mt-2">Si cancelas, la hora queda libre para otra persona. Esta acción no se puede deshacer.</p>
          <form action={cancelBooking} className="mt-4">
            <button
              type="submit"
              className="btn-ghost !border-[rgba(216,92,92,0.35)] !text-[#F2A0A0] hover:!bg-[rgba(216,92,92,0.08)]"
            >
              Cancelar mi turno
            </button>
          </form>
        </div>
      )}

      <p className="small mt-8 text-center">
        Código de turno: <span className="font-mono text-[#CFC3AE]">{booking.code}</span>
      </p>
    </main>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 border-b border-[rgba(232,217,181,0.06)] last:border-0">
      <span className="text-[#AFA695] text-sm">{label}</span>
      <span className="text-[#EFE6D3] text-sm text-right">{value}</span>
    </div>
  );
}

function firstName(name: string) {
  return (name || "").trim().split(/\s+/)[0] || "cliente";
}
