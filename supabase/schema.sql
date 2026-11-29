-- LiftTrack · schema del database Supabase
-- Da eseguire una volta sola: Supabase → SQL Editor → New query → incolla tutto → Run.
-- Si può rieseguire senza perdere dati.

create extension if not exists pgcrypto;

-- Gare: tutto lo stato della gara sta in un unico documento JSON (state)
create table if not exists public.meets (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug        text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  state       jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Atleti: una riga per atleta, così ogni modifica spedisce solo quell'atleta
-- (meets.state contiene solo i dati "live": atleta in pedana, orologio, luci)
create table if not exists public.lifters (
  meet_id     uuid not null references public.meets(id) on delete cascade,
  id          text not null,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (meet_id, id)
);
create index if not exists lifters_meet_updated on public.lifters (meet_id, updated_at);

-- PIN dei giudici, separato perché le gare sono leggibili da tutti
create table if not exists public.meet_secrets (
  meet_id    uuid primary key references public.meets(id) on delete cascade,
  judge_pin  text not null default lpad((floor(random() * 1000000))::int::text, 6, '0')
);

-- Voti dei giudici: una riga per giudice (1 sinistro, 2 centrale, 3 destro)
create table if not exists public.votes (
  meet_id  uuid not null references public.meets(id) on delete cascade,
  seat     smallint not null check (seat between 1 and 3),
  k        text,      -- tentativo votato
  v        smallint,  -- 1 valida, 0 nulla
  c        text,      -- cartellino: r, b, y
  t        bigint,
  primary key (meet_id, seat)
);

-- Permessi di base sulle tabelle (i progetti Supabase recenti non li danno in automatico).
-- Chi può fare cosa riga per riga lo decidono poi le regole RLS qui sotto.
grant usage on schema public to anon, authenticated;
grant select on public.meets, public.lifters, public.votes to anon, authenticated;
grant insert, update, delete on public.meets, public.lifters to authenticated;
grant select, insert, update, delete on public.meet_secrets to authenticated;
grant insert, update, delete on public.votes to authenticated;

alter table public.meets        enable row level security;
alter table public.lifters      enable row level security;
alter table public.meet_secrets enable row level security;
alter table public.votes        enable row level security;

-- Gare: lettura pubblica (tabellone, overlay, risultati); scrittura solo all'organizzatore
drop policy if exists meets_read   on public.meets;
drop policy if exists meets_insert on public.meets;
drop policy if exists meets_update on public.meets;
drop policy if exists meets_delete on public.meets;
create policy meets_read   on public.meets for select using (true);
create policy meets_insert on public.meets for insert to authenticated with check (owner = auth.uid());
create policy meets_update on public.meets for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy meets_delete on public.meets for delete to authenticated using (owner = auth.uid());

-- Atleti: lettura pubblica; scrittura solo all'organizzatore della gara
drop policy if exists lifters_read  on public.lifters;
drop policy if exists lifters_owner on public.lifters;
create policy lifters_read  on public.lifters for select using (true);
create policy lifters_owner on public.lifters for all to authenticated
  using (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()))
  with check (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()));

-- updated_at aggiornato dal database: serve ai riallineamenti "dammi solo quello che è cambiato"
create or replace function public.tg_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists lifters_touch on public.lifters;
create trigger lifters_touch before insert or update on public.lifters
  for each row execute function public.tg_touch();

-- PIN: solo l'organizzatore della gara
drop policy if exists secrets_owner on public.meet_secrets;
create policy secrets_owner on public.meet_secrets for all to authenticated
  using (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()))
  with check (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()));

-- Voti: lettura pubblica; i giudici scrivono solo tramite cast_vote (con PIN)
drop policy if exists votes_read  on public.votes;
drop policy if exists votes_owner on public.votes;
create policy votes_read  on public.votes for select using (true);
create policy votes_owner on public.votes for all to authenticated
  using (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()))
  with check (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()));

-- Ogni nuova gara riceve subito il suo PIN
create or replace function public.tg_meet_secret() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.meet_secrets (meet_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists meet_secret on public.meets;
create trigger meet_secret after insert on public.meets
  for each row execute function public.tg_meet_secret();

create or replace function public.check_pin(p_meet uuid, p_pin text) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.meet_secrets where meet_id = p_meet and judge_pin = p_pin);
$$;

create or replace function public.cast_vote(p_meet uuid, p_pin text, p_seat int, p_k text, p_v int, p_c text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.meet_secrets where meet_id = p_meet and judge_pin = p_pin) then
    raise exception 'PIN non valido' using errcode = '28000';
  end if;
  if p_seat not between 1 and 3 then
    raise exception 'Posto giudice non valido';
  end if;
  insert into public.votes (meet_id, seat, k, v, c, t)
  values (p_meet, p_seat, left(p_k, 80), p_v, left(p_c, 1), (extract(epoch from now()) * 1000)::bigint)
  on conflict (meet_id, seat) do update
    set k = excluded.k, v = excluded.v, c = excluded.c, t = excluded.t;
end $$;

revoke all on function public.check_pin(uuid, text) from public;
revoke all on function public.cast_vote(uuid, text, int, text, int, text) from public;
grant execute on function public.check_pin(uuid, text) to anon, authenticated;
grant execute on function public.cast_vote(uuid, text, int, text, int, text) to anon, authenticated;

-- Aggiornamenti in tempo reale
do $$
begin
  begin alter publication supabase_realtime add table public.meets; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.votes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.lifters; exception when duplicate_object then null; end;
end $$;
