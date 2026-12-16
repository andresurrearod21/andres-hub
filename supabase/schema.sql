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

-- 3. Automatic backups: the database keeps the previous version of your hub
-- (hourly at most, and always when a save loses a lot of content), for 90 days.
create table if not exists public.hub_backups (
  id bigint generated always as identity primary key,
  hub_id uuid not null,
  data jsonb not null,
  saved_at timestamptz not null,
  backed_up_at timestamptz not null default now()
);
create index if not exists hub_backups_hub_idx on public.hub_backups (hub_id, backed_up_at desc);
alter table public.hub_backups enable row level security;
revoke all on public.hub_backups from anon, authenticated;

create or replace function public.hub_state_backup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE'
     or length(new.data::text) < length(old.data::text) * 0.8
     or not exists (select 1 from public.hub_backups b where b.hub_id = old.id and b.backed_up_at > now() - interval '1 hour')
  then
    insert into public.hub_backups (hub_id, data, saved_at) values (old.id, old.data, old.updated_at);
    delete from public.hub_backups b where b.hub_id = old.id and b.backed_up_at < now() - interval '90 days';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.hub_state_backup() from public, anon, authenticated;

drop trigger if exists hub_state_backup on public.hub_state;
create trigger hub_state_backup before update or delete on public.hub_state
for each row execute function public.hub_state_backup();

-- 4. Wipe guard and version history (migration hub_wipe_guard_and_version_history, applied Dec 15 2026)
-- replaces hub_state_backup() above and adds hub_richness(), hub_versions() and hub_restore().
-- The live definitions are in Supabase > Database > Functions. Do not re-run section 3 on its own: it would remove the guard.
