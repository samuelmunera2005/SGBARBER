"use client";

import { useEffect, useMemo, useState } from "react";
import { formatCOP, whatsappLink, BUSINESS } from "@/lib/config";
import { formatDateTimeCO } from "@/lib/time";

type Slot = { id: string; start_at: string; end_at: string; is_open: boolean };
type Municipality = { id?: number; name: string; fee: number; active: boolean; sort_order: number };
type Settings = {
  service_name: string;
  service_price: number;
  service_duration_min: number;
  birthday_price: number;
  loyalty_every: number;
  buffer_min: number;
  admin_whatsapp: string;
};

type Props = {
  slots: Slot[];
  municipalities: Municipality[];
  settings: Settings;
};

export default function BookingForm({ slots, municipalities, settings }: Props) {
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    birthday: "",
    municipality: municipalities[0]?.name || "Medellín",
    neighborhood: "",
    address: "",
    notes: "",
    slotId: "",
    consent: false,
    website: "", // honeypot
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    code: string;
    manageUrl: string;
    whatsappUrl: string;
    summary: string;
    total: number;
    promoLabel: string | null;
    discount: number;
  } | null>(null);
  const [localSlots, setLocalSlots] = useState(slots);

  // Refresh slots on mount to avoid stale availability
  useEffect(() => {
    fetch("/api/slots")
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d.slots)) setLocalSlots(d.slots); })
      .catch(() => {});
  }, []);

  const selectedMuni = useMemo(
    () => municipalities.find((m) => m.name === form.municipality) || municipalities[0],
    [municipalities, form.municipality]
  );

  const selectedSlot = useMemo(
    () => localSlots.find((s) => s.id === form.slotId) || null,
    [localSlots, form.slotId]
  );

  const isBirthday = useMemo(() => {
    if (!form.birthday || !selectedSlot) return false;
    const slotYmd = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(selectedSlot.start_at));
    return form.birthday.slice(5, 10) === slotYmd.slice(5, 10);
  }, [form.birthday, selectedSlot]);

  const pricing = useMemo(() => {
    const travelFee = selectedMuni?.fee ?? 0;
    const servicePrice = settings.service_price;
    // Birthday discount is provisional on client; server makes the final decision (loyalty/year-used).
    const birthdayDiscount = isBirthday ? Math.max(0, servicePrice - settings.birthday_price) : 0;
    const serviceAfterPromo = Math.max(0, servicePrice - birthdayDiscount);
    const total = serviceAfterPromo + travelFee;
    return { travelFee, servicePrice, birthdayDiscount, serviceAfterPromo, total };
  }, [selectedMuni, settings, isBirthday]);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.slotId) return setError("Elige una hora disponible para tu turno.");
    if (!form.fullName.trim()) return setError("Escribe tu nombre completo.");
    if (!form.phone.trim()) return setError("Escribe tu número de celular.");
    if (!form.birthday) return setError("Escribe tu fecha de cumpleaños (la usamos para la promo).");
    if (!form.neighborhood.trim()) return setError("Escribe tu barrio.");
    if (!form.address.trim()) return setError("Escribe tu dirección.");
    if (!form.consent) return setError("Debes autorizar el tratamiento de datos para poder reservar.");

    setLoading(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId: form.slotId,
          fullName: form.fullName,
          phone: form.phone,
          birthday: form.birthday,
          municipality: form.municipality,
          neighborhood: form.neighborhood,
          address: form.address,
          notes: form.notes,
          consent: form.consent,
          website: form.website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo crear la reserva. Intenta de nuevo.");
        if (data.code === "SLOT_TAKEN") {
          // refresh slots
          fetch("/api/slots").then(r=>r.json()).then(d=>{ if(Array.isArray(d.slots)) setLocalSlots(d.slots); }).catch(()=>{});
          setForm(f => ({ ...f, slotId: "" }));
        }
        return;
      }
      setResult(data);
    } catch {
      setError("No se pudo conectar. Revisa tu internet e intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  const waNoSlots = whatsappLink(
    settings.admin_whatsapp || BUSINESS.whatsapp,
    `Hola Samuel, quiero agendar un corte a domicilio con SG Barber. No veo horas disponibles en la página. Mi nombre es: `
  );

  if (result) {
    return (
      <div className="card p-6 sm:p-8">
        <div className="w-14 h-14 rounded-full bg-[rgba(111,191,122,0.12)] border border-[rgba(111,191,122,0.35)] flex items-center justify-center text-[#8FE0A0] text-2xl mb-4">✓</div>
        <p className="section-kicker">Solicitud recibida</p>
        <h3 className="font-display text-2xl sm:text-3xl text-[#F5EFE3] mt-2">Tu turno quedó pendiente</h3>
        <p className="mt-3 text-[#D6CCBB] leading-relaxed">
          Samuel debe confirmarlo. Te recomendamos escribirle por WhatsApp para que lo vea más rápido.
        </p>

        <div className="mt-6 p-4 rounded-xl bg-black/25 border border-[rgba(232,217,181,0.10)] space-y-2 text-sm">
          <p className="text-[#E8D9B5] font-semibold text-base mb-3">Resumen</p>
          <Row label="Servicio" value={settings.service_name} />
          <Row label="Cuando" value={result.summary} />
          <Row label="Total estimado" value={formatCOP(result.total)} highlight />
          {result.promoLabel && <Row label="Promo aplicada" value={result.promoLabel} />}
          <Row label="Estado" value="Pendiente de confirmación" />
          <Row label="Código" value={result.code} mono />
        </div>

        <div className="mt-4 notice">
          <strong>Guarda este enlace privado</strong> para ver tu turno, cancelar o consultar cuántos cortes llevas:
          <div className="mt-2 break-all">
            <a className="text-[#F0DCA8] underline underline-offset-4" href={result.manageUrl}>{result.manageUrl}</a>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <a href={result.whatsappUrl} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">
            Avisar a Samuel por WhatsApp
          </a>
          <a href={result.manageUrl} className="btn-outline w-full">
            Ver mi turno
          </a>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card p-6 sm:p-8" id="form-reserva">
      <h3 className="font-display text-2xl text-[#F5EFE3]">Reserva tu turno</h3>
      <p className="small mt-2">Completa los datos. El total se calcula antes de enviar.</p>

      {localSlots.length === 0 ? (
        <div className="mt-6">
          <div className="notice">
            <p className="font-semibold text-[#F0E4C8]">Por ahora no hay horas disponibles.</p>
            <p className="mt-2 text-sm">Samuel abre nuevos espacios según su agenda. Escríbele por WhatsApp y cuadran la hora que te quede mejor.</p>
          </div>
          <a href={waNoSlots} target="_blank" rel="noopener noreferrer" className="btn-primary w-full mt-4">
            Pedir hora por WhatsApp
          </a>
        </div>
      ) : (
        <>
          {/* Slot picker */}
          <div className="mt-6">
            <label className="field-label">Hora disponible *</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-auto pr-1">
              {localSlots.map((s) => {
                const active = form.slotId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => set("slotId", s.id)}
                    className={`text-left p-3 rounded-xl border transition-all min-h-[56px] ${
                      active
                        ? "border-[#C9A45C] bg-[rgba(201,164,92,0.12)] text-[#F5EFE3] shadow-[0_0_0_1px_rgba(201,164,92,0.4)]"
                        : "border-[rgba(232,217,181,0.12)] bg-black/20 text-[#D8CCB8] hover:border-[rgba(201,164,92,0.35)]"
                    }`}
                  >
                    <span className="block text-sm font-semibold capitalize">
                      {formatDateTimeCO(s.start_at)}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="small mt-2">Horario de Colombia (GMT-5).</p>
          </div>

          <div className="soft-divider my-6" />

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="fullName">Nombre completo *</label>
              <input id="fullName" className="field-input" placeholder="Tu nombre" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} required autoComplete="name" />
            </div>
            <div>
              <label className="field-label" htmlFor="phone">Celular (WhatsApp) *</label>
              <input id="phone" className="field-input" placeholder="304 300 4442" value={form.phone} onChange={(e) => set("phone", e.target.value)} required inputMode="tel" autoComplete="tel" />
            </div>
            <div>
              <label className="field-label" htmlFor="birthday">Cumpleaños *</label>
              <input id="birthday" className="field-input" type="date" value={form.birthday} onChange={(e) => set("birthday", e.target.value)} required />
            </div>
            <div>
              <label className="field-label" htmlFor="municipality">Municipio *</label>
              <select id="municipality" className="field-input" value={form.municipality} onChange={(e) => set("municipality", e.target.value)}>
                {municipalities.map((m) => (
                  <option key={m.name} value={m.name}>{m.name} (+{formatCOP(m.fee)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="neighborhood">Barrio *</label>
              <input id="neighborhood" className="field-input" placeholder="Ej: Laureles" value={form.neighborhood} onChange={(e) => set("neighborhood", e.target.value)} required />
            </div>
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="address">Dirección *</label>
              <input id="address" className="field-input" placeholder="Calle/cra, número, apto, torre..." value={form.address} onChange={(e) => set("address", e.target.value)} required autoComplete="street-address" />
            </div>
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="notes">Indicaciones (opcional)</label>
              <textarea id="notes" className="field-input" placeholder="Punto de referencia, portería, cómo llegar..." value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} />
            </div>
          </div>

          {/* honeypot */}
          <div className="absolute -left-[9999px] top-auto" aria-hidden="true">
            <label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} /></label>
          </div>

          {/* Total */}
          <div className="mt-6 p-5 rounded-xl bg-[rgba(201,164,92,0.06)] border border-[rgba(201,164,92,0.22)]">
            <p className="text-sm font-semibold text-[#E8D9B5] mb-3">Total a pagar</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-4"><span className="text-[#CFC3AE]">{settings.service_name}</span><span className="text-[#F0E8D8]">{formatCOP(pricing.servicePrice)}</span></div>
              {pricing.birthdayDiscount > 0 && (
                <div className="flex justify-between gap-4"><span className="text-[#9DD7A7]">Descuento cumpleaños (se confirma al reservar)</span><span className="text-[#9DD7A7]">- {formatCOP(pricing.birthdayDiscount)}</span></div>
              )}
              <div className="flex justify-between gap-4"><span className="text-[#CFC3AE]">Domicilio ({form.municipality})</span><span className="text-[#F0E8D8]">{formatCOP(pricing.travelFee)}</span></div>
              <div className="soft-divider !my-2" />
              <div className="flex justify-between gap-4 text-base font-bold"><span className="text-[#F5EFE3]">Total</span><span className="text-[#E8D9B5] font-display text-xl">{formatCOP(pricing.total)}</span></div>
            </div>
            <p className="small mt-3">
              * Si este resulta ser tu 10º corte, el servicio sale gratis y solo pagas el domicilio. Si ya usaste la promo de cumpleaños este año, el descuento de cumpleaños no aplica. El domicilio siempre se cobra.
            </p>
          </div>

          <label className="mt-5 flex gap-3 items-start cursor-pointer">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(e) => set("consent", e.target.checked)}
              className="mt-1 w-5 h-5 accent-[#C9A45C] flex-shrink-0"
              required
            />
            <span className="text-sm text-[#CFC3AE] leading-relaxed">
              Autorizo a SG Barber (Samuel Gómez Agudelo) a tratar mis datos personales para gestionar mi reserva, contactarme por WhatsApp y aplicar promociones.{" "}
              <a href="/politica-datos" target="_blank" className="text-[#E8D9B5] underline underline-offset-4">Ver política de datos</a>.
            </span>
          </label>

          {error && <div className="mt-4 notice notice-error">{error}</div>}

          <button type="submit" className="btn-primary w-full mt-6" disabled={loading}>
            {loading ? "Enviando reserva..." : "Pedir mi turno"}
          </button>
          <p className="small mt-3 text-center">Tu turno queda pendiente hasta que Samuel lo confirme.</p>
        </>
      )}
    </form>
  );
}

function Row({ label, value, highlight, mono }: { label: string; value: string; highlight?: boolean; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <span className="text-[#AFA695]">{label}</span>
      <span className={`${highlight ? "text-[#E8D9B5] font-bold" : "text-[#EFE6D3]"} ${mono ? "font-mono text-xs" : ""} text-right`}>{value}</span>
    </div>
  );
}
