-- Brigo.ch — verifica dell'identità (20.12.2026)
-- L'utente carica fronte e retro del documento in un'area privata ("verifiche").
-- Solo l'admin le vede; dopo la decisione (o dopo 7 giorni) le foto vengono cancellate.
-- Sul profilo resta solo la data della verifica (profiles.id_verified_at).
-- Già applicato al database con la migrazione "verifica_identita".

-- Amministratori
create table if not exists public.admins (user_id uuid primary key references public.profiles(id) on delete cascade);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
insert into public.admins (user_id) values ('4e39ad99-261b-4945-a064-a62217388b31') on conflict do nothing; -- Rohan

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to authenticated;

-- Segno "Identità verificata" (visibile a tutti, modificabile solo dall'admin)
alter table public.profiles add column if not exists id_verified_at timestamptz;
grant select (id_verified_at) on public.profiles to anon, authenticated;

-- Notifiche: nuovo tipo "verifica"
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('offerta','accettata','messaggio','recensione','controfferta','ricerca','richiesta','lavoro','verifica'));

-- Richieste di verifica
create table if not exists public.id_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  status text not null default 'in_attesa' check (status in ('in_attesa','approvata','rifiutata','scaduta')),
  front text, back text,
  reason text check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists id_verifications_one_pending on public.id_verifications (user_id) where status = 'in_attesa';
alter table public.id_verifications enable row level security;
revoke all on public.id_verifications from anon, authenticated;
grant select on public.id_verifications to authenticated;
grant insert (front, back) on public.id_verifications to authenticated;
drop policy if exists "vedi le tue verifiche" on public.id_verifications;
create policy "vedi le tue verifiche" on public.id_verifications for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "chiedi la verifica" on public.id_verifications;
create policy "chiedi la verifica" on public.id_verifications for insert to authenticated
  with check (user_id = auth.uid() and status = 'in_attesa'
    and front like auth.uid()::text || '/%' and back like auth.uid()::text || '/%');

-- Archivio privato delle foto
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verifiche', 'verifiche', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "verifiche: carica nella tua cartella" on storage.objects;
create policy "verifiche: carica nella tua cartella" on storage.objects for insert to authenticated
  with check (bucket_id = 'verifiche' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "verifiche: solo admin vede" on storage.objects;
create policy "verifiche: solo admin vede" on storage.objects for select to authenticated
  using (bucket_id = 'verifiche' and public.is_admin());
drop policy if exists "verifiche: admin o proprietario cancella" on storage.objects;
create policy "verifiche: admin o proprietario cancella" on storage.objects for delete to authenticated
  using (bucket_id = 'verifiche' and (public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text));

-- Email all'admin per ogni nuova richiesta
create or replace function public.email_new_verification() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare k text; n text;
begin
  select decrypted_secret into k from vault.decrypted_secrets where name = 'resend_segnalazioni' limit 1;
  if k is null then return new; end if;
  select name into n from profiles where id = new.user_id;
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object('from', 'Brigo.ch <noreply@brigo.ch>', 'to', jsonb_build_array('info@brigo.ch'),
      'subject', 'Nuova richiesta di verifica da ' || coalesce(n, 'un utente'),
      'html', '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16181d">'
        || '<p><b>' || brigo_esc(coalesce(n, 'Un utente')) || '</b> ha chiesto la verifica dell''identità.</p>'
        || '<p><a href="https://brigo.ch/#/admin" style="background:#16181d;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;font-weight:bold">Apri la pagina Admin</a></p>'
        || '<p style="color:#646b76;font-size:13px">Le foto si vedono solo nella pagina Admin e vengono cancellate dopo la tua decisione o dopo 7 giorni.</p></div>'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || k));
  return new;
exception when others then return new;
end $$;
drop trigger if exists id_verifications_email on public.id_verifications;
create trigger id_verifications_email after insert on public.id_verifications
  for each row execute function public.email_new_verification();

-- Decisione dell'admin: restituisce i file da cancellare
create or replace function public.decide_verification(vid uuid, approve boolean, why text default null)
returns text[] language plpgsql security definer set search_path = public as $$
declare v record;
begin
  if not is_admin() then raise exception 'Solo l''admin può farlo'; end if;
  select * into v from id_verifications where id = vid for update;
  if v is null or v.status <> 'in_attesa' then raise exception 'Richiesta non più in attesa'; end if;
  update id_verifications set status = case when approve then 'approvata' else 'rifiutata' end,
    decided_at = now(), reason = case when approve then null else left(why, 200) end, front = null, back = null
  where id = vid;
  if approve then
    update profiles set id_verified_at = now() where id = v.user_id;
    insert into notifications (user_id, kind, body) values (v.user_id, 'verifica', 'La tua identità è stata verificata: sul tuo profilo ora c''è il segno ✓');
  else
    insert into notifications (user_id, kind, body) values (v.user_id, 'verifica',
      'Verifica dell''identità non riuscita' || coalesce(': ' || nullif(trim(why), ''), '') || '. Puoi riprovare dal tuo account.');
  end if;
  return array_remove(array[v.front, v.back], null);
end $$;
revoke execute on function public.decide_verification(uuid, boolean, text) from public, anon;
grant execute on function public.decide_verification(uuid, boolean, text) to authenticated;

create or replace function public.revoke_verification(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Solo l''admin può farlo'; end if;
  update profiles set id_verified_at = null where id = uid;
end $$;
revoke execute on function public.revoke_verification(uuid) from public, anon;
grant execute on function public.revoke_verification(uuid) to authenticated;

-- Pulizia: file da cancellare (richieste decise, scadute dopo 7 giorni o file non collegati).
-- La usa solo la funzione "pulizia-verifiche" (chiave di servizio), una volta al giorno.
create or replace function public.verifiche_da_pulire() returns text[]
language plpgsql security definer set search_path = public, storage as $$
declare files text[];
begin
  update id_verifications set status = 'scaduta', decided_at = now()
  where status = 'in_attesa' and created_at < now() - interval '7 days';
  update id_verifications set front = null, back = null where status <> 'in_attesa' and (front is not null or back is not null);
  select coalesce(array_agg(o.name), '{}') into files from storage.objects o
  where o.bucket_id = 'verifiche'
    and not exists (select 1 from id_verifications v where v.status = 'in_attesa' and o.name in (v.front, v.back))
    and o.created_at < now() - interval '1 hour';
  return files;
end $$;
revoke execute on function public.verifiche_da_pulire() from public, anon, authenticated;
grant execute on function public.verifiche_da_pulire() to service_role;
