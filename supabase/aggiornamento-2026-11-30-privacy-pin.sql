-- RecMeet · aggiornamento del 30/11/2026: dati privati degli atleti e protezione del PIN
-- Da eseguire una volta in Supabase → SQL Editor → New query → incolla tutto → Run.
-- Si può rieseguire senza problemi e non cancella dati.
-- Dopo averlo eseguito, apri la regia di ogni gara: i dati privati vengono spostati da soli.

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
