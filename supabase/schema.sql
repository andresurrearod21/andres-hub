-- Andres Hub: run once in Supabase → SQL Editor. Safe to re-run.

-- 1. Your hub data: one row per signed-in user.
create table if not exists public.hub_state (
  id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.hub_state enable row level security;

drop policy if exists "own row: read" on public.hub_state;
drop policy if exists "own row: insert" on public.hub_state;
drop policy if exists "own row: update" on public.hub_state;
create policy "own row: read" on public.hub_state for select to authenticated using (auth.uid() = id);
create policy "own row: insert" on public.hub_state for insert to authenticated with check (auth.uid() = id);
create policy "own row: update" on public.hub_state for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Live sync between your phone and computer.
do $$ begin
  alter publication supabase_realtime add table public.hub_state;
exception when duplicate_object then null; end $$;

-- 2. Photos (banners, vision board, machine photos). Public read, only you can upload into your own folder.
insert into storage.buckets (id, name, public)
values ('hub-photos', 'hub-photos', true)
on conflict (id) do nothing;

drop policy if exists "hub photos: upload own" on storage.objects;
drop policy if exists "hub photos: change own" on storage.objects;
drop policy if exists "hub photos: delete own" on storage.objects;
create policy "hub photos: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'hub-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "hub photos: change own" on storage.objects for update to authenticated
  using (bucket_id = 'hub-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "hub photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'hub-photos' and (storage.foldername(name))[1] = auth.uid()::text);
