-- =====================================================================
-- Brigo.ch — aggiunta NOTIFICHE (campanella)
-- Da eseguire UNA volta nello SQL Editor di Supabase, su un database
-- già creato con schema.sql. (Chi installa da zero: schema.sql le
-- contiene già.)
-- =====================================================================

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
