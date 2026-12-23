-- SG Barber - Esquema Supabase
-- Ejecuta esto en el SQL Editor de Supabase.

create extension if not exists pgcrypto;

-- Configuración del negocio (una sola fila)
create table if not exists public.settings (
  id boolean primary key default true check (id = true),
  service_name text not null default 'Corte completo',
  service_price integer not null default 30000,
  service_duration_min integer not null default 60,
  birthday_price integer not null default 15000,
  loyalty_every integer not null default 10,
  buffer_min integer not null default 30,
  admin_whatsapp text not null default '573043004442',
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (true) on conflict (id) do nothing;

-- Municipios y costo de domicilio
create table if not exists public.municipalities (
  id bigserial primary key,
  name text not null unique,
  fee integer not null default 0,
  active boolean not null default true,
  sort_order integer not null default 0
);

insert into public.municipalities (name, fee, sort_order) values
  ('Medellín', 5000, 1),
  ('Bello', 10000, 2),
  ('Envigado', 15000, 3),
  ('Itagüí', 15000, 4),
  ('Sabaneta', 15000, 5),
  ('La Estrella', 15000, 6),
  ('Caldas', 15000, 7)
on conflict (name) do nothing;

-- Clientes (identificados por celular)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  full_name text not null,
  birthday date,
  default_municipality text,
  default_neighborhood text,
  default_address text,
  total_cuts integer not null default 0,
  free_earned integer not null default 0,
  birthday_year_used integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Horas abiertas por el barbero
create table if not exists public.slots (
  id uuid primary key default gen_random_uuid(),
  start_at timestamptz not null,
  end_at timestamptz not null,
  is_open boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  constraint slots_time_check check (end_at > start_at)
);

create index if not exists slots_start_at_idx on public.slots (start_at);

-- Reservas / turnos
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default encode(gen_random_bytes(6), 'hex'),
  client_id uuid references public.clients(id) on delete set null,
  slot_id uuid references public.slots(id) on delete set null,
  full_name text not null,
  phone text not null,
  birthday date,
  municipality text not null,
  neighborhood text not null,
  address text not null,
  notes text,
  start_at timestamptz not null,
  end_at timestamptz not null,
  travel_buffer_min integer not null default 30,
  service_price integer not null default 30000,
  travel_fee integer not null default 0,
  discount integer not null default 0,
  total integer not null default 0,
  promo_type text, -- 'loyalty' | 'birthday' | null
  status text not null default 'pending', -- pending | confirmed | completed | cancelled | no_show | rejected
  counts_as_cut boolean not null default true,
  cut_counted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookings_start_at_idx on public.bookings (start_at);
create index if not exists bookings_phone_idx on public.bookings (phone);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_code_idx on public.bookings (code);

-- Consentimiento de datos (Ley 1581)
create table if not exists public.data_consents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  phone text not null,
  full_name text not null,
  accepted boolean not null default true,
  policy_version text not null default 'v1-2026',
  ip text,
  created_at timestamptz not null default now()
);

-- RLS: todo cerrado por defecto. El servidor usa la service_role key.
alter table public.settings enable row level security;
alter table public.municipalities enable row level security;
alter table public.clients enable row level security;
alter table public.slots enable row level security;
alter table public.bookings enable row level security;
alter table public.data_consents enable row level security;

-- Permisos de esquema/tablas para los roles de Supabase
grant usage on schema public to anon, authenticated, service_role;
grant select on public.settings, public.municipalities, public.slots to anon;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Lectura pública limitada: settings y municipios activos (para el formulario)
drop policy if exists "public read settings" on public.settings;
create policy "public read settings" on public.settings for select using (true);

drop policy if exists "public read active municipalities" on public.municipalities;
create policy "public read active municipalities" on public.municipalities for select using (active = true);

-- Lectura pública de slots abiertos futuros (solo para mostrar disponibilidad; sin datos sensibles)
drop policy if exists "public read open slots" on public.slots;
create policy "public read open slots" on public.slots for select using (is_open = true and start_at >= now());

-- El resto de operaciones se hacen solo desde el servidor con SUPABASE_SERVICE_ROLE_KEY.
-- Ninguna política de insert/update/delete para anon: eso protege los datos de clientes.

-- Función auxiliar: normalizar celular (solo dígitos)
create or replace function public.normalize_phone(p text)
returns text language sql immutable as $$
  select regexp_replace(coalesce(p,''), '\D', '', 'g');
$$;
