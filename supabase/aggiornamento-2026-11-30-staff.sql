-- RecMeet · aggiornamento del 30/11/2026: accesso dello staff con PIN
-- Da eseguire una volta in Supabase → SQL Editor. Si può rieseguire senza problemi.
-- Serve anche: Authentication → Sign In / Providers → attiva "Allow anonymous sign-ins".
--
-- Come funziona: lo staff (Meet Director, desk, speaker) apre il link della gara, scrive il
-- suo nome e il PIN staff. RecMeet crea un accesso anonimo solo per quel dispositivo e lo
-- aggiunge allo staff di quella gara. Lo staff può fare tutto in regia, tranne eliminare la
-- gara e gestire lo staff, che restano dell'organizzatore.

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
