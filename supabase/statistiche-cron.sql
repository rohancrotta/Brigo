-- Brigo.ch – invio automatico del riepilogo ogni lunedì mattina (08:00 in inverno, 09:00 in estate)
create extension if not exists pg_cron;
select cron.schedule('brigo-riepilogo-settimanale', '0 7 * * 1', 'select public.weekly_stats_email()');
