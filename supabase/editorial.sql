create table if not exists public.editorial_reviews (
  device_id text primary key,
  brand text not null,
  model text not null,
  status text not null check (status in ('buy', 'depends', 'avoid')),
  category text not null check (category in ('Gama alta', 'Gama media', 'Económico', 'Por clasificar')),
  value_score numeric not null check (value_score between 1 and 10),
  search_text text not null,
  device jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.editorial_reviews enable row level security;
revoke all on public.editorial_reviews from public, anon, authenticated;
grant select, insert, update on public.editorial_reviews to service_role;
create index if not exists editorial_reviews_status_idx on public.editorial_reviews (status, category);
