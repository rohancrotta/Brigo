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
