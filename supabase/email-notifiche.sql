-- =====================================================================
-- Brigo.ch – NOTIFICHE VIA EMAIL per offerte e messaggi (via Resend)
-- Da eseguire UNA volta nello SQL Editor di Supabase.
-- Usa la stessa chiave Resend già salvata nel Vault come 'resend_segnalazioni'.
-- Non cancella nulla. Se l'email non parte, offerte e messaggi funzionano lo stesso.
--
-- Regole anti-spam:
--  • nuova offerta/richiesta: al massimo 1 email ogni 30 minuti per annuncio
--  • nuovo messaggio: al massimo 1 email ogni 30 minuti per conversazione,
--    e nessuna email se la persona ha la chat aperta in quel momento
--  • ognuno può spegnere le email da Impostazioni
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- 1) Interruttore personale (acceso di default)
alter table public.profiles add column if not exists email_notify boolean not null default true;
grant update (email_notify) on public.profiles to authenticated;

-- 2) Registro delle email inviate (serve solo per non mandarne troppe)
create table if not exists public.email_log (
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, topic)
);
alter table public.email_log enable row level security;
revoke all on public.email_log from anon, authenticated;

-- 3) Protegge il testo inserito dagli utenti dentro l'HTML dell'email
create or replace function public.brigo_esc(t text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
$$;

-- 4) Invia un'email a un utente (controlla interruttore, email e limite)
create or replace function public.brigo_send_email(
  target uuid, p_topic text, subj text, title text, msg text, btn_text text, link text
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare k text; addr text; ok boolean; is_demo boolean; html text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_segnalazioni' limit 1;
  if k is null then return; end if;

  select email_notify, demo into ok, is_demo from profiles where id = target;
  if not coalesce(ok, false) or coalesce(is_demo, false) then return; end if;

  select email into addr from auth.users where id = target;
  if addr is null or addr = '' then return; end if;

  -- al massimo una email ogni 30 minuti per lo stesso argomento
  if exists (select 1 from email_log where user_id = target and email_log.topic = p_topic
             and sent_at > now() - interval '30 minutes') then
    return;
  end if;
  insert into email_log (user_id, topic, sent_at) values (target, p_topic, now())
  on conflict (user_id, topic) do update set sent_at = excluded.sent_at;

  html := '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16181d;max-width:520px">'
    || '<p style="font-size:20px;font-weight:bold;margin:0 0 16px">Brigo.ch</p>'
    || '<h2 style="margin:0 0 10px;font-size:18px">' || brigo_esc(title) || '</h2>'
    || '<p style="margin:0 0 20px">' || brigo_esc(msg) || '</p>'
    || '<p style="margin:0 0 24px"><a href="' || link || '" style="background:#16181d;color:#ffffff;text-decoration:none;'
    || 'padding:12px 20px;border-radius:8px;display:inline-block;font-weight:bold">' || brigo_esc(btn_text) || '</a></p>'
    || '<p style="color:#646b76;font-size:13px;margin:0">Ricevi questa email perché hai un account su Brigo.ch. '
    || 'Puoi spegnere le email in <a href="https://brigo.ch/#/impostazioni" style="color:#646b76">Impostazioni</a>.</p></div>';

  perform net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object('from', 'Brigo.ch <noreply@brigo.ch>', 'to', jsonb_build_array(addr),
                               'subject', subj, 'html', html),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k)
  );
exception when others then
  return;  -- un problema con l'email non deve mai bloccare l'app
end $$;

-- 5) Nuova offerta (o richiesta su un annuncio "Offro") -> email a chi ha pubblicato
create or replace function public.email_offer() returns trigger
language plpgsql security definer set search_path = public as $$
declare j record; n text;
begin
  select id, owner, title, kind into j from jobs where id = new.job_id;
  if j.owner is null or j.owner = new.by_user then return new; end if;
  select name into n from profiles where id = new.by_user;
  n := coalesce(n, 'Qualcuno');
  if j.kind = 'offro' then
    perform brigo_send_email(j.owner, 'offerta:' || j.id,
      n || ' ti ha contattato su Brigo',
      'Nuova richiesta per «' || j.title || '»',
      n || ' è interessato al tuo annuncio.' || coalesce(' Messaggio: ' || left(new.message, 200), ''),
      'Apri l''annuncio', 'https://brigo.ch/#/a/' || j.id);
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

drop trigger if exists offers_email on public.offers;
create trigger offers_email after insert on public.offers
  for each row execute function public.email_offer();

-- 6) Nuovo messaggio in chat -> email all'altra persona
create or replace function public.email_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare f record; j record; n text; target uuid;
begin
  select id, job_id, by_user into f from offers where id = new.offer_id;
  select id, owner, title into j from jobs where id = f.job_id;
  target := case when new.sender = j.owner then f.by_user else j.owner end;
  if target is null or target = new.sender then return new; end if;

  -- se ha la chat aperta proprio ora, non serve l'email
  if exists (select 1 from chat_reads where offer_id = f.id and user_id = target
             and last_read_at > now() - interval '3 minutes') then
    return new;
  end if;

  select name into n from profiles where id = new.sender;
  n := coalesce(n, 'Qualcuno');
  perform brigo_send_email(target, 'chat:' || f.id,
    n || ' ti ha scritto su Brigo',
    'Nuovo messaggio da ' || n,
    'Su «' || j.title || '»: ' || left(new.body, 200) || case when char_length(new.body) > 200 then '…' else '' end,
    'Rispondi', 'https://brigo.ch/#/chat/' || f.id);
  return new;
exception when others then
  return new;
end $$;

drop trigger if exists messages_email on public.messages;
create trigger messages_email after insert on public.messages
  for each row execute function public.email_message();

-- Queste funzioni le usano solo i trigger, non l'app
revoke execute on function public.brigo_send_email(uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.email_offer(), public.email_message() from public, anon, authenticated;
