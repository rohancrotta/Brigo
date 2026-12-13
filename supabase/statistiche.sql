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
