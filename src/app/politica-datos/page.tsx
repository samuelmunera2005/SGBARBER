import Link from "next/link";

export const metadata = { title: "Política de datos | SG Barber" };

export default function PoliticaDatos() {
  return (
    <main className="min-h-screen px-5 py-10 max-w-3xl mx-auto">
      <Link href="/" className="text-sm text-[#C9A45C] underline underline-offset-4">← Volver al inicio</Link>
      <p className="section-kicker mt-8">Legal</p>
      <h1 className="section-title">Política de tratamiento de datos personales</h1>
      <p className="small mt-3">Última actualización: 2026. Aplicable en Colombia (Ley 1581 de 2012 y Decreto 1377 de 2013).</p>

      <div className="card p-6 sm:p-8 mt-8 space-y-6 text-[#D8CCB8] leading-relaxed">
        <section>
          <h2 className="font-display text-xl text-[#F0E4C8]">1. Responsable</h2>
          <p className="mt-2">
            <strong className="text-[#F0E8D8]">SG Barber</strong> (Samuel Gómez Agudelo), barbería a domicilio en Medellín y alrededores.
            Contacto: WhatsApp <a className="text-[#E8D9B5] underline" href="https://wa.me/573043004442" target="_blank" rel="noreferrer">+57 304 300 4442</a>.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl text-[#F0E4C8]">2. Datos que recolectamos</h2>
          <p className="mt-2">Cuando reservas un turno recolectamos: nombre completo, número de celular/WhatsApp, fecha de cumpleaños, municipio, barrio, dirección e indicaciones de llegada. También registramos el historial de servicios (turnos, estado y conteo de cortes) para aplicar promociones.</p>
        </section>

        <section>
          <h2 className="font-display text-xl text-[#F0E4C8]">3. Finalidades</h2>
          <ul className="mt-2 list-disc pl-5 space-y-2">
            <li>Agendar, confirmar, reprogramar o cancelar turnos a domicilio.</li>
            <li>Contactarte por WhatsApp o teléfono sobre tu reserva.</li>
            <li>Llegar a la dirección indicada para prestar el servicio.</li>
            <li>Aplicar promociones (10º corte gratis y descuento de cumpleaños).</li>
            <li>Llevar control interno de agenda y atención.</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-xl text-[#F0E4C8]">4. Derechos del titular</h2>
          <p className="mt-2">Como titular puedes conocer, actualizar, rectificar y solicitar la supresión de tus datos, así como revocar la autorización, cuando sea procedente según la ley. Para ejercer estos derechos, escribe por WhatsApp al +57 304 300 4442.</p>
        </section>

        <section>
          <h2 className="font-display text-xl text-[#F0E4C8]">5. Autorización</h2>
          <p className="mt-2">Al marcar la casilla de autorización al momento de reservar, autorizas de manera previa, expresa e informada el tratamiento de tus datos para las finalidades descritas.</p>
        </section>

        <section>
          <h2 className="font-display text-xl text-[#F0E4C8]">6. Conservación y seguridad</h2>
          <p className="mt-2">Los datos se conservan el tiempo necesario para la gestión del servicio y el historial de promociones. Se aplican medidas razonables de seguridad y acceso restringido al administrador.</p>
        </section>

        <section>
          <h2 className="font-display text-xl text-[#F0E4C8]">7. Encargados</h2>
          <p className="mt-2">La información puede almacenarse en proveedores tecnológicos usados para operar la web (por ejemplo, alojamiento y base de datos), bajo condiciones de seguridad y confidencialidad.</p>
        </section>

        <p className="small pt-2 border-t border-[rgba(232,217,181,0.1)]">
          Esta política es un documento base para la operación del negocio. Para casos específicos, consulta asesoría legal.
        </p>
      </div>
    </main>
  );
}
