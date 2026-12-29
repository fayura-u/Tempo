create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

create table public.activities (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 started_at timestamptz not null,
 elapsed_ms bigint not null check (elapsed_ms > 0),
 distance_m double precision not null check (distance_m > 0 and distance_m < 'Infinity'),
 elapsed_pace_s_per_km double precision generated always as (elapsed_ms / distance_m) stored,
 source text not null check (source in ('gpx','fit')),
 segments jsonb not null check (jsonb_typeof(segments)='array' and jsonb_array_length(segments)>0),
 route extensions.geometry(MultiLineString,4326) not null,
 unique(owner_id, started_at)
);
create index activities_route_idx on public.activities using gist(route);

alter table public.activities enable row level security;
revoke all on public.activities from public, anon, authenticated;
grant usage on schema extensions to authenticated;
grant select, delete on public.activities to authenticated;
grant insert (started_at,elapsed_ms,distance_m,source,segments,route) on public.activities to authenticated;

create policy own_runs on public.activities for all to authenticated
 using (owner_id = (select auth.uid()))
 with check (owner_id = (select auth.uid()));
