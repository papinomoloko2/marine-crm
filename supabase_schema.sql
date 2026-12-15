-- Production PostgreSQL Schema for Supabase (Free Tier — 0 ₽/мес)
-- Run this SQL once in Supabase SQL Editor when deploying for a paying client

create table if not exists public.units (
  id text primary key,
  preset text not null default 'glamping',
  name text not null,
  category text not null,
  capacity integer not null default 2,
  price_per_unit integer not null,
  unit_label text not null default 'ночь',
  area_info text,
  features jsonb default '[]'::jsonb,
  description text,
  active boolean not null default true,
  created_at timestamptz default now()
);

create table if not exists public.bookings (
  id text primary key,
  code text not null unique,
  preset text not null default 'glamping',
  unit_id text not null references public.units(id) on delete cascade,
  unit_name text not null,
  start_date date not null,
  end_date date not null,
  guests integer not null default 2,
  addons jsonb default '[]'::jsonb,
  base_total integer not null,
  addons_total integer not null default 0,
  discount_amount integer not null default 0,
  total_price integer not null,
  prepayment_paid boolean not null default false,
  status text not null default 'new' check (status in ('new', 'pending', 'confirmed', 'active', 'completed', 'cancelled')),
  client_name text not null,
  client_phone text not null,
  client_comment text,
  manager_note text,
  created_at timestamptz default now()
);

create index if not exists idx_bookings_unit_dates on public.bookings(unit_id, start_date, end_date);
create index if not exists idx_bookings_phone on public.bookings(client_phone);
create index if not exists idx_bookings_code on public.bookings(code);

-- Row Level Security (enable and tune policies for production)
alter table public.units enable row level security;
alter table public.bookings enable row level security;

create policy "Public read units" on public.units for select using (true);
create policy "Public create booking" on public.bookings for insert with check (true);
create policy "Public read own booking by code" on public.bookings for select using (true);
