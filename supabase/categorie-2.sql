-- Brigo.ch – nuove categorie (dicembre 2026)
-- Da eseguire una volta su un database creato prima. Aggiunge 7 categorie
-- e sposta in quelle giuste gli annunci che erano finiti in "Altro".

alter table public.jobs drop constraint if exists jobs_cat_check;
alter table public.jobs add constraint jobs_cat_check check (cat in (
  'casa','giardino','pulizie','traslochi','edilizia','animali','bambini','anziani',
  'lezioni','informatica','auto','commissioni','eventi','benessere','ufficio','altro'));

alter table public.saved_searches drop constraint if exists saved_searches_cat_check;
alter table public.saved_searches add constraint saved_searches_cat_check check (cat in (
  'casa','giardino','pulizie','traslochi','edilizia','animali','bambini','anziani',
  'lezioni','informatica','auto','commissioni','eventi','benessere','ufficio','altro'));

-- Sposta gli annunci esistenti senza cambiare la data di modifica
alter table public.jobs disable trigger jobs_guard;
update public.jobs set cat = 'animali'     where cat = 'altro' and title ~* '(pet ?sitter|dog ?sitter|\mcane|\mgatt)';
update public.jobs set cat = 'benessere'   where cat = 'altro' and title ~* '(allenamento|palestra|personal trainer)';
update public.jobs set cat = 'giardino'    where cat = 'altro' and title ~* '(piant)';
update public.jobs set cat = 'commissioni' where cat = 'altro' and title ~* '(trasporto persone|passaggi|commission|spesa)';
alter table public.jobs enable trigger jobs_guard;
