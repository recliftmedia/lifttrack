-- LiftTrack · aggiornamento del 29/11/2026: un atleta per riga
-- Da eseguire una volta in Supabase → SQL Editor se il database è stato creato
-- con una versione precedente di schema.sql. Si può rieseguire senza problemi.
-- Le gare già create vengono convertite in automatico la prima volta che apri la regia.

create table if not exists public.lifters (
  meet_id     uuid not null references public.meets(id) on delete cascade,
  id          text not null,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (meet_id, id)
);
create index if not exists lifters_meet_updated on public.lifters (meet_id, updated_at);

grant select on public.lifters to anon, authenticated;
grant insert, update, delete on public.lifters to authenticated;

alter table public.lifters enable row level security;
drop policy if exists lifters_read  on public.lifters;
drop policy if exists lifters_owner on public.lifters;
create policy lifters_read  on public.lifters for select using (true);
create policy lifters_owner on public.lifters for all to authenticated
  using (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()))
  with check (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()));

create or replace function public.tg_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists lifters_touch on public.lifters;
create trigger lifters_touch before insert or update on public.lifters
  for each row execute function public.tg_touch();

do $$
begin
  begin alter publication supabase_realtime add table public.lifters; exception when duplicate_object then null; end;
end $$;
