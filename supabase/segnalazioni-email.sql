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
