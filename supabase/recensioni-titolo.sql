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
