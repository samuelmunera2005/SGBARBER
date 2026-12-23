import Image from "next/image";
import Link from "next/link";
import { BUSINESS, formatCOP, whatsappLink } from "@/lib/config";
import { getMunicipalities, getOpenSlots, getSettings } from "@/lib/data";
import BookingForm from "@/components/BookingForm";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [settings, municipalities, slots] = await Promise.all([
    getSettings(),
    getMunicipalities(true),
    getOpenSlots(),
  ]);

  const waGeneral = whatsappLink(
    settings.admin_whatsapp || BUSINESS.whatsapp,
    "Hola Samuel, quiero agendar un corte a domicilio con SG Barber."
  );

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="px-5 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="relative w-11 h-11 rounded-full overflow-hidden border border-[rgba(201,164,92,0.45)]">
            <Image src="/logo.jpeg" alt="Logo SG Barber" fill className="object-cover" sizes="44px" />
          </div>
          <div>
            <p className="font-display text-lg leading-none tracking-wide text-[#F2E8D2]">SG Barber</p>
            <p className="text-[11px] text-[#B9AFA0] tracking-[0.18em] uppercase mt-1">Barbería a domicilio</p>
          </div>
        </div>
        <a href={waGeneral} target="_blank" rel="noopener noreferrer" className="btn-ghost !min-h-[44px] !px-4 !text-sm">
          <WhatsAppIcon className="w-4 h-4" />
          <span className="hidden sm:inline">WhatsApp</span>
        </a>
      </header>

      {/* Hero */}
      <section className="px-5 pt-6 pb-10 sm:pt-10 sm:pb-16 max-w-6xl mx-auto">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div className="order-2 lg:order-1">
            <p className="section-kicker">Medellín · Bello · Zona sur</p>
            <h1 className="font-display text-[2.6rem] leading-[1.02] sm:text-6xl mt-4 text-balance">
              <span className="text-[#F6F0E4]">Tu corte,</span>
              <br />
              <span className="gold-gradient">donde tú estés.</span>
            </h1>
            <p className="mt-5 text-[1.05rem] text-[#D6CCBB] leading-relaxed max-w-xl">
              Barbería a domicilio por <span className="text-[#F0E4C8] font-semibold">Samuel Gómez Agudelo</span>. 
              Sin local, sin filas: yo voy hasta tu puerta con todo lo necesario para dejarte impecable.
            </p>

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <a href="#reservar" className="btn-primary w-full sm:w-auto">
                Reservar mi turno
                <ArrowIcon />
              </a>
              <a href={waGeneral} target="_blank" rel="noopener noreferrer" className="btn-outline w-full sm:w-auto">
                <WhatsAppIcon className="w-5 h-5" />
                Escribir por WhatsApp
              </a>
            </div>

            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#CFC3AE]">
              <span className="inline-flex items-center gap-2"><Dot /> Atención a domicilio</span>
              <span className="inline-flex items-center gap-2"><Dot /> Agenda por disponibilidad</span>
              <span className="inline-flex items-center gap-2"><Dot /> {BUSINESS.whatsappDisplay}</span>
            </div>
          </div>

          <div className="order-1 lg:order-2 flex justify-center lg:justify-end">
            <div className="relative w-full max-w-[420px] aspect-[4/5] rounded-[2rem] overflow-hidden border border-[rgba(201,164,92,0.28)] shadow-[0_20px_80px_rgba(0,0,0,0.55)]">
              <Image
                src="/logo.jpeg"
                alt="SG Barber - Samuel Gómez Agudelo"
                fill
                className="object-cover"
                priority
                sizes="(max-width: 1024px) 100vw, 420px"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-6">
                <p className="font-display text-2xl text-[#F3E7CD]">SG Barber</p>
                <p className="text-sm text-[#D8CDB8] mt-1">Samuel Gómez Agudelo · Barbería profesional</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="soft-divider max-w-6xl mx-auto" />

      {/* Service */}
      <section className="px-5 py-14 max-w-6xl mx-auto" id="servicio">
        <p className="section-kicker">El servicio</p>
        <h2 className="section-title">Un solo corte. <span className="gold-gradient">Completo.</span></h2>
        <p className="mt-4 text-[#CFC3AE] max-w-2xl leading-relaxed">
          Sin enredos ni listas infinitas. Un servicio pensado para que salgas fresh con todo incluido.
        </p>

        <div className="mt-8 grid md:grid-cols-2 gap-5">
          <div className="card p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-[#C9A45C] font-bold tracking-wide uppercase">Servicio signature</p>
                <h3 className="font-display text-2xl sm:text-3xl text-[#F5EFE3] mt-2">{settings.service_name}</h3>
              </div>
              <div className="text-right">
                <p className="font-display text-3xl text-[#E8D9B5]">{formatCOP(settings.service_price)}</p>
                <p className="text-xs text-[#AFA695] mt-1">servicio</p>
              </div>
            </div>
            <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {["Corte de cabello", "Barba", "Cejas", "Masaje capilar", "Mascarilla exfoliante"].map((item) => (
                <li key={item} className="flex items-center gap-3 text-[#E6DACA]">
                  <span className="w-5 h-5 rounded-full bg-[rgba(201,164,92,0.14)] border border-[rgba(201,164,92,0.35)] flex items-center justify-center text-[#C9A45C] text-xs flex-shrink-0">✓</span>
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-6 small">
              * Duración estimada: {settings.service_duration_min} minutos. El domicilio se calcula según tu municipio.
            </p>
          </div>

          <div className="card p-6 sm:p-8" id="cobertura">
            <p className="text-sm text-[#C9A45C] font-bold tracking-wide uppercase">Cobertura y domicilio</p>
            <h3 className="font-display text-2xl text-[#F5EFE3] mt-2">Voy hasta tu zona</h3>
            <div className="mt-6 space-y-3">
              {municipalities.map((m) => (
                <div key={m.name} className="flex items-center justify-between gap-4 py-3 border-b border-[rgba(232,217,181,0.08)] last:border-0">
                  <div className="flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-[#D9781E] flex-shrink-0" />
                    <span className="text-[#E8DCC8]">{m.name}</span>
                  </div>
                  <span className="font-semibold text-[#E8D9B5]">{formatCOP(m.fee)}</span>
                </div>
              ))}
            </div>
            <p className="mt-5 small">
              El valor del domicilio se suma al servicio y se te muestra el total antes de confirmar la reserva.
            </p>
          </div>
        </div>
      </section>

      <div className="soft-divider max-w-6xl mx-auto" />

      {/* Promos */}
      <section className="px-5 py-14 max-w-6xl mx-auto" id="promos">
        <p className="section-kicker">Promos</p>
        <h2 className="section-title">Fieles <span className="gold-gradient">se premian.</span></h2>
        <div className="mt-8 grid sm:grid-cols-2 gap-5">
          <div className="card p-6 sm:p-7 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-28 h-28 bg-[radial-gradient(circle_at_top_right,rgba(217,120,30,0.25),transparent_70%)]" />
            <p className="text-4xl mb-3">🎁</p>
            <h3 className="font-display text-2xl text-[#F5EFE3]">Tu 10º corte va por la casa</h3>
            <p className="mt-3 text-[#CFC3AE] leading-relaxed">
              Por cada 10 cortes atendidos, el décimo te sale <span className="text-[#E8D9B5] font-semibold">gratis</span>. 
              El conteo reinicia automáticamente después.
            </p>
            <p className="mt-4 small">* El domicilio siempre se cobra.</p>
          </div>
          <div className="card p-6 sm:p-7 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-28 h-28 bg-[radial-gradient(circle_at_top_right,rgba(201,164,92,0.25),transparent_70%)]" />
            <p className="text-4xl mb-3">🎂</p>
            <h3 className="font-display text-2xl text-[#F5EFE3]">Cumpleaños con precio especial</h3>
            <p className="mt-3 text-[#CFC3AE] leading-relaxed">
              El día de tu cumpleaños el servicio vale <span className="text-[#E8D9B5] font-semibold">{formatCOP(settings.birthday_price)}</span>. 
              Aplica una vez al año.
            </p>
            <p className="mt-4 small">* Si coincide con el 10º corte gratis, solo se aplica el gratis. El domicilio siempre se cobra.</p>
          </div>
        </div>
      </section>

      <div className="soft-divider max-w-6xl mx-auto" />

      {/* Booking */}
      <section className="px-5 py-14 max-w-6xl mx-auto" id="reservar">
        <div className="grid lg:grid-cols-5 gap-8 items-start">
          <div className="lg:col-span-2">
            <p className="section-kicker">Agenda tu turno</p>
            <h2 className="section-title">Reserva en <span className="gold-gradient">un minuto.</span></h2>
            <p className="mt-4 text-[#CFC3AE] leading-relaxed">
              Elige una hora disponible, deja tus datos y la dirección. Tu turno queda <span className="text-[#E8D9B5] font-semibold">pendiente</span> hasta que Samuel lo confirme por WhatsApp.
            </p>

            <div className="mt-6 space-y-4">
              <Step n="1" title="Elige la hora" text="Solo verás las horas que Samuel abrió." />
              <Step n="2" title="Deja tus datos" text="Nombre, contacto, dirección y cumpleaños para tus promos." />
              <Step n="3" title="Recibe confirmación" text="Samuel confirma tu turno y te escribe por WhatsApp." />
            </div>

            <div className="mt-8 card p-5">
              <p className="text-sm font-semibold text-[#E8D9B5]">¿No ves horas disponibles?</p>
              <p className="small mt-2">Samuel abre espacios según su agenda. Escríbele y cuadran la hora.</p>
              <a href={waGeneral} target="_blank" rel="noopener noreferrer" className="btn-outline w-full mt-4 !min-h-[48px]">
                <WhatsAppIcon className="w-5 h-5" />
                Hablar por WhatsApp
              </a>
            </div>
          </div>

          <div className="lg:col-span-3">
            <BookingForm
              slots={slots}
              municipalities={municipalities}
              settings={settings}
            />
          </div>
        </div>
      </section>

      {/* Manage booking */}
      <section className="px-5 pb-14 max-w-6xl mx-auto">
        <div className="card p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div>
            <h3 className="font-display text-xl text-[#F5EFE3]">¿Ya tienes un turno?</h3>
            <p className="small mt-2 max-w-xl">
              Con el enlace que recibiste al reservar puedes ver el estado de tu turno, cancelarlo o consultar cuántos cortes llevas.
            </p>
          </div>
          <Link href="/mi-cita" className="btn-ghost whitespace-nowrap">
            Consultar mi turno
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="px-5 py-10 border-t border-[rgba(201,164,92,0.12)]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-full overflow-hidden border border-[rgba(201,164,92,0.35)]">
              <Image src="/logo.jpeg" alt="SG Barber" fill className="object-cover" sizes="40px" />
            </div>
            <div>
              <p className="font-display text-[#E8D9B5]">SG Barber</p>
              <p className="text-xs text-[#AFA695]">Samuel Gómez Agudelo · Barbería a domicilio</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#B9AFA0]">
            <a href={waGeneral} target="_blank" rel="noopener noreferrer" className="hover:text-[#E8D9B5] underline underline-offset-4">WhatsApp</a>
            <Link href="/politica-datos" className="hover:text-[#E8D9B5] underline underline-offset-4">Política de datos</Link>
            <Link href="/admin" className="hover:text-[#E8D9B5] underline underline-offset-4">Soy Samuel</Link>
          </div>
        </div>
        <p className="max-w-6xl mx-auto mt-6 text-xs text-[#7f766c]">
          © {new Date().getFullYear()} SG Barber. Medellín, Colombia. El domicilio siempre se cobra. Promos sujetas a condiciones.
        </p>
      </footer>
    </main>
  );
}

function Step({ n, title, text }: { n: string; title: string; text: string }) {
  return (
    <div className="flex gap-4">
      <div className="w-9 h-9 rounded-full bg-[rgba(201,164,92,0.12)] border border-[rgba(201,164,92,0.35)] flex items-center justify-center text-[#C9A45C] font-bold text-sm flex-shrink-0">
        {n}
      </div>
      <div>
        <p className="font-semibold text-[#EFE6D3]">{title}</p>
        <p className="text-sm text-[#B9AFA0] mt-0.5 leading-relaxed">{text}</p>
      </div>
    </div>
  );
}

function Dot() {
  return <span className="w-1.5 h-1.5 rounded-full bg-[#C9A45C] inline-block" />;
}

function ArrowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function WhatsAppIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}
