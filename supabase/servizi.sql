-- Brigo.ch — aggiornamento "servizi" (20.12.2026)
-- • Annunci "Offro un servizio": restano aperti; ogni cliente ha il suo stato
--   (contatto → proposto → confermato → completato) e lascia la recensione a chi offre.
-- • "Scrivi a …": si può aprire una chat senza prezzo (offers.price facoltativo).
-- • Stato "pausa" per i servizi.
-- • Recensioni: una per ogni cliente (offer_id), non più una per annuncio.
-- Già applicato al database con la migrazione "servizi_stati_recensioni".

-- 0. Backup delle tabelle toccate (schema "backup", non visibile dal sito)
create schema if not exists backup;
revoke all on schema backup from public, anon, authenticated;
create table if not exists backup.jobs_20261220 as table public.jobs;
create table if not exists backup.offers_20261220 as table public.offers;
create table if not exists backup.reviews_20261220 as table public.reviews;

-- 1. Annunci: stato "pausa"
alter table public.jobs drop constraint jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('aperto','assegnato','completato','chiuso','pausa'));

-- 2. Offerte / richieste
alter table public.offers alter column price drop not null;
alter table public.offers add column if not exists stage text not null default 'contatto'
  check (stage in ('contatto','proposto','confermato','completato'));
alter table public.offers add column if not exists proposed_by uuid references public.profiles(id) on delete set null;
alter table public.offers add column if not exists work_date date;
alter table public.offers add column if not exists stage_at timestamptz;
grant update (stage, work_date) on public.offers to authenticated;

-- 3. Notifiche: nuovo tipo "lavoro"
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('offerta','accettata','messaggio','recensione','controfferta','ricerca','richiesta','lavoro'));

-- 4. Recensioni: una per cliente
alter table public.reviews add column if not exists offer_id uuid references public.offers(id) on delete set null;
update public.reviews r set offer_id = j.accepted_offer
  from public.jobs j where j.id = r.job_id and r.offer_id is null and j.accepted_offer is not null;
alter table public.reviews drop constraint if exists reviews_job_id_key;
create unique index if not exists reviews_offer_uniq on public.reviews (offer_id);
create index if not exists reviews_job_idx on public.reviews (job_id);
grant insert (offer_id) on public.reviews to authenticated;

drop policy if exists "recensisci chi ha lavorato per te" on public.reviews;
create policy "recensisci chi ha lavorato con te" on public.reviews for insert to authenticated
  with check (
    from_user = auth.uid() and offer_id is not null and exists (
      select 1 from public.offers o join public.jobs j on j.id = o.job_id
      where o.id = reviews.offer_id and j.id = reviews.job_id and (
        (j.kind = 'cerco' and j.owner = auth.uid() and j.status = 'completato'
          and j.accepted_offer = o.id and o.by_user = reviews.to_user)
        or (j.kind = 'offro' and o.by_user = auth.uid() and o.stage = 'completato'
          and j.owner = reviews.to_user)
      )));

-- titolo del lavoro + (per i "cerco") offerta scelta, anche se il sito non la manda
create or replace function public.review_set_title() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select title into new.job_title from jobs where id = new.job_id;
  if new.offer_id is null then
    select accepted_offer into new.offer_id from jobs where id = new.job_id and kind = 'cerco';
  end if;
  return new;
end $$;

-- 5. Regole di modifica delle offerte
drop policy if exists "modifica la tua offerta" on public.offers;
create policy "modifica la tua offerta" on public.offers for update to authenticated
  using (by_user = auth.uid() and exists (select 1 from public.jobs j where j.id = offers.job_id and (j.status = 'aperto' or j.kind = 'offro')))
  with check (by_user = auth.uid());

drop policy if exists "il cliente propone un altro prezzo" on public.offers;
create policy "chi ha l'annuncio risponde" on public.offers for update to authenticated
  using (public.is_job_owner(job_id) and exists (select 1 from public.jobs j where j.id = offers.job_id and (j.status = 'aperto' or j.kind = 'offro')))
  with check (public.is_job_owner(job_id));

drop policy if exists "ritira la tua offerta" on public.offers;
create policy "ritira la tua offerta" on public.offers for delete to authenticated
  using (by_user = auth.uid() and stage in ('contatto','proposto')
    and exists (select 1 from public.jobs j where j.id = offers.job_id and (j.status = 'aperto' or j.kind = 'offro')));

create or replace function public.guard_offer_update() returns trigger
language plpgsql set search_path = public as $$
declare j record; me uuid := auth.uid(); is_owner boolean;
begin
  if me is null then return new; end if;
  select id, owner, kind into j from jobs where id = old.job_id;
  is_owner := (j.owner = me);

  if j.kind = 'offro' then
    if new.counter_price is distinct from old.counter_price then
      raise exception 'Per cambiare il prezzo proponi di nuovo il lavoro';
    end if;
    if is_owner and new.message is distinct from old.message then
      raise exception 'Operazione non valida';
    end if;
    if (new.price is distinct from old.price or new.work_date is distinct from old.work_date)
       and not (new.stage = 'proposto' and old.stage in ('contatto','proposto','completato')) then
      raise exception 'Prezzo e data si cambiano proponendo il lavoro';
    end if;
    if new.stage = 'proposto' and (old.stage <> 'proposto'
        or new.price is distinct from old.price or new.work_date is distinct from old.work_date) then
      if new.price is null then raise exception 'Indica il prezzo del lavoro'; end if;
      new.proposed_by := me;
      new.stage_at := now();
    end if;
    if new.stage is distinct from old.stage then
      if not (
        (old.stage = 'contatto' and new.stage = 'proposto')
        or (old.stage = 'proposto' and new.stage = 'contatto')
        or (old.stage = 'proposto' and new.stage = 'confermato' and old.proposed_by is distinct from me)
        or (old.stage = 'confermato' and new.stage in ('completato','contatto'))
        or (old.stage = 'completato' and new.stage = 'proposto')  -- cliente abituale: nuovo lavoro
      ) then
        raise exception 'Passaggio non valido';
      end if;
      if new.stage = 'contatto' then new.proposed_by := null; end if;
      new.stage_at := now();
    end if;
    return new;
  end if;

  -- annunci "cerco": come prima
  if new.stage is distinct from old.stage or new.work_date is distinct from old.work_date then
    raise exception 'Operazione non valida';
  end if;
  if me = old.by_user then
    if new.counter_price is not null and new.counter_price is distinct from old.counter_price then
      raise exception 'Non puoi fare una controproposta alla tua offerta';
    end if;
  elsif is_owner then
    if new.price is distinct from old.price or new.message is distinct from old.message then
      raise exception 'Puoi solo proporre un altro prezzo';
    end if;
    if new.counter_price is not null and old.price is null then
      raise exception 'Questa persona non ha ancora fatto un''offerta';
    end if;
  end if;
  return new;
end $$;

-- 6. Regole degli annunci (pausa; si sceglie solo un'offerta con prezzo)
create or replace function public.guard_job_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.accepted_offer is distinct from old.accepted_offer and new.accepted_offer is not null
     and not exists (select 1 from offers where id = new.accepted_offer and job_id = new.id and price is not null) then
    raise exception 'Offerta non valida per questo annuncio';
  end if;
  if new.status <> old.status then
    if new.status = 'assegnato' and (old.status <> 'aperto' or new.accepted_offer is null or new.kind = 'offro') then
      raise exception 'Per assegnare il lavoro scegli prima un''offerta';
    end if;
    if new.status = 'completato' and old.status <> 'assegnato' then
      raise exception 'Il lavoro va prima assegnato';
    end if;
    if new.status = 'pausa' and (old.status <> 'aperto' or new.kind <> 'offro') then
      raise exception 'Solo un servizio aperto si può mettere in pausa';
    end if;
    if new.status = 'chiuso' and old.status not in ('aperto','pausa') then
      raise exception 'Si può chiudere solo un annuncio aperto';
    end if;
    if new.status = 'aperto' then
      if old.status not in ('chiuso','pausa') then raise exception 'Si può riaprire solo un annuncio chiuso o in pausa'; end if;
      new.expires_at := now() + interval '30 days';
    end if;
  end if;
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

-- 7. Chat: per i servizi resta sempre scrivibile tra cliente e chi offre
create or replace function public.can_write_chat(o uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from offers f join jobs j on j.id = f.job_id
    where f.id = o and (f.by_user = auth.uid() or j.owner = auth.uid())
      and (j.kind = 'offro' or (j.status <> 'chiuso' and (j.accepted_offer is null or j.accepted_offer = f.id))));
$$;

create or replace function public.my_chats()
 returns table(offer_id uuid, job_id uuid, job_title text, job_status text, job_kind text, job_photo text, price numeric, accepted boolean, i_am_owner boolean, other_id uuid, other_name text, other_avatar text, last_body text, last_at timestamptz, last_from_me boolean, unread integer, can_write boolean)
 language sql stable security definer set search_path = public as $$
  select f.id, j.id, j.title, j.status, j.kind, j.photos[1], f.price,
    case when j.kind = 'offro' then f.stage in ('confermato','completato') else j.accepted_offer = f.id end,
    (j.owner = auth.uid()), p.id, p.name, p.avatar,
    coalesce(m.body, f.message, case when f.price is not null then 'Offerta di CHF ' || f.price::text end, 'Nuova conversazione'),
    coalesce(m.created_at, f.created_at), coalesce(m.sender = auth.uid(), f.by_user = auth.uid()),
    (select count(*)::int from messages x where x.offer_id = f.id and x.sender <> auth.uid()
      and x.created_at > coalesce((select r.last_read_at from chat_reads r where r.offer_id = f.id and r.user_id = auth.uid()), '-infinity'::timestamptz)),
    public.can_write_chat(f.id)
  from offers f join jobs j on j.id = f.job_id
  join profiles p on p.id = case when j.owner = auth.uid() then f.by_user else j.owner end
  left join lateral (select body, created_at, sender from messages where offer_id = f.id order by created_at desc limit 1) m on true
  where auth.uid() is not null and (f.by_user = auth.uid() or j.owner = auth.uid())
  order by coalesce(m.created_at, f.created_at) desc;
$$;

-- 8. Conteggio: per i "cerco" contano solo le offerte con prezzo
create or replace function public.bump_offer_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare jid uuid := coalesce(new.job_id, old.job_id);
begin
  update jobs j set offer_count = (select count(*) from offers o where o.job_id = jid and (o.price is not null or j.kind = 'offro'))
  where j.id = jid;
  return null;
end $$;
drop trigger if exists offers_count on public.offers;
create trigger offers_count after insert or delete or update of price on public.offers
  for each row execute function public.bump_offer_count();

-- 9. Statistiche profilo: contano anche i servizi completati
create or replace function public.profile_stats(u uuid) returns table(completed integer, published integer)
language sql stable security definer set search_path = public as $$
  select
    ((select count(*) from jobs j join offers o on o.id = j.accepted_offer where o.by_user = u and j.status = 'completato')
     + (select count(*) from offers o join jobs j on j.id = o.job_id where j.kind = 'offro' and j.owner = u and o.stage = 'completato'))::int,
    (select count(*) from jobs where owner = u)::int;
$$;

-- 10. Notifiche ed email
create or replace function public.notify_offer() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record; n text;
begin
  select id, owner, title, kind into j from jobs where id = new.job_id;
  select name into n from profiles where id = new.by_user;
  n := coalesce(n, 'Qualcuno');
  if j.kind = 'offro' then
    insert into notifications (user_id, kind, job_id, body) values (j.owner, 'richiesta', j.id, n || ' ti ha scritto per «' || j.title || '»');
  elsif new.price is null then
    insert into notifications (user_id, kind, job_id, body) values (j.owner, 'messaggio', j.id, n || ' ti ha scritto per «' || j.title || '»');
  else
    insert into notifications (user_id, kind, job_id, body) values (j.owner, 'offerta', j.id, n || ' ha offerto CHF ' || new.price || ' per «' || j.title || '»');
  end if;
  return new;
end $$;

create or replace function public.email_offer() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record; n text;
begin
  select id, owner, title, kind into j from jobs where id = new.job_id;
  if j.owner is null or j.owner = new.by_user then return new; end if;
  select name into n from profiles where id = new.by_user;
  n := coalesce(n, 'Qualcuno');
  if j.kind = 'offro' or new.price is null then
    perform brigo_send_email(j.owner, 'offerta:' || j.id,
      n || ' ti ha scritto su Brigo',
      'Nuovo messaggio per «' || j.title || '»',
      n || ' ti ha scritto per il tuo annuncio.' || coalesce(' Messaggio: ' || left(new.message, 200), ''),
      'Rispondi', 'https://brigo.ch/#/chat/' || new.id);
  else
    perform brigo_send_email(j.owner, 'offerta:' || j.id,
      'Nuova offerta per «' || left(j.title, 60) || '»',
      'Hai ricevuto un''offerta!',
      n || ' ha offerto CHF ' || new.price || ' per «' || j.title || '».' || coalesce(' Messaggio: ' || left(new.message, 200), ''),
      'Vedi le offerte', 'https://brigo.ch/#/a/' || j.id);
  end if;
  return new;
exception when others then
  return new;
end $$;

create or replace function public.notify_offer_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record; n text; me uuid := auth.uid(); other uuid; txt text; quando text;
begin
  select id, owner, title, kind into j from jobs where id = new.job_id;

  if j.kind = 'offro' then
    if me is null then return new; end if;
    other := case when me = j.owner then new.by_user else j.owner end;
    select name into n from profiles where id = me;
    n := coalesce(n, 'Qualcuno');
    quando := coalesce(' per il ' || to_char(new.work_date, 'DD.MM.YYYY'), '');
    if new.stage = 'proposto' and (old.stage <> 'proposto' or new.price is distinct from old.price or new.work_date is distinct from old.work_date) then
      txt := n || ' propone di confermare «' || j.title || '»: CHF ' || new.price || quando;
      insert into notifications (user_id, kind, job_id, body) values (other, 'lavoro', j.id, txt);
      begin
        perform brigo_send_email(other, 'lavoro:' || new.id, n || ' vuole confermare il lavoro', 'Proposta per «' || j.title || '»',
          txt || '. Apri la chat per confermare o rifiutare.', 'Apri la chat', 'https://brigo.ch/#/chat/' || new.id);
      exception when others then null; end;
    elsif new.stage = 'confermato' and old.stage = 'proposto' then
      insert into notifications (user_id, kind, job_id, body) values (other, 'lavoro', j.id, n || ' ha confermato il lavoro «' || j.title || '»: CHF ' || new.price || quando);
    elsif new.stage = 'completato' and old.stage = 'confermato' then
      if me = j.owner then
        insert into notifications (user_id, kind, job_id, body) values (new.by_user, 'lavoro', j.id, n || ' ha segnato «' || j.title || '» come completato: lascia una recensione!');
      else
        insert into notifications (user_id, kind, job_id, body) values (j.owner, 'lavoro', j.id, n || ' ha segnato «' || j.title || '» come completato');
      end if;
    elsif new.stage = 'contatto' and old.stage = 'proposto' then
      insert into notifications (user_id, kind, job_id, body) values (other, 'lavoro', j.id,
        n || case when old.proposed_by = me then ' ha ritirato la proposta per «' else ' ha rifiutato la proposta per «' end || j.title || '»');
    elsif new.stage = 'contatto' and old.stage = 'confermato' then
      insert into notifications (user_id, kind, job_id, body) values (other, 'lavoro', j.id, n || ' ha annullato il lavoro «' || j.title || '»');
    end if;
    return new;
  end if;

  if new.counter_price is not null and new.counter_price is distinct from old.counter_price then
    select name into n from profiles where id = j.owner;
    insert into notifications (user_id, kind, job_id, body)
    values (new.by_user, 'controfferta', j.id, coalesce(n, 'Il cliente') || ' ti propone CHF ' || new.counter_price || ' per «' || j.title || '»');
  elsif new.price is distinct from old.price and new.price is not null then
    select name into n from profiles where id = new.by_user;
    if old.price is null then
      insert into notifications (user_id, kind, job_id, body)
      values (j.owner, 'offerta', j.id, coalesce(n, 'Qualcuno') || ' ha offerto CHF ' || new.price || ' per «' || j.title || '»');
    elsif old.counter_price is not null and new.price = old.counter_price then
      insert into notifications (user_id, kind, job_id, body)
      values (j.owner, 'controfferta', j.id, coalesce(n, 'Qualcuno') || ' ha accettato CHF ' || new.price || ' per «' || j.title || '»');
    else
      insert into notifications (user_id, kind, job_id, body)
      values (j.owner, 'offerta', j.id, coalesce(n, 'Qualcuno') || ' ha cambiato la sua offerta: CHF ' || new.price || ' per «' || j.title || '»');
    end if;
  end if;
  return new;
end $$;
