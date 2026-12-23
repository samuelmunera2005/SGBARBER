import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isAdminAuthed, adminCookieName, adminCookieValue } from "@/lib/adminAuth";

export const metadata = { title: "Panel | SG Barber" };

export default function AdminLoginPage({ searchParams }: { searchParams: { error?: string; next?: string } }) {
  if (isAdminAuthed()) redirect("/admin/panel");

  async function login(formData: FormData) {
    "use server";
    const password = String(formData.get("password") || "");
    const expected = process.env.ADMIN_PASSWORD || "sgbarber2026";
    if (password !== expected) {
      redirect("/admin?error=Contrase%C3%B1a+incorrecta");
    }
    cookies().set(adminCookieName(), adminCookieValue(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });
    const next = String(formData.get("next") || "/admin/panel");
    redirect(next.startsWith("/admin") ? next : "/admin/panel");
  }

  return (
    <main className="min-h-screen px-5 py-10 max-w-md mx-auto">
      <Link href="/" className="text-sm text-[#C9A45C] underline underline-offset-4">← Volver al inicio</Link>
      <div className="mt-10 card p-6 sm:p-8">
        <p className="section-kicker">SG Barber</p>
        <h1 className="font-display text-3xl text-[#F5EFE3] mt-2">Panel de Samuel</h1>
        <p className="small mt-3">Entra con tu contraseña para abrir horas, confirmar turnos y ver la agenda.</p>

        {searchParams.error && <div className="notice notice-error mt-5">{searchParams.error}</div>}

        <form action={login} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={searchParams.next || "/admin/panel"} />
          <div>
            <label className="field-label" htmlFor="password">Contraseña</label>
            <input id="password" name="password" type="password" className="field-input" placeholder="Tu contraseña" required />
          </div>
          <button type="submit" className="btn-primary w-full">Entrar</button>
        </form>

        <p className="small mt-5">
          Contraseña por defecto: <span className="font-mono text-[#CFC3AE]">sgbarber2026</span> (cámbiala con la variable <span className="font-mono">ADMIN_PASSWORD</span>).
        </p>
      </div>
    </main>
  );
}
