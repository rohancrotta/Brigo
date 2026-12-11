-- =====================================================================
-- Brigo.ch — AGGIORNAMENTO 2
-- Zone, scadenza annunci, "entro quando", annunci "Offro", controproposte,
-- chiudi/riapri/rinnova, preferiti, ricerche salvate con avviso,
-- profilo pubblico, segnalazioni.
-- Da eseguire UNA volta nello SQL Editor di Supabase, dopo schema.sql
-- e notifiche.sql. Non cancella nessun dato.
-- =====================================================================

-- ---------------------------------------------------------------------
-- ANNUNCI: nuovi campi
-- ---------------------------------------------------------------------
alter table public.jobs add column kind text not null default 'cerco' check (kind in ('cerco','offro'));
alter table public.jobs add column zone text not null default 'bellinzonese'
  check (zone in ('bellinzonese','locarnese','luganese','mendrisiotto','trevalli'));
alter table public.jobs add column price_unit text not null default 'totale' check (price_unit in ('totale','ora'));
alter table public.jobs add column due_date date;
alter table public.jobs add column urgent boolean not null default false;
alter table public.jobs add column expires_at timestamptz not null default (now() + interval '30 days');
alter table public.jobs add column updated_at timestamptz;

do $$ declare c text; begin
  for c in select conname from pg_constraint
           where conrelid = 'public.jobs'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%' loop
    execute format('alter table public.jobs drop constraint %I', c);
  end loop;
end $$;
alter table public.jobs add constraint jobs_status_check check (status in ('aperto','assegnato','completato','chiuso'));
create index if not exists jobs_open_idx on public.jobs (status, expires_at, created_at desc);

grant insert (kind, zone, price_unit, due_date, urgent) on public.jobs to authenticated;
grant update (title, cat, place, zone, description, budget, pay, photos, price_unit, due_date, urgent, expires_at) on public.jobs to authenticated;

-- Controlli sulle modifiche di un annuncio
create or replace function public.guard_job_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.accepted_offer is distinct from old.accepted_offer and new.accepted_offer is not null
     and not exists (select 1 from offers where id = new.accepted_offer and job_id = new.id) then
    raise exception 'Offerta non valida per questo annuncio';
  end if;
  if new.status <> old.status then
    if new.status = 'assegnato' and (old.status <> 'aperto' or new.accepted_offer is null or new.kind = 'offro') then
      raise exception 'Per assegnare il lavoro scegli prima un''offerta';
    end if;
    if new.status = 'completato' and old.status <> 'assegnato' then
      raise exception 'Il lavoro va prima assegnato';
    end if;
    if new.status = 'chiuso' and old.status <> 'aperto' then
      raise exception 'Si può chiudere solo un annuncio aperto';
    end if;
    if new.status = 'aperto' then
      if old.status <> 'chiuso' then raise exception 'Si può riaprire solo un annuncio chiuso'; end if;
      new.expires_at := now() + interval '30 days';
    end if;
  end if;
  -- rinnovo: al massimo 30 giorni da adesso
  if new.expires_at is distinct from old.expires_at and new.expires_at > now() + interval '30 days 1 minute' then
    new.expires_at := now() + interval '30 days';
  end if;
  if new.photos is distinct from old.photos
     and exists (select 1 from unnest(new.photos) p where p not like new.owner::text || '/%') then
    raise exception 'Foto non valide';
  end if;
  if (new.title, new.cat, new.place, new.zone, new.description, new.budget, new.pay, new.photos, new.price_unit, new.due_date, new.urgent)
     is distinct from
     (old.title, old.cat, old.place, old.zone, old.description, old.budget, old.pay, old.photos, old.price_unit, old.due_date, old.urgent) then
    new.updated_at := now();
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- OFFERTE: controproposta del cliente
-- ---------------------------------------------------------------------
alter table public.offers add column counter_price integer check (counter_price between 1 and 100000);
grant update (counter_price) on public.offers to authenticated;

drop policy if exists "fai un'offerta" on public.offers;
create policy "fai un'offerta" on public.offers for insert to authenticated
  with check (
    by_user = auth.uid()
    and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'aperto' and j.expires_at > now() and j.owner <> auth.uid())
  );
create policy "il cliente propone un altro prezzo" on public.offers for update to authenticated
  using (public.is_job_owner(job_id) and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'aperto'))
  with check (public.is_job_owner(job_id));

create or replace function public.guard_offer_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if auth.uid() = old.by_user then
    if new.counter_price is not null and new.counter_price is distinct from old.counter_price then
      raise exception 'Non puoi fare una controproposta alla tua offerta';
    end if;
  elsif public.is_job_owner(old.job_id) then
    if new.price <> old.price or new.message is distinct from old.message then
      raise exception 'Puoi solo proporre un altro prezzo';
    end if;
  end if;
  return new;
end $$;
create trigger offers_guard before update on public.offers
  for each row execute function public.guard_offer_update();

-- ---------------------------------------------------------------------
-- NOTIFICHE: nuovi tipi
-- ---------------------------------------------------------------------
do $$ declare c text; begin
  for c in select conname from pg_constraint
           where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%' loop
    execute format('alter table public.notifications drop constraint %I', c);
  end loop;
end $$;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('offerta','accettata','messaggio','recensione','controfferta','ricerca','richiesta'));

create or replace function public.notify_offer() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record; n text;
begin
  select id, owner, title, kind into j from jobs where id = new.job_id;
  select name into n from profiles where id = new.by_user;
  if j.kind = 'offro' then
    insert into notifications (user_id, kind, job_id, body)
    values (j.owner, 'richiesta', j.id, coalesce(n, 'Qualcuno') || ' ti ha contattato per «' || j.title || '»');
  else
    insert into notifications (user_id, kind, job_id, body)
    values (j.owner, 'offerta', j.id, coalesce(n, 'Qualcuno') || ' ha offerto CHF ' || new.price || ' per «' || j.title || '»');
  end if;
  return new;
end $$;

create or replace function public.notify_offer_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record; n text;
begin
  select id, owner, title into j from jobs where id = new.job_id;
  if new.counter_price is not null and new.counter_price is distinct from old.counter_price then
    select name into n from profiles where id = j.owner;
    insert into notifications (user_id, kind, job_id, body)
    values (new.by_user, 'controfferta', j.id, coalesce(n, 'Il cliente') || ' ti propone CHF ' || new.counter_price || ' per «' || j.title || '»');
  elsif new.price <> old.price then
    select name into n from profiles where id = new.by_user;
    if old.counter_price is not null and new.price = old.counter_price then
      insert into notifications (user_id, kind, job_id, body)
      values (j.owner, 'controfferta', j.id, coalesce(n, 'Qualcuno') || ' ha accettato CHF ' || new.price || ' per «' || j.title || '»');
    else
      insert into notifications (user_id, kind, job_id, body)
      values (j.owner, 'offerta', j.id, coalesce(n, 'Qualcuno') || ' ha cambiato la sua offerta: CHF ' || new.price || ' per «' || j.title || '»');
    end if;
  end if;
  return new;
end $$;
create trigger offers_notify_update after update on public.offers
  for each row execute function public.notify_offer_update();

-- ---------------------------------------------------------------------
-- PREFERITI
-- ---------------------------------------------------------------------
create table public.favorites (
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
alter table public.favorites enable row level security;
create policy "i tuoi preferiti" on public.favorites for select to authenticated using (user_id = auth.uid());
create policy "aggiungi ai preferiti" on public.favorites for insert to authenticated with check (user_id = auth.uid());
create policy "togli dai preferiti" on public.favorites for delete to authenticated using (user_id = auth.uid());
revoke all on public.favorites from anon, authenticated;
grant select, delete on public.favorites to authenticated;
grant insert (job_id) on public.favorites to authenticated;

-- ---------------------------------------------------------------------
-- RICERCHE SALVATE (con avviso sulla campanella)
-- ---------------------------------------------------------------------
create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text check (kind in ('cerco','offro')),
  cat text check (cat in ('casa','giardino','edilizia','informatica','pulizie','traslochi','auto','lezioni','altro')),
  zone text check (zone in ('bellinzonese','locarnese','luganese','mendrisiotto','trevalli')),
  q text check (char_length(q) between 1 and 60),
  created_at timestamptz not null default now()
);
create index saved_searches_user_idx on public.saved_searches (user_id);
alter table public.saved_searches enable row level security;
create policy "le tue ricerche" on public.saved_searches for select to authenticated using (user_id = auth.uid());
create policy "salva una ricerca" on public.saved_searches for insert to authenticated with check (user_id = auth.uid());
create policy "cancella una ricerca" on public.saved_searches for delete to authenticated using (user_id = auth.uid());
revoke all on public.saved_searches from anon, authenticated;
grant select, delete on public.saved_searches to authenticated;
grant insert (kind, cat, zone, q) on public.saved_searches to authenticated;

create or replace function public.limit_saved_searches() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from saved_searches where user_id = new.user_id) >= 10 then
    raise exception 'Puoi salvare al massimo 10 ricerche';
  end if;
  return new;
end $$;
create trigger saved_searches_limit before insert on public.saved_searches
  for each row execute function public.limit_saved_searches();

create or replace function public.notify_saved_searches() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, kind, job_id, body)
  select distinct s.user_id, 'ricerca', new.id,
         'Nuovo annuncio per la tua ricerca: «' || new.title || '» (' || new.place || ')'
  from saved_searches s
  where s.user_id <> new.owner
    and (s.kind is null or s.kind = new.kind)
    and (s.cat  is null or s.cat  = new.cat)
    and (s.zone is null or s.zone = new.zone)
    and (s.q is null or new.title ilike '%' || s.q || '%' or new.description ilike '%' || s.q || '%' or new.place ilike '%' || s.q || '%');
  return new;
end $$;
create trigger jobs_notify_searches after insert on public.jobs
  for each row execute function public.notify_saved_searches();

-- ---------------------------------------------------------------------
-- PROFILO PUBBLICO
-- ---------------------------------------------------------------------
alter table public.profiles add column bio text check (char_length(bio) <= 400);
alter table public.profiles add column avatar text;
alter table public.profiles add constraint profiles_avatar_check check (avatar is null or avatar like id::text || '/%');
alter table public.profiles add column zone text check (zone in ('bellinzonese','locarnese','luganese','mendrisiotto','trevalli'));
grant update (name, bio, avatar, zone) on public.profiles to authenticated;

create or replace function public.profile_stats(u uuid) returns table (completed int, published int)
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from jobs j join offers o on o.id = j.accepted_offer where o.by_user = u and j.status = 'completato')::int,
    (select count(*) from jobs where owner = u)::int;
$$;

-- ---------------------------------------------------------------------
-- SEGNALAZIONI (le leggi solo tu da Supabase: Table Editor > reports)
-- ---------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid default auth.uid() references public.profiles(id) on delete set null,
  job_id uuid references public.jobs(id) on delete set null,
  reported_user uuid references public.profiles(id) on delete set null,
  reason text not null check (reason in ('truffa','offensivo','spam','altro')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  check (job_id is not null or reported_user is not null)
);
alter table public.reports enable row level security;
create policy "fai una segnalazione" on public.reports for insert to authenticated with check (reporter = auth.uid());
revoke all on public.reports from anon, authenticated;
grant insert (job_id, reported_user, reason, note) on public.reports to authenticated;

-- ---------------------------------------------------------------------
-- PERMESSI SULLE FUNZIONI
-- ---------------------------------------------------------------------
revoke execute on function public.notify_offer_update(), public.notify_saved_searches(), public.limit_saved_searches() from public, anon, authenticated;
grant execute on function public.profile_stats(uuid) to anon, authenticated;
