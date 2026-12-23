import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Consultar mi turno | SG Barber" };

export default function MiCitaIndex({ searchParams }: { searchParams: { code?: string; error?: string } }) {
  async function go(formData: FormData) {
    "use server";
    const code = String(formData.get("code") || "").trim();
    if (!code) redirect("/mi-cita?error=Escribe+tu+c%C3%B3digo");
    redirect(`/mi-cita/${encodeURIComponent(code)}`);
  }

  return (
    <main className="min-h-screen px-5 py-10 max-w-xl mx-auto">
      <Link href="/" className="text-sm text-[#C9A45C] underline underline-offset-4">← Volver al inicio</Link>
      <p className="section-kicker mt-8">Tu turno</p>
      <h1 className="section-title">Consulta tu cita</h1>
      <p className="mt-4 text-[#CFC3AE] leading-relaxed">
        Escribe el código que recibiste al reservar. Con él puedes ver el estado, cancelar tu turno y consultar cuántos cortes llevas.
      </p>
      {searchParams.error && <div className="notice notice-error mt-5">{searchParams.error}</div>}
      <form action={go} className="card p-6 mt-6 space-y-4">
        <div>
          <label className="field-label" htmlFor="code">Código de tu turno</label>
          <input id="code" name="code" className="field-input" placeholder="Ej: a1b2c3d4e5f6" defaultValue={searchParams.code || ""} required />
        </div>
        <button className="btn-primary w-full" type="submit">Ver mi turno</button>
      </form>
      <p className="small mt-4">Si no encuentras tu código, revisa el mensaje de confirmación que recibiste al reservar o escríbele a Samuel por WhatsApp.</p>
    </main>
  );
}
