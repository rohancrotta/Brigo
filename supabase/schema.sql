-- =====================================================================
-- Brigo.ch — database per Supabase
-- Come si usa: Supabase > SQL Editor > New query > incolla tutto > Run.
-- Va eseguito una volta sola, su un progetto nuovo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- TABELLE
-- ---------------------------------------------------------------------

-- Profilo pubblico di ogni utente (solo il nome che mostra agli altri)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);

-- Annunci di lavoro
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  cat text not null check (cat in ('casa','giardino','pulizie','traslochi','edilizia','animali','bambini','anziani','lezioni','informatica','auto','commissioni','eventi','benessere','ufficio','altro')),
  place text not null check (char_length(place) between 2 and 40),
  description text not null check (char_length(description) between 5 and 1200),
  budget integer not null check (budget between 1 and 100000),
  pay text,
  photos text[] not null default '{}' check (cardinality(photos) <= 4),
  status text not null default 'aperto' check (status in ('aperto','assegnato','completato')),
  accepted_offer uuid,
  offer_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index jobs_list_idx on public.jobs (status, created_at desc);
create index jobs_owner_idx on public.jobs (owner);

-- Offerte fatte sugli annunci (una per persona per annuncio)
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  by_user uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  price integer not null check (price between 1 and 100000),
  message text check (char_length(message) <= 600),
  created_at timestamptz not null default now(),
  unique (job_id, by_user)
);
create index offers_user_idx on public.offers (by_user);

alter table public.jobs
  add constraint jobs_accepted_offer_fkey
  foreign key (accepted_offer) references public.offers(id) on delete set null;

-- Messaggi della chat (una chat per ogni offerta: cliente <-> chi offre)
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  sender uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 800),
  created_at timestamptz not null default now()
);
create index messages_offer_idx on public.messages (offer_id, created_at);

-- Recensioni: il cliente valuta chi ha fatto il lavoro
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  job_id uuid unique references public.jobs(id) on delete set null,
  from_user uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  to_user uuid not null references public.profiles(id) on delete cascade,
  stars integer not null check (stars between 1 and 5),
  body text check (char_length(body) <= 400),
  created_at timestamptz not null default now()
);

-- Media stelle per utente
create view public.user_ratings with (security_invoker = true) as
  select to_user as user_id, round(avg(stars)::numeric, 1) as avg_stars, count(*)::int as n
  from public.reviews group by to_user;

-- ---------------------------------------------------------------------
-- FUNZIONI DI SUPPORTO E CONTROLLI
-- ---------------------------------------------------------------------

create or replace function public.is_job_owner(j uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jobs where id = j and owner = auth.uid());
$$;

create or replace function public.can_chat(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from offers f join jobs j on j.id = f.job_id
    where f.id = o and (f.by_user = auth.uid() or j.owner = auth.uid())
  );
$$;

-- Tiene aggiornato il numero di offerte di ogni annuncio
create or replace function public.bump_offer_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update jobs set offer_count = offer_count + 1 where id = new.job_id;
  elsif tg_op = 'DELETE' then
    update jobs set offer_count = greatest(offer_count - 1, 0) where id = old.job_id;
  end if;
  return null;
end $$;
create trigger offers_count after insert or delete on public.offers
  for each row execute function public.bump_offer_count();

-- Controlla che i cambi di stato di un annuncio abbiano senso
create or replace function public.guard_job_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.accepted_offer is distinct from old.accepted_offer and new.accepted_offer is not null
     and not exists (select 1 from offers where id = new.accepted_offer and job_id = new.id) then
    raise exception 'Offerta non valida per questo annuncio';
  end if;
  if new.status <> old.status then
    if new.status = 'assegnato' and (old.status <> 'aperto' or new.accepted_offer is null) then
      raise exception 'Per assegnare il lavoro scegli prima un''offerta';
    end if;
    if new.status = 'completato' and old.status <> 'assegnato' then
      raise exception 'Il lavoro va prima assegnato';
    end if;
  end if;
  return new;
end $$;
create trigger jobs_guard before update on public.jobs
  for each row execute function public.guard_job_update();

-- ---------------------------------------------------------------------
-- PERMESSI SULLE COLONNE (cosa può scrivere l'app)
-- ---------------------------------------------------------------------

-- Accesso di base (i progetti Supabase nuovi non lo danno più in automatico)
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.jobs, public.reviews, public.user_ratings to anon, authenticated;
grant delete on public.jobs to authenticated;
grant select, delete on public.offers to authenticated;
grant select on public.messages to authenticated;
grant execute on function public.is_job_owner(uuid), public.can_chat(uuid) to anon, authenticated;

revoke insert, update on public.profiles from anon, authenticated;
grant insert (id, name) on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;

revoke insert, update on public.jobs from anon, authenticated;
grant insert (title, cat, place, description, budget, pay, photos) on public.jobs to authenticated;
grant update (status, accepted_offer) on public.jobs to authenticated;

revoke insert, update on public.offers from anon, authenticated;
grant insert (job_id, price, message) on public.offers to authenticated;
grant update (price, message) on public.offers to authenticated;

revoke insert, update, delete on public.messages from anon, authenticated;
grant insert (offer_id, body) on public.messages to authenticated;

revoke insert, update, delete on public.reviews from anon, authenticated;
grant insert (job_id, to_user, stars, body) on public.reviews to authenticated;

-- ---------------------------------------------------------------------
-- REGOLE DI SICUREZZA (chi vede e chi modifica cosa)
-- ---------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.jobs     enable row level security;
alter table public.offers   enable row level security;
alter table public.messages enable row level security;
alter table public.reviews  enable row level security;

-- Profili: il nome è pubblico, ognuno modifica solo il suo
create policy "profili visibili" on public.profiles for select using (true);
create policy "crea il tuo profilo" on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy "modifica il tuo profilo" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Annunci: tutti li vedono, solo l'autore li modifica o li cancella
create policy "annunci visibili" on public.jobs for select using (true);
create policy "pubblica annunci" on public.jobs for insert to authenticated
  with check (
    owner = auth.uid()
    and (select coalesce(bool_and(p like auth.uid()::text || '/%'), true) from unnest(photos) p)
  );
create policy "aggiorna i tuoi annunci" on public.jobs for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy "elimina i tuoi annunci" on public.jobs for delete to authenticated
  using (owner = auth.uid());

-- Offerte: le vede solo chi le fa e il cliente
create policy "vedi le offerte che ti riguardano" on public.offers for select to authenticated
  using (by_user = auth.uid() or public.is_job_owner(job_id));
create policy "fai un'offerta" on public.offers for insert to authenticated
  with check (
    by_user = auth.uid()
    and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'aperto' and j.owner <> auth.uid())
  );
create policy "modifica la tua offerta" on public.offers for update to authenticated
  using (by_user = auth.uid() and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'aperto'))
  with check (by_user = auth.uid());
create policy "ritira la tua offerta" on public.offers for delete to authenticated
  using (by_user = auth.uid() and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'aperto'));

-- Messaggi: solo le due persone della trattativa
create policy "leggi le tue chat" on public.messages for select to authenticated
  using (public.can_chat(offer_id));
create policy "scrivi nelle tue chat" on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.can_chat(offer_id));

-- Recensioni: pubbliche; le scrive solo il cliente, a lavoro completato
create policy "recensioni visibili" on public.reviews for select using (true);
create policy "recensisci chi ha lavorato per te" on public.reviews for insert to authenticated
  with check (
    from_user = auth.uid()
    and exists (
      select 1 from public.jobs j join public.offers o on o.id = j.accepted_offer
      where j.id = job_id and j.owner = auth.uid() and j.status = 'completato' and o.by_user = to_user
    )
  );

-- ---------------------------------------------------------------------
-- FOTO (Storage)
-- ---------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('foto', 'foto', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "carica foto nella tua cartella" on storage.objects for insert to authenticated
  with check (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "elimina le tue foto" on storage.objects for delete to authenticated
  using (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- CHAT IN TEMPO REALE
-- ---------------------------------------------------------------------

alter publication supabase_realtime add table public.messages;

-- ---------------------------------------------------------------------
-- NOTIFICHE (campanella)
-- ---------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('offerta','accettata','messaggio','recensione')),
  job_id uuid references public.jobs(id) on delete cascade,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
create policy "vedi le tue notifiche" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "segna le tue notifiche come lette" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "cancella le tue notifiche" on public.notifications for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;

-- Nuova offerta -> avvisa chi ha pubblicato l'annuncio
create or replace function public.notify_offer() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record; n text;
begin
  select id, owner, title into j from jobs where id = new.job_id;
  select name into n from profiles where id = new.by_user;
  insert into notifications (user_id, kind, job_id, body)
  values (j.owner, 'offerta', j.id,
          coalesce(n, 'Qualcuno') || ' ha offerto CHF ' || new.price || ' per «' || j.title || '»');
  return new;
end $$;
create trigger offers_notify after insert on public.offers
  for each row execute function public.notify_offer();

-- Offerta accettata -> avvisa chi l'ha fatta
create or replace function public.notify_job_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare w uuid;
begin
  if new.status = 'assegnato' and old.status = 'aperto' and new.accepted_offer is not null then
    select by_user into w from offers where id = new.accepted_offer;
    if w is not null then
      insert into notifications (user_id, kind, job_id, body)
      values (w, 'accettata', new.id, 'La tua offerta per «' || new.title || '» è stata accettata!');
    end if;
  end if;
  return new;
end $$;
create trigger jobs_notify after update on public.jobs
  for each row execute function public.notify_job_update();

-- Nuovo messaggio -> avvisa l'altra persona (una sola notifica non letta per trattativa)
create or replace function public.notify_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare f record; j record; n text; target uuid;
begin
  select id, job_id, by_user into f from offers where id = new.offer_id;
  select id, owner, title into j from jobs where id = f.job_id;
  select name into n from profiles where id = new.sender;
  target := case when new.sender = j.owner then f.by_user else j.owner end;
  delete from notifications where user_id = target and job_id = j.id and kind = 'messaggio' and not read;
  insert into notifications (user_id, kind, job_id, body)
  values (target, 'messaggio', j.id,
          coalesce(n, 'Qualcuno') || ' ti ha scritto su «' || j.title || '»: ' || left(new.body, 80));
  return new;
end $$;
create trigger messages_notify after insert on public.messages
  for each row execute function public.notify_message();

-- Nuova recensione -> avvisa chi l'ha ricevuta
create or replace function public.notify_review() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text; t text;
begin
  select name into n from profiles where id = new.from_user;
  select title into t from jobs where id = new.job_id;
  insert into notifications (user_id, kind, job_id, body)
  values (new.to_user, 'recensione', new.job_id,
          coalesce(n, 'Qualcuno') || ' ti ha lasciato ' || new.stars || (case when new.stars = 1 then ' stella' else ' stelle' end)
          || coalesce(' per «' || t || '»', ''));
  return new;
end $$;
create trigger reviews_notify after insert on public.reviews
  for each row execute function public.notify_review();

-- Le funzioni qui sopra le usano solo i trigger, non l'app
revoke execute on function public.notify_offer(), public.notify_job_update(), public.notify_message(), public.notify_review() from public, anon, authenticated;

-- Campanella in tempo reale
alter publication supabase_realtime add table public.notifications;

-- =====================================================================
-- AGGIORNAMENTO 2 (già incluso: chi installa da zero esegue solo questo file)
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
  cat text check (cat in ('casa','giardino','pulizie','traslochi','edilizia','animali','bambini','anziani','lezioni','informatica','auto','commissioni','eventi','benessere','ufficio','altro')),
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

-- ---------------------------------------------------------------------
-- 2. SEGNO "ESEMPIO" (gli utenti non possono impostarlo)
-- ---------------------------------------------------------------------
alter table public.jobs add column if not exists demo boolean not null default false;
alter table public.profiles add column if not exists demo boolean not null default false;

-- Sugli annunci di esempio non si possono fare offerte
drop policy if exists "fai un'offerta" on public.offers;
create policy "fai un'offerta" on public.offers for insert to authenticated
  with check (
    by_user = auth.uid()
    and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'aperto'
                and j.expires_at > now() and j.owner <> auth.uid() and not j.demo)
  );

-- ---------------------------------------------------------------------
-- ELIMINA ACCOUNT
-- ---------------------------------------------------------------------
-- Ognuno può vedere l'elenco delle proprie foto (serve per cancellarle)
drop policy if exists "vedi le tue foto" on storage.objects;
create policy "vedi le tue foto" on storage.objects for select to authenticated
  using (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text);

-- Cancella l'account di chi la chiama (e, a catena, profilo, annunci,
-- offerte, messaggi, preferiti, avvisi, notifiche)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then
    raise exception 'Devi aver fatto l''accesso';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
-- Brigo.ch: nelle recensioni si salva anche il titolo del lavoro fatto.
-- Non cancella nulla: aggiunge una colonna e la compila per le recensioni già esistenti.
alter table public.reviews add column if not exists job_title text;

create or replace function public.review_set_title() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select title into new.job_title from jobs where id = new.job_id;
  return new;
end $$;

drop trigger if exists reviews_set_title on public.reviews;
create trigger reviews_set_title before insert on public.reviews
  for each row execute function public.review_set_title();

update public.reviews r set job_title = j.title
  from public.jobs j where j.id = r.job_id and r.job_title is null;

-- Brigo.ch: pagina "Messaggi" separata, come su tutti.ch
-- Non cancella dati: aggiunge una tabella per sapere cosa hai già letto,
-- tre funzioni e una regola più precisa su chi può ancora scrivere.

-- 1) Fino a quando ognuno ha letto ogni conversazione
create table if not exists public.chat_reads (
  offer_id uuid not null references public.offers(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (offer_id, user_id)
);
alter table public.chat_reads enable row level security;
revoke all on public.chat_reads from anon, authenticated;

-- 2) Si può ancora scrivere? Sì finché l'annuncio è aperto.
--    Dopo la scelta, solo le due persone della trattativa scelta. Annuncio chiuso: chat chiusa.
create or replace function public.can_write_chat(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from offers f join jobs j on j.id = f.job_id
    where f.id = o
      and (f.by_user = auth.uid() or j.owner = auth.uid())
      and j.status <> 'chiuso'
      and (j.accepted_offer is null or j.accepted_offer = f.id)
  );
$$;
grant execute on function public.can_write_chat(uuid) to authenticated;

drop policy if exists "scrivi nelle tue chat" on public.messages;
create policy "scrivi nelle tue chat" on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.can_write_chat(offer_id));

-- 3) Le mie conversazioni, con l'ultimo messaggio e quanti non ho letto
create or replace function public.my_chats()
returns table (
  offer_id uuid, job_id uuid, job_title text, job_status text, job_kind text, job_photo text,
  price numeric, accepted boolean, i_am_owner boolean,
  other_id uuid, other_name text, other_avatar text,
  last_body text, last_at timestamptz, last_from_me boolean, unread int, can_write boolean
)
language sql stable security definer set search_path = public as $$
  select f.id, j.id, j.title, j.status, j.kind, j.photos[1],
         f.price, (j.accepted_offer = f.id), (j.owner = auth.uid()),
         p.id, p.name, p.avatar,
         coalesce(m.body, f.message, 'Offerta di CHF ' || f.price::text),
         coalesce(m.created_at, f.created_at),
         coalesce(m.sender = auth.uid(), f.by_user = auth.uid()),
         (select count(*)::int from messages x
            where x.offer_id = f.id and x.sender <> auth.uid()
              and x.created_at > coalesce((select r.last_read_at from chat_reads r where r.offer_id = f.id and r.user_id = auth.uid()), '-infinity'::timestamptz)),
         public.can_write_chat(f.id)
  from offers f
  join jobs j on j.id = f.job_id
  join profiles p on p.id = case when j.owner = auth.uid() then f.by_user else j.owner end
  left join lateral (select body, created_at, sender from messages where offer_id = f.id order by created_at desc limit 1) m on true
  where auth.uid() is not null and (f.by_user = auth.uid() or j.owner = auth.uid())
  order by coalesce(m.created_at, f.created_at) desc;
$$;
grant execute on function public.my_chats() to authenticated;

-- 4) Segna una conversazione come letta
create or replace function public.mark_chat_read(o uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_chat(o) then return; end if;
  insert into chat_reads (offer_id, user_id, last_read_at) values (o, auth.uid(), now())
  on conflict (offer_id, user_id) do update set last_read_at = excluded.last_read_at;
end $$;
grant execute on function public.mark_chat_read(uuid) to authenticated;

-- 5) Quante conversazioni hanno messaggi nuovi (per il numerino in alto)
create or replace function public.chat_unread_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.my_chats() c where c.unread > 0;
$$;
grant execute on function public.chat_unread_count() to authenticated;

-- 6) I messaggi non finiscono più nella campanella: hanno il loro numerino su "Messaggi"
drop trigger if exists messages_notify on public.messages;
update public.notifications set read = true where kind = 'messaggio' and not read;

-- ===== segnalazioni-email.sql =====
-- Brigo.ch – ogni nuova segnalazione arriva per email a info@brigo.ch (via Resend)
-- La chiave API di Resend NON sta in questo file: va salvata una volta nel Vault di Supabase
-- con il nome 'resend_segnalazioni' (vedi istruzioni). Senza chiave il sito funziona lo stesso.

create extension if not exists pg_net with schema extensions;

-- Massimo 5 segnalazioni al giorno per persona (protegge la casella e il limite email)
create or replace function public.report_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.reports
      where reporter = new.reporter and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Hai già fatto molte segnalazioni oggi. Riprova domani.';
  end if;
  return new;
end $$;

drop trigger if exists reports_limit on public.reports;
create trigger reports_limit before insert on public.reports
  for each row execute function public.report_limit();

-- Email a info@brigo.ch
create or replace function public.report_email() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  k text; jt text; owner_id uuid; ru text; rp text; who uuid; motivo text; body text; subj text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_segnalazioni' limit 1;
  if k is null then return new; end if;

  if new.job_id is not null then
    select title, owner into jt, owner_id from public.jobs where id = new.job_id;
  end if;
  who := coalesce(new.reported_user, owner_id);
  select name into ru from public.profiles where id = who;
  select name into rp from public.profiles where id = new.reporter;
  motivo := case new.reason when 'truffa' then 'Truffa o soldi in anticipo' when 'offensivo' then 'Contenuto offensivo'
                            when 'spam' then 'Spam o pubblicità' else 'Altro' end;

  subj := 'Segnalazione: ' || motivo || coalesce(' – ' || left(jt, 60), coalesce(' – ' || ru, ''));
  body := '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16181d">'
    || '<h2 style="margin:0 0 12px">Nuova segnalazione su Brigo.ch</h2>'
    || '<p><b>Motivo:</b> ' || motivo || '</p>'
    || coalesce('<p><b>Nota:</b> ' || replace(replace(replace(new.note,'&','&amp;'),'<','&lt;'),'>','&gt;') || '</p>', '')
    || coalesce('<p><b>Annuncio:</b> <a href="https://brigo.ch/#/a/' || new.job_id || '">'
                || replace(replace(replace(jt,'&','&amp;'),'<','&lt;'),'>','&gt;') || '</a></p>', '')
    || coalesce('<p><b>Utente segnalato:</b> <a href="https://brigo.ch/#/u/' || who || '">'
                || replace(replace(replace(coalesce(ru,'(senza nome)'),'&','&amp;'),'<','&lt;'),'>','&gt;') || '</a></p>', '')
    || '<p><b>Segnalato da:</b> ' || replace(replace(replace(coalesce(rp,'(sconosciuto)'),'&','&amp;'),'<','&lt;'),'>','&gt;') || '</p>'
    || '<p style="color:#646b76;font-size:13px">Per nascondere l''annuncio o bloccare l''utente: Supabase → Table Editor (tabelle jobs e profiles). Tutte le segnalazioni sono nella tabella reports.</p></div>';

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object('from', 'Brigo.ch <noreply@brigo.ch>', 'to', jsonb_build_array('info@brigo.ch'),
                               'subject', subj, 'html', body),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k)
  );
  return new;
exception when others then
  return new;  -- un problema con l'email non deve mai bloccare la segnalazione
end $$;

drop trigger if exists reports_email on public.reports;
create trigger reports_email after insert on public.reports
  for each row execute function public.report_email();

revoke execute on function public.report_email() from public, anon, authenticated;
revoke execute on function public.report_limit() from public, anon, authenticated;

-- ===== statistiche.sql =====
-- Brigo.ch – contatore visite semplice (senza cookie, senza IP, senza dati personali)
-- Salva solo dei totali per giorno: visite, visitatori diversi, pagine viste, aperture di ogni annuncio.

create table if not exists public.stats_daily (
  day date not null,
  key text not null check (key in ('visite', 'visitatori', 'pagine')),
  n integer not null default 0,
  primary key (day, key)
);
create table if not exists public.stats_job_views (
  day date not null,
  job_id uuid not null references public.jobs(id) on delete cascade,
  n integer not null default 0,
  primary key (day, job_id)
);
alter table public.stats_daily enable row level security;
alter table public.stats_job_views enable row level security;
revoke all on public.stats_daily, public.stats_job_views from anon, authenticated;

-- Chiamata dal sito: conta una pagina vista (+ inizio visita, + nuovo visitatore del giorno, + annuncio aperto)
create or replace function public.track(p_visit boolean default false, p_visitor boolean default false, p_job uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Europe/Zurich')::date;
begin
  insert into stats_daily(day, key, n) values (d, 'pagine', 1)
    on conflict (day, key) do update set n = stats_daily.n + 1;
  if p_visit then
    insert into stats_daily(day, key, n) values (d, 'visite', 1)
      on conflict (day, key) do update set n = stats_daily.n + 1;
  end if;
  if p_visitor then
    insert into stats_daily(day, key, n) values (d, 'visitatori', 1)
      on conflict (day, key) do update set n = stats_daily.n + 1;
  end if;
  if p_job is not null and exists (select 1 from jobs where id = p_job) then
    insert into stats_job_views(day, job_id, n) values (d, p_job, 1)
      on conflict (day, job_id) do update set n = stats_job_views.n + 1;
  end if;
end $$;
revoke execute on function public.track(boolean, boolean, uuid) from public;
grant execute on function public.track(boolean, boolean, uuid) to anon, authenticated;

-- Da usare nell'SQL Editor:  select * from public.statistiche;
create or replace view public.statistiche with (security_invoker = true) as
select d.day::date as giorno,
  coalesce(max(s.n) filter (where s.key = 'visitatori'), 0) as visitatori,
  coalesce(max(s.n) filter (where s.key = 'visite'), 0) as visite,
  coalesce(max(s.n) filter (where s.key = 'pagine'), 0) as pagine_viste,
  (select count(*) from auth.users u where (u.created_at at time zone 'Europe/Zurich')::date = d.day::date) as nuovi_utenti,
  (select count(*) from public.jobs j where not j.demo and (j.created_at at time zone 'Europe/Zurich')::date = d.day::date) as nuovi_annunci,
  (select count(*) from public.offers o where (o.created_at at time zone 'Europe/Zurich')::date = d.day::date) as offerte
from generate_series((now() at time zone 'Europe/Zurich')::date - 29, (now() at time zone 'Europe/Zurich')::date, interval '1 day') as d(day)
left join public.stats_daily s on s.day = d.day::date
group by d.day order by d.day desc;
revoke all on public.statistiche from anon, authenticated;

-- Riepilogo settimanale via email a info@brigo.ch (usa la stessa chiave Resend delle segnalazioni)
create or replace function public.weekly_stats_email() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  k text; t0 date := (now() at time zone 'Europe/Zurich')::date - 7; t1 date := (now() at time zone 'Europe/Zurich')::date - 1;
  vis int; vst int; pag int; nu int; na int; nof int; tot_u int; rows text := ''; top text := ''; r record;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_segnalazioni' limit 1;
  if k is null then return; end if;
  select coalesce(sum(n) filter (where key = 'visitatori'), 0), coalesce(sum(n) filter (where key = 'visite'), 0),
         coalesce(sum(n) filter (where key = 'pagine'), 0)
    into vst, vis, pag from stats_daily where day between t0 and t1;
  select count(*) into nu from auth.users where (created_at at time zone 'Europe/Zurich')::date between t0 and t1;
  select count(*) into tot_u from auth.users;
  select count(*) into na from jobs where not demo and (created_at at time zone 'Europe/Zurich')::date between t0 and t1;
  select count(*) into nof from offers where (created_at at time zone 'Europe/Zurich')::date between t0 and t1;
  for r in select giorno, visitatori, visite, pagine_viste from public.statistiche where giorno between t0 and t1 order by giorno loop
    rows := rows || '<tr><td style="padding:4px 12px 4px 0">' || to_char(r.giorno, 'DD.MM') || '</td><td style="padding:4px 12px;text-align:right">'
      || r.visitatori || '</td><td style="padding:4px 12px;text-align:right">' || r.visite || '</td><td style="padding:4px 0 4px 12px;text-align:right">' || r.pagine_viste || '</td></tr>';
  end loop;
  for r in select j.title, j.id, sum(v.n) as n from stats_job_views v join jobs j on j.id = v.job_id
           where v.day between t0 and t1 group by j.id, j.title order by n desc limit 5 loop
    top := top || '<li><a href="https://brigo.ch/#/a/' || r.id || '">' || replace(replace(replace(r.title,'&','&amp;'),'<','&lt;'),'>','&gt;') || '</a> – ' || r.n || ' aperture</li>';
  end loop;
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object('from', 'Brigo.ch <noreply@brigo.ch>', 'to', jsonb_build_array('info@brigo.ch'),
      'subject', 'Brigo.ch – la settimana: ' || vst || ' visitatori, ' || nu || ' nuovi utenti',
      'html', '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16181d">'
        || '<h2 style="margin:0 0 4px">La settimana di Brigo.ch</h2><p style="color:#646b76;margin:0 0 16px">'
        || to_char(t0, 'DD.MM.YYYY') || ' – ' || to_char(t1, 'DD.MM.YYYY') || '</p>'
        || '<p><b>' || vst || '</b> visitatori · <b>' || vis || '</b> visite · <b>' || pag || '</b> pagine viste</p>'
        || '<p><b>' || nu || '</b> nuovi utenti (totale ' || tot_u || ') · <b>' || na || '</b> nuovi annunci · <b>' || nof || '</b> offerte</p>'
        || '<table style="border-collapse:collapse;font-size:14px"><tr style="color:#646b76"><td style="padding:4px 12px 4px 0">Giorno</td><td style="padding:4px 12px">Visitatori</td><td style="padding:4px 12px">Visite</td><td style="padding:4px 0 4px 12px">Pagine</td></tr>'
        || rows || '</table>'
        || case when top <> '' then '<h3 style="margin:20px 0 6px">Annunci più visti</h3><ol style="margin:0;padding-left:20px">' || top || '</ol>' else '' end
        || '<p style="color:#646b76;font-size:13px;margin-top:20px">Dettagli giorno per giorno: Supabase → SQL Editor → <code>select * from public.statistiche;</code></p></div>'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k)
  );
end $$;
revoke execute on function public.weekly_stats_email() from public, anon, authenticated;
