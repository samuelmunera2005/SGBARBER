# SG Barber

Web de reservas para SG Barber (barbería a domicilio, Samuel Gómez Agudelo).

## Stack
- Next.js (App Router) + TypeScript + Tailwind
- Supabase (Postgres) para datos

## Desarrollo local
1. Instala dependencias:
   ```bash
   npm.cmd install
   ```
2. Crea `.env.local` basado en `.env.example` y completa las claves.
3. Ejecuta el SQL de `supabase/schema.sql` en Supabase.
4. Levanta el proyecto:
   ```bash
   npm.cmd run dev
   ```
5. Abre http://localhost:3000

## Panel
- URL: `/admin`
- Contraseña inicial: `sgbarber2026` (cámbiala con `ADMIN_PASSWORD`).

## Notas importantes
- Los clientes solo ven/gestionan su turno con un código privado (`/mi-cita/[codigo]`).
- El domicilio siempre se cobra. El 10º corte es gratis (solo servicio) y reinicia conteo. Cumpleaños: servicio a $15.000 una vez al año (si coincide con 10º, gana el 10º).
- Sin Supabase configurado, la web carga pero reservas/panel no funcionan (se muestra aviso).
