-- RecMeet · schema del database Supabase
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

-- ===== Aggiunte del 30/11/2026 (dati privati, PIN, postazioni) =====

-- 1) Dati privati degli atleti (data di nascita, tessera, spunte dei controlli, note):
--    li legge e li scrive solo l'organizzatore della gara. Tabellone, overlay, giudici e pubblico non li vedono.
create table if not exists public.lifter_private (
  meet_id     uuid not null references public.meets(id) on delete cascade,
  id          text not null,
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  primary key (meet_id, id)
);
create index if not exists lifter_private_meet_updated on public.lifter_private (meet_id, updated_at);

revoke all on public.lifter_private from anon;
grant select, insert, update, delete on public.lifter_private to authenticated;

alter table public.lifter_private enable row level security;
drop policy if exists lifter_private_owner on public.lifter_private;
create policy lifter_private_owner on public.lifter_private for all to authenticated
  using (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()))
  with check (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()));

drop trigger if exists lifter_private_touch on public.lifter_private;
create trigger lifter_private_touch before insert or update on public.lifter_private
  for each row execute function public.tg_touch();

-- 2) PIN dei giudici: dopo 8 tentativi sbagliati in 10 minuti dallo stesso indirizzo,
--    quell'indirizzo resta bloccato su quella gara per 10 minuti.
create table if not exists public.pin_fails (
  meet_id  uuid not null references public.meets(id) on delete cascade,
  ip       text not null,
  ts       timestamptz not null default now()
);
create index if not exists pin_fails_lookup on public.pin_fails (meet_id, ip, ts);
alter table public.pin_fails enable row level security;
revoke all on public.pin_fails from anon, authenticated;

create or replace function public._client_ip() returns text
language sql stable set search_path = public as $$
  select coalesce(
    nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), ''),
    nullif(current_setting('request.headers', true)::json ->> 'cf-connecting-ip', ''),
    'sconosciuto');
$$;

-- controlla il PIN contando i tentativi sbagliati; solleva un errore se l'indirizzo è bloccato
create or replace function public._pin_ok(p_meet uuid, p_pin text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_ip text := public._client_ip(); n int;
begin
  delete from public.pin_fails where ts < now() - interval '1 day';
  select count(*) into n from public.pin_fails where meet_id = p_meet and ip = v_ip and ts > now() - interval '10 minutes';
  if n >= 8 then
    raise exception 'Troppi tentativi: riprova tra qualche minuto' using errcode = '28P01';
  end if;
  if exists (select 1 from public.meet_secrets where meet_id = p_meet and judge_pin = p_pin) then
    return true;
  end if;
  insert into public.pin_fails (meet_id, ip) values (p_meet, v_ip);
  return false;
end $$;
revoke all on function public._pin_ok(uuid, text) from public;
revoke all on function public._client_ip() from public;

-- check_pin con il limite di tentativi (stessa firma di prima)
create or replace function public.check_pin(p_meet uuid, p_pin text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  return public._pin_ok(p_meet, p_pin);
end $$;

-- 3) Postazioni dei giudici: un solo dispositivo per postazione, controllato dal database
create table if not exists public.judge_seats (
  meet_id  uuid not null references public.meets(id) on delete cascade,
  seat     smallint not null check (seat between 1 and 3),
  dev      text not null,
  t        timestamptz not null default now(),
  primary key (meet_id, seat)
);
alter table public.judge_seats enable row level security;
revoke all on public.judge_seats from anon;
grant select, delete on public.judge_seats to authenticated;
drop policy if exists judge_seats_owner on public.judge_seats;
create policy judge_seats_owner on public.judge_seats for all to authenticated
  using (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()))
  with check (exists (select 1 from public.meets m where m.id = meet_id and m.owner = auth.uid()));

-- entra in una postazione: 'ok', 'occupata' oppure 'pin' (PIN sbagliato)
create or replace function public.claim_seat(p_meet uuid, p_pin text, p_seat int, p_dev text) returns text
language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if not public._pin_ok(p_meet, p_pin) then return 'pin'; end if;
  if p_seat not between 1 and 3 or coalesce(length(p_dev), 0) not between 8 and 64 then raise exception 'Dati non validi'; end if;
  select dev into cur from public.judge_seats where meet_id = p_meet and seat = p_seat;
  if cur is not null and cur <> p_dev then return 'occupata'; end if;
  insert into public.judge_seats (meet_id, seat, dev) values (p_meet, p_seat, p_dev)
  on conflict (meet_id, seat) do update set t = now();
  return 'ok';
end $$;

-- esce dalla postazione (solo il dispositivo che la occupa)
create or replace function public.release_seat(p_meet uuid, p_seat int, p_dev text) returns void
language sql security definer set search_path = public as $$
  delete from public.judge_seats where meet_id = p_meet and seat = p_seat and dev = p_dev;
$$;

-- voto: PIN giusto e postazione occupata da questo dispositivo. Risponde 'ok', 'pin' o 'postazione'
-- (non solleva errori sul PIN sbagliato, così il tentativo resta contato)
create or replace function public.cast_vote_dev(p_meet uuid, p_pin text, p_seat int, p_dev text, p_k text, p_v int, p_c text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public._pin_ok(p_meet, p_pin) then return 'pin'; end if;
  -- l'organizzatore può votare da qualsiasi postazione (prove dalla regia)
  if not exists (select 1 from public.judge_seats where meet_id = p_meet and seat = p_seat and dev = p_dev)
     and not exists (select 1 from public.meets where id = p_meet and owner = auth.uid()) then return 'postazione'; end if;
  insert into public.votes (meet_id, seat, k, v, c, t)
  values (p_meet, p_seat, left(p_k, 80), p_v, left(p_c, 1), (extract(epoch from now()) * 1000)::bigint)
  on conflict (meet_id, seat) do update
    set k = excluded.k, v = excluded.v, c = excluded.c, t = excluded.t;
  return 'ok';
end $$;

-- il vecchio voto senza postazione non è più accettato
revoke execute on function public.cast_vote(uuid, text, int, text, int, text) from anon, authenticated;

revoke all on function public.claim_seat(uuid, text, int, text) from public;
revoke all on function public.release_seat(uuid, int, text) from public;
revoke all on function public.cast_vote_dev(uuid, text, int, text, text, int, text) from public;
revoke all on function public.check_pin(uuid, text) from public;
grant execute on function public.claim_seat(uuid, text, int, text) to anon, authenticated;
grant execute on function public.release_seat(uuid, int, text) to anon, authenticated;
grant execute on function public.cast_vote_dev(uuid, text, int, text, text, int, text) to anon, authenticated;
grant execute on function public.check_pin(uuid, text) to anon, authenticated;

-- 4) Aggiornamenti in tempo reale per la regia (la sicurezza RLS vale anche qui)
do $$
begin
  begin alter publication supabase_realtime add table public.lifter_private; exception when duplicate_object then null; end;
end $$;

-- ===== Aggiunte del 30/11/2026 (accesso dello staff con PIN) =====
-- 1) PIN dello staff: 8 cifre, diverso da quello dei giudici
alter table public.meet_secrets
  add column if not exists staff_pin text not null default lpad((floor(random() * 100000000))::bigint::text, 8, '0');

-- 2) Elenco dello staff di ogni gara
create table if not exists public.meet_staff (
  meet_id  uuid not null references public.meets(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  label    text not null default '',
  t        timestamptz not null default now(),
  primary key (meet_id, user_id)
);
alter table public.meet_staff enable row level security;
revoke all on public.meet_staff from anon;
grant select, delete on public.meet_staff to authenticated;

-- chi può lavorare in regia: l'organizzatore o lo staff della gara
create or replace function public.can_edit(p_meet uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.meets where id = p_meet and owner = auth.uid())
    or exists (select 1 from public.meet_staff where meet_id = p_meet and user_id = auth.uid()));
$$;
create or replace function public.is_owner(p_meet uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.meets where id = p_meet and owner = auth.uid());
$$;
revoke all on function public.can_edit(uuid) from public;
revoke all on function public.is_owner(uuid) from public;
grant execute on function public.can_edit(uuid) to anon, authenticated;
grant execute on function public.is_owner(uuid) to anon, authenticated;

drop policy if exists meet_staff_read on public.meet_staff;
drop policy if exists meet_staff_del  on public.meet_staff;
create policy meet_staff_read on public.meet_staff for select to authenticated using (public.can_edit(meet_id));
-- l'organizzatore toglie chiunque; ognuno può togliere sé stesso
create policy meet_staff_del  on public.meet_staff for delete to authenticated using (public.is_owner(meet_id) or user_id = auth.uid());

-- 3) PIN staff con lo stesso limite di tentativi del PIN giudici (8 errori in 10 minuti)
create or replace function public._staff_pin_ok(p_meet uuid, p_pin text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_ip text := public._client_ip(); n int;
begin
  delete from public.pin_fails where ts < now() - interval '1 day';
  select count(*) into n from public.pin_fails where meet_id = p_meet and ip = v_ip and ts > now() - interval '10 minutes';
  if n >= 8 then
    raise exception 'Troppi tentativi: riprova tra qualche minuto' using errcode = '28P01';
  end if;
  if exists (select 1 from public.meet_secrets where meet_id = p_meet and staff_pin = p_pin) then
    return true;
  end if;
  insert into public.pin_fails (meet_id, ip) values (p_meet, v_ip);
  return false;
end $$;
revoke all on function public._staff_pin_ok(uuid, text) from public;

-- entra nello staff: 'ok', 'pin' (PIN sbagliato) o 'login' (manca l'accesso)
create or replace function public.claim_staff(p_meet uuid, p_pin text, p_label text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return 'login'; end if;
  if public.is_owner(p_meet) then return 'ok'; end if;
  if not public._staff_pin_ok(p_meet, p_pin) then return 'pin'; end if;
  insert into public.meet_staff (meet_id, user_id, label) values (p_meet, auth.uid(), left(coalesce(trim(p_label), ''), 60))
  on conflict (meet_id, user_id) do update set label = excluded.label, t = now();
  return 'ok';
end $$;
revoke all on function public.claim_staff(uuid, text, text) from public;
grant execute on function public.claim_staff(uuid, text, text) to authenticated;

-- 4) Le regole di scrittura passano da "solo l'organizzatore" a "organizzatore o staff"

-- gare: lo staff aggiorna lo stato; creare ed eliminare restano all'organizzatore.
-- Gli accessi anonimi non possono creare gare.
drop policy if exists meets_insert on public.meets;
drop policy if exists meets_update on public.meets;
create policy meets_insert on public.meets for insert to authenticated
  with check (owner = auth.uid() and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false);
create policy meets_update on public.meets for update to authenticated
  using (public.can_edit(id)) with check (public.can_edit(id));

-- lo staff non può cambiare proprietario o indirizzo della gara
create or replace function public.tg_meet_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.owner is distinct from old.owner or new.slug is distinct from old.slug) and old.owner is distinct from auth.uid() then
    raise exception 'Solo l''organizzatore può cambiare proprietario o indirizzo della gara';
  end if;
  return new;
end $$;
drop trigger if exists meet_guard on public.meets;
create trigger meet_guard before update on public.meets
  for each row execute function public.tg_meet_guard();

drop policy if exists lifters_owner on public.lifters;
create policy lifters_owner on public.lifters for all to authenticated
  using (public.can_edit(meet_id)) with check (public.can_edit(meet_id));

drop policy if exists lifter_private_owner on public.lifter_private;
create policy lifter_private_owner on public.lifter_private for all to authenticated
  using (public.can_edit(meet_id)) with check (public.can_edit(meet_id));

drop policy if exists votes_owner on public.votes;
create policy votes_owner on public.votes for all to authenticated
  using (public.can_edit(meet_id)) with check (public.can_edit(meet_id));

drop policy if exists judge_seats_owner on public.judge_seats;
create policy judge_seats_owner on public.judge_seats for all to authenticated
  using (public.can_edit(meet_id)) with check (public.can_edit(meet_id));

-- PIN: lo staff li legge (deve poter dare il PIN ai giudici), solo l'organizzatore li cambia
drop policy if exists secrets_owner on public.meet_secrets;
drop policy if exists secrets_read  on public.meet_secrets;
drop policy if exists secrets_write on public.meet_secrets;
create policy secrets_read  on public.meet_secrets for select to authenticated using (public.can_edit(meet_id));
create policy secrets_write on public.meet_secrets for all to authenticated
  using (public.is_owner(meet_id)) with check (public.is_owner(meet_id));

-- voto dalla regia: anche lo staff può votare da qualsiasi postazione (prove)
create or replace function public.cast_vote_dev(p_meet uuid, p_pin text, p_seat int, p_dev text, p_k text, p_v int, p_c text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public._pin_ok(p_meet, p_pin) then return 'pin'; end if;
  if not exists (select 1 from public.judge_seats where meet_id = p_meet and seat = p_seat and dev = p_dev)
     and not public.can_edit(p_meet) then return 'postazione'; end if;
  insert into public.votes (meet_id, seat, k, v, c, t)
  values (p_meet, p_seat, left(p_k, 80), p_v, left(p_c, 1), (extract(epoch from now()) * 1000)::bigint)
  on conflict (meet_id, seat) do update
    set k = excluded.k, v = excluded.v, c = excluded.c, t = excluded.t;
  return 'ok';
end $$;
revoke all on function public.cast_vote_dev(uuid, text, int, text, text, int, text) from public;
grant execute on function public.cast_vote_dev(uuid, text, int, text, text, int, text) to anon, authenticated;
