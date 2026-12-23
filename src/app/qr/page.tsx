import Link from "next/link";
import { getRequestOrigin } from "@/lib/origin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Código QR | SG Barber" };

export default function QrPage() {
  const origin = getRequestOrigin() || "http://localhost:3000";
  return (
    <main className="min-h-screen px-5 py-10 max-w-xl mx-auto">
      <Link href="/" className="text-sm text-[#C9A45C] underline underline-offset-4">← Volver al inicio</Link>
      <p className="section-kicker mt-8">Para compartir</p>
      <h1 className="section-title">Código QR de SG Barber</h1>
      <p className="mt-4 text-[#CFC3AE] leading-relaxed">
        Este QR apunta directamente a la web y se genera con la dirección actual del sitio. Descárgalo y compártelo por WhatsApp o imprímelo.
      </p>
      <div className="card p-6 mt-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/api/qr" alt="Código QR de SG Barber" className="w-full max-w-[360px] mx-auto rounded-xl border border-[rgba(201,164,92,0.35)]" />
        <p className="small mt-4 break-all font-mono text-[#C9A45C]">{origin}</p>
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <a href="/api/qr?download=1" className="btn-primary w-full">Descargar QR (PNG)</a>
          <a href={origin} className="btn-outline w-full">Abrir la web</a>
        </div>
      </div>
      {origin.includes("localhost") || origin.includes("127.0.0.1") ? (
        <p className="small mt-5">
          Nota: estás viendo la versión local, así que este QR solo funciona en tu computador. Ábrelo desde el dominio público para descargar el QR definitivo.
        </p>
      ) : (
        <p className="small mt-5">
          Este QR ya apunta a tu web pública. Compártelo por WhatsApp o imprímelo para que tus clientes agenden directo.
        </p>
      )}
    </main>
  );
}
